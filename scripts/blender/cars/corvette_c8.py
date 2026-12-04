"""
Bespoke 3D Builder: CHEVROLET CORVETTE C8 Z06
Verified 1:1 specs: L=4.688m, W=2.025m, H=1.235m, Wheelbase=2.722m
5+ Reference Signatures:
  1. Sharp pointed V-shaped fighter-jet nose with aggressive Z06 carbon dive-planes & wide splitter
  2. Crisp angular boomerang C8 LED headlights wrapping up the sharp creased front fenders
  3. HUGE contrasting carbon-fiber Wishbone / Boomerang side air scoops dominating the doors
  4. Twin sculptural rear deck nacelles framing the clear flat-plane-crank V8 window
  5. Iconic QUAD CENTER TRUMPET EXHAUSTS, dual twin-L Corvette taillights & Z07 high airfoil wing
"""
import bpy
from mathutils import Vector
from cars.common import (
    clear_scene, get_materials, link_obj, add_loft_shell, cut_wheel_arches,
    make_bvh, build_greenhouse, build_interior, build_engine_bay, build_side_mirrors,
    build_diffuser_and_exhausts, build_wheel_set, add_beam,
    add_conformed_patch, make_rect_grid,
    add_flush_side_skirts, add_curved_splitter, add_airfoil_wing, export_glb
)


def make_c8_section(y, hw_low, hw_mid, hw_top, z_low, z_mid, z_belt, z_ctr):
    return (y, [
        (0.0,           z_low),
        (hw_low,        z_low + 0.015),
        (hw_mid,        z_mid),
        (hw_top,        z_belt),
        (hw_top * 0.70, z_ctr + 0.012),
        (0.0,           z_ctr),
    ])


def build():
    clear_scene()
    mats = get_materials(paint_rgb=(0.94, 0.78, 0.06), accent_rgb=(0.06, 0.07, 0.09))  # Accelerate Yellow!
    root = bpy.data.objects.new("Root_Corvette_C8_Z06", None)
    link_obj(root)

    y_f, y_r = -1.36, 1.36
    r_f, r_r = 0.34, 0.36
    tf, tr = 0.88, 0.90

    # Long, wide, sharp-creased American mid-engine fighter-jet wedge (L=4.69m, W=2.025m!)
    sections = [
        make_c8_section(-2.34, 0.62, 0.74, 0.66, 0.12, 0.30, 0.44, 0.43),
        make_c8_section(-2.10, 0.86, 0.95, 0.88, 0.11, 0.39, 0.56, 0.53),
        make_c8_section(-1.70, 0.94, 1.00, 0.95, 0.11, 0.47, 0.71, 0.67),
        make_c8_section(-1.36, 0.96, 1.01, 0.96, 0.11, 0.51, 0.79, 0.75),
        make_c8_section(-0.76, 0.93, 0.98, 0.94, 0.11, 0.52, 0.81, 0.79),
        make_c8_section( 0.00, 0.93, 0.98, 0.94, 0.11, 0.53, 0.83, 0.82),
        make_c8_section( 0.72, 0.96, 1.01, 0.97, 0.12, 0.56, 0.86, 0.85),
        make_c8_section( 1.36, 0.98, 1.03, 0.99, 0.13, 0.59, 0.90, 0.88),
        make_c8_section( 1.92, 0.95, 1.00, 0.96, 0.15, 0.60, 0.90, 0.88),
        make_c8_section( 2.22, 0.88, 0.94, 0.89, 0.20, 0.59, 0.89, 0.87),
        make_c8_section( 2.34, 0.80, 0.86, 0.81, 0.24, 0.57, 0.88, 0.86),
    ]
    body = add_loft_shell("Body_Chassis", sections, mats["paint"], sharp_edges=True, parent=root)
    bvh = make_bvh(body)
    cut_wheel_arches(body, y_f, y_r, tf, tr, r_f, r_r, arch_margin=0.042, mats=mats, parent=root)

    # Sharp fighter-jet C8 cabin + rear flat-plane V8 hatch
    build_greenhouse(
        "C8_Cabin", z_belt=0.82, z_roof=1.24,
        y_ws_bot=-1.02, y_ws_top=-0.20, y_roof_end=0.50, y_rear_bot=1.88,
        w_base_f=0.76, w_base_r=0.76, w_roof_f=0.59, w_roof_r=0.57,
        mats=mats, parent=root, roof_mat_key="carbon", pillar_mat_key="paint",
        wraparound=False, rear_louvers=False, fastback_slope=True
    )

    # 1. Z06 Wide Carbon Splitter + Aggressive Flush Front Intakes
    add_curved_splitter("C8_Splitter", y_nose=-2.33, z_low=0.115, half_w_tip=0.82, half_w_back=0.95, depth=0.42, mat=mats["carbon"], parent=root)
    add_conformed_patch("C8_CenterMouth", bvh, make_rect_grid(-0.38, 0.38, 0.15, 0.33, 8, 4), "front", mats["grille"], thickness=0.022, proud=0.008, parent=root)
    for side in (-1, 1):
        add_conformed_patch(f"C8_SideMouth_{side}", bvh, make_rect_grid(side * 0.42, side * 0.67, 0.16, 0.36, 5, 4), "front", mats["grille"], thickness=0.022, proud=0.008, parent=root)

    # 2. Sharp Swept-Up Angular C8 Boomerang Headlights
    for side in (-1, 1):
        add_conformed_patch(f"C8_HL_Hous_{side}", bvh, make_rect_grid(side * 0.56, side * 0.84, -2.14, -1.66, 5, 7, skew_u=side * 0.12), "top", mats["grille"], thickness=0.020, proud=0.008, parent=root)
        add_conformed_patch(f"C8_HL_LED_{side}", bvh, make_rect_grid(side * 0.60, side * 0.80, -2.10, -1.72, 4, 7, skew_u=side * 0.11), "top", mats["headlight"], thickness=0.014, proud=0.014, parent=root)

    # 3. ICONIC C8 Z06 HUGE WISHBONE / BOOMERANG CARBON SIDE AIR INTAKES + Fused Skirts!
    add_flush_side_skirts(bvh, y_f, y_r, r_f, r_r, z_low=0.11, mat=mats["carbon"], parent=root, winglet=True)
    for side in (-1, 1):
        ax = "right" if side > 0 else "left"
        # Giant dark recessed Z06 intake opening
        add_conformed_patch(f"C8_WishboneHole_{side}", bvh, make_rect_grid(0.28, 0.90, 0.28, 0.72, 7, 6, skew_u=-0.06), ax, mats["grille"], thickness=0.024, proud=0.009, parent=root)
        # Signature Y-shaped/Wishbone carbon trim framing the leading edge of the intake!
        add_conformed_patch(f"C8_WishboneTrim_{side}", bvh, make_rect_grid(0.16, 0.34, 0.28, 0.74, 4, 6, skew_u=-0.08), ax, mats["carbon"], thickness=0.026, proud=0.018, parent=root)
        # Twin rear flying nacelles framing engine window
        add_beam(f"C8_Nacelle_{side}", Vector((side * 0.68, 0.54, 1.18)), Vector((side * 0.82, 1.84, 0.90)), 0.085, 0.075, mats["paint"], parent=root)

    # 4. Rear Fascia: Iconic Dual Twin-L Corvette Taillights + Z07 High Airfoil Wing + QUAD CENTER EXHAUSTS!
    for side in (-1, 1):
        add_conformed_patch(f"C8_TL_Hous_{side}", bvh, make_rect_grid(side * 0.34, side * 0.80, 0.64, 0.76, 8, 4), "rear", mats["grille"], thickness=0.020, proud=0.010, parent=root)
        # Twin distinct Corvette red checkmark bars per side!
        add_conformed_patch(f"C8_TL_In_{side}", bvh, make_rect_grid(side * 0.38, side * 0.56, 0.67, 0.73, 4, 3), "rear", mats["taillight"], thickness=0.014, proud=0.016, parent=root)
        add_conformed_patch(f"C8_TL_Out_{side}", bvh, make_rect_grid(side * 0.60, side * 0.78, 0.67, 0.73, 4, 3), "rear", mats["taillight"], thickness=0.014, proud=0.016, parent=root)

    add_airfoil_wing(
        "C8_Z07Wing", y_pos=2.24, z_pos=1.14, span=1.68, chord=0.28,
        mat_blade=mats["carbon"], mat_end=mats["carbon"],
        pylon_xs=(-0.32, 0.32), y_deck=2.12, z_deck=0.86,
        parent=root, swan_neck=False, sweep=0.03, endplate_h=0.16
    )

    build_diffuser_and_exhausts(2.33, 0.14, 1.82, mats, exhaust_style="quad_center", parent=root, fin_count=6)
    build_side_mirrors(0.88, -0.60, 0.85, mats, parent=root, stalk_style="door")
    build_interior(y_cockpit=-0.04, z_floor=0.20, z_belt=0.81, mats=mats, parent=root)
    build_engine_bay(y_engine=1.24, z_base=0.66, mats=mats, v_type="v8", parent=root)
    build_wheel_set(y_f, y_r, tf, tr, r_f, r_r, 0.27, 0.34, mats, style="split5", root=root)

    export_glb("corvette_c8", root)


if __name__ == "__main__":
    build()
