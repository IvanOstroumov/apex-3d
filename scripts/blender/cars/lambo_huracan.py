"""
Bespoke 3D Builder: LAMBORGHINI HURACAN STO
Verified 1:1 specs: L=4.547m, W=1.945m, H=1.220m, Wheelbase=2.620m
5+ Reference Signatures:
  1. Razor-sharp polygonal stealth wedge silhouette (sharp_edges=True crisp facets!)
  2. One-piece Cofango front hood with twin deep extraction vents + orange Y-splitter & fender gills
  3. Sharp angular double-Y LED headlights conformed flush into the stealth wedge nose
  4. Iconic roof air-intake snorkel + long central dorsal Shark Fin + louvered rear V10 deck
  5. High-mounted dual central exhausts, angular Y-taillights & tall Super Trofeo airfoil wing
"""
import bpy
from mathutils import Vector
from cars.common import (
    clear_scene, get_materials, link_obj, add_loft_shell, cut_wheel_arches,
    make_bvh, build_greenhouse, build_interior, build_engine_bay, build_side_mirrors,
    build_diffuser_and_exhausts, build_wheel_set, add_box, add_extruded_poly,
    add_conformed_patch, make_rect_grid,
    add_flush_side_skirts, add_curved_splitter, add_airfoil_wing, export_glb
)


def make_wedge_section(y, hw_low, hw_mid, hw_top, z_low, z_mid, z_belt, z_ctr):
    return (y, [
        (0.0,           z_low),
        (hw_low,        z_low + 0.012),
        (hw_mid,        z_mid),
        (hw_top,        z_belt),
        (hw_top * 0.72, z_ctr),
        (0.0,           z_ctr),
    ])


def build():
    clear_scene()
    mats = get_materials(paint_rgb=(0.10, 0.56, 0.88), accent_rgb=(0.98, 0.36, 0.04))
    root = bpy.data.objects.new("Root_Lambo_Huracan_STO", None)
    link_obj(root)

    y_f, y_r = -1.31, 1.31
    r_f, r_r = 0.34, 0.355
    tf, tr = 0.85, 0.88

    # Ultra-crisp Lamborghini polygonal wedge (sharp_edges=True!)
    sections = [
        make_wedge_section(-2.28, 0.66, 0.74, 0.68, 0.12, 0.28, 0.42, 0.41),
        make_wedge_section(-2.06, 0.84, 0.92, 0.86, 0.11, 0.37, 0.55, 0.53),
        make_wedge_section(-1.68, 0.92, 0.97, 0.92, 0.11, 0.46, 0.71, 0.68),
        make_wedge_section(-1.31, 0.94, 0.98, 0.94, 0.11, 0.51, 0.79, 0.76),
        make_wedge_section(-0.75, 0.91, 0.95, 0.91, 0.11, 0.51, 0.80, 0.79),
        make_wedge_section( 0.00, 0.90, 0.95, 0.90, 0.11, 0.51, 0.82, 0.81),
        make_wedge_section( 0.65, 0.93, 0.98, 0.93, 0.11, 0.54, 0.86, 0.85),
        make_wedge_section( 1.28, 0.95, 0.99, 0.95, 0.12, 0.57, 0.89, 0.88),
        make_wedge_section( 1.78, 0.93, 0.97, 0.92, 0.15, 0.58, 0.89, 0.88),
        make_wedge_section( 2.15, 0.86, 0.91, 0.86, 0.19, 0.58, 0.88, 0.87),
        make_wedge_section( 2.27, 0.78, 0.84, 0.78, 0.23, 0.56, 0.86, 0.85),
    ]
    body = add_loft_shell("Body_Chassis", sections, mats["paint"], sharp_edges=True, parent=root)
    bvh = make_bvh(body)
    cut_wheel_arches(body, y_f, y_r, tf, tr, r_f, r_r, arch_margin=0.042, mats=mats, parent=root, trim_mat_key="carbon")

    # Low extreme forward-swept Lamborghini fighter-jet wedge canopy + rear V10 louvers
    build_greenhouse(
        "STO_Cabin", z_belt=0.80, z_roof=1.21,
        y_ws_bot=-1.02, y_ws_top=-0.16, y_roof_end=0.54, y_rear_bot=1.88,
        w_base_f=0.75, w_base_r=0.74, w_roof_f=0.58, w_roof_r=0.56,
        mats=mats, parent=root, roof_mat_key="paint", pillar_mat_key="paint",
        wraparound=False, rear_louvers=True, fastback_slope=True
    )

    # 1. Cofango Front Splitter (Orange Accent!), Flush Angular Intakes & Twin Hood Extraction Vents
    add_curved_splitter("STO_Splitter", y_nose=-2.27, z_low=0.115, half_w_tip=0.80, half_w_back=0.92, depth=0.40, mat=mats["accent"], parent=root)
    add_conformed_patch("STO_CenterMouth", bvh, make_rect_grid(-0.38, 0.38, 0.16, 0.35, 8, 4), "front", mats["grille"], thickness=0.022, proud=0.008, parent=root)
    for side in (-1, 1):
        add_conformed_patch(f"STO_SideMouth_{side}", bvh, make_rect_grid(side * 0.42, side * 0.67, 0.16, 0.36, 5, 4), "front", mats["grille"], thickness=0.022, proud=0.008, parent=root)
        # Signature Lamborghini Cofango twin hood vents
        add_conformed_patch(f"STO_CofangoVent_{side}", bvh, make_rect_grid(side * 0.16, side * 0.46, -1.96, -1.62, 5, 6), "top", mats["grille"], thickness=0.018, proud=0.006, parent=root)
        # Front fender louver gills above front wheels
        for g in range(3):
            yy = -1.48 + g * 0.085
            add_conformed_patch(f"STO_FenderGill_{side}_{g}", bvh, make_rect_grid(side * 0.66, side * 0.84, yy, yy + 0.036, 4, 2), "top", mats["grille"], thickness=0.012, proud=0.006, parent=root)

    # 2. Sharp Angular Double-Y Lamborghini Headlights (flush on wedge nose!)
    for side in (-1, 1):
        add_conformed_patch(f"STO_HL_Hous_{side}", bvh, make_rect_grid(side * 0.48, side * 0.80, -2.10, -1.82, 6, 5, skew_u=side * 0.08), "top", mats["grille"], thickness=0.020, proud=0.008, parent=root)
        add_conformed_patch(f"STO_HL_LED_{side}", bvh, make_rect_grid(side * 0.50, side * 0.78, -2.07, -1.96, 6, 3, skew_u=side * 0.06), "top", mats["headlight"], thickness=0.014, proud=0.014, parent=root)

    # 3. Flush Hexagonal Side Intakes + NACA Rear Quarter Scoop + Accent Side Skirts
    add_flush_side_skirts(bvh, y_f, y_r, r_f, r_r, z_low=0.11, mat=mats["accent"], parent=root, winglet=True)
    for side in (-1, 1):
        ax = "right" if side > 0 else "left"
        add_conformed_patch(f"STO_SideIntake_{side}", bvh, make_rect_grid(0.34, 0.84, 0.30, 0.66, 6, 6, skew_u=-0.06), ax, mats["grille"], thickness=0.024, proud=0.010, parent=root)
        add_conformed_patch(f"STO_SideNACA_{side}", bvh, make_rect_grid(0.92, 1.32, 0.68, 0.82, 5, 4), ax, mats["carbon"], thickness=0.020, proud=0.012, parent=root)

    # 4. ICONIC STO ROOF AIR SNORKEL + LONG CENTRAL DORSAL SHARK FIN!
    add_box("STO_RoofSnorkel", (0, 0.58, 1.24), (0.24, 0.48, 0.10), mats["carbon"], rot=(0.06, 0, 0), bevel=0.016, parent=root)
    add_box("STO_SnorkelMouth", (0, 0.34, 1.24), (0.18, 0.04, 0.065), mats["grille"], parent=root)
    fin_pts = [(0.66, 1.15), (1.92, 0.86), (1.92, 1.04), (0.72, 1.24)]
    add_extruded_poly("STO_SharkFin", fin_pts, 0.026, mats["carbon"], plane="yz", offset=0.0, parent=root)

    # 5. Rear Fascia: Full honeycomb grille, angular Y taillights, high dual central exhausts & tall STO airfoil wing
    add_conformed_patch("STO_RearMesh", bvh, make_rect_grid(-0.76, 0.76, 0.44, 0.66, 14, 4), "rear", mats["grille"], thickness=0.022, proud=0.008, parent=root)
    for side in (-1, 1):
        add_conformed_patch(f"STO_TL_Hous_{side}", bvh, make_rect_grid(side * 0.36, side * 0.76, 0.69, 0.79, 7, 4), "rear", mats["grille"], thickness=0.020, proud=0.010, parent=root)
        add_conformed_patch(f"STO_TL_Y_{side}", bvh, make_rect_grid(side * 0.38, side * 0.74, 0.72, 0.76, 7, 3), "rear", mats["taillight"], thickness=0.014, proud=0.016, parent=root)

    add_airfoil_wing(
        "STO_Wing", y_pos=2.16, z_pos=1.18, span=1.66, chord=0.29,
        mat_blade=mats["carbon"], mat_end=mats["accent"],
        pylon_xs=(-0.42, 0.42), y_deck=1.96, z_deck=0.86,
        parent=root, swan_neck=True, sweep=0.04, endplate_h=0.19
    )

    build_diffuser_and_exhausts(2.26, 0.14, 1.76, mats, exhaust_style="dual_high_center", parent=root, fin_count=6)
    build_side_mirrors(0.84, -0.60, 0.83, mats, parent=root, stalk_style="door")
    build_interior(y_cockpit=-0.04, z_floor=0.20, z_belt=0.79, mats=mats, parent=root)
    build_engine_bay(y_engine=1.22, z_base=0.66, mats=mats, v_type="v10", parent=root)
    build_wheel_set(y_f, y_r, tf, tr, r_f, r_r, 0.26, 0.32, mats, style="y_split10", root=root)

    export_glb("lambo_huracan", root)


if __name__ == "__main__":
    build()
