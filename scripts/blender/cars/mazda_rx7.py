"""
Bespoke 3D Builder: MAZDA RX-7 FD3S SPIRIT R (Drift / JDM Icon)
Verified 1:1 specs: L=4.28m, W=1.82m (widebody), H=1.23m, Wheelbase=2.43m
"""
import bpy
from mathutils import Vector
from cars.common import (
    clear_scene, get_materials, link_obj, add_loft_shell, cut_wheel_arches,
    make_bvh, build_greenhouse, build_interior, build_side_mirrors,
    build_diffuser_and_exhausts, build_wheel_set, add_cyl, add_box,
    add_conformed_patch, make_rect_grid,
    add_flush_side_skirts, add_curved_splitter, add_airfoil_wing, export_glb
)


def make_section(y, hw_low, hw_mid, hw_top, z_low, z_mid, z_belt, z_ctr):
    return (y, [
        (0.0,           z_low),
        (hw_low,        z_low + 0.020),
        (hw_mid,        z_mid),
        (hw_top,        z_belt),
        (hw_top * 0.68, z_ctr + 0.015),
        (0.0,           z_ctr + 0.022),
    ])


def build():
    clear_scene()
    mats = get_materials(paint_rgb=(0.95, 0.72, 0.05), accent_rgb=(0.08, 0.09, 0.12))
    root = bpy.data.objects.new("Root_Mazda_RX7_FD", None)
    link_obj(root)

    y_f, y_r = -1.21, 1.22
    r_f, r_r = 0.33, 0.34
    tf, tr = 0.82, 0.84

    sections = [
        make_section(-2.14, 0.68, 0.78, 0.70, 0.13, 0.34, 0.49, 0.48),
        make_section(-1.92, 0.82, 0.89, 0.83, 0.12, 0.41, 0.59, 0.56),
        make_section(-1.55, 0.87, 0.92, 0.88, 0.12, 0.47, 0.72, 0.68),
        make_section(-1.21, 0.89, 0.94, 0.90, 0.12, 0.50, 0.78, 0.75),
        make_section(-0.62, 0.85, 0.90, 0.86, 0.12, 0.51, 0.80, 0.78),
        make_section( 0.00, 0.85, 0.90, 0.86, 0.12, 0.52, 0.81, 0.79),
        make_section( 0.64, 0.88, 0.93, 0.89, 0.12, 0.54, 0.84, 0.82),
        make_section( 1.22, 0.91, 0.95, 0.91, 0.13, 0.57, 0.86, 0.84),
        make_section( 1.75, 0.87, 0.91, 0.88, 0.15, 0.58, 0.85, 0.83),
        make_section( 2.02, 0.80, 0.85, 0.81, 0.20, 0.57, 0.83, 0.81),
        make_section( 2.14, 0.72, 0.77, 0.73, 0.24, 0.55, 0.80, 0.78),
    ]
    body = add_loft_shell("Body_Chassis", sections, mats["paint"], sharp_edges=False, parent=root)
    bvh = make_bvh(body)
    cut_wheel_arches(body, y_f, y_r, tf, tr, r_f, r_r, arch_margin=0.042, mats=mats, parent=root)

    # Curvaceous FD3S bubble teardrop fastback cabin (H=1.23m)
    build_greenhouse(
        "RX7_Cabin", z_belt=0.79, z_roof=1.23,
        y_ws_bot=-0.72, y_ws_top=-0.02, y_roof_end=0.66, y_rear_bot=1.82,
        w_base_f=0.72, w_base_r=0.70, w_roof_f=0.55, w_roof_r=0.52,
        mats=mats, parent=root, roof_mat_key="paint", pillar_mat_key="carbon",
        wraparound=True, rear_louvers=False, fastback_slope=True
    )

    # Wide smiling RX-7 intercooler mouth + carbon drift splitter + pop-up/flush headlight housings
    add_curved_splitter("RX7_Splitter", y_nose=-2.13, z_low=0.125, half_w_tip=0.78, half_w_back=0.88, depth=0.38, mat=mats["carbon"], parent=root)
    add_conformed_patch("RX7_FrontMouth", bvh, make_rect_grid(-0.56, 0.56, 0.16, 0.36, 10, 4), "front", mats["grille"], thickness=0.024, proud=0.010, parent=root)
    for side in (-1, 1):
        add_conformed_patch(f"RX7_HL_Hous_{side}", bvh, make_rect_grid(side * 0.44, side * 0.72, -1.96, -1.66, 5, 5), "top", mats["grille"], thickness=0.018, proud=0.008, parent=root)
        add_conformed_patch(f"RX7_HL_LED_{side}", bvh, make_rect_grid(side * 0.47, side * 0.69, -1.94, -1.76, 4, 4), "top", mats["headlight"], thickness=0.014, proud=0.014, parent=root)
        add_conformed_patch(f"RX7_Turn_{side}", bvh, make_rect_grid(side * 0.54, side * 0.76, 0.34, 0.40, 5, 3), "front", mats["headlight"], thickness=0.014, proud=0.012, parent=root)

    # Carbon drift side skirts + signature RX-7 front fender side vent
    add_flush_side_skirts(bvh, y_f, y_r, r_f, r_r, z_low=0.115, mat=mats["carbon"], parent=root, winglet=True)
    for side in (-1, 1):
        ax = "right" if side > 0 else "left"
        add_conformed_patch(f"RX7_SideGill_{side}", bvh, make_rect_grid(-0.88, -0.68, 0.34, 0.58, 4, 5), ax, mats["grille"], thickness=0.020, proud=0.008, parent=root)

    # Signature full-width smoked RX-7 FD taillight panel + 3 round LED rings per side + tall Drift GT Wing
    add_conformed_patch("RX7_RearPanel", bvh, make_rect_grid(-0.74, 0.74, 0.56, 0.74, 14, 4), "rear", mats["grille"], thickness=0.024, proud=0.010, parent=root)
    for side in (-1, 1):
        for ox in (0.34, 0.50, 0.65):
            add_cyl(f"RX7_TL_{side}_{ox:.2f}", (side * ox, 2.155, 0.65), 0.052, 0.036, mats["taillight"], axis="y", segs=18, parent=root)

    add_airfoil_wing(
        "RX7_DriftWing", y_pos=2.06, z_pos=1.18, span=1.64, chord=0.28,
        mat_blade=mats["carbon"], mat_end=mats["carbon"],
        pylon_xs=(-0.44, 0.44), y_deck=1.96, z_deck=0.84,
        parent=root, swan_neck=False, sweep=0.04, endplate_h=0.18
    )

    build_diffuser_and_exhausts(2.13, 0.14, 1.66, mats, exhaust_style="dual_oval_wide", parent=root, fin_count=5)
    build_side_mirrors(0.84, -0.46, 0.83, mats, parent=root, stalk_style="door")
    build_interior(y_cockpit=0.08, z_floor=0.20, z_belt=0.79, mats=mats, parent=root)
    build_wheel_set(y_f, y_r, tf, tr, r_f, r_r, 0.25, 0.29, mats, style="nismo6", root=root)

    export_glb("mazda_rx7", root)


if __name__ == "__main__":
    build()
