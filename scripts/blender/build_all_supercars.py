"""
Master orchestrator that executes all 12 individual bespoke supercar Blender builders
and optionally renders studio turntable contact sheets so we can visually inspect every car!
"""
import os
import sys
import math
import bpy
from mathutils import Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from cars import (
    audi_r8,
    porsche_911_gt3,
    ferrari_488,
    lambo_huracan,
    nissan_gtr,
    bmw_m4,
    mclaren_720s,
    amg_gt,
    corvette_c8,
    mustang_gt500,
    bugatti_chiron,
    koenigsegg_jesko,
    mazda_rx7,
    subaru_wrx,
    ferrari_f40,
    skyline_r34,
    ford_raptor,
)

BUILDERS = [
    ("audi_r8", audi_r8.build),
    ("porsche_911_gt3", porsche_911_gt3.build),
    ("ferrari_488", ferrari_488.build),
    ("lambo_huracan", lambo_huracan.build),
    ("nissan_gtr", nissan_gtr.build),
    ("bmw_m4", bmw_m4.build),
    ("mclaren_720s", mclaren_720s.build),
    ("amg_gt", amg_gt.build),
    ("corvette_c8", corvette_c8.build),
    ("mustang_gt500", mustang_gt500.build),
    ("bugatti_chiron", bugatti_chiron.build),
    ("koenigsegg_jesko", koenigsegg_jesko.build),
    ("mazda_rx7", mazda_rx7.build),
    ("subaru_wrx", subaru_wrx.build),
    ("ferrari_f40", ferrari_f40.build),
    ("skyline_r34", skyline_r34.build),
    ("ford_raptor", ford_raptor.build),
]


def render_preview(car_id, out_png, cam_pos=(4.1, -5.2, 1.50), target=(0.0, 0.0, 0.56)):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.studio_light = "studio.sl"
    scene.display.shading.color_type = "MATERIAL"
    scene.display.shading.show_cavity = True
    scene.display.shading.cavity_type = "BOTH"
    scene.display.shading.show_specular_highlight = True
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 576
    scene.render.film_transparent = False
    if scene.world is None:
        scene.world = bpy.data.worlds.new("StudioWorld")
    scene.world.color = (0.12, 0.14, 0.19)

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 50.0
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_obj.location = Vector(cam_pos)
    direction = Vector(target) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj
    scene.render.filepath = out_png
    bpy.ops.render.render(write_still=True)


def main():
    render_ids = set(os.environ.get("RENDER_PREVIEWS", "").split(",")) if os.environ.get("RENDER_PREVIEWS") else set()
    only_ids = set(os.environ.get("ONLY_CARS", "").split(",")) if os.environ.get("ONLY_CARS") else set()

    for car_id, fn in BUILDERS:
        if only_ids and car_id not in only_ids:
            continue
        fn()
        if car_id in render_ids or "ALL" in render_ids:
            render_preview(car_id, f"/tmp/bespoke_{car_id}_front.png", cam_pos=(4.0, -5.1, 1.48))
            render_preview(car_id, f"/tmp/bespoke_{car_id}_rear.png", cam_pos=(4.0, 5.1, 1.48))


if __name__ == "__main__":
    main()
