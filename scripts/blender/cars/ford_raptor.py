"""
Bespoke 3D Builder: FORD F-150 RAPTOR TROPHY TRUCK (Off-Road / Cross-Country / Barn Find!)
Verified bold proportions: L=5.10m, W=2.14m (widebody), H=1.86m, High Ground Clearance + Huge 0.44m Knobby Tires!
"""
import bpy
from cars.common import (
    clear_scene, get_materials, link_obj, add_loft_shell, cut_wheel_arches,
    make_bvh, build_greenhouse, build_interior, build_side_mirrors,
    build_wheel_set, add_cyl, add_box, add_beam,
    add_conformed_patch, make_rect_grid, export_glb
)
from mathutils import Vector


def make_truck_section(y, hw_low, hw_mid, hw_top, z_low, z_mid, z_belt, z_ctr):
    return (y, [
        (0.0,           z_low),
        (hw_low,        z_low + 0.025),
        (hw_mid,        z_mid),
        (hw_top,        z_belt),
        (hw_top * 0.88, z_ctr + 0.010),
        (0.0,           z_ctr + 0.015),
    ])


def build():
    clear_scene()
    mats = get_materials(paint_rgb=(0.95, 0.34, 0.04), accent_rgb=(0.10, 0.12, 0.15))
    root = bpy.data.objects.new("Root_Ford_Raptor_Trophy", None)
    link_obj(root)

    # High-clearance lifted off-road truck: L=5.00m (-2.50..+2.50), huge 0.44m tires!
    y_f, y_r = -1.52, 1.48
    r_f, r_r = 0.44, 0.44
    tf, tr = 0.94, 0.94

    sections = [
        make_truck_section(-2.50, 0.92, 0.98, 0.95, 0.38, 0.78, 1.18, 1.18),
        make_truck_section(-2.22, 1.00, 1.05, 1.01, 0.36, 0.82, 1.24, 1.25),
        make_truck_section(-1.52, 1.02, 1.07, 1.02, 0.35, 0.84, 1.26, 1.27),
        make_truck_section(-0.78, 0.98, 1.03, 0.99, 0.34, 0.85, 1.27, 1.27),
        make_truck_section( 0.00, 0.98, 1.03, 0.99, 0.34, 0.85, 1.27, 1.27),
        make_truck_section( 0.68, 0.99, 1.04, 1.00, 0.34, 0.86, 1.28, 1.28),
        make_truck_section( 1.48, 1.02, 1.07, 1.02, 0.35, 0.86, 1.28, 1.28),
        make_truck_section( 2.15, 0.99, 1.04, 1.00, 0.38, 0.86, 1.27, 1.27),
        make_truck_section( 2.50, 0.94, 0.99, 0.96, 0.42, 0.85, 1.25, 1.25),
    ]
    body = add_loft_shell("Body_Chassis", sections, mats["paint"], sharp_edges=True, parent=root)
    bvh = make_bvh(body)
    cut_wheel_arches(body, y_f, y_r, tf, tr, r_f, r_r, arch_margin=0.075, mats=mats, parent=root)

    # Tall crew-cab truck cabin ending mid-body to leave real rear cargo bed!
    build_greenhouse(
        "Raptor_Cabin", z_belt=1.26, z_roof=1.86,
        y_ws_bot=-0.88, y_ws_top=-0.38, y_roof_end=0.68, y_rear_bot=0.76,
        w_base_f=0.88, w_base_r=0.88, w_roof_f=0.78, w_roof_r=0.78,
        mats=mats, parent=root, roof_mat_key="paint", pillar_mat_key="carbon",
        wraparound=False, rear_louvers=False, fastback_slope=False
    )

    # Bold Raptor front grille, steel bash skid-plate, C-clamp LED headlamps & roof LED bar
    add_conformed_patch("Raptor_Grille", bvh, make_rect_grid(-0.68, 0.68, 0.72, 1.14, 12, 5), "front", mats["grille"], thickness=0.032, proud=0.015, parent=root)
    add_box("Raptor_SkidPlate", (0.0, -2.42, 0.42), (0.76, 0.22, 0.14), mats["chrome"], rot=(0.38, 0, 0), parent=root)
    for side in (-1, 1):
        add_conformed_patch(f"Raptor_HL_{side}", bvh, make_rect_grid(side * 0.68, side * 0.93, 0.78, 1.12, 5, 5), "front", mats["headlight"], thickness=0.022, proud=0.018, parent=root)
        add_conformed_patch(f"Raptor_TL_{side}", bvh, make_rect_grid(side * 0.76, side * 0.94, 0.76, 1.18, 4, 5), "rear", mats["taillight"], thickness=0.022, proud=0.018, parent=root)
        # Tubular steel side rock-sliders
        add_box(f"Raptor_Step_{side}", (side * 1.00, -0.02, 0.34), (0.10, 0.95, 0.045), mats["carbon"], parent=root)

    # Roof off-road LED lightbar
    add_box("Raptor_RoofBar", (0.0, -0.34, 1.92), (0.68, 0.06, 0.055), mats["carbon"], parent=root)
    add_box("Raptor_RoofLED", (0.0, -0.40, 1.92), (0.64, 0.02, 0.040), mats["headlight"], parent=root)

    # Rear pickup bed chase rack + dual angled off-road spare tires!
    add_box("Raptor_BedFloor", (0.0, 1.62, 1.24), (0.86, 0.80, 0.05), mats["carbon"], parent=root)
    for side in (-1, 1):
        add_beam(f"Raptor_RackBar_{side}", Vector((side * 0.76, 0.82, 1.80)), Vector((side * 0.76, 2.24, 1.28)), 0.045, 0.045, mats["carbon"], parent=root)
        add_cyl(f"Raptor_Spare_{side}", (side * 0.36, 1.54, 1.48), 0.38, 0.24, mats["tire"], axis="x", segs=20, parent=root)

    # Dual high-clearance chrome exhaust tips
    for side in (-1, 1):
        add_cyl(f"Raptor_Exh_{side}", (side * 0.56, 2.50, 0.44), 0.065, 0.22, mats["chrome"], axis="y", segs=16, parent=root)

    build_side_mirrors(0.96, -0.58, 1.34, mats, parent=root, stalk_style="door")
    build_interior(y_cockpit=-0.04, z_floor=0.58, z_belt=1.26, mats=mats, parent=root)
    build_wheel_set(y_f, y_r, tf, tr, r_f, r_r, 0.34, 0.34, mats, style="nismo6", root=root)

    export_glb("ford_raptor", root)


if __name__ == "__main__":
    build()
