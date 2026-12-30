"""Builds every model of the game in one run: build/art/{gems,specials,slates,creatures,props}.glb.

    mise run art:build
"""

import sys
import time
from pathlib import Path

import bpy

sys.dont_write_bytecode = True  # Blender ignores PYTHONDONTWRITEBYTECODE
sys.path.insert(0, str(Path(__file__).resolve().parent))
import common  # noqa: E402
import creatures  # noqa: E402
import gems  # noqa: E402
import props  # noqa: E402
import slates  # noqa: E402
import specials  # noqa: E402

DEFAULT = {gems: gems.MAX_TRIANGLES, specials: specials.MAX_TRIANGLES, slates: slates.MAX_TRIANGLES, creatures: 800, props: 500}

only = common.script_args()
for family, budget in DEFAULT.items():
    if only and family.__name__ not in only:
        continue
    start = time.perf_counter()
    common.reset_scene()
    models = family.models()
    budgets = family.MAX_TRIANGLES if isinstance(family.MAX_TRIANGLES, dict) else {}
    paint = common.material("paint", (0.8, 0.8, 0.8))
    over = []
    for model in models:
        # The board hides the ground side of what lies on it, but gems float free.
        obj = model.build(ground=family not in (gems, specials), occlusion=0.55 if family is gems else 0.9)
        obj.data.materials.append(paint)
        triangles = sum(len(face) - 2 for face in model.faces)
        if triangles > budgets.get(model.name, budget):
            over.append(f"{model.name} has {triangles} triangles, its budget is {budgets.get(model.name, budget)}")
    if over:
        raise RuntimeError("; ".join(over))
    common.export_glb(family.__name__)
    print(f"{family.__name__}: {len(models)} models in {time.perf_counter() - start:.1f} s")
bpy.ops.wm.quit_blender()
