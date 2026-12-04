"""
Bespoke 3D Builder: AUDI R8 V10 PERFORMANCE
Verified 1:1 specs: L=4.43m, W=1.94m, H=1.24m, Wheelbase=2.65m
5+ Reference Signatures:
  1. Wide, flat hexagonal Audi Singleframe honeycomb grille + 3 Quattro nose slots above grille
  2. Sharp angular wedge LED Matrix headlights with lower L-signature DRLs
  3. Signature contrasting split carbon-fiber SIDEBLADES behind doors feeding the mid-mounted V10
  4. Broad panoramic glass rear hatch showing the V10 intake plenums & cross-brace
  5. Full-width rear honeycomb grille + angular twin-bar taillights + giant dual wide oval RS exhausts
"""
import bpy
from cars.common import (
    clear_scene, get_materials, link_obj, add_loft_shell, cut_wheel_arches,
    make_bvh, build_greenhouse, build_interior, build_engine_bay, build_side_mirrors,
    build_diffuser_and_exhausts, build_wheel_set,
    add_conformed_patch, make_rect_grid,
    add_flush_side_skirts, add_curved_splitter, add_airfoil_wing, export_glb
)


def make_section(y, hw_low, hw_mid, hw_top, z_low, z_mid, z_belt, z_ctr):
    return (y, [
        (0.0,           z_low),
        (hw_low,        z_low + 0.018),
        (hw_mid,        z_mid),
        (hw_top,        z_belt),
        (hw_top * 0.68, z_ctr + 0.015),
        (0.0,           z_ctr),
    ])


def build():
    clear_scene()
    mats = get_materials(paint_rgb=(0.48, 0.50, 0.54), accent_rgb=(0.86, 0.10, 0.08))
    root = bpy.data.objects.new("Root_Audi_R8", None)
    link_obj(root)

    y_f, y_r = -1.32, 1.33
    r_f, r_r = 0.34, 0.355
    tf, tr = 0.85, 0.87

    sections = [
        make_section(-2.22, 0.68, 0.78, 0.70, 0.13, 0.32, 0.47, 0.46),
        make_section(-2.02, 0.84, 0.92, 0.86, 0.12, 0.40, 0.58, 0.55),
        make_section(-1.66, 0.91, 0.97, 0.92, 0.12, 0.48, 0.72, 0.67),
        make_section(-1.32, 0.93, 0.98, 0.94, 0.12, 0.52, 0.79, 0.75),
        make_section(-0.74, 0.90, 0.95, 0.91, 0.12, 0.52, 0.81, 0.79),
        make_section( 0.00, 0.90, 0.95, 0.91, 0.12, 0.53, 0.83, 0.82),
        make_section( 0.68, 0.93, 0.98, 0.94, 0.12, 0.55, 0.86, 0.85),
        make_section( 1.33, 0.95, 0.99, 0.95, 0.13, 0.57, 0.89, 0.87),
        make_section( 1.84, 0.92, 0.97, 0.93, 0.15, 0.58, 0.88, 0.86),
        make_section( 2.12, 0.84, 0.90, 0.85, 0.20, 0.58, 0.86, 0.84),
        make_section( 2.22, 0.76, 0.82, 0.77, 0.23, 0.56, 0.83, 0.82),
    ]
    body = add_loft_shell("Body_Chassis", sections, mats["paint"], sharp_edges=False, parent=root)
    bvh = make_bvh(body)
    cut_wheel_arches(body, y_f, y_r, tf, tr, r_f, r_r, arch_margin=0.042, mats=mats, parent=root)

    # Low arched Audi R8 V10 cab-forward greenhouse + rear V10 hatch
    build_greenhouse(
        "R8_Cabin", z_belt=0.81, z_roof=1.24,
        y_ws_bot=-0.94, y_ws_top=-0.16, y_roof_end=0.58, y_rear_bot=1.88,
        w_base_f=0.76, w_base_r=0.75, w_roof_f=0.60, w_roof_r=0.58,
        mats=mats, parent=root, roof_mat_key="paint", pillar_mat_key="paint",
        wraparound=False, rear_louvers=False, fastback_slope=True
    )

    # 1. Wide Hexagonal Audi Singleframe Grille + 3 Quattro Nose Slots + Curved Carbon Splitter
    add_curved_splitter("R8_Splitter", y_nose=-2.21, z_low=0.125, half_w_tip=0.78, half_w_back=0.90, depth=0.38, mat=mats["carbon"], parent=root)
    add_conformed_patch("R8_Singleframe", bvh, make_rect_grid(-0.46, 0.46, 0.17, 0.42, 10, 6), "front", mats["grille"], thickness=0.024, proud=0.010, parent=root)
    # 3 Quattro Sport nose slots right above the Singleframe grille!
    for idx, sx in enumerate((-0.24, 0.0, 0.24)):
        add_conformed_patch(f"R8_QuattroSlot_{idx}", bvh, make_rect_grid(sx - 0.09, sx + 0.09, 0.44, 0.47, 4, 2), "front", mats["grille"], thickness=0.016, proud=0.008, parent=root)
    for side in (-1, 1):
        add_conformed_patch(f"R8_SideIntakeF_{side}", bvh, make_rect_grid(side * 0.52, side * 0.78, 0.18, 0.41, 6, 5), "front", mats["grille"], thickness=0.022, proud=0.008, parent=root)
        # Vertical aero strakes inside front side intakes
        add_conformed_patch(f"R8_SideStrake_{side}", bvh, make_rect_grid(side * 0.64, side * 0.67, 0.19, 0.40, 2, 4), "front", mats["carbon"], thickness=0.020, proud=0.015, parent=root)

    # 2. Sharp Wedge Audi Matrix LED Headlights (flush on nose/fender!)
    for side in (-1, 1):
        add_conformed_patch(f"R8_HL_Hous_{side}", bvh, make_rect_grid(side * 0.48, side * 0.80, -2.06, -1.80, 6, 5, skew_u=side * 0.06), "top", mats["grille"], thickness=0.020, proud=0.008, parent=root)
        add_conformed_patch(f"R8_HL_DRL_{side}", bvh, make_rect_grid(side * 0.50, side * 0.78, -2.04, -1.96, 6, 3, skew_u=side * 0.04), "top", mats["headlight"], thickness=0.014, proud=0.014, parent=root)

    # 3. ICONIC AUDI R8 SPLIT CARBON SIDEBLADES (flush-contoured along the rear quarter flank!)
    add_flush_side_skirts(bvh, y_f, y_r, r_f, r_r, z_low=0.115, mat=mats["carbon"], parent=root)
    for side in (-1, 1):
        ax = "right" if side > 0 else "left"
        # Lower carbon sideblade behind door
        add_conformed_patch(f"R8_SidebladeLow_{side}", bvh, make_rect_grid(0.46, 0.88, 0.24, 0.62, 6, 6, skew_u=-0.06), ax, mats["carbon"], thickness=0.026, proud=0.014, parent=root)
        # Upper carbon sideblade bridging C-pillar to waist
        add_conformed_patch(f"R8_SidebladeHigh_{side}", bvh, make_rect_grid(0.56, 0.94, 0.64, 0.85, 6, 4, skew_u=-0.05), ax, mats["carbon"], thickness=0.024, proud=0.013, parent=root)
        # Dark recessed V10 intake slit inside sideblade
        add_conformed_patch(f"R8_SideVent_{side}", bvh, make_rect_grid(0.49, 0.64, 0.30, 0.76, 4, 6), ax, mats["grille"], thickness=0.016, proud=0.018, parent=root)

    # 4. Rear Full-Width Honeycomb Mesh, Sharp Audi Taillights & Subtle Carbon Performance Wing
    add_conformed_patch("R8_RearMesh", bvh, make_rect_grid(-0.76, 0.76, 0.40, 0.66, 14, 5), "rear", mats["grille"], thickness=0.024, proud=0.008, parent=root)
    for side in (-1, 1):
        add_conformed_patch(f"R8_TL_Hous_{side}", bvh, make_rect_grid(side * 0.38, side * 0.76, 0.67, 0.77, 7, 4), "rear", mats["grille"], thickness=0.020, proud=0.010, parent=root)
        add_conformed_patch(f"R8_TL_LED_{side}", bvh, make_rect_grid(side * 0.40, side * 0.74, 0.70, 0.745, 7, 3), "rear", mats["taillight"], thickness=0.014, proud=0.016, parent=root)

    add_airfoil_wing(
        "R8_PerfWing", y_pos=2.08, z_pos=1.01, span=1.52, chord=0.25,
        mat_blade=mats["carbon"], mat_end=mats["carbon"],
        pylon_xs=(-0.44, 0.44), y_deck=1.96, z_deck=0.84,
        parent=root, swan_neck=False, sweep=0.02, endplate_h=0.13
    )

    build_diffuser_and_exhausts(2.21, 0.14, 1.72, mats, exhaust_style="dual_oval_wide", parent=root, fin_count=6)
    build_side_mirrors(0.86, -0.56, 0.84, mats, parent=root, stalk_style="door")
    build_interior(y_cockpit=-0.02, z_floor=0.20, z_belt=0.80, mats=mats, parent=root)
    build_engine_bay(y_engine=1.22, z_base=0.66, mats=mats, v_type="v10", parent=root)
    build_wheel_set(y_f, y_r, tf, tr, r_f, r_r, 0.26, 0.32, mats, style="y_split10", root=root)

    export_glb("audi_r8", root)


if __name__ == "__main__":
    build()
