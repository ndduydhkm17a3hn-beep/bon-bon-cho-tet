"""
Blender 5.3 Vietnamese Landmark Artist for "Bon Bon Chở Tết".
Sculpts and exports 5 iconic, instantly recognizable Vietnamese landmarks as .glb:
  1. public/models/chua-mot-cot.glb  — Chùa Một Cột (Hà Nội)         ~9m x 9m, H ~7.5m
  2. public/models/thap-rua.glb      — Tháp Rùa Hồ Gươm (Hà Nội)     ~10m x 10m, H ~8.5m
  3. public/models/cau-rong.glb      — Cầu Rồng (Đà Nẵng)            ~6m W x 26m L(Z), H ~8.5m
  4. public/models/cho-ben-thanh.glb — Chợ Bến Thành (Sài Gòn)       ~16m W x 10m D, H ~10.5m
  5. public/models/den-hung.glb      — Cổng Đền Hùng (Phú Thọ)       ~13m W x 8m D, H ~10.5m

Coordinate convention (Blender Z-up -> glTF Y-up with export_yup=True):
  Blender +X -> glTF +X
  Blender +Z -> glTF +Y (Up, base strictly at Y = 0)
  Blender -Y -> glTF +Z (Front facing direction!)

Run via:
  & "C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe" -b --python "d:\\Tết Âm\\scripts\\blender\\build_vietnam_icons.py"
"""

import bpy
import bmesh
import math
import os
from mathutils import Vector, Matrix, Euler

OUTPUT_DIR = r"d:\Tết Âm\public\models"
PREVIEW_PATH = r"C:\Users\PC\.gemini\antigravity\brain\d607535b-a78b-46c7-a3f7-b3753790084d\scratch\preview-vietnam-icons.png"
FALLBACK_PREVIEW_PATH = r"C:\Users\PC\.gemini\antigravity\brain\c705f11d-41e8-46cf-ab6d-02aea0fed949\scratch\preview-vietnam-icons.png"

os.makedirs(OUTPUT_DIR, exist_ok=True)
try:
    os.makedirs(os.path.dirname(PREVIEW_PATH), exist_ok=True)
except PermissionError:
    PREVIEW_PATH = FALLBACK_PREVIEW_PATH
    os.makedirs(os.path.dirname(PREVIEW_PATH), exist_ok=True)


# ---------------------------------------------------------------------------
# Core Utilities & MaterialMeshBuilder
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


def make_mat(name, color_hex, roughness=0.5, metallic=0.0, emission_hex=None, emission_strength=0.0):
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
            bsdf.inputs["Specular IOR Level"].default_value = 0.45
        if emission_hex and emission_strength > 0.0:
            if "Emission Color" in bsdf.inputs:
                bsdf.inputs["Emission Color"].default_value = hex_to_linear(emission_hex)
            if "Emission Strength" in bsdf.inputs:
                bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


class MeshBuilder:
    """Accumulates bmesh geometry grouped by (material, smooth) for compact GLBs."""

    def __init__(self, prefix):
        self.prefix = prefix
        self.buckets = {}

    def get_bm(self, mat, smooth=False):
        key = (mat.name, smooth)
        if key not in self.buckets:
            self.buckets[key] = (mat, bmesh.new(), smooth)
        return self.buckets[key][1]

    def add_box(self, mat, size, loc=(0, 0, 0), rot=(0, 0, 0), smooth=False):
        bm = self.get_bm(mat, smooth)
        m = (
            Matrix.Translation(Vector(loc))
            @ Euler(rot, 'XYZ').to_matrix().to_4x4()
            @ Matrix.Diagonal((size[0], size[1], size[2], 1.0))
        )
        bmesh.ops.create_cube(bm, size=1.0, matrix=m)

    def add_cyl(self, mat, r1, r2, depth, segs=16, loc=(0, 0, 0), rot=(0, 0, 0), cap=True, smooth=True):
        bm = self.get_bm(mat, smooth)
        m = Matrix.Translation(Vector(loc)) @ Euler(rot, 'XYZ').to_matrix().to_4x4()
        bmesh.ops.create_cone(
            bm, cap_ends=cap, cap_tris=False, segments=segs,
            radius1=r1, radius2=r2, depth=depth, matrix=m
        )

    def add_sphere(self, mat, radius, u_segs=14, v_segs=10, loc=(0, 0, 0), scale=(1, 1, 1), smooth=True):
        bm = self.get_bm(mat, smooth)
        m = Matrix.Translation(Vector(loc)) @ Matrix.Diagonal((scale[0], scale[1], scale[2], 1.0))
        bmesh.ops.create_uvsphere(bm, u_segments=u_segs, v_segments=v_segs, radius=radius, matrix=m)

    def add_beam(self, mat, p0, p1, radius, segs=8, smooth=True):
        """Adds a cylinder beam connecting 3D points p0 and p1."""
        v0 = Vector(p0)
        v1 = Vector(p1)
        diff = v1 - v0
        length = diff.length
        if length < 1e-4:
            return
        mid = (v0 + v1) * 0.5
        q = Vector((0, 0, 1)).rotation_difference(diff.normalized())
        bm = self.get_bm(mat, smooth)
        m = Matrix.Translation(mid) @ q.to_matrix().to_4x4()
        bmesh.ops.create_cone(
            bm, cap_ends=True, cap_tris=False, segments=segs,
            radius1=radius, radius2=radius, depth=length, matrix=m
        )

    def add_box_beam(self, mat, p0, p1, width, height, smooth=False):
        """Adds a rectangular timber/steel beam from p0 to p1."""
        v0 = Vector(p0)
        v1 = Vector(p1)
        diff = v1 - v0
        length = diff.length
        if length < 1e-4:
            return
        mid = (v0 + v1) * 0.5
        q = Vector((0, 0, 1)).rotation_difference(diff.normalized())
        bm = self.get_bm(mat, smooth)
        m = Matrix.Translation(mid) @ q.to_matrix().to_4x4() @ Matrix.Diagonal((width, height, length, 1.0))
        bmesh.ops.create_cube(bm, size=1.0, matrix=m)

    def add_tube_along_points(self, mat, points, radii, segs=10, cap=True, smooth=True):
        """Sweeps a circular cross-section along a polyline of 3D Vector points."""
        if len(points) < 2:
            return
        bm = self.get_bm(mat, smooth)
        rings = []
        n_pts = len(points)
        for i, pt in enumerate(points):
            p = Vector(pt)
            if i == 0:
                tangent = (Vector(points[1]) - p).normalized()
            elif i == n_pts - 1:
                tangent = (p - Vector(points[i - 1])).normalized()
            else:
                tangent = (Vector(points[i + 1]) - Vector(points[i - 1])).normalized()
            if tangent.length < 1e-5:
                tangent = Vector((0, 1, 0))

            ref = Vector((0, 0, 1)) if abs(tangent.z) < 0.92 else Vector((1, 0, 0))
            side = tangent.cross(ref).normalized()
            up = side.cross(tangent).normalized()

            r = radii[i] if isinstance(radii, (list, tuple)) else radii
            ring = []
            for s in range(segs):
                ang = 2.0 * math.pi * s / segs
                offset = side * (r * math.cos(ang)) + up * (r * math.sin(ang))
                ring.append(bm.verts.new(p + offset))
            rings.append(ring)

        for i in range(n_pts - 1):
            r0 = rings[i]
            r1 = rings[i + 1]
            for s in range(segs):
                sn = (s + 1) % segs
                try:
                    bm.faces.new([r0[s], r0[sn], r1[sn], r1[s]])
                except ValueError:
                    pass

        if cap:
            try:
                bm.faces.new(list(reversed(rings[0])))
                bm.faces.new(rings[-1])
            except ValueError:
                pass

    def add_ring_wall(self, mat, r_in, r_out, z0, z1, segs=32, scale_x=1.0, scale_y=1.0, smooth=False):
        """Adds an elliptical or circular hollow ring wall (e.g., pond wall or islet rim)."""
        bm = self.get_bm(mat, smooth)
        in_bot, in_top, out_bot, out_top = [], [], [], []
        for s in range(segs):
            a = 2.0 * math.pi * s / segs
            ca, sa = math.cos(a), math.sin(a)
            in_bot.append(bm.verts.new((r_in * ca * scale_x, r_in * sa * scale_y, z0)))
            in_top.append(bm.verts.new((r_in * ca * scale_x, r_in * sa * scale_y, z1)))
            out_bot.append(bm.verts.new((r_out * ca * scale_x, r_out * sa * scale_y, z0)))
            out_top.append(bm.verts.new((r_out * ca * scale_x, r_out * sa * scale_y, z1)))
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new([out_bot[s], out_bot[sn], out_top[sn], out_top[s]])
            bm.faces.new([in_bot[sn], in_bot[s], in_top[s], in_top[sn]])
            bm.faces.new([in_top[s], out_top[s], out_top[sn], in_top[sn]])
            bm.faces.new([out_bot[s], in_bot[s], in_bot[sn], out_bot[sn]])

    def add_vietnamese_curved_roof(
        self, mat_tile, mat_ridge, mat_gold,
        cx, cy, z_base, w_bot, d_bot, w_top, d_top, height,
        upturn=0.42, sag=0.22, n_u=8, n_v=5, add_finial=True
    ):
        """
        Builds a signature sweeping Vietnamese hipped curved roof (mái đao cong)
        with concave slope sag and upturned corners, plus plaster ridges and gilded finials.
        """
        bm_t = self.get_bm(mat_tile, smooth=False)

        def roof_pt(sx, sy, v, thick=0.0):
            # sx, sy in [-1, 1], v in [0, 1] from eave (0) to ridge (1)
            wx = (w_bot * 0.5) * (1.0 - v) + (w_top * 0.5) * v
            wy = (d_bot * 0.5) * (1.0 - v) + (d_top * 0.5) * v
            # Corner upturn strongest at v=0 and |sx|=|sy|=1
            corner_factor = (abs(sx) * abs(sy)) ** 1.6 * ((1.0 - v) ** 1.7)
            # Concave sag along slope
            slope_z = height * (v ** 1.38) - sag * math.sin(v * math.pi)
            z = z_base + slope_z + upturn * corner_factor + thick
            # Slight flare out at corners
            flare = 1.0 + 0.08 * corner_factor
            return Vector((cx + sx * wx * flare, cy + sy * wy * flare, z))

        # Build 4 trapezoidal curved roof faces (Front -Y, Back +Y, Right +X, Left -X)
        # Each face parameterized by u in [-1, 1] along its edge, v in [0, 1] up to ridge.
        sides = [
            lambda u, v: (u, -1.0, v),   # Front (-Y)
            lambda u, v: (-u, 1.0, v),   # Back (+Y)
            lambda u, v: (1.0, u, v),    # Right (+X)
            lambda u, v: (-1.0, -u, v),  # Left (-X)
        ]

        thickness = 0.14
        for side_fn in sides:
            top_grid = []
            bot_grid = []
            for iv in range(n_v + 1):
                v = iv / n_v
                t_row = []
                b_row = []
                for iu in range(n_u + 1):
                    u = -1.0 + 2.0 * (iu / n_u)
                    sx, sy, vv = side_fn(u, v)
                    # On hipped roof, u scales linearly along the trapezoid
                    t_row.append(bm_t.verts.new(roof_pt(sx, sy, vv, thickness)))
                    b_row.append(bm_t.verts.new(roof_pt(sx, sy, vv, 0.0)))
                top_grid.append(t_row)
                bot_grid.append(b_row)

            for iv in range(n_v):
                for iu in range(n_u):
                    # Outer top face
                    bm_t.faces.new([
                        top_grid[iv][iu], top_grid[iv][iu + 1],
                        top_grid[iv + 1][iu + 1], top_grid[iv + 1][iu]
                    ])
                    # Underside face
                    bm_t.faces.new([
                        bot_grid[iv][iu + 1], bot_grid[iv][iu],
                        bot_grid[iv + 1][iu], bot_grid[iv + 1][iu + 1]
                    ])
            # Eave fascia thickness along iv == 0
            for iu in range(n_u):
                bm_t.faces.new([
                    bot_grid[0][iu], bot_grid[0][iu + 1],
                    top_grid[0][iu + 1], top_grid[0][iu]
                ])

            # Add subtle raised tile ribs along slope for visual crispness
            for iu in range(1, n_u):
                u = -1.0 + 2.0 * (iu / n_u)
                pts = [roof_pt(*side_fn(u, iv / n_v), thickness + 0.035) for iv in range(n_v + 1)]
                self.add_tube_along_points(mat_tile, pts, 0.032, segs=4, cap=False, smooth=False)

        # 4 curved hip ridges (sống mái) + upturned corner dragon tips (đầu đao)
        for sx in (-1.0, 1.0):
            for sy in (-1.0, 1.0):
                ridge_pts = [roof_pt(sx, sy, iv / n_v, thickness + 0.06) for iv in range(n_v + 1)]
                self.add_tube_along_points(mat_ridge, ridge_pts, 0.075, segs=6, cap=True, smooth=False)
                # Golden upturned corner tip
                tip_base = ridge_pts[0]
                tip_out = tip_base + Vector((sx * 0.22, sy * 0.22, 0.28))
                self.add_beam(mat_gold, tip_base, tip_out, 0.055, segs=6, smooth=True)
                self.add_sphere(mat_gold, 0.065, u_segs=8, v_segs=6, loc=tip_out)

        # Top main ridge beam
        if w_top > 0.05 or d_top > 0.05:
            if w_top >= d_top:
                p_l = Vector((cx - w_top * 0.52, cy, z_base + height + thickness + 0.08))
                p_r = Vector((cx + w_top * 0.52, cy, z_base + height + thickness + 0.08))
                self.add_box(mat_ridge, (w_top + 0.24, 0.22, 0.24), loc=(cx, cy, z_base + height + thickness + 0.08))
                # Ridge end finials (kìm nóc)
                for end_p in (p_l, p_r):
                    self.add_cyl(mat_gold, 0.09, 0.04, 0.34, segs=8, loc=end_p + Vector((0, 0, 0.16)))
            else:
                self.add_box(mat_ridge, (0.22, d_top + 0.24, 0.24), loc=(cx, cy, z_base + height + thickness + 0.08))

        if add_finial:
            z_top = z_base + height + thickness + 0.22
            # Central golden lotus-pearl finial
            self.add_cyl(mat_gold, 0.18, 0.10, 0.18, segs=10, loc=(cx, cy, z_top + 0.05))
            self.add_sphere(mat_gold, 0.17, u_segs=10, v_segs=8, loc=(cx, cy, z_top + 0.28))
            self.add_cyl(mat_gold, 0.06, 0.015, 0.28, segs=8, loc=(cx, cy, z_top + 0.52))

    def add_arched_opening_wall_segment(
        self, mat_wall, mat_trim, mat_glow,
        cx, cy, z_bot, width, height, thickness,
        arch_w, arch_h, axis='Y', glow_inset=0.14
    ):
        """
        Builds a rectangular wall section with a clean recessed arch opening and warm glowing interior.
        axis='Y' means the wall face is perpendicular to Y (normal along -Y/+Y, width along X).
        axis='X' means the wall face is perpendicular to X (normal along -X/+X, width along Y).
        """
        side_w = max(0.08, (width - arch_w) * 0.5)
        arch_r = arch_w * 0.5
        spring_h = max(0.2, arch_h - arch_r)
        top_h = max(0.12, height - arch_h)

        def place_box(mat, lx, ly, lz, sx, sy, sz):
            if axis == 'Y':
                self.add_box(mat, (sx, sy, sz), loc=(cx + lx, cy + ly, z_bot + lz))
            else:
                self.add_box(mat, (sy, sx, sz), loc=(cx + ly, cy + lx, z_bot + lz))

        # Left & right piers up to arch_h
        place_box(mat_wall, -(arch_w * 0.5 + side_w * 0.5), 0, arch_h * 0.5, side_w, thickness, arch_h)
        place_box(mat_wall, +(arch_w * 0.5 + side_w * 0.5), 0, arch_h * 0.5, side_w, thickness, arch_h)
        # Top spandrel header above arch_h
        place_box(mat_wall, 0, 0, arch_h + top_h * 0.5, width, thickness, top_h)

        # Arch spandrel fill blocks (approximate semicircle cleanly with 6 wedge steps)
        n_arc = 7
        for i in range(n_arc):
            a0 = math.pi * i / n_arc
            a1 = math.pi * (i + 1) / n_arc
            am = 0.5 * (a0 + a1)
            x_arc = arch_r * math.cos(am)
            z_arc = spring_h + arch_r * math.sin(am)
            # Small trim voussoir along the arch curve
            seg_len = arch_r * (math.pi / n_arc) * 1.15
            if axis == 'Y':
                self.add_box(
                    mat_trim, (seg_len, thickness + 0.06, 0.13),
                    loc=(cx + x_arc, cy, z_bot + z_arc),
                    rot=(0, math.pi * 0.5 - am, 0)
                )
            else:
                self.add_box(
                    mat_trim, (thickness + 0.06, seg_len, 0.13),
                    loc=(cx, cy + x_arc, z_bot + z_arc),
                    rot=(am - math.pi * 0.5, 0, 0)
                )
            # Fill above the arch curve up to arch_h
            fill_h = max(0.04, arch_h - z_arc)
            seg_w = abs(arch_r * (math.cos(a0) - math.cos(a1))) + 0.04
            place_box(mat_wall, x_arc, 0, z_arc + fill_h * 0.5, seg_w, thickness, fill_h)

        # Recessed warm glowing backing inside the arch
        place_box(mat_glow, 0, 0, (arch_h - 0.05) * 0.5, arch_w - 0.06, max(0.06, thickness - glow_inset * 2), arch_h - 0.08)

    def build_objects(self):
        objs = []
        for (mat_name, smooth), (mat, bm, is_smooth) in self.buckets.items():
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            mesh = bpy.data.meshes.new(f"{self.prefix}_{mat_name}")
            bm.to_mesh(mesh)
            bm.free()
            if is_smooth:
                for p in mesh.polygons:
                    p.use_smooth = True
            obj = bpy.data.objects.new(f"{self.prefix}_{mat_name}", mesh)
            bpy.context.scene.collection.objects.link(obj)
            obj.data.materials.append(mat)
            objs.append(obj)
        return objs


def finalize_and_export(objs, glb_filename, center_xy=True):
    """Centers XY (optional), grounds strictly to Z=0 (glTF Y=0), and exports GLB."""
    bpy.context.view_layer.update()
    bmin = Vector((float('inf'), float('inf'), float('inf')))
    bmax = Vector((float('-inf'), float('-inf'), float('-inf')))
    total_tris = 0

    for obj in objs:
        total_tris += sum(max(1, len(p.vertices) - 2) for p in obj.data.polygons)
        for corner in obj.bound_box:
            wc = obj.matrix_world @ Vector(corner)
            bmin.x = min(bmin.x, wc.x)
            bmin.y = min(bmin.y, wc.y)
            bmin.z = min(bmin.z, wc.z)
            bmax.x = max(bmax.x, wc.x)
            bmax.y = max(bmax.y, wc.y)
            bmax.z = max(bmax.z, wc.z)

    dx = -0.5 * (bmin.x + bmax.x) if center_xy else 0.0
    dy = -0.5 * (bmin.y + bmax.y) if center_xy else 0.0
    dz = -bmin.z
    shift = Vector((dx, dy, dz))
    for obj in objs:
        obj.location += shift

    bpy.context.view_layer.update()

    # Recompute final bounds
    pmin = Vector((float('inf'), float('inf'), float('inf')))
    pmax = Vector((float('-inf'), float('-inf'), float('-inf')))
    for obj in objs:
        for corner in obj.bound_box:
            wc = obj.matrix_world @ Vector(corner)
            pmin.x = min(pmin.x, wc.x)
            pmin.y = min(pmin.y, wc.y)
            pmin.z = min(pmin.z, wc.z)
            pmax.x = max(pmax.x, wc.x)
            pmax.y = max(pmax.y, wc.y)
            pmax.z = max(pmax.z, wc.z)

    bpy.ops.object.select_all(action='DESELECT')
    for obj in objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]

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
        export_tangents=False,
        export_cameras=False,
        export_lights=False,
        export_animations=False,
    )

    size_kb = os.path.getsize(out_path) / 1024.0
    w = pmax.x - pmin.x
    d = pmax.y - pmin.y
    h = pmax.z - pmin.z
    print(
        f"[EXPORT] {glb_filename:20s} | {size_kb:6.1f} KB | tris={total_tris:5d} "
        f"| glTF W(X)={w:5.2f}m H(Y)={h:5.2f}m D(Z)={d:5.2f}m | baseY={pmin.z:.3f}m"
    )
    return {"file": glb_filename, "path": out_path, "size_kb": size_kb, "w": w, "h": h, "d": d}


# ---------------------------------------------------------------------------
# 1. CHÙA MỘT CỘT — HÀ NỘI (~9m x 9m, height ~7.5m)
# ---------------------------------------------------------------------------

def build_chua_mot_cot():
    clear_scene()
    mb = MeshBuilder("ChuaMotCot")

    m_stone = make_mat("CMC_Stone", "#A8A399", roughness=0.78)
    m_stone_dark = make_mat("CMC_StoneDark", "#7D786F", roughness=0.82)
    m_water = make_mat("CMC_Water", "#1A7F8A", roughness=0.12, metallic=0.1, emission_hex="#0F5A66", emission_strength=0.18)
    m_leaf = make_mat("CMC_LotusLeaf", "#2F7D46", roughness=0.55)
    m_lotus = make_mat("CMC_LotusPink", "#FF7EB3", roughness=0.35, emission_hex="#FF5C9D", emission_strength=0.65)
    m_lotus_core = make_mat("CMC_LotusGold", "#FFD166", roughness=0.3, emission_hex="#FFC43D", emission_strength=1.4)
    m_timber = make_mat("CMC_Timber", "#3E2115", roughness=0.58)
    m_vermilion = make_mat("CMC_Vermilion", "#B8291E", roughness=0.42)
    m_tile = make_mat("CMC_RedTile", "#A83324", roughness=0.62)
    m_ridge = make_mat("CMC_RidgePlaster", "#E8DFC8", roughness=0.68)
    m_gold = make_mat("CMC_Gold", "#E6B437", roughness=0.28, metallic=0.78)
    m_glow = make_mat("CMC_WarmGlow", "#FFE099", roughness=0.25, emission_hex="#FFAE38", emission_strength=2.6)

    # 1. Circular stepped stone lotus pond (footprint ~8.8m diameter)
    mb.add_ring_wall(m_stone_dark, 3.85, 4.45, 0.0, 0.24, segs=32)
    mb.add_ring_wall(m_stone, 3.92, 4.35, 0.24, 0.56, segs=32)
    mb.add_ring_wall(m_stone_dark, 3.88, 4.42, 0.56, 0.66, segs=32)
    # Pond bottom & teal water disc
    mb.add_cyl(m_stone_dark, 3.95, 3.95, 0.14, segs=32, loc=(0, 0, 0.07))
    mb.add_cyl(m_water, 3.94, 3.94, 0.08, segs=32, loc=(0, 0, 0.36))

    # Perimeter low stone bollards around pond rim (skipping front stair gap)
    for i in range(16):
        ang = 2.0 * math.pi * i / 16.0
        bx = 4.16 * math.sin(ang)
        by = -4.16 * math.cos(ang)
        if by < -3.3 and abs(bx) < 1.3:
            continue
        mb.add_cyl(m_stone, 0.11, 0.09, 0.38, segs=8, loc=(bx, by, 0.85))
        mb.add_sphere(m_stone, 0.10, u_segs=8, v_segs=6, loc=(bx, by, 1.08))

    # Floating lotus pads & glowing pink lotus blooms
    lotus_spots = [
        (-2.5, -1.5, 0.42), (-2.9, 0.6, 0.48), (-1.9, 2.3, 0.40),
        (2.4, -1.6, 0.45), (2.8, 0.8, 0.46), (1.8, 2.5, 0.42),
        (0.1, 2.9, 0.50), (-1.4, -2.5, 0.36), (1.5, -2.4, 0.38),
        (-2.1, 1.4, 0.35), (2.1, -0.4, 0.38),
    ]
    for idx, (lx, ly, lr) in enumerate(lotus_spots):
        mb.add_cyl(m_leaf, lr, lr * 0.96, 0.03, segs=12, loc=(lx, ly, 0.415))
        if idx % 2 == 0 or idx < 7:
            # Multi-petal glowing pink lotus bloom
            bz = 0.46
            for p in range(6):
                pa = 2.0 * math.pi * p / 6.0 + idx * 0.4
                px = lx + 0.13 * math.cos(pa)
                py = ly + 0.13 * math.sin(pa)
                mb.add_sphere(
                    m_lotus, 0.14, u_segs=8, v_segs=6,
                    loc=(px, py, bz + 0.07), scale=(0.65, 1.0, 1.25)
                )
            mb.add_sphere(m_lotus_core, 0.10, u_segs=8, v_segs=6, loc=(lx, ly, bz + 0.13))

    # 2. ONE thick central carved stone pillar rising from the water
    mb.add_cyl(m_stone_dark, 0.92, 0.78, 0.55, segs=20, loc=(0, 0, 0.35))
    mb.add_cyl(m_stone, 0.60, 0.56, 2.45, segs=20, loc=(0, 0, 1.82))
    # Stone collar rings
    mb.add_cyl(m_stone_dark, 0.68, 0.68, 0.16, segs=20, loc=(0, 0, 1.75))
    mb.add_cyl(m_stone, 0.76, 0.88, 0.28, segs=16, loc=(0, 0, 3.05))

    # 3. Radiating diagonal dark-timber bracket struts (hệ thống rường cột)
    plat_z = 3.22
    strut_angles = [i * math.pi / 4.0 for i in range(8)]
    for i, ang in enumerate(strut_angles):
        r_top = 1.95 if (i % 2 == 1) else 1.65
        p_bot = (0.50 * math.cos(ang), 0.50 * math.sin(ang), 1.92)
        p_top = (r_top * math.cos(ang), r_top * math.sin(ang), plat_z - 0.08)
        mb.add_box_beam(m_timber, p_bot, p_top, 0.15, 0.18)
        # Secondary shorter brace underneath
        p_mid_b = (0.52 * math.cos(ang), 0.52 * math.sin(ang), 2.42)
        p_mid_t = ((r_top * 0.65) * math.cos(ang), (r_top * 0.65) * math.sin(ang), plat_z - 0.08)
        mb.add_box_beam(m_timber, p_mid_b, p_mid_t, 0.12, 0.14)

    # Cross floor-joist beams under the cantilevered square deck
    for offset in (-1.35, -0.55, 0.55, 1.35):
        mb.add_box(m_timber, (3.65, 0.16, 0.18), loc=(0, offset, plat_z - 0.08))
        mb.add_box(m_timber, (0.16, 3.65, 0.18), loc=(offset, 0, plat_z - 0.08))

    # Square cantilevered wooden floor platform
    mb.add_box(m_timber, (3.85, 3.85, 0.16), loc=(0, 0, plat_z + 0.06))
    mb.add_box(m_vermilion, (3.92, 3.92, 0.07), loc=(0, 0, plat_z + 0.16))

    # Perimeter timber & vermilion balcony railing (with front doorway gap at -Y)
    rail_z = plat_z + 0.62
    for sx in (-1.82, 1.82):
        mb.add_box(m_vermilion, (0.10, 3.74, 0.10), loc=(sx, 0, rail_z))
        mb.add_box(m_timber, (0.08, 3.74, 0.08), loc=(sx, 0, rail_z - 0.25))
        for ry in (-1.82, -0.9, 0.0, 0.9, 1.82):
            mb.add_box(m_timber, (0.12, 0.12, 0.56), loc=(sx, ry, plat_z + 0.44))
    # Back railing (+Y)
    mb.add_box(m_vermilion, (3.74, 0.10, 0.10), loc=(0, 1.82, rail_z))
    mb.add_box(m_timber, (3.74, 0.08, 0.08), loc=(0, 1.82, rail_z - 0.25))
    for rx in (-0.9, 0.0, 0.9):
        mb.add_box(m_timber, (0.12, 0.12, 0.56), loc=(rx, 1.82, plat_z + 0.44))
    # Front railing flanking stair entry (-Y)
    for sx in (-1.32, 1.32):
        mb.add_box(m_vermilion, (1.05, 0.10, 0.10), loc=(sx, -1.82, rail_z))
        mb.add_box(m_timber, (0.12, 0.12, 0.56), loc=(sx * 0.62, -1.82, plat_z + 0.44))

    # 4. Square vermilion-and-timber shrine pavilion (z = 3.38 .. 5.20m)
    shrine_z0 = plat_z + 0.18
    shrine_h = 1.82
    mb.add_box(m_vermilion, (2.62, 2.62, shrine_h), loc=(0, 0, shrine_z0 + shrine_h * 0.5))
    # Corner & mid dark timber structural columns
    for cx in (-1.32, 0.0, 1.32):
        for cy in (-1.32, 1.32):
            if cx == 0.0 and cy < 0:
                continue
            mb.add_cyl(m_timber, 0.10, 0.095, shrine_h + 0.14, segs=10, loc=(cx, cy, shrine_z0 + shrine_h * 0.5))
    for cy in (-0.45, 0.45):
        for cx in (-1.32, 1.32):
            mb.add_cyl(m_timber, 0.09, 0.09, shrine_h + 0.10, segs=10, loc=(cx, cy, shrine_z0 + shrine_h * 0.5))

    # Glowing warm interior doorway on front (-Y) + side/back lattice glow windows
    mb.add_box(m_timber, (1.28, 0.18, 1.48), loc=(0, -1.32, shrine_z0 + 0.74))
    mb.add_box(m_glow, (1.02, 0.14, 1.32), loc=(0, -1.35, shrine_z0 + 0.68))
    # Open vermilion double door leaves framing the glowing doorway
    mb.add_box(m_vermilion, (0.08, 0.46, 1.32), loc=(-0.56, -1.52, shrine_z0 + 0.68), rot=(0, 0, 0.35))
    mb.add_box(m_vermilion, (0.08, 0.46, 1.32), loc=(+0.56, -1.52, shrine_z0 + 0.68), rot=(0, 0, -0.35))
    # Gilded horizontal signboard ("Liên Hoa Đài") above doorway
    mb.add_box(m_gold, (1.36, 0.10, 0.34), loc=(0, -1.42, shrine_z0 + 1.62))
    mb.add_box(m_vermilion, (1.22, 0.12, 0.24), loc=(0, -1.43, shrine_z0 + 1.62))

    # Side & back glowing lattice windows
    for sx in (-1.33, 1.33):
        mb.add_box(m_glow, (0.08, 0.85, 0.75), loc=(sx, 0, shrine_z0 + 0.96))
        mb.add_box(m_timber, (0.12, 0.92, 0.08), loc=(sx, 0, shrine_z0 + 0.96))
        mb.add_box(m_timber, (0.12, 0.08, 0.80), loc=(sx, 0, shrine_z0 + 0.96))

    # Hanging warm glowing lanterns at front corners
    for lx in (-1.45, 1.45):
        mb.add_beam(m_timber, (lx, -1.55, shrine_z0 + 1.75), (lx, -1.55, shrine_z0 + 1.45), 0.02, segs=6)
        mb.add_sphere(m_glow, 0.16, u_segs=10, v_segs=8, loc=(lx, -1.55, shrine_z0 + 1.32), scale=(0.85, 0.85, 1.2))
        mb.add_cyl(m_vermilion, 0.09, 0.09, 0.06, segs=8, loc=(lx, -1.55, shrine_z0 + 1.50))

    # 5. Sweeping upturned curved red-tiled Vietnamese roof (mái đao) -> total height ~7.5m
    mb.add_vietnamese_curved_roof(
        m_tile, m_ridge, m_gold,
        cx=0.0, cy=0.0, z_base=5.12,
        w_bot=4.85, d_bot=4.85, w_top=0.35, d_top=0.35, height=1.72,
        upturn=0.62, sag=0.28, n_u=8, n_v=5, add_finial=True
    )

    # 6. Small arched stone staircase bridge leading from front pond rim up to doorway
    n_steps = 11
    y_start, y_end = -4.35, -1.78
    z_start, z_end = 0.0, plat_z + 0.14
    step_d = (y_end - y_start) / n_steps
    step_h = (z_end - z_start) / n_steps
    for i in range(n_steps):
        sy = y_start + (i + 0.5) * step_d
        sz = z_start + (i + 1) * step_h
        # Step tread
        mb.add_box(m_stone, (1.26, step_d + 0.04, 0.16), loc=(0, sy, sz - 0.08))
        # Arched stone bridge underside support piers (skip middle to create arch over water!)
        if i in (0, 1, 9, 10):
            mb.add_box(m_stone_dark, (1.18, step_d + 0.02, sz - 0.14), loc=(0, sy, (sz - 0.14) * 0.5))
    # Arched stone stringer walls flanking the steps
    for sx in (-0.68, 0.68):
        pts_rail = []
        for i in range(n_steps + 1):
            t = i / n_steps
            yy = y_start + t * (y_end - y_start)
            zz = z_start + t * (z_end - z_start) + 0.42 + 0.12 * math.sin(t * math.pi)
            pts_rail.append((sx, yy, zz))
        mb.add_tube_along_points(m_stone, pts_rail, 0.11, segs=6, cap=True, smooth=False)
        # Underside arch beam
        pts_arch = []
        for i in range(n_steps + 1):
            t = i / n_steps
            yy = y_start + t * (y_end - y_start)
            zz = z_start + t * (z_end - z_start) - 0.12
            pts_arch.append((sx, yy, zz))
        mb.add_tube_along_points(m_stone_dark, pts_arch, 0.12, segs=6, cap=True, smooth=False)
        # Entry stone lotus-bud posts
        mb.add_box(m_stone, (0.24, 0.24, 0.78), loc=(sx, y_start - 0.05, 0.39))
        mb.add_sphere(m_stone, 0.13, u_segs=8, v_segs=6, loc=(sx, y_start - 0.05, 0.86))

    objs = mb.build_objects()
    return finalize_and_export(objs, "chua-mot-cot.glb", center_xy=True)


# ---------------------------------------------------------------------------
# 2. THÁP RÙA HỒ GƯƠM — HÀ NỘI (~10m x 10m, height ~8.5m)
# ---------------------------------------------------------------------------

def build_thap_rua():
    clear_scene()
    mb = MeshBuilder("ThapRua")

    m_stone_rim = make_mat("TR_StoneRim", "#8E8A7E", roughness=0.84)
    m_grass = make_mat("TR_Grass", "#3D7E3A", roughness=0.78)
    m_bush = make_mat("TR_Bush", "#2B622C", roughness=0.72)
    m_stucco = make_mat("TR_IvoryOchre", "#D6BE93", roughness=0.72)
    m_stucco_trim = make_mat("TR_TrimOchre", "#B89D72", roughness=0.68)
    m_stucco_light = make_mat("TR_CorniceIvory", "#EAE0C8", roughness=0.65)
    m_tile = make_mat("TR_Terracotta", "#A9442A", roughness=0.65)
    m_gold = make_mat("TR_Gold", "#E6B437", roughness=0.28, metallic=0.80)
    m_glow = make_mat("TR_WarmInterior", "#FFCC70", roughness=0.30, emission_hex="#FF9E2C", emission_strength=1.9)

    # 1. Green grassy oval islet (gò Rùa) rimmed with weathered stone embankment (~9.8m x 8.6m)
    mb.add_ring_wall(m_stone_rim, 4.35, 4.90, 0.0, 0.62, segs=32, scale_x=1.0, scale_y=0.88)
    mb.add_ring_wall(m_stucco_trim, 4.30, 4.95, 0.62, 0.72, segs=32, scale_x=1.0, scale_y=0.88)

    # Grassy mound fill (stepped smooth oval dome)
    mb.add_sphere(m_grass, 4.55, u_segs=28, v_segs=12, loc=(0, 0, 0.35), scale=(1.0, 0.88, 0.21))
    # Flat grass terrace right under the tower
    mb.add_cyl(m_grass, 3.4, 3.1, 0.45, segs=24, loc=(0, 0, 0.98))

    # Stylized bonsai / willow foliage clusters around the grassy islet
    shrub_pos = [
        (-3.3, -1.6, 0.58), (-3.5, 1.2, 0.65), (-2.3, 2.7, 0.52),
        (3.4, -1.4, 0.60), (3.2, 1.5, 0.55), (2.1, 2.8, 0.50),
        (-3.0, 0.0, 0.48), (3.5, 0.1, 0.46),
    ]
    for sx, sy, sr in shrub_pos:
        mb.add_sphere(m_bush, sr, u_segs=10, v_segs=8, loc=(sx, sy, 1.05 + sr * 0.45), scale=(1.15, 1.0, 0.78))

    # Front stone landing steps on the islet
    for i in range(3):
        mb.add_box(m_stone_rim, (1.8, 0.42, 0.22), loc=(0, -3.65 + i * 0.38, 0.72 + i * 0.18))

    # 2. Iconic 3-tier rectangular ivory-ochre Turtle Tower
    def build_tower_tier(z0, w, d, h, n_front=3, n_side=2, has_parapet=True):
        wall_t = 0.28
        # Plinth
        mb.add_box(m_stucco_trim, (w + 0.18, d + 0.18, 0.20), loc=(0, 0, z0 + 0.10))
        tz = z0 + 0.20
        th = h - 0.20

        # Front (-Y) & Back (+Y) walls with n_front arched openings
        seg_w = (w - 0.36) / n_front
        for sy in (-d * 0.5 + wall_t * 0.5, d * 0.5 - wall_t * 0.5):
            for i in range(n_front):
                cx = - (w - 0.36) * 0.5 + (i + 0.5) * seg_w
                mb.add_arched_opening_wall_segment(
                    m_stucco, m_stucco_light, m_glow,
                    cx=cx, cy=sy, z_bot=tz,
                    width=seg_w + 0.02, height=th, thickness=wall_t,
                    arch_w=seg_w * 0.64, arch_h=th * 0.76, axis='Y'
                )
        # Left (-X) & Right (+X) walls with n_side arched openings
        seg_d = (d - 0.36) / n_side
        for sx in (-w * 0.5 + wall_t * 0.5, w * 0.5 - wall_t * 0.5):
            for i in range(n_side):
                cy = -(d - 0.36) * 0.5 + (i + 0.5) * seg_d
                mb.add_arched_opening_wall_segment(
                    m_stucco, m_stucco_light, m_glow,
                    cx=sx, cy=cy, z_bot=tz,
                    width=seg_d + 0.02, height=th, thickness=wall_t,
                    arch_w=seg_d * 0.62, arch_h=th * 0.76, axis='X'
                )

        # Corner pilasters
        for sx in (-w * 0.5 + 0.12, w * 0.5 - 0.12):
            for sy in (-d * 0.5 + 0.12, d * 0.5 - 0.12):
                mb.add_box(m_stucco_trim, (0.34, 0.34, th + 0.04), loc=(sx, sy, tz + th * 0.5))

        # Interior dark-warm core slab so arches never look hollow-through
        mb.add_box(m_glow, (w - 0.75, d - 0.75, th - 0.15), loc=(0, 0, tz + th * 0.5))

        # Delicate cornice & frieze bands
        cz = z0 + h
        mb.add_box(m_stucco_light, (w + 0.28, d + 0.28, 0.14), loc=(0, 0, cz + 0.07))
        mb.add_box(m_stucco_trim, (w + 0.38, d + 0.38, 0.12), loc=(0, 0, cz + 0.19))

        if has_parapet:
            # Low decorative balustrade rim around the stepped-in next tier
            pz = cz + 0.38
            mb.add_box(m_stucco_light, (w + 0.24, 0.12, 0.26), loc=(0, -d * 0.5 - 0.04, pz))
            mb.add_box(m_stucco_light, (w + 0.24, 0.12, 0.26), loc=(0, +d * 0.5 + 0.04, pz))
            mb.add_box(m_stucco_light, (0.12, d + 0.24, 0.26), loc=(-w * 0.5 - 0.04, 0, pz))
            mb.add_box(m_stucco_light, (0.12, d + 0.24, 0.26), loc=(+w * 0.5 + 0.04, 0, pz))
            # Corner finials on balustrade
            for sx in (-w * 0.5 - 0.04, w * 0.5 + 0.04):
                for sy in (-d * 0.5 - 0.04, d * 0.5 + 0.04):
                    mb.add_box(m_stucco_trim, (0.20, 0.20, 0.42), loc=(sx, sy, cz + 0.44))

        return cz + 0.25

    # Tier 1: wide rectangular base, 3 front/back arches, 2 side arches
    z_t2 = build_tower_tier(z0=1.15, w=4.55, d=3.35, h=1.95, n_front=3, n_side=2, has_parapet=True)
    # Tier 2: stepped inward, 3 front/back arches, 2 side arches
    z_t3 = build_tower_tier(z0=z_t2, w=3.55, d=2.55, h=1.50, n_front=3, n_side=2, has_parapet=True)
    # Tier 3: small upper pavilion, 1 central arch per face
    z_roof = build_tower_tier(z0=z_t3, w=2.35, d=1.75, h=1.05, n_front=1, n_side=1, has_parapet=False)

    # Curved terracotta-tiled Vietnamese roof + golden finial (total height ~8.5m)
    mb.add_vietnamese_curved_roof(
        m_tile, m_stucco_light, m_gold,
        cx=0.0, cy=0.0, z_base=z_roof - 0.06,
        w_bot=3.15, d_bot=2.45, w_top=0.95, d_top=0.18, height=1.02,
        upturn=0.30, sag=0.13, n_u=6, n_v=4, add_finial=True
    )

    objs = mb.build_objects()
    return finalize_and_export(objs, "thap-rua.glb", center_xy=True)


# ---------------------------------------------------------------------------
# 3. CẦU RỒNG ĐÀ NẴNG — MIỀN TRUNG (length ~26m along Z, W ~6m, H ~8.5m)
#    Front +Z in glTF = -Y in Blender -> Dragon Head at y = -12.2m!
# ---------------------------------------------------------------------------

def build_cau_rong():
    clear_scene()
    mb = MeshBuilder("CauRong")

    m_concrete = make_mat("CR_Concrete", "#D2D7DE", roughness=0.65)
    m_concrete_dark = make_mat("CR_PierDark", "#9FA7B3", roughness=0.72)
    m_asphalt = make_mat("CR_Asphalt", "#353B45", roughness=0.78)
    m_lane = make_mat("CR_LaneWhite", "#F2F4F8", roughness=0.45)
    m_gold_steel = make_mat("CR_DragonGold", "#FFB703", roughness=0.26, metallic=0.65, emission_hex="#E08E00", emission_strength=0.22)
    m_gold_bright = make_mat("CR_DragonFin", "#FFD13B", roughness=0.22, metallic=0.75, emission_hex="#FFB703", emission_strength=0.35)
    m_cable = make_mat("CR_Cable", "#D8DCE3", roughness=0.30, metallic=0.85)
    m_lamp_post = make_mat("CR_LampPost", "#525B6B", roughness=0.38, metallic=0.75)
    m_led = make_mat("CR_WarmLED", "#FFF1C1", roughness=0.15, emission_hex="#FFD166", emission_strength=3.2)
    m_eye = make_mat("CR_DragonEye", "#FFFDF0", roughness=0.10, emission_hex="#FFEE88", emission_strength=4.5)
    m_fire = make_mat("CR_WarmFlame", "#FF7B29", roughness=0.15, emission_hex="#FF6B1A", emission_strength=3.6)

    deck_len = 25.4
    deck_w = 5.5
    deck_z = 2.65

    # 1. Sleek pale-grey concrete bridge deck + asphalt roadway + lane markings
    mb.add_box(m_concrete, (deck_w, deck_len, 0.42), loc=(0, 0, deck_z - 0.21))
    # Tapered box-girder underside
    mb.add_box(m_concrete_dark, (deck_w * 0.72, deck_len - 0.4, 0.34), loc=(0, 0, deck_z - 0.56))
    # Asphalt roadway surface
    mb.add_box(m_asphalt, (deck_w - 0.9, deck_len - 0.1, 0.06), loc=(0, 0, deck_z + 0.02))
    # Dashed white center lane markings
    for iy in range(-11, 12, 2):
        mb.add_box(m_lane, (0.12, 1.05, 0.03), loc=(0, iy, deck_z + 0.055))
    # Sidewalks & safety railings
    for sx in (-deck_w * 0.5 + 0.22, deck_w * 0.5 - 0.22):
        mb.add_box(m_concrete, (0.44, deck_len, 0.14), loc=(sx, 0, deck_z + 0.07))
        # Top railing bar
        rx = sx + (0.14 if sx > 0 else -0.14)
        mb.add_box(m_cable, (0.06, deck_len, 0.06), loc=(rx, 0, deck_z + 0.78))
        mb.add_box(m_cable, (0.05, deck_len, 0.05), loc=(rx, 0, deck_z + 0.46))
        for py in range(-12, 13, 2):
            mb.add_box(m_lamp_post, (0.06, 0.06, 0.68), loc=(rx, py, deck_z + 0.44))

    # 2. 4 Twin concrete piers supporting the deck (from z=0 up to deck underside)
    for py in (-9.0, -3.0, 3.0, 9.0):
        # Twin columns + crosshead + submerged footing plinth
        mb.add_box(m_concrete_dark, (4.8, 1.15, 0.32), loc=(0, py, 0.16))
        for sx in (-1.55, 1.55):
            mb.add_cyl(m_concrete, 0.42, 0.34, deck_z - 0.72, segs=12, loc=(sx, py, 0.32 + (deck_z - 0.72) * 0.5))
        # Pier cap crossbeam
        mb.add_box(m_concrete, (4.5, 0.85, 0.42), loc=(0, py, deck_z - 0.65))
        # Subtle warm uplight strip on pier cap
        mb.add_box(m_led, (4.2, 0.90, 0.06), loc=(0, py, deck_z - 0.45))

    # 3. Undulating bright golden-yellow (#FFB703) twin steel dragon arch waves
    # Runs from y = +11.8 (tail, -Z glTF) to y = -10.8 (neck base, +Z glTF)
    # 3 crisp arch humps (peaks around y = -6.8, 0.4, 7.6)
    n_samples = 64
    y_neck = -10.4
    y_tail = 11.4
    spine_pts = []
    left_pts = []
    right_pts = []
    spine_radii = []

    for i in range(n_samples + 1):
        u = i / n_samples  # 0 at neck (-Y), 1 at tail (+Y)
        y = y_neck + u * (y_tail - y_neck)
        # 3 full sinusoidal arch lobes rising above deck
        wave = abs(math.sin(u * 3.0 * math.pi))
        # Slightly taller front & middle arches, graceful taper toward tail
        amp = 4.65 * (1.0 - 0.18 * u)
        z_spine = deck_z + 0.42 + amp * (wave ** 0.88)
        # Subtle horizontal S-undulation of twin side pipes
        spread = 0.62 + 0.35 * wave
        r_main = 0.32 * (1.0 - 0.30 * u) + 0.08 * wave

        spine_pts.append(Vector((0.0, y, z_spine)))
        left_pts.append(Vector((-spread, y, z_spine - 0.32)))
        right_pts.append(Vector((+spread, y, z_spine - 0.32)))
        spine_radii.append(r_main)

    # Main central golden dragon spine tube + twin flanking steel arch tubes
    mb.add_tube_along_points(m_gold_steel, spine_pts, spine_radii, segs=10, cap=True, smooth=True)
    mb.add_tube_along_points(m_gold_steel, left_pts, [r * 0.62 for r in spine_radii], segs=8, cap=True, smooth=True)
    mb.add_tube_along_points(m_gold_steel, right_pts, [r * 0.62 for r in spine_radii], segs=8, cap=True, smooth=True)

    # Cross-ribs connecting the 3 tubes + golden dorsal dragon scales/fins + vertical suspension cables!
    for i in range(1, n_samples):
        if i % 2 == 0:
            mb.add_beam(m_gold_steel, left_pts[i], spine_pts[i], 0.075, segs=6)
            mb.add_beam(m_gold_steel, right_pts[i], spine_pts[i], 0.075, segs=6)
            mb.add_beam(m_gold_steel, left_pts[i], right_pts[i], 0.065, segs=6)
            # Stylized dorsal fin plate along crest
            p = spine_pts[i]
            if p.z > deck_z + 1.2:
                mb.add_box(
                    m_gold_bright, (0.10, 0.32, 0.55),
                    loc=(p.x, p.y, p.z + 0.32), rot=(0.35, 0, 0)
                )
        # Vertical suspension cables dropping to deck where arch is raised
        if i % 3 == 0:
            p = spine_pts[i]
            if p.z > deck_z + 1.1:
                mb.add_beam(m_cable, (left_pts[i].x, p.y, left_pts[i].z), (left_pts[i].x * 1.4, p.y, deck_z + 0.1), 0.032, segs=6)
                mb.add_beam(m_cable, (right_pts[i].x, p.y, right_pts[i].z), (right_pts[i].x * 1.4, p.y, deck_z + 0.1), 0.032, segs=6)

    # 4. Warm LED deck streetlamps along both sides
    for ly in (-10.5, -6.5, -2.5, 1.5, 5.5, 9.5):
        for sx in (-2.42, 2.42):
            inward = -0.35 if sx > 0 else 0.35
            mb.add_cyl(m_lamp_post, 0.055, 0.04, 2.35, segs=8, loc=(sx, ly, deck_z + 1.25))
            mb.add_beam(m_lamp_post, (sx, ly, deck_z + 2.38), (sx + inward, ly, deck_z + 2.52), 0.035, segs=6)
            mb.add_box(m_led, (0.34, 0.16, 0.08), loc=(sx + inward, ly, deck_z + 2.48))

    # 5. Bold Sculpted Golden DRAGON HEAD at the +Z front end (Blender -Y: y = -10.4 .. -13.0m)
    # Sweeping neck rising proudly from y=-10.4 up to head center at (0, -11.4, 7.1)
    neck_pts = [
        Vector((0.0, -10.4, deck_z + 0.45)),
        Vector((0.0, -10.9, 4.35)),
        Vector((0.0, -11.2, 5.85)),
        Vector((0.0, -11.35, 6.95)),
    ]
    mb.add_tube_along_points(m_gold_steel, neck_pts, [0.40, 0.44, 0.48, 0.54], segs=10, cap=True, smooth=True)
    # Flanking neck support struts from deck
    for sx in (-0.85, 0.85):
        mb.add_beam(m_gold_steel, (sx, -10.2, deck_z + 0.1), (sx * 0.4, -11.1, 5.5), 0.16, segs=8)

    # Sculpted Dragon Head cranium & snout pointing forward along -Y (glTF +Z)
    head_c = Vector((0.0, -11.55, 7.25))
    # Upper cranium
    mb.add_box(m_gold_steel, (1.35, 1.45, 0.95), loc=head_c, rot=(0.12, 0, 0))
    # Bold forward snout / upper jaw
    mb.add_box(m_gold_bright, (1.05, 1.35, 0.58), loc=head_c + Vector((0, -1.05, -0.05)), rot=(0.08, 0, 0))
    # Raised golden nose crest (mũi rồng)
    mb.add_box(m_gold_bright, (0.68, 0.52, 0.46), loc=head_c + Vector((0, -1.55, 0.25)), rot=(-0.28, 0, 0))
    # Open lower jaw angled down
    mb.add_box(m_gold_steel, (0.90, 1.25, 0.34), loc=head_c + Vector((0, -0.92, -0.68)), rot=(-0.38, 0, 0))
    # Swept-back golden horns & royal mane crests (reaching ~8.5m!)
    for sx in (-0.52, 0.52):
        horn_pts = [
            head_c + Vector((sx, 0.15, 0.42)),
            head_c + Vector((sx * 1.45, 0.75, 0.98)),
            head_c + Vector((sx * 1.75, 1.45, 1.22)),
        ]
        mb.add_tube_along_points(m_gold_bright, horn_pts, [0.16, 0.12, 0.05], segs=8, cap=True, smooth=True)
        # Whiskers sweeping out
        whisk_pts = [
            head_c + Vector((sx * 0.9, -1.25, -0.10)),
            head_c + Vector((sx * 1.9, -0.95, 0.15)),
            head_c + Vector((sx * 2.3, -0.35, 0.42)),
        ]
        mb.add_tube_along_points(m_gold_bright, whisk_pts, [0.08, 0.06, 0.03], segs=6, cap=True, smooth=True)
        # Glowing Dragon Eyes!
        mb.add_sphere(m_eye, 0.20, u_segs=10, v_segs=8, loc=head_c + Vector((sx * 1.18, -0.45, 0.22)))
        # Brow ridge over eye
        mb.add_box(m_gold_bright, (0.28, 0.55, 0.16), loc=head_c + Vector((sx * 1.15, -0.42, 0.44)), rot=(0.2, 0, 0))

    # Central mane fin crest on crown
    mb.add_box(m_gold_bright, (0.22, 1.15, 0.65), loc=head_c + Vector((0, 0.45, 0.72)), rot=(0.45, 0, 0))

    # Soft warm-orange glowing fire/light orb nestled inside the open dragon jaws!
    mb.add_sphere(m_fire, 0.34, u_segs=12, v_segs=10, loc=head_c + Vector((0, -1.25, -0.34)))

    # 6. Stylized Golden Lotus-Tail Fin at rear (-Z glTF / +Y Blender)
    tail_pts = [
        Vector((0.0, 11.4, deck_z + 0.45)),
        Vector((0.0, 12.0, 4.10)),
        Vector((0.0, 12.45, 5.45)),
    ]
    mb.add_tube_along_points(m_gold_steel, tail_pts, [0.30, 0.24, 0.14], segs=8, cap=True, smooth=True)
    # Lotus-petal tail fan blades
    for sx, rot_z in ((-0.45, 0.35), (0.0, 0.0), (0.45, -0.35)):
        mb.add_box(m_gold_bright, (0.22, 0.65, 1.25), loc=(sx, 12.55, 5.85), rot=(-0.25, 0, rot_z))

    objs = mb.build_objects()
    return finalize_and_export(objs, "cau-rong.glb", center_xy=True)


# ---------------------------------------------------------------------------
# 4. CHỢ BẾN THÀNH — SÀI GÒN (width ~16m, depth ~10m, height ~10.5m, front +Z)
# ---------------------------------------------------------------------------

def build_cho_ben_thanh():
    clear_scene()
    mb = MeshBuilder("ChoBenThanh")

    m_cream = make_mat("CBT_CreamYellow", "#F4E3B2", roughness=0.62)
    m_trim = make_mat("CBT_IvoryTrim", "#FFF7E0", roughness=0.55)
    m_dado = make_mat("CBT_BaseDado", "#C6A972", roughness=0.72)
    m_plinth = make_mat("CBT_StonePlinth", "#9A968E", roughness=0.80)
    m_tile = make_mat("CBT_RedTile", "#B53826", roughness=0.60)
    m_shutter = make_mat("CBT_ColonialGreen", "#265947", roughness=0.58)
    m_louver = make_mat("CBT_DarkLouver", "#2B2622", roughness=0.68)
    m_clock_face = make_mat("CBT_ClockWhite", "#FFFFFF", roughness=0.22, emission_hex="#FFFDF5", emission_strength=0.65)
    m_clock_hand = make_mat("CBT_ClockBlack", "#121214", roughness=0.35)
    m_gold = make_mat("CBT_Gold", "#E8B738", roughness=0.26, metallic=0.82)
    m_sign = make_mat("CBT_SignCrimson", "#9E221B", roughness=0.42)
    m_glow = make_mat("CBT_WarmGlow", "#FFE099", roughness=0.25, emission_hex="#FFAA33", emission_strength=2.2)

    # 1. Raised stone sidewalk plinth (16.0m x 10.0m)
    mb.add_box(m_plinth, (16.0, 10.0, 0.36), loc=(0, 0, 0.18))

    # 2. Main symmetrical flanking market wings (x = -7.6 .. +7.6, y = -4.0 .. +4.4)
    wing_z0 = 0.36
    wing_h = 4.35
    mb.add_box(m_cream, (15.2, 8.2, wing_h), loc=(0, 0.2, wing_z0 + wing_h * 0.5))
    # Lower dado & upper cornice bands
    mb.add_box(m_dado, (15.32, 8.32, 0.72), loc=(0, 0.2, wing_z0 + 0.36))
    mb.add_box(m_trim, (15.42, 8.42, 0.22), loc=(0, 0.2, wing_z0 + wing_h))

    # Flanking colonnade shopfront arches on front (-Y) of left & right wings
    for side in (-1, 1):
        for bay in range(3):
            bx = side * (3.35 + bay * 1.75)
            # Recessed warm glowing market shop window + green colonial awning
            mb.add_box(m_trim, (1.28, 0.18, 2.55), loc=(bx, -3.92, wing_z0 + 1.38))
            mb.add_box(m_glow, (1.04, 0.16, 2.25), loc=(bx, -3.96, wing_z0 + 1.32))
            mb.add_box(m_shutter, (1.36, 0.55, 0.14), loc=(bx, -4.18, wing_z0 + 2.75), rot=(0.35, 0, 0))
            # Upper small louvered transom window
            mb.add_box(m_louver, (1.06, 0.14, 0.62), loc=(bx, -3.94, wing_z0 + 3.48))

        # Side walls (-X / +X) windows
        sx_wall = side * 7.62
        for sy in (-2.0, 0.2, 2.4):
            mb.add_box(m_trim, (0.18, 1.45, 2.50), loc=(sx_wall, sy, wing_z0 + 1.35))
            mb.add_box(m_glow, (0.16, 1.18, 2.20), loc=(sx_wall + side * 0.03, sy, wing_z0 + 1.30))

        # End pavilion gable accents at far left & right corners
        mb.add_box(m_cream, (1.1, 8.5, wing_h + 0.55), loc=(side * 7.25, 0.2, wing_z0 + (wing_h + 0.55) * 0.5))
        mb.add_box(m_trim, (1.22, 8.65, 0.22), loc=(side * 7.25, 0.2, wing_z0 + wing_h + 0.55))

    # Pitched red-tiled market wing roofs (two sloped planes + raised clerestory monitor!)
    roof_z = wing_z0 + wing_h + 0.10
    # Lower pitched roof slopes along front & back
    mb.add_box(m_tile, (15.7, 4.85, 0.24), loc=(0, -1.95, roof_z + 0.72), rot=(0.34, 0, 0))
    mb.add_box(m_tile, (15.7, 4.85, 0.24), loc=(0, +2.35, roof_z + 0.72), rot=(-0.34, 0, 0))
    # End gable triangles (filled with stepped boxes)
    for side in (-1, 1):
        mb.add_box(m_cream, (0.35, 7.2, 1.1), loc=(side * 7.55, 0.2, roof_z + 0.55))
        mb.add_box(m_cream, (0.35, 4.2, 0.9), loc=(side * 7.55, 0.2, roof_z + 1.35))

    # Raised clerestory monitor with dark louvered windows & glowing interior strip!
    clere_z = roof_z + 1.35
    mb.add_box(m_cream, (13.8, 3.1, 1.05), loc=(0, 0.2, clere_z + 0.52))
    for cy_l in (-1.36, 1.76):
        for lx in (-5.6, -3.9, 3.9, 5.6):
            mb.add_box(m_louver, (1.35, 0.14, 0.68), loc=(lx, cy_l, clere_z + 0.54))
            mb.add_box(m_glow, (1.15, 0.10, 0.18), loc=(lx, cy_l + (-0.03 if cy_l < 0 else 0.03), clere_z + 0.54))
    # Upper clerestory red-tiled pitched roof
    mb.add_box(m_tile, (14.4, 2.25, 0.20), loc=(0, -0.72, clere_z + 1.32), rot=(0.30, 0, 0))
    mb.add_box(m_tile, (14.4, 2.25, 0.20), loc=(0, +1.12, clere_z + 1.32), rot=(-0.30, 0, 0))
    mb.add_box(m_trim, (14.5, 0.24, 0.22), loc=(0, 0.2, clere_z + 1.66))

    # 3. CENTRAL STEPPED SQUARE CLOCK TOWER (Tháp Đồng Hồ) — Iconic Saigon centerpiece!
    # Projecting slightly forward at y = -4.65 .. -1.25
    ty_center = -3.05
    # Lower portal block (w=4.6m, d=3.3m, z = 0.36 .. 5.15m)
    mb.add_arched_opening_wall_segment(
        m_cream, m_trim, m_glow,
        cx=0.0, cy=-4.50, z_bot=wing_z0,
        width=4.65, height=4.78, thickness=0.52,
        arch_w=2.85, arch_h=3.75, axis='Y', glow_inset=0.16
    )
    # Tower body behind front arch
    mb.add_box(m_cream, (4.65, 3.0, 4.78), loc=(0, -2.90, wing_z0 + 2.39))
    # Flanking portal pilasters
    for sx in (-2.12, 2.12):
        mb.add_box(m_trim, (0.48, 0.62, 4.82), loc=(sx, -4.52, wing_z0 + 2.41))
    # Crimson & gold signboard band above main entrance arch ("CHỢ BẾN THÀNH")
    mb.add_box(m_gold, (3.45, 0.14, 0.56), loc=(0, -4.78, wing_z0 + 4.22))
    mb.add_box(m_sign, (3.25, 0.16, 0.42), loc=(0, -4.80, wing_z0 + 4.22))
    # Stepped cornice ledge at top of lower portal
    mb.add_box(m_trim, (5.05, 3.65, 0.26), loc=(0, ty_center, 5.22))

    # Mid Clock Tower shaft (stepped inward: w=3.75m, d=3.20m, z = 5.35 .. 8.25m)
    mb.add_box(m_cream, (3.75, 3.20, 2.95), loc=(0, ty_center, 6.82))
    # Corner pilasters on clock tower shaft
    for sx in (-1.78, 1.78):
        for sy in (ty_center - 1.52, ty_center + 1.52):
            mb.add_box(m_trim, (0.34, 0.34, 3.00), loc=(sx, sy, 6.82))
    # Upper cornice under cupola
    mb.add_box(m_trim, (4.15, 3.60, 0.26), loc=(0, ty_center, 8.34))

    # CRISP ROUND WHITE CLOCK FACE with golden bezel, 12 hour ticks & bold black hands!
    def add_clock_face(cx, cy, cz, normal_axis='-Y', radius=0.98):
        if normal_axis == '-Y':
            rot_cyl = (math.pi * 0.5, 0, 0)
            off = Vector((0, -0.04, 0))
            hand_off = Vector((0, -0.09, 0))
        elif normal_axis == '+X':
            rot_cyl = (0, math.pi * 0.5, 0)
            off = Vector((0.04, 0, 0))
            hand_off = Vector((0.09, 0, 0))
        else:
            rot_cyl = (0, -math.pi * 0.5, 0)
            off = Vector((-0.04, 0, 0))
            hand_off = Vector((-0.09, 0, 0))

        # Golden circular bezel
        mb.add_cyl(m_gold, radius + 0.12, radius + 0.12, 0.12, segs=28, loc=(cx, cy, cz), rot=rot_cyl)
        # Crisp white clock dial
        mb.add_cyl(m_clock_face, radius, radius, 0.10, segs=28, loc=Vector((cx, cy, cz)) + off, rot=rot_cyl)
        # Center gold pin
        mb.add_sphere(m_gold, 0.08, u_segs=8, v_segs=6, loc=Vector((cx, cy, cz)) + hand_off)

        # 12 hour tick marks + crisp black clock hands (10:10 aesthetic!)
        for h_idx in range(12):
            ang = 2.0 * math.pi * h_idx / 12.0
            tick_r = radius * 0.80
            is_cardinal = (h_idx % 3 == 0)
            tl = 0.18 if is_cardinal else 0.11
            tw = 0.065 if is_cardinal else 0.04
            if normal_axis == '-Y':
                tx = cx + tick_r * math.sin(ang)
                tz = cz + tick_r * math.cos(ang)
                mb.add_box(m_clock_hand, (tw, 0.05, tl), loc=(tx, cy - 0.09, tz), rot=(0, ang, 0))
            else:
                sgn = 1.0 if normal_axis == '+X' else -1.0
                ty = cy + tick_r * math.sin(ang)
                tz = cz + tick_r * math.cos(ang)
                mb.add_box(m_clock_hand, (0.05, tw, tl), loc=(cx + sgn * 0.09, ty, tz), rot=(ang, 0, 0))

        # Hour hand (~10 o'clock) & Minute hand (~2 o'clock)
        for hand_ang, hand_len, hand_w in ((-math.radians(60), radius * 0.54, 0.085), (math.radians(55), radius * 0.76, 0.065)):
            if normal_axis == '-Y':
                hx = cx + (hand_len * 0.45) * math.sin(hand_ang)
                hz = cz + (hand_len * 0.45) * math.cos(hand_ang)
                mb.add_box(m_clock_hand, (hand_w, 0.06, hand_len), loc=(hx, cy - 0.11, hz), rot=(0, hand_ang, 0))
            else:
                sgn = 1.0 if normal_axis == '+X' else -1.0
                hy = cy + (hand_len * 0.45) * math.sin(hand_ang)
                hz = cz + (hand_len * 0.45) * math.cos(hand_ang)
                mb.add_box(m_clock_hand, (0.06, hand_w, hand_len), loc=(cx + sgn * 0.11, hy, hz), rot=(hand_ang, 0, 0))

    # Main front clock face (-Y / glTF +Z) + smaller side clock faces for 3/4 visibility
    add_clock_face(0.0, ty_center - 1.60, 6.85, normal_axis='-Y', radius=0.98)
    add_clock_face(+1.88, ty_center, 6.85, normal_axis='+X', radius=0.72)
    add_clock_face(-1.88, ty_center, 6.85, normal_axis='-X', radius=0.72)

    # Red-tiled pyramidal cupola roof on top of clock tower (z = 8.45 .. 10.5m)
    mb.add_vietnamese_curved_roof(
        m_tile, m_trim, m_gold,
        cx=0.0, cy=ty_center, z_base=8.42,
        w_bot=4.35, d_bot=3.80, w_top=0.18, d_top=0.18, height=1.55,
        upturn=0.12, sag=0.08, n_u=6, n_v=4, add_finial=True
    )

    objs = mb.build_objects()
    return finalize_and_export(objs, "cho-ben-thanh.glb", center_xy=True)


# ---------------------------------------------------------------------------
# 5. CỔNG ĐỀN HÙNG — PHONG CHÂU, PHÚ THỌ (W ~13m, D ~8m, H ~10.5m, front +Z)
# ---------------------------------------------------------------------------

def build_den_hung():
    clear_scene()
    mb = MeshBuilder("DenHung")

    m_stone = make_mat("DH_Stone", "#9C978C", roughness=0.80)
    m_stone_dark = make_mat("DH_StoneDark", "#747066", roughness=0.84)
    m_ochre = make_mat("DH_OchreWall", "#E2B45A", roughness=0.66)
    m_ochre_trim = make_mat("DH_OchreTrim", "#F2D694", roughness=0.60)
    m_lacquer = make_mat("DH_RedLacquer", "#A61E18", roughness=0.38)
    m_tile = make_mat("DH_Terracotta", "#AD3824", roughness=0.62)
    m_ridge = make_mat("DH_RidgePlaster", "#EDE3CC", roughness=0.65)
    m_gold = make_mat("DH_Gold", "#E8B738", roughness=0.25, metallic=0.82)
    m_bronze = make_mat("DH_Bronze", "#6E522B", roughness=0.42, metallic=0.75)
    m_glow = make_mat("DH_WarmLantern", "#FFD982", roughness=0.25, emission_hex="#FFA82B", emission_strength=2.3)

    # 1. Broad stepped stone terrace & grand staircase (footprint ~12.8m x 7.8m)
    terr_z = 1.75
    # Main stone terrace platform under the triple gate (y = -1.6 .. +3.4)
    mb.add_box(m_stone, (12.6, 5.0, terr_z), loc=(0, 0.9, terr_z * 0.5))
    mb.add_box(m_stone_dark, (12.8, 5.2, 0.22), loc=(0, 0.9, terr_z - 0.08))

    # Flanking front stone retaining walls on left & right of central staircase
    for sx in (-4.8, 4.8):
        mb.add_box(m_stone, (3.0, 2.3, terr_z), loc=(sx, -2.75, terr_z * 0.5))
        mb.add_box(m_stone_dark, (3.1, 2.4, 0.20), loc=(sx, -2.75, terr_z - 0.08))

    # Broad central stone staircase (width 6.4m, 9 steps from y = -3.9 to -1.6)
    n_steps = 9
    y_st0, y_st1 = -3.90, -1.60
    sd = (y_st1 - y_st0) / n_steps
    sh = terr_z / n_steps
    for i in range(n_steps):
        sy = y_st0 + (i + 0.5) * sd
        sz = (i + 1) * sh
        mb.add_box(m_stone, (6.5, sd + 0.04, sz), loc=(0, sy, sz * 0.5))

    # Sculpted stone dragon-balustrades flanking the grand staircase (rồng đá chầu bậc)
    for sx in (-3.32, 3.32):
        # Stepped stone rail base
        pts_base = []
        pts_dragon = []
        for i in range(n_steps + 1):
            t = i / n_steps
            yy = y_st0 + t * (y_st1 - y_st0)
            zz = t * terr_z
            pts_base.append(Vector((sx, yy, zz + 0.35)))
            # Sinuous undulating dragon back resting atop the balustrade
            pts_dragon.append(Vector((sx, yy, zz + 0.68 + 0.14 * math.sin(t * 2.5 * math.pi))))
        mb.add_tube_along_points(m_stone_dark, pts_base, 0.26, segs=6, cap=True, smooth=False)
        mb.add_tube_along_points(m_stone, pts_dragon, 0.22, segs=8, cap=True, smooth=True)
        # Carved stone dragon head at bottom of staircase
        mb.add_box(m_stone, (0.48, 0.62, 0.52), loc=(sx, y_st0 - 0.12, 0.62))
        mb.add_sphere(m_stone_dark, 0.22, u_segs=8, v_segs=6, loc=(sx, y_st0 - 0.38, 0.72))

    # Ceremonial bronze incense burner (lư hương) centered in front of central portal
    mb.add_cyl(m_stone_dark, 0.55, 0.48, 0.28, segs=12, loc=(0, -1.25, terr_z + 0.14))
    mb.add_cyl(m_bronze, 0.34, 0.44, 0.58, segs=12, loc=(0, -1.25, terr_z + 0.56))
    mb.add_sphere(m_glow, 0.16, u_segs=8, v_segs=6, loc=(0, -1.25, terr_z + 0.90))

    # 2. Monumental Ochre-Yellow Triple Gate (Tam Quan Đền Hùng) on terrace
    gz0 = terr_z
    gate_d = 2.65
    gate_y = 0.65

    # Central grand arched portal (width 4.4m, height 3.95m, arch 2.35m x 3.25m)
    mb.add_arched_opening_wall_segment(
        m_ochre, m_lacquer, m_glow,
        cx=0.0, cy=gate_y, z_bot=gz0,
        width=4.45, height=3.95, thickness=gate_d,
        arch_w=2.35, arch_h=3.20, axis='Y', glow_inset=0.22
    )
    # Symmetrical left & right smaller arched portals (width 2.85m, height 3.55m)
    for side in (-1, 1):
        cx = side * 3.62
        mb.add_arched_opening_wall_segment(
            m_ochre, m_lacquer, m_glow,
            cx=cx, cy=gate_y, z_bot=gz0,
            width=2.85, height=3.55, thickness=gate_d - 0.30,
            arch_w=1.45, arch_h=2.55, axis='Y', glow_inset=0.20
        )
        # Decorative ochre relief pilasters between & outside arches
        mb.add_box(m_ochre_trim, (0.38, gate_d + 0.16, 4.02), loc=(side * 2.22, gate_y, gz0 + 2.01))
        mb.add_box(m_ochre_trim, (0.42, gate_d - 0.10, 3.62), loc=(side * 5.02, gate_y, gz0 + 1.81))

    # Red-and-gold horizontal ceremonial plaque ("CAO SƠN CẢNH HÀNH") above central arch
    mb.add_box(m_gold, (2.75, 0.16, 0.62), loc=(0, gate_y - gate_d * 0.5 - 0.06, gz0 + 3.58))
    mb.add_box(m_lacquer, (2.52, 0.18, 0.46), loc=(0, gate_y - gate_d * 0.5 - 0.08, gz0 + 3.58))

    # Flanking tall ceremonial gate pillars (trụ biểu) with glowing lotus lanterns
    for side in (-1, 1):
        px = side * 5.75
        mb.add_box(m_stone_dark, (0.82, 0.82, 0.45), loc=(px, gate_y - 0.65, gz0 + 0.22))
        mb.add_box(m_ochre, (0.62, 0.62, 3.45), loc=(px, gate_y - 0.65, gz0 + 2.15))
        mb.add_box(m_ochre_trim, (0.76, 0.76, 0.22), loc=(px, gate_y - 0.65, gz0 + 3.92))
        # Glowing stone lantern box (lồng đèn trụ biểu)
        mb.add_box(m_glow, (0.48, 0.48, 0.55), loc=(px, gate_y - 0.65, gz0 + 4.30))
        mb.add_cyl(m_ochre_trim, 0.46, 0.08, 0.52, segs=4, loc=(px, gate_y - 0.65, gz0 + 4.82), rot=(0, 0, math.pi * 0.25))
        mb.add_sphere(m_gold, 0.12, u_segs=8, v_segs=6, loc=(px, gate_y - 0.65, gz0 + 5.15))

    # 3. 2-TIER SWEEPING UPTURNED TERRACOTTA VIETNAMESE ROOFS
    # Lower tier roof spanning full triple-gate width (z = 5.45 .. 7.25m)
    mb.add_vietnamese_curved_roof(
        m_tile, m_ridge, m_gold,
        cx=0.0, cy=gate_y, z_base=gz0 + 3.68,
        w_bot=11.95, d_bot=4.35, w_top=7.40, d_top=1.75, height=1.55,
        upturn=0.58, sag=0.22, n_u=10, n_v=5, add_finial=False
    )

    # Upper tier pavilion (chồng diêm) with glowing red-lacquered clerestory windows
    up_z0 = gz0 + 5.15
    mb.add_box(m_ochre, (6.45, 2.15, 1.38), loc=(0, gate_y, up_z0 + 0.69))
    for wx in (-2.0, 0.0, 2.0):
        for wy in (gate_y - 1.09, gate_y + 1.09):
            mb.add_box(m_lacquer, (1.35, 0.10, 0.92), loc=(wx, wy, up_z0 + 0.72))
            mb.add_box(m_glow, (1.10, 0.12, 0.72), loc=(wx, wy, up_z0 + 0.72))
    # Upper cornice
    mb.add_box(m_ochre_trim, (6.80, 2.45, 0.20), loc=(0, gate_y, up_z0 + 1.42))

    # Upper tier sweeping upturned terracotta roof + gilded ridge ornaments (reaching ~10.5m!)
    mb.add_vietnamese_curved_roof(
        m_tile, m_ridge, m_gold,
        cx=0.0, cy=gate_y, z_base=up_z0 + 1.44,
        w_bot=8.20, d_bot=3.75, w_top=4.60, d_top=0.22, height=1.55,
        upturn=0.62, sag=0.24, n_u=8, n_v=5, add_finial=True
    )

    objs = mb.build_objects()
    return finalize_and_export(objs, "den-hung.glb", center_xy=True)


# ---------------------------------------------------------------------------
# Studio Contact-Sheet Preview Render (All 5 Exported GLBs side-by-side!)
# ---------------------------------------------------------------------------

def render_contact_sheet(exports):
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
    scene.render.resolution_y = 960
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = PREVIEW_PATH

    world = bpy.data.worlds.new("StudioPreviewWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = hex_to_linear("#1E263B")
        bg.inputs["Strength"].default_value = 0.85

    # Crisp warm sunlight key + cool sky fill
    sun_d = bpy.data.lights.new("SunKey", type='SUN')
    sun_d.energy = 3.4
    sun_d.color = (1.0, 0.93, 0.82)
    sun_o = bpy.data.objects.new("SunKey", sun_d)
    scene.collection.objects.link(sun_o)
    sun_o.rotation_euler = Euler((math.radians(48), math.radians(12), math.radians(-30)), 'XYZ')

    fill_d = bpy.data.lights.new("SkyFill", type='AREA')
    fill_d.energy = 8500.0
    fill_d.size = 45.0
    fill_d.color = (0.72, 0.84, 1.0)
    fill_o = bpy.data.objects.new("SkyFill", fill_d)
    scene.collection.objects.link(fill_o)
    fill_o.location = Vector((-28, -32, 26))
    fill_o.rotation_euler = Euler((math.radians(52), 0, math.radians(-38)), 'XYZ')

    # Studio floor
    bm_f = bmesh.new()
    bmesh.ops.create_grid(bm_f, x_segments=1, y_segments=1, size=90.0)
    mesh_f = bpy.data.meshes.new("StudioFloor")
    bm_f.to_mesh(mesh_f)
    bm_f.free()
    obj_f = bpy.data.objects.new("StudioFloor", mesh_f)
    scene.collection.objects.link(obj_f)
    obj_f.data.materials.append(make_mat("StudioFloorMat", "#20283A", roughness=0.78))
    obj_f.location = Vector((0, 0, -0.02))

    # Arrange all 5 imported GLBs in a crisp, unobstructed 2-row studio showcase!
    placements = {
        "chua-mot-cot.glb":  (Vector((-16.5,  14.0, 0.0)), math.radians(-20)),
        "thap-rua.glb":      (Vector(( -1.5,  14.0, 0.0)), math.radians(-16)),
        "den-hung.glb":      (Vector(( 15.5,  14.5, 0.0)), math.radians(-15)),
        "cau-rong.glb":      (Vector((-11.5,  -7.5, 0.0)), math.radians(65)),
        "cho-ben-thanh.glb": (Vector(( 12.5,  -9.5, 0.0)), math.radians(-18)),
    }

    for exp in exports:
        fname = exp["file"]
        pos, rot_z = placements[fname]
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=exp["path"])
        added = [o for o in bpy.data.objects if o not in before]
        # Create parent empty to position & rotate imported GLB cleanly
        parent = bpy.data.objects.new(f"Showcase_{fname}", None)
        scene.collection.objects.link(parent)
        parent.location = pos
        parent.rotation_euler = Euler((0, 0, rot_z), 'XYZ')
        for o in added:
            if o.parent is None:
                o.parent = parent

    # Elevated 3/4 wide showcase camera framing all 5 landmarks clearly
    cam_d = bpy.data.cameras.new("ShowcaseCam")
    cam_d.lens = 38.0
    cam_d.clip_end = 500.0
    cam_o = bpy.data.objects.new("ShowcaseCam", cam_d)
    scene.collection.objects.link(cam_o)
    scene.camera = cam_o

    cam_pos = Vector((0.5, -52.0, 26.5))
    target = Vector((0.5, 3.0, 3.8))
    cam_o.location = cam_pos
    cam_o.rotation_euler = (target - cam_pos).to_track_quat('-Z', 'Y').to_euler()

    bpy.ops.render.render(write_still=True)
    print(f"[PREVIEW] Rendered 5-landmark contact sheet -> {PREVIEW_PATH}")


def main():
    exports = [
        build_chua_mot_cot(),
        build_thap_rua(),
        build_cau_rong(),
        build_cho_ben_thanh(),
        build_den_hung(),
    ]
    render_contact_sheet(exports)


if __name__ == "__main__":
    main()
