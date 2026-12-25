/* Works out the colours of the pilot's glory (src/render/glory.js) from how water drops scatter sunlight, and prints them as the table RINGS
   there.
   Run:  node tools/make-glory-table.mjs [radius] [spread]     radius: of the drops, in thousandths of a mm (default 6)
                                                              spread: how much they differ, as a share of that (default 0.08)
         node tools/make-glory-table.mjs 6 0.08 --show         the same as numbers: angle (degrees), red, green, blue
   Then paste what it prints over RINGS in src/render/glory.js, and set DROPS there to the radius. A small spread gives several rings in clear
   colours; from about 0.15 up only the first is left, and from 0.2 up hardly any colour (real cumulus: 0.25 to 0.35).
   Uses: nothing. Used by: nobody in the game; it is run by hand.

   How: a drop is a few times as wide as a wave of light is long, so rays and rainbows do not explain a glory. mie() is the exact answer for a
   round drop (Mie 1908; the recipe of Bohren and Huffman, "Absorption and Scattering of Light by Small Particles", 1983): how much light goes
   back at each angle. That is added up over drops of many sizes, over the colours of sunlight as the eye sees them, and over the sun's disc,
   which is half a degree wide. Checked with Bohren and Huffman's own example (girth 5.213, bending 1.55: 3.105 and
   2.925), and against Laven (2005): for red light he has rings at 24, 37, 56 and 76 degrees divided by the radius; the reddest places here,
   where all the colours of sunlight overlap, lie at 20, 36, 54 and 70. */
const words = process.argv.slice(2),
  show = words.includes('--show'),
  [RADIUS = 6, SPREAD = 0.08] = words.filter(w => !w.startsWith('--')).map(Number);
const MOST = 14, // degrees from the middle: where the table ends
  STEPS = 96, // places in the table
  SCALE = { low: -0.1, high: 0.8 }; // what the bytes 0 and 255 stand for (LOW and HIGH in glory.js)

/* How much water bends light, by its wavelength (thousandths of a mm). */
const WATER = [
  [0.38, 1.3433],
  [0.4, 1.339],
  [0.45, 1.3363],
  [0.5, 1.334],
  [0.55, 1.333],
  [0.6, 1.3322],
  [0.65, 1.3314],
  [0.7, 1.3307],
  [0.75, 1.3301]
];
function bending(wave) {
  const i = Math.max(
      1,
      WATER.findIndex(([w]) => w >= wave)
    ),
    [w0, n0] = WATER[i - 1],
    [w1, n1] = WATER[i];
  return n0 + ((n1 - n0) * (wave - w0)) / (w1 - w0);
}

/* One drop. x: its girth in waves (2 pi radius / wavelength); m: how much it bends light; cosines: of the angles asked for (-1 = straight back).
   Returns { back: the light at each angle, all: the light sent out in all directions together }, in the same unit. */
function mie(x, m, cosines) {
  const terms = Math.round(x + 4.05 * Math.cbrt(x) + 2),
    top = Math.max(terms, Math.ceil(m * x)) + 16,
    D = new Float64Array(top + 1); // (worked out from the last one down: upward the errors grow)
  for (let n = top; n > 0; n--) D[n - 1] = n / (m * x) - 1 / (D[n] + n / (m * x));
  const waves = cosines.map(() => ({ s1: [0, 0], s2: [0, 0], before: 0, pi: 1 })); // the two directions the light can swing in, as [real, imaginary]
  let psi0 = Math.cos(x),
    psi1 = Math.sin(x),
    chi0 = -Math.sin(x),
    chi1 = Math.cos(x),
    all = 0;
  for (let n = 1; n <= terms; n++) {
    const psi = ((2 * n - 1) / x) * psi1 - psi0,
      chi = ((2 * n - 1) / x) * chi1 - chi0;
    // (t psi - psi1) / (t xi - xi1), with xi = psi - i chi
    const part = t => {
      const a = t * psi - psi1,
        b = -(t * chi - chi1),
        size = a * a + b * b;
      return [(a * a) / size, (-a * b) / size];
    };
    const a = part(D[n] / m + n / x),
      b = part(D[n] * m + n / x),
      share = (2 * n + 1) / (n * (n + 1));
    all += (2 * n + 1) * (a[0] ** 2 + a[1] ** 2 + b[0] ** 2 + b[1] ** 2);
    waves.forEach((w, j) => {
      const mu = cosines[j],
        tau = n * mu * w.pi - (n + 1) * w.before;
      for (const q of [0, 1]) {
        w.s1[q] += share * (a[q] * w.pi + b[q] * tau);
        w.s2[q] += share * (a[q] * tau + b[q] * w.pi);
      }
      [w.before, w.pi] = [w.pi, ((2 * n + 1) * mu * w.pi - (n + 1) * w.before) / n];
    });
    [psi0, psi1, chi0, chi1] = [psi1, psi, chi1, chi];
  }
  return { back: waves.map(w => (w.s1[0] ** 2 + w.s1[1] ** 2 + w.s2[0] ** 2 + w.s2[1] ** 2) / 2), all: 2 * Math.PI * all };
}

/* What the eye makes of a wavelength (nm): the CIE 1931 curves as fitted by Wyman, Sloan and Shirley (2013), and from there to the screen's red,
   green and blue (linear sRGB). */
const bell = (x, mid, below, above) => Math.exp(-0.5 * ((x - mid) / (x < mid ? below : above)) ** 2);
const eye = nm => [
  1.056 * bell(nm, 599.8, 37.9, 31) + 0.362 * bell(nm, 442, 16, 26.7) - 0.065 * bell(nm, 501.1, 20.4, 26.2),
  0.821 * bell(nm, 568.8, 46.9, 40.5) + 0.286 * bell(nm, 530.9, 16.3, 31.1),
  1.217 * bell(nm, 437, 11.8, 36) + 0.681 * bell(nm, 459, 26, 13.8)
];
const screen = ([x, y, z]) => [
  3.2406 * x - 1.5372 * y - 0.4986 * z,
  -0.9689 * x + 1.8758 * y + 0.0415 * z,
  0.0557 * x - 0.204 * y + 1.057 * z
];

/* The light sent back at each angle (degrees from the middle) by a cloud of drops, as red, green, blue: 1 = as much as if the drops sent sunlight
   out evenly in all directions. */
function rings(angles) {
  const cosines = angles.map(a => -Math.cos((a * Math.PI) / 180)),
    sums = angles.map(() => [0, 0, 0]),
    white = [0, 0, 0],
    SIZES = 41;
  for (let nm = 390; nm <= 720; nm += 10) {
    const back = angles.map(() => 0),
      seen = eye(nm);
    let all = 0;
    for (let i = 0; i < SIZES; i++) {
      const u = -3 + (6 * i) / (SIZES - 1), // (a bell curve on a log scale, out to three times the spread)
        many = Math.exp((-u * u) / 2),
        drop = mie((2 * Math.PI * RADIUS * Math.exp(SPREAD * u)) / (nm / 1000), bending(nm / 1000), cosines);
      drop.back.forEach((v, j) => (back[j] += many * v));
      all += many * drop.all;
    }
    for (let q = 0; q < 3; q++) {
      back.forEach((v, j) => (sums[j][q] += ((4 * Math.PI * v) / all) * seen[q]));
      white[q] += seen[q];
    }
  }
  const w = screen(white);
  return sums.map(s => screen(s).map((v, q) => v / w[q]));
}

const SUN = 0.27, // degrees: half the sun's width
  FINE = 0.05,
  fine = rings(Array.from({ length: Math.round((MOST + 2 * SUN) / FINE) + 1 }, (_, i) => i * FINE)),
  at = a => fine[Math.min(fine.length - 1, Math.round(Math.abs(a) / FINE))];
// Over the sun's disc: a slice of it for every place across.
const softened = a => {
  const sum = [0, 0, 0];
  let w = 0;
  for (let x = -SUN; x <= SUN + 1e-9; x += FINE) {
    const k = Math.sqrt(Math.max(0, SUN * SUN - x * x));
    at(a + x).forEach((v, q) => (sum[q] += k * v));
    w += k;
  }
  return sum.map(v => v / w);
};
const table = Array.from({ length: STEPS }, (_, i) => softened((MOST * i) / (STEPS - 1)));
// Only what stands out counts: the even glow round the rings belongs to the cloud's own white, so it is taken off, and the end fades to nothing.
const outer = table.slice(Math.round(STEPS * 0.7)),
  even = [0, 1, 2].map(q => outer.reduce((s, v) => s + v[q], 0) / outer.length);
const smooth = (a, b, x) => ((t = Math.min(1, Math.max(0, (x - a) / (b - a)))) => t * t * (3 - 2 * t))();
const rows = table.map((v, i) => v.map((x, q) => (x - even[q]) * smooth(1, 0.8, i / (STEPS - 1))));
if (show) rows.forEach((v, i) => console.log(((MOST * i) / (STEPS - 1)).toFixed(2).padStart(5), ...v.map(x => x.toFixed(3).padStart(6))));
else {
  const hex = rows
    .flat()
    .map(v =>
      Math.min(255, Math.max(0, Math.round((255 * (v - SCALE.low)) / (SCALE.high - SCALE.low))))
        .toString(16)
        .padStart(2, '0')
    )
    .join('');
  console.log(
    `  const RINGS = // red, green, blue for ${STEPS} angles\n` +
      hex
        .match(/.{1,96}/g)
        .map(l => `    '${l}'`)
        .join(' +\n') +
      ';'
  );
}
