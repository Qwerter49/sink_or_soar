#!/usr/bin/env python3
"""Draws the relief maps in pictures/map-*.jpg from the public AWS Terrain Tiles.  Needs: pip install numpy pillow pyarrow shapely.
   python3 maps.py [name ...]       Lakes, rivers and the sea are OpenStreetMap's, through Overture Maps.
Only needed when a site is added or a point moves. Every point here must also stand, with its source, in the site's chapter."""
import io, math, os, sys, urllib.request
from urllib.parse import urlparse
import numpy as np
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs, shapely, shapely.wkb
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
TILES = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
OVERTURE = '2026-12-16.0'
SIZE = (1500, 1050)
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'

# name: middle lat, lon, width in km, points (label, lat, lon, kind, where the label goes: r l t b)
# kinds: launch (red), landing (green), no (red cross: no hang gliders, or emergency only), place (white)
MAPS = {
    'lookout': (34.915, -85.445, 16, [
        ('Lookout launch', 34.89628, -85.44605, 'launch', 'r')]),
    'hensons': (35.357, -85.340, 8, [
        ('Radial ramp and Burnside', 35.34940, -85.33166, 'launch', 'r'), ('Main LZ', 35.3658, -85.3476, 'landing', 'l')]),
    'rio': (-22.975, -43.245, 15, [
        ('Pedra Bonita ramp', -22.9879, -43.2790, 'launch', 'l'), ('Praia do Pepino', -23.0015, -43.2732, 'landing', 'b'),
        ('Christ the Redeemer', -22.95195, -43.21058, 'place', 'r')]),
    'swiss': (46.63, 7.90, 36, [
        ('Niederhorn ramp', 46.71007, 7.77323, 'launch', 'l'), ('Wurmegg', 46.5563, 7.8877, 'launch', 'b'),
        ('Schilthorn', 46.5583, 7.8327, 'launch', 'l'), ('Stechelberg', 46.5561, 7.9023, 'landing', 'r'),
        ('First', 46.6575, 8.0551, 'launch', 't'), ('Grund', 46.6202, 8.0294, 'no', 'l'), ('Bodmi', 46.6287, 8.0436, 'no', 'r'),
        ('Lehn', 46.6808, 7.8239, 'landing', 'r'),
        ('Eiger', 46.57763, 8.00547, 'place', 'r'), ('Jungfrau', 46.53677, 7.96259, 'place', 'r')]),
    'dolomites': (46.50, 11.94, 44, [
        ('Col Rodella', 46.496, 11.756, 'launch', 'l'), ('Campitello', 46.4765, 11.752, 'landing', 'l'),
        ('Canazei', 46.46977, 11.77732, 'landing', 'r'), ("Duca d'Aosta", 46.53599, 12.08664, 'launch', 't'),
        ('Campo di Sotto', 46.52046, 12.13192, 'landing', 'b'), ('Selva', 46.5523, 11.7654, 'no', 'l'),
        ('Corvara', 46.55039, 11.87025, 'no', 'r'), ('La Villa', 46.58493, 11.90134, 'no', 'r'),
        ('Piz Boè', 46.50892, 11.8283, 'place', 'r'), ('Marmolada', 46.43455, 11.85135, 'place', 'r'),
        ('Sassolungo', 46.52494, 11.73531, 'place', 'l')]),
    'moab': (38.52, -109.60, 24, [
        ('Anticline Overlook', 38.467, -109.628, 'launch', 'r'), ('Moab', 38.5733, -109.5498, 'place', 'r')]),
    'valle': (19.115, -100.125, 33, [
        ('El Peñón launch', 19.06162, -100.09058, 'launch', 'r'), ('La Torre', 19.18459, -100.11363, 'launch', 'r'),
        ('El Piano', 19.04279, -100.10447, 'landing', 'b'), ('Lake field', 19.1825, -100.1281, 'landing', 'l'),
        ('Peñitas', 19.09299, -100.06674, 'landing', 'r'), ('Hongos', 19.13537, -100.05527, 'landing', 'r'),
        ('Saucos', 19.15450, -100.00475, 'landing', 'r'), ('Airstrip: keep 2 km away', 19.14556, -100.07556, 'no', 'l'),
        ('Divisadero', 19.12827, -100.24884, 'place', 'b'), ('Maguey', 19.09202, -100.16673, 'place', 'l'),
        ('Espinazo', 19.04575, -100.15621, 'place', 'b'), ('San Agustín', 19.11641, -100.09539, 'place', 'l')]),
}
COLOUR = {'launch': (200, 30, 30), 'landing': (22, 120, 52), 'no': (200, 30, 30), 'place': (40, 40, 40)}

def pixel(lat, lon, z):
    n = 256 * 2 ** z
    return (lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n

def degrees(x, y, z):
    n = 256 * 2 ** z
    return math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / n)))), x / n * 360 - 180

def water(south, west, north, east):
    """Water areas in the box, as shapely polygons."""
    more, proxy = {}, os.environ.get('HTTPS_PROXY')
    if proxy:
        p = urlparse(proxy)
        parts = dict(scheme=p.scheme, host=p.hostname, port=p.port, username=p.username, password=p.password)
        more['proxy_options'] = {k: v for k, v in parts.items() if v}
    if os.environ.get('SSL_CERT_FILE'):
        more['tls_ca_file_path'] = os.environ['SSL_CERT_FILE']
    s3, box = fs.S3FileSystem(anonymous=True, region='us-west-2', **more), lambda k: pc.field('bbox', k)
    rows = ds.dataset(f'overturemaps-us-west-2/release/{OVERTURE}/theme=base/type=water', filesystem=s3, format='parquet').to_table(
        filter=(box('xmax') > west) & (box('xmin') < east) & (box('ymax') > south) & (box('ymin') < north), columns=['geometry'])
    frame = shapely.box(west, south, east, north)
    for g in rows['geometry'].to_pylist():
        for part in shapely.get_parts(shapely.make_valid(shapely.wkb.loads(g)).intersection(frame)):
            if part.geom_type == 'Polygon' and not part.is_empty:
                yield part

def relief(lat, lon, width):
    metre = 40075016 * math.cos(math.radians(lat))
    z = min(14, math.ceil(math.log2(metre * SIZE[0] / (256 * width * 1000))))
    span = width * 1000 / metre * 256 * 2 ** z
    w, h = span, span * SIZE[1] / SIZE[0]
    cx, cy = pixel(lat, lon, z)
    x0, y0 = cx - w / 2, cy - h / 2
    tx0, ty0, tx1, ty1 = int(x0 // 256), int(y0 // 256), int((x0 + w) // 256), int((y0 + h) // 256)
    ground = np.zeros(((ty1 - ty0 + 1) * 256, (tx1 - tx0 + 1) * 256))
    for ty in range(ty0, ty1 + 1):
        for tx in range(tx0, tx1 + 1):
            raw = urllib.request.urlopen(TILES.format(z=z, x=tx, y=ty), timeout=60).read()
            a = np.asarray(Image.open(io.BytesIO(raw)).convert('RGB')).astype(float)
            ground[(ty-ty0)*256:(ty-ty0+1)*256, (tx-tx0)*256:(tx-tx0+1)*256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    ground = ground[int(y0 - ty0 * 256):int(y0 - ty0 * 256 + h), int(x0 - tx0 * 256):int(x0 - tx0 * 256 + w)]
    step = metre / (256 * 2 ** z)
    gy, gx = np.gradient(ground, step)
    length = np.sqrt(gx ** 2 + gy ** 2 + 1)
    shade = np.clip((0.5 * gx + 0.5 * gy + 0.707) / length, 0, 1)   # light from the north-west, 45 degrees up
    low, high = np.percentile(ground, [1, 99.5])
    t = np.clip((ground - low) / max(high - low, 1), 0, 1)[..., None]
    stops = np.array([[206, 220, 190], [232, 226, 196], [214, 190, 156], [190, 168, 150], [250, 250, 250]], float)
    at = t * (len(stops) - 1); i = np.clip(at.astype(int), 0, len(stops) - 2)[..., 0]
    colour = stops[i] + (stops[i + 1] - stops[i]) * (at - i[..., None])
    picture = colour * (0.35 + 0.92 * shade[..., None])
    return Image.fromarray(np.clip(picture, 0, 255).astype('uint8')).resize(SIZE, Image.LANCZOS), (x0, y0, w, h, z)

def draw(name):
    lat, lon, width, points = MAPS[name]
    image, (x0, y0, w, h, z) = relief(lat, lon, width)
    pen = ImageDraw.Draw(image)
    north, west = degrees(x0, y0, z); south, east = degrees(x0 + w, y0 + h, z)
    blue = Image.new('L', SIZE)
    brush = ImageDraw.Draw(blue)
    def flat(ring):
        return [((px - x0) / w * SIZE[0], (py - y0) / h * SIZE[1]) for px, py in (pixel(b, a, z) for a, b in ring.coords)]
    for part in water(south, west, north, east):
        brush.polygon(flat(part.exterior), fill=255)
        for hole in part.interiors:
            brush.polygon(flat(hole), fill=0)
    image.paste((150, 186, 214), (0, 0), blue)
    font, small = ImageFont.truetype(FONT, 27), ImageFont.truetype(FONT, 21)
    halo = dict(stroke_width=4, stroke_fill='white')
    for label, a, o, kind, side in points:
        px, py = pixel(a, o, z)
        x, y = (px - x0) / w * SIZE[0], (py - y0) / h * SIZE[1]
        c, r = COLOUR[kind], 11
        if kind == 'launch':
            pen.polygon([(x, y - 16), (x + 14, y + 10), (x - 14, y + 10)], fill=c, outline='white', width=2)
        elif kind == 'landing':
            pen.ellipse([x - r, y - r, x + r, y + r], fill=c, outline='white', width=2)
        elif kind == 'no':
            for width_, colour in ((9, 'white'), (5, c)):
                pen.line([x - 9, y - 9, x + 9, y + 9], fill=colour, width=width_); pen.line([x - 9, y + 9, x + 9, y - 9], fill=colour, width=width_)
        else:
            pen.ellipse([x - 5, y - 5, x + 5, y + 5], fill=c, outline='white', width=2)
        at, anchor = {'r': ((x + 20, y), 'lm'), 'l': ((x - 20, y), 'rm'), 't': ((x, y - 22), 'mb'), 'b': ((x, y + 18), 'mt')}[side]
        pen.text(at, label, font=font, fill=c, anchor=anchor, **halo)
    bar = next(b for b in (10, 5, 2, 1) if b / width < 0.3)
    length = bar / width * SIZE[0]
    pen.line([30, SIZE[1] - 34, 30 + length, SIZE[1] - 34], fill='white', width=11); pen.line([30, SIZE[1] - 34, 30 + length, SIZE[1] - 34], fill='black', width=5)
    pen.text((30, SIZE[1] - 46), f'{bar} km', font=small, fill='black', anchor='lb', **halo)
    pen.text((SIZE[0] - 24, 24), 'North is up', font=small, fill='black', anchor='rt', **halo)
    out = os.path.join(HERE, 'pictures', f'map-{name}.jpg')
    image.save(out, quality=84, optimize=True)
    print(out, os.path.getsize(out) // 1024, 'KB')

for name in sys.argv[1:] or MAPS:
    draw(name)
