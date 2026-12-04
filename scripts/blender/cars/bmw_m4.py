"""
Bespoke 3D Builder: BMW M4 COMPETITION (G82)
Verified 1:1 specs: L=4.794m, W=1.887m, H=1.393m (long 3-box front-engine coupe!), Wheelbase=2.857m
5+ Reference Signatures:
  1. Distinct long 3-box German GT coupe proportions (long sculpted hood, upright cabin, distinct rear trunk!)
  2. UNMISTAKABLE TALL VERTICAL FRAMELESS TWIN-KIDNEY GRILLE with horizontal M-Competition slats
  3. Signature twin sculpted hood power-dome channels + sharp BMW double-L Angel-Eye LED headlights
  4. Contrasting exposed Carbon-Fiber roof + vertical front-fender M air-breather gills
  5. Sleek L-shaped 3D BMW taillights, subtle carbon trunk lip spoiler (no giant GT wing!) & quad M exhausts
"""
import bpy
from cars.common import (
    clear_scene, get_materials, link_obj, add_loft_shell, cut_wheel_arches,
    make_bvh, build_greenhouse, build_interior, build_side_mirrors,
    build_diffuser_and_exhausts, build_wheel_set,
    add_conformed_patch, make_rect_grid,
    add_flush_side_skirts, add_curved_splitter, export_glb
)


def make_coupe_section(y, hw_low, hw_mid, hw_top, z_low, z_mid, z_belt, z_ctr):
    return (y, [
        (0.0,           z_low),
        (hw_low,        z_low + 0.018),
        (hw_mid,        z_mid),
        (hw_top,        z_belt),
        (hw_top * 0.72, z_ctr + 0.015),
        (0.0,           z_ctr + 0.022),
    ])


def build():
    clear_scene()
    mats = get_materials(paint_rgb=(0.04, 0.38, 0.26), accent_rgb=(0.94, 0.72, 0.12))  # Isle of Man Green!
    root = bpy.data.objects.new("Root_BMW_M4_G82", None)
    link_obj(root)

    # Long 3-box G82 GT Coupe: L=4.80m (-2.40..+2.40), wb=2.86m (-1.43..+1.43), H=1.39m
    y_f, y_r = -1.43, 1.43
    r_f, r_r = 0.34, 0.35
    tf, tr = 0.83, 0.85

    sections = [
        make_coupe_section(-2.40, 0.74, 0.82, 0.76, 0.14, 0.42, 0.64, 0.63),
        make_coupe_section(-2.18, 0.87, 0.92, 0.88, 0.13, 0.48, 0.74, 0.72),
        make_coupe_section(-1.76, 0.90, 0.94, 0.91, 0.13, 0.54, 0.83, 0.82),
        make_coupe_section(-1.43, 0.91, 0.95, 0.92, 0.13, 0.57, 0.88, 0.87),
        make_coupe_section(-0.76, 0.89, 0.93, 0.90, 0.13, 0.58, 0.90, 0.89),
        make_coupe_section( 0.00, 0.89, 0.93, 0.90, 0.13, 0.59, 0.91, 0.90),
        make_coupe_section( 0.76, 0.90, 0.94, 0.91, 0.13, 0.61, 0.93, 0.92),
        make_coupe_section( 1.43, 0.92, 0.96, 0.93, 0.14, 0.63, 0.95, 0.94),
        make_coupe_section( 1.98, 0.89, 0.94, 0.90, 0.16, 0.64, 0.95, 0.94),
        make_coupe_section( 2.28, 0.82, 0.88, 0.83, 0.20, 0.63, 0.93, 0.92),
        make_coupe_section( 2.40, 0.74, 0.80, 0.75, 0.24, 0.61, 0.90, 0.89),
    ]
    body = add_loft_shell("Body_Chassis", sections, mats["paint"], sharp_edges=False, parent=root)
    bvh = make_bvh(body)
    cut_wheel_arches(body, y_f, y_r, tf, tr, r_f, r_r, arch_margin=0.042, mats=mats, parent=root)

    # Tall 3-box G82 coupe cabin (H=1.39m) with EXPOSED CARBON-FIBER ROOF!
    build_greenhouse(
        "M4_Cabin", z_belt=0.90, z_roof=1.39,
        y_ws_bot=-0.72, y_ws_top=-0.04, y_roof_end=0.92, y_rear_bot=1.80,
        w_base_f=0.77, w_base_r=0.76, w_roof_f=0.63, w_roof_r=0.60,
        mats=mats, parent=root, roof_mat_key="carbon", pillar_mat_key="paint",
        wraparound=False, rear_louvers=False, fastback_slope=False
    )

    # 1. UNMISTAKABLE G82 TALL VERTICAL TWIN-KIDNEY GRILLE + Horizontal M Slats + Carbon Splitter!
    add_curved_splitter("M4_Splitter", y_nose=-2.39, z_low=0.135, half_w_tip=0.80, half_w_back=0.90, depth=0.38, mat=mats["carbon"], parent=root)
    for side in (-1, 1):
        # Tall vertical kidney grille cavity spanning almost full bumper height!
        add_conformed_patch(f"M4_Kidney_{side}", bvh, make_rect_grid(side * 0.04, side * 0.28, 0.17, 0.61, 5, 7), "front", mats["grille"], thickness=0.026, proud=0.012, parent=root)
        # 5 Horizontal M-Competition slats across each vertical kidney
        for s in range(5):
            zs = 0.22 + s * 0.082
            add_conformed_patch(f"M4_Slat_{side}_{s}", bvh, make_rect_grid(side * 0.05, side * 0.27, zs, zs + 0.018, 4, 2), "front", mats["carbon"], thickness=0.016, proud=0.018, parent=root)
        # Flanking vertical corner air curtains
        add_conformed_patch(f"M4_CornerIntake_{side}", bvh, make_rect_grid(side * 0.44, side * 0.72, 0.19, 0.46, 5, 5), "front", mats["grille"], thickness=0.022, proud=0.008, parent=root)
        # Twin G82 sculpted hood indentations
        add_conformed_patch(f"M4_HoodIndent_{side}", bvh, make_rect_grid(side * 0.14, side * 0.34, -1.86, -1.24, 4, 7), "top", mats["carbon"], thickness=0.012, proud=0.005, parent=root)

    # 2. Sharp Slim BMW Double-L Angel-Eye LED Headlights (with yellow CSL/Comp DRL!)
    for side in (-1, 1):
        add_conformed_patch(f"M4_HL_Hous_{side}", bvh, make_rect_grid(side * 0.40, side * 0.78, -2.26, -2.00, 6, 5, skew_u=side * 0.05), "top", mats["grille"], thickness=0.020, proud=0.008, parent=root)
        add_conformed_patch(f"M4_HL_DRL_{side}", bvh, make_rect_grid(side * 0.42, side * 0.76, -2.24, -2.14, 6, 3, skew_u=side * 0.04), "top", mats["headlight"], thickness=0.014, proud=0.014, parent=root)

    # 3. M4 Side Air-Breather Fender Gills + Fused Carbon Side Skirts
    add_flush_side_skirts(bvh, y_f, y_r, r_f, r_r, z_low=0.125, mat=mats["carbon"], parent=root)
    for side in (-1, 1):
        ax = "right" if side > 0 else "left"
        add_conformed_patch(f"M4_AirBreather_{side}", bvh, make_rect_grid(-0.98, -0.78, 0.38, 0.68, 4, 5), ax, mats["carbon"], thickness=0.020, proud=0.010, parent=root)

    # 4. Sleek BMW L-Shaped Rear Taillights + Subtle Carbon Trunk Gurney Lip (distinct 3-box trunk!)
    add_conformed_patch("M4_TrunkLip", bvh, make_rect_grid(-0.68, 0.68, 2.24, 2.38, 12, 4), "top", mats["carbon"], thickness=0.032, proud=0.028, parent=root)
    for side in (-1, 1):
        add_conformed_patch(f"M4_TL_Hous_{side}", bvh, make_rect_grid(side * 0.30, side * 0.74, 0.70, 0.80, 7, 4), "rear", mats["grille"], thickness=0.020, proud=0.010, parent=root)
        add_conformed_patch(f"M4_TL_LBar_{side}", bvh, make_rect_grid(side * 0.32, side * 0.72, 0.72, 0.755, 7, 3), "rear", mats["taillight"], thickness=0.014, proud=0.016, parent=root)

    build_diffuser_and_exhausts(2.39, 0.15, 1.70, mats, exhaust_style="quad_wide", parent=root, fin_count=6)
    build_side_mirrors(0.86, -0.50, 0.93, mats, parent=root, stalk_style="door")
    build_interior(y_cockpit=0.12, z_floor=0.22, z_belt=0.90, mats=mats, parent=root)
    build_wheel_set(y_f, y_r, tf, tr, r_f, r_r, 0.26, 0.29, mats, style="y_split10", root=root)

    export_glb("bmw_m4", root)


if __name__ == "__main__":
    build()
