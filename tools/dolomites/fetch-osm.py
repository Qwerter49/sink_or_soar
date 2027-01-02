"""The towns, roads, lifts and waterfalls of the Dolomites map (docs/DOLOMITES.md, "The towns") from OpenStreetMap, through Overture Maps:
writes src/world/worlds/dolomites-town-data.js. A minute.
     tmp/dolomites/v/bin/pip install pyarrow pyproj shapely
     tmp/dolomites/v/bin/python tools/dolomites/fetch-osm.py
   Each house outline becomes the smallest rectangle round it. Terms: open-data/LICENSE-DATA.md."""
import base64, math, os, sys
from urllib.parse import urlparse
import numpy as np
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs, shapely, shapely.wkb
from pyproj import CRS, Transformer

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
RELEASE = '2026-12-16.0'
HOME = (46.49615, 11.75606)  # as in fetch.py
AREA = (11.55, 46.33, 12.15, 46.64)  # west, south, east, north
SQUARE = (-12500, -20500, 31500, 23500)  # x0, z0, x1, z1 of the map, m
PHONE_HOUSES = 12000  # a phone draws this many: churches first, then the largest
FRAME = CRS.from_proj4(f'+proj=tmerc +lat_0={HOME[0]} +lon_0={HOME[1]} +k=1 +x_0=0 +y_0=0 +ellps=GRS80')
to = Transformer.from_crs('EPSG:4326', FRAME, always_xy=True)

more = {}
proxy = os.environ.get('HTTPS_PROXY') or os.environ.get('https_proxy')
if proxy:
    p = urlparse(proxy)
    parts = dict(scheme=p.scheme, host=p.hostname, port=p.port, username=p.username, password=p.password)
    more['proxy_options'] = {k: v for k, v in parts.items() if v}
if os.environ.get('SSL_CERT_FILE'):
    more['tls_ca_file_path'] = os.environ['SSL_CERT_FILE']
s3 = fs.S3FileSystem(anonymous=True, region='us-west-2', **more)
box = lambda k: pc.field('bbox', k)
W, S, E, N = AREA


def read(theme, kind, columns, where=None):
    flt = (box('xmin') > W) & (box('xmax') < E) & (box('ymin') > S) & (box('ymax') < N)
    if where is not None:
        flt = flt & where
    rows = ds.dataset(f'overturemaps-us-west-2/release/{RELEASE}/theme={theme}/type={kind}', filesystem=s3, format='parquet').to_table(filter=flt, columns=['geometry', *columns])
    print(kind, rows.num_rows, flush=True)
    return rows.to_pylist()


def frame(wkb):
    """The shape in the map's metres (x east, z south)"""
    return shapely.transform(shapely.wkb.loads(wkb), lambda c: np.array([(x, -z) for x, z in (to.transform(*p) for p in c)]))


inside = lambda x, z: SQUARE[0] + 20 < x < SQUARE[2] - 20 and SQUARE[1] + 20 < z < SQUARE[3] - 20
word = lambda v: v + 65536 if v < 0 else v


def houses():
    """[x, z, width, length, turn, kind, storeys] of each. kind: 0 house, 1 church, 2 chapel, 3 wooden hut or barn, 4 hall"""
    out = []
    for r in read('buildings', 'building', ['height', 'num_floors', 'class']):
        c = r['class']
        if c == 'roof':
            continue  # (an open shelter)
        o = frame(r['geometry'])
        if o.area < 20 or not inside(o.centroid.x, o.centroid.y):
            continue
        a, b, d, _, _ = shapely.minimum_rotated_rectangle(o).exterior.coords
        p, q = math.dist(a, b), math.dist(b, d)
        (u, v), wide, long = ((b[0] - a[0], b[1] - a[1]), q, p) if p > q else ((d[0] - b[0], d[1] - b[1]), p, q)
        if wide < 2.5:
            continue
        fill = o.area / (wide * long)  # (an L-shaped house: its rectangle is too large)
        kind = {'church': 1, 'chapel': 2, 'hut': 3, 'barn': 3, 'farm_auxiliary': 3, 'shed': 3, 'industrial': 4, 'warehouse': 4, 'sports_hall': 4}.get(c, 0)
        high = r['height']
        floors = r['num_floors'] or (round((high - 2) / 3) if high else 0)
        if not floors:  # (half of them have no height: by their size)
            floors = 1 if kind == 3 or o.area < 60 else 2 if o.area < 140 else 3
        out.append([o.centroid.x, o.centroid.y, max(0.7, fill) * wide, long, math.degrees(math.atan2(u, v)) % 180, kind, int(min(8, max(1, floors))), o.area])
    out.sort(key=lambda h: (h[5] not in (1, 2), -h[7], h[0]))
    return out


# class: the drawn width, m
ROADS = dict(primary=8, secondary=7, tertiary=6.5, residential=5, unclassified=5, living_street=4.5)


def roads():
    """[width in half metres, bridge, points]"""
    out = []
    for r in read('transportation', 'segment', ['class', 'road_flags'], pc.field('subtype') == 'road'):
        w = ROADS.get(r['class'])
        if not w:
            continue
        o = frame(r['geometry'])
        cut = {0.0, 1.0}
        spans = []
        for f in r['road_flags'] or []:
            a, b = f.get('between') or (0, 1)
            what = 'tunnel' if 'is_tunnel' in f['values'] else 'bridge' if 'is_bridge' in f['values'] else None
            if what:
                spans.append((a, b, what))
                cut |= {a, b}
        cut = sorted(cut)
        for a, b in zip(cut, cut[1:]):
            what = next((k for s, e, k in spans if s <= (a + b) / 2 <= e), None)
            if what == 'tunnel' or b - a < 1e-6:
                continue
            part = shapely.ops.substring(o, a, b, normalized=True).simplify(2.5)
            pts = [p for p in part.coords if inside(*p)]
            if len(pts) > 1:
                out.append([round(2 * w), int(what == 'bridge'), pts])
    return out


def lifts():
    """[kind, points]: 0 cable car or gondola, 1 chair lift, 2 drag lift. OpenStreetMap's line has a point at most pylons"""
    out = []
    kinds = dict(cable_car=0, gondola=0, mixed_lift=0, chair_lift=1, platter=2, drag_lift=2, t_bar=2, j_bar=2, rope_tow=2)
    for r in read('base', 'infrastructure', ['class'], pc.field('subtype') == 'aerialway'):
        k = kinds.get(r['class'])
        o = frame(r['geometry'])
        if k is None or o.geom_type != 'LineString':
            continue
        pts = [p for p in o.coords if inside(*p)]
        if len(pts) > 1 and o.length > 80:
            out.append([k, pts])
    return out


def falls():
    return [(c.x, c.y) for c in (frame(r['geometry']).centroid for r in read('base', 'water', [], pc.field('class') == 'waterfall')) if inside(c.x, c.y)]


import shapely.ops

H, R, L, F = houses(), roads(), lifts(), falls()
b64 = lambda a: base64.b64encode(a.tobytes()).decode()
xz = np.array([[round(h[0]), round(h[1])] for h in H], dtype='<i2')
rest = np.array([[min(255, round(2 * h[2])), min(255, round(2 * h[3])), round(h[4]) % 180, h[5] * 16 + h[6]] for h in H], dtype='u1')
words = []
for w, bridge, pts in R:  # each road: how many points, its width and whether it is a bridge, then x, z
    words += [len(pts), w + 256 * bridge] + [word(round(v)) for p in pts for v in p]
cables = []
for k, pts in L:
    cables += [len(pts), k] + [word(round(v)) for p in pts for v in p]
u2 = lambda v: b64(np.array(v, dtype='<u2'))
with open(os.path.join(ROOT, 'src/world/worlds/dolomites-town-data.js'), 'w') as f:
    f.write(f'''/* The Dolomites: houses, roads, cable lifts and waterfalls. Made by tools/dolomites/fetch-osm.py; used by dolomites-towns.js. Base64 of 16-bit and 8-bit numbers,
   little-endian, metres in the map's frame. n houses, the churches first and then the largest, the first `first` of them for a phone. at: x, z (int16). rest: width and
   length (half metres), the way the length runs (degrees from south toward east), kind * 16 + storeys (kind: 0 house, 1 church, 2 chapel, 3 hut or barn, 4 hall).
   roads: for each, its number of points, its width (half metres) + 256 for a bridge, then x, z of each. lifts: number of points, kind (0 cable car or gondola,
   1 chair lift, 2 drag lift), then x, z. falls: x, z of each waterfall's point.
   © OpenStreetMap contributors, through Overture Maps {RELEASE}. Open Database License 1.0 (open-data/LICENSE-DATA.md). */
SW.dolomitesTownData = {{
  n: {len(H)},
  first: {min(PHONE_HOUSES, len(H))},
  at: '{b64(xz)}',
  rest: '{b64(rest)}',
  roads: '{u2(words)}',
  lifts: '{u2(cables)}',
  falls: '{u2([word(round(v)) for p in F for v in p])}'
}};
''')
print(len(H), 'houses', len(R), 'roads', len(L), 'lifts', len(F), 'falls')
