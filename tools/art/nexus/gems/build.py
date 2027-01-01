"""Carves and bakes the gems of Nexus to build/art/nexus-gems: `mise run art:nexus-gems`.
For some of them only, the others stay as they were: blender ... --python tools/art/nexus/gems/build.py -- 5-5 6-3"""
import gzip, importlib, json, os, pickle, sys, time, zlib
from concurrent.futures import ProcessPoolExecutor
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import kit
OUT = os.path.join(HERE, '../../../../build/art/nexus-gems'); PARTS = os.path.join(OUT, 'parts'); os.makedirs(PARTS, exist_ok=True)
TYPES = [importlib.import_module(name) for name in ('amethyst', 'aquamarine', 'diamond', 'emerald', 'opal', 'ruby', 'sapphire', 'topaz') if os.path.exists(os.path.join(HERE, name + '.py'))]
MODELS = {name: make for one in TYPES for name, make in one.MODELS.items()}

def one(name):
    t = time.time(); said = []
    for end, coarse in (('', False), ('~', True)):
        gem = kit.Gem(zlib.crc32(name.encode()), coarse); MODELS[name](gem); rays = 20 if coarse else 56; lean = gem.form['lean']; m = kit.bake(gem, lean, rays); made = {name + end: m}
        if not coarse: m['said'].update(form=gem.form, glints=m['glints'])
        for i, (own, moves) in enumerate(gem.parts): made[f'{name}+{i}{end}'] = p = kit.bake(own, lean, rays); p['said'].update({} if coarse else dict(part=moves))
        with open(os.path.join(PARTS, name + end + '.pickle'), 'wb') as f: pickle.dump(made, f)
        lo, hi = m['V'].min(0), m['V'].max(0); said.append(f"{len(m['T'])} triangles, {len(m['V'])} corners")
    return f"{name}: {' / '.join(said)}, {lo.round(2)} to {hi.round(2)}, {time.time() - t:.1f} s"

wanted = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
names = [n for n in MODELS if not wanted or n in wanted]
with ProcessPoolExecutor(6) as pool:
    for line in pool.map(one, names): print(line, flush=True)
models = {}
for name in MODELS:
    for end in ('', '~'):
        file = os.path.join(PARTS, name + end + '.pickle')
        if os.path.exists(file):
            with open(file, 'rb') as f: models.update(pickle.load(f))
info, blob = kit.pack(models)
with open(os.path.join(OUT, 'gems.pack'), 'wb') as f: f.write(gzip.compress(blob, 9, mtime=0))
with open(os.path.join(OUT, 'gems.json'), 'w') as f: json.dump(info, f)
print(f"{len(models)} models, {os.path.getsize(os.path.join(OUT, 'gems.pack')) / 1e6:.2f} MB")
