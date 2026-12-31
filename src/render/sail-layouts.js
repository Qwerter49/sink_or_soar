/* The sail designs of the makers, traced from their own drawings and pictures, with a row of its own color for every panel:
     SW.sailLayouts[name] = { rows: [[row, name, stock color]], paint(g, w, h, colors) }
   row: where the pick is kept (config/glider-setup.js); colors: { row: color }, a row without a color stays away. g, w, h and the places s (0 the keel .. 1
   the tip) and c (0 the front edge .. 1 the back edge) are as in sail-paint.js.
     monarchFalcon  the top of the Falcon (render/sails.js monarch)
     monarchSport   the undersail of the Sport 3 (Wills Wing's Glider Builder)
     whoosh         the undersail of the Sport 3 (the same)
     moyes          the Litespeed RX on top and underneath (Moyes' color selector)
     geckoDacron, geckoTechnora, geckoFlash, geckoAsym   the four sails of the Gecko (the same): paint is the undersail, top the top that goes with it
     t3W            the T3: film on top, the W underneath (Wills Wing's color selector and two photos)
   A row may bring the colors its maker offers for it, and the tab it is on: [row, name, stock color, [[name, color]], 'top' or 'under'].
   paint gets two more: the setup (config/glider-setup.js) and the part it paints, 'top' or 'under'.
   The Sport 3 ones are kept as points of the maker's drawing (px), with its front and back edge, so that they can be checked against it.
   Uses: render/sails.js (monarch), render/wing-shape.js. Used by: config/glider-setup.js. */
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
     Moyes' selector has a boomerang at the keel; here its row colors the Moyes bird across the keel (bird, below). BATTENS: s of the tapes, as the RX's
     battens (render/wing-shape.js). */
  // prettier-ignore
  const INNER = [[0.35, 0], [0.43, 0.2], [0.49, 0.43], [0.56, 0.7], [0.66, 1]],
    OUTER = [[0.41, 0], [0.49, 0.2], [0.55, 0.43], [0.62, 0.7], [0.72, 1]],
    BATTENS = [0.04, 0.088, 0.164, 0.248, 0.337, 0.436, 0.535, 0.632, 0.728, 0.823, 0.924];
  const shaded = OUTER.map(([s, c]) => [s + 0.035, c]),
    between = (a, b) => [...a, ...[...b].reverse()];

  /* ---------- Moyes: the bird of the logo, and the Gecko's name ----------
     Both are traced: the bird from Moyes' logo (the bird alone, without the lettering), the name from a photo of it on a sail. Loops of [x, y]: x from 0 to
     1 across, y down, in the same measure. They are printed in real metres on the wing, so that they keep their shape on any outline. */
  // prettier-ignore
  const NAME = [
    [[0.753, 0.415], [0.637, 0.447], [0.582, 0.466], [0.581, 0.468], [0.586, 0.469], [0.593, 0.465], [0.619, 0.461], [0.627, 0.457], [0.641, 0.457],
     [0.679, 0.448], [0.741, 0.439], [0.756, 0.435], [0.796, 0.428], [0.838, 0.415], [0.872, 0.4], [0.899, 0.378], [0.91, 0.366], [0.925, 0.337],
     [0.932, 0.311], [0.936, 0.308], [0.937, 0.313], [0.934, 0.33], [0.926, 0.352], [0.919, 0.366], [0.904, 0.384], [0.896, 0.392], [0.867, 0.413],
     [0.832, 0.429], [0.79, 0.439], [0.73, 0.451], [0.698, 0.454], [0.593, 0.476], [0.53, 0.494], [0.486, 0.511], [0.44, 0.535], [0.394, 0.563],
     [0.333, 0.608], [0.306, 0.63], [0.304, 0.63], [0.305, 0.626], [0.314, 0.617], [0.328, 0.605], [0.337, 0.594], [0.343, 0.59], [0.348, 0.584],
     [0.359, 0.577], [0.369, 0.567], [0.435, 0.522], [0.502, 0.487], [0.583, 0.454], [0.634, 0.439], [0.64, 0.435], [0.73, 0.411], [0.808, 0.381],
     [0.814, 0.377], [0.835, 0.367], [0.851, 0.357], [0.857, 0.348], [0.86, 0.325], [0.862, 0.321], [0.868, 0.324], [0.879, 0.348], [0.876, 0.36],
     [0.867, 0.372], [0.856, 0.38], [0.831, 0.392], [0.801, 0.402]],
    [[0.582, 0.238], [0.551, 0.265], [0.542, 0.279], [0.519, 0.305], [0.499, 0.336], [0.487, 0.362], [0.482, 0.378], [0.475, 0.406], [0.475, 0.419],
     [0.475, 0.443], [0.479, 0.457], [0.483, 0.465], [0.491, 0.466], [0.515, 0.449], [0.534, 0.428], [0.561, 0.393], [0.579, 0.364], [0.58, 0.356],
     [0.581, 0.35], [0.578, 0.347], [0.575, 0.347], [0.569, 0.354], [0.544, 0.4], [0.532, 0.416], [0.519, 0.428], [0.513, 0.429], [0.509, 0.428],
     [0.505, 0.421], [0.504, 0.414], [0.507, 0.385], [0.516, 0.353], [0.526, 0.332], [0.54, 0.308], [0.551, 0.292], [0.574, 0.268], [0.613, 0.239],
     [0.617, 0.233], [0.617, 0.228], [0.615, 0.225], [0.606, 0.225], [0.594, 0.229]],
    [[0.916, 0.09], [0.897, 0.117], [0.87, 0.166], [0.851, 0.228], [0.848, 0.247], [0.848, 0.27], [0.851, 0.285], [0.856, 0.295], [0.871, 0.311],
     [0.877, 0.315], [0.885, 0.311], [0.891, 0.303], [0.9, 0.282], [0.901, 0.269], [0.9, 0.267], [0.899, 0.268], [0.896, 0.275], [0.89, 0.283],
     [0.883, 0.283], [0.876, 0.279], [0.872, 0.272], [0.871, 0.247], [0.88, 0.21], [0.888, 0.189], [0.901, 0.165], [0.914, 0.148], [0.921, 0.145],
     [0.928, 0.146], [0.937, 0.159], [0.949, 0.195], [0.95, 0.214], [0.949, 0.242], [0.939, 0.265], [0.919, 0.286], [0.919, 0.289], [0.922, 0.289],
     [0.934, 0.283], [0.946, 0.271], [0.959, 0.251], [0.966, 0.232], [0.969, 0.212], [0.97, 0.155], [0.958, 0.1], [0.949, 0.079], [0.942, 0.073],
     [0.935, 0.073], [0.929, 0.075]],
    [[0.205, 0.29], [0.211, 0.285], [0.221, 0.28], [0.226, 0.28], [0.231, 0.286], [0.229, 0.298], [0.215, 0.319], [0.215, 0.324], [0.225, 0.316],
     [0.237, 0.3], [0.259, 0.263], [0.27, 0.238], [0.267, 0.231], [0.26, 0.228], [0.251, 0.231], [0.24, 0.238], [0.225, 0.25], [0.205, 0.273],
     [0.189, 0.293], [0.186, 0.299], [0.175, 0.309], [0.173, 0.314], [0.147, 0.346], [0.139, 0.358], [0.124, 0.374], [0.122, 0.38], [0.118, 0.383],
     [0.111, 0.398], [0.102, 0.407], [0.081, 0.439], [0.03, 0.524], [0.006, 0.58], [0.001, 0.593], [0, 0.602], [0.004, 0.61], [0.008, 0.613],
     [0.026, 0.608], [0.155, 0.538], [0.163, 0.534], [0.182, 0.53], [0.191, 0.536], [0.194, 0.549], [0.198, 0.648], [0.194, 0.681], [0.196, 0.696],
     [0.199, 0.698], [0.203, 0.695], [0.212, 0.676], [0.226, 0.569], [0.232, 0.507], [0.234, 0.498], [0.238, 0.494], [0.287, 0.474], [0.309, 0.462],
     [0.312, 0.458], [0.311, 0.451], [0.291, 0.45], [0.279, 0.445], [0.267, 0.433], [0.252, 0.411], [0.246, 0.407], [0.239, 0.408], [0.225, 0.418],
     [0.22, 0.426], [0.21, 0.448], [0.202, 0.485], [0.195, 0.496], [0.188, 0.503], [0.143, 0.529], [0.105, 0.545], [0.075, 0.556], [0.061, 0.558],
     [0.056, 0.557], [0.05, 0.547], [0.05, 0.541], [0.054, 0.524], [0.061, 0.506], [0.092, 0.449], [0.128, 0.395], [0.172, 0.335], [0.189, 0.308]],
    [[0.679, 0.326], [0.654, 0.361], [0.639, 0.387], [0.629, 0.399], [0.618, 0.406], [0.609, 0.408], [0.604, 0.402], [0.604, 0.386], [0.638, 0.281],
     [0.647, 0.264], [0.666, 0.213], [0.678, 0.169], [0.713, 0.069], [0.721, 0.036], [0.732, 0.012], [0.743, 0.001], [0.748, 0], [0.751, 0.002],
     [0.752, 0.008], [0.734, 0.05], [0.709, 0.121], [0.69, 0.184], [0.671, 0.236], [0.643, 0.318], [0.637, 0.334], [0.628, 0.382], [0.629, 0.386],
     [0.636, 0.381], [0.648, 0.362], [0.655, 0.347], [0.666, 0.333], [0.663, 0.329], [0.654, 0.329], [0.652, 0.325], [0.653, 0.322], [0.711, 0.251],
     [0.75, 0.191], [0.758, 0.184], [0.797, 0.135], [0.804, 0.129], [0.814, 0.126], [0.817, 0.131], [0.817, 0.138], [0.808, 0.157], [0.792, 0.185],
     [0.752, 0.239], [0.723, 0.271], [0.713, 0.279], [0.71, 0.285], [0.714, 0.288], [0.731, 0.287], [0.751, 0.285], [0.764, 0.281], [0.78, 0.28],
     [0.807, 0.274], [0.811, 0.275], [0.814, 0.281], [0.811, 0.291], [0.8, 0.297], [0.785, 0.301], [0.768, 0.302], [0.75, 0.307], [0.727, 0.309],
     [0.707, 0.315], [0.691, 0.317], [0.685, 0.32]],
    [[0.995, 0.317], [0.991, 0.316], [0.99, 0.313], [0.999, 0.307], [1, 0.304], [0.997, 0.302], [0.991, 0.305], [0.986, 0.304], [0.984, 0.3],
     [0.985, 0.292], [0.983, 0.29], [0.98, 0.29], [0.974, 0.296], [0.966, 0.291], [0.962, 0.291], [0.96, 0.295], [0.962, 0.301], [0.965, 0.308],
     [0.965, 0.319], [0.96, 0.33], [0.955, 0.336], [0.956, 0.339], [0.965, 0.334], [0.979, 0.322], [0.992, 0.322], [0.995, 0.32]],
    [[0.396, 0.372], [0.38, 0.4], [0.373, 0.408], [0.37, 0.407], [0.37, 0.4], [0.373, 0.391], [0.39, 0.358], [0.408, 0.327], [0.415, 0.321],
     [0.405, 0.354]],
    [[0.71, 0.356], [0.705, 0.355], [0.705, 0.362], [0.696, 0.365], [0.696, 0.368], [0.706, 0.372], [0.722, 0.391], [0.726, 0.392], [0.724, 0.388],
     [0.724, 0.373], [0.736, 0.365], [0.737, 0.361], [0.734, 0.36], [0.726, 0.361], [0.722, 0.351], [0.716, 0.358]],
    [[0.765, 0.2], [0.752, 0.222], [0.735, 0.245], [0.726, 0.253], [0.729, 0.245], [0.75, 0.21], [0.765, 0.193], [0.767, 0.194]],
    [[0.452, 0.381], [0.443, 0.39], [0.44, 0.396], [0.42, 0.419], [0.412, 0.433], [0.393, 0.456], [0.374, 0.474], [0.368, 0.476], [0.365, 0.474],
     [0.362, 0.468], [0.362, 0.448], [0.366, 0.439], [0.393, 0.402], [0.415, 0.366], [0.433, 0.333], [0.438, 0.317], [0.438, 0.302], [0.434, 0.297],
     [0.43, 0.296], [0.411, 0.303], [0.404, 0.309], [0.396, 0.318], [0.378, 0.341], [0.366, 0.361], [0.342, 0.419], [0.333, 0.449], [0.331, 0.463],
     [0.33, 0.487], [0.334, 0.503], [0.344, 0.507], [0.355, 0.503], [0.375, 0.491], [0.399, 0.472], [0.423, 0.445], [0.443, 0.414], [0.455, 0.386],
     [0.455, 0.38]],
    [[0.804, 0.49], [0.798, 0.496], [0.799, 0.501], [0.804, 0.501], [0.813, 0.496], [0.82, 0.506], [0.823, 0.507], [0.825, 0.503], [0.823, 0.497],
     [0.824, 0.492], [0.828, 0.489], [0.838, 0.488], [0.837, 0.484], [0.831, 0.48], [0.833, 0.475], [0.839, 0.47], [0.838, 0.465], [0.822, 0.468],
     [0.808, 0.458], [0.797, 0.454], [0.797, 0.457], [0.804, 0.469], [0.806, 0.485]],
    [[0.811, 0.328], [0.81, 0.333], [0.805, 0.335], [0.808, 0.34], [0.802, 0.344], [0.815, 0.345], [0.823, 0.347], [0.827, 0.347], [0.821, 0.34],
     [0.822, 0.331], [0.824, 0.323], [0.823, 0.322], [0.818, 0.326], [0.813, 0.325]],
    [[0.247, 0.445], [0.243, 0.441], [0.239, 0.443], [0.228, 0.476], [0.23, 0.482], [0.238, 0.483], [0.258, 0.471], [0.261, 0.466], [0.259, 0.458]]
  ];
  // prettier-ignore
  const BIRD = [
    [[0.329, 0.046], [0.296, 0.049], [0.289, 0.053], [0.263, 0.057], [0.183, 0.07], [0.005, 0.107], [0, 0.103], [0.003, 0.098], [0.024, 0.092],
     [0.052, 0.081], [0.074, 0.076], [0.176, 0.045], [0.237, 0.029], [0.248, 0.028], [0.284, 0.017], [0.361, 0], [0.385, 0.001], [0.482, 0.052],
     [0.495, 0.056], [0.516, 0.052], [0.641, 0.017], [0.68, 0.008], [0.688, 0.005], [0.702, 0.003], [0.752, 0.014], [0.796, 0.028], [0.807, 0.03],
     [0.902, 0.057], [0.982, 0.082], [0.998, 0.09], [1, 0.094], [0.997, 0.096], [0.961, 0.092], [0.891, 0.079], [0.84, 0.073], [0.831, 0.07],
     [0.772, 0.062], [0.707, 0.049], [0.661, 0.046], [0.629, 0.05], [0.623, 0.053], [0.578, 0.062], [0.577, 0.067], [0.584, 0.072], [0.605, 0.075],
     [0.608, 0.081], [0.605, 0.086], [0.578, 0.082], [0.55, 0.089], [0.518, 0.105], [0.483, 0.114], [0.433, 0.141], [0.408, 0.15], [0.398, 0.15],
     [0.396, 0.148], [0.397, 0.146], [0.436, 0.126], [0.442, 0.12], [0.438, 0.118], [0.398, 0.13], [0.342, 0.153], [0.338, 0.157], [0.331, 0.158],
     [0.327, 0.157], [0.327, 0.156], [0.335, 0.149], [0.368, 0.129], [0.446, 0.099], [0.45, 0.097], [0.452, 0.093], [0.45, 0.09], [0.436, 0.083],
     [0.36, 0.05], [0.348, 0.046]]
  ];
  // Where [m to the right of the keel, m behind the nose] of wing W is in a picture of w by h
  function spot(w, h, W, xm, zm) {
    const s = Math.min(1, Math.abs(xm) / (W.span / 2)),
      front = W.frontM(s);
    return [(w / 2) * (1 + xm / (W.span / 2)), h * Math.min(1, Math.max(0, (zm - front) / Math.max(0.02, W.backM(s) - front)))];
  }
  // Prints loops on wing W. place(x, y): where a point of them goes, as spot takes it
  function printed(g, w, h, W, color, loops, place) {
    if (!color) return;
    g.fillStyle = color;
    g.beginPath();
    for (const loop of loops) {
      loop.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](...spot(w, h, W, ...place(x, y))));
      g.closePath();
    }
    g.fill('evenodd');
  }
  /* The bird across the keel, as Moyes prints it on a top sail: its body `back` m behind the nose, `wide` m from wing tip to wing tip. It reads right
     from behind the glider; flipped: from below, for an undersail. */
  const BIRD_BODY = 0.08; // y of its shoulders
  function bird(g, w, h, W, color, back, wide = 2.2, flipped = false) {
    printed(g, w, h, W, color, BIRD, (x, y) => [(flipped ? 0.5 - x : x - 0.5) * wide, back + (y - BIRD_BODY) * wide]);
  }
  // Fills from the line c = from(s) back to c = to(s), on both halves
  function strip(g, w, h, color, from, to) {
    const STEPS = 60;
    g.fillStyle = color;
    g.beginPath();
    for (let i = -STEPS; i <= STEPS; i++) g.lineTo((w / 2) * (1 + i / STEPS), h * from(Math.abs(i / STEPS)));
    for (let i = STEPS; i >= -STEPS; i--) g.lineTo((w / 2) * (1 + i / STEPS), h * to(Math.abs(i / STEPS)));
    g.fill();
  }
  // A color is light enough for dark print
  function light(color) {
    const [r, g_, b] = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
    return 0.3 * r + 0.59 * g_ + 0.11 * b > 150;
  }

  /* ---------- Moyes Gecko 155 ----------
     The four sails that Moyes' color selector offers, with its rows and its colors, and each as it is pictured there when nothing is picked:
       Dacron mainsail    cloth all over: a leading edge, a top surface, an undersurface
       Technora mainsail  film on top, which shows the one panel of the undersurface through it; a white rim; batten tapes
       Flash              the same top over an undersurface with a flash and its shade between an inner and an outer section
       Asymmetric         the same top over a right and a left panel, parted by a black Moyes bird on the left wing
     A row: [row, name, stock color, the colors Moyes offers for it, the tab it is on]. top: paints the top, paint: the undersail. (docs/GECKO.md) */
  const hues = list =>
    list
      .split(', ')
      .map(pair => pair.split(' #'))
      .map(([name, hex]) => [name, `#${hex}`]);
  // prettier-ignore
  const CLOTH = hues('White #f5f5f5, Black #141416, Charcoal #494949, Grey #717171, Yellow #f1d700, Neon yellow #e7ff44, Neon green #41ff00, Green #006b0e, Teal #62bac6, True blue #093896, Cobalt blue #2b62a8, Neon red #ff2300, Scarlet #aa0000, Orange #ff4d00'),
    TAPE = hues('White #f5f5f5, Black #141416, Yellow #e8e000, Navy #152169, Pink #ee2ef5, Scarlet #aa0000, Orange #ff4d00'),
    FRONTS = hues('White #f5f5f5, Black #141416, Grey #717171');
  const hue = name => CLOTH.find(([n]) => n === name)[1],
    RIM = '#f1f1ef', // the white cloth round a Technora sail
    SMOKE = '#5f5a59', // its film against the sky, behind the end of the undersail
    INK = '#141416',
    TAPES = ['tapes', 'Batten tapes', INK, TAPE, 'top'];
  const gecko = () => SW.wing.of('gecko'),
    chord = (W, s) => Math.max(0.05, W.backM(s) - W.frontM(s)),
    // The cloth of the front edge: `wide` m of it, and the whole tip
    frontEdge = (W, wide) => s => Math.min(1, wide / chord(W, s) + Math.max(0, (s - 0.88) / 0.07) ** 3),
    battens = (g, w, h, W, color) =>
      halves(g, w, h, () => {
        for (const s of W.battens) shape(g, color, [[s - 0.0024, 0], [s + 0.0024, 0], [s + 0.0024, 1], [s - 0.0024, 1]]); // prettier-ignore
      });
  /* What is printed on the top (config/glider-setup.js `logo`): the name on the left wing, where it reads from behind, or the bird across the keel.
     onName, onBird: the colors they stand on: dark print on a light one, white on the rest. */
  function logo(g, w, h, setup, onName, onBird) {
    const W = gecko(),
      ink = on => (light(on) ? INK : RIM);
    if (setup && setup.logo === 'bird') bird(g, w, h, W, ink(onBird), 1.02);
    else printed(g, w, h, W, ink(onName), NAME, (x, y) => [-3.4 + x * 1.2, 1.9 + y * 1.2]);
  }
  // A top of film over undersail `under`, which shows through it
  function filmTop(g, w, h, c, under) {
    const W = gecko();
    under(g, w, h, c);
    whole(g, w, h, 'rgba(70,66,66,.2)'); // (the film's own tone)
    strip(g, w, h, SMOKE, W.low, () => 1);
    battens(g, w, h, W, c.tapes);
    strip(g, w, h, RIM, () => 0, frontEdge(W, 0.3));
    strip(g, w, h, RIM, s => 1 - 0.1 / chord(W, s), () => 1); // prettier-ignore
  }
  const rimUnder = (g, w, h, color = RIM) => strip(g, w, h, color, () => 0, frontEdge(gecko(), 0.09)); // prettier-ignore

  // The flash: where the inner section ends, where the flash ends and where its shade ends, as [s, part of the undersail's chord]
  // prettier-ignore
  const FLASH = [
    [[0.28, 0], [0.35, 0.1], [0.45, 0.24], [0.55, 0.41], [0.65, 0.63], [0.7, 0.85], [0.725, 1]],
    [[0.3, 0], [0.4, 0.13], [0.5, 0.27], [0.6, 0.435], [0.65, 0.525], [0.7, 0.66], [0.73, 0.85], [0.755, 1]],
    [[0.33, 0], [0.4, 0.08], [0.5, 0.18], [0.6, 0.32], [0.7, 0.49], [0.75, 0.71], [0.8, 0.85], [0.84, 1]]
  ];
  function flashUnder(g, w, h, c) {
    const W = gecko(),
      [inner, flash, shade] = FLASH.map(line => line.map(([s, part]) => [s, part * W.low(s)]));
    whole(g, w, h, c.under1);
    halves(g, w, h, () => {
      shape(g, c.swoosh, between(inner, flash));
      shape(g, c.shade, between(flash, shade));
      shape(g, c.outer, [...shade, [1, 1], [1, 0]]);
    });
    rimUnder(g, w, h);
  }

  /* The asymmetric one. The bird lies on the left wing, from its one wing tip by the keel (NEAR) to the other on the front edge (FAR), [m to the right of
     the keel, m behind the nose], and reads right from below. Ahead of it the right panel's color goes on; behind it and out to the tip is the left one. */
  const NEAR = [-0.24, 1.37],
    FAR = [-2.17, 1.16];
  const [onLeft, lowerEdge] = (() => {
    const [loop] = BIRD,
      least = loop.reduce((a, p, i) => (p[0] < loop[a][0] ? i : a), 0),
      most = loop.reduce((a, p, i) => (p[0] > loop[a][0] ? i : a), 0),
      [ax, ay] = loop[least],
      [ex, ey] = [loop[most][0] - ax, loop[most][1] - ay],
      [dx, dz] = [FAR[0] - NEAR[0], FAR[1] - NEAR[1]],
      // (along the line from tip to tip, and below it)
      place = (x, y) => {
        const along = ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey),
          below = ((y - ay) * ex - (x - ax) * ey) / (ex * ex + ey * ey);
        return [NEAR[0] + along * dx + below * dz, NEAR[1] + along * dz - below * dx];
      },
      // the two ways round the loop from tip to tip: the one that hangs lower is its lower edge
      way = step => {
        const points = [];
        for (let i = least; i !== most; i = (i + step + loop.length) % loop.length) points.push(loop[i]);
        return [...points, loop[most]];
      },
      deep = points => points.reduce((sum, p) => sum + p[1], 0) / points.length,
      [one, other] = [way(1), way(-1)];
    return [place, deep(one) > deep(other) ? one : other];
  })();
  function asymUnder(g, w, h, c) {
    const W = gecko();
    whole(g, w, h, c.panel1);
    g.fillStyle = c.panel2;
    g.beginPath();
    for (const [x, y] of lowerEdge) g.lineTo(...spot(w, h, W, ...onLeft(x, y)));
    g.lineTo(0, 0);
    g.lineTo(0, h);
    g.lineTo(spot(w, h, W, ...NEAR)[0], h);
    g.fill();
    printed(g, w, h, W, INK, BIRD, onLeft);
    rimUnder(g, w, h);
  }

  /* ---------- Wills Wing T3 ----------
     The undersurface as Wills Wing's color selector parts it: the perimeter forward of the W, the W, the central area behind the W, and the large panel.
     The W is a band that follows the front edge from tip to tip and bends back to a point at the keel. Measured on the selector's drawing (the owner's
     screenshot, docs/T3.md). keel: [s, m behind the nose] of a line close to the keel; gap: m behind the front edge from there out to the tip. */
  // prettier-ignore
  const W_FRONT = { keel: [[0, 0.672], [0.03, 0.782], [0.06, 0.687], [0.1075, 0.567], [0.155, 0.531]], gap: 0.09 },
    W_BACK = { keel: [[0, 0.789], [0.03, 0.926], [0.048, 0.866], [0.084, 0.732], [0.149, 0.648]], gap: 0.18 },
    BEHIND_W = [[0.03, 0.926], [0.018, 1.225], [0.024, 1.52], [0.03, 1.807]]; // the outer side of the central area, from the W back
  const t3 = () => SW.wing.of('t3'),
    onWing = (W, s, m) => [s, Math.min(1, Math.max(0, (m - W.frontM(s)) / chord(W, s)))];
  function wLine(W, { keel, gap }) {
    const line = keel.map(([s, m]) => onWing(W, s, m));
    for (let i = 10; i <= 50; i++) line.push(onWing(W, i / 50, W.frontM(i / 50) + gap));
    return line;
  }
  function t3Under(g, w, h, c) {
    const W = t3(),
      [front, back] = [W_FRONT, W_BACK].map(line => wLine(W, line));
    whole(g, w, h, c.under3);
    halves(g, w, h, () => {
      shape(g, c.under2, [back[0], ...BEHIND_W.map(([s, m]) => onWing(W, s, m)), [0.03, 1], [0, 1]]);
      shape(g, c.under1, [...front, [1, 0], [0, 0]]);
      shape(g, c.swoosh, between(front, back));
    });
    strip(g, w, h, c.edge, () => 0, frontEdge(W, 0.07)); // prettier-ignore
  }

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
        ['boom', 'Moyes bird', '#f1ede2'],
        ['tapes', 'Batten tapes', '#f1ede2']
      ],
      paint(g, w, h, c, setup, part) {
        whole(g, w, h, c.main);
        halves(g, w, h, () => {
          shape(g, c.shade, between(OUTER, shaded));
          shape(g, c.outer, [...(c.shade ? shaded : OUTER), [1, 1], [1, 0]]);
          shape(g, c.swoosh, between(INNER, OUTER));
          for (const s of BATTENS) shape(g, c.tapes, [[s, 0.09], [s + 0.0035, 0.09], [s + 0.0035, 0.9], [s, 0.9]]); // prettier-ignore
          shape(g, c.back, [[0, 0.9], [1, 0.9], [1, 1], [0, 1]]); // prettier-ignore
          shape(g, c.edge, [[0, 0], [1, 0], [1, 0.09], [0, 0.09]]); // prettier-ignore
        });
        bird(g, w, h, SW.wing.of('rx'), c.boom, 0.86, 2.2, part === 'under');
      }
    },
    geckoDacron: {
      rows: [
        ['edge', 'Leading edge', hue('White'), FRONTS, 'top'],
        ['main', 'Top surface', hue('White'), CLOTH, 'top'],
        ['under1', 'Undersurface', hue('White'), CLOTH, 'under']
      ],
      tones: c => ({ edge: c.edge, main: c.main }),
      top(g, w, h, c, setup) {
        const W = gecko();
        whole(g, w, h, c.main);
        battens(g, w, h, W, 'rgba(0,0,0,.13)'); // (the batten pockets)
        strip(
          g,
          w,
          h,
          'rgba(0,0,0,.13)',
          () => 0,
          s => frontEdge(W, 0.3)(s) + 0.006
        ); // (the seam behind the leading edge)
        strip(g, w, h, c.edge, () => 0, frontEdge(W, 0.3)); // prettier-ignore
        logo(g, w, h, setup, c.main, c.main);
      },
      paint(g, w, h, c) {
        whole(g, w, h, c.under1);
        rimUnder(g, w, h, c.edge);
      }
    },
    geckoTechnora: {
      rows: [TAPES, ['under1', 'Undersurface', hue('Orange'), CLOTH, 'under']],
      tones: c => ({ edge: RIM, main: c.under1 }),
      top(g, w, h, c, setup) {
        filmTop(g, w, h, c, LAYOUTS.geckoTechnora.paint);
        logo(g, w, h, setup, c.under1, c.under1);
      },
      paint(g, w, h, c) {
        whole(g, w, h, c.under1);
        rimUnder(g, w, h);
      }
    },
    geckoFlash: {
      rows: [
        TAPES,
        ['under1', 'Inner section', hue('Orange'), CLOTH, 'under'],
        ['swoosh', 'Flash', hue('Black'), CLOTH, 'under'],
        ['shade', 'Flash shade', hue('Cobalt blue'), CLOTH, 'under'],
        ['outer', 'Outer section', hue('Neon red'), CLOTH, 'under']
      ],
      tones: c => ({ edge: RIM, main: c.under1 }),
      top(g, w, h, c, setup) {
        filmTop(g, w, h, c, flashUnder);
        logo(g, w, h, setup, c.swoosh, c.under1); // (the name lies across the flash)
      },
      paint: flashUnder
    },
    geckoAsym: {
      rows: [TAPES, ['panel1', 'Right panel', hue('Neon red'), CLOTH, 'under'], ['panel2', 'Left panel', hue('True blue'), CLOTH, 'under']],
      tones: c => ({ edge: RIM, main: c.panel1 }),
      top(g, w, h, c, setup) {
        filmTop(g, w, h, c, asymUnder);
        logo(g, w, h, setup, c.panel2, c.panel1);
      },
      paint: asymUnder
    },
    // As in the owner's photos: a light front edge, film that shows the undersurface and the battens, blue ahead of a black W, a green panel
    t3W: {
      rows: [
        ['edge', 'Leading edge', RIM, FRONTS, 'top'],
        ['tapes', 'Battens', '#a3352b', undefined, 'top'],
        ['under1', 'Front of the W', '#1259c8', undefined, 'under'],
        ['swoosh', 'The W', INK, undefined, 'under'],
        ['under2', 'Behind the W', INK, undefined, 'under'],
        ['under3', 'Large panel', '#58c80e', undefined, 'under']
      ],
      tones: c => ({ edge: c.edge, main: c.under3 }),
      top(g, w, h, c) {
        const W = t3();
        t3Under(g, w, h, c);
        whole(g, w, h, 'rgba(52,54,58,.5)'); // (the film's smoke over the undersurface)
        strip(g, w, h, SMOKE, W.low, () => 1);
        battens(g, w, h, W, c.tapes);
        strip(g, w, h, c.edge, () => 0, frontEdge(W, 0.34)); // prettier-ignore
        strip(g, w, h, RIM, s => 1 - 0.1 / chord(W, s), () => 1); // prettier-ignore
      },
      paint: t3Under
    }
  };
  /* ---------- Moyes Malibu 2 ----------
     One sheet of cloth. Moyes' color selector: the rim (the cloth of the front edge and along the back edge), the mainsail (cloth or Technora), the
     undersurface (what goes round the front tube, seen from below) and white batten pockets. Its painting of the top is the sheet; the other one
     is the underside of that sleeve (render/airframe.js). */
  const TECHNORA = '#47484d', // (its color in the selector's row; painted as the weave)
    RIMS = CLOTH.filter(([name]) => !['Teal', 'Cobalt blue'].includes(name)),
    MAINS = [...RIMS, ['Technora', TECHNORA]];
  // The name, traced from a photo of it on a sail: loops of points, x 0..1 across, y down in the same measure
  // prettier-ignore
  const MALIBU = [[[0.337,0.0],[0.353,0.007],[0.378,0.035],[0.379,0.045],[0.394,0.06],[0.414,0.103],[0.43,0.12],[0.437,0.134],[0.444,0.134],[0.457,0.124],[0.476,0.123],[0.479,0.128],[0.484,0.144],[0.484,0.178],[0.481,0.185],[0.484,0.193],[0.483,0.231],[0.493,0.239],[0.493,0.254],[0.486,0.267],[0.476,0.268],[0.466,0.256],[0.469,0.237],[0.463,0.233],[0.436,0.25],[0.413,0.272],[0.402,0.273],[0.385,0.286],[0.368,0.287],[0.36,0.281],[0.36,0.246],[0.372,0.216],[0.413,0.155],[0.424,0.156],[0.428,0.17],[0.397,0.21],[0.39,0.229],[0.394,0.239],[0.418,0.236],[0.455,0.216],[0.473,0.185],[0.471,0.157],[0.464,0.15],[0.457,0.15],[0.448,0.158],[0.436,0.153],[0.413,0.118],[0.382,0.086],[0.377,0.074],[0.353,0.054],[0.333,0.06],[0.298,0.098],[0.301,0.109],[0.32,0.109],[0.321,0.114],[0.297,0.143],[0.291,0.169],[0.274,0.21],[0.271,0.243],[0.261,0.251],[0.258,0.245],[0.262,0.232],[0.255,0.225],[0.246,0.223],[0.254,0.199],[0.246,0.18],[0.169,0.105],[0.158,0.1],[0.147,0.103],[0.13,0.117],[0.117,0.143],[0.104,0.157],[0.099,0.175],[0.088,0.188],[0.085,0.202],[0.07,0.225],[0.069,0.236],[0.054,0.255],[0.037,0.301],[0.025,0.316],[0.023,0.331],[0.01,0.347],[0.001,0.348],[0.001,0.339],[0.011,0.326],[0.03,0.266],[0.037,0.256],[0.037,0.243],[0.053,0.208],[0.064,0.169],[0.071,0.158],[0.072,0.145],[0.083,0.129],[0.103,0.068],[0.124,0.029],[0.134,0.021],[0.15,0.023],[0.221,0.092],[0.242,0.109],[0.251,0.109],[0.26,0.103],[0.264,0.088],[0.272,0.082],[0.292,0.045]],[[0.894,0.001],[0.903,0.002],[0.909,0.008],[0.92,0.029],[0.923,0.052],[0.918,0.058],[0.914,0.083],[0.926,0.088],[0.937,0.106],[0.936,0.114],[0.911,0.111],[0.899,0.107],[0.895,0.1],[0.895,0.086],[0.902,0.074],[0.901,0.062],[0.907,0.053],[0.907,0.03],[0.895,0.025],[0.886,0.033],[0.88,0.019],[0.883,0.01]],[[0.659,0.017],[0.664,0.019],[0.668,0.035],[0.665,0.046],[0.669,0.058],[0.665,0.071],[0.67,0.153],[0.681,0.155],[0.704,0.126],[0.715,0.124],[0.722,0.115],[0.74,0.109],[0.754,0.11],[0.761,0.115],[0.769,0.13],[0.764,0.17],[0.767,0.18],[0.763,0.186],[0.748,0.216],[0.725,0.231],[0.685,0.233],[0.664,0.225],[0.659,0.219],[0.653,0.193],[0.649,0.13],[0.65,0.037],[0.652,0.024]],[[0.536,0.025],[0.55,0.03],[0.55,0.066],[0.546,0.072],[0.551,0.085],[0.548,0.143],[0.553,0.199],[0.559,0.208],[0.558,0.24],[0.545,0.254],[0.536,0.257],[0.529,0.248],[0.527,0.208],[0.527,0.062]],[[0.604,0.046],[0.609,0.046],[0.612,0.054],[0.606,0.074],[0.599,0.079],[0.593,0.077],[0.591,0.062]],[[0.865,0.099],[0.874,0.101],[0.876,0.115],[0.872,0.14],[0.876,0.175],[0.871,0.2],[0.862,0.199],[0.862,0.174],[0.857,0.168],[0.847,0.18],[0.845,0.198],[0.831,0.211],[0.825,0.213],[0.816,0.207],[0.804,0.184],[0.796,0.152],[0.796,0.109],[0.8,0.105],[0.806,0.109],[0.815,0.156],[0.821,0.162],[0.824,0.174],[0.833,0.176],[0.838,0.157],[0.853,0.141]],[[0.603,0.12],[0.61,0.123],[0.615,0.147],[0.621,0.229],[0.616,0.239],[0.61,0.24],[0.599,0.231],[0.599,0.21],[0.593,0.198],[0.592,0.179],[0.592,0.146]],[[0.743,0.136],[0.728,0.143],[0.699,0.165],[0.682,0.193],[0.684,0.2],[0.694,0.203],[0.722,0.202],[0.737,0.194],[0.745,0.175],[0.752,0.169],[0.751,0.14]],[[0.245,0.227],[0.251,0.233],[0.244,0.242],[0.245,0.252],[0.236,0.266],[0.238,0.277],[0.232,0.285],[0.226,0.287],[0.225,0.281],[0.232,0.271],[0.231,0.262]],[[0.854,0.262],[0.925,0.271],[0.949,0.277],[0.966,0.289],[0.975,0.29],[1.0,0.321],[0.998,0.339],[0.977,0.35],[0.963,0.347],[0.965,0.331],[0.952,0.319],[0.886,0.302],[0.868,0.303],[0.849,0.31],[0.835,0.309],[0.757,0.326],[0.716,0.339],[0.707,0.338],[0.559,0.382],[0.414,0.4],[0.307,0.4],[0.222,0.393],[0.174,0.383],[0.161,0.384],[0.153,0.379],[0.143,0.382],[0.136,0.377],[0.127,0.379],[0.128,0.372],[0.157,0.37],[0.188,0.376],[0.246,0.376],[0.255,0.379],[0.312,0.383],[0.463,0.368],[0.473,0.364],[0.55,0.353],[0.591,0.338],[0.634,0.33],[0.693,0.308],[0.725,0.301],[0.729,0.296]]];
  // The sheet in the sail's picture: how far back the front edge and the trailing edge are (m from the nose) and half its span, as render/airframe.js
  const SPAN = 4.6, // m: half the span
    front = s => (-2.5 + 2.9 * s + 0.05 * s ** 6) * 0.857,
    back = s => (0.98 - 0.1 * s) * 0.857;
  // On the left wing, along the front edge, to read from behind: `wide` m, its middle x m left of the keel and `aft` of the front edge there
  function lettering(g, w, h, color) {
    const wide = 1.5,
      tall = 0.4, // (of the width)
      x = 1.75,
      z = front(x / SPAN) + 0.8,
      cos = Math.cos(0.5),
      sin = Math.sin(0.5);
    g.fillStyle = color;
    g.beginPath();
    for (const loop of MALIBU) {
      loop.forEach(([px, py], i) => {
        const a = (px - 0.5) * wide,
          b = (py - tall / 2) * wide,
          mx = -x + a * cos + b * sin, // m right of the keel
          mz = z - a * sin + b * cos, // m behind the nose's place
          s = Math.abs(mx) / SPAN;
        g[i ? 'lineTo' : 'moveTo']((w / 2) * (1 + mx / SPAN), (h * (mz - front(s))) / (back(s) - front(s)));
      });
      g.closePath();
    }
    g.fill('evenodd');
  }
  LAYOUTS.malibuRim = {
    rows: [
      ['edge', 'Rim', hue('Scarlet'), RIMS, 'top'],
      ['main', 'Mainsail', TECHNORA, MAINS, 'top'],
      ['under1', 'Undersurface', hue('Neon red'), CLOTH, 'top']
    ],
    tones: c => ({ edge: c.edge, main: c.main }),
    top(g, w, h, c) {
      const chord = s => back(s) - front(s),
        frontTo = s => Math.min(1, 0.17 + Math.max(0, (s - 0.9) / 0.06) ** 3);
      whole(g, w, h, c.main);
      if (c.main.toLowerCase() === TECHNORA) {
        // the weave: threads crossing
        g.strokeStyle = 'rgba(210,205,190,.16)';
        g.lineWidth = w / 1600;
        for (let x = -h; x < w + h; x += w / 90)
          for (const lean of [-h, h]) {
            g.beginPath();
            g.moveTo(x, 0);
            g.lineTo(x + lean, h);
            g.stroke();
          }
      }
      // the white batten pockets
      g.fillStyle = hue('White');
      for (let i = -6; i <= 6; i++) g.fillRect((w / 2) * (1 + i / 7) - w / 560, h * 0.17, w / 280, h * 0.83);
      strip(g, w, h, c.edge, () => 0, frontTo); // prettier-ignore
      strip(g, w, h, c.edge, s => 1 - 0.13 / chord(s), () => 1); // prettier-ignore
      lettering(g, w, h, light(c.main) || c.main.toLowerCase() === TECHNORA ? INK : hue('White'));
    },
    paint(g, w, h, c) {
      whole(g, w, h, c.under1);
    }
  };
  return LAYOUTS;
})();
