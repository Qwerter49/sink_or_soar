"""The map maker (docs/MAP-MAKER.md): makes the map data of a place from its recipe, src/world/worlds/made/<map>.js, and free data from the whole world.
     python3 -m venv tmp/maps/v && tmp/maps/v/bin/pip install rasterio pyproj scipy pillow pyarrow shapely      (once)
     tmp/maps/v/bin/python tools/mapmaker/make.py <map>             all of it; what is downloaded already is kept in tmp/maps/<map>, unless the recipe now asks for something else
     tmp/maps/v/bin/python tools/mapmaker/make.py <map> sat town    downloads these again first: ground, survey, sat, cover, town
     npm run site-cards
   It writes made/<map>-data.js, made/<map>-fine-data.js (computers only) and a menu picture for each site, and prints what to check.
   The frame: metres, x to the east, z to the south, 0,0 at the recipe's home. Row 0 of a grid is the northernmost. Heights are metres above the sea.
   Ways of working are those of tools/dolomites and tools/valle: heights kept as the coefficients of a quadratic spline, colours with the sun taken out of them."""
import base64, json, math, os, re, subprocess, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlparse
import numpy as np, rasterio, shapely, shapely.ops, shapely.wkb
from PIL import Image
from pyproj import CRS, Transformer
from rasterio.transform import Affine
from rasterio.warp import reproject, Resampling
from rasterio.windows import from_bounds
from scipy import ndimage as nd

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
MADE = os.path.join(ROOT, 'src/world/worlds/made')
OVERTURE = '2026-12-16.0'  # the newest release when this was written; older ones are taken off the server after some months


def recipe(key):
    js = "const SW={madeSites:{make:r=>console.log(JSON.stringify(r))}};new Function('SW',require('fs').readFileSync(process.argv[1],'utf8'))(SW)"
    return json.loads(subprocess.run(['node', '-e', js, os.path.join(MADE, key + '.js')], check=True, capture_output=True, text=True).stdout)


KEY = sys.argv[1]
R = recipe(KEY)
OUT = os.path.join(ROOT, 'tmp/maps', KEY)
os.makedirs(OUT, exist_ok=True)
LAT, LON = R['home']
FRAME = CRS.from_proj4(f'+proj=tmerc +lat_0={LAT} +lon_0={LON} +k=1 +x_0=0 +y_0=0 +ellps=GRS80')
TO = Transformer.from_crs('EPSG:4326', FRAME, always_xy=True)
BACK = Transformer.from_crs(FRAME, 'EPSG:4326', always_xy=True)
HALF = R.get('half', 20000)  # m: the map reaches this far to each side of home; beyond it, to 41 km, is only a far view
SITES, FIELDS = R['sites'], R['fields']
spots = [list(s['start']) for s in SITES.values()] + [[f['x'], f['z']] for f in FIELDS]


def round_(margin, step):
    xs, zs = zip(*spots)
    lo = lambda v: math.floor((min(v) - margin) / step) * step
    hi = lambda v: math.ceil((max(v) + margin) / step) * step
    return [max(-HALF, lo(xs)), max(-HALF, lo(zs)), min(HALF, hi(xs)), min(HALF, hi(zs))]


HILL = R.get('hill') or round_(2500, 100)  # where a phone has ground every 10 m
FINE = R.get('fine') or round_(8000, 200)  # where a computer has ground every 20 m
RAW = {  # name: x0, z0, points across, points down, step
    'ground': (-HALF, -HALF, HALF // 5 + 1, HALF // 5 + 1, 10),
    'wide': (-40960, -40960, 2049, 2049, 40),
    'survey': (HILL[0], HILL[1], (HILL[2] - HILL[0]) // 2 + 1, (HILL[3] - HILL[1]) // 2 + 1, 2),
    'sat': (-HALF, -HALF, HALF // 5 + 1, HALF // 5 + 1, 10),
    'satwide': (-40960, -40960, 1025, 1025, 80),
    'cover': (-HALF, -HALF, HALF // 5 + 1, HALF // 5 + 1, 10),
}


# ---------- 1. Downloads ----------
def bounds(name):
    """west, south, east, north of a raw grid, degrees"""
    x0, z0, nx, nz, s = RAW[name]
    return BACK.transform_bounds(x0, -z0 - nz * s, x0 + nx * s, -z0)


def lay_files(name, urls, how=Resampling.average, out=None):
    """A raw grid from files on the web, the first ones first; reads no more of them than it needs"""
    x0, z0, nx, nz, s = RAW[name]
    t = Affine(s, 0, x0 - s / 2, 0, -s, -z0 + s / 2)
    out = np.full((nz, nx), np.nan, 'f4') if out is None else out

    def one(u):
        for k in range(4):
            try:
                with rasterio.open('/vsicurl/' + u) as d:
                    b = Transformer.from_crs(FRAME, d.crs, always_xy=True).transform_bounds(t.c, t.f - s * nz, t.c + s * nx, t.f)
                    b = (max(b[0], d.bounds.left), max(b[1], d.bounds.bottom), min(b[2], d.bounds.right), min(b[3], d.bounds.top))
                    if b[0] >= b[2] or b[1] >= b[3]:
                        return None
                    w = from_bounds(*b, d.transform).round_offsets().round_lengths()
                    if w.width < 2 or w.height < 2:
                        return None
                    thin = 1 if how == Resampling.mode else max(1, int(s / 2 / (d.transform.a * (1 if d.crs.is_projected else 111000))))
                    shape = (max(1, int(w.height / thin)), max(1, int(w.width / thin)))
                    a = d.read(1, window=w, out_shape=shape, resampling=Resampling.average if thin > 1 else Resampling.nearest).astype('f4')
                    a[(a < -1000) | ((a == 0) & (name not in ('ground', 'wide')))] = np.nan
                    if d.nodata is not None:
                        a[a == d.nodata] = np.nan
                    step = d.transform.a * (1 if d.crs.is_projected else 111000) * thin
                    got = np.full((nz, nx), np.nan, 'f4')
                    reproject(a, got, src_transform=d.window_transform(w) * Affine.scale(w.width / shape[1], w.height / shape[0]), src_crs=d.crs, dst_transform=t, dst_crs=FRAME, resampling=how if how == Resampling.mode or step < s else Resampling.cubic, src_nodata=np.nan, dst_nodata=np.nan)  # fmt: skip
                    return got
            except rasterio.errors.RasterioIOError as e:
                if '404' in str(e) or 'does not exist' in str(e):
                    return None
                if k == 3:
                    raise
                time.sleep(3 * (k + 1))

    with ThreadPoolExecutor(4) as pool:
        for u, got in zip(urls, pool.map(one, urls)):
            if got is None:
                print('   nothing in', u.split('/')[-1])
            else:
                np.copyto(out, got, where=np.isnan(out))
    return out


def degrees(name, size=1):
    W, S, E, N = bounds(name)
    return [(a, b) for a in range(math.floor(S / size) * size, math.floor(N / size) * size + 1, size) for b in range(math.floor(W / size) * size, math.floor(E / size) * size + 1, size)]  # fmt: skip


ns = lambda v, n=2: f"{'N' if v >= 0 else 'S'}{abs(v):0{n}d}"
ew = lambda v: f"{'E' if v >= 0 else 'W'}{abs(v):03d}"


def ground():
    """Heights: in the United States the 10 m ground of the USGS, elsewhere (and where that has nothing) the radar's of the whole world, 30 m, which has trees and roofs in it"""
    us = 24 < LAT < 72 and -170 < LON < -66
    for name in ('ground', 'wide'):
        usgs = [f'https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n{a + 1:02d}w{-b:03d}/USGS_13_n{a + 1:02d}w{-b:03d}.tif' for a, b in degrees(name)] if us else []  # fmt: skip
        tile = lambda a, b: f'Copernicus_DSM_COG_10_{ns(a)}_00_{ew(b)}_00_DEM'
        out = lay_files(name, usgs + [f'https://copernicus-dem-30m.s3.amazonaws.com/{tile(a, b)}/{tile(a, b)}.tif' for a, b in degrees(name)])
        np.save(f'{OUT}/{name}.npy', np.nan_to_num(out))  # (no file: the sea)
    with open(f'{OUT}/sources.json', 'w') as f:
        json.dump(dict(usgs=us), f)


def survey():
    """The recipe's finer surveys, if it names any: lists of files, the best one first"""
    got = [lay_files('survey', [u.strip() for u in urls]) for urls in R.get('surveys', [])]
    for i, a in enumerate(got):
        print('  survey', i + 1, 'covers', round(100 * float(np.isfinite(a).mean())), '% of the hill')
    np.save(f'{OUT}/survey.npy', np.array(got, 'f4'))


def ask(url, body=None):
    q = urllib.request.Request(url, json.dumps(body).encode() if body else None, {'content-type': 'application/json'})
    return json.load(urllib.request.urlopen(q, timeout=90))


def sat():
    """Sentinel-2: the clearest day within recipe.when whose pictures cover the map; the far view may take what it gets"""
    W, S, E, N = bounds('satwide')
    found = ask('https://planetarycomputer.microsoft.com/api/stac/v1/search', dict(collections=['sentinel-2-l2a'], bbox=[W, S, E, N], datetime=R['when'], limit=500))['features']
    want = shapely.box(*bounds('sat'))
    days = {}
    for f in found:
        days.setdefault(f['properties']['datetime'][:10], []).append(f)
    best = None
    for day, fs in days.items():
        part = [(shapely.geometry.shape(f['geometry']).intersection(want), f['properties']['eo:cloud_cover']) for f in fs]
        full = shapely.union_all([p for p, _ in part]).area / want.area
        cloud = sum(p.area * c for p, c in part) / max(1e-9, sum(p.area for p, _ in part))
        score = 100 * (1 - full) * 5 + cloud
        if best is None or score < best[0]:
            best = (score, day, fs, full, cloud)
    _, day, fs, full, cloud = best
    print(f'  satellite: {day}, {cloud:.1f}% cloud, {100 * full:.0f}% of the map')
    y, m, d = day.split('-')
    base, suns = [], []
    fs.sort(key=lambda f: -shapely.geometry.shape(f['geometry']).intersection(want).area)
    for f in fs:
        p = f['properties']
        t = p['s2:mgrs_tile'].lstrip('0')
        name = f"S2{p['platform'][-1]}_{t}_{y}{m}{d}_0_L2A"
        base.append(f'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/{t[:-3]}/{t[-3]}/{t[-2:]}/{y}/{int(m)}/{name}')
        suns.append((p['s2:mean_solar_azimuth'], 90 - p['s2:mean_solar_zenith']))
    for name in ('sat', 'satwide'):
        bands = np.stack([lay_files(name, [f'{b}/{band}.tif' for b in base]) for band in ('B04', 'B03', 'B02')])
        np.save(f'{OUT}/{name}.npy', bands)
    with open(f'{OUT}/sat.json', 'w') as f:
        json.dump(dict(day=day, sun=suns[0], cloud=cloud), f)


def cover():
    """ESA WorldCover 2021, 10 m: 10 trees, 20 shrubs, 30 grass, 40 crops, 50 built, 60 bare, 70 snow, 80 water, 90 wetland, 95 mangroves"""
    out = lay_files('cover', [f'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{ns(a)}{ew(b)}_Map.tif' for a, b in degrees('cover', 3)], Resampling.mode)
    np.save(f'{OUT}/cover.npy', np.nan_to_num(out, nan=80))  # (no tile: the sea)


ROADS = dict(motorway=12, trunk=10, primary=9, secondary=8, tertiary=6.5, residential=5.5, unclassified=5, living_street=4.5)  # the drawn width, m
NEAR_ROADS = 6000  # m: lanes and side streets only this near to a launch or a field
HOUSES, PHONE_HOUSES = R.get('houses', [22000, 9000])


def town():
    """Houses, roads, peaks and towns out of Overture Maps (mostly OpenStreetMap)"""
    import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs

    more = {}
    if os.environ.get('HTTPS_PROXY'):
        p = urlparse(os.environ['HTTPS_PROXY'])
        more['proxy_options'] = {k: v for k, v in dict(scheme=p.scheme, host=p.hostname, port=p.port, username=p.username, password=p.password).items() if v}
    if os.environ.get('SSL_CERT_FILE'):
        more['tls_ca_file_path'] = os.environ['SSL_CERT_FILE']
    s3 = fs.S3FileSystem(anonymous=True, region='us-west-2', **more)
    box = lambda k: pc.field('bbox', k)

    def read(theme, kind, columns, where=None, area='ground'):
        W, S, E, N = bounds(area)
        flt = (box('xmin') > W) & (box('xmax') < E) & (box('ymin') > S) & (box('ymax') < N)
        t = ds.dataset(f'overturemaps-us-west-2/release/{OVERTURE}/theme={theme}/type={kind}', filesystem=s3, format='parquet')
        return t.to_table(filter=flt if where is None else flt & where, columns=['geometry', *columns]).to_pylist()

    frame = lambda wkb: shapely.transform(shapely.wkb.loads(wkb), lambda c: np.stack([(q := TO.transform(c[:, 0], c[:, 1]))[0], -q[1]], 1))
    away = lambda x, z: min(math.hypot(x - a, z - b) for a, b in spots)
    inside = lambda x, z: max(abs(x), abs(z)) < HALF - 20

    homes = []
    rows = read('buildings', 'building', ['bbox', 'height', 'num_floors', 'class'])
    print('  buildings on the map', len(rows))

    def worth(r):  # large, or near to where one flies
        b = r['bbox']
        x, z = TO.transform((b['xmin'] + b['xmax']) / 2, (b['ymin'] + b['ymax']) / 2)
        area = (b['xmax'] - b['xmin']) * (b['ymax'] - b['ymin']) * 111000**2 * math.cos(math.radians(LAT))
        return (min(area, 4000) ** 0.7 + (400 if r['class'] in ('church', 'chapel', 'cathedral') else 0)) / (1 + (away(x, -z) / 2500) ** 2)

    for r in sorted(rows, key=worth, reverse=True)[: round(HOUSES * 1.1)]:
        o = frame(r['geometry'])
        c = r['class']
        if c == 'roof' or o.area < 25 or not inside(o.centroid.x, o.centroid.y):
            continue
        a, b, d, _, _ = shapely.minimum_rotated_rectangle(o).exterior.coords
        p, q = math.dist(a, b), math.dist(b, d)
        (u, v), wide, long = ((b[0] - a[0], b[1] - a[1]), q, p) if p > q else ((d[0] - b[0], d[1] - b[1]), p, q)
        if wide < 2.5:
            continue
        kind = {'church': 1, 'cathedral': 1, 'chapel': 2, 'hut': 3, 'barn': 3, 'farm_auxiliary': 3, 'shed': 3}.get(c, 4 if o.area > 600 else 0)
        high = r['height']
        floors = r['num_floors'] or (round((high - 1) / 3) if high else 0) or (1 if kind == 3 or o.area < 90 else 2)
        if kind == 4:
            floors = max(2, floors)
        fill = max(0.7, o.area / (wide * long))  # (an L-shaped house: its rectangle is too large)
        homes.append([round(o.centroid.x), round(o.centroid.y), min(255, round(2 * fill * wide)), min(255, round(2 * long)), round(math.degrees(math.atan2(u, v))) % 180, kind * 16 + int(min(12, max(1, floors)))])
    homes = homes[:HOUSES]

    roads = []
    for r in read('transportation', 'segment', ['class', 'road_flags'], pc.field('subtype') == 'road'):
        w = ROADS.get(r['class'])
        if not w:
            continue
        o = frame(r['geometry'])
        if w < 8 and away(o.centroid.x, o.centroid.y) > NEAR_ROADS:
            continue
        spans = [(*(f.get('between') or (0, 1)), 'tunnel' if 'is_tunnel' in f['values'] else 'bridge') for f in r['road_flags'] or [] if {'is_tunnel', 'is_bridge'} & set(f['values'])]
        cut = sorted({0.0, 1.0, *(v for s in spans for v in s[:2])})
        for a, b in zip(cut, cut[1:]):
            what = next((k for s, e, k in spans if s <= (a + b) / 2 <= e), None)
            if what == 'tunnel' or b - a < 1e-6:
                continue
            pts = [p for p in shapely.ops.substring(o, a, b, normalized=True).simplify(2.5).coords if inside(*p)]
            if len(pts) > 1:
                roads.append([len(pts), round(2 * w) + 256 * (what == 'bridge')] + [round(v) for p in pts for v in p])

    places = []
    for r in read('base', 'land', ['names', 'elevation'], pc.field('class').isin(['peak', 'volcano']), 'wide'):
        c = frame(r['geometry']).centroid
        if r['names']:
            places.append([r['names']['primary'], 'peak', round(c.x), round(c.y), r['elevation'] or 0])
    for r in read('divisions', 'division', ['names', 'population', 'subtype'], pc.field('subtype') == 'locality', 'wide'):
        c = frame(r['geometry']).centroid
        if r['names']:
            places.append([r['names']['primary'], 'village', round(c.x), round(c.y), r['population'] or 0])
    with open(f'{OUT}/town.json', 'w') as f:
        json.dump(dict(homes=homes, roads=roads, places=places), f)
    print('  houses', len(homes), 'roads', len(roads), 'named places', len(places))


JOBS = dict(ground=ground, survey=survey, sat=sat, cover=cover, town=town)
DONE = dict(ground='sources.json', survey='survey.npy', sat='sat.json', cover='cover.npy', town='town.json')  # the last file that each one writes
place = [R['home'], HALF]
ASKED = dict(ground=place, survey=[place, HILL, R.get('surveys')], sat=[place, R['when']], cover=place, town=[place, spots, R.get('houses')])  # what each one depends on
was = json.load(open(f'{OUT}/asked.json')) if os.path.exists(f'{OUT}/asked.json') else {}
for name, job in JOBS.items():
    if name in sys.argv[2:] or was.get(name) != ASKED[name] or not os.path.exists(f'{OUT}/{DONE[name]}'):
        t = time.time()
        print(name, flush=True)
        job()
        was[name] = ASKED[name]
        with open(f'{OUT}/asked.json', 'w') as f:
            json.dump(was, f)
        print(f'  {time.time() - t:.0f} s', flush=True)

# ---------- 2. The ground ----------
raw = {k: np.load(f'{OUT}/{k}.npy') for k in RAW}


def at(a, box, x, z, order=1):
    x0, z0, _, _, s = RAW[box]
    return nd.map_coordinates(a, [(z - z0) / s, (x - x0) / s], order=order, mode='nearest')


def points(x0, z0, nx, nz, s):
    return np.meshgrid(x0 + s * np.arange(nx), z0 + s * np.arange(nz))


def mean(a, src, dst):
    k = dst / src
    return nd.gaussian_filter(a, 0.42 * k) if k > 1.3 else a


hx, hz = points(*RAW['survey'])
hill = at(raw['ground'], 'ground', hx, hz, 3)
plain = hill.copy()
for a in raw['survey'][::-1]:  # the best survey comes last, over the others
    known = np.isfinite(a)
    inner = np.clip(nd.distance_transform_edt(np.pad(known, 1))[1:-1, 1:-1] * 2 / 60 - 0.05, 0, 1)
    hill = np.where(inner > 0, hill + inner * (np.where(known, a, 0) - hill), hill)
if len(raw['survey']):
    d = np.abs(hill - plain)
    print(f'the surveys change the hill by {np.median(d):.1f} m in the middle, {np.percentile(d, 99):.0f} m at most places, {d.max():.0f} m at one')


def spot(a, x, z):
    return at(a, 'survey', np.atleast_1d(np.asarray(x, 'f8')), np.atleast_1d(np.asarray(z, 'f8')))


def step_(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# The run of each launch: one even slope down the way it faces, level behind, joined to the ground round it. Each field: a plane
RUN = 16  # m
report = []
for key, s in SITES.items():
    x, z = s['start']
    a = math.radians(s['face'])
    dx, dz = math.sin(a), -math.cos(a)
    u, v = (hx - x) * dx + (hz - z) * dz, (hz - z) * dx - (hx - x) * dz
    y0 = float(spot(hill, x, z)[0])
    fall = (y0 - float(spot(hill, x + 45 * dx, z + 45 * dz)[0])) / 45
    steep = min(0.5, max(0.27, fall))
    run = y0 - steep * np.clip(u, 0, None) + 0.0 * v
    w = (1 - step_(9, 24, np.abs(v))) * step_(-26, -12, u) * (1 - step_(RUN, RUN + 16, u))
    hill = hill + w * (run - hill)
    way = np.arange(0, 1500, 10.0)
    line = spot(hill, x + way * dx, z + way * dz)
    low = np.nonzero((y0 + 2 - way / 6 < line) & (way > 25))[0]  # where a poor glide, straight out, meets the ground
    out = f'{way[low[0]]:.0f} m out, {y0 - line[low[0]]:.0f} m down' if len(low) else 'over 1500 m out'
    report.append(f'{key}: {y0:.0f} m, the ground falls {fall:.2f} over the first 45 m (the run is made {steep:.2f}), {y0 - line[:61].min():.0f} m within 600 m; a glide of 6 straight out meets the ground {out}')
    for f in s.get('fields', [s['field']]):
        F = FIELDS[f]
        far = math.hypot(F['x'] - x, F['z'] - z)
        drop = y0 - float(spot(hill, F['x'], F['z'])[0])
        report.append(f"   to {F['name']}: {far:.0f} m away, {drop:.0f} m down" + (f', glide {far / drop:.1f}' if drop > 5 else ''))
for F in FIELDS:
    d = np.hypot(hx - F['x'], hz - F['z'])
    on = d < F['r']
    A = np.stack([hx[on], hz[on], np.ones(on.sum())], 1)
    (gx, gz, c), *_ = np.linalg.lstsq(A, hill[on], rcond=None)
    flat = gx * hx + gz * hz + c
    report.append(f"field {F['name']}: {gx * F['x'] + gz * F['z'] + c:.0f} m, slope {100 * math.hypot(gx, gz):.1f}%, off the level by up to {np.abs(hill[on] - flat[on]).max():.1f} m (made even)")
    hill = hill + (1 - step_(F['r'], F['r'] + 30, d)) * (flat - hill)

# The hill goes into the 10 m ground of the whole map
best = raw['ground'].copy()
x0, z0, nx, nz, _ = RAW['survey']
i, j = (x0 + HALF) // 10, (z0 + HALF) // 10
small = mean(hill, 2, 10)[::5, ::5]
best[j : j + small.shape[0], i : i + small.shape[1]] = small

GRIDS = {  # name: x0, z0, points across, points down, step, unit of height, file
    'wide': (-40960, -40960, 513, 513, 160, 2, ''),
    'base': (-HALF, -HALF, HALF // 20 + 1, HALF // 20 + 1, 40, 1, ''),
    'fine': (FINE[0], FINE[1], (FINE[2] - FINE[0]) // 20 + 1, (FINE[3] - FINE[1]) // 20 + 1, 20, 0.5, '_fine'),
    'hill': (HILL[0], HILL[1], (HILL[2] - HILL[0]) // 10 + 1, (HILL[3] - HILL[1]) // 10 + 1, 10, 0.25, ''),
}
snap = lambda v, s: round(v / s) * s
for n, F in enumerate(FIELDS):
    m = snap(F['r'] + 110, 5)
    GRIDS[f'field{n}'] = (snap(F['x'], 5) - m, snap(F['z'], 5) - m, 2 * m // 5 + 1, 2 * m // 5 + 1, 5, 0.05, '')
for n, s in enumerate(SITES.values()):
    GRIDS[f'launch{n}'] = (snap(s['start'][0], 4) - 260, snap(s['start'][1], 4) - 260, 131, 131, 4, 0.05, '')


def heights(name):
    g = GRIDS[name]
    x, z = points(*g[:5])
    if name == 'wide':
        return at(mean(raw['wide'], 40, 160), 'wide', x, z)
    if g[4] < 10:
        return at(mean(hill, 2, g[4]), 'survey', x, z)
    return at(mean(best, 10, g[4]), 'ground', x, z)


LOW = math.floor(min(raw['wide'].min(), best.min())) - 20


def pack(a, x0, z0, step, unit, off, bytes_=1):
    v = np.clip(np.round((a - off) / unit), 0, 256**bytes_ - 1).astype('<u2' if bytes_ == 2 else 'u1')
    return dict(x0=x0, z0=z0, nx=a.shape[1], nz=a.shape[0], step=step, unit=unit, off=off, cells=dict(raw=base64.b64encode(v.tobytes()).decode(), w=a.shape[1], bytes=bytes_))


data = {'': {}, '_fine': {}}
for name, (x0, z0, nx, nz, s, unit, file) in GRIDS.items():
    h = heights(name)
    off = LOW if unit >= 0.25 else math.floor(h.min()) - 5
    data[file][name] = pack(h if name == 'wide' else nd.spline_filter(h, order=2, mode='mirror'), x0, z0, s, unit, off, 2)

# ---------- 3. Colours and cover ----------
LIGHT, TINT = 0.125, 0.1
SKY = json.load(open(f'{OUT}/sat.json'))


def unlit(bands, h, step):
    """The reflectance without the sun's light and shade; ground that lay in the dark takes the colour of the lit ground round it (tools/dolomites/make-data.py)"""
    az, el = np.radians(SKY['sun'])
    sx, sy, sz = np.sin(az) * np.cos(el), np.sin(el), -np.cos(az) * np.cos(el)
    gz, gx = np.gradient(h, step)
    cos = np.clip((-gx * sx + sy - gz * sz) / np.sqrt(1 + gx * gx + gz * gz), 0, 1)
    dark = cos < 0.28
    for k in range(1, int(600 / step) + 1):
        dark |= nd.shift(h, (np.cos(az) * k, -np.sin(az) * k), order=0, mode='nearest') > h + np.tan(el) * step * k + 4
    dark = nd.binary_dilation(dark)
    light = 0.4 + 0.6 * cos / sy
    sure = ~nd.binary_dilation(dark, iterations=2) & (cos > 0.45)
    out = []
    for b in bands:
        b = np.minimum(b / np.clip(light, 0.55, 1.3), 1)
        fill, weight = 0, 1e-9
        for wide in (60, 200, 700):
            g = nd.gaussian_filter(sure.astype('f4'), wide / step)
            k = 0.02 ** (wide / 200)
            fill, weight = fill + nd.gaussian_filter(np.where(sure, b, 0), wide / step) * k, weight + g * k
        out.append(np.where(dark, fill / weight, b))
    return np.array(out)


def reflect(a):
    for b in a:  # (a hole between two pictures takes its neighbour's colour)
        hole = np.isnan(b)
        if hole.any():
            b[:] = b[tuple(nd.distance_transform_edt(hole, return_distances=False, return_indices=True))]
    a = np.maximum(a, 30) / 10000
    return np.maximum(a - 0.1, 0.004) if np.percentile(a[2], 1) > 0.095 else a  # (some copies keep the 1000 that newer pictures have on top)


clear = {'sat': unlit(reflect(raw['sat']), best, 10), 'satwide': reflect(raw['satwide'])}
COLOURS = {'base': ('sat', 40), 'wide': ('satwide', 320), 'hill': ('sat', 10), 'fine': ('sat', 20)}
for name, (src, s) in COLOURS.items():
    x0, z0, nx, nz, g, _, file = GRIDS[name]
    x, z = points(x0, z0, (nx - 1) * g // s + 1, (nz - 1) * g // s + 1, s)
    r, g, b = (at(mean(clear[src][k], RAW[src][4], s), src, x, z) for k in range(3))
    data[file][name + 'Light'] = pack(np.log2(np.clip(g, 0.012, 0.9)), x0, z0, s, LIGHT, -6.5)
    for band, word, off in ((r, 'Red', -1.5), (b, 'Blue', -2.5)):
        data[file][name + word] = pack(nd.gaussian_filter(np.log2(np.maximum(band, 0.004) / np.maximum(g, 0.004)), 1)[::2, ::2], x0, z0, 2 * s, TINT, off)
    Image.fromarray((np.clip(np.stack([r, g, b], -1) * 1.9, 0, 1) ** (1 / 2.2) * 255).astype('u1')).save(f'{OUT}/check-{name}.png')

KIND = dict(bare=0, grass=1, trees=2, built=3, water=4, scrub=5, snow=6)
kind = np.full(raw['cover'].shape, KIND['grass'], 'u1')
for k, v in {10: 'trees', 95: 'trees', 20: 'scrub', 50: 'built', 60: 'bare', 70: 'snow', 80: 'water'}.items():
    kind[raw['cover'] == k] = KIND[v]
for name, s in {'base': 40, 'hill': 10, 'fine': 20}.items():
    x0, z0, nx, nz, g, _, file = GRIDS[name]
    x, z = points(x0, z0, (nx - 1) * g // s + 1, (nz - 1) * g // s + 1, s)
    share = np.stack([at(mean((kind == v).astype('f4'), 10, s), 'cover', x, z) for v in range(len(KIND))])
    data[file][name + 'Kind'] = pack(share.argmax(0), x0, z0, s, 1, 0)
    print(name, {n: round(100 * float((share.argmax(0) == v).mean()), 1) for n, v in KIND.items()})

# ---------- 4. Houses, roads, names ----------
T = json.load(open(f'{OUT}/town.json'))
b64 = lambda v, t: base64.b64encode(np.array(v, dtype='i8').astype(t).tobytes()).decode()
H = T['homes']
TOWN = dict(
    n=len(H),
    first=min(PHONE_HOUSES, len(H)),
    at=b64([h[:2] for h in H], '<i2'),
    rest=b64([h[2:] for h in H], 'u1'),
    roads=b64([v for r in T['roads'] for v in r], '<i2'),
    lifts='',
    falls='',
)
far = lambda p: math.hypot(p[2], p[3])


def height_at(x, z):
    return float(at(best, 'ground', np.array([x]), np.array([z]))[0]) if max(abs(x), abs(z)) < HALF else float(at(raw['wide'], 'wide', np.array([x]), np.array([z]))[0])


def chosen(kind, worth, most, apart):
    out = []
    for p in sorted((p for p in T['places'] if p[1] == kind), key=worth, reverse=True):
        if len(out) < most and all(math.hypot(p[2] - q[2], p[3] - q[3]) > apart for q in out):
            out.append([p[0], kind, p[2], p[3], round(height_at(p[2], p[3])), 1 if len(out) < 3 else 2])
    return out


PLACES = chosen('peak', lambda p: height_at(p[2], p[3]) - LOW - 0.03 * far(p), 9, 3500) + chosen('village', lambda p: p[4] ** 0.5 / (1 + far(p) / 9000), 7, 3000)

# ---------- 5. The files ----------
usgs = json.load(open(f'{OUT}/sources.json'))['usgs']
CREDIT = ' · '.join(
    ['Ground: ' + ('U.S. Geological Survey, 3DEP; ' if usgs else '') + ''.join(c + '; ' for c in R.get('surveyCredits', [])) + 'Copernicus DEM']
    + [f"Colors: contains modified Copernicus Sentinel data {SKY['day'][:4]}", 'Land cover: ESA WorldCover 2021', 'Houses and roads: © OpenStreetMap contributors, Overture Maps Foundation']
)
for file, grids in data.items():
    name = KEY + file.replace('_', '-') + '-data.js'
    with open(os.path.join(MADE, name), 'w') as f:
        f.write(f'''/* {R['title']}: map data{', the finer ground that a phone does without' if file else ''}. Made by tools/mapmaker/make.py from {KEY}.js: do not edit by hand (docs/MAP-MAKER.md says what each grid is).
   The frame: metres, x to the east, z to the south, 0,0 at {LAT} N, {LON} E. A cell v means off + v * unit. Packed by tools/pack-map-data.cjs, read by SW.unpack.
   Satellite picture of {SKY['day']}. {CREDIT}. Terms: open-data/LICENSE-DATA.md.
   Uses: util/unpack.js. Used by: world/worlds/made-ground.js, made-site.js. */
''')
        if not file:
            f.write(f'SW.made_{KEY}_town = {json.dumps(TOWN)};\nSW.made_{KEY}_facts = {json.dumps(dict(places=PLACES, credit=CREDIT, top=round(float(max(raw["wide"].max(), best.max())))), ensure_ascii=False)};\n')
        f.write(f'SW.made_{KEY}{file} = SW.unpack({json.dumps(grids)});\n')
names = [os.path.join(MADE, KEY + e + '-data.js') for e in ('', '-fine')]
print(subprocess.run(['node', os.path.join(ROOT, 'tools/pack-map-data.cjs'), *names], check=True, capture_output=True, text=True).stdout.strip())


def skyline(key, s):
    """The menu's picture of a site: the real skyline behind the launch as it stands over the field, in the menu's print colours"""
    F = FIELDS[s['field']]
    a = math.radians(s['face'])
    ex, ez = F['x'] + 500 * math.sin(a), F['z'] - 500 * math.cos(a)
    eye = height_at(ex, ez) + 15
    ways = a + math.pi + np.radians(np.linspace(-50, 50, 61))
    layers, top = [], 0.01
    for near, end, step in ((5000, 38000, 200), (1300, 5000, 50), (100, 1300, 10)):
        d = np.arange(near, end, step)[:, None]
        x, z = ex + d * np.sin(ways), ez - d * np.cos(ways)
        h = np.where(np.maximum(abs(x), abs(z)) < HALF, at(best, 'ground', x, z), at(raw['wide'], 'wide', x, z))
        rise = ((h - eye) / d).max(0)
        top = max(top, rise.max())
        layers.append(rise)
    out = []
    for rise, colour, foot in zip(layers, ('#a88755', '#3f7350', '#8c2a1f'), (78, 86, 96)):
        y = foot - np.clip(rise, 0, None) * 62 / top
        out.append(f'<path fill="{colour}" d="M0 120' + ''.join(f'L{4 * i} {v:.1f}' for i, v in enumerate(y)) + 'L240 120Z"/>')
    with open(os.path.join(ROOT, f'src/ui/pictures/rack-{key}.svg'), 'w') as f:
        f.write(f'''<!-- {s['name']}: the real skyline, drawn by tools/mapmaker/make.py. Used by card-rack.css. -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120" preserveAspectRatio="xMidYMid slice">
 <circle cx="190" cy="26" r="17" fill="#dfa54e"/>
 {(chr(10) + ' ').join(out)}
 <path fill="#dfa54e" d="M0 102Q70 92 130 100T240 98V120H0Z"/>
 <g transform="translate(20 14) rotate(4)">
 <path d="M0 17L32 1 68 18 33 10Z" fill="#181613"/><path fill="#efe6cf" d="M15 12L32 3 30 9Z"/>
 <path d="M32 9v9l-5 4h9M26 19l13 1" fill="none" stroke="#181613" stroke-width="2"/>
 </g>
</svg>
''')


for key, s in SITES.items():
    skyline(key, s)
print('\n'.join(report))
print('places:', ', '.join(f'{p[0]} {p[4]} m' for p in PLACES))
for n in names:
    print(os.path.basename(n), round(os.path.getsize(n) / 1e6, 2), 'MB')
print('Look at', f'{OUT}/check-hill.png', 'and the others, then: npm run site-cards')
