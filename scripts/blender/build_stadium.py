"""
Blender 5.3 Architectural Hero Asset Modeler for "Bon Bon Chở Tết".
Builds:
  public/models/trong-dong-stadium.glb — Sân Vận Động Trống Đồng
  A modern-mythic Vietnamese circular stadium shaped like an ancient Đông Sơn Bronze Drum.

Coordinate convention (Blender Z-up -> glTF Y-up with export_yup=True):
  Blender +X -> glTF +X
  Blender +Z -> glTF +Y (Up, base at Y=0)
  Blender -Y -> glTF +Z (Front Entrance Portal direction)

Geometry & Clearance Spec:
  - Outer Diameter: ~34.0m (radius 17.0m)
  - Inner Field Clear Radius: 11.6m (>= 11.5m so 14m trong-dong.glb fits cleanly)
  - Inner Oculus Open Sky Radius: 11.5m
  - Total Height: ~11.5m (top of 8 angled stadium floodlight pylons)
  - Front Entrance Portal (+Z in glTF / -Y in Blender):
      Angular gap +/-22.5 deg exterior, +/-28 deg interior grandstands
      Clear width >= 11.0m (>= 10m required), clear height >= 8.2m (>= 7.5m required)
"""

import bpy
import bmesh
import math
import os
from mathutils import Vector, Matrix, Euler

OUTPUT_DIR = r"d:\Tết Âm\public\models"
GLB_NAME = "trong-dong-stadium.glb"
PREVIEW_PATH = r"C:\Users\PC\.gemini\antigravity\brain\d607535b-a78b-46c7-a3f7-b3753790084d\scratch\preview-stadium.png"
FALLBACK_PREVIEW_PATH = r"C:\Users\PC\.gemini\antigravity\brain\e972ab89-d875-471f-a929-e60efe2ff3a2\scratch\preview-stadium.png"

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


def make_mat(name, color_hex, roughness=0.45, metallic=0.0, emission_hex=None, emission_strength=0.0):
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
            bsdf.inputs["Specular IOR Level"].default_value = 0.45
        if emission_hex and emission_strength > 0.0:
            if "Emission Color" in bsdf.inputs:
                bsdf.inputs["Emission Color"].default_value = hex_to_linear(emission_hex)
            if "Emission Strength" in bsdf.inputs:
                bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def polar_xy(r, theta):
    """theta = 0 points along Blender -Y (glTF +Z front entrance)."""
    return (r * math.sin(theta), -r * math.cos(theta))


def radial_vec(theta):
    return Vector((math.sin(theta), -math.cos(theta), 0.0))


def tangent_vec(theta):
    return Vector((math.cos(theta), math.sin(theta), 0.0))


def drum_outer_radius(z):
    """
    Iconic Đông Sơn Bronze Drum hourglass profile (radius in meters vs height z in 0..9.6m):
      - Flared base plinth (z=0 -> 16.9m)
      - Pinched mid-waist (z=4.2 -> 15.15m)
      - Swelling upper shoulder (z=8.4 -> 16.85m)
      - Flared upper rim (z=9.5 -> 17.0m, 34.0m outer diameter)
    """
    t = max(0.0, min(1.0, z / 9.5))
    # Smooth piecewise cubic-like hourglass curve
    if t < 0.44:
        # Base flare pinching into waist
        u = t / 0.44
        s = u * u * (3.0 - 2.0 * u)
        return 16.90 * (1.0 - s) + 15.15 * s
    elif t < 0.88:
        # Waist swelling boldly to upper shoulder
        u = (t - 0.44) / 0.44
        s = u * u * (3.0 - 2.0 * u)
        return 15.15 * (1.0 - s) + 16.85 * s
    else:
        # Upper shoulder to flared rim
        u = (t - 0.88) / 0.12
        s = u * u * (3.0 - 2.0 * u)
        return 16.85 * (1.0 - s) + 17.00 * s


class MaterialMeshBuilder:
    """Accumulates bmesh geometry grouped by material for compact GLBs & minimal draw calls."""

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
        m = Matrix.Translation(Vector(loc)) @ Euler(rot, 'XYZ').to_matrix().to_4x4() @ Matrix.Diagonal((size[0], size[1], size[2], 1.0))
        bmesh.ops.create_cube(bm, size=1.0, matrix=m)

    def add_quad_prism(self, mat, p0, p1, p2, p3, q0, q1, q2, q3, smooth=False):
        """Adds a closed 8-vertex hexahedron from bottom quad p0..p3 to top quad q0..q3."""
        bm = self.get_bm(mat, smooth)
        vs = [bm.verts.new(Vector(p)) for p in (p0, p1, p2, p3, q0, q1, q2, q3)]
        faces = [
            (0, 3, 2, 1),
            (4, 5, 6, 7),
            (0, 1, 5, 4),
            (1, 2, 6, 5),
            (2, 3, 7, 6),
            (3, 0, 4, 7),
        ]
        for f in faces:
            try:
                bm.faces.new([vs[i] for i in f])
            except ValueError:
                pass

    def add_revolved_profile(self, mat, profile_rz, theta_start, theta_end, segs, closed_ring=False, cap_ends=True, smooth=False):
        """
        Sweeps a closed 2D (r, z) polygon around the Z-axis from theta_start to theta_end.
        profile_rz: list of (r, z) tuples forming a closed loop (CCW or CW, normals auto-recalc).
        """
        bm = self.get_bm(mat, smooth)
        n_prof = len(profile_rz)
        rings = []
        n_steps = segs if closed_ring else segs + 1

        for i in range(n_steps):
            u = i / float(segs)
            th = theta_start + (theta_end - theta_start) * u
            ring = []
            for r, z in profile_rz:
                x, y = polar_xy(r, th)
                ring.append(bm.verts.new(Vector((x, y, z))))
            rings.append(ring)

        for i in range(segs):
            rA = rings[i]
            rB = rings[(i + 1) % n_steps] if closed_ring else rings[i + 1]
            for j in range(n_prof):
                jn = (j + 1) % n_prof
                try:
                    bm.faces.new([rA[j], rB[j], rB[jn], rA[jn]])
                except ValueError:
                    pass

        if not closed_ring and cap_ends and n_prof >= 3:
            try:
                bm.faces.new(list(reversed(rings[0])))
            except ValueError:
                pass
            try:
                bm.faces.new(rings[-1])
            except ValueError:
                pass

    def add_rib_strip(self, mat, cross_sections, smooth=False):
        """
        Sweeps a sequence of 3D vertex loops (all same length) into a closed lofted rib/pylon.
        cross_sections: list of list of Vector.
        """
        bm = self.get_bm(mat, smooth)
        n_sec = len(cross_sections)
        n_pts = len(cross_sections[0])
        loops = [[bm.verts.new(v) for v in sec] for sec in cross_sections]

        for i in range(n_sec - 1):
            lA = loops[i]
            lB = loops[i + 1]
            for j in range(n_pts):
                jn = (j + 1) % n_pts
                try:
                    bm.faces.new([lA[j], lA[jn], lB[jn], lB[j]])
                except ValueError:
                    pass

        try:
            bm.faces.new(list(reversed(loops[0])))
        except ValueError:
            pass
        try:
            bm.faces.new(loops[-1])
        except ValueError:
            pass

    def add_oriented_box(self, mat, center, axis_r, axis_t, axis_z, size_r, size_t, size_z, smooth=False):
        """Adds a box aligned to local orthonormal frame (axis_r, axis_t, axis_z)."""
        c = Vector(center)
        ar = Vector(axis_r).normalized() * (size_r * 0.5)
        at = Vector(axis_t).normalized() * (size_t * 0.5)
        az = Vector(axis_z).normalized() * (size_z * 0.5)
        p0 = c - ar - at - az
        p1 = c + ar - at - az
        p2 = c + ar + at - az
        p3 = c - ar + at - az
        q0 = c - ar - at + az
        q1 = c + ar - at + az
        q2 = c + ar + at + az
        q3 = c - ar + at + az
        self.add_quad_prism(mat, p0, p1, p2, p3, q0, q1, q2, q3, smooth=smooth)

    def build_objects(self):
        objs = []
        for (mat_name, is_smooth), (mat, bm, smooth_flag) in self.buckets.items():
            if len(bm.verts) == 0:
                bm.free()
                continue
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            mesh = bpy.data.meshes.new(f"{self.prefix}_{mat_name}{'_sm' if smooth_flag else ''}")
            bm.normal_update()
            bm.to_mesh(mesh)
            bm.free()
            if smooth_flag:
                for p in mesh.polygons:
                    p.use_smooth = True
            obj = bpy.data.objects.new(mesh.name, mesh)
            bpy.context.scene.collection.objects.link(obj)
            obj.data.materials.append(mat)
            objs.append(obj)
        return objs


# ---------------------------------------------------------------------------
# Build Sân Vận Động Trống Đồng
# ---------------------------------------------------------------------------

def build_stadium():
    clear_scene()
    b = MaterialMeshBuilder("TrongDongStadium")

    # Rich Vietnamese Bronze Drum & Warm Imperial Night Palette (zero external textures)
    m_bronze      = make_mat("AntiqueBronze",  "#4D351E", roughness=0.38, metallic=0.78)
    m_patina      = make_mat("PatinaBronze",   "#2C473E", roughness=0.50, metallic=0.52)
    m_gold        = make_mat("ImperialGold",   "#DFA83A", roughness=0.25, metallic=0.86)
    m_copper      = make_mat("BurnishedCopper","#9D5726", roughness=0.32, metallic=0.80)
    m_basalt      = make_mat("DarkBasalt",     "#1D1B22", roughness=0.74, metallic=0.14)
    m_red         = make_mat("FestiveRed",     "#A31E21", roughness=0.46, metallic=0.08)
    m_amber_wall  = make_mat("WarmAmberGlass", "#F2A83B", roughness=0.20, metallic=0.10, emission_hex="#FFA838", emission_strength=1.55)
    m_concourse   = make_mat("ConcourseGlow",  "#FFD480", roughness=0.20, metallic=0.05, emission_hex="#FFC752", emission_strength=2.40)
    m_flood_glow  = make_mat("FloodlightGlow", "#FFF5DC", roughness=0.10, metallic=0.00, emission_hex="#FFF2CC", emission_strength=4.80)

    # Angular bounds for the open front entrance portal (+Z in glTF / -Y in Blender, theta = 0)
    # Exterior shell opens +/-23.5 deg (at r=15.1m waist -> chord = 12.04m clear!)
    # Interior grandstands open +/-29.0 deg (at r=11.6m -> chord = 11.25m clear!)
    EXT_GAP = math.radians(23.5)
    INT_GAP = math.radians(29.0)
    EXT_START = EXT_GAP
    EXT_END = 2.0 * math.pi - EXT_GAP
    INT_START = INT_GAP
    INT_END = 2.0 * math.pi - INT_GAP

    # -----------------------------------------------------------------------
    # 1. Foundation Plinth & Flared Base Drum Foot (Chân trống)
    # -----------------------------------------------------------------------
    plinth_profile = [
        (14.80, 0.00),
        (17.00, 0.00),
        (16.95, 0.45),
        (16.75, 0.65),
        (15.20, 0.65),
        (14.80, 0.40),
    ]
    b.add_revolved_profile(m_basalt, plinth_profile, EXT_START, EXT_END, segs=44, closed_ring=False, cap_ends=True, smooth=True)

    # Bright gold base molding band sitting atop plinth
    base_trim = [
        (16.55, 0.58),
        (16.82, 0.58),
        (16.74, 0.88),
        (16.48, 0.88),
    ]
    b.add_revolved_profile(m_gold, base_trim, EXT_START, EXT_END, segs=44, closed_ring=False, cap_ends=True, smooth=True)

    # -----------------------------------------------------------------------
    # 2. Recessed Illuminated Warm-Amber Curtain Wall (Hourglass Drum Shell)
    # -----------------------------------------------------------------------
    # Build vertical hourglass profile sampled at 10 heights from z=0.65 to z=9.15
    z_samples = [0.65, 1.50, 2.40, 3.30, 4.20, 5.10, 6.00, 7.00, 8.10, 9.15]
    outer_pts = [(drum_outer_radius(z) - 0.52, z) for z in z_samples]
    inner_pts = [(drum_outer_radius(z) - 0.88, z) for z in reversed(z_samples)]
    curtain_profile = outer_pts + inner_pts
    b.add_revolved_profile(m_amber_wall, curtain_profile, EXT_START, EXT_END, segs=44, closed_ring=False, cap_ends=True, smooth=True)

    # Dark bronze structural horizontal mullions across the amber curtain wall
    for zm in (1.45, 3.35, 4.75, 7.25):
        rm = drum_outer_radius(zm) - 0.46
        mullion_prof = [
            (rm - 0.14, zm - 0.09),
            (rm + 0.06, zm - 0.09),
            (rm + 0.06, zm + 0.09),
            (rm - 0.14, zm + 0.09),
        ]
        b.add_revolved_profile(m_bronze, mullion_prof, EXT_START, EXT_END, segs=44, closed_ring=False, cap_ends=True, smooth=False)

    # -----------------------------------------------------------------------
    # 3. 32 Sculpted Antique-Gold & Bronze External Vertical Louver Ribs
    # -----------------------------------------------------------------------
    # 32-rib rhythm (11.25 deg spacing); 4 front ribs skipped for the wide +Z portal,
    # leaving 28 full sculpted ribs around the drum + 2 grand portal pylons at +/-22.5 deg!
    n_ribs = 32
    rib_z_levels = [0.00, 0.70, 1.80, 3.00, 4.20, 5.40, 6.60, 7.80, 8.85, 9.55]

    for i in range(n_ribs):
        th = (i + 0.5) * (2.0 * math.pi / n_ribs)
        # Normalize angle to [-pi, pi]
        th_norm = ((th + math.pi) % (2.0 * math.pi)) - math.pi
        if abs(th_norm) < EXT_GAP - math.radians(1.5):
            continue

        rv = radial_vec(th)
        tv = tangent_vec(th)

        # Bronze inner structural fin body
        bronze_secs = []
        gold_secs = []
        for z in rib_z_levels:
            r_out = drum_outer_radius(z)
            r_in = r_out - 0.78
            # Taper width subtly at mid-waist for sculpted elegance
            w_back = 0.24
            w_front = 0.14
            center_base = rv * r_in + Vector((0, 0, z))
            center_mid = rv * (r_out - 0.16) + Vector((0, 0, z))
            center_tip = rv * (r_out + 0.06) + Vector((0, 0, z))

            bronze_secs.append([
                center_base - tv * w_back,
                center_mid - tv * (w_front + 0.03),
                center_mid + tv * (w_front + 0.03),
                center_base + tv * w_back,
            ])
            # Bright Imperial Gold leading outer edge blade
            gold_secs.append([
                center_mid - tv * w_front,
                center_tip - tv * (w_front * 0.55),
                center_tip + tv * (w_front * 0.55),
                center_mid + tv * w_front,
            ])

        b.add_rib_strip(m_bronze, bronze_secs, smooth=False)
        b.add_rib_strip(m_gold, gold_secs, smooth=False)

    # -----------------------------------------------------------------------
    # 4. Three Horizontal Incised Bronze & Patina Geometric Bands (Hoa văn Trống Đồng)
    # -----------------------------------------------------------------------
    band_specs = [
        # (z_bot, z_top, r_extra, n_motifs, motif_style)
        (2.05, 2.75, 0.18, 56, "diamond"),
        (5.55, 6.35, 0.22, 64, "chevron"),
        (8.40, 9.18, 0.24, 64, "dentil"),
    ]
    for z0, z1, r_ext, n_motifs, style in band_specs:
        zm = 0.5 * (z0 + z1)
        r0 = drum_outer_radius(z0)
        r1 = drum_outer_radius(z1)
        rm = drum_outer_radius(zm)

        # Patina bronze recessed frieze backing
        frieze_prof = [
            (r0 - 0.30, z0),
            (r0 + r_ext * 0.45, z0),
            (r1 + r_ext * 0.45, z1),
            (r1 - 0.30, z1),
        ]
        b.add_revolved_profile(m_patina, frieze_prof, EXT_START, EXT_END, segs=44, closed_ring=False, cap_ends=True, smooth=True)

        # Raised Imperial Gold upper & lower molding rails
        for zr, rr in ((z0 + 0.07, r0), (z1 - 0.07, r1)):
            rail_prof = [
                (rr - 0.12, zr - 0.08),
                (rr + r_ext + 0.06, zr - 0.07),
                (rr + r_ext + 0.06, zr + 0.07),
                (rr - 0.12, zr + 0.08),
            ]
            b.add_revolved_profile(m_gold, rail_prof, EXT_START, EXT_END, segs=44, closed_ring=False, cap_ends=True, smooth=True)

        # Incised geometric relief motifs around the exterior band
        for k in range(n_motifs):
            th = (k + 0.5) * (2.0 * math.pi / n_motifs)
            th_norm = ((th + math.pi) % (2.0 * math.pi)) - math.pi
            if abs(th_norm) < EXT_GAP + math.radians(1.5):
                continue
            rv = radial_vec(th)
            tv = tangent_vec(th)
            zv = Vector((0, 0, 1))
            pos = rv * (rm + r_ext * 0.68) + Vector((0, 0, zm))

            if style == "diamond":
                # Rotated 45-deg diamond lozenge boss
                d1 = (tv + zv).normalized()
                d2 = (zv - tv).normalized()
                b.add_oriented_box(m_gold, pos, rv, d1, d2, 0.16, 0.32, 0.32)
            elif style == "chevron":
                # Alternating V-chevron bars evoking Đông Sơn sawtooth motifs
                tilt = 0.55 if (k % 2 == 0) else -0.55
                d1 = (tv * math.cos(tilt) + zv * math.sin(tilt)).normalized()
                d2 = (-tv * math.sin(tilt) + zv * math.cos(tilt)).normalized()
                b.add_oriented_box(m_gold, pos, rv, d1, d2, 0.18, 0.44, 0.12)
            else:
                # Upper cornice dentil blocks
                b.add_oriented_box(m_copper, pos, rv, tv, zv, 0.22, 0.34, 0.46)

    # -----------------------------------------------------------------------
    # 5. Four Iconic Đông Sơn Bronze Drum Side Handle Loops (Quai trống)
    # -----------------------------------------------------------------------
    for deg in (58.0, -58.0, 122.0, -122.0):
        th = math.radians(deg)
        rv = radial_vec(th)
        tv = tangent_vec(th)
        # Paired vertical bronze loop handles flanking the mid-waist (z=3.4 to 5.4)
        for side_off in (-0.42, 0.42):
            handle_secs = []
            n_h = 8
            for s in range(n_h + 1):
                u = s / float(n_h)
                z = 3.30 + u * 2.20
                arch_out = math.sin(u * math.pi) * 0.92
                r_base = drum_outer_radius(z) - 0.10 + arch_out
                c = rv * r_base + tv * side_off + Vector((0, 0, z))
                # Handle cross-section
                hw = 0.11
                hd = 0.14
                handle_secs.append([
                    c - rv * hd - tv * hw,
                    c + rv * hd - tv * hw,
                    c + rv * hd + tv * hw,
                    c - rv * hd + tv * hw,
                ])
            b.add_rib_strip(m_copper, handle_secs, smooth=False)

    # -----------------------------------------------------------------------
    # 6. Grand Front Entrance Portal (+Z in glTF / -Y in Blender)
    #    Clear width >= 11.0m, Clear height >= 8.2m!
    # -----------------------------------------------------------------------
    for sign in (-1.0, 1.0):
        th_p = sign * EXT_GAP
        rv = radial_vec(th_p)
        tv = tangent_vec(th_p) * sign  # points outward away from portal opening

        # Monumental tapered Portal Jamb Pylon (z = 0.0 to 10.2m)
        pylon_z = [0.00, 0.60, 2.20, 4.20, 6.20, 8.30, 9.55, 10.15]
        pylon_secs = []
        gold_trim_secs = []
        for z in pylon_z:
            r_out = drum_outer_radius(min(z, 9.5)) + 0.35
            r_in = r_out - 1.75
            w_out = 0.95 if z < 0.7 else (0.72 if z < 8.4 else 0.88)
            p_in_a = rv * r_in + Vector((0, 0, z))
            p_in_b = rv * r_in + tv * w_out + Vector((0, 0, z))
            p_out_b = rv * r_out + tv * w_out + Vector((0, 0, z))
            p_out_a = rv * r_out + Vector((0, 0, z))
            pylon_secs.append([p_in_a, p_out_a, p_out_b, p_in_b])

            # Bright gold inner portal edge framing the entrance opening
            g_a = rv * (r_in - 0.08) - tv * 0.06 + Vector((0, 0, z))
            g_b = rv * (r_out + 0.12) - tv * 0.06 + Vector((0, 0, z))
            g_c = rv * (r_out + 0.12) + tv * 0.18 + Vector((0, 0, z))
            g_d = rv * (r_in - 0.08) + tv * 0.18 + Vector((0, 0, z))
            gold_trim_secs.append([g_a, g_b, g_c, g_d])

        b.add_rib_strip(m_bronze, pylon_secs, smooth=False)
        b.add_rib_strip(m_gold, gold_trim_secs, smooth=False)

        # Vertical warm-amber lantern slit on front face of each portal pylon
        for z_lit in (2.2, 4.6, 7.0):
            r_lit = drum_outer_radius(z_lit) + 0.36
            c_lit = rv * r_lit + tv * 0.38 + Vector((0, 0, z_lit))
            b.add_oriented_box(m_concourse, c_lit, rv, tv, Vector((0, 0, 1)), 0.16, 0.22, 1.55)

    # High Sweeping Portal Archway / Lintel spanning across theta in [-EXT_GAP, +EXT_GAP]
    # Bottom edge at z = 8.40m (arching up to z = 9.05m at center!) -> >= 8.4m clear height!
    n_arch = 16
    arch_bronze_secs = []
    arch_gold_secs = []
    arch_glow_secs = []
    for i in range(n_arch + 1):
        u = i / float(n_arch)
        th = -EXT_GAP + (2.0 * EXT_GAP) * u
        arch_lift = math.sin(u * math.pi) * 0.65
        z_bot = 8.35 + arch_lift
        z_top = 9.85 + arch_lift * 0.55
        rv = radial_vec(th)
        r_out = 17.05
        r_in = 15.25

        arch_bronze_secs.append([
            rv * r_in + Vector((0, 0, z_bot)),
            rv * r_out + Vector((0, 0, z_bot)),
            rv * r_out + Vector((0, 0, z_top)),
            rv * r_in + Vector((0, 0, z_top)),
        ])
        # Sculpted gold crown fascia on front edge of portal arch
        arch_gold_secs.append([
            rv * (r_out - 0.05) + Vector((0, 0, z_bot - 0.08)),
            rv * (r_out + 0.28) + Vector((0, 0, z_bot - 0.08)),
            rv * (r_out + 0.32) + Vector((0, 0, z_top + 0.14)),
            rv * (r_out - 0.05) + Vector((0, 0, z_top + 0.14)),
        ])
        # Underside warm LED welcome soffit strip
        arch_glow_secs.append([
            rv * (r_out - 0.95) + Vector((0, 0, z_bot - 0.06)),
            rv * (r_out - 0.55) + Vector((0, 0, z_bot - 0.06)),
            rv * (r_out - 0.55) + Vector((0, 0, z_bot + 0.02)),
            rv * (r_out - 0.95) + Vector((0, 0, z_bot + 0.02)),
        ])

    b.add_rib_strip(m_bronze, arch_bronze_secs, smooth=False)
    b.add_rib_strip(m_gold, arch_gold_secs, smooth=False)
    b.add_rib_strip(m_concourse, arch_glow_secs, smooth=False)

    # Central Stylized Đông Sơn Sunburst Medallion (Mặt trời Trống Đồng) atop the Portal Arch
    med_center = Vector((0.0, -17.32, 9.75))
    # Central glowing solar boss
    bm_g = b.get_bm(m_gold, True)
    xform_disc = Matrix.Translation(med_center) @ Euler((math.radians(90), 0, 0), 'XYZ').to_matrix().to_4x4()
    bmesh.ops.create_cone(bm_g, cap_ends=True, cap_tris=False, segments=16, radius1=0.72, radius2=0.58, depth=0.26, matrix=xform_disc)
    bm_glow = b.get_bm(m_concourse, True)
    xform_core = Matrix.Translation(med_center + Vector((0, -0.10, 0))) @ Euler((math.radians(90), 0, 0), 'XYZ').to_matrix().to_4x4()
    bmesh.ops.create_cone(bm_glow, cap_ends=True, cap_tris=False, segments=16, radius1=0.38, radius2=0.34, depth=0.14, matrix=xform_core)

    # 12 Crisp Sunburst Rays around the portal medallion
    for r_idx in range(12):
        ang = r_idx * (2.0 * math.pi / 12.0)
        ray_dir = Vector((math.cos(ang), 0.0, math.sin(ang)))
        ray_perp = Vector((-math.sin(ang), 0.0, math.cos(ang)))
        ray_pos = med_center + ray_dir * 1.05
        b.add_oriented_box(m_gold, ray_pos, Vector((0, -1, 0)), ray_dir, ray_perp, 0.14, 0.62, 0.14)

    # -----------------------------------------------------------------------
    # 7. Interior Stepped Circular Tiered Grandstands (Khán đài vòng cung)
    #    Inner clear radius = 11.6m (>= 11.5m!), open across +/-28.5 deg at +Z!
    # -----------------------------------------------------------------------
    # 7a. Arena Inner Perimeter Wall (r = 11.60m, z = 0.0 .. 1.15m)
    arena_wall_prof = [
        (11.60, 0.00),
        (12.05, 0.00),
        (12.05, 1.15),
        (11.60, 1.15),
    ]
    b.add_revolved_profile(m_basalt, arena_wall_prof, INT_START, INT_END, segs=52, closed_ring=False, cap_ends=True, smooth=True)

    # Gold coping rail + recessed glowing amber LED ribbon on arena wall
    coping_prof = [
        (11.54, 1.12),
        (12.10, 1.12),
        (12.10, 1.24),
        (11.54, 1.24),
    ]
    b.add_revolved_profile(m_gold, coping_prof, INT_START, INT_END, segs=52, closed_ring=False, cap_ends=True, smooth=True)

    arena_led_prof = [
        (11.56, 0.88),
        (11.64, 0.88),
        (11.64, 1.02),
        (11.56, 1.02),
    ]
    b.add_revolved_profile(m_concourse, arena_led_prof, INT_START, INT_END, segs=52, closed_ring=False, cap_ends=True, smooth=True)

    # 7b. Lower Bowl Tier (6 stepped seating rows: r=12.0..14.4m, z=1.15..4.25m)
    n_lower_rows = 6
    for row in range(n_lower_rows):
        r0 = 12.00 + row * 0.42
        r1 = r0 + 0.44
        z0 = 1.15 + row * 0.50
        z1 = z0 + 0.50

        # Concrete/basalt stepped riser deck
        riser_prof = [
            (r0, max(0.0, z0 - 0.35)),
            (r1 + 0.15, max(0.0, z0 - 0.35)),
            (r1 + 0.15, z1),
            (r0, z1),
        ]
        b.add_revolved_profile(m_basalt, riser_prof, INT_START, INT_END, segs=36, closed_ring=False, cap_ends=True, smooth=False)

        # Festive lacquer-red & gold alternating stadium seating tiers
        seat_mat = m_red if (row % 3 != 2) else m_gold
        seat_prof = [
            (r0 + 0.06, z1),
            (r1 - 0.05, z1),
            (r1 - 0.05, z1 + 0.22),
            (r0 + 0.06, z1 + 0.22),
        ]
        b.add_revolved_profile(seat_mat, seat_prof, INT_START, INT_END, segs=36, closed_ring=False, cap_ends=True, smooth=False)

    # 7c. Mid-Level Concourse & Glowing Warm-Amber Fascia Ribbon (z = 4.25..5.15m)
    concourse_prof = [
        (12.85, 4.15),
        (14.85, 4.15),
        (14.85, 5.05),
        (12.85, 5.05),
    ]
    b.add_revolved_profile(m_bronze, concourse_prof, INT_START, INT_END, segs=52, closed_ring=False, cap_ends=True, smooth=True)

    mid_glow_prof = [
        (12.78, 4.46),
        (12.90, 4.46),
        (12.90, 4.74),
        (12.78, 4.74),
    ]
    b.add_revolved_profile(m_concourse, mid_glow_prof, INT_START, INT_END, segs=52, closed_ring=False, cap_ends=True, smooth=True)

    # Gold trim rail above mid concourse
    mid_gold_prof = [
        (12.76, 4.98),
        (13.02, 4.98),
        (13.02, 5.14),
        (12.76, 5.14),
    ]
    b.add_revolved_profile(m_gold, mid_gold_prof, INT_START, INT_END, segs=52, closed_ring=False, cap_ends=True, smooth=True)

    # 7d. Upper Bowl Tier (4 stepped seating rows: r=13.05..15.0m, z=5.05..7.55m)
    n_upper_rows = 4
    for row in range(n_upper_rows):
        r0 = 13.05 + row * 0.48
        r1 = r0 + 0.50
        z0 = 5.05 + row * 0.58
        z1 = z0 + 0.58

        riser_prof = [
            (r0, z0 - 0.15),
            (r1 + 0.20, z0 - 0.15),
            (r1 + 0.20, z1),
            (r0, z1),
        ]
        b.add_revolved_profile(m_basalt, riser_prof, INT_START, INT_END, segs=36, closed_ring=False, cap_ends=True, smooth=False)

        seat_mat = m_red if (row % 2 == 0) else m_gold
        seat_prof = [
            (r0 + 0.06, z1),
            (r1 - 0.05, z1),
            (r1 - 0.05, z1 + 0.22),
            (r0 + 0.06, z1 + 0.22),
        ]
        b.add_revolved_profile(seat_mat, seat_prof, INT_START, INT_END, segs=36, closed_ring=False, cap_ends=True, smooth=False)

    # 7e. Upper Concourse Glowing Rim Strip (z = 7.60m)
    top_glow_prof = [
        (14.80, 7.65),
        (15.10, 7.65),
        (15.10, 7.90),
        (14.80, 7.90),
    ]
    b.add_revolved_profile(m_concourse, top_glow_prof, INT_START, INT_END, segs=52, closed_ring=False, cap_ends=True, smooth=True)

    # 7f. Sculpted Sloped Cheek Walls capping the Grandstand Ends at +/-INT_GAP
    # Connects cleanly from portal pylons (+/-EXT_GAP) to grandstand ends (+/-INT_GAP)
    for sign in (-1.0, 1.0):
        th_c = sign * INT_GAP
        rv = radial_vec(th_c)
        tv = tangent_vec(th_c) * sign
        # Sloped bronze architectural cheek wall framing the arena entry
        c_pts_bot = [
            rv * 11.58 - tv * 0.22 + Vector((0, 0, 0.0)),
            rv * 15.60 - tv * 0.22 + Vector((0, 0, 0.0)),
            rv * 15.60 + tv * 0.24 + Vector((0, 0, 0.0)),
            rv * 11.58 + tv * 0.24 + Vector((0, 0, 0.0)),
        ]
        c_pts_top = [
            rv * 11.58 - tv * 0.22 + Vector((0, 0, 1.35)),
            rv * 15.60 - tv * 0.22 + Vector((0, 0, 8.20)),
            rv * 15.60 + tv * 0.24 + Vector((0, 0, 8.20)),
            rv * 11.58 + tv * 0.24 + Vector((0, 0, 1.35)),
        ]
        b.add_quad_prism(m_bronze, *c_pts_bot, *c_pts_top, smooth=False)

        # Gold handrail cap on top of sloped cheek wall
        g_bot = [p + Vector((0, 0, -0.02)) for p in c_pts_top]
        g_top = [p + Vector((0, 0, 0.16)) for p in c_pts_top]
        b.add_quad_prism(m_gold, *g_bot, *g_top, smooth=False)

    # -----------------------------------------------------------------------
    # 8. Sweeping Cantilevered Circular Oculus Roof (Mái vòm vành khăn mở trần)
    #    Full 360-deg annular canopy from r_out = 17.0m to r_in = 11.5m!
    # -----------------------------------------------------------------------
    # Sculpted aerodynamic wing-section roof profile (full 360 degrees)
    roof_profile = [
        (11.50, 9.75),  # Inner oculus lip bottom
        (13.20, 9.85),  # Inner soffit sweep
        (15.20, 9.55),  # Mid soffit
        (16.95, 9.20),  # Outer drum rim soffit
        (17.05, 9.48),  # Outer rim fascia edge (34.1m outer diameter)
        (15.70, 10.35), # Sweeping upper crown peak
        (13.40, 10.42), # Inner crown ridge
        (11.50, 10.02), # Inner oculus lip top
    ]
    b.add_revolved_profile(m_copper, roof_profile, 0.0, 2.0 * math.pi, segs=56, closed_ring=True, cap_ends=False, smooth=True)

    # Outer Flared Imperial-Gold Drum Rim Halo Ring (360-deg crown)
    outer_halo_prof = [
        (16.82, 9.18),
        (17.12, 9.28),
        (17.10, 9.62),
        (16.78, 9.55),
    ]
    b.add_revolved_profile(m_gold, outer_halo_prof, 0.0, 2.0 * math.pi, segs=56, closed_ring=True, cap_ends=False, smooth=True)

    # Inner Oculus Tension Ring (r = 11.5m) + Warm Glowing Sky-Oculus Halo
    oculus_ring_prof = [
        (11.42, 9.70),
        (11.72, 9.70),
        (11.72, 10.08),
        (11.42, 10.08),
    ]
    b.add_revolved_profile(m_gold, oculus_ring_prof, 0.0, 2.0 * math.pi, segs=56, closed_ring=True, cap_ends=False, smooth=True)

    oculus_glow_prof = [
        (11.46, 9.60),
        (11.68, 9.60),
        (11.68, 9.72),
        (11.46, 9.72),
    ]
    b.add_revolved_profile(m_concourse, oculus_glow_prof, 0.0, 2.0 * math.pi, segs=56, closed_ring=True, cap_ends=False, smooth=True)

    # 32 Radial Cantilevered Roof Ribs (on both top and soffit for crisp architectural rhythm)
    for i in range(32):
        th = (i + 0.5) * (2.0 * math.pi / 32.0)
        rv = radial_vec(th)
        tv = tangent_vec(th)
        rib_r = [11.55, 13.30, 15.20, 16.95]
        rib_z_bot = [9.62, 9.68, 9.36, 9.16]
        rib_z_top = [10.08, 10.50, 10.42, 9.58]
        secs = []
        for rr, zb, zt in zip(rib_r, rib_z_bot, rib_z_top):
            w = 0.11
            secs.append([
                rv * rr - tv * w + Vector((0, 0, zb)),
                rv * rr + tv * w + Vector((0, 0, zb)),
                rv * rr + tv * w + Vector((0, 0, zt)),
                rv * rr - tv * w + Vector((0, 0, zt)),
            ])
        b.add_rib_strip(m_gold, secs, smooth=False)

    # -----------------------------------------------------------------------
    # 9. Eight Sleek Angled Stadium Floodlight Pylons (Height reaches ~11.5m!)
    # -----------------------------------------------------------------------
    n_pylons = 8
    for p in range(n_pylons):
        th = (p + 0.5) * (2.0 * math.pi / n_pylons)  # +/-22.5, +/-67.5, +/-112.5, +/-157.5 deg
        rv = radial_vec(th)
        tv = tangent_vec(th)
        zv = Vector((0, 0, 1))

        # Twin sleek forward-swept bronze mast struts rising from roof crown to z=11.45m
        for side_t in (-0.65, 0.65):
            mast_secs = []
            mast_pts = [
                (15.70, 10.15, 0.14, 0.18),
                (14.70, 10.85, 0.12, 0.16),
                (13.55, 11.42, 0.10, 0.13),
            ]
            for rr, zz, wt, wr in mast_pts:
                c = rv * rr + tv * side_t + Vector((0, 0, zz))
                mast_secs.append([
                    c - rv * wr - tv * wt,
                    c + rv * wr - tv * wt,
                    c + rv * wr + tv * wt,
                    c - rv * wr + tv * wt,
                ])
            b.add_rib_strip(m_bronze, mast_secs, smooth=False)

        # Horizontal luminaire crossbar hood at top (z = 11.35..11.52m, r = 13.45m)
        # Tilted inward toward center arena!
        hood_c = rv * 13.45 + Vector((0, 0, 11.38))
        tilt_rad = math.radians(32.0)
        inward_aim = (-rv * math.cos(tilt_rad) - zv * math.sin(tilt_rad)).normalized()
        hood_up = (-rv * math.sin(tilt_rad) + zv * math.cos(tilt_rad)).normalized()

        b.add_oriented_box(m_gold, hood_c, inward_aim, tv, hood_up, 0.34, 2.35, 0.24)
        # Bright glowing warm-white floodlight bar facing down into the arena
        glow_c = hood_c + inward_aim * 0.18
        b.add_oriented_box(m_flood_glow, glow_c, inward_aim, tv, hood_up, 0.08, 2.10, 0.18)

    b.build_objects()
    return finalize_and_export(GLB_NAME)


# ---------------------------------------------------------------------------
# Export & Verification
# ---------------------------------------------------------------------------

def finalize_and_export(glb_filename):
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

    # Keep exact radial arena center at (0, 0) in XY; ground strictly to Z=0 (Y=0 in glTF)
    shift = Vector((0.0, 0.0, -min_z))
    for obj in mesh_objs:
        obj.location += shift

    bpy.context.view_layer.update()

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

    # Verify +Z (Blender -Y) Entrance Portal Clearance directly from mesh vertices!
    portal_violations = 0
    for obj in mesh_objs:
        mw = obj.matrix_world
        for v in obj.data.vertices:
            wv = mw @ v.co
            # Corridor: y < -1.0 (front +Z side), |x| < 5.1m (10.2m clear width), z < 7.8m (7.8m clear height)
            if wv.y < -1.0 and abs(wv.x) < 5.10 and wv.z < 7.80:
                portal_violations += 1

    # Verify inner arena floor clearance (r < 11.4m, z < 9.0m)
    arena_violations = 0
    for obj in mesh_objs:
        mw = obj.matrix_world
        for v in obj.data.vertices:
            wv = mw @ v.co
            r_xy = math.hypot(wv.x, wv.y)
            if r_xy < 11.40 and wv.z < 9.50:
                arena_violations += 1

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
        export_tangents=False,
        export_cameras=False,
        export_lights=False,
        export_animations=False,
    )

    size_kb = os.path.getsize(out_path) / 1024.0
    width = p_max.x - p_min.x
    depth = p_max.y - p_min.y
    height = p_max.z - p_min.z

    print(
        f"[EXPORT] {glb_filename} -> {size_kb:.1f} KB | tris={total_tris} "
        f"| glTF W(X)={width:.2f}m H(Y)={height:.2f}m D(Z)={depth:.2f}m "
        f"| baseY={p_min.z:.3f}m | portal_violations={portal_violations} | arena_violations={arena_violations}"
    )

    return {
        "file": glb_filename,
        "path": out_path,
        "size_kb": size_kb,
        "tris": total_tris,
        "width": width,
        "height": height,
        "depth": depth,
        "portal_violations": portal_violations,
        "arena_violations": arena_violations,
    }


# ---------------------------------------------------------------------------
# Visual Self-Check Render (3/4 Hero + Front Entrance Portal View)
# ---------------------------------------------------------------------------

def render_preview(glb_path):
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

    scene.render.resolution_x = 1400
    scene.render.resolution_y = 840
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = PREVIEW_PATH

    world = bpy.data.worlds.new("StadiumNightWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = hex_to_linear("#161B2E")
        bg.inputs["Strength"].default_value = 0.65

    # Warm festival key light from front-right
    sun_data = bpy.data.lights.new("WarmKey", type='SUN')
    sun_data.energy = 3.8
    sun_data.color = (1.0, 0.88, 0.70)
    sun_obj = bpy.data.objects.new("WarmKey", sun_data)
    scene.collection.objects.link(sun_obj)
    sun_obj.rotation_euler = Euler((math.radians(42), math.radians(15), math.radians(-35)), 'XYZ')

    # Cool twilight rim/fill from left
    fill_data = bpy.data.lights.new("CoolFill", type='AREA')
    fill_data.energy = 4500.0
    fill_data.size = 36.0
    fill_data.color = (0.58, 0.74, 1.0)
    fill_obj = bpy.data.objects.new("CoolFill", fill_data)
    scene.collection.objects.link(fill_obj)
    fill_obj.location = Vector((-32, -28, 24))
    fill_obj.rotation_euler = Euler((math.radians(55), 0, math.radians(-42)), 'XYZ')

    # Dark reflective plaza floor + reference 14m center disc & 10m-wide approach road strip!
    bm_floor = bmesh.new()
    bmesh.ops.create_grid(bm_floor, x_segments=1, y_segments=1, size=80.0)
    m_floor = make_mat("Preview_Floor", "#1A1E2B", roughness=0.72)
    mesh_f = bpy.data.meshes.new("Preview_Floor")
    bm_floor.to_mesh(mesh_f)
    bm_floor.free()
    obj_f = bpy.data.objects.new("Preview_Floor", mesh_f)
    scene.collection.objects.link(obj_f)
    obj_f.data.materials.append(m_floor)
    obj_f.location = Vector((0, 0, -0.02))

    # Visual reference: 14m-diameter Trống Đồng center disc (r=7m) + 8m-wide approach road along -Y (+Z glTF)
    bm_ref = bmesh.new()
    bmesh.ops.create_cone(bm_ref, cap_ends=True, segments=32, radius1=7.0, radius2=7.0, depth=0.12, matrix=Matrix.Translation((0, 0, 0.06)))
    bmesh.ops.create_cube(bm_ref, size=1.0, matrix=Matrix.Translation((0, -18.0, 0.03)) @ Matrix.Diagonal((8.0, 24.0, 0.06, 1.0)))
    m_ref = make_mat("Preview_RoadRef", "#8C2D28", roughness=0.55, emission_hex="#C84B31", emission_strength=0.25)
    mesh_r = bpy.data.meshes.new("Preview_RoadRef")
    bm_ref.to_mesh(mesh_r)
    bm_ref.free()
    obj_r = bpy.data.objects.new("Preview_RoadRef", mesh_r)
    scene.collection.objects.link(obj_r)
    obj_r.data.materials.append(m_ref)

    # Import the exported GLB cleanly to verify the actual glTF output!
    bpy.ops.import_scene.gltf(filepath=glb_path)

    # Hero 3/4 Elevated Front Camera looking right into the +Z (Blender -Y) Entrance Portal & Open Oculus!
    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 36.0
    cam_data.clip_end = 500.0
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    cam_pos = Vector((14.0, -44.0, 18.5))
    target = Vector((0.0, 0.0, 4.8))
    cam_obj.location = cam_pos
    cam_obj.rotation_euler = (target - cam_pos).to_track_quat('-Z', 'Y').to_euler()

    bpy.ops.render.render(write_still=True)
    print(f"[PREVIEW] Rendered stadium preview -> {PREVIEW_PATH}")


def main():
    res = build_stadium()
    render_preview(res["path"])


if __name__ == "__main__":
    main()
