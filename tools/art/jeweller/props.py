"""Turns three tools from Poly Haven (CC0) into small GLBs that lie flat, with textures of 512 pixels.
blender --background --factory-startup --python-exit-code 1 --python tools/art/jeweller/props.py -- <folder with the downloaded glTFs>"""
import os
import sys

import bpy

SOURCE = sys.argv[sys.argv.index('--') + 1]
OUT = os.path.join(os.path.dirname(__file__), 'sources')
for name in ('magnifying_glass_01', 'pliers', 'flathead_screwdriver'):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f'{SOURCE}/{name}/{name}.gltf')
    for image in bpy.data.images:
        if image.size[0] > 512:
            image.scale(512, 512)
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/{name}.glb', export_format='GLB', export_image_format='WEBP', export_image_quality=80, export_apply=True)
    print(name, os.path.getsize(f'{OUT}/{name}.glb') // 1024, 'kB')
