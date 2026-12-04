"""
Bespoke 3D Builder: McLAREN 720S
Verified 1:1 specs: L=4.543m, W=1.930m, H=1.196m (ultra-low teardrop hyper-aero!), Wheelbase=2.670m
5+ Reference Signatures:
  1. ICONIC DARK RECESSED "EYE-SOCKET" HEADLIGHT AIR INTAKES with floating horizontal LED blade inside!
  2. Ultra-clean liquid-smooth shrink-wrapped teardrop canopy with wraparound panoramic glass (wraparound=True)
  3. Signature double-skin undercut door aero channels (NO protruding external side scoop!)
  4. High-mounted dual central titanium exhausts exiting right through the open rear mesh deck
  5. Ultra-thin curved McLaren LED ribbon taillights + wide flush active full-width rear airbrake
"""
import bpy
from cars.common import (
    clear_scene, get_materials, link_obj, add_loft_shell, cut_wheel_arches,
    make_bvh, build_greenhouse, build_interior, build_engine_bay, build_side_mirrors,
    build_diffuser_and_exhausts, build_wheel_set,
    add_conformed_patch, make_rect_grid, make_oval_grid,
    add_flush_side_skirts, add_curved_splitter, add_airfoil_wing, export_glb
)


def make_aero_section(y, hw_low, hw_mid, hw_top, z_low, z_mid, z_belt, z_ctr):
    return (y, [
        (0.0,           z_low),
        (hw_low,        z_low + 0.018),
        (hw_mid,        z_mid),
        (hw_top,        z_belt),
        (hw_top * 0.62, z_ctr + 0.018),
        (0.0,           z_ctr),
    ])


def build():
    clear_scene()
    mats = get_materials(paint_rgb=(0.98, 0.42, 0.04), accent_rgb=(0.06, 0.07, 0.09))  # Papaya Spark!
    root = bpy.data.objects.new("Root_McLaren_720S", None)
    link_obj(root)

    y_f, y_r = -1.34, 1.33
    r_f, r_r = 0.34, 0.355
    tf, tr = 0.85, 0.87

    # Sculpted liquid-aero McLaren 720S: narrow pinched wasp-waist doors, wide sculpted rear haunches!
    sections = [
        make_aero_section(-2.27, 0.62, 0.74, 0.64, 0.12, 0.30, 0.44, 0.43),
        make_aero_section(-2.06, 0.84, 0.93, 0.86, 0.11, 0.39, 0.56, 0.51),
        make_aero_section(-1.68, 0.91, 0.97, 0.92, 0.11, 0.47, 0.71, 0.63),
        make_aero_section(-1.34, 0.93, 0.98, 0.94, 0.11, 0.51, 0.79, 0.72),
        make_aero_section(-0.74, 0.87, 0.92, 0.88, 0.11, 0.50, 0.79, 0.77),
        make_aero_section( 0.00, 0.85, 0.90, 0.87, 0.11, 0.51, 0.80, 0.79),  # Dramatic pinched wasp waist!
        make_aero_section( 0.70, 0.92, 0.97, 0.93, 0.12, 0.54, 0.84, 0.82),
        make_aero_section( 1.33, 0.95, 1.00, 0.95, 0.13, 0.57, 0.88, 0.84),
        make_aero_section( 1.88, 0.92, 0.97, 0.93, 0.15, 0.58, 0.89, 0.84),
        make_aero_section( 2.16, 0.84, 0.90, 0.85, 0.20, 0.57, 0.88, 0.83),
        make_aero_section( 2.27, 0.74, 0.80, 0.75, 0.24, 0.55, 0.86, 0.81),
    ]
    body = add_loft_shell("Body_Chassis", sections, mats["paint"], sharp_edges=False, parent=root)
    bvh = make_bvh(body)
    cut_wheel_arches(body, y_f, y_r, tf, tr, r_f, r_r, arch_margin=0.042, mats=mats, parent=root)

    # Signature 720S Teardrop Fighter-Jet Wraparound Glass Canopy (wraparound=True, slim carbon A-pillars!)
    build_greenhouse(
        "M720_Cabin", z_belt=0.79, z_roof=1.19,
        y_ws_bot=-1.04, y_ws_top=-0.20, y_roof_end=0.50, y_rear_bot=1.74,
        w_base_f=0.73, w_base_r=0.70, w_roof_f=0.55, w_roof_r=0.50,
        mats=mats, parent=root, roof_mat_key="glass", pillar_mat_key="carbon",
        wraparound=True, rear_louvers=False, fastback_slope=True
    )

    # 1. ICONIC McLAREN 720S "EYE-SOCKET" HEADLIGHT CAVITIES + FLOATING HORIZONTAL LED BLADE!
    add_curved_splitter("M720_Splitter", y_nose=-2.26, z_low=0.115, half_w_tip=0.78, half_w_back=0.90, depth=0.40, mat=mats["carbon"], parent=root)
    add_conformed_patch("M720_LowerMouth", bvh, make_rect_grid(-0.62, 0.62, 0.14, 0.28, 10, 4), "front", mats["grille"], thickness=0.022, proud=0.008, parent=root)
    for side in (-1, 1):
        # Deep dark sculptural teardrop "eye-socket" combining headlight + radiator air intake!
        add_conformed_patch(
            f"M720_EyeSocket_{side}", bvh,
            make_oval_grid(side * 0.64, -1.94, 0.18, 0.24, tilt=side * 0.28),
            "top", mats["grille"], thickness=0.024, proud=0.008, parent=root
        )
        # Signature floating slim horizontal LED DRL blade bisecting the dark eye socket!
        add_conformed_patch(
            f"M720_EyeBlade_{side}", bvh,
            make_rect_grid(side * 0.50, side * 0.78, -1.98, -1.93, 6, 3, skew_u=side * 0.05),
            "top", mats["headlight"], thickness=0.014, proud=0.015, parent=root
        )

    # 2. Clean Double-Skin Undercut Door Aero Channel (dark recessed aero duct behind front wheel!) + Fused Skirts
    add_flush_side_skirts(bvh, y_f, y_r, r_f, r_r, z_low=0.11, mat=mats["carbon"], parent=root)
    for side in (-1, 1):
        ax = "right" if side > 0 else "left"
        add_conformed_patch(f"M720_DoorAeroChannel_{side}", bvh, make_rect_grid(-0.68, 0.62, 0.28, 0.56, 8, 5, skew_u=-0.04), ax, mats["carbon"], thickness=0.018, proud=0.007, parent=root)

    # 3. Open Mesh Rear Deck + Ultra-Thin Curved McLaren Ribbon Taillights + Full-Width Active Airbrake!
    add_conformed_patch("M720_RearMesh", bvh, make_rect_grid(-0.74, 0.74, 0.38, 0.76, 14, 6), "rear", mats["grille"], thickness=0.024, proud=0.008, parent=root)
    for side in (-1, 1):
        add_conformed_patch(f"M720_TL_Ribbon_{side}", bvh, make_rect_grid(side * 0.36, side * 0.76, 0.68, 0.72, 8, 3), "rear", mats["taillight"], thickness=0.014, proud=0.016, parent=root)

    # Wide active rear airbrake slightly deployed!
    add_airfoil_wing(
        "M720_Airbrake", y_pos=2.14, z_pos=0.95, span=1.50, chord=0.28,
        mat_blade=mats["paint"], mat_end=mats["carbon"],
        pylon_xs=(-0.40, 0.40), y_deck=2.04, z_deck=0.84,
        parent=root, swan_neck=False, sweep=0.02, endplate_h=0.06
    )

    build_diffuser_and_exhausts(2.26, 0.14, 1.74, mats, exhaust_style="dual_high_center", parent=root, fin_count=6)
    build_side_mirrors(0.82, -0.62, 0.82, mats, parent=root, stalk_style="door")
    build_interior(y_cockpit=-0.06, z_floor=0.19, z_belt=0.78, mats=mats, parent=root)
    build_engine_bay(y_engine=1.24, z_base=0.64, mats=mats, v_type="v8", parent=root)
    build_wheel_set(y_f, y_r, tf, tr, r_f, r_r, 0.25, 0.31, mats, style="split5", root=root)

    export_glb("mclaren_720s", root)


if __name__ == "__main__":
    build()
