"""Makes the map data of Valle de Bravo (docs/VALLE.md) from what fetch.py downloaded into tmp/valle. Step 2 of 2:
     tmp/valle/v/bin/pip install scipy pillow contourpy shapely
     tmp/valle/v/bin/python tools/valle/make-data.py
     node tools/pack-map-data.cjs src/world/worlds/valle-data.js src/world/worlds/valle-fine-data.js && npm run site-cards
   It writes raw grids into the two data files; the third line packs them. Pictures to check them by: tmp/valle/check-*.png.
   The frame: metres, x to the east, z to the south, 0,0 at HOME in fetch.py. Heights are metres above the sea. A stored value v means off + v * unit.
   Heights of all grids but `wide` are the coefficients of a quadratic spline (spline() in valle-ground.js). Colours are what the satellite saw with the sun's
   light and shade taken out (unlit()): light (log2 of the green's reflectance) and two tints (log2 of red / green and of blue / green), every second point."""
import base64, json, os, sys
import numpy as np
from scipy import ndimage as nd
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch import BOXES

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
RAW = os.path.join(ROOT, 'tmp', 'valle')
# name: x0, z0, points across, points down, step (m), the unit its heights are kept in (m), the file it goes into
GRIDS = {
    'penon': (-400, -400, 161, 161, 5, 0.1, ''),  # the launch
    'shore': (-4400, -14000, 201, 201, 5, 0.1, ''),  # the lake field at Santa Maria
    'bowl': (-4500, -1600, 601, 511, 10, 0.5, ''),  # the rock, the Wall, and the Piano
    'crag': (-4900, -1000, 591, 351, 5, 0.25, ''),  # the rock and the Wall, shaped by hand: crag()
    'torre': (-2840, -14010, 161, 161, 5, 0.1, ''),  # the launch at La Torre
    'lago': (-7000, -17000, 601, 551, 10, 0.5, ''),  # the town, the south end of the lake, La Torre
    'base': (-19000, -21000, 901, 901, 40, 1, ''),  # the whole square
    'wide': (-40000, -44000, 513, 513, 160, 2, ''),  # the horizon
    'mesa': (-17600, -18600, 1601, 1261, 20, 1, '-fine'),  # all that the tasks fly over
}
COLOURS = {'base': 40, 'wide': 320, 'bowl': 20, 'lago': 20, 'penon': 10, 'shore': 10, 'mesa': 20}  # name: step (m)
KINDS = {'base': 40, 'bowl': 10, 'lago': 20, 'shore': 10, 'mesa': 20}
KIND = dict(bare=0, grass=1, trees=2, built=3, water=4, scrub=5)
LIGHT, TINT = 0.125, 0.1  # the units of light and tints, in doublings
SUN = (140, 51.3)  # where it stood when the satellite passed, 17:18 UTC (degrees: compass, height)
LAKE = 1779.4  # m: the lake's level in INEGI's 5 m ground
FIELD = [(-3953, -13525), (-3941, -13514), (-3934, -13503), (-3929, -13480), (-3924, -13455), (-3899, -13453), (-3902, -13469), (-3900, -13494), (-3908, -13521), (-3905, -13530)]  # the lake field's outline (OpenStreetMap contributors, "El Aterrizaje")
TORRE = (-2436, -13612, 2206)  # the top of the run at La Torre: x, z, height
PIANO = (-1462, 2084)
RED = (1.05, 1.22, 0.8)  # red light beside green: over the first the woods are thin, over the second there are none, under the third it is all leaves
raw = {k: np.load(os.path.join(RAW, k + '.npy')) for k in BOXES}


def at(a, box, x, z, order=1):
    """Raw grid a, which lies as BOXES says, at (x, z)"""
    x0, z0, _, _, s = BOXES[box]
    return nd.map_coordinates(a, [(z - z0) / s, (x - x0) / s], order=order, mode='nearest')


def points(x0, z0, nx, nz, t):
    return np.meshgrid(x0 + t * np.arange(nx), z0 + t * np.arange(nz))


def mesh(name, step=None):
    x0, z0, nx, nz, s = GRIDS[name][:5]
    t = step or s
    return points(x0, z0, (nx - 1) * s // t + 1, (nz - 1) * s // t + 1, t)


def mean(a, src, dst):
    """Each point the mean of the square it stands for, when the grid is thinner than its source"""
    k = dst / src
    return nd.gaussian_filter(a, 0.42 * k) if k > 1.3 else a


smooth = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))

# ---------- The ground, 10 m ----------
best = raw['all']
hole = nd.binary_dilation(best < 400, iterations=3)  # (a few points at the lake's shore have no height)
best = best[tuple(nd.distance_transform_edt(hole, return_distances=False, return_indices=True))]
# The 15 m ground comes in steps of a few metres, its contour lines: they are smoothed off every slope that is no cliff
soft = nd.gaussian_filter(best, 1.4)
gz, gx = np.gradient(nd.gaussian_filter(best, 2), 10)
best = soft + (best - soft) * smooth(0.7, 1.1, np.hypot(gx, gz))
# It stands 4.4 m higher than the 5 m ground (the middle of all open, level places in the north), and so do the satellites' radar heights say
known = np.isfinite(raw['north'])
north = np.where(known, raw['north'], 0)
best -= 4.4
full = best[: known.shape[0]]
edge = np.pad(known, ((1, 0), (1, 1)), constant_values=True)  # (the map's own border is no seam)
inside = smooth(0, 20, nd.distance_transform_edt(np.pad(edge, ((0, 1), (0, 0))))[1:-1, 1:-1])
full += inside * (north - full)
print('the 5 m ground covers', round(100 * float(known.sum() / best.size)), '%')


def shaped(h, x, z):
    """What the data is too coarse for: the two launches and the Piano"""
    # The launch: one even slope of 20 degrees to the south-west, 70 m wide. The 15 m data has steps of up to 4 m there, a real launch has none
    a = np.radians(225)
    ux, uz = np.sin(a), -np.cos(a)
    u, v = x * ux + z * uz, -x * uz + z * ux  # m down the run from 0,0, and across it
    plane = np.where(u < -34, 2348.3 + 0.1 * np.minimum(-34 - u, 30), 2348.3 - 0.37 * (u + 34))
    k = smooth(75, 35, np.abs(v)) * smooth(-90, -60, u) * smooth(75, 25, u)
    h = h + k * (plane - h)
    # The Piano: a level plateau; the steps of the data out of it
    d = np.hypot(x - PIANO[0], z - PIANO[1])
    tilt = 1775.5 - 0.012 * (x - PIANO[0]) - 0.012 * (z - PIANO[1])
    h = h + smooth(190, 110, d) * (tilt - h)
    # La Torre: the run down its concrete platform, 22 degrees to the west; the slope under it is as steep as the survey has it, 30 degrees and more
    u, v = TORRE[0] - x, z - TORRE[1]
    plane = TORRE[2] - np.where(u > -5, 0.4 * u, -2 + 0.12 * (u + 5))
    k = smooth(20, 9, np.abs(v)) * smooth(-22, -9, u) * smooth(32, 17, u)
    return h + k * (plane - h)


# ---------- The lake ----------
def lake_of(h, x, z):
    """Where the ground lies at the lake's level, in one piece"""
    wet = (np.abs(h - LAKE) < 0.12) & (x > -9700) & (x < -3000) & (z > -18000) & (z < -12000)
    part, n = nd.label(wet)
    return part == 1 + np.argmax(nd.sum(wet, part, range(1, n + 1)))


def offshore(wet, step):
    """m to the shore: over 0 on the water, under 0 on land"""
    d = nd.distance_transform_edt(wet) - nd.distance_transform_edt(~wet)
    return nd.gaussian_filter(d.astype('f4'), 0.8) * step


lake = lake_of(best, *points(*BOXES['all'][:4], 10))
out10 = offshore(lake, 10)
fine = lake_of(raw['lago'], *points(*BOXES['lago'][:4], 5))  # the shore at the town, every 5 m
out5 = offshore(fine, 5)


def shore(x, z):
    """offshore() at (x, z), from the finer of the two where it reaches"""
    x0, z0, nx, nz, s = BOXES['lago']
    edge = np.minimum(np.minimum(x - x0, x0 + (nx - 1) * s - x), np.minimum(z - z0, z0 + (nz - 1) * s - z))
    k = smooth(20, 120, edge)
    return at(out10, 'all', x, z) * (1 - k) + at(out5, 'lago', x, z) * k


def bed(h, x, z):
    """A bed under the water, which the surveys have as a level floor, so that the ground comes up through the lake's sheet (valle-lake.js) just at the shore. Its depth is made up."""
    d = shore(x, z)
    low = np.maximum(h, LAKE + np.minimum(0.15 - 0.08 * d, 1))
    land = h + (low - h) * smooth(-60, -25, d)  # (only along the shore: the lowland in the south-west lies hundreds of metres under the lake)
    return np.where(d > 0, LAKE - np.minimum(0.3 * d, 12), land)


# ---------- The rock and the Wall ----------
# No fine survey of them is open. Real: the rock's outline and the top edge of the Wall (OpenStreetMap contributors, through Overture Maps 2026-12-16, theme base, type land:
# classes rock and cliff; the Wall's own points are not used, the steep ground lies along them), the heights of the 15 m ground, and that the rock's north-west side is sheer:
# on the satellite picture, with the sun 51 degrees up, a belt 200 m wide lies in black shade there, where the 15 m ground has a slope of 45 degrees, which would still be lit. Made up: every rib, gully and ledge.
# RIM: the top of that north-west side, x, z, from the rock's south-west foot to its north end. It goes with the rock on its right hand.
RIM = [(-2863, 363), (-2816, 296), (-2737, 262), (-2683, 163), (-2574, 87), (-2497, 71), (-2500, -5), (-2454, -77), (-2391, -122), (-2301, -131)]

# ROCK: the whole outline, RIM and the low pale lobes on its south and east side, which are bare rock too although they are no steeper than the slopes round them
ROCK = RIM + [(-2190, -72), (-2122, 38), (-2183, 157), (-2118, 208), (-2102, 300), (-2134, 395), (-2202, 426), (-2242, 475), (-2405, 491), (-2509, 435), (-2608, 374), (-2665, 350), (-2703, 374), (-2771, 412), (-2818, 424)]

# DOME: the foot of its upper part. Photos show a round dome with a full shoulder and sides of about 60 degrees, where the 15 m ground has a cone of 45
DOME = [(-2540, -50), (-2440, -130), (-2330, -130), (-2240, -50), (-2205, 60), (-2215, 170), (-2265, 270), (-2350, 335), (-2450, 350), (-2550, 330), (-2640, 280), (-2700, 200), (-2620, 110), (-2545, 60)]


def crag(h, x, z, s):
    dice = np.random.default_rng(2445)

    def noise(size):
        """Smooth random numbers, about -1 to 1, with lumps of `size` m"""
        a = nd.gaussian_filter(dice.standard_normal(h.shape), size / s / 3.2, mode='wrap')
        return np.clip(a / a.std() / 2, -1.3, 1.3)

    look = lambda a, px, pz: nd.map_coordinates(a, [(pz - z[0, 0]) / s, (px - x[0, 0]) / s], order=1, mode='nearest')
    def inside(line):
        shape = Image.new('L', h.shape[::-1])
        ImageDraw.Draw(shape).polygon([((a - x[0, 0]) / s, (b - z[0, 0]) / s) for a, b in line], fill=1)
        return np.asarray(shape, 'f4')

    # 0. The dome: from the ground at its foot up to the highest ground near by, round like a bell
    deep, near = nd.distance_transform_edt(inside(DOME), return_indices=True)
    foot = h[tuple(near)]
    size = int(2 * 75 / s) + 1
    full = nd.gaussian_filter(nd.maximum_filter(h, size=size), 6)
    t = np.clip(deep * s / 125, 0, 1)
    h = np.maximum(h, nd.gaussian_filter(foot + np.maximum(full - foot, 0) * (1 - (1 - t) ** 2.3) ** (1 / 1.5), 2) - 3)
    # 1. The sheer side. n: m out from the rim, to the north-west; (rx, rz): the rim's nearest point
    n, rx, rz = np.full(h.shape, 1e9), x * 0, z * 0
    side = x * 0
    for (ax, az), (bx, bz) in zip(RIM, RIM[1:]):
        dx, dz = bx - ax, bz - az
        t = np.clip(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1)
        d = np.hypot(x - ax - t * dx, z - az - t * dz)
        near = d < n - 1e-6
        n = np.where(near, d, n)
        rx, rz = np.where(near, ax + t * dx, rx), np.where(near, az + t * dz, rz)
        side = np.where(near, np.sign((x - ax) * dz - (z - az) * dx), side)
    out = (side > 0) & (n < 150)
    foot = nd.gaussian_filter(look(h, rx + (x - rx) / np.maximum(n, 1) * 150, rz + (z - rz) / np.maximum(n, 1) * 150), 3)
    top = look(nd.gaussian_filter(h, 2), rx, rz)
    scree = np.minimum(h, foot + 0.25 * (150 - n))  # the wooded ground at its foot
    h = np.where(out, np.minimum(h, np.maximum(scree, top + 4 - 4.2 * n)), h)
    h = nd.gaussian_filter(h, 0.8)
    # 2. How much of a cliff a place is: the steep ground of the survey, and the rock's own sides
    gz, gx = np.gradient(nd.gaussian_filter(h, 5), s)
    wall = smooth(0.62, 1.0, np.hypot(gx, gz))
    wall = nd.gaussian_filter(nd.grey_dilation(wall, size=5), 4)
    rock = nd.gaussian_filter(inside(ROCK), 3)
    wall = np.maximum(wall, 0.9 * rock)
    edge = np.minimum(np.minimum(x - x.min(), x.max() - x), np.minimum(z - z.min(), z.max() - z))
    wall *= smooth(20, 110, edge)
    # 3. Ribs and gullies run down a face: its foot and its rim step in and out
    gz, gx = np.gradient(nd.gaussian_filter(h, 6), s)
    g = np.maximum(np.hypot(gx, gz), 0.2)

    def down(a, reach):
        """Draws a pattern out along the fall line, `reach` m each way"""
        total = 0
        for way in (-1, 1):
            px, pz = x + 0.0, z + 0.0
            for _ in range(int(reach / s)):
                total = total + look(a, px, pz)
                px, pz = px + way * s * look(gx / g, px, pz), pz + way * s * look(gz / g, px, pz)
        return total / total.std() / 2

    push = 13 * down(noise(75), 70) + 9 * down(noise(30), 90) + 4 * down(noise(17), 90)
    gully = 1 - np.minimum(1, 2.5 * np.abs(down(noise(40), 90)))
    wall = wall * smooth(0.35, 1.0, np.hypot(gx, gz))  # (not over the top)
    h = look(h, x + wall * push * gx / g, z + wall * push * gz / g)
    h -= wall * 9 * gully**2
    # 4. Steeper in its middle, flatter at its foot and its rim
    k = int(2 * 65 / s) + 1
    lo, hi = (nd.gaussian_filter(f(h, size=k), 5) for f in (nd.minimum_filter, nd.maximum_filter))
    t = np.clip((h - lo) / np.maximum(hi - lo, 1), 0, 1)
    h = h + 0.55 * wall * (1 - rock) * (lo + (hi - lo) * smooth(0.14, 0.86, t) - h)
    # 5. Ledges, each a step and a shelf: a few on the Wall. The rock has none, it is grooved from top to foot
    bend = 9 * noise(160) + 3 * noise(35)
    for bed, deep in ((37, 0.62), (14, 0.5)):
        u = (h + bend) / bed
        f = u - np.floor(u)
        on = 0.6 * wall * (1 - 0.95 * rock) * deep * smooth(-0.9, 0.3, noise(85))  # (a ledge comes and goes along the wall)
        h = h + on * bed * (smooth(0.3, 0.85, f) - f)
    return h + wall * 0.7 * noise(12)


def heights(name):
    x, z = mesh(name)
    s = GRIDS[name][4]
    if name == 'crag':
        return crag(at(best, 'all', x, z, 3), x, z, s)
    if name == 'wide':
        return at(mean(raw['wide'], 40, s), 'wide', x, z)
    if name == 'shore':  # the survey's own 5 m, in which the lake field is a tongue of land with a level top 4 m over the water
        return bed(nd.gaussian_filter(at(raw['lago'], 'lago', x, z), 0.7), x, z)
    if name == 'torre':
        return shaped(nd.gaussian_filter(at(raw['lago'], 'lago', x, z), 0.7), x, z)
    h = bed(shaped(at(mean(best, 10, s), 'all', x, z, 3 if s < 10 else 1), x, z), x, z)
    if name == 'bowl':  # the same rock here, for the far side of the fine grid's border and for the map of shadows (dolomites-rock.js)
        x0, z0, nx, nz, t = GRIDS['crag'][:5]
        fine = nd.gaussian_filter(heights('crag'), 0.8)[::2, ::2]
        j, i = (x0 - GRIDS[name][0]) // s, (z0 - GRIDS[name][1]) // s
        a, b = max(0, -j), max(0, -i)
        h[i + b : i + fine.shape[0], j + a : j + fine.shape[1]] = fine[b:, a:]
    return h


def unlit(bands, h, step):
    """The reflectance without the sun's light and shade. Ground that lay in the dark takes the colour of the lit ground round it."""
    az, el = np.radians(SUN)
    sx, sy, sz = np.sin(az) * np.cos(el), np.sin(el), -np.cos(az) * np.cos(el)
    gz, gx = np.gradient(h, step)
    cos = np.clip((-gx * sx + sy - gz * sz) / np.sqrt(1 + gx * gx + gz * gz), 0, 1)
    dark = cos < 0.3
    up = np.tan(el) * step
    for k in range(1, int(300 / step) + 1):  # the shadow that taller ground casts
        dark |= nd.shift(h, (np.cos(az) * k, -np.sin(az) * k), order=0, mode='nearest') > h + up * k + 4
    dark = nd.binary_dilation(dark)
    light = 0.4 + 0.6 * cos / sy
    sure = ~nd.binary_dilation(dark, iterations=2) & (cos > 0.45)
    out = []
    for b in bands:
        b = np.minimum(b / np.clip(light, 0.55, 1.3), 1)
        fill, weight = 0, 1e-9
        for wide in (60, 200, 700):  # the nearest well lit ground counts most
            g = nd.gaussian_filter(sure.astype('f4'), wide / step)
            k = 0.02 ** (wide / 200)
            fill, weight = fill + nd.gaussian_filter(np.where(sure, b, 0), wide / step) * k, weight + g * k
        out.append(np.where(dark, fill / weight, b))
    print('  in the dark', round(100 * dark.mean(), 1), '%')
    return np.array(out)


def pack(a, x0, z0, step, unit, off, bytes_=1):
    v = np.clip(np.round((a - off) / unit), 0, 256**bytes_ - 1).astype('<u2' if bytes_ == 2 else 'u1')
    cells = dict(raw=base64.b64encode(v.tobytes()).decode(), w=a.shape[1], bytes=bytes_)
    return dict(x0=x0, z0=z0, nx=a.shape[1], nz=a.shape[0], step=step, unit=unit, off=off, cells=cells)


data = {'': {}, '-fine': {}}
for name, (x0, z0, nx, nz, s, unit, file) in GRIDS.items():
    h = heights(name)
    assert h.shape == (nz, nx), (name, h.shape)
    print(name, 'from', round(float(h.min())), 'to', round(float(h.max())))
    data[file][name] = pack(h if name == 'wide' else nd.spline_filter(h, order=2, mode='mirror'), x0, z0, s, unit, 200, 2)

# ---------- What covers it: ESA WorldCover's classes, drawn together ----------
c = raw['cover']
kind = np.full(c.shape, KIND['grass'], 'u1')
for k, v in {10: 'trees', 20: 'scrub', 50: 'built', 60: 'bare', 80: 'water'}.items():
    kind[c == k] = KIND[v]
# The lake is where the ground lies at its level: the land cover saw the water plants of 2021 as fields
x, z = points(*BOXES['all'][:4], 10)
ground = Image.new('L', kind.shape[::-1])
ImageDraw.Draw(ground).polygon([((a - x[0, 0]) / 10, (b - z[0, 0]) / 10) for a, b in FIELD], fill=1, outline=1)
field = np.asarray(ground) > 0
near = nd.binary_dilation(lake, iterations=6)
kind[near & ~lake & (kind == KIND['water'])] = KIND['grass']
kind[lake] = KIND['water']
kind[field] = KIND['grass']
# The land cover has the whole bowl under the launch as woods. The picture shows them broken by slopes of dry grass and bare earth, which are redder than they are green
red = nd.gaussian_filter(np.maximum(raw['sat'][0], 30), 0.6) / nd.gaussian_filter(np.maximum(raw['sat'][1], 30), 0.6)
bowl = (x > -6500) & (x < 2500) & (z > -2500) & (z < 4500)
kind[bowl & (kind == KIND['trees']) & (red > RED[0])] = KIND['scrub']
kind[bowl & np.isin(kind, [KIND['grass'], KIND['bare'], KIND['scrub']]) & (red < RED[2])] = KIND['trees']
kind[bowl & np.isin(kind, [KIND['trees'], KIND['scrub']]) & (red > RED[1])] = KIND['grass']
print('the lake:', round(lake.sum() / 1e4, 1), 'km2')
for name, s in KINDS.items():
    x0, z0, file = GRIDS[name][0], GRIDS[name][1], GRIDS[name][6]
    x, z = mesh(name, s)
    share = np.stack([at(mean((kind == v).astype('f4'), 10, s), 'cover', x, z) for v in range(len(KIND))])
    k = share.argmax(0)
    data[file][name + 'Kind'] = pack(k, x0, z0, s, 1, 0)
    print(name, {n: round(100 * float((k == v).mean()), 1) for n, v in KIND.items()})

# ---------- Its colours ----------
clear = {}
for box, src in (('satwide', raw['wide']), ('sat', best)):
    x0, z0, nx, nz, s = BOXES[box]
    sat = np.maximum(raw[box], 30) / 10000
    print(box, 'middle of each band', np.round(np.median(sat, (1, 2)), 3))
    ground = src if box == 'sat' else at(mean(src, 40, s), 'wide', *points(x0, z0, nx, nz, s))
    clear[box] = np.minimum(unlit(sat, ground, s), 0.4)  # (a tin roof or a greenhouse throws back more than any ground)
water = np.maximum(raw['sat'], 30) / 10000
# (roofs and concrete would shine as white ground between the game's own houses)
built = nd.gaussian_filter((kind == KIND['built']).astype('f4'), 1.5)
clear['sat'] *= np.minimum(1, (0.4 - 0.27 * np.clip(2 * built, 0, 1)) / np.maximum(clear['sat'][1], 1e-3))
clear['sat'] = np.where(kind == KIND['water'], water, clear['sat'])
for name, s in COLOURS.items():
    x0, z0, file = GRIDS[name][0], GRIDS[name][1], GRIDS[name][6]
    x, z = mesh(name, s)
    box = 'satwide' if name == 'wide' else 'sat'
    r, g, b = (at(mean(clear[box][k], BOXES[box][4], s), box, x, z) for k in range(3))
    light = np.log2(np.clip(g, 0.012, 0.9))
    red, blue = (nd.gaussian_filter(np.log2(np.maximum(c, 0.004) / np.maximum(g, 0.004)), 0.7)[::2, ::2] for c in (r, b))
    data[file][name + 'Light'] = pack(light, x0, z0, s, LIGHT, -6.5)
    data[file][name + 'Red'] = pack(red, x0, z0, 2 * s, TINT, -1.5)
    data[file][name + 'Blue'] = pack(blue, x0, z0, 2 * s, TINT, -2.5)
    look = np.clip(np.stack([r, g, b], -1) * 2.6, 0, 1) ** (1 / 2.2)
    Image.fromarray((look * 255).astype('u1')).save(os.path.join(RAW, f'check-{name}.png'))

# ---------- The lake's outline, for its sheet of water ----------
# 25 m wider than the lake: the ground cuts it off at the shore
import shapely
from contourpy import contour_generator

x0, z0, nx, nz, _ = BOXES['all']
x, z = points(-9800, -18200, 1401, 1281, 5)
ring = shapely.Polygon(max(contour_generator(x, z, shore(x, z)).lines(0), key=len)).buffer(25).simplify(5).exterior.coords
with open(os.path.join(ROOT, 'src/world/worlds/valle-lake-data.js'), 'w') as f:
    f.write(f'''/* The outline of the lake of Valle de Bravo, 25 m outside its shore: x, z, x, z ... in metres (docs/VALLE.md). Made by tools/valle/make-data.py from INEGI's 5 m ground.
   Terms: open-data/LICENSE-DATA.md. Used by: world/worlds/valle-lake.js. */
// prettier-ignore
SW.valleLakeData = {{ level: {LAKE}, ring: {json.dumps([round(v) for c in ring[:-1] for v in c], separators=(',', ':'))} }};
''')
print('the lake has', len(ring), 'corners')

for file, grids in data.items():
    what = 'mesa (20 m), which a phone does without' if file else 'penon, torre, shore and crag (5 m), bowl and lago (10 m), base (40 m), wide (160 m)'
    HEAD = f'''/* Valle de Bravo: map data. Made by tools/valle/make-data.py, which says how to make it again and what each grid is (docs/VALLE.md).
   The frame: metres, x to the east, z to the south, 0,0 at the launch of El Penon. A cell v means off + v * unit.
   {what}: ground heights; ...Light, ...Red, ...Blue: the ground's colour, as
   doublings of light; ...Kind: what covers it (KIND in valle-ground.js).
   Sources: heights INEGI, Modelo Digital de Elevacion tipo terreno 5 m (2017) and Continuo de Elevaciones Mexicano 15 m, and on the horizon Copernicus DEM;
   colours contain modified Copernicus Sentinel data 2026; cover ESA WorldCover 2021 (CC BY 4.0). Terms: open-data/LICENSE-DATA.md.
   Each grid is packed without loss by tools/pack-map-data.cjs and turned into a typed array by SW.unpack (src/util/unpack.js).
   Uses: util/unpack.js. Used by: world/worlds/valle-ground.js. */
SW.valle{'Fine' if file else 'Data'} = SW.unpack('''
    with open(os.path.join(ROOT, f'src/world/worlds/valle{file}-data.js'), 'w') as f:
        f.write(HEAD + json.dumps(grids) + ');\n')
