"""Downloads the ground that the Dolomites map (docs/DOLOMITES.md) is made from into tmp/dolomites, which git ignores.
     python3 -m venv tmp/dolomites/v && tmp/dolomites/v/bin/pip install rasterio pyproj
     tmp/dolomites/v/bin/python tools/dolomites/fetch.py          everything (about 20 minutes)
     tmp/dolomites/v/bin/python tools/dolomites/fetch.py launch   only that: a name of BOXES
   All of it is open and needs no account; the terms are in docs/DOLOMITES.md, "The data".
   Every grid is saved turned to the map's frame: metres, x to the east, z to the south, 0,0 at HOME; row 0 is the northernmost. Nothing known: NaN."""
import io, json, os, sys, time, urllib.parse, urllib.request, zipfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np, rasterio
from rasterio.transform import Affine
from rasterio.warp import reproject, Resampling
from pyproj import CRS, Transformer

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'tmp', 'dolomites')
HOME = (46.49615, 11.75606)  # latitude, longitude: Col Rodella, the launch to the south-west
FRAME = CRS.from_proj4(f'+proj=tmerc +lat_0={HOME[0]} +lon_0={HOME[1]} +k=1 +x_0=0 +y_0=0 +ellps=GRS80')
UTM = CRS.from_epsg(25832)
# name: x0, z0 (the first point), points across, points down, step (m), each point the mean of its square
BOXES = {
    'all': (-12500, -20500, 4401, 4401, 10),  # the whole square
    'towers': (-12500, -12000, 4000, 4000, 5),  # Rosengarten, Sassolungo, the north of the Sella: what lies in South Tyrol
    'wide': (-31400, -39400, 2049, 2049, 40),  # to the horizon
    'sat': (-31400, -39400, 4097, 4097, 20),
    'cover': (-12500, -20500, 2201, 2201, 20),
    'launch': (-1500, -1000, 1500, 1900, 2),  # Col Rodella down to the fields at Campitello
    # The walls on Trento's side of the border, to go with `towers` (empty outside Trento)
    'sasso': (-3600, -3400, 1360, 1000, 2.5),  # Sassopiatto and the Cinque Dita, from the south
    'vajolet': (-11200, 1600, 1200, 1720, 2.5),  # Rosengarten, the Vajolet towers, Catinaccio d'Antermoia
    'sella': (1600, -2600, 2000, 1640, 2.5),  # the Sella's south side: Sass Pordoi, Piz Boe
    'marmolada': (4400, 4800, 2040, 1400, 2.5),  # Gran Vernel and the Marmolada
}


def get(url, data=None, tries=3):
    for k in range(tries):
        try:
            head = {'Content-Type': 'application/json'} if data else {}
            return urllib.request.urlopen(urllib.request.Request(url, data, head), timeout=180).read()
        except OSError:
            if k == tries - 1:
                raise
            time.sleep(4 * (k + 1))


def grid(name):
    x0, z0, nx, nz, s = BOXES[name]
    return np.full((nz, nx), np.nan, 'f4'), Affine(s, 0, x0 - s / 2, 0, -s, -z0 + s / 2)


def bounds(name):
    """The box in UTM zone 32, as west, south, east, north"""
    x0, z0, nx, nz, s = BOXES[name]
    return Transformer.from_crs(FRAME, UTM, always_xy=True).transform_bounds(x0, -(z0 + nz * s), x0 + nx * s, -z0)


def stream(out, t, url, how=Resampling.average):
    """The same as into(), reading no more of a file on the web than the grid needs"""
    with rasterio.open('/vsicurl/' + url) as d:
        got = np.full_like(out, np.nan)
        reproject(rasterio.band(d, 1), got, dst_transform=t, dst_crs=FRAME, resampling=how, src_nodata=0, dst_nodata=np.nan)
        np.copyto(out, got, where=np.isnan(out))


def into(out, t, d):
    """Lays an open file into the grid where the grid has nothing yet."""
    a = d.read(1).astype('f4')
    a[a <= 0] = np.nan
    got = np.full_like(out, np.nan)
    how = Resampling.average if d.res[0] < t.a else Resampling.bilinear
    reproject(a, got, src_transform=d.transform, src_crs=UTM, dst_transform=t, dst_crs=FRAME, resampling=how, src_nodata=np.nan, dst_nodata=np.nan)
    np.copyto(out, got, where=np.isnan(out))


def save(name, a):
    print(name, a.shape, 'from', np.nanmin(a), 'to', np.nanmax(a), 'empty', round(float(np.isnan(a).mean()), 4), flush=True)
    np.save(os.path.join(OUT, name + '.npy'), a)


def all_():
    """TINITALY 1.1, 10 m: two of its squares hold the map, but for a strip 1.5 km wide in the west"""
    out, t = grid('all')
    for n in ('w51570', 'w51070', 'w51565', 'w51065'):
        z = zipfile.ZipFile(io.BytesIO(get(f'https://tinitaly.pi.ingv.it/data_1.1/{n}_s10/{n}_s10.zip')))
        with rasterio.MemoryFile(z.read(next(f for f in z.namelist() if f.endswith('.tif')))) as m, m.open() as d:
            into(out, t, d)
    save('all', out)


def towers():
    """South Tyrol's laser survey, 2.5 m, in pieces of 2 km"""
    out, t = grid('towers')
    w, s, e, n = bounds('towers')
    url = 'https://geoservices9.civis.bz.it/geoserver/ows?service=WCS&version=2.0.1&request=GetCoverage&format=image/tiff&coverageId=p_bz-Elevation__DigitalTerrainModel-2.5m'
    cells = [(E, N) for E in range(int(w) // 2000 * 2000, int(e), 2000) for N in range(int(s) // 2000 * 2000, int(n), 2000)]
    with ThreadPoolExecutor(4) as pool:
        for k, b in enumerate(pool.map(lambda c: get(f'{url}&subset=E({c[0]},{c[0] + 2010})&subset=N({c[1]},{c[1] + 2010})'), cells)):
            with rasterio.MemoryFile(b) as m, m.open() as d:
                into(out, t, d)
            print('towers', k + 1, 'of', len(cells), flush=True)
    save('towers', out)


def trento(name):
    """The Trento province's laser survey (2014, with flights of 2018), 0.5 m, in files of 500 m: asked for as its own page does, nine at a time"""
    out, t = grid(name)
    w, s, e, n = bounds(name)
    stem = 'https://siat.provincia.tn.it/stem/services/'
    q = urllib.parse.urlencode(dict(service='WFS', version='2.0.0', request='GetFeature', typeNames='stem:inqlid2014_dtm_asc', outputFormat='application/json', srsName='EPSG:25832', bbox=f'{w},{s},{e},{n},urn:ogc:def:crs:EPSG::25832'))
    files = [f['properties']['location'] for f in json.loads(get('https://siat.provincia.tn.it/geoserver/stem/wfs?' + q))['features']]
    print(len(files), 'files', flush=True)
    for k in range(0, len(files), 9):
        r = json.loads(get(stem + 'merge', json.dumps({'files': files[k : k + 9]}).encode()))
        ticket = f"?id={r['id']}&token={r['token']}"
        for _ in range(40):
            if json.loads(get(stem + 'file/info' + ticket))['state']:
                break
            time.sleep(3)
        z = zipfile.ZipFile(io.BytesIO(get(stem + 'file' + ticket)))
        for f in z.namelist():
            y = zipfile.ZipFile(io.BytesIO(z.read(f))) if f.endswith('.zip') else z
            g = next(i for i in y.namelist() if i.endswith('.asc')) if y is not z else f
            if g.endswith('.asc'):
                with rasterio.MemoryFile(y.read(g), ext='.asc') as m, m.open() as d:
                    into(out, t, d)
    save(name, out)


def wide():
    """Copernicus DEM GLO-30: the country round the map, Austria's side too (its summits are some tens of metres too low)"""
    out, t = grid('wide')
    for n in (46, 47):
        for e in (11, 12):
            f = f'Copernicus_DSM_COG_10_N{n}_00_E0{e}_00_DEM'
            stream(out, t, f'https://copernicus-dem-30m.s3.amazonaws.com/{f}/{f}.tif')
    save('wide', out)


def sat():
    """Sentinel-2 L2A of 2025-09-19, a day without a cloud: red, green, blue, near infrared"""
    x0, z0, nx, nz, s = BOXES['sat']
    out, t = np.full((4, nz, nx), np.nan, 'f4'), grid('sat')[1]
    for zone, q in (('32', 'QS'), ('32', 'PS'), ('32', 'QT'), ('32', 'PT'), ('33', 'TM'), ('33', 'UM'), ('33', 'TN'), ('33', 'UN')):
        for i, b in enumerate(('B04', 'B03', 'B02', 'B08')):
            try:
                stream(out[i], t, f'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/{zone}/T/{q}/2025/9/S2C_{zone}T{q}_20250919_0_L2A/{b}.tif')
            except rasterio.errors.RasterioIOError:
                print('no picture', zone + q)
                break
    save('sat', out)


def cover():
    """ESA WorldCover 2021, 10 m: its class at every point (10 trees, 20 shrubs, 30 grass, 40 crops, 50 built, 60 bare, 70 snow, 80 water, 90 wetland, 100 moss)"""
    out, t = grid('cover')
    for q in ('N45E009', 'N45E012'):
        stream(out, t, f'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{q}_Map.tif', Resampling.mode)
    save('cover', out)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    jobs = {'all': all_, 'towers': towers, **{k: (lambda k=k: trento(k)) for k in ('launch', 'sasso', 'vajolet', 'sella', 'marmolada')}, 'wide': wide, 'sat': sat, 'cover': cover}
    for name in sys.argv[1:] or jobs:
        jobs[name]()
