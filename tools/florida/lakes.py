"""The lakes of the Florida map (docs/FLORIDA.md, "The lakes"): real outlines, and only those that hold water.
     python3 -m venv tmp/fl/v && tmp/fl/v/bin/pip install geopandas pyogrio shapely rasterio scipy
     node tools/pack-map-data.cjs --raw src/world/worlds/florida-data.js      (the land cover, so that this can read it)
     tmp/fl/v/bin/python tools/florida/lakes.py                               (downloads 600 MB into tmp/fl the first time; then a minute)
     node tools/pack-map-data.cjs src/world/worlds/florida-data.js
     npm run site-cards                                                       (records the new file sizes)
   Writes src/world/worlds/florida-lakes-data.js, and takes the water out of the land cover in florida-data.js, which was a guess on a 30 m grid.

   Outlines: the National Hydrography Dataset (USGS). They are exact, but many were drawn years ago, and half of the small basins are dry grass.
   So each is held against the aerial photo of 2025 (NAIP, USDA), 5 m a point, where water is darker in infrared than in green:
     wet nearly all over    the outline, as it is
     wet in part, over 1 ha the wet part, as the photo shows it
     else                   no lake; from 1 ha on, marsh in the land cover
   Water that only the photo shows (new ponds, canals) is added where ESA's WorldCover of 2021 has water too.
   Water levels: the USGS 1/3 arc-second heights, which are flat over lakes. All data is free; WorldCover is CC BY 4.0.
   AREA is larger than today's map: it also holds the square that the real competition tasks need (19 km farther north, 6 km farther west).
   Lakes are cut along the edge of today's MAP, and the game leaves out those beyond it.
   To change what is kept: SMALLEST, WET, SIMPLE."""
import base64, glob, json, math, os, re, sys, time, urllib.request, warnings, zipfile
from concurrent.futures import ThreadPoolExecutor
import geopandas as gpd, numpy as np, pandas as pd, rasterio, shapely
from rasterio import features
from rasterio.transform import Affine
from rasterio.vrt import WarpedVRT
from rasterio.warp import Resampling, reproject
from scipy import ndimage

warnings.filterwarnings('ignore')
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
RAW = os.path.join(ROOT, 'tmp', 'fl')
OUT = os.path.join(ROOT, 'src', 'world', 'worlds', 'florida-lakes-data.js')
LAND = os.path.join(ROOT, 'src', 'world', 'worlds', 'florida-data.js')
BASINS = ['03080102', '03080101', '03090101', '03100101', '03100205', '03100206', '03100207', '03100208']
S3 = 'https://prd-tnm.s3.amazonaws.com/StagedProducts'
COVER_2021 = 'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N27W084_Map.tif'
STAC = 'https://planetarycomputer.microsoft.com/api/stac/v1/search'

SMALLEST = lambda km: 0.1 if km < 15 else 0.2  # ha, by the distance from the airfield
WET = lambda ha: 0.35 if ha < 0.5 else 0.5 if ha < 1 else 0.7  # the share that must be wet for the whole outline to count (a small one is half edge)
SIMPLE = lambda ha: 2 if ha < 1 else 3.5 if ha < 40 else 6  # m: points of an outline nearer than this to the line are left out
FIELD = (-520, -620, 480, 480)  # x0, z0, x1, z1: ponds with their middle in here belong to the airfield (florida.js)

# The frame of tools/florida/frame.mjs: metres, x east, z south
LAT0, LON0 = 28.5342, -81.8466
MAP = (-48000, -17000, 33920, 64920)  # x0, z0, x1, z1: today's map (BOX in frame.mjs, and florida-lakes.js)
AREA = (-54000, -36000, 33920, 64920)
X0, Z0, WIDE, DEEP = AREA[0], AREA[1], AREA[2] - AREA[0], AREA[3] - AREA[1]
MID = math.radians(LAT0 - (MAP[1] + MAP[3]) / 2 / 110850)
PER_LON, PER_LAT = 111412.84 * math.cos(MID) - 93.5 * math.cos(3 * MID), 111132.92 - 559.82 * math.cos(2 * MID)
BOX = (LON0 + X0 / PER_LON, LAT0 - (Z0 + DEEP) / PER_LAT, LON0 + (X0 + WIDE) / PER_LON, LAT0 - Z0 / PER_LAT)
grid = lambda step: Affine(step / PER_LON, 0, BOX[0], 0, -step / PER_LAT, BOX[3])  # the map as a picture of degrees, `step` m a point


# ---------- Downloads ----------
def kept(name, make):
    path = os.path.join(RAW, name + '.npy')
    if not os.path.exists(path):
        print('fetching', name)
        np.save(path, make())
    return np.load(path, mmap_mode='r')


def basin(h):
    folder = os.path.join(RAW, 'nhd', h)
    if not glob.glob(folder + '/*.gpkg'):
        os.makedirs(folder, exist_ok=True)
        zipped = folder + '.zip'
        urllib.request.urlretrieve(f'{S3}/Hydrography/NHD/HU8/GPKG/NHD_H_{h}_HU8_GPKG.zip', zipped)
        zipfile.ZipFile(zipped).extractall(folder)
        os.remove(zipped)
    return gpd.read_file(glob.glob(folder + '/*.gpkg')[0], layer='NHDWaterbody', bbox=BOX)


def photo():  # red, green, blue, infrared, 5 m
    n, m, T = WIDE // 5, DEEP // 5, grid(5)
    found, url, ask = [], STAC, dict(collections=['naip'], bbox=BOX, datetime='2025-01-01/2025-12-31', limit=250)
    while url:
        got = json.load(urllib.request.urlopen(urllib.request.Request(url, json.dumps(ask).encode(), {'Content-Type': 'application/json'})))
        found += [(f['properties']['datetime'], f['assets']['image']['href'], f['bbox']) for f in got['features']]
        more = [l for l in got['links'] if l['rel'] == 'next']
        url, ask = (more[0]['href'], more[0].get('body', ask)) if more else (None, None)
    M = np.zeros((4, m, n), np.uint8)

    def one(o):
        _, u, (w, s, e, t) = o
        c0, c1 = max(0, int((w - T.c) / T.a) - 8), min(n, int((e - T.c) / T.a) + 8)
        r0, r1 = max(0, int((t - T.f) / T.e) - 8), min(m, int((s - T.f) / T.e) + 8)
        if c1 <= c0 or r1 <= r0:
            return
        for k in range(4):
            try:
                with rasterio.open(u, overview_level=3) as src, WarpedVRT(
                    src, crs='EPSG:4326', transform=T * Affine.translation(c0, r0), width=c1 - c0, height=r1 - r0,
                    resampling=Resampling.bilinear, nodata=0, src_nodata=0) as v:
                    a = v.read()
                there = a.any(0)
                M[:, r0:r1, c0:c1][:, there] = a[:, there]
                return
            except rasterio.errors.RasterioIOError:
                time.sleep(2)
        raise OSError(u)

    with ThreadPoolExecutor(16) as pool:
        list(pool.map(one, sorted(found, reverse=True)))  # (the spring's photos last, on top)
    return M


def heights():  # m, 10 m a point
    shape = (DEEP // 10, WIDE // 10)
    D = np.full(shape, np.nan, np.float32)
    for t in ('n29w082', 'n29w083', 'n28w082', 'n28w083'):
        with rasterio.open(f'{S3}/Elevation/13/TIFF/current/{t}/USGS_13_{t}.tif') as s:
            d = np.full(shape, np.nan, np.float32)
            reproject(rasterio.band(s, 1), d, dst_transform=grid(10), dst_crs='EPSG:4269', dst_nodata=np.nan, resampling=Resampling.bilinear)
        D = np.where(np.isnan(D), d, D)
    return D


def water2021():  # 10 m a point
    shape = (DEEP // 10, WIDE // 10)
    w = np.zeros(shape, np.uint8)
    with rasterio.open(COVER_2021) as s:
        reproject(rasterio.band(s, 1), w, dst_transform=grid(10), dst_crs='EPSG:4326', resampling=Resampling.nearest)
    return w == 80


os.makedirs(RAW, exist_ok=True)
with ThreadPoolExecutor(8) as pool:
    nhd = pd.concat(pool.map(basin, BASINS)).drop_duplicates('permanent_identifier')
rgbn, dem, was = kept('photo5', photo), kept('heights10', heights), kept('wet2021', water2021)

# ---------- Which hold water ----------
SHAPE, AT = (DEEP // 5, WIDE // 5), Affine(5, 0, X0, 0, 5, Z0)
green, infra = rgbn[1].astype(np.int16), rgbn[3].astype(np.int16)
wet = green > infra
nhd = nhd[nhd.ftype.isin([390, 436])]  # lakes and ponds, reservoirs and pits
shapes = [
    p
    for g in shapely.force_2d(nhd.geometry.values)
    for p in shapely.get_parts(shapely.intersection(
        shapely.make_valid(shapely.transform(g, lambda a: np.c_[(a[:, 0] - LON0) * PER_LON, (LAT0 - a[:, 1]) * PER_LAT])),
        shapely.box(*AREA)))
    if p.geom_type == 'Polygon'
]  # fmt: skip
ids = features.rasterize(zip(shapes, range(1, len(shapes) + 1)), SHAPE, transform=AT, dtype=np.int32)
size = len(shapes) + 1
every = np.maximum(1, np.bincount(ids.ravel(), minlength=size))
share = np.bincount(ids.ravel(), wet.ravel(), size) / every
roof = np.bincount(ids.ravel(), (infra > 150).ravel(), size) / every > 0.4  # as bright as that is concrete: many a pond has been built over


def outlines(mask, smallest):  # the patches of a mask, 5 m a point, as smooth outlines
    for g, v in features.shapes(mask.astype(np.uint8), mask, transform=AT):
        p = shapely.Polygon(g['coordinates'][0], [h for h in g['coordinates'][1:] if shapely.Polygon(h).area > 600])
        if p.area >= smallest * 1e4:
            yield from (q for q in shapely.get_parts(p.simplify(4).buffer(6).buffer(-12).buffer(6)) if q.area >= smallest * 1e4)


lakes, dry, partly = [], [], np.zeros(size, bool)
km = lambda p: math.hypot(p.centroid.x, p.centroid.y) / 1000
for k, p in enumerate(shapes, 1):
    ha = p.area / 1e4
    if roof[k] and ha < 3:
        continue
    if share[k] >= WET(ha):
        lakes.append(p)
    else:
        partly[k] = ha >= 1 and share[k] > 0.08
        if ha >= 1:
            dry.append(p)
whole = len(lakes)
part = ndimage.binary_opening(ndimage.binary_closing(wet & partly[ids], iterations=2), iterations=2)
lakes += outlines(part, 0.2)
parts = len(lakes) - whole
new = wet & (infra < 150) & was.repeat(2, 0).repeat(2, 1) & ~ndimage.binary_dilation(ids > 0, iterations=1)
lakes += outlines(ndimage.binary_opening(new), 0.2)
print(f'{len(shapes)} outlines: {whole} full of water, {parts} pieces of partly wet ones, {len(lakes) - whole - parts} only in the photo, {len(dry)} of 1 ha and more (partly) dry')


def inside(c, b):
    return b[0] < c.x < b[2] and b[1] < c.y < b[3]


lakes = [p for p in lakes if p.area / 1e4 >= SMALLEST(km(p)) and not inside(p.centroid, FIELD)]
lakes = [p.simplify(SIMPLE(p.area / 1e4)) for p in lakes]
lakes = [r for p in lakes for r in ([p] if shapely.box(*MAP).contains(p) else [p.intersection(shapely.box(*MAP)), p.difference(shapely.box(*MAP))])]
lakes = [q for p in lakes for q in shapely.get_parts(p) if q.geom_type == 'Polygon' and q.area > 500]
lakes.sort(key=lambda p: -p.area)  # big ones first: the small ones can be left out far away
ids = features.rasterize(zip(lakes, range(1, len(lakes) + 1)), SHAPE, transform=AT, dtype=np.int32)


# ---------- Level and colour ----------
def tone(r, g, b):  # 0 dark, as most are; 1 green; 2 turquoise; 3 brown. Grey is the sky in the water
    hi, lo = max(r, g, b), min(r, g, b)
    if hi - lo < 0.16 * hi or hi < 75:
        return 0
    if b >= r * 1.25 and g >= r * 1.25 and g > 85 and b < g * 1.25:
        return 2
    return 3 if r >= g * 0.98 and r > b * 1.15 else 1 if g > b * 1.1 else 0


spots = ndimage.find_objects(ids)
levels, tones = [], []
for k, p in enumerate(lakes, 1):
    c = p.representative_point()
    s = spots[k - 1] if k <= len(spots) else None
    if s is None:
        levels.append(float(dem[int((c.y - Z0) / 10), int((c.x - X0) / 10)]))
        tones.append(0)
        continue
    step = 1 + int(p.area / 4e6)
    s = tuple(slice(q.start, q.stop, step) for q in s)
    on = ids[s] == k
    if not on.any():
        s = tuple(slice(q.start, q.stop) for q in spots[k - 1])
        on = ids[s] == k
    j, i = np.nonzero(on)
    levels.append(float(np.median(dem[(s[0].start + j * s[0].step) // 2, (s[1].start + i * s[1].step) // 2])))
    tones.append(tone(*(np.median(rgbn[c][s][on]) for c in range(3))))
print('tones', np.bincount(tones), 'levels', min(levels), max(levels))

# ---------- The file ----------
"""One chain of whole numbers, each in bytes of 7 bits, lowest first, the top bit set when more follow; signed ones as 2n or -2n - 1.
   Each lake: rings * 4 + tone, the level in 0.25 m, then each ring: its number of points, and the steps from point to point, m
   (the first from the first point of the lake before)."""
out = bytearray()


def put(n):
    while n > 127:
        out.append(n & 127 | 128)
        n >>= 7
    out.append(n)


signed = lambda n: put(2 * n if n >= 0 else -2 * n - 1)
last, points = (0, 0), 0
order = sorted(range(len(lakes)), key=lambda k: (-int(math.log2(lakes[k].area)), lakes[k].centroid.x // 4000, lakes[k].centroid.y))  # neighbours in turn
for k in order:
    rings = [[(round(x), round(z)) for x, z in r.coords[:-1]] for r in (lakes[k].exterior, *lakes[k].interiors)]
    rings = [[q for i, q in enumerate(r) if q != r[i - 1]] for r in rings]
    rings = [r for i, r in enumerate(rings) if len(r) > 2]
    put(len(rings) * 4 + tones[k])
    put(max(0, round(levels[k] * 4)))
    at, first = last, None
    for r in rings:
        put(len(r))
        points += len(r)
        for x, z in r:
            signed(x - at[0])
            signed(z - at[1])
            at = (x, z)
            first = first or at
    last = first
text = base64.b64encode(bytes(out)).decode()
open(OUT, 'w').write(f"""/* Central Florida: {len(lakes)} lakes and ponds, {points} points. Made by tools/florida/lakes.py, which says how to make it again and how the
   numbers are packed (docs/FLORIDA.md, "The lakes"). Roughly the biggest first.
   Outlines: National Hydrography Dataset, USGS; aerial photo of 2025, NAIP, USDA. Levels: USGS 3D Elevation Program. All public domain.
   Checked against ESA WorldCover 2021 (CC BY 4.0): contains modified Copernicus Sentinel data processed by the ESA WorldCover consortium.
   Used by: world/worlds/florida-lakes.js. */
'use strict';
SW.floridaLakesData = {{ count: {len(lakes)}, packed: '{text}' }};
""")
print(len(lakes), 'lakes,', points, 'points,', len(text), 'bytes;', f'{sum(p.area for p in lakes) / 1e6:.0f} km2')
gpd.GeoDataFrame(dict(tone=tones, level=levels), geometry=lakes).to_file(os.path.join(RAW, 'lakes.gpkg'), driver='GPKG')  # (to look at)

# ---------- The land cover without its guessed water ----------
code = open(LAND).read()
head = code.index('"cover":')
raw = re.compile(r'"raw":"([^"]*)"').search(code, head)
if not raw:
    sys.exit('florida-data.js is packed: run pack-map-data.cjs --raw on it first. The land cover still has its old water')
cover = np.frombuffer(base64.b64decode(raw[1]), np.uint8).reshape(2049, 2049).copy()
water = cover == 4
near = ndimage.distance_transform_edt(water, return_distances=False, return_indices=True)
cover = cover[tuple(near)]
if water.any():
    marsh = features.rasterize(dry, (2049, 2049), transform=Affine(40, 0, MAP[0] - 20, 0, 40, MAP[1] - 20), dtype=np.uint8) > 0
    cover[marsh] = 3
print(f'land cover: {water.sum()} points of water taken out')
open(LAND, 'w').write(code[: raw.start(1)] + base64.b64encode(cover.tobytes()).decode() + code[raw.end(1) :])
