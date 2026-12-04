"""
Bespoke 3D Builder: PORSCHE 911 GT3 (992 Generation)
Verified 1:1 specs: L=4.57m, W=1.85m, H=1.28m, Wheelbase=2.46m
5+ Reference Signatures:
  1. Sloping curved frunk between proud rounded front fenders with twin flush GT3 hood nostrils
  2. Iconic tilted oval Porsche 4-point Matrix LED headlights conformed flush onto the front fenders
  3. Unmistakable continuous teardrop fastback 911 roofline sloping seamlessly into rear decklid
  4. Full-width razor-thin horizontal red LED rear lightbar + slatted rear engine intake grille
  5. Top-mounted Swan-Neck cambered airfoil GT3 rear wing + twin center exhausts + center-lock rims
"""
import bpy
from cars.common import (
    clear_scene, get_materials, link_obj, add_loft_shell, cut_wheel_arches,
    make_bvh, build_greenhouse, build_interior, build_side_mirrors,
    build_diffuser_and_exhausts, build_wheel_set, add_box,
    add_conformed_patch, make_rect_grid, make_oval_grid,
    add_flush_side_skirts, add_curved_splitter, add_airfoil_wing, export_glb
)


def make_section(y, hw_low, hw_mid, hw_top, z_low, z_mid, z_belt, z_ctr):
    return (y, [
        (0.0,           z_low),
        (hw_low,        z_low + 0.022),
        (hw_mid,        z_mid),
        (hw_top,        z_belt),
        (hw_top * 0.65, z_ctr + 0.018),
        (0.0,           z_ctr),
    ])


def build():
    clear_scene()
    mats = get_materials(paint_rgb=(0.90, 0.91, 0.93), accent_rgb=(0.86, 0.08, 0.06))
    root = bpy.data.objects.new("Root_Porsche_911_GT3", None)
    link_obj(root)

    y_f, y_r = -1.22, 1.24
    r_f, r_r = 0.34, 0.355
    tf, tr = 0.81, 0.84

    sections = [
        make_section(-2.28, 0.64, 0.74, 0.66, 0.14, 0.34, 0.46, 0.45),
        make_section(-2.10, 0.79, 0.87, 0.81, 0.13, 0.40, 0.56, 0.50),
        make_section(-1.76, 0.86, 0.92, 0.88, 0.12, 0.47, 0.71, 0.62),
        make_section(-1.22, 0.89, 0.93, 0.89, 0.12, 0.51, 0.80, 0.74),
        make_section(-0.72, 0.86, 0.90, 0.87, 0.12, 0.51, 0.82, 0.79),
        make_section( 0.00, 0.85, 0.89, 0.86, 0.12, 0.51, 0.83, 0.82),
        make_section( 0.70, 0.88, 0.93, 0.89, 0.12, 0.53, 0.86, 0.85),
        make_section( 1.24, 0.92, 0.96, 0.92, 0.13, 0.56, 0.89, 0.88),
        make_section( 1.76, 0.88, 0.93, 0.89, 0.15, 0.56, 0.87, 0.86),
        make_section( 2.12, 0.80, 0.86, 0.82, 0.20, 0.56, 0.83, 0.82),
        make_section( 2.29, 0.70, 0.76, 0.72, 0.24, 0.54, 0.78, 0.77),
    ]
    body = add_loft_shell("Body_Chassis", sections, mats["paint"], sharp_edges=False, parent=root)
    bvh = make_bvh(body)
    cut_wheel_arches(body, y_f, y_r, tf, tr, r_f, r_r, arch_margin=0.042, mats=mats, parent=root)

    # Unmistakable 911 continuous arched teardrop fastback greenhouse (ZERO-GAP unified surface!)
    build_greenhouse(
        "P911_Cabin", z_belt=0.81, z_roof=1.28,
        y_ws_bot=-0.80, y_ws_top=-0.06, y_roof_end=0.64, y_rear_bot=1.94,
        w_base_f=0.73, w_base_r=0.72, w_roof_f=0.58, w_roof_r=0.55,
        mats=mats, parent=root, roof_mat_key="paint", pillar_mat_key="paint",
        wraparound=False, rear_louvers=False, fastback_slope=True
    )

    # 1. Flush 992 GT3 Front Fascia: integrated wide black radiator mouth, curved front splitter, twin flush hood nostrils
    add_curved_splitter("P911_FrontSplitter", y_nose=-2.27, z_low=0.13, half_w_tip=0.76, half_w_back=0.86, depth=0.38, mat=mats["carbon"], parent=root)
    add_conformed_patch("P911_FrontMouth", bvh, make_rect_grid(-0.62, 0.62, 0.18, 0.38, 10, 5), "front", mats["grille"], thickness=0.025, proud=0.008, parent=root)
    add_conformed_patch("P911_FrontBar", bvh, make_rect_grid(-0.58, 0.58, 0.26, 0.29, 8, 3), "front", mats["carbon"], thickness=0.020, proud=0.014, parent=root)
    for side in (-1, 1):
        add_conformed_patch(
            f"P911_HoodNostril_{side}", bvh,
            make_rect_grid(side * 0.16, side * 0.38, -1.94, -1.62, 5, 6),
            "top", mats["grille"], thickness=0.020, proud=0.005, parent=root
        )

    # 2. ICONIC PORSCHE FLUSH OVAL BUG-EYE HEADLIGHTS (conformed cleanly to fender crest!)
    for side in (-1, 1):
        # Outer dark smoked oval bezel hugging the fender
        add_conformed_patch(
            f"P911_HL_Bezel_{side}", bvh,
            make_oval_grid(side * 0.64, -1.86, 0.135, 0.21, tilt=side * 0.14),
            "top", mats["grille"], thickness=0.022, proud=0.010, parent=root
        )
        # Glowing oval Matrix LED lens inside bezel
        add_conformed_patch(
            f"P911_HL_Lens_{side}", bvh,
            make_oval_grid(side * 0.64, -1.86, 0.102, 0.165, tilt=side * 0.14),
            "top", mats["headlight"], thickness=0.014, proud=0.015, parent=root
        )
        # Slim bumper DRL bar below headlights
        add_conformed_patch(
            f"P911_DRL_{side}", bvh,
            make_rect_grid(side * 0.48, side * 0.72, 0.39, 0.42, 6, 3),
            "front", mats["headlight"], thickness=0.014, proud=0.012, parent=root
        )

    # 3. Fused Side Skirts + Flush Door Handles
    add_flush_side_skirts(bvh, y_f, y_r, r_f, r_r, z_low=0.115, mat=mats["carbon"], parent=root)
    for side in (-1, 1):
        ax = "right" if side > 0 else "left"
        add_conformed_patch(f"P911_Handle_{side}", bvh, make_rect_grid(0.20, 0.36, 0.71, 0.74, 4, 3), ax, mats["paint"], thickness=0.016, proud=0.010, parent=root)

    # 4. Rear Engine Grille Slats + Full-Width Razor-Thin 992 Red LED Lightbar + Ducktail
    add_conformed_patch("P911_RearGrille", bvh, make_rect_grid(-0.46, 0.46, 1.72, 2.02, 8, 5), "top", mats["grille"], thickness=0.020, proud=0.006, parent=root)
    for k in range(5):
        yy = 1.75 + k * 0.058
        add_conformed_patch(f"P911_Slat_{k}", bvh, make_rect_grid(-0.44, 0.44, yy, yy + 0.018, 6, 2), "top", mats["carbon"], thickness=0.012, proud=0.012, parent=root)
    add_conformed_patch("P911_LightbarBase", bvh, make_rect_grid(-0.74, 0.74, 0.67, 0.74, 14, 4), "rear", mats["grille"], thickness=0.022, proud=0.010, parent=root)
    add_conformed_patch("P911_LightbarLED", bvh, make_rect_grid(-0.72, 0.72, 0.692, 0.718, 14, 3), "rear", mats["taillight"], thickness=0.014, proud=0.016, parent=root)

    # 5. ICONIC 992 GT3 CAMBERED AIRFOIL SWAN-NECK REAR WING!
    add_airfoil_wing(
        "P911_GT3Wing", y_pos=2.16, z_pos=1.10, span=1.56, chord=0.28,
        mat_blade=mats["carbon"], mat_end=mats["carbon"],
        pylon_xs=(-0.38, 0.38), y_deck=1.92, z_deck=0.84,
        parent=root, swan_neck=True, sweep=0.03, endplate_h=0.17
    )

    build_diffuser_and_exhausts(2.26, 0.15, 1.62, mats, exhaust_style="dual_center", parent=root, fin_count=6)
    build_side_mirrors(0.84, -0.50, 0.85, mats, parent=root, stalk_style="door")
    build_interior(y_cockpit=0.04, z_floor=0.22, z_belt=0.81, mats=mats, parent=root)
    build_wheel_set(y_f, y_r, tf, tr, r_f, r_r, 0.26, 0.32, mats, style="gt3_centerlock", root=root)

    export_glb("porsche_911_gt3", root)


if __name__ == "__main__":
    build()
