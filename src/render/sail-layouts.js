/* The sail designs of the makers, traced from their own drawings and pictures, with a row of its own color for every panel:
     SW.sailLayouts[name] = { rows: [[row, name, stock color]], paint(g, w, h, colors) }
   row: where the pick is kept (config/glider-setup.js); colors: { row: color }, a row without a color stays away. g, w, h and the places s (0 the keel .. 1
   the tip) and c (0 the front edge .. 1 the back edge) are as in sail-paint.js.
     monarchFalcon  the top of the Falcon (render/sails.js monarch)
     monarchSport   the undersail of the Sport 3 (Wills Wing's Glider Builder)
     whoosh         the undersail of the Sport 3 (the same)
     moyes          the Litespeed RX on top and underneath (Moyes' color selector)
   The Sport 3 ones are kept as points of the maker's drawing (px), with its front and back edge, so that they can be checked against it.
   Uses: render/sails.js (monarch). Used by: config/glider-setup.js. */
SW.sailLayouts = (() => {
  'use strict';

  // Draws one half of the wing twice, mirrored: draw() works in s and c
  function halves(g, w, h, draw) {
    for (const side of [-1, 1]) {
      g.save();
      g.translate(w / 2, 0);
      g.scale((side * w) / 2, h);
      draw();
      g.restore();
    }
  }
  function shape(g, color, corners) {
    if (!color) return;
    g.fillStyle = color;
    g.beginPath();
    for (const p of corners) g.lineTo(...p);
    g.fill();
  }
  const whole = (g, w, h, color) => {
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
  };

  /* ---------- Wills Wing Sport 3, from below ---------- */
  // px of the right half of the drawing, made 3 times bigger. TIP: px from the keel to the tip. The edges: [x, y]
  const TIP = 1648;
  // prettier-ignore
  const FRONT = [[0, 28], [232, 148], [610, 345], [935, 527], [1150, 655], [1470, 850], [1545, 920], [1648, 1092]],
    BACK = [[0, 790], [298, 855], [537, 924], [778, 995], [1018, 1064], [1258, 1134], [1497, 1180], [1648, 1100]];
  function along(edge, x) {
    let i = 1;
    while (i < edge.length - 1 && edge[i][0] < x) i++;
    const [[x0, y0], [x1, y1]] = [edge[i - 1], edge[i]];
    return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  // Points of the drawing as places on the wing
  const placed = corners =>
    corners.map(([x, y]) => {
      const front = along(FRONT, x);
      return [x / TIP, Math.min(1, Math.max(0, (y - front) / Math.max(1, along(BACK, x) - front)))];
    });
  // A shape of the drawing, on both halves. Long sides are cut up, so that they stay straight in the drawing and not on the stretched wing
  function traced(corners) {
    const fine = [];
    corners.forEach(([x, y], i) => {
      const [u, v] = corners[(i + 1) % corners.length],
        n = Math.ceil(Math.hypot(u - x, v - y) / 60);
      for (let k = 0; k < n; k++) fine.push([x + ((u - x) * k) / n, y + ((v - y) * k) / n]);
    });
    return placed(fine);
  }
  // The band of the front edge, above the line that goes to the tip
  const EDGE_LINE = [[0, 62], [232, 184], [610, 381], [935, 565], [1395, 832], [1510, 945], [1575, 1050], [1570, 1100]]; // prettier-ignore
  const frontBand = traced([...FRONT, ...[...EDGE_LINE].reverse()]);

  // The monarch's five windows, from the middle out
  // prettier-ignore
  const WINDOWS = [
    [[40, 200], [60, 160], [95, 148], [130, 155], [630, 415], [640, 435], [630, 453], [610, 457], [480, 487], [420, 490], [330, 470], [150, 412], [85, 375], [45, 310]],
    [[45, 520], [70, 478], [130, 463], [300, 512], [600, 627], [750, 690], [830, 740], [865, 775], [925, 878], [915, 900], [890, 902], [600, 795], [230, 658], [100, 610], [55, 570]],
    [[510, 520], [530, 510], [700, 475], [760, 485], [1020, 622], [1025, 642], [1005, 652], [800, 628], [660, 600], [520, 548]],
    [[885, 685], [900, 670], [1090, 690], [1200, 730], [1455, 882], [1545, 985], [1573, 1050], [1548, 1113], [1530, 1110], [1440, 1010], [1300, 915], [1100, 805], [895, 703]],
    [[928, 790], [945, 775], [965, 780], [1150, 870], [1430, 1053], [1300, 1035], [1090, 970], [1030, 940], [990, 905], [940, 822]]
  ].map(traced);

  // The whoosh: the big middle panel, the stripe that arches round the nose and runs out to the tips, and the cloth ahead of the arch
  // prettier-ignore
  const MIDDLE = traced([[60, 378], [100, 330], [170, 286], [260, 280], [860, 550], [1150, 718], [1395, 862], [1510, 950], [1570, 1042], [1570, 1095], [1545, 1125], [1258, 1068], [1018, 998], [57, 660], [42, 560], [33, 480], [38, 440]]),
    ARCH = traced([[0, 287], [55, 327], [90, 290], [150, 250], [232, 238], [268, 240], [260, 280], [170, 286], [100, 330], [60, 378], [38, 440], [33, 480], [42, 560], [57, 660], [0, 640]]),
    TRIM = traced([[0, 62], [232, 184], [610, 381], [935, 565], [1395, 832], [1510, 945], [1575, 1050], [1570, 1095], [1570, 1042], [1510, 950], [1395, 862], [1150, 718], [860, 550], [232, 222], [0, 100]]),
    NOSE = traced([[0, 100], [232, 222], [268, 240], [232, 238], [150, 250], [90, 290], [55, 327], [0, 287]]),
    TRAILING = traced([[0, 640], [57, 660], [1018, 998], [1545, 1125], [1648, 1100], [1497, 1180], [1258, 1134], [1018, 1064], [778, 995], [537, 924], [298, 855], [0, 790]]);

  /* ---------- Moyes Litespeed RX ---------- */
  /* The swoosh runs from the front edge back to the back edge: its inner line, its outer line, and the outer line of its shade, as [s, c] from the front.
     The boomerang lies at the keel, ahead of the trailing edge. BATTENS: s of the tapes, as the RX's battens (render/wing-shape.js). */
  // prettier-ignore
  const INNER = [[0.35, 0], [0.43, 0.2], [0.49, 0.43], [0.56, 0.7], [0.66, 1]],
    OUTER = [[0.41, 0], [0.49, 0.2], [0.55, 0.43], [0.62, 0.7], [0.72, 1]],
    BOOMERANG = [[0, 0.6], [0.05, 0.64], [0.11, 0.72], [0.17, 0.84], [0.17, 0.9], [0.1, 0.83], [0.04, 0.78], [0, 0.76]],
    BATTENS = [0.04, 0.088, 0.164, 0.248, 0.337, 0.436, 0.535, 0.632, 0.728, 0.823, 0.924];
  const shaded = OUTER.map(([s, c]) => [s + 0.035, c]),
    between = (a, b) => [...a, ...[...b].reverse()];

  const panels = stock => stock.map((color, i) => [`panel${i + 1}`, `Panel ${i + 1}`, color]);
  const MONARCH = ['#0a6bd4', '#6fdc0c', '#ff5a0a', '#d8101c', '#f8d40c'], // blue, green, orange, red, yellow: as on the Falcon
    BLACK = '#141213';

  const LAYOUTS = {
    monarchFalcon: {
      rows: [['edge', 'Leading edge', '#d01c26'], ['main', 'Frame', BLACK], ...panels(MONARCH)],
      paint: (g, w, h, c) =>
        SW.sails.monarch(
          g,
          w,
          h,
          c.edge,
          [1, 2, 3, 4, 5].map(i => c[`panel${i}`]),
          c.main
        )
    },
    monarchSport: {
      rows: [['under1', 'Frame', BLACK], ...panels([MONARCH[0], MONARCH[2], MONARCH[1], MONARCH[3], MONARCH[4]])],
      paint(g, w, h, c) {
        whole(g, w, h, c.under1);
        halves(g, w, h, () => WINDOWS.forEach((window_, i) => shape(g, c[`panel${i + 1}`], window_)));
      }
    },
    whoosh: {
      rows: [
        ['under1', 'Middle', '#f1ede2'],
        ['under2', 'Nose', '#19a3d6'],
        ['under3', 'Whoosh', '#1b2a45'],
        ['panel1', 'Leading edge', '#1a1a1c'],
        ['panel2', 'Trailing edge', '#f1ede2']
      ],
      paint(g, w, h, c) {
        whole(g, w, h, c.under1);
        halves(g, w, h, () => {
          for (const [color, corners] of [
            [c.under1, MIDDLE],
            [c.under2, NOSE],
            [c.under3, ARCH],
            [c.under3, TRIM],
            [c.panel2, TRAILING],
            [c.panel1, frontBand]
          ])
            shape(g, color, corners);
        });
      }
    },
    moyes: {
      rows: [
        ['edge', 'Leading edge', '#f1ede2'],
        ['back', 'Trailing edge', '#8d8f91'],
        ['main', 'Inner section', '#b8202a'],
        ['swoosh', 'Swoosh', '#1a1a1c'],
        ['shade', 'Swoosh shade', ''],
        ['outer', 'Outer section', '#1259c8'],
        ['boom', 'Boomerang', '#f1ede2'],
        ['tapes', 'Batten tapes', '#f1ede2']
      ],
      paint(g, w, h, c) {
        whole(g, w, h, c.main);
        halves(g, w, h, () => {
          shape(g, c.shade, between(OUTER, shaded));
          shape(g, c.outer, [...(c.shade ? shaded : OUTER), [1, 1], [1, 0]]);
          shape(g, c.swoosh, between(INNER, OUTER));
          shape(g, c.boom, BOOMERANG);
          for (const s of BATTENS) shape(g, c.tapes, [[s, 0.09], [s + 0.0035, 0.09], [s + 0.0035, 0.9], [s, 0.9]]); // prettier-ignore
          shape(g, c.back, [[0, 0.9], [1, 0.9], [1, 1], [0, 1]]); // prettier-ignore
          shape(g, c.edge, [[0, 0], [1, 0], [1, 0.09], [0, 0.09]]); // prettier-ignore
        });
      }
    }
  };
  return LAYOUTS;
})();
