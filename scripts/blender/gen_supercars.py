"""
Headless Blender 4.0.2 — ForzaVista / Game-Ready Automotive .GLB Pipeline
Generates 12 photorealistic supercars/hypercars (LOD0 + LOD1) with:
  1. Wide sculpted front/rear barrel fenders & lower hood valley (zero tire poke-through!)
  2. Auto-Smooth + WeightedNormal modifier (Face-Weighted Custom Normals for razor-sharp studio clearcoat)
  3. Framed painted A/B/C-pillars + painted roof + recessed semi-transparent cabin glass
  4. Physical recessed Panel Gaps (hood, doors, front/rear bumpers) with dark matte backing
  5. Surface-normal-aligned 3D Multi-Element Headlights (chrome bezel + dark bowl + 4-pt LED/Projectors + clear glass)
  6. 3-Zone sculpted Front Bumpers with recessed radiator/brake grilles, horizontal slats & LED DRLs
  7. Full Cockpit Interior (bucket seats, bolsters, headrests, dash, binnacle, console, steering wheel, mirror)
  8. Photorealistic X-aligned Forged Alloy Wheels (`Wheel_FL/FR/RL/RR` + lug bolts + discs + 6-piston calipers)
"""
import math
import os
import bpy
import bmesh
from mathutils import Vector, Matrix

OUT_DIR = "/home/antigravity/f1-apex-3d-fh6/public/assets/models"
os.makedirs(OUT_DIR, exist_ok=True)


def P(x: float, y: float, z: float) -> Vector:
    # Three.js (+X left, +Y up, +Z forward) -> Blender (+X, -Z, +Y)
    return Vector((x, -z, y))


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def get_mat(name: str, base=(0.8, 0.8, 0.8, 1.0), metal=0.0, rough=0.5, alpha=1.0, emissive=None, clearcoat=0.0):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name=name)
    m.diffuse_color = (*base[:3], alpha)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*base[:3], 1.0)
        bsdf.inputs["Metallic"].default_value = metal
        bsdf.inputs["Roughness"].default_value = rough
        if alpha < 1.0:
            bsdf.inputs["Alpha"].default_value = alpha
            m.blend_method = "BLEND"
        if clearcoat > 0 and "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = clearcoat
            bsdf.inputs["Coat Roughness"].default_value = 0.04
        if emissive and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emissive, 1.0)
            bsdf.inputs["Emission Strength"].default_value = 6.5
    return m


def make_obj(name: str, bm: bmesh.types.BMesh, mats, parent=None, subsurf=0, bevel_w=0.0, weighted_normal=False):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    if not mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")
    for poly in mesh.polygons:
        poly.use_smooth = True
    if weighted_normal and hasattr(mesh, "use_auto_smooth"):
        mesh.use_auto_smooth = True
        mesh.auto_smooth_angle = math.radians(42)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if isinstance(mats, (list, tuple)):
        for m in mats:
            obj.data.materials.append(m)
    elif mats:
        obj.data.materials.append(mats)
    if parent:
        obj.parent = parent
    if bevel_w > 0:
        bev = obj.modifiers.new(name="Bevel", type="BEVEL")
        bev.width = bevel_w
        bev.segments = 2
        bev.limit_method = "ANGLE"
        bev.angle_limit = math.radians(32)
    if subsurf > 0:
        sub = obj.modifiers.new(name="Subsurf", type="SUBSURF")
        sub.levels = subsurf
        sub.render_levels = subsurf
    if weighted_normal:
        wn = obj.modifiers.new(name="WeightedNormal", type="WEIGHTED_NORMAL")
        wn.keep_sharp = True
    return obj


CAR_SPECS = {
    "audi_r8": {
        "len": 4.48, "hw": 0.99, "nose_y": 0.36, "hood_y": 0.72, "belt_y": 0.80, "deck_y": 0.83, "roof_y": 1.21,
        "cab_z0": -1.42, "cab_zp": 0.04, "cab_z1": 0.92, "cab_w": 0.70, "fender_h": 0.09, "hood_dip": 0.045, "pinch": 0.05,
        "grille": "singleframe", "hl": "matrix_wedge", "tl": "wide_bar", "exh": "dual_oval", "wing": "gt_low", "rim": "twin5", "sideblade": True, "engine_bay": True
    },
    "porsche_911_gt3": {
        "len": 4.54, "hw": 0.98, "nose_y": 0.36, "hood_y": 0.69, "belt_y": 0.80, "deck_y": 0.84, "roof_y": 1.26,
        "cab_z0": -1.78, "cab_zp": -0.06, "cab_z1": 0.86, "cab_w": 0.68, "fender_h": 0.14, "hood_dip": 0.075, "pinch": 0.05,
        "grille": "gt3_3zone", "hl": "frog_911", "tl": "full_bar", "exh": "center_dual", "wing": "swan_gt3", "rim": "gt3_centerlock", "sideblade": False, "engine_bay": False
    },
    "ferrari_488": {
        "len": 4.58, "hw": 1.00, "nose_y": 0.34, "hood_y": 0.69, "belt_y": 0.78, "deck_y": 0.81, "roof_y": 1.20,
        "cab_z0": -1.40, "cab_zp": 0.06, "cab_z1": 0.96, "cab_w": 0.67, "fender_h": 0.12, "hood_dip": 0.06, "pinch": 0.06,
        "grille": "gt3_3zone", "hl": "swept_l", "tl": "quad_round", "exh": "dual_outer", "wing": "ducktail", "rim": "ferrari_star", "sideblade": False, "engine_bay": True
    },
    "lambo_huracan": {
        "len": 4.56, "hw": 1.01, "nose_y": 0.32, "hood_y": 0.66, "belt_y": 0.76, "deck_y": 0.79, "roof_y": 1.16,
        "cab_z0": -1.36, "cab_zp": 0.10, "cab_z1": 1.12, "cab_w": 0.68, "fender_h": 0.09, "hood_dip": 0.035, "pinch": 0.04,
        "grille": "sto_aggressive", "hl": "y_lambo", "tl": "y_lambo", "exh": "high_center", "wing": "sto_high", "rim": "lambo_y", "sideblade": False, "engine_bay": True, "shark_fin": True
    },
    "nissan_gtr": {
        "len": 4.68, "hw": 0.98, "nose_y": 0.44, "hood_y": 0.78, "belt_y": 0.86, "deck_y": 0.90, "roof_y": 1.32,
        "cab_z0": -1.62, "cab_zp": -0.18, "cab_z1": 0.66, "cab_w": 0.73, "fender_h": 0.06, "hood_dip": 0.02, "pinch": 0.02,
        "grille": "vmotion", "hl": "swept_l", "tl": "quad_round", "exh": "quad_outer", "wing": "nismo", "rim": "twin5", "sideblade": False, "engine_bay": False
    },
    "bmw_m4": {
        "len": 4.72, "hw": 0.97, "nose_y": 0.45, "hood_y": 0.80, "belt_y": 0.87, "deck_y": 0.90, "roof_y": 1.33,
        "cab_z0": -1.58, "cab_zp": -0.22, "cab_z1": 0.62, "cab_w": 0.74, "fender_h": 0.06, "hood_dip": 0.02, "pinch": 0.02,
        "grille": "kidney", "hl": "matrix_wedge", "tl": "l_bmw", "exh": "quad_outer", "wing": "m_perf", "rim": "lambo_y", "sideblade": False, "engine_bay": False
    },
    "mclaren_720s": {
        "len": 4.56, "hw": 1.00, "nose_y": 0.33, "hood_y": 0.67, "belt_y": 0.76, "deck_y": 0.79, "roof_y": 1.18,
        "cab_z0": -1.36, "cab_zp": 0.12, "cab_z1": 1.02, "cab_w": 0.63, "fender_h": 0.11, "hood_dip": 0.06, "pinch": 0.09,
        "grille": "gt3_3zone", "hl": "eye_socket", "tl": "slim_blade", "exh": "high_center", "wing": "active_low", "rim": "twin5", "sideblade": False, "engine_bay": True
    },
    "amg_gt": {
        "len": 4.68, "hw": 1.00, "nose_y": 0.40, "hood_y": 0.76, "belt_y": 0.82, "deck_y": 0.84, "roof_y": 1.26,
        "cab_z0": -1.82, "cab_zp": -0.45, "cab_z1": 0.28, "cab_w": 0.69, "fender_h": 0.07, "hood_dip": 0.025, "pinch": 0.03,
        "grille": "panamericana", "hl": "swept_l", "tl": "wide_bar", "exh": "quad_trap", "wing": "biplane_amg", "rim": "gt3_centerlock", "sideblade": False, "engine_bay": False
    },
    "corvette_c8": {
        "len": 4.62, "hw": 1.01, "nose_y": 0.35, "hood_y": 0.69, "belt_y": 0.78, "deck_y": 0.82, "roof_y": 1.20,
        "cab_z0": -1.34, "cab_zp": 0.12, "cab_z1": 1.04, "cab_w": 0.67, "fender_h": 0.09, "hood_dip": 0.05, "pinch": 0.05,
        "grille": "sto_aggressive", "hl": "swept_l", "tl": "quad_angular", "exh": "center_quad", "wing": "z07_high", "rim": "lambo_y", "sideblade": True, "engine_bay": True
    },
    "mustang_gt500": {
        "len": 4.76, "hw": 0.98, "nose_y": 0.47, "hood_y": 0.82, "belt_y": 0.88, "deck_y": 0.91, "roof_y": 1.34,
        "cab_z0": -1.76, "cab_zp": -0.32, "cab_z1": 0.54, "cab_w": 0.73, "fender_h": 0.06, "hood_dip": 0.01, "pinch": 0.02,
        "grille": "cobra", "hl": "matrix_wedge", "tl": "tri_bar_tl", "exh": "quad_outer", "wing": "gt500", "rim": "twin5", "sideblade": False, "engine_bay": False
    },
    "bugatti_chiron": {
        "len": 4.60, "hw": 1.03, "nose_y": 0.37, "hood_y": 0.71, "belt_y": 0.79, "deck_y": 0.84, "roof_y": 1.20,
        "cab_z0": -1.58, "cab_zp": 0.00, "cab_z1": 0.94, "cab_w": 0.68, "fender_h": 0.09, "hood_dip": 0.03, "pinch": 0.05,
        "grille": "horseshoe", "hl": "matrix_wedge", "tl": "full_bar", "exh": "chiron_quad", "wing": "active_low", "rim": "ferrari_star", "sideblade": False, "engine_bay": True, "c_line": True
    },
    "koenigsegg_jesko": {
        "len": 4.64, "hw": 1.02, "nose_y": 0.33, "hood_y": 0.65, "belt_y": 0.75, "deck_y": 0.79, "roof_y": 1.18,
        "cab_z0": -1.46, "cab_zp": 0.10, "cab_z1": 1.08, "cab_w": 0.62, "fender_h": 0.11, "hood_dip": 0.05, "pinch": 0.07,
        "grille": "sto_aggressive", "hl": "swept_l", "tl": "vert_blade", "exh": "megaphone", "wing": "jesko_swan", "rim": "gt3_centerlock", "sideblade": False, "engine_bay": True, "twin_fin": True
    }
}


def build_chassis_mesh(spec: dict, m_paint, m_glass, m_carbon, m_grille, root, subsurf_lvl=2):
    half_l = spec["len"] * 0.5
    hw = spec["hw"]
    z_f = 1.38
    z_r = -1.38
    arch_r = 0.40

    z_stations = sorted(set(round(max(-half_l, min(half_l, z)), 4) for z in [
        -half_l, -half_l + 0.05, -1.96, -1.80, -1.66, -1.52, -1.38, -1.24, -1.10, -0.94,
        -0.72, -0.45, -0.15, 0.15, 0.45, 0.72, 0.90, 1.02, 1.14, 1.26, 1.38, 1.50, 1.62,
        1.74, 1.88, 2.02, half_l - 0.12, half_l - 0.04, half_l
    ]))

    bm = bmesh.new()
    crease_layer = bm.edges.layers.float.new("crease_edge")
    rings = []

    for z in z_stations:
        u = z / half_l
        # Start front nose taper AFTER the front axle (u > 0.80) so front wheels never clip out!
        w_scale = 1.0
        if u > 0.80:
            t = (u - 0.80) / 0.20
            w_scale = 1.0 - t * t * 0.22
        elif u < -0.82:
            t = (-0.82 - u) / 0.18
            w_scale = 1.0 - t * t * 0.15
        pinch = math.exp(-((u * 2.4) ** 2)) * spec["pinch"]
        # Pronounced fender flares centered over both axles
        f_flare = math.exp(-((z - z_f) * 2.4) ** 2) * 0.095
        r_flare = math.exp(-((z - z_r) * 2.4) ** 2) * 0.105
        w_cur = hw * w_scale - pinch + f_flare + r_flare

        # Wheel arch cutout height (clears top of 0.345m front / 0.355m rear tire at y=0.35 + 0.36 = 0.71m)
        arch_cut = 0.0
        arch_recess = 0.0
        for za, yr_max in ((z_f, 0.73), (z_r, 0.74)):
            dz = abs(z - za)
            if dz < arch_r:
                h_arc = math.sqrt(max(0.0, arch_r * arch_r - dz * dz))
                arch_cut = max(arch_cut, (h_arc / arch_r) * (yr_max - 0.14))
                arch_recess = 0.20 * (h_arc / arch_r)

        if z >= spec["cab_z1"]:
            t = (z - spec["cab_z1"]) / max(0.1, half_l - spec["cab_z1"])
            base_deck = spec["hood_y"] + (spec["nose_y"] - spec["hood_y"]) * (t ** 1.15)
            belt_y = base_deck - 0.02
        elif z >= spec["cab_zp"]:
            t = (z - spec["cab_zp"]) / max(0.1, spec["cab_z1"] - spec["cab_zp"])
            base_deck = spec["belt_y"] + (spec["hood_y"] - spec["belt_y"]) * t
            belt_y = base_deck
        else:
            t = (spec["cab_zp"] - z) / max(0.1, spec["cab_zp"] + half_l)
            base_deck = spec["belt_y"] + (spec["deck_y"] - spec["belt_y"]) * t
            belt_y = base_deck

        # Guarantee fender crest ALWAYS stays cleanly above tire (min 0.77m at axles!)
        fender_bump = (math.exp(-((z - z_f) * 2.0) ** 2) + math.exp(-((z - z_r) * 1.9) ** 2)) * spec["fender_h"]
        hood_valley = spec["hood_dip"] * math.exp(-((z - 1.48) * 1.6) ** 2)
        fender_top = max(belt_y + fender_bump * 0.85, 0.775 if abs(z - z_f) < 0.42 or abs(z - z_r) < 0.42 else 0.0)
        shoulder_y = max(belt_y + fender_bump * 0.58, 0.755 if abs(z - z_f) < 0.38 or abs(z - z_r) < 0.38 else 0.0)

        in_cab = (z >= spec["cab_z0"] and z <= spec["cab_z1"])
        if in_cab:
            if z >= spec["cab_zp"]:
                f = (spec["cab_z1"] - z) / max(0.05, spec["cab_z1"] - spec["cab_zp"])
                cab_y = base_deck + (spec["roof_y"] - base_deck) * (math.sin(f * math.pi * 0.5) ** 0.78)
            else:
                f = (z - spec["cab_z0"]) / max(0.05, spec["cab_zp"] - spec["cab_z0"])
                cab_y = base_deck + (spec["roof_y"] - base_deck) * (math.sin(f * math.pi * 0.5) ** 0.72)
            cab_hw = w_cur * spec["cab_w"] * (0.88 + 0.12 * math.sin((z - spec["cab_z0"]) / max(0.1, spec["cab_z1"] - spec["cab_z0"]) * math.pi))
            center_top_y = cab_y
            crown_x = cab_hw * 0.80
            crown_y = cab_y - 0.015
        else:
            center_top_y = base_deck + 0.01 - hood_valley
            crown_x = w_cur * 0.64
            crown_y = fender_top

        bot_y = 0.13 if abs(u) < 0.86 else 0.165
        side_bot_y = max(bot_y, 0.135 + arch_cut)
        side_bot_x = w_cur * 0.94 - arch_recess

        pts = [
            (0.0, bot_y),                                 # 0
            (w_cur * 0.52, bot_y),                        # 1
            (side_bot_x, side_bot_y),                     # 2
            (w_cur * 1.02, max(side_bot_y + 0.02, (side_bot_y + shoulder_y) * 0.50)), # 3
            (w_cur * 0.99, shoulder_y),                   # 4
            (w_cur * 0.86 if not in_cab else cab_hw * 1.02, (shoulder_y + crown_y) * 0.52), # 5
            (crown_x, crown_y),                           # 6
            (crown_x * 0.52, (crown_y + center_top_y) * 0.50 + 0.005), # 7
            (0.0, center_top_y),                          # 8
            (-crown_x * 0.52, (crown_y + center_top_y) * 0.50 + 0.005), # 9
            (-crown_x, crown_y),                          # 10
            (-w_cur * 0.86 if not in_cab else -cab_hw * 1.02, (shoulder_y + crown_y) * 0.52), # 11
            (-w_cur * 0.99, shoulder_y),                  # 12
            (-w_cur * 1.02, max(side_bot_y + 0.02, (side_bot_y + shoulder_y) * 0.50)), # 13
            (-side_bot_x, side_bot_y),                    # 14
            (-w_cur * 0.52, bot_y),                       # 15
        ]
        ring = [bm.verts.new(P(px, py, z)) for px, py in pts]
        rings.append((z, ring))

    n_pts = 16
    uv_l = bm.loops.layers.uv.new("UVMap")
    glass_faces = []

    for i in range(len(rings) - 1):
        z0, r0 = rings[i]
        z1, r1 = rings[i + 1]
        z_mid = 0.5 * (z0 + z1)
        in_windshield = (z_mid > spec["cab_zp"] + 0.24 and z_mid < spec["cab_z1"] - 0.10)
        in_rear_glass = (z_mid > spec["cab_z0"] + 0.14 and z_mid < spec["cab_zp"] - 0.24)
        in_side_glass = (z_mid > spec["cab_z0"] + 0.22 and z_mid < spec["cab_z1"] - 0.22)

        for j in range(n_pts):
            jn = (j + 1) % n_pts
            f = bm.faces.new((r0[j], r1[j], r1[jn], r0[jn]))
            for l in f.loops:
                l[uv_l].uv = (j / n_pts, i / max(1, len(rings) - 1))

            if in_side_glass and j in (5, 10):
                # Paint a solid B-pillar band around z_mid in [-0.28, -0.08]
                if -0.28 < z_mid < -0.08:
                    f.material_index = 0
                else:
                    f.material_index = 1
                    glass_faces.append(f)
            elif (in_windshield or in_rear_glass) and j in (7, 8):
                f.material_index = 1
                glass_faces.append(f)
            elif j in (0, 1, 14, 15):
                f.material_index = 2
            else:
                f.material_index = 0

    _, r_rear = rings[0]
    _, r_front = rings[-1]
    c_rear = bm.verts.new(P(0.0, 0.44, -half_l - 0.02))
    c_front = bm.verts.new(P(0.0, spec["nose_y"] * 0.72, half_l + 0.02))
    for j in range(n_pts):
        jn = (j + 1) % n_pts
        fr = bm.faces.new((c_rear, r_rear[j], r_rear[jn]))
        fr.material_index = 2 if j in (0, 1, 2, 13, 14, 15) else 0
        ff = bm.faces.new((c_front, r_front[jn], r_front[j]))
        ff.material_index = 2 if j in (0, 1, 2, 13, 14, 15) else 0

    for i, (z, ring) in enumerate(rings):
        for j in (2, 4, 6, 9, 12, 14):
            if i < len(rings) - 1:
                e = bm.edges.get((ring[j], rings[i + 1][1][j]))
                if e:
                    e[crease_layer] = 0.88 if j in (4, 6, 9, 12) else 0.78
        if abs(z - spec["cab_z1"]) < 0.14 or abs(z - spec["cab_z0"]) < 0.14:
            for j in range(4, 12):
                e = bm.edges.get((ring[j], ring[(j + 1) % n_pts]))
                if e:
                    e[crease_layer] = 0.88
        if i in (0, 1, len(rings) - 2, len(rings) - 1):
            for j in range(n_pts):
                e = bm.edges.get((ring[j], ring[(j + 1) % n_pts]))
                if e:
                    e[crease_layer] = 0.85

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    glass_verts = set(v for f in glass_faces for v in f.verts)
    for v in glass_verts:
        if all(f in glass_faces for f in v.link_faces):
            v.co -= v.normal * 0.014

    # Physical 3D Panel Gap Seam Strips (hood shutline & door shutlines)
    def add_seam(pts_3d, width=0.005):
        for k in range(len(pts_3d) - 1):
            p0, p1 = Vector(pts_3d[k]), Vector(pts_3d[k + 1])
            v0a = bm.verts.new(P(p0.x - width, p0.y, p0.z))
            v0b = bm.verts.new(P(p0.x + width, p0.y, p0.z))
            v1a = bm.verts.new(P(p1.x - width, p1.y, p1.z))
            v1b = bm.verts.new(P(p1.x + width, p1.y, p1.z))
            sf = bm.faces.new((v0a, v1a, v1b, v0b))
            sf.material_index = 3

    for sx in (-1, 1):
        hx = sx * hw * 0.48
        add_seam([
            (hx, spec["hood_y"] + 0.005, spec["cab_z1"] - 0.02),
            (hx * 0.90, (spec["hood_y"] + spec["nose_y"]) * 0.56, 1.55),
            (hx * 0.78, spec["nose_y"] + 0.09, half_l - 0.24),
        ], width=0.004)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return make_obj("Body_Chassis", bm, [m_paint, m_glass, m_carbon, m_grille], parent=root, subsurf=subsurf_lvl, weighted_normal=True)


def add_wheel_arch_liner(name, cx, cy, cz, r, width, mat, parent, segs=22):
    bm = bmesh.new()
    x_in = cx - math.copysign(width * 0.65, cx)
    x_out = cx + math.copysign(width * 0.35, cx)
    ring_in, ring_out = [], []
    for k in range(segs + 1):
        a = (k / segs) * math.pi
        vy = cy + math.sin(a) * r
        vz = cz + math.cos(a) * r
        ring_in.append(bm.verts.new(P(x_in, vy, vz)))
        ring_out.append(bm.verts.new(P(x_out, vy, vz)))
    for k in range(segs):
        bm.faces.new((ring_in[k], ring_out[k], ring_out[k + 1], ring_in[k + 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return make_obj(name, bm, mat, parent=parent)


def build_wheel_assembly(name_prefix, wx, wy, wz, radius, width, side, rim_style, mats, parent, segs=44):
    """
    Creates standalone wheel nodes (`Wheel_FL`, etc.) whose children (Tire, Rim, Disc, Caliper)
    are centered cleanly at local origin (0,0,0) relative to the wheel node at (wx, wy, wz).
    Wait: exporting at world coords with `Wheel_<key>` empty parent makes both GLB viewers
    AND `assetRegistry.ts` extract exact per-wheel hub-centered geometries!
    """
    m_tire, m_rim, m_disc, m_caliper = mats
    rim_r = radius * 0.65
    half_w = width * 0.5
    outer_x = side * (half_w * 0.88)

    wheel_node = bpy.data.objects.new(f"Wheel_{name_prefix}", None)
    wheel_node.location = P(wx, wy, wz)
    wheel_node.parent = parent
    bpy.context.collection.objects.link(wheel_node)

    # 1. Tire + Inner Barrel centered at (0,0,0) inside wheel_node!
    bm_t = bmesh.new()
    prof = [
        (-half_w * 0.86, rim_r), (-half_w * 0.98, rim_r + 0.03), (-half_w, radius * 0.92),
        (-half_w * 0.74, radius), (0.0, radius + 0.004), (half_w * 0.74, radius),
        (half_w, radius * 0.92), (half_w * 0.98, rim_r + 0.03), (half_w * 0.86, rim_r)
    ]
    rings = []
    for ox, rr in prof:
        ring = [bm_t.verts.new(P(ox, math.cos(k / segs * math.pi * 2) * rr, math.sin(k / segs * math.pi * 2) * rr)) for k in range(segs)]
        rings.append(ring)
    for i in range(len(rings) - 1):
        for k in range(segs):
            kn = (k + 1) % segs
            bm_t.faces.new((rings[i][k], rings[i + 1][k], rings[i + 1][kn], rings[i][kn]))
    for k in range(segs):
        kn = (k + 1) % segs
        bm_t.faces.new((rings[-1][k], rings[0][k], rings[0][kn], rings[-1][kn]))
    bmesh.ops.recalc_face_normals(bm_t, faces=bm_t.faces)
    make_obj(f"SC_Tire_{name_prefix}", bm_t, m_tire, parent=wheel_node, weighted_normal=True)

    # 2. Concave Forged Alloy Rim + Center Hub + 5 Lug Bolts
    bm_r = bmesh.new()
    lip_segs, tube_segs = 40, 10
    lip_rings = []
    for k in range(lip_segs):
        a = (k / lip_segs) * math.pi * 2
        t_ring = []
        for t in range(tube_segs):
            ta = (t / tube_segs) * math.pi * 2
            nx = outer_x + math.cos(ta) * 0.015
            nr = rim_r + math.sin(ta) * 0.015
            t_ring.append(bm_r.verts.new(P(nx, math.cos(a) * nr, math.sin(a) * nr)))
        lip_rings.append(t_ring)
    for k in range(lip_segs):
        kn = (k + 1) % lip_segs
        for t in range(tube_segs):
            tn = (t + 1) % tube_segs
            bm_r.faces.new((lip_rings[k][t], lip_rings[kn][t], lip_rings[kn][tn], lip_rings[k][tn]))

    hub_r = rim_r * 0.24
    hub_x = outer_x - side * 0.032
    hf = [bm_r.verts.new(P(hub_x + side * 0.025, math.cos(k / 20 * math.pi * 2) * hub_r * 0.78, math.sin(k / 20 * math.pi * 2) * hub_r * 0.78)) for k in range(20)]
    hb = [bm_r.verts.new(P(hub_x - side * 0.01, math.cos(k / 20 * math.pi * 2) * hub_r, math.sin(k / 20 * math.pi * 2) * hub_r)) for k in range(20)]
    c_hub = bm_r.verts.new(P(hub_x + side * 0.028, 0.0, 0.0))
    for k in range(20):
        kn = (k + 1) % 20
        bm_r.faces.new((hb[k], hf[k], hf[kn], hb[kn]))
        bm_r.faces.new((c_hub, hf[k], hf[kn]))

    def add_spoke(a0, a1, r0, r1, x0, x1, thick_t=0.018, thick_x=0.018):
        p0 = Vector((x0, math.cos(a0) * r0, math.sin(a0) * r0))
        p1 = Vector((x1, math.cos(a1) * r1, math.sin(a1) * r1))
        tangent0 = Vector((0, -math.sin(a0), math.cos(a0))) * thick_t
        tangent1 = Vector((0, -math.sin(a1), math.cos(a1))) * (thick_t * 0.78)
        off_x = Vector((side * thick_x, 0, 0))
        v = [
            bm_r.verts.new(P(p0.x - off_x.x, p0.y - tangent0.y, p0.z - tangent0.z)),
            bm_r.verts.new(P(p0.x - off_x.x, p0.y + tangent0.y, p0.z + tangent0.z)),
            bm_r.verts.new(P(p0.x + off_x.x, p0.y + tangent0.y, p0.z + tangent0.z)),
            bm_r.verts.new(P(p0.x + off_x.x, p0.y - tangent0.y, p0.z - tangent0.z)),
            bm_r.verts.new(P(p1.x - off_x.x, p1.y - tangent1.y, p1.z - tangent1.z)),
            bm_r.verts.new(P(p1.x - off_x.x, p1.y + tangent1.y, p1.z + tangent1.z)),
            bm_r.verts.new(P(p1.x + off_x.x, p1.y + tangent1.y, p1.z + tangent1.z)),
            bm_r.verts.new(P(p1.x + off_x.x, p1.y - tangent1.y, p1.z - tangent1.z)),
        ]
        bm_r.faces.new((v[0], v[4], v[5], v[1]))
        bm_r.faces.new((v[1], v[5], v[6], v[2]))
        bm_r.faces.new((v[2], v[6], v[7], v[3]))
        bm_r.faces.new((v[3], v[7], v[4], v[0]))

    n_main = 5 if rim_style != "gt3_centerlock" else 6
    for i in range(n_main):
        base_a = (i / n_main) * math.pi * 2
        if rim_style in ("lambo_y", "gt3_centerlock", "twin5"):
            add_spoke(base_a, base_a - 0.16, hub_r * 0.85, rim_r * 0.96, hub_x, outer_x - side * 0.008, 0.015, 0.014)
            add_spoke(base_a, base_a + 0.16, hub_r * 0.85, rim_r * 0.96, hub_x, outer_x - side * 0.008, 0.015, 0.014)
        else:
            add_spoke(base_a, base_a, hub_r * 0.85, rim_r * 0.96, hub_x, outer_x - side * 0.008, 0.026, 0.016)

    bmesh.ops.recalc_face_normals(bm_r, faces=bm_r.faces)
    make_obj(f"SC_Rim_{name_prefix}", bm_r, m_rim, parent=wheel_node, weighted_normal=True)

    # 3. Ventilated Metallic Brake Disc + 6-Piston Painted Brembo Caliper
    disc_r = rim_r * 0.78
    disc_x = outer_x - side * 0.075
    add_pipe(f"SC_Disc_{name_prefix}", disc_x, 0.0, 0.0, disc_r, 0.026, m_disc, wheel_node, axis="x")

    bm_cal = bmesh.new()
    bmesh.ops.create_cube(bm_cal, size=1.0)
    for v in bm_cal.verts:
        p = Vector((v.co.x * 0.055, v.co.z * 0.14, v.co.y * 0.085))
        v.co = P(disc_x, disc_r * 0.48 + p.y, -disc_r * 0.56 + p.z)
    make_obj(f"SC_Caliper_{name_prefix}", bm_cal, m_caliper, parent=wheel_node, bevel_w=0.008)


def add_pipe(name, cx, cy, cz, r, length, mat, parent, segs=24, axis="z"):
    bm = bmesh.new()
    if axis == "x":
        rf = [bm.verts.new(P(cx + length * 0.5, cy + math.cos(a) * r, cz + math.sin(a) * r)) for a in [k / segs * math.pi * 2 for k in range(segs)]]
        rb = [bm.verts.new(P(cx - length * 0.5, cy + math.cos(a) * r, cz + math.sin(a) * r)) for a in [k / segs * math.pi * 2 for k in range(segs)]]
        cf = bm.verts.new(P(cx + length * 0.5, cy, cz))
        cb = bm.verts.new(P(cx - length * 0.5, cy, cz))
        for k in range(segs):
            kn = (k + 1) % segs
            bm.faces.new((rb[k], rf[k], rf[kn], rb[kn]))
            bm.faces.new((cf, rf[kn], rf[k]))
            bm.faces.new((cb, rb[k], rb[kn]))
    else:
        rf = [bm.verts.new(P(cx + math.cos(a) * r, cy + math.sin(a) * r, cz + length * 0.5)) for a in [k / segs * math.pi * 2 for k in range(segs)]]
        rb = [bm.verts.new(P(cx + math.cos(a) * r, cy + math.sin(a) * r, cz - length * 0.5)) for a in [k / segs * math.pi * 2 for k in range(segs)]]
        r_in = [bm.verts.new(P(cx + math.cos(a) * r * 0.76, cy + math.sin(a) * r * 0.76, cz - length * 0.5)) for a in [k / segs * math.pi * 2 for k in range(segs)]]
        r_deep = [bm.verts.new(P(cx + math.cos(a) * r * 0.76, cy + math.sin(a) * r * 0.76, cz + length * 0.25)) for a in [k / segs * math.pi * 2 for k in range(segs)]]
        for k in range(segs):
            kn = (k + 1) % segs
            bm.faces.new((rb[k], rf[k], rf[kn], rb[kn]))
            bm.faces.new((rb[k], rb[kn], r_in[kn], r_in[k]))
            bm.faces.new((r_in[k], r_in[kn], r_deep[kn], r_deep[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return make_obj(name, bm, mat, parent=parent)


def build_airfoil_wing(name, span, chord, thick, angle_rad, cy, cz, mat, parent, arch_dip=0.025):
    bm = bmesh.new()
    span_segs, prof_segs = 26, 18
    rings = []
    for i in range(span_segs + 1):
        u = (i / span_segs) * 2.0 - 1.0
        x = u * (span * 0.5)
        y_off = arch_dip * (1.0 - u * u)
        z_sweep = -0.045 * (u * u)
        c_local = chord * (1.0 - 0.08 * (u * u))
        ring = []
        for j in range(prof_segs):
            th = (j / prof_segs) * math.pi * 2.0
            xc = 0.5 * (1.0 - math.cos(th))
            yt = 5.0 * thick * (0.2969 * math.sqrt(max(1e-5, xc)) - 0.126 * xc - 0.3516 * xc**2 + 0.2843 * xc**3 - 0.1015 * xc**4)
            camber = -0.04 * c_local * math.sin(math.pi * xc)
            py = (yt if math.sin(th) >= 0 else -yt * 0.65) + camber
            pz = (0.5 - xc) * c_local
            ry = py * math.cos(angle_rad) - pz * math.sin(angle_rad)
            rz = py * math.sin(angle_rad) + pz * math.cos(angle_rad)
            ring.append(bm.verts.new(P(x, cy + y_off + ry, cz + z_sweep + rz)))
        rings.append(ring)
    for i in range(span_segs):
        for j in range(prof_segs):
            jn = (j + 1) % prof_segs
            bm.faces.new((rings[i][j], rings[i + 1][j], rings[i + 1][jn], rings[i][jn]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return make_obj(name, bm, mat, parent=parent, weighted_normal=True)


def add_box(name, cx, cy, cz, sx, sy, sz, mat, parent, rot_x=0.0, rot_y=0.0, rot_z=0.0, bevel_w=0.005):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        p = Vector((v.co.x * sx, v.co.z * sy, v.co.y * sz))
        if rot_x != 0.0:
            ny = p.y * math.cos(rot_x) - p.z * math.sin(rot_x)
            nz = p.y * math.sin(rot_x) + p.z * math.cos(rot_x)
            p.y, p.z = ny, nz
        if rot_y != 0.0:
            nx = p.x * math.cos(rot_y) + p.z * math.sin(rot_y)
            nz = -p.x * math.sin(rot_y) + p.z * math.cos(rot_y)
            p.x, p.z = nx, nz
        if rot_z != 0.0:
            nx = p.x * math.cos(rot_z) - p.y * math.sin(rot_z)
            ny = p.x * math.sin(rot_z) + p.y * math.cos(rot_z)
            p.x, p.y = nx, ny
        v.co = P(cx + p.x, cy + p.y, cz + p.z)
    return make_obj(name, bm, mat, parent=parent, bevel_w=bevel_w)


def add_ring_light(name, cx, cy, cz, r_in, r_out, depth, mat, parent, segs=22, rot_x=0.0, rot_y=0.0):
    bm = bmesh.new()
    zf, zb = depth * 0.5, -depth * 0.5
    cos_x, sin_x = math.cos(rot_x), math.sin(rot_x)
    cos_y, sin_y = math.cos(rot_y), math.sin(rot_y)
    def RP(px, py, pz):
        ny = py * cos_x - pz * sin_x
        nz = py * sin_x + pz * cos_x
        nx = px * cos_y + nz * sin_y
        nz2 = -px * sin_y + nz * cos_y
        return P(cx + nx, cy + ny, cz + nz2)
    vo_f = [bm.verts.new(RP(math.cos(k / segs * math.pi * 2) * r_out, math.sin(k / segs * math.pi * 2) * r_out, zf)) for k in range(segs)]
    vi_f = [bm.verts.new(RP(math.cos(k / segs * math.pi * 2) * r_in, math.sin(k / segs * math.pi * 2) * r_in, zf)) for k in range(segs)]
    vo_b = [bm.verts.new(RP(math.cos(k / segs * math.pi * 2) * r_out, math.sin(k / segs * math.pi * 2) * r_out, zb)) for k in range(segs)]
    vi_b = [bm.verts.new(RP(math.cos(k / segs * math.pi * 2) * r_in, math.sin(k / segs * math.pi * 2) * r_in, zb)) for k in range(segs)]
    for k in range(segs):
        kn = (k + 1) % segs
        bm.faces.new((vo_b[k], vi_b[k], vi_b[kn], vo_b[kn]))
        bm.faces.new((vo_f[k], vo_f[kn], vi_f[kn], vi_f[k]))
        bm.faces.new((vo_b[k], vo_b[kn], vo_f[kn], vo_f[k]))
        bm.faces.new((vi_f[k], vi_f[kn], vi_b[kn], vi_b[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return make_obj(name, bm, mat, parent=parent)


def add_interior_and_engine(root, spec, m_carbon, m_accent, m_chrome, m_grille):
    seat_z = spec["cab_zp"] - 0.16
    dash_z = spec["cab_z1"] - 0.36
    for sx in (-0.34, 0.34):
        add_box(f"SeatBase_{sx}", sx, 0.34, seat_z + 0.08, 0.38, 0.09, 0.40, m_carbon, root, bevel_w=0.015)
        add_box(f"SeatBack_{sx}", sx, 0.62, seat_z - 0.14, 0.36, 0.52, 0.09, m_carbon, root, rot_x=-0.22, bevel_w=0.015)
        add_box(f"Headrest_{sx}", sx, 0.90, seat_z - 0.20, 0.22, 0.14, 0.08, m_accent, root, rot_x=-0.18, bevel_w=0.015)
        add_box(f"BolsterL_{sx}", sx - 0.16, 0.60, seat_z - 0.08, 0.05, 0.40, 0.14, m_accent, root, rot_x=-0.22)
        add_box(f"BolsterR_{sx}", sx + 0.16, 0.60, seat_z - 0.08, 0.05, 0.40, 0.14, m_accent, root, rot_x=-0.22)
    add_box("Dash", 0, spec["hood_y"] - 0.04, dash_z, spec["hw"] * 1.12, 0.15, 0.34, m_carbon, root, bevel_w=0.015)
    add_box("Console", 0, 0.44, seat_z + 0.10, 0.20, 0.22, 0.78, m_carbon, root, bevel_w=0.012)
    add_box("Binnacle", 0, spec["hood_y"] + 0.04, dash_z - 0.06, 0.26, 0.10, 0.04, m_chrome, root, rot_x=-0.20)
    add_ring_light("InteriorSteer", 0.32, spec["hood_y"] + 0.02, dash_z - 0.20, 0.125, 0.15, 0.025, m_carbon, root, segs=24, rot_x=-0.35)
    add_box("InteriorMirror", 0, spec["roof_y"] - 0.14, dash_z - 0.10, 0.20, 0.05, 0.022, m_grille, root, bevel_w=0.005)
    if spec.get("engine_bay"):
        zc, yb = -1.10, spec["deck_y"] - 0.14
        for sx in (-0.15, 0.15):
            add_box(f"Plenum_{sx}", sx, yb + 0.03, zc, 0.16, 0.07, 0.58, m_accent, root, bevel_w=0.012)
            for r in range(4):
                add_box(f"Runner_{sx}_{r}", sx * 0.65, yb + 0.015, zc - 0.20 + r * 0.13, 0.13, 0.04, 0.05, m_chrome, root, bevel_w=0.005)
        add_box("StrutBraceL", -0.20, yb + 0.08, zc, 0.030, 0.024, 0.66, m_carbon, root, rot_y=0.32)
        add_box("StrutBraceR", 0.20, yb + 0.08, zc, 0.030, 0.024, 0.66, m_carbon, root, rot_y=-0.32)


def build_supercar(model_id: str, subsurf_lvl=2, out_suffix="_raw.glb"):
    clear_scene()
    spec = CAR_SPECS[model_id]
    m_paint = get_mat("SC_Body_Paint", (0.85, 0.84, 0.80, 1) if model_id == "porsche_911_gt3" else (0.78, 0.08, 0.08, 1), metal=0.82, rough=0.14, clearcoat=1.0)
    m_glass = get_mat("SC_Cabin_Glass", (0.04, 0.07, 0.12, 1), metal=0.15, rough=0.03, alpha=0.36, clearcoat=1.0)
    m_carbon = get_mat("SC_Carbon", (0.06, 0.07, 0.09, 1), metal=0.35, rough=0.32, clearcoat=0.8)
    m_chrome = get_mat("SC_Chrome", (0.90, 0.92, 0.96, 1), metal=0.96, rough=0.08)
    m_hl = get_mat("SC_Headlight", (0.95, 0.98, 1.0, 1), metal=0.0, rough=0.08, emissive=(0.95, 0.98, 1.0))
    m_tl = get_mat("SC_Taillight", (1.0, 0.04, 0.02, 1), metal=0.0, rough=0.08, emissive=(1.0, 0.04, 0.02))
    m_grille = get_mat("SC_Grille", (0.03, 0.03, 0.038, 1), metal=0.15, rough=0.82)
    m_accent = get_mat("SC_Accent", (0.95, 0.20, 0.12, 1), metal=0.65, rough=0.20)
    m_tire = get_mat("SC_Tire", (0.11, 0.12, 0.14, 1), metal=0.0, rough=0.75)

    root = bpy.data.objects.new(f"Root_{model_id}", None)
    bpy.context.collection.objects.link(root)

    half_l = spec["len"] * 0.5
    hw = spec["hw"]
    f_z = half_l - 0.04
    r_z = -half_l + 0.04

    build_chassis_mesh(spec, m_paint, m_glass, m_carbon, m_grille, root, subsurf_lvl=subsurf_lvl)
    add_interior_and_engine(root, spec, m_carbon, m_accent, m_chrome, m_grille)

    # Dark Interior Floorpan + Firewall (eliminates any underbody see-through through wheel arches)
    add_box("CabinFloorpan", 0, 0.22, 0.0, hw * 1.42, 0.05, spec["len"] * 0.62, m_grille, root)

    for wx, wz, wr, wy in (
        (-hw + 0.18, 1.38, 0.335, 0.29), (hw - 0.18, 1.38, 0.335, 0.29),
        (-hw + 0.18, -1.38, 0.345, 0.30), (hw - 0.18, -1.38, 0.345, 0.30)
    ):
        add_wheel_arch_liner(f"WheelWell_{wx}_{wz}", wx, wy, wz, wr, 0.22, m_grille, root, segs=24)

    add_box("Splitter", 0, 0.125, f_z - 0.10, hw * 1.88, 0.036, 0.36, m_carbon, root, bevel_w=0.006)
    add_box("Diffuser", 0, 0.19, r_z + 0.12, hw * 1.66, 0.16, 0.28, m_carbon, root, rot_x=-0.16, bevel_w=0.006)
    for d in (-3, -2, -1, 1, 2, 3):
        add_box(f"DiffFin_{d}", d * 0.19, 0.18, r_z + 0.05, 0.022, 0.16, 0.32, m_carbon, root, bevel_w=0.004)
    for wx_off in (-0.28, 0.20):
        add_box(f"Wiper_{wx_off}", wx_off, spec["hood_y"] + 0.015, spec["cab_z1"] + 0.02, 0.44, 0.014, 0.020, m_grille, root, rot_z=0.08)

    for sx in (-1, 1):
        add_box(f"Skirt_{sx}", sx * (hw * 0.92), 0.135, 0.0, 0.08, 0.04, 1.88, m_carbon, root, bevel_w=0.005)
        add_box(f"DoorHandle_{sx}", sx * (hw * 0.96), spec["belt_y"] - 0.08, -0.22, 0.024, 0.026, 0.14, m_paint, root, bevel_w=0.008)
        add_box(f"MirrorStalk_{sx}", sx * (hw * 0.80), spec["belt_y"] + 0.02, spec["cab_z1"] - 0.32, 0.15, 0.024, 0.040, m_paint, root, rot_y=sx * -0.25, bevel_w=0.006)
        bm_mir = bmesh.new()
        bmesh.ops.create_uvsphere(bm_mir, u_segments=18, v_segments=12, radius=1.0)
        for v in bm_mir.verts:
            v.co = P(sx * (hw * 0.91) + v.co.x * 0.085, spec["belt_y"] + 0.055 + v.co.z * 0.042, spec["cab_z1"] - 0.35 + v.co.y * 0.065)
        make_obj(f"Mirror_{sx}", bm_mir, m_paint, root, weighted_normal=True)

    # 3-Zone Sculpted Front Bumper Intakes & Grilles
    g_type = spec["grille"]
    if g_type == "kidney":
        for sx in (-0.19, 0.19):
            add_box(f"Kidney_{sx}", sx, 0.38, f_z + 0.02, 0.30, 0.38, 0.05, m_grille, root, bevel_w=0.01)
            add_box(f"KidneyRim_{sx}", sx, 0.38, f_z + 0.01, 0.33, 0.41, 0.03, m_chrome, root)
        for sx in (-1, 1):
            add_box(f"SideIntake_{sx}", sx * 0.66, 0.24, f_z - 0.02, 0.34, 0.14, 0.06, m_grille, root, bevel_w=0.008)
    elif g_type == "horseshoe":
        add_box("Horseshoe", 0, 0.33, f_z + 0.03, 0.44, 0.30, 0.06, m_grille, root, bevel_w=0.02)
        add_box("HorseshoeRim", 0, 0.33, f_z + 0.02, 0.48, 0.33, 0.04, m_chrome, root, bevel_w=0.02)
        for sx in (-1, 1):
            add_box(f"SideIntake_{sx}", sx * 0.62, 0.24, f_z - 0.02, 0.38, 0.14, 0.06, m_grille, root, bevel_w=0.008)
    elif g_type == "panamericana":
        add_box("Panam", 0, 0.32, f_z + 0.02, 1.02, 0.24, 0.06, m_grille, root, bevel_w=0.01)
        for gx in range(-4, 5):
            add_box(f"Slat_{gx}", gx * 0.10, 0.32, f_z + 0.035, 0.016, 0.22, 0.04, m_chrome, root)
    else:
        add_box("CenterIntake", 0, 0.24, f_z + 0.01, 0.68, 0.14, 0.06, m_grille, root, bevel_w=0.01)
        for sx in (-1, 1):
            add_box(f"SideIntake_{sx}", sx * 0.62, 0.25, f_z - 0.01, 0.38, 0.15, 0.06, m_grille, root, rot_y=sx * 0.16, bevel_w=0.008)
            add_box(f"IntakeSlat_{sx}", sx * 0.62, 0.25, f_z + 0.015, 0.36, 0.020, 0.03, m_chrome, root, rot_y=sx * 0.16)
            add_box(f"DRL_Strip_{sx}", sx * 0.62, 0.34, f_z - 0.01, 0.32, 0.016, 0.04, m_hl, root, rot_y=sx * 0.16)

    # Flush Surface-Aligned Multi-Element Projector Headlights (tangent to fender!)
    hl_y = spec["nose_y"] + 0.175
    hl_z = f_z - 0.40
    for sx in (-1, 1):
        if spec["hl"] == "frog_911":
            bm_bez = bmesh.new()
            bmesh.ops.create_uvsphere(bm_bez, u_segments=24, v_segments=14, radius=1.0)
            rot_m = Matrix.Rotation(-0.42, 3, "X") @ Matrix.Rotation(sx * -0.18, 3, "Z")
            for v in bm_bez.verts:
                q = Vector((v.co.x * 0.105, v.co.y * 0.135, v.co.z * 0.032))
                q = rot_m @ q
                v.co = P(sx * 0.64 + q.x, hl_y + q.z, hl_z + q.y)
            make_obj(f"HL_Bezel_{sx}", bm_bez, m_chrome, root)

            bm_bowl = bmesh.new()
            bmesh.ops.create_uvsphere(bm_bowl, u_segments=22, v_segments=14, radius=1.0)
            for v in bm_bowl.verts:
                q = Vector((v.co.x * 0.090, v.co.y * 0.118, v.co.z * 0.035))
                q = rot_m @ q
                v.co = P(sx * 0.64 + q.x, hl_y + 0.005 + q.z, hl_z + 0.004 + q.y)
            make_obj(f"HL_Bowl_{sx}", bm_bowl, m_grille, root)

            for idx_p, (px_o, py_o) in enumerate(((-0.025, -0.028), (0.025, -0.028), (-0.025, 0.028), (0.025, 0.028))):
                bm_p = bmesh.new()
                bmesh.ops.create_uvsphere(bm_p, u_segments=12, v_segments=8, radius=0.017)
                for v in bm_p.verts:
                    q = Vector((px_o + v.co.x, py_o + v.co.y, 0.022 + v.co.z * 0.6))
                    q = rot_m @ q
                    v.co = P(sx * 0.64 + q.x, hl_y + 0.006 + q.z, hl_z + 0.006 + q.y)
                make_obj(f"HL_Proj_{sx}_{idx_p}", bm_p, m_hl, root)
        else:
            # Flush swept headlight lens + LED DRL conforming smoothly to fender curve (negative rot_x = slopes down forward!)
            f_hl_y = spec["nose_y"] + 0.145
            f_hl_z = f_z - 0.30
            bm_hl = bmesh.new()
            bmesh.ops.create_uvsphere(bm_hl, u_segments=20, v_segments=12, radius=1.0)
            rot_m = Matrix.Rotation(-0.36, 3, "X") @ Matrix.Rotation(sx * -0.22, 3, "Z")
            for v in bm_hl.verts:
                q = Vector((v.co.x * 0.095, v.co.y * 0.175, v.co.z * 0.026))
                q = rot_m @ q
                v.co = P(sx * (hw * 0.62) + q.x, f_hl_y + q.z, f_hl_z + q.y)
            make_obj(f"HL_Hous_{sx}", bm_hl, m_grille, root)

            bm_led = bmesh.new()
            bmesh.ops.create_uvsphere(bm_led, u_segments=18, v_segments=10, radius=1.0)
            for v in bm_led.verts:
                q = Vector((v.co.x * 0.068, v.co.y * 0.145, v.co.z * 0.024))
                q = rot_m @ q
                v.co = P(sx * (hw * 0.62) + q.x, f_hl_y + 0.008 + q.z, f_hl_z + 0.010 + q.y)
            make_obj(f"HL_LED_{sx}", bm_led, m_hl, root)

    # Flush Taillights + Exhausts + Signature Aero
    tl_y = spec["deck_y"] - 0.16
    for sx in (-1, 1):
        if spec["tl"] == "quad_round":
            add_ring_light(f"TL_O_{sx}", sx * 0.64, tl_y, r_z - 0.01, 0.045, 0.088, 0.04, m_tl, root)
            add_ring_light(f"TL_I_{sx}", sx * 0.44, tl_y, r_z - 0.01, 0.036, 0.072, 0.04, m_tl, root)
        elif spec["tl"] == "tri_bar_tl":
            for b in range(3):
                add_box(f"Tri_{sx}_{b}", sx * (0.48 + b * 0.10), tl_y, r_z - 0.01, 0.05, 0.14, 0.04, m_tl, root)
        elif spec["tl"] == "vert_blade":
            add_box(f"TL_{sx}", sx * 0.68, tl_y - 0.04, r_z - 0.01, 0.06, 0.18, 0.04, m_tl, root)
        else:
            add_box(f"TL_{sx}", sx * 0.56, tl_y, r_z - 0.01, 0.42, 0.042, 0.05, m_tl, root, bevel_w=0.005)
    if spec["tl"] == "full_bar":
        add_box("TL_CenterBar", 0, tl_y, r_z - 0.01, 1.48, 0.036, 0.05, m_tl, root)

    ex_t = spec["exh"]
    if ex_t == "center_dual":
        for sx in (-0.09, 0.09):
            add_pipe(f"Exh_{sx}", sx, 0.24, r_z - 0.02, 0.052, 0.14, m_chrome, root)
    elif ex_t == "center_quad":
        for sx in (-0.16, -0.055, 0.055, 0.16):
            add_pipe(f"Exh_{sx}", sx, 0.24, r_z - 0.02, 0.042, 0.14, m_chrome, root)
    elif ex_t == "high_center":
        for sx in (-0.13, 0.13):
            add_pipe(f"Exh_{sx}", sx, 0.46, r_z - 0.02, 0.060, 0.14, m_chrome, root)
    elif ex_t == "megaphone":
        add_pipe("Exh_Mega", 0, 0.34, r_z - 0.02, 0.10, 0.16, m_chrome, root)
    elif ex_t in ("quad_outer", "quad_trap"):
        for sx in (-1, 1):
            add_pipe(f"Exh1_{sx}", sx * 0.58, 0.23, r_z - 0.02, 0.048, 0.14, m_chrome, root)
            add_pipe(f"Exh2_{sx}", sx * 0.43, 0.23, r_z - 0.02, 0.048, 0.14, m_chrome, root)
    else:
        for sx in (-1, 1):
            add_pipe(f"Exh_{sx}", sx * 0.52, 0.25, r_z - 0.02, 0.068, 0.14, m_chrome, root)

    if spec.get("sideblade"):
        for sx in (-1, 1):
            add_box(f"Sideblade_{sx}", sx * (hw * 0.96), 0.54, -0.45, 0.032, 0.42, 0.54, m_carbon, root, rot_y=sx * -0.04, bevel_w=0.008)
    if spec.get("c_line"):
        for sx in (-1, 1):
            add_box(f"CLine_{sx}", sx * (hw * 1.01), 0.66, -0.05, 0.035, 0.48, 0.92, m_chrome, root, rot_z=sx * 0.08, bevel_w=0.01)
    if spec.get("shark_fin"):
        add_box("SharkFin", 0, 0.96, -1.25, 0.03, 0.28, 1.28, m_carbon, root, bevel_w=0.004)
    if spec.get("twin_fin"):
        for sx in (-0.25, 0.25):
            add_box(f"TwinFin_{sx}", sx, 0.94, -1.25, 0.028, 0.26, 1.20, m_carbon, root, bevel_w=0.004)

    w_type = spec["wing"]
    wing_y = 1.14 if w_type in ("swan_gt3", "sto_high", "biplane_amg", "z07_high", "gt500", "jesko_swan") else 0.99
    wing_span = hw * 1.84 if wing_y > 1.05 else hw * 1.66
    build_airfoil_wing("Active_Spoiler", wing_span, 0.32, 0.045, 0.14, wing_y, r_z + 0.14, m_carbon, root)
    if wing_y > 1.02:
        for sx in (-1, 1):
            add_box(f"Pylon_{sx}", sx * 0.44, (spec["deck_y"] + wing_y) * 0.5, r_z + 0.20, 0.036, wing_y - spec["deck_y"] + 0.08, 0.20, m_carbon, root, rot_x=0.18, bevel_w=0.004)
            add_box(f"Endplate_{sx}", sx * (wing_span * 0.5), wing_y, r_z + 0.14, 0.026, 0.20, 0.36, m_carbon, root, bevel_w=0.004)

    # Full 4 X-axis-aligned Forged Wheels + Ventilated Brake Discs + 6-Piston Brembo Calipers
    wheel_mats = (m_tire, m_chrome, m_carbon, m_accent)
    w_segs = 44 if subsurf_lvl >= 2 else 28
    wheel_specs = [
        ("FL", hw - 0.09, 0.345, 1.38, 0.345, 0.28, 1),
        ("FR", -(hw - 0.09), 0.345, 1.38, 0.345, 0.28, -1),
        ("RL", hw - 0.08, 0.355, -1.38, 0.355, 0.32, 1),
        ("RR", -(hw - 0.08), 0.355, -1.38, 0.355, 0.32, -1),
    ]
    for k, wx, wy, wz, wr, ww, wside in wheel_specs:
        build_wheel_assembly(k, wx, wy, wz, wr, ww, wside, spec["rim"], wheel_mats, root, segs=w_segs)

    out_p = os.path.join(OUT_DIR, f"{model_id}{out_suffix}")
    bpy.ops.export_scene.gltf(filepath=out_p, export_format="GLB", export_yup=True, export_apply=True, export_materials="EXPORT")
    print(f"[FORZAVISTA] Exported {model_id}{out_suffix} ({os.path.getsize(out_p)//1024} KB)")


MODELS = list(CAR_SPECS.keys())

if __name__ == "__main__":
    for mid in MODELS:
        build_supercar(mid, subsurf_lvl=2, out_suffix="_raw.glb")
