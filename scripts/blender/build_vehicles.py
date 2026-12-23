r"""
Blender 5.3 Anime-Style Vehicle Generator for "Bon Bon Chở Tết"
Generates:
  1. d:\Tết Âm\public\models\scooter-tet.glb
  2. d:\Tết Âm\public\models\car-tet.glb
  3. Preview render PNG for visual verification

Conventions (exported glTF Y-up):
  - Front faces +Z (built facing -Y in Blender Z-up)
  - Up faces +Y (built along +Z in Blender Z-up)
  - Bottom of tires sits cleanly at Y = 0 (Z = 0 in Blender)
  - Wheel objects have local origin at axle center and spin around local X
"""

import os
import math
import random
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

# ---------------------------------------------------------------------------
# Output paths
# ---------------------------------------------------------------------------
MODELS_DIR = r"d:\Tết Âm\public\models"
SCOOTER_GLB = os.path.join(MODELS_DIR, "scooter-tet.glb")
CAR_GLB = os.path.join(MODELS_DIR, "car-tet.glb")
PREVIEW_PNG = r"C:\Users\PC\.gemini\antigravity\brain\d607535b-a78b-46c7-a3f7-b3753790084d\scratch\preview-vehicles-v2.png"

os.makedirs(MODELS_DIR, exist_ok=True)
os.makedirs(os.path.dirname(PREVIEW_PNG), exist_ok=True)


# ---------------------------------------------------------------------------
# Helpers: Scene, Materials, Geometry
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


def make_material(
    name,
    hex_color,
    roughness=0.35,
    metallic=0.0,
    coat=0.0,
    coat_roughness=0.1,
    emission_hex=None,
    emission_strength=0.0,
):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = hex_to_linear(hex_color)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = coat_roughness
    if emission_hex and emission_strength > 0.0:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = hex_to_linear(emission_hex)
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def set_smooth(obj):
    if obj.type != "MESH":
        return
    mesh = obj.data
    n_polys = len(mesh.polygons)
    if n_polys > 0:
        mesh.polygons.foreach_set("use_smooth", [True] * n_polys)
    mesh.update()


def assign_mat(obj, mat):
    if obj.data.materials:
        obj.data.materials[0] = mat
    else:
        obj.data.materials.append(mat)


def add_subsurf(obj, levels=2, apply=True):
    mod = obj.modifiers.new(name="Subsurf", type="SUBSURF")
    mod.levels = levels
    mod.render_levels = levels
    if apply:
        apply_modifiers(obj)


def add_solidify(obj, thickness=0.015, offset=0.0, apply=True):
    mod = obj.modifiers.new(name="Solidify", type="SOLIDIFY")
    mod.thickness = thickness
    mod.offset = offset
    if apply:
        apply_modifiers(obj)


def add_bevel(obj, width=0.015, segments=2, apply=True):
    mod = obj.modifiers.new(name="Bevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(30)
    if apply:
        apply_modifiers(obj)


def apply_modifiers(obj):
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    for mod in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=mod.name)


def create_mesh_obj(name, bm, mat=None, location=(0, 0, 0), rotation=(0, 0, 0)):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler = rotation
    if mat is not None:
        assign_mat(obj, mat)
    set_smooth(obj)
    return obj


def join_objects(objs, target_name, keep_origin=None):
    """Join a list of mesh objects into a single mesh object."""
    valid = [o for o in objs if o is not None and o.type == "MESH"]
    if not valid:
        return None
    bpy.ops.object.select_all(action="DESELECT")
    for o in valid:
        o.select_set(True)
    bpy.context.view_layer.objects.active = valid[0]
    if len(valid) > 1:
        bpy.ops.object.join()
    res = bpy.context.view_layer.objects.active
    res.name = target_name
    if res.data:
        res.data.name = target_name
    if keep_origin is not None:
        # Move mesh data so object origin sits at keep_origin
        origin_vec = Vector(keep_origin)
        # Apply current transforms first so world coords match mesh coords
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        for v in res.data.vertices:
            v.co -= origin_vec
        res.data.update()
        res.location = origin_vec
    set_smooth(res)
    return res


def make_curve_tube(name, points, radii, mat, bevel_res=4, res_u=10, use_nurbs=True):
    """Create a smooth tapered tube along 3D points using Blender curves, converted to mesh."""
    curve_data = bpy.data.curves.new(name + "_curve", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.resolution_u = res_u
    curve_data.bevel_depth = 1.0  # scaled per-point via radius
    curve_data.bevel_resolution = bevel_res
    curve_data.use_fill_caps = True

    spline = curve_data.splines.new("NURBS" if use_nurbs else "POLY")
    spline.points.add(len(points) - 1)
    for i, (pt, rad) in enumerate(zip(points, radii)):
        spline.points[i].co = (pt[0], pt[1], pt[2], 1.0)
        spline.points[i].radius = rad
    if use_nurbs:
        spline.use_endpoint_u = True
        spline.order_u = min(4, len(points))

    obj = bpy.data.objects.new(name, curve_data)
    bpy.context.collection.objects.link(obj)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target="MESH")
    obj = bpy.context.view_layer.objects.active
    assign_mat(obj, mat)
    set_smooth(obj)
    return obj


def make_lathe(name, profile_rz, segments=28, mat=None, location=(0, 0, 0), rotation=(0, 0, 0)):
    """Spin a 2D (radius, z) profile around the Z axis."""
    bm = bmesh.new()
    rings = []
    for r, z in profile_rz:
        if r <= 1e-5:
            v = bm.verts.new((0.0, 0.0, z))
            rings.append([v])
        else:
            ring = []
            for s in range(segments):
                ang = (2.0 * math.pi * s) / segments
                ring.append(bm.verts.new((r * math.cos(ang), r * math.sin(ang), z)))
            rings.append(ring)

    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        if len(r0) == 1 and len(r1) > 1:
            c = r0[0]
            for s in range(segments):
                bm.faces.new((c, r1[(s + 1) % segments], r1[s]))
        elif len(r0) > 1 and len(r1) == 1:
            c = r1[0]
            for s in range(segments):
                bm.faces.new((r0[s], r0[(s + 1) % segments], c))
        elif len(r0) > 1 and len(r1) > 1:
            for s in range(segments):
                sn = (s + 1) % segments
                bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return create_mesh_obj(name, bm, mat=mat, location=location, rotation=rotation)


def make_loft(name, sections, mat=None, closed_u=True, cap_start=True, cap_end=True):
    """Loft a smooth mesh through a list of rings (each ring = list of (x,y,z) points)."""
    bm = bmesh.new()
    rings = []
    for sec in sections:
        rings.append([bm.verts.new(p) for p in sec])

    n_pts = len(rings[0])
    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        count = n_pts if closed_u else n_pts - 1
        for j in range(count):
            jn = (j + 1) % n_pts
            bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))

    if closed_u and cap_start:
        bm.faces.new(list(reversed(rings[0])))
    if closed_u and cap_end:
        bm.faces.new(rings[-1])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return create_mesh_obj(name, bm, mat=mat)


def make_ellipsoid(name, radii=(0.1, 0.1, 0.1), location=(0, 0, 0), rotation=(0, 0, 0),
                   segments=18, rings=12, mat=None):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=rings, radius=1.0)
    for v in bm.verts:
        v.co.x *= radii[0]
        v.co.y *= radii[1]
        v.co.z *= radii[2]
    return create_mesh_obj(name, bm, mat=mat, location=location, rotation=rotation)


def make_cylinder(name, radius=0.05, depth=0.2, segments=18, location=(0, 0, 0),
                  rotation=(0, 0, 0), mat=None, radius2=None):
    bm = bmesh.new()
    r2 = radius if radius2 is None else radius2
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segments,
        radius1=radius,
        radius2=r2,
        depth=depth,
    )
    return create_mesh_obj(name, bm, mat=mat, location=location, rotation=rotation)


def make_torus_x(name, major_r, minor_r, major_seg=32, minor_seg=14,
                 location=(0, 0, 0), mat=None, scale_x=1.0):
    """Create a smooth torus revolving around the X axis (wheel tire orientation)."""
    bm = bmesh.new()
    rings = []
    for i in range(major_seg):
        theta = (2.0 * math.pi * i) / major_seg
        cy = major_r * math.cos(theta)
        cz = major_r * math.sin(theta)
        ring = []
        for j in range(minor_seg):
            phi = (2.0 * math.pi * j) / minor_seg
            r_off = minor_r * math.cos(phi)
            x = minor_r * math.sin(phi) * scale_x
            y = cy + r_off * math.cos(theta)
            z = cz + r_off * math.sin(theta)
            ring.append(bm.verts.new((x, y, z)))
        rings.append(ring)

    for i in range(major_seg):
        inext = (i + 1) % major_seg
        for j in range(minor_seg):
            jnext = (j + 1) % minor_seg
            bm.faces.new((rings[i][j], rings[inext][j], rings[inext][jnext], rings[i][jnext]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return create_mesh_obj(name, bm, mat=mat, location=location)


# ---------------------------------------------------------------------------
# Shared Wheel Builder (local origin at axle center, spins around local X)
# ---------------------------------------------------------------------------
def build_wheel(name, center, major_r, minor_r, tire_width_scale,
                mat_tire, mat_whitewall, mat_chrome, mat_hub, spokes=6, is_car=False):
    parts = []
    cx, cy, cz = center

    # Tire torus around X
    tire = make_torus_x(
        name + "_tire", major_r, minor_r,
        major_seg=30, minor_seg=14, location=center,
        mat=mat_tire, scale_x=tire_width_scale
    )
    parts.append(tire)

    # Whitewall rings (both sides)
    ww_offset = minor_r * tire_width_scale * 0.72
    for side in (-1, 1):
        ww = make_torus_x(
            f"{name}_ww_{side}", major_r - minor_r * 0.45, minor_r * 0.34,
            major_seg=26, minor_seg=8,
            location=(cx + side * ww_offset, cy, cz),
            mat=mat_whitewall, scale_x=0.35
        )
        parts.append(ww)

    # Chrome outer rim ring
    rim_r = major_r - minor_r * 0.75
    rim = make_torus_x(
        name + "_rim", rim_r, minor_r * 0.28,
        major_seg=26, minor_seg=10,
        location=center, mat=mat_chrome, scale_x=tire_width_scale * 1.4
    )
    parts.append(rim)

    # Hub disc / center cap
    hub_thick = minor_r * tire_width_scale * (1.25 if is_car else 1.05)
    hub_disc = make_cylinder(
        name + "_hubdisc", radius=rim_r * (0.72 if is_car else 0.38),
        depth=hub_thick, segments=22,
        location=center, rotation=(0, math.pi / 2, 0), mat=mat_hub
    )
    parts.append(hub_disc)

    # Domed chrome hubcap on outer side(s)
    cap_r = rim_r * (0.52 if is_car else 0.32)
    for side in (-1, 1):
        cap = make_ellipsoid(
            f"{name}_cap_{side}",
            radii=(minor_r * 0.35, cap_r, cap_r),
            location=(cx + side * (hub_thick * 0.48), cy, cz),
            segments=18, rings=10, mat=mat_chrome
        )
        parts.append(cap)

    # Spokes so wheel rotation is super readable!
    for i in range(spokes):
        ang = (2.0 * math.pi * i) / spokes
        sy = math.cos(ang) * (rim_r * 0.52)
        sz = math.sin(ang) * (rim_r * 0.52)
        spoke = make_cylinder(
            f"{name}_spoke_{i}",
            radius=0.011 if is_car else 0.0085,
            depth=rim_r * 0.96,
            segments=8,
            location=(cx, cy + sy * 0.45, cz + sz * 0.45),
            rotation=(ang + math.pi / 2, 0, 0),
            mat=mat_chrome
        )
        parts.append(spoke)

    return join_objects(parts, name, keep_origin=center)


# ---------------------------------------------------------------------------
# MODEL 1: SCOOTER-TET.GLB
# ---------------------------------------------------------------------------
def build_scooter():
    clear_scene()
    random.seed(2026)

    # Anime Palette Materials (clean Principled BSDF, crisp specular, zero noise)
    m_red = make_material("Scooter_Red", "#D92B3A", roughness=0.20, coat=0.85, coat_roughness=0.08)
    m_cream = make_material("Scooter_Cream", "#FFF8EA", roughness=0.26, coat=0.55)
    m_chrome = make_material("Scooter_Chrome", "#E8ECF2", roughness=0.14, metallic=0.92)
    m_dark_metal = make_material("Scooter_DarkMetal", "#2C3038", roughness=0.38, metallic=0.75)
    m_rubber = make_material("Scooter_Rubber", "#202226", roughness=0.78)
    m_whitewall = make_material("Scooter_Whitewall", "#F7F1E3", roughness=0.55)
    m_leather = make_material("Scooter_Leather", "#6D3B22", roughness=0.52)
    m_wicker = make_material("Scooter_Wicker", "#C98B4B", roughness=0.68)
    m_wicker_dark = make_material("Scooter_WickerDark", "#A16831", roughness=0.72)
    m_headlight = make_material("Scooter_Headlight", "#FFF3C4", roughness=0.10,
                                emission_hex="#FFE29A", emission_strength=2.4)
    m_blinker = make_material("Scooter_Blinker", "#FFAA22", roughness=0.18,
                              emission_hex="#FF9911", emission_strength=1.4)
    m_taillight = make_material("Scooter_Taillight", "#FF2438", roughness=0.15,
                                emission_hex="#FF1E32", emission_strength=2.2)
    m_bark = make_material("Peach_Bark", "#4D2F2B", roughness=0.75)
    m_petal_deep = make_material("Peach_PetalDeep", "#FF7597", roughness=0.40)
    m_petal_soft = make_material("Peach_PetalSoft", "#FFB3C6", roughness=0.38)
    m_stamen = make_material("Peach_Stamen", "#FFD166", roughness=0.35,
                             emission_hex="#FFD166", emission_strength=0.45)
    m_leaf = make_material("Peach_Leaf", "#3FA65C", roughness=0.45)

    # Rider Materials
    m_skin = make_material("Rider_Skin", "#FFE0C8", roughness=0.44)
    m_hair = make_material("Rider_Hair", "#231B2E", roughness=0.36, coat=0.35)
    m_aodai = make_material("Rider_AoDai_Mat", "#E63946", roughness=0.42, coat=0.15)
    m_gold = make_material("Rider_Gold", "#F4C430", roughness=0.24, metallic=0.82)
    m_pants = make_material("Rider_Pants", "#FFF6E5", roughness=0.48)
    m_nonla = make_material("Rider_NonLa", "#F5E1B9", roughness=0.60)
    m_eye = make_material("Rider_Eye", "#1B1624", roughness=0.15)
    m_eye_hi = make_material("Rider_EyeHi", "#FFFFFF", roughness=0.1,
                             emission_hex="#FFFFFF", emission_strength=0.6)
    m_blush = make_material("Rider_Blush", "#FF9EAA", roughness=0.55)

    # 1. WHEELS (outer radius = 0.225 + 0.068 = 0.293m -> axle Z = 0.293m, bottom at Z = 0.0)
    axle_z = 0.293
    front_y = -0.64
    rear_y = 0.62

    build_wheel(
        "Wheel_Front", (0.0, front_y, axle_z),
        major_r=0.225, minor_r=0.068, tire_width_scale=0.88,
        mat_tire=m_rubber, mat_whitewall=m_whitewall,
        mat_chrome=m_chrome, mat_hub=m_dark_metal, spokes=8, is_car=False
    )
    build_wheel(
        "Wheel_Rear", (0.0, rear_y, axle_z),
        major_r=0.225, minor_r=0.068, tire_width_scale=0.95,
        mat_tire=m_rubber, mat_whitewall=m_whitewall,
        mat_chrome=m_chrome, mat_hub=m_dark_metal, spokes=8, is_car=False
    )

    body_parts = []

    # 2. SCULPTED VESPA/SUPER CUB MONOCOQUE BODY (smooth lofted fairing + subsurf)
    # Cross-section ellipses along Y from front neck (-0.42) to rear tail (+0.96)
    def body_ring(y, z_center, rx, rz, flat_bottom=0.0):
        pts = []
        n = 16
        for i in range(n):
            ang = (2.0 * math.pi * i) / n
            x = rx * math.cos(ang)
            z = z_center + rz * math.sin(ang)
            if flat_bottom > 0 and z < flat_bottom:
                z = flat_bottom
            pts.append((x, y, z))
        return pts

    rear_body_sections = [
        body_ring(-0.08, 0.36, 0.14, 0.08, flat_bottom=0.28),
        body_ring(0.10, 0.44, 0.17, 0.15, flat_bottom=0.30),
        body_ring(0.32, 0.56, 0.21, 0.19, flat_bottom=0.36),
        body_ring(0.56, 0.58, 0.23, 0.20, flat_bottom=0.38),
        body_ring(0.76, 0.56, 0.20, 0.17, flat_bottom=0.40),
        body_ring(0.92, 0.53, 0.13, 0.12, flat_bottom=0.43),
        body_ring(0.98, 0.52, 0.05, 0.05, flat_bottom=0.48),
    ]
    rear_body = make_loft("Scooter_RearBody", rear_body_sections, mat=m_red)
    add_subsurf(rear_body, levels=1, apply=True)
    body_parts.append(rear_body)

    # Step-through center spine & floorboard
    floor_sections = [
        body_ring(-0.46, 0.31, 0.18, 0.05, flat_bottom=0.27),
        body_ring(-0.28, 0.30, 0.21, 0.05, flat_bottom=0.26),
        body_ring(-0.06, 0.31, 0.20, 0.06, flat_bottom=0.26),
        body_ring(0.12, 0.34, 0.17, 0.07, flat_bottom=0.28),
    ]
    floorboard = make_loft("Scooter_Floorboard", floor_sections, mat=m_red)
    add_subsurf(floorboard, levels=1, apply=True)
    body_parts.append(floorboard)

    # Dark rubber floor mat strips
    for sx in (-0.11, -0.05, 0.05, 0.11):
        strip = make_ellipsoid(
            f"FloorStrip_{sx:.2f}", radii=(0.014, 0.19, 0.008),
            location=(sx, -0.22, 0.355), segments=10, rings=6, mat=m_rubber
        )
        body_parts.append(strip)

    # Front steering neck column (red fairing tube)
    neck = make_curve_tube(
        "Scooter_Neck",
        points=[(0.0, -0.44, 0.34), (0.0, -0.49, 0.62), (0.0, -0.54, 0.92)],
        radii=[0.095, 0.088, 0.078],
        mat=m_red, bevel_res=6, res_u=12
    )
    body_parts.append(neck)

    # 3. ICONIC CURVED CREAM LEG SHIELD (Yếm xe)
    # Sculpted curved shell sweeping smoothly from neck down to floorboard and flaring wide
    shield_sections = []
    z_levels = [
        (0.32, -0.44, 0.24, 0.05),
        (0.45, -0.47, 0.27, 0.07),
        (0.60, -0.50, 0.26, 0.08),
        (0.76, -0.53, 0.21, 0.07),
        (0.88, -0.54, 0.13, 0.04),
    ]
    for z, y_base, half_w, curve_depth in z_levels:
        row = []
        n_arc = 13
        for j in range(n_arc):
            u = -1.0 + 2.0 * j / (n_arc - 1)  # -1 to +1
            x = half_w * u
            # Curve backward at the outer edges like a classic Super Cub leg shield
            y = y_base - curve_depth * (1.0 - u * u) + 0.04 * (u * u)
            row.append((x, y, z))
        shield_sections.append(row)

    leg_shield = make_loft(
        "Scooter_LegShield", shield_sections, mat=m_cream,
        closed_u=False, cap_start=False, cap_end=False
    )
    add_solidify(leg_shield, thickness=0.022, offset=0.0, apply=True)
    add_subsurf(leg_shield, levels=1, apply=True)
    body_parts.append(leg_shield)

    # 4. FRONT & REAR MUDGUARDS (Dè trước / Dè sau)
    def make_fender(name, cy, cz, r_arc, half_w, ang_start, ang_end, mat):
        secs = []
        n_u = 12
        n_v = 9
        for i in range(n_u):
            t = i / (n_u - 1)
            ang = ang_start + (ang_end - ang_start) * t
            # Slight flare at ends
            w = half_w * (1.0 - 0.18 * (2 * t - 1) ** 2)
            row = []
            for j in range(n_v):
                u = -1.0 + 2.0 * j / (n_v - 1)
                x = w * u
                r_local = r_arc - 0.032 * (u * u)
                y = cy - r_local * math.cos(ang)
                z = cz + r_local * math.sin(ang)
                row.append((x, y, z))
            secs.append(row)
        obj = make_loft(name, secs, mat=mat, closed_u=False, cap_start=False, cap_end=False)
        add_solidify(obj, thickness=0.016, offset=0.0, apply=True)
        add_subsurf(obj, levels=1, apply=True)
        return obj

    body_parts.append(make_fender(
        "Scooter_FrontFender", front_y, axle_z, 0.345, 0.105,
        math.radians(18), math.radians(132), m_red
    ))
    body_parts.append(make_fender(
        "Scooter_RearFender", rear_y, axle_z, 0.345, 0.115,
        math.radians(60), math.radians(185), m_red
    ))

    # Front chrome fork legs
    for sx in (-0.082, 0.082):
        fork = make_curve_tube(
            f"Scooter_Fork_{sx:.2f}",
            points=[(sx, front_y, axle_z), (sx * 0.92, -0.57, 0.56), (sx * 0.72, -0.53, 0.85)],
            radii=[0.018, 0.020, 0.020], mat=m_chrome, bevel_res=4, res_u=8
        )
        body_parts.append(fork)

    # 5. HANDLEBAR COWLING, HEADLIGHT, GRIPS & MIRRORS
    # Sculpted handlebar nacelle
    nacelle = make_ellipsoid(
        "Scooter_Nacelle", radii=(0.13, 0.10, 0.075),
        location=(0.0, -0.55, 0.96), segments=20, rings=12, mat=m_red
    )
    body_parts.append(nacelle)

    # Chrome headlight bezel + glowing warm lens
    hl_pos = (0.0, -0.645, 0.965)
    hl_bezel = make_cylinder(
        "Scooter_HeadlightBezel", radius=0.076, depth=0.045, segments=24,
        location=hl_pos, rotation=(math.pi / 2, 0, 0), mat=m_chrome
    )
    body_parts.append(hl_bezel)

    hl_lens = make_ellipsoid(
        "Scooter_HeadlightLens", radii=(0.068, 0.028, 0.068),
        location=(0.0, -0.665, 0.965), segments=20, rings=10, mat=m_headlight
    )
    body_parts.append(hl_lens)

    # Speedometer dial inset
    speedo_ring = make_cylinder(
        "Scooter_SpeedoRing", radius=0.046, depth=0.016, segments=20,
        location=(0.0, -0.53, 1.028), rotation=(math.radians(22), 0, 0), mat=m_chrome
    )
    speedo_face = make_cylinder(
        "Scooter_SpeedoFace", radius=0.039, depth=0.018, segments=20,
        location=(0.0, -0.53, 1.030), rotation=(math.radians(22), 0, 0), mat=m_cream
    )
    body_parts.extend([speedo_ring, speedo_face])

    # Cute round blinkers on left & right of headlight
    for sx in (-0.155, 0.155):
        stem = make_cylinder(
            f"BlinkerStem_{sx:.2f}", radius=0.008, depth=0.05, segments=8,
            location=(sx * 0.84, -0.57, 0.95), rotation=(0, math.pi / 2, 0), mat=m_chrome
        )
        bulb = make_ellipsoid(
            f"Blinker_{sx:.2f}", radii=(0.024, 0.028, 0.024),
            location=(sx, -0.58, 0.95), segments=14, rings=10, mat=m_blinker
        )
        body_parts.extend([stem, bulb])

    # Swept chrome handlebars + brown leather grips + round mirrors
    for side in (-1, 1):
        bar = make_curve_tube(
            f"Handlebar_{side}",
            points=[
                (side * 0.10, -0.54, 0.96),
                (side * 0.22, -0.51, 0.97),
                (side * 0.35, -0.45, 0.96),
            ],
            radii=[0.014, 0.014, 0.013], mat=m_chrome, bevel_res=4, res_u=8
        )
        grip = make_curve_tube(
            f"Grip_{side}",
            points=[
                (side * 0.25, -0.50, 0.968),
                (side * 0.36, -0.445, 0.958),
            ],
            radii=[0.020, 0.021], mat=m_leather, bevel_res=5, res_u=6
        )
        # Round mirror on curved chrome stalk
        stalk = make_curve_tube(
            f"MirrorStalk_{side}",
            points=[
                (side * 0.20, -0.52, 0.98),
                (side * 0.24, -0.52, 1.07),
                (side * 0.28, -0.50, 1.13),
            ],
            radii=[0.006, 0.006, 0.006], mat=m_chrome, bevel_res=4, res_u=8
        )
        mirror_head = make_ellipsoid(
            f"MirrorHead_{side}", radii=(0.048, 0.016, 0.048),
            location=(side * 0.29, -0.50, 1.14),
            rotation=(0, 0, side * math.radians(-18)),
            segments=16, rings=10, mat=m_chrome
        )
        body_parts.extend([bar, grip, stalk, mirror_head])

    # 6. SCULPTED PADDED BROWN LEATHER SEAT
    seat_sections = [
        body_ring(-0.02, 0.72, 0.13, 0.055),
        body_ring(0.14, 0.73, 0.175, 0.068),
        body_ring(0.32, 0.74, 0.185, 0.070),
        body_ring(0.48, 0.745, 0.165, 0.062),
        body_ring(0.56, 0.73, 0.10, 0.042),
    ]
    seat = make_loft("Scooter_Seat", seat_sections, mat=m_leather)
    add_subsurf(seat, levels=1, apply=True)
    body_parts.append(seat)

    # Cream seat piping trim
    piping = make_curve_tube(
        "Scooter_SeatPiping",
        points=[
            (0.0, -0.02, 0.69), (0.17, 0.14, 0.69), (0.18, 0.36, 0.70),
            (0.14, 0.54, 0.71), (0.0, 0.56, 0.71),
            (-0.14, 0.54, 0.71), (-0.18, 0.36, 0.70), (-0.17, 0.14, 0.69), (0.0, -0.02, 0.69)
        ],
        radii=[0.009] * 9, mat=m_cream, bevel_res=3, res_u=8
    )
    body_parts.append(piping)

    # 7. FRONT WOVEN WICKER BASKET (Giỏ xe)
    basket_profile = [
        (0.0, 0.0), (0.10, 0.0), (0.125, 0.03), (0.145, 0.12),
        (0.165, 0.21), (0.172, 0.225), (0.155, 0.225), (0.140, 0.12),
        (0.115, 0.025), (0.0, 0.025)
    ]
    basket = make_lathe(
        "Scooter_Basket", basket_profile, segments=24,
        mat=m_wicker, location=(0.0, -0.73, 0.67)
    )
    # Slightly flatten Y so it sits nicely like a front bicycle/scooter basket
    basket.scale = (1.18, 0.85, 1.0)
    bpy.context.view_layer.objects.active = basket
    bpy.ops.object.select_all(action="DESELECT")
    basket.select_set(True)
    bpy.ops.object.transform_apply(scale=True)
    body_parts.append(basket)

    # Braided wicker accent bands around basket
    for bz, br in [(0.73, 0.138), (0.80, 0.153), (0.87, 0.168)]:
        ring_pts = []
        for s in range(21):
            ang = (2.0 * math.pi * s) / 20
            ring_pts.append((br * 1.18 * math.cos(ang), -0.73 + br * 0.85 * math.sin(ang), bz))
        band = make_curve_tube(
            f"BasketBand_{bz:.2f}", ring_pts, [0.0085] * len(ring_pts),
            mat=m_wicker_dark, bevel_res=3, res_u=4, use_nurbs=False
        )
        body_parts.append(band)

    # Basket mounting bracket
    bracket = make_curve_tube(
        "BasketBracket",
        points=[(0.0, -0.54, 0.78), (0.0, -0.62, 0.74), (0.0, -0.67, 0.68)],
        radii=[0.011, 0.011, 0.011], mat=m_chrome, bevel_res=3, res_u=6
    )
    body_parts.append(bracket)

    # 8. REAR CHROME LUGGAGE RACK (Baga sau)
    rack_loop = [
        (-0.12, 0.56, 0.71), (-0.15, 0.64, 0.73), (-0.15, 0.90, 0.73),
        (-0.10, 0.95, 0.73), (0.10, 0.95, 0.73), (0.15, 0.90, 0.73),
        (0.15, 0.64, 0.73), (0.12, 0.56, 0.71)
    ]
    body_parts.append(make_curve_tube("Rack_Loop", rack_loop, [0.010] * len(rack_loop), m_chrome, 4, 8))
    for ry in (0.68, 0.78, 0.88):
        body_parts.append(make_cylinder(
            f"Rack_Cross_{ry:.2f}", radius=0.008, depth=0.29, segments=10,
            location=(0.0, ry, 0.73), rotation=(0, math.pi / 2, 0), mat=m_chrome
        ))
    for side in (-1, 1):
        body_parts.append(make_curve_tube(
            f"Rack_Strut_{side}",
            [(side * 0.14, 0.82, 0.73), (side * 0.16, 0.70, 0.52), (side * 0.14, rear_y, axle_z + 0.04)],
            [0.009, 0.009, 0.009], m_chrome, 3, 6
        ))

    # 9. CHROME EXHAUST PIPE & MUFFLER (right side +X)
    exhaust = make_curve_tube(
        "Scooter_Exhaust",
        points=[
            (0.08, 0.05, 0.25), (0.18, 0.26, 0.23),
            (0.21, 0.52, 0.27), (0.21, 0.80, 0.34), (0.21, 0.90, 0.36)
        ],
        radii=[0.018, 0.020, 0.032, 0.042, 0.022], mat=m_chrome, bevel_res=5, res_u=12
    )
    body_parts.append(exhaust)

    # Rear tail light & cream license plate
    taillight = make_ellipsoid(
        "Scooter_TaillightObj", radii=(0.048, 0.032, 0.036),
        location=(0.0, 0.965, 0.57), segments=14, rings=10, mat=m_taillight
    )
    plate = make_ellipsoid(
        "Scooter_Plate", radii=(0.075, 0.008, 0.055),
        location=(0.0, 0.955, 0.45), rotation=(math.radians(-15), 0, 0),
        segments=12, rings=8, mat=m_cream
    )
    body_parts.extend([taillight, plate])

    # -----------------------------------------------------------------------
    # 10. ORGANIC SCULPTED PEACH BLOSSOM BRANCH (Cành Đào)
    # -----------------------------------------------------------------------
    branch_parts = []

    # Main graceful arching branch tied onto rear rack
    main_pts = [
        (0.0, 0.64, 0.75),
        (0.03, 0.78, 0.84),
        (0.08, 0.94, 1.02),
        (0.04, 1.08, 1.24),
        (-0.04, 1.18, 1.46),
        (-0.08, 1.25, 1.60),
    ]
    main_rads = [0.022, 0.018, 0.015, 0.012, 0.008, 0.004]
    branch_parts.append(make_curve_tube("Peach_MainBranch", main_pts, main_rads, m_bark, 4, 12))

    # Secondary organic twigs
    twigs = [
        ([(0.05, 0.84, 0.90), (0.18, 0.92, 1.04), (0.28, 1.00, 1.16), (0.34, 1.04, 1.24)],
         [0.012, 0.009, 0.006, 0.003]),
        ([(0.06, 0.90, 0.98), (-0.08, 0.96, 1.12), (-0.22, 1.04, 1.24), (-0.30, 1.08, 1.32)],
         [0.012, 0.009, 0.006, 0.003]),
        ([(0.06, 1.02, 1.14), (0.18, 1.12, 1.28), (0.25, 1.20, 1.42)],
         [0.010, 0.007, 0.0035]),
        ([(0.01, 1.12, 1.32), (-0.14, 1.18, 1.44), (-0.22, 1.22, 1.54)],
         [0.009, 0.006, 0.003]),
        ([(0.02, 0.74, 0.80), (-0.12, 0.80, 0.88), (-0.22, 0.88, 0.96)],
         [0.011, 0.007, 0.0035]),
    ]
    for idx, (pts, rads) in enumerate(twigs):
        branch_parts.append(make_curve_tube(f"Peach_Twig_{idx}", pts, rads, m_bark, 3, 10))

    # Red silk tie ribbon around base on rack
    tie = make_torus_x("Peach_Tie", 0.032, 0.012, 16, 8, location=(0.0, 0.68, 0.76), mat=m_red)
    branch_parts.append(tie)

    # Helper to build a single delicate 5-petal peach blossom (in one bmesh!)
    def add_blossom_to_bmesh(bm_petal, bm_stamen, center, normal_dir, scale=1.0):
        # Build rotation matrix aligning +Z with normal_dir
        z_axis = Vector(normal_dir).normalized()
        up = Vector((0, 0, 1)) if abs(z_axis.z) < 0.9 else Vector((1, 0, 0))
        x_axis = up.cross(z_axis).normalized()
        y_axis = z_axis.cross(x_axis).normalized()
        rot_m = Matrix((x_axis, y_axis, z_axis)).transposed().to_4x4()
        rot_m.translation = Vector(center)

        # 5 cupped teardrop petals (lush anime scale)
        p_len = 0.052 * scale
        p_wid = 0.029 * scale
        for k in range(5):
            ang = (2.0 * math.pi * k) / 5.0 + random.uniform(-0.12, 0.12)
            ca, sa = math.cos(ang), math.sin(ang)
            # 4-quad diamond/teardrop petal cupped upward
            local_pts = [
                Vector((0.0, 0.0, 0.0)),
                Vector((p_len * 0.48 * ca - p_wid * 0.6 * sa, p_len * 0.48 * sa + p_wid * 0.6 * ca, 0.008 * scale)),
                Vector((p_len * ca, p_len * sa, 0.015 * scale)),
                Vector((p_len * 0.48 * ca + p_wid * 0.6 * sa, p_len * 0.48 * sa - p_wid * 0.6 * ca, 0.008 * scale)),
            ]
            verts = [bm_petal.verts.new(rot_m @ p) for p in local_pts]
            bm_petal.faces.new(verts)

        # Golden stamen center (tiny icosphere)
        bmesh.ops.create_icosphere(
            bm_stamen, subdivisions=1, radius=0.013 * scale,
            matrix=rot_m @ Matrix.Translation((0, 0, 0.008 * scale))
        )

    def add_leaf_to_bmesh(bm_leaf, center, direction, scale=1.0):
        d = Vector(direction).normalized()
        up = Vector((0, 0, 1)) if abs(d.z) < 0.9 else Vector((1, 0, 0))
        side = d.cross(up).normalized()
        norm = side.cross(d).normalized()
        c = Vector(center)
        L = 0.048 * scale
        W = 0.015 * scale
        pts = [
            c,
            c + d * (L * 0.45) + side * W + norm * (0.005 * scale),
            c + d * L,
            c + d * (L * 0.45) - side * W + norm * (0.005 * scale),
        ]
        verts = [bm_leaf.verts.new(p) for p in pts]
        bm_leaf.faces.new(verts)

    bm_petals_deep = bmesh.new()
    bm_petals_soft = bmesh.new()
    bm_stamens = bmesh.new()
    bm_leaves = bmesh.new()

    # Sample blossom positions organically along main branch and all twigs
    all_curves = [main_pts[1:]] + [t[0][1:] for t in twigs]
    for curve_pts in all_curves:
        for i in range(len(curve_pts)):
            p = Vector(curve_pts[i])
            # Cluster of 4-5 flowers near each node for lush Tết bloom silhouette
            n_flowers = 5 if i > 0 else 3
            for _ in range(n_flowers):
                offset = Vector((
                    random.uniform(-0.065, 0.065),
                    random.uniform(-0.065, 0.065),
                    random.uniform(-0.045, 0.065),
                ))
                norm = Vector((
                    random.uniform(-0.85, 0.85),
                    random.uniform(-0.75, 0.9),
                    random.uniform(0.25, 1.0),
                ))
                sc = random.uniform(0.90, 1.40)
                target_bm = bm_petals_deep if random.random() < 0.52 else bm_petals_soft
                add_blossom_to_bmesh(target_bm, bm_stamens, p + offset, norm, scale=sc)

            # Tender green spring leaves
            for _ in range(2):
                ldir = Vector((
                    random.uniform(-1.0, 1.0),
                    random.uniform(-0.5, 1.0),
                    random.uniform(0.1, 0.9),
                ))
                add_leaf_to_bmesh(bm_leaves, p + ldir * 0.02, ldir, scale=random.uniform(0.95, 1.35))

    branch_parts.append(create_mesh_obj("Peach_PetalsDeep", bm_petals_deep, mat=m_petal_deep))
    branch_parts.append(create_mesh_obj("Peach_PetalsSoft", bm_petals_soft, mat=m_petal_soft))
    branch_parts.append(create_mesh_obj("Peach_Stamens", bm_stamens, mat=m_stamen))
    branch_parts.append(create_mesh_obj("Peach_Leaves", bm_leaves, mat=m_leaf))

    # Join scooter body & peach branch cleanly
    join_objects(body_parts, "Scooter_Body")
    join_objects(branch_parts, "Scooter_PeachBranch")

    # -----------------------------------------------------------------------
    # 11. STYLIZED ANIME RIDER (Seated naturally, Áo dài + Nón lá)
    # -----------------------------------------------------------------------
    rider_parts = []
    aodai_parts = []

    # Pelvis / hips seated on saddle (Y = 0.22, Z = 0.82)
    pelvis = make_ellipsoid("Rider_Pelvis", (0.13, 0.11, 0.095), (0.0, 0.22, 0.83), mat=m_pants)
    rider_parts.append(pelvis)

    # Flowing cream silk trousers (thighs -> knees -> calves -> feet on floorboard)
    for side in (-1, 1):
        leg = make_curve_tube(
            f"Rider_Leg_{side}",
            points=[
                (side * 0.085, 0.20, 0.82),
                (side * 0.135, -0.06, 0.72),
                (side * 0.125, -0.18, 0.52),
                (side * 0.115, -0.22, 0.38),
            ],
            radii=[0.068, 0.056, 0.048, 0.052], mat=m_pants, bevel_res=5, res_u=12
        )
        shoe = make_ellipsoid(
            f"Rider_Shoe_{side}", (0.038, 0.085, 0.028),
            (side * 0.115, -0.26, 0.365), mat=m_hair
        )
        rider_parts.extend([leg, shoe])

    # Slim anime torso in fitted crimson Áo dài (leaning gently forward)
    torso_sections = [
        body_ring(0.22, 0.84, 0.125, 0.085),
        body_ring(0.18, 0.96, 0.095, 0.072),  # slender waist
        body_ring(0.12, 1.10, 0.125, 0.085),  # bust / chest
        body_ring(0.08, 1.22, 0.135, 0.075),  # shoulders
        body_ring(0.07, 1.26, 0.062, 0.055),  # neckline
    ]
    # Rotate torso sections cleanly? They are already positioned along Y/Z!
    # Wait: body_ring uses (x, y, z) where z_center is Z and rx, rz are X and Z.
    # For vertical torso, we want horizontal cross-sections in XY plane!
    def h_ring(y_c, z, rx, ry):
        pts = []
        n = 16
        for i in range(n):
            ang = (2.0 * math.pi * i) / n
            pts.append((rx * math.cos(ang), y_c + ry * math.sin(ang), z))
        return pts

    torso_secs = [
        h_ring(0.22, 0.84, 0.125, 0.095),
        h_ring(0.18, 0.97, 0.094, 0.074),
        h_ring(0.13, 1.11, 0.122, 0.088),
        h_ring(0.09, 1.22, 0.135, 0.078),
        h_ring(0.08, 1.265, 0.058, 0.054),
    ]
    torso = make_loft("Rider_Torso", torso_secs, mat=m_aodai)
    add_subsurf(torso, levels=1, apply=True)
    aodai_parts.append(torso)

    # High mandarin collar + gold trim ring
    collar = make_cylinder(
        "Rider_Collar", radius=0.050, radius2=0.047, depth=0.048, segments=18,
        location=(0.0, 0.075, 1.285), rotation=(math.radians(8), 0, 0), mat=m_aodai
    )
    collar_gold = make_cylinder(
        "Rider_CollarGold", radius=0.051, radius2=0.049, depth=0.012, segments=18,
        location=(0.0, 0.074, 1.304), rotation=(math.radians(8), 0, 0), mat=m_gold
    )
    aodai_parts.append(collar)
    rider_parts.append(collar_gold)

    # Flowing Áo dài back panel (tà áo dài) billowing gracefully over rear seat!
    flap_secs = []
    flap_profile = [
        (0.27, 0.87, 0.12),
        (0.36, 0.83, 0.145),
        (0.49, 0.78, 0.165),
        (0.64, 0.72, 0.175),
        (0.76, 0.66, 0.16),
    ]
    for fy, fz, fw in flap_profile:
        row = []
        for j in range(9):
            u = -1.0 + 2.0 * j / 8.0
            row.append((fw * u, fy - 0.02 * (u * u), fz + 0.018 * math.cos(u * 2.5)))
        flap_secs.append(row)
    back_flap = make_loft("Rider_AoDaiBackFlap", flap_secs, mat=m_aodai, closed_u=False, cap_start=False, cap_end=False)
    add_solidify(back_flap, thickness=0.010, offset=0.0, apply=True)
    add_subsurf(back_flap, levels=1, apply=True)
    aodai_parts.append(back_flap)

    # Front Áo dài panel draping softly over lap
    front_flap_secs = []
    for fy, fz, fw in [(0.13, 0.86, 0.105), (0.04, 0.81, 0.12), (-0.06, 0.75, 0.115), (-0.12, 0.67, 0.10)]:
        row = []
        for j in range(7):
            u = -1.0 + 2.0 * j / 6.0
            row.append((fw * u, fy + 0.015 * (u * u), fz))
        front_flap_secs.append(row)
    front_flap = make_loft("Rider_AoDaiFrontFlap", front_flap_secs, mat=m_aodai, closed_u=False, cap_start=False, cap_end=False)
    add_solidify(front_flap, thickness=0.010, offset=0.0, apply=True)
    add_subsurf(front_flap, levels=1, apply=True)
    aodai_parts.append(front_flap)

    # Arms reaching naturally to handlebar grips + rounded shoulders + anime hands
    for side in (-1, 1):
        shoulder = make_ellipsoid(
            f"Rider_Shoulder_{side}", (0.048, 0.046, 0.046),
            (side * 0.125, 0.095, 1.20), segments=12, rings=8, mat=m_aodai
        )
        arm = make_curve_tube(
            f"Rider_Arm_{side}",
            points=[
                (side * 0.13, 0.09, 1.20),
                (side * 0.20, -0.05, 1.05),
                (side * 0.27, -0.25, 0.985),
                (side * 0.32, -0.44, 0.965),
            ],
            radii=[0.046, 0.039, 0.033, 0.026], mat=m_aodai, bevel_res=5, res_u=12
        )
        hand = make_ellipsoid(
            f"Rider_Hand_{side}", (0.030, 0.036, 0.026),
            (side * 0.33, -0.455, 0.965), segments=12, rings=8, mat=m_skin
        )
        aodai_parts.extend([shoulder, arm])
        rider_parts.append(hand)

    # Neck & Smooth Anime Head
    neck_r = make_cylinder(
        "Rider_Neck", radius=0.036, depth=0.075, segments=14,
        location=(0.0, 0.07, 1.325), rotation=(math.radians(8), 0, 0), mat=m_skin
    )
    rider_parts.append(neck_r)

    head_center = (0.0, 0.048, 1.45)
    # Sculpted anime head with softer chin taper
    bm_h = bmesh.new()
    bmesh.ops.create_uvsphere(bm_h, u_segments=22, v_segments=16, radius=1.0)
    for v in bm_h.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        taper = 1.0 - 0.18 * max(0.0, -z)
        v.co.x = x * 0.105 * taper
        v.co.y = y * 0.112 * taper
        v.co.z = z * 0.118
        if z < -0.55 and y < 0.0:
            v.co.y -= 0.008 * (-z - 0.55)
    head = create_mesh_obj("Rider_Head", bm_h, mat=m_skin, location=head_center)
    rider_parts.append(head)

    # Clean, graceful minimalist anime figurine face (no uncanny protruding eye/blush blobs!)
    # Tilted Nón lá + sleek silky bangs frame the head stylishly like a modern anime key visual.
    # Sleek Sculpted Anime Hair Mass (sits cleanly behind forehead so face is never clipped!)
    hair_cap = make_ellipsoid(
        "Rider_HairCap", (0.112, 0.114, 0.114),
        (0.0, 0.082, 1.474), segments=20, rings=14, mat=m_hair
    )
    rider_parts.append(hair_cap)

    # Swept bangs & cheek locks + wind-swept back hair
    hair_strands = [
        # Soft full bangs draping naturally across forehead
        ([(-0.082, -0.005, 1.515), (-0.032, -0.058, 1.495), (0.028, -0.060, 1.490), (0.080, -0.010, 1.510)], [0.024, 0.026, 0.024, 0.020]),
        ([(-0.065, -0.030, 1.500), (0.0, -0.066, 1.475), (0.062, -0.032, 1.498)], [0.018, 0.020, 0.018]),
        # Left & right cheek-framing anime locks
        ([(-0.088, 0.025, 1.48), (-0.100, -0.010, 1.40), (-0.082, -0.015, 1.32)], [0.028, 0.022, 0.008]),
        ([(0.088, 0.025, 1.48), (0.100, -0.010, 1.40), (0.082, -0.015, 1.32)], [0.028, 0.022, 0.008]),
        # Flowing wind-swept back hair locks
        ([(0.0, 0.15, 1.45), (0.0, 0.25, 1.37), (0.01, 0.37, 1.31), (0.02, 0.46, 1.28)], [0.072, 0.062, 0.042, 0.014]),
        ([(-0.06, 0.14, 1.44), (-0.09, 0.23, 1.35), (-0.11, 0.34, 1.30)], [0.046, 0.036, 0.012]),
        ([(0.06, 0.14, 1.44), (0.09, 0.23, 1.35), (0.11, 0.34, 1.30)], [0.046, 0.036, 0.012]),
    ]
    for idx, (pts, rads) in enumerate(hair_strands):
        rider_parts.append(make_curve_tube(f"Rider_HairStrand_{idx}", pts, rads, m_hair, 4, 8))

    # 12. SCULPTED CONICAL NÓN LÁ (raised & tilted stylishly back so anime face shines!)
    nonla_profile = [
        (0.0, 0.175),
        (0.04, 0.152),
        (0.11, 0.105),
        (0.18, 0.055),
        (0.245, 0.006),
        (0.248, 0.0),
        (0.238, 0.0),
        (0.175, 0.048),
        (0.105, 0.098),
        (0.0, 0.162),
    ]
    nonla = make_lathe(
        "Rider_NonLa", nonla_profile, segments=32, mat=m_nonla,
        location=(0.0, 0.075, 1.522), rotation=(math.radians(16), 0, 0)
    )
    rider_parts.append(nonla)

    # Join Áo dài as its own named mesh (`Rider_AoDai`) so Three.js can optionally tint outfits
    join_objects(aodai_parts, "Rider_AoDai")
    join_objects(rider_parts, "Rider_Body")

    # Apply rotation/scale on all non-wheel objects cleanly
    for obj in bpy.data.objects:
        if obj.type == "MESH" and not obj.name.startswith("Wheel_"):
            bpy.ops.object.select_all(action="DESELECT")
            obj.select_set(True)
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

    # Export scooter-tet.glb
    bpy.ops.export_scene.gltf(
        filepath=SCOOTER_GLB,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
    )
    report_model_stats("scooter-tet.glb", SCOOTER_GLB)


# ---------------------------------------------------------------------------
# MODEL 2: CAR-TET.GLB
# ---------------------------------------------------------------------------
def build_car():
    clear_scene()
    random.seed(2027)

    # Anime Palette Materials
    m_cream = make_material("Car_Cream", "#FFF5E1", roughness=0.20, coat=0.85, coat_roughness=0.08)
    m_red = make_material("Car_Red", "#D92B3A", roughness=0.20, coat=0.85, coat_roughness=0.08)
    m_glass = make_material("Car_Glass", "#1A2E4C", roughness=0.07, metallic=0.22, coat=1.0, coat_roughness=0.04)
    m_trim = make_material("Car_Trim", "#23262E", roughness=0.55)
    m_chrome = make_material("Car_Chrome", "#E8ECF2", roughness=0.14, metallic=0.92)
    m_rubber = make_material("Car_Rubber", "#202226", roughness=0.78)
    m_whitewall = make_material("Car_Whitewall", "#F7F1E3", roughness=0.55)
    m_headlight = make_material("Car_Headlight", "#FFF3C4", roughness=0.10,
                                emission_hex="#FFE29A", emission_strength=2.5)
    m_taillight = make_material("Car_Taillight", "#FF2438", roughness=0.15,
                                emission_hex="#FF1E32", emission_strength=2.2)
    m_blinker = make_material("Car_Blinker", "#FFAA22", roughness=0.18,
                              emission_hex="#FF9911", emission_strength=1.5)
    m_gold = make_material("Car_Gold", "#F4C430", roughness=0.24, metallic=0.85)

    # Kumquat Tree & Bát Tràng Pot Materials
    m_pot_ivory = make_material("Pot_Ivory", "#F8F4EA", roughness=0.18, coat=0.80)
    m_pot_cobalt = make_material("Pot_Cobalt", "#1D4E89", roughness=0.18, coat=0.80)
    m_soil = make_material("Pot_Soil", "#3B281E", roughness=0.90)
    m_wood = make_material("Tree_Wood", "#5A3B28", roughness=0.75)
    m_foliage_dark = make_material("Tree_Emerald", "#1B8A5A", roughness=0.45)
    m_foliage_bright = make_material("Tree_Jade", "#2AB377", roughness=0.42)
    m_kumquat = make_material("Tree_Kumquat", "#FF7A00", roughness=0.22, coat=0.70)
    m_lixi = make_material("Tree_LiXi", "#E62E3D", roughness=0.38)

    # 1. FOUR WHEELS (outer radius = 0.22 + 0.075 = 0.295m -> axle Z = 0.295m, bottom at Z = 0.0)
    axle_z = 0.295
    front_y = -1.02
    rear_y = 0.98
    track_x = 0.72

    # Note: In glTF (+Z front, +Y up), +X is left, -X is right.
    build_wheel(
        "Wheel_FL", (track_x, front_y, axle_z),
        major_r=0.22, minor_r=0.075, tire_width_scale=1.18,
        mat_tire=m_rubber, mat_whitewall=m_whitewall,
        mat_chrome=m_chrome, mat_hub=m_red, spokes=6, is_car=True
    )
    build_wheel(
        "Wheel_FR", (-track_x, front_y, axle_z),
        major_r=0.22, minor_r=0.075, tire_width_scale=1.18,
        mat_tire=m_rubber, mat_whitewall=m_whitewall,
        mat_chrome=m_chrome, mat_hub=m_red, spokes=6, is_car=True
    )
    build_wheel(
        "Wheel_RL", (track_x, rear_y, axle_z),
        major_r=0.22, minor_r=0.075, tire_width_scale=1.18,
        mat_tire=m_rubber, mat_whitewall=m_whitewall,
        mat_chrome=m_chrome, mat_hub=m_red, spokes=6, is_car=True
    )
    build_wheel(
        "Wheel_RR", (-track_x, rear_y, axle_z),
        major_r=0.22, minor_r=0.075, tire_width_scale=1.18,
        mat_tire=m_rubber, mat_whitewall=m_whitewall,
        mat_chrome=m_chrome, mat_hub=m_red, spokes=6, is_car=True
    )

    car_parts = []

    # 2. SMOOTH RETRO ANIME KEI-CAR / HATCHBACK LOWER BODY (warm cream #FFF5E1)
    # Rounded superellipse cross-sections lofted cleanly from nose (-1.62) to tail (+1.62)
    def car_section(y, z_bot, z_top, half_w, crown=0.04, roundness=0.28):
        """Generate a clean 16-point rounded rectangle ring in XZ at given Y."""
        pts = []
        zc = 0.5 * (z_bot + z_top)
        hz = 0.5 * (z_top - z_bot)
        n = 16
        for i in range(n):
            ang = (2.0 * math.pi * i) / n
            ca, sa = math.cos(ang), math.sin(ang)
            # Superellipse exponent for smooth rounded automotive panels
            exp = 0.62 + roundness * 0.45
            sx = math.copysign(abs(ca) ** exp, ca)
            sz = math.copysign(abs(sa) ** exp, sa)
            x = half_w * sx
            z = zc + hz * sz
            if sz > 0:
                z += crown * (1.0 - sx * sx)
            pts.append((x, y, z))
        return pts

    lower_sections = [
        car_section(-1.62, 0.34, 0.58, 0.52, crown=0.03, roundness=0.55),
        car_section(-1.54, 0.27, 0.72, 0.71, crown=0.05, roundness=0.35),
        car_section(-1.32, 0.25, 0.80, 0.77, crown=0.06, roundness=0.25),
        car_section(-0.92, 0.24, 0.85, 0.79, crown=0.04, roundness=0.22),
        car_section(-0.45, 0.24, 0.88, 0.80, crown=0.02, roundness=0.20),
        car_section(0.25, 0.24, 0.89, 0.80, crown=0.02, roundness=0.20),
        car_section(0.95, 0.25, 0.89, 0.79, crown=0.03, roundness=0.22),
        car_section(1.42, 0.27, 0.84, 0.75, crown=0.04, roundness=0.30),
        car_section(1.58, 0.32, 0.72, 0.66, crown=0.03, roundness=0.45),
        car_section(1.64, 0.38, 0.58, 0.48, crown=0.02, roundness=0.55),
    ]
    lower_body = make_loft("Car_LowerBody", lower_sections, mat=m_cream)
    add_subsurf(lower_body, levels=1, apply=True)
    car_parts.append(lower_body)

    # Dark underbody chassis pan
    chassis = make_ellipsoid(
        "Car_Chassis", (0.64, 1.42, 0.08), (0.0, 0.0, 0.26),
        segments=18, rings=8, mat=m_trim
    )
    car_parts.append(chassis)

    # 3. SCULPTED WHEEL ARCH FLARES (4 smooth fenders around tires)
    for sx in (-1, 1):
        for wy in (front_y, rear_y):
            # Curved arch blister
            arch_pts = []
            for i in range(11):
                ang = math.radians(10 + 160 * i / 10.0)
                ay = wy - 0.335 * math.cos(ang)
                az = axle_z + 0.335 * math.sin(ang)
                arch_pts.append((sx * 0.77, ay, az))
            arch = make_curve_tube(
                f"WheelArch_{sx}_{wy:.2f}", arch_pts, [0.048] * len(arch_pts),
                mat=m_cream, bevel_res=4, res_u=10
            )
            # Dark wheel well recess backing behind tire (stays cleanly above Z=0)
            well = make_cylinder(
                f"WheelWell_{sx}_{wy:.2f}", radius=0.285, depth=0.22, segments=18,
                location=(sx * 0.66, wy, axle_z + 0.01), rotation=(0, math.pi / 2, 0), mat=m_trim
            )
            car_parts.extend([arch, well])

    # 4. GREENHOUSE / CABIN (Recessed Glossy Dark-Blue Anime Glass + Snug Cream Pillars + Red Roof)
    # Glossy dark-blue cabin glass volume (full retro hatchback profile)
    glass_sections = [
        car_section(-0.82, 0.83, 0.88, 0.65, crown=0.02, roundness=0.28),
        car_section(-0.70, 0.85, 1.12, 0.68, crown=0.03, roundness=0.25),
        car_section(-0.46, 0.86, 1.32, 0.64, crown=0.04, roundness=0.28),
        car_section(0.25, 0.86, 1.34, 0.65, crown=0.04, roundness=0.26),
        car_section(0.96, 0.86, 1.32, 0.63, crown=0.04, roundness=0.28),
        car_section(1.24, 0.85, 1.12, 0.66, crown=0.03, roundness=0.28),
        car_section(1.36, 0.83, 0.88, 0.62, crown=0.02, roundness=0.32),
    ]
    cabin_glass = make_loft("Car_CabinGlass", glass_sections, mat=m_glass)
    add_subsurf(cabin_glass, levels=1, apply=True)
    car_parts.append(cabin_glass)

    # Snug curved A, B, C pillars (cream painted) hugging the cabin glass into the red roof
    pillar_defs = [
        # A-pillars (windshield)
        [(-0.67, -0.74, 0.84), (-0.64, -0.60, 1.10), (-0.59, -0.44, 1.31)],
        [(0.67, -0.74, 0.84), (0.64, -0.60, 1.10), (0.59, -0.44, 1.31)],
        # B-pillars (center doors)
        [(-0.67, 0.16, 0.84), (-0.65, 0.16, 1.09), (-0.61, 0.16, 1.32)],
        [(0.67, 0.16, 0.84), (0.65, 0.16, 1.09), (0.61, 0.16, 1.32)],
        # C-pillars (rear hatch)
        [(-0.65, 1.18, 0.84), (-0.63, 1.07, 1.10), (-0.58, 0.92, 1.31)],
        [(0.65, 1.18, 0.84), (0.63, 1.07, 1.10), (0.58, 0.92, 1.31)],
    ]
    for idx, pts in enumerate(pillar_defs):
        r = 0.040 if idx >= 4 else 0.028
        car_parts.append(make_curve_tube(f"Car_Pillar_{idx}", pts, [r, r * 0.95, r * 0.9], m_cream, 4, 8))

    # Festive Vermilion-Red Rounded Bubble Roof (#D92B3A) overhanging pillars cleanly
    roof_sections = [
        car_section(-0.56, 1.28, 1.34, 0.56, crown=0.03, roundness=0.38),
        car_section(-0.42, 1.29, 1.40, 0.67, crown=0.05, roundness=0.30),
        car_section(0.22, 1.30, 1.42, 0.68, crown=0.06, roundness=0.28),
        car_section(0.92, 1.29, 1.40, 0.66, crown=0.05, roundness=0.30),
        car_section(1.06, 1.27, 1.34, 0.55, crown=0.03, roundness=0.38),
    ]
    roof = make_loft("Car_RedRoof", roof_sections, mat=m_red)
    add_subsurf(roof, levels=1, apply=True)
    car_parts.append(roof)

    # Festive Vermilion-Red Side Accent Trim + Chrome Molding Bead along both flanks
    for sx in (-1, 1):
        side_red = make_curve_tube(
            f"Car_SideRedTrim_{sx}",
            points=[
                (sx * 0.77, -1.40, 0.56),
                (sx * 0.805, -0.60, 0.56),
                (sx * 0.805, 0.55, 0.56),
                (sx * 0.77, 1.38, 0.56),
            ],
            radii=[0.024, 0.030, 0.030, 0.024], mat=m_red, bevel_res=4, res_u=12
        )
        side_chrome = make_curve_tube(
            f"Car_SideChrome_{sx}",
            points=[
                (sx * 0.78, -1.38, 0.595),
                (sx * 0.812, -0.60, 0.595),
                (sx * 0.812, 0.55, 0.595),
                (sx * 0.78, 1.36, 0.595),
            ],
            radii=[0.008, 0.009, 0.009, 0.008], mat=m_chrome, bevel_res=3, res_u=10
        )
        # Chrome door handle
        handle = make_ellipsoid(
            f"Car_DoorHandle_{sx}", (0.018, 0.058, 0.014),
            (sx * 0.805, 0.02, 0.76), segments=10, rings=6, mat=m_chrome
        )
        # Cute round chrome side mirrors
        m_stalk = make_curve_tube(
            f"Car_MirrorStalk_{sx}",
            [(sx * 0.76, -0.66, 0.85), (sx * 0.88, -0.66, 0.90)],
            [0.010, 0.010], m_chrome, 3, 4
        )
        m_head = make_ellipsoid(
            f"Car_Mirror_{sx}", (0.058, 0.032, 0.044),
            (sx * 0.91, -0.65, 0.91), segments=14, rings=10, mat=m_red
        )
        car_parts.extend([side_red, side_chrome, handle, m_stalk, m_head])

    # 5. FRONT FACE: ROUND HEADLIGHTS, CHROME GRILLE, BUMPERS & TAIL LIGHTS
    for sx in (-0.49, 0.49):
        # Chrome headlight bezel + glowing warm lens
        bezel = make_cylinder(
            f"Car_HLBezel_{sx:.2f}", radius=0.112, depth=0.055, segments=22,
            location=(sx, -1.56, 0.64), rotation=(math.pi / 2, 0, sx * -0.18), mat=m_chrome
        )
        lens = make_ellipsoid(
            f"Car_HLLens_{sx:.2f}", (0.098, 0.036, 0.098),
            (sx, -1.585, 0.64), rotation=(0, 0, sx * -0.18),
            segments=18, rings=10, mat=m_headlight
        )
        # Small amber turn signals below headlights
        blinker = make_ellipsoid(
            f"Car_Blinker_{sx:.2f}", (0.042, 0.024, 0.026),
            (sx * 1.12, -1.56, 0.49), segments=12, rings=8, mat=m_blinker
        )
        # Ruby-red rear tail lights
        tail_bezel = make_ellipsoid(
            f"Car_TailBezel_{sx:.2f}", (0.052, 0.026, 0.095),
            (sx * 1.12, 1.565, 0.64), segments=14, rings=10, mat=m_chrome
        )
        tail_lens = make_ellipsoid(
            f"Car_TailLens_{sx:.2f}", (0.042, 0.030, 0.080),
            (sx * 1.12, 1.578, 0.64), segments=14, rings=10, mat=m_taillight
        )
        car_parts.extend([bezel, lens, blinker, tail_bezel, tail_lens])

    # Cute rounded front chrome grille + gold Tết emblem
    grille_bg = make_ellipsoid(
        "Car_GrilleBG", (0.28, 0.03, 0.095), (0.0, -1.59, 0.54),
        segments=18, rings=10, mat=m_trim
    )
    car_parts.append(grille_bg)
    for gz in (0.50, 0.54, 0.58):
        slat = make_curve_tube(
            f"Car_GrilleSlat_{gz:.2f}",
            [(-0.25, -1.60, gz), (0.0, -1.622, gz), (0.25, -1.60, gz)],
            [0.008, 0.009, 0.008], m_chrome, 3, 8
        )
        car_parts.append(slat)
    emblem = make_ellipsoid(
        "Car_Emblem", (0.038, 0.018, 0.038), (0.0, -1.605, 0.72),
        segments=14, rings=8, mat=m_gold
    )
    car_parts.append(emblem)

    # Curved chrome front & rear bumpers with dark rubber overriders
    for y_dir, b_name in [(-1, "Front"), (1, "Rear")]:
        b_y = y_dir * 1.66
        bumper = make_curve_tube(
            f"Car_Bumper_{b_name}",
            points=[
                (-0.74, y_dir * 1.46, 0.34),
                (-0.66, y_dir * 1.62, 0.34),
                (0.0, b_y, 0.34),
                (0.66, y_dir * 1.62, 0.34),
                (0.74, y_dir * 1.46, 0.34),
            ],
            radii=[0.030, 0.038, 0.042, 0.038, 0.030], mat=m_chrome, bevel_res=5, res_u=14
        )
        car_parts.append(bumper)
        for ox in (-0.36, 0.36):
            overrider = make_ellipsoid(
                f"Car_Overrider_{b_name}_{ox:.2f}", (0.026, 0.042, 0.058),
                (ox, y_dir * 1.665, 0.36), segments=10, rings=8, mat=m_trim
            )
            car_parts.append(overrider)

    # License plates front & rear
    for y_dir, pname in [(-1, "Front"), (1, "Rear")]:
        plate = make_ellipsoid(
            f"Car_Plate_{pname}", (0.14, 0.012, 0.055),
            (0.0, y_dir * 1.625, 0.44 if y_dir < 0 else 0.56),
            segments=12, rings=6, mat=m_cream
        )
        car_parts.append(plate)

    # 6. SLEEK CHROME ROOF RACK
    rack_z = 1.465
    rack_loop = [
        (-0.48, -0.28, rack_z), (-0.48, 0.72, rack_z),
        (0.48, 0.72, rack_z), (0.48, -0.28, rack_z), (-0.48, -0.28, rack_z)
    ]
    car_parts.append(make_curve_tube("Car_RoofRackRail", rack_loop, [0.013] * 5, m_chrome, 4, 4, use_nurbs=False))
    # Rounded corner stanchions
    for rx in (-0.46, 0.46):
        for ry in (-0.22, 0.66):
            leg = make_cylinder(
                f"RackLeg_{rx:.2f}_{ry:.2f}", radius=0.014, depth=0.08, segments=10,
                location=(rx, ry, rack_z - 0.04), mat=m_trim
            )
            car_parts.append(leg)
    for ry in (-0.18, 0.06, 0.30, 0.56):
        bar = make_cylinder(
            f"RackBar_{ry:.2f}", radius=0.009, depth=0.95, segments=10,
            location=(0.0, ry, rack_z - 0.015), rotation=(0, math.pi / 2, 0), mat=m_chrome
        )
        car_parts.append(bar)

    # -----------------------------------------------------------------------
    # 7. POTTED KUMQUAT TREE (Chậu Quất Bát Tràng) ON ROOF RACK
    # -----------------------------------------------------------------------
    tree_parts = []
    pot_y = 0.22
    pot_z0 = 1.445  # resting cleanly on roof rack crossbars

    # Lathe-turned Bát Tràng ceramic pot (ivory glaze)
    pot_profile = [
        (0.0, 0.0),
        (0.135, 0.0),
        (0.165, 0.04),
        (0.195, 0.11),
        (0.185, 0.175),
        (0.205, 0.205),
        (0.205, 0.225),
        (0.175, 0.225),
        (0.165, 0.18),
        (0.0, 0.18),
    ]
    pot = make_lathe("Kumquat_Pot", pot_profile, segments=28, mat=m_pot_ivory, location=(0.0, pot_y, pot_z0))
    tree_parts.append(pot)

    # Cobalt-blue Bát Tràng decorative bands around pot
    for bz, br in [(pot_z0 + 0.075, 0.186), (pot_z0 + 0.145, 0.194), (pot_z0 + 0.212, 0.207)]:
        band = make_torus_x(
            f"Pot_CobaltBand_{bz:.2f}", br, 0.010, 28, 8,
            location=(0.0, pot_y, bz), mat=m_pot_cobalt
        )
        # Rotate torus from X-axis to Z-axis!
        band.rotation_euler = (0, math.pi / 2, 0)
        tree_parts.append(band)

    # Rich dark soil mound inside pot
    soil = make_ellipsoid(
        "Kumquat_Soil", (0.17, 0.17, 0.035), (0.0, pot_y, pot_z0 + 0.185),
        segments=16, rings=8, mat=m_soil
    )
    tree_parts.append(soil)

    # Taut festive red straps hugging the pot waist down to roof rack rails
    for sy_off in (-0.08, 0.08):
        strap = make_curve_tube(
            f"Pot_Strap_{sy_off:.2f}",
            points=[
                (-0.46, pot_y + sy_off, rack_z),
                (-0.195, pot_y + sy_off * 0.8, pot_z0 + 0.115),
                (0.0, pot_y + sy_off * 1.15, pot_z0 + 0.12),
                (0.195, pot_y + sy_off * 0.8, pot_z0 + 0.115),
                (0.46, pot_y + sy_off, rack_z),
            ],
            radii=[0.010, 0.011, 0.011, 0.011, 0.010], mat=m_red, bevel_res=3, res_u=10
        )
        tree_parts.append(strap)

    # Organic curving woody kumquat trunk & branches
    trunk_pts = [
        (0.0, pot_y, pot_z0 + 0.18),
        (0.03, pot_y - 0.02, pot_z0 + 0.28),
        (-0.02, pot_y + 0.02, pot_z0 + 0.40),
        (0.01, pot_y, pot_z0 + 0.50),
    ]
    tree_parts.append(make_curve_tube("Kumquat_Trunk", trunk_pts, [0.028, 0.022, 0.016, 0.008], m_wood, 4, 10))

    k_branches = [
        [(0.02, pot_y - 0.01, pot_z0 + 0.30), (0.14, pot_y - 0.08, pot_z0 + 0.36), (0.20, pot_y - 0.12, pot_z0 + 0.42)],
        [(-0.01, pot_y + 0.01, pot_z0 + 0.32), (-0.15, pot_y + 0.06, pot_z0 + 0.38), (-0.21, pot_y + 0.10, pot_z0 + 0.44)],
        [(0.01, pot_y + 0.02, pot_z0 + 0.36), (0.10, pot_y + 0.14, pot_z0 + 0.44)],
        [(-0.02, pot_y - 0.01, pot_z0 + 0.38), (-0.10, pot_y - 0.14, pot_z0 + 0.45)],
    ]
    for idx, bpts in enumerate(k_branches):
        rads = [0.014 - 0.004 * i for i in range(len(bpts))]
        tree_parts.append(make_curve_tube(f"Kumquat_Branch_{idx}", bpts, rads, m_wood, 3, 6))

    # Lush Layered Emerald & Jade Foliage Clusters (sculpted anime cloud-tufts, not 1 giant ball!)
    canopy_z = pot_z0 + 0.46
    foliage_clusters = [
        # (dx, dy, dz, rx, ry, rz, is_bright)
        (0.0, 0.0, 0.12, 0.16, 0.16, 0.12, True),
        (0.16, -0.09, 0.02, 0.15, 0.14, 0.11, False),
        (-0.16, 0.08, 0.03, 0.15, 0.14, 0.11, False),
        (0.11, 0.13, 0.04, 0.14, 0.14, 0.10, True),
        (-0.12, -0.13, 0.02, 0.14, 0.14, 0.10, True),
        (0.02, -0.17, -0.02, 0.13, 0.12, 0.10, False),
        (-0.03, 0.17, -0.01, 0.13, 0.12, 0.10, False),
        (0.19, 0.03, -0.04, 0.12, 0.12, 0.09, True),
        (-0.19, -0.03, -0.04, 0.12, 0.12, 0.09, True),
        (0.08, -0.05, 0.10, 0.13, 0.13, 0.10, True),
        (-0.08, 0.05, 0.10, 0.13, 0.13, 0.10, False),
        (0.0, 0.0, -0.04, 0.17, 0.17, 0.11, False),
    ]
    for idx, (dx, dy, dz, rx, ry, rz, bright) in enumerate(foliage_clusters):
        tuft = make_ellipsoid(
            f"Kumquat_Foliage_{idx}", (rx, ry, rz),
            (dx, pot_y + dy, canopy_z + dz),
            rotation=(random.uniform(-0.2, 0.2), random.uniform(-0.2, 0.2), random.uniform(0, 3.14)),
            segments=14, rings=10, mat=m_foliage_bright if bright else m_foliage_dark
        )
        tree_parts.append(tuft)

    # Dozens of Glossy Tangerine-Orange Kumquats (#FF7A00) nestled visibly around the outer crown
    bm_kumquats = bmesh.new()
    for i in range(44):
        u = (i + 0.5) / 44.0
        phi = math.acos(1.0 - 1.60 * u)
        theta = i * 2.3999632
        r_xy = 0.285 * math.sin(phi) * random.uniform(0.92, 1.08)
        kx = r_xy * math.cos(theta)
        ky = pot_y + r_xy * math.sin(theta)
        kz = canopy_z + 0.215 * math.cos(phi) + random.uniform(-0.02, 0.02)
        sc = random.uniform(0.90, 1.22)
        mat_t = (
            Matrix.Translation((kx, ky, kz))
            @ Euler((random.uniform(-0.3, 0.3), random.uniform(-0.3, 0.3), theta)).to_matrix().to_4x4()
            @ Matrix.Diagonal((0.028 * sc, 0.028 * sc, 0.034 * sc, 1.0))
        )
        bmesh.ops.create_uvsphere(bm_kumquats, u_segments=10, v_segments=7, radius=1.0, matrix=mat_t)
    tree_parts.append(create_mesh_obj("Kumquat_Fruits", bm_kumquats, mat=m_kumquat))

    # Cute dangling red Lì Xì lucky envelopes on outer twigs
    for lx, ly, lz, rot_z in [
        (0.24, pot_y - 0.10, canopy_z - 0.04, 0.4),
        (-0.23, pot_y + 0.08, canopy_z - 0.03, -0.6),
        (0.05, pot_y - 0.22, canopy_z - 0.02, 0.1),
    ]:
        env = make_ellipsoid(
            f"Kumquat_LiXi_{lx:.2f}", (0.018, 0.005, 0.032),
            (lx, ly, lz), rotation=(0, 0, rot_z), segments=8, rings=6, mat=m_lixi
        )
        tree_parts.append(env)

    # Join car body and kumquat tree cleanly
    join_objects(car_parts, "Car_Body")
    join_objects(tree_parts, "Car_KumquatTree")

    # Apply rotation/scale on non-wheel objects
    for obj in bpy.data.objects:
        if obj.type == "MESH" and not obj.name.startswith("Wheel_"):
            bpy.ops.object.select_all(action="DESELECT")
            obj.select_set(True)
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

    # Export car-tet.glb
    bpy.ops.export_scene.gltf(
        filepath=CAR_GLB,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
    )
    report_model_stats("car-tet.glb", CAR_GLB)


# ---------------------------------------------------------------------------
# Diagnostics & Visual Self-Check Render
# ---------------------------------------------------------------------------
def report_model_stats(label, filepath):
    size_kb = os.path.getsize(filepath) / 1024.0
    total_tris = 0
    min_co = Vector((1e9, 1e9, 1e9))
    max_co = Vector((-1e9, -1e9, -1e9))
    wheels = []
    for obj in bpy.data.objects:
        if obj.type == "MESH":
            if obj.name.startswith("Wheel_"):
                wheels.append((obj.name, tuple(round(c, 3) for c in obj.location)))
            mesh = obj.data
            mesh.calc_loop_triangles()
            total_tris += len(mesh.loop_triangles)
            for corner in obj.bound_box:
                wc = obj.matrix_world @ Vector(corner)
                min_co.x = min(min_co.x, wc.x)
                min_co.y = min(min_co.y, wc.y)
                min_co.z = min(min_co.z, wc.z)
                max_co.x = max(max_co.x, wc.x)
                max_co.y = max(max_co.y, wc.y)
                max_co.z = max(max_co.z, wc.z)
    dims = max_co - min_co
    print(f"=== {label} ===")
    print(f"  File size : {size_kb:.1f} KB ({size_kb/1024.0:.2f} MB)")
    print(f"  Triangles : {total_tris:,}")
    print(f"  Blender Z-up bbox min={tuple(round(v, 3) for v in min_co)} max={tuple(round(v, 3) for v in max_co)}")
    print(f"  Dimensions (W x L x H): {dims.x:.2f}m x {dims.y:.2f}m x {dims.z:.2f}m")
    print(f"  Wheels    : {wheels}")


def render_preview():
    """Re-import both exported .glb files and render an 800x600 studio preview PNG."""
    clear_scene()

    # Import scooter-tet.glb
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=SCOOTER_GLB)
    scooter_objs = [o for o in bpy.data.objects if o not in before]
    scooter_root = bpy.data.objects.new("Preview_ScooterRoot", None)
    bpy.context.collection.objects.link(scooter_root)
    for o in scooter_objs:
        if o.parent is None:
            o.parent = scooter_root
    scooter_root.location = (-1.45, -0.35, 0.0)
    scooter_root.rotation_euler = (0, 0, math.radians(-28))

    # Import car-tet.glb
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=CAR_GLB)
    car_objs = [o for o in bpy.data.objects if o not in before]
    car_root = bpy.data.objects.new("Preview_CarRoot", None)
    bpy.context.collection.objects.link(car_root)
    for o in car_objs:
        if o.parent is None:
            o.parent = car_root
    car_root.location = (1.15, 0.15, 0.0)
    car_root.rotation_euler = (0, 0, math.radians(-38))

    # Studio ground plane
    m_ground = make_material("Studio_Ground", "#F3E8D8", roughness=0.72)
    bm_g = bmesh.new()
    bmesh.ops.create_grid(bm_g, x_segments=2, y_segments=2, size=14.0)
    create_mesh_obj("Studio_Ground", bm_g, mat=m_ground, location=(0, 0, 0))

    # Warm Anime Sky World
    world = bpy.data.worlds.new("Studio_World")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = hex_to_linear("#DCEEFF")
        bg.inputs["Strength"].default_value = 0.75

    # Key Sun Light (golden afternoon anime light)
    sun_data = bpy.data.lights.new("KeySun", type="SUN")
    sun_data.energy = 3.2
    sun_data.color = (1.0, 0.94, 0.84)
    sun_obj = bpy.data.objects.new("KeySun", sun_data)
    bpy.context.collection.objects.link(sun_obj)
    sun_obj.rotation_euler = (math.radians(48), math.radians(15), math.radians(-35))

    # Rim Light
    rim_data = bpy.data.lights.new("RimLight", type="AREA")
    rim_data.energy = 180.0
    rim_data.size = 4.0
    rim_data.color = (1.0, 0.85, 0.78)
    rim_obj = bpy.data.objects.new("RimLight", rim_data)
    bpy.context.collection.objects.link(rim_obj)
    rim_obj.location = (-2.0, 4.5, 3.2)
    direction = Vector((0, 0, 0.8)) - rim_obj.location
    rim_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    # Camera framed cleanly on both vehicles
    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 42.0
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_obj.location = (-0.25, -5.6, 2.05)
    look_dir = Vector((-0.05, 0.0, 0.88)) - cam_obj.location
    cam_obj.rotation_euler = look_dir.to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = cam_obj

    # Render settings (EEVEE 800x600)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 800
    scene.render.resolution_y = 600
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = PREVIEW_PNG
    scene.view_settings.view_transform = "AgX"

    bpy.ops.render.render(write_still=True)
    print(f"Preview rendered to: {PREVIEW_PNG}")


if __name__ == "__main__":
    build_scooter()
    build_car()
    render_preview()
