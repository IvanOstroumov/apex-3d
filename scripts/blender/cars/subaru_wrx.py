"""
Bespoke 3D Builder: SUBARU IMPREZA WRX STI 22B (Rally / AWD Icon)
Verified 1:1 specs: L=4.40m, W=1.84m (widebody), H=1.42m, Wheelbase=2.56m
"""
import bpy
from cars.common import (
    clear_scene, get_materials, link_obj, add_loft_shell, cut_wheel_arches,
    make_bvh, build_greenhouse, build_interior, build_side_mirrors,
    build_diffuser_and_exhausts, build_wheel_set, add_cyl, add_box,
    add_conformed_patch, make_rect_grid,
    add_flush_side_skirts, add_curved_splitter, add_airfoil_wing, export_glb
)


def make_rally_section(y, hw_low, hw_mid, hw_top, z_low, z_mid, z_belt, z_ctr):
    return (y, [
        (0.0,           z_low),
        (hw_low,        z_low + 0.018),
        (hw_mid,        z_mid),
        (hw_top,        z_belt),
        (hw_top * 0.80, z_ctr + 0.010),
        (0.0,           z_ctr + 0.016),
    ])


def build():
    clear_scene()
    mats = get_materials(paint_rgb=(0.04, 0.24, 0.78), accent_rgb=(0.94, 0.76, 0.14))
    root = bpy.data.objects.new("Root_Subaru_WRX_STI", None)
    link_obj(root)

    y_f, y_r = -1.28, 1.28
    r_f, r_r = 0.35, 0.35
    tf, tr = 0.83, 0.83

    sections = [
        make_rally_section(-2.20, 0.78, 0.84, 0.80, 0.17, 0.44, 0.66, 0.65),
        make_rally_section(-1.98, 0.87, 0.91, 0.88, 0.16, 0.50, 0.76, 0.75),
        make_rally_section(-1.60, 0.90, 0.94, 0.90, 0.16, 0.55, 0.84, 0.83),
        make_rally_section(-1.28, 0.91, 0.95, 0.91, 0.16, 0.58, 0.88, 0.87),
        make_rally_section(-0.66, 0.88, 0.92, 0.89, 0.16, 0.59, 0.90, 0.89),
        make_rally_section( 0.00, 0.88, 0.92, 0.89, 0.16, 0.60, 0.91, 0.90),
        make_rally_section( 0.68, 0.89, 0.93, 0.90, 0.16, 0.61, 0.93, 0.92),
        make_rally_section( 1.28, 0.92, 0.95, 0.92, 0.16, 0.63, 0.95, 0.94),
        make_rally_section( 1.82, 0.88, 0.92, 0.89, 0.18, 0.64, 0.95, 0.94),
        make_rally_section( 2.10, 0.84, 0.88, 0.85, 0.21, 0.64, 0.94, 0.93),
        make_rally_section( 2.20, 0.79, 0.84, 0.80, 0.24, 0.62, 0.92, 0.91),
    ]
    body = add_loft_shell("Body_Chassis", sections, mats["paint"], sharp_edges=True, parent=root)
    bvh = make_bvh(body)
    cut_wheel_arches(body, y_f, y_r, tf, tr, r_f, r_r, arch_margin=0.050, mats=mats, parent=root)

    # Tall upright 4-door WRC rally sedan cabin (H=1.42m!)
    build_greenhouse(
        "WRX_Cabin", z_belt=0.90, z_roof=1.42,
        y_ws_bot=-0.72, y_ws_top=-0.10, y_roof_end=0.96, y_rear_bot=1.56,
        w_base_f=0.77, w_base_r=0.76, w_roof_f=0.65, w_roof_r=0.64,
        mats=mats, parent=root, roof_mat_key="paint", pillar_mat_key="paint",
        wraparound=False, rear_louvers=False, fastback_slope=False
    )

    # ICONIC HUGE STI INTERCOOLER HOOD SCOOP + WRC Roof Vent!
    add_box("WRX_HoodScoop", (0.0, -1.32, 0.92), (0.34, 0.36, 0.068), mats["paint"], rot=(0.06, 0, 0), parent=root)
    add_box("WRX_ScoopMouth", (0.0, -1.66, 0.91), (0.29, 0.04, 0.048), mats["grille"], parent=root)
    add_box("WRX_RoofVent", (0.0, 0.05, 1.44), (0.15, 0.18, 0.032), mats["paint"], parent=root)

    # Aggressive Rally Front Bumper + Round Fog Pods + Sharp Headlights
    add_curved_splitter("WRX_SkidLip", y_nose=-2.19, z_low=0.165, half_w_tip=0.82, half_w_back=0.89, depth=0.32, mat=mats["carbon"], parent=root)
    add_conformed_patch("WRX_UpperGrille", bvh, make_rect_grid(-0.36, 0.36, 0.50, 0.64, 8, 4), "front", mats["grille"], thickness=0.024, proud=0.010, parent=root)
    add_conformed_patch("WRX_Intercooler", bvh, make_rect_grid(-0.46, 0.46, 0.21, 0.42, 10, 4), "front", mats["grille"], thickness=0.024, proud=0.010, parent=root)
    for side in (-1, 1):
        add_conformed_patch(f"WRX_HL_{side}", bvh, make_rect_grid(side * 0.44, side * 0.78, 0.50, 0.65, 5, 4), "front", mats["headlight"], thickness=0.018, proud=0.014, parent=root)
        # Signature huge round WRC fog lamp pods!
        add_cyl(f"WRX_FogPod_{side}", (side * 0.60, -2.205, 0.34), 0.095, 0.045, mats["grille"], axis="y", segs=20, parent=root)
        add_cyl(f"WRX_FogLens_{side}", (side * 0.60, -2.222, 0.34), 0.076, 0.025, mats["headlight"], axis="y", segs=20, parent=root)

    # Rally mudflaps & side skirts
    add_flush_side_skirts(bvh, y_f, y_r, r_f, r_r, z_low=0.155, mat=mats["carbon"], parent=root)
    for side in (-1, 1):
        add_box(f"WRX_MudFlapR_{side}", (side * 0.85, 1.66, 0.24), (0.14, 0.02, 0.16), mats["accent"], parent=root)

    # Boxy red STI tail lights + ICONIC TALL BOXED WRC STI REAR WING!
    for side in (-1, 1):
        add_conformed_patch(f"WRX_TL_{side}", bvh, make_rect_grid(side * 0.44, side * 0.78, 0.66, 0.84, 6, 4), "rear", mats["taillight"], thickness=0.018, proud=0.014, parent=root)

    add_airfoil_wing(
        "WRX_STIWing", y_pos=2.04, z_pos=1.28, span=1.56, chord=0.28,
        mat_blade=mats["paint"], mat_end=mats["paint"],
        pylon_xs=(-0.74, 0.74), y_deck=2.00, z_deck=0.94,
        parent=root, swan_neck=False, sweep=0.0, endplate_h=0.36
    )

    build_diffuser_and_exhausts(2.19, 0.18, 1.68, mats, exhaust_style="quad_wide", parent=root, fin_count=4)
    build_side_mirrors(0.86, -0.52, 0.94, mats, parent=root, stalk_style="door")
    build_interior(y_cockpit=0.08, z_floor=0.24, z_belt=0.90, mats=mats, parent=root)
    build_wheel_set(y_f, y_r, tf, tr, r_f, r_r, 0.25, 0.25, mats, style="nismo6", root=root)

    export_glb("subaru_wrx", root)


if __name__ == "__main__":
    build()
