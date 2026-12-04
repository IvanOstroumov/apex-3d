"""
Bespoke 3D Builder: BUGATTI CHIRON
Verified 1:1 specs: L=4.544m, W=2.038m (ultra-wide hypercar!), H=1.212m, Wheelbase=2.711m
5+ Reference Signatures:
  1. UNMISTAKABLE CHROMED BUGATTI HORSESHOE FRONT GRILLE conformed cleanly to the nose
  2. Iconic 8-EYE (4 crisp square LEDs per side!) recessed horizontal headlights
  3. Signature SWEEPING METALLIC CHROME C-LINE ARCH wrapping smoothly around the door & W16 intake
  4. Central Type 57 Atlantic dorsal spine crest running over hood, roof, and rear W16 bay
  5. Cavernous open rear mesh bay featuring a SINGLE RAZOR-THIN FULL-WIDTH RED LED LIGHTBAR + flush active wing
"""
import math
import bpy
import bmesh
from mathutils import Vector
from cars.common import (
    clear_scene, get_materials, link_obj, add_loft_shell, cut_wheel_arches,
    make_bvh, build_greenhouse, build_interior, build_engine_bay, build_side_mirrors,
    build_diffuser_and_exhausts, build_wheel_set, set_smooth_weighted,
    add_conformed_patch, make_rect_grid,
    add_flush_side_skirts, add_curved_splitter, add_airfoil_wing, export_glb
)


def make_hyper_section(y, hw_low, hw_mid, hw_top, z_low, z_mid, z_belt, z_ctr):
    return (y, [
        (0.0,           z_low),
        (hw_low,        z_low + 0.018),
        (hw_mid,        z_mid),
        (hw_top,        z_belt),
        (hw_top * 0.62, z_ctr + 0.018),
        (0.0,           z_ctr + 0.024),
    ])


def add_smooth_tube(name, pts, radius, mat, parent=None, segs=12):
    """Builds a smooth continuous curved circular tube along a 3D polyline (for Chiron Horseshoe & C-Line!)."""
    bm = bmesh.new()
    rings = []
    n = len(pts)
    for i, p in enumerate(pts):
        if i == 0:
            t = (pts[1] - pts[0]).normalized()
        elif i == n - 1:
            t = (pts[-1] - pts[-2]).normalized()
        else:
            t = (pts[i + 1] - pts[i - 1]).normalized()
        up = Vector((0, 0, 1)) if abs(t.z) < 0.92 else Vector((0, 1, 0))
        u = t.cross(up).normalized()
        v = t.cross(u).normalized()
        ring = []
        for s in range(segs):
            ang = (s / segs) * math.pi * 2.0
            ring.append(bm.verts.new(p + (u * math.cos(ang) + v * math.sin(ang)) * radius))
        rings.append(ring)
    for i in range(n - 1):
        for s in range(segs):
            ns = (s + 1) % segs
            bm.faces.new((rings[i][s], rings[i][ns], rings[i + 1][ns], rings[i + 1][s]))
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    m = bpy.data.meshes.new(name)
    bm.to_mesh(m)
    bm.free()
    obj = bpy.data.objects.new(name, m)
    obj.data.materials.append(mat)
    link_obj(obj, parent)
    set_smooth_weighted(obj, 48.0, weighted=False)
    return obj


def build():
    clear_scene()
    mats = get_materials(paint_rgb=(0.04, 0.24, 0.72), accent_rgb=(0.05, 0.07, 0.12))  # Bugatti French Racing Blue!
    root = bpy.data.objects.new("Root_Bugatti_Chiron", None)
    link_obj(root)

    y_f, y_r = -1.36, 1.35
    r_f, r_r = 0.345, 0.36
    tf, tr = 0.89, 0.92

    # Ultra-wide, planted, muscular Bugatti hypercar body (W=2.04m!)
    sections = [
        make_hyper_section(-2.27, 0.68, 0.80, 0.72, 0.12, 0.34, 0.50, 0.49),
        make_hyper_section(-2.06, 0.88, 0.98, 0.92, 0.11, 0.42, 0.62, 0.59),
        make_hyper_section(-1.68, 0.95, 1.02, 0.97, 0.11, 0.48, 0.75, 0.71),
        make_hyper_section(-1.36, 0.96, 1.03, 0.98, 0.11, 0.52, 0.80, 0.77),
        make_hyper_section(-0.72, 0.93, 0.99, 0.95, 0.11, 0.52, 0.81, 0.80),
        make_hyper_section( 0.02, 0.93, 0.99, 0.95, 0.11, 0.53, 0.83, 0.82),
        make_hyper_section( 0.68, 0.96, 1.02, 0.98, 0.12, 0.55, 0.86, 0.84),
        make_hyper_section( 1.35, 0.98, 1.04, 1.00, 0.13, 0.58, 0.89, 0.86),
        make_hyper_section( 1.88, 0.95, 1.01, 0.97, 0.15, 0.58, 0.90, 0.86),
        make_hyper_section( 2.18, 0.88, 0.94, 0.90, 0.19, 0.57, 0.88, 0.85),
        make_hyper_section( 2.27, 0.80, 0.86, 0.82, 0.23, 0.55, 0.86, 0.83),
    ]
    body = add_loft_shell("Body_Chassis", sections, mats["paint"], sharp_edges=False, parent=root)
    bvh = make_bvh(body)
    cut_wheel_arches(body, y_f, y_r, tf, tr, r_f, r_r, arch_margin=0.042, mats=mats, parent=root)

    # Sculpted curved Chiron canopy (H=1.21m)
    build_greenhouse(
        "Chiron_Cabin", z_belt=0.81, z_roof=1.21,
        y_ws_bot=-0.88, y_ws_top=-0.16, y_roof_end=0.64, y_rear_bot=1.78,
        w_base_f=0.76, w_base_r=0.76, w_roof_f=0.60, w_roof_r=0.58,
        mats=mats, parent=root, roof_mat_key="accent", pillar_mat_key="accent",
        wraparound=False, rear_louvers=False, fastback_slope=True
    )

    # 1. UNMISTAKABLE BUGATTI SMOOTH CHROMED HORSESHOE GRILLE (conformed cleanly to nose!)
    add_curved_splitter("Chiron_Splitter", y_nose=-2.26, z_low=0.115, half_w_tip=0.82, half_w_back=0.95, depth=0.40, mat=mats["carbon"], parent=root)
    # Dark horseshoe grille mesh conformed to front nose
    add_conformed_patch("Chiron_HorseshoeMesh", bvh, make_rect_grid(-0.22, 0.22, 0.17, 0.51, 8, 6), "front", mats["grille"], thickness=0.024, proud=0.012, parent=root)
    # Smooth continuous tubular Chrome Horseshoe U-arch hugging the nose!
    hs_pts = []
    for k in range(17):
        ang = -0.15 + (math.pi + 0.30) * (k / 16.0)
        ux = math.cos(ang) * 0.235
        uz = 0.34 + math.sin(ang) * 0.19
        hit, _, _, _ = bvh.ray_cast(Vector((ux, -3.5, uz)), Vector((0, 1, 0)), 4.0)
        hy = hit.y - 0.018 if hit is not None else -2.29
        hs_pts.append(Vector((ux, hy, uz)))
    # Close lower flat bottom of horseshoe
    hs_pts.insert(0, Vector(( 0.22, hs_pts[0].y, 0.17)))
    hs_pts.append(Vector((-0.22, hs_pts[-1].y, 0.17)))
    hs_pts.append(Vector(( 0.22, hs_pts[0].y, 0.17)))
    add_smooth_tube("Chiron_ChromeHorseshoe", hs_pts, 0.022, mats["chrome"], parent=root)

    # Wide flanking front cooling intakes
    for side in (-1, 1):
        add_conformed_patch(f"Chiron_FrontMouth_{side}", bvh, make_rect_grid(side * 0.32, side * 0.78, 0.16, 0.38, 7, 4), "front", mats["grille"], thickness=0.022, proud=0.008, parent=root)

    # 2. ICONIC BUGATTI CHIRON 8-EYE (4 CRISP SQUARE LEDS PER SIDE!) FLUSH HEADLIGHTS!
    for side in (-1, 1):
        add_conformed_patch(f"Chiron_HL_Recess_{side}", bvh, make_rect_grid(side * 0.40, side * 0.82, 0.45, 0.54, 8, 4), "front", mats["grille"], thickness=0.024, proud=0.010, parent=root)
        for eye in range(4):
            ex0 = side * (0.43 + eye * 0.095)
            ex1 = side * (0.49 + eye * 0.095)
            add_conformed_patch(f"Chiron_Eye_{side}_{eye}", bvh, make_rect_grid(min(ex0, ex1), max(ex0, ex1), 0.472, 0.518, 3, 3), "front", mats["headlight"], thickness=0.014, proud=0.018, parent=root)

    # 3. SIGNATURE SWEEPING METALLIC CHROME C-LINE ARCH (smooth continuous tube hugging body flank!)
    add_flush_side_skirts(bvh, y_f, y_r, r_f, r_r, z_low=0.11, mat=mats["carbon"], parent=root)
    for side in (-1, 1):
        ax = "right" if side > 0 else "left"
        # Dark recessed W16 side air intake cavity cradled inside the C-Line
        add_conformed_patch(f"Chiron_W16Intake_{side}", bvh, make_rect_grid(0.36, 0.86, 0.28, 0.76, 7, 7), ax, mats["grille"], thickness=0.024, proud=0.010, parent=root)
        # Smooth continuous tubular Chrome C-Line sweeping down from roof rail around rear of door!
        raw_c = [
            (0.62, -0.14, 1.18),
            (0.61,  0.46, 1.17),
            (0.76,  0.84, 0.94),
            (0.94,  0.90, 0.72),
            (0.99,  0.80, 0.48),
            (0.98,  0.44, 0.26),
            (0.94, -0.32, 0.19),
        ]
        c_pts = []
        for rx, ry, rz in raw_c:
            if rz < 0.88:
                hit, _, _, _ = bvh.ray_cast(Vector((side * 2.0, ry, rz)), Vector((-side, 0, 0)), 1.8)
                px = hit.x + side * 0.014 if hit is not None else side * rx
            else:
                px = side * rx
            c_pts.append(Vector((px, ry, rz)))
        add_smooth_tube(f"Chiron_CLine_{side}", c_pts, 0.024, mats["chrome"], parent=root)

    # 4. Central Type 57 Atlantic Dorsal Spine Ridge (flush on hood & rear!)
    add_conformed_patch("Chiron_SpineHood", bvh, make_rect_grid(-0.018, 0.018, -2.06, -0.94, 3, 10), "top", mats["chrome"], thickness=0.014, proud=0.012, parent=root)
    add_conformed_patch("Chiron_SpineRear", bvh, make_rect_grid(-0.020, 0.020, 1.56, 2.22, 3, 8), "top", mats["chrome"], thickness=0.016, proud=0.014, parent=root)

    # 5. Cavernous Open Rear Honeycomb Bay + SINGLE RAZOR-THIN FULL-WIDTH RED LED LIGHTBAR + Flush Active Wing!
    add_conformed_patch("Chiron_RearCavity", bvh, make_rect_grid(-0.80, 0.80, 0.38, 0.78, 14, 6), "rear", mats["grille"], thickness=0.026, proud=0.010, parent=root)
    add_conformed_patch("Chiron_LightbarLED", bvh, make_rect_grid(-0.78, 0.78, 0.64, 0.675, 16, 3), "rear", mats["taillight"], thickness=0.016, proud=0.018, parent=root)
    add_airfoil_wing(
        "Chiron_ActiveWing", y_pos=2.16, z_pos=0.94, span=1.58, chord=0.28,
        mat_blade=mats["carbon"], mat_end=mats["carbon"],
        pylon_xs=(-0.42, 0.42), y_deck=2.08, z_deck=0.84,
        parent=root, swan_neck=False, sweep=0.02, endplate_h=0.05
    )

    build_diffuser_and_exhausts(2.26, 0.14, 1.84, mats, exhaust_style="quad_wide", parent=root, fin_count=6)
    build_side_mirrors(0.89, -0.54, 0.85, mats, parent=root, stalk_style="door")
    build_interior(y_cockpit=0.00, z_floor=0.20, z_belt=0.80, mats=mats, parent=root)
    build_engine_bay(y_engine=1.24, z_base=0.66, mats=mats, v_type="v12", parent=root)
    build_wheel_set(y_f, y_r, tf, tr, r_f, r_r, 0.28, 0.35, mats, style="turbine10", root=root)

    export_glb("bugatti_chiron", root)


if __name__ == "__main__":
    build()
