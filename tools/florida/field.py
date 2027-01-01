"""Makes the data of Paradise Airsports' landing field (docs/FLORIDA.md, "The field"): src/world/worlds/florida-field-data.js.
     pip install numpy scipy rasterio pyproj laspy lazrs
     python3 tools/florida/field.py && node tools/pack-map-data.cjs src/world/worlds/florida-field-data.js
   From: the 30 cm aerial photo of 17 May 2025 (USDA NAIP) and the laser survey of 2018 (USGS 3DEP, point cloud FL_Peninsular_Lake_2018), both US
   government, public domain. The downloads (some 400 MB) are kept in tmp/fl. Behind a proxy: set CURL_CA_BUNDLE and SSL_CERT_FILE to its certificates.
   The frame is the map's own (frame.mjs): metres, x east, z south, 0,0 the middle of the airfield, north up.
   What comes out:
     light  how light the ground is, every 2.5 m over NEAR (the game's near ground, point for point): (r + g + b) / 3, sRGB / 4, with trees, shadows, roofs
            and parked things painted out with the grass beside them
     tint   its tint every 5 m there, two grids: 32 + (r - light) / 2 and 32 + (b - light) / 2
     wide   the whole colour every 10 m over the square of 1.5 km, three grids (r, g, b: sRGB / 4)
     woods  how high the treetops stand, every 5 m over that square, in half metres (0: no wood there, or single trees only)
     trees  single trees and the edges of the woods, inside NEAR: [x, z, height, crown's radius], m; all in one list
     ponds  shore lines of the field's two ponds: [x, z, x, z, ...]
   To change it: the numbers at the top. --pictures also writes tmp/fl/field-*.png to check by. """
import base64, io, json, math, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import rasterio
from rasterio import features
from rasterio.transform import from_origin
from rasterio.windows import from_bounds
from pyproj import Transformer
from scipy import ndimage as nd

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
RAW = os.path.join(ROOT, 'tmp', 'fl')
OUT = os.path.join(ROOT, 'src', 'world', 'worlds', 'florida-field-data.js')
PHOTO = 'https://naipeuwest.blob.core.windows.net/naip/v002/fl/2025/fl_030cm_2025/28081/m_2808126_sw_17_030_20250517.tif'
POINTS = 'https://s3-us-west-2.amazonaws.com/usgs-lidar-public/FL_Peninsular_Lake_2018/'
HALF = 750  # m: half the square
NEAR = dict(x0=-500, z0=-620, nx=377, nz=433, step=2.5)  # = `near` in worlds/florida-field.js
S = 0.5  # m: the grid that all of it is worked out on
LON, LAT = -81.8466, 28.5342
# The open water of the two ponds whose middle lies on the field's ground: a point in each, m
PONDS = [(305, -30), (-265, -480)]
# Highway 33 as the photo has it and as the map draws it (SW.floridaRoads): painted out here, or there would be two beside each other
HIGHWAY = [[(-487, -760), (-487, -390), (-484, -300), (-473, -237), (-462, -198), (-423, -102), (-320, 132), (-169, 461), (-40, 760)],
           [(-487, -760), (-485, -381), (-471, -225), (-41, 760)]]
TREES = 1100  # at most
# Photo to game: the haze taken off, then each channel's strength, so that the mown grass comes out as the game's dry pasture
HAZE, GAIN = np.array([44, 52, 50.0]), np.array([1.04, 1.12, 0.94])

mid = math.radians(LAT - ((-17000 + 64920) / 2) / 110850)  # as in frame.mjs
PER_LON = 111412.84 * math.cos(mid) - 93.5 * math.cos(3 * mid)
PER_LAT = 111132.92 - 559.82 * math.cos(2 * mid)
R, K = 6378137, 1 / math.cos(math.radians(LAT))
MX, MY = R * math.radians(LON), R * math.log(math.tan(math.pi / 4 + math.radians(LAT) / 2))


def points():
    """Every laser point of the square: x, z (the frame), height, class."""
    keep = os.path.join(RAW, 'field-points.npy')
    if os.path.exists(keep):
        return np.load(keep)
    get = lambda p: urllib.request.urlopen(POINTS + p, timeout=90).read()
    import laspy
    b, h = json.loads(get('ept.json'))['bounds'], (HALF + 12) * K
    box, wide = (MX - h, MY - h, MX + h, MY + h), b[3] - b[0]

    def hit(key):
        d, x, y, _ = map(int, key.split('-'))
        s = wide / 2**d
        return b[0] + x * s < box[2] and b[0] + (x + 1) * s > box[0] and b[1] + y * s < box[3] and b[1] + (y + 1) * s > box[1]

    keys, todo = {}, ['0-0-0-0']
    while todo:
        for key, n in json.loads(get(f'ept-hierarchy/{todo.pop()}.json')).items():
            if hit(key):
                todo.append(key) if n == -1 else keys.update({key: n})

    def one(key):
        L = laspy.read(io.BytesIO(get(f'ept-data/{key}.laz')))
        x, y = np.array(L.x), np.array(L.y)
        m = (x > box[0]) & (x < box[2]) & (y > box[1]) & (y < box[3])
        lat = np.degrees(2 * np.arctan(np.exp(y[m] / R)) - math.pi / 2)
        return np.stack([np.degrees((x[m] - MX) / R) * PER_LON, (LAT - lat) * PER_LAT, np.array(L.z)[m], np.array(L.classification)[m]], 1).astype('f4')

    with ThreadPoolExecutor(12) as pool:
        P = np.concatenate(list(pool.map(one, [k for k in keys if keys[k] > 0])))
    np.save(keep, P)
    return P


os.makedirs(RAW, exist_ok=True)
n = int(2 * HALF / S)
c = -HALF + (np.arange(n) + 0.5) * S
X, Z = np.meshgrid(c, c)

# ---------- The photo in the frame ----------
with rasterio.open(PHOTO) as src:
    E, N = Transformer.from_crs(4326, src.crs, always_xy=True).transform(LON + X / PER_LON, LAT - Z / PER_LAT)
    win = from_bounds(E.min() - 2, N.min() - 2, E.max() + 2, N.max() + 2, src.transform).round_offsets().round_lengths()
    keep = os.path.join(RAW, 'field-photo.npy')
    if not os.path.exists(keep):
        np.save(keep, src.read(window=win))
    raw, t = np.load(keep).astype('f4'), src.window_transform(win)
py, px = (N - t.f) / t.e - 0.5, (E - t.c) / t.a - 0.5
rgb = np.stack([nd.map_coordinates(nd.gaussian_filter(raw[i], 0.6), [py, px], order=1, mode='nearest') for i in range(4)], -1)

# ---------- The laser points ----------
P = points()
i, j = ((P[:, 0] + HALF) / S).astype(int), ((P[:, 1] + HALF) / S).astype(int)
ok = (P[:, 0] > -HALF) & (P[:, 1] > -HALF) & (i < n) & (j < n) & (P[:, 2] > 5) & (P[:, 2] < 90)
at, h, kind = (j * n + i)[ok], P[ok, 2], P[ok, 3]
ground = np.full(n * n, np.inf, 'f4')
m = np.isin(kind, (2, 9))
np.minimum.at(ground, at[m], h[m])
ground = ground.reshape(n, n)
ground = nd.gaussian_filter(ground[tuple(nd.distance_transform_edt(~np.isfinite(ground), return_distances=False, return_indices=True))], 2)
over = h - ground.ravel()[at]
top = np.zeros(n * n, 'f4')
m = (kind == 1) & (over < 32)
np.maximum.at(top, at[m], over[m])
top = top.reshape(n, n)
roof = np.zeros(n * n, bool)
roof[at[kind == 6]] = True
roof = nd.binary_dilation(nd.binary_closing(roof.reshape(n, n), iterations=2), iterations=3)

# ---------- What is a tree ----------
light = nd.gaussian_filter(rgb[..., :3].mean(-1), 2)  # (over 1 m)
green = rgb[..., 1] - (rgb[..., 0] + rgb[..., 2]) / 2
ndvi = (rgb[..., 3] - rgb[..., 0]) / (rgb[..., 3] + rgb[..., 0] + 1)
# wires, poles and wing tips are thin: a crown is not
body = nd.grey_opening(nd.grey_closing(top, 3), 5)
tree = (body > 2.2) & ~roof & (light < 118) & (nd.gaussian_filter(ndvi, 2) > 0.1)
tree = nd.binary_opening(tree, iterations=2)
high = np.where(tree, body, 0)

# ---------- The ponds ----------
dark = nd.binary_opening((light < 125) & (nd.gaussian_filter(ndvi, 3) < 0.02) & (nd.gaussian_filter(rgb[..., 2] - rgb[..., 0], 3) > 4) & ~roof, iterations=3)
L, _ = nd.label(dark)
ponds = []
T = from_origin(-HALF, HALF, S, S)  # (rasterio's y goes up: z = -y)
for x, z in PONDS:
    near = L[int((z + HALF) / S) - 30 : int((z + HALF) / S) + 30, int((x + HALF) / S) - 30 : int((x + HALF) / S) + 30]
    which = np.bincount(near[near > 0]).argmax()
    water = nd.gaussian_filter(nd.binary_fill_holes(nd.binary_closing(np.pad(L == which, 20), iterations=8))[20:-20, 20:-20].astype('f4'), 4) > 0.5
    ring = max((g['coordinates'][0] for g, v in features.shapes(water.astype('u1'), transform=T) if v), key=len)
    ring = np.array([(a, -b) for a, b in ring[:-1]])
    ring = ring[:: max(1, len(ring) // 400)]
    ring = nd.gaussian_filter1d(ring, 3, axis=0, mode='wrap')
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(np.r_[ring, ring[:1]], axis=0).T))]
    s = np.linspace(0, d[-1], int(d[-1] / 8), endpoint=False)  # a point every 8 m
    ring = np.stack([np.interp(s, d, np.r_[ring[:, a], ring[:1, a]]) for a in (0, 1)], 1)
    ponds.append([round(float(v), 1) for v in ring.ravel()])
    print(f'pond at {x}, {z}: {water.sum() * S * S / 1e4:.2f} ha, {len(ring)} points')

# ---------- The ground's colours, without what stands on it ----------
open_light = nd.median_filter(light[::8, ::8], 15).repeat(8, 0).repeat(8, 1)
shade = nd.binary_dilation((light < 0.82 * open_light) | ((top > 1.5) & (light < 118)), iterations=2) & ~nd.binary_dilation(dark, iterations=2)
things = nd.binary_dilation((top > 0.9) & ~tree, iterations=3) & (ndvi < 0.12)  # parked in 2018
bright = nd.binary_dilation(rgb[..., :3].min(-1) > 205, iterations=3)  # white roofs and campers of 2025
road = features.rasterize([({'type': 'LineString', 'coordinates': [(x, -z) for x, z in line]}, 1) for line in HIGHWAY], (n, n), transform=from_origin(-HALF, HALF, S, S))
road = nd.distance_transform_edt(road == 0) * S < 8
away = road | nd.binary_dilation(tree, iterations=4) | roof | shade | things | bright
flat = (rgb[..., :3] - HAZE) * GAIN
good = (~away & ~dark).astype('f4')
small = lambda a: a.reshape(n // 4, 4, n // 4, 4).mean((1, 3))  # (2 m is fine enough for this)
part, parts = small(good), [small(flat[..., a] * good) for a in range(3)]
fill, weight = np.zeros((n // 4, n // 4, 3), 'f4'), np.zeros((n // 4, n // 4, 1), 'f4')
for sigma in (1, 3, 10, 30):  # the grass beside it: from near by, or else from farther off
    w = nd.gaussian_filter(part, sigma)[..., None]
    v = np.stack([nd.gaussian_filter(q, sigma) for q in parts], -1) / np.maximum(w, 1e-6)
    k = (1 - weight) * np.clip(w * 6, 0, 1)
    fill, weight = fill + v * k, weight + k
fill = nd.gaussian_filter((fill / np.maximum(weight, 1e-6)).repeat(4, 0).repeat(4, 1), (2, 2, 0))
soft = nd.gaussian_filter((~away).astype('f4'), 1.5)[..., None]
clean = np.clip(flat * soft + fill * (1 - soft), 0, 255)
clean[dark] = [44, 74, 99]  # water, in the map's own colour for it (LOOK in worlds/florida.js)


def grid(G, source, blur, unit=1, zero=0):
    """source at the points of G, each the mean of what lies round it"""
    a = nd.gaussian_filter(source, blur)
    gx, gz = G['x0'] + np.arange(G['nx']) * G['step'], G['z0'] + np.arange(G['nz']) * G['step']
    u, v = np.meshgrid((gx + HALF) / S - 0.5, (gz + HALF) / S - 0.5)
    return np.clip(np.round(nd.map_coordinates(a, [v, u], order=1, mode='nearest') / unit) + zero, 0, 255).astype('u1')


raw64 = lambda a: {'raw': base64.b64encode(a.tobytes()).decode(), 'w': a.shape[1], 'bytes': 1}
WIDE = dict(x0=-HALF, z0=-HALF, nx=151, nz=151, step=10)
WOOD = dict(x0=-HALF, z0=-HALF, nx=301, nz=301, step=5)
TINT = dict(x0=NEAR['x0'], z0=NEAR['z0'], nx=189, nz=217, step=5)
mean = clean.mean(-1)
bright_at = grid(NEAR, mean, 1.7, 4)
tint = [grid(TINT, clean[..., a] - mean, 4, 2, 32) for a in (0, 2)]
wide = [grid(WIDE, clean[..., a], 8, 4) for a in range(3)]
# A wood: most of the ground round a place is under trees. Its height there: the mean of the tops
share = nd.gaussian_filter(tree.astype('f4'), 9)
share = np.where(tree | (share > 0.75), share, share * 0.8)
tops = nd.gaussian_filter(nd.maximum_filter(high, 9), 6)
wood = np.where((share > 0.55) & (tops > 3.5), tops, 0)
wood = np.where(nd.binary_opening(wood > 0, iterations=14), wood, 0)  # (a clump of under 14 m is single trees)
woods = grid(WOOD, wood, 1, 0.5)

# ---------- Single trees: the tops that stand out ----------
smooth = nd.gaussian_filter(high, 2.2)
peak = (smooth == nd.maximum_filter(smooth, 9)) & (smooth > 2)
pj, pi = np.nonzero(peak)
inside = nd.distance_transform_edt(wood > 0) * S  # m to the edge of the wood
in_near = (c[pi] > NEAR['x0'] + 6) & (c[pi] < NEAR['x0'] + 370 * 2.5) & (c[pj] > NEAR['z0'] + 6) & (c[pj] < NEAR['z0'] + 426 * 2.5)
pick = in_near & (inside[pj, pi] < 14)
pj, pi = pj[pick], pi[pick]
tall = nd.maximum_filter(high, 5)[pj, pi]
# crowns: every bit of tree belongs to its nearest top; the radius of a circle of that area
mark = np.ones((n, n), bool)
mark[pj, pi] = False
d, (oj, oi) = nd.distance_transform_edt(mark, return_indices=True)
own = np.full((n, n), -1)
own[pj, pi] = np.arange(len(pj))
area = np.bincount(own[oj, oi][tree & (d * S < 9)], minlength=len(pj)) * S * S
radius = np.clip(np.sqrt(area / math.pi) * 1.1, 1.2, 8)
# The ones you meet come first: tall, out in the open, near the runways
runway = np.minimum(np.hypot(np.maximum(np.abs(c[pi] + 20) - 60, 0), np.maximum(np.abs(c[pj] + 85) - 470, 0)), np.hypot(np.maximum(np.abs(c[pi]) - 310, 0), np.maximum(np.abs(c[pj] - 130) - 40, 0)))
order = np.argsort(runway * (1 + inside[pj, pi] / 20) - 6 * tall)[:TREES]
trees = [round(float(v), 1) for q in order for v in (c[pi[q]], c[pj[q]], tall[q], radius[q])]
print(f'{len(pj)} tree tops, {len(order)} kept; woods on {100 * (woods > 0).mean():.0f}% of the square')

with open(OUT, 'w') as f:
    f.write('''/* Paradise Airsports' landing field: map data. Made by tools/florida/field.py, which says what each part is and how to make it again (docs/FLORIDA.md).
   The frame is the map's own: metres from the middle of the airfield, x to the east, z to the south.
   light: how light the ground is every 2.5 m, sRGB / 4. tint: 32 + (red - light) / 2 and 32 + (blue - light) / 2 every 5 m. wide: the whole colour every
   10 m, sRGB / 4. woods: the height of the treetops every 5 m, half metres.
   trees: x, z, height, crown's radius, one tree after another, m. ponds: two shore lines, x, z, x, z ...
   Sources: aerial photo of May 2025 (USDA NAIP) and laser survey of 2018 (USGS 3D Elevation Program), public domain.
   Uses: util/unpack.js. Used by: world/worlds/florida-field.js. */
'use strict';
SW.floridaFieldData = SW.unpack(''')
    json.dump({
        'light': {**NEAR, 'cells': raw64(bright_at)},
        'tint': {**TINT, 'red': raw64(tint[0]), 'blue': raw64(tint[1])},
        'wide': {**WIDE, 'red': raw64(wide[0]), 'green': raw64(wide[1]), 'blue': raw64(wide[2])},
        'woods': {**WOOD, 'cells': raw64(woods)},
        'trees': trees,
        'ponds': ponds,
    }, f, separators=(',', ':'))
    f.write(');\n')
print(os.path.relpath(OUT, ROOT), os.path.getsize(OUT), 'bytes, raw')

if '--pictures' in sys.argv:
    def png(name, a):
        a = np.moveaxis(a, -1, 0).astype('u1')
        with rasterio.open(os.path.join(RAW, name), 'w', driver='PNG', width=a.shape[2], height=a.shape[1], count=3, dtype='uint8') as f:
            f.write(a)
    u = [(a.astype(float) - 32) * 2 for a in (t.repeat(2, 0).repeat(2, 1)[:433, :377] for t in tint)]
    png('field-photo.png', np.clip(np.stack([u[0], -u[0] - u[1], u[1]], -1) + bright_at[..., None] * 4.0, 0, 255))
    png('field-wide.png', np.stack(wide, -1) * 4)
    v = (rgb[::2, ::2, :3] * 0.6).copy()
    v[..., 1] += (wood[::2, ::2] > 0) * 60
    for a, b, _, r in np.array(trees).reshape(-1, 4):
        q, w = int(b + HALF), int(a + HALF)
        v[max(0, q - 1) : q + 2, max(0, w - 1) : w + 2] = [255, 60, 60]
    for ring in ponds:
        for a, b in np.array(ring).reshape(-1, 2):
            v[int(b + HALF) - 1 : int(b + HALF) + 2, int(a + HALF) - 1 : int(a + HALF) + 2] = [255, 255, 0]
    png('field-trees.png', np.clip(v, 0, 255))
