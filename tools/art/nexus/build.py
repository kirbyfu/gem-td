"""Sculpts and bakes the models of the look Nexus to build/art/nexus/parts: `mise run art:nexus`, which then runs pack.py.
For some of them only: blender ... --python tools/art/nexus/build.py -- walker rock0"""
import importlib, os, sys, time
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
wanted = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
for module in ('cradles', 'world', 'creatures'):
    for name, make in importlib.import_module(module).MODELS.items():
        if wanted and name not in wanted: continue
        t = time.time(); make(); print(f'{name} {time.time() - t:.1f} s', flush=True)
