"""
Bespoke 3D Builder: FORD MUSTANG SHELBY GT500
Verified 1:1 specs: L=4.813m, W=1.946m, H=1.379m (massive upright American Muscle Fastback!), Wheelbase=2.720m
5+ Reference Signatures:
  1. Tall, blunt, upright menacing American Muscle nose + massive stacked upper/lower black Cobra grilles!
  2. Huge central black heat-extractor hood louver vent + twin iconic Shelby over-the-top white racing stripes!
  3. Signature recessed aggressive Mustang shark-brow headlights with triple angled LED DRL gills
  4. Muscular fastback rear haunches sloping cleanly into the flat vertical black rear decklid panel
  5. UNMISTAKABLE MUSTANG TRI-BAR TAILLIGHTS (3 vertical red LED bars per side!) + Shelby Track Pack airfoil wing
"""
import bpy
from cars.common import (
    clear_scene, get_materials, link_obj, add_loft_shell, cut_wheel_arches,
    make_bvh, build_greenhouse, build_interior, build_side_mirrors,
    build_diffuser_and_exhausts, build_wheel_set,
    add_conformed_patch, make_rect_grid,
    add_flush_side_skirts, add_curved_splitter, add_airfoil_wing, export_glb
)


def make_muscle_section(y, hw_low, hw_mid, hw_top, z_low, z_mid, z_belt, z_ctr):
    return (y, [
        (0.0,           z_low),
        (hw_low,        z_low + 0.018),
        (hw_mid,        z_mid),
        (hw_top,        z_belt),
        (hw_top * 0.74, z_ctr + 0.014),
        (0.0,           z_ctr + 0.022),
    ])


def build():
    clear_scene()
    mats = get_materials(paint_rgb=(0.06, 0.28, 0.72), accent_rgb=(0.95, 0.96, 0.98))  # Ford Performance Blue + White Stripes!
    root = bpy.data.objects.new("Root_Mustang_GT500", None)
    link_obj(root)

    # Massive tall American Muscle Fastback: L=4.81m (-2.40..+2.41), wb=2.72m (-1.36..+1.36), H=1.38m
    y_f, y_r = -1.36, 1.36
    r_f, r_r = 0.35, 0.36
    tf, tr = 0.85, 0.87

    sections = [
        make_muscle_section(-2.40, 0.76, 0.86, 0.80, 0.14, 0.46, 0.71, 0.70),  # Tall blunt upright muscle nose!
        make_muscle_section(-2.18, 0.89, 0.95, 0.91, 0.13, 0.52, 0.78, 0.77),
        make_muscle_section(-1.76, 0.93, 0.97, 0.94, 0.13, 0.56, 0.85, 0.85),
        make_muscle_section(-1.36, 0.94, 0.98, 0.95, 0.13, 0.58, 0.89, 0.89),
        make_muscle_section(-0.74, 0.92, 0.96, 0.93, 0.13, 0.59, 0.90, 0.89),
        make_muscle_section( 0.00, 0.91, 0.96, 0.92, 0.13, 0.60, 0.91, 0.90),
        make_muscle_section( 0.72, 0.94, 0.98, 0.95, 0.13, 0.62, 0.94, 0.92),
        make_muscle_section( 1.36, 0.96, 1.00, 0.96, 0.14, 0.64, 0.96, 0.94),
        make_muscle_section( 1.96, 0.92, 0.97, 0.93, 0.16, 0.65, 0.95, 0.94),
        make_muscle_section( 2.28, 0.86, 0.92, 0.87, 0.20, 0.64, 0.93, 0.92),
        make_muscle_section( 2.41, 0.80, 0.86, 0.81, 0.24, 0.62, 0.91, 0.90),
    ]
    body = add_loft_shell("Body_Chassis", sections, mats["paint"], sharp_edges=False, parent=root)
    bvh = make_bvh(body)
    cut_wheel_arches(body, y_f, y_r, tf, tr, r_f, r_r, arch_margin=0.042, mats=mats, parent=root)

    # Classic tall Mustang Fastback greenhouse (long hood, muscular sloping fastback glass!)
    build_greenhouse(
        "GT500_Cabin", z_belt=0.90, z_roof=1.38,
        y_ws_bot=-0.62, y_ws_top=0.04, y_roof_end=0.86, y_rear_bot=2.04,
        w_base_f=0.78, w_base_r=0.77, w_roof_f=0.63, w_roof_r=0.60,
        mats=mats, parent=root, roof_mat_key="paint", pillar_mat_key="paint",
        wraparound=False, rear_louvers=False, fastback_slope=True
    )

    # 1. MASSIVE STACKED GT500 COBRA FRONT GRILLE + Hood Heat Extractor Vent + Twin Shelby Racing Stripes!
    add_curved_splitter("GT500_Splitter", y_nose=-2.39, z_low=0.135, half_w_tip=0.84, half_w_back=0.93, depth=0.38, mat=mats["carbon"], parent=root)
    # Huge single-piece GT500 stacked upper+lower black honeycomb mouth with horizontal bumper beam!
    add_conformed_patch("GT500_UpperGrille", bvh, make_rect_grid(-0.56, 0.56, 0.44, 0.66, 10, 4), "front", mats["grille"], thickness=0.026, proud=0.010, parent=root)
    add_conformed_patch("GT500_LowerGrille", bvh, make_rect_grid(-0.62, 0.62, 0.18, 0.39, 10, 4), "front", mats["grille"], thickness=0.026, proud=0.010, parent=root)
    add_conformed_patch("GT500_CrossBar", bvh, make_rect_grid(-0.60, 0.60, 0.39, 0.44, 10, 2), "front", mats["carbon"], thickness=0.028, proud=0.016, parent=root)
    # Giant central GT500 Hood Heat-Extractor Louver Panel!
    add_conformed_patch("GT500_HoodLouvers", bvh, make_rect_grid(-0.34, 0.34, -1.78, -1.16, 7, 7), "top", mats["grille"], thickness=0.020, proud=0.008, parent=root)
    # Twin iconic Shelby White Racing Stripes along front hood & rear deck!
    for sx in (-0.16, 0.16):
        add_conformed_patch(f"GT500_StripeHood_{sx:.2f}", bvh, make_rect_grid(sx - 0.08, sx + 0.08, -2.36, -1.80, 4, 6), "top", mats["accent"], thickness=0.008, proud=0.004, parent=root)
        add_conformed_patch(f"GT500_StripeRear_{sx:.2f}", bvh, make_rect_grid(sx - 0.08, sx + 0.08, 2.04, 2.38, 4, 4), "top", mats["accent"], thickness=0.008, proud=0.004, parent=root)

    # 2. Aggressive Shark-Brow Recessed Mustang Headlights
    for side in (-1, 1):
        add_conformed_patch(f"GT500_HL_Hous_{side}", bvh, make_rect_grid(side * 0.56, side * 0.80, 0.54, 0.67, 5, 4), "front", mats["grille"], thickness=0.022, proud=0.010, parent=root)
        add_conformed_patch(f"GT500_HL_LED_{side}", bvh, make_rect_grid(side * 0.58, side * 0.78, 0.57, 0.63, 5, 3), "front", mats["headlight"], thickness=0.014, proud=0.016, parent=root)

    # 3. Fused Carbon Side Skirts + Muscular Side Character Line
    add_flush_side_skirts(bvh, y_f, y_r, r_f, r_r, z_low=0.125, mat=mats["carbon"], parent=root, winglet=True)

    # 4. UNMISTAKABLE MUSTANG BLACK DECKLID PANEL + TRI-BAR TAILLIGHTS (3 vertical red bars per side!) + Carbon Track Wing!
    add_conformed_patch("GT500_RearBlackPanel", bvh, make_rect_grid(-0.78, 0.78, 0.64, 0.84, 14, 4), "rear", mats["carbon"], thickness=0.022, proud=0.010, parent=root)
    for side in (-1, 1):
        for bar in range(3):
            bx = side * (0.44 + bar * 0.115)
            add_conformed_patch(f"GT500_TriBar_{side}_{bar}", bvh, make_rect_grid(bx - 0.032, bx + 0.032, 0.66, 0.82, 3, 5), "rear", mats["taillight"], thickness=0.016, proud=0.018, parent=root)

    add_airfoil_wing(
        "GT500_TrackWing", y_pos=2.28, z_pos=1.14, span=1.60, chord=0.28,
        mat_blade=mats["carbon"], mat_end=mats["carbon"],
        pylon_xs=(-0.48, 0.48), y_deck=2.18, z_deck=0.90,
        parent=root, swan_neck=False, sweep=0.02, endplate_h=0.15
    )

    build_diffuser_and_exhausts(2.40, 0.15, 1.76, mats, exhaust_style="quad_wide", parent=root, fin_count=6)
    build_side_mirrors(0.89, -0.44, 0.93, mats, parent=root, stalk_style="door")
    build_interior(y_cockpit=0.14, z_floor=0.22, z_belt=0.90, mats=mats, parent=root)
    build_wheel_set(y_f, y_r, tf, tr, r_f, r_r, 0.28, 0.31, mats, style="split5", root=root)

    export_glb("mustang_gt500", root)


if __name__ == "__main__":
    build()
