import bpy
import bmesh
import math
import os
import random
from mathutils import Vector, Matrix, Euler

OUTPUT_DIR = r"d:\Tết Âm\public\models"
PREFERRED_PREVIEW_PATH = r"C:\Users\PC\.gemini\antigravity\brain\d607535b-a78b-46c7-a3f7-b3753790084d\scratch\preview-landmarks.png"
FALLBACK_PREVIEW_PATH = r"C:\Users\PC\.gemini\antigravity\brain\6b3c64d2-e34f-4aa2-b39d-0a533a8f8d32\scratch\preview-landmarks.png"

os.makedirs(OUTPUT_DIR, exist_ok=True)
PREVIEW_PATH = PREFERRED_PREVIEW_PATH
try:
    os.makedirs(os.path.dirname(PREFERRED_PREVIEW_PATH), exist_ok=True)
except PermissionError:
    PREVIEW_PATH = FALLBACK_PREVIEW_PATH
    os.makedirs(os.path.dirname(PREVIEW_PATH), exist_ok=True)


# ---------------------------------------------------------------------------
# Utilities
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


def make_mat(name, color_hex, roughness=0.55, metallic=0.0, emission_hex=None, emission_strength=0.0):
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
            bsdf.inputs["Specular IOR Level"].default_value = 0.35
        if emission_hex and emission_strength > 0.0:
            if "Emission Color" in bsdf.inputs:
                bsdf.inputs["Emission Color"].default_value = hex_to_linear(emission_hex)
            if "Emission Strength" in bsdf.inputs:
                bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def create_mesh_obj(name, bm, mat=None, smooth=False, collection=None):
    mesh = bpy.data.meshes.new(name)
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


def add_beveled_box(name, size, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.03, segments=2, mat=None, smooth=False):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if bevel > 0.0:
        max_b = min(size[0], size[1], size[2]) * 0.35
        b = min(bevel, max_b)
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=b,
            segments=segments,
            profile=0.5,
            affect='EDGES',
            clamp_overlap=True,
        )
    obj = create_mesh_obj(name, bm, mat=mat, smooth=smooth)
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, 'XYZ')
    return obj


def add_cylinder(name, radius_bottom, radius_top, height, segments=16, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, smooth=True, cap=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=cap,
        cap_tris=False,
        segments=segments,
        radius1=radius_bottom,
        radius2=radius_top,
        depth=height,
    )
    obj = create_mesh_obj(name, bm, mat=mat, smooth=smooth)
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, 'XYZ')
    return obj


def add_arch_wall_segment(name, width, depth, height, arch_w, arch_h, arch_recess_only=False, loc=(0, 0, 0), mat=None):
    """
    Create a genuine stone wall segment with a real semicircular arched tunnel cut through it.
    Origin of local geometry: centered in X and Y, bottom at Z=0.
    """
    bm = bmesh.new()
    half_w = width * 0.5
    half_d = depth * 0.5
    r = arch_w * 0.5
    spring_z = max(0.2, arch_h - r)
    n_arc = 14

    arc_pts = []
    out_pts = []
    for i in range(n_arc + 1):
        ang = math.pi * (1.0 - i / n_arc)
        ax = r * math.cos(ang)
        az = spring_z + r * math.sin(ang)
        arc_pts.append((ax, az))

        if i == 0:
            out_pts.append((-half_w, spring_z))
        elif i == 1:
            out_pts.append((-half_w, height))
        elif i == n_arc - 1:
            out_pts.append((half_w, height))
        elif i == n_arc:
            out_pts.append((half_w, spring_z))
        else:
            u = (i - 1) / (n_arc - 2)
            out_pts.append((-half_w + width * u, height))

    def make_side(y_val):
        bl = bm.verts.new((-half_w, y_val, 0.0))
        il = bm.verts.new((-r, y_val, 0.0))
        ir = bm.verts.new((r, y_val, 0.0))
        br = bm.verts.new((half_w, y_val, 0.0))
        av = [bm.verts.new((x, y_val, z)) for (x, z) in arc_pts]
        ov = [bm.verts.new((x, y_val, z)) for (x, z) in out_pts]
        return bl, il, ir, br, av, ov

    f_bl, f_il, f_ir, f_br, f_av, f_ov = make_side(-half_d)
    b_bl, b_il, b_ir, b_br, b_av, b_ov = make_side(half_d)

    # Front faces
    bm.faces.new([f_bl, f_il, f_av[0], f_ov[0]])
    bm.faces.new([f_ir, f_br, f_ov[-1], f_av[-1]])
    for i in range(n_arc):
        bm.faces.new([f_ov[i], f_av[i], f_av[i + 1], f_ov[i + 1]])

    # Back faces (reversed winding)
    bm.faces.new([b_ov[0], b_av[0], b_il, b_bl])
    bm.faces.new([b_av[-1], b_ov[-1], b_br, b_ir])
    for i in range(n_arc):
        bm.faces.new([b_ov[i + 1], b_av[i + 1], b_av[i], b_ov[i]])

    # Arch tunnel intrados (smooth!)
    arch_faces = []
    bm.faces.new([f_il, b_il, b_av[0], f_av[0]])
    bm.faces.new([f_av[-1], b_av[-1], b_ir, f_ir])
    for i in range(n_arc):
        face = bm.faces.new([f_av[i], b_av[i], b_av[i + 1], f_av[i + 1]])
        arch_faces.append(face)

    # Outer perimeter sides & top
    bm.faces.new([b_bl, f_bl, f_ov[0], b_ov[0]])
    bm.faces.new([f_br, b_br, b_ov[-1], f_ov[-1]])
    for i in range(n_arc):
        bm.faces.new([b_ov[i], f_ov[i], f_ov[i + 1], b_ov[i + 1]])

    # Bottom faces
    bm.faces.new([f_bl, b_bl, b_il, f_il])
    bm.faces.new([f_ir, b_ir, b_br, f_br])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    # Mark smooth on arch vault faces only
    for f_obj in arch_faces:
        f_obj.smooth = True

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    if mat:
        obj.data.materials.append(mat)
    obj.location = Vector(loc)
    return obj


def add_arch_molding(name, arch_w, arch_h, thickness=0.14, depth=0.18, loc=(0, 0, 0), mat=None):
    """Carved stone archivolt molding around a semicircular arch."""
    bm = bmesh.new()
    r_in = arch_w * 0.5
    r_out = r_in + thickness
    spring_z = max(0.2, arch_h - r_in)
    n_arc = 16
    hd = depth * 0.5

    ring_f_in, ring_f_out, ring_b_in, ring_b_out = [], [], [], []
    for i in range(n_arc + 1):
        ang = math.pi * (1.0 - i / n_arc)
        c, s = math.cos(ang), math.sin(ang)
        ring_f_in.append(bm.verts.new((r_in * c, -hd, spring_z + r_in * s)))
        ring_f_out.append(bm.verts.new((r_out * c, -hd, spring_z + r_out * s)))
        ring_b_in.append(bm.verts.new((r_in * c, hd, spring_z + r_in * s)))
        ring_b_out.append(bm.verts.new((r_out * c, hd, spring_z + r_out * s)))

    for i in range(n_arc):
        bm.faces.new([ring_f_out[i], ring_f_in[i], ring_f_in[i + 1], ring_f_out[i + 1]])
        bm.faces.new([ring_b_in[i], ring_b_out[i], ring_b_out[i + 1], ring_b_in[i + 1]])
        bm.faces.new([ring_f_out[i], ring_f_out[i + 1], ring_b_out[i + 1], ring_b_out[i]])
        bm.faces.new([ring_b_in[i], ring_b_in[i + 1], ring_f_in[i + 1], ring_f_in[i]])

    # End caps
    bm.faces.new([ring_f_out[0], ring_b_out[0], ring_b_in[0], ring_f_in[0]])
    bm.faces.new([ring_f_in[-1], ring_b_in[-1], ring_b_out[-1], ring_f_out[-1]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = create_mesh_obj(name, bm, mat=mat, smooth=True)
    obj.location = Vector(loc)
    return obj


def build_vietnamese_roof(
    name,
    base_w,
    base_d,
    roof_h,
    eave_overhang=0.7,
    corner_lift=0.45,
    sag=0.22,
    ridge_ratio=0.52,
    loc=(0, 0, 0),
    rot_z=0.0,
    roof_mat=None,
    ridge_mat=None,
    gold_mat=None,
    add_ribs=True,
    add_finials=True,
):
    """
    Build a smooth curved concave Vietnamese hip-and-gable roof with upturned 'đầu đao' corner eaves,
    raised clay tile ribs, curved ridge beam, and decorative corner finials.
    Origin at center of eave base (Z=0 is eave level).
    """
    objs = []
    bm = bmesh.new()

    nx = 18
    ny = 12
    full_w = base_w + eave_overhang * 2.0
    full_d = base_d + eave_overhang * 2.0
    half_w = full_w * 0.5
    half_d = full_d * 0.5
    ridge_half_w = (base_w * ridge_ratio) * 0.5
    thickness = 0.14

    def roof_point(u, v):
        """
        u in [-1, 1] along X, v in [-1, 1] along Y.
        Computes smooth hipped Vietnamese roof height with concave slope + upturned corner eaves.
        """
        ax = abs(u)
        ay = abs(v)
        x = u * half_w
        y = v * half_d

        # Distance from central ridge line segment [-ridge_half_w, ridge_half_w] at y=0
        dx_ridge = max(0.0, abs(x) - ridge_half_w)
        # Normalize horizontal run to eave
        tx = dx_ridge / max(0.001, (half_w - ridge_half_w))
        ty = abs(y) / max(0.001, half_d)
        t = max(tx, ty)  # 0 at ridge, 1 at eave

        # Concave curve from ridge (t=0, z=roof_h) to eave (t=1, z=0)
        # Concave profile: (1 - t)^1.65 gives authentic swooping Asian roof curvature
        z = roof_h * ((1.0 - t) ** 1.65)

        # Gentle catenary sag along main ridge
        ridge_sag = -sag * 0.25 * (1.0 - min(1.0, (abs(x) / max(0.001, half_w)) ** 2)) * (1.0 - t)
        z += ridge_sag

        # Pronounced upturned 'đầu đao' corner eaves where both |u| and |v| approach 1
        corner_factor = (ax ** 3.2) * (ay ** 3.2)
        eave_flare = corner_lift * corner_factor
        # Slight outward curl at corners
        x_flare = x * (1.0 + 0.08 * corner_factor)
        y_flare = y * (1.0 + 0.08 * corner_factor)
        z += eave_flare

        # Subtle wavy tile undulation along eave edge
        if add_ribs:
            rib_wave = 0.025 * math.sin(u * math.pi * 16.0) * (t ** 0.7) * (1.0 - corner_factor * 0.7)
            z += rib_wave

        return Vector((x_flare, y_flare, z))

    top_grid = []
    bot_grid = []
    for iy in range(ny + 1):
        v = -1.0 + 2.0 * iy / ny
        t_row = []
        b_row = []
        for ix in range(nx + 1):
            u = -1.0 + 2.0 * ix / nx
            p = roof_point(u, v)
            t_row.append(bm.verts.new(p))
            b_row.append(bm.verts.new(p - Vector((0, 0, thickness))))
        top_grid.append(t_row)
        bot_grid.append(b_row)

    # Top and bottom surfaces
    for iy in range(ny):
        for ix in range(nx):
            bm.faces.new([
                top_grid[iy][ix],
                top_grid[iy][ix + 1],
                top_grid[iy + 1][ix + 1],
                top_grid[iy + 1][ix],
            ])
            bm.faces.new([
                bot_grid[iy + 1][ix],
                bot_grid[iy + 1][ix + 1],
                bot_grid[iy][ix + 1],
                bot_grid[iy][ix],
            ])

    # Eave rim border faces
    for ix in range(nx):
        bm.faces.new([bot_grid[0][ix], bot_grid[0][ix + 1], top_grid[0][ix + 1], top_grid[0][ix]])
        bm.faces.new([top_grid[ny][ix], top_grid[ny][ix + 1], bot_grid[ny][ix + 1], bot_grid[ny][ix]])
    for iy in range(ny):
        bm.faces.new([top_grid[iy][0], top_grid[iy + 1][0], bot_grid[iy + 1][0], bot_grid[iy][0]])
        bm.faces.new([bot_grid[iy][nx], bot_grid[iy + 1][nx], top_grid[iy + 1][nx], top_grid[iy][nx]])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    roof_obj = create_mesh_obj(f"{name}_Shell", bm, mat=roof_mat, smooth=True)
    roof_obj.location = Vector(loc)
    roof_obj.rotation_euler = Euler((0, 0, rot_z), 'XYZ')
    objs.append(roof_obj)

    # Main top ridge beam + 4 curved hip ridges (bờ quyết)
    if ridge_mat is None:
        ridge_mat = roof_mat
    rot_m = Matrix.Rotation(rot_z, 4, 'Z')
    loc_v = Vector(loc)

    def make_ridge_tube(pts, radius, r_name, mat):
        curve_data = bpy.data.curves.new(r_name, type='CURVE')
        curve_data.dimensions = '3D'
        curve_data.bevel_depth = radius
        curve_data.bevel_resolution = 2
        curve_data.resolution_u = 6
        spline = curve_data.splines.new('POLY')
        spline.points.add(len(pts) - 1)
        for idx, pt in enumerate(pts):
            wpt = loc_v + (rot_m @ pt)
            spline.points[idx].co = (wpt.x, wpt.y, wpt.z, 1.0)
        c_obj = bpy.data.objects.new(r_name, curve_data)
        bpy.context.scene.collection.objects.link(c_obj)
        c_obj.data.materials.append(mat)
        # Convert to mesh so glTF export is clean
        deps = bpy.context.evaluated_depsgraph_get()
        eval_obj = c_obj.evaluated_get(deps)
        mesh = bpy.data.meshes.new_from_object(eval_obj)
        for p in mesh.polygons:
            p.use_smooth = True
        m_obj = bpy.data.objects.new(r_name + "_Mesh", mesh)
        bpy.context.scene.collection.objects.link(m_obj)
        bpy.data.objects.remove(c_obj, do_unlink=True)
        bpy.data.curves.remove(curve_data, do_unlink=True)
        return m_obj

    # Top ridge
    ridge_pts = []
    for i in range(9):
        s = -1.0 + 2.0 * i / 8.0
        u = s * (ridge_half_w / half_w)
        pt = roof_point(u, 0.0) + Vector((0, 0, 0.08))
        ridge_pts.append(pt)
    objs.append(make_ridge_tube(ridge_pts, 0.09, f"{name}_MainRidge", ridge_mat))

    # 4 Hip ridges running from ridge ends to upturned corners
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            hip_pts = []
            u_start = sx * (ridge_half_w / half_w)
            for k in range(10):
                f = k / 9.0
                u = u_start + (sx - u_start) * f
                v = sy * f
                pt = roof_point(u, v) + Vector((0, 0, 0.06))
                if k == 9:
                    # Extra upturned đầu đao tip!
                    pt += Vector((sx * 0.16, sy * 0.16, corner_lift * 0.55))
                hip_pts.append(pt)
            objs.append(make_ridge_tube(hip_pts, 0.07, f"{name}_Hip_{int(sx)}_{int(sy)}", ridge_mat))

    # Gold/ceramic finials at ridge ends & center lotus
    if add_finials:
        f_mat = gold_mat if gold_mat else ridge_mat
        for sx in (-1.0, 1.0):
            p_end = roof_point(sx * (ridge_half_w / half_w), 0.0) + Vector((0, 0, 0.22))
            w_end = loc_v + (rot_m @ p_end)
            fin = add_cylinder(
                f"{name}_RidgeFinial_{int(sx)}",
                0.10, 0.02, 0.36, segments=8,
                loc=w_end, rot=(0, sx * 0.25, rot_z), mat=f_mat, smooth=True
            )
            objs.append(fin)
        # Center lotus orb on top of ridge
        p_mid = roof_point(0.0, 0.0) + Vector((0, 0, 0.24))
        w_mid = loc_v + (rot_m @ p_mid)
        bm_orb = bmesh.new()
        bmesh.ops.create_uvsphere(bm_orb, u_segments=10, v_segments=8, radius=0.14)
        bmesh.ops.scale(bm_orb, vec=(1.0, 1.0, 1.35), verts=bm_orb.verts)
        orb = create_mesh_obj(f"{name}_CenterFinial", bm_orb, mat=f_mat, smooth=True)
        orb.location = w_mid
        objs.append(orb)

    return objs


def finalize_and_export(glb_filename):
    """
    Center horizontally (X, Y) around 0, snap lowest Z to 0.0, select all mesh objects,
    and export as Y-up glTF (.glb). Returns stats dict.
    """
    mesh_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    if not mesh_objs:
        raise RuntimeError(f"No mesh objects to export for {glb_filename}")

    # Compute world-space bounding box across all meshes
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
    shift = Vector((-cx, -cy, -min_z))

    for obj in mesh_objs:
        obj.location += shift

    # Select all mesh objects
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
        f"[EXPORTED] {glb_filename} | size={size_kb:.1f} KB | tris={total_tris} "
        f"| Blender(X,Y,Z)=({dims[0]:.2f}, {dims[1]:.2f}, {dims[2]:.2f}) "
        f"| glTF(W,H,D)=({dims[0]:.2f}, {dims[2]:.2f}, {dims[1]:.2f})"
    )
    return {
        "file": glb_filename,
        "size_kb": size_kb,
        "tris": total_tris,
        "width": dims[0],
        "height": dims[2],
        "depth": dims[1],
    }


# ---------------------------------------------------------------------------
# 1. Hoàng Thành Thăng Long — Đoan Môn (doan-mon.glb, width ~12m)
# ---------------------------------------------------------------------------

def build_doan_mon():
    clear_scene()
    m_stone = make_mat("DM_Stone_Base", "#8D867C", roughness=0.78)
    m_stone_light = make_mat("DM_Stone_Trim", "#A69F95", roughness=0.72)
    m_stone_dark = make_mat("DM_Stone_Shadow", "#5D5750", roughness=0.85)
    m_ochre = make_mat("DM_Imperial_Ochre", "#E2B45A", roughness=0.62)
    m_roof = make_mat("DM_Clay_Roof", "#A63A2B", roughness=0.48)
    m_ridge = make_mat("DM_Roof_Ridge", "#C95A3F", roughness=0.45)
    m_wood = make_mat("DM_Red_Timber", "#6B241B", roughness=0.52)
    m_wood_dark = make_mat("DM_Dark_Wood", "#4A2518", roughness=0.60)
    m_gold = make_mat("DM_Imperial_Gold", "#E6B84C", roughness=0.30, metallic=0.65)
    m_glow = make_mat("DM_Window_Glow", "#FFE099", roughness=0.35, emission_hex="#FFC966", emission_strength=1.4)

    # 5-arch carved stone citadel base (total width 12.0m, depth 4.2m, height 3.3m)
    # Segment widths: [2.0, 2.3, 3.4, 2.3, 2.0] -> sum = 12.0m
    segs = [
        (-5.0, 2.0, 0.96, 1.85),
        (-2.85, 2.3, 1.24, 2.15),
        (0.0, 3.4, 1.78, 2.65),
        (2.85, 2.3, 1.24, 2.15),
        (5.0, 2.0, 0.96, 1.85),
    ]
    wall_d = 4.2
    wall_h = 3.3

    for idx, (cx, seg_w, aw, ah) in enumerate(segs):
        add_arch_wall_segment(
            f"DM_ArchSeg_{idx}",
            width=seg_w,
            depth=wall_d,
            height=wall_h,
            arch_w=aw,
            arch_h=ah,
            loc=(cx, 0.0, 0.0),
            mat=m_stone,
        )
        # Carved stone archivolt moldings front & back
        for sy in (-1, 1):
            add_arch_molding(
                f"DM_ArchMold_{idx}_{sy}",
                arch_w=aw,
                arch_h=ah,
                thickness=0.14,
                depth=0.22,
                loc=(cx, sy * (wall_d * 0.5 + 0.04), 0.0),
                mat=m_stone_light,
            )
            # Keystone block at crown of each arch
            add_beveled_box(
                f"DM_Keystone_{idx}_{sy}",
                (0.24, 0.26, 0.30),
                loc=(cx, sy * (wall_d * 0.5 + 0.07), ah + 0.08),
                bevel=0.03,
                mat=m_stone_light,
            )
        # Recessed wooden double gates inside each tunnel
        for side in (-1, 1):
            add_beveled_box(
                f"DM_GateLeaf_{idx}_{side}",
                (aw * 0.36, 0.10, ah * 0.72),
                loc=(cx + side * (aw * 0.38), -0.4, ah * 0.36),
                rot=(0, 0, side * 0.85),
                bevel=0.015,
                mat=m_wood,
            )

    # Lower stone base plinth moldings (front/back/sides on piers)
    add_beveled_box("DM_SidePlinth_L", (0.52, wall_d + 0.32, 0.42), loc=(-5.74, 0, 0.21), bevel=0.04, mat=m_stone_light)
    add_beveled_box("DM_SidePlinth_R", (0.52, wall_d + 0.32, 0.42), loc=(5.74, 0, 0.21), bevel=0.04, mat=m_stone_light)

    # Continuous beveled cornice ledge at top of stone base
    add_beveled_box("DM_Cornice_Lower", (12.36, wall_d + 0.36, 0.20), loc=(0, 0, wall_h + 0.08), bevel=0.04, mat=m_stone_light)
    add_beveled_box("DM_Cornice_Upper", (12.56, wall_d + 0.52, 0.16), loc=(0, 0, wall_h + 0.24), bevel=0.04, mat=m_stone_light)

    # Central imperial stone plaque ("ĐOAN MÔN") above center arch
    add_beveled_box("DM_Plaque_Frame", (1.68, 0.16, 0.52), loc=(0, -(wall_d * 0.5 + 0.08), 3.0), bevel=0.03, mat=m_stone_light)
    add_beveled_box("DM_Plaque_Gold", (1.42, 0.18, 0.34), loc=(0, -(wall_d * 0.5 + 0.09), 3.0), bevel=0.02, mat=m_gold)

    # Battlement parapet (tường hoa) around the citadel terrace
    parapet_z = wall_h + 0.32
    # Front & back parapet wall + merlons
    for sy in (-1, 1):
        y_p = sy * (wall_d * 0.5 + 0.06)
        add_beveled_box(f"DM_ParapetBase_{sy}", (12.24, 0.24, 0.38), loc=(0, y_p, parapet_z + 0.19), bevel=0.02, mat=m_stone)
        for i in range(15):
            mx = -5.8 + i * (11.6 / 14.0)
            add_beveled_box(f"DM_Merlon_{sy}_{i}", (0.48, 0.28, 0.36), loc=(mx, y_p, parapet_z + 0.52), bevel=0.03, mat=m_stone_light)
    for sx in (-1, 1):
        x_p = sx * 6.0
        add_beveled_box(f"DM_SideParapet_{sx}", (0.24, wall_d + 0.24, 0.42), loc=(x_p, 0, parapet_z + 0.21), bevel=0.02, mat=m_stone)
        for j in range(5):
            my = -1.7 + j * 0.85
            add_beveled_box(f"DM_SideMerlon_{sx}_{j}", (0.28, 0.46, 0.34), loc=(x_p, my, parapet_z + 0.54), bevel=0.03, mat=m_stone_light)

    # Upper Terrace Floor
    terrace_z = wall_h + 0.32
    add_beveled_box("DM_TerraceFloor", (11.8, wall_d - 0.1, 0.12), loc=(0, 0, terrace_z + 0.04), bevel=0.02, mat=m_stone_dark)

    # --- TIER 1 PAVILION (Lầu tầng 1) ---
    p1_z = terrace_z + 0.10
    p1_w, p1_d, p1_h = 6.8, 3.0, 2.05
    # Raised ochre podium
    add_beveled_box("DM_Pav1_Podium", (p1_w + 0.6, p1_d + 0.5, 0.26), loc=(0, 0, p1_z + 0.13), bevel=0.04, mat=m_stone_light)
    p1_base = p1_z + 0.26
    add_beveled_box("DM_Pav1_Wall", (p1_w - 0.35, p1_d - 0.35, p1_h), loc=(0, 0, p1_base + p1_h * 0.5), bevel=0.04, mat=m_ochre)

    # Red timber colonnade around Tier 1
    col_xs = [-3.25, -1.95, -0.65, 0.65, 1.95, 3.25]
    for cx in col_xs:
        for sy in (-1, 1):
            add_cylinder(
                f"DM_P1_Col_{cx:.1f}_{sy}",
                0.11, 0.10, p1_h, segments=12,
                loc=(cx, sy * (p1_d * 0.5 - 0.06), p1_base + p1_h * 0.5),
                mat=m_wood, smooth=True
            )
            # Stone column base
            add_cylinder(
                f"DM_P1_ColBase_{cx:.1f}_{sy}",
                0.15, 0.13, 0.16, segments=10,
                loc=(cx, sy * (p1_d * 0.5 - 0.06), p1_base + 0.08),
                mat=m_stone_light, smooth=True
            )

    # Glowing imperial arched windows on Tier 1
    for wx in (-2.0, 0.0, 2.0):
        for sy in (-1, 1):
            add_beveled_box(f"DM_P1_WinFrame_{wx}_{sy}", (1.05, 0.16, 1.25), loc=(wx, sy * (p1_d * 0.5 - 0.16), p1_base + 0.95), bevel=0.02, mat=m_wood_dark)
            add_beveled_box(f"DM_P1_WinGlow_{wx}_{sy}", (0.86, 0.18, 1.06), loc=(wx, sy * (p1_d * 0.5 - 0.17), p1_base + 0.95), bevel=0.01, mat=m_glow)

    # Tier 1 curved concave Vietnamese roof
    r1_z = p1_base + p1_h - 0.08
    build_vietnamese_roof(
        "DM_Roof1",
        base_w=p1_w + 0.2,
        base_d=p1_d + 0.2,
        roof_h=1.25,
        eave_overhang=0.85,
        corner_lift=0.42,
        sag=0.18,
        ridge_ratio=0.58,
        loc=(0, 0, r1_z),
        roof_mat=m_roof,
        ridge_mat=m_ridge,
        gold_mat=m_gold,
        add_finials=False,
    )

    # --- TIER 2 PAVILION (Lầu tầng 2) ---
    p2_base = r1_z + 0.85
    p2_w, p2_d, p2_h = 4.6, 2.2, 1.55
    add_beveled_box("DM_Pav2_Wall", (p2_w - 0.3, p2_d - 0.3, p2_h), loc=(0, 0, p2_base + p2_h * 0.5), bevel=0.03, mat=m_ochre)

    # Red timber columns & gallery rail on Tier 2
    for cx in (-2.15, -0.72, 0.72, 2.15):
        for sy in (-1, 1):
            add_cylinder(
                f"DM_P2_Col_{cx:.1f}_{sy}",
                0.09, 0.08, p2_h, segments=12,
                loc=(cx, sy * (p2_d * 0.5 - 0.04), p2_base + p2_h * 0.5),
                mat=m_wood, smooth=True
            )
    for sy in (-1, 1):
        add_beveled_box(f"DM_P2_WinFrame_{sy}", (1.15, 0.14, 0.95), loc=(0, sy * (p2_d * 0.5 - 0.14), p2_base + 0.80), bevel=0.02, mat=m_wood_dark)
        add_beveled_box(f"DM_P2_WinGlow_{sy}", (0.94, 0.16, 0.78), loc=(0, sy * (p2_d * 0.5 - 0.15), p2_base + 0.80), bevel=0.01, mat=m_glow)

    # Crowning curved concave Vietnamese roof with upturned đầu đao & gold finials
    r2_z = p2_base + p2_h - 0.06
    build_vietnamese_roof(
        "DM_Roof2",
        base_w=p2_w + 0.15,
        base_d=p2_d + 0.15,
        roof_h=1.45,
        eave_overhang=0.80,
        corner_lift=0.48,
        sag=0.22,
        ridge_ratio=0.46,
        loc=(0, 0, r2_z),
        roof_mat=m_roof,
        ridge_mat=m_ridge,
        gold_mat=m_gold,
        add_finials=True,
    )

    return finalize_and_export("doan-mon.glb")


# ---------------------------------------------------------------------------
# 2. Kinh Thành Huế — Ngọ Môn (ngo-mon.glb, width ~14m)
# ---------------------------------------------------------------------------

def build_ngo_mon():
    clear_scene()
    m_brick = make_mat("NM_Fortress_Brick", "#827870", roughness=0.80)
    m_stone = make_mat("NM_Granite_Trim", "#A89F94", roughness=0.72)
    m_stone_light = make_mat("NM_Balustrade", "#C4BBB0", roughness=0.68)
    m_red_wood = make_mat("NM_Lacquer_Red", "#7D231C", roughness=0.45)
    m_wall_gold = make_mat("NM_Imperial_Wall", "#DFB86B", roughness=0.58)
    m_yellow_roof = make_mat("NM_Yellow_Tile", "#E8A825", roughness=0.36, metallic=0.10)
    m_yellow_ridge = make_mat("NM_Yellow_Ridge", "#F5C242", roughness=0.32, metallic=0.22)
    m_teal_roof = make_mat("NM_Turquoise_Tile", "#1E8C7E", roughness=0.35, metallic=0.12)
    m_teal_ridge = make_mat("NM_Turquoise_Ridge", "#29AB9A", roughness=0.32, metallic=0.18)
    m_gold = make_mat("NM_Royal_Gold", "#F2C94C", roughness=0.26, metallic=0.72)
    m_glow = make_mat("NM_Pavilion_Glow", "#FFE5A8", roughness=0.30, emission_hex="#FFD275", emission_strength=1.35)

    # U-shaped fortified rampart: total width 14.0m
    # Central body: width 8.4m (3 portals), depth 3.6m, height 3.2m
    # Left & right U-wings: width 2.8m each, extending forward (-Y) by 3.0m (total depth 6.6m)
    wall_h = 3.2
    center_d = 3.6
    # 3 central portal segments: [-2.85, 0.0, 2.85] widths [2.7, 3.0, 2.7] -> sum 8.4m
    portal_specs = [
        (-2.85, 2.7, 1.30, 2.20),
        (0.0, 3.0, 1.65, 2.55),
        (2.85, 2.7, 1.30, 2.20),
    ]
    for idx, (cx, sw, aw, ah) in enumerate(portal_specs):
        add_arch_wall_segment(
            f"NM_CenterPortal_{idx}",
            width=sw,
            depth=center_d,
            height=wall_h,
            arch_w=aw,
            arch_h=ah,
            loc=(cx, 1.5, 0.0),
            mat=m_brick,
        )
        for sy in (-1, 1):
            add_arch_molding(
                f"NM_PortalMold_{idx}_{sy}",
                arch_w=aw,
                arch_h=ah,
                thickness=0.13,
                depth=0.20,
                loc=(cx, 1.5 + sy * (center_d * 0.5 + 0.03), 0.0),
                mat=m_stone,
            )

    # Left & Right projecting U-wings (x = +/- 5.6, width 2.8, depth 6.6, y centered at 0.0)
    for sx in (-1, 1):
        wx = sx * 5.6
        # Slightly battered (tapered) fortress wing block
        bm_w = bmesh.new()
        bmesh.ops.create_cube(bm_w, size=1.0)
        bmesh.ops.scale(bm_w, vec=(2.8, 6.6, wall_h), verts=bm_w.verts)
        for v in bm_w.verts:
            if v.co.z > 0:
                v.co.x *= 0.94
                v.co.y *= 0.96
            v.co.z += wall_h * 0.5
        bmesh.ops.bevel(bm_w, geom=list(bm_w.edges), offset=0.06, segments=2, affect='EDGES', clamp_overlap=True)
        w_obj = create_mesh_obj(f"NM_WingBase_{sx}", bm_w, mat=m_brick, smooth=False)
        w_obj.location = Vector((wx, 0.0, 0.0))

        # Wing top stone cornice
        add_beveled_box(f"NM_WingCornice_{sx}", (3.05, 6.85, 0.22), loc=(wx, 0.0, wall_h + 0.11), bevel=0.04, mat=m_stone)

        # Stone balustrades around wing perimeter
        bz = wall_h + 0.22
        add_beveled_box(f"NM_WingRail_Front_{sx}", (2.9, 0.16, 0.52), loc=(wx, -3.32, bz + 0.26), bevel=0.02, mat=m_stone_light)
        add_beveled_box(f"NM_WingRail_Outer_{sx}", (0.16, 6.7, 0.52), loc=(wx + sx * 1.40, 0.0, bz + 0.26), bevel=0.02, mat=m_stone_light)
        add_beveled_box(f"NM_WingRail_Inner_{sx}", (0.16, 3.2, 0.52), loc=(wx - sx * 1.38, -1.75, bz + 0.26), bevel=0.02, mat=m_stone_light)
        # Decorative lotus posts at wing corners
        for py in (-3.32, -1.65, 0.0, 1.65, 3.32):
            add_cylinder(f"NM_Post_{sx}_{py:.1f}", 0.10, 0.08, 0.72, segments=8, loc=(wx + sx * 1.40, py, bz + 0.36), mat=m_stone_light, smooth=True)

    # Central stone cornice & balustrades
    add_beveled_box("NM_CenterCornice", (8.6, center_d + 0.32, 0.22), loc=(0, 1.5, wall_h + 0.11), bevel=0.04, mat=m_stone)
    add_beveled_box("NM_CenterRail_F", (8.4, 0.16, 0.52), loc=(0, 1.5 - center_d * 0.5 - 0.05, wall_h + 0.48), bevel=0.02, mat=m_stone_light)
    add_beveled_box("NM_CenterRail_B", (13.8, 0.16, 0.52), loc=(0, 3.32, wall_h + 0.48), bevel=0.02, mat=m_stone_light)

    # Imperial gold plaque above center portal
    add_beveled_box("NM_Plaque_Frame", (1.6, 0.14, 0.48), loc=(0, 1.5 - center_d * 0.5 - 0.08, 2.86), bevel=0.03, mat=m_stone_light)
    add_beveled_box("NM_Plaque_Gold", (1.36, 0.16, 0.32), loc=(0, 1.5 - center_d * 0.5 - 0.09, 2.86), bevel=0.02, mat=m_gold)

    # --- LẦU NGŨ PHỤNG (CENTRAL 2-TIER IMPERIAL YELLOW PAVILION) ---
    p_base = wall_h + 0.22
    # Tier 1 central hall
    c1_w, c1_d, c1_h = 7.4, 2.8, 1.85
    add_beveled_box("NM_CenterPav1_Podium", (c1_w + 0.5, c1_d + 0.4, 0.22), loc=(0, 1.5, p_base + 0.11), bevel=0.03, mat=m_stone)
    c1_z = p_base + 0.22
    add_beveled_box("NM_CenterPav1_Core", (c1_w - 0.5, c1_d - 0.45, c1_h), loc=(0, 1.5, c1_z + c1_h * 0.5), bevel=0.03, mat=m_wall_gold)

    # Red lacquer columns
    for cx in (-3.5, -2.1, -0.7, 0.7, 2.1, 3.5):
        for sy in (-1, 1):
            add_cylinder(
                f"NM_C1_Col_{cx:.1f}_{sy}",
                0.10, 0.09, c1_h, segments=12,
                loc=(cx, 1.5 + sy * (c1_d * 0.5 - 0.06), c1_z + c1_h * 0.5),
                mat=m_red_wood, smooth=True
            )
    for wx in (-2.0, 0.0, 2.0):
        add_beveled_box(f"NM_C1_WinGlow_{wx}", (1.1, 0.16, 1.15), loc=(wx, 1.5 - c1_d * 0.5 + 0.16, c1_z + 0.92), bevel=0.01, mat=m_glow)

    # Lower Imperial Yellow curved skirt roof
    build_vietnamese_roof(
        "NM_CenterRoof1",
        base_w=c1_w + 0.3,
        base_d=c1_d + 0.25,
        roof_h=1.15,
        eave_overhang=0.80,
        corner_lift=0.45,
        sag=0.18,
        ridge_ratio=0.58,
        loc=(0, 1.5, c1_z + c1_h - 0.08),
        roof_mat=m_yellow_roof,
        ridge_mat=m_yellow_ridge,
        gold_mat=m_gold,
        add_finials=False,
    )

    # Tier 2 Central Imperial Pavilion (Ngũ Phụng upper hall)
    c2_z = c1_z + c1_h + 0.78
    c2_w, c2_d, c2_h = 5.0, 2.1, 1.50
    add_beveled_box("NM_CenterPav2_Core", (c2_w - 0.35, c2_d - 0.35, c2_h), loc=(0, 1.5, c2_z + c2_h * 0.5), bevel=0.03, mat=m_wall_gold)
    for cx in (-2.3, -0.78, 0.78, 2.3):
        for sy in (-1, 1):
            add_cylinder(
                f"NM_C2_Col_{cx:.1f}_{sy}",
                0.085, 0.075, c2_h, segments=10,
                loc=(cx, 1.5 + sy * (c2_d * 0.5 - 0.05), c2_z + c2_h * 0.5),
                mat=m_red_wood, smooth=True
            )
    add_beveled_box("NM_C2_WinGlow", (1.6, 0.16, 0.90), loc=(0, 1.5 - c2_d * 0.5 + 0.12, c2_z + 0.78), bevel=0.01, mat=m_glow)

    # Crowning Imperial Yellow curved roof
    build_vietnamese_roof(
        "NM_CenterRoof2",
        base_w=c2_w + 0.2,
        base_d=c2_d + 0.2,
        roof_h=1.55,
        eave_overhang=0.85,
        corner_lift=0.55,
        sag=0.22,
        ridge_ratio=0.48,
        loc=(0, 1.5, c2_z + c2_h - 0.06),
        roof_mat=m_yellow_roof,
        ridge_mat=m_yellow_ridge,
        gold_mat=m_gold,
        add_finials=True,
    )

    # --- FLANKING TURQUOISE-GLAZED SIDE WING PAVILIONS ---
    for sx in (-1, 1):
        wx = sx * 5.6
        # Rear corner pavilion + front projecting wing pavilion on each U-arm
        # Combine into a sweeping L/longitudinal pavilion with two distinct turquoise roofs!
        wing_h = 1.75
        add_beveled_box(f"NM_WingPav_Core_{sx}", (2.1, 5.2, wing_h), loc=(wx, -0.2, c1_z + wing_h * 0.5), bevel=0.03, mat=m_wall_gold)
        for py in (-2.6, -1.3, 0.0, 1.3, 2.4):
            for ox in (-1.05, 1.05):
                add_cylinder(
                    f"NM_WingCol_{sx}_{py:.1f}_{ox:.1f}",
                    0.085, 0.075, wing_h, segments=10,
                    loc=(wx + ox, py, c1_z + wing_h * 0.5),
                    mat=m_red_wood, smooth=True
                )
        add_beveled_box(f"NM_WingGlow_{sx}", (0.95, 0.16, 1.05), loc=(wx, -2.82, c1_z + 0.90), bevel=0.01, mat=m_glow)

        # Sweeping Turquoise-glazed roof oriented along the U-wing (rotated 90 deg)
        build_vietnamese_roof(
            f"NM_WingRoof_Lower_{sx}",
            base_w=5.2,
            base_d=2.2,
            roof_h=1.25,
            eave_overhang=0.68,
            corner_lift=0.42,
            sag=0.16,
            ridge_ratio=0.55,
            loc=(wx, -0.2, c1_z + wing_h - 0.06),
            rot_z=math.pi * 0.5,
            roof_mat=m_teal_roof,
            ridge_mat=m_teal_ridge,
            gold_mat=m_gold,
            add_finials=True,
        )

        # Upper mini turquoise-glazed belvedere pavilion at the front tip of each U-wing
        tip_z = c1_z + wing_h + 0.65
        add_beveled_box(f"NM_WingTip_Core_{sx}", (1.65, 1.95, 1.05), loc=(wx, -1.55, tip_z + 0.52), bevel=0.02, mat=m_wall_gold)
        build_vietnamese_roof(
            f"NM_WingRoof_Tip_{sx}",
            base_w=1.85,
            base_d=2.10,
            roof_h=1.05,
            eave_overhang=0.55,
            corner_lift=0.38,
            sag=0.12,
            ridge_ratio=0.38,
            loc=(wx, -1.55, tip_z + 0.98),
            rot_z=0.0,
            roof_mat=m_teal_roof,
            ridge_mat=m_teal_ridge,
            gold_mat=m_gold,
            add_finials=True,
        )

    return finalize_and_export("ngo-mon.glb")


# ---------------------------------------------------------------------------
# 3. Phố Cổ Hội An Shophouse (hoian-house.glb, width ~6.5m)
# ---------------------------------------------------------------------------

def add_silk_lantern(name, loc, radius=0.22, height=0.42, silk_mat=None, wood_mat=None, gold_mat=None):
    """Sculpted ribbed Hội An silk lantern with wooden caps and hanging tassel."""
    objs = []
    # Lathed ribbed silk body
    bm = bmesh.new()
    n_seg = 14
    n_rings = 9
    rings = []
    for ir in range(n_rings + 1):
        t = ir / n_rings
        ang_v = math.pi * t  # 0 (bottom) to pi (top)
        z = -height * 0.5 + height * t
        r_base = radius * math.sin(ang_v) ** 0.72
        r_base = max(radius * 0.28, r_base)
        ring = []
        for iseg in range(n_seg):
            ang = 2.0 * math.pi * iseg / n_seg
            # Subtle silk rib scalloping
            rib = 1.0 + 0.07 * math.cos(iseg * math.pi)
            r = r_base * rib
            ring.append(bm.verts.new((r * math.cos(ang), r * math.sin(ang), z)))
        rings.append(ring)

    for ir in range(n_rings):
        for iseg in range(n_seg):
            nxt = (iseg + 1) % n_seg
            bm.faces.new([rings[ir][iseg], rings[ir][nxt], rings[ir + 1][nxt], rings[ir + 1][iseg]])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    body = create_mesh_obj(f"{name}_Body", bm, mat=silk_mat, smooth=True)
    body.location = Vector(loc)
    objs.append(body)

    # Top & bottom dark timber caps
    for sz in (-1, 1):
        cap = add_cylinder(
            f"{name}_Cap_{sz}",
            radius * 0.38, radius * 0.38, 0.05, segments=12,
            loc=(loc[0], loc[1], loc[2] + sz * (height * 0.5 + 0.015)),
            mat=wood_mat, smooth=True
        )
        objs.append(cap)

    # Hanging cord above & gold tassel below
    cord = add_cylinder(
        f"{name}_Cord", 0.012, 0.012, 0.36, segments=6,
        loc=(loc[0], loc[1], loc[2] + height * 0.5 + 0.20),
        mat=wood_mat, smooth=True
    )
    tassel = add_cylinder(
        f"{name}_Tassel", 0.032, 0.014, 0.22, segments=8,
        loc=(loc[0], loc[1], loc[2] - height * 0.5 - 0.13),
        mat=gold_mat, smooth=True
    )
    objs.extend([cord, tassel])
    return objs


def build_hoian_house():
    clear_scene()
    m_ochre = make_mat("HA_Mustard_Wall", "#E9B949", roughness=0.68)
    m_cream = make_mat("HA_Plaster_Trim", "#F4DFB8", roughness=0.65)
    m_plinth = make_mat("HA_Stone_Plinth", "#8B7F70", roughness=0.80)
    m_wood = make_mat("HA_Carved_Timber", "#5B3720", roughness=0.56)
    m_wood_dark = make_mat("HA_Dark_Timber", "#3D2314", roughness=0.60)
    m_roof = make_mat("HA_Clay_Roof", "#9E4229", roughness=0.52)
    m_ridge = make_mat("HA_Roof_Ridge", "#7C311E", roughness=0.55)
    m_win_glow = make_mat("HA_Warm_Window", "#FFD782", roughness=0.25, emission_hex="#FFB84D", emission_strength=1.85)
    m_gold = make_mat("HA_Gold_Tassel", "#F4C430", roughness=0.32, metallic=0.55)
    m_leaf = make_mat("HA_Leaf", "#4F7D43", roughness=0.62)
    m_boug = make_mat("HA_Bougainvillea", "#E8458B", roughness=0.50)

    # Glowing silk lantern materials
    lantern_mats = [
        make_mat("HA_Lantern_Red", "#E53935", roughness=0.35, emission_hex="#FF5252", emission_strength=2.2),
        make_mat("HA_Lantern_Gold", "#FFB300", roughness=0.35, emission_hex="#FFD54F", emission_strength=2.2),
        make_mat("HA_Lantern_Pink", "#EC407A", roughness=0.35, emission_hex="#FF80AB", emission_strength=2.0),
        make_mat("HA_Lantern_Jade", "#26A69A", roughness=0.35, emission_hex="#64FFDA", emission_strength=1.6),
    ]

    w = 6.2
    d = 4.8
    h1 = 3.1
    h2 = 2.75

    # Stone foundation plinth
    add_beveled_box("HA_Plinth", (w + 0.25, d + 0.9, 0.30), loc=(0, -0.35, 0.15), bevel=0.04, mat=m_plinth)

    # Main 2-story ochre-yellow body
    add_beveled_box("HA_Body_Main", (w, d, h1 + h2), loc=(0, 0.1, 0.30 + (h1 + h2) * 0.5), bevel=0.05, mat=m_ochre)

    # Decorative cream horizontal cornice band between floors
    add_beveled_box("HA_MidBelt", (w + 0.18, d + 0.16, 0.16), loc=(0, 0.1, 0.30 + h1), bevel=0.03, mat=m_cream)

    # Stepped side gable parapet walls (tường hồi) rising along left & right edges
    for sx in (-1, 1):
        add_beveled_box(f"HA_GableWall_{sx}", (0.28, d + 0.15, 1.55), loc=(sx * (w * 0.5 - 0.08), 0.1, 0.30 + h1 + h2 + 0.55), bevel=0.03, mat=m_ochre)
        add_beveled_box(f"HA_GableCap_{sx}", (0.36, d + 0.24, 0.12), loc=(sx * (w * 0.5 - 0.08), 0.1, 0.30 + h1 + h2 + 1.35), bevel=0.02, mat=m_cream)

    # --- GROUND FLOOR: Carved Timber Shopfront & Veranda ---
    front_y = 0.1 - d * 0.5
    # Recessed dark timber storefront wall
    add_beveled_box("HA_Shopfront_Back", (w - 0.7, 0.18, h1 - 0.35), loc=(0, front_y - 0.02, 0.30 + (h1 - 0.35) * 0.5), bevel=0.02, mat=m_wood_dark)
    # Warm glowing shopfront interior windows & central open-frame doorway
    for wx in (-1.85, 0.0, 1.85):
        gw = 1.25 if wx == 0.0 else 1.15
        gh = 2.20 if wx == 0.0 else 1.65
        gz = 0.30 + gh * 0.5 + (0.0 if wx == 0.0 else 0.45)
        add_beveled_box(f"HA_GF_Frame_{wx}", (gw + 0.18, 0.16, gh + 0.16), loc=(wx, front_y - 0.08, gz), bevel=0.02, mat=m_wood)
        add_beveled_box(f"HA_GF_Glow_{wx}", (gw, 0.14, gh), loc=(wx, front_y - 0.10, gz), bevel=0.01, mat=m_win_glow)
        # Wooden muntin bars
        add_beveled_box(f"HA_GF_MullionV_{wx}", (0.06, 0.18, gh), loc=(wx, front_y - 0.11, gz), bevel=0.01, mat=m_wood)
        add_beveled_box(f"HA_GF_MullionH_{wx}", (gw, 0.18, 0.06), loc=(wx, front_y - 0.11, gz + 0.25), bevel=0.01, mat=m_wood)

    # Front veranda timber columns (y = front_y - 0.75)
    ver_y = front_y - 0.75
    for cx in (-2.85, -1.05, 1.05, 2.85):
        add_cylinder(f"HA_VerCol_{cx}", 0.10, 0.09, h1 - 0.2, segments=12, loc=(cx, ver_y, 0.30 + (h1 - 0.2) * 0.5), mat=m_wood, smooth=True)
        add_beveled_box(f"HA_VerBase_{cx}", (0.28, 0.28, 0.24), loc=(cx, ver_y, 0.42), bevel=0.03, mat=m_plinth)

    # Sloped curved clay veranda awning (mái hiên)
    bm_awn = bmesh.new()
    nx_a = 14
    ny_a = 5
    awn_w = w + 0.45
    awn_d = 1.15
    grid_t = []
    grid_b = []
    for iy in range(ny_a + 1):
        t = iy / ny_a  # 0 at wall (high), 1 at outer eave (low)
        y_p = front_y + 0.05 - t * awn_d
        z_p = (0.30 + h1 + 0.08) - 0.58 * (t ** 0.78)
        row_t, row_b = [], []
        for ix in range(nx_a + 1):
            u = -0.5 + ix / nx_a
            x_p = u * awn_w
            rib = 0.022 * math.sin(ix * math.pi)
            row_t.append(bm_awn.verts.new((x_p, y_p, z_p + rib)))
            row_b.append(bm_awn.verts.new((x_p, y_p, z_p - 0.09)))
        grid_t.append(row_t)
        grid_b.append(row_b)
    for iy in range(ny_a):
        for ix in range(nx_a):
            bm_awn.faces.new([grid_t[iy][ix], grid_t[iy][ix + 1], grid_t[iy + 1][ix + 1], grid_t[iy + 1][ix]])
            bm_awn.faces.new([grid_b[iy + 1][ix], grid_b[iy + 1][ix + 1], grid_b[iy][ix + 1], grid_b[iy][ix]])
    for ix in range(nx_a):
        bm_awn.faces.new([grid_t[ny_a][ix], grid_t[ny_a][ix + 1], grid_b[ny_a][ix + 1], grid_b[ny_a][ix]])
    bmesh.ops.recalc_face_normals(bm_awn, faces=bm_awn.faces)
    create_mesh_obj("HA_VerandaRoof", bm_awn, mat=m_roof, smooth=True)

    # --- SECOND FLOOR: Wooden Balcony, Balustrade & Louvered Shutters ---
    f2_z = 0.30 + h1 + 0.12
    # Projecting timber balcony deck
    add_beveled_box("HA_BalconyDeck", (w - 0.2, 0.92, 0.14), loc=(0, front_y - 0.42, f2_z), bevel=0.02, mat=m_wood_dark)
    # Balcony top & bottom rails + vertical balusters
    bal_y = front_y - 0.82
    add_beveled_box("HA_BalRailTop", (w - 0.25, 0.09, 0.08), loc=(0, bal_y, f2_z + 0.88), bevel=0.015, mat=m_wood)
    add_beveled_box("HA_BalRailBot", (w - 0.25, 0.08, 0.07), loc=(0, bal_y, f2_z + 0.16), bevel=0.015, mat=m_wood)
    for i in range(17):
        bx = -2.85 + i * (5.7 / 16.0)
        add_beveled_box(f"HA_Baluster_{i}", (0.055, 0.055, 0.72), loc=(bx, bal_y, f2_z + 0.52), bevel=0.01, mat=m_wood)
    for sx in (-1, 1):
        add_beveled_box(f"HA_BalSideTop_{sx}", (0.08, 0.84, 0.08), loc=(sx * 2.92, front_y - 0.42, f2_z + 0.88), bevel=0.015, mat=m_wood)

    # 3 Second-floor windows with glowing panes & angled louvered shutters (cửa lá sách)
    for idx, wx in enumerate((-1.85, 0.0, 1.85)):
        wz = f2_z + 1.25
        add_beveled_box(f"HA_F2_Frame_{idx}", (1.16, 0.16, 1.56), loc=(wx, front_y - 0.02, wz), bevel=0.02, mat=m_wood)
        add_beveled_box(f"HA_F2_Glow_{idx}", (0.96, 0.14, 1.36), loc=(wx, front_y - 0.04, wz), bevel=0.01, mat=m_win_glow)
        # Left & right open louvered wooden shutters
        for side in (-1, 1):
            sh_x = wx + side * 0.70
            add_beveled_box(
                f"HA_Shutter_{idx}_{side}",
                (0.46, 0.06, 1.44),
                loc=(sh_x, front_y - 0.14, wz),
                rot=(0, 0, side * 0.35),
                bevel=0.01,
                mat=m_wood,
            )
            # Louver slats
            for k in range(5):
                lz = wz - 0.52 + k * 0.26
                add_beveled_box(
                    f"HA_Louver_{idx}_{side}_{k}",
                    (0.36, 0.08, 0.05),
                    loc=(sh_x, front_y - 0.16, lz),
                    rot=(0.35, 0, side * 0.35),
                    bevel=0.005,
                    mat=m_wood_dark,
                )

    # Carved dark-timber sign plaque above central shopfront
    add_beveled_box("HA_Signboard", (1.85, 0.10, 0.46), loc=(0, ver_y - 0.06, 0.30 + h1 - 0.32), bevel=0.02, mat=m_wood_dark)
    add_beveled_box("HA_SignGold", (1.58, 0.12, 0.28), loc=(0, ver_y - 0.07, 0.30 + h1 - 0.32), bevel=0.01, mat=m_gold)

    # --- MAIN CURVED YIN-YANG CLAY TILE ROOF (ngói âm dương) ---
    roof_z = 0.30 + h1 + h2 - 0.05
    build_vietnamese_roof(
        "HA_MainRoof",
        base_w=w + 0.02,
        base_d=d + 0.25,
        roof_h=1.65,
        eave_overhang=0.38,
        corner_lift=0.06,
        sag=0.14,
        ridge_ratio=0.95,
        loc=(0, 0.05, roof_z),
        roof_mat=m_roof,
        ridge_mat=m_ridge,
        gold_mat=m_ridge,
        add_finials=False,
    )

    # --- SCULPTED RIBBED SILK LANTERNS ---
    # 5 lanterns hanging gracefully from veranda eaves & balcony
    lantern_specs = [
        (-2.25, ver_y - 0.18, 2.38, 0.21, 0.42, 0),
        (-0.85, ver_y - 0.18, 2.52, 0.19, 0.38, 1),
        (0.85, ver_y - 0.18, 2.50, 0.19, 0.38, 2),
        (2.25, ver_y - 0.18, 2.36, 0.21, 0.42, 3),
        (0.0, front_y - 0.96, f2_z + 2.02, 0.24, 0.46, 0),
    ]
    for idx, (lx, ly, lz, lr, lh, m_idx) in enumerate(lantern_specs):
        add_silk_lantern(
            f"HA_Lantern_{idx}",
            loc=(lx, ly, lz),
            radius=lr,
            height=lh,
            silk_mat=lantern_mats[m_idx],
            wood_mat=m_wood_dark,
            gold_mat=m_gold,
        )

    # Charming terracotta planter pot + bougainvillea cluster on right veranda corner
    add_cylinder("HA_Planter", 0.22, 0.30, 0.48, segments=12, loc=(2.65, ver_y - 0.32, 0.54), mat=m_roof, smooth=True)
    for k, (ox, oy, oz, rad, mat) in enumerate([
        (0.0, 0.0, 0.92, 0.28, m_leaf),
        (0.16, -0.10, 1.05, 0.22, m_boug),
        (-0.14, 0.08, 1.12, 0.20, m_boug),
        (0.06, -0.16, 1.24, 0.18, m_boug),
    ]):
        bm_p = bmesh.new()
        bmesh.ops.create_icosphere(bm_p, subdivisions=2, radius=rad)
        bmesh.ops.scale(bm_p, vec=(1.1, 0.95, 0.8), verts=bm_p.verts)
        p_obj = create_mesh_obj(f"HA_Flower_{k}", bm_p, mat=mat, smooth=True)
        p_obj.location = Vector((2.65 + ox, ver_y - 0.32 + oy, oz))

    return finalize_and_export("hoian-house.glb")


# ---------------------------------------------------------------------------
# 4. Trống Đồng Đông Sơn Plaza Disc (trong-dong.glb, diameter ~14m, h ~0.7m)
# ---------------------------------------------------------------------------

def add_ring_band(name, r_in, r_out, z_bot, z_top, segments=64, mat=None, smooth=True):
    """Beveled concentric relief ring on the bronze drum face."""
    bm = bmesh.new()
    bevel_w = min(0.04, (r_out - r_in) * 0.22)
    profile = [
        (r_in, z_bot),
        (r_in + bevel_w, z_top),
        (r_out - bevel_w, z_top),
        (r_out, z_bot),
    ]
    rings = []
    for i in range(segments):
        ang = 2.0 * math.pi * i / segments
        c, s = math.cos(ang), math.sin(ang)
        rings.append([bm.verts.new((r * c, r * s, z)) for (r, z) in profile])

    for i in range(segments):
        nxt = (i + 1) % segments
        for j in range(len(profile) - 1):
            bm.faces.new([rings[i][j], rings[nxt][j], rings[nxt][j + 1], rings[i][j + 1]])
        # Bottom close
        bm.faces.new([rings[nxt][0], rings[i][0], rings[i][-1], rings[nxt][-1]])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return create_mesh_obj(name, bm, mat=mat, smooth=smooth)


def add_chim_lac_relief(name, angle_rad, radius, z_base, mat):
    """
    Sculpted raised relief silhouette of a stylized flying Chim Lạc (Đông Sơn bird)
    flying counter-clockwise along the frieze band.
    """
    bm = bmesh.new()
    # 2D stylized bird profile in local tangent plane (X = forward along tangent, Y = radial outward)
    pts_2d = [
        (0.72, 0.04),   # long pointed beak tip
        (0.36, 0.14),   # upper head
        (0.18, 0.24),   # head crest plume
        (0.08, 0.16),   # neck
        (0.22, 0.42),   # upper swept wing tip
        (-0.18, 0.22),  # wing trailing edge
        (-0.62, 0.14),  # upper tail feather
        (-0.46, 0.02),  # tail notch
        (-0.66, -0.14), # lower tail feather
        (-0.16, -0.10), # belly
        (0.08, -0.34),  # lower swept wing tip
        (0.24, -0.06),  # chest
        (0.36, -0.02),  # lower beak base
    ]
    h = 0.055
    bot_v = [bm.verts.new((x, y, 0.0)) for (x, y) in pts_2d]
    top_v = [bm.verts.new((x * 0.92, y * 0.92, h)) for (x, y) in pts_2d]
    n = len(pts_2d)

    # Side bevel walls
    for i in range(n):
        nxt = (i + 1) % n
        bm.faces.new([bot_v[i], bot_v[nxt], top_v[nxt], top_v[i]])
    # Top & bottom faces (triangulate cleanly via bmesh)
    f_top = bm.faces.new(top_v)
    f_bot = bm.faces.new(list(reversed(bot_v)))
    bmesh.ops.triangulate(bm, faces=[f_top, f_bot])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    obj = create_mesh_obj(name, bm, mat=mat, smooth=False)
    obj.location = Vector((radius * math.cos(angle_rad), radius * math.sin(angle_rad), z_base))
    # Align +X tangent to counter-clockwise flight direction
    obj.rotation_euler = Euler((0, 0, angle_rad + math.pi * 0.5), 'XYZ')
    return obj


def build_trong_dong():
    clear_scene()
    m_patina = make_mat("TD_Patina_Bronze", "#3E5246", roughness=0.58, metallic=0.45)
    m_bronze = make_mat("TD_Antique_Bronze", "#8B6A31", roughness=0.42, metallic=0.72)
    m_gold = make_mat("TD_Relief_Gold", "#D9AE48", roughness=0.30, metallic=0.82)
    m_gold_hi = make_mat("TD_Sun_Gold", "#F0CE6B", roughness=0.24, metallic=0.88)

    # Outer stepped ceremonial circular plinth (diameter 14.0m -> radius 7.0m, total height ~0.7m)
    add_cylinder("TD_BaseStep", 7.0, 6.85, 0.24, segments=64, loc=(0, 0, 0.12), mat=m_patina, smooth=True)
    add_cylinder("TD_DrumBody", 6.72, 6.55, 0.34, segments=64, loc=(0, 0, 0.41), mat=m_bronze, smooth=True)
    # Recessed patinated inner face
    add_cylinder("TD_InnerField", 6.28, 6.28, 0.04, segments=64, loc=(0, 0, 0.58), mat=m_patina, smooth=True)
    # Outer raised bronze rim lip
    add_ring_band("TD_OuterRim", 6.25, 6.58, 0.56, 0.66, segments=64, mat=m_gold, smooth=True)

    face_z = 0.60

    # --- 14-RAY CENTRAL SUN STARBURST (Mặt Trời 14 tia) ---
    # Domed central sun boss
    bm_boss = bmesh.new()
    bmesh.ops.create_uvsphere(bm_boss, u_segments=24, v_segments=12, radius=0.92)
    for v in bm_boss.verts:
        if v.co.z < 0:
            v.co.z = 0.0
        else:
            v.co.z *= 0.14
    boss = create_mesh_obj("TD_SunBoss", bm_boss, mat=m_gold_hi, smooth=True)
    boss.location = Vector((0, 0, face_z))

    # 14 sharp raised triangular sun rays
    n_rays = 14
    bm_rays = bmesh.new()
    r_inner = 0.84
    r_outer = 2.38
    half_ang = (math.pi / n_rays) * 0.58
    for i in range(n_rays):
        ang = 2.0 * math.pi * i / n_rays
        p_l = Vector((r_inner * math.cos(ang - half_ang), r_inner * math.sin(ang - half_ang), 0.0))
        p_r = Vector((r_inner * math.cos(ang + half_ang), r_inner * math.sin(ang + half_ang), 0.0))
        p_tip = Vector((r_outer * math.cos(ang), r_outer * math.sin(ang), 0.0))
        p_mid = Vector(((r_inner + 0.35) * math.cos(ang), (r_inner + 0.35) * math.sin(ang), 0.095))
        p_tip_hi = Vector(((r_outer - 0.15) * math.cos(ang), (r_outer - 0.15) * math.sin(ang), 0.045))

        vl = bm_rays.verts.new(p_l)
        vr = bm_rays.verts.new(p_r)
        vt = bm_rays.verts.new(p_tip)
        vm = bm_rays.verts.new(p_mid)
        vth = bm_rays.verts.new(p_tip_hi)

        bm_rays.faces.new([vl, vm, vth, vt])
        bm_rays.faces.new([vm, vr, vt, vth])
        bm_rays.faces.new([vl, vr, vm])

    bmesh.ops.recalc_face_normals(bm_rays, faces=bm_rays.faces)
    rays_obj = create_mesh_obj("TD_SunRays_14", bm_rays, mat=m_gold_hi, smooth=False)
    rays_obj.location = Vector((0, 0, face_z))

    # --- CONCENTRIC GEOMETRIC RINGS ---
    ring_specs = [
        (2.44, 2.66, 0.055, m_gold),
        (2.82, 3.00, 0.048, m_bronze),
        (3.48, 3.68, 0.055, m_gold),
        (5.06, 5.28, 0.055, m_gold),
        (5.86, 6.06, 0.055, m_gold),
    ]
    for idx, (ri, ro, rh, mat) in enumerate(ring_specs):
        add_ring_band(f"TD_Ring_{idx}", ri, ro, face_z - 0.01, face_z + rh, segments=64, mat=mat, smooth=True)

    # Geometric comb/tooth & bead relief patterns in inner & outer bands (merged into 1 fast mesh)
    bm_geo = bmesh.new()
    # Band A (radius 3.24): 48 raised radial tooth bars (văn răng lược)
    for i in range(48):
        ang = 2.0 * math.pi * i / 48
        mat_t = Matrix.Translation((3.24 * math.cos(ang), 3.24 * math.sin(ang), face_z + 0.02)) @ Matrix.Rotation(ang, 4, 'Z')
        res = bmesh.ops.create_cube(bm_geo, size=1.0)
        bmesh.ops.scale(bm_geo, vec=(0.34, 0.08, 0.045), verts=res['verts'])
        bmesh.ops.transform(bm_geo, matrix=mat_t, verts=res['verts'])

    # Band B (radius 5.56): 36 concentric circle-dot medallions (văn vòng tròn tiếp tuyến)
    for i in range(36):
        ang = 2.0 * math.pi * i / 36
        cx, cy = 5.56 * math.cos(ang), 5.56 * math.sin(ang)
        res = bmesh.ops.create_cone(bm_geo, cap_ends=True, segments=10, radius1=0.16, radius2=0.13, depth=0.045)
        bmesh.ops.translate(bm_geo, vec=(cx, cy, face_z + 0.022), verts=res['verts'])

    bmesh.ops.recalc_face_normals(bm_geo, faces=bm_geo.faces)
    create_mesh_obj("TD_GeometricMotifs", bm_geo, mat=m_gold, smooth=False)

    # --- 12 RADIAL EMBOSSED CHIM LẠC (LẠC BIRD) RELIEF MOTIFS ---
    n_birds = 12
    for i in range(n_birds):
        ang = 2.0 * math.pi * i / n_birds
        add_chim_lac_relief(f"TD_ChimLac_{i}", ang, radius=4.36, z_base=face_z, mat=m_gold_hi)

    # 4 Ceremonial bronze drum handles (quai trống) on perimeter
    for i in range(4):
        ang = math.pi * 0.25 + i * math.pi * 0.5
        hx, hy = 6.72 * math.cos(ang), 6.72 * math.sin(ang)
        add_beveled_box(
            f"TD_Handle_{i}",
            (0.28, 0.72, 0.24),
            loc=(hx, hy, 0.36),
            rot=(0, 0, ang),
            bevel=0.04,
            mat=m_gold,
            smooth=True,
        )

    return finalize_and_export("trong-dong.glb")


# ---------------------------------------------------------------------------
# 5. Anime Blooming Peach Blossom Tree — Cây Hoa Đào (peach-tree.glb, h ~6.5m)
# ---------------------------------------------------------------------------

def add_tapered_branch_curve(name, points_with_radii, mat, bevel_res=3, res_u=5):
    """
    Create an organic curved & tapered branch from a NURBS/POLY spline with radius per control point,
    then convert cleanly to a smooth mesh.
    """
    curve_data = bpy.data.curves.new(name, type='CURVE')
    curve_data.dimensions = '3D'
    curve_data.bevel_depth = 1.0  # multiplied by spline point radius!
    curve_data.bevel_resolution = bevel_res
    curve_data.resolution_u = res_u
    curve_data.use_fill_caps = True

    spline = curve_data.splines.new('NURBS')
    spline.points.add(len(points_with_radii) - 1)
    for idx, (x, y, z, r) in enumerate(points_with_radii):
        spline.points[idx].co = (x, y, z, 1.0)
        spline.points[idx].radius = r
    spline.use_endpoint_u = True
    spline.order_u = min(4, len(points_with_radii))

    c_obj = bpy.data.objects.new(name, curve_data)
    bpy.context.scene.collection.objects.link(c_obj)
    c_obj.data.materials.append(mat)

    deps = bpy.context.evaluated_depsgraph_get()
    eval_obj = c_obj.evaluated_get(deps)
    mesh = bpy.data.meshes.new_from_object(eval_obj)
    for p in mesh.polygons:
        p.use_smooth = True
    m_obj = bpy.data.objects.new(name + "_Mesh", mesh)
    bpy.context.scene.collection.objects.link(m_obj)

    bpy.data.objects.remove(c_obj, do_unlink=True)
    bpy.data.curves.remove(curve_data, do_unlink=True)
    return m_obj


def add_anime_blossom_cluster(bm, center, scale_xyz, seed, detail=2):
    """
    Append an organically sculpted, multi-lobed painterly anime blossom cloud puff into `bm`
    (NOT a sphere — flattened scalloped pillow with soft organic petal billows).
    """
    rng = random.Random(seed)
    res = bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=1.0)
    verts = res['verts']

    # Random lobe directions for organic anime cloud-canopy silhouette
    lobe_dirs = [
        Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.4, 0.8))).normalized()
        for _ in range(5)
    ]

    for v in verts:
        n = v.co.normalized()
        # Flatten underside slightly like Ghibli/Shinkai painted foliage clouds
        z_mod = 0.68 if n.z < 0 else 1.0
        # Scalloped multi-lobe displacement
        disp = 0.80
        for d in lobe_dirs:
            dot = max(0.0, n.dot(d))
            disp += 0.30 * (dot ** 2.2)
        # Fine petal cluster ruffling
        ruffle = 0.09 * math.sin(n.x * 8.5 + seed) * math.cos(n.y * 8.5 - seed)
        p = Vector((
            n.x * scale_xyz[0] * (disp + ruffle),
            n.y * scale_xyz[1] * (disp + ruffle),
            n.z * scale_xyz[2] * z_mod * (disp + ruffle * 0.75),
        ))
        v.co = p + Vector(center)


def add_five_petal_blossom(bm, center, radius, rot_euler):
    """Add a crisp stylized 5-petal peach flower accent to the blossom mesh."""
    rot_m = Euler(rot_euler, 'XYZ').to_matrix().to_4x4()
    loc_v = Vector(center)
    for k in range(5):
        ang = 2.0 * math.pi * k / 5.0
        c, s = math.cos(ang), math.sin(ang)
        c2, s2 = math.cos(ang + 0.42), math.sin(ang + 0.42)
        c3, s3 = math.cos(ang - 0.42), math.sin(ang - 0.42)
        p0 = loc_v + (rot_m @ Vector((0, 0, 0)))
        p1 = loc_v + (rot_m @ Vector((c3 * radius * 0.65, s3 * radius * 0.65, radius * 0.14)))
        p2 = loc_v + (rot_m @ Vector((c * radius, s * radius, radius * 0.22)))
        p3 = loc_v + (rot_m @ Vector((c2 * radius * 0.65, s2 * radius * 0.65, radius * 0.14)))
        bm.faces.new([bm.verts.new(p0), bm.verts.new(p1), bm.verts.new(p2), bm.verts.new(p3)])


def build_peach_tree():
    clear_scene()
    m_bark = make_mat("PT_Bark", "#4E342E", roughness=0.78)
    m_pink_deep = make_mat("PT_Blossom_Deep", "#F25C84", roughness=0.52)
    m_pink_mid = make_mat("PT_Blossom_Mid", "#FF8FAB", roughness=0.48)
    m_pink_light = make_mat("PT_Blossom_Light", "#FFB8CC", roughness=0.42)
    m_pink_hi = make_mat("PT_Blossom_Highlight", "#FFE0EB", roughness=0.38, emission_hex="#FFB8CC", emission_strength=0.16)
    m_leaf = make_mat("PT_Young_Leaf", "#639652", roughness=0.55)

    # --- ORGANIC CURVED TRUNK + FLARED ROOTS + FORKING BRANCHES ---
    # Main graceful leaning S-curved trunk
    trunk_pts = [
        (0.0, 0.0, 0.0, 0.36),
        (0.08, -0.04, 0.65, 0.28),
        (0.24, 0.06, 1.50, 0.23),
        (0.14, 0.14, 2.35, 0.19),
        (-0.04, 0.10, 3.15, 0.15),
    ]
    add_tapered_branch_curve("PT_Trunk", trunk_pts, m_bark, bevel_res=4, res_u=6)

    # 4 Flared root buttresses grounding the trunk cleanly at Z=0
    root_specs = [
        [(0.06, -0.02, 0.55, 0.15), (0.32, -0.18, 0.14, 0.10), (0.58, -0.32, 0.02, 0.04)],
        [(-0.04, 0.04, 0.52, 0.14), (-0.34, 0.22, 0.14, 0.09), (-0.60, 0.36, 0.02, 0.04)],
        [(0.02, 0.08, 0.50, 0.13), (0.14, 0.38, 0.12, 0.09), (0.24, 0.62, 0.02, 0.04)],
        [(-0.05, -0.06, 0.50, 0.13), (-0.24, -0.34, 0.12, 0.08), (-0.42, -0.56, 0.02, 0.035)],
    ]
    for idx, rpts in enumerate(root_specs):
        add_tapered_branch_curve(f"PT_Root_{idx}", rpts, m_bark, bevel_res=2, res_u=4)

    # 5 Primary sweeping branches forking organically
    branches = [
        # Branch 0: sweeping right-forward arching bough
        [(0.18, 0.10, 2.20, 0.14), (0.95, -0.35, 2.95, 0.10), (1.85, -0.78, 3.65, 0.06), (2.45, -1.05, 4.10, 0.025)],
        # Branch 1: graceful left-back sweeping bough
        [(0.08, 0.12, 2.45, 0.14), (-0.85, 0.55, 3.30, 0.10), (-1.75, 0.92, 4.05, 0.06), (-2.35, 1.15, 4.55, 0.025)],
        # Branch 2: tall central-crown leader
        [(-0.02, 0.10, 3.00, 0.13), (0.28, 0.32, 4.05, 0.09), (0.45, 0.22, 5.05, 0.055), (0.25, 0.05, 5.75, 0.025)],
        # Branch 3: sweeping left-forward bough
        [(0.10, 0.08, 2.65, 0.12), (-0.75, -0.68, 3.45, 0.085), (-1.55, -1.15, 4.15, 0.05), (-2.05, -1.38, 4.60, 0.022)],
        # Branch 4: right-back bough
        [(0.04, 0.14, 2.85, 0.12), (0.88, 0.72, 3.75, 0.085), (1.68, 1.08, 4.45, 0.05), (2.15, 1.25, 4.90, 0.022)],
    ]
    for idx, bpts in enumerate(branches):
        add_tapered_branch_curve(f"PT_Branch_{idx}", bpts, m_bark, bevel_res=3, res_u=5)

    # Secondary sub-twigs branching off primary limbs
    sub_twigs = [
        [(1.10, -0.42, 3.05, 0.065), (1.55, 0.15, 3.85, 0.038), (1.88, 0.35, 4.35, 0.018)],
        [(-0.92, 0.58, 3.38, 0.065), (-1.35, -0.05, 4.25, 0.038), (-1.65, -0.25, 4.80, 0.018)],
        [(0.28, 0.30, 4.10, 0.060), (-0.42, 0.52, 4.95, 0.035), (-0.82, 0.45, 5.48, 0.016)],
        [(0.32, 0.26, 4.35, 0.055), (1.02, -0.15, 5.10, 0.032), (1.35, -0.32, 5.52, 0.016)],
        [(-0.82, -0.72, 3.52, 0.058), (-0.35, -1.35, 4.18, 0.032), (-0.15, -1.68, 4.55, 0.016)],
        [(0.95, 0.75, 3.82, 0.055), (0.45, 1.38, 4.52, 0.032), (0.20, 1.65, 4.88, 0.016)],
    ]
    for idx, tpts in enumerate(sub_twigs):
        add_tapered_branch_curve(f"PT_Twig_{idx}", tpts, m_bark, bevel_res=2, res_u=4)

    # --- LUSH PAINTERLY LAYERED ANIME BLOSSOM CANOPIES ---
    # 4 tonal layers: Deep shadow understory -> Mid pink -> Sunlit light pink -> Crown highlights
    bm_deep = bmesh.new()
    bm_mid = bmesh.new()
    bm_light = bmesh.new()
    bm_hi = bmesh.new()
    bm_leaf = bmesh.new()

    # Anchor points around all branch tips & mid-canopy shelves
    canopy_clusters = [
        # (x, y, z, sx, sy, sz, tier)  tier: 0=deep, 1=mid, 2=light, 3=highlight
        # Right-forward bough shelf
        (2.10, -0.90, 3.85, 0.92, 0.80, 0.56, 0),
        (2.38, -1.02, 4.18, 0.85, 0.74, 0.52, 1),
        (2.25, -0.82, 4.45, 0.68, 0.60, 0.44, 2),
        (1.65, -0.52, 3.62, 0.78, 0.68, 0.48, 0),
        (1.85, 0.28, 4.35, 0.82, 0.72, 0.52, 1),
        (1.92, 0.35, 4.68, 0.64, 0.56, 0.40, 2),

        # Left-back bough shelf
        (-2.05, 1.02, 4.25, 0.95, 0.82, 0.58, 0),
        (-2.32, 1.12, 4.62, 0.86, 0.76, 0.54, 1),
        (-2.15, 0.95, 4.92, 0.70, 0.62, 0.44, 2),
        (-1.45, 0.65, 4.05, 0.76, 0.68, 0.48, 0),
        (-1.60, -0.22, 4.78, 0.84, 0.72, 0.52, 1),
        (-1.52, -0.18, 5.10, 0.66, 0.58, 0.42, 2),

        # Left-forward bough shelf
        (-1.82, -1.22, 4.32, 0.90, 0.78, 0.54, 0),
        (-2.02, -1.35, 4.68, 0.82, 0.72, 0.50, 1),
        (-1.85, -1.18, 4.98, 0.64, 0.56, 0.42, 2),
        (-0.22, -1.52, 4.48, 0.82, 0.72, 0.50, 1),
        (-0.15, -1.45, 4.80, 0.62, 0.55, 0.40, 2),

        # Right-back bough shelf
        (1.88, 1.12, 4.62, 0.92, 0.80, 0.56, 0),
        (2.12, 1.22, 4.98, 0.84, 0.74, 0.52, 1),
        (1.98, 1.08, 5.28, 0.68, 0.58, 0.42, 2),
        (0.28, 1.52, 4.82, 0.82, 0.74, 0.52, 1),
        (0.22, 1.45, 5.15, 0.65, 0.56, 0.40, 2),

        # Upper central crown (dramatic tiered anime silhouette peaking at ~6.5m)
        (0.15, 0.12, 5.05, 1.08, 0.96, 0.64, 0),
        (-0.72, 0.42, 5.38, 0.92, 0.82, 0.58, 1),
        (1.12, -0.22, 5.38, 0.90, 0.80, 0.56, 1),
        (0.25, 0.08, 5.62, 1.02, 0.92, 0.62, 2),
        (-0.55, 0.32, 5.82, 0.76, 0.68, 0.50, 2),
        (0.95, -0.18, 5.78, 0.74, 0.66, 0.48, 2),
        (0.18, 0.06, 6.08, 0.78, 0.70, 0.48, 3),
        (-0.32, -0.25, 5.95, 0.60, 0.54, 0.40, 3),
        (0.65, 0.30, 5.92, 0.58, 0.52, 0.38, 3),
    ]

    tier_bms = [bm_deep, bm_mid, bm_light, bm_hi]
    for idx, (cx, cy, cz, sx, sy, sz, tier) in enumerate(canopy_clusters):
        add_anime_blossom_cluster(tier_bms[tier], (cx, cy, cz), (sx, sy, sz), seed=100 + idx * 17, detail=2)

    # Scatter 60 crisp 5-petal peach blossoms around the outer silhouette & hanging twigs
    rng = random.Random(2026)
    for k in range(60):
        # Pick a random canopy cluster and place a crisp 5-petal blossom on its outer rim
        cx, cy, cz, sx, sy, sz, tier = canopy_clusters[k % len(canopy_clusters)]
        ang = rng.uniform(0, 2.0 * math.pi)
        elev = rng.uniform(-0.35, 0.85)
        bx = cx + sx * 1.05 * math.cos(ang) * math.cos(elev)
        by = cy + sy * 1.05 * math.sin(ang) * math.cos(elev)
        bz = cz + sz * 1.05 * math.sin(elev)
        target_bm = bm_hi if k % 3 == 0 else (bm_light if k % 2 == 0 else bm_mid)
        add_five_petal_blossom(
            target_bm,
            (bx, by, bz),
            radius=rng.uniform(0.11, 0.17),
            rot_euler=(rng.uniform(-0.7, 0.7), rng.uniform(-0.7, 0.7), rng.uniform(0, 6.28)),
        )

    # Subtle spring young leaf accents tucked near branch forks
    leaf_spots = [
        (0.85, -0.30, 2.95), (-0.78, 0.48, 3.25), (0.30, 0.28, 3.95),
        (-0.70, -0.62, 3.40), (0.82, 0.65, 3.68), (1.42, 0.08, 3.80),
        (-1.25, -0.02, 4.18), (0.10, 0.10, 4.70),
    ]
    for idx, (lx, ly, lz) in enumerate(leaf_spots):
        add_anime_blossom_cluster(bm_leaf, (lx, ly, lz), (0.28, 0.22, 0.16), seed=500 + idx, detail=1)

    for b_name, bm_cur, mat in [
        ("PT_Canopy_Deep", bm_deep, m_pink_deep),
        ("PT_Canopy_Mid", bm_mid, m_pink_mid),
        ("PT_Canopy_Light", bm_light, m_pink_light),
        ("PT_Canopy_Highlight", bm_hi, m_pink_hi),
        ("PT_Young_Leaves", bm_leaf, m_leaf),
    ]:
        bmesh.ops.recalc_face_normals(bm_cur, faces=bm_cur.faces)
        create_mesh_obj(b_name, bm_cur, mat=mat, smooth=True)

    return finalize_and_export("peach-tree.glb")


# ---------------------------------------------------------------------------
# 6. Contact-Sheet Visual Self-Check Render
# ---------------------------------------------------------------------------

def render_contact_sheet():
    clear_scene()
    scene = bpy.context.scene

    # Pick available EEVEE engine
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

    # Anime golden-hour sky world
    world = bpy.data.worlds.new("AnimePreviewWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = hex_to_linear("#CFE4FF")
        bg.inputs["Strength"].default_value = 0.85

    # Warm sunlight key + cool lavender fill
    sun_data = bpy.data.lights.new("AnimeSun", type='SUN')
    sun_data.energy = 3.8
    sun_data.color = (1.0, 0.92, 0.80)
    sun_obj = bpy.data.objects.new("AnimeSun", sun_data)
    scene.collection.objects.link(sun_obj)
    sun_obj.rotation_euler = Euler((math.radians(48), math.radians(15), math.radians(-38)), 'XYZ')

    fill_data = bpy.data.lights.new("CoolFill", type='AREA')
    fill_data.energy = 1200.0
    fill_data.size = 20.0
    fill_data.color = (0.72, 0.84, 1.0)
    fill_obj = bpy.data.objects.new("CoolFill", fill_data)
    scene.collection.objects.link(fill_obj)
    fill_obj.location = Vector((-14, -18, 12))
    fill_obj.rotation_euler = Euler((math.radians(65), 0, math.radians(-35)), 'XYZ')

    # Clean studio ground plane
    m_ground = make_mat("PreviewGround", "#D9D2C5", roughness=0.85)
    bm_g = bmesh.new()
    bmesh.ops.create_grid(bm_g, x_segments=1, y_segments=1, size=60.0)
    create_mesh_obj("Ground", bm_g, mat=m_ground, smooth=False)

    # Import all 5 exported GLBs and arrange in a clean showcase gallery
    placements = [
        ("doan-mon.glb", (-10.0, 7.5, 0.0), 0.14),
        ("ngo-mon.glb", (8.5, 7.5, 0.0), -0.14),
        ("hoian-house.glb", (-12.5, -8.0, 0.0), 0.30),
        ("trong-dong.glb", (0.0, -9.5, 0.0), 0.0),
        ("peach-tree.glb", (11.5, -7.5, 0.0), -0.25),
    ]

    for fname, pos, rot_z in placements:
        fpath = os.path.join(OUTPUT_DIR, fname)
        before = set(bpy.context.scene.objects)
        bpy.ops.import_scene.gltf(filepath=fpath)
        imported = [o for o in bpy.context.scene.objects if o not in before]
        # Parent top-level imported objects to an empty so we can move/rotate cleanly
        roots = [o for o in imported if o.parent is None]
        empty = bpy.data.objects.new(f"Holder_{fname}", None)
        scene.collection.objects.link(empty)
        empty.location = Vector(pos)
        empty.rotation_euler = Euler((0, 0, rot_z), 'XYZ')
        for r in roots:
            r.parent = empty

    # Camera framing all 5 assets cleanly in a 3/4 heroic view
    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 30.0
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = Vector((0.0, -34.0, 17.5))
    direction = Vector((0.0, -0.5, 3.0)) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam_obj

    bpy.ops.render.render(write_still=True)
    print(f"[PREVIEW] Rendered contact sheet to {PREVIEW_PATH}")


def main():
    stats = []
    stats.append(build_doan_mon())
    stats.append(build_ngo_mon())
    stats.append(build_hoian_house())
    stats.append(build_trong_dong())
    stats.append(build_peach_tree())
    render_contact_sheet()

    print("\n=== LANDMARK EXPORT SUMMARY ===")
    for s in stats:
        print(
            f"  {s['file']:18s} | {s['size_kb']:6.1f} KB | {s['tris']:6d} tris "
            f"| W={s['width']:.2f}m H={s['height']:.2f}m D={s['depth']:.2f}m"
        )


if __name__ == "__main__":
    main()
