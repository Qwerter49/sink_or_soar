"""Houses of the launch bowl of the Valle de Bravo map (docs/VALLE.md) from OpenStreetMap, through Overture Maps: writes src/world/worlds/valle-houses.js. Half a minute.
     python3 -m venv tmp/valle/v && tmp/valle/v/bin/pip install pyarrow pyproj shapely
     tmp/valle/v/bin/python tools/valle/fetch-osm.py
   Each outline becomes the smallest rectangle round it. None of them has a height there, so valle-bowl.js gives each one. Terms: open-data/LICENSE-DATA.md."""
import json, math, os, sys
from urllib.parse import urlparse
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs, shapely, shapely.wkb
from pyproj import CRS, Transformer

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
RELEASE = '2026-12-16.0'
HOME = (19.06162, -100.09058)  # as in fetch.py
W, S, E, N = -100.137, 19.035, -100.083, 19.078  # the bowl: about x -4880..800, z -1810..2940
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
rows = ds.dataset(f'overturemaps-us-west-2/release/{RELEASE}/theme=buildings/type=building', filesystem=s3, format='parquet').to_table(
    filter=(box('xmin') > W) & (box('xmax') < E) & (box('ymin') > S) & (box('ymax') < N), columns=['geometry'])
to = Transformer.from_crs('EPSG:4326', FRAME, always_xy=True)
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
with open(os.path.join(ROOT, 'src/world/worlds/valle-houses.js'), 'w') as f:
    f.write(f'''/* The houses of the launch bowl of the Valle de Bravo map (docs/VALLE.md), made by tools/valle/fetch-osm.py. box: the ground the list covers, m. list: for each house five numbers:
   x, z (m), its width and its length (tenths of a metre), the way its length runs (degrees from south toward east).
   © OpenStreetMap contributors, through Overture Maps {RELEASE}. Open Database License 1.0 (open-data/LICENSE-DATA.md). Used by: world/worlds/valle-bowl.js, valle.js. */
SW.valleHouses = {{
  box: {{ x0: -4880, z0: -1810, x1: 800, z1: 2940 }},
  // prettier-ignore
  list: {json.dumps([n for h in out for n in h], separators=(',', ':'))}
}};
''')
print(len(out), 'houses')
