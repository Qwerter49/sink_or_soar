/* The designs that you can have on a sail (the workshop, config/glider-setup.js), as paintings for the sail's picture.
     TOPS     the upper skin: f(g, w, h, c), in the colors c: { le (front edge), body, te (back), tip }
     UNDERS   the undersail of the Sport 3 and the Litespeed RX: f(g, w, h, c), in the colors c: { front, stripe, back }
   g: a 2D canvas; w across from tip to tip, h from the front edge (0) to the back edge of the whole wing (h). Every design is drawn in parts of the wing,
   so it fits any glider: s 0 the keel .. 1 the tip, on both halves alike, and c 0 the front edge .. 1 the back edge.
   `panels`, the sail as its maker sews it, is not here: drawTop in render/glider-model.js and paintUnder in render/sails.js draw it.
   To add one: write it here under a new name and give that name a line in config/glider-setup.js (PARTS).
   Uses: nothing. Used by: config/glider-setup.js, render/sails.js. */
SW.sailPaint = (() => {
  'use strict';
  const EDGE = 0.17; // how far back the front edge's own cloth goes, as part of the chord

  // Draws one half of the wing twice, mirrored: draw() works in s and c
  function halves(g, w, h, draw) {
    for (const sd of [-1, 1]) {
      g.save();
      g.translate(w / 2, 0);
      g.scale((sd * w) / 2, h);
      draw(sd);
      g.restore();
    }
  }
  function shape(g, color, corners) {
    g.fillStyle = color;
    g.beginPath();
    for (const p of corners) g.lineTo(...p);
    g.fill();
  }
  const whole = (g, w, h, color) => {
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
  };
  // A band across the whole wing, from c0 back to c1
  const band = (g, color, c0, c1, from = 0) =>
    shape(g, color, [
      [from, c0],
      [1, c0],
      [1, c1],
      [from, c1]
    ]);

  const TOPS = {
    // The front edge's color back over nearly half of the wing, with a line of the back's behind it
    front(g, w, h, c) {
      whole(g, w, h, c.body);
      halves(g, w, h, () => {
        band(g, c.le, 0, 0.42);
        band(g, c.te, 0.42, 0.47);
      });
    },
    // Rays from the nose
    sunburst(g, w, h, c) {
      const RAYS = 9;
      whole(g, w, h, c.body);
      halves(g, w, h, () => {
        // where a ray ends: along the back edge out to s .55 or so, then up the tip
        const far = t => (t < 0.55 ? [t / 0.55, 1] : [1, 1 - (t - 0.55) / 0.45]);
        for (let i = 0; i < RAYS; i++) {
          const a = i / RAYS,
            b = (i + 0.5) / RAYS;
          shape(g, i % 2 ? c.te : c.le, [[0, -0.02], far(a), ...(a < 0.55 && b > 0.55 ? [[1, 1]] : []), far(b)]);
        }
        band(g, c.le, 0, EDGE * 0.7);
      });
    },
    // The left wing in one color, the right in the other
    halves(g, w, h, c) {
      whole(g, w, h, c.body);
      g.fillStyle = c.te;
      g.fillRect(w / 2, 0, w / 2, h);
      halves(g, w, h, () => {
        band(g, c.le, 0, EDGE);
        shape(g, c.le, [
          [0.9, 0],
          [1, 0],
          [1, 1],
          [0.82, 1]
        ]);
      });
    },
    // Three swirls, one over the keel and one on each wing, with lighter spots where the dye ran
    tiedye(g, w, h, c) {
      const colors = [c.le, c.body, c.te, c.body],
        ARMS = 8;
      whole(g, w, h, c.body);
      g.globalAlpha = 0.8;
      for (const [x, y, reach] of [
        [w * 0.5, h * 0.62, w * 0.34],
        [w * 0.14, h * 0.6, w * 0.2],
        [w * 0.86, h * 0.6, w * 0.2]
      ])
        for (let r = reach; r > 0; r -= w / 400)
          for (let k = 0; k < ARMS; k++) {
            const far = (r / w) * 2048, // (the turn of the arms is the same in a small picture)
              a = (k / ARMS) * Math.PI * 2 + far * 0.013 + Math.sin(far * 0.21) * 0.07;
            g.fillStyle = colors[k % 4];
            g.beginPath();
            g.moveTo(x, y);
            g.arc(x, y, r, a, a + 0.86);
            g.fill();
          }
      g.globalAlpha = 0.16;
      for (let i = 0; i < 420; i++) {
        g.fillStyle = i % 3 ? '#f4ead2' : colors[i % 4];
        g.beginPath();
        g.arc((((i * 397.3) % 2048) / 2048) * w, (((i * 211.7) % 512) / 512) * h, ((8 + ((i * 7) % 26)) * w) / 2048, 0, 7);
        g.fill();
      }
      g.globalAlpha = 1;
    },
    // The butterfly of the new Falcon (render/sails.js), in your colors
    monarch(g, w, h, c) {
      SW.sails.monarch(g, w, h, c.le, [c.te, c.body, c.le, c.le, c.body]);
    }
  };

  const UNDERS = {
    plain: (g, w, h, c) => whole(g, w, h, c.front),
    // Stripes from front to back, slanted outward
    stripes(g, w, h, c) {
      whole(g, w, h, c.front);
      halves(g, w, h, () => {
        for (const [color, s0, s1] of [
          [c.stripe, 0.3, 0.42],
          [c.back, 0.47, 0.5],
          [c.stripe, 0.62, 0.68]
        ])
          shape(g, color, [
            [s0, 0],
            [s1, 0],
            [s1 - 0.1, 1],
            [s0 - 0.1, 1]
          ]);
      });
    },
    // Arrows that point ahead, one inside the other
    arrows(g, w, h, c) {
      whole(g, w, h, c.front);
      halves(g, w, h, () => {
        for (const [color, s0, s1] of [
          [c.stripe, 0, 0.18],
          [c.back, 0.32, 0.42],
          [c.stripe, 0.54, 0.6]
        ])
          shape(g, color, [
            [s0, 0],
            [s1, 0],
            [s1 + 0.22, 1],
            [s0 + 0.22, 1]
          ]);
      });
    },
    checks(g, w, h, c) {
      const ACROSS = 40,
        DEEP = 9;
      whole(g, w, h, c.front);
      for (let j = 0; j < DEEP; j++)
        for (let i = 0; i < ACROSS; i++) {
          if ((i + j) % 2) continue;
          g.fillStyle = j === DEEP - 2 ? c.back : c.stripe;
          g.fillRect((i * w) / ACROSS, (j * h) / DEEP, w / ACROSS, h / DEEP);
        }
    }
  };
  return { TOPS, UNDERS };
})();
