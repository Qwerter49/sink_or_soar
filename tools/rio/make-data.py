"""Makes the map data of Rio (docs/RIO.md) from what fetch.py downloaded into tmp/rio. Step 2 of 2:
     tmp/rio/v/bin/python tools/rio/make-data.py
     node tools/pack-map-data.cjs src/world/worlds/rio-data.js && npm run site-cards
   It writes raw grids into src/world/worlds/rio-data.js; the second line packs them. Pictures to check them by: tmp/rio/check-*.png.
   The frame: metres, x to the east, z to the south, 0,0 at the lip of the Pedra Bonita ramp (HOME). Heights are metres above the sea.
   A stored value v means off + v * unit. The heights of `fine` and `base` are the coefficients of a quadratic spline (rio.js, spline()),
   so that the ground is smooth between the points and still passes through them.

   To use better heights (the city's 5 m lidar): replace surface() by a reader of that grid and drop bare(), which takes the trees and
   houses off a model of the surface. Everything after it stays as it is."""
import base64, json, os
import numpy as np, shapely
import pyarrow.parquet as pq
from pyproj import CRS, Transformer
from rasterio import features
from rasterio.transform import Affine
from scipy import ndimage as nd
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
RAW = os.path.join(ROOT, 'tmp', 'rio')
HOME = (-22.98794, -43.27904)  # latitude, longitude: the ramp, as OpenStreetMap has it
# name: x0, z0, points across, points down, step (m)
GRIDS = {
    'fine': (-9600, -13440, 1377, 993, 20),  # all of the Christ Run: from Barra to Niteroi, from Maracana to the islands off Ipanema
    'base': (-15360, -25600, 1025, 1025, 40),
    'wide': (-35840, -46080, 513, 513, 160),
}
KIND = dict(forest=0, grass=1, scrub=2, city=3, roofs=4, rock=5, bare=6, lake=7, marsh=8)
TREES, HOUSES = 14, 7  # m: how far the radar's surface lies over the ground in the woods and on a built-up slope
# The radar cuts the granite tops short (Corcovado by 180 m), so they get their real height back (domes()): x, z, the height the maps give,
# and how the rock falls from there: `fall` m at r = `at` m from the top, by the power `p` (a high one: flat on top, then a wall)
TOPS = {
    'Pedra Bonita': (-490, 115, 693, 10, 110, 3),
    'Pedra da Gavea': (-403, 1200, 844, 14, 110, 4),
    'Irmao Maior': (4038, 314, 539, 25, 50, 1.7),
    'Corcovado': (7021, -3984, 704, 30, 45, 1.5),
    'Sugarloaf': (12603, -4253, 396, 40, 100, 3),
}

tm = Transformer.from_crs(4326, CRS.from_proj4(f'+proj=tmerc +lat_0={HOME[0]} +lon_0={HOME[1]} +k=1 +x_0=0 +y_0=0 +ellps=WGS84'), always_xy=True)
utm = Transformer.from_crs(4326, 32723, always_xy=True)


def lonlat(x, z):
    return tm.transform(x, -z, direction='INVERSE')


def mesh(name):
    x0, z0, nx, nz, s = GRIDS[name]
    return np.meshgrid(x0 + s * np.arange(nx), z0 + s * np.arange(nz))


def pick(grid, lon0, lat0, per_degree, x, z, order):
    """A latitude/longitude raster at (x, z); lon0, lat0: its corner."""
    lon, lat = lonlat(x, z)
    return nd.map_coordinates(grid, [(lat0 - lat) * per_degree - 0.5, (lon - lon0) * per_degree - 0.5], order=order, mode='nearest')


def shapes(kind, keep):
    """The polygons of one Overture file that keep(row) wants, in the map's metres."""
    out = []
    for r in pq.read_table(os.path.join(RAW, f'ov-{kind}.parquet')).to_pylist():
        g = shapely.from_wkb(r['geometry'])
        if g.geom_type.endswith('Polygon') and keep(r):
            out.append(shapely.transform(g, lambda a: np.column_stack((lambda e, n: (e, -n))(*tm.transform(a[:, 0], a[:, 1])))))
    return out


def raster(name, geoms, finer):
    """1 inside the shapes: a mask with `finer` cells to each step of the grid, whose cell middles start half a cell before the first point."""
    x0, z0, nx, nz, s = GRIDS[name]
    c = s / finer
    return features.rasterize(geoms, out_shape=(nz * finer, nx * finer), transform=Affine(c, 0, x0 - s / 2, 0, c, z0 - s / 2), fill=0, default_value=1, dtype='uint8')


def signed(name, mask, finer):
    """m from each grid point to the mask's edge, over 0 inside it."""
    c = GRIDS[name][4] / finer
    d = (nd.distance_transform_edt(mask) - nd.distance_transform_edt(1 - mask)) * c
    return nd.uniform_filter(d, 2)[finer // 2 :: finer, finer // 2 :: finer]


def surface(name):
    """The surface model at the grid's points. Round the steep tops it lies up to 170 m off to a side (the radar looks at them aslant), so there it is
    pulled back: by as far as its own highest point within 220 m lies from the real one, fading out over half a kilometre."""
    dem = np.load(os.path.join(RAW, 'dem.npy'))
    read = lambda x, z: pick(dem, -43.72, -22.50, 3600, x, z, 1)
    x, z = mesh(name)
    dx, dz, all_ = np.zeros(x.shape), np.zeros(x.shape), np.full(x.shape, 1e-9)
    for who, (px, pz, *_) in TOPS.items():
        ox, oz = np.meshgrid(np.arange(-220, 221, 20), np.arange(-220, 221, 20))
        h = np.where(np.hypot(ox, oz) <= 220, read(px + ox, pz + oz), -1)
        i = np.unravel_index(h.argmax(), h.shape)
        if name == 'fine':
            print(who, 'lay', ox[i], oz[i], 'm off')
        w = np.exp(-((x - px) ** 2 + (z - pz) ** 2) / (2 * 420**2))
        dx, dz, all_ = dx + w * ox[i], dz + w * oz[i], all_ + w
    k = 1 / np.maximum(1, all_)
    return pick(dem, -43.72, -22.50, 3600, x + dx * k, z + dz * k, 3)


def bare(h, woods, built, step):
    """The ground under the trees and houses of the surface model."""
    k = lambda m: max(1, round(m / step))
    woods = nd.gaussian_filter(woods.astype(float), 15 / step)
    low = nd.gaussian_filter(nd.minimum_filter(nd.gaussian_filter(h, 12 / step), 2 * k(70) + 1), 45 / step)
    gz, gx = np.gradient(nd.gaussian_filter(low, 60 / step), step)
    flat = np.clip(1.6 - np.hypot(gx, gz) / 0.06, 0, 1)  # flat town: towers stand there, so the lowest ground round about counts
    town = nd.gaussian_filter(built.astype(float), 20 / step)
    return h - TREES * woods * (1 - town) - town * (flat * np.maximum(0, h - low - 1) + (1 - flat) * HOUSES)


def domes(ground, x, z, step):
    """The tops: those of TOPS, and every other peak that OpenStreetMap gives a height to, where the surface lies 12 to 130 m too low."""
    tops = [v for v in TOPS.values()]
    for r in pq.read_table(os.path.join(RAW, 'ov-land.parquet')).to_pylist():
        if r['class'] == 'peak' and r['elevation'] and r['elevation'] > 120:
            c = shapely.from_wkb(r['geometry'])
            e, n = tm.transform(c.x, c.y)
            if min(np.hypot(e - t[0], -n - t[1]) for t in TOPS.values()) > 350 and np.hypot(e, n) > 250:  # (none by the ramp, which is shaped by hand)
                tops.append((e, -n, r['elevation'], 20, 50, 1.7))
    for i, (px, pz, top, fall, at, p) in enumerate(tops):
        r = np.hypot(x - px, z - pz)
        near = r < 60
        lacks = top - ground[near].max() if near.any() else 0
        if i < len(TOPS) or 12 < lacks < 130:
            dome = top - fall * (r / at) ** p
            k = 12  # m: how soft the seam between the two is
            soft = k * np.logaddexp(dome / k, ground / k)
            ground = np.where(r < 600, np.minimum(soft, np.maximum(dome, ground) + 3), ground)
    return ground


def coefficients(h):
    return nd.spline_filter(h, order=2, mode='mirror')


def pack(a, unit, off, bytes_, head):
    v = np.clip(np.round((a - off) / unit), 0, 256**bytes_ - 1).astype('<u2' if bytes_ == 2 else 'u1')
    x0, z0, nx, nz, step = head
    return dict(x0=x0, z0=z0, nx=nx, nz=nz, step=step, unit=unit, off=off, cells=dict(raw=base64.b64encode(v.tobytes()).decode(), w=nx, bytes=bytes_))


cover_all = np.load(os.path.join(RAW, 'wc.npy'))  # ESA WorldCover, 10 m
s2 = np.load(os.path.join(RAW, 's2.npz'))  # Sentinel-2, 10 m
WET = shapes('water', lambda r: r['class'] in ('ocean', 'water', 'lake', 'river', 'canal', 'bay') and r['class'] != 'bay')
SAND = shapes('land', lambda r: r['class'] in ('beach', 'sand'))
ROCK = shapes('land', lambda r: r['class'] in ('bare_rock', 'rock'))
ROCKS = shapes('land', lambda r: r['class'] in ('islet',))
data = {}

for name, finer in (('wide', 8), ('base', 4), ('fine', 4)):
    x, z = mesh(name)
    step = GRIDS[name][4]
    wc = pick(cover_all, -43.72, -22.62, 12000, x, z, 0)
    h = surface(name)
    rough = nd.gaussian_filter(h, 1)
    ground = bare(h, np.isin(wc, (10, 95)), wc == 50, step)
    if step < 160:
        ground = domes(ground, x, z, step)
    # The sea, the bay and the lagoons at its level: a lake counts when it lies low
    wet = raster(name, WET, finer)
    wet &= (nd.zoom(rough, finer, order=1, grid_mode=True, mode='nearest') < 6).astype('uint8')
    label, n = nd.label(wet)
    size = nd.sum(wet, label, np.arange(n + 1)) * (step / finer) ** 2
    wet = (size[label] > 25000).astype('uint8') & wet  # (no ponds: they lie in the ground as they are)
    coast = signed(name, 1 - wet, finer)
    ground = np.maximum(ground, np.minimum(1.2, 0.3 + 0.05 * np.clip(coast, 0, 1e9)))
    if name == 'wide':
        data[name] = pack(ground, 1, 0, 2, GRIDS[name])
        data['wideCoast'] = pack(coast, 16, -2032, 1, GRIDS[name])
        continue
    data[name] = pack(coefficients(np.where(coast < -60, 0, ground)), 0.5 if step == 20 else 1, -20, 2, GRIDS[name])
    data[name + 'Coast'] = pack(coast, 2 if step == 20 else 4, -254 if step == 20 else -508, 1, GRIDS[name])

    # What covers it, and how light it is in the satellite's picture
    e, n_ = utm.transform(*lonlat(x, z))
    band = {k: nd.map_coordinates(nd.uniform_filter(s2[k].astype(float), step // 10), [(s2['n0'] - n_) / 10 - 0.5, (e - s2['e0']) / 10 - 0.5], order=1, mode='nearest') for k in ('B02', 'B03', 'B04', 'B08')}
    red, green, blue, near = band['B04'], band['B03'], band['B02'], band['B08']
    ndvi = (near - red) / (near + red + 1)
    gz, gx = np.gradient(nd.gaussian_filter(ground, 1), step)
    steep = np.hypot(gx, gz)
    inside = raster(name, ROCK, 1)
    kind = np.full(wc.shape, KIND['forest'])
    kind[wc == 20] = KIND['scrub']
    kind[np.isin(wc, (30, 40))] = KIND['grass']
    kind[wc == 50] = KIND['city']
    kind[(wc == 50) & (red > 1.28 * blue)] = KIND['roofs']  # clay tiles and brick
    kind[wc == 60] = KIND['bare']
    kind[wc == 80] = KIND['lake']
    kind[np.isin(wc, (90, 95))] = KIND['marsh']
    kind[(steep > 0.5) & (ndvi < 0.62) & (wc != 50) & (coast > 0)] = KIND['rock']
    kind[(inside == 1) & (ndvi < 0.75)] = KIND['rock']
    kind[(kind == KIND['lake']) & (coast > 0) & (coast < 60)] = KIND['bare']
    kind[(kind == KIND['bare']) & (steep > 0.3)] = KIND['rock']
    kind[(kind == KIND['bare']) & (ndvi > 0.5)] = KIND['grass']
    # The tone: how light a place is beside the middle of its own kind, in 16 steps of 0.1 (8 = as light)
    light = 0.3 * red + 0.6 * green + 0.1 * blue
    tone = np.full(light.shape, 1.0)
    for k in KIND.values():
        m = (kind == k) & (coast > 20)
        if m.any():
            tone[m] = light[m] / np.median(light[m])
    level = np.clip(np.round(8 + 10 * np.log2(tone) / 2), 0, 15)
    level[coast < -30] = 8
    kind[coast < -40] = KIND['lake']
    data[name + 'Kind'] = pack(kind, 1, 0, 1, GRIDS[name])
    if name == 'fine':
        data['fineTone'] = pack(level, 1, 0, 1, GRIDS[name])
        sand = signed(name, raster(name, SAND, finer), finer)
        data['fineSand'] = pack(sand, 2, -60, 1, GRIDS[name])
    for a, b in KIND.items():
        print(name, a, round(100 * np.mean(kind[coast > 0] == b), 1), '%')
    shade = np.clip(0.55 + (gx * 0.5 - gz * 0.4) * 0.8, 0.1, 1)
    look = np.array([[38, 72, 40], [120, 140, 70], [96, 110, 60], [170, 165, 158], [176, 140, 120], [130, 118, 108], [200, 185, 150], [30, 60, 80], [70, 90, 60]])[kind]
    look = look * (shade * 1.5 * 2 ** ((level - 8) / 5))[..., None]
    look[coast < 0] = (20, 60, 90)
    if name == 'fine':
        look[(sand > 0) & (coast > 0)] = (240, 225, 180)
    Image.fromarray(np.clip(look, 0, 255).astype('uint8')).save(os.path.join(RAW, f'check-{name}.png'))
    for who, t in TOPS.items():
        near = np.hypot(x - t[0], z - t[1]) < 60
        print(name, who, 'surface', round(float(h[near].max())), 'ground', round(float(ground[near].max())), 'map', t[2])

HEAD = '''/* Rio de Janeiro: map data. Made by tools/rio/make-data.py, which says how to make it again and what each grid is (docs/RIO.md).
   The frame: metres, x to the east, z to the south, 0,0 at the lip of the Pedra Bonita ramp. A cell v means off + v * unit.
   fine (20 m), base (40 m), wide (160 m): ground heights; ...Coast: metres to the shore, over 0 on land; fineSand: metres into a beach;
   ...Kind: what covers the ground (KIND in rio.js); fineTone: how light it is there.
   Sources: heights Copernicus DEM GLO-30, (c) DLR e.V. 2010-2014 and (c) Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by
   the European Union and ESA; cover ESA WorldCover 2021 (CC BY 4.0); tone: contains modified Copernicus Sentinel data 2023-2025; shore,
   beaches and rock: Overture Maps, (c) OpenStreetMap contributors (ODbL 1.0). Terms: open-data/LICENSE-DATA.md.
   Each grid is packed without loss by tools/pack-map-data.cjs and turned into a typed array by SW.unpack (src/util/unpack.js).
   Uses: util/unpack.js. Used by: world/worlds/rio-ground.js. */
SW.rioData = SW.unpack('''
with open(os.path.join(ROOT, 'src/world/worlds/rio-data.js'), 'w') as f:
    f.write(HEAD + json.dumps(data) + ');\n')
