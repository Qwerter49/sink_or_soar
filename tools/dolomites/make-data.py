"""Makes the map data of the Dolomites (docs/DOLOMITES.md) from what fetch.py downloaded into tmp/dolomites. Step 2 of 2:
     tmp/dolomites/v/bin/pip install scipy pillow
     tmp/dolomites/v/bin/python tools/dolomites/make-data.py
     node tools/pack-map-data.cjs src/world/worlds/dolomites-data.js src/world/worlds/dolomites-fine-data.js && npm run site-cards
   It writes raw grids into the two data files; the third line packs them. Pictures to check them by: tmp/dolomites/check-*.png.
   The frame: metres, x to the east, z to the south, 0,0 at HOME in fetch.py. Heights are metres above the sea. A stored value v means off + v * unit.
   Heights of all grids but `wide` are the coefficients of a quadratic spline (spline() in dolomites-ground.js), so that the ground is smooth between the
   points and still passes through them.
   The colours are what the satellite saw, with the sun's light and shade taken out (unlit()), because the game lights the ground itself. They are kept as
   light (log2 of the green's reflectance) and two tints (log2 of red / green and of blue / green), the tints every second point."""
import base64, json, os, re, sys
import numpy as np
from scipy import ndimage as nd
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch import BOXES

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
RAW = os.path.join(ROOT, 'tmp', 'dolomites')
# name: x0, z0, points across, points down, step (m), the unit its heights are kept in (m), the file it goes into
GRIDS = {
    'rodella': (-684, -96, 231, 231, 2, 0.25, ''),  # round the launch of Col Rodella
    'field': (-1000, 1600, 301, 221, 5, 0.25, ''),  # the landing fields at Campitello
    'slope': (-1500, -1000, 301, 371, 10, 0.5, ''),  # from the one to the other
    'duca': (24400, -5600, 541, 381, 10, 0.5, ''),  # Duca d'Aosta, Cortina and the field at Campo di Sotto
    'base': (-12500, -20500, 1101, 1101, 40, 1, ''),  # the whole square
    'wide': (-31400, -39400, 513, 513, 160, 2, ''),  # the horizon
    'sasso': (-3700, -4400, 351, 351, 10, 1, ''),  # the towers of the Sassolungo and the Cinque Dita, for phones too
    'vajolet': (-10900, 2000, 271, 361, 10, 1, ''),  # the Rosengarten, the Vajolet towers, Catinaccio d'Antermoia
    'fassa': (-12000, -5000, 2251, 1401, 10, 1, '-fine'),  # Rosengarten, Sassolungo, Sella and Marmolada
    'tofane': (18500, -8500, 1201, 901, 10, 1, '-fine'),  # Tofane, Falzarego, Cinque Torri and Cortina
    'sasso5': (-3700, -4400, 701, 701, 5, 1, '-fine'),
    'vajolet5': (-10900, 2000, 541, 721, 5, 1, '-fine'),
}
COLOURS = {'base': 40, 'wide': 320, 'fassa': 20, 'tofane': 20}  # name: step (m)
KINDS = {'base': 40, 'fassa': 20, 'tofane': 20}
KIND = dict(bare=0, grass=1, trees=2, built=3, water=4, snow=5)
LIGHT, TINT = 0.125, 0.1  # the units of light and tints, in doublings
SUN = (159, 44)  # where it stood when the satellite passed, 10:10 UTC (degrees: compass, height)
raw = {k: np.load(os.path.join(RAW, k + '.npy')) for k in BOXES}
for k in ('all', 'launch', 'wide'):  # (a few points at a seam have no height: that of the nearest one)
    hole = np.isnan(raw[k])
    print(k, 'holes', int(hole.sum()))
    if hole.any():
        raw[k] = raw[k][tuple(nd.distance_transform_edt(hole, return_distances=False, return_indices=True))]


def at(a, box, x, z, order=1):
    """Raw grid a, which lies as BOXES says, at (x, z)"""
    x0, z0, _, _, s = BOXES[box]
    return nd.map_coordinates(a, [(z - z0) / s, (x - x0) / s], order=order, mode='nearest')


def mesh(name, step=None):
    x0, z0, nx, nz, s = GRIDS[name][:5]
    t = step or s
    return np.meshgrid(np.arange(x0, x0 + (nx - 1) * s + 1, t), np.arange(z0, z0 + (nz - 1) * s + 1, t))


def mean(a, src, dst):
    """Each point the mean of the square it stands for, when the grid is thinner than its source"""
    k = dst / src
    return nd.gaussian_filter(a, 0.42 * k) if k > 1.3 else a




def lay(out, x0, z0, step, name, edge):
    """Lays the survey `name` over the heights `out` (first point x0, z0), in full from `edge` m inside its border"""
    bx, bz, _, _, s = BOXES[name]
    known = np.isfinite(raw[name])
    k = max(1, round(step / s))
    full, part = (nd.uniform_filter(a.astype('f4'), k) for a in (np.where(known, raw[name], 0), known))
    inside = np.clip(nd.distance_transform_edt(np.pad(known, 1))[1:-1, 1:-1] * s / edge - 0.1, 0, 1)
    j, i = np.mgrid[0 : out.shape[0], 0 : out.shape[1]]
    at_ = [(j * step + z0 - bz) / s, (i * step + x0 - bx) / s]
    full, part, inside = (nd.map_coordinates(a, at_, order=1, cval=0) for a in (full, part, inside.astype('f4')))
    return np.where(inside > 0, out + inside * (full / np.maximum(part, 0.3) - out), out)


def surveyed(out, x0, z0, step):
    """The laser surveys over TINITALY's ground: South Tyrol's 2.5 m, and Trento's"""
    for name, edge in (('towers', 60), ('sasso', 60), ('vajolet', 60), ('sella', 60), ('marmolada', 60), ('launch', 100)):
        out = lay(out, x0, z0, step, name, edge)
    return out


best = surveyed(raw['all'].copy(), *BOXES['all'][:2], 10)
# The Cinque Torri stand on the ground as bodies of their own (dolomites-torri.js): the lump that TINITALY has in their place goes, and the slope runs on under them
js = open(os.path.join(ROOT, 'src/world/worlds/dolomites-torri.js')).read()
lump = Image.new('L', (80, 80))
for _, _, o in json.loads(re.search(r'/\* json \*/(.*)/\* end \*/', js, re.S).group(1)):
    ImageDraw.Draw(lump).polygon([((a - 22300) / 10, (b + 1950) / 10) for a, b in zip(o[::2], o[1::2])], fill=1, outline=1)
lump = nd.binary_dilation(np.array(lump) > 0, iterations=3)
hole = best[1855:1935, 3480:3560]
fill = hole.copy()
for _ in range(4000):
    fill[lump] = (0.25 * (np.roll(fill, 1, 0) + np.roll(fill, -1, 0) + np.roll(fill, 1, 1) + np.roll(fill, -1, 1)))[lump]
print('Cinque Torri: the lump was', round(float((hole - fill).max())), 'm high')
hole[:] = fill


def heights(name):
    x, z = mesh(name)
    s = GRIDS[name][4]
    if name == 'wide':
        return at(mean(raw['wide'], 40, s), 'wide', x, z)
    if s < 10:
        if name in ('sasso5', 'vajolet5'):
            return surveyed(at(best, 'all', x, z, 3), *GRIDS[name][:2], s)
        return at(mean(raw['launch'], 2, s), 'launch', x, z)
    return at(mean(best, 10, s), 'all', x, z)


def unlit(bands, h, step):
    """The reflectance without the sun's light and shade. Ground that lay in the dark takes the colour of the lit ground round it."""
    az, el = np.radians(SUN)
    sx, sy, sz = np.sin(az) * np.cos(el), np.sin(el), -np.cos(az) * np.cos(el)
    gz, gx = np.gradient(h, step)
    cos = np.clip((-gx * sx + sy - gz * sz) / np.sqrt(1 + gx * gx + gz * gz), 0, 1)
    dark = cos < 0.28
    up = np.tan(el) * step
    for k in range(1, int(900 / step) + 1):  # the shadow that taller ground casts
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

# The ground under the satellite's picture, 20 m: the best there is, and the radar's outside the square
sx0, sz0, snx, snz, _ = BOXES['sat']
x, z = np.meshgrid(sx0 + 20 * np.arange(snx), sz0 + 20 * np.arange(snz))
ground = at(raw['wide'], 'wide', x, z)
in_ = (x >= -12500) & (x <= 31500) & (z >= -20500) & (z <= 23500)
ground[in_] = at(mean(best, 10, 20), 'all', x[in_], z[in_])
sat = np.maximum(raw['sat'], 30) / 10000
if np.median(sat[1]) > 0.1:  # (some copies keep the 1000 that newer pictures have on top)
    sat = np.maximum(sat - 0.1, 0.004)
print('satellite, middle of each band', np.round(np.median(sat, (1, 2)), 3))
clear = unlit(sat[:3], ground, 20)
# Nothing but snow is lighter than the palest rock: what is, was lit by more than the sums know of (a wall across from it, a ledge too narrow for the 10 m points)
# The one glacier is the Marmolada's: elsewhere WorldCover took white rock for snow
c = raw['cover']
cj, ci = np.mgrid[0 : c.shape[0], 0 : c.shape[1]] * 20
c[(c == 70) & ~((ci > 17500) & (ci < 22500) & (cj > 25500) & (cj < 29000))] = 60
snowy = np.zeros(clear.shape[1:], 'f4')
snowy[in_] = nd.map_coordinates(nd.gaussian_filter((c == 70).astype('f4'), 1), [(z[in_] + 20500) / 20, (x[in_] + 12500) / 20], order=1, mode='nearest')
most = 0.37 + 0.45 * np.clip(2 * snowy - 0.3, 0, 1)
over = clear[1] / most
soft = np.where(over > 0.7, (0.7 + 0.3 * np.tanh((over - 0.7) / 0.3)) / np.maximum(over, 1e-6), 1)
clear = clear * soft
for name, s in COLOURS.items():
    x0, z0, file = GRIDS[name][0], GRIDS[name][1], GRIDS[name][6]
    x, z = mesh(name, s)
    r, g, b = (at(mean(clear[k], 20, s), 'sat', x, z) for k in range(3))
    light = np.log2(np.clip(g, 0.012, 0.9))
    red, blue = (nd.gaussian_filter(np.log2(np.maximum(c, 0.004) / np.maximum(g, 0.004)), 1)[::2, ::2] for c in (r, b))
    data[file][name + 'Light'] = pack(light, x0, z0, s, LIGHT, -6.5)
    data[file][name + 'Red'] = pack(red, x0, z0, 2 * s, TINT, -1.5)
    data[file][name + 'Blue'] = pack(blue, x0, z0, 2 * s, TINT, -2.5)
    look = np.clip(np.stack([r, g, b], -1) * 1.9, 0, 1) ** (1 / 2.2)
    Image.fromarray((look * 255).astype('u1')).save(os.path.join(RAW, f'check-{name}.png'))

# What covers the ground: ESA WorldCover's classes, drawn together
kind = np.full(c.shape, KIND['grass'], 'u1')
for k, v in {10: 'trees', 50: 'built', 60: 'bare', 70: 'snow', 80: 'water'}.items():
    kind[c == k] = KIND[v]
for name, s in KINDS.items():
    x0, z0, file = GRIDS[name][0], GRIDS[name][1], GRIDS[name][6]
    x, z = mesh(name, s)
    share = np.stack([at(mean((kind == v).astype('f4'), 20, s), 'cover', x, z) for v in range(len(KIND))])
    k = share.argmax(0)
    data[file][name + 'Kind'] = pack(k, x0, z0, s, 1, 0)
    print(name, {n: round(100 * float((k == v).mean()), 1) for n, v in KIND.items()})

for file, grids in data.items():
    what = (
        'rodella (2 m), field (5 m), slope, duca, sasso and vajolet (10 m), base (40 m), wide (160 m)'
        if not file
        else 'fassa and tofane (10 m), sasso5 and vajolet5 (5 m), which a phone does without'
    )
    HEAD = f'''/* The Dolomites: map data. Made by tools/dolomites/make-data.py, which says how to make it again and what each grid is (docs/DOLOMITES.md).
   The frame: metres, x to the east, z to the south, 0,0 on the south slope of Col Rodella. A cell v means off + v * unit.
   {what}: ground heights; ...Light, ...Red, ...Blue: the ground's colour, as
   doublings of light; ...Kind: what covers it (KIND in dolomites-ground.js).
   Sources: heights TINITALY 1.1 (INGV, CC BY 4.0), Provincia autonoma di Trento (CC BY 4.0), Provincia autonoma di Bolzano (CC0) and, on the horizon,
   Copernicus DEM; colours contain modified Copernicus Sentinel data 2025; cover ESA WorldCover 2021 (CC BY 4.0). Terms: open-data/LICENSE-DATA.md.
   Each grid is packed without loss by tools/pack-map-data.cjs and turned into a typed array by SW.unpack (src/util/unpack.js).
   Uses: util/unpack.js. Used by: world/worlds/dolomites-ground.js. */
SW.dolomites{'Fine' if file else 'Data'} = SW.unpack('''
    with open(os.path.join(ROOT, f'src/world/worlds/dolomites{file}-data.js'), 'w') as f:
        f.write(HEAD + json.dumps(grids) + ');\n')
