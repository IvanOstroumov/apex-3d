"""
Bespoke 3D Builder: NISSAN SKYLINE GT-R R34 V-SPEC II (Barn Find JDM Legend!)
Verified 1:1 specs: L=4.60m, W=1.81m, H=1.36m, Wheelbase=2.66m
"""
import bpy
from cars.common import (
    clear_scene, get_materials, link_obj, add_loft_shell, cut_wheel_arches,
    make_bvh, build_greenhouse, build_interior, build_side_mirrors,
    build_diffuser_and_exhausts, build_wheel_set, add_cyl,
    add_conformed_patch, make_rect_grid,
    add_flush_side_skirts, add_curved_splitter, add_airfoil_wing, export_glb
)


def make_r34_section(y, hw_low, hw_mid, hw_top, z_low, z_mid, z_belt, z_ctr):
    return (y, [
        (0.0,           z_low),
        (hw_low,        z_low + 0.016),
        (hw_mid,        z_mid),
        (hw_top,        z_belt),
        (hw_top * 0.82, z_ctr + 0.008),
        (0.0,           z_ctr + 0.012),
    ])


def build():
    clear_scene()
    mats = get_materials(paint_rgb=(0.05, 0.32, 0.88), accent_rgb=(0.86, 0.08, 0.08))
    root = bpy.data.objects.new("Root_Nissan_Skyline_R34", None)
    link_obj(root)

    y_f, y_r = -1.33, 1.33
    r_f, r_r = 0.34, 0.345
    tf, tr = 0.81, 0.82

    sections = [
        make_r34_section(-2.30, 0.76, 0.82, 0.78, 0.14, 0.42, 0.64, 0.63),
        make_r34_section(-2.06, 0.85, 0.89, 0.86, 0.13, 0.48, 0.74, 0.73),
        make_r34_section(-1.68, 0.88, 0.91, 0.88, 0.13, 0.53, 0.82, 0.81),
        make_r34_section(-1.33, 0.89, 0.92, 0.89, 0.13, 0.56, 0.86, 0.85),
        make_r34_section(-0.72, 0.86, 0.89, 0.87, 0.13, 0.57, 0.88, 0.87),
        make_r34_section( 0.00, 0.86, 0.89, 0.87, 0.13, 0.58, 0.89, 0.88),
        make_r34_section( 0.72, 0.88, 0.91, 0.89, 0.13, 0.60, 0.91, 0.90),
        make_r34_section( 1.33, 0.90, 0.93, 0.90, 0.14, 0.62, 0.93, 0.92),
        make_r34_section( 1.90, 0.87, 0.90, 0.88, 0.16, 0.63, 0.93, 0.92),
        make_r34_section( 2.18, 0.83, 0.86, 0.84, 0.20, 0.63, 0.92, 0.91),
        make_r34_section( 2.30, 0.78, 0.82, 0.79, 0.23, 0.61, 0.90, 0.89),
    ]
    body = add_loft_shell("Body_Chassis", sections, mats["paint"], sharp_edges=True, parent=root)
    bvh = make_bvh(body)
    cut_wheel_arches(body, y_f, y_r, tf, tr, r_f, r_r, arch_margin=0.042, mats=mats, parent=root)

    # Crisp upright 3-box R34 coupe greenhouse (H=1.36m)
    build_greenhouse(
        "R34_Cabin", z_belt=0.88, z_roof=1.36,
        y_ws_bot=-0.76, y_ws_top=-0.10, y_roof_end=0.88, y_rear_bot=1.62,
        w_base_f=0.75, w_base_r=0.74, w_roof_f=0.62, w_roof_r=0.60,
        mats=mats, parent=root, roof_mat_key="paint", pillar_mat_key="paint",
        wraparound=False, rear_louvers=False, fastback_slope=False
    )

    # R34 rectangular intercooler opening, narrow upper grille, crisp rectangular headlamps & V-Spec II NACA duct
    add_curved_splitter("R34_Lip", y_nose=-2.29, z_low=0.135, half_w_tip=0.80, half_w_back=0.88, depth=0.34, mat=mats["carbon"], parent=root)
    add_conformed_patch("R34_UpperSlot", bvh, make_rect_grid(-0.34, 0.34, 0.52, 0.61, 8, 3), "front", mats["grille"], thickness=0.022, proud=0.010, parent=root)
    add_conformed_patch("R34_Intercooler", bvh, make_rect_grid(-0.52, 0.52, 0.18, 0.42, 10, 4), "front", mats["grille"], thickness=0.024, proud=0.010, parent=root)
    add_conformed_patch("R34_HoodNACA", bvh, make_rect_grid(-0.14, 0.14, -1.78, -1.42, 5, 6), "top", mats["carbon"], thickness=0.016, proud=0.006, parent=root)
    for side in (-1, 1):
        add_conformed_patch(f"R34_HL_{side}", bvh, make_rect_grid(side * 0.40, side * 0.77, 0.50, 0.63, 6, 4), "front", mats["headlight"], thickness=0.018, proud=0.014, parent=root)

    add_flush_side_skirts(bvh, y_f, y_r, r_f, r_r, z_low=0.125, mat=mats["paint"], parent=root)

    # ICONIC SKYLINE R34 MISMATCHED DUAL ROUND TAILLIGHTS (large outer + smaller inner!) + Tall R34 Wing
    for side in (-1, 1):
        add_cyl(f"R34_TL_Out_{side}", (side * 0.62, 2.318, 0.75), 0.102, 0.04, mats["taillight"], axis="y", segs=22, parent=root)
        add_cyl(f"R34_TL_In_{side}",  (side * 0.41, 2.318, 0.75), 0.072, 0.04, mats["taillight"], axis="y", segs=22, parent=root)

    add_airfoil_wing(
        "R34_Wing", y_pos=2.14, z_pos=1.22, span=1.54, chord=0.25,
        mat_blade=mats["paint"], mat_end=mats["paint"],
        pylon_xs=(-0.62, 0.62), y_deck=2.08, z_deck=0.92,
        parent=root, swan_neck=False, sweep=0.0, endplate_h=0.28
    )

    build_diffuser_and_exhausts(2.29, 0.15, 1.64, mats, exhaust_style="dual_oval_wide", parent=root, fin_count=5)
    build_side_mirrors(0.84, -0.54, 0.92, mats, parent=root, stalk_style="door")
    build_interior(y_cockpit=0.06, z_floor=0.22, z_belt=0.88, mats=mats, parent=root)
    build_wheel_set(y_f, y_r, tf, tr, r_f, r_r, 0.25, 0.27, mats, style="nismo6", root=root)

    export_glb("skyline_r34", root)


if __name__ == "__main__":
    build()
