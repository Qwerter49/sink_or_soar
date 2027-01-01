"""Makes the city of the Rio map (docs/RIO.md, "The city") from what fetch.py downloaded: building, segment, land, water, ground and lidar. About a minute:
     tmp/rio/v/bin/python tools/rio/make-city.py
     node tools/pack-map-data.cjs src/world/worlds/rio-city-data.js && npm run site-cards
   It writes src/world/worlds/rio-city-data.js. Same frame as make-data.py: metres, x east, z south, 0,0 at the ramp's lip.

   Buildings: of 1.1 million footprints (Overture Maps, mostly OpenStreetMap) the COUNT that matter most from the air on the way to Corcovado and back: size
   counts, and nearness to WAY. Each becomes one box or a few (pieces()), of the footprint's own area.
   Heights: the map's own height or number of floors where it has one (one in sixteen). For the others the radar's surface (Copernicus, 30 m) less
   the laser's bare ground says how much stands there: it is turned into a height by the buildings that have both (guess()). Single
   houses are smaller than what the radar sees: they get the floors that such houses have, by a number drawn from their place.
   Streets: the middle lines within STREETS m of WAY, thinned to STEP m."""
import base64, json, os, sys
import numpy as np, shapely
import pyarrow.parquet as pq
from pyproj import CRS, Transformer
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from shapely.ops import substring

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch import LIDAR

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
RAW = os.path.join(ROOT, 'tmp', 'rio')
WAY = [(706, 1487), (0, 0), (1800, 700), (3148, 60), (5200, 0), (7700, 100), (7100, -1700), (7036, -3989)]  # the beach, the ramp, Rocinha, Leblon, Ipanema, the lagoon, Corcovado
COUNT, FIRST = 30000, 10000  # all, and the ones a phone gets: they come first
FLOOR = 3.1  # m
LOT = 24  # m
FLAT, HOUSE, BRICK, ROUND = 0, 1, 2, 3  # kinds: a block with a flat roof, a house with a tiled one, a brick house of a favela, a round tower
# What the map does not say, by hand: x, z, height (m). The Hotel Nacional, a round tower of some 33 floors
KNOWN = [(2249, 1092, 108)]
LOW = ['commercial', 'retail', 'supermarket', 'school', 'church', 'industrial', 'warehouse', 'hangar', 'garages', 'chapel']  # classes
STREETS = {'motorway': (16, 4500), 'trunk': (15, 4500), 'primary': (13, 3500), 'secondary': (11, 2600), 'tertiary': (9, 1700), 'residential': (7, 1000)}  # width, how far from WAY, m
STEP = 24  # m: a street is at least this long between two points
to_map = Transformer.from_crs(4326, CRS.from_proj4('+proj=tmerc +lat_0=-22.98794 +lon_0=-43.27904 +k=1 +x_0=0 +y_0=0 +ellps=WGS84'), always_xy=True)


def read(kind, *columns):
    t = pq.read_table(os.path.join(RAW, f'ov-{kind}.parquet'), columns=['geometry', *columns])
    g = shapely.from_wkb(t['geometry'].to_numpy(zero_copy_only=False))
    return shapely.transform(g, lambda a: (lambda e, n: np.column_stack((e, -n)))(*to_map.transform(a[:, 0], a[:, 1]))), *(t[c].to_pylist() for c in columns)


def numbers(values):
    return np.array([np.nan if v is None else v for v in values], float)


def drawn(x, z, k=0):
    """A number from 0 to 1 that belongs to a place."""
    v = np.sin(np.round(x) * 12.9898 + np.round(z) * 78.233 + k * 37.719) * 43758.5453
    return v - np.floor(v)


def standing(x, z):
    """m that stand on the ground round (x, z), by the radar: at the place, and the most within 25 m. Without a value outside the laser's ground."""
    dem, near, most = np.load(os.path.join(RAW, 'dem.npy')), np.full(len(x), np.nan), np.full(len(x), np.nan)
    for name in ('fine', 'ramp', 'top'):
        x0, z0, nx, nz, s = LIDAR[name]
        lon, lat = to_map.transform(*(lambda X, Z: (X, -Z))(*np.meshgrid(x0 + s * np.arange(nx), z0 + s * np.arange(nz))), direction='INVERSE')
        d = nd.map_coordinates(dem, [(-22.5 - lat) * 3600 - 0.5, (lon + 43.72) * 3600 - 0.5], order=1) - np.load(os.path.join(RAW, f'lidar-{name}.npy'))
        void = np.isnan(d)
        d[void] = 0
        fx, fz = (x - x0) / s, (z - z0) / s
        ok = (fx > 2) & (fz > 2) & (fx < nx - 3) & (fz < nz - 3)
        ok[ok] = nd.map_coordinates(void.astype(float), [fz[ok], fx[ok]], order=1) < 0.5
        near[ok] = nd.map_coordinates(d, [fz[ok], fx[ok]], order=1)
        most[ok] = nd.map_coordinates(nd.maximum_filter(d, 2 * round(25 / s) + 1), [fz[ok], fx[ok]], order=1)
    return near, most


def lots(shape, tall):
    """A whole block drawn as one footprint: cut into LOT m wide houses of their own heights, as the blocks beside it are. (box, height) for each."""
    c = shapely.get_coordinates(shapely.oriented_envelope(shape))
    a, b = c[1] - c[0], c[3] - c[0]
    na, nb = max(1, round(np.hypot(*a) / LOT)), max(1, round(np.hypot(*b) / LOT))
    out = []
    for i in range(na):
        for j in range(nb):
            p = c[0] + a * i / na + b * j / nb
            lot = shape.intersection(shapely.Polygon([p, p + a / na, p + a / na + b / nb, p + b / nb]))
            if lot.geom_type == 'Polygon' and lot.area > 60:
                m = lot.centroid
                out += [(q, tall * (0.72 + 0.62 * float(drawn(m.x, m.y, 2)))) for q in pieces(lot.buffer(-0.4), 3)]
    return out


def pieces(shape, depth=0):
    """Boxes that cover a footprint about as it is: x, z, half sizes across and along, turn."""
    box = shapely.oriented_envelope(shape)
    c = shapely.get_coordinates(box)
    if len(c) < 5:
        return []
    a, b = c[1] - c[0], c[2] - c[1]
    wide, long = np.hypot(*a), np.hypot(*b)
    if wide > long:
        a, b, wide, long = b, a, long, wide
    share = shape.area / max(box.area, 0.01)
    mid = c[:4].mean(0)
    if share < 0.78 and shape.area > 420 and depth < 3:
        n = b / long
        t = np.array((-n[1], n[0]))
        half = lambda s: shapely.Polygon([mid + t * 999, mid - t * 999, mid - t * 999 + s * n * 999, mid + t * 999 + s * n * 999])
        out = []
        for s in (1, -1):
            part = shape.intersection(half(s))
            for g in getattr(part, 'geoms', [part]):
                if g.geom_type == 'Polygon' and g.area > 40:
                    out += pieces(g, depth + 1)
        return out
    k = np.sqrt(share)
    # (turned as three.js turns about y: the box's own z lies along (sin, cos))
    return [(*mid, wide * k / 2, long * k / 2, np.arctan2(b[0], b[1]) % np.pi)]


print('reading')
shape, height, floors, kind, level, sub = read('building', 'height', 'num_floors', 'class', 'level', 'subtype')
area = shapely.area(shape)
middle = shapely.centroid(shape)
x, z = shapely.get_x(middle), shapely.get_y(middle)
height, floors = numbers(height), numbers(floors)
kind = np.array([k or '' for k in kind])
ok = (area > 18) & (area < 40000) & ~np.isin(kind, ['train_station', 'carport', 'roof', 'grandstand', 'shed', 'stadium', 'storage_tank', 'bridge_structure'])
way = shapely.LineString(WAY)
off = shapely.distance(way, middle)
ok &= (off < 9000) | (area > 300)
take = lambda *lists: [a[ok] for a in lists]
shape, area, x, z, height, floors, kind, off = take(shape, area, x, z, height, floors, kind, off)

near, most = standing(x, z)
given = np.where(height > 2.5, height, np.where(floors > 0, floors * FLOOR + 1.5, np.nan))
given[given > 180] = np.nan
# How thick small houses stand: many within 30 m, and small ones, are a favela
small = area < 130
tree = cKDTree(np.column_stack((x, z))[small])
crowd = tree.query_ball_point(np.column_stack((x, z)), 32, return_length=True)
brick = (area < 450) & (crowd > 15) & ~(given > 16)
# Heights from the radar, by the buildings that have both
big = (area > 220) & ~brick
known = np.isfinite(given) & np.isfinite(near) & big
facts = np.column_stack((np.ones(len(x)), np.clip(near, 0, 60), np.clip(most, 0, 70), np.clip(np.sqrt(area), 15, 40)))
fit, *_ = np.linalg.lstsq(facts[known], given[known], rcond=None)
said = facts @ fit
print('fit', fit.round(2), 'of', known.sum(), 'r', np.corrcoef(said[known], given[known])[0, 1].round(2))
# A fit by least squares draws everything to the middle: spread its guesses as the known ones are spread
order = np.sort(said[known])
rank = np.interp(said, order, np.linspace(0, 1, len(order)))
guess = np.interp(rank, np.linspace(0, 1, 101), np.percentile(given[known], np.linspace(0, 100, 101)))
chance = drawn(x, z)
house = np.where(brick, FLOOR * (1 + np.floor(chance * 3.2)), FLOOR * (1 + np.floor(chance * 2.3)) + 0.8)
tall = np.where(np.isfinite(given), given, np.where(big, np.where(np.isfinite(said), np.maximum(guess, 4), house * 1.6), house))
mid = ~big & ~brick & (area > 130) & ~np.isfinite(given) & np.isfinite(near)
tall[mid] = np.maximum(house[mid], 0.75 * np.clip(near[mid] - 4, 0, 40))
# Halls, malls, schools and churches are wide and low
wide = ~np.isfinite(given) & (((area > 4000) & ~(near > 9)) | np.isin(kind, LOW))
tall[wide] = np.minimum(tall[wide], 14)
for kx, kz, kh in KNOWN:
    tall[np.argmin(np.hypot(x - kx, z - kz))] = kh
tall = np.clip(tall, 3, 127)
round_ = (4 * np.pi * area / np.maximum(shapely.length(shape), 1) ** 2 > 0.93) & (area > 120)
what = np.where(round_, ROUND, np.where(brick, BRICK, np.where((tall < 9.5) & (area < 420), HOUSE, FLAT)))

for name, (bx, bz) in dict(sao_conrado=(1300, 1100), towers=(2300, 850), rocinha=(3148, 60), ipanema_front=(7700, -130), leblon=(6000, 0), copacabana=(10300, -2200), barra=(-5000, 1500)).items():
    m = big & (np.hypot(x - bx, z - bz) < 350)
    print(name, m.sum(), 'radar', np.nanpercentile(near[m], [25, 50, 90]).round(), 'heights', np.percentile(tall[m], [10, 50, 90]).round())

# The ones that matter: how large a building looks from the way
weight = np.sqrt(area) * (tall + 4) / (600 + off) ** 1.5 * np.where(brick, 2.2, 1)
best = np.argsort(-weight)
rows, got = [], 0
for i in best:
    whole = area[i] > 750 and min(np.hypot(*side) for side in np.diff(shapely.get_coordinates(shapely.oriented_envelope(shape[i]))[:3], axis=0)) > 26 and not np.isfinite(given[i]) and not wide[i] and tall[i] > 11
    for p, t in lots(shape[i], tall[i]) if whole else [(p, tall[i]) for p in pieces(shape[i])]:
        rows.append((*p, min(t, 127), what[i], off[i]))
    if len(rows) >= COUNT:
        break
rows = np.array(rows[:COUNT])
print(len(rows), 'boxes; kinds', np.bincount(rows[:, 6].astype(int)), 'heights', np.percentile(rows[:, 5], [5, 25, 50, 75, 95, 99]).round(1))
# In two parts, each in squares of 500 m, so that neighbours follow each other and pack well
part = np.arange(len(rows)) >= FIRST
rows = rows[np.lexsort((rows[:, 1], np.floor(rows[:, 0] / 250), np.floor(rows[:, 1] / 1000), part))]
X0, Z0, UNIT = -16000, -26000, 0.5


def pack(v, bytes_):
    top = 256**bytes_ - 1
    return dict(raw=base64.b64encode(np.clip(np.round(v), 0, top).astype('<u2' if bytes_ == 2 else 'u1').tobytes()).decode(), w=len(v), bytes=bytes_)


data = dict(x0=X0, z0=Z0, unit=UNIT, n=len(rows), first=FIRST, x=pack((rows[:, 0] - X0) / UNIT, 2), z=pack((rows[:, 1] - Z0) / UNIT, 2), wide=pack(rows[:, 2] * 4, 1), long=pack(rows[:, 3] * 2, 1),
            turn=pack(rows[:, 4] / np.pi * 64 % 64, 1), tall=pack(rows[:, 5] * 2, 1), kind=pack(rows[:, 6], 1))

# The streets
line, sort, deep, flags = read('segment', 'class', 'subtype', 'road_flags')
px, pz, width = [], [], []
far = shapely.distance(way, line)


def open_air(g, flags):
    """The parts of a street that are in no tunnel."""
    holes = sorted((f['between'] or [0, 1]) for f in flags or [] if 'is_tunnel' in (f['values'] or []))
    a, out = 0, []
    for b0, b1 in [*holes, [1, 1]]:
        if b0 - a > 0.001:
            out.append(substring(g, a, b0, normalized=True))
        a = max(a, b1)
    return out


ways = [(part, c) for g, c, s, d, f in zip(line, sort, deep, far, flags) if s == 'road' and c in STREETS and d <= STREETS[c][1] for part in open_air(g, f)]
for g, c in ways:
    p = shapely.get_coordinates(shapely.simplify(g, 1.5))
    keep = [p[0]]
    for q in p[1:-1]:
        if np.hypot(*(q - keep[-1])) >= STEP:
            keep.append(q)
    keep.append(p[-1])
    if np.hypot(*(keep[0] - keep[-1])) < 8 and len(keep) < 4:
        continue
    px += [q[0] for q in keep]
    pz += [q[1] for q in keep]
    width += [STREETS[c][0]] + [0] * (len(keep) - 1)  # (a line starts where a width stands)
data['streets'] = dict(n=len(px), x=pack((np.array(px) - X0) / UNIT, 2), z=pack((np.array(pz) - Z0) / UNIT, 2), width=pack(np.array(width), 1))
print('streets', len(px), 'points')
np.save(os.path.join(RAW, 'city.npy'), rows)

HEAD = '''/* Rio de Janeiro: its buildings and streets. Made by tools/rio/make-city.py, which says how to make it again (docs/RIO.md, "The city").
   n boxes, the first `first` of them for a phone. x, z: the middle, x0 + v * unit, m, in the map's frame; wide (1/4 m) and long (1/2 m): half sizes; turn: 1/64 of half a
   turn; tall: 1/2 m; kind: 0 a block with a flat roof, 1 a house with a tiled one, 2 a brick house of a favela, 3 a round tower.
   streets: points of the middle lines; where width is over 0 a new street of that width (m) starts.
   Source: Overture Maps 2026-12-16.0, (c) OpenStreetMap contributors and others (ODbL 1.0); heights it does not have are estimated from Copernicus DEM GLO-30
   and the laser survey 2019 of the Instituto Pereira Passos, PCRJ (CC BY 4.0). Terms: open-data/LICENSE-DATA.md.
   Each list is packed without loss by tools/pack-map-data.cjs and turned into a typed array by SW.unpack (src/util/unpack.js).
   Uses: util/unpack.js. Used by: world/worlds/rio-city.js. */
SW.rioCityData = SW.unpack('''
with open(os.path.join(ROOT, 'src/world/worlds/rio-city-data.js'), 'w') as f:
    f.write(HEAD + json.dumps(data) + ');\n')
