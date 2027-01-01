"""The kind of ground and the highways of the Florida map (docs/FLORIDA.md), for make-data.mjs. Step 2 of 4; fetch.mjs is the first.
     tmp/fl/v/bin/python tools/florida/land.py          (tmp/fl/v: see lakes.py; it needs pyarrow too)
   Writes into tmp/fl, and skips what is there:
     classes.u8   N x N classes of the National Land Cover Database, over the map and 300 m more on each side, from the north-west
     roads.json   highways: [{ kind, line: [[lon, lat], ...] }]
   Both come from hosts that a cloud session can reach. The classes are those of the Cropland Data Layer 2021 (USDA, 30 m, public domain): outside fields
   it has the land cover database's own, as 100 and the class, and its crops count as class 82. The highways: Overture Maps, which has OpenStreetMap's."""
import json, math, os, subprocess, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlparse
import numpy as np, rasterio
from rasterio.io import MemoryFile

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, '..', '..', 'tmp', 'fl')
OVERTURE = '2026-12-16.0'
PC = 'https://planetarycomputer.microsoft.com/api'
N, PIECES = 2800, 8  # points a side; asked for in PIECES x PIECES parts
# west, north, east, south: the map (BOX in frame.mjs) and 300 m more
frame = "import('./frame.mjs').then(f=>console.log(JSON.stringify([...f.lonLat(f.BOX.x0-300,f.BOX.z0-300),...f.lonLat(f.BOX.x1+300,f.BOX.z1+300)])))"
W, NORTH, E, S = json.loads(subprocess.check_output(['node', '-e', frame], cwd=HERE))
at = lambda name: os.path.join(RAW, name)


def ask(url, body=None):
    for k in range(6):
        try:
            head = {'Content-Type': 'application/json'} if body else {}
            return urllib.request.urlopen(urllib.request.Request(url, body, head), timeout=90).read()
        except OSError as e:
            if getattr(e, 'code', 0) == 404:
                raise
            time.sleep(2 * k + 1)
    raise OSError(url)


def classes():
    find = dict(collections=['usda-cdl'], bbox=[W, S, E, NORTH], datetime='2021-01-01/2021-12-31', limit=50)
    items = [f['id'] for f in json.loads(ask(PC + '/stac/v1/search', json.dumps(find).encode()))['features'] if f['id'].startswith('cropland')]
    out, n = np.zeros((N, N), np.uint8), N // PIECES

    def piece(k):
        j, i = divmod(k, PIECES)
        w, t, dx, dy = W + (E - W) * i / PIECES, NORTH + (S - NORTH) * j / PIECES, (E - W) / PIECES, (NORTH - S) / PIECES
        for item in items:
            try:
                got = ask(f'{PC}/data/v1/item/bbox/{w},{t - dy},{w + dx},{t}/{n}x{n}.tif?collection=usda-cdl&item={item}&assets=cropland&resampling=nearest')
            except OSError:
                continue  # (that sheet does not reach here)
            with MemoryFile(got) as f, f.open() as d:
                v = d.read(1)
            part = out[j * n : j * n + n, i * n : i * n + n]
            part[part == 0] = v[part == 0]

    with ThreadPoolExecutor(8) as pool:
        list(pool.map(piece, range(PIECES**2)))
    print('points without data:', (out == 0).sum())
    crops = dict.fromkeys([61, 59, 36, 37, 58], 81) | {111: 11, 176: 81, 190: 90, 195: 95, 152: 52, 131: 31, 92: 11, 88: 31, 87: 95, 83: 11, 63: 42, 64: 52, 65: 31}
    table = np.array([0 if v == 0 else crops.get(v, v - 100 if v in (121, 122, 123, 124, 141, 142, 143) else 82) for v in range(256)], np.uint8)
    return table[out]


def roads():
    import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs, shapely
    more, proxy = {}, os.environ.get('HTTPS_PROXY') or os.environ.get('https_proxy')
    if proxy:  # (a cloud session goes out through one, with its own certificate)
        p = urlparse(proxy)
        more['proxy_options'] = {k: v for k, v in dict(scheme=p.scheme, host=p.hostname, port=p.port, username=p.username, password=p.password).items() if v}
        ca = os.path.expanduser('~/.ccr/ca-bundle.crt')
        if os.path.exists(ca):
            more['tls_ca_file_path'] = ca
    s3 = fs.S3FileSystem(anonymous=True, region='us-west-2', **more)
    d = ds.dataset(f'overturemaps-us-west-2/release/{OVERTURE}/theme=transportation/type=segment', filesystem=s3, format='parquet')
    box, kinds = lambda k: pc.field('bbox', k), ['motorway', 'trunk', 'primary', 'secondary']
    t = d.to_table(
        filter=(box('xmin') < E) & (box('xmax') > W) & (box('ymin') < NORTH) & (box('ymax') > S) & pc.field('class').isin(kinds),
        columns=['geometry', 'class', 'subclass'])
    return [dict(kind=k, line=[[round(x, 6), round(y, 6)] for x, y in shapely.from_wkb(g).coords])
            for g, k, sub in zip(*(t[c].to_pylist() for c in ('geometry', 'class', 'subclass'))) if sub != 'link']  # fmt: skip


if not os.path.exists(at('roads.json')):
    R = roads()
    json.dump(R, open(at('roads.json'), 'w'))
    print(len(R), 'pieces of highway')
if not os.path.exists(at('classes.u8')):
    c = classes()
    print('classes', {int(k): round(100 * (c == k).mean(), 1) for k in np.unique(c)})
    c.tofile(at('classes.u8'))
