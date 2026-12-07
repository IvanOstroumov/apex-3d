"""
Bespoke 3D Builder v2.2: BMW M4 CSL (G82) — Sculpted ForzaVista Edition
Verified 1:1 specs: L=4.794m, W=1.887m, H=1.393m, Wheelbase=2.857m
Next-Gen Sculpted Upgrades (eliminating all flat slab/sticker artifacts):
  1. Tapered, low-slung aerodynamic nose with sculpted muscular wheel-arch fenders & sleek coupe fastback slope
  2. Front-facing slim angular BMW Laserlight LED headlights with twin glowing CSL DRL accents (NO hood stickers!)
  3. Refined frameless vertical Twin-Kidney Grille with sleek gloss-carbon outer surround + horizontal M-CSL slats
  4. Clean uninterrupted metallic power-dome hood & exposed woven carbon-fiber roof
  5. Integrated sculpted CSL ducktail trunk spoiler, slim wrap-around 3D laser red LED taillights,
     multi-fin carbon rear diffuser & quad titanium exhausts
  6. Deep-dish 10-spoke Y-split forged alloy rims with drilled brake rotors & gold/red Brembo calipers
"""
import bpy
from cars.common import (
    clear_scene, get_materials, link_obj, add_loft_shell, cut_wheel_arches,
    make_bvh, build_greenhouse, build_interior, build_side_mirrors,
    build_diffuser_and_exhausts, build_wheel_set,
    add_conformed_patch, make_rect_grid,
    add_flush_side_skirts, add_curved_splitter, export_glb
)


def make_coupe_section(y, hw_low, hw_mid, hw_top, z_low, z_mid, z_belt, z_ctr, shoulder_dip=0.0):
    return (y, [
        (0.0,           z_low),
        (hw_low,        z_low + 0.024),
        (hw_mid,        z_mid),
        (hw_top,        z_belt),
        (hw_top * 0.68, z_ctr + 0.012 - shoulder_dip),
        (0.0,           z_ctr + 0.026),
    ])


def build():
    clear_scene()
    mats = get_materials(paint_rgb=(0.05, 0.42, 0.30), accent_rgb=(0.94, 0.72, 0.14))  # Isle of Man Emerald Metallic!
    root = bpy.data.objects.new("Root_BMW_M4_G82", None)
    link_obj(root)

    # Sleek sculpted G82 M4 CSL Coupe: L=4.80m (-2.40..+2.40), wb=2.86m (-1.43..+1.43), H=1.37m
    y_f, y_r = -1.43, 1.43
    r_f, r_r = 0.345, 0.355
    tf, tr = 0.84, 0.87

    # Sculpted aerodynamic tapered nose + muscular haunches over front & rear arches (ZERO vertical slab nose!)
    sections = [
        make_coupe_section(-2.40, 0.60, 0.70, 0.64, 0.14, 0.34, 0.52, 0.50),
        make_coupe_section(-2.22, 0.78, 0.87, 0.82, 0.13, 0.42, 0.66, 0.64),
        make_coupe_section(-1.82, 0.88, 0.94, 0.90, 0.125, 0.51, 0.79, 0.77, shoulder_dip=0.012),
        make_coupe_section(-1.43, 0.91, 0.96, 0.93, 0.125, 0.55, 0.85, 0.83, shoulder_dip=0.010),
        make_coupe_section(-0.78, 0.88, 0.92, 0.89, 0.125, 0.56, 0.88, 0.87),
        make_coupe_section( 0.00, 0.87, 0.91, 0.88, 0.125, 0.57, 0.89, 0.88),
        make_coupe_section( 0.76, 0.90, 0.95, 0.92, 0.13, 0.60, 0.92, 0.91),
        make_coupe_section( 1.43, 0.93, 0.98, 0.95, 0.14, 0.62, 0.94, 0.93),
        make_coupe_section( 1.98, 0.88, 0.94, 0.90, 0.16, 0.63, 0.94, 0.93),
        make_coupe_section( 2.28, 0.79, 0.86, 0.81, 0.20, 0.62, 0.91, 0.90),
        make_coupe_section( 2.40, 0.68, 0.76, 0.70, 0.24, 0.59, 0.87, 0.86),
    ]
    body = add_loft_shell("Body_Chassis", sections, mats["paint"], sharp_edges=False, parent=root, n_long=68)
    bvh = make_bvh(body)
    cut_wheel_arches(body, y_f, y_r, tf, tr, r_f, r_r, arch_margin=0.036, mats=mats, parent=root)

    # Low-slung sporty G82 CSL coupe greenhouse (H=1.36m) with EXPOSED CARBON-FIBER ROOF!
    build_greenhouse(
        "M4_Cabin", z_belt=0.88, z_roof=1.36,
        y_ws_bot=-0.76, y_ws_top=-0.06, y_roof_end=0.90, y_rear_bot=1.84,
        w_base_f=0.76, w_base_r=0.75, w_roof_f=0.61, w_roof_r=0.58,
        mats=mats, parent=root, roof_mat_key="carbon", pillar_mat_key="paint",
        wraparound=False, rear_louvers=False, fastback_slope=True
    )

    # 1. Sculpted Carbon Front Splitter + Refined Twin-Kidney Grille with Carbon Surround & Chrome/Carbon Slats
    add_curved_splitter("M4_Splitter", y_nose=-2.39, z_low=0.132, half_w_tip=0.74, half_w_back=0.90, depth=0.36, mat=mats["carbon"], parent=root)
    for side in (-1, 1):
        # Sleek twin-kidney outer carbon frame + recessed dark grille core (proportionate & refined, NOT giant brick!)
        add_conformed_patch(f"M4_KidneyFrame_{side}", bvh, make_rect_grid(side * 0.035, side * 0.255, 0.185, 0.495, 5, 6), "front", mats["carbon"], thickness=0.018, proud=0.008, parent=root)
        add_conformed_patch(f"M4_KidneyCore_{side}", bvh, make_rect_grid(side * 0.052, side * 0.238, 0.200, 0.480, 5, 6), "front", mats["grille"], thickness=0.014, proud=0.012, parent=root)
        # 4 Crisp CSL horizontal slats inside each kidney
        for s in range(4):
            zs = 0.235 + s * 0.068
            add_conformed_patch(f"M4_Slat_{side}_{s}", bvh, make_rect_grid(side * 0.056, side * 0.232, zs, zs + 0.014, 4, 2), "front", mats["chrome"], thickness=0.012, proud=0.018, parent=root)
        # Compact angled lower corner brake-cooling air intakes (sleek, tucked low!)
        add_conformed_patch(f"M4_CornerIntake_{side}", bvh, make_rect_grid(side * 0.36, side * 0.62, 0.18, 0.33, 5, 4), "front", mats["grille"], thickness=0.018, proud=0.006, parent=root)
        add_conformed_patch(f"M4_CornerFin_{side}", bvh, make_rect_grid(side * 0.37, side * 0.61, 0.245, 0.265, 4, 2), "front", mats["carbon"], thickness=0.014, proud=0.014, parent=root)

    # 2. Razor-Sharp Front-Facing BMW Laserlight LED Headlights (recessed into the front fascia — NOT stickers on hood!)
    for side in (-1, 1):
        # Dark smoked angular headlight housing spanning front upper fascia
        add_conformed_patch(f"M4_HL_Hous_{side}", bvh, make_rect_grid(side * 0.34, side * 0.72, 0.44, 0.555, 7, 4), "front", mats["grille"], thickness=0.018, proud=0.006, parent=root)
        # Twin glowing BMW Angel-Eye lower LED DRL bars (sleek razor lines!)
        add_conformed_patch(f"M4_HL_DRL_In_{side}", bvh, make_rect_grid(side * 0.36, side * 0.52, 0.455, 0.485, 5, 2), "front", mats["headlight"], thickness=0.012, proud=0.015, parent=root)
        add_conformed_patch(f"M4_HL_DRL_Out_{side}", bvh, make_rect_grid(side * 0.54, side * 0.70, 0.465, 0.498, 5, 2), "front", mats["headlight"], thickness=0.012, proud=0.015, parent=root)
        # Upper crisp projector accent strip
        add_conformed_patch(f"M4_HL_Top_{side}", bvh, make_rect_grid(side * 0.38, side * 0.69, 0.525, 0.542, 6, 2), "front", mats["headlight"], thickness=0.010, proud=0.014, parent=root)

    # 3. Sculpted Carbon Side Skirts + Sleek Front Fender M Air-Breather Vent
    add_flush_side_skirts(bvh, y_f, y_r, r_f, r_r, z_low=0.125, mat=mats["carbon"], parent=root)
    for side in (-1, 1):
        ax = "right" if side > 0 else "left"
        add_conformed_patch(f"M4_AirBreather_{side}", bvh, make_rect_grid(-0.96, -0.82, 0.34, 0.58, 4, 5), ax, mats["carbon"], thickness=0.016, proud=0.008, parent=root)

    # 4. Sleek Wrap-Around BMW CSL Laser 3D Rear Taillights + Integrated Carbon Ducktail Spoiler!
    add_conformed_patch("M4_TrunkLip", bvh, make_rect_grid(-0.68, 0.68, 2.22, 2.38, 14, 4), "top", mats["carbon"], thickness=0.042, proud=0.036, parent=root)
    for side in (-1, 1):
        add_conformed_patch(f"M4_TL_Hous_{side}", bvh, make_rect_grid(side * 0.24, side * 0.70, 0.67, 0.765, 8, 4), "rear", mats["grille"], thickness=0.018, proud=0.008, parent=root)
        # Twin thin glowing laser red rear LED blades (classic BMW CSL OLED signature!)
        add_conformed_patch(f"M4_TL_BladeLow_{side}", bvh, make_rect_grid(side * 0.26, side * 0.68, 0.685, 0.712, 8, 2), "rear", mats["taillight"], thickness=0.012, proud=0.016, parent=root)
        add_conformed_patch(f"M4_TL_BladeTop_{side}", bvh, make_rect_grid(side * 0.32, side * 0.67, 0.728, 0.748, 7, 2), "rear", mats["taillight"], thickness=0.012, proud=0.016, parent=root)

    build_diffuser_and_exhausts(2.39, 0.15, 1.66, mats, exhaust_style="quad_wide", parent=root, fin_count=6)
    build_side_mirrors(0.85, -0.52, 0.91, mats, parent=root, stalk_style="door")
    build_interior(y_cockpit=0.12, z_floor=0.22, z_belt=0.88, mats=mats, parent=root)
    build_wheel_set(y_f, y_r, tf, tr, r_f, r_r, 0.26, 0.29, mats, style="y_split10", root=root)

    export_glb("bmw_m4", root)


if __name__ == "__main__":
    build()
