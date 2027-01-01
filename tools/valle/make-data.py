"""Makes the map data of Valle de Bravo (docs/VALLE.md) from what fetch.py downloaded into tmp/valle. Step 2 of 2:
     tmp/valle/v/bin/pip install scipy pillow
     tmp/valle/v/bin/python tools/valle/make-data.py
     node tools/pack-map-data.cjs src/world/worlds/valle-data.js src/world/worlds/valle-fine-data.js && npm run site-cards
   It writes raw grids into the two data files; the third line packs them. Pictures to check them by: tmp/valle/check-*.png.
   The frame: metres, x to the east, z to the south, 0,0 at HOME in fetch.py. Heights are metres above the sea. A stored value v means off + v * unit.
   Heights of all grids but `wide` are the coefficients of a quadratic spline (spline() in valle-ground.js). Colours are what the satellite saw with the sun's
   light and shade taken out (unlit()): light (log2 of the green's reflectance) and two tints (log2 of red / green and of blue / green), every second point."""
import base64, json, os, sys
import numpy as np
from scipy import ndimage as nd
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch import BOXES

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
RAW = os.path.join(ROOT, 'tmp', 'valle')
# name: x0, z0, points across, points down, step (m), the unit its heights are kept in (m), the file it goes into
GRIDS = {
    'penon': (-400, -400, 161, 161, 5, 0.1, ''),  # the launch
    'shore': (-4400, -14000, 201, 201, 5, 0.1, ''),  # the lake field at Santa Maria
    'bowl': (-4500, -1600, 601, 511, 10, 0.5, ''),  # the rock, the Wall, and the Piano
    'lago': (-7000, -17000, 601, 551, 10, 0.5, ''),  # the town, the south end of the lake, La Torre
    'base': (-19000, -21000, 901, 901, 40, 1, ''),  # the whole square
    'wide': (-40000, -44000, 513, 513, 160, 2, ''),  # the horizon
    'mesa': (-17600, -18600, 1601, 1261, 20, 1, '-fine'),  # all that the tasks fly over
}
COLOURS = {'base': 40, 'wide': 320, 'bowl': 20, 'lago': 20, 'penon': 10, 'shore': 10, 'mesa': 20}  # name: step (m)
KINDS = {'base': 40, 'bowl': 20, 'lago': 20, 'shore': 10, 'mesa': 20}
KIND = dict(bare=0, grass=1, trees=2, built=3, water=4, scrub=5)
LIGHT, TINT = 0.125, 0.1  # the units of light and tints, in doublings
SUN = (140, 51.3)  # where it stood when the satellite passed, 17:18 UTC (degrees: compass, height)
LAKE = 1779.4  # m: the lake's level in INEGI's 5 m ground
FIELD = (-3910, -13482)  # the middle of the lake field, as the satellite shows it: a strip of straw 45 x 85 m that ends at the water
PIANO = (-1462, 2084)
raw = {k: np.load(os.path.join(RAW, k + '.npy')) for k in BOXES}


def at(a, box, x, z, order=1):
    """Raw grid a, which lies as BOXES says, at (x, z)"""
    x0, z0, _, _, s = BOXES[box]
    return nd.map_coordinates(a, [(z - z0) / s, (x - x0) / s], order=order, mode='nearest')


def points(x0, z0, nx, nz, t):
    return np.meshgrid(x0 + t * np.arange(nx), z0 + t * np.arange(nz))


def mesh(name, step=None):
    x0, z0, nx, nz, s = GRIDS[name][:5]
    t = step or s
    return points(x0, z0, (nx - 1) * s // t + 1, (nz - 1) * s // t + 1, t)


def mean(a, src, dst):
    """Each point the mean of the square it stands for, when the grid is thinner than its source"""
    k = dst / src
    return nd.gaussian_filter(a, 0.42 * k) if k > 1.3 else a


smooth = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))

# ---------- The ground, 10 m ----------
best = raw['all']
hole = nd.binary_dilation(best < 400, iterations=3)  # (a few points at the lake's shore have no height)
best = best[tuple(nd.distance_transform_edt(hole, return_distances=False, return_indices=True))]
# The 15 m ground comes in steps of a few metres, its contour lines: they are smoothed off every slope that is no cliff
soft = nd.gaussian_filter(best, 1.4)
gz, gx = np.gradient(nd.gaussian_filter(best, 2), 10)
best = soft + (best - soft) * smooth(0.7, 1.1, np.hypot(gx, gz))
# It stands 4.4 m higher than the 5 m ground (the middle of all open, level places in the north), and so do the satellites' radar heights say
known = np.isfinite(raw['north'])
north = np.where(known, raw['north'], 0)
best -= 4.4
full = best[: known.shape[0]]
edge = np.pad(known, ((1, 0), (1, 1)), constant_values=True)  # (the map's own border is no seam)
inside = smooth(0, 20, nd.distance_transform_edt(np.pad(edge, ((0, 1), (0, 0))))[1:-1, 1:-1])
full += inside * (north - full)
print('the 5 m ground covers', round(100 * float(known.sum() / best.size)), '%')


def shaped(h, x, z):
    """What the data is too coarse for, or wrong about: the launch, and the two landing fields"""
    # The launch: one even slope of 20 degrees to the south-west, 70 m wide. The 15 m data has steps of up to 4 m there, a real launch has none
    a = np.radians(225)
    ux, uz = np.sin(a), -np.cos(a)
    u, v = x * ux + z * uz, -x * uz + z * ux  # m down the run from 0,0, and across it
    plane = np.where(u < -34, 2348.3 + 0.1 * np.minimum(-34 - u, 30), 2348.3 - 0.37 * (u + 34))
    k = smooth(75, 35, np.abs(v)) * smooth(-90, -60, u) * smooth(75, 25, u)
    h = h + k * (plane - h)
    # The Piano: a level plateau; the steps of the data out of it
    d = np.hypot(x - PIANO[0], z - PIANO[1])
    tilt = 1775.5 - 0.012 * (x - PIANO[0]) - 0.012 * (z - PIANO[1])
    h = h + smooth(190, 110, d) * (tilt - h)
    # The lake field: 45 m wide, 85 m long, falling 2.4 m to the water at its south end. The survey took half of it for lake
    u, v = np.abs(x - FIELD[0]), z - FIELD[1]
    k = smooth(36, 24, u) * smooth(-58, -44, v) * smooth(52, 44, v)
    return h + k * (LAKE + 0.35 + 0.028 * np.clip(44 - v, 0, 90) - h)


def heights(name):
    x, z = mesh(name)
    s = GRIDS[name][4]
    if name == 'wide':
        return at(mean(raw['wide'], 40, s), 'wide', x, z)
    if name == 'shore':
        return shaped(at(raw['lago'], 'lago', x, z), x, z)
    return shaped(at(mean(best, 10, s), 'all', x, z, 3 if s < 10 else 1), x, z)


def unlit(bands, h, step):
    """The reflectance without the sun's light and shade. Ground that lay in the dark takes the colour of the lit ground round it."""
    az, el = np.radians(SUN)
    sx, sy, sz = np.sin(az) * np.cos(el), np.sin(el), -np.cos(az) * np.cos(el)
    gz, gx = np.gradient(h, step)
    cos = np.clip((-gx * sx + sy - gz * sz) / np.sqrt(1 + gx * gx + gz * gz), 0, 1)
    dark = cos < 0.3
    up = np.tan(el) * step
    for k in range(1, int(300 / step) + 1):  # the shadow that taller ground casts
        dark |= nd.shift(h, (np.cos(az) * k, -np.sin(az) * k), order=0, mode='nearest') > h + up * k + 4
    dark = nd.binary_dilation(dark)
    light = 0.4 + 0.6 * cos / sy
    sure = ~nd.binary_dilation(dark, iterations=2) & (cos > 0.45)
    out = []
    for b in bands:
        b = np.minimum(b / np.clip(light, 0.55, 1.3), 1)
        fill, weight = 0, 1e-9
        for wide in (60, 200, 700):  # the nearest well lit ground counts most
            g = nd.gaussian_filter(sure.astype('f4'), wide / step)
            k = 0.02 ** (wide / 200)
            fill, weight = fill + nd.gaussian_filter(np.where(sure, b, 0), wide / step) * k, weight + g * k
        out.append(np.where(dark, fill / weight, b))
    print('  in the dark', round(100 * dark.mean(), 1), '%')
    return np.array(out)


def pack(a, x0, z0, step, unit, off, bytes_=1):
    v = np.clip(np.round((a - off) / unit), 0, 256**bytes_ - 1).astype('<u2' if bytes_ == 2 else 'u1')
    cells = dict(raw=base64.b64encode(v.tobytes()).decode(), w=a.shape[1], bytes=bytes_)
    return dict(x0=x0, z0=z0, nx=a.shape[1], nz=a.shape[0], step=step, unit=unit, off=off, cells=cells)


data = {'': {}, '-fine': {}}
for name, (x0, z0, nx, nz, s, unit, file) in GRIDS.items():
    h = heights(name)
    assert h.shape == (nz, nx), (name, h.shape)
    print(name, 'from', round(float(h.min())), 'to', round(float(h.max())))
    data[file][name] = pack(h if name == 'wide' else nd.spline_filter(h, order=2, mode='mirror'), x0, z0, s, unit, 200, 2)

# ---------- What covers it: ESA WorldCover's classes, drawn together ----------
c = raw['cover']
kind = np.full(c.shape, KIND['grass'], 'u1')
for k, v in {10: 'trees', 20: 'scrub', 50: 'built', 60: 'bare', 80: 'water'}.items():
    kind[c == k] = KIND[v]
# The lake is where the ground lies at its level: the land cover saw the water plants of 2021 as fields
x, z = points(*BOXES['all'][:4], 10)
lake = (np.abs(best - LAKE) < 0.12) & (x > -9700) & (x < -3000) & (z > -18000) & (z < -12000)
part, n = nd.label(lake)
lake = part == 1 + np.argmax(nd.sum(lake, part, range(1, n + 1)))
field = (np.abs(x - FIELD[0]) < 30) & (z > FIELD[1] - 50) & (z < FIELD[1] + 46)
near = nd.binary_dilation(lake, iterations=6)
kind[near & ~lake & (kind == KIND['water'])] = KIND['grass']
kind[lake] = KIND['water']
kind[field] = KIND['grass']
lake &= ~field
print('the lake:', round(lake.sum() / 1e4, 1), 'km2')
for name, s in KINDS.items():
    x0, z0, file = GRIDS[name][0], GRIDS[name][1], GRIDS[name][6]
    x, z = mesh(name, s)
    share = np.stack([at(mean((kind == v).astype('f4'), 10, s), 'cover', x, z) for v in range(len(KIND))])
    k = share.argmax(0)
    data[file][name + 'Kind'] = pack(k, x0, z0, s, 1, 0)
    print(name, {n: round(100 * float((k == v).mean()), 1) for n, v in KIND.items()})

# ---------- Its colours ----------
clear = {}
for box, src in (('satwide', raw['wide']), ('sat', best)):
    x0, z0, nx, nz, s = BOXES[box]
    sat = np.maximum(raw[box], 30) / 10000
    print(box, 'middle of each band', np.round(np.median(sat, (1, 2)), 3))
    ground = src if box == 'sat' else at(mean(src, 40, s), 'wide', *points(x0, z0, nx, nz, s))
    clear[box] = np.minimum(unlit(sat, ground, s), 0.4)  # (a tin roof or a greenhouse throws back more than any ground)
water = np.maximum(raw['sat'], 30) / 10000
# (roofs and concrete would shine as white ground between the game's own houses)
built = nd.gaussian_filter((kind == KIND['built']).astype('f4'), 1.5)
clear['sat'] *= np.minimum(1, (0.4 - 0.27 * np.clip(2 * built, 0, 1)) / np.maximum(clear['sat'][1], 1e-3))
clear['sat'] = np.where(kind == KIND['water'], water, clear['sat'])
for name, s in COLOURS.items():
    x0, z0, file = GRIDS[name][0], GRIDS[name][1], GRIDS[name][6]
    x, z = mesh(name, s)
    box = 'satwide' if name == 'wide' else 'sat'
    r, g, b = (at(mean(clear[box][k], BOXES[box][4], s), box, x, z) for k in range(3))
    light = np.log2(np.clip(g, 0.012, 0.9))
    red, blue = (nd.gaussian_filter(np.log2(np.maximum(c, 0.004) / np.maximum(g, 0.004)), 0.7)[::2, ::2] for c in (r, b))
    data[file][name + 'Light'] = pack(light, x0, z0, s, LIGHT, -6.5)
    data[file][name + 'Red'] = pack(red, x0, z0, 2 * s, TINT, -1.5)
    data[file][name + 'Blue'] = pack(blue, x0, z0, 2 * s, TINT, -2.5)
    look = np.clip(np.stack([r, g, b], -1) * 2.6, 0, 1) ** (1 / 2.2)
    Image.fromarray((look * 255).astype('u1')).save(os.path.join(RAW, f'check-{name}.png'))

for file, grids in data.items():
    what = 'mesa (20 m), which a phone does without' if file else 'penon and shore (5 m), bowl and lago (10 m), base (40 m), wide (160 m)'
    HEAD = f'''/* Valle de Bravo: map data. Made by tools/valle/make-data.py, which says how to make it again and what each grid is (docs/VALLE.md).
   The frame: metres, x to the east, z to the south, 0,0 at the launch of El Penon. A cell v means off + v * unit.
   {what}: ground heights; ...Light, ...Red, ...Blue: the ground's colour, as
   doublings of light; ...Kind: what covers it (KIND in valle-ground.js).
   Sources: heights INEGI, Modelo Digital de Elevacion tipo terreno 5 m (2017) and Continuo de Elevaciones Mexicano 15 m, and on the horizon Copernicus DEM;
   colours contain modified Copernicus Sentinel data 2026; cover ESA WorldCover 2021 (CC BY 4.0). Terms: open-data/LICENSE-DATA.md.
   Each grid is packed without loss by tools/pack-map-data.cjs and turned into a typed array by SW.unpack (src/util/unpack.js).
   Uses: util/unpack.js. Used by: world/worlds/valle-ground.js. */
SW.valle{'Fine' if file else 'Data'} = SW.unpack('''
    with open(os.path.join(ROOT, f'src/world/worlds/valle{file}-data.js'), 'w') as f:
        f.write(HEAD + json.dumps(grids) + ');\n')
