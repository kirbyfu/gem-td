# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.4.1", "scipy==1.17.0", "pillow==12.1.0"]
# ///
"""Second half of `mise run art:nexus`: finishes the maps that build.py baked, lays them into atlases, and paints the floor.
For some of it only: uv run --locked --script tools/art/nexus/pack.py creatures floor"""
import json, os, random, sys
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '../../../build/art/nexus')
PARTS = os.path.join(OUT, 'parts')
SOURCES = os.path.join(HERE, 'sources')
# What each group has, and with how much of the size that it was baked in.
GROUPS = {
    'cradles': {**{n: 0.5 for n in ('base0', 'base1', 'base2', 'base3', 'base4', 'base5', 'baseS', 'baseG', 'arcA', 'arcB', 'plate', 'obelisk')}},
    'world': {**{f'rock{i}': 0.5 for i in range(8)}, **{n: 0.5 for n in ('waydisc', 'hoopA', 'hoopB', 'claw', 'reactor', 'pillar0', 'pillar1', 'wall', 'corner')}},
    'creatures': {**{n: 0.5 for n in ('walker', 'runner', 'heavy', 'mite', 'glider', 'great', 'chip0', 'chip1', 'chip2')}, 'colossus': 0.75, 'endless': 0.75},
}
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
mix = lambda a, b, t: a + (b - a) * t
srgb = lambda c: np.where(c < 0.0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 0.0031308), 1 / 2.4) - 0.055)


def shrink(a, to):
    """Averages, so that nothing flickers that was only a texel wide."""
    if a.shape[0] == to: return a
    return np.stack([np.asarray(Image.fromarray(a[..., i]).resize((to, to), Image.Resampling.BOX)) for i in range(a.shape[-1])], -1)


def finish(m, to):
    color, mask, shade, normal = (m[k][..., :3].astype(np.float32) for k in ('color', 'mask', 'shade', 'normal'))
    n = normal * 2 - 1; n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-4)
    ao, fine, broad = gaussian_filter(shade[..., 0], 0.8), shade[..., 1], shade[..., 2]
    metal, glow, gloss = mask[..., 0], mask[..., 1], mask[..., 2]
    # Hollows hold soot; edges are worn: stone gets paler there, bronze brighter.
    hollow = smooth(0.46, 0.14, fine) * 0.62 + smooth(0.45, 0.2, broad) * 0.25; edge = smooth(0.58, 0.92, fine) * smooth(-0.6, 0.3, n[..., 1])
    c = color * (mix(0.16, 1, ao) * (1 - hollow))[..., None]
    c = c * (1 + 1.15 * edge)[..., None] + (edge * 0.045)[..., None]
    c = mix(c, color, np.clip(glow, 0, 1)[..., None])
    gloss = np.clip(gloss + edge * 0.25 - hollow * 0.3, 0, 1)
    # Light comes out from under what covers it.
    g = np.clip(glow, 0, 1) * mix(0.35, 1, ao)
    return srgb(np.clip(shrink(c, to), 0, 1)), shrink(np.stack([np.clip(metal, 0, 1), g, gloss], -1), to), shrink(n, to) * 0.5 + 0.5


def place(sizes, wide):
    """Squares from the largest down, each into the smallest gap that has room; None if they don't fit."""
    at, free, y = {}, [], 0
    for k in sorted(sizes, key=lambda k: -sizes[k]):
        s = sizes[k]; spot = min((f for f in free if f[2] >= s and f[3] >= s), key=lambda f: f[3], default=None)
        if spot:
            free.remove(spot); x0, y0, w, h = spot; at[k] = (x0, y0)
            free += [(x0 + s, y0, w - s, s if h > s else h), (x0, y0 + s, w, h - s)] if h > s else [(x0 + s, y0, w - s, h)]
        else: at[k] = (0, y); free.append((s, y, wide - s, s)); y += s
    return at if y <= wide else None


def save(name, a, quality):
    Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(OUT, name), quality=quality, method=6)


def group(name):
    """The three maps as WebP, and all models in one file: per vertex twelve half floats (place, uv as 16 bit fractions, pivot, joint), then the indices."""
    maps = {p: dict(np.load(os.path.join(PARTS, p + '.npz'))) for p in GROUPS[name]}
    sizes = {p: round(maps[p]['color'].shape[0] * k) for p, k in GROUPS[name].items()}
    wide = 512
    while not (at := place(sizes, wide)): wide += 64
    color = np.full((wide, wide, 3), 0.2, np.float32); mask = np.zeros_like(color); normal = np.full_like(color, 0.5); info, blob, offset = {}, [], 0
    for p, m in maps.items():
        s = sizes[p]; x, y = at[p]; c, k, n = finish(m, s)
        color[y:y + s, x:x + s], mask[y:y + s, x:x + s], normal[y:y + s, x:x + s] = c, k, n
        for end, prefix in (('', ''), ('~', 'far_')):
            if prefix + 'index' not in m: continue
            v = m[prefix + 'vertices']; q = np.zeros((len(v), 12), np.float32)
            q[:, 0], q[:, 1], q[:, 2] = v[:, 0], v[:, 2], -v[:, 1]; q[:, 5], q[:, 6], q[:, 7], q[:, 8:11] = v[:, 5], v[:, 7], -v[:, 6], v[:, 8:11]
            half = q.astype(np.float16).view(np.uint16).copy()
            half[:, 3] = np.clip((v[:, 3] * s + x) / wide * 65535 + 0.5, 0, 65535); half[:, 4] = np.clip((v[:, 4] * s + y) / wide * 65535 + 0.5, 0, 65535)
            i = m[prefix + 'index'].astype(np.uint32); info[p + end] = dict(at=offset, vertices=len(v), index=len(i)); blob += [half.tobytes(), i.tobytes()]; offset += half.nbytes + i.nbytes
    save(f'{name}-color.webp', color[::-1], 88); save(f'{name}-normal.webp', normal[::-1], 88); save(f'{name}-mask.webp', mask[::-1], 82)
    with open(os.path.join(OUT, f'{name}.bin'), 'wb') as f: f.write(b''.join(blob))
    with open(os.path.join(OUT, f'{name}.json'), 'w') as f: json.dump(info, f)
    print(f'{name}: {len(maps)} models, maps {wide}')


def floor():
    """A photographed dark stone (see docs/CREDITS.md) made even, and the plan of the slabs on the board."""
    load = lambda n: np.asarray(Image.open(os.path.join(SOURCES, n)).convert('RGB'), np.float32) / 255
    c = load('dark-rock.webp') ** 2.2; n = load('dark-rock-n.webp')
    wide = np.stack([gaussian_filter(c[..., i], 90, mode='wrap') for i in range(3)], -1); c = c / wide * c.mean((0, 1)) * 2.2
    save('stone-color.webp', np.clip(c, 0, 1)[::-1] ** (1 / 2.2), 88); save('stone-normal.webp', n[::-1], 90)
    # Slabs of 2 to 5 tiles; how deep the joints are in red, the frame round the board in green, a number for each slab in blue.
    P = 56; W, H = 40 * P, 32 * P; rnd = random.Random(11); rects = []
    def split(x, y, w, h):
        big = max(w, h)
        if big > 5 or (big > 3 and rnd.random() < 0.62):
            if w >= h: a = rnd.choice([k for k in range(2, w - 1)] or [w // 2]); split(x, y, a, h); split(x + a, y, w - a, h)
            else: a = rnd.choice([k for k in range(2, h - 1)] or [h // 2]); split(x, y, w, a); split(x, y + a, w, h - a)
        else: rects.append((x, y, w, h))
    for bx in range(0, 40, 10):
        for by in range(0, 32, 8): split(bx, by, 10, 8)
    who = np.zeros((H, W), np.int32)
    for i, (x, y, w, h) in enumerate(rects): who[y * P:(y + h) * P, x * P:(x + w) * P] = i + 1
    g = np.random.default_rng(4); warp = [gaussian_filter(g.normal(size=(H, W)), 9) * 60 + gaussian_filter(g.normal(size=(H, W)), 2.2) * 7 for _ in (0, 1)]
    yy, xx = np.mgrid[0:H, 0:W]; who = who[np.clip(yy + warp[0], 0, H - 1).astype(int), np.clip(xx + warp[1], 0, W - 1).astype(int)]
    edge = np.zeros((H, W), bool); edge[:, 1:] |= who[:, 1:] != who[:, :-1]; edge[1:] |= who[1:] != who[:-1]; d = distance_transform_edt(~edge)
    joint = np.clip(1 - d / 4.0, 0, 1) ** 0.8 + 0.25 * np.clip(1 - d / 11, 0, 1)
    near = np.minimum(np.minimum(xx, W - xx), np.minimum(yy, H - yy)); frame = np.maximum(np.clip(3.0 - np.abs(near - 0.40 * P), 0, 1), np.clip(1.8 - np.abs(near - 0.56 * P), 0, 1))
    own = np.array([0] + [rnd.random() for _ in rects])[who]
    save('slabs.webp', np.stack([gaussian_filter(joint, 0.8), gaussian_filter(frame, 0.7), own], -1)[::-1], 90)
    print(f'floor: {len(rects)} slabs')


for name in sys.argv[1:] or [*GROUPS, 'floor']: floor() if name == 'floor' else group(name)
files = {f: os.path.getsize(os.path.join(OUT, f)) for f in sorted(os.listdir(OUT)) if os.path.isfile(os.path.join(OUT, f))}
print(', '.join(f'{f} {n // 1024}K' for f, n in files.items()), f'-- {sum(files.values()) / 1e6:.1f} MB')
