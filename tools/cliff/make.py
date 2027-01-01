"""Makes src/world/worlds/open-data/<site>-cliff-data.js: the real cliffline of Lookout Mountain's west brow or of Henson's Gap, from USGS lidar.

    python3 tools/cliff/make.py <folder for downloads, one for each site> [lookout or hensons]
    node tools/pack-map-data.cjs src/world/worlds/open-data/<site>-cliff-data.js
    npm run site-cards

Needs numpy, scipy, rasterio, pyproj and the network (public USGS data on Amazon S3, no account; some 100 MB, kept in the folder for the next run).
Steps:
  brow()      the game's old line of the brow, one value every 100 m, only to know where to look
  ground()    the 1 m bare-earth lidar ground in a band 800 m wide along that line (Lookout: 29 km of it), turned into the site's frame:
              a = metres along the ridge from the launch brow, c = metres into the mountain (Lookout: compass 30 and 120, Henson's: 50 and 140)
  rock_line() the main band of rock: every steep run over 4 m high is a candidate in its cross-section, and the best chain of them along the ridge
              wins, high ones first, without needless jumps
  sections()  a cross-section every 8 m, 220 m wide round that line, thinned to 24 points that crowd where it is steep.
              Mean error 0.3 m against the 1 m ground.
What the numbers mean in the file: its header. How the game uses it: src/world/worlds/lookout-cliff.js and docs/CLIFFS.md."""
import base64, json, math, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import rasterio
from pyproj import Transformer
from rasterio.windows import from_bounds
from scipy.ndimage import gaussian_filter1d, map_coordinates, median_filter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
SITE = sys.argv[2] if len(sys.argv) > 2 else "lookout"
OUT = os.path.join(ROOT, f"src/world/worlds/open-data/{SITE}-cliff-data.js")
# the launch brow (lat, lon), the compass of the ridge, m along it to look at, the stretches to keep and the lidar surveys
LAT0, LON0, COMPASS, (A0, A1), STRETCHES, SURVEYS = {
    # (without the launch mile and the canyon's mouth)
    "lookout": (34.89604, -85.44618, 30, (-12000, 17000), [(-12000, -6500), (-5880, -1640), (1640, 14990), (15250, 15900)], ("TN_HamiltonCounty_B25", "GA_Statewide_2018_B18_DRRA")),
    # (past these ends the rock gives out, or turns away up the gap)
    "hensons": (35.349393, -85.331656, 50, (-2000, 2000), [(-1480, 1290)], ("TN_WestTN_2019_B19", "TN_HamiltonCounty_B25")),
}[SITE]
OFF = np.arange(-500, 300) + 0.5  # m from the game's old brow
STEP, ROWS, WINDOW = 8, 24, (-120, 100)
DEM = "https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/{0}/TIFF/USGS_1M_16_x{1}y{2}_{0}.tif"

smooth = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def brow():
    if SITE == "hensons":  # BROWT in hensons.js, before it is moved
        text = open(os.path.join(ROOT, "src/world/worlds/hensons.js")).read()
        text = text[text.index("const BROWT") :]
        p = np.array([[float(v) for v in q.split(",")] for q in text[text.index("`") + 1 :].split("`")[0].split()])
        return lambda a: np.interp(a, p[:, 0], p[:, 1])
    js = """const fs=require('fs'),vm=require('vm'),w={document:{},SW:{},atob,console};w.window=w;vm.createContext(w);
    for(const f of ['util/util.js','util/unpack.js','world/worlds/lookout-data.js'])vm.runInContext(fs.readFileSync('src/'+f,'utf8'),w);
    const B=w.SW.lookoutData.brow;console.log(JSON.stringify({a0:B.a0,step:B.step,L:[...B.L]}))"""
    b = json.loads(subprocess.run(["node", "-e", js], cwd=ROOT, capture_output=True, check=True, text=True).stdout)
    at = b["a0"] + b["step"] * np.arange(len(b["L"]))
    return lambda a: np.interp(a, at, np.array(b["L"], float))


utm = Transformer.from_crs(3857, 26916, always_xy=True)


def to_utm(a, c):
    th, R = math.radians(COMPASS), 6378137.0
    east, north = a * math.sin(th) + c * math.cos(th), a * math.cos(th) - c * math.sin(th)
    lat, lon = LAT0 + north / 111132.0, LON0 + east / (111320 * math.cos(math.radians(LAT0)))
    return utm.transform(np.radians(lon) * R, np.log(np.tan(np.pi / 4 + np.radians(lat) / 2)) * R)


def sample(a, c):
    x, y = to_utm(a, c)
    out = np.full(a.shape, np.nan, "f4")
    for survey in SURVEYS:
        for tx in range(int(x.min() // 1e4), int(x.max() // 1e4) + 1):
            for ty in range(int(y.min() // 1e4), int(y.max() // 1e4) + 1):
                m = (x // 1e4 == tx) & (y // 1e4 == ty) & np.isnan(out)
                if not m.any():
                    continue
                try:
                    ds = rasterio.open("/vsicurl/" + DEM.format(survey, tx, ty + 1))
                except rasterio.errors.RasterioIOError:
                    continue  # (this survey does not cover the tile)
                w = from_bounds(x[m].min() - 3, y[m].min() - 3, x[m].max() + 3, y[m].max() + 3, ds.transform).round_offsets().round_lengths()
                d, T = ds.read(1, window=w, boundless=True, fill_value=ds.nodata).astype("f4"), ds.window_transform(w)
                d[d < -1000] = np.nan
                out[m] = map_coordinates(d, [(y[m] - T.f) / T.e - 0.5, (x[m] - T.c) / T.a - 0.5], order=1, mode="nearest")
    return out


def ground(folder, line):
    os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif")

    def km(k):
        f = os.path.join(folder, f"dem_{k}.npy")
        if not os.path.exists(f):
            a, r = np.meshgrid(np.arange(k, k + 1000) + 0.5, OFF, indexing="ij")
            np.save(f, sample(a, r + line(a)))
        return np.load(f)

    with ThreadPoolExecutor(6) as pool:
        g = np.concatenate(list(pool.map(km, range(A0, A1, 1000))))
    n = len(g) // 4  # columns of 4 m from here on
    return A0 + 4 * np.arange(n) + 2.0, g.reshape(n, 4, -1).mean(1)


def runs(h, at):
    """The steep runs of one cross-section: (c of the foot, c of the rim, drop). Up to 3 m of flat may break a run."""
    steep, out, j = np.gradient(h) > 0.95, [], 0
    while j < len(h):
        if not steep[j]:
            j += 1
            continue
        end = k = j
        gap = 0
        while k < len(h) and gap <= 3:
            end, gap = (k, 0) if steep[k] else (end, gap + 1)
            k += 1
        foot, rim = max(j - 1, 0), min(end + 1, len(h) - 1)
        if h[rim] - h[foot] > 4:
            out.append((OFF[foot] + at, OFF[rim] + at, h[rim] - h[foot]))
        j = k
    return out


def rock_line(a, h, line):
    found = [runs(h[i], line(a[i])) for i in range(len(a))]
    # chain[i]: for "no rock here" and each candidate: (score, best one before it, c of its rim)
    chain = [[(min(x[2], 35) if x else 0, -1, x[1] if x else line(a[0]) - 80) for x in [None] + found[0]]]
    for i in range(1, len(a)):
        score, rim = np.array([p[0] for p in chain[-1]]), np.array([p[2] for p in chain[-1]])
        row = [(score.max(), int(score.argmax()), rim[int(score.argmax())])]
        for x in found[i]:
            v = score - 0.3 * np.minimum(np.abs(x[1] - rim), 400)
            row.append((v.max() + 0.4 * min(x[2], 35), int(v.argmax()), x[1]))
        chain.append(row)
    foot, rim = np.full(len(a), np.nan), np.full(len(a), np.nan)
    j = max(range(len(chain[-1])), key=lambda t: chain[-1][t][0])
    for i in range(len(a) - 1, -1, -1):
        if j:
            foot[i], rim[i] = found[i][j - 1][:2]
        j = chain[i][j][1]
    ok = ~np.isnan(rim)
    return (np.interp(a, a[ok], rim[ok]) + np.interp(a, a[ok], foot[ok])) / 2


def sections(a, h, line, mid):
    out = []
    for s0, s1 in STRETCHES:
        m = (a > s0) & (a < s1)
        at = np.arange(a[m][0], a[m][-1], STEP)
        middle = np.interp(at, a[m], gaussian_filter1d(median_filter(mid[m], 31), 12))
        q = np.arange(WINDOW[0], WINDOW[1] + 0.5)
        full = np.array([np.interp(c + q - line(a[i]), OFF, h[i]) for c, i in zip(middle, (np.argmin(abs(a - x)) for x in at))])
        weight = 1 + 16 * smooth(np.abs(np.gradient(full, axis=1)), 0.7, 1.4)
        weight = gaussian_filter1d(gaussian_filter1d(weight, 0.8, axis=0), 1.0, axis=1)
        sums = np.cumsum(weight, 1)
        sums = (sums - sums[:, :1]) / (sums[:, -1:] - sums[:, :1])
        qs = np.array([np.interp(np.linspace(0, 1, ROWS), s, q) for s in sums])
        hs = np.array([np.interp(qs[k], q, full[k]) for k in range(len(at))])
        error = np.mean([np.abs(np.interp(q, qs[k], hs[k]) - full[k]).mean() for k in range(len(at))])
        print(f"{s0} .. {s1}: {len(at)} sections, mean error {error:.2f} m")
        raw = lambda v, kind, w: {"raw": base64.b64encode(np.round(v).astype(kind).tobytes()).decode(), "w": w, "bytes": int(kind[-1])}
        out.append({"x0": float(at[0]), "n": len(at), "mid": raw(np.round(middle * 4) + 8000, "<u2", len(at)), "q": raw(qs - WINDOW[0], "<u1", ROWS), "h": raw((hs - 150) * 32, "<u2", ROWS)})
    return out


if __name__ == "__main__":
    folder = sys.argv[1]
    os.makedirs(folder, exist_ok=True)
    line = brow()
    a, h = ground(folder, line)
    data = {"step": STEP, "rows": ROWS, "q0": WINDOW[0]}
    data.update({f"s{i}": s for i, s in enumerate(sections(a, h, line, rock_line(a, h, line)))})
    old = open(OUT).read()
    name = f"SW.{SITE}CliffData"
    head = old[: old.index(name)]  # the header stays
    with open(OUT, "w") as f:
        f.write(head + name + " = SW.unpack(" + json.dumps(data, separators=(",", ":")) + ");\n")
