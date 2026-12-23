import bpy
import bmesh
import math
import os
import random
from mathutils import Vector, Matrix, Euler

OUTPUT_DIR = r"d:\Tết Âm\public\models"
PREFERRED_PREVIEW_PATH = r"C:\Users\PC\.gemini\antigravity\brain\d607535b-a78b-46c7-a3f7-b3753790084d\scratch\preview-mythology.png"
FALLBACK_PREVIEW_PATH = r"C:\Users\PC\.gemini\antigravity\brain\0c878e0c-b660-46f2-b05d-47dd0026213d\scratch\preview-mythology.png"

os.makedirs(OUTPUT_DIR, exist_ok=True)
PREVIEW_PATH = PREFERRED_PREVIEW_PATH
try:
    os.makedirs(os.path.dirname(PREFERRED_PREVIEW_PATH), exist_ok=True)
except PermissionError:
    PREVIEW_PATH = FALLBACK_PREVIEW_PATH
    os.makedirs(os.path.dirname(PREVIEW_PATH), exist_ok=True)


# ---------------------------------------------------------------------------
# Core Utilities
# ---------------------------------------------------------------------------

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def hex_to_linear(hex_str):
    hex_str = hex_str.lstrip("#")
    r = int(hex_str[0:2], 16) / 255.0
    g = int(hex_str[2:4], 16) / 255.0
    b = int(hex_str[4:6], 16) / 255.0

    def srgb_to_lin(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return (srgb_to_lin(r), srgb_to_lin(g), srgb_to_lin(b), 1.0)


def make_mat(
    name,
    color_hex,
    roughness=0.45,
    metallic=0.0,
    emission_hex=None,
    emission_strength=0.0,
    specular=0.42,
):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = hex_to_linear(color_hex)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if "Specular IOR Level" in bsdf.inputs:
            bsdf.inputs["Specular IOR Level"].default_value = specular
        if emission_hex and emission_strength > 0.0:
            if "Emission Color" in bsdf.inputs:
                bsdf.inputs["Emission Color"].default_value = hex_to_linear(emission_hex)
            if "Emission Strength" in bsdf.inputs:
                bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def create_mesh_obj(name, bm, mat=None, smooth=True, collection=None):
    mesh = bpy.data.meshes.new(name)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        for p in mesh.polygons:
            p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    if collection is None:
        bpy.context.scene.collection.objects.link(obj)
    else:
        collection.objects.link(obj)
    if mat is not None:
        obj.data.materials.append(mat)
    return obj


def frame_along_curve(pts):
    """Compute smooth parallel-transport frames (tangent, normal, binormal) along 3D polyline."""
    n = len(pts)
    tangents = []
    for i in range(n):
        if i == 0:
            t = pts[1] - pts[0]
        elif i == n - 1:
            t = pts[-1] - pts[-2]
        else:
            t = pts[i + 1] - pts[i - 1]
        if t.length < 1e-6:
            t = Vector((0, -1, 0))
        else:
            t.normalize()
        tangents.append(t)

    # Start with world Z as up reference
    up = Vector((0, 0, 1))
    if abs(tangents[0].dot(up)) > 0.92:
        up = Vector((1, 0, 0))
    b0 = tangents[0].cross(up).normalized()
    n0 = b0.cross(tangents[0]).normalized()

    normals = [n0]
    binormals = [b0]
    for i in range(1, n):
        t_prev = tangents[i - 1]
        t_cur = tangents[i]
        axis = t_prev.cross(t_cur)
        if axis.length > 1e-6:
            axis.normalize()
            angle = math.acos(max(-1.0, min(1.0, t_prev.dot(t_cur))))
            rot = Matrix.Rotation(angle, 3, axis)
            ni = (rot @ normals[-1]).normalized()
        else:
            ni = normals[-1].copy()
        # Gently keep normal biased toward world up so dragon/ribbons stay upright
        world_up = Vector((0, 0, 1))
        proj_up = world_up - t_cur * world_up.dot(t_cur)
        if proj_up.length > 0.15:
            proj_up.normalize()
            ni = (ni * 0.65 + proj_up * 0.35).normalized()
        bi = t_cur.cross(ni).normalized()
        ni = bi.cross(t_cur).normalized()
        normals.append(ni)
        binormals.append(bi)

    return tangents, normals, binormals


def add_swept_tube(
    bm,
    pts,
    radii,
    n_seg=12,
    squash_z=1.0,
    cap_start=True,
    cap_end=True,
    profile_fn=None,
):
    """Sweep a smooth tube along 3D points with per-point radius."""
    tangents, normals, binormals = frame_along_curve(pts)
    rings = []
    for idx, p in enumerate(pts):
        r = radii[idx]
        ni = normals[idx]
        bi = binormals[idx]
        ring = []
        for s in range(n_seg):
            ang = 2.0 * math.pi * s / n_seg
            if profile_fn is not None:
                lx, lz = profile_fn(ang, r, idx / max(1, len(pts) - 1))
            else:
                lx = r * math.cos(ang)
                lz = r * squash_z * math.sin(ang)
            v = bm.verts.new(p + bi * lx + ni * lz)
            ring.append(v)
        rings.append(ring)

    for i in range(len(rings) - 1):
        r0 = rings[i]
        r1 = rings[i + 1]
        for s in range(n_seg):
            sn = (s + 1) % n_seg
            try:
                bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
            except ValueError:
                pass

    if cap_start and len(rings) > 0:
        c = bm.verts.new(pts[0])
        r0 = rings[0]
        for s in range(n_seg):
            sn = (s + 1) % n_seg
            try:
                bm.faces.new((c, r0[sn], r0[s]))
            except ValueError:
                pass

    if cap_end and len(rings) > 0:
        c = bm.verts.new(pts[-1])
        rl = rings[-1]
        for s in range(n_seg):
            sn = (s + 1) % n_seg
            try:
                bm.faces.new((c, rl[s], rl[sn]))
            except ValueError:
                pass


def add_swept_ribbon(bm, pts, widths, thickness=0.04, twist_angles=None):
    """Sweep a smooth 3D ribbon with subtle thickness along pts."""
    tangents, normals, binormals = frame_along_curve(pts)
    rings = []
    for idx, p in enumerate(pts):
        w = widths[idx] * 0.5
        th = thickness * 0.5
        ni = normals[idx]
        bi = binormals[idx]
        if twist_angles is not None:
            ang = twist_angles[idx]
            ca, sa = math.cos(ang), math.sin(ang)
            bi, ni = bi * ca + ni * sa, -bi * sa + ni * ca
        # 6-point sleek airfoil-like ribbon cross section
        profile = [
            (-w, 0.0),
            (-w * 0.45, th),
            (w * 0.45, th),
            (w, 0.0),
            (w * 0.45, -th),
            (-w * 0.45, -th),
        ]
        ring = [bm.verts.new(p + bi * lx + ni * lz) for (lx, lz) in profile]
        rings.append(ring)

    n_seg = 6
    for i in range(len(rings) - 1):
        r0 = rings[i]
        r1 = rings[i + 1]
        for s in range(n_seg):
            sn = (s + 1) % n_seg
            try:
                bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
            except ValueError:
                pass

    # Cap ends
    try:
        bm.faces.new(list(reversed(rings[0])))
    except ValueError:
        pass
    try:
        bm.faces.new(rings[-1])
    except ValueError:
        pass


def add_ellipsoid(bm, center, radii, u_seg=12, v_seg=8, rot_euler=(0, 0, 0)):
    ret = bmesh.ops.create_uvsphere(bm, u_segments=u_seg, v_segments=v_seg, radius=1.0)
    verts = ret["verts"]
    mat_rot = Euler(rot_euler, 'XYZ').to_matrix().to_4x4()
    mat_scale = Matrix.Diagonal((radii[0], radii[1], radii[2], 1.0))
    mat_loc = Matrix.Translation(Vector(center))
    bmesh.ops.transform(bm, matrix=mat_loc @ mat_rot @ mat_scale, verts=verts)
    return verts


def add_curved_feather(bm, root, direction, up_vec, length, width, arch=0.18, curl=0.08, segs=7):
    """Sculpt a sleek curved anime feather blade with tapered tip and slight camber."""
    d = direction.normalized()
    u = (up_vec - d * up_vec.dot(d)).normalized()
    side = d.cross(u).normalized()

    rings = []
    for i in range(segs + 1):
        t = i / segs
        # Width profile: swells near 35%, tapers smoothly to pointed tip
        if t < 0.35:
            w = width * (0.38 + 0.62 * math.sin((t / 0.35) * math.pi * 0.5))
        else:
            w = width * math.cos(((t - 0.35) / 0.65) * math.pi * 0.5) ** 0.85
        w = max(0.015, w)
        th = max(0.008, width * 0.09 * (1.0 - t * 0.72))
        z_off = arch * math.sin(t * math.pi) + curl * (t ** 2.4)
        c = root + d * (t * length) + u * z_off
        prof = [
            (-w * 0.5, -th * 0.2),
            (0.0, th * 0.75),
            (w * 0.5, -th * 0.2),
            (0.0, -th * 0.55),
        ]
        ring = [bm.verts.new(c + side * lx + u * lz) for (lx, lz) in prof]
        rings.append(ring)

    for i in range(segs):
        r0 = rings[i]
        r1 = rings[i + 1]
        for s in range(4):
            sn = (s + 1) % 4
            try:
                bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
            except ValueError:
                pass
    try:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    except ValueError:
        pass


def finalize_and_export(glb_filename, base_at_zero=True):
    """
    Center horizontally (X, Y) around 0.
    If base_at_zero=True, snap lowest Z to 0.0 (maps to Y=0 in Y-up glTF).
    If base_at_zero=False (flying creatures), center Z around 0.0 for smooth banking/pitching.
    Export as Y-up glTF (.glb).
    """
    mesh_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    if not mesh_objs:
        raise RuntimeError(f"No mesh objects to export for {glb_filename}")

    min_x = min_y = min_z = 1e9
    max_x = max_y = max_z = -1e9
    total_tris = 0

    for obj in mesh_objs:
        obj.data.update()
        total_tris += sum(max(1, len(p.vertices) - 2) for p in obj.data.polygons)
        for corner in obj.bound_box:
            wc = obj.matrix_world @ Vector(corner)
            min_x = min(min_x, wc.x)
            min_y = min(min_y, wc.y)
            min_z = min(min_z, wc.z)
            max_x = max(max_x, wc.x)
            max_y = max(max_y, wc.y)
            max_z = max(max_z, wc.z)

    cx = (min_x + max_x) * 0.5
    cy = (min_y + max_y) * 0.5
    cz = min_z if base_at_zero else (min_z + max_z) * 0.5
    shift = Vector((-cx, -cy, -cz))

    for obj in mesh_objs:
        obj.location += shift

    bpy.ops.object.select_all(action='DESELECT')
    for obj in mesh_objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_objs[0]

    out_path = os.path.join(OUTPUT_DIR, glb_filename)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format='GLB',
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_materials='EXPORT',
        export_normals=True,
        export_texcoords=True,
    )

    size_kb = os.path.getsize(out_path) / 1024.0
    dims = (max_x - min_x, max_y - min_y, max_z - min_z)
    print(
        f"[EXPORTED] {glb_filename:18s} | size={size_kb:6.1f} KB | tris={total_tris:6d} "
        f"| glTF(W={dims[0]:.2f}m, H={dims[2]:.2f}m, L={dims[1]:.2f}m)"
    )
    return {
        "file": glb_filename,
        "size_kb": size_kb,
        "tris": total_tris,
        "width": dims[0],
        "height": dims[2],
        "length": dims[1],
    }


# ---------------------------------------------------------------------------
# 1. Rồng Thời Lý / Rồng Lạc Việt (dragon-viet.glb, length ~11m, facing +Z)
#    In Blender space, facing -Y maps to +Z in Y-up glTF.
# ---------------------------------------------------------------------------

def build_dragon_viet():
    clear_scene()

    m_jade = make_mat("DV_Jade_Scales", "#1B998B", roughness=0.36, metallic=0.15, specular=0.55)
    m_jade_deep = make_mat("DV_Jade_Deep", "#116B63", roughness=0.40, metallic=0.12)
    m_gold_belly = make_mat("DV_Gold_Belly", "#FFD166", roughness=0.32, metallic=0.45)
    m_gold_fin = make_mat(
        "DV_Gold_Fin",
        "#FFB703",
        roughness=0.28,
        metallic=0.65,
        emission_hex="#FFAA00",
        emission_strength=0.25,
    )
    m_ivory_horn = make_mat("DV_Ivory_Horn", "#FFF4D6", roughness=0.30, metallic=0.20)
    m_crimson = make_mat("DV_Crimson_Accent", "#D62828", roughness=0.42, metallic=0.05)
    m_eye_glow = make_mat(
        "DV_Eye_Glow",
        "#FFF3B0",
        roughness=0.15,
        emission_hex="#FFD166",
        emission_strength=2.6,
    )
    m_pupil = make_mat("DV_Pupil", "#1B1B24", roughness=0.2)
    m_cloud = make_mat(
        "DV_Cloud_Ribbon",
        "#FFF8EA",
        roughness=0.50,
        emission_hex="#FFE8C2",
        emission_strength=0.28,
    )
    m_cloud_gold = make_mat(
        "DV_Cloud_Gold",
        "#FFE5A3",
        roughness=0.35,
        metallic=0.35,
        emission_hex="#FFD166",
        emission_strength=0.35,
    )
    m_pearl = make_mat(
        "DV_Pearl_Wisdom",
        "#FFF9DB",
        roughness=0.12,
        metallic=0.15,
        emission_hex="#FFC933",
        emission_strength=3.2,
    )

    # Sinuous S-curved Vietnamese Imperial Dragon spine (head at u=0 -> -Y, tail at u=1 -> +Y)
    n_spine = 68
    spine_pts = []
    spine_radii = []
    for i in range(n_spine):
        u = i / (n_spine - 1)
        # Y goes from -3.65 (neck) to +4.55 (tail tip) -> total length ~11.0m including head & pearl
        y = -3.65 + u * 8.20
        # Graceful double S-wave in X and vertical undulation in Z
        x = 0.92 * math.sin(u * math.pi * 2.15 + 0.25) * (0.45 + 0.55 * math.sin(u * math.pi))
        z = (
            0.85 * math.cos(u * math.pi * 2.35 - 0.35) * (1.0 - 0.35 * u)
            + 0.42 * (1.0 - u)
        )
        spine_pts.append(Vector((x, y, z)))

        # Radius profile: fuller heroic chest/neck, lithe Lý-dynasty serpentine waist, tapering whip tail
        if u < 0.14:
            r = 0.36 + 0.15 * math.sin((u / 0.14) * math.pi * 0.65)
        elif u < 0.65:
            r = 0.49 - 0.17 * ((u - 0.14) / 0.51)
        else:
            t_tail = (u - 0.65) / 0.35
            r = 0.32 * ((1.0 - t_tail) ** 1.35) + 0.04
        spine_radii.append(r)

    tangents, normals, binormals = frame_along_curve(spine_pts)

    # 1) Main Jade-Emerald Dragon Body with subtle scale-ridge profile
    bm_body = bmesh.new()

    def dragon_profile(ang, r, u):
        # Slightly wider belly, gently keeled spine on top
        keel = 1.0 + 0.12 * max(0.0, math.sin(ang)) ** 3
        belly_flat = 0.88 if math.sin(ang) < -0.35 else 1.0
        lx = r * 0.96 * math.cos(ang)
        lz = r * keel * belly_flat * math.sin(ang)
        return lx, lz

    add_swept_tube(bm_body, spine_pts, spine_radii, n_seg=14, profile_fn=dragon_profile)
    create_mesh_obj("DV_Body_Jade", bm_body, mat=m_jade, smooth=True)

    # 2) Segmented Antique-Gold Belly Plates hugging the ventral curve
    bm_belly = bmesh.new()
    belly_pts = []
    belly_widths = []
    for i in range(n_spine - 3):
        u = i / (n_spine - 1)
        r = spine_radii[i]
        # Offset to underside of body
        p = spine_pts[i] - normals[i] * (r * 0.78)
        # Subtle rhythmic rib bulge
        rib = 1.0 + 0.08 * math.sin(i * 1.9)
        belly_pts.append(p)
        belly_widths.append(r * 1.18 * rib)
    add_swept_ribbon(bm_belly, belly_pts, belly_widths, thickness=0.14)
    create_mesh_obj("DV_Belly_Gold", bm_belly, mat=m_gold_belly, smooth=True)

    # 3) Serrated Golden Dorsal Fin Ridge along the spine + Flame Tail Tuft
    bm_fin = bmesh.new()
    for i in range(2, n_spine - 4):
        u = i / (n_spine - 1)
        p = spine_pts[i]
        ni = normals[i]
        ti = tangents[i]
        bi = binormals[i]
        r = spine_radii[i]
        fin_h = (0.34 if i % 2 == 0 else 0.22) * (0.45 + 0.55 * (1.0 - u * 0.65))
        base_f = p + ni * (r * 0.82) - ti * 0.09
        base_b = p + ni * (r * 0.82) + ti * 0.09
        tip = p + ni * (r * 0.85 + fin_h) + ti * (fin_h * 0.55)
        side_l = p + ni * (r * 0.82 + fin_h * 0.25) - bi * 0.045
        side_r = p + ni * (r * 0.82 + fin_h * 0.25) + bi * 0.045
        v_bf = bm_fin.verts.new(base_f)
        v_bb = bm_fin.verts.new(base_b)
        v_tip = bm_fin.verts.new(tip)
        v_sl = bm_fin.verts.new(side_l)
        v_sr = bm_fin.verts.new(side_r)
        for tri in [
            (v_bf, v_sl, v_tip),
            (v_sl, v_bb, v_tip),
            (v_bb, v_sr, v_tip),
            (v_sr, v_bf, v_tip),
        ]:
            try:
                bm_fin.faces.new(tri)
            except ValueError:
                pass

    # Flowing tail flame plumes at the tip
    tail_p = spine_pts[-1]
    tail_t = tangents[-1]
    tail_n = normals[-1]
    tail_b = binormals[-1]
    for ang_deg, length, w in [(-24, 0.95, 0.22), (0, 1.25, 0.28), (24, 0.95, 0.22), (0, 0.85, 0.20)]:
        ang = math.radians(ang_deg)
        d = (tail_t * math.cos(ang) + tail_b * math.sin(ang) + tail_n * (0.28 if length < 0.9 else 0.08)).normalized()
        add_curved_feather(bm_fin, tail_p - tail_t * 0.1, d, tail_n, length, w, arch=0.14, curl=0.10, segs=6)

    create_mesh_obj("DV_Dorsal_Fin_Gold", bm_fin, mat=m_gold_fin, smooth=True)

    # 4) Expressive Sculpted Vietnamese Dragon Head (facing -Y)
    head_pos = spine_pts[0] + Vector((0.0, -0.35, 0.16))
    bm_head = bmesh.new()
    # Cranium
    add_ellipsoid(bm_head, head_pos + Vector((0, 0.12, 0.12)), (0.42, 0.48, 0.36), u_seg=14, v_seg=10)
    # Upper snout
    add_ellipsoid(bm_head, head_pos + Vector((0, -0.42, 0.06)), (0.31, 0.56, 0.23), u_seg=14, v_seg=10)
    # Upturned Lý-style nasal crest (Mũi Rồng)
    add_ellipsoid(bm_head, head_pos + Vector((0, -0.82, 0.24)), (0.22, 0.24, 0.20), u_seg=10, v_seg=8, rot_euler=(0.45, 0, 0))
    # Prominent brow ridges
    for sgn in (-1, 1):
        add_ellipsoid(
            bm_head,
            head_pos + Vector((sgn * 0.26, -0.14, 0.32)),
            (0.14, 0.26, 0.10),
            u_seg=10,
            v_seg=8,
            rot_euler=(0.15, sgn * -0.25, sgn * 0.2),
        )
        # Cheekbone plates
        add_ellipsoid(
            bm_head,
            head_pos + Vector((sgn * 0.35, 0.06, -0.05)),
            (0.14, 0.28, 0.14),
            u_seg=10,
            v_seg=8,
        )
    # Open lower jaw
    add_ellipsoid(
        bm_head,
        head_pos + Vector((0, -0.38, -0.24)),
        (0.24, 0.46, 0.12),
        u_seg=12,
        v_seg=8,
        rot_euler=(0.24, 0, 0),
    )
    create_mesh_obj("DV_Head_Jade", bm_head, mat=m_jade, smooth=True)

    # Inner crimson mouth & tongue
    bm_mouth = bmesh.new()
    add_ellipsoid(bm_mouth, head_pos + Vector((0, -0.36, -0.10)), (0.18, 0.36, 0.09), u_seg=10, v_seg=6, rot_euler=(0.12, 0, 0))
    create_mesh_obj("DV_Mouth_Crimson", bm_mouth, mat=m_crimson, smooth=True)

    # Glowing amber-gold eyes & pupils
    bm_eye = bmesh.new()
    bm_pup = bmesh.new()
    for sgn in (-1, 1):
        ep = head_pos + Vector((sgn * 0.30, -0.16, 0.19))
        add_ellipsoid(bm_eye, ep, (0.09, 0.11, 0.09), u_seg=10, v_seg=8)
        add_ellipsoid(bm_pup, ep + Vector((sgn * 0.05, -0.06, 0.0)), (0.045, 0.055, 0.055), u_seg=8, v_seg=6)
    create_mesh_obj("DV_Eyes_Glow", bm_eye, mat=m_eye_glow, smooth=True)
    create_mesh_obj("DV_Pupils", bm_pup, mat=m_pupil, smooth=True)

    # Flowing curved ivory-gold horns + fangs
    bm_horns = bmesh.new()
    for sgn in (-1, 1):
        # Main sweeping antler horn
        h_pts = []
        h_rad = []
        for k in range(14):
            t = k / 13.0
            hx = sgn * (0.20 + 0.46 * t + 0.12 * math.sin(t * math.pi))
            hy = 0.08 + 1.45 * t
            hz = 0.34 + 0.62 * math.sin(t * math.pi * 0.72) + 0.18 * t
            h_pts.append(head_pos + Vector((hx, hy, hz)))
            h_rad.append(0.085 * (1.0 - t * 0.82) + 0.015)
        add_swept_tube(bm_horns, h_pts, h_rad, n_seg=8)

        # Secondary upper antler tine
        t_pts = []
        t_rad = []
        base_tine = h_pts[6]
        for k in range(7):
            t = k / 6.0
            t_pts.append(base_tine + Vector((sgn * 0.16 * t, 0.32 * t, 0.42 * t)))
            t_rad.append(0.048 * (1.0 - t * 0.80))
        add_swept_tube(bm_horns, t_pts, t_rad, n_seg=7)

        # Upper fangs
        add_ellipsoid(
            bm_horns,
            head_pos + Vector((sgn * 0.17, -0.68, -0.09)),
            (0.032, 0.035, 0.11),
            u_seg=6,
            v_seg=5,
        )
    create_mesh_obj("DV_Horns_Ivory", bm_horns, mat=m_ivory_horn, smooth=True)

    # Golden Mane & Long Flowing Whiskers (Râu Rồng)
    bm_mane = bmesh.new()
    for sgn in (-1, 1):
        # Flowing whisker sweeping out and back
        w_pts = []
        w_rad = []
        for k in range(18):
            t = k / 17.0
            wx = sgn * (0.24 + 0.95 * math.sin(t * math.pi * 0.82) + 0.25 * t)
            wy = -0.68 - 0.18 * math.sin(t * math.pi) + 1.45 * (t ** 1.3)
            wz = -0.02 + 0.28 * math.sin(t * math.pi * 1.6) - 0.15 * t
            w_pts.append(head_pos + Vector((wx, wy, wz)))
            w_rad.append(0.042 * (1.0 - t * 0.78) + 0.008)
        add_swept_tube(bm_mane, w_pts, w_rad, n_seg=7)

        # Flowing cheek & neck mane tufts
        for m_idx in range(5):
            ang = math.radians(-25 + m_idx * 16)
            root = head_pos + Vector((sgn * (0.34 - 0.03 * m_idx), 0.18 + 0.14 * m_idx, 0.12 - 0.07 * m_idx))
            d = Vector((sgn * 0.42, 0.88, 0.22 * math.sin(ang))).normalized()
            add_curved_feather(bm_mane, root, d, Vector((0, 0, 1)), 0.88, 0.16, arch=0.10, curl=0.06, segs=6)

    # Crown flame mane tuft
    for c_idx in range(3):
        root = head_pos + Vector(((c_idx - 1) * 0.14, 0.24, 0.36))
        d = Vector(((c_idx - 1) * 0.18, 0.92, 0.38)).normalized()
        add_curved_feather(bm_mane, root, d, Vector((0, 0, 1)), 0.96, 0.18, arch=0.12, curl=0.08, segs=6)
    create_mesh_obj("DV_Mane_Whiskers_Gold", bm_mane, mat=m_gold_fin, smooth=True)

    # 5) 4 Stylized Tucked Claws (2 forelimbs, 2 hindlimbs)
    bm_limbs = bmesh.new()
    bm_talons = bmesh.new()
    limb_specs = [
        (11, -1, 1.0),
        (11, 1, 1.0),
        (36, -1, 0.88),
        (36, 1, 0.88),
    ]
    for spine_idx, sgn, sc in limb_specs:
        p = spine_pts[spine_idx]
        ni = normals[spine_idx]
        bi = binormals[spine_idx]
        ti = tangents[spine_idx]
        shoulder = p + bi * (sgn * 0.32 * sc) - ni * (0.18 * sc)
        elbow = shoulder + bi * (sgn * 0.46 * sc) + ti * (0.35 * sc) - ni * (0.32 * sc)
        wrist = elbow + bi * (sgn * 0.18 * sc) - ti * (0.55 * sc) - ni * (0.28 * sc)
        add_swept_tube(bm_limbs, [shoulder, elbow, wrist], [0.16 * sc, 0.12 * sc, 0.095 * sc], n_seg=8)
        # Elbow flame tuft
        add_curved_feather(
            bm_talons,
            elbow,
            (ti * 0.85 + bi * (sgn * 0.45) + ni * 0.25).normalized(),
            ni,
            0.52 * sc,
            0.12 * sc,
            arch=0.08,
            segs=5,
        )
        # 4 spread golden claws
        for c_i in range(4):
            spread = (c_i - 1.5) * 0.26
            c_dir = (-ti * 0.82 + bi * (sgn * 0.25 + spread) - ni * 0.35).normalized()
            c_mid = wrist + c_dir * (0.24 * sc)
            c_tip = c_mid + (c_dir * 0.65 - ni * 0.55).normalized() * (0.18 * sc)
            add_swept_tube(bm_talons, [wrist, c_mid, c_tip], [0.042 * sc, 0.032 * sc, 0.008 * sc], n_seg=6)

    create_mesh_obj("DV_Limbs_Jade", bm_limbs, mat=m_jade_deep, smooth=True)
    create_mesh_obj("DV_Claws_Gold", bm_talons, mat=m_gold_fin, smooth=True)

    # 6) Swirling Pastel-Ivory & Gold Anime Cloud Ribbons orbiting the dragon
    bm_clouds = bmesh.new()
    bm_clouds_gold = bmesh.new()
    ribbon_defs = [
        (0.08, 0.52, 1.0, 1.15, 0.34, bm_clouds),
        (0.28, 0.78, -1.0, 1.05, 0.30, bm_clouds),
        (0.50, 0.92, 1.0, 0.88, 0.24, bm_clouds_gold),
    ]
    for u0, u1, side_sgn, orbit_r, max_w, target_bm in ribbon_defs:
        r_pts = []
        r_w = []
        r_tw = []
        steps = 28
        for k in range(steps):
            t = k / (steps - 1)
            u = u0 + (u1 - u0) * t
            s_idx = min(n_spine - 1, int(u * (n_spine - 1)))
            base_p = spine_pts[s_idx]
            ang = side_sgn * (t * math.pi * 2.1 + 0.5)
            rad = orbit_r * (0.75 + 0.25 * math.sin(t * math.pi))
            off = binormals[s_idx] * (math.cos(ang) * rad) + normals[s_idx] * (math.sin(ang) * rad * 0.65 - 0.18)
            r_pts.append(base_p + off)
            r_w.append(max_w * math.sin(t * math.pi) ** 0.7 + 0.03)
            r_tw.append(t * 2.2 * side_sgn)
        add_swept_ribbon(target_bm, r_pts, r_w, thickness=0.055, twist_angles=r_tw)

    # Curled Lý-style cloud puffs tucked near chest & mid-body
    for puff_idx, side_sgn in [(14, -1), (26, 1), (42, -1)]:
        cp = spine_pts[puff_idx] + binormals[puff_idx] * (side_sgn * 0.92) - normals[puff_idx] * 0.25
        add_ellipsoid(bm_clouds, cp, (0.48, 0.34, 0.20), u_seg=10, v_seg=8)
        add_ellipsoid(bm_clouds, cp + Vector((side_sgn * 0.30, 0.22, 0.08)), (0.30, 0.24, 0.16), u_seg=9, v_seg=7)
        add_ellipsoid(bm_clouds, cp + Vector((-side_sgn * 0.22, -0.18, 0.06)), (0.26, 0.22, 0.14), u_seg=9, v_seg=7)

    create_mesh_obj("DV_Cloud_Ribbons", bm_clouds, mat=m_cloud, smooth=True)
    create_mesh_obj("DV_Cloud_Gold_Accent", bm_clouds_gold, mat=m_cloud_gold, smooth=True)

    # 7) Glowing Golden Pearl of Wisdom (Ngọc Châu) floating right in front of snout
    pearl_pos = head_pos + Vector((0.0, -1.55, 0.12))
    bm_pearl = bmesh.new()
    add_ellipsoid(bm_pearl, pearl_pos, (0.34, 0.34, 0.34), u_seg=16, v_seg=12)
    create_mesh_obj("DV_Pearl_Of_Wisdom", bm_pearl, mat=m_pearl, smooth=True)

    bm_halo = bmesh.new()
    for tilt in [(0.45, 0.30, 0.0), (-0.42, 0.55, 0.4)]:
        ring_pts = []
        ring_rad = []
        rot_m = Euler(tilt, 'XYZ').to_matrix()
        for k in range(25):
            ang = 2.0 * math.pi * k / 24.0
            local_p = Vector((0.56 * math.cos(ang), 0.56 * math.sin(ang), 0.0))
            ring_pts.append(pearl_pos + rot_m @ local_p)
            ring_rad.append(0.028)
        add_swept_tube(bm_halo, ring_pts, ring_rad, n_seg=6, cap_start=False, cap_end=False)
    create_mesh_obj("DV_Pearl_Halo", bm_halo, mat=m_gold_fin, smooth=True)

    return finalize_and_export("dragon-viet.glb", base_at_zero=False)


# ---------------------------------------------------------------------------
# 2. Chim Lạc / Tiên Hạc Âu Cơ (lac-phoenix.glb, wingspan ~8.5m, length ~6.5m, facing +Z)
#    In Blender space, facing -Y maps to +Z in Y-up glTF.
# ---------------------------------------------------------------------------

def build_lac_phoenix():
    clear_scene()

    m_pearl = make_mat(
        "LP_Pearl_White",
        "#FFF8EA",
        roughness=0.35,
        metallic=0.05,
        emission_hex="#FFF3DC",
        emission_strength=0.14,
    )
    m_sakura = make_mat(
        "LP_Sakura_Peach",
        "#FF8FA3",
        roughness=0.38,
        metallic=0.05,
        emission_hex="#FF8FA3",
        emission_strength=0.18,
    )
    m_sakura_soft = make_mat("LP_Sakura_Soft", "#FFC2D1", roughness=0.40)
    m_gold = make_mat(
        "LP_Metallic_Gold",
        "#FFB703",
        roughness=0.25,
        metallic=0.72,
        emission_hex="#FFB703",
        emission_strength=0.22,
    )
    m_rose_gold = make_mat(
        "LP_Rose_Gold",
        "#FF9EAA",
        roughness=0.30,
        metallic=0.45,
        emission_hex="#FF758F",
        emission_strength=0.25,
    )
    m_eye = make_mat("LP_Eye_Dark", "#1F1A24", roughness=0.12)

    # 1) Sleek Teardrop Body & Graceful Arched Crane Neck (pointing -Y)
    bm_body = bmesh.new()
    spine_pts = []
    spine_rad = []
    # From tail base (+1.15) through chest (0) up arched neck to head (-2.10)
    neck_profile = [
        (Vector((0.0, 1.25, 0.05)), 0.14),
        (Vector((0.0, 0.85, 0.08)), 0.30),
        (Vector((0.0, 0.35, 0.06)), 0.44),
        (Vector((0.0, -0.20, 0.02)), 0.46),
        (Vector((0.0, -0.68, 0.08)), 0.34),
        (Vector((0.0, -1.05, 0.24)), 0.20),
        (Vector((0.0, -1.38, 0.46)), 0.14),
        (Vector((0.0, -1.72, 0.62)), 0.125),
        (Vector((0.0, -2.02, 0.64)), 0.16),  # Head
    ]
    # Interpolate smoothly
    for seg in range(len(neck_profile) - 1):
        p0, r0 = neck_profile[seg]
        p1, r1 = neck_profile[seg + 1]
        sub = 4
        for k in range(sub):
            t = k / sub
            spine_pts.append(p0.lerp(p1, t))
            spine_rad.append(r0 * (1 - t) + r1 * t)
    spine_pts.append(neck_profile[-1][0])
    spine_rad.append(neck_profile[-1][1])

    add_swept_tube(bm_body, spine_pts, spine_rad, n_seg=14, squash_z=0.90)
    # Sculpted head crown
    head_c = Vector((0.0, -2.06, 0.65))
    add_ellipsoid(bm_body, head_c, (0.16, 0.24, 0.16), u_seg=12, v_seg=10)
    create_mesh_obj("LP_Body_Pearl", bm_body, mat=m_pearl, smooth=True)

    # Soft peach breast plumage
    bm_breast = bmesh.new()
    add_ellipsoid(bm_breast, Vector((0.0, -0.25, -0.20)), (0.36, 0.68, 0.24), u_seg=12, v_seg=8)
    create_mesh_obj("LP_Breast_Soft", bm_breast, mat=m_sakura_soft, smooth=True)

    # Eyes
    bm_eyes = bmesh.new()
    for sgn in (-1, 1):
        add_ellipsoid(bm_eyes, head_c + Vector((sgn * 0.13, -0.08, 0.04)), (0.042, 0.048, 0.048), u_seg=8, v_seg=6)
    create_mesh_obj("LP_Eyes", bm_eyes, mat=m_eye, smooth=True)

    # Slender Golden Đông Sơn Beak + Sweeping Head Crest + Tucked Crane Legs
    bm_gold = bmesh.new()
    beak_pts = [
        head_c + Vector((0.0, -0.20, 0.01)),
        head_c + Vector((0.0, -0.52, -0.02)),
        head_c + Vector((0.0, -0.84, -0.06)),
    ]
    add_swept_tube(bm_gold, beak_pts, [0.075, 0.042, 0.008], n_seg=8)

    # Golden head crest plumes sweeping gracefully backward
    for idx, (z_lift, length, w) in enumerate([(0.34, 0.85, 0.12), (0.20, 1.05, 0.13), (0.08, 0.78, 0.10)]):
        d = Vector((0.0, 0.92, z_lift)).normalized()
        add_curved_feather(bm_gold, head_c + Vector((0.0, 0.05, 0.11)), d, Vector((0, 0, 1)), length, w, arch=0.14, curl=0.06, segs=6)

    # Tucked slender golden legs streaming straight back
    for sgn in (-1, 1):
        leg_pts = [
            Vector((sgn * 0.16, 0.45, -0.28)),
            Vector((sgn * 0.14, 1.35, -0.30)),
            Vector((sgn * 0.12, 2.25, -0.26)),
        ]
        add_swept_tube(bm_gold, leg_pts, [0.055, 0.032, 0.022], n_seg=7)

    # 2) Wide Layered Swept Anime Wings (wingspan ~8.5m across X: -4.25m to +4.25m)
    bm_wing_pearl = bmesh.new()
    bm_wing_sakura = bmesh.new()

    for sgn in (-1, 1):
        # Main wing spar (leading edge) curving gracefully out with natural gull-wing arch
        spar_pts = []
        spar_rad = []
        n_spar = 18
        for k in range(n_spar):
            t = k / (n_spar - 1)
            wx = sgn * (0.26 + 2.75 * t)
            wy = -0.34 - 0.28 * math.sin(t * math.pi * 0.65) + 0.92 * (t ** 1.6)
            wz = 0.14 + 0.58 * math.sin(t * math.pi * 0.78) - 0.10 * (t ** 2.0)
            spar_pts.append(Vector((wx, wy, wz)))
            spar_rad.append(0.16 * (1.0 - t * 0.72) + 0.028)
        add_swept_tube(bm_wing_pearl, spar_pts, spar_rad, n_seg=10, squash_z=0.55)

        # Golden leading-edge filigree trim
        trim_pts = [p + Vector((0.0, -0.05, 0.05)) for p in spar_pts[:14]]
        trim_rad = [r * 0.40 for r in spar_rad[:14]]
        add_swept_tube(bm_gold, trim_pts, trim_rad, n_seg=7)

        # Tier 1: Inner pearl-white covert feathers
        for i in range(11):
            t = 0.06 + 0.78 * (i / 10.0)
            s_idx = min(n_spar - 1, int(t * (n_spar - 1)))
            root = spar_pts[s_idx] + Vector((0.0, 0.05, 0.03))
            d = Vector((sgn * (0.26 + 0.36 * t), 0.92, -0.06 + 0.08 * t)).normalized()
            flen = 0.95 + 0.28 * math.sin(t * math.pi)
            add_curved_feather(bm_wing_pearl, root, d, Vector((0, 0, 1)), flen, 0.34, arch=0.10, curl=0.04, segs=6)

        # Tier 2: Mid-wing sakura-peach secondary feathers (prominent vibrant tier!)
        for i in range(13):
            t = 0.08 + 0.84 * (i / 12.0)
            s_idx = min(n_spar - 1, int(t * (n_spar - 1)))
            root = spar_pts[s_idx] + Vector((0.0, 0.15, -0.01))
            d = Vector((sgn * (0.32 + 0.48 * t), 0.88 - 0.18 * t, -0.05 + 0.12 * t)).normalized()
            flen = 1.42 + 0.38 * math.sin(t * math.pi * 0.85)
            add_curved_feather(bm_wing_sakura, root, d, Vector((0, 0, 1)), flen, 0.32, arch=0.12, curl=0.08, segs=7)

        # Tier 3: Outer sweeping primary flight feathers (pearl-white inner + golden tips fanning out to ~4.25m)
        for i in range(9):
            t = 0.38 + 0.62 * (i / 8.0)
            s_idx = min(n_spar - 1, int(t * (n_spar - 1)))
            root = spar_pts[s_idx] + Vector((0.0, 0.12, -0.04))
            fan = i / 8.0
            d = Vector((sgn * (0.56 + 0.40 * fan), 0.78 - 0.38 * fan, 0.08 + 0.16 * fan)).normalized()
            flen = 1.38 + 0.38 * math.sin(fan * math.pi * 0.85)
            target = bm_gold if i >= 5 else bm_wing_pearl
            add_curved_feather(target, root, d, Vector((0, 0, 1)), flen, 0.25, arch=0.14, curl=0.18, segs=7)

    create_mesh_obj("LP_Wings_Pearl", bm_wing_pearl, mat=m_pearl, smooth=True)
    create_mesh_obj("LP_Wings_Sakura", bm_wing_sakura, mat=m_sakura, smooth=True)

    # Sakura crest accent plume
    bm_crest_sakura = bmesh.new()
    add_curved_feather(
        bm_crest_sakura,
        head_c + Vector((0.0, 0.08, 0.13)),
        Vector((0.0, 0.90, 0.28)).normalized(),
        Vector((0, 0, 1)),
        0.92,
        0.13,
        arch=0.15,
        curl=0.06,
        segs=6,
    )
    create_mesh_obj("LP_Crest_Sakura", bm_crest_sakura, mat=m_sakura, smooth=True)

    # 3) Long Graceful Flowing Golden-Rose Silk Tail Ribbons trailing behind (+Y)
    bm_tail_rose = bmesh.new()
    bm_tail_pearl = bmesh.new()

    tail_specs = [
        (0.0, 3.05, 0.24, 0.28, 0.0, bm_gold),
        (-0.34, 2.75, 0.21, 0.24, 0.9, bm_tail_rose),
        (0.34, 2.75, 0.21, 0.24, -0.9, bm_tail_rose),
        (-0.62, 2.35, 0.18, 0.20, 1.6, bm_tail_pearl),
        (0.62, 2.35, 0.18, 0.20, -1.6, bm_tail_pearl),
    ]
    for x_spread, length, max_w, wave_amp, phase, target_bm in tail_specs:
        t_pts = []
        t_w = []
        t_tw = []
        steps = 22
        for k in range(steps):
            t = k / (steps - 1)
            tx = x_spread * (0.25 + 1.05 * t) + 0.18 * math.sin(t * math.pi * 2.0 + phase) * t
            ty = 1.05 + length * t
            tz = 0.08 + wave_amp * math.sin(t * math.pi * 2.2 + phase * 0.5) - 0.18 * (t ** 1.6)
            t_pts.append(Vector((tx, ty, tz)))
            # Swell slightly near tip like phoenix feather eye-spot
            w = max_w * (0.55 + 0.45 * math.sin(t * math.pi * 0.85))
            if t > 0.82:
                w *= (1.0 - (t - 0.82) / 0.18) * 0.9 + 0.1
            t_w.append(max(0.02, w))
            t_tw.append(0.35 * math.sin(t * math.pi * 2.0 + phase))
        add_swept_ribbon(target_bm, t_pts, t_w, thickness=0.032, twist_angles=t_tw)

        # Golden teardrop medallion near ribbon tip
        med_p = t_pts[-3]
        add_ellipsoid(bm_gold, med_p, (0.11, 0.18, 0.035), u_seg=10, v_seg=6)

    create_mesh_obj("LP_Gold_Details", bm_gold, mat=m_gold, smooth=True)
    create_mesh_obj("LP_Tail_Rose", bm_tail_rose, mat=m_rose_gold, smooth=True)
    create_mesh_obj("LP_Tail_Pearl", bm_tail_pearl, mat=m_pearl, smooth=True)

    return finalize_and_export("lac-phoenix.glb", base_at_zero=False)


# ---------------------------------------------------------------------------
# 3. Sóng Biển Đông — 50 Xuống Biển (sea-wave.glb, width ~10m, height ~3.2m, base Y=0)
# ---------------------------------------------------------------------------

def add_sculpted_wave_swell(
    bm_water,
    bm_foam,
    center_x,
    center_y,
    width,
    depth,
    height,
    curl_dir=-1.0,
    yaw=0.0,
    skew=0.18,
    seed=0,
):
    """
    Build a dramatic anime/woodblock curling ocean wave swell with a deep concave barrel,
    asymmetric sweeping crest, and sculpted curling foam claws.
    curl_dir=-1.0 curls toward -Y in Blender (+Z in glTF, facing the camera/road!).
    """
    rot_m = Matrix.Rotation(yaw, 3, 'Z')
    origin = Vector((center_x, center_y, 0.0))

    nx = 26
    nu = 18
    grid_front = []
    grid_back = []

    for ix in range(nx + 1):
        tx = ix / nx  # 0..1 along wave width
        # Asymmetric woodblock wave crest: rises faster on one side, sweeps gracefully on the other
        tx_skew = tx ** (1.0 - skew)
        env = math.sin(tx_skew * math.pi) ** 0.78
        crest_mod = 1.0 + 0.11 * math.sin(tx * math.pi * 3.0 + seed)
        local_h = height * env * crest_mod
        local_x = (tx - 0.5) * width
        arc_y = 0.28 * depth * (1.0 - math.sin(tx * math.pi))

        col_f = []
        col_b = []
        for iu in range(nu + 1):
            u = iu / nu  # 0=base, 0.62=crest apex, 1.0=deeply hooked breaking lip
            if u <= 0.62:
                s = u / 0.62
                # Deeply concave scooped wave face rising steeply then leaning forward
                y_prof = -depth * 0.42 * (1.0 - s) ** 1.35 + depth * 0.10 * (s ** 2.0)
                z_prof = local_h * (math.sin(s * math.pi * 0.5) ** 1.05)
                thick = depth * (0.46 * (1.0 - s * 0.78)) * (0.30 + 0.70 * env)
            else:
                # Dramatic woodblock curling hook!
                s = (u - 0.62) / 0.38
                ang = s * math.pi * 1.18
                curl_r = local_h * 0.30
                y_prof = depth * 0.10 + curl_r * math.sin(ang) * 1.25
                z_prof = local_h - curl_r * (1.0 - math.cos(ang)) * 0.88
                thick = max(0.05, depth * 0.11 * (1.0 - s * 0.72) * (0.30 + 0.70 * env))

            pf = origin + rot_m @ Vector((local_x, (y_prof + arc_y) * curl_dir, max(0.0, z_prof)))
            pb = origin + rot_m @ Vector((local_x, (y_prof - thick + arc_y) * curl_dir, max(0.0, z_prof * 0.92)))
            col_f.append(bm_water.verts.new(pf))
            col_b.append(bm_water.verts.new(pb))
        grid_front.append(col_f)
        grid_back.append(col_b)

    for ix in range(nx):
        for iu in range(nu):
            try:
                bm_water.faces.new((grid_front[ix][iu], grid_front[ix + 1][iu], grid_front[ix + 1][iu + 1], grid_front[ix][iu + 1]))
            except ValueError:
                pass
            try:
                bm_water.faces.new((grid_back[ix][iu], grid_back[ix][iu + 1], grid_back[ix + 1][iu + 1], grid_back[ix + 1][iu]))
            except ValueError:
                pass
        try:
            bm_water.faces.new((grid_front[ix][nu], grid_front[ix + 1][nu], grid_back[ix + 1][nu], grid_back[ix][nu]))
            bm_water.faces.new((grid_back[ix][0], grid_back[ix + 1][0], grid_front[ix + 1][0], grid_front[ix][0]))
        except ValueError:
            pass

    for iu in range(nu):
        try:
            bm_water.faces.new((grid_back[0][iu], grid_front[0][iu], grid_front[0][iu + 1], grid_back[0][iu + 1]))
            bm_water.faces.new((grid_front[nx][iu], grid_back[nx][iu], grid_back[nx][iu + 1], grid_front[nx][iu + 1]))
        except ValueError:
            pass

    # Sculpted curling white-foam crest & hooked woodblock foam talons along the breaking lip
    n_foam = 16
    for k in range(n_foam):
        tx = 0.08 + 0.84 * (k / (n_foam - 1))
        tx_skew = tx ** (1.0 - skew)
        env = math.sin(tx_skew * math.pi) ** 0.78
        crest_mod = 1.0 + 0.11 * math.sin(tx * math.pi * 3.0 + seed)
        local_h = height * env * crest_mod
        local_x = (tx - 0.5) * width
        arc_y = 0.28 * depth * (1.0 - math.sin(tx * math.pi))
        curl_r = local_h * 0.30

        # Sculpted foam ribbon puff hugging the breaking crest
        f_pos = origin + rot_m @ Vector((
            local_x,
            (depth * 0.10 + curl_r * 0.98 + arc_y) * curl_dir,
            max(0.16, local_h - curl_r * 0.36),
        ))
        r_f = (0.18 + 0.17 * env) * (0.85 + 0.25 * ((k % 3) / 2.0))
        add_ellipsoid(bm_foam, f_pos, (r_f * 1.30, r_f * 0.90, r_f * 0.78), u_seg=9, v_seg=7)

        # Hooked woodblock foam claw sweeping downward from the crest
        if env > 0.38:
            c_pts = [
                f_pos,
                origin + rot_m @ Vector((
                    local_x + 0.12 * math.sin(k + seed),
                    (depth * 0.10 + curl_r * 1.42 + arc_y) * curl_dir,
                    max(0.12, local_h - curl_r * 0.78),
                )),
                origin + rot_m @ Vector((
                    local_x + 0.18 * math.sin(k + seed),
                    (depth * 0.10 + curl_r * 1.30 + arc_y) * curl_dir,
                    max(0.08, local_h - curl_r * 1.25),
                )),
            ]
            add_swept_tube(bm_foam, c_pts, [r_f * 0.62, r_f * 0.42, 0.035], n_seg=6)


def build_sea_wave():
    clear_scene()

    m_deep = make_mat("SW_Ocean_Deep", "#0B5D75", roughness=0.26, metallic=0.05, specular=0.68)
    m_jade = make_mat("SW_Turquoise_Jade", "#0E7490", roughness=0.22, metallic=0.05, specular=0.72)
    m_aqua = make_mat(
        "SW_Aqua_Crest",
        "#14B8A6",
        roughness=0.20,
        metallic=0.05,
        emission_hex="#14B8A6",
        emission_strength=0.16,
        specular=0.75,
    )
    m_foam = make_mat(
        "SW_White_Foam",
        "#F0FDFA",
        roughness=0.38,
        emission_hex="#E0F7FA",
        emission_strength=0.24,
    )

    bm_deep = bmesh.new()
    bm_jade = bmesh.new()
    bm_aqua = bmesh.new()
    bm_foam = bmesh.new()

    # Sculpted low ocean swell base
    add_ellipsoid(bm_deep, (0.0, 0.15, 0.20), (4.85, 1.95, 0.26), u_seg=18, v_seg=8)
    for v in bm_deep.verts:
        if v.co.z < 0.0:
            v.co.z = 0.0

    # 3 overlapping dramatic woodblock curling ocean swells facing -Y (+Z in glTF)
    add_sculpted_wave_swell(
        bm_jade, bm_foam,
        center_x=-0.55, center_y=0.25,
        width=6.8, depth=2.7, height=3.18,
        curl_dir=-1.0, yaw=-0.06, skew=0.22, seed=1.2,
    )
    add_sculpted_wave_swell(
        bm_aqua, bm_foam,
        center_x=2.35, center_y=-0.45,
        width=5.3, depth=2.1, height=2.28,
        curl_dir=-1.0, yaw=0.14, skew=-0.18, seed=2.8,
    )
    add_sculpted_wave_swell(
        bm_deep, bm_foam,
        center_x=-2.75, center_y=0.85,
        width=4.6, depth=2.0, height=2.15,
        curl_dir=-1.0, yaw=-0.18, skew=0.16, seed=4.5,
    )

    # Stylized swirling water spirals tucked along the front base (-Y)
    for sx, sy, sz, s_rad, s_dir in [
        (-2.85, -1.10, 0.42, 0.52, 1.0),
        (0.30, -1.28, 0.48, 0.58, -1.0),
        (3.30, -1.15, 0.38, 0.46, 1.0),
    ]:
        sp_pts = []
        sp_r = []
        for k in range(18):
            t = k / 17.0
            ang = t * math.pi * 2.5 * s_dir
            rad = s_rad * (1.0 - t * 0.72)
            sp_pts.append(Vector((sx + rad * math.cos(ang), sy - 0.14 * t, sz + rad * math.sin(ang) * 0.72)))
            sp_r.append(0.11 * (1.0 - t * 0.65) + 0.02)
        add_swept_tube(bm_foam, sp_pts, sp_r, n_seg=7)

    # Floating anime spray pearls arcing gracefully in front of the breaking crests
    rng = random.Random(50)
    for k in range(20):
        px = rng.uniform(-4.1, 4.1)
        py = rng.uniform(-1.9, -0.4)
        pz = rng.uniform(1.4, 3.35) * (0.65 + 0.35 * math.cos(px * 0.35))
        pr = rng.uniform(0.07, 0.15)
        add_ellipsoid(bm_foam, (px, py, pz), (pr * 1.15, pr, pr), u_seg=7, v_seg=5)

    create_mesh_obj("SW_Base_Deep", bm_deep, mat=m_deep, smooth=True)
    create_mesh_obj("SW_Main_Jade", bm_jade, mat=m_jade, smooth=True)
    create_mesh_obj("SW_Front_Aqua", bm_aqua, mat=m_aqua, smooth=True)
    create_mesh_obj("SW_Crest_Foam", bm_foam, mat=m_foam, smooth=True)

    return finalize_and_export("sea-wave.glb", base_at_zero=True)


# ---------------------------------------------------------------------------
# 4. Non Cao Phong Châu / Ninh Bình — 50 Lên Non (mountain-peak.glb, W ~14m, H ~13m, base Y=0)
# ---------------------------------------------------------------------------

def add_karst_peak(bm, center_x, center_y, base_rx, base_ry, height, seed=1, n_rad=24, n_h=16, flat_top=False):
    """Sculpt a dramatic painterly Vietnamese Ninh Bình / Phong Châu limestone karst peak."""
    rings = []
    for iz in range(n_h + 1):
        u = iz / n_h  # 0=base, 1=summit
        z = height * u
        # Dramatic tapering limestone spire with natural stepped cliff shoulders
        if u < 0.22:
            scale = 1.0 - 0.24 * (u / 0.22)
        elif u < 0.78:
            t = (u - 0.22) / 0.56
            scale = 0.76 * (1.0 - 0.62 * (t ** 0.92))
        else:
            t = (u - 0.78) / 0.22
            if flat_top:
                scale = 0.29 * (1.0 - 0.42 * t)
            else:
                scale = 0.29 * math.cos(t * math.pi * 0.48)
        scale = max(0.05, scale)

        ring = []
        for ir in range(n_rad):
            ang = 2.0 * math.pi * ir / n_rad
            # Crisp karst limestone ridge fluting (angular crags + vertical fissures)
            flute = (
                1.0
                + 0.22 * math.sin(ang * 3.0 + seed * 1.7 + u * 0.7)
                + 0.14 * math.cos(ang * 5.0 - seed * 2.3 + u * 1.1)
                + 0.08 * math.sin(ang * 7.0 + seed * 0.9)
            )
            # Stepped limestone strata
            terrace = 1.0 + 0.06 * math.sin(u * math.pi * 6.0 + ang * 0.5)
            rx = base_rx * scale * flute * terrace
            ry = base_ry * scale * flute * terrace
            lean_x = 0.42 * math.sin(seed) * (u ** 1.35)
            lean_y = 0.30 * math.cos(seed) * (u ** 1.35)
            # Subtle height variation around ridge crest for organic silhouette
            z_jit = 0.0 if iz == 0 else (0.18 * math.sin(ang * 3.0 + seed) * (u * (1.0 - 0.6 * u)))
            v = bm.verts.new((center_x + lean_x + rx * math.cos(ang), center_y + lean_y + ry * math.sin(ang), max(0.0, z + z_jit)))
            ring.append(v)
        rings.append(ring)

    for iz in range(n_h):
        r0 = rings[iz]
        r1 = rings[iz + 1]
        for ir in range(n_rad):
            irn = (ir + 1) % n_rad
            try:
                bm.faces.new((r0[ir], r0[irn], r1[irn], r1[ir]))
            except ValueError:
                pass

    top_c = bm.verts.new((
        center_x + 0.42 * math.sin(seed),
        center_y + 0.30 * math.cos(seed),
        height + (0.06 if flat_top else 0.45),
    ))
    top_r = rings[-1]
    for ir in range(n_rad):
        irn = (ir + 1) % n_rad
        try:
            bm.faces.new((top_c, top_r[ir], top_r[irn]))
        except ValueError:
            pass

    bot_c = bm.verts.new((center_x, center_y, 0.0))
    bot_r = rings[0]
    for ir in range(n_rad):
        irn = (ir + 1) % n_rad
        try:
            bm.faces.new((bot_c, bot_r[irn], bot_r[ir]))
        except ValueError:
            pass


def add_cumulus_cloud_cluster(bm, center, scale=1.0, seed=0):
    """Add a sculpted multi-puff anime cumulus cloud cluster (never flat discs)."""
    rng = random.Random(seed)
    cx, cy, cz = center
    offsets = [
        (0.0, 0.0, 0.08, 1.0, 0.72, 0.62),
        (-0.78, 0.12, -0.04, 0.72, 0.60, 0.48),
        (0.82, -0.10, -0.02, 0.76, 0.62, 0.50),
        (-0.32, -0.25, 0.24, 0.62, 0.52, 0.48),
        (0.36, 0.18, 0.22, 0.58, 0.50, 0.46),
        (-1.35, 0.05, -0.14, 0.46, 0.42, 0.34),
        (1.42, -0.08, -0.12, 0.48, 0.42, 0.34),
    ]
    for ox, oy, oz, rx, ry, rz in offsets:
        j = 1.0 + rng.uniform(-0.08, 0.08)
        add_ellipsoid(
            bm,
            (cx + ox * scale, cy + oy * scale, cz + oz * scale),
            (rx * scale * j, ry * scale * j, rz * scale * j),
            u_seg=10,
            v_seg=7,
        )


def build_mountain_peak():
    clear_scene()

    m_indigo = make_mat("MP_Teal_Indigo", "#1E4D5C", roughness=0.72)
    m_emerald = make_mat("MP_Emerald_Jade", "#1B7A68", roughness=0.62)
    m_sunlit = make_mat("MP_Sunlit_Cap", "#4EA87E", roughness=0.58)
    m_cloud = make_mat(
        "MP_Pastel_Cloud",
        "#FFF6E8",
        roughness=0.55,
        emission_hex="#FFEAD2",
        emission_strength=0.25,
    )
    m_pav_gold = make_mat(
        "MP_Pavilion_Gold",
        "#FFB703",
        roughness=0.28,
        metallic=0.65,
        emission_hex="#FFB703",
        emission_strength=0.28,
    )
    m_pav_red = make_mat("MP_Pavilion_Crimson", "#B8292F", roughness=0.45)
    m_pav_stone = make_mat("MP_Pavilion_Stone", "#E8DFD1", roughness=0.68)

    bm_indigo = bmesh.new()
    bm_emerald = bmesh.new()
    bm_sunlit = bmesh.new()

    # 1) Main Hero Peak (Emerald-Jade, H=11.4m + summit pavilion up to ~13.0m)
    add_karst_peak(bm_emerald, 0.0, 0.0, base_rx=4.4, base_ry=3.7, height=11.4, seed=1.1, flat_top=True)
    # 2) Left Layered Karst Spire (Deep Teal-Indigo, H=8.8m)
    add_karst_peak(bm_indigo, -3.7, 0.8, base_rx=3.4, base_ry=2.9, height=8.8, seed=2.4)
    # 3) Right Dramatic Karst Spire (Emerald-Jade, H=7.6m)
    add_karst_peak(bm_emerald, 3.8, -0.6, base_rx=3.2, base_ry=2.7, height=7.6, seed=3.8)
    # 4) Sculpted Sunlit Ridge Spurs hugging the main peaks (true peaks, not flat discs!)
    add_karst_peak(bm_sunlit, -1.7, -1.7, base_rx=2.5, base_ry=2.0, height=5.8, seed=4.7, n_rad=18, n_h=12)
    add_karst_peak(bm_sunlit, 1.9, -1.5, base_rx=2.3, base_ry=1.9, height=6.4, seed=5.4, n_rad=18, n_h=12)
    add_karst_peak(bm_indigo, 2.2, 1.7, base_rx=2.8, base_ry=2.2, height=4.9, seed=6.1, n_rad=16, n_h=10)
    add_karst_peak(bm_sunlit, -2.9, -1.2, base_rx=2.0, base_ry=1.7, height=3.9, seed=7.2, n_rad=16, n_h=9)

    # Crisp painterly shading (faceted rock planes on base cliffs, smooth ridges on sunlit hills)
    create_mesh_obj("MP_Peaks_Indigo", bm_indigo, mat=m_indigo, smooth=False)
    create_mesh_obj("MP_Peaks_Emerald", bm_emerald, mat=m_emerald, smooth=False)
    create_mesh_obj("MP_Sunlit_Ridges", bm_sunlit, mat=m_sunlit, smooth=True)

    # 5) Soft Volumetric Drifting Pastel Cloud Bands wrapping mid-height
    bm_clouds = bmesh.new()
    c1_pts = []
    c1_w = []
    for k in range(26):
        t = k / 25.0
        ang = -0.35 + t * math.pi * 1.45
        rad = 4.5 + 0.7 * math.sin(t * math.pi * 2.0)
        c1_pts.append(Vector((rad * math.cos(ang), rad * 0.72 * math.sin(ang), 4.1 + 0.45 * math.sin(t * math.pi * 2.0))))
        c1_w.append(0.85 * math.sin(t * math.pi) ** 0.55 + 0.12)
    add_swept_ribbon(bm_clouds, c1_pts, c1_w, thickness=0.38)

    # Sculpted fluffy anime cumulus clusters nestled along the mist belts
    for idx, (px, py, pz, sc) in enumerate([
        (-3.6, -1.8, 4.2, 1.05),
        (-0.8, -3.1, 4.5, 1.15),
        (2.5, -2.5, 4.3, 1.05),
        (4.1, 0.1, 4.0, 0.90),
        (-2.1, 1.7, 7.1, 0.95),
        (1.6, -1.7, 7.3, 0.98),
    ]):
        add_cumulus_cloud_cluster(bm_clouds, (px, py, pz), scale=sc, seed=300 + idx * 13)

    create_mesh_obj("MP_Cloud_Bands", bm_clouds, mat=m_cloud, smooth=True)

    # 6) Charming Golden-Roofed Vietnamese Hilltop Pavilion at Summit (Z ~ 11.3m -> 13.0m)
    summit_x = 0.42 * math.sin(1.1)
    summit_y = 0.30 * math.cos(1.1)
    summit_z = 11.25

    bm_pstone = bmesh.new()
    ret = bmesh.ops.create_cone(
        bm_pstone, cap_ends=True, cap_tris=False, segments=8, radius1=0.95, radius2=0.82, depth=0.32
    )
    bmesh.ops.translate(bm_pstone, vec=(summit_x, summit_y, summit_z + 0.16), verts=ret["verts"])
    create_mesh_obj("MP_Pavilion_Plinth", bm_pstone, mat=m_pav_stone, smooth=False)

    bm_pred = bmesh.new()
    for ang_deg in (45, 135, 225, 315):
        ang = math.radians(ang_deg)
        px = summit_x + 0.54 * math.cos(ang)
        py = summit_y + 0.54 * math.sin(ang)
        ret = bmesh.ops.create_cone(
            bm_pred, cap_ends=True, cap_tris=False, segments=8, radius1=0.068, radius2=0.060, depth=0.76
        )
        bmesh.ops.translate(bm_pred, vec=(px, py, summit_z + 0.68), verts=ret["verts"])
    create_mesh_obj("MP_Pavilion_Pillars", bm_pred, mat=m_pav_red, smooth=True)

    # Curved upturned Vietnamese pagoda roof (octagonal concave spire)
    bm_pgold = bmesh.new()
    roof_rings = []
    roof_profile = [
        (0.00, 1.28, 0.12),
        (0.22, 1.06, 0.02),
        (0.65, 0.58, 0.32),
        (1.08, 0.18, 0.68),
    ]
    for z_off, rad, extra_z in roof_profile:
        ring = []
        for s in range(8):
            ang = 2.0 * math.pi * s / 8.0 + math.pi / 8.0
            corner_lift = extra_z if (s % 2 == 0) else extra_z * 0.72
            v = bm_pgold.verts.new((
                summit_x + rad * math.cos(ang),
                summit_y + rad * math.sin(ang),
                summit_z + 1.02 + z_off * 0.48 + corner_lift * 0.35,
            ))
            ring.append(v)
        roof_rings.append(ring)

    for i in range(len(roof_rings) - 1):
        r0 = roof_rings[i]
        r1 = roof_rings[i + 1]
        for s in range(8):
            sn = (s + 1) % 8
            try:
                bm_pgold.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
            except ValueError:
                pass
    add_ellipsoid(bm_pgold, (summit_x, summit_y, summit_z + 1.78), (0.11, 0.11, 0.17), u_seg=8, v_seg=6)
    create_mesh_obj("MP_Pavilion_Roof_Gold", bm_pgold, mat=m_pav_gold, smooth=True)

    return finalize_and_export("mountain-peak.glb", base_at_zero=True)


# ---------------------------------------------------------------------------
# 5. Trụ Đèn Hoa Sen Lạc Việt (lotus-pillar.glb, height ~3.2m, base Y=0)
# ---------------------------------------------------------------------------

def add_lotus_petal(bm, center, angle_z, tilt_out, length, width, cup=0.075, segs=6):
    """Sculpt a curved, cupped, pointed lotus petal radiating outward at angle_z."""
    rot_z = Matrix.Rotation(angle_z, 3, 'Z')
    rings = []
    for i in range(segs + 1):
        t = i / segs
        # Petal width swells cleanly then tapers to a graceful lotus point
        w = width * (math.sin(t * math.pi) ** 0.75)
        w = max(0.008, w)
        # Outward radial distance & upward curve
        r_out = length * math.sin(tilt_out) * (t ** 0.92) + 0.06 * math.sin(t * math.pi)
        z_up = length * math.cos(tilt_out) * (t ** 0.88) + 0.04 * (t ** 2.0)
        # Cupping depth
        c_dep = cup * math.sin(t * math.pi)
        th = 0.016 * (1.0 - t * 0.55)

        local_pts = [
            Vector((r_out - c_dep * 0.4, -w * 0.5, z_up)),
            Vector((r_out + c_dep, 0.0, z_up - th)),
            Vector((r_out - c_dep * 0.4, w * 0.5, z_up)),
            Vector((r_out + c_dep - th, 0.0, z_up + th)),
        ]
        ring = [bm.verts.new(center + rot_z @ p) for p in local_pts]
        rings.append(ring)

    for i in range(segs):
        r0 = rings[i]
        r1 = rings[i + 1]
        for s in range(4):
            sn = (s + 1) % 4
            try:
                bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
            except ValueError:
                pass
    try:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    except ValueError:
        pass


def build_lotus_pillar():
    clear_scene()

    m_stone = make_mat("LPil_Carved_Stone", "#E8DFD1", roughness=0.65)
    m_stone_trim = make_mat("LPil_Stone_Trim", "#CBBFA9", roughness=0.60)
    m_crimson = make_mat("LPil_Crimson_Lacquer", "#A61C24", roughness=0.34, metallic=0.08, specular=0.55)
    m_gold = make_mat("LPil_Bronze_Gold", "#FFB703", roughness=0.26, metallic=0.72)
    m_calyx = make_mat("LPil_Jade_Calyx", "#2A9D8F", roughness=0.40)
    m_petal_outer = make_mat(
        "LPil_Lotus_Outer",
        "#FF6B8B",
        roughness=0.34,
        emission_hex="#FF5D8F",
        emission_strength=0.45,
    )
    m_petal_mid = make_mat(
        "LPil_Lotus_Mid",
        "#FFA6B8",
        roughness=0.30,
        emission_hex="#FF9EBB",
        emission_strength=0.85,
    )
    m_petal_inner = make_mat(
        "LPil_Lotus_Inner",
        "#FFE5B4",
        roughness=0.26,
        emission_hex="#FFD166",
        emission_strength=1.35,
    )
    m_core = make_mat(
        "LPil_Lotus_Core",
        "#FFF8DC",
        roughness=0.15,
        emission_hex="#FFC933",
        emission_strength=3.2,
    )

    # 1) Carved Octagonal Stone Pedestal Base (Z = 0 -> 0.68m)
    bm_stone = bmesh.new()
    for r1, r2, h, zc in [
        (0.42, 0.39, 0.16, 0.08),
        (0.35, 0.32, 0.28, 0.30),
        (0.31, 0.22, 0.18, 0.53),
    ]:
        ret = bmesh.ops.create_cone(
            bm_stone, cap_ends=True, cap_tris=False, segments=8, radius1=r1, radius2=r2, depth=h
        )
        bmesh.ops.translate(bm_stone, vec=(0, 0, zc), verts=ret["verts"])
    create_mesh_obj("LPil_Stone_Base", bm_stone, mat=m_stone, smooth=False)

    bm_strim = bmesh.new()
    for r1, r2, h, zc in [
        (0.37, 0.37, 0.05, 0.18),
        (0.33, 0.33, 0.05, 0.45),
    ]:
        ret = bmesh.ops.create_cone(
            bm_strim, cap_ends=True, cap_tris=False, segments=8, radius1=r1, radius2=r2, depth=h
        )
        bmesh.ops.translate(bm_strim, vec=(0, 0, zc), verts=ret["verts"])
    create_mesh_obj("LPil_Stone_Trim", bm_strim, mat=m_stone_trim, smooth=False)

    # 2) Crimson-Lacquer Vietnamese Pillar Shaft (Z = 0.62 -> 2.38m)
    bm_shaft = bmesh.new()
    ret = bmesh.ops.create_cone(
        bm_shaft, cap_ends=True, cap_tris=False, segments=16, radius1=0.145, radius2=0.115, depth=1.76
    )
    bmesh.ops.translate(bm_shaft, vec=(0, 0, 1.50), verts=ret["verts"])
    create_mesh_obj("LPil_Crimson_Shaft", bm_shaft, mat=m_crimson, smooth=True)

    # Decorative Golden Bronze Rings & Ornate Capital Collar
    bm_gold = bmesh.new()
    for zc, rad, h in [
        (0.66, 0.175, 0.08),
        (1.18, 0.152, 0.06),
        (1.82, 0.138, 0.06),
        (2.26, 0.165, 0.08),
    ]:
        ret = bmesh.ops.create_cone(
            bm_gold, cap_ends=True, cap_tris=False, segments=16, radius1=rad, radius2=rad * 0.96, depth=h
        )
        bmesh.ops.translate(bm_gold, vec=(0, 0, zc), verts=ret["verts"])

    # 4 decorative golden scroll brackets beneath the lotus capital
    for s in range(4):
        ang = s * math.pi * 0.5
        rot_z = Matrix.Rotation(ang, 3, 'Z')
        b_pts = [
            rot_z @ Vector((0.12, 0.0, 2.02)),
            rot_z @ Vector((0.24, 0.0, 2.15)),
            rot_z @ Vector((0.27, 0.0, 2.32)),
            rot_z @ Vector((0.18, 0.0, 2.40)),
        ]
        add_swept_tube(bm_gold, b_pts, [0.026, 0.032, 0.028, 0.020], n_seg=7)

    create_mesh_obj("LPil_Gold_Ornaments", bm_gold, mat=m_gold, smooth=True)

    # Jade Lotus Calyx Dish (Đài Sen) at Z = 2.34 -> 2.52m
    bm_calyx = bmesh.new()
    ret = bmesh.ops.create_cone(
        bm_calyx, cap_ends=True, cap_tris=False, segments=16, radius1=0.14, radius2=0.30, depth=0.18
    )
    bmesh.ops.translate(bm_calyx, vec=(0, 0, 2.43), verts=ret["verts"])
    # 8 small jade sepal leaves under the outer petals
    calyx_c = Vector((0.0, 0.0, 2.48))
    for k in range(8):
        add_lotus_petal(bm_calyx, calyx_c, 2.0 * math.pi * k / 8.0 + 0.2, tilt_out=1.22, length=0.36, width=0.15, cup=0.04, segs=5)
    create_mesh_obj("LPil_Jade_Calyx", bm_calyx, mat=m_calyx, smooth=True)

    # 3) Blooming Multi-Petal Glowing Golden-Pink Lotus (Z = 2.50 -> 3.20m)
    lotus_c = Vector((0.0, 0.0, 2.52))

    # Outer ring: 8 wide open sakura-pink petals
    bm_p_out = bmesh.new()
    for k in range(8):
        ang = 2.0 * math.pi * k / 8.0
        add_lotus_petal(bm_p_out, lotus_c, ang, tilt_out=0.92, length=0.52, width=0.28, cup=0.08, segs=6)
    create_mesh_obj("LPil_Lotus_Outer", bm_p_out, mat=m_petal_outer, smooth=True)

    # Middle ring: 8 upright glowing peach-pink petals (staggered)
    bm_p_mid = bmesh.new()
    for k in range(8):
        ang = 2.0 * math.pi * (k + 0.5) / 8.0
        add_lotus_petal(bm_p_mid, lotus_c + Vector((0, 0, 0.04)), ang, tilt_out=0.60, length=0.54, width=0.25, cup=0.07, segs=6)
    create_mesh_obj("LPil_Lotus_Mid", bm_p_mid, mat=m_petal_mid, smooth=True)

    # Inner ring: 6 luminous golden-ivory petals
    bm_p_in = bmesh.new()
    for k in range(6):
        ang = 2.0 * math.pi * k / 6.0
        add_lotus_petal(bm_p_in, lotus_c + Vector((0, 0, 0.07)), ang, tilt_out=0.34, length=0.52, width=0.20, cup=0.055, segs=6)
    create_mesh_obj("LPil_Lotus_Inner", bm_p_in, mat=m_petal_inner, smooth=True)

    # Glowing Golden-Peach Core Orb (Nhị Sen)
    bm_core = bmesh.new()
    add_ellipsoid(bm_core, lotus_c + Vector((0, 0, 0.30)), (0.17, 0.17, 0.21), u_seg=14, v_seg=10)
    create_mesh_obj("LPil_Lotus_Core", bm_core, mat=m_core, smooth=True)

    return finalize_and_export("lotus-pillar.glb", base_at_zero=True)


# ---------------------------------------------------------------------------
# 6. Contact-Sheet Visual Self-Check Render
# ---------------------------------------------------------------------------

def render_contact_sheet():
    clear_scene()
    scene = bpy.context.scene

    engines = [item.identifier for item in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]
    if 'BLENDER_EEVEE_NEXT' in engines:
        scene.render.engine = 'BLENDER_EEVEE_NEXT'
    elif 'BLENDER_EEVEE' in engines:
        scene.render.engine = 'BLENDER_EEVEE'
    else:
        scene.render.engine = 'CYCLES'
        scene.cycles.samples = 16

    scene.render.resolution_x = 1600
    scene.render.resolution_y = 900
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = PREVIEW_PATH

    # Luminous anime sky background
    world = bpy.data.worlds.new("MythicPreviewWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = hex_to_linear("#C4E0FF")
        bg.inputs["Strength"].default_value = 0.90

    # Warm golden sun + soft sky fill
    sun_data = bpy.data.lights.new("MythicSun", type='SUN')
    sun_data.energy = 3.8
    sun_data.color = (1.0, 0.93, 0.82)
    sun_obj = bpy.data.objects.new("MythicSun", sun_data)
    scene.collection.objects.link(sun_obj)
    sun_obj.rotation_euler = Euler((math.radians(46), math.radians(14), math.radians(-36)), 'XYZ')

    fill_data = bpy.data.lights.new("SkyFill", type='AREA')
    fill_data.energy = 1600.0
    fill_data.size = 24.0
    fill_data.color = (0.74, 0.86, 1.0)
    fill_obj = bpy.data.objects.new("SkyFill", fill_data)
    scene.collection.objects.link(fill_obj)
    fill_obj.location = Vector((-16, -20, 14))
    fill_obj.rotation_euler = Euler((math.radians(65), 0, math.radians(-35)), 'XYZ')

    # Clean studio floor
    m_ground = make_mat("PreviewFloor", "#DCE4EC", roughness=0.80)
    bm_g = bmesh.new()
    bmesh.ops.create_grid(bm_g, x_segments=1, y_segments=1, size=70.0)
    create_mesh_obj("Ground", bm_g, mat=m_ground, smooth=False)

    # Showcase all 5 exported GLBs in a well-spaced gallery
    placements = [
        ("dragon-viet.glb", (-8.5, -2.5, 4.2), math.radians(42)),
        ("lac-phoenix.glb", (8.5, -2.5, 5.2), math.radians(-38)),
        ("sea-wave.glb", (-8.5, -9.5, 0.0), math.radians(15)),
        ("mountain-peak.glb", (0.5, 7.5, 0.0), math.radians(-12)),
        ("lotus-pillar.glb", (7.5, -10.0, 0.0), math.radians(0)),
    ]

    for fname, pos, rot_z in placements:
        fpath = os.path.join(OUTPUT_DIR, fname)
        before = set(bpy.context.scene.objects)
        bpy.ops.import_scene.gltf(filepath=fpath)
        imported = [o for o in bpy.context.scene.objects if o not in before]
        roots = [o for o in imported if o.parent is None]
        empty = bpy.data.objects.new(f"Holder_{fname}", None)
        scene.collection.objects.link(empty)
        empty.location = Vector(pos)
        empty.rotation_euler = Euler((0, 0, rot_z), 'XYZ')
        for r in roots:
            r.parent = empty

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 28.0
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = Vector((0.0, -30.5, 13.5))
    direction = Vector((0.0, -1.5, 4.2)) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam_obj

    bpy.ops.render.render(write_still=True)
    print(f"[PREVIEW] Rendered contact sheet to {PREVIEW_PATH}")


def main():
    stats = []
    stats.append(build_dragon_viet())
    stats.append(build_lac_phoenix())
    stats.append(build_sea_wave())
    stats.append(build_mountain_peak())
    stats.append(build_lotus_pillar())
    render_contact_sheet()

    print("\n=== MYTHOLOGY EXPORT SUMMARY ===")
    for s in stats:
        print(
            f"  {s['file']:18s} | {s['size_kb']:6.1f} KB | {s['tris']:6d} tris "
            f"| W={s['width']:.2f}m H={s['height']:.2f}m L={s['length']:.2f}m"
        )


if __name__ == "__main__":
    main()
