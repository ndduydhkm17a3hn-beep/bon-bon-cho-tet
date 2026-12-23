"""
Senior Blender 5.3 Architectural & Hero Asset Modeler for "Bon Bon Chở Tết".
Builds 6 crisp, layered, architectural & mythical hero GLB assets:
  1. arcade-bay.glb         (Foreground Arched Colonnade Bay, 8.0m Z, inner clear 7.2m X, 6.2m H)
  2. shophouse-cluster.glb  (Dense 6-House Vietnamese Heritage Block, 22.0m Z, 9.0m X, 6.5-9.8m H)
  3. imperial-citadel.glb   (Corrugated Golden Imperial Landmark Pavilion, 16.0m X, 12.0m Z, 13.5m H)
  4. pleated-fan-stage.glb  (Monumental 24-Fold Zigzag Pleated Golden Paper Fan, 36.0m X, 20.0m H)
  5. dragon-layered.glb     (Layered-Scale Rồng Lạc Việt, 12.0m Z, facing +Z, centered pivot)
  6. chim-lac-layered.glb   (Layered-Plumage Chim Lạc / Tiên Hạc, 9.5m X, 7.0m Z, facing +Z, centered)

Coordinate convention (Blender Z-up -> glTF Y-up with export_yup=True):
  Blender +X -> glTF +X
  Blender +Z -> glTF +Y (Up)
  Blender -Y -> glTF +Z (Forward)
"""

import bpy
import bmesh
import math
import os
import random
from mathutils import Vector, Matrix, Euler

OUTPUT_DIR = r"d:\Tết Âm\public\models"
PREVIEW_PATH = r"C:\Users\PC\.gemini\antigravity\brain\d607535b-a78b-46c7-a3f7-b3753790084d\scratch\preview-setpieces.png"
FALLBACK_PREVIEW_PATH = r"C:\Users\PC\.gemini\antigravity\brain\9da483cf-459f-4ce6-8288-56d38afd9292\scratch\preview-setpieces.png"

os.makedirs(OUTPUT_DIR, exist_ok=True)
try:
    os.makedirs(os.path.dirname(PREVIEW_PATH), exist_ok=True)
except PermissionError:
    PREVIEW_PATH = FALLBACK_PREVIEW_PATH
    os.makedirs(os.path.dirname(PREVIEW_PATH), exist_ok=True)


# ---------------------------------------------------------------------------
# Core Utilities & BMesh Primitives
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


def make_mat(name, color_hex, roughness=0.52, metallic=0.0, emission_hex=None, emission_strength=0.0):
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
            bsdf.inputs["Specular IOR Level"].default_value = 0.42
        if emission_hex and emission_strength > 0.0:
            if "Emission Color" in bsdf.inputs:
                bsdf.inputs["Emission Color"].default_value = hex_to_linear(emission_hex)
            if "Emission Strength" in bsdf.inputs:
                bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


class MaterialMeshBuilder:
    """Accumulates crisp bmesh geometry grouped by material for tiny GLBs & minimal draw calls."""

    def __init__(self, prefix):
        self.prefix = prefix
        self.buckets = {}  # mat_name -> (mat, bm, smooth)

    def get_bm(self, mat, smooth=False):
        key = (mat.name, smooth)
        if key not in self.buckets:
            self.buckets[key] = (mat, bmesh.new(), smooth)
        return self.buckets[key][1]

    def add_box(self, mat, size, loc=(0, 0, 0), rot=(0, 0, 0), smooth=False):
        bm = self.get_bm(mat, smooth)
        mat_xform = Matrix.Translation(Vector(loc)) @ Euler(rot, 'XYZ').to_matrix().to_4x4() @ Matrix.Diagonal((size[0], size[1], size[2], 1.0))
        bmesh.ops.create_cube(bm, size=1.0, matrix=mat_xform)

    def add_prism_box(self, mat, size_bot, size_top, height, loc=(0, 0, 0), rot=(0, 0, 0), smooth=False):
        """Tapered rectangular frustum centered in X,Y,Z."""
        bm = self.get_bm(mat, smooth)
        xform = Matrix.Translation(Vector(loc)) @ Euler(rot, 'XYZ').to_matrix().to_4x4()
        bx, by = size_bot[0] * 0.5, size_bot[1] * 0.5
        tx, ty = size_top[0] * 0.5, size_top[1] * 0.5
        hz = height * 0.5
        pts = [
            (-bx, -by, -hz), (bx, -by, -hz), (bx, by, -hz), (-bx, by, -hz),
            (-tx, -ty, hz), (tx, -ty, hz), (tx, ty, hz), (-tx, ty, hz),
        ]
        vs = [bm.verts.new(xform @ Vector(p)) for p in pts]
        faces = [
            (0, 3, 2, 1), (4, 5, 6, 7),
            (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7),
        ]
        for f in faces:
            bm.faces.new([vs[i] for i in f])

    def add_cylinder(self, mat, r_bot, r_top, height, segs=12, loc=(0, 0, 0), rot=(0, 0, 0), cap=True, smooth=False):
        bm = self.get_bm(mat, smooth)
        xform = Matrix.Translation(Vector(loc)) @ Euler(rot, 'XYZ').to_matrix().to_4x4()
        bmesh.ops.create_cone(
            bm,
            cap_ends=cap,
            cap_tris=False,
            segments=segs,
            radius1=r_bot,
            radius2=r_top,
            depth=height,
            matrix=xform,
        )

    def add_strut(self, mat, p0, p1, radius_x, radius_y=None, segs=4, smooth=False):
        """Rectangular or polygonal beam connecting p0 to p1."""
        if radius_y is None:
            radius_y = radius_x
        v0 = Vector(p0)
        v1 = Vector(p1)
        delta = v1 - v0
        length = delta.length
        if length < 1e-5:
            return
        mid = (v0 + v1) * 0.5
        z_axis = delta.normalized()
        up = Vector((0, 0, 1)) if abs(z_axis.z) < 0.95 else Vector((1, 0, 0))
        x_axis = up.cross(z_axis).normalized()
        y_axis = z_axis.cross(x_axis).normalized()
        rot_m = Matrix((
            (x_axis.x, y_axis.x, z_axis.x, 0),
            (x_axis.y, y_axis.y, z_axis.y, 0),
            (x_axis.z, y_axis.z, z_axis.z, 0),
            (0, 0, 0, 1),
        ))
        xform = Matrix.Translation(mid) @ rot_m
        if segs == 4:
            scale_m = Matrix.Diagonal((radius_x * 2.0, radius_y * 2.0, length, 1.0))
            bmesh.ops.create_cube(self.get_bm(mat, smooth), size=1.0, matrix=xform @ scale_m)
        else:
            bmesh.ops.create_cone(
                self.get_bm(mat, smooth),
                cap_ends=True,
                cap_tris=False,
                segments=segs,
                radius1=radius_x,
                radius2=radius_y,
                depth=length,
                matrix=xform,
            )

    def add_extruded_polygon(self, mat, pts_2d, depth, xform=None, smooth=False):
        """Extrude a 2D polygon in XZ plane along Y by [-depth/2, +depth/2]."""
        bm = self.get_bm(mat, smooth)
        if xform is None:
            xform = Matrix.Identity(4)
        hd = depth * 0.5
        n = len(pts_2d)
        f_verts = [bm.verts.new(xform @ Vector((p[0], -hd, p[1]))) for p in pts_2d]
        b_verts = [bm.verts.new(xform @ Vector((p[0], hd, p[1]))) for p in pts_2d]
        bm.faces.new(f_verts)
        bm.faces.new(list(reversed(b_verts)))
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new([f_verts[i], f_verts[j], b_verts[j], b_verts[i]])

    def add_arch_wall(self, mat, span_w, thickness, height, arch_w, arch_h, pointed=0.0, loc=(0, 0, 0), rot=(0, 0, 0), n_arc=12):
        """
        Crisp wall in local XZ plane (span along X, thickness along Y, height Z=0..height)
        with a true semicircular or pointed imperial arch opening cut through it.
        """
        bm = self.get_bm(mat, False)
        xform = Matrix.Translation(Vector(loc)) @ Euler(rot, 'XYZ').to_matrix().to_4x4()
        half_w = span_w * 0.5
        half_t = thickness * 0.5
        r = arch_w * 0.5
        spring_z = max(0.25, arch_h - r - pointed)

        arc_pts = []
        out_pts = []
        for i in range(n_arc + 1):
            u = i / n_arc
            ang = math.pi * (1.0 - u)
            ax = r * math.cos(ang)
            az = spring_z + r * math.sin(ang)
            if pointed > 0.0:
                # Subtle Gothic/Imperial ogee peak at crown
                peak = (1.0 - abs(2.0 * u - 1.0)) ** 1.6
                az += pointed * peak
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
                t_top = (i - 1) / (n_arc - 2)
                out_pts.append((-half_w + span_w * t_top, height))

        def make_side(y_val):
            bl = bm.verts.new(xform @ Vector((-half_w, y_val, 0.0)))
            il = bm.verts.new(xform @ Vector((-r, y_val, 0.0)))
            ir = bm.verts.new(xform @ Vector((r, y_val, 0.0)))
            br = bm.verts.new(xform @ Vector((half_w, y_val, 0.0)))
            av = [bm.verts.new(xform @ Vector((x, y_val, z))) for (x, z) in arc_pts]
            ov = [bm.verts.new(xform @ Vector((x, y_val, z))) for (x, z) in out_pts]
            return bl, il, ir, br, av, ov

        f_bl, f_il, f_ir, f_br, f_av, f_ov = make_side(-half_t)
        b_bl, b_il, b_ir, b_br, b_av, b_ov = make_side(half_t)

        # Front faces
        bm.faces.new([f_bl, f_il, f_av[0], f_ov[0]])
        bm.faces.new([f_ir, f_br, f_ov[-1], f_av[-1]])
        for i in range(n_arc):
            bm.faces.new([f_av[i], f_av[i + 1], f_ov[i + 1], f_ov[i]])

        # Back faces
        bm.faces.new([b_ov[0], b_av[0], b_il, b_bl])
        bm.faces.new([b_av[-1], b_ov[-1], b_br, b_ir])
        for i in range(n_arc):
            bm.faces.new([b_ov[i], b_ov[i + 1], b_av[i + 1], b_av[i]])

        # Arch intrados (inner soffit)
        bm.faces.new([f_il, b_il, b_av[0], f_av[0]])
        bm.faces.new([f_av[-1], b_av[-1], b_ir, f_ir])
        for i in range(n_arc):
            bm.faces.new([f_av[i], b_av[i], b_av[i + 1], f_av[i + 1]])

        # Outer perimeter
        bm.faces.new([f_bl, f_ov[0], b_ov[0], b_bl])
        bm.faces.new([f_ov[-1], f_br, b_br, b_ov[-1]])
        for i in range(n_arc):
            bm.faces.new([f_ov[i], f_ov[i + 1], b_ov[i + 1], b_ov[i]])
        # Bottom caps
        bm.faces.new([f_bl, b_bl, b_il, f_il])
        bm.faces.new([f_ir, b_ir, b_br, f_br])

    def add_arch_molding(self, mat, arch_w, arch_h, ring_w, depth, pointed=0.0, loc=(0, 0, 0), rot=(0, 0, 0), n_arc=14):
        """Raised crisp archivolt molding ring tracing an arch."""
        bm = self.get_bm(mat, False)
        xform = Matrix.Translation(Vector(loc)) @ Euler(rot, 'XYZ').to_matrix().to_4x4()
        r_in = arch_w * 0.5
        r_out = r_in + ring_w
        spring_z = max(0.25, arch_h - r_in - pointed)
        hd = depth * 0.5

        f_in, f_out, b_in, b_out = [], [], [], []
        for i in range(n_arc + 1):
            u = i / n_arc
            ang = math.pi * (1.0 - u)
            peak = ((1.0 - abs(2.0 * u - 1.0)) ** 1.6) * pointed if pointed > 0.0 else 0.0
            ix, iz = r_in * math.cos(ang), spring_z + r_in * math.sin(ang) + peak
            ox, oz = r_out * math.cos(ang), spring_z + r_out * math.sin(ang) + peak * 1.08
            f_in.append(bm.verts.new(xform @ Vector((ix, -hd, iz))))
            f_out.append(bm.verts.new(xform @ Vector((ox, -hd, oz))))
            b_in.append(bm.verts.new(xform @ Vector((ix, hd, iz))))
            b_out.append(bm.verts.new(xform @ Vector((ox, hd, oz))))

        for i in range(n_arc):
            bm.faces.new([f_in[i], f_in[i + 1], f_out[i + 1], f_out[i]])
            bm.faces.new([b_out[i], b_out[i + 1], b_in[i + 1], b_in[i]])
            bm.faces.new([f_out[i], f_out[i + 1], b_out[i + 1], b_out[i]])
            bm.faces.new([f_in[i], b_in[i], b_in[i + 1], f_in[i + 1]])
        bm.faces.new([f_in[0], f_out[0], b_out[0], b_in[0]])
        bm.faces.new([f_out[-1], f_in[-1], b_in[-1], b_out[-1]])

    def build_objects(self):
        objs = []
        for (mat_name, smooth), (mat, bm, is_smooth) in self.buckets.items():
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            mesh = bpy.data.meshes.new(f"{self.prefix}_{mat_name}{'_sm' if is_smooth else ''}")
            bm.normal_update()
            bm.to_mesh(mesh)
            bm.free()
            if is_smooth:
                for p in mesh.polygons:
                    p.use_smooth = True
            obj = bpy.data.objects.new(mesh.name, mesh)
            bpy.context.scene.collection.objects.link(obj)
            obj.data.materials.append(mat)
            objs.append(obj)
        return objs


def finalize_and_export(glb_filename, center_xy=True, ground_z=True, center_z=False):
    mesh_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    if not mesh_objs:
        raise RuntimeError(f"No mesh objects to export for {glb_filename}")

    bpy.context.view_layer.update()

    min_x = min_y = min_z = float('inf')
    max_x = max_y = max_z = float('-inf')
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

    sx = -(min_x + max_x) * 0.5 if center_xy else 0.0
    sy = -(min_y + max_y) * 0.5 if center_xy else 0.0
    if center_z:
        sz = -(min_z + max_z) * 0.5
    elif ground_z:
        sz = -min_z
    else:
        sz = 0.0

    shift = Vector((sx, sy, sz))
    for obj in mesh_objs:
        obj.location += shift

    bpy.context.view_layer.update()

    # Recompute post-shift bounds for verification
    p_min = Vector((float('inf'), float('inf'), float('inf')))
    p_max = Vector((float('-inf'), float('-inf'), float('-inf')))
    for obj in mesh_objs:
        for corner in obj.bound_box:
            wc = obj.matrix_world @ Vector(corner)
            p_min.x = min(p_min.x, wc.x)
            p_min.y = min(p_min.y, wc.y)
            p_min.z = min(p_min.z, wc.z)
            p_max.x = max(p_max.x, wc.x)
            p_max.y = max(p_max.y, wc.y)
            p_max.z = max(p_max.z, wc.z)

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
        export_texcoords=False,
    )

    size_kb = os.path.getsize(out_path) / 1024.0
    dims = p_max - p_min
    print(
        f"[EXPORTED] {glb_filename:24s} | {size_kb:6.1f} KB | tris={total_tris:6d} "
        f"| glTF(W,H,D)=({dims.x:5.2f}, {dims.z:5.2f}, {dims.y:5.2f}) "
        f"| glTF_Y=[{p_min.z:5.2f}, {p_max.z:5.2f}]"
    )
    return {
        "file": glb_filename,
        "size_kb": size_kb,
        "tris": total_tris,
        "width": dims.x,
        "height": dims.z,
        "depth": dims.y,
    }


# ---------------------------------------------------------------------------
# 1. Foreground Arched Colonnade Bay (arcade-bay.glb)
#    Length 8.0m along glTF Z (Blender Y), inner clear width 7.2m (X in [-3.6, +3.6]),
#    total width 9.8m (X in [-4.9, +4.9]), height 6.2m, base at Y=0.
# ---------------------------------------------------------------------------

def build_arcade_bay():
    clear_scene()
    b = MaterialMeshBuilder("AB")

    m_terra = make_mat("AB_Terracotta", "#B8382A", roughness=0.52)
    m_terra_dark = make_mat("AB_Terracotta_Dark", "#8B241A", roughness=0.56)
    m_stone = make_mat("AB_Limestone", "#D9CEBE", roughness=0.66)
    m_stone_dark = make_mat("AB_Limestone_Trim", "#B9AD9B", roughness=0.70)
    m_timber = make_mat("AB_Dark_Timber", "#4A2C1D", roughness=0.58)
    m_timber_panel = make_mat("AB_Timber_Coffer", "#361F14", roughness=0.64)
    m_gold = make_mat("AB_Gold_Accent", "#E4B54A", roughness=0.30, metallic=0.68)
    m_lantern = make_mat("AB_Silk_Lantern", "#FFF1CC", roughness=0.28, emission_hex="#FFE2A0", emission_strength=2.5)
    m_tassel = make_mat("AB_Red_Tassel", "#C9241E", roughness=0.50)
    m_foliage_dark = make_mat("AB_Boxwood_Dark", "#254C2E", roughness=0.68)
    m_foliage_mid = make_mat("AB_Boxwood_Mid", "#356B3F", roughness=0.64)
    m_blossom = make_mat("AB_Tết_Blossom", "#F2A83B", roughness=0.45, emission_hex="#FFB84D", emission_strength=0.4)

    # Geometry layout (Blender coords: X=width, Y=tunnel length -4..+4, Z=height 0..6.2):
    # Inner clear tunnel: X in [-3.6, +3.6], Z in [0, 4.85]
    # Left & Right arcade wall centerlines at X = ±4.15m (wall thickness 0.80m -> inner 3.75, outer 4.55)
    wall_x = 4.15
    wall_t = 0.78

    for side in (-1, 1):
        sx = side * wall_x
        rot_z = math.pi * 0.5  # Wall local X aligns with Blender Y

        # 2 crisp arched bay segments per side along Y: centered at Y=-2.0 and Y=+2.0 (each span 4.0m)
        for by in (-2.0, 2.0):
            b.add_arch_wall(
                m_terra,
                span_w=4.0,
                thickness=wall_t,
                height=5.25,
                arch_w=2.82,
                arch_h=4.28,
                pointed=0.22,
                loc=(sx, by, 0.0),
                rot=(0.0, 0.0, rot_z),
                n_arc=14,
            )
            # Crisp raised archivolt moldings on inner & outer wall faces
            for face_dir in (-1, 1):
                mx = sx + face_dir * (wall_t * 0.5 + 0.04)
                b.add_arch_molding(
                    m_stone,
                    arch_w=2.82,
                    arch_h=4.28,
                    ring_w=0.16,
                    depth=0.12,
                    pointed=0.22,
                    loc=(mx, by, 0.0),
                    rot=(0.0, 0.0, rot_z),
                    n_arc=14,
                )
                # Keystone block at arch crown
                b.add_box(
                    m_gold,
                    (0.16, 0.22, 0.30),
                    loc=(mx + face_dir * 0.02, by, 4.46),
                )

        # Square terracotta-vermilion columns on stepped limestone plinths at Y = -4.0, 0.0, +4.0
        # End columns at ±4.0 are half-depth along Y (so tiled bays join flush at ±4.0!)
        for cy, y_scale, y_shift in [(-3.74, 0.52, 0.0), (0.0, 1.0, 0.0), (3.74, 0.52, 0.0)]:
            col_y = 0.94 * y_scale
            col_x = 0.94  # spans [3.68..4.62] -> strictly outside ±3.60!
            # Stepped limestone plinth (2 crisp tiers)
            b.add_box(m_stone_dark, (col_x + 0.18, col_y + 0.04, 0.28), loc=(sx, cy, 0.14))
            b.add_box(m_stone, (col_x + 0.08, col_y + 0.02, 0.44), loc=(sx, cy, 0.50))
            # Main terracotta column shaft
            b.add_box(m_terra_dark, (col_x, col_y, 3.35), loc=(sx, cy, 2.39))
            # Recessed vertical pilaster ribs on inner & outer faces
            for fx in (-1, 1):
                b.add_box(m_terra, (0.08, col_y * 0.55, 3.05), loc=(sx + fx * (col_x * 0.5 + 0.01), cy, 2.39))
            # Stepped imperial capital & gold necking band
            b.add_box(m_gold, (col_x + 0.06, col_y + 0.02, 0.10), loc=(sx, cy, 4.10))
            b.add_box(m_stone, (col_x + 0.16, col_y + 0.04, 0.24), loc=(sx, cy, 4.27))

        # Continuous carved cornice & parapet frieze (Z = 5.05..6.20m) along full 8.0m length
        b.add_box(m_terra_dark, (0.96, 8.0, 0.34), loc=(sx, 0.0, 5.22))
        b.add_box(m_stone, (1.14, 8.0, 0.18), loc=(sx, 0.0, 5.48))
        b.add_box(m_terra, (1.02, 8.0, 0.36), loc=(sx, 0.0, 5.75))
        b.add_box(m_gold, (1.08, 8.0, 0.08), loc=(sx, 0.0, 5.96))
        b.add_box(m_stone_dark, (1.22, 8.0, 0.16), loc=(sx, 0.0, 6.12))

        # Crisp dentil blocks under cornice (16 per side)
        for di in range(16):
            dy = -3.75 + di * 0.50
            b.add_box(m_stone, (0.14, 0.18, 0.16), loc=(sx - side * 0.52, dy, 5.32))
            b.add_box(m_stone, (0.14, 0.18, 0.16), loc=(sx + side * 0.52, dy, 5.32))

        # Outer low stone planter troughs & sculpted dark-green boxwood hedges along outer column bases
        # Placed cleanly on outer side: X in [4.38..4.88] (total width <= 9.8m!)
        px = side * 4.62
        for py in (-2.0, 2.0):
            # Stepped planter trough
            b.add_box(m_stone_dark, (0.54, 2.65, 0.16), loc=(px, py, 0.08))
            b.add_box(m_stone, (0.50, 2.58, 0.38), loc=(px, py, 0.35))
            b.add_box(m_stone_dark, (0.56, 2.66, 0.08), loc=(px, py, 0.56))
            # Sculpted layered faceted boxwood hedge blocks (crisp architectural topiary!)
            for hi, hy_off in enumerate((-0.82, 0.0, 0.82)):
                h_z = 0.42 if hi == 1 else 0.34
                b.add_prism_box(m_foliage_dark, (0.42, 0.78), (0.36, 0.70), h_z, loc=(px, py + hy_off, 0.58 + h_z * 0.5))
                b.add_prism_box(m_foliage_mid, (0.32, 0.62), (0.22, 0.48), 0.16, loc=(px, py + hy_off, 0.58 + h_z + 0.08))
                # Subtle golden Tết flower buds on topiary
                for bx_off, by_off in [(-0.08, -0.15), (0.09, 0.14)]:
                    b.add_box(m_blossom, (0.07, 0.07, 0.07), loc=(px + bx_off, py + hy_off + by_off, 0.62 + h_z + 0.12), rot=(0.4, 0.5, 0.3))

    # --- Overhead Coffered Dark Timber Ceiling (Z = 4.92..5.92m, clears 4.85m cleanly!) ---
    # Side longitudinal girders right above inner wall edge
    for side in (-1, 1):
        b.add_box(m_timber, (0.34, 8.0, 0.44), loc=(side * 3.64, 0.0, 5.14))

    # Transverse heavy dark-timber crossbeams at Y = -3.86, -2.0, 0.0, +2.0, +3.86
    beam_ys = [(-3.86, 0.28), (-2.0, 0.36), (0.0, 0.42), (2.0, 0.36), (3.86, 0.28)]
    for by, bw in beam_ys:
        b.add_box(m_timber, (7.60, bw, 0.42), loc=(0.0, by, 5.14))
        # Subtle gold bracket studs near beam ends
        for side in (-1, 1):
            b.add_box(m_gold, (0.14, bw + 0.06, 0.12), loc=(side * 3.35, by, 4.98))

    # Longitudinal purlins dividing ceiling into 3x4 coffered bays
    for px in (-1.90, 0.0, 1.90):
        b.add_box(m_timber, (0.28, 8.0, 0.32), loc=(px, 0.0, 5.26))

    # Recessed coffered ceiling deck slabs above beams (Z = 5.45..5.65m)
    b.add_box(m_timber_panel, (7.80, 8.0, 0.22), loc=(0.0, 0.0, 5.56))
    # Subtle terracotta pitched roof cap over the arcade corridor (keeps total height 6.20m)
    b.add_box(m_terra_dark, (8.40, 8.0, 0.16), loc=(0.0, 0.0, 5.75))

    # --- 2 Glowing Warm-White/Gold Silk Lanterns along ceiling centerline (Y = -2.0, +2.0, Z = 4.55m) ---
    for ly in (-2.0, 2.0):
        # Suspension rod from crossbeam (Z = 4.95 -> 4.78)
        b.add_cylinder(m_gold, 0.022, 0.022, 0.24, segs=6, loc=(0.0, ly, 4.88))
        # Octagonal lantern top & bottom dark-gold caps
        b.add_cylinder(m_timber, 0.14, 0.10, 0.06, segs=8, loc=(0.0, ly, 4.76))
        b.add_cylinder(m_gold, 0.15, 0.15, 0.03, segs=8, loc=(0.0, ly, 4.72))
        # Glowing faceted octagonal silk body (centered at Z = 4.55m, height 0.34m)
        b.add_cylinder(m_lantern, 0.22, 0.22, 0.14, segs=8, loc=(0.0, ly, 4.55))
        b.add_cylinder(m_lantern, 0.22, 0.15, 0.10, segs=8, loc=(0.0, ly, 4.67))
        b.add_cylinder(m_lantern, 0.15, 0.22, 0.10, segs=8, loc=(0.0, ly, 4.43))
        # Bottom gold collar & short crimson tassel (bottom at Z = 4.22m -> huge clearance!)
        b.add_cylinder(m_gold, 0.14, 0.14, 0.04, segs=8, loc=(0.0, ly, 4.36))
        b.add_cylinder(m_tassel, 0.045, 0.02, 0.15, segs=6, loc=(0.0, ly, 4.27))

    b.build_objects()
    return finalize_and_export("arcade-bay.glb", center_xy=True, ground_z=True)


# ---------------------------------------------------------------------------
# 2. Dense 6-House Vietnamese Heritage Block (shophouse-cluster.glb)
#    Length 22.0m along glTF Z (Blender Y), depth 9.0m along X, height 6.5..9.8m, base at Y=0.
# ---------------------------------------------------------------------------

def build_shophouse_cluster():
    clear_scene()
    b = MaterialMeshBuilder("SH")

    m_ochre = make_mat("SH_Ochre", "#E5B24C", roughness=0.62)
    m_cream = make_mat("SH_Cream", "#F3E6CE", roughness=0.64)
    m_terra = make_mat("SH_Terracotta", "#C95D42", roughness=0.60)
    m_plinth = make_mat("SH_Stone_Plinth", "#ABA092", roughness=0.75)
    m_roof_red = make_mat("SH_Clay_Roof_Red", "#9B3929", roughness=0.52)
    m_roof_dark = make_mat("SH_Clay_Roof_Dark", "#7A2D21", roughness=0.55)
    m_roof_ridge = make_mat("SH_Roof_Ridge", "#C85B3E", roughness=0.48)
    m_wood = make_mat("SH_Dark_Timber", "#4A2C1D", roughness=0.58)
    m_shutter = make_mat("SH_Shutter_Green", "#2E5242", roughness=0.56)
    m_gold = make_mat("SH_Gold_Trim", "#E2B249", roughness=0.35, metallic=0.55)
    m_glow = make_mat("SH_Window_Glow", "#FFB84D", roughness=0.30, emission_hex="#FFB84D", emission_strength=2.2)
    m_glow_soft = make_mat("SH_Window_Soft", "#FFE099", roughness=0.32, emission_hex="#FFC966", emission_strength=1.4)
    m_awning_red = make_mat("SH_Awning_Red", "#B8382A", roughness=0.62)
    m_awning_gold = make_mat("SH_Awning_Gold", "#E0A83E", roughness=0.60)
    m_lantern = make_mat("SH_Lantern", "#FF7B42", roughness=0.35, emission_hex="#FF944D", emission_strength=2.0)

    # 6 tightly-packed houses summing to exact 22.0m along Y:
    # (width_y, depth_x, stories, wall_mat, roof_mat, awning_mat, ridge_h, x_offset)
    houses = [
        (3.60, 8.6, 2, m_ochre, m_roof_red, m_awning_red, 1.85, -0.10),
        (3.80, 8.8, 3, m_cream, m_roof_dark, m_awning_gold, 2.05, 0.08),
        (3.50, 8.5, 2, m_terra, m_roof_red, m_wood, 1.80, -0.06),
        (4.00, 8.9, 3, m_ochre, m_roof_dark, m_awning_red, 2.15, 0.05),
        (3.40, 8.5, 2, m_cream, m_roof_red, m_awning_gold, 1.75, -0.08),
        (3.70, 8.7, 3, m_terra, m_roof_dark, m_wood, 1.95, 0.04),
    ]

    cur_y = -11.0
    rng = random.Random(2027)

    for idx, (hy, hx, stories, wall_mat, roof_mat, awning_mat, ridge_h, x_off) in enumerate(houses):
        cy = cur_y + hy * 0.5
        cur_y += hy

        floor_h = 2.60 if stories == 2 else 2.52
        wall_h = stories * floor_h  # 2-story: 5.20m (+1.85 roof = ~7.05m), 3-story: 7.56m (+2.15 roof = ~9.71m)
        eave_z = wall_h

        # Stone base plinth
        b.add_box(m_plinth, (hx + 0.14, hy, 0.38), loc=(x_off, cy, 0.19))
        # Main stucco house volume
        b.add_box(wall_mat, (hx, hy - 0.02, wall_h - 0.34), loc=(x_off, cy, 0.34 + (wall_h - 0.34) * 0.5))

        # Horizontal plaster cornice bands between floors
        for fl in range(1, stories + 1):
            fz = fl * floor_h
            b.add_box(m_cream if wall_mat != m_cream else m_plinth, (hx + 0.18, hy + 0.02, 0.14), loc=(x_off, cy, fz))

        # --- CRISP CORRUGATED CLAY-TILE PITCHED ROOF (parallel raised roof ribs!) ---
        # Ridge runs along Y (length hy), slopes down along -X and +X
        overhang_x = 0.42
        half_span_x = hx * 0.5 + overhang_x
        slope_len = math.hypot(half_span_x, ridge_h)
        slope_ang = math.atan2(ridge_h, half_span_x)

        for side_x in (-1, 1):
            # Roof base deck slab
            mid_x = x_off + side_x * (half_span_x * 0.5)
            mid_z = eave_z + ridge_h * 0.5 - 0.06
            b.add_box(
                roof_mat,
                (slope_len, hy - 0.08, 0.14),
                loc=(mid_x, cy, mid_z),
                rot=(0.0, side_x * slope_ang, 0.0),
            )
            # Crisp parallel corrugated clay-tile ridges (11-13 distinct 3D ribs per house slope!)
            n_ribs = max(10, int(hy * 3.4))
            for ri in range(n_ribs):
                ry = (cy - hy * 0.5 + 0.18) + (hy - 0.36) * (ri / max(1, n_ribs - 1))
                b.add_box(
                    m_roof_ridge if ri % 2 == 0 else roof_mat,
                    (slope_len + 0.04, 0.095, 0.11),
                    loc=(mid_x, ry, mid_z + 0.09),
                    rot=(0.0, side_x * slope_ang, 0.0),
                )

        # Raised central ridge beam (bờ nóc) + ornamental ridge end caps
        b.add_box(m_roof_ridge, (0.28, hy + 0.04, 0.24), loc=(x_off, cy, eave_z + ridge_h + 0.08))
        b.add_box(m_gold, (0.14, hy + 0.06, 0.06), loc=(x_off, cy, eave_z + ridge_h + 0.21))

        # --- STEPPED GABLE END WALLS (tường hồi) at both ends of each house ---
        for end_y in (-1, 1):
            gy = cy + end_y * (hy * 0.5 - 0.10)
            # 4 crisp stepped parapet tiers climbing up to the roof ridge
            n_steps = 4
            for st in range(n_steps):
                frac = st / n_steps
                st_w = (hx + 0.24) * (1.0 - frac * 0.78)
                st_h = (ridge_h / n_steps) + 0.28
                st_z = eave_z + frac * ridge_h + st_h * 0.5 - 0.05
                b.add_box(wall_mat, (st_w, 0.22, st_h), loc=(x_off, gy, st_z))
                # Dark clay coping cap on each step
                b.add_box(m_roof_dark, (st_w + 0.08, 0.28, 0.08), loc=(x_off, gy, st_z + st_h * 0.5 + 0.03))

        # --- FACADE DETAILS ON BOTH -X AND +X SIDES (so block works on left OR right of road!) ---
        for fx in (-1, 1):
            face_x = x_off + fx * (hx * 0.5)

            # Ground-floor wooden shopfront frame, glowing interior & sloped striped awning
            b.add_box(m_wood, (0.18, hy * 0.74, 2.15), loc=(face_x + fx * 0.02, cy, 1.42))
            b.add_box(m_glow, (0.10, hy * 0.62, 1.82), loc=(face_x + fx * 0.04, cy, 1.38))
            # Vertical timber shopfront mullions
            for m_off in (-0.30, 0.0, 0.30):
                b.add_box(m_wood, (0.14, 0.08, 1.90), loc=(face_x + fx * 0.08, cy + m_off * hy, 1.38))

            # Sloped ground-floor awning with crisp slats
            aw_x = face_x + fx * 0.42
            b.add_box(awning_mat, (0.88, hy * 0.84, 0.08), loc=(aw_x, cy, 2.38), rot=(0.0, fx * 0.34, 0.0))
            for si in range(7):
                sy = cy - hy * 0.36 + (hy * 0.72) * (si / 6.0)
                b.add_box(m_wood, (0.86, 0.05, 0.07), loc=(aw_x, sy, 2.41), rot=(0.0, fx * 0.34, 0.0))
            # 2 hanging mini festive lanterns under awning
            for l_off in (-0.28, 0.28):
                b.add_cylinder(m_lantern, 0.09, 0.09, 0.18, segs=6, loc=(face_x + fx * 0.62, cy + l_off * hy, 2.02))

            # Upper story windows + carved wooden balcony on 2nd floor
            for fl in range(1, stories):
                wz = fl * floor_h + 1.25
                n_wins = 2 if hy < 3.85 else 3
                for wi in range(n_wins):
                    wy = cy - (hy * 0.26 if n_wins == 2 else hy * 0.30) + (
                        (hy * 0.52 if n_wins == 2 else hy * 0.60) * (wi / max(1, n_wins - 1))
                    )
                    # Dark-timber recessed window surround
                    b.add_box(m_wood, (0.18, 0.78, 1.22), loc=(face_x + fx * 0.02, wy, wz))
                    # Warm glowing amber glass pane
                    lit_mat = m_glow if (idx + fl + wi) % 3 != 0 else m_glow_soft
                    b.add_box(lit_mat, (0.10, 0.62, 1.04), loc=(face_x + fx * 0.04, wy, wz))
                    # Cross muntin bars
                    b.add_box(m_wood, (0.13, 0.64, 0.05), loc=(face_x + fx * 0.06, wy, wz))
                    b.add_box(m_wood, (0.13, 0.05, 1.06), loc=(face_x + fx * 0.06, wy, wz))
                    # Open louvered wooden shutters flanking window
                    for sh_dir in (-1, 1):
                        b.add_box(m_shutter, (0.07, 0.26, 1.14), loc=(face_x + fx * 0.09, wy + sh_dir * 0.52, wz))
                    # Window sill
                    b.add_box(m_wood, (0.24, 0.88, 0.09), loc=(face_x + fx * 0.08, wy, wz - 0.64))

                # Carved wooden balcony railing on 2nd floor (fl == 1)
                if fl == 1:
                    bal_z = fl * floor_h + 0.06
                    bal_x = face_x + fx * 0.34
                    b.add_box(m_wood, (0.68, hy * 0.84, 0.12), loc=(bal_x, cy, bal_z))
                    # Handrail
                    b.add_box(m_wood, (0.08, hy * 0.84, 0.08), loc=(face_x + fx * 0.64, cy, bal_z + 0.82))
                    b.add_box(m_wood, (0.08, hy * 0.84, 0.07), loc=(face_x + fx * 0.64, cy, bal_z + 0.14))
                    # Turned vertical balusters
                    n_bal = 9
                    for bi in range(n_bal):
                        by = cy - hy * 0.38 + (hy * 0.76) * (bi / (n_bal - 1))
                        b.add_box(m_wood, (0.055, 0.055, 0.68), loc=(face_x + fx * 0.64, by, bal_z + 0.48))
                    # End return rails
                    for e_dir in (-1, 1):
                        b.add_box(m_wood, (0.66, 0.08, 0.08), loc=(bal_x, cy + e_dir * hy * 0.40, bal_z + 0.82))

    b.build_objects()
    return finalize_and_export("shophouse-cluster.glb", center_xy=True, ground_z=True)


# ---------------------------------------------------------------------------
# 3. Corrugated Golden Imperial Landmark Pavilion (imperial-citadel.glb)
#    Width 16.0m (X), depth 12.0m (glTF Z / Blender Y), height 13.5m, base at Y=0.
# ---------------------------------------------------------------------------

def build_imperial_citadel():
    clear_scene()
    b = MaterialMeshBuilder("IC")

    m_stone = make_mat("IC_Stone_Terrace", "#D8CFC0", roughness=0.66)
    m_stone_dark = make_mat("IC_Stone_Shadow", "#A89E8E", roughness=0.72)
    m_ivory_gold = make_mat("IC_Ivory_Gold", "#EED69A", roughness=0.38, metallic=0.45)
    m_gold = make_mat("IC_Imperial_Gold", "#E6B64A", roughness=0.28, metallic=0.76)
    m_gold_bright = make_mat("IC_Bright_Gold", "#F6D06B", roughness=0.22, metallic=0.84)
    m_bronze = make_mat("IC_Bronze_Flute", "#8E6024", roughness=0.42, metallic=0.65)
    m_lattice = make_mat("IC_Diamond_Lattice", "#B47D32", roughness=0.36, metallic=0.70)
    m_amber_glow = make_mat("IC_Amber_Sanctuary", "#FFB347", roughness=0.32, emission_hex="#FFA834", emission_strength=1.9)
    m_crimson = make_mat("IC_Imperial_Crimson", "#9C261E", roughness=0.48)

    # --- 1. Elevated Stepped Stone Terrace (16.0m X x 12.0m Y, Z = 0..2.2m) ---
    b.add_box(m_stone_dark, (16.0, 12.0, 0.55), loc=(0.0, 0.0, 0.275))
    b.add_box(m_stone, (15.0, 11.1, 0.70), loc=(0.0, 0.0, 0.90))
    b.add_box(m_stone_dark, (14.4, 10.5, 0.22), loc=(0.0, 0.0, 1.36))
    b.add_box(m_stone, (13.8, 10.0, 0.72), loc=(0.0, 0.0, 1.83))
    # Gold terrace trim collar
    b.add_box(m_gold, (13.95, 10.15, 0.10), loc=(0.0, 0.0, 2.22))

    # Front & back ceremonial staircases (along -Y and +Y)
    for sy in (-1, 1):
        for step in range(6):
            sz = 0.18 + step * 0.36
            y_pos = sy * (5.95 - step * 0.20)
            b.add_box(m_stone, (3.4, 0.42, 0.36), loc=(0.0, y_pos, sz))
        # Stepped stair cheek balustrades
        for sx in (-1.85, 1.85):
            b.add_box(m_stone_dark, (0.34, 1.55, 0.95), loc=(sx, sy * 5.40, 0.95), rot=(sy * 0.45, 0.0, 0.0))
            b.add_box(m_gold, (0.28, 0.28, 0.28), loc=(sx, sy * 6.08, 0.65))

    # Perimeter stone balustrade around terrace top (Z = 2.2..3.05m)
    bal_z = 2.62
    for sy in (-1, 1):
        for seg_x in (-4.4, 4.4):
            b.add_box(m_stone, (4.8, 0.22, 0.14), loc=(seg_x, sy * 4.88, bal_z + 0.38))
            b.add_box(m_stone_dark, (4.8, 0.24, 0.14), loc=(seg_x, sy * 4.88, bal_z - 0.34))
            for bi in range(8):
                bx = seg_x - 2.1 + bi * 0.60
                b.add_box(m_stone, (0.14, 0.14, 0.62), loc=(bx, sy * 4.88, bal_z + 0.02))
    for sx in (-1, 1):
        b.add_box(m_stone, (0.22, 9.76, 0.14), loc=(sx * 6.78, 0.0, bal_z + 0.38))
        b.add_box(m_stone_dark, (0.24, 9.76, 0.14), loc=(sx * 6.78, 0.0, bal_z - 0.34))
        for bi in range(15):
            by = -4.2 + bi * 0.60
            b.add_box(m_stone, (0.14, 0.14, 0.62), loc=(sx * 6.78, by, bal_z + 0.02))
    # Corner balustrade finials
    for sx in (-6.78, 6.78):
        for sy in (-4.88, 4.88):
            b.add_box(m_stone, (0.38, 0.38, 0.95), loc=(sx, sy, 2.70))
            b.add_box(m_gold, (0.28, 0.28, 0.22), loc=(sx, sy, 3.26))

    # --- 2. Recessed Warm Amber Uplighted Inner Core + Geometric Diamond Lattice Screens (Z = 2.25..7.0m) ---
    core_w, core_d, core_h = 10.6, 6.8, 4.75
    core_z0 = 2.25
    b.add_box(m_amber_glow, (core_w, core_d, core_h), loc=(0.0, 0.0, core_z0 + core_h * 0.5))

    # Crisp geometric diamond lattice screens just outside the glowing core
    lat_w, lat_d = core_w + 0.26, core_d + 0.26
    # Front & Back diamond lattices (X along -lat_w/2..+lat_w/2)
    for sy in (-1, 1):
        ly = sy * (lat_d * 0.5)
        n_diag = 10
        for i in range(n_diag + 1):
            x0 = -lat_w * 0.5 + lat_w * (i / n_diag)
            # Up-right diagonal
            if i < n_diag:
                x1 = -lat_w * 0.5 + lat_w * ((i + 1) / n_diag)
                for row in range(3):
                    z0 = core_z0 + row * (core_h / 3.0)
                    z1 = core_z0 + (row + 1) * (core_h / 3.0)
                    b.add_strut(m_lattice, (x0, ly, z0), (x1, ly, z1), 0.045, 0.045, segs=4)
                    b.add_strut(m_lattice, (x1, ly, z0), (x0, ly, z1), 0.045, 0.045, segs=4)
    # Left & Right diamond lattices
    for sx in (-1, 1):
        lx = sx * (lat_w * 0.5)
        n_diag = 6
        for i in range(n_diag):
            y0 = -lat_d * 0.5 + lat_d * (i / n_diag)
            y1 = -lat_d * 0.5 + lat_d * ((i + 1) / n_diag)
            for row in range(3):
                z0 = core_z0 + row * (core_h / 3.0)
                z1 = core_z0 + (row + 1) * (core_h / 3.0)
                b.add_strut(m_lattice, (lx, y0, z0), (lx, y1, z1), 0.045, 0.045, segs=4)
                b.add_strut(m_lattice, (lx, y1, z0), (lx, y0, z1), 0.045, 0.045, segs=4)

    # --- 3. Perimeter Colonnade of Pointed/Arched Golden-Ivory Ribs (Z = 2.25..7.10m) ---
    col_w, col_d = 11.8, 8.0
    n_bays_x = 6
    n_bays_y = 4
    bay_w_x = col_w / n_bays_x
    bay_w_y = col_d / n_bays_y

    # Front & Back arched colonnade walls
    for sy in (-1, 1):
        wy = sy * (col_d * 0.5)
        for i in range(n_bays_x):
            bx = -col_w * 0.5 + (i + 0.5) * bay_w_x
            b.add_arch_wall(
                m_ivory_gold,
                span_w=bay_w_x,
                thickness=0.34,
                height=4.85,
                arch_w=bay_w_x * 0.72,
                arch_h=4.15,
                pointed=0.34,
                loc=(bx, wy, core_z0),
                n_arc=10,
            )
            b.add_arch_molding(
                m_gold_bright,
                arch_w=bay_w_x * 0.72,
                arch_h=4.15,
                ring_w=0.10,
                depth=0.40,
                pointed=0.34,
                loc=(bx, wy, core_z0),
                n_arc=10,
            )
        # Vertical golden ribs between bays
        for i in range(n_bays_x + 1):
            rx = -col_w * 0.5 + i * bay_w_x
            b.add_box(m_gold, (0.28, 0.46, 4.95), loc=(rx, wy, core_z0 + 2.475))
            b.add_box(m_bronze, (0.36, 0.52, 0.24), loc=(rx, wy, core_z0 + 0.12))

    # Left & Right arched colonnade walls
    for sx in (-1, 1):
        wx = sx * (col_w * 0.5)
        for i in range(n_bays_y):
            by = -col_d * 0.5 + (i + 0.5) * bay_w_y
            b.add_arch_wall(
                m_ivory_gold,
                span_w=bay_w_y,
                thickness=0.34,
                height=4.85,
                arch_w=bay_w_y * 0.72,
                arch_h=4.15,
                pointed=0.34,
                loc=(wx, by, core_z0),
                rot=(0.0, 0.0, math.pi * 0.5),
                n_arc=10,
            )
            b.add_arch_molding(
                m_gold_bright,
                arch_w=bay_w_y * 0.72,
                arch_h=4.15,
                ring_w=0.10,
                depth=0.40,
                pointed=0.34,
                loc=(wx, by, core_z0),
                rot=(0.0, 0.0, math.pi * 0.5),
                n_arc=10,
            )
        for i in range(n_bays_y + 1):
            ry = -col_d * 0.5 + i * bay_w_y
            b.add_box(m_gold, (0.46, 0.28, 4.95), loc=(wx, ry, core_z0 + 2.475))

    # Entablature cornice under lower roof
    b.add_box(m_crimson, (12.2, 8.4, 0.36), loc=(0.0, 0.0, 7.18))
    b.add_box(m_gold_bright, (12.6, 8.8, 0.18), loc=(0.0, 0.0, 7.42))

    # --- 4. Sweeping Corrugated/Fluted Multi-Tier Golden Roof ---
    def add_fluted_imperial_roof(z_base, base_w, base_d, roof_h, overhang, corner_lift, n_flutes_x, n_flutes_y):
        bm_shell = b.get_bm(m_bronze, False)
        bm_flute = b.get_bm(m_gold, False)
        bm_ridge = b.get_bm(m_gold_bright, False)

        full_w = base_w + overhang * 2.0
        full_d = base_d + overhang * 2.0
        hw = full_w * 0.5
        hd = full_d * 0.5
        ridge_hw = base_w * 0.24
        nx, ny = 16, 12

        def pt(u, v):
            x = u * hw
            y = v * hd
            dx = max(0.0, abs(x) - ridge_hw)
            tx = dx / max(0.001, hw - ridge_hw)
            ty = abs(y) / max(0.001, hd)
            t = max(tx, ty)
            z = z_base + roof_h * ((1.0 - t) ** 1.55)
            cf = (abs(u) ** 3.0) * (abs(v) ** 3.0)
            z += corner_lift * cf
            x *= (1.0 + 0.07 * cf)
            y *= (1.0 + 0.07 * cf)
            return Vector((x, y, z))

        top_g, bot_g = [], []
        for iy in range(ny + 1):
            v = -1.0 + 2.0 * iy / ny
            tr, br = [], []
            for ix in range(nx + 1):
                u = -1.0 + 2.0 * ix / nx
                p = pt(u, v)
                tr.append(bm_shell.verts.new(p))
                br.append(bm_shell.verts.new(p - Vector((0, 0, 0.16))))
            top_g.append(tr)
            bot_g.append(br)

        for iy in range(ny):
            for ix in range(nx):
                bm_shell.faces.new([top_g[iy][ix], top_g[iy][ix + 1], top_g[iy + 1][ix + 1], top_g[iy + 1][ix]])
                bm_shell.faces.new([bot_g[iy + 1][ix], bot_g[iy + 1][ix + 1], bot_g[iy][ix + 1], bot_g[iy][ix]])
        for ix in range(nx):
            bm_shell.faces.new([bot_g[0][ix], bot_g[0][ix + 1], top_g[0][ix + 1], top_g[0][ix]])
            bm_shell.faces.new([top_g[ny][ix], top_g[ny][ix + 1], bot_g[ny][ix + 1], bot_g[ny][ix]])
        for iy in range(ny):
            bm_shell.faces.new([top_g[iy][0], top_g[iy + 1][0], bot_g[iy + 1][0], bot_g[iy][0]])
            bm_shell.faces.new([bot_g[iy][nx], bot_g[iy + 1][nx], top_g[iy + 1][nx], top_g[iy][nx]])

        # Crisp raised parallel golden flutes running down front & back slopes!
        for side_y in (-1, 1):
            for fi in range(n_flutes_x):
                u = -0.94 + 1.88 * (fi / max(1, n_flutes_x - 1))
                # Determine top v where this u meets the hip diagonal
                x_eave = abs(u * hw)
                v_start = 0.0 if x_eave <= ridge_hw else min(0.92, (x_eave - ridge_hw) / max(0.001, hw - ridge_hw))
                p_prev = None
                for step in range(6):
                    vv = side_y * (v_start + (1.0 - v_start) * (step / 5.0))
                    p_cur = pt(u, vv) + Vector((0, 0, 0.08))
                    if p_prev is not None:
                        b.add_strut(m_gold, p_prev, p_cur, 0.065, 0.09, segs=4)
                    p_prev = p_cur

        # Crisp raised flutes running down left & right hip slopes!
        for side_x in (-1, 1):
            for fi in range(n_flutes_y):
                v = -0.88 + 1.76 * (fi / max(1, n_flutes_y - 1))
                u_start = max(ridge_hw / hw, abs(v) * (1.0 - ridge_hw / hw) + ridge_hw / hw)
                p_prev = None
                for step in range(5):
                    uu = side_x * (u_start + (1.0 - u_start) * (step / 4.0))
                    p_cur = pt(uu, v) + Vector((0, 0, 0.08))
                    if p_prev is not None:
                        b.add_strut(m_gold, p_prev, p_cur, 0.065, 0.09, segs=4)
                    p_prev = p_cur

        # 4 Prominent diagonal hip ridges + upturned 'đầu đao' corner finials
        for sx in (-1, 1):
            for sy in (-1, 1):
                p_prev = None
                for step in range(7):
                    t = step / 6.0
                    u = sx * (ridge_hw / hw + (1.0 - ridge_hw / hw) * t)
                    v = sy * t
                    p_cur = pt(u, v) + Vector((0, 0, 0.13))
                    if p_prev is not None:
                        b.add_strut(m_gold_bright, p_prev, p_cur, 0.11, 0.13, segs=4)
                    p_prev = p_cur
                # Upturned corner spire finial
                p_tip = pt(sx * 1.0, sy * 1.0)
                b.add_prism_box(
                    m_gold_bright, (0.24, 0.24), (0.04, 0.04), 0.72,
                    loc=(p_tip.x, p_tip.y, p_tip.z + 0.34),
                    rot=(-sy * 0.22, sx * 0.22, 0.0),
                )

        # Central main ridge beam
        b.add_box(m_gold_bright, (ridge_hw * 2.05, 0.32, 0.32), loc=(0.0, 0.0, z_base + roof_h + 0.14))

    # Tier 1 Broad Corrugated Golden Roof (Z = 7.35..9.55m)
    add_fluted_imperial_roof(7.35, 11.8, 8.0, 2.15, overhang=1.75, corner_lift=0.72, n_flutes_x=24, n_flutes_y=12)

    # Upper Clerestory Glowing Lantern Band (Z = 9.25..10.35m)
    b.add_box(m_amber_glow, (8.2, 5.2, 1.05), loc=(0.0, 0.0, 9.78))
    for i in range(9):
        rx = -4.2 + i * 1.05
        for sy in (-1, 1):
            b.add_box(m_gold, (0.18, 0.22, 1.12), loc=(rx, sy * 2.68, 9.80))
    for i in range(5):
        ry = -2.4 + i * 1.20
        for sx in (-1, 1):
            b.add_box(m_gold, (0.22, 0.18, 1.12), loc=(sx * 4.22, ry, 9.80))

    # Tier 2 Upper Corrugated Golden Roof (Z = 10.25..12.25m)
    add_fluted_imperial_roof(10.25, 8.4, 5.4, 1.95, overhang=1.35, corner_lift=0.62, n_flutes_x=18, n_flutes_y=10)

    # Central Gilded Lotus Spire (Z = 12.25..13.50m)
    b.add_cylinder(m_gold, 0.55, 0.38, 0.28, segs=8, loc=(0.0, 0.0, 12.42))
    b.add_cylinder(m_gold_bright, 0.34, 0.16, 0.42, segs=8, loc=(0.0, 0.0, 12.76))
    b.add_cylinder(m_gold_bright, 0.18, 0.02, 0.56, segs=8, loc=(0.0, 0.0, 13.22))

    b.build_objects()
    return finalize_and_export("imperial-citadel.glb", center_xy=True, ground_z=True)


# ---------------------------------------------------------------------------
# 4. Monumental 24-Fold Zigzag Pleated Golden Paper Fan Backdrop (pleated-fan-stage.glb)
#    Width 36.0m (X), height 20.0m (glTF Y / Blender Z), base at Y=0, facing +Z (Blender -Y).
# ---------------------------------------------------------------------------

def build_pleated_fan_stage():
    clear_scene()
    b = MaterialMeshBuilder("PF")

    # Alternating bright sunlit gold & warm ochre shadow paper for unmistakable 24-fold accordion contrast!
    m_gold_lit = make_mat("PF_Gold_Bright", "#F2C15A", roughness=0.38, metallic=0.35)
    m_gold_mid = make_mat("PF_Gold_Shadow", "#C6892B", roughness=0.44, metallic=0.30)
    m_gold_rim = make_mat("PF_Gold_Rim", "#F7D36E", roughness=0.24, metallic=0.82)
    m_bamboo = make_mat("PF_Dark_Bamboo", "#3B2014", roughness=0.48, metallic=0.08)
    m_lacquer = make_mat("PF_Lacquer_Hub", "#5A2418", roughness=0.34, metallic=0.12)
    m_brass = make_mat("PF_Brass_Rivet", "#E5B44A", roughness=0.26, metallic=0.85)

    n_folds = 24  # 24 crisp full accordion folds = 48 alternating planar facets!
    n_verts = n_folds * 2 + 1  # 49 radial crease lines
    arc_span = math.radians(174.0)  # Nearly full semicircle
    ang_start = -arc_span * 0.5
    r_in = 3.10
    r_out = 18.00
    hub_z = 1.65  # Pivot center height so outer guard sticks rest cleanly at Z >= 0 and peak reaches ~20.0m
    pleat_depth = 0.92  # ±0.92m -> 1.84m crisp 3D zigzag relief!
    shell_thick = 0.14

    def crease_pt(idx, radius, y_extra=0.0):
        u = idx / (n_verts - 1)
        theta = ang_start + u * arc_span  # 0 is straight up (+Z), -pi/2 is -X, +pi/2 is +X
        x = radius * math.sin(theta)
        z = hub_z + radius * math.cos(theta)
        # Alternate front ridge (-Y, facing glTF +Z) and back valley (+Y)
        is_ridge = (idx % 2 == 0)
        # Taper pleat depth slightly toward hub for realistic origami geometry
        depth_scale = 0.38 + 0.62 * ((radius - r_in) / max(0.001, r_out - r_in))
        y = (-pleat_depth if is_ridge else pleat_depth) * depth_scale + y_extra
        return Vector((x, y, z))

    # Build 48 crisp planar facets (alternating m_gold_lit and m_gold_mid, flat shaded!)
    # Each facet is a solid thin quad slab so it's watertight and crisp from front & back
    for i in range(n_verts - 1):
        # Even slope faces left-front, odd slope faces right-front -> alternating light/ochre bands
        mat_facet = m_gold_lit if (i % 2 == 0) else m_gold_mid
        bm = b.get_bm(mat_facet, smooth=False)

        p0_in = crease_pt(i, r_in)
        p1_in = crease_pt(i + 1, r_in)
        p0_out = crease_pt(i, r_out)
        p1_out = crease_pt(i + 1, r_out)

        off = Vector((0.0, shell_thick, 0.0))
        v0 = bm.verts.new(p0_in)
        v1 = bm.verts.new(p1_in)
        v2 = bm.verts.new(p1_out)
        v3 = bm.verts.new(p0_out)

        w0 = bm.verts.new(p0_in + off)
        w1 = bm.verts.new(p1_in + off)
        w2 = bm.verts.new(p1_out + off)
        w3 = bm.verts.new(p0_out + off)

        # Front face (facing -Y -> glTF +Z), back face, outer/inner rim caps
        bm.faces.new([v0, v3, v2, v1])
        bm.faces.new([w0, w1, w2, w3])
        bm.faces.new([v3, w3, w2, v2])
        bm.faces.new([v0, v1, w1, w0])

        # Thin golden rim trim along the outer zigzag edge
        b.add_strut(m_gold_rim, p0_out + Vector((0, 0.04, 0)), p1_out + Vector((0, 0.04, 0)), 0.11, 0.14, segs=4)

    # Radial dark-bamboo ribs fanning from hub up through every valley & ridge inner third
    for i in range(0, n_verts, 2):
        p_hub = crease_pt(i, 1.35, y_extra=0.06)
        p_mid = crease_pt(i, r_in + 4.4, y_extra=0.06)
        b.add_strut(m_bamboo, p_hub, p_mid, 0.075, 0.06, segs=4)

    # Heavy outer dark-lacquer bamboo guard sticks framing left & right edges
    for edge_idx in (0, n_verts - 1):
        p_a = crease_pt(edge_idx, 0.6, y_extra=0.05)
        p_b = crease_pt(edge_idx, r_out + 0.25, y_extra=0.05)
        b.add_strut(m_bamboo, p_a, p_b, 0.24, 0.18, segs=4)
        # Golden end-cap on each guard stick
        b.add_strut(m_brass, crease_pt(edge_idx, r_out - 0.5, 0.05), p_b, 0.27, 0.21, segs=4)

    # Carved dark-lacquer semicircular bamboo hub pedestal grounded cleanly at Z=0
    # Stepped rectangular plinth base under hub (Z = 0..1.65m)
    b.add_box(m_bamboo, (7.6, 2.2, 0.48), loc=(0.0, 0.05, 0.24))
    b.add_box(m_lacquer, (6.4, 1.85, 0.56), loc=(0.0, 0.05, 0.76))
    b.add_box(m_gold_rim, (6.6, 1.95, 0.12), loc=(0.0, 0.05, 1.08))

    # Semicircular hub medallion facing -Y (rotated around X by 90 deg)
    b.add_cylinder(m_lacquer, 3.25, 3.25, 1.20, segs=24, loc=(0.0, 0.05, hub_z), rot=(math.pi * 0.5, 0.0, 0.0))
    b.add_cylinder(m_gold_rim, 2.72, 2.72, 1.32, segs=24, loc=(0.0, 0.05, hub_z), rot=(math.pi * 0.5, 0.0, 0.0))
    b.add_cylinder(m_bamboo, 2.20, 2.20, 1.40, segs=20, loc=(0.0, 0.05, hub_z), rot=(math.pi * 0.5, 0.0, 0.0))
    # Central brass pivot rivet
    b.add_cylinder(m_brass, 0.72, 0.56, 1.62, segs=12, loc=(0.0, 0.05, hub_z), rot=(math.pi * 0.5, 0.0, 0.0))

    b.build_objects()
    return finalize_and_export("pleated-fan-stage.glb", center_xy=True, ground_z=True)


# ---------------------------------------------------------------------------
# 5. Layered-Scale Rồng Lạc Việt (dragon-layered.glb)
#    Length 12.0m along glTF Z (Blender Y), facing +Z (head at -Y, tail at +Y), centered pivot.
# ---------------------------------------------------------------------------

def build_dragon_layered():
    clear_scene()
    b = MaterialMeshBuilder("DR")

    m_crimson = make_mat("DR_Imperial_Crimson", "#C42E22", roughness=0.42, metallic=0.15)
    m_crimson_dark = make_mat("DR_Crimson_Deep", "#8C1D16", roughness=0.46, metallic=0.18)
    m_gold = make_mat("DR_Scale_Gold", "#EBB948", roughness=0.26, metallic=0.78)
    m_gold_bright = make_mat("DR_Bright_Gold", "#FAD876", roughness=0.20, metallic=0.86)
    m_belly = make_mat("DR_Belly_Plates", "#E8C36B", roughness=0.36, metallic=0.45)
    m_ivory = make_mat("DR_Ivory_Fang", "#F6EFE2", roughness=0.35)
    m_eye = make_mat("DR_Amber_Eye", "#FFD25A", roughness=0.18, emission_hex="#FFC436", emission_strength=3.0)
    m_pearl = make_mat("DR_Ngoc_Chau", "#FFE799", roughness=0.15, emission_hex="#FFC947", emission_strength=3.2)

    # Sinuous S-curved spine from head (-Y = -4.6) to tail (+Y = +5.6)
    n_seg = 44
    spine_pts = []
    spine_rads = []
    for i in range(n_seg + 1):
        t = i / n_seg  # 0 = neck/head, 1 = tail tip
        y = -4.5 + t * 10.0
        x = 0.95 * math.sin(t * math.pi * 2.2) * (0.25 + 0.75 * math.sin(t * math.pi))
        z = 0.85 * math.cos(t * math.pi * 2.0) * (1.0 - 0.35 * t)
        # Muscular tapered body radius (thickest at chest, sleek tail)
        if t < 0.12:
            r = 0.34 + 0.14 * (t / 0.12)
        elif t < 0.75:
            r = 0.48 * (1.0 - 0.35 * ((t - 0.12) / 0.63))
        else:
            r = 0.31 * (1.0 - 0.82 * ((t - 0.75) / 0.25))
        spine_pts.append(Vector((x, y, z)))
        spine_rads.append(max(0.06, r))

    def frame_at(idx):
        p = spine_pts[idx]
        if idx == 0:
            tan = (spine_pts[1] - spine_pts[0]).normalized()
        elif idx == len(spine_pts) - 1:
            tan = (spine_pts[-1] - spine_pts[-2]).normalized()
        else:
            tan = (spine_pts[idx + 1] - spine_pts[idx - 1]).normalized()
        up_ref = Vector((0, 0, 1))
        right = tan.cross(up_ref).normalized()
        up = right.cross(tan).normalized()
        return p, tan, right, up

    # 1. Crisp faceted octagonal tapered body core (flat-shaded sculpted armor segments)
    bm_body = b.get_bm(m_crimson, smooth=False)
    n_sides = 8
    rings = []
    for i in range(n_seg + 1):
        p, tan, right, up = frame_at(i)
        r = spine_rads[i]
        ring = []
        for s in range(n_sides):
            ang = 2.0 * math.pi * (s / n_sides) + math.pi / n_sides
            pt = p + right * (math.cos(ang) * r * 0.92) + up * (math.sin(ang) * r * 1.05)
            ring.append(bm_body.verts.new(pt))
        rings.append(ring)

    for i in range(n_seg):
        for s in range(n_sides):
            sn = (s + 1) % n_sides
            bm_body.faces.new([rings[i][s], rings[i][sn], rings[i + 1][sn], rings[i + 1][s]])
    bm_body.faces.new(list(reversed(rings[0])))
    bm_body.faces.new(rings[-1])

    # 2. Individual Overlapping Diamond Dorsal Scale Plates + Belly Armor Plates + Lateral Scales!
    def add_diamond_plate(mat, center, fwd, right, up, length, width, thick):
        bm = b.get_bm(mat, False)
        pts = [
            center + fwd * (length * 0.55) + up * (thick * 0.2),
            center + right * (width * 0.5),
            center - fwd * (length * 0.45) + up * (thick * 0.65),
            center - right * (width * 0.5),
            center + up * (thick * 1.0),
            center - up * (thick * 0.45),
        ]
        vs = [bm.verts.new(pt) for pt in pts]
        # Top pyramid
        bm.faces.new([vs[0], vs[1], vs[4]])
        bm.faces.new([vs[1], vs[2], vs[4]])
        bm.faces.new([vs[2], vs[3], vs[4]])
        bm.faces.new([vs[3], vs[0], vs[4]])
        # Bottom pyramid
        bm.faces.new([vs[1], vs[0], vs[5]])
        bm.faces.new([vs[2], vs[1], vs[5]])
        bm.faces.new([vs[3], vs[2], vs[5]])
        bm.faces.new([vs[0], vs[3], vs[5]])

    for i in range(1, n_seg):
        p, tan, right, up = frame_at(i)
        r = spine_rads[i]
        # Swept-back overlapping dorsal ridge spine plates (alternating gold & deep crimson)
        dorsal_mat = m_gold_bright if (i % 2 == 0) else m_gold
        d_center = p + up * (r * 1.15)
        add_diamond_plate(dorsal_mat, d_center, -tan, right, up, length=r * 1.55, width=r * 0.42, thick=r * 0.68)

        # Lateral overlapping diamond flank scales on both left & right sides
        if i % 2 == 0 and i < n_seg - 3:
            for side in (-1, 1):
                flank_c = p + right * (side * r * 0.92) + up * (r * 0.15)
                add_diamond_plate(
                    m_crimson_dark if (i % 4 == 0) else m_gold,
                    flank_c, -tan, up * side, right * side,
                    length=r * 1.15, width=r * 0.68, thick=r * 0.22,
                )

        # Segmented golden belly plates along underside
        belly_c = p - up * (r * 0.96)
        add_diamond_plate(m_belly, belly_c, -tan, right, -up, length=r * 0.92, width=r * 1.35, thick=r * 0.24)

    # 3. Sculpted Angular Imperial Dragon Head (at spine_pts[0], facing -Y -> glTF +Z)
    h_pos = spine_pts[0] + Vector((0.0, -0.35, 0.15))
    # Cranium & armored brow
    b.add_prism_box(m_crimson, (0.86, 0.95), (0.68, 0.78), 0.56, loc=h_pos + Vector((0, 0.10, 0.18)))
    # Upper angular snout
    b.add_prism_box(m_crimson_dark, (0.62, 0.96), (0.38, 0.85), 0.36, loc=h_pos + Vector((0, -0.58, 0.08)))
    # Golden nose ridge crest
    b.add_prism_box(m_gold_bright, (0.28, 0.82), (0.14, 0.65), 0.18, loc=h_pos + Vector((0, -0.52, 0.30)))
    # Open lower jaw
    b.add_prism_box(m_crimson, (0.52, 0.84), (0.34, 0.72), 0.20, loc=h_pos + Vector((0, -0.48, -0.26)), rot=(0.24, 0, 0))
    # Sharp ivory fangs
    for sx in (-0.18, 0.18):
        b.add_cylinder(m_ivory, 0.045, 0.008, 0.22, segs=5, loc=h_pos + Vector((sx, -0.86, -0.06)), rot=(math.pi, 0, 0))
        b.add_cylinder(m_ivory, 0.035, 0.008, 0.16, segs=5, loc=h_pos + Vector((sx * 0.85, -0.78, -0.20)))
    # Glowing amber eyes & heavy golden brow plates
    for sx in (-1, 1):
        b.add_box(m_eye, (0.14, 0.20, 0.14), loc=h_pos + Vector((sx * 0.38, -0.18, 0.20)))
        b.add_box(m_gold_bright, (0.18, 0.34, 0.10), loc=h_pos + Vector((sx * 0.40, -0.16, 0.32)), rot=(0.15, sx * -0.25, 0))
        # Swept branching golden deer-antlers (sừng rồng)
        a0 = h_pos + Vector((sx * 0.28, 0.22, 0.42))
        a1 = h_pos + Vector((sx * 0.62, 0.95, 1.05))
        a2 = h_pos + Vector((sx * 0.85, 1.55, 1.25))
        a_br = h_pos + Vector((sx * 0.78, 0.88, 1.48))
        b.add_strut(m_gold_bright, a0, a1, 0.065, 0.045, segs=5)
        b.add_strut(m_gold_bright, a1, a2, 0.045, 0.015, segs=5)
        b.add_strut(m_gold_bright, a1, a_br, 0.040, 0.012, segs=5)
        # Flowing golden whiskers (râu rồng)
        w0 = h_pos + Vector((sx * 0.30, -0.82, 0.02))
        w1 = h_pos + Vector((sx * 0.82, -0.52, -0.12))
        w2 = h_pos + Vector((sx * 1.18, 0.25, 0.10))
        w3 = h_pos + Vector((sx * 1.02, 0.95, 0.28))
        b.add_strut(m_gold, w0, w1, 0.035, 0.028, segs=4)
        b.add_strut(m_gold, w1, w2, 0.028, 0.020, segs=4)
        b.add_strut(m_gold, w2, w3, 0.020, 0.008, segs=4)

    # Mane collar blades behind head
    for mi in range(7):
        ang = -1.15 + mi * (2.30 / 6.0)
        mc = h_pos + Vector((math.sin(ang) * 0.56, 0.46, math.cos(ang) * 0.48))
        b.add_strut(m_gold, mc, mc + Vector((math.sin(ang) * 0.36, 0.58, math.cos(ang) * 0.32)), 0.08, 0.02, segs=4)

    # 4. 4 Articulated Legs with Sharp Claws + Flame Elbow Tufts
    for idx_leg, is_front in [(10, True), (27, False)]:
        p, tan, right, up = frame_at(idx_leg)
        for sx in (-1, 1):
            sh = p + right * (sx * 0.36) - up * 0.14
            elb = sh + right * (sx * 0.58) + tan * 0.32 - up * 0.36
            wrist = elb + right * (sx * 0.18) - tan * 0.46 - up * 0.44
            b.add_strut(m_crimson, sh, elb, 0.16, 0.12, segs=6)
            b.add_strut(m_crimson_dark, elb, wrist, 0.12, 0.09, segs=6)
            # Golden elbow flame blade
            b.add_strut(m_gold, elb, elb + tan * 0.48 + right * (sx * 0.22), 0.08, 0.015, segs=4)
            # 4 splayed razor-sharp golden claws
            for ci in (-1.5, -0.5, 0.5, 1.5):
                claw_tip = wrist - tan * 0.38 + right * (sx * 0.16 + ci * 0.12) - up * 0.18
                b.add_strut(m_gold_bright, wrist, claw_tip, 0.042, 0.008, segs=4)

    # 5. Layered Golden Cloud Scrolls flanking shoulders & mid-body + Fanned Tail Fin
    for c_idx in (8, 22, 34):
        p, tan, right, up = frame_at(c_idx)
        for sx in (-1, 1):
            c_base = p + right * (sx * 0.88) + up * 0.18
            for layer, sc in enumerate((1.0, 0.72)):
                off = Vector((sx * layer * 0.18, layer * 0.22, layer * 0.14))
                b.add_prism_box(
                    m_gold_bright if layer == 0 else m_gold,
                    (0.46 * sc, 0.92 * sc), (0.28 * sc, 0.62 * sc), 0.12,
                    loc=c_base + off, rot=(0.15, sx * 0.32, sx * -0.25),
                )

    # Fanned golden tail plume blades at tail tip
    t_pos, t_tan, t_right, t_up = frame_at(n_seg)
    for fi in range(5):
        fan_ang = -0.65 + fi * (1.30 / 4.0)
        tip = t_pos + t_tan * (1.15 - abs(fan_ang) * 0.35) + t_right * (math.sin(fan_ang) * 0.65) + t_up * (0.25 - abs(fan_ang) * 0.15)
        b.add_strut(m_gold_bright if fi % 2 == 0 else m_crimson, t_pos, tip, 0.10, 0.018, segs=4)

    # 6. Glowing Golden Ngọc Châu Orb floating cleanly in front of the snout (-Y)
    orb_pos = h_pos + Vector((0.0, -1.62, 0.06))
    bm_orb = b.get_bm(m_pearl, smooth=False)
    bmesh.ops.create_icosphere(bm_orb, subdivisions=2, radius=0.34, matrix=Matrix.Translation(orb_pos))
    # Crisp faceted golden aura ring around Ngọc Châu
    n_ring = 16
    r_ring = 0.52
    for i in range(n_ring):
        a0 = 2.0 * math.pi * (i / n_ring)
        a1 = 2.0 * math.pi * ((i + 1) / n_ring)
        p0 = orb_pos + Vector((r_ring * math.cos(a0), 0.0, r_ring * math.sin(a0)))
        p1 = orb_pos + Vector((r_ring * math.cos(a1), 0.0, r_ring * math.sin(a1)))
        b.add_strut(m_gold_bright, p0, p1, 0.032, 0.032, segs=4)

    b.build_objects()
    return finalize_and_export("dragon-layered.glb", center_xy=True, ground_z=False, center_z=True)


# ---------------------------------------------------------------------------
# 6. Layered-Plumage Chim Lạc / Tiên Hạc (chim-lac-layered.glb)
#    Wingspan 9.5m (X), length 7.0m (glTF Z / Blender Y), facing +Z (head at -Y), centered pivot.
# ---------------------------------------------------------------------------

def build_chim_lac_layered():
    clear_scene()
    b = MaterialMeshBuilder("CL")

    m_ivory = make_mat("CL_Ivory_Pearl", "#F6EFE2", roughness=0.38, metallic=0.12)
    m_sakura_gold = make_mat("CL_Sakura_Gold", "#F2C679", roughness=0.32, metallic=0.45)
    m_bronze_tip = make_mat("CL_Antique_Bronze", "#B67C32", roughness=0.28, metallic=0.72)
    m_gold_beak = make_mat("CL_Imperial_Gold", "#EBB849", roughness=0.22, metallic=0.84)
    m_crimson_accent = make_mat("CL_Crimson_Crest", "#C93428", roughness=0.42)
    m_eye = make_mat("CL_Amber_Eye", "#FFD25A", roughness=0.18, emission_hex="#FFC847", emission_strength=2.8)

    # Helper: crisp flat-beveled sculpted feather blade (zero blobby ovals!)
    def add_feather_blade(mat, root, tip, width, thick=0.055, roll=0.0):
        bm = b.get_bm(mat, False)
        v_root = Vector(root)
        v_tip = Vector(tip)
        axis = v_tip - v_root
        length = axis.length
        if length < 1e-4:
            return
        fwd = axis.normalized()
        up_ref = Vector((0, 0, 1)) if abs(fwd.z) < 0.92 else Vector((0, 1, 0))
        side = fwd.cross(up_ref).normalized()
        up = side.cross(fwd).normalized()
        if abs(roll) > 1e-4:
            c, s = math.cos(roll), math.sin(roll)
            side, up = side * c + up * s, -side * s + up * c

        # 6-point sculpted diamond-blade silhouette with raised central quill spine
        p_root = v_root
        p_mid_l = v_root + fwd * (length * 0.38) - side * (width * 0.50)
        p_mid_r = v_root + fwd * (length * 0.38) + side * (width * 0.50)
        p_hi_l = v_root + fwd * (length * 0.74) - side * (width * 0.34)
        p_hi_r = v_root + fwd * (length * 0.74) + side * (width * 0.34)
        p_tip = v_tip
        p_spine_top = v_root + fwd * (length * 0.44) + up * (thick * 0.85)
        p_spine_bot = v_root + fwd * (length * 0.44) - up * (thick * 0.55)

        vs = [bm.verts.new(pt) for pt in [p_root, p_mid_l, p_hi_l, p_tip, p_hi_r, p_mid_r, p_spine_top, p_spine_bot]]
        ring_idx = [0, 1, 2, 3, 4, 5]
        for k in range(6):
            kn = (k + 1) % 6
            bm.faces.new([vs[ring_idx[k]], vs[ring_idx[kn]], vs[6]])
            bm.faces.new([vs[ring_idx[kn]], vs[ring_idx[k]], vs[7]])

    # 1. Sleek Faceted Anatomical Torso & Keel Breast (centered near origin, Y in [-0.9..+1.1])
    torso_profile = [
        (-1.10, 0.18, 0.20, 0.14),
        (-0.55, 0.44, 0.38, 0.02),
        (0.05, 0.52, 0.40, -0.02),
        (0.68, 0.38, 0.30, 0.02),
        (1.22, 0.20, 0.16, 0.06),
    ]
    bm_torso = b.get_bm(m_ivory, smooth=False)
    t_rings = []
    n_s = 8
    for (ty, rx, rz, tz) in torso_profile:
        ring = []
        for s in range(n_s):
            ang = 2.0 * math.pi * (s / n_s) + math.pi / n_s
            ring.append(bm_torso.verts.new(Vector((math.cos(ang) * rx, ty, tz + math.sin(ang) * rz))))
        t_rings.append(ring)
    for i in range(len(t_rings) - 1):
        for s in range(n_s):
            sn = (s + 1) % n_s
            bm_torso.faces.new([t_rings[i][s], t_rings[i][sn], t_rings[i + 1][sn], t_rings[i + 1][s]])
    bm_torso.faces.new(list(reversed(t_rings[0])))
    bm_torso.faces.new(t_rings[-1])

    # Golden breast keel shield
    add_feather_blade(m_gold_beak, (0.0, -0.95, -0.18), (0.0, 0.45, -0.34), width=0.52, thick=0.14)

    # 2. Slender Curved Neck extending forward to -Y + Sculpted Chim Lạc Head, Long Beak & Crest
    neck_pts = [
        (0.0, -0.98, 0.14, 0.18),
        (0.0, -1.48, 0.34, 0.14),
        (0.0, -1.96, 0.46, 0.12),
        (0.0, -2.38, 0.50, 0.13),
    ]
    for i in range(len(neck_pts) - 1):
        p0 = neck_pts[i][:3]
        p1 = neck_pts[i + 1][:3]
        b.add_strut(m_ivory, p0, p1, neck_pts[i][3], neck_pts[i + 1][3], segs=6)

    head_c = Vector((0.0, -2.52, 0.52))
    b.add_prism_box(m_ivory, (0.28, 0.44), (0.20, 0.34), 0.26, loc=head_c)
    # Long sharp iconic Chim Lạc golden beak (extends to Y ~ -3.48)
    b.add_prism_box(m_gold_beak, (0.14, 0.96), (0.02, 0.92), 0.11, loc=head_c + Vector((0, -0.58, -0.02)), rot=(0.04, 0, 0))
    # Glowing amber eyes
    for sx in (-1, 1):
        b.add_box(m_eye, (0.06, 0.09, 0.07), loc=head_c + Vector((sx * 0.14, -0.08, 0.04)))
    # Swept 3-blade golden & crimson head crest
    add_feather_blade(m_gold_beak, head_c + Vector((0, 0.06, 0.10)), head_c + Vector((0, 0.95, 0.42)), width=0.16, thick=0.04)
    add_feather_blade(m_crimson_accent, head_c + Vector((0, 0.12, 0.06)), head_c + Vector((0, 0.78, 0.24)), width=0.12, thick=0.035)
    add_feather_blade(m_gold_beak, head_c + Vector((0, 0.16, 0.02)), head_c + Vector((0, 0.65, 0.10)), width=0.10, thick=0.03)

    # Tucked golden talons under belly
    for sx in (-1, 1):
        hip = Vector((sx * 0.18, 0.38, -0.26))
        ankle = Vector((sx * 0.20, 0.88, -0.44))
        b.add_strut(m_gold_beak, hip, ankle, 0.045, 0.032, segs=5)
        for ci in (-0.10, 0.0, 0.10):
            b.add_strut(m_bronze_tip, ankle, ankle + Vector((ci, 0.24, -0.08)), 0.022, 0.008, segs=4)

    # 3. Sweeping Layered Wings (3 Distinct Overlapping Tiers of Flat-Beveled Feather Blades!)
    # Total wingspan = 9.5m (X in [-4.75, +4.75])
    for sx in (-1, 1):
        # Structural sculpted wing leading spar (arm + wrist + hand)
        w0 = Vector((sx * 0.36, -0.35, 0.12))
        w1 = Vector((sx * 1.85, -0.62, 0.56))
        w2 = Vector((sx * 3.35, -0.32, 0.78))
        b.add_strut(m_ivory, w0, w1, 0.14, 0.11, segs=6)
        b.add_strut(m_sakura_gold, w1, w2, 0.10, 0.06, segs=6)

        def wing_spar_pt(u):
            # u in [0, 1] along wing span
            if u < 0.5:
                t = u * 2.0
                return w0.lerp(w1, t)
            else:
                t = (u - 0.5) * 2.0
                return w1.lerp(w2, t)

        # TIER 3 (Bottom/Longest): Primary & Outer Flight Feathers (Antique-Bronze tips -> reaches X = ±4.75!)
        n_prim = 11
        for i in range(n_prim):
            u = 0.24 + 0.76 * (i / (n_prim - 1))
            root = wing_spar_pt(u) + Vector((0, 0.08, -0.06))
            # Outer feathers sweep dramatically outward to reach X = ±4.75m
            out_x = sx * (0.48 + 1.18 * (i / (n_prim - 1)) ** 1.35)
            back_y = 1.75 - 0.85 * (i / (n_prim - 1))
            lift_z = -0.10 + 0.42 * (i / (n_prim - 1)) ** 1.6
            tip = root + Vector((out_x, back_y, lift_z))
            mat_p = m_bronze_tip if i >= 4 else m_sakura_gold
            add_feather_blade(mat_p, root, tip, width=0.34, thick=0.055, roll=sx * -0.14)

        # TIER 2 (Middle): Secondary Remiges (Sakura-Gold overlapping blades)
        n_sec = 10
        for i in range(n_sec):
            u = 0.08 + 0.76 * (i / (n_sec - 1))
            root = wing_spar_pt(u) + Vector((0, 0.02, 0.02))
            out_x = sx * (0.28 + 0.62 * (i / (n_sec - 1)))
            back_y = 1.28 - 0.42 * (i / (n_sec - 1))
            lift_z = -0.02 + 0.22 * (i / (n_sec - 1))
            tip = root + Vector((out_x, back_y, lift_z))
            add_feather_blade(m_sakura_gold, root, tip, width=0.36, thick=0.06, roll=sx * -0.10)

        # TIER 1 (Top Mantle): Upper Coverts (Ivory-Pearl crisp shoulder feathers)
        n_cov = 8
        for i in range(n_cov):
            u = 0.02 + 0.64 * (i / (n_cov - 1))
            root = wing_spar_pt(u) + Vector((0, -0.04, 0.09))
            out_x = sx * (0.20 + 0.35 * (i / (n_cov - 1)))
            back_y = 0.78 - 0.18 * (i / (n_cov - 1))
            lift_z = 0.04 + 0.10 * (i / (n_cov - 1))
            tip = root + Vector((out_x, back_y, lift_z))
            add_feather_blade(m_ivory, root, tip, width=0.34, thick=0.065, roll=sx * -0.06)

    # 4. Crisp Sweeping Ribbon Tail Plumes (extending to Y ~ +3.5m -> total length ~7.0m!)
    tail_root = Vector((0.0, 1.05, 0.06))
    # 3 long central ribbon plumes + 4 shorter flanking feathers
    tail_specs = [
        (0.0, 2.48, 0.18, 0.28, m_ivory),
        (-0.42, 2.32, 0.12, 0.24, m_sakura_gold),
        (0.42, 2.32, 0.12, 0.24, m_sakura_gold),
        (-0.82, 1.72, 0.06, 0.22, m_bronze_tip),
        (0.82, 1.72, 0.06, 0.22, m_bronze_tip),
        (-1.12, 1.22, 0.02, 0.20, m_ivory),
        (1.12, 1.22, 0.02, 0.20, m_ivory),
    ]
    for tx, ty, tz, tw, tmat in tail_specs:
        tip = tail_root + Vector((tx, ty, tz))
        add_feather_blade(tmat, tail_root, tip, width=tw, thick=0.05)
        # Bronze diamond eye-tip accent on the 3 longest tail ribbons
        if ty > 2.0:
            add_feather_blade(m_bronze_tip, tail_root.lerp(tip, 0.72), tip + Vector((0, 0.08, 0.02)), width=tw * 0.75, thick=0.055)

    b.build_objects()
    return finalize_and_export("chim-lac-layered.glb", center_xy=True, ground_z=False, center_z=True)


# ---------------------------------------------------------------------------
# 7. Clean Studio Contact-Sheet Preview Render (2x3 Grid of All 6 GLBs)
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

    scene.render.resolution_x = 1800
    scene.render.resolution_y = 1000
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = PREVIEW_PATH

    world = bpy.data.worlds.new("StudioPreviewWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = hex_to_linear("#232A3E")
        bg.inputs["Strength"].default_value = 0.70

    # Raking warm sunlight key to accentuate roof flutes, diamond lattice & 24-fold fan pleats!
    sun_data = bpy.data.lights.new("WarmKeySun", type='SUN')
    sun_data.energy = 4.2
    sun_data.color = (1.0, 0.90, 0.74)
    sun_obj = bpy.data.objects.new("WarmKeySun", sun_data)
    scene.collection.objects.link(sun_obj)
    sun_obj.rotation_euler = Euler((math.radians(46), math.radians(18), math.radians(-42)), 'XYZ')

    fill_data = bpy.data.lights.new("CoolFill", type='AREA')
    fill_data.energy = 2600.0
    fill_data.size = 32.0
    fill_data.color = (0.68, 0.80, 1.0)
    fill_obj = bpy.data.objects.new("CoolFill", fill_data)
    scene.collection.objects.link(fill_obj)
    fill_obj.location = Vector((-26, -34, 20))
    fill_obj.rotation_euler = Euler((math.radians(62), 0, math.radians(-38)), 'XYZ')

    # Neutral matte studio plinth floor
    bm_floor = bmesh.new()
    bmesh.ops.create_grid(bm_floor, x_segments=1, y_segments=1, size=90.0)
    m_floor = make_mat("Preview_Floor", "#323A4E", roughness=0.82)
    mesh_f = bpy.data.meshes.new("Preview_Floor")
    bm_floor.to_mesh(mesh_f)
    bm_floor.free()
    obj_f = bpy.data.objects.new("Preview_Floor", mesh_f)
    scene.collection.objects.link(obj_f)
    obj_f.data.materials.append(m_floor)
    obj_f.location = Vector((0, 0, -0.05))

    # Arrange all 6 models in a neat 2-row studio showcase (normalized visual scale so every detail reads)
    # (filename, pos, rot_z_deg, scale)
    layout = [
        ("arcade-bay.glb",        (-17.0, -10.0, 0.0),   28.0, 1.15),
        ("shophouse-cluster.glb", (  0.0, -10.5, 0.0),   70.0, 0.62),
        ("imperial-citadel.glb",  ( 17.5, -10.0, 0.0),  -22.0, 0.78),
        ("pleated-fan-stage.glb", (  0.0,  12.5, 0.0),    0.0, 0.68),
        ("dragon-layered.glb",    (-17.0,   7.5, 4.2),   45.0, 1.05),
        ("chim-lac-layered.glb",  ( 17.5,   7.5, 4.4),  -35.0, 1.15),
    ]

    for fname, pos, rot_deg, sc in layout:
        fpath = os.path.join(OUTPUT_DIR, fname)
        before = set(bpy.context.scene.objects)
        bpy.ops.import_scene.gltf(filepath=fpath)
        imported = [o for o in bpy.context.scene.objects if o not in before]
        roots = [o for o in imported if o.parent is None]
        for r in roots:
            r.location = Vector(pos)
            r.rotation_euler = Euler((0.0, 0.0, math.radians(rot_deg)), 'XYZ')
            r.scale = Vector((sc, sc, sc))

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 42.0
    cam_data.clip_end = 500.0
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    cam_pos = Vector((0.0, -44.0, 22.0))
    target = Vector((0.0, 0.0, 4.5))
    cam_obj.location = cam_pos
    cam_obj.rotation_euler = (target - cam_pos).to_track_quat('-Z', 'Y').to_euler()

    bpy.ops.render.render(write_still=True)
    print(f"[PREVIEW] Rendered studio contact sheet -> {PREVIEW_PATH}")


def main():
    results = []
    results.append(build_arcade_bay())
    results.append(build_shophouse_cluster())
    results.append(build_imperial_citadel())
    results.append(build_pleated_fan_stage())
    results.append(build_dragon_layered())
    results.append(build_chim_lac_layered())
    render_contact_sheet()

    print("\n=== SETPIECE EXPORT SUMMARY ===")
    for r in results:
        print(
            f"  {r['file']:24s} | {r['size_kb']:6.1f} KB | tris={r['tris']:6d} "
            f"| glTF W={r['width']:5.2f}m H={r['height']:5.2f}m D={r['depth']:5.2f}m"
        )


if __name__ == "__main__":
    main()
