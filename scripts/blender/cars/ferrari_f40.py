"""
Bespoke 3D Builder: FERRARI F40 COMPETIZIONE (1987 Barn Find Legend!)
Verified 1:1 specs: L=4.36m, W=1.97m, H=1.12m (ultra-low iconic Pininfarina wedge!), Wheelbase=2.45m
"""
import bpy
from cars.common import (
    clear_scene, get_materials, link_obj, add_loft_shell, cut_wheel_arches,
    make_bvh, build_greenhouse, build_interior, build_engine_bay, build_side_mirrors,
    build_diffuser_and_exhausts, build_wheel_set, add_cyl, add_box,
    add_conformed_patch, make_rect_grid,
    add_flush_side_skirts, add_curved_splitter, export_glb
)


def make_wedge_section(y, hw_low, hw_mid, hw_top, z_low, z_mid, z_belt, z_ctr):
    return (y, [
        (0.0,           z_low),
        (hw_low,        z_low + 0.015),
        (hw_mid,        z_mid),
        (hw_top,        z_belt),
        (hw_top * 0.76, z_ctr + 0.008),
        (0.0,           z_ctr + 0.005),
    ])


def build():
    clear_scene()
    mats = get_materials(paint_rgb=(0.86, 0.03, 0.03), accent_rgb=(0.08, 0.08, 0.10))
    root = bpy.data.objects.new("Root_Ferrari_F40", None)
    link_obj(root)

    y_f, y_r = -1.22, 1.23
    r_f, r_r = 0.33, 0.35
    tf, tr = 0.87, 0.89

    sections = [
        make_wedge_section(-2.18, 0.78, 0.85, 0.78, 0.12, 0.27, 0.42, 0.41),
        make_wedge_section(-1.92, 0.90, 0.95, 0.90, 0.11, 0.35, 0.54, 0.52),
        make_wedge_section(-1.55, 0.95, 0.98, 0.95, 0.11, 0.42, 0.66, 0.63),
        make_wedge_section(-1.22, 0.96, 0.99, 0.96, 0.11, 0.46, 0.74, 0.71),
        make_wedge_section(-0.62, 0.93, 0.96, 0.93, 0.11, 0.48, 0.76, 0.74),
        make_wedge_section( 0.00, 0.93, 0.96, 0.93, 0.11, 0.50, 0.78, 0.76),
        make_wedge_section( 0.66, 0.96, 0.99, 0.96, 0.12, 0.54, 0.83, 0.80),
        make_wedge_section( 1.23, 0.98, 1.00, 0.98, 0.13, 0.58, 0.88, 0.84),
        make_wedge_section( 1.82, 0.96, 0.98, 0.96, 0.15, 0.60, 0.90, 0.85),
        make_wedge_section( 2.10, 0.92, 0.95, 0.92, 0.19, 0.60, 0.90, 0.85),
        make_wedge_section( 2.18, 0.88, 0.92, 0.88, 0.22, 0.59, 0.89, 0.84),
    ]
    body = add_loft_shell("Body_Chassis", sections, mats["paint"], sharp_edges=True, parent=root)
    bvh = make_bvh(body)
    cut_wheel_arches(body, y_f, y_r, tf, tr, r_f, r_r, arch_margin=0.042, mats=mats, parent=root)

    # Low compact forward-cab F40 glasshouse + louvered Lexan rear engine cover (H=1.13m!)
    build_greenhouse(
        "F40_Cabin", z_belt=0.76, z_roof=1.13,
        y_ws_bot=-0.88, y_ws_top=-0.22, y_roof_end=0.40, y_rear_bot=1.84,
        w_base_f=0.74, w_base_r=0.73, w_roof_f=0.58, w_roof_r=0.56,
        mats=mats, parent=root, roof_mat_key="paint", pillar_mat_key="paint",
        wraparound=False, rear_louvers=True, fastback_slope=True
    )

    # Signature F40 low splitter, twin NACA hood ducts, covered LM lower headlamps & black waist beltline!
    add_curved_splitter("F40_Splitter", y_nose=-2.17, z_low=0.115, half_w_tip=0.84, half_w_back=0.94, depth=0.36, mat=mats["carbon"], parent=root)
    add_conformed_patch("F40_FrontMouth", bvh, make_rect_grid(-0.68, 0.68, 0.14, 0.30, 12, 4), "front", mats["grille"], thickness=0.024, proud=0.008, parent=root)
    for side in (-1, 1):
        add_conformed_patch(f"F40_NoseNACA_{side}", bvh, make_rect_grid(side * 0.14, side * 0.32, -1.86, -1.48, 4, 6), "top", mats["grille"], thickness=0.018, proud=0.006, parent=root)
        add_conformed_patch(f"F40_HL_{side}", bvh, make_rect_grid(side * 0.46, side * 0.80, 0.28, 0.42, 6, 4), "front", mats["headlight"], thickness=0.016, proud=0.014, parent=root)
        ax = "right" if side > 0 else "left"
        # Signature F40 horizontal black crease stripe + side NACA intake!
        add_conformed_patch(f"F40_BeltLine_{side}", bvh, make_rect_grid(-1.80, 2.00, 0.44, 0.47, 16, 2), ax, mats["grille"], thickness=0.016, proud=0.010, parent=root)
        add_conformed_patch(f"F40_SideNACA_{side}", bvh, make_rect_grid(0.32, 0.94, 0.50, 0.72, 6, 4), ax, mats["grille"], thickness=0.022, proud=0.008, parent=root)

    add_flush_side_skirts(bvh, y_f, y_r, r_f, r_r, z_low=0.11, mat=mats["carbon"], parent=root)

    # ICONIC INTEGRATED FULL-WIDTH F40 BOX-FRAME REAR WING (seamless vertical side buttresses + top blade!)
    for side in (-1, 1):
        add_box(f"F40_WingPillar_{side}", (side * 0.91, 2.02, 1.01), (0.045, 0.20, 0.16), mats["paint"], parent=root)
    add_box("F40_WingTopBlade", (0.0, 2.04, 1.15), (0.94, 0.17, 0.028), mats["paint"], parent=root)

    # Full-width black rear mesh + QUAD ROUND F40 TAILLIGHTS + ICONIC TRIPLE CENTER EXHAUSTS!
    add_conformed_patch("F40_RearMesh", bvh, make_rect_grid(-0.84, 0.84, 0.46, 0.82, 16, 5), "rear", mats["grille"], thickness=0.024, proud=0.008, parent=root)
    for side in (-1, 1):
        for ox in (0.50, 0.70):
            add_cyl(f"F40_TL_{side}_{ox:.2f}", (side * ox, 2.198, 0.65), 0.082, 0.04, mats["taillight"], axis="y", segs=20, parent=root)

    # Iconic F40 Triple Center Exhausts!
    for ex in (-0.11, 0.0, 0.11):
        add_cyl(f"F40_Exhaust_{ex:.2f}", (ex, 2.19, 0.26), 0.042, 0.14, mats["chrome"], axis="y", segs=16, parent=root)
    build_diffuser_and_exhausts(2.17, 0.14, 1.80, mats, exhaust_style="dual_center", parent=root, fin_count=6)

    build_side_mirrors(0.86, -0.58, 0.80, mats, parent=root, stalk_style="door")
    build_interior(y_cockpit=-0.06, z_floor=0.19, z_belt=0.76, mats=mats, parent=root)
    build_engine_bay(y_engine=1.18, z_base=0.64, mats=mats, v_type="v8", parent=root)
    build_wheel_set(y_f, y_r, tf, tr, r_f, r_r, 0.26, 0.34, mats, style="star5", root=root)

    export_glb("ferrari_f40", root)


if __name__ == "__main__":
    build()
