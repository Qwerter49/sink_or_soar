"""Downloads the ground that the Valle de Bravo map (docs/VALLE.md) is made from into tmp/valle, which git ignores.
     python3 -m venv tmp/valle/v && tmp/valle/v/bin/pip install rasterio pyproj
     tmp/valle/v/bin/python tools/valle/fetch.py          everything (about 10 minutes)
     tmp/valle/v/bin/python tools/valle/fetch.py lago     only that: a name of BOXES
   All of it is open and needs no account; the terms are in docs/VALLE.md, "The data".
   Every grid is saved turned to the map's frame: metres, x to the east, z to the south, 0,0 at HOME; row 0 is the northernmost. Nothing known: NaN."""
import io, json, math, os, sys, time, urllib.request, zipfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np, rasterio
from rasterio.transform import Affine
from rasterio.warp import reproject, Resampling
from pyproj import CRS

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'tmp', 'valle')
HOME = (19.06162, -100.09058)  # latitude, longitude: the launch at El Penon, as the race's task sheets have it
FRAME = CRS.from_proj4(f'+proj=tmerc +lat_0={HOME[0]} +lon_0={HOME[1]} +k=1 +x_0=0 +y_0=0 +ellps=GRS80')
# name: x0, z0 (the first point), points across, points down, step (m), each point the mean of its square
BOXES = {
    'all': (-19000, -21000, 3601, 3601, 10),  # the whole square
    'north': (-19000, -21000, 3601, 1901, 10),  # where INEGI has its 5 m ground: the lake, the town, Saucos
    'lago': (-5400, -15400, 601, 641, 5),  # the lake field, Santa Maria and the town's shore
    'wide': (-40000, -44000, 2049, 2049, 40),  # to the horizon, past the Nevado de Toluca
    'sat': (-19000, -21000, 3601, 3601, 10),
    'satwide': (-40000, -44000, 1025, 1025, 80),
    'cover': (-19000, -21000, 3601, 3601, 10),
}


def get(url, tries=4):
    for k in range(tries):
        try:
            return urllib.request.urlopen(url, timeout=180).read()
        except OSError:
            if k == tries - 1:
                raise
            time.sleep(4 * (k + 1))


def grid(name):
    x0, z0, nx, nz, s = BOXES[name]
    return np.full((nz, nx), np.nan, 'f4'), Affine(s, 0, x0 - s / 2, 0, -s, -z0 + s / 2)


def into(out, t, d, nodata=None, how=None):
    """Lays an open file into the grid where the grid has nothing yet."""
    got = np.full_like(out, np.nan)
    how = how or (Resampling.average if d.res[0] < t.a else Resampling.bilinear)
    reproject(rasterio.band(d, 1), got, dst_transform=t, dst_crs=FRAME, resampling=how, src_nodata=nodata, dst_nodata=np.nan)
    np.copyto(out, got, where=np.isnan(out))


def stream(out, t, url, how=Resampling.average):
    """The same from a file on the web, reading no more of it than the grid needs"""
    with rasterio.open('/vsicurl/' + url) as d:
        into(out, t, d, 0, how)


def save(name, a):
    print(name, a.shape, 'from', np.nanmin(a), 'to', np.nanmax(a), 'empty', round(float(np.isnan(a).mean()), 4), flush=True)
    np.save(os.path.join(OUT, name + '.npy'), a)


def all_():
    """INEGI's continuum of 15 m, out of the open terrain tiles on Amazon (zoom 13: a point every 9 m)"""
    out, t = grid('all')
    n = 2**13
    col = lambda lon: int((lon + 180) / 360 * n)
    row = lambda lat: int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
    tiles = [(i, j) for i in range(col(-100.28), col(-99.92) + 1) for j in range(row(19.26), row(18.91) + 1)]
    url = 'https://s3.amazonaws.com/elevation-tiles-prod/geotiff/13/%d/%d.tif'
    with ThreadPoolExecutor(8) as pool:
        got = list(pool.map(lambda c: get(url % c), tiles))
    # (joined first: laid one by one they would leave seams)
    mem = [rasterio.MemoryFile(b).open() for b in got]
    from rasterio.merge import merge

    a, mt = merge(mem, nodata=-32768)
    with rasterio.MemoryFile() as m:
        with m.open(driver='GTiff', width=a.shape[2], height=a.shape[1], count=1, dtype='float32', crs=mem[0].crs, transform=mt) as d:
            d.write(a[0].astype('f4'), 1)
        with m.open() as d:
            into(out, t, d, -32768, Resampling.cubic)
    save('all', out)


def sheets():
    """Every sheet of INEGI's 5 m ground (edition 2017) in rows A to D of the two maps that hold the north of the square: most exist, those south of 19.125 N only east of 100 W"""
    for m in ('E14A46', 'E14A47'):
        for r in 'ABCD':
            for k in '1234':
                j = json.loads(get(f'https://www.inegi.org.mx/app/geo2/elevacionesmex/getF10KDescarga.do?res=5&mod=T&cve={m}{r}{k}'))
                if j:
                    yield j[0]['cve_carta'], j[0]['url_descarga'] + '_b.zip'


def sheet(s):
    """One of them as a file that rasterio opens"""
    name, url = s
    file = os.path.join(OUT, name + '.tif')
    if not os.path.exists(file):
        z = zipfile.ZipFile(io.BytesIO(get(url)))
        part = lambda end: z.read(next(f for f in z.namelist() if f.lower().endswith(end)))
        h = dict(l.split()[:2] for l in part('.hdr').decode().splitlines() if l.strip())
        nx, nz, s = int(h['NCOLS']), int(h['NROWS']), float(h['XDIM'])
        a = np.frombuffer(part('.bil'), '<f4').reshape(nz, nx)
        t = Affine(s, 0, float(h['ULXMAP']) - s / 2, 0, -s, float(h['ULYMAP']) + s / 2)
        a = np.where(a < 0, -9999, a).astype('f4')
        with rasterio.open(file, 'w', driver='GTiff', width=nx, height=nz, count=1, dtype='float32', crs=CRS.from_epsg(6369), transform=t, nodata=-9999) as d:
            d.write(a, 1)
    return file


def inegi5(name):
    from rasterio.merge import merge

    with ThreadPoolExecutor(4) as pool:
        files = list(pool.map(sheet, sheets()))
    print(len(files), 'sheets', flush=True)
    out, t = grid(name)
    a, mt = merge(files)
    with rasterio.MemoryFile() as m:
        with m.open(driver='GTiff', width=a.shape[2], height=a.shape[1], count=1, dtype='float32', crs=CRS.from_epsg(6369), transform=mt, nodata=-9999) as d:
            d.write(a[0], 1)
        with m.open() as d:
            into(out, t, d, -9999)
    save(name, out)


def wide():
    """Copernicus DEM GLO-30: the country round the map, out to the Nevado de Toluca"""
    out, t = grid('wide')
    for n in (18, 19):
        for w in (100, 101):
            f = f'Copernicus_DSM_COG_10_N{n}_00_W{w}_00_DEM'
            stream(out, t, f'https://copernicus-dem-30m.s3.amazonaws.com/{f}/{f}.tif')
    save('wide', out)


def sat(name):
    """Sentinel-2 L2A of 2026-02-19, the week of the El Penon race, a day without a cloud: red, green, blue"""
    x0, z0, nx, nz, s = BOXES[name]
    out, t = np.full((3, nz, nx), np.nan, 'f4'), grid(name)[1]
    for q in ('LG', 'MG', 'LF', 'MF'):
        for i, b in enumerate(('B04', 'B03', 'B02')):
            stream(out[i], t, f'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/14/Q/{q}/2026/2/S2C_14Q{q}_20260219_0_L2A/{b}.tif')
    save(name, out)


def cover():
    """ESA WorldCover 2021, 10 m: its class at every point (10 trees, 20 shrubs, 30 grass, 40 crops, 50 built, 60 bare, 80 water, 90 wetland)"""
    out, t = grid('cover')
    for q in ('N18W102', 'N18W099'):
        try:
            stream(out, t, f'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{q}_Map.tif', Resampling.mode)
        except rasterio.errors.RasterioIOError as e:
            print(q, e)
    save('cover', out)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    jobs = {'all': all_, 'north': lambda: inegi5('north'), 'lago': lambda: inegi5('lago'), 'wide': wide, 'sat': lambda: sat('sat'), 'satwide': lambda: sat('satwide'), 'cover': cover}
    for name in sys.argv[1:] or jobs:
        jobs[name]()
