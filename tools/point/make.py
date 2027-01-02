"""Makes src/world/worlds/open-data/point-data.js: the top of Lookout Mountain from the school to Point Park, its cliffs on both sides, houses, streets and trees.

    cd <a folder for the downloads> && mkdir -p dl && for s in ov dem ept naip ana; do python3 <repo>/tools/point/$s.py; done     (3 minutes, 700 MB)
    python3 <repo>/tools/point/make.py                                                 (in the same folder)
    node tools/pack-map-data.cjs src/world/worlds/open-data/point-data.js && npm run site-cards          (in the repo)

Needs numpy, scipy, rasterio, pyproj, shapely, pyarrow, laspy[lazrs]. Sources and their terms: docs/POINT-PARK.md. What the numbers mean in the file: HEAD below.
How the game uses it: src/world/worlds/lookout-point.js."""
import base64, importlib.util, json, math, os, pickle, sys

import numpy as np, shapely, shapely.affinity, shapely.wkb
from scipy.ndimage import gaussian_filter, gaussian_filter1d, map_coordinates, maximum_filter, median_filter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..", "..")
sys.path.insert(0, HERE)
from frame import ll2ac

spec = importlib.util.spec_from_file_location("cliff", os.path.join(HERE, "..", "cliff", "make.py"))
sys.argv = sys.argv[:1]
cliff = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cliff)
OUT = os.path.join(ROOT, "src/world/worlds/open-data/point-data.js")

A0, A1, C0 = 13700, 16300, 1000  # the corner of the 1 m grids
JOIN = float(sys.argv[1]) if len(sys.argv) > 1 else 14306.0  # a where the strip of lookout-cliff-data.js stops and this one's begins (one of its sections)
END = 15970
STEP, ROWS, LOW, HIGH = 8, 24, -120, 30  # as in tools/cliff/make.py, but only 30 m of the top: the rest is `ground`
WEST = np.array([(14200, 1340), (14600, 1520), (14900, 1610), (15200, 1630), (15600, 1615), (15910, 1600), (16100, 1590)], float)
EAST = np.array([(14100, 2690), (14200, 2640), (14500, 2490), (15000, 2250), (15350, 2100), (15600, 1950), (15760, 1780), (15910, 1622), (16100, 1625)], float)
GROUND = dict(a0=14200, c0=1290, step=6, na=299, nc=231)
TREES = dict(a0=14280, c0=1290, step=4, na=412, nc=325)
dem = np.load("dl/dem.npy")
hag = np.load("dl/hag.npy")
photo = np.load("dl/naip2025.npy")[::-1]  # 0.5 m, a 13700.5 up, c 1000 up

at = lambda g, a, c: map_coordinates(g, [np.asarray(a) - A0 - 0.5, np.asarray(c) - C0 - 0.5], order=1, mode="nearest")
raw = lambda v, kind, w: {"raw": base64.b64encode(np.round(v).astype(kind).tobytes()).decode(), "w": w, "bytes": int(kind[-1])}


def strip(line, side, first):
    """The rock line along `line` and the sections round it. side -1: the east brow, whose c counts the other way round."""
    cliff.OFF = np.arange(-110, 110) + 0.5
    a = np.arange(14160, 16020, 4) + 2.0
    at_line = lambda x: side * np.interp(x, line[:, 0], line[:, 1])
    h = np.array([np.mean([at(dem, np.full(220, x + d), side * (cliff.OFF + at_line(x))) for d in (-1.5, -0.5, 0.5, 1.5)], 0) for x in a])
    mid = cliff.rock_line(a, h, at_line)
    x = np.arange(first, END, STEP)
    mid = np.interp(x, a, gaussian_filter1d(median_filter(mid, 15), 8))
    return x, mid


def sections(x, mid, side, other):
    q = np.arange(LOW, HIGH + 0.5)
    full = np.array([np.mean([at(dem, np.full(len(q), a + d), side * (m + q)) for d in (-2, 0, 2)], 0) for a, m in zip(x, mid)])
    weight = 1 + 16 * cliff.smooth(np.abs(np.gradient(full, axis=1)), 0.7, 1.4)
    weight = gaussian_filter1d(gaussian_filter1d(weight, 0.8, axis=0), 1.0, axis=1)
    sums = np.cumsum(weight, 1)
    sums = (sums - sums[:, :1]) / (sums[:, -1:] - sums[:, :1])
    # (at the tip the two strips meet halfway)
    top = np.minimum(HIGH, (side * other - mid) / 2 + 6)
    qs = np.array([np.interp(np.linspace(0, np.interp(t, q, s), ROWS), s, q) for s, t in zip(sums, top)])
    hs = np.array([np.interp(qs[k], q, full[k]) for k in range(len(x))])
    print("east" if side < 0 else "west", len(x), "sections, mean error", np.mean([np.abs(np.interp(q, qs[k], hs[k]) - full[k])[q <= top[k]].mean() for k in range(len(x))]).round(2), "m")
    return {"x0": float(x[0]), "n": len(x), "mid": raw(np.round(mid * 4) + (8000 if side > 0 else 16000), "<u2", len(x)), "q": raw(qs - LOW, "<u1", ROWS), "h": raw((hs - 150) * 32, "<u2", ROWS)}


def outline(wkb):
    g = shapely.wkb.loads(wkb)
    return shapely.transform(g, lambda p: np.column_stack(ll2ac(p[:, 0], p[:, 1])))


def in_zone(a, c, more=0):
    return (a > TREES["a0"]) & (a < END) & (c > np.interp(a, xw, mw) + 4 - more) & (c < np.interp(a, xe, me) - 4 + more)


def parts(o):
    """Cuts an outline into rectangles [a, c, along, across, turn], the biggest first, all turned like the outline"""
    p = list(shapely.minimum_rotated_rectangle(o).exterior.coords)
    u = max(((p[i], p[i + 1]) for i in range(2)), key=lambda e: math.dist(*e))
    turn = math.atan2(u[1][1] - u[0][1], u[1][0] - u[0][0])
    mid = o.centroid
    flat = shapely.affinity.rotate(o, -turn, origin=mid, use_radians=True)
    x0, y0, x1, y1 = flat.bounds
    nx, ny = max(1, round((x1 - x0))), max(1, round((y1 - y0)))
    sx, sy = (x1 - x0) / nx, (y1 - y0) / ny
    X, Y = np.meshgrid(x0 + (np.arange(nx) + 0.5) * sx, y0 + (np.arange(ny) + 0.5) * sy, indexing="ij")
    free, out = shapely.contains_xy(flat, X, Y), []
    for _ in range(4):
        best = (0, None)
        high = np.zeros(ny, int)
        for i in range(nx):  # the largest rectangle of free cells
            high = np.where(free[i], high + 1, 0)
            for j in range(ny):
                m = high[j]
                for k in range(j, ny):
                    m = min(m, high[k])
                    if not m:
                        break
                    if m * (k - j + 1) > best[0]:
                        best = (m * (k - j + 1), (i - m + 1, i + 1, j, k + 1))
        if best[0] * sx * sy < (12 if out else 6):
            break
        i0, i1, j0, j1 = best[1]
        free[i0:i1, j0:j1] = False
        # (a wing reaches into the house, so that their roofs meet)
        w, d, cx, cy = (i1 - i0) * sx, (j1 - j0) * sy, x0 + (i0 + i1) / 2 * sx, y0 + (j0 + j1) / 2 * sy
        if out and min(w, d) < 2.5:
            continue
        q = shapely.affinity.rotate(shapely.Point(cx, cy), turn, origin=mid, use_radians=True)
        out.append([q.x, q.y, w, d, turn])
    return out


def houses():
    found, colours = [], []
    for o in pickle.load(open("dl/building.pkl", "rb")):
        g = outline(o["geometry"])
        g = max(g.geoms, key=lambda p: p.area) if g.geom_type == "MultiPolygon" else g
        if not in_zone(g.centroid.x, g.centroid.y, 8) or g.area < 14:
            continue
        name = (o.get("names") or {}).get("primary") or ""
        if name in ("Ochs Memorial Museum", "Point Park Entrance Gate"):
            continue  # (made by hand: lookout-point-park.js)
        a0, c0, a1, c1 = g.bounds
        A, C = np.meshgrid(np.arange(int(a0), int(a1) + 1) + 0.5, np.arange(int(c0), int(c1) + 1) + 0.5, indexing="ij")
        inn = shapely.contains_xy(g.buffer(-0.7), A, C)
        if inn.sum() < 6:
            continue
        v = hag[A[inn].astype(int) - A0, C[inn].astype(int) - C0]
        rgb = photo[((A[inn] - A0) * 2).astype(int), ((C[inn] - C0) * 2).astype(int), :3]
        colours.append(np.median(rgb, 0))
        for p in parts(g):
            a, c, w, d, t = p
            k = (abs((A - a) * math.cos(t) + (C - c) * math.sin(t)) < w / 2 - 0.5) & (abs((C - c) * math.cos(t) - (A - a) * math.sin(t)) < d / 2 - 0.5) & inn
            u = hag[A[k].astype(int) - A0, C[k].astype(int) - C0] if k.sum() > 4 else v
            u = u[(u > 1.8) & (u < 16)]  # (trees over the roof)
            low, high = (np.percentile(u, 15), np.percentile(u, 88)) if len(u) > 4 else (3.0, 4.5)
            low, high = np.clip(low, 2.3, 12), np.clip(high, 2.8, 13)
            found.append([a, c, w, d, t, low, max(high, low), len(colours) - 1])
    colours = np.array(colours)
    from scipy.cluster.vq import kmeans2

    pal, kind = kmeans2(colours, 10, seed=3, minit="++")
    print(len(colours), "houses,", len(found), "parts; roof colours", [[int(x) for x in p] + [int((kind == i).sum())] for i, p in enumerate(pal)])
    # a and c in 1/4 m, sizes in 1/4 m, turn in degrees, heights in 1/10 m, roof colour
    flat = [[round(a * 4), round(c * 4), round(w * 4), round(d * 4), round(math.degrees(t)) % 180, round(lo * 10), round(hi * 10), int(kind[k])] for a, c, w, d, t, lo, hi, k in sorted(found)]
    return flat, ["%02x%02x%02x" % tuple(int(x) for x in p) for p in pal]


WIDE = {"secondary": 8, "tertiary": 7, "residential": 5.5, "unclassified": 5.5, "service": 3.5, "living_street": 5}


def lines():
    """Streets, drives and paths: [width in 1/2 m, kind (0 street, 1 drive, 2 paved path, 3 trail, 4 rails), a, c, a, c ...] in 1/2 m"""
    out = []
    zone = shapely.Polygon(list(zip(xw, mw + 2)) + list(zip(xe[::-1], me[::-1] - 2)))
    zone = shapely.intersection(shapely.make_valid(zone), shapely.box(TREES["a0"] - 20, 1000, END, 2900))
    for o in pickle.load(open("dl/segment.pkl", "rb")):
        kind = o.get("class")
        rail = o.get("subtype") == "rail"
        k = 4 if rail else 0 if kind in WIDE and kind != "service" else 1 if kind == "service" else 2 if kind in ("footway", "steps", "pedestrian", "sidewalk") else 3
        if rail and kind == "abandoned":
            continue
        g = shapely.intersection(outline(o["geometry"]), zone.buffer(400) if rail else zone).simplify(0.6)
        for s in getattr(g, "geoms", [g]):
            if s.geom_type == "LineString" and s.length > 6:
                out.append([round(2 * (WIDE.get(kind, 2.6 if k == 2 else 1.3))), k] + [round(2 * v) for p in s.coords for v in p[:2]])
    return out


def areas():
    """Car parks, courts and pools: [kind (0 car park, 1 court, 2 pool), a, c ...] in 1/2 m"""
    out = []
    for f, test in (("infrastructure", lambda o: 0 if o["class"] == "parking" else None), ("land_use", lambda o: 1 if o["class"] in ("pitch", "playground") else None), ("water", lambda o: 2 if o["class"] == "swimming_pool" else None)):
        for o in pickle.load(open(f"dl/{f}.pkl", "rb")):
            k = test(o)
            g = outline(o["geometry"])
            if k is not None and g.geom_type == "Polygon" and in_zone(g.centroid.x, g.centroid.y):
                out.append([k] + [round(2 * v) for p in g.simplify(0.5).exterior.coords[:-1] for v in p[:2]])
    return out


def trees(roofs):
    """The height (1/8 m) of the tree whose top is in each 4 m cell, 0: none"""
    top = gaussian_filter(np.minimum(hag, 40), 0.8)
    peak = (top == maximum_filter(top, 5)) & (hag > 3.2) & (hag < 40)
    i, j = np.nonzero(peak)
    a, c = i + A0 + 0.5, j + C0 + 0.5
    ok = in_zone(a, c)
    for r in roofs:
        t = math.radians(r[4])
        u, v = a - r[0] / 4, c - r[1] / 4
        ok &= ~((abs(u * math.cos(t) + v * math.sin(t)) < r[2] / 8 + 1) & (abs(v * math.cos(t) - u * math.sin(t)) < r[3] / 8 + 1))
    # the monument, museum, gate and the tip's bare rock
    for x, y, r in ((15726, 1682, 12), (15895, 1632, 16), (15635, 1770, 14), (15906, 1618, 20)):
        ok &= np.hypot(a - x, c - y) > r
    g = np.zeros((TREES["nc"], TREES["na"]), "u1")
    n = 0
    for x, y, h in sorted(zip(a[ok], c[ok], hag[i[ok], j[ok]]), key=lambda t: -t[2]):
        p, q = int((y - TREES["c0"]) // 4), int((x - TREES["a0"]) // 4)
        if 0 <= p < TREES["nc"] and 0 <= q < TREES["na"] and not g[max(p - 1, 0) : p + 2, max(q - 1, 0) : q + 2].any():
            g[p, q] = min(255, round(h * 8))
            n += 1
    print(n, "trees")
    return g


xw, mw = strip(WEST, 1, JOIN)
xe, me = strip(EAST, -1, 14210.0)
me = -me
me = np.maximum(me, np.interp(xe, xw, mw) + 14)
west = sections(xw, mw, 1, np.interp(xw, xe, me))
east = sections(xe, -me, -1, np.interp(xe, xw, mw))
ga, gc = GROUND["a0"] + 6 * np.arange(GROUND["na"]), GROUND["c0"] + 6 * np.arange(GROUND["nc"])
soft = gaussian_filter(dem, 1.5)
AA, CC = np.meshgrid(ga, gc)  # rows along a
ground = dict(GROUND, h=raw((at(soft, AA, CC) - 400) * 128, "<u2", GROUND["na"])) if at(soft, AA, CC).min() > 400 else None
if ground is None:
    ground = dict(GROUND, h=raw((at(soft, AA, CC) - 150) * 64, "<u2", GROUND["na"]))
roofs, colours = houses()
data = {"sides": {"step": STEP, "rows": ROWS, "q0": LOW}, "west": west, "east": east, "ground": ground, "trees": dict(TREES, h=raw(trees(roofs), "<u1", TREES["na"])), "roofs": roofs, "roofColours": colours, "lines": lines(), "areas": areas()}
HEAD = '''/* The top of Lookout Mountain from the school to Point Park. Made by tools/point/make.py: do not edit by hand. Real frame as in lookout.js: a = metres along the
   ridge from the launch brow, c = metres into the mountain.
   west, east: cross-sections of the cliffs as in lookout-cliff-data.js (that file says how to read them); east has its c the other way round, and its mid is -c * 4 + 16000.
   ground: every 6 m, metres = 150 + v / 64, rows along a. trees: the height in 1/8 m of the tree with its top in each 4 m cell.
   roofs: parts of houses [a, c, along, across, turn, eaves, ridge, colour]: 1/4 m, degrees from a toward c, 1/10 m. roofColours: from the air photo.
   lines: [width, kind, a, c, a, c ...] in 1/2 m; kind 0 street, 1 drive, 2 paved path, 3 trail, 4 rails. areas: [kind, a, c ...]; 0 car park, 1 court, 2 pool.
   Sources: U.S. Geological Survey 3DEP lidar and USDA NAIP air photos (public domain); outlines, streets and paths from Overture Maps 2026-12-16.0, (c)
   OpenStreetMap contributors and others, ODbL 1.0. See LICENSE-DATA.md.
   Uses: util/util.js, util/unpack.js. Used by: world/worlds/lookout-point.js. */
'''
with open(OUT, "w") as f:
    f.write(HEAD + "SW.pointData = SW.unpack(" + json.dumps(data, separators=(",", ":")) + ");\n")
print(os.path.getsize(OUT), "bytes before packing;", len(data["lines"]), "lines,", len(data["areas"]), "areas, ground", at(soft, AA, CC).min(), at(soft, AA, CC).max())
if "--plot" in sys.argv or True:
    import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
    f, ax = plt.subplots(figsize=(11, 13))
    ax.imshow(np.clip(np.gradient(dem[500:2300], axis=1), -1, 1), origin="lower", extent=(1000, 2900, 14200, 16000), cmap="gray")
    ax.plot(mw, xw, "c"); ax.plot(me, xe, "r")
    for r in roofs: ax.plot(r[1] / 4, r[0] / 4, "ys", ms=2)
    for l in data["lines"]: ax.plot(np.array(l[3::2]) / 2, np.array(l[2::2]) / 2, ["w", "orange", "lime", "green", "magenta"][l[1]], lw=1)
    plt.savefig("made.png", dpi=90)
