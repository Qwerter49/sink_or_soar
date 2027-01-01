"""Downloads what the Moab map (docs/MOAB.md) is made from into tmp/moab, which git ignores. Step 1 of 2; then make-data.py.
     python3 -m venv tmp/moab/v && tmp/moab/v/bin/pip install rasterio scipy pillow pyproj
     tmp/moab/v/bin/python tools/moab/fetch.py          everything (about 4 minutes)
     tmp/moab/v/bin/python tools/moab/fetch.py far      only that: far, near, sat, photo or wilson
   All of it is public and needs no account. The terms: src/world/worlds/open-data/LICENSE-DATA.md.
   Every grid is saved already turned to the map's frame: metres, x to the east, z to the south, 0,0 at HOME; row 0 is the northernmost."""
import json, os, sys, urllib.request
import numpy as np, rasterio
from rasterio.transform import Affine
from rasterio.warp import reproject, Resampling
from rasterio.windows import from_bounds
from pyproj import CRS, Transformer

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'tmp', 'moab')
HOME = (38.46680, -109.62790)  # latitude, longitude: the tip of Anticline Overlook
FRAME = CRS.from_proj4(f'+proj=tmerc +lat_0={HOME[0]} +lon_0={HOME[1]} +k=1 +x_0=0 +y_0=0 +ellps=GRS80')
USGS = '/vsicurl/https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/'
# name: x0, z0 (the first point), points across, points down, step (m), each point the mean of its square
BOXES = {
    'far': (-41000, -49000, 4100, 4100, 20),
    'near': (-3000, -5000, 3000, 3250, 2),
    'sat': (-41000, -49000, 4100, 4100, 20),
    'photo': (-3000, -5000, 3000, 3250, 2),
    'wilson': (21400, 20600, 2000, 1900, 1),  # Wilson Arch: its laser survey and its air photo
    'wilsonWide': (19900, 19100, 510, 510, 10),  # ...and the country round it
}


def grid(name, bands=None):
    x0, z0, nx, nz, s = BOXES[name]
    return np.full((nz, nx) if bands is None else (bands, nz, nx), np.nan, 'f4'), Affine(s, 0, x0 - s / 2, 0, -s, -z0 + s / 2)


def into(name, out, t, d, band, how=Resampling.average):
    """Lays one file's band into the grid where the grid has nothing yet."""
    nz, nx = out.shape
    b = Transformer.from_crs(FRAME, d.crs, always_xy=True).transform_bounds(t.c, t.f + t.e * nz, t.c + t.a * nx, t.f)
    b = (max(b[0], d.bounds.left), max(b[1], d.bounds.bottom), min(b[2], d.bounds.right), min(b[3], d.bounds.top))
    if b[0] >= b[2] or b[1] >= b[3]:
        return
    w = from_bounds(*b, d.transform).round_offsets().round_lengths()
    thin = max(1, int(t.a / 2 / abs(d.transform.a) / (1 if d.crs.is_projected else 1e9)))
    a = d.read(band, window=w, out_shape=(int(w.height / thin), int(w.width / thin)), resampling=Resampling.average).astype('f4')
    wt = d.window_transform(w) * Affine.scale(w.width / a.shape[1], w.height / a.shape[0])
    a[(a < -1000) | (a > 30000) | ((a == 0) & (d.dtypes[0] == 'uint16'))] = np.nan  # (0: outside the satellite's picture)
    got = np.full_like(out, np.nan)
    reproject(a, got, src_transform=wt, src_crs=d.crs, dst_transform=t, dst_crs=FRAME, resampling=how, src_nodata=np.nan, dst_nodata=np.nan)
    np.copyto(out, got, where=np.isnan(out))


def save(name, a):
    print(name, a.shape, 'from', np.nanmin(a), 'to', np.nanmax(a), 'empty', float(np.isnan(a).mean()), flush=True)
    np.save(os.path.join(OUT, name + '.npy'), a)


def far():
    """USGS 3DEP 1/3 arc-second (10 m): the whole map"""
    out, t = grid('far')
    for n in ('n39w110', 'n40w110', 'n39w111', 'n40w111', 'n39w109', 'n40w109'):
        into('far', out, t, rasterio.open(f'{USGS}13/TIFF/current/{n}/USGS_13_{n}.tif'), 1)
    save('far', out)


def near():
    """USGS 3DEP 1 m laser survey (projects UT_WestEast_B22 and UT_FEMA_FS_FlamingGorge_2020_B20): the launch and the landing field"""
    out, t = grid('near')
    west, gorge = 'UT_WestEast_B22', 'UT_FEMA_FS_FlamingGorge_2020_B20'  # (the second one goes on where the first ends, 3.7 km north of the launch)
    for p, k in ((west, 'x61y426'), (west, 'x62y426'), (west, 'x61y427'), (west, 'x62y427'), (gorge, 'x61y427'), (gorge, 'x62y427')):
        into('near', out, t, rasterio.open(f'{USGS}1m/Projects/{p}/TIFF/USGS_1M_12_{k}_{p}.tif'), 1)
    save('near', out)


def sat():
    """Sentinel-2 L2A of 2024-04-03: the colours: red, green, blue, near infrared"""
    out, t = grid('sat', 4)
    for q in ('12SXH', '12SWH', '12SXJ', '12SWJ'):  # (the first one holds the flying area; the others are the same pass to the west and north)
        for i, b in enumerate(('B04', 'B03', 'B02', 'B08')):
            u = f'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/12/S/{q[3:]}/2024/4/S2B_{q}_20240403_0_L2A/{b}.tif'
            try:
                into('sat', out[i], t, rasterio.open('/vsicurl/' + u), 1)
            except rasterio.errors.RasterioIOError:
                print('no picture', q)
                break
    save('sat', out)


def photo(name='photo'):
    """NAIP air photo of 2024-07-07 (USDA, public domain), 0.6 m, through Microsoft's Planetary Computer: red, green, blue, near infrared"""
    api = 'https://planetarycomputer.microsoft.com/api/'
    token = json.load(urllib.request.urlopen(api + 'sas/v1/token/naip', timeout=40))['token']
    out, t = grid(name, 4)
    x0, z0, nx, nz, s = BOXES[name]
    w, so, e, n = Transformer.from_crs(FRAME, 4326, always_xy=True).transform_bounds(x0, -z0 - nz * s, x0 + nx * s, -z0)
    ask = {'collections': ['naip'], 'bbox': [w, so, e, n], 'datetime': '2024-01-01/2024-12-31', 'limit': 50}
    r = urllib.request.Request(api + 'stac/v1/search', json.dumps(ask).encode(), {'Content-Type': 'application/json'})
    for f in json.load(urllib.request.urlopen(r, timeout=40))['features']:
        print(f['id'], flush=True)
        d = rasterio.open('/vsicurl/' + f['assets']['image']['href'] + '?' + token)
        for i in range(4):
            into(name, out[i], t, d, i + 1)
    save('photo' if name == 'photo' else name + 'Photo', out)


def wilson():
    """Wilson Arch: the 1 m survey (project UT_StatewideCenSouth_2020_A20), 10 m round it, and the air photo"""
    out, t = grid('wilson')
    p = 'UT_StatewideCenSouth_2020_A20'
    for k in ('x64y424', 'x64y423'):
        into('wilson', out, t, rasterio.open(f'{USGS}1m/Projects/{p}/TIFF/USGS_1M_12_{k}_{p}.tif'), 1)
    save('wilson', out)
    out, t = grid('wilsonWide')
    into('wilsonWide', out, t, rasterio.open(f'{USGS}13/TIFF/current/n39w110/USGS_13_n39w110.tif'), 1)
    save('wilsonWide', out)
    photo('wilson')


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    jobs = dict(far=far, near=near, sat=sat, photo=photo, wilson=wilson)
    for k in sys.argv[1:] or jobs:
        jobs[k]()
