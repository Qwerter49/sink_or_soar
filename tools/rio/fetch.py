"""Downloads what the Rio map (docs/RIO.md) is made from into tmp/rio, which git ignores. Step 1 of 2; then make-data.py.
     python3 -m venv tmp/rio/v && tmp/rio/v/bin/pip install rasterio pyarrow shapely scipy pillow pyproj
     tmp/rio/v/bin/python tools/rio/fetch.py            everything
     tmp/rio/v/bin/python tools/rio/fetch.py ground     only that: ground, cover, photo, or an Overture type (water, land, land_use,
                                                        infrastructure, place, segment, building) or lidar. `segment` (streets) and `building` are for
                                                        the city (docs/RIO.md, "For the next steps"): name them, `everything` leaves them out (make-city.py needs them).
     tmp/rio/v/bin/python tools/rio/fetch.py lidar      after the rest: about 200 calls to the city's map server, one at a time (10 minutes)
   All but the lidar lies on Amazon's public storage, all of it without an account. The terms: src/world/worlds/open-data/LICENSE-DATA.md."""
import concurrent.futures as cf, os, sys, time
from urllib.parse import urlparse
import numpy as np, rasterio
from rasterio.merge import merge
from rasterio.warp import transform_bounds
from rasterio.windows import from_bounds

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'tmp', 'rio')
CITY = (-43.44, -23.17, -43.04, -22.80)  # west, south, east, north: what Overture is asked for
OVERTURE = '2026-12-16.0'
TYPES = {'water': 'base', 'land': 'base', 'land_use': 'base', 'infrastructure': 'base', 'place': 'places', 'segment': 'transportation', 'building': 'buildings'}
COLUMNS = ('id geometry names subtype class surface level height num_floors categories road_surface road_flags width_rules source_tags wikidata elevation '
           'basic_category').split()
# Clear days of Sentinel-2 over the city. Each point takes its third darkest day, which no cloud gets into
DAYS = '''S2A_23KPQ_20240909_0_L2A S2B_23KPQ_20240904_0_L2A S2B_23KPQ_20240805_0_L2A S2A_23KPQ_20240502_0_L2A S2B_23KPQ_20250909_0_L2A
S2B_23KPQ_20230811_0_L2A S2B_23KPQ_20240815_0_L2A'''.split()


def save(name, a):
    np.save(os.path.join(OUT, name), a)


def ground():
    """Copernicus DEM GLO-30: the surface, trees and houses included, every 30 m"""
    tiles = []
    for la in (22, 23, 24):
        for lo in (43, 44):
            n = f'Copernicus_DSM_COG_10_S{la}_00_W0{lo}_00_DEM'
            try:
                tiles.append(rasterio.open(f'/vsicurl/https://copernicus-dem-30m.s3.amazonaws.com/{n}/{n}.tif'))
            except rasterio.errors.RasterioIOError:
                print('no tile', n, '(open sea has none)')
    a, t = merge(tiles, bounds=(-43.72, -23.45, -42.80, -22.50))
    save('dem.npy', a[0])
    with open(os.path.join(OUT, 'dem.t'), 'w') as f:
        f.write(repr(tuple(t)[:6]))


def cover():
    """ESA WorldCover 2021: what covers the ground, every 10 m"""
    w = rasterio.open('/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_S24W045_Map.tif')
    save('wc.npy', w.read(1, window=from_bounds(-43.72, -23.20, -42.96, -22.62, w.transform)))


def photo():
    """Sentinel-2: the colours, every 10 m"""
    def read(job):
        day, band = job
        date = day.split('_')[2]
        d = rasterio.open(f'/vsicurl/https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/23/K/PQ/{date[:4]}/{int(date[4:6])}/{day}/{band}.tif')
        w = from_bounds(*transform_bounds(4326, d.crs, -43.45, -23.20, -43.04, -22.79), d.transform).round_offsets().round_lengths()
        return band, d.read(1, window=w, boundless=True), d.window_transform(w)

    bands = ('B02', 'B03', 'B04', 'B08')
    got = list(cf.ThreadPoolExecutor(14).map(read, [(d, b) for b in bands for d in DAYS]))
    t = got[0][2]
    np.savez(os.path.join(OUT, 's2.npz'), e0=t[2], n0=t[5], **{b: np.sort(np.stack([g[1] for g in got if g[0] == b]), 0)[2] for b in bands})


def overture(kind):
    import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs, pyarrow.parquet as pq
    more = {}
    proxy = os.environ.get('HTTPS_PROXY') or os.environ.get('https_proxy')
    if proxy:  # (a cloud session goes out through one, with its own certificate)
        p = urlparse(proxy)
        more['proxy_options'] = {k: v for k, v in dict(scheme=p.scheme, host=p.hostname, port=p.port, username=p.username, password=p.password).items() if v}
        ca = os.environ.get('SSL_CERT_FILE') or os.path.expanduser('~/.ccr/ca-bundle.crt')
        if os.path.exists(ca):
            more['tls_ca_file_path'] = ca
    s3 = fs.S3FileSystem(anonymous=True, region='us-west-2', **more)
    d = ds.dataset(f'overturemaps-us-west-2/release/{OVERTURE}/theme={TYPES[kind]}/type={kind}', filesystem=s3, format='parquet')
    W, S, E, N = CITY
    box = lambda k: pc.field('bbox', k)
    t = d.to_table(filter=(box('xmin') < E) & (box('xmax') > W) & (box('ymin') < N) & (box('ymax') > S), columns=[c for c in d.schema.names if c in COLUMNS])
    pq.write_table(t, os.path.join(OUT, f'ov-{kind}.parquet'))


# Where the city's laser heights are read. x0, z0, points across, points down, step (m), in the map's frame (make-data.py). `fine` is the grid of the same
# name there; `ramp` (Pedra Bonita, Pedra da Gavea, Sao Conrado, Rocinha, Dois Irmaos) and `top` (Corcovado) lie closer
LIDAR = {
    'top': (6200, -4900, 171, 181, 10),
    'ramp': (-1800, -1300, 651, 341, 10),
    'fine': (-9600, -13440, 1377, 993, 20),
}
CITY_MAPS = 'https://pgeo3.rio.rj.gov.br/arcgis/rest/services/Cartografia/'


def lidar(names=None):
    """The city's own heights: laser survey of 2019, bare ground, 5 m (Instituto Pereira Passos, CC BY 4.0). The open map service has no download, but its
    `identify` takes many points a call. It answers them in order and stops at the first one without a height: that one is left out and asked on from."""
    import json, shapely, pyarrow.parquet as pq
    from pyproj import CRS, Transformer
    from urllib.parse import urlencode
    from urllib.request import urlopen
    A_CALL = 4000

    def ask(url, **what):
        for again in range(4):
            try:
                r = json.loads(urlopen(CITY_MAPS + url, urlencode(dict(what, f='json')).encode(), timeout=120).read())
                if 'error' not in r:
                    return r
                why = r['error']
            except OSError as e:
                why = e
            print('  again:', why)
            time.sleep(10 * (again + 1))
        raise SystemExit('the map server does not answer')

    frame = CRS.from_proj4('+proj=tmerc +lat_0=-22.98794 +lon_0=-43.27904 +k=1 +x_0=0 +y_0=0 +ellps=WGS84')  # HOME in make-data.py
    utm = Transformer.from_crs(frame, 31983, always_xy=True)
    sea = [shapely.from_wkb(r['geometry']) for r in pq.read_table(os.path.join(OUT, 'ov-water.parquet')).to_pylist() if r['class'] in ('ocean', 'bay')]
    back = Transformer.from_crs(4326, 31983, always_xy=True)
    sea = shapely.union_all([shapely.transform(g, lambda a: np.column_stack(back.transform(a[:, 0], a[:, 1]))) for g in sea if g.geom_type.endswith('Polygon')])
    city = ask('Limites_administrativos/MapServer/0/query', where='1=1', returnGeometry='true', outSR=31983, geometryPrecision=1)
    rings = [shapely.Polygon(r) for f in city['features'] for r in f['geometry']['rings']]
    land = shapely.union_all([r.buffer(0) for r in rings]).difference(sea.buffer(0)).buffer(-5)
    shapely.prepare(land)
    for name in names or LIDAR:
        x0, z0, nx, nz, s = LIDAR[name]
        x, z = np.meshgrid(x0 + s * np.arange(nx), z0 + s * np.arange(nz))
        e, n = utm.transform(x.ravel(), -z.ravel())
        todo = np.flatnonzero(shapely.contains_xy(land, e, n))
        h = np.full(nx * nz, np.nan, 'f4')
        i = calls = 0
        print(name, len(todo), 'points', flush=True)
        while i < len(todo):
            some = todo[i : i + A_CALL]
            at = json.dumps({'points': np.round(np.column_stack((e[some], n[some])), 1).tolist(), 'spatialReference': {'wkid': 31983}})
            r = ask('Modelo_Digital_de_Terreno__Lidar_2019__escala_1_10_000_/MapServer/identify', geometry=at, geometryType='esriGeometryMultipoint', sr=31983,
                    tolerance=0, mapExtent='665000,7450000,695000,7472500', imageDisplay='6000,4500,96', returnGeometry='false', layers='all')['results']
            v = [float(k['attributes']['Classify.Pixel Value']) for k in r]
            h[some[: len(v)]] = v
            i += len(v) + (len(v) < len(some))
            calls += 1
            if calls % 20 == 0:
                print('  ', calls, 'calls', i, flush=True)
            time.sleep(0.3)
        save(f'lidar-{name}.npy', h.reshape(nz, nx))
        print(name, calls, 'calls', round(100 * np.isnan(h[todo]).mean(), 2), '% of the land without a height', flush=True)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for what in sys.argv[1:] or ['ground', 'cover', 'photo', *(k for k in TYPES if k not in ('segment', 'building'))]:
        t0 = time.time()
        {'ground': ground, 'cover': cover, 'photo': photo, 'lidar': lidar}.get(what, lambda: overture(what))()
        print(what, 'done in', round(time.time() - t0), 's')
