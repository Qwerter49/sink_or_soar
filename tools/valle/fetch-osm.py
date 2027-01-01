"""Houses of the launch bowl and of the lake shore of the Valle de Bravo map (docs/VALLE.md) from OpenStreetMap, through Overture Maps: writes src/world/worlds/valle-houses.js. Half a minute.
     python3 -m venv tmp/valle/v && tmp/valle/v/bin/pip install pyarrow pyproj shapely rasterio
     tmp/valle/v/bin/python tools/valle/fetch-osm.py
   Each outline becomes the smallest rectangle round it. None of them has a height there: valle-bowl.js makes one up, and at the shore the
   height is INEGI's 5 m surface less its ground (made from pairs of photos, so it tells one storey from two and no more). Terms: open-data/LICENSE-DATA.md."""
import json, math, os, sys
from urllib.parse import urlparse
import numpy as np, rasterio
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs, shapely, shapely.wkb
from pyproj import CRS, Transformer

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch import get, sheet

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
RELEASE = '2026-12-16.0'
HOME = (19.06162, -100.09058)  # as in fetch.py
AREAS = {  # west, south, east, north, and the same in the map's metres
    'bowl': ((-100.137, 19.035, -100.083, 19.078), (-4880, -1810, 800, 2940)),
    'shore': ((-100.1353, 19.1764, -100.1181, 19.1945), (-4700, -14700, -2900, -12700)),  # Santa Maria and the town's shore
}
FRAME = CRS.from_proj4(f'+proj=tmerc +lat_0={HOME[0]} +lon_0={HOME[1]} +k=1 +x_0=0 +y_0=0 +ellps=GRS80')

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
to = Transformer.from_crs('EPSG:4326', FRAME, always_xy=True)


def houses(name):
    """[x, z, width, length, turn] of each house"""
    (W, S, E, N), (x0, z0, x1, z1) = AREAS[name]
    rows = ds.dataset(f'overturemaps-us-west-2/release/{RELEASE}/theme=buildings/type=building', filesystem=s3, format='parquet').to_table(
        filter=(box('xmin') > W) & (box('xmax') < E) & (box('ymin') > S) & (box('ymax') < N), columns=['geometry'])
    out = []
    for g in rows['geometry'].to_pylist():
        o = shapely.transform(shapely.wkb.loads(g), lambda c: [(x, -z) for x, z in (to.transform(*p) for p in c)])
        a, b, c, _, _ = shapely.minimum_rotated_rectangle(o).exterior.coords
        p, q = math.dist(a, b), math.dist(b, c)
        (u, v), wide, long = ((b[0] - a[0], b[1] - a[1]), q, p) if p > q else ((c[0] - b[0], c[1] - b[1]), p, q)
        if wide < 2.5 or o.area < 14:
            continue
        fill = o.area / (wide * long)  # (an L-shaped house: its rectangle is too large)
        out.append([round(o.centroid.x), round(o.centroid.y), round(10 * wide * max(0.7, fill)), round(10 * long), round(math.degrees(math.atan2(u, v))) % 180])
    out.sort()
    return out


def storeys(homes):
    """Adds 1 to 3 storeys to each house, from how high the surface stands over the ground at its middle"""
    found = []
    for mod in 'TS':
        j = json.loads(get(f'https://www.inegi.org.mx/app/geo2/elevacionesmex/getF10KDescarga.do?res=5&mod={mod}&cve=E14A46B4'))[0]
        with rasterio.open(sheet((j['cve_carta'] + ('-surface' if mod == 'S' else ''), j['url_descarga'] + '_b.zip'))) as d:
            back = Transformer.from_crs(FRAME, d.crs, always_xy=True)
            found.append(np.array([v[0] for v in d.sample([back.transform(h[0], -h[1]) for h in homes])]))
    high = np.where((found[0] > 0) & (found[1] > 0), found[1] - found[0], 3)
    n = 1 + (high > 3.8) + ((high > 7.5) & (np.array([h[2] * h[3] for h in homes]) > 12000))
    print('storeys', np.bincount(n)[1:], 'middle height', round(float(np.median(high)), 1), 'm')
    return [h + [int(k)] for h, k in zip(homes, n)]


bowl, shore = houses('bowl'), storeys(houses('shore'))
flat = lambda homes: json.dumps([n for h in homes for n in h], separators=(',', ':'))
area = lambda name: '{{ x0: {}, z0: {}, x1: {}, z1: {} }}'.format(*AREAS[name][1])
with open(os.path.join(ROOT, 'src/world/worlds/valle-houses.js'), 'w') as f:
    f.write(f'''/* The houses of the launch bowl and of the lake shore (Santa Maria and the town) of the Valle de Bravo map (docs/VALLE.md), made by tools/valle/fetch-osm.py.
   box: the ground a list covers, m. list: for each house five numbers: x, z (m), its width and its length (tenths of a metre), the way its length runs (degrees
   from south toward east). At the shore a sixth: its storeys, from INEGI's 5 m surface.
   © OpenStreetMap contributors, through Overture Maps {RELEASE}. Open Database License 1.0 (open-data/LICENSE-DATA.md). Used by: world/worlds/valle-bowl.js, valle-shore.js, valle.js. */
SW.valleHouses = {{
  box: {area('bowl')},
  // prettier-ignore
  list: {flat(bowl)},
  shore: {{
    box: {area('shore')},
    // prettier-ignore
    list: {flat(shore)}
  }}
}};
''')
print(len(bowl), 'houses in the bowl,', len(shore), 'at the shore')
