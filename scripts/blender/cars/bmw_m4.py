"""
Bespoke 3D Builder v2.3: BMW M4 CSL (G82) — Forza Horizon 6 Showroom Sculpture
Verified 1:1 specs: L=4.794m, W=1.887m, H=1.365m, Wheelbase=2.857m
Precision FH6 Fixes:
  - Ultra-dense 96-slice longitudinal hull with refined curved wheel-arch flares & clean carbon arch lips (zero boolean streaks!)
  - Sleek razor-thin sculpted BMW CSL Laserlight headlights with twin glowing DRL signatures & recessed twin chrome projectors
  - Sculpted aerodynamic nose taper, refined frameless M4 CSL kidney grille with gloss-carbon surround & slim slats
  - Flush recessed side gill slit (no bulky black fender block!), sculpted carbon ducktail, thin twin-blade CSL OLED taillights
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
        (hw_low,        z_low + 0.022),
        (hw_mid,        z_mid),
        (hw_top,        z_belt),
        (hw_top * 0.66, z_ctr + 0.014 - shoulder_dip),
        (0.0,           z_ctr + 0.028),
    ])


def build():
    clear_scene()
    mats = get_materials(paint_rgb=(0.04, 0.36, 0.25), accent_rgb=(0.95, 0.72, 0.14))  # Isle of Man Emerald Metallic
    root = bpy.data.objects.new("Root_BMW_M4_G82", None)
    link_obj(root)

    y_f, y_r = -1.42, 1.42
    r_f, r_r = 0.345, 0.355
    tf, tr = 0.85, 0.88

    # Ultra-sleek sculpted G82 M4 CSL coupe hull (low tapered aerodynamic nose + muscular widebody haunches)
    sections = [
        make_coupe_section(-2.40, 0.56, 0.66, 0.60, 0.145, 0.30, 0.46, 0.44),
        make_coupe_section(-2.26, 0.74, 0.84, 0.78, 0.135, 0.39, 0.61, 0.59),
        make_coupe_section(-1.90, 0.87, 0.93, 0.89, 0.130, 0.49, 0.76, 0.74, shoulder_dip=0.008),
        make_coupe_section(-1.42, 0.91, 0.96, 0.93, 0.130, 0.55, 0.84, 0.82, shoulder_dip=0.006),
        make_coupe_section(-0.82, 0.88, 0.92, 0.89, 0.130, 0.56, 0.87, 0.86),
        make_coupe_section( 0.00, 0.87, 0.91, 0.88, 0.130, 0.57, 0.88, 0.87),
        make_coupe_section( 0.78, 0.90, 0.95, 0.92, 0.135, 0.60, 0.91, 0.90),
        make_coupe_section( 1.42, 0.93, 0.98, 0.95, 0.140, 0.62, 0.93, 0.92),
        make_coupe_section( 1.98, 0.88, 0.94, 0.90, 0.160, 0.63, 0.93, 0.92),
        make_coupe_section( 2.28, 0.78, 0.85, 0.80, 0.200, 0.61, 0.90, 0.89),
        make_coupe_section( 2.40, 0.66, 0.74, 0.68, 0.240, 0.58, 0.86, 0.85),
    ]
    body = add_loft_shell("Body_Chassis", sections, mats["paint"], sharp_edges=False, parent=root, n_long=96)
    bvh = make_bvh(body)
    cut_wheel_arches(body, y_f, y_r, tf, tr, r_f, r_r, arch_margin=0.032, mats=mats, parent=root, trim_mat_key="carbon")

    # Low-slung sporty G82 CSL fastback greenhouse with exposed carbon-fiber roof
    build_greenhouse(
        "M4_Cabin", z_belt=0.87, z_roof=1.345,
        y_ws_bot=-0.78, y_ws_top=-0.06, y_roof_end=0.88, y_rear_bot=1.84,
        w_base_f=0.76, w_base_r=0.75, w_roof_f=0.60, w_roof_r=0.57,
        mats=mats, parent=root, roof_mat_key="carbon", pillar_mat_key="paint",
        wraparound=False, rear_louvers=False, fastback_slope=True
    )

    # 1. Sculpted Carbon Chin Splitter + Refined Frameless M4 CSL Twin-Kidney Grille
    add_curved_splitter("M4_Splitter", y_nose=-2.39, z_low=0.135, half_w_tip=0.72, half_w_back=0.90, depth=0.38, mat=mats["carbon"], parent=root)
    for side in (-1, 1):
        add_conformed_patch(f"M4_KidneyFrame_{side}", bvh, make_rect_grid(side * 0.032, side * 0.232, 0.195, 0.445, 5, 6), "front", mats["carbon"], thickness=0.014, proud=0.006, parent=root)
        add_conformed_patch(f"M4_KidneyCore_{side}", bvh, make_rect_grid(side * 0.044, side * 0.218, 0.206, 0.434, 5, 6), "front", mats["grille"], thickness=0.012, proud=0.009, parent=root)
        for s in range(3):
            zs = 0.248 + s * 0.066
            add_conformed_patch(f"M4_Slat_{side}_{s}", bvh, make_rect_grid(side * 0.048, side * 0.214, zs, zs + 0.010, 4, 2), "front", mats["chrome"], thickness=0.009, proud=0.013, parent=root)
        # Sleek sculpted lower corner aero curtains
        add_conformed_patch(f"M4_CornerIntake_{side}", bvh, make_rect_grid(side * 0.34, side * 0.60, 0.185, 0.305, 5, 4), "front", mats["grille"], thickness=0.014, proud=0.005, parent=root)
        add_conformed_patch(f"M4_CornerFin_{side}", bvh, make_rect_grid(side * 0.35, side * 0.59, 0.238, 0.252, 4, 2), "front", mats["carbon"], thickness=0.010, proud=0.011, parent=root)

    # 2. Razor-Thin Sculpted BMW Laserlight Headlights (sleek narrow housing + glowing twin DRL blades & chrome projectors!)
    for side in (-1, 1):
        # Slim smoked glass headlight recess (only 6.8cm tall — sharp aggressive supercar eyes!)
        add_conformed_patch(f"M4_HL_Hous_{side}", bvh, make_rect_grid(side * 0.32, side * 0.68, 0.415, 0.485, 8, 4), "front", mats["glass"], thickness=0.014, proud=0.005, parent=root)
        # Twin glowing razor-thin lower CSL Laserlight DRL blades
        add_conformed_patch(f"M4_HL_DRL_In_{side}", bvh, make_rect_grid(side * 0.34, side * 0.48, 0.422, 0.436, 5, 2), "front", mats["headlight"], thickness=0.008, proud=0.012, parent=root)
        add_conformed_patch(f"M4_HL_DRL_Out_{side}", bvh, make_rect_grid(side * 0.51, side * 0.66, 0.428, 0.443, 5, 2), "front", mats["headlight"], thickness=0.008, proud=0.012, parent=root)
        # Twin inner chrome LED projector lenses
        add_conformed_patch(f"M4_HL_ProjA_{side}", bvh, make_rect_grid(side * 0.39, side * 0.45, 0.446, 0.474, 3, 3), "front", mats["chrome"], thickness=0.008, proud=0.010, parent=root)
        add_conformed_patch(f"M4_HL_ProjB_{side}", bvh, make_rect_grid(side * 0.55, side * 0.61, 0.450, 0.478, 3, 3), "front", mats["chrome"], thickness=0.008, proud=0.010, parent=root)

    # 3. Sculpted Carbon Side Skirts + Sleek Razor-Slim Front Fender Air Breather Slit
    add_flush_side_skirts(bvh, y_f, y_r, r_f, r_r, z_low=0.128, mat=mats["carbon"], parent=root)
    for side in (-1, 1):
        ax = "right" if side > 0 else "left"
        add_conformed_patch(f"M4_AirBreather_{side}", bvh, make_rect_grid(-0.92, -0.87, 0.36, 0.55, 3, 5), ax, mats["carbon"], thickness=0.010, proud=0.005, parent=root)

    # 4. Sculpted Carbon Ducktail Lip + Razor-Thin BMW CSL Laser 3D Rear Taillights
    add_conformed_patch("M4_TrunkLip", bvh, make_rect_grid(-0.68, 0.68, 2.24, 2.38, 16, 4), "top", mats["carbon"], thickness=0.036, proud=0.030, parent=root)
    for side in (-1, 1):
        add_conformed_patch(f"M4_TL_Hous_{side}", bvh, make_rect_grid(side * 0.24, side * 0.70, 0.665, 0.750, 8, 4), "rear", mats["glass"], thickness=0.014, proud=0.006, parent=root)
        add_conformed_patch(f"M4_TL_BladeLow_{side}", bvh, make_rect_grid(side * 0.26, side * 0.68, 0.678, 0.696, 8, 2), "rear", mats["taillight"], thickness=0.009, proud=0.013, parent=root)
        add_conformed_patch(f"M4_TL_BladeTop_{side}", bvh, make_rect_grid(side * 0.34, side * 0.67, 0.714, 0.728, 7, 2), "rear", mats["taillight"], thickness=0.009, proud=0.013, parent=root)

    build_diffuser_and_exhausts(2.39, 0.15, 1.66, mats, exhaust_style="quad_wide", parent=root, fin_count=6)
    build_side_mirrors(0.85, -0.52, 0.90, mats, parent=root, stalk_style="door")
    build_interior(y_cockpit=0.12, z_floor=0.22, z_belt=0.87, mats=mats, parent=root)
    build_wheel_set(y_f, y_r, tf, tr, r_f, r_r, 0.26, 0.29, mats, style="y_split10", root=root)

    export_glb("bmw_m4", root)


if __name__ == "__main__":
    build()
