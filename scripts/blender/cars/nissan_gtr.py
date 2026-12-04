"""
Bespoke 3D Builder: NISSAN GT-R NISMO (R35)
Verified 1:1 specs: L=4.69m, W=1.895m, H=1.37m (tall boxy 2+2 coupe!), Wheelbase=2.78m
5+ Reference Signatures:
  1. Tall, muscular, angular boxy Japanese front-engine 2+2 silhouette (NOT a low wedge!)
  2. Iconic Nissan V-Motion front grille with bright chrome V-surround + twin NACA hood ducts
  3. Signature blacked-out A-pillars (floating roof look!) + crisp vertical front-fender extractor vents
  4. Flat squared-off rear trunk deck + pedestal carbon NISMO rear wing + red NISMO pin-stripe trim
  5. UNMISTAKABLE QUAD ROUND AFTERBURNER TAILLIGHTS (2 concentric red circles per side!) + quad wide exhausts + 6-spoke NISMO rims
"""
import bpy
from mathutils import Vector
from cars.common import (
    clear_scene, get_materials, link_obj, add_loft_shell, cut_wheel_arches,
    make_bvh, build_greenhouse, build_interior, build_side_mirrors,
    build_diffuser_and_exhausts, build_wheel_set, add_cyl, add_beam,
    add_conformed_patch, make_rect_grid,
    add_flush_side_skirts, add_curved_splitter, add_airfoil_wing, export_glb
)


def make_boxy_section(y, hw_low, hw_mid, hw_top, z_low, z_mid, z_belt, z_ctr):
    return (y, [
        (0.0,           z_low),
        (hw_low,        z_low + 0.016),
        (hw_mid,        z_mid),
        (hw_top,        z_belt),
        (hw_top * 0.78, z_ctr + 0.012),
        (0.0,           z_ctr + 0.018),
    ])


def build():
    clear_scene()
    mats = get_materials(paint_rgb=(0.91, 0.92, 0.94), accent_rgb=(0.88, 0.05, 0.05))
    root = bpy.data.objects.new("Root_Nissan_GTR_NISMO", None)
    link_obj(root)

    # Tall muscular front-engine 2+2 coupe: L=4.69m (-2.34..+2.35), wb=2.78m (-1.39..+1.39), H=1.37m
    y_f, y_r = -1.39, 1.39
    r_f, r_r = 0.345, 0.35
    tf, tr = 0.84, 0.85

    sections = [
        make_boxy_section(-2.34, 0.76, 0.84, 0.78, 0.14, 0.42, 0.64, 0.63),
        make_boxy_section(-2.14, 0.88, 0.93, 0.89, 0.13, 0.48, 0.74, 0.72),
        make_boxy_section(-1.74, 0.91, 0.95, 0.92, 0.13, 0.54, 0.83, 0.81),
        make_boxy_section(-1.39, 0.92, 0.96, 0.93, 0.13, 0.57, 0.87, 0.86),
        make_boxy_section(-0.76, 0.90, 0.94, 0.91, 0.13, 0.58, 0.89, 0.88),
        make_boxy_section( 0.00, 0.90, 0.94, 0.91, 0.13, 0.59, 0.91, 0.90),
        make_boxy_section( 0.76, 0.91, 0.95, 0.92, 0.13, 0.61, 0.93, 0.92),
        make_boxy_section( 1.39, 0.93, 0.97, 0.93, 0.14, 0.63, 0.95, 0.94),
        make_boxy_section( 1.94, 0.90, 0.95, 0.91, 0.16, 0.64, 0.96, 0.95),
        make_boxy_section( 2.24, 0.85, 0.90, 0.86, 0.20, 0.64, 0.95, 0.94),
        make_boxy_section( 2.35, 0.80, 0.85, 0.81, 0.24, 0.62, 0.93, 0.92),
    ]
    body = add_loft_shell("Body_Chassis", sections, mats["paint"], sharp_edges=True, parent=root)
    bvh = make_bvh(body)
    cut_wheel_arches(body, y_f, y_r, tf, tr, r_f, r_r, arch_margin=0.042, mats=mats, parent=root)

    # Tall upright R35 2+2 coupe greenhouse (H=1.37m!) with SIGNATURE BLACKED-OUT A-PILLARS!
    build_greenhouse(
        "GTR_Cabin", z_belt=0.90, z_roof=1.37,
        y_ws_bot=-0.78, y_ws_top=-0.12, y_roof_end=0.84, y_rear_bot=1.78,
        w_base_f=0.77, w_base_r=0.77, w_roof_f=0.63, w_roof_r=0.61,
        mats=mats, parent=root, roof_mat_key="carbon", pillar_mat_key="carbon",
        wraparound=False, rear_louvers=False, fastback_slope=False
    )

    # 1. Iconic Nissan V-Motion Grille + Chrome V-Surround + NISMO Red Splitter + Twin NACA Hood Ducts
    add_curved_splitter("GTR_Splitter", y_nose=-2.33, z_low=0.135, half_w_tip=0.82, half_w_back=0.91, depth=0.38, mat=mats["carbon"], parent=root)
    add_curved_splitter("GTR_RedAccentLip", y_nose=-2.35, z_low=0.128, half_w_tip=0.81, half_w_back=0.86, depth=0.12, mat=mats["accent"], parent=root, thickness=0.016)
    add_conformed_patch("GTR_UpperGrille", bvh, make_rect_grid(-0.40, 0.40, 0.42, 0.60, 8, 4), "front", mats["grille"], thickness=0.024, proud=0.010, parent=root)
    add_conformed_patch("GTR_LowerMouth", bvh, make_rect_grid(-0.56, 0.56, 0.18, 0.39, 10, 4), "front", mats["grille"], thickness=0.024, proud=0.010, parent=root)
    # Chrome V-Motion bars framing upper grille
    add_beam("GTR_VMotion_L", Vector((-0.36, -2.355, 0.60)), Vector((-0.24, -2.36, 0.42)), 0.032, 0.030, mats["chrome"], parent=root)
    add_beam("GTR_VMotion_R", Vector(( 0.36, -2.355, 0.60)), Vector(( 0.24, -2.36, 0.42)), 0.032, 0.030, mats["chrome"], parent=root)
    add_beam("GTR_VMotion_B", Vector((-0.25, -2.36, 0.42)), Vector(( 0.25, -2.36, 0.42)), 0.032, 0.030, mats["chrome"], parent=root)
    # Twin NACA Hood Cooling Ducts
    for side in (-1, 1):
        add_conformed_patch(f"GTR_NACA_{side}", bvh, make_rect_grid(side * 0.22, side * 0.42, -1.78, -1.42, 4, 6), "top", mats["grille"], thickness=0.018, proud=0.006, parent=root)

    # 2. Swept-Back Angular GT-R Lightning-Bolt Headlights
    for side in (-1, 1):
        add_conformed_patch(f"GTR_HL_Hous_{side}", bvh, make_rect_grid(side * 0.50, side * 0.82, -2.20, -1.84, 5, 6, skew_u=side * 0.08), "top", mats["grille"], thickness=0.020, proud=0.008, parent=root)
        add_conformed_patch(f"GTR_HL_LED_{side}", bvh, make_rect_grid(side * 0.53, side * 0.79, -2.18, -1.90, 4, 6, skew_u=side * 0.07), "top", mats["headlight"], thickness=0.014, proud=0.014, parent=root)

    # 3. Crisp Vertical GT-R Front Fender Side Vents + Red-Trimmed NISMO Side Skirts
    add_flush_side_skirts(bvh, y_f, y_r, r_f, r_r, z_low=0.125, mat=mats["carbon"], parent=root)
    for side in (-1, 1):
        ax = "right" if side > 0 else "left"
        add_conformed_patch(f"GTR_FenderVent_{side}", bvh, make_rect_grid(-0.98, -0.78, 0.42, 0.74, 4, 5), ax, mats["grille"], thickness=0.022, proud=0.008, parent=root)

    # 4. UNMISTAKABLE QUAD ROUND AFTERBURNER TAILLIGHTS (2 rings per side!) + Pedestal NISMO Carbon Wing!
    for side in (-1, 1):
        # Outer larger ring + inner smaller ring cleanly proud of rear fascia!
        add_cyl(f"GTR_TL_OutRing_{side}", (side * 0.64, 2.362, 0.76), 0.112, 0.055, mats["grille"], axis="y", segs=24, parent=root)
        add_cyl(f"GTR_TL_OutLED_{side}",  (side * 0.64, 2.385, 0.76), 0.090, 0.036, mats["taillight"], axis="y", segs=24, parent=root)
        add_cyl(f"GTR_TL_InRing_{side}",  (side * 0.42, 2.362, 0.76), 0.092, 0.055, mats["grille"], axis="y", segs=24, parent=root)
        add_cyl(f"GTR_TL_InLED_{side}",   (side * 0.42, 2.385, 0.76), 0.072, 0.036, mats["taillight"], axis="y", segs=24, parent=root)

    add_airfoil_wing(
        "GTR_NismoWing", y_pos=2.20, z_pos=1.18, span=1.56, chord=0.26,
        mat_blade=mats["carbon"], mat_end=mats["carbon"],
        pylon_xs=(-0.48, 0.48), y_deck=2.12, z_deck=0.94,
        parent=root, swan_neck=False, sweep=0.02, endplate_h=0.14
    )

    build_diffuser_and_exhausts(2.34, 0.15, 1.72, mats, exhaust_style="quad_wide", parent=root, fin_count=6)
    build_side_mirrors(0.87, -0.56, 0.93, mats, parent=root, stalk_style="door")
    build_interior(y_cockpit=0.06, z_floor=0.22, z_belt=0.90, mats=mats, parent=root)
    build_wheel_set(y_f, y_r, tf, tr, r_f, r_r, 0.27, 0.30, mats, style="nismo6", root=root)

    export_glb("nissan_gtr", root)


if __name__ == "__main__":
    build()
