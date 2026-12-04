"""
Bespoke 3D Builder: MERCEDES-AMG GT R
Verified 1:1 specs: L=4.551m, W=2.007m, H=1.284m, Wheelbase=2.630m
5+ Reference Signatures:
  1. EXTREME LONG-HOOD, CAB-BACKWARD CLASSIC GT SILHOUETTE (cabin sits right over rear axle!)
  2. UNMISTAKABLE WIDE VERTICAL-SLAT CHROME PANAMERICANA GRILLE (11 chrome vertical bars + central star!)
  3. Classic AMG front-fender twin horizontal shark-gill side vents with carbon blades
  4. Fastback rounded rear hatch tapering down to a wide muscular AMG rear track (2.01m!)
  5. Ultra-slim horizontal wraparound Mercedes LED taillights + fixed GT R airfoil wing + center exhaust
"""
import bpy
from cars.common import (
    clear_scene, get_materials, link_obj, add_loft_shell, cut_wheel_arches,
    make_bvh, build_greenhouse, build_interior, build_side_mirrors,
    build_diffuser_and_exhausts, build_wheel_set, add_cyl,
    add_conformed_patch, make_rect_grid,
    add_flush_side_skirts, add_curved_splitter, add_airfoil_wing, export_glb
)


def make_gt_section(y, hw_low, hw_mid, hw_top, z_low, z_mid, z_belt, z_ctr):
    return (y, [
        (0.0,           z_low),
        (hw_low,        z_low + 0.018),
        (hw_mid,        z_mid),
        (hw_top,        z_belt),
        (hw_top * 0.66, z_ctr + 0.018),
        (0.0,           z_ctr + 0.025),
    ])


def build():
    clear_scene()
    mats = get_materials(paint_rgb=(0.14, 0.56, 0.16), accent_rgb=(0.94, 0.84, 0.08))  # AMG Green Hell Magno!
    root = bpy.data.objects.new("Root_AMG_GT_R", None)
    link_obj(root)

    # Extreme long-hood front-mid-engine proportions: front axle far forward (-1.44), cabin way back!
    y_f, y_r = -1.44, 1.19
    r_f, r_r = 0.34, 0.355
    tf, tr = 0.87, 0.90

    sections = [
        make_gt_section(-2.28, 0.72, 0.82, 0.74, 0.13, 0.38, 0.58, 0.57),
        make_gt_section(-2.06, 0.88, 0.96, 0.90, 0.12, 0.45, 0.69, 0.67),
        make_gt_section(-1.68, 0.93, 0.99, 0.94, 0.12, 0.51, 0.79, 0.78),
        make_gt_section(-1.44, 0.94, 1.00, 0.95, 0.12, 0.53, 0.82, 0.81),
        make_gt_section(-0.74, 0.92, 0.98, 0.93, 0.12, 0.54, 0.84, 0.83),
        make_gt_section( 0.00, 0.92, 0.98, 0.93, 0.12, 0.55, 0.85, 0.84),
        make_gt_section( 0.68, 0.95, 1.01, 0.96, 0.12, 0.57, 0.87, 0.86),
        make_gt_section( 1.19, 0.97, 1.02, 0.98, 0.13, 0.59, 0.89, 0.87),
        make_gt_section( 1.78, 0.93, 0.99, 0.94, 0.15, 0.59, 0.87, 0.85),
        make_gt_section( 2.12, 0.84, 0.90, 0.85, 0.20, 0.57, 0.83, 0.81),
        make_gt_section( 2.27, 0.74, 0.80, 0.75, 0.24, 0.55, 0.79, 0.78),
    ]
    body = add_loft_shell("Body_Chassis", sections, mats["paint"], sharp_edges=False, parent=root)
    bvh = make_bvh(body)
    cut_wheel_arches(body, y_f, y_r, tf, tr, r_f, r_r, arch_margin=0.042, mats=mats, parent=root)

    # EXTREME CAB-BACKWARD GT GREENHOUSE (windshield starts way back at y=-0.12 -> massive 2.1m long hood!)
    build_greenhouse(
        "AMG_Cabin", z_belt=0.84, z_roof=1.28,
        y_ws_bot=-0.18, y_ws_top=0.46, y_roof_end=1.12, y_rear_bot=2.04,
        w_base_f=0.76, w_base_r=0.75, w_roof_f=0.59, w_roof_r=0.56,
        mats=mats, parent=root, roof_mat_key="carbon", pillar_mat_key="paint",
        wraparound=False, rear_louvers=False, fastback_slope=True
    )

    # 1. UNMISTAKABLE AMG PANAMERICANA GRILLE (11 Vertical Chrome Slats + Central Star Ring!)
    add_curved_splitter("AMG_Splitter", y_nose=-2.27, z_low=0.125, half_w_tip=0.82, half_w_back=0.94, depth=0.40, mat=mats["carbon"], parent=root)
    add_conformed_patch("AMG_PanamericanaBase", bvh, make_rect_grid(-0.48, 0.48, 0.24, 0.52, 10, 5), "front", mats["grille"], thickness=0.025, proud=0.010, parent=root)
    for k in range(11):
        bx = -0.42 + k * 0.084
        add_conformed_patch(f"AMG_PanaBar_{k}", bvh, make_rect_grid(bx - 0.012, bx + 0.012, 0.26, 0.50, 2, 4), "front", mats["chrome"], thickness=0.016, proud=0.018, parent=root)
    add_cyl("AMG_StarRing", (0, -2.31, 0.38), 0.072, 0.032, mats["chrome"], axis="y", segs=24, parent=root)
    for side in (-1, 1):
        add_conformed_patch(f"AMG_FrontSideMouth_{side}", bvh, make_rect_grid(side * 0.54, side * 0.80, 0.17, 0.38, 5, 4), "front", mats["grille"], thickness=0.022, proud=0.008, parent=root)

    # 2. Swept-Back Teardrop Mercedes LED Headlights with Eyebrow DRL
    for side in (-1, 1):
        add_conformed_patch(f"AMG_HL_Hous_{side}", bvh, make_rect_grid(side * 0.54, side * 0.84, -2.14, -1.78, 5, 6, skew_u=side * 0.08), "top", mats["grille"], thickness=0.020, proud=0.008, parent=root)
        add_conformed_patch(f"AMG_HL_DRL_{side}", bvh, make_rect_grid(side * 0.56, side * 0.82, -2.10, -1.84, 4, 6, skew_u=side * 0.08), "top", mats["headlight"], thickness=0.014, proud=0.014, parent=root)

    # 3. Classic AMG Front-Fender Shark-Gill Side Vents + Fused Carbon Side Skirts
    add_flush_side_skirts(bvh, y_f, y_r, r_f, r_r, z_low=0.115, mat=mats["carbon"], parent=root)
    for side in (-1, 1):
        ax = "right" if side > 0 else "left"
        add_conformed_patch(f"AMG_FenderVent_{side}", bvh, make_rect_grid(-0.96, -0.58, 0.56, 0.72, 6, 4), ax, mats["grille"], thickness=0.020, proud=0.008, parent=root)
        add_conformed_patch(f"AMG_FenderBlade_{side}", bvh, make_rect_grid(-0.94, -0.60, 0.62, 0.66, 6, 2), ax, mats["carbon"], thickness=0.018, proud=0.015, parent=root)

    # 4. Ultra-Slim Horizontal Mercedes LED Taillights + Fixed AMG GT R Carbon Airfoil Wing
    for side in (-1, 1):
        add_conformed_patch(f"AMG_TL_Hous_{side}", bvh, make_rect_grid(side * 0.34, side * 0.74, 0.65, 0.72, 8, 3), "rear", mats["grille"], thickness=0.018, proud=0.010, parent=root)
        add_conformed_patch(f"AMG_TL_LED_{side}", bvh, make_rect_grid(side * 0.36, side * 0.72, 0.67, 0.70, 8, 3), "rear", mats["taillight"], thickness=0.012, proud=0.016, parent=root)

    add_airfoil_wing(
        "AMG_GTRWing", y_pos=2.14, z_pos=1.02, span=1.56, chord=0.26,
        mat_blade=mats["carbon"], mat_end=mats["carbon"],
        pylon_xs=(-0.44, 0.44), y_deck=2.04, z_deck=0.81,
        parent=root, swan_neck=False, sweep=0.02, endplate_h=0.14
    )

    build_diffuser_and_exhausts(2.26, 0.14, 1.80, mats, exhaust_style="single_center_big", parent=root, fin_count=6)
    build_side_mirrors(0.89, 0.04, 0.87, mats, parent=root, stalk_style="door")
    build_interior(y_cockpit=0.60, z_floor=0.22, z_belt=0.84, mats=mats, parent=root)
    build_wheel_set(y_f, y_r, tf, tr, r_f, r_r, 0.27, 0.33, mats, style="y_split10", root=root)

    export_glb("amg_gt", root)


if __name__ == "__main__":
    build()
