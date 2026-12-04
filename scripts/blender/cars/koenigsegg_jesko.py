"""
Bespoke 3D Builder: KOENIGSEGG JESKO ATTACK
Verified 1:1 specs: L=4.610m, W=2.030m, H=1.210m, Wheelbase=2.700m
5+ Reference Signatures:
  1. Massive extended Jesko Attack carbon front splitter with tall vertical endplates & active canards
  2. Signature wrap-around FIGHTER-JET PANORAMIC VISOR WINDSHIELD (wraparound=True!) + single central upright wiper
  3. Deep scalloped curved boomerang side air-intake ducts + lime-green Koenigsegg aero accents
  4. UNMISTAKABLE TOP-MOUNTED DOUBLE-PYLON SWAN-NECK BOOMERANG REAR WING (pylons sweeping cleanly off the roof!)
  5. Sculpted vertical tri-blade Koenigsegg taillights + massive central circular afterburner exhaust
"""
import bpy
from mathutils import Vector
from cars.common import (
    clear_scene, get_materials, link_obj, add_loft_shell, cut_wheel_arches,
    make_bvh, build_greenhouse, build_interior, build_engine_bay, build_side_mirrors,
    build_diffuser_and_exhausts, build_wheel_set, add_box, add_beam, add_extruded_poly,
    add_conformed_patch, make_rect_grid,
    add_flush_side_skirts, add_curved_splitter, add_airfoil_wing, export_glb
)


def make_jesko_section(y, hw_low, hw_mid, hw_top, z_low, z_mid, z_belt, z_ctr):
    return (y, [
        (0.0,           z_low),
        (hw_low,        z_low + 0.016),
        (hw_mid,        z_mid),
        (hw_top,        z_belt),
        (hw_top * 0.62, z_ctr + 0.020),
        (0.0,           z_ctr),
    ])


def build():
    clear_scene()
    mats = get_materials(paint_rgb=(0.94, 0.95, 0.97), accent_rgb=(0.48, 0.94, 0.14))  # Pearl White + Jesko Acid Lime!
    root = bpy.data.objects.new("Root_Koenigsegg_Jesko", None)
    link_obj(root)

    y_f, y_r = -1.35, 1.35
    r_f, r_r = 0.345, 0.365
    tf, tr = 0.89, 0.91

    sections = [
        make_jesko_section(-2.31, 0.62, 0.74, 0.66, 0.11, 0.30, 0.44, 0.43),
        make_jesko_section(-2.08, 0.86, 0.96, 0.89, 0.11, 0.39, 0.56, 0.52),
        make_jesko_section(-1.70, 0.94, 1.01, 0.96, 0.11, 0.48, 0.72, 0.64),
        make_jesko_section(-1.35, 0.96, 1.02, 0.97, 0.11, 0.52, 0.80, 0.74),
        make_jesko_section(-0.74, 0.91, 0.97, 0.92, 0.11, 0.51, 0.80, 0.78),
        make_jesko_section( 0.00, 0.90, 0.96, 0.92, 0.11, 0.52, 0.82, 0.80),
        make_jesko_section( 0.72, 0.95, 1.01, 0.96, 0.12, 0.55, 0.85, 0.83),
        make_jesko_section( 1.35, 0.97, 1.03, 0.98, 0.13, 0.58, 0.89, 0.86),
        make_jesko_section( 1.90, 0.94, 1.00, 0.95, 0.15, 0.59, 0.89, 0.85),
        make_jesko_section( 2.18, 0.86, 0.93, 0.88, 0.20, 0.58, 0.88, 0.84),
        make_jesko_section( 2.30, 0.78, 0.84, 0.79, 0.24, 0.56, 0.86, 0.82),
    ]
    body = add_loft_shell("Body_Chassis", sections, mats["paint"], sharp_edges=False, parent=root)
    bvh = make_bvh(body)
    cut_wheel_arches(body, y_f, y_r, tf, tr, r_f, r_r, arch_margin=0.042, mats=mats, parent=root, trim_mat_key="carbon")

    # SIGNATURE KOENIGSEGG WRAP-AROUND FIGHTER-JET PANORAMIC VISOR CANOPY!
    build_greenhouse(
        "Jesko_Cabin", z_belt=0.80, z_roof=1.21,
        y_ws_bot=-1.04, y_ws_top=-0.20, y_roof_end=0.50, y_rear_bot=1.84,
        w_base_f=0.75, w_base_r=0.72, w_roof_f=0.56, w_roof_r=0.52,
        mats=mats, parent=root, roof_mat_key="carbon", pillar_mat_key="carbon",
        wraparound=True, rear_louvers=False, fastback_slope=True
    )
    # Signature Koenigsegg single central upright racing windshield wiper!
    add_beam("Jesko_CenterWiper", Vector((0.0, -1.03, 0.80)), Vector((0.0, -0.36, 1.15)), 0.018, 0.016, mats["carbon"], parent=root)

    # 1. MASSIVE JESKO ATTACK EXTENDED FRONT SPLITTER + Tall Vertical Aero Endplates + Hood Vent!
    add_curved_splitter("Jesko_AttackSplitter", y_nose=-2.36, z_low=0.11, half_w_tip=0.88, half_w_back=0.98, depth=0.52, mat=mats["carbon"], parent=root, thickness=0.032)
    add_curved_splitter("Jesko_LimeLip", y_nose=-2.37, z_low=0.10, half_w_tip=0.86, half_w_back=0.90, depth=0.10, mat=mats["accent"], parent=root, thickness=0.014)
    add_conformed_patch("Jesko_FrontMouth", bvh, make_rect_grid(-0.74, 0.74, 0.14, 0.34, 12, 4), "front", mats["grille"], thickness=0.024, proud=0.008, parent=root)
    add_conformed_patch("Jesko_HoodVent", bvh, make_rect_grid(-0.26, 0.26, -1.94, -1.56, 6, 5), "top", mats["grille"], thickness=0.018, proud=0.006, parent=root)
    for side in (-1, 1):
        # Tall Jesko Attack carbon splitter endplates!
        ep_pts = [(-2.36, 0.10), (-1.94, 0.10), (-1.98, 0.36), (-2.30, 0.26)]
        add_extruded_poly(f"Jesko_SplitEnd_{side}", ep_pts, 0.022, mats["carbon"], plane="yz", offset=side * 0.94, bevel=0.004, parent=root)

    # 2. Sleek Swept Koenigsegg Twin-Blade LED Headlights (flush on front fenders!)
    for side in (-1, 1):
        add_conformed_patch(f"Jesko_HL_Hous_{side}", bvh, make_rect_grid(side * 0.56, side * 0.84, -2.06, -1.68, 5, 6, skew_u=side * 0.08), "top", mats["grille"], thickness=0.020, proud=0.008, parent=root)
        add_conformed_patch(f"Jesko_HL_LED_{side}", bvh, make_rect_grid(side * 0.59, side * 0.81, -2.03, -1.74, 4, 6, skew_u=side * 0.07), "top", mats["headlight"], thickness=0.014, proud=0.014, parent=root)

    # 3. Sculpted Curved Koenigsegg Side Intake Ducts + Lime Accent Stripe + Fused Skirts
    add_flush_side_skirts(bvh, y_f, y_r, r_f, r_r, z_low=0.11, mat=mats["carbon"], parent=root, winglet=True)
    for side in (-1, 1):
        ax = "right" if side > 0 else "left"
        add_conformed_patch(f"Jesko_SideIntake_{side}", bvh, make_rect_grid(0.32, 0.88, 0.28, 0.72, 7, 6, skew_u=-0.05), ax, mats["grille"], thickness=0.024, proud=0.010, parent=root)
        add_conformed_patch(f"Jesko_SideAccent_{side}", bvh, make_rect_grid(0.34, 0.86, 0.48, 0.52, 6, 2), ax, mats["accent"], thickness=0.014, proud=0.016, parent=root)

    # 4. UNMISTAKABLE JESKO TOP-MOUNTED DOUBLE-PYLON BOOMERANG REAR WING (pylons sweeping from ROOF!)
    # Cambered swept boomerang wing sitting high over the rear deck!
    add_airfoil_wing(
        "Jesko_BoomerangWing", y_pos=2.04, z_pos=1.22, span=1.84, chord=0.32,
        mat_blade=mats["carbon"], mat_end=mats["carbon"],
        pylon_xs=(), y_deck=1.90, z_deck=0.86,
        parent=root, swan_neck=False, sweep=0.22, dihedral=-0.04, endplate_h=0.24
    )
    # Iconic Jesko top-mounted twin roof-to-wing spine pylons!
    for side in (-1, 1):
        add_beam(f"Jesko_RoofPylonA_{side}", Vector((side * 0.13, 0.42, 1.19)), Vector((side * 0.15, 1.62, 1.32)), 0.030, 0.095, mats["carbon"], parent=root)
        add_beam(f"Jesko_RoofPylonB_{side}", Vector((side * 0.15, 1.60, 1.32)), Vector((side * 0.16, 2.02, 1.24)), 0.030, 0.085, mats["carbon"], parent=root)

    # 5. Rear Fascia: Open Honeycomb Deck + Vertical Tri-Blade Koenigsegg Taillights + Giant Center Afterburner Exhaust!
    add_conformed_patch("Jesko_RearMesh", bvh, make_rect_grid(-0.78, 0.78, 0.36, 0.76, 14, 6), "rear", mats["grille"], thickness=0.024, proud=0.008, parent=root)
    for side in (-1, 1):
        for b in range(3):
            bx = side * (0.48 + b * 0.095)
            add_conformed_patch(f"Jesko_TriBlade_{side}_{b}", bvh, make_rect_grid(bx - 0.024, bx + 0.024, 0.56, 0.74, 3, 5), "rear", mats["taillight"], thickness=0.016, proud=0.018, parent=root)

    build_diffuser_and_exhausts(2.29, 0.14, 1.84, mats, exhaust_style="single_center_big", parent=root, fin_count=6)
    build_side_mirrors(0.86, -0.58, 0.84, mats, parent=root, stalk_style="a_pillar")
    build_interior(y_cockpit=-0.06, z_floor=0.20, z_belt=0.80, mats=mats, parent=root)
    build_engine_bay(y_engine=1.24, z_base=0.65, mats=mats, v_type="v8", parent=root)
    build_wheel_set(y_f, y_r, tf, tr, r_f, r_r, 0.27, 0.35, mats, style="turbine10", root=root)

    export_glb("koenigsegg_jesko", root)


if __name__ == "__main__":
    build()
