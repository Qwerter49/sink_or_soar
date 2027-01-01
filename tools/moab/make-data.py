"""Makes the map data of Moab (docs/MOAB.md) from what fetch.py downloaded into tmp/moab. Step 2 of 2:
     tmp/moab/v/bin/python tools/moab/make-data.py
     node tools/pack-map-data.cjs src/world/worlds/moab-data.js && node tools/pack-map-data.cjs src/world/worlds/wilson-data.js && npm run site-cards
   It writes raw grids into src/world/worlds/moab-data.js and wilson-data.js; the second line packs them. Pictures to check them by: tmp/moab/check-*.png.
   The frame: metres, x to the east, z to the south, 0,0 at the tip of Anticline Overlook (HOME in fetch.py). Heights are metres above the sea.
   A stored value v means off + v * unit. Heights of all grids but `wide` are the coefficients of a quadratic spline (spline() in moab-ground.js), so
   that the ground is smooth between the points and still passes through them.

   The colours are what the satellite and the plane saw, with the sun's light and shade taken out (unlit()), because the game lights the ground itself.
   They are kept as light (log2 of the green's reflectance) and two tints (log2 of red / green and of blue / green), the tints every second point."""
import base64, json, os, sys
import numpy as np
from scipy import ndimage as nd
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch import BOXES

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
RAW = os.path.join(ROOT, 'tmp', 'moab')
# name: x0, z0, points across, points down, step (m), the unit its heights are kept in (m)
GRIDS = {
    'rim': (-378, -75, 221, 221, 2, 0.25),  # round the launch (LIP in moab-launch.js)
    'mesa': (-1700, -1500, 561, 561, 5, 0.5),  # the cliffs of Anticline Overlook and the ridge north of it
    'field': (560, -3760, 281, 281, 5, 0.25),  # the landing field in Kane Creek valley
    'fine': (-5520, -13440, 701, 851, 20, 0.5),  # the flying area, from the river to the town of Moab
    'base': (-20000, -34000, 601, 741, 80, 1),  # Dead Horse Point to Delicate Arch, Fisher Towers and, in the south-east, Wilson Arch
    'wide': (-40960, -48960, 513, 513, 160, 2),  # the horizon, with the La Sal Mountains
}
# Wilson Arch, in a file of its own (wilson-data.js), which only that launch downloads
WILSON = {
    'wilsonNear': (21980, 21340, 511, 361, 2, 0.25),  # the launch, the arch and the landing field
    'wilson': (20000, 19200, 481, 481, 10, 0.5),  # the country round it
}
SOURCE = {'wilsonNear': 'wilson', 'wilson': 'wilsonWide'}  # the download each is made from; the others: near up to 5 m, far
COLOURS = {'mesa': 5, 'field': 5, 'fine': 20, 'base': 80, 'wide': 320, 'wilsonNear': 2.5, 'wilson': 20}  # name: step (m)
LIGHT, TINT = 0.125, 0.1  # the units of light and tints, in doublings
# Where the sun stood (degrees: compass, height). The satellite passes at 18:10 UTC; the plane's hour is read from the shadow of the mesa's rim
SUNS = {'sat': (150, 54), 'photo': (110, 45)}
KIND = dict(bare=0, scrub=1, trees=2, water=3)
far, near = np.load(os.path.join(RAW, 'far.npy')), np.load(os.path.join(RAW, 'near.npy'))


# The arch. s: metres along its fin to the north-east, t: metres across to the south-east, 0,0 in the middle of the opening (the frame of wilson-arch.js)
ARCH = (22421.8, 21543.6)
ROWS, COLS = (-32, 20), (-9, 19)  # the part of the fin that wilson-arch.js draws and the ground leaves out, in s and in t


def along(x, z):
    return ((x - ARCH[0]) - (z - ARCH[1])) * 0.70711, ((x - ARCH[0]) + (z - ARCH[1])) * 0.70711


def under(h):
    """The survey from the air has the top of the span. Under it goes the floor of the opening. Laser points from the side have it at 1,864 m on the side of the launch and at
    1,881 m, a step of rock, on the other. Seen from the launch that step is a wall that fills the lower half of the arch, and the owner wants it gone (Build 820): so the floor
    is one even ramp through the opening and out on the far side."""
    x0, z0, nx, nz, step = BOXES['wilson']
    x, z = np.meshgrid(x0 + step * np.arange(nx), z0 + step * np.arange(nz))
    s, t = along(x, z)
    floor = np.interp(t, (-22, -14, -6, 0, 8, 17), (1871, 1870, 1869, 1867.5, 1865.5, 1864))
    # on the far side the ground beside the ramp slopes down to it; under the span the fin stands right beside it
    beside = np.maximum(np.maximum(-24 - s, s - 13), 0)
    floor = floor + beside * np.interp(t, (-16, -7), (0.8, 2.5))
    inside = np.where(t < -7, (t > -24) & (beside < 16), (beside == 0) & (t < 18))
    return np.where(inside, np.minimum(h, floor), h)


def at(a, box, x, z, order=1):
    """Raw grid a, which lies as BOXES says, at (x, z)."""
    x0, z0, _, _, s = BOXES[box]
    return nd.map_coordinates(a, [(z - z0) / s, (x - x0) / s], order=order, mode='nearest')


def mesh(name, step=None):
    x0, z0, nx, nz, s, _ = ALL[name]
    t = step or s
    return np.meshgrid(np.arange(x0, x0 + (nx - 1) * s + 1, t), np.arange(z0, z0 + (nz - 1) * s + 1, t))


def mean(a, src, dst):
    """Each point the mean of the square it stands for, when the grid is thinner than its source."""
    k = dst / src
    return nd.gaussian_filter(a, 0.42 * k) if k > 1.3 else a


raw = {k: np.load(os.path.join(RAW, k + '.npy')) for k in ('wilson', 'wilsonWide')}
laser = under(raw['wilson'])
ALL = {**GRIDS, **WILSON}


def heights(name):
    x, z = mesh(name)
    s = ALL[name][4]
    if name in SOURCE:
        src = SOURCE[name]
        return at(mean(laser if src == 'wilson' else raw[src], BOXES[src][4], s), src, x, z)
    if s <= 5:
        return at(mean(near, 2, s) if s > 2 else near, 'near', x, z)
    return at(mean(far, 20, s), 'far', x, z)


def unlit(bands, h, step, sun):
    """The reflectance without the sun's light and shade. Ground that lay in the dark takes the colour of the lit ground round it."""
    az, el = np.radians(sun[0]), np.radians(sun[1])
    sx, sy, sz = np.sin(az) * np.cos(el), np.sin(el), -np.cos(az) * np.cos(el)
    gz, gx = np.gradient(h, step)
    cos = np.clip((-gx * sx + sy - gz * sz) / np.sqrt(1 + gx * gx + gz * gz), 0, 1)
    dark = cos < 0.12
    up = np.tan(el) * step
    for k in range(1, int(260 / step) + 1):  # the shadow that taller ground casts
        dark |= nd.shift(h, (np.cos(az) * k, -np.sin(az) * k), order=0, mode='nearest') > h + up * k + 1
    dark = nd.binary_dilation(dark, iterations=max(1, int(4 / step)))
    light = 0.45 + 0.55 * cos / sy
    out = []
    for b in bands:
        b = b / np.clip(light, 0.6, 1.25)
        fill, weight = 0, 1e-6
        for wide in (30, 120, 500):  # the nearest lit ground counts most
            g = nd.gaussian_filter((~dark).astype('f4'), wide / step)
            fill, weight = fill + nd.gaussian_filter(np.where(dark, 0, b), wide / step) * 0.01 ** (wide / 120), weight + g * 0.01 ** (wide / 120)
        out.append(np.where(dark, fill / weight, b))
    print('  in the dark', round(100 * dark.mean(), 1), '%')
    return np.array(out)


def b64(a, unit, off, bytes_=1):
    v = np.clip(np.round((a - off) / unit), 0, 256**bytes_ - 1).astype('<u2' if bytes_ == 2 else 'u1')
    return dict(raw=base64.b64encode(v.tobytes()).decode(), w=a.shape[1], bytes=bytes_)


def pack(a, x0, z0, step, unit, off, bytes_=1):
    return dict(x0=x0, z0=z0, nx=a.shape[1], nz=a.shape[0], step=step, unit=unit, off=off, cells=b64(a, unit, off, bytes_))


data = {}
for name, (x0, z0, nx, nz, s, unit) in ALL.items():
    h = heights(name)
    assert h.shape == (nz, nx), (name, h.shape)
    data[name] = pack(h if name == 'wide' else nd.spline_filter(h, order=2, mode='mirror'), x0, z0, s, unit, 1100, 2)

# The satellite's colours; where its picture ends (the far west and north) those of its edge go on
sat = np.load(os.path.join(RAW, 'sat.npy'))
gone = np.isnan(sat).any(0) | (sat <= 0).any(0)
j, i = nd.distance_transform_edt(gone, return_distances=False, return_indices=True)
sat = sat[:, j, i] / 10000
green = (sat[3] - sat[0]) / (sat[3] + sat[0])
lake = (sat[3] < 0.14) & ((sat[1] - sat[3]) / (sat[1] + sat[3]) > -0.02)
clear = unlit(sat, far, 20, SUNS['sat'])


def matched(file, h, box, step, where):
    """The plane's picture in the satellite's reflectance: band by band, by the middles and spreads of both over the same ground"""
    photo = np.load(os.path.join(RAW, file + '.npy')) / 255
    if step == 1:  # (2 m is enough for the light, and four times as quick)
        photo, h = np.stack([mean(b, 1, 2)[::2, ::2] for b in photo]), mean(h, 1, 2)[::2, ::2]
        x0, z0, nx, nz, _ = BOXES[box]
        box, step = box + '2', 2
        BOXES[box] = (x0, z0, nx // 2, nz // 2, 2)
    plain = unlit(photo**2.2, h, step, SUNS['photo'])
    x, z = where
    for b in range(3):
        p, q = np.log(at(mean(plain[b], step, 20), box, x, z)), np.log(at(clear[b], 'sat', x, z))
        k = np.clip(np.subtract(*np.percentile(q, (84, 16))) / np.subtract(*np.percentile(p, (84, 16))), 0.6, 1.25)
        print(file, 'band', b, 'spread x', round(k, 2), 'middle', round(np.median(q) - k * np.median(p), 2))
        plain[b] = np.exp(k * np.log(np.maximum(plain[b], 1e-3)) + np.median(q) - k * np.median(p))
    return plain


x, z = mesh('fine')
m = (x > -2900) & (x < 2900) & (z > -4900) & (z < 1400)
plain = matched('photo', near, 'photo', 2, (x[m], z[m]))
wplain = matched('wilsonPhoto', raw['wilson'], 'wilson', 1, np.meshgrid(np.arange(21450, 23350, 20.0), np.arange(20650, 22450, 20.0)))

for name, s in COLOURS.items():
    x0, z0 = ALL[name][:2]
    x, z = mesh(name, s)
    box, src = (wplain, 'wilson2') if name == 'wilsonNear' else (plain, 'photo') if s == 5 else (clear, 'sat')
    step = BOXES[src][4]
    r, g, b = (at(mean(box[k], step, s), src, x, z) for k in range(3))
    light = np.log2(np.clip(g, 0.012, 0.9))
    red, blue = (nd.gaussian_filter(np.log2(np.maximum(c, 0.004) / np.maximum(g, 0.004)), 1)[::2, ::2] for c in (r, b))
    data[name + 'Light'] = pack(light, x0, z0, s, LIGHT, -6.5)
    data[name + 'Red'] = pack(red, x0, z0, 2 * s, TINT, -1.5)
    data[name + 'Blue'] = pack(blue, x0, z0, 2 * s, TINT, -2.5)
    look = np.clip(np.stack([r, g, b], -1) * 1.6, 0, 1) ** (1 / 2.2)
    Image.fromarray((look * 255).astype('u1')).save(os.path.join(RAW, f'check-{name}.png'))

# What covers the ground: water (flat and dark in the infrared), the green belts along river and creeks, scrub
for name in ('fine', 'base'):
    x0, z0, nx, nz, s, _ = GRIDS[name]
    x, z = mesh(name)
    g = at(mean(green, 20, s), 'sat', x, z)
    gz, gx = np.gradient(nd.gaussian_filter(heights(name), 1), s)
    flat = np.hypot(gx, gz)
    wet = at(mean(lake.astype('f4'), 20, s), 'sat', x, z) * (flat < 0.12)
    kind = np.where(g > 0.2, KIND['scrub'], KIND['bare'])
    kind[(g > 0.32) & (flat < 0.25)] = KIND['trees']
    kind[wet > 0.5] = KIND['water']
    label, n = nd.label(kind == KIND['water'], np.ones((3, 3)))
    size = nd.sum(kind == KIND['water'], label, np.arange(n + 1))
    kind[(label > 0) & (size[label] < 12)] = KIND['bare']  # (no puddles)
    data[name + 'Kind'] = pack(kind, x0, z0, s, 1, 0)
    Image.fromarray(np.array([[200, 130, 90], [150, 140, 80], [40, 110, 40], [40, 90, 200]], 'u1')[kind]).save(os.path.join(RAW, f'check-{name}-kind.png'))
    print(name, {k: round(100 * float((kind == v).mean()), 1) for k, v in KIND.items()})

HEAD = '''/* Moab, Utah: map data. Made by tools/moab/make-data.py, which says how to make it again and what each grid is (docs/MOAB.md).
   The frame: metres, x to the east, z to the south, 0,0 at the tip of Anticline Overlook. A cell v means off + v * unit.
   rim (2 m), mesa and field (5 m), fine (20 m), base (80 m), wide (160 m): ground heights; ...Light, ...Red, ...Blue: the ground's colour, as doublings of
   light; ...Kind: what covers it (KIND in moab-ground.js).
   Sources: heights U.S. Geological Survey, 3D Elevation Program (public domain); colours round the launch and the landing field USDA NAIP air photos of
   2024 (public domain), elsewhere contains modified Copernicus Sentinel data 2024. Terms: open-data/LICENSE-DATA.md.
   Each grid is packed without loss by tools/pack-map-data.cjs and turned into a typed array by SW.unpack (src/util/unpack.js).
   Uses: util/unpack.js. Used by: world/worlds/moab-ground.js. */
SW.moabData = SW.unpack('''
WILSON_HEAD = '''/* Wilson Arch, Utah: map data. Made by tools/moab/make-data.py, which says how to make it again (docs/MOAB.md, "Wilson Arch"). Cells, frame and sources as in
   moab-data.js. wilsonNear (2 m: launch, arch, landing field), wilson (10 m): ground heights, without the span of the arch; ...Light, ...Red, ...Blue: the ground's colour.
   arch: the part of the fin with the opening, row by row along it: from, step: m; rows: [near edge, far edge (m across), heights of the top between them (m)].
   Uses: util/unpack.js. Used by: world/worlds/wilson-arch.js, world/worlds/wilson.js. */
SW.wilsonData = SW.unpack('''


def arch_rows():
    """The fin's top, across it every metre along it, from where it drops on one side to where it drops on the other"""
    rows = []
    for s in range(ROWS[0], ROWS[1] + 1):
        t = np.arange(COLS[0], COLS[1] + 0.01, 0.25)
        y = at(nd.gaussian_filter(raw['wilson'], 0.6), 'wilson', ARCH[0] + (s + t) * 0.70711, ARCH[1] + (t - s) * 0.70711)
        top = y.max()
        up = t[y > top - 7.5]
        rows.append((up[0], up[-1], t, y))
    lo, hi = (nd.gaussian_filter1d(nd.median_filter(np.array([r[k] for r in rows]), 5), 1.2) for k in (0, 1))
    return [[round(a, 2), round(b, 2), [round(float(v), 2) for v in np.interp(np.linspace(a + 0.6, b - 0.6, 9), r[2], r[3])]] for a, b, r in zip(lo, hi, rows)]


wilson = {k: data.pop(k) for k in list(data) if k.startswith('wilson')}
with open(os.path.join(ROOT, 'src/world/worlds/moab-data.js'), 'w') as f:
    f.write(HEAD + json.dumps(data) + ');\n')
with open(os.path.join(ROOT, 'src/world/worlds/wilson-data.js'), 'w') as f:
    f.write(WILSON_HEAD + json.dumps(wilson) + ');\n' + 'SW.wilsonData.arch = ' + json.dumps(dict(x=ARCH[0], z=ARCH[1], rows=arch_rows(), **{'from': ROWS[0], 'step': 1})) + ';\n')
