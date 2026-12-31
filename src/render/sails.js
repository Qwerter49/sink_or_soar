/* The sails that come with a glider: the ones you rent are one color with a leading edge of another (the Alpha orange and blue, the Falcon red and white),
   the used Falcon is white with a red front and the new one is the monarch, color panels on black behind a red leading edge. A used Sport 3 and a used Litespeed
   have a set sail too. Any other sail has the colors
   saved as `scheme` (SCHEMES in render/glider-model.js), and so does the pilot under these: a design here only replaces the sail's own colors.

   A design: { name, le, body, te, tip, paint(g, w, h) }. The four colors are for what matches the sail on the detailed craft (nose cone, keel pocket,
     knuckles). paint draws the whole picture: w across from tip to tip, h from the front edge (0) to the back edge (h). It is stretched over the wing.
   To change a color: DESIGNS. The monarch's panels: PANELS and INK.
   The undersail of the Sport 3 and the Litespeed RX (paintUnder): a front panel, a stripe and a back panel between the seams that the real ones have, all
     from the four colors, inside the band of the front edge. To change: UNDER.
   Which glider wears which: of(). In career mode the designs are named as its gliders are (WINGS in modes/career.js).
   What you pick in the workshop goes over all of this: config/glider-setup.js (colors).
   Uses: modes/career.js (flying), render/wing-shape.js. Used by: render/glider-model.js (wearSail), render/parked-gliders.js, sail-paint.js, src/workshop/. */
(function () {
  'use strict';
  const RED = '#d01c26',
    WHITE = '#f4f2ec',
    INK = '#141213',
    BLUE = '#1259c8',
    NAVY = '#1b2a45',
    SAND = '#d9cfb4',
    TEAL = '#2b7f84',
    GRAPHITE = '#2a2c31',
    WINE = '#8e2430',
    EDGE = 0.17; // how far back a leading edge of its own color goes, as part of the chord

  const plain = color => (g, w, h) => {
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
  };
  // One color, with another along the front edge
  const edged = (body, edge) => (g, w, h) => {
    plain(body)(g, w, h);
    g.fillStyle = edge;
    g.fillRect(0, 0, w, h * EDGE);
    g.fillStyle = 'rgba(0,0,0,.3)'; // the seam between the two cloths
    g.fillRect(0, h * EDGE, w, h / 200);
  };

  // White, and red from the front edge back over the front of the top
  const RED_TO = 0.4; // part of the chord
  function redFront(g, w, h) {
    plain(WHITE)(g, w, h);
    g.fillStyle = RED;
    g.fillRect(0, 0, w, h * RED_TO);
    g.fillStyle = 'rgba(0,0,0,.3)'; // the seam between the two cloths
    g.fillRect(0, h * RED_TO, w, h / 200);
  }

  /* ---------- The monarch ---------- */
  /* One half of the wing, both halves alike. A panel: its color and the corners of its outline, which is rounded between them. A corner is [s, c]:
     s from the keel (0) to the tip (1), c from behind the leading edge (0) to the back edge (1). */
  // prettier-ignore
  const PANELS = [
    ['#0a6bd4', [[0.350, 0.35], [0.306, 0.32], [0.253, 0.27], [0.186, 0.25], [0.134, 0.23], [0.080, 0.27], [0.045, 0.33], [0.027, 0.40], [0.027, 0.48], [0.032, 0.58], [0.046, 0.66], [0.090, 0.69], [0.143, 0.69], [0.226, 0.60], [0.294, 0.50], [0.336, 0.41]]], // blue
    ['#6fdc0c', [[0.571, 0.31], [0.542, 0.29], [0.501, 0.28], [0.447, 0.29], [0.392, 0.33], [0.348, 0.42], [0.302, 0.52], [0.261, 0.60], [0.265, 0.65], [0.312, 0.67], [0.374, 0.64], [0.455, 0.55], [0.520, 0.46], [0.559, 0.38]]], // green
    ['#ff5a0a', [[0.470, 0.91], [0.458, 0.77], [0.428, 0.68], [0.372, 0.67], [0.295, 0.70], [0.218, 0.70], [0.160, 0.72], [0.095, 0.74], [0.052, 0.76], [0.029, 0.81], [0.024, 0.89], [0.035, 0.93], [0.114, 0.95], [0.197, 0.93], [0.277, 0.95], [0.356, 0.95], [0.409, 0.96], [0.452, 0.95]]], // orange
    ['#d8101c', [[0.882, 0.81], [0.863, 0.49], [0.818, 0.39], [0.735, 0.35], [0.649, 0.34], [0.574, 0.41], [0.508, 0.51], [0.468, 0.59], [0.464, 0.63], [0.477, 0.64], [0.532, 0.57], [0.596, 0.55], [0.671, 0.60], [0.747, 0.66], [0.809, 0.77], [0.855, 0.89], [0.877, 0.90]]], // red
    ['#f8d40c', [[0.762, 0.85], [0.718, 0.74], [0.653, 0.67], [0.583, 0.64], [0.524, 0.65], [0.493, 0.69], [0.484, 0.74], [0.487, 0.80], [0.505, 0.88], [0.547, 0.92], [0.625, 0.93], [0.704, 0.93], [0.756, 0.91]]] // yellow
  ];
  // edge, colors, ink: others than its own for the front edge, the five panels and what is round them (render/sail-paint.js, sail-layouts.js)
  function monarch(g, w, h, edge = RED, colors = null, ink = INK) {
    edged(ink, edge)(g, w, h);
    for (const side of [-1, 1])
      for (const [i, [color, corners]] of PANELS.entries()) {
        const at = corners.map(([s, c]) => [(w / 2) * (1 + side * s), h * (EDGE + c * (1 - EDGE))]),
          mid = i => [0, 1].map(j => (at[i % at.length][j] + at[(i + 1) % at.length][j]) / 2);
        g.fillStyle = colors ? colors[i] : color;
        g.beginPath();
        g.moveTo(...mid(at.length - 1));
        at.forEach((p, k) => g.quadraticCurveTo(...p, ...mid(k)));
        g.fill();
      }
  }

  /* ---------- The undersail ----------
     front, stripe, back: which of the sail's colors the three panels have. band: the cloth of the front edge, which goes round to the underside: its
     color, how wide (m), and from where on it is the whole tip (s). */
  const UNDER = {
    sport: { front: 'le', stripe: 'body', back: 'te', band: { color: '#17181b', wide: 0.085, tip: 0.951 } },
    gecko: { front: 'body', stripe: 'te', back: 'le', band: { color: '#e9ebec', wide: 0.075, tip: 0.951 } },
    rx: { front: 'body', stripe: 'te', back: 'le', band: { color: '#e9ebec', wide: 0.07, tip: 0.985 } },
    t3: { front: 'body', stripe: 'te', back: 'le', band: { color: '#e9ebec', wide: 0.07, tip: 0.985 } }
  };
  /* Paints the undersail of wing W (render/wing-shape.js) in the colors sc. w across from tip to tip, h from the front edge to the back edge of the whole
     wing. sc.under: { front, stripe, back } of its own, each if picked, and { paint } for another design (config/glider-setup.js, sail-paint.js); { full } when
     that design has its own front edge (sail-layouts.js). */
  function paintUnder(g, w, h, W, sc) {
    const { band, ...panels } = UNDER[W.key],
      own = sc.under || {},
      [front, stripe, back] = ['front', 'stripe', 'back'].map(k => own[k] || sc[panels[k]]),
      STEPS = 60,
      // fills from the line c = from(s) back to c = to(s), on both sides
      fill = (color, from, to) => {
        g.fillStyle = color;
        g.beginPath();
        for (let i = -STEPS; i <= STEPS; i++) g.lineTo((w / 2) * (1 + i / STEPS), h * from(Math.abs(i / STEPS)));
        for (let i = STEPS; i >= -STEPS; i--) g.lineTo((w / 2) * (1 + i / STEPS), h * to(Math.abs(i / STEPS)));
        g.fill();
      },
      seam = i => s => SW.wing.seam(W, i, s);
    if (own.full) return own.paint(g, w, h);
    if (own.paint) own.paint(g, w, h, { front, stripe, back });
    else {
      plain(front)(g, w, h);
      fill(stripe, seam(0), seam(1));
      fill(back, seam(1), () => 1);
      g.strokeStyle = 'rgba(0,0,0,.3)'; // the seams
      g.lineWidth = h / 170;
      for (const i of [0, 1]) {
        g.beginPath();
        for (let k = -STEPS; k <= STEPS; k++) g.lineTo((w / 2) * (1 + k / STEPS), h * seam(i)(Math.abs(k / STEPS)));
        g.stroke();
      }
    }
    fill(
      band.color,
      () => 0,
      s => Math.min(1, band.wide / Math.max(0.05, W.backM(s) - W.frontM(s)) + Math.max(0, (s - band.tip + 0.07) / 0.07) ** 3)
    );
  }

  /* ---------- Mylar (the workshop, Litespeed RX) ----------
     The panels of the top that are film show what is behind them: the inside of the undersail, darker than from outside, with a little shade of their own,
     and the frame and battens inside the wing. Behind the end of the undersail there is only air, so there the sail itself lets a little through. */
  const SHOWS = 0.45, // how much of the undersail comes through the film
    DARKER = 0.3, // how much darker it is in there than from below
    SHADE = 0.06, // the film's own shadow over its color
    SKY = 0.18, // how much comes through where there is no undersail
    FRAME_SEEN = { low: 0.14, high: 0.34, ultra: 0.5, max: 0.55 }; // how plain the structure is, by graphics level
  const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  // A copy of picture c, only where mask is opaque
  function within(c, mask) {
    const g = c.getContext('2d');
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(mask, 0, 0);
    g.globalCompositeOperation = 'source-over';
    return c;
  }
  // The mask: opaque where paint(g, w, h) put white on black
  function maskOf(paint, w, h) {
    const c = canvas(w, h),
      g = c.getContext('2d');
    paint(g, w, h);
    const picture = g.getImageData(0, 0, w, h),
      at = picture.data;
    for (let i = 0; i < at.length; i += 4) at[i + 3] = at[i];
    g.putImageData(picture, 0, 0);
    return c;
  }
  // The tubes and battens inside wing W
  function inside(W, w, h) {
    const c = canvas(w, h),
      g = c.getContext('2d'),
      line = (s0, c0, s1, c1, wide) => {
        for (const side of [-1, 1]) {
          g.lineWidth = wide * w;
          g.beginPath();
          g.moveTo((w / 2) * (1 + side * s0), h * c0);
          g.lineTo((w / 2) * (1 + side * s1), h * c1);
          g.stroke();
        }
      };
    g.strokeStyle = '#101114';
    g.lineCap = 'round';
    for (const s of W.battens) line(s, 0.05, s, 0.97, 0.0022);
    line(0, 0.56, W.cross, 0.08, 0.006); // the crossbar
    line(0, 0.04, 0, 0.99, 0.005); // the keel
    line(0, 0.04, W.cross, 0.08, 0.006); // the front tubes
    line(W.cross, 0.08, 0.98, 0.14, 0.005);
    return c;
  }
  /* Makes film of the top picture that was just drawn on g: the whole canvas of a sail, the top in its upper half and the undersail under it, as large.
     W: the wing; paint: white where the top is film (config/glider-setup.js). */
  function mylar(g, W, paint) {
    const { canvas: whole } = g,
      w = whole.width,
      h = whole.height / 2,
      level = SW.gfx && SW.gfx.level ? SW.gfx.level() : 'low',
      mask = maskOf(paint, w, h),
      behind = canvas(w, h),
      b = behind.getContext('2d'),
      // the cloth behind the end of the undersail, or ahead of it
      part = aft => {
        const c = canvas(w, h),
          p = c.getContext('2d');
        p.beginPath();
        p.moveTo(0, aft ? h : 0);
        for (const side of [-1, 1])
          for (const [s, end] of side < 0 ? [...W.under].reverse() : W.under) p.lineTo((w / 2) * (1 + side * s), h * end);
        p.lineTo(w, aft ? h : 0);
        p.fill();
        return within(c, mask);
      };
    b.drawImage(whole, 0, h, w, h, 0, 0, w, h);
    b.fillStyle = `rgba(0,0,0,${DARKER})`;
    b.fillRect(0, 0, w, h);
    const shade = canvas(w, h),
      sh = shade.getContext('2d');
    sh.fillRect(0, 0, w, h);
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = SHOWS;
    g.drawImage(within(behind, part(false)), 0, 0);
    g.globalAlpha = SHADE;
    g.drawImage(within(shade, mask), 0, 0);
    g.globalAlpha = FRAME_SEEN[level] || FRAME_SEEN.low;
    g.drawImage(within(inside(W, w, h), mask), 0, 0);
    g.globalCompositeOperation = 'destination-out';
    g.globalAlpha = SKY;
    g.drawImage(part(true), 0, 0);
    g.restore();
  }
  // Material m of a sail lets through what its picture leaves open
  function film(m, on = false) {
    if (m.transparent === on) return;
    m.transparent = on;
    m.needsUpdate = true;
  }

  // As edged, with a band of another color along the back edge
  const banded = (body, edge, back) => (g, w, h) => {
    edged(body, edge)(g, w, h);
    g.fillStyle = back;
    g.fillRect(0, h * (1 - 2 * EDGE), w, h * 2 * EDGE);
    g.fillStyle = 'rgba(0,0,0,.3)'; // the seam
    g.fillRect(0, h * (1 - 2 * EDGE), w, h / 200);
  };

  const sail = (name, body, le, paint) => ({ name, le, body, te: body, tip: body, paint: paint || edged(body, le) });
  const DESIGNS = {
    alpha: sail('Rental orange', '#ee5a06', BLUE),
    school: sail('Rental red', '#c60c14', WHITE),
    usedFalcon: sail('Red front', WHITE, RED, redFront),
    falcon: sail('Monarch', INK, RED, monarch),
    usedSport: { name: 'Sun faded', le: NAVY, body: SAND, te: TEAL, tip: NAVY, paint: banded(SAND, NAVY, TEAL) },
    usedRx: { name: 'Old team red', le: GRAPHITE, body: WINE, te: WHITE, tip: GRAPHITE, paint: banded(WINE, GRAPHITE, WHITE) }
  };
  SW.sails = {
    film,
    mylar,
    DESIGNS,
    UNDER,
    paintUnder,
    monarch: (g, w, h, edge, colors, ink) => monarch(g, w, h, edge, colors, ink),
    // The design on glider `key` (of GLIDERS) as you fly it now, or null for the colors picked in the menu. The Alpha is a rental everywhere
    of: key => DESIGNS[key === 'alpha' ? key : SW.career.flying(key)] || null,
    // The design of a glider that career mode names `wing`, or null (render/parked-gliders.js)
    ofWing: wing => DESIGNS[wing] || null
  };
})();
