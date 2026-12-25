import bpy
import bmesh
import math
import os
from mathutils import Vector, Matrix, Euler

OUTPUT_DIR = r"d:\Tết Âm\public\models"
PREFERRED_PREVIEW_PATH = r"C:\Users\PC\.gemini\antigravity\brain\d607535b-a78b-46c7-a3f7-b3753790084d\scratch\preview-mascots.png"
FALLBACK_PREVIEW_PATH = r"C:\Users\PC\.gemini\antigravity\brain\537c2abf-7c76-4ce9-a669-d95c8ea4c41e\scratch\preview-mascots.png"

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
    roughness=0.38,
    metallic=0.0,
    emission_hex=None,
    emission_strength=0.0,
    specular=0.45,
    coat_weight=0.0,
):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = hex_to_linear(color_hex)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if "Specular IOR Level" in bsdf.inputs:
            bsdf.inputs["Specular IOR Level"].default_value = specular
        if coat_weight > 0.0 and "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = coat_weight
        if emission_hex and emission_strength > 0.0:
            if "Emission Color" in bsdf.inputs:
                bsdf.inputs["Emission Color"].default_value = hex_to_linear(emission_hex)
            if "Emission Strength" in bsdf.inputs:
                bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def create_mesh_obj(name, bm, mat=None, smooth=True):
    mesh = bpy.data.meshes.new(name)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        for p in mesh.polygons:
            p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    if mat is not None:
        obj.data.materials.append(mat)
    return obj


# ---------------------------------------------------------------------------
# Spline & Organic Lofting Helpers
# ---------------------------------------------------------------------------

def sample_catmull_rom(ctrl_pts, steps_per_seg=6):
    """Smooth Catmull-Rom interpolation through 3D control points."""
    pts = [Vector(p) for p in ctrl_pts]
    if len(pts) < 2:
        return pts
    padded = [pts[0] * 2 - pts[1]] + pts + [pts[-1] * 2 - pts[-2]]
    out = []
    for i in range(1, len(padded) - 2):
        p0, p1, p2, p3 = padded[i - 1], padded[i], padded[i + 1], padded[i + 2]
        n = steps_per_seg
        for j in range(n):
            t = j / float(n)
            t2 = t * t
            t3 = t2 * t
            v = 0.5 * (
                (2.0 * p1)
                + (-p0 + p2) * t
                + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
                + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
            )
            out.append(v)
    out.append(pts[-1].copy())
    return out


def interp_scalar_list(vals, steps_per_seg=6):
    """Catmull-Rom smooth interpolation for scalar radii matching sample_catmull_rom."""
    if len(vals) < 2:
        return list(vals)
    padded = [vals[0] * 2 - vals[1]] + list(vals) + [vals[-1] * 2 - vals[-2]]
    out = []
    for i in range(1, len(padded) - 2):
        v0, v1, v2, v3 = padded[i - 1], padded[i], padded[i + 1], padded[i + 2]
        for j in range(steps_per_seg):
            t = j / float(steps_per_seg)
            t2 = t * t
            t3 = t2 * t
            val = 0.5 * (
                (2.0 * v1)
                + (-v0 + v2) * t
                + (2.0 * v0 - 5.0 * v1 + 4.0 * v2 - v3) * t2
                + (-v0 + 3.0 * v1 - 3.0 * v2 + v3) * t3
            )
            out.append(max(0.004, val))
    out.append(max(0.004, vals[-1]))
    return out


def frame_along_curve(pts, up_hint=Vector((0, 0, 1)), up_bias=0.25):
    """Parallel-transport frames (tangent, normal, binormal) along 3D polyline."""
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

    up = up_hint.normalized()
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
            ang = math.acos(max(-1.0, min(1.0, t_prev.dot(t_cur))))
            rot = Matrix.Rotation(ang, 3, axis)
            ni = (rot @ normals[-1]).normalized()
        else:
            ni = normals[-1].copy()
        if up_bias > 0.0:
            proj_up = up - t_cur * up.dot(t_cur)
            if proj_up.length > 0.15:
                proj_up.normalize()
                ni = (ni * (1.0 - up_bias) + proj_up * up_bias).normalized()
        bi = t_cur.cross(ni).normalized()
        ni = bi.cross(t_cur).normalized()
        normals.append(ni)
        binormals.append(bi)
    return tangents, normals, binormals


def _resample_scalars(vals, target_len):
    """Smoothly resample a scalar list to `target_len` entries."""
    if len(vals) == target_len:
        return list(vals)
    if len(vals) == 1:
        return [vals[0]] * target_len
    out = []
    n_src = len(vals) - 1
    for i in range(target_len):
        u = (i / float(max(1, target_len - 1))) * n_src
        idx = int(math.floor(u))
        frac = u - idx
        if idx >= n_src:
            out.append(max(0.004, vals[-1]))
        else:
            v = vals[idx] * (1.0 - frac) + vals[idx + 1] * frac
            out.append(max(0.004, v))
    return out


def add_lofted_tube(
    bm,
    pts,
    rx_list,
    rz_list=None,
    n_seg=14,
    cap_start=True,
    cap_end=True,
    up_hint=Vector((0, 0, 1)),
    up_bias=0.30,
    profile_fn=None,
    twist_list=None,
):
    """Loft a smooth elliptical/custom cross-section tube along 3D points."""
    n_pts = len(pts)
    rx_list = _resample_scalars(rx_list, n_pts)
    if rz_list is None:
        rz_list = rx_list
    else:
        rz_list = _resample_scalars(rz_list, n_pts)
    tangents, normals, binormals = frame_along_curve(pts, up_hint=up_hint, up_bias=up_bias)
    rings = []
    for idx, p in enumerate(pts):
        t_u = idx / float(max(1, n_pts - 1))
        rx = rx_list[idx]
        rz = rz_list[idx]
        ni = normals[idx]
        bi = binormals[idx]
        if twist_list is not None:
            tw = twist_list[idx]
            c_tw, s_tw = math.cos(tw), math.sin(tw)
            ni_r = ni * c_tw + bi * s_tw
            bi_r = -ni * s_tw + bi * c_tw
            ni, bi = ni_r, bi_r

        ring = []
        for s in range(n_seg):
            ang = 2.0 * math.pi * s / n_seg
            if profile_fn is not None:
                lx, lz = profile_fn(ang, rx, rz, t_u)
            else:
                lx = math.cos(ang) * rx
                lz = math.sin(ang) * rz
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
        c_v = bm.verts.new(pts[0] - tangents[0] * min(rx_list[0], rz_list[0]) * 0.28)
        r0 = rings[0]
        for s in range(n_seg):
            sn = (s + 1) % n_seg
            try:
                bm.faces.new((r0[sn], r0[s], c_v))
            except ValueError:
                pass
    if cap_end and len(rings) > 0:
        c_v = bm.verts.new(pts[-1] + tangents[-1] * min(rx_list[-1], rz_list[-1]) * 0.28)
        r_end = rings[-1]
        for s in range(n_seg):
            sn = (s + 1) % n_seg
            try:
                bm.faces.new((r_end[s], r_end[sn], c_v))
            except ValueError:
                pass
    return rings


def add_flame_ribbon(bm, ctrl_pts, width_base, thickness_base, steps=5, n_seg=6, tip_sharpness=1.0):
    """Create a sleek anime-sculpted flame lock / wind ribbon with diamond-crescent profile."""
    pts = sample_catmull_rom(ctrl_pts, steps_per_seg=steps)
    n = len(pts)
    rxs = []
    rzs = []
    for i in range(n):
        t = i / float(max(1, n - 1))
        # Swell quickly near base, taper smoothly to crisp anime flame tip
        if t < 0.22:
            env = 0.55 + 0.45 * math.sin((t / 0.22) * math.pi * 0.5)
        else:
            env = (1.0 - ((t - 0.22) / 0.78)) ** (1.15 * tip_sharpness)
        env = max(0.012, env)
        rxs.append(width_base * env)
        rzs.append(thickness_base * env)

    def flame_prof(ang, rx, rz, t_u):
        # Sleek pinched ridge profile (anime sculpted hair/flame lock)
        c = math.cos(ang)
        s = math.sin(ang)
        # Pinch edges slightly for crisp stylized highlight catch
        lx = c * rx
        lz = s * rz * (1.0 + 0.22 * (1.0 - abs(c)))
        return lx, lz

    add_lofted_tube(
        bm,
        pts,
        rxs,
        rzs,
        n_seg=n_seg,
        cap_start=True,
        cap_end=True,
        up_bias=0.22,
        profile_fn=flame_prof,
    )


def add_ellipsoid(bm, center, radii, rot_euler=(0, 0, 0), u_seg=14, v_seg=10):
    ret = bmesh.ops.create_uvsphere(bm, u_segments=u_seg, v_segments=v_seg, radius=1.0)
    verts = ret["verts"]
    mat_rot = Euler(rot_euler, 'XYZ').to_matrix().to_4x4()
    mat_scale = Matrix.Diagonal((radii[0], radii[1], radii[2], 1.0))
    mat_loc = Matrix.Translation(Vector(center))
    bmesh.ops.transform(bm, matrix=mat_loc @ mat_rot @ mat_scale, verts=verts)
    return verts


def add_torus_ring(bm, center, major_r, minor_rx, minor_rz=None, seg_u=40, seg_v=10, rot_euler=(0, 0, 0)):
    """Create a smooth torus ring centered at `center`."""
    if minor_rz is None:
        minor_rz = minor_rx
    mat_rot = Euler(rot_euler, 'XYZ').to_matrix().to_4x4()
    mat_loc = Matrix.Translation(Vector(center))
    xform = mat_loc @ mat_rot
    rings = []
    for i in range(seg_u):
        u = 2.0 * math.pi * i / seg_u
        cu, su = math.cos(u), math.sin(u)
        ring = []
        for j in range(seg_v):
            v = 2.0 * math.pi * j / seg_v
            cv, sv = math.cos(v), math.sin(v)
            r = major_r + minor_rx * cv
            p = Vector((r * cu, r * su, minor_rz * sv))
            ring.append(bm.verts.new(xform @ p))
        rings.append(ring)
    for i in range(seg_u):
        r0 = rings[i]
        r1 = rings[(i + 1) % seg_u]
        for j in range(seg_v):
            jn = (j + 1) % seg_v
            bm.faces.new((r0[j], r1[j], r1[jn], r0[jn]))
    return rings


def add_cloud_scroll(bm, center, radius_x, radius_y, thickness, rot_z=0.0):
    """Sculpt a stylized Vietnamese/East Asian auspicious cloud scroll cluster."""
    mat = Matrix.Translation(Vector(center)) @ Euler((0, 0, rot_z), 'XYZ').to_matrix().to_4x4()
    puffs = [
        (Vector((0.0, 0.0, 0.04)), (radius_x * 0.56, radius_y * 0.44, thickness * 0.65)),
        (Vector((-radius_x * 0.42, -radius_y * 0.06, -0.02)), (radius_x * 0.36, radius_y * 0.32, thickness * 0.50)),
        (Vector((radius_x * 0.42, -radius_y * 0.04, -0.01)), (radius_x * 0.34, radius_y * 0.30, thickness * 0.48)),
        (Vector((-radius_x * 0.18, radius_y * 0.18, 0.02)), (radius_x * 0.32, radius_y * 0.28, thickness * 0.46)),
        (Vector((radius_x * 0.22, radius_y * 0.16, 0.01)), (radius_x * 0.30, radius_y * 0.26, thickness * 0.44)),
    ]
    for loc, rad in puffs:
        verts = add_ellipsoid(bm, loc, rad, u_seg=10, v_seg=8)
        bmesh.ops.transform(bm, matrix=mat, verts=verts)


def add_lotus_petal(bm, center, yaw, tilt_out=0.52, length=0.42, width=0.22, cup=0.05, segs=6):
    """Sculpt a single curved lotus petal radiating outward from `center`."""
    d = Vector((math.cos(yaw), math.sin(yaw), 0.0))
    side = Vector((-math.sin(yaw), math.cos(yaw), 0.0))
    up = Vector((0.0, 0.0, 1.0))

    rings = []
    for i in range(segs + 1):
        t = i / float(segs)
        w = width * math.sin(t * math.pi) ** 0.72
        w = max(0.012, w)
        th = 0.022 * (1.0 - t * 0.65)
        dist = t * length
        z_lift = dist * math.sin(tilt_out) + cup * math.sin(t * math.pi)
        r_out = dist * math.cos(tilt_out)
        c = Vector(center) + d * r_out + up * z_lift
        prof = [
            (-w * 0.5, th * 0.35),
            (0.0, -cup * 0.55 * math.sin(t * math.pi) + th * 0.6),
            (w * 0.5, th * 0.35),
            (0.0, -th * 0.8),
        ]
        rings.append([bm.verts.new(c + side * lx + up * lz) for (lx, lz) in prof])

    for i in range(segs):
        r0, r1 = rings[i], rings[i + 1]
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


def add_sculpted_ear(bm, base_pos, direction, up_vec, length, width):
    """Sculpt a refined pointed animal ear with subtle inner hollow."""
    d = direction.normalized()
    u = (up_vec - d * up_vec.dot(d)).normalized()
    side = d.cross(u).normalized()

    segs = 6
    rings = []
    for i in range(segs + 1):
        t = i / float(segs)
        if t < 0.32:
            w = width * (0.48 + 0.52 * math.sin((t / 0.32) * math.pi * 0.5))
        else:
            w = width * (1.0 - (t - 0.32) / 0.68) ** 0.85
        w = max(0.010, w)
        th = max(0.008, width * 0.24 * (1.0 - t * 0.72))
        arch = 0.04 * math.sin(t * math.pi)
        c = Vector(base_pos) + d * (t * length) + u * arch
        # Subtle cupped cross-section
        prof = [
            (-w * 0.5, th * 0.25),
            (0.0, -th * 0.15),
            (w * 0.5, th * 0.25),
            (w * 0.32, -th * 0.65),
            (0.0, -th * 0.85),
            (-w * 0.32, -th * 0.65),
        ]
        rings.append([bm.verts.new(c + side * lx + u * lz) for (lx, lz) in prof])

    for i in range(segs):
        r0, r1 = rings[i], rings[i + 1]
        m = len(r0)
        for s in range(m):
            sn = (s + 1) % m
            try:
                bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
            except ValueError:
                pass
    try:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    except ValueError:
        pass


def add_beveled_cylinder(bm, center, r_bot, r_top, height, segs=32, bevel_frac=0.14):
    """Create a clean stepped/beveled disc or cylinder centered on X,Y with bottom at center.z."""
    cx, cy, z0 = center[0], center[1], center[2]
    b = height * bevel_frac
    levels = [
        (z0, r_bot * 0.96),
        (z0 + b, r_bot),
        (z0 + height - b, r_top),
        (z0 + height, r_top * 0.96),
    ]
    rings = []
    for z, r in levels:
        ring = []
        for s in range(segs):
            a = 2.0 * math.pi * s / segs
            ring.append(bm.verts.new(Vector((cx + math.cos(a) * r, cy + math.sin(a) * r, z))))
        rings.append(ring)
    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])


def finalize_and_export(glb_filename, target_height=None):
    """
    Center horizontally (X, Y) around 0, optionally scale uniformly to target_height,
    snap lowest Z to 0.0 (maps to Y=0 in Y-up glTF), and export as Y-up glTF (.glb).
    Models are built facing -Y in Blender so they face +Z in glTF!
    """
    mesh_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    if not mesh_objs:
        raise RuntimeError(f"No mesh objects to export for {glb_filename}")

    def get_bounds():
        mn = Vector((1e9, 1e9, 1e9))
        mx = Vector((-1e9, -1e9, -1e9))
        for obj in mesh_objs:
            obj.data.update()
            for corner in obj.bound_box:
                wc = obj.matrix_world @ Vector(corner)
                mn.x = min(mn.x, wc.x)
                mn.y = min(mn.y, wc.y)
                mn.z = min(mn.z, wc.z)
                mx.x = max(mx.x, wc.x)
                mx.y = max(mx.y, wc.y)
                mx.z = max(mx.z, wc.z)
        return mn, mx

    mn, mx = get_bounds()
    cur_h = mx.z - mn.z
    if target_height is not None and cur_h > 1e-4:
        scale_f = target_height / cur_h
        pivot = Vector(((mn.x + mx.x) * 0.5, (mn.y + mx.y) * 0.5, mn.z))
        for obj in mesh_objs:
            obj.location = (obj.location - pivot) * scale_f
            obj.scale = obj.scale * scale_f
        bpy.context.view_layer.update()
        mn, mx = get_bounds()

    cx = (mn.x + mx.x) * 0.5
    cy = (mn.y + mx.y) * 0.5
    cz = mn.z
    shift = Vector((-cx, -cy, -cz))
    for obj in mesh_objs:
        obj.location += shift
    bpy.context.view_layer.update()

    mn, mx = get_bounds()
    total_tris = sum(
        sum(max(1, len(p.vertices) - 2) for p in o.data.polygons)
        for o in mesh_objs
    )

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
    return {
        "file": glb_filename,
        "size_kb": size_kb,
        "tris": total_tris,
        "width": mx.x - mn.x,
        "length": mx.y - mn.y,
        "height": mx.z - mn.z,
    }


# ---------------------------------------------------------------------------
# 1. Thiên Mã Bính Ngọ 2026 — Celestial Flame Horse (facing -Y -> glTF +Z)
# ---------------------------------------------------------------------------

def build_mascot_horse_2026():
    clear_scene()

    # Materials
    m_crimson = make_mat("Horse_CrimsonLacquer", "#D92B3A", roughness=0.24, metallic=0.12, coat_weight=0.45)
    m_crimson_deep = make_mat("Horse_CrimsonDeep", "#8E1624", roughness=0.30, metallic=0.14)
    m_gold = make_mat("Horse_AntiqueGold", "#FFB703", roughness=0.25, metallic=0.90)
    m_gold_dark = make_mat("Horse_BronzeGold", "#C98212", roughness=0.34, metallic=0.86)
    m_flame_core = make_mat(
        "Horse_FlameGold", "#FFB703", roughness=0.22, metallic=0.12,
        emission_hex="#FFB703", emission_strength=1.45,
    )
    m_flame_outer = make_mat(
        "Horse_FlameVermilion", "#FF4D1A", roughness=0.26, metallic=0.05,
        emission_hex="#FF5511", emission_strength=1.25,
    )
    m_obsidian = make_mat("Horse_EyeAccent", "#1A1216", roughness=0.15, metallic=0.35)
    m_pedestal_stone = make_mat("Horse_PedestalCrimson", "#4A1118", roughness=0.36, metallic=0.25)

    # --- A. Ornate Antique-Gold Sculpted Cloud-Pedestal Disc ---
    bm_ped_gold = bmesh.new()
    bm_ped_dark = bmesh.new()
    bm_ped_glow = bmesh.new()

    # Stepped ceremonial base (Z = 0.0 to 0.44)
    add_beveled_cylinder(bm_ped_gold, (0, 0.15, 0.0), 1.56, 1.48, 0.14, segs=36)
    add_beveled_cylinder(bm_ped_dark, (0, 0.15, 0.13), 1.42, 1.34, 0.16, segs=36)
    add_beveled_cylinder(bm_ped_gold, (0, 0.15, 0.28), 1.36, 1.24, 0.14, segs=36)
    # Glowing ember ring inlaid around the pedestal waist
    add_torus_ring(bm_ped_glow, (0, 0.15, 0.21), 1.39, 0.032, 0.032, seg_u=36, seg_v=8)
    add_torus_ring(bm_ped_gold, (0, 0.15, 0.41), 1.25, 0.045, 0.035, seg_u=36, seg_v=8)

    # 8 sculpted antique-gold auspicious cloud scrolls hugging the pedestal perimeter
    for i in range(8):
        ang = i * (2.0 * math.pi / 8.0) + math.pi / 8.0
        cx = math.cos(ang) * 1.44
        cy = 0.15 + math.sin(ang) * 1.44
        add_cloud_scroll(bm_ped_gold, (cx, cy, 0.18), 0.44, 0.26, 0.20, rot_z=ang + math.pi * 0.5)

    create_mesh_obj("Horse_Pedestal_Gold", bm_ped_gold, mat=m_gold, smooth=True)
    create_mesh_obj("Horse_Pedestal_Base", bm_ped_dark, mat=m_pedestal_stone, smooth=True)
    create_mesh_obj("Horse_Pedestal_Glow", bm_ped_glow, mat=m_flame_core, smooth=True)

    # --- B. Muscular Lofted Equine Body & Arched Neck (Rearing Heroic Pose) ---
    # Rear hooves planted at Y ~ +0.55..+0.82, Z = 0.42; torso rises dynamically toward -Y / +Z
    bm_body = bmesh.new()

    # Spine from croup -> loin -> ribcage -> broad heroic chest -> arched neck -> poll
    torso_ctrl = [
        (0.0, 1.05, 1.88),   # Croup / tail dock
        (0.0, 0.72, 2.02),   # Muscular hindquarters
        (0.0, 0.25, 2.12),   # Tucked waist / loin
        (0.0, -0.26, 2.38),  # Deep ribcage
        (0.0, -0.68, 2.68),  # Broad chest / withers
        (0.0, -0.92, 2.86),  # Front chest point
    ]
    torso_rx = [0.34, 0.50, 0.43, 0.50, 0.52, 0.34]
    torso_rz = [0.36, 0.54, 0.46, 0.58, 0.62, 0.38]

    def equine_torso_prof(ang, rx, rz, t_u):
        c = math.cos(ang)
        s = math.sin(ang)
        # Slightly broader upper back, gently tapered sternum underneath
        w_mod = 1.0 + 0.08 * s
        return c * rx * w_mod, s * rz

    t_pts = sample_catmull_rom(torso_ctrl, steps_per_seg=6)
    t_rx = interp_scalar_list(torso_rx, steps_per_seg=6)
    t_rz = interp_scalar_list(torso_rz, steps_per_seg=6)
    add_lofted_tube(bm_body, t_pts, t_rx, t_rz, n_seg=18, up_bias=0.5, profile_fn=equine_torso_prof)

    # Sculpted muscular chest swells & haunch swells for noble anime horse anatomy
    add_ellipsoid(bm_body, (-0.23, -0.78, 2.58), (0.28, 0.34, 0.36), rot_euler=(0.35, 0.0, 0.18), u_seg=12, v_seg=10)
    add_ellipsoid(bm_body, (0.23, -0.78, 2.58), (0.28, 0.34, 0.36), rot_euler=(0.35, 0.0, -0.18), u_seg=12, v_seg=10)
    add_ellipsoid(bm_body, (-0.27, 0.72, 1.92), (0.31, 0.44, 0.44), rot_euler=(-0.22, 0.0, -0.12), u_seg=12, v_seg=10)
    add_ellipsoid(bm_body, (0.27, 0.72, 1.92), (0.31, 0.44, 0.44), rot_euler=(-0.22, 0.0, 0.12), u_seg=12, v_seg=10)

    # Proudly Arched Equine Neck (graceful S-curve rising from muscular chest to noble poll)
    neck_ctrl = [
        (0.0, -0.52, 2.58),  # Deep chest / withers root
        (0.0, -0.84, 3.04),  # Muscular lower neck sweeping forward
        (0.0, -0.94, 3.52),  # Graceful arched mid-neck
        (0.0, -1.04, 3.92),  # High proud crest arch
        (0.0, -1.20, 4.02),  # Poll (head junction tucked nobly)
    ]
    neck_rx = [0.40, 0.33, 0.26, 0.21, 0.18]
    neck_rz = [0.48, 0.40, 0.33, 0.27, 0.22]

    def neck_prof(ang, rx, rz, t_u):
        c = math.cos(ang)
        s = math.sin(ang)
        # Sleek sculpted dorsal crest ridge
        lz = s * rz * (1.14 if s > 0 else 0.94)
        return c * rx, lz

    n_pts = sample_catmull_rom(neck_ctrl, steps_per_seg=6)
    n_rx = interp_scalar_list(neck_rx, steps_per_seg=6)
    n_rz = interp_scalar_list(neck_rz, steps_per_seg=6)
    add_lofted_tube(bm_body, n_pts, n_rx, n_rz, n_seg=16, up_bias=0.35, profile_fn=neck_prof)

    # --- C. Sculpted Noble Equine Head (Clean Minimalist Anime Silhouette) ---
    # Head angled nobly forward-downward from poll (-1.16, 4.02) toward muzzle (-1.78, 3.48)
    head_ctrl = [
        (0.0, -1.08, 4.00),  # Back of cranium / poll
        (0.0, -1.24, 3.96),  # Forehead / brow
        (0.0, -1.46, 3.78),  # Nasal bridge
        (0.0, -1.68, 3.60),  # Tapered muzzle
        (0.0, -1.79, 3.52),  # Soft noble nose tip
    ]
    head_rx = [0.19, 0.21, 0.15, 0.12, 0.095]
    head_rz = [0.22, 0.25, 0.18, 0.14, 0.105]

    def horse_head_prof(ang, rx, rz, t_u):
        c = math.cos(ang)
        s = math.sin(ang)
        # Sculpted flat-ish forehead/nasal ridge on top, fuller jowl on bottom near back
        top_mod = 0.92 if s > 0 else (1.16 if t_u < 0.45 else 0.95)
        w_mod = 1.06 if (s < 0 and t_u < 0.45) else 1.0
        return c * rx * w_mod, s * rz * top_mod

    h_pts = sample_catmull_rom(head_ctrl, steps_per_seg=5)
    h_rx = interp_scalar_list(head_rx, steps_per_seg=5)
    h_rz = interp_scalar_list(head_rz, steps_per_seg=5)
    add_lofted_tube(bm_body, h_pts, h_rx, h_rz, n_seg=16, up_bias=0.4, profile_fn=horse_head_prof)

    # Sculpted jawline / cheek jowls (subtle, clean)
    add_ellipsoid(bm_body, (-0.11, -1.22, 3.80), (0.11, 0.16, 0.15), rot_euler=(0.35, 0.0, 0.12), u_seg=10, v_seg=8)
    add_ellipsoid(bm_body, (0.11, -1.22, 3.80), (0.11, 0.16, 0.15), rot_euler=(0.35, 0.0, -0.12), u_seg=10, v_seg=8)

    # Alert Pointed Equine Ears
    add_sculpted_ear(bm_body, (-0.12, -1.10, 4.14), Vector((-0.18, -0.22, 0.95)), Vector((0.0, 1.0, 0.0)), 0.34, 0.11)
    add_sculpted_ear(bm_body, (0.12, -1.10, 4.14), Vector((0.18, -0.22, 0.95)), Vector((0.0, 1.0, 0.0)), 0.34, 0.11)

    # --- D. Four Muscular Sculpted Equine Legs + Gilded Hooves ---
    bm_hooves = bmesh.new()
    bm_armor = bmesh.new()

    def build_leg(ctrl_pts, radii, hoof_dir, is_planted=True):
        l_pts = sample_catmull_rom(ctrl_pts, steps_per_seg=5)
        l_r = interp_scalar_list(radii, steps_per_seg=5)
        add_lofted_tube(bm_body, l_pts, l_r, l_r, n_seg=12, up_bias=0.15)
        # Golden fetlock cuff band
        fet_pos = Vector(ctrl_pts[-2])
        add_ellipsoid(bm_armor, fet_pos, (radii[-2] * 1.28, radii[-2] * 1.28, radii[-2] * 0.95), u_seg=12, v_seg=8)
        # Sculpted gilded hoof
        hp = Vector(ctrl_pts[-1])
        if is_planted:
            add_beveled_cylinder(bm_hooves, (hp.x, hp.y, hp.z - 0.04), 0.135, 0.105, 0.16, segs=14, bevel_frac=0.18)
        else:
            # Tilted hoof following pastern angle
            hd = Vector(hoof_dir).normalized()
            hoof_pts = [hp - hd * 0.03, hp + hd * 0.07, hp + hd * 0.14]
            add_lofted_tube(bm_hooves, hoof_pts, [0.105, 0.128, 0.132], [0.105, 0.128, 0.132], n_seg=12, up_bias=0.1)

    # Rear Left Leg (planted firmly on pedestal, Z=0.42)
    build_leg(
        [
            (-0.34, 0.78, 1.88),  # Hip
            (-0.38, 0.62, 1.38),  # Stifle / gaskin
            (-0.40, 0.92, 0.98),  # Hock (angled back cleanly)
            (-0.40, 0.72, 0.58),  # Fetlock
            (-0.40, 0.62, 0.45),  # Hoof
        ],
        [0.24, 0.17, 0.12, 0.095, 0.088],
        (0, -0.4, -1),
        is_planted=True,
    )
    # Rear Right Leg (slightly staggered back for heroic dynamic balance)
    build_leg(
        [
            (0.34, 0.80, 1.88),
            (0.38, 0.72, 1.38),
            (0.40, 1.04, 0.98),
            (0.40, 0.86, 0.58),
            (0.40, 0.76, 0.45),
        ],
        [0.24, 0.17, 0.12, 0.095, 0.088],
        (0, -0.4, -1),
        is_planted=True,
    )

    # Front Left Leg (lifted high & gracefully bent in classic rearing arc!)
    build_leg(
        [
            (-0.33, -0.66, 2.48),  # Shoulder
            (-0.36, -1.12, 2.34),  # Upper arm forward
            (-0.36, -1.48, 2.50),  # Knee lifted high
            (-0.36, -1.30, 2.02),  # Cannon tucked gracefully down-back
            (-0.36, -1.24, 1.86),  # Hoof
        ],
        [0.21, 0.15, 0.115, 0.09, 0.085],
        (0.0, 0.25, -1.0),
        is_planted=False,
    )
    # Front Right Leg (extended dynamically forward-upward, pawing the sky!)
    build_leg(
        [
            (0.33, -0.64, 2.48),
            (0.36, -1.16, 2.52),
            (0.36, -1.62, 2.74),
            (0.36, -1.68, 2.30),
            (0.36, -1.62, 2.12),
        ],
        [0.21, 0.15, 0.115, 0.09, 0.085],
        (0.0, 0.35, -1.0),
        is_planted=False,
    )

    create_mesh_obj("Horse_Body", bm_body, mat=m_crimson, smooth=True)
    create_mesh_obj("Horse_Hooves", bm_hooves, mat=m_gold, smooth=True)

    # --- E. Sleek Minimalist Anime Eye Accents (NO bulging eyeballs!) ---
    bm_eyes = bmesh.new()
    for sx in (-1.0, 1.0):
        # Flush sleek almond eye accent nestled under sculpted brow
        add_ellipsoid(
            bm_eyes,
            (sx * 0.178, -1.31, 3.87),
            (0.022, 0.056, 0.026),
            rot_euler=(0.35, sx * 0.18, sx * -0.28),
            u_seg=10,
            v_seg=8,
        )
        # Golden anime eyeliner / brow crest accent
        add_ellipsoid(
            bm_armor,
            (sx * 0.175, -1.30, 3.90),
            (0.024, 0.068, 0.014),
            rot_euler=(0.32, sx * 0.20, sx * -0.26),
            u_seg=10,
            v_seg=6,
        )
    create_mesh_obj("Horse_EyeAccents", bm_eyes, mat=m_obsidian, smooth=True)

    # --- F. Brushed Antique-Gold Ceremonial Saddle Armor, Peytral & Chamfron ---
    bm_saddle_cloth = bmesh.new()

    # Contoured Saddlecloth draping over mid-back
    for sx in (-1.0, 1.0):
        cloth_pts = sample_catmull_rom([
            (sx * 0.06, 0.12, 2.66),
            (sx * 0.36, 0.10, 2.52),
            (sx * 0.50, 0.14, 2.18),
            (sx * 0.46, 0.18, 1.86),
        ], steps_per_seg=4)
        add_lofted_tube(bm_saddle_cloth, cloth_pts, [0.36, 0.38, 0.35, 0.28], [0.055, 0.05, 0.045, 0.035], n_seg=8, up_bias=0.1)
        # Gold trim border along saddlecloth
        trim_pts = sample_catmull_rom([
            (sx * 0.46, -0.10, 2.02),
            (sx * 0.49, 0.16, 1.84),
            (sx * 0.44, 0.42, 1.92),
        ], steps_per_seg=4)
        add_lofted_tube(bm_armor, trim_pts, [0.042, 0.045, 0.042], [0.042, 0.045, 0.042], n_seg=8, up_bias=0.1)

    # Sculpted Golden Saddle Cantle & Pommel
    pommel_pts = sample_catmull_rom([(-0.34, -0.22, 2.52), (0.0, -0.28, 2.84), (0.34, -0.22, 2.52)], steps_per_seg=5)
    add_lofted_tube(bm_armor, pommel_pts, [0.075, 0.10, 0.075], [0.055, 0.07, 0.055], n_seg=10, up_bias=0.3)
    cantle_pts = sample_catmull_rom([(-0.34, 0.44, 2.34), (0.0, 0.50, 2.60), (0.34, 0.44, 2.34)], steps_per_seg=5)
    add_lofted_tube(bm_armor, cantle_pts, [0.075, 0.095, 0.075], [0.055, 0.07, 0.055], n_seg=10, up_bias=0.3)

    # Heroic Golden Chest Breastplate (Peytral) curving around front chest
    peytral_pts = sample_catmull_rom([
        (-0.46, -0.44, 2.66),
        (-0.34, -0.96, 2.64),
        (0.0, -1.16, 2.74),
        (0.34, -0.96, 2.64),
        (0.46, -0.44, 2.66),
    ], steps_per_seg=5)
    add_lofted_tube(bm_armor, peytral_pts, [0.07, 0.11, 0.14, 0.11, 0.07], [0.06, 0.09, 0.12, 0.09, 0.06], n_seg=10, up_bias=0.3)
    # Central chest medallion jewel
    add_ellipsoid(bm_armor, (0.0, -1.22, 2.74), (0.14, 0.07, 0.16), rot_euler=(0.35, 0, 0), u_seg=12, v_seg=8)

    # Golden Forehead Chamfron Crest Plate
    chamfron_pts = sample_catmull_rom([
        (0.0, -1.20, 4.08),
        (0.0, -1.42, 3.92),
        (0.0, -1.62, 3.74),
    ], steps_per_seg=4)
    add_lofted_tube(bm_armor, chamfron_pts, [0.10, 0.085, 0.045], [0.035, 0.032, 0.02], n_seg=8, up_bias=0.4)

    # Bridle / Rein straps in gold
    for sx in (-1.0, 1.0):
        bridle_pts = sample_catmull_rom([
            (sx * 0.12, -1.64, 3.56),
            (sx * 0.21, -1.32, 3.78),
            (sx * 0.16, -1.10, 4.04),
        ], steps_per_seg=4)
        add_lofted_tube(bm_armor, bridle_pts, [0.022, 0.024, 0.022], [0.022, 0.024, 0.022], n_seg=6, up_bias=0.2)

    create_mesh_obj("Horse_Armor_Gold", bm_armor, mat=m_gold, smooth=True)
    create_mesh_obj("Horse_SaddleCloth", bm_saddle_cloth, mat=m_crimson_deep, smooth=True)

    # --- G. Dramatic Flowing Curved Flame Mane & Comet Flame Tail ---
    bm_flame_gold = bmesh.new()
    bm_flame_orange = bmesh.new()

    # Forelock flame sweeping dynamically upward from between the ears
    add_flame_ribbon(
        bm_flame_gold,
        [(0.0, -1.16, 4.10), (0.0, -1.36, 4.38), (0.04, -1.14, 4.64), (0.08, -0.78, 4.74)],
        width_base=0.12, thickness_base=0.075, steps=5, n_seg=6,
    )

    # 12 layered flowing Flame Mane locks erupting along the arched neck crest
    mane_specs = [
        # (root_y, root_z, x_off, sweep_y, lift_z, width, is_gold)
        (-1.08, 4.06, 0.00, 0.85, 0.56, 0.15, True),
        (-1.02, 3.92, -0.10, 0.92, 0.50, 0.14, False),
        (-1.02, 3.92, 0.10, 0.90, 0.48, 0.14, False),
        (-0.95, 3.74, 0.00, 1.05, 0.48, 0.17, True),
        (-0.90, 3.58, -0.14, 1.02, 0.42, 0.14, False),
        (-0.90, 3.58, 0.14, 1.00, 0.40, 0.14, False),
        (-0.84, 3.38, 0.00, 1.10, 0.36, 0.17, True),
        (-0.78, 3.20, -0.16, 1.04, 0.32, 0.14, False),
        (-0.78, 3.20, 0.16, 1.02, 0.30, 0.14, False),
        (-0.70, 3.00, 0.00, 1.08, 0.28, 0.16, True),
        (-0.62, 2.82, -0.14, 0.95, 0.24, 0.13, False),
        (-0.62, 2.82, 0.14, 0.95, 0.24, 0.13, False),
    ]
    for ry, rz, xo, sy, lz, w, is_gold in mane_specs:
        ctrl = [
            (xo, ry, rz),
            (xo * 1.45, ry + sy * 0.35, rz + lz * 0.45),
            (xo * 1.85, ry + sy * 0.72, rz + lz * 0.72),
            (xo * 1.35, ry + sy * 1.05, rz + lz * 1.08),
        ]
        target_bm = bm_flame_gold if is_gold else bm_flame_orange
        add_flame_ribbon(target_bm, ctrl, width_base=w, thickness_base=w * 0.56, steps=4, n_seg=6)

    # Grand Billowing Flame Comet Tail (10 sweeping plumes erupting from croup dock)
    tail_specs = [
        # (x_spread, mid_y, mid_z, tip_y, tip_z, width, is_gold)
        (0.00, 1.65, 2.15, 2.38, 2.68, 0.24, True),
        (-0.18, 1.68, 2.02, 2.42, 2.46, 0.20, False),
        (0.18, 1.68, 2.02, 2.42, 2.46, 0.20, False),
        (-0.32, 1.60, 1.84, 2.28, 2.15, 0.17, True),
        (0.32, 1.60, 1.84, 2.28, 2.15, 0.17, True),
        (0.00, 1.72, 1.72, 2.46, 1.88, 0.21, False),
        (-0.22, 1.62, 1.54, 2.20, 1.42, 0.16, False),
        (0.22, 1.62, 1.54, 2.20, 1.42, 0.16, False),
        (0.00, 1.54, 1.36, 1.98, 1.06, 0.17, True),
        (0.00, 1.58, 2.32, 2.18, 2.94, 0.16, True),
    ]
    for xs, my, mz, ty, tz, w, is_gold in tail_specs:
        ctrl = [
            (xs * 0.22, 1.05, 1.88),
            (xs * 0.78, 1.38, (1.88 + mz) * 0.52),
            (xs * 1.15, my, mz),
            (xs * 0.90, ty, tz),
        ]
        target_bm = bm_flame_gold if is_gold else bm_flame_orange
        add_flame_ribbon(target_bm, ctrl, width_base=w, thickness_base=w * 0.52, steps=5, n_seg=6)

    # --- H. Swirling Golden Wind Ribbons (Celestial Anime Motion!) ---
    ribbon1 = [
        (-1.32, 0.92, 0.78),
        (-1.46, -0.25, 1.38),
        (-1.12, -1.32, 2.02),
        (0.05, -1.62, 2.38),
        (1.18, -1.08, 2.75),
        (1.38, 0.18, 3.22),
        (0.92, 1.32, 3.68),
    ]
    add_flame_ribbon(bm_flame_gold, ribbon1, width_base=0.13, thickness_base=0.030, steps=6, n_seg=6, tip_sharpness=0.75)

    ribbon2 = [
        (1.26, 0.96, 0.68),
        (1.38, -0.18, 1.18),
        (0.96, -1.28, 1.62),
        (-0.22, -1.52, 1.98),
        (-1.18, -0.78, 2.52),
        (-1.16, 0.58, 3.04),
    ]
    add_flame_ribbon(bm_flame_orange, ribbon2, width_base=0.105, thickness_base=0.026, steps=6, n_seg=6, tip_sharpness=0.75)

    create_mesh_obj("Horse_Flames_Gold", bm_flame_gold, mat=m_flame_core, smooth=True)
    create_mesh_obj("Horse_Flames_Orange", bm_flame_orange, mat=m_flame_outer, smooth=True)

    return finalize_and_export("mascot-horse-2026.glb", target_height=4.8)


# ---------------------------------------------------------------------------
# 2. Linh Dương Đinh Mùi 2027 — Golden Celestial Goat (facing -Y -> glTF +Z)
# ---------------------------------------------------------------------------

def build_mascot_goat_2027():
    clear_scene()

    # Materials
    m_ivory = make_mat("Goat_PearlescentIvory", "#FFF8EA", roughness=0.26, metallic=0.08, coat_weight=0.35)
    m_jade = make_mat("Goat_JadeEmerald", "#1B998B", roughness=0.30, metallic=0.14, coat_weight=0.30)
    m_jade_deep = make_mat("Goat_JadeDeep", "#0F5E56", roughness=0.36, metallic=0.18)
    m_gold = make_mat("Goat_AntiqueGold", "#FFB703", roughness=0.23, metallic=0.92)
    m_gold_silk = make_mat("Goat_SpunGold", "#FFD166", roughness=0.32, metallic=0.68)
    m_halo_glow = make_mat(
        "Goat_CelestialHalo", "#FFB703", roughness=0.18, metallic=0.25,
        emission_hex="#FFC43D", emission_strength=1.45,
    )
    m_jade_glow = make_mat(
        "Goat_JadeGlow", "#34D399", roughness=0.22, metallic=0.10,
        emission_hex="#34D399", emission_strength=1.4,
    )
    m_obsidian = make_mat("Goat_EyeAccent", "#1B1A18", roughness=0.16, metallic=0.35)

    # --- A. Lotus-Carved Jade-and-Gold Cloud Pedestal ---
    bm_ped_jade = bmesh.new()
    bm_ped_gold = bmesh.new()
    bm_ped_glow = bmesh.new()

    add_beveled_cylinder(bm_ped_gold, (0, 0.0, 0.0), 1.54, 1.46, 0.13, segs=36)
    add_beveled_cylinder(bm_ped_jade, (0, 0.0, 0.12), 1.40, 1.32, 0.18, segs=36)
    add_beveled_cylinder(bm_ped_gold, (0, 0.0, 0.29), 1.34, 1.22, 0.13, segs=36)
    add_torus_ring(bm_ped_glow, (0, 0.0, 0.21), 1.37, 0.028, 0.028, seg_u=36, seg_v=8)
    add_torus_ring(bm_ped_gold, (0, 0.0, 0.41), 1.24, 0.04, 0.032, seg_u=36, seg_v=8)

    # 12 carved golden lotus petals crowning the pedestal rim
    for i in range(12):
        ang = i * (2.0 * math.pi / 12.0)
        add_lotus_petal(
            bm_ped_gold,
            (math.cos(ang) * 1.18, math.sin(ang) * 1.18, 0.34),
            ang,
            tilt_out=0.56,
            length=0.46,
            width=0.28,
            cup=0.06,
            segs=5,
        )
    # 6 auspicious jade-and-gold cloud scrolls around base
    for i in range(6):
        ang = i * (2.0 * math.pi / 6.0) + math.pi / 6.0
        add_cloud_scroll(
            bm_ped_jade,
            (math.cos(ang) * 1.46, math.sin(ang) * 1.46, 0.14),
            0.40, 0.24, 0.18, rot_z=ang + math.pi * 0.5,
        )

    create_mesh_obj("Goat_Pedestal_Jade", bm_ped_jade, mat=m_jade_deep, smooth=True)
    create_mesh_obj("Goat_Pedestal_Gold", bm_ped_gold, mat=m_gold, smooth=True)
    create_mesh_obj("Goat_Pedestal_Glow", bm_ped_glow, mat=m_jade_glow, smooth=True)

    # --- B. Graceful Lofted Caprine Body & Upright Regal Neck ---
    bm_body = bmesh.new()

    # Serene, poised standing heroic stance (level graceful back, proud lifted chest)
    torso_ctrl = [
        (0.0, 0.92, 1.96),   # Croup / rump
        (0.0, 0.56, 2.02),   # Hindquarters
        (0.0, 0.06, 1.98),   # Slender waist
        (0.0, -0.44, 2.06),  # Ribcage
        (0.0, -0.82, 2.22),  # Proud lifted chest
        (0.0, -1.00, 2.32),  # Chest point
    ]
    torso_rx = [0.28, 0.42, 0.36, 0.42, 0.43, 0.28]
    torso_rz = [0.30, 0.46, 0.40, 0.48, 0.50, 0.32]

    t_pts = sample_catmull_rom(torso_ctrl, steps_per_seg=6)
    t_rx = interp_scalar_list(torso_rx, steps_per_seg=6)
    t_rz = interp_scalar_list(torso_rz, steps_per_seg=6)
    add_lofted_tube(bm_body, t_pts, t_rx, t_rz, n_seg=18, up_bias=0.5)

    # Subtle chest & haunch sculptural fullness
    add_ellipsoid(bm_body, (-0.19, -0.82, 2.16), (0.22, 0.28, 0.30), rot_euler=(0.25, 0, 0.15), u_seg=12, v_seg=8)
    add_ellipsoid(bm_body, (0.19, -0.82, 2.16), (0.22, 0.28, 0.30), rot_euler=(0.25, 0, -0.15), u_seg=12, v_seg=8)
    add_ellipsoid(bm_body, (-0.23, 0.58, 1.92), (0.25, 0.36, 0.36), rot_euler=(-0.15, 0, -0.10), u_seg=12, v_seg=8)
    add_ellipsoid(bm_body, (0.23, 0.58, 1.92), (0.25, 0.36, 0.36), rot_euler=(-0.15, 0, 0.10), u_seg=12, v_seg=8)

    # Slender Upright Regal Neck
    neck_ctrl = [
        (0.0, -0.68, 2.24),
        (0.0, -0.84, 2.66),
        (0.0, -0.94, 3.06),
        (0.0, -1.00, 3.38),
        (0.0, -1.06, 3.52),
    ]
    neck_rx = [0.30, 0.24, 0.20, 0.17, 0.155]
    neck_rz = [0.35, 0.28, 0.23, 0.20, 0.18]
    n_pts = sample_catmull_rom(neck_ctrl, steps_per_seg=6)
    n_rx = interp_scalar_list(neck_rx, steps_per_seg=6)
    n_rz = interp_scalar_list(neck_rz, steps_per_seg=6)
    add_lofted_tube(bm_body, n_pts, n_rx, n_rz, n_seg=16, up_bias=0.35)

    # --- C. Sculpted Noble Caprine Head (Distinct Triangular Goat Profile!) ---
    # Shorter, more refined triangular profile than the horse, held serenely level
    head_ctrl = [
        (0.0, -0.98, 3.54),  # Cranium / horn base
        (0.0, -1.16, 3.52),  # Forehead
        (0.0, -1.38, 3.38),  # Slender straight nasal bridge
        (0.0, -1.56, 3.24),  # Delicate tapered muzzle
        (0.0, -1.64, 3.18),  # Refined nose tip
    ]
    head_rx = [0.18, 0.20, 0.125, 0.088, 0.068]
    head_rz = [0.20, 0.22, 0.15, 0.105, 0.075]

    def goat_head_prof(ang, rx, rz, t_u):
        c = math.cos(ang)
        s = math.sin(ang)
        # Clean triangular caprine face: broader forehead, narrow tapered chin
        w_mod = 1.08 if s > 0 else 0.86
        return c * rx * w_mod, s * rz

    h_pts = sample_catmull_rom(head_ctrl, steps_per_seg=5)
    h_rx = interp_scalar_list(head_rx, steps_per_seg=5)
    h_rz = interp_scalar_list(head_rz, steps_per_seg=5)
    add_lofted_tube(bm_body, h_pts, h_rx, h_rz, n_seg=16, up_bias=0.4, profile_fn=goat_head_prof)

    # Characteristic Goat Ears (flaring gracefully outward & slightly downward below the horns!)
    add_sculpted_ear(bm_body, (-0.15, -1.04, 3.54), Vector((-0.88, -0.18, 0.28)), Vector((0.0, 0.0, 1.0)), 0.34, 0.115)
    add_sculpted_ear(bm_body, (0.15, -1.04, 3.54), Vector((0.88, -0.18, 0.28)), Vector((0.0, 0.0, 1.0)), 0.34, 0.115)

    # Short Graceful Upturned Goat Tail (distinct from Horse's long comet tail!)
    tail_pts = sample_catmull_rom([
        (0.0, 0.94, 1.98),
        (0.0, 1.16, 2.06),
        (0.0, 1.28, 2.24),
        (0.0, 1.24, 2.38),
    ], steps_per_seg=4)
    add_lofted_tube(bm_body, tail_pts, [0.11, 0.12, 0.085, 0.03], [0.11, 0.13, 0.095, 0.03], n_seg=10, up_bias=0.3)

    # --- D. Four Slender Caprine Legs + Gilded Hooves ---
    bm_hooves = bmesh.new()
    bm_gold_trim = bmesh.new()

    def build_goat_leg(ctrl_pts, radii, is_planted=True):
        l_pts = sample_catmull_rom(ctrl_pts, steps_per_seg=5)
        l_r = interp_scalar_list(radii, steps_per_seg=5)
        add_lofted_tube(bm_body, l_pts, l_r, l_r, n_seg=12, up_bias=0.15)
        # Delicate gold ankle bangle
        add_ellipsoid(bm_gold_trim, ctrl_pts[-2], (radii[-2] * 1.32, radii[-2] * 1.32, radii[-2] * 0.85), u_seg=10, v_seg=8)
        hp = Vector(ctrl_pts[-1])
        if is_planted:
            # Refined cloven-style gilded hoof
            add_beveled_cylinder(bm_hooves, (hp.x, hp.y, hp.z - 0.04), 0.115, 0.085, 0.14, segs=12, bevel_frac=0.20)
        else:
            hoof_pts = [hp + Vector((0, 0, 0.04)), hp + Vector((0, -0.02, -0.05)), hp + Vector((0, -0.04, -0.11))]
            add_lofted_tube(bm_hooves, hoof_pts, [0.085, 0.108, 0.112], [0.085, 0.108, 0.112], n_seg=12, up_bias=0.1)

    # Rear Left Leg (planted)
    build_goat_leg(
        [(-0.28, 0.62, 1.88), (-0.31, 0.56, 1.36), (-0.32, 0.78, 0.96), (-0.32, 0.68, 0.56), (-0.32, 0.62, 0.45)],
        [0.19, 0.135, 0.095, 0.075, 0.070],
        is_planted=True,
    )
    # Rear Right Leg (planted, subtly staggered)
    build_goat_leg(
        [(0.28, 0.64, 1.88), (0.31, 0.62, 1.36), (0.32, 0.84, 0.96), (0.32, 0.74, 0.56), (0.32, 0.68, 0.45)],
        [0.19, 0.135, 0.095, 0.075, 0.070],
        is_planted=True,
    )
    # Front Left Leg (planted firmly forward)
    build_goat_leg(
        [(-0.27, -0.72, 2.02), (-0.29, -0.76, 1.48), (-0.30, -0.74, 1.00), (-0.30, -0.76, 0.56), (-0.30, -0.80, 0.45)],
        [0.175, 0.125, 0.092, 0.075, 0.070],
        is_planted=True,
    )
    # Front Right Leg (poised gracefully in serene ceremonial step)
    build_goat_leg(
        [(0.27, -0.70, 2.02), (0.30, -0.92, 1.56), (0.31, -1.16, 1.24), (0.31, -1.04, 0.86), (0.31, -0.98, 0.72)],
        [0.175, 0.125, 0.092, 0.075, 0.070],
        is_planted=False,
    )

    create_mesh_obj("Goat_Body_Ivory", bm_body, mat=m_ivory, smooth=True)
    create_mesh_obj("Goat_Hooves_Gold", bm_hooves, mat=m_gold, smooth=True)

    # --- E. Serene Minimalist Anime Eye Accents (NO creepy bulging eyeballs!) ---
    bm_eyes = bmesh.new()
    for sx in (-1.0, 1.0):
        add_ellipsoid(
            bm_eyes,
            (sx * 0.165, -1.24, 3.44),
            (0.020, 0.052, 0.022),
            rot_euler=(0.24, sx * 0.16, sx * -0.25),
            u_seg=10,
            v_seg=8,
        )
        add_ellipsoid(
            bm_gold_trim,
            (sx * 0.162, -1.23, 3.465),
            (0.022, 0.062, 0.012),
            rot_euler=(0.22, sx * 0.18, sx * -0.24),
            u_seg=10,
            v_seg=6,
        )
    create_mesh_obj("Goat_EyeAccents", bm_eyes, mat=m_obsidian, smooth=True)

    # --- F. Grand Sweeping Spiral Antique-Gold Horns (Signature Silhouette!) ---
    bm_horns = bmesh.new()
    for sx in (-1.0, 1.0):
        # Majestic 3D sweeping spiral curve: rises high from forehead, sweeps back & flares wide outward, then curls gracefully into a celestial spiral tip!
        horn_pts = []
        horn_r = []
        n_steps = 42
        for i in range(n_steps + 1):
            t = i / float(n_steps)
            # Sweeping double-arc spiral: rise -> sweep back -> flare wide out -> curl gracefully forward-upward at tips
            x = sx * (0.095 + 0.68 * (t ** 1.05) + 0.24 * math.sin(t * math.pi * 1.45))
            y = -1.08 + 1.08 * math.sin(t * math.pi * 0.68) - 0.42 * (t ** 2.6)
            z = 3.64 + 1.02 * math.sin(t * math.pi * 0.80) + 0.20 * math.sin(t * math.pi * 1.8) * (t ** 1.5)
            horn_pts.append(Vector((x, y, z)))
            # Smooth taper + sculpted goat-horn annuli (circumferential ridges!)
            base_r = 0.11 * ((1.0 - t * 0.87) ** 0.86)
            ridge = 1.0 + 0.12 * math.sin(t * math.pi * 26.0) * (1.0 - t * 0.60)
            horn_r.append(max(0.014, base_r * ridge))

        add_lofted_tube(bm_horns, horn_pts, horn_r, horn_r, n_seg=12, cap_start=True, cap_end=True, up_bias=0.18)

    create_mesh_obj("Goat_SpiralHorns_Gold", bm_horns, mat=m_gold, smooth=True)

    # --- G. Silky Golden Chin Beard Tuft & Tail Tip ---
    bm_beard = bmesh.new()
    beard_specs = [
        # (x_off, mid_y, mid_z, tip_y, tip_z, width)
        (0.00, -1.56, 2.86, -1.48, 2.48, 0.088),
        (-0.05, -1.52, 2.90, -1.42, 2.60, 0.068),
        (0.05, -1.52, 2.90, -1.42, 2.60, 0.068),
        (-0.08, -1.44, 2.98, -1.34, 2.74, 0.052),
        (0.08, -1.44, 2.98, -1.34, 2.74, 0.052),
    ]
    for xo, my, mz, ty, tz, w in beard_specs:
        ctrl = [
            (xo * 0.6, -1.48, 3.16),
            (xo * 0.9, my, mz),
            (xo * 1.1, ty, tz),
        ]
        add_flame_ribbon(bm_beard, ctrl, width_base=w, thickness_base=w * 0.72, steps=4, n_seg=6, tip_sharpness=1.1)

    # Silky golden tuft on upturned tail tip
    add_flame_ribbon(
        bm_beard,
        [(0.0, 1.24, 2.28), (0.0, 1.32, 2.44), (0.0, 1.24, 2.62)],
        width_base=0.075, thickness_base=0.055, steps=4, n_seg=6,
    )
    # Soft golden mane crest tuft at back of neck
    for i in range(4):
        f = i / 3.0
        add_flame_ribbon(
            bm_beard,
            [(0.0, -0.94 + f * 0.16, 3.40 - f * 0.32), (0.0, -0.74 + f * 0.18, 3.30 - f * 0.30), (0.0, -0.58 + f * 0.18, 3.16 - f * 0.28)],
            width_base=0.08, thickness_base=0.045, steps=4, n_seg=6,
        )

    create_mesh_obj("Goat_BeardAndTufts_Gold", bm_beard, mat=m_gold_silk, smooth=True)

    # --- H. Ceremonial Jade-Emerald & Antique-Gold Brocade Mantle ---
    bm_mantle = bmesh.new()

    for sx in (-1.0, 1.0):
        # Draped jade brocade saddle mantle hugging flanks gracefully
        mantle_pts = sample_catmull_rom([
            (sx * 0.05, 0.02, 2.42),
            (sx * 0.32, 0.02, 2.34),
            (sx * 0.44, 0.04, 2.02),
            (sx * 0.42, 0.06, 1.66),
            (sx * 0.38, 0.08, 1.46),
        ], steps_per_seg=4)
        add_lofted_tube(
            bm_mantle,
            mantle_pts,
            [0.54, 0.56, 0.52, 0.44, 0.34],
            [0.055, 0.050, 0.045, 0.040, 0.032],
            n_seg=10,
            up_bias=0.1,
        )
        # Antique-gold brocade border along bottom & front/back edges of mantle
        border_pts = sample_catmull_rom([
            (sx * 0.42, -0.34, 1.66),
            (sx * 0.40, 0.06, 1.44),
            (sx * 0.40, 0.46, 1.64),
        ], steps_per_seg=5)
        add_lofted_tube(bm_gold_trim, border_pts, [0.042, 0.048, 0.042], [0.042, 0.048, 0.042], n_seg=8, up_bias=0.1)

        # Ceremonial golden tassels hanging cleanly at mantle corners
        for ty in (-0.28, 0.06, 0.38):
            tz_top = 1.56 if abs(ty) > 0.1 else 1.42
            add_ellipsoid(bm_gold_trim, (sx * 0.42, ty, tz_top - 0.10), (0.036, 0.036, 0.095), u_seg=8, v_seg=6)

    # Jade-and-Gold Ceremonial Collar / Breast Medallion
    collar_pts = sample_catmull_rom([
        (-0.36, -0.58, 2.36),
        (-0.28, -0.96, 2.30),
        (0.0, -1.12, 2.26),
        (0.28, -0.96, 2.30),
        (0.36, -0.58, 2.36),
    ], steps_per_seg=5)
    add_lofted_tube(bm_mantle, collar_pts, [0.075, 0.095, 0.11, 0.095, 0.075], [0.05, 0.065, 0.075, 0.065, 0.05], n_seg=8, up_bias=0.3)
    add_ellipsoid(bm_gold_trim, (0.0, -1.18, 2.24), (0.14, 0.06, 0.15), rot_euler=(0.25, 0, 0), u_seg=12, v_seg=8)
    add_ellipsoid(bm_mantle, (0.0, -1.21, 2.24), (0.085, 0.045, 0.095), rot_euler=(0.25, 0, 0), u_seg=10, v_seg=8)

    # Serene Floating Celestial Jade-Gold Silk Sash behind shoulders
    sash_pts = [
        (-1.12, 0.55, 2.35),
        (-0.92, -0.18, 2.75),
        (-0.36, -0.52, 3.05),
        (0.36, -0.52, 3.05),
        (0.92, -0.18, 2.75),
        (1.12, 0.55, 2.35),
    ]
    add_flame_ribbon(bm_mantle, sash_pts, width_base=0.10, thickness_base=0.025, steps=6, n_seg=6, tip_sharpness=0.6)

    create_mesh_obj("Goat_Mantle_Jade", bm_mantle, mat=m_jade, smooth=True)
    create_mesh_obj("Goat_Trim_Gold", bm_gold_trim, mat=m_gold, smooth=True)

    # --- I. Floating Glowing Circular Golden Celestial Halo Ring ---
    bm_halo = bmesh.new()
    halo_center = Vector((0.0, -0.62, 3.68))
    # Tilted slightly backward to frame head & sweeping horns like a divine anime nimbus
    halo_rot = (math.radians(82), 0.0, 0.0)
    add_torus_ring(bm_halo, halo_center, 0.96, 0.048, 0.036, seg_u=44, seg_v=10, rot_euler=halo_rot)
    add_torus_ring(bm_halo, halo_center, 0.80, 0.022, 0.020, seg_u=40, seg_v=8, rot_euler=halo_rot)

    # 12 delicate radial golden sun-ray / lotus finials around the outer halo ring
    halo_mat = Matrix.Translation(halo_center) @ Euler(halo_rot, 'XYZ').to_matrix().to_4x4()
    for i in range(12):
        ang = i * (2.0 * math.pi / 12.0)
        r_in = 0.96
        r_out = 1.15 if (i % 2 == 0) else 1.08
        p_mid = Vector((math.cos(ang) * ((r_in + r_out) * 0.5), math.sin(ang) * ((r_in + r_out) * 0.5), 0.0))
        verts = add_ellipsoid(bm_halo, p_mid, ((r_out - r_in) * 0.58, 0.032, 0.024), rot_euler=(0, 0, ang), u_seg=8, v_seg=6)
        bmesh.ops.transform(bm_halo, matrix=halo_mat, verts=verts)

    create_mesh_obj("Goat_CelestialHalo", bm_halo, mat=m_halo_glow, smooth=True)

    return finalize_and_export("mascot-goat-2027.glb", target_height=4.6)


# ---------------------------------------------------------------------------
# 3. Studio Preview Render (Side-by-Side Visual Self-Check)
# ---------------------------------------------------------------------------

def render_studio_preview():
    clear_scene()
    scene = bpy.context.scene

    engines = [item.identifier for item in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]
    if 'BLENDER_EEVEE_NEXT' in engines:
        scene.render.engine = 'BLENDER_EEVEE_NEXT'
    elif 'BLENDER_EEVEE' in engines:
        scene.render.engine = 'BLENDER_EEVEE'
    else:
        scene.render.engine = 'CYCLES'
        scene.cycles.samples = 24

    scene.render.resolution_x = 1600
    scene.render.resolution_y = 900
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = PREVIEW_PATH

    # Rich dusk-indigo studio backdrop so crimson-gold & ivory-jade-gold pop vibrantly!
    world = bpy.data.worlds.new("MascotStudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = hex_to_linear("#1E2438")
        bg.inputs["Strength"].default_value = 0.75

    # Key sun + warm rim + cool fill
    key_data = bpy.data.lights.new("StudioKey", type='SUN')
    key_data.energy = 3.6
    key_data.color = (1.0, 0.94, 0.84)
    key_obj = bpy.data.objects.new("StudioKey", key_data)
    scene.collection.objects.link(key_obj)
    key_obj.rotation_euler = Euler((math.radians(48), math.radians(15), math.radians(-35)), 'XYZ')

    fill_data = bpy.data.lights.new("StudioFill", type='AREA')
    fill_data.energy = 1100.0
    fill_data.size = 14.0
    fill_data.color = (0.76, 0.88, 1.0)
    fill_obj = bpy.data.objects.new("StudioFill", fill_data)
    scene.collection.objects.link(fill_obj)
    fill_obj.location = Vector((-8.5, -10.0, 6.5))
    fill_obj.rotation_euler = Euler((math.radians(65), 0, math.radians(-40)), 'XYZ')

    rim_data = bpy.data.lights.new("StudioRim", type='AREA')
    rim_data.energy = 1400.0
    rim_data.size = 12.0
    rim_data.color = (1.0, 0.84, 0.56)
    rim_obj = bpy.data.objects.new("StudioRim", rim_data)
    scene.collection.objects.link(rim_obj)
    rim_obj.location = Vector((0.0, 9.0, 7.5))
    rim_obj.rotation_euler = Euler((math.radians(-62), 0, 0), 'XYZ')

    # Clean dark-slate reflective studio floor
    m_floor = make_mat("StudioFloor", "#262D42", roughness=0.42, metallic=0.15)
    bm_f = bmesh.new()
    bmesh.ops.create_grid(bm_f, x_segments=1, y_segments=1, size=40.0)
    create_mesh_obj("StudioFloor", bm_f, mat=m_floor, smooth=False)

    # Import both exported GLBs side-by-side at heroic 3/4 angles
    # (Remember: glTF +Z imports back as Blender -Y; rotating slightly shows both front & profile!)
    placements = [
        ("mascot-horse-2026.glb", (-2.65, 0.0, 0.0), math.radians(38)),
        ("mascot-goat-2027.glb", (2.65, 0.0, 0.0), math.radians(-32)),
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
    cam_data.lens = 42.0
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = Vector((0.0, -11.2, 3.6))
    direction = Vector((0.0, 0.0, 2.35)) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam_obj

    bpy.ops.render.render(write_still=True)
    print(f"[PREVIEW] Rendered side-by-side mascots preview to {PREVIEW_PATH}")


def main():
    stats = []
    stats.append(build_mascot_horse_2026())
    stats.append(build_mascot_goat_2027())
    render_studio_preview()

    print("\n=== ZODIAC MASCOTS EXPORT SUMMARY ===")
    for s in stats:
        print(
            f"  {s['file']:24s} | {s['size_kb']:6.1f} KB | {s['tris']:6d} tris "
            f"| W={s['width']:.2f}m H={s['height']:.2f}m L={s['length']:.2f}m"
        )


if __name__ == "__main__":
    main()
