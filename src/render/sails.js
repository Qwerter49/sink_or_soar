/* The sails that come with a glider: one plain color for the ones you rent (the Alpha orange, the Falcon red), white with a red front for the used Falcon
   and a monarch butterfly for the new one. Any other sail has the colors picked in the menu (SCHEMES in render/glider-model.js), and so does the pilot under
   these: a design here only replaces the sail's own colors.

   A design: { name, le, body, te, tip, paint(g, w, h) }. The four colors are for what matches the sail on the detailed craft (nose cone, keel pocket,
     knuckles). paint draws the whole picture: w across from tip to tip, h from the front edge (0) to the back edge (h). It is stretched over the wing, so
     a shape has to be drawn through plan() to look right in the air.
   To change a color: DESIGNS. The monarch: ORANGE, INK and SPOT, its veins and borders in monarch(), in meters on the wing.
   Which glider wears which: of(). In career mode the designs are named as its gliders are (WINGS in modes/career.js).
   Uses: modes/career.js (flying). Used by: render/glider-model.js (wearSail). */
(function () {
  'use strict';
  const HALF = 5.3, // m: from the keel to a tip, as the wing is modeled (render/glider-model.js)
    frontAt = s => -2.5 + 2.9 * s + 0.05 * s ** 6, // m along the keel to the front and the back edge; s: 0 the keel .. 1 the tip
    backAt = s => 0.98 - 0.1 * s;

  const plain = color => (g, w, h) => {
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
  };

  // White, and red from the front edge back over the front of the top
  const RED = '#d01c26',
    WHITE = '#f4f2ec',
    RED_TO = 0.4; // part of the chord
  function redFront(g, w, h) {
    plain(WHITE)(g, w, h);
    g.fillStyle = RED;
    g.fillRect(0, 0, w, h * RED_TO);
    g.fillStyle = 'rgba(0,0,0,.3)'; // the seam between the two cloths
    g.fillRect(0, h * RED_TO, w, h / 200);
  }

  /* ---------- The monarch ---------- */
  const ORANGE = { front: '#ec5f10', back: '#ffa029', deep: 'rgba(190,48,0,.07)' },
    INK = '#16100e',
    SPOT = '#fff6e6',
    PALE = '#ffc878';
  /* Drawing on one half of the wing as seen from above: x m from the keel toward the tip, z m back (the front edge at the keel is at -2.5). side: 1 right, -1 left */
  function plan(g, w, h, side) {
    const put = ([x, z]) => {
      const s = x / HALF,
        z0 = frontAt(Math.abs(s));
      return [(w / 2) * (1 + side * s), (h * (z - z0)) / (backAt(Math.abs(s)) - z0)];
    };
    function shape(points, color) {
      g.fillStyle = color;
      g.beginPath();
      points.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...put(p)));
      g.closePath();
      g.fill();
    }
    // A curve from a to b, pulled toward `by`, in steps
    const curve = (a, by, b, n = 24) =>
      Array.from({ length: n + 1 }, (_, i) => {
        const t = i / n,
          k = 1 - t;
        return [0, 1].map(j => k * k * a[j] + 2 * k * t * by[j] + t * t * b[j]);
      });
    // A line along points, from w0 to w1 m wide
    function ribbon(points, w0, w1, color) {
      const left = [],
        right = [];
      points.forEach((p, i) => {
        const a = points[Math.max(0, i - 1)],
          b = points[Math.min(points.length - 1, i + 1)],
          dx = b[0] - a[0],
          dz = b[1] - a[1],
          r = (w0 + ((w1 - w0) * i) / (points.length - 1)) / 2 / (Math.hypot(dx, dz) || 1);
        left.push([p[0] - dz * r, p[1] + dx * r]);
        right.unshift([p[0] + dz * r, p[1] - dx * r]);
      });
      shape([...left, ...right], color);
    }
    // An oval: long and wide (m, half), turned by `turn` rad from the span toward the back
    const oval = (x, z, long, wide, turn, color) =>
      shape(
        Array.from({ length: 20 }, (_, i) => {
          const a = (i / 20) * Math.PI * 2,
            p = Math.cos(a) * long,
            q = Math.sin(a) * wide;
          return [x + p * Math.cos(turn) - q * Math.sin(turn), z + p * Math.sin(turn) + q * Math.cos(turn)];
        }),
        color
      );
    return { shape, curve, ribbon, oval };
  }
  function monarch(g, w, h) {
    const base = g.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, ORANGE.front);
    base.addColorStop(1, ORANGE.back);
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    for (const side of [-1, 1]) {
      const { shape, curve, ribbon, oval } = plan(g, w, h, side);
      // Veins: [from, pulled toward, to, width at the start and at the end]
      const veins = [
        // the front wing: its long cell, and the veins that leave it
        [[0.05, -1.75], [1.5, -0.95], [2.75, -0.42], 0.1, 0.07],
        [[0.05, -1.5], [1.3, -0.55], [2.45, -0.05], 0.1, 0.07],
        [[2.75, -0.42], [2.75, -0.18], [2.45, -0.05], 0.07, 0.07],
        [[2.75, -0.42], [3.5, -0.12], [4.5, 0.25], 0.07, 0.05],
        [[2.76, -0.3], [3.4, 0.05], [4.25, 0.5], 0.07, 0.05],
        [[2.66, -0.14], [3.2, 0.2], [3.85, 0.75], 0.07, 0.05],
        [[2.45, -0.05], [2.9, 0.3], [3.35, 0.8], 0.07, 0.05],
        [[1.75, -0.4], [2.4, 0.1], [2.85, 0.85], 0.07, 0.05],
        // where the front wing lies over the back wing
        [[0.05, -1.25], [1.5, -0.35], [2.3, 0.95], 0.13, 0.09],
        // the back wing: its cell and its veins
        [[0.05, -0.95], [0.75, -0.6], [1.2, -0.05], 0.08, 0.06],
        [[0.05, -0.8], [0.3, -0.1], [0.75, 0.2], 0.08, 0.06],
        [[1.2, -0.05], [1.05, 0.15], [0.75, 0.2], 0.06, 0.06],
        [[1.2, -0.05], [1.6, 0.35], [1.85, 0.9], 0.06, 0.05],
        [[1.05, 0.1], [1.3, 0.45], [1.42, 0.9], 0.06, 0.05],
        [[0.75, 0.2], [0.92, 0.5], [0.98, 0.9], 0.06, 0.05],
        [[0.36, -0.15], [0.52, 0.4], [0.53, 0.9], 0.06, 0.05]
      ].map(([a, by, b, w0, w1]) => [curve(a, by, b), w0, w1]);
      // the orange is deeper along the veins
      for (const wide of [0.42, 0.3, 0.2]) for (const [line] of veins) ribbon(line, wide, wide, ORANGE.deep);
      for (const [line, w0, w1] of veins) ribbon(line, w0, w1, INK);

      // the dark borders: along the front, the tip, and the back with an arch between every two veins
      const along = (from, to, n, at) => Array.from({ length: n + 1 }, (_, i) => at(from + ((to - from) * i) / n)),
        front = (x, in_) => [x, frontAt(x / HALF) + in_];
      shape([...along(0, HALF, 40, x => front(x, -0.1)), ...along(HALF, 0, 40, x => front(x, 0.3 + 0.012 * x * x))], INK);
      shape(
        [
          front(3.5, -0.1),
          ...curve(front(3.5, 0.4), [4.25, 0.15], [4.15, 0.55]),
          ...curve([4.15, 0.55], [4.1, 0.8], [3.7, 1.1]),
          [5.4, 1.1],
          [5.4, 0]
        ],
        INK
      );
      const ends = [0, 0.53, 0.98, 1.42, 1.85, 2.3, 2.85, 3.35, 3.85, 4.4],
        inner = ends.slice(1).flatMap((x, i) => curve([ends[i], 0.52], [(ends[i] + x) / 2, 0.74], [x, 0.52], 8));
      shape([[0, 1.1], ...inner, [4.4, 1.1]], INK);

      // white spots: two rows in the back border, one along the front, bigger ones at the tip
      ends.slice(1, -1).forEach((x, i) => {
        const m = (ends[i] + x) / 2;
        oval(m, 0.73, 0.075, 0.05, 0, SPOT);
        for (const d of [-0.12, 0.12]) oval(m + d, 0.87, 0.042, 0.032, 0, SPOT);
      });
      for (let x = 0.7; x < 3.4; x += 0.42) oval(...front(x, 0.13), 0.06, 0.036, 0.5, SPOT);
      [
        [3.62, -0.17, 0.2, 0.06, PALE],
        [4.0, 0.03, 0.18, 0.06, PALE],
        [4.38, 0.24, 0.15, 0.055, SPOT],
        [4.42, 0.46, 0.13, 0.05, SPOT],
        [4.2, 0.68, 0.1, 0.045, SPOT],
        [4.72, 0.36, 0.07, 0.04, SPOT],
        [4.78, 0.56, 0.07, 0.04, SPOT],
        [4.6, 0.74, 0.06, 0.035, SPOT],
        [4.98, 0.5, 0.05, 0.03, SPOT],
        [4.95, 0.7, 0.05, 0.03, SPOT]
      ].forEach(([x, z, long, wide, color]) => oval(x, z, long, wide, 0.5, color));
      // half of the body, over the keel
      shape(curve([0, -2.6], [0.26, -1.2], [0, 1]), INK);
    }
  }

  const one = (name, color) => ({ name, le: color, body: color, te: color, tip: color, paint: plain(color) });
  const DESIGNS = {
    alpha: one('Rental orange', '#ee5a06'),
    school: one('Rental red', '#c60c14'),
    usedFalcon: { name: 'Red front', le: RED, body: WHITE, te: WHITE, tip: WHITE, paint: redFront },
    falcon: { name: 'Monarch', le: INK, body: ORANGE.back, te: INK, tip: INK, paint: monarch }
  };
  SW.sails = {
    DESIGNS,
    // The design on glider `key` (of GLIDERS) as you fly it now, or null for the colors picked in the menu. The Alpha is a rental everywhere
    of: key => DESIGNS[key === 'alpha' ? key : SW.career.flying(key)] || null
  };
})();
