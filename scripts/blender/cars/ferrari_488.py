"""
Bespoke 3D Builder: FERRARI 488 PISTA
Verified 1:1 specs: L=4.605m, W=1.975m, H=1.206m, Wheelbase=2.650m
5+ Reference Signatures:
  1. F1-derived central S-Duct hood channel + racing NART center stripe + low swooping nose
  2. Swept-back vertical boomerang Ferrari LED headlights flowing up the curved front fenders
  3. Signature split scalloped twin-channel side air intakes feeding the twin-turbo V8
  4. Sweeping C-pillar flying buttresses framing the sunken transparent V8 engine cover
  5. Iconic TWIN ROUND Ferrari taillights + blown Dolphin-Tail integrated spoiler + dual wide exhausts + 5-spoke star wheels
"""
import math
import bpy
from mathutils import Vector
from cars.common import (
    clear_scene, get_materials, link_obj, add_loft_shell, cut_wheel_arches,
    make_bvh, build_greenhouse, build_interior, build_engine_bay, build_side_mirrors,
    build_diffuser_and_exhausts, build_wheel_set, add_cyl, add_beam,
    add_conformed_patch, make_rect_grid,
    add_flush_side_skirts, add_curved_splitter, export_glb
)


def make_section(y, hw_low, hw_mid, hw_top, z_low, z_mid, z_belt, z_ctr):
    return (y, [
        (0.0,           z_low),
        (hw_low,        z_low + 0.018),
        (hw_mid,        z_mid),
        (hw_top,        z_belt),
        (hw_top * 0.64, z_ctr + 0.020),
        (0.0,           z_ctr - 0.012),  # subtle central Ferrari S-Duct valley!
    ])


def build():
    clear_scene()
    mats = get_materials(paint_rgb=(0.82, 0.04, 0.04), accent_rgb=(0.94, 0.94, 0.96))
    root = bpy.data.objects.new("Root_Ferrari_488_Pista", None)
    link_obj(root)

    y_f, y_r = -1.32, 1.33
    r_f, r_r = 0.34, 0.355
    tf, tr = 0.86, 0.88

    sections = [
        make_section(-2.30, 0.64, 0.74, 0.64, 0.12, 0.30, 0.44, 0.42),
        make_section(-2.08, 0.84, 0.93, 0.85, 0.11, 0.39, 0.56, 0.51),
        make_section(-1.68, 0.92, 0.98, 0.93, 0.11, 0.47, 0.72, 0.64),
        make_section(-1.32, 0.94, 0.99, 0.95, 0.11, 0.51, 0.79, 0.73),
        make_section(-0.74, 0.90, 0.95, 0.90, 0.11, 0.51, 0.80, 0.78),
        make_section( 0.00, 0.89, 0.94, 0.89, 0.11, 0.52, 0.82, 0.80),
        make_section( 0.70, 0.94, 0.99, 0.95, 0.12, 0.55, 0.86, 0.84),
        make_section( 1.33, 0.97, 1.01, 0.97, 0.13, 0.58, 0.90, 0.86),
        make_section( 1.88, 0.93, 0.98, 0.94, 0.15, 0.59, 0.90, 0.85),
        make_section( 2.18, 0.84, 0.90, 0.85, 0.20, 0.58, 0.89, 0.84),
        make_section( 2.30, 0.75, 0.82, 0.76, 0.24, 0.56, 0.88, 0.83),
    ]
    body = add_loft_shell("Body_Chassis", sections, mats["paint"], sharp_edges=False, parent=root)
    bvh = make_bvh(body)
    cut_wheel_arches(body, y_f, y_r, tf, tr, r_f, r_r, arch_margin=0.042, mats=mats, parent=root)

    # Low sculpted Ferrari teardrop cockpit (H=1.21m) + flying buttresses
    build_greenhouse(
        "F488_Cabin", z_belt=0.80, z_roof=1.21,
        y_ws_bot=-0.96, y_ws_top=-0.18, y_roof_end=0.52, y_rear_bot=1.80,
        w_base_f=0.74, w_base_r=0.73, w_roof_f=0.57, w_roof_r=0.55,
        mats=mats, parent=root, roof_mat_key="paint", pillar_mat_key="paint",
        wraparound=False, rear_louvers=False, fastback_slope=True
    )

    # 1. F1 S-Duct Hood Cavity, Pista Racing Stripe & Curved Carbon Splitter
    add_curved_splitter("F488_Splitter", y_nose=-2.29, z_low=0.115, half_w_tip=0.78, half_w_back=0.91, depth=0.40, mat=mats["carbon"], parent=root)
    add_conformed_patch("F488_FrontMouth", bvh, make_rect_grid(-0.74, 0.74, 0.15, 0.36, 12, 5), "front", mats["grille"], thickness=0.025, proud=0.008, parent=root)
    # Central F1 S-Duct recessed hood channel!
    add_conformed_patch("F488_SDuct", bvh, make_rect_grid(-0.24, 0.24, -2.06, -1.52, 6, 7), "top", mats["carbon"], thickness=0.018, proud=0.006, parent=root)
    # Iconic 488 Pista twin white racing stripes down hood & rear deck
    for sx in (-0.10, 0.10):
        add_conformed_patch(f"F488_StripeF_{sx:.2f}", bvh, make_rect_grid(sx - 0.04, sx + 0.04, -1.48, -0.96, 3, 6), "top", mats["accent"], thickness=0.008, proud=0.004, parent=root)

    # 2. SWEPT VERTICAL BOOMERANG FERRARI HEADLIGHTS (flowing smoothly up the front fenders!)
    for side in (-1, 1):
        add_conformed_patch(f"F488_HL_Hous_{side}", bvh, make_rect_grid(side * 0.56, side * 0.78, -2.08, -1.56, 5, 7, skew_u=side * 0.14), "top", mats["grille"], thickness=0.020, proud=0.008, parent=root)
        add_conformed_patch(f"F488_HL_LED_{side}", bvh, make_rect_grid(side * 0.60, side * 0.74, -2.04, -1.62, 4, 7, skew_u=side * 0.13), "top", mats["headlight"], thickness=0.014, proud=0.014, parent=root)

    # 3. SPLIT SCALLOPED 488 SIDE AIR SCOOPS (with central horizontal aero splitter!)
    add_flush_side_skirts(bvh, y_f, y_r, r_f, r_r, z_low=0.11, mat=mats["carbon"], parent=root, winglet=True)
    for side in (-1, 1):
        ax = "right" if side > 0 else "left"
        add_conformed_patch(f"F488_SideScoop_{side}", bvh, make_rect_grid(0.36, 0.94, 0.34, 0.74, 7, 6), ax, mats["grille"], thickness=0.024, proud=0.010, parent=root)
        # Signature 488 horizontal body-colored intake splitter blade dividing upper & lower channels!
        add_conformed_patch(f"F488_ScoopSplit_{side}", bvh, make_rect_grid(0.38, 0.92, 0.52, 0.57, 7, 3), ax, mats["paint"], thickness=0.026, proud=0.022, parent=root)
        # Sculpted C-pillar flying buttress fin
        add_beam(f"F488_Buttress_{side}", Vector((side * 0.66, 0.56, 1.15)), Vector((side * 0.80, 1.72, 0.89)), 0.065, 0.065, mats["paint"], parent=root)

    # 4. Rear Fascia: Full black grille + ICONIC TWIN ROUND FERRARI TAILLIGHTS + Blown Dolphin-Tail lip!
    add_conformed_patch("F488_RearGrille", bvh, make_rect_grid(-0.76, 0.76, 0.48, 0.76, 14, 5), "rear", mats["grille"], thickness=0.024, proud=0.008, parent=root)
    # Blown Dolphin-Tail integrated spoiler lip (no tall GT wing — pure Pista aero!)
    add_conformed_patch("F488_DolphinLip", bvh, make_rect_grid(-0.76, 0.76, 2.08, 2.28, 12, 4), "top", mats["paint"], thickness=0.036, proud=0.030, parent=root)
    for side in (-1, 1):
        # Iconic twin round Ferrari tail lamps clearly proud of rear mesh!
        add_cyl(f"F488_TLRing_{side}", (side * 0.62, 2.312, 0.72), 0.112, 0.06, mats["grille"], axis="y", segs=24, parent=root)
        add_cyl(f"F488_TLLamp_{side}", (side * 0.62, 2.335, 0.72), 0.090, 0.04, mats["taillight"], axis="y", segs=24, parent=root)

    build_diffuser_and_exhausts(2.29, 0.14, 1.78, mats, exhaust_style="dual_oval_wide", parent=root, fin_count=6)
    build_side_mirrors(0.84, -0.58, 0.83, mats, parent=root, stalk_style="door")
    build_interior(y_cockpit=-0.04, z_floor=0.20, z_belt=0.79, mats=mats, parent=root)
    build_engine_bay(y_engine=1.24, z_base=0.66, mats=mats, v_type="v8", parent=root)
    build_wheel_set(y_f, y_r, tf, tr, r_f, r_r, 0.26, 0.32, mats, style="star5", root=root)

    export_glb("ferrari_488", root)


if __name__ == "__main__":
    build()
