/* What the flight instrument on the bar shows. One picture (a canvas, SCREEN.w x SCREEN.h) that every graphics level lays on the instrument's
   glass, with one of two faces:
     classic     the simple vario: climb with a bar, 20 s average, speed, height, and the heights of the last minute.
     thermal     the THERMAL NAV: a moving map with bubbles behind you, red where you climbed, blue where you sank, bigger the stronger it was; your
                 bank on the arc over the map; and under it the task and the numbers. Circling, the map zooms in, turns north up, and marks the core.
   What the numbers mean and where the idea comes from: docs/VARIO.md. The sums are in src/sim/flight-computer.js.

   The map's ground is the site's own ground colour with light and shade from its heights, worked out a few rows a frame (Ground, below), so
   that no frame waits for it.

   To change: the colours in INK, the places in LAYOUT (px of the picture), how wide the map looks in VIEW (m), the bubbles in BUBBLE.
   A new number in the bottom rows: add a tile() in thermalFace().
   Uses: sim/flight-computer.js (SW.computer), sim/flight-state.js (S), ui/settings.js (units), modes/xc.js, world/engine-world.js (E),
     app/shared.js, THREE.
   Used by: render/vario.js (when to draw, and which face).
*/
'use strict';
SW.varioScreen = (() => {
  const SCREEN = { w: 480, h: 800 };
  let canvas = null,
    g = null,
    texture = null;
  // The picture as a texture; made when it is first asked for.
  function get() {
    if (texture) return texture;
    canvas = document.createElement('canvas');
    canvas.width = SCREEN.w;
    canvas.height = SCREEN.h;
    g = canvas.getContext('2d');
    texture = new THREE.CanvasTexture(canvas);
    texture.anisotropy = 8;
    texture.encoding = THREE.sRGBEncoding;
    texture.swShared = true; // (Ultra: one picture for every craft, never thrown away with one of them)
    return texture;
  }
  // Draw it again. face: 'classic' or 'thermal'; part: how large the picture is, 1 for all of SCREEN.
  function draw(face, part = 1) {
    get();
    if (!g) return;
    if (canvas.width !== SCREEN.w * part) {
      canvas.width = SCREEN.w * part;
      canvas.height = SCREEN.h * part;
    }
    if (E.renderer && !E.renderer.capabilities.isWebGL2 && texture.generateMipmaps) {
      // (WebGL 1 shrinks a picture of this size to one it can make smaller copies of: do without them)
      texture.generateMipmaps = false;
      texture.minFilter = THREE.LinearFilter;
    }
    g.setTransform(part, 0, 0, part, 0, 0);
    (face === 'classic' ? classicFace : thermalFace)();
    texture.needsUpdate = true;
  }

  const FONT = '"Barlow Condensed", "Arial Narrow", Arial, sans-serif';
  function text(s, x, y, size, color, align = 'left', weight = 700) {
    g.fillStyle = color;
    g.font = `${weight} ${size}px ${FONT}`;
    g.textAlign = align;
    g.fillText(s, x, y);
  }
  const box = (x, y, w, h, color) => {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  };
  // As text(), but no wider than wide px.
  function textIn(s, x, y, size, wide, color, align, weight) {
    g.font = `${weight || 700} ${size}px ${FONT}`;
    const w = g.measureText(s).width;
    text(s, x, y, w > wide ? (size * wide) / w : size, color, align, weight);
  }
  const sign = v => (v < 0 ? '-' : '+');
  // A climb rate as the units setting has it: '+320' (fpm, to 10) or '+1.6' (m/s).
  const climbText = v => sign(v) + (imperial ? Math.round(Math.abs(v) * 19.685) * 10 : Math.abs(v).toFixed(1));
  const climbUnit = () => (imperial ? 'fpm' : 'm/s');
  const heightText = m => Math.round(lenF(m)).toLocaleString('en-US');
  const clockText = () => {
    const c = 13 * 3600 + elapsed; // (every flight starts at 1 pm)
    return `${Math.floor(c / 3600)}:${String(Math.floor(c / 60) % 60).padStart(2, '0')}`;
  };

  /* ---------- Classic ---------- */
  function classicFace() {
    const W = 288, // (laid out on 288 x 480, and drawn larger)
      H = 480,
      C = SW.computer;
    g.scale(SCREEN.w / W, SCREEN.h / H);
    box(0, 0, W, H, '#050607'); // the black border under the glass
    box(14, 16, W - 28, H - 32, '#dfe4de');
    // top line: clock and battery
    box(14, 16, W - 28, 30, '#24313a');
    text(clockText(), 24, 39, 22, '#eef3f0');
    battery(W - 60, 24, '#eef3f0');
    // climb: the big number and the bar beside it
    const top = 52,
      tall = 180,
      full = 5, // m/s
      mid = top + tall / 2,
      vz = Number.isFinite(S.vario) ? S.vario : 0,
      bar = (clamp(vz / full, -1, 1) * tall) / 2;
    box(20, top, 40, tall, '#c3cac5');
    box(20, bar > 0 ? mid - bar : mid, 40, Math.abs(bar), vz >= 0 ? '#138a43' : '#b3321f');
    for (let i = -5; i <= 5; i++) box(20, mid - (i * tall) / 10 - 1, i ? 10 : 40, i ? 2 : 3, '#10161a');
    text('CLIMB', 74, 78, 19, '#46525a');
    text(climbText(vz), W - 22, 154, imperial ? 78 : 96, vz >= 0 ? '#0c5f2e' : '#8b2414', 'right', 900);
    text(climbUnit(), W - 22, 180, 22, '#46525a', 'right');
    text('avg 20 s', 74, 224, 19, '#46525a');
    text(climbText(C.avg), W - 22, 224, 28, '#10161a', 'right');
    // speed and height
    const line = '#8b9691';
    box(14, 238, W - 28, 2, line);
    text('SPEED', 22, 258, 16, '#46525a');
    text(String(spdF(S.v || 0)), 118, 312, 62, '#10161a', 'right', 900);
    text(spdU(), 120, 258, 16, '#46525a', 'right');
    box(128, 238, 2, 88, line);
    text('ALTITUDE', 138, 260, 19, '#46525a');
    text(heightText(S.pos.y), W - 20, 312, 46, '#10161a', 'right', 900);
    text(lenU(), W - 20, 262, 18, '#46525a', 'right');
    box(14, 326, W - 28, 2, line);
    // the last minute's heights
    const y0 = 334,
      y1 = H - 24,
      hist = C.trail.filter(b => elapsed - b.t <= 60);
    if (hist.length > 2) {
      let lo = Math.min(...hist.map(b => b.y)),
        hi = Math.max(...hist.map(b => b.y));
      const pad = Math.max(8, (hi - lo) * 0.15),
        px = b => W - 20 - ((W - 40) * (elapsed - b.t)) / 60;
      lo -= pad;
      hi += pad;
      g.beginPath();
      hist.forEach((b, i) => g[i ? 'lineTo' : 'moveTo'](px(b), y1 - ((b.y - lo) / (hi - lo)) * (y1 - y0)));
      g.strokeStyle = '#1c6fb8';
      g.lineWidth = 4;
      g.stroke();
      g.lineTo(px(hist[hist.length - 1]), y1);
      g.lineTo(px(hist[0]), y1);
      g.fillStyle = 'rgba(28,111,184,.22)';
      g.fill();
    } else text('GPS 3D FIX', W / 2, 400, 24, '#46525a', 'center');
    text('LAST MIN', 22, y0 + 16, 16, '#46525a');
  }
  function battery(x, y, color) {
    g.strokeStyle = color;
    g.lineWidth = 2;
    g.strokeRect(x, y, 32, 14);
    box(x + 2, y + 2, 23, 10, '#8fd694');
    box(x + 33, y + 4, 3, 6, color);
  }

  /* ---------- Thermal Nav ---------- */
  const INK = {
    dark: '#10161c', // the case of the picture, and the text on light ground
    panel: '#1b242c',
    line: '#37444f',
    pale: '#f3f6f7',
    dim: '#9fb0bc',
    lift: '#ff4a36',
    sink: '#3b9bff',
    mark: '#ffc021', // the core, the last thermal, turnpoints
    goal: '#43d67f'
  };
  const LAYOUT = { bar: 40, strip: 54, map: [40, 486], task: [486, 542], rows: [542, 640, 720, 800] }; // px: the top line's height, the climb scale's width, then from .. to
  const VIEW = { circling: 270, glide: 3600, ease: 2.2 }; // m across the map; 1/s how fast it zooms from one to the other
  const BUBBLE = {
    r: [4, 21], // px: the radius in still air, and at full m/s and over
    full: 4.5, // m/s
    gap: 0.75, // bubbles nearer than this many times their sizes become one (zoomed out, or flying fast)
    old: 0.4 // how much of the colour is left when a bubble is about to go
  };
  let wide = VIEW.glide, // m across the map now
    drawnAt = 0;

  function thermalFace() {
    const C = SW.computer,
      T = C.task(),
      now = performance.now() / 1000,
      dt = clamp(now - drawnAt, 0, 0.5);
    drawnAt = now;
    const goal = C.circling ? VIEW.circling : VIEW.glide;
    wide *= Math.pow(goal / wide, 1 - Math.exp(-dt * VIEW.ease)); // (even steps in scale, not in metres)
    if (Math.abs(wide / goal - 1) < 0.01) wide = goal;
    box(0, 0, SCREEN.w, SCREEN.h, INK.dark);
    map(C, T);
    climbScale(C);
    topLine(C, T);
    taskLine(T);
    // the numbers
    const [y0, y1, y2, y3] = LAYOUT.rows,
      H = C.above(),
      w3 = SCREEN.w / 3,
      vz = S.vario || 0;
    box(0, y0, SCREEN.w, y1 - y0, vz >= 0 ? '#3a1712' : '#10263c');
    text('LIFT', 14, y0 + 24, 20, INK.dim);
    text(climbUnit(), 14, y1 - 14, 20, INK.dim);
    textIn(climbText(vz), 292, y1 - 14, 100, 210, INK.pale, 'right', 800);
    box(306, y0 + 12, 2, y1 - y0 - 24, INK.line);
    text('AVG 20 s', 318, y0 + 24, 20, INK.dim);
    textIn(climbText(C.avg), SCREEN.w - 12, y1 - 16, 62, 150, C.avg >= 0 ? INK.lift : INK.sink, 'right', 800);
    tile(0, y1, w3, y2 - y1, 'ALT', heightText(H.alt), lenU());
    tile(w3, y1, w3, y2 - y1, 'ATL', (H.atl < 0 ? '-' : '+') + heightText(Math.abs(H.atl)), lenU()); // above take-off
    tile(2 * w3, y1, w3, y2 - y1, 'AGL', heightText(H.agl), lenU());
    if (C.circling && C.thermal) {
      const q = C.thermal;
      tile(0, y2, w3, y3 - y2, 'THERMAL', climbText(q.avg), climbUnit(), INK.mark);
      tile(w3, y2, w3, y3 - y2, 'GAIN', '+' + heightText(Math.max(0, q.gain)), lenU(), INK.mark);
      tile(2 * w3, y2, w3, y3 - y2, 'TURNS', q.turns.toFixed(1), '', INK.mark);
    } else {
      tile(0, y2, w3, y3 - y2, 'GND SPD', String(spdF(S.gs || 0)), spdU());
      tile(w3, y2, w3, y3 - y2, 'GLIDE', glideText(C.glide), '');
      tile(2 * w3, y2, w3, y3 - y2, 'NEEDED', T ? glideText(neededGlide(T)) : '--', '');
    }
  }
  const glideText = x => (Number.isNaN(x) ? '--' : x > 99 || x < 0 ? '\u221e' : x.toFixed(1));
  // Metres forward for each metre down to come in over the edge of the next point just at the ground.
  const neededGlide = T => (T.dist < 1 ? 0 : T.dist / Math.max(0.1, S.pos.y - E.groundAt(T.x, T.z)));
  function tile(x, y, w, h, name, value, unit, color = INK.pale) {
    box(x + 1, y + 1, w - 2, h - 2, INK.panel);
    text(name, x + 12, y + 24, 19, INK.dim);
    if (unit) text(unit, x + w - 10, y + 24, 18, INK.dim, 'right');
    textIn(value, x + w - 10, y + h - 12, 46, w - 20, color, 'right', 800);
  }

  // The top line: the clock, what you are doing, the wind's strength, the battery.
  function topLine(C, T) {
    box(0, 0, SCREEN.w, LAYOUT.bar, INK.dark);
    text(clockText(), 12, 29, 26, INK.pale);
    const [word, color] = C.circling
      ? ['THERMAL', INK.lift]
      : T && T.arrive > 50 && !T.more
        ? ['FINAL GLIDE', INK.goal]
        : ['GLIDE', INK.sink];
    g.font = `800 22px ${FONT}`;
    const w = g.measureText(word).width + 28;
    round(SCREEN.w / 2 - w / 2, 6, w, 28, 14, color);
    text(word, SCREEN.w / 2, 28, 22, INK.dark, 'center', 800);
    battery(SCREEN.w - 50, 13, INK.pale);
  }
  function round(x, y, w, h, r, color) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
    g.fillStyle = color;
    g.fill();
  }

  // The scale down the left side: the bar is the climb now, the notch the 20 s average.
  function climbScale(C) {
    const [y0, y1] = LAYOUT.map,
      w = LAYOUT.strip,
      mid = (y0 + y1) / 2,
      half = (y1 - y0) / 2 - 14,
      full = 5, // m/s (1,000 fpm)
      vz = S.vario || 0,
      bar = clamp(vz / full, -1, 1) * half;
    box(0, y0, w, y1 - y0, INK.dark);
    box(22, mid - Math.max(0, bar), w - 28, Math.abs(bar), vz >= 0 ? INK.lift : INK.sink);
    for (let i = -10; i <= 10; i++) box(22, mid - (i * half) / 10 - 1, i % 2 ? 8 : 16, 2, INK.dim);
    box(22, mid - 2, w - 28, 4, INK.pale);
    for (const i of [-4, -2, 2, 4])
      text(String(imperial ? Math.abs(i) * 2 : Math.abs(i)), 18, mid - (i * half) / 5 + 7, 20, INK.dim, 'right'); // (hundreds of fpm, or m/s)
    const a = mid - clamp(C.avg / full, -1, 1) * half;
    g.fillStyle = INK.mark;
    g.beginPath();
    g.moveTo(w - 16, a);
    g.lineTo(w, a - 10);
    g.lineTo(w, a + 10);
    g.fill();
  }

  // The next point: which way it lies, its name, how far, and how high you would come in over it.
  function taskLine(T) {
    const [y0, y1] = LAYOUT.task,
      mid = (y0 + y1) / 2;
    box(0, y0, SCREEN.w, y1 - y0, '#26323c');
    if (!T) return text('NO TASK', SCREEN.w / 2, mid + 9, 26, INK.dim, 'center');
    const color = T.name === 'GOAL' || T.name === 'LZ' ? INK.goal : INK.mark,
      h = Math.atan2(S.vdir.x, -S.vdir.z),
      to = Math.atan2(T.x - S.pos.x, -(T.z - S.pos.z)) - h;
    arrow(28, mid, 17, to, color);
    textIn(T.name.toUpperCase(), 56, mid + 10, 30, 160, INK.pale, 'left', 800);
    if (T.start > 0) {
      const s = Math.ceil(T.start);
      text(`START ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, SCREEN.w - 12, mid + 10, 30, color, 'right', 800);
      return;
    }
    text(dist1(T.dist), 334, mid + 10, 30, INK.pale, 'right', 700);
    textIn(
      sign(T.arrive) + heightText(Math.abs(T.arrive)),
      SCREEN.w - 34,
      mid + 10,
      30,
      100,
      T.arrive > 0 ? INK.goal : INK.lift,
      'right',
      800
    );
    text(lenU(), SCREEN.w - 10, mid + 10, 18, INK.dim, 'right');
  }
  // An arrowhead of size r at (x, y), turned a (rad, clockwise from up).
  function arrow(x, y, r, a, color, edge) {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.beginPath();
    g.moveTo(0, -r);
    g.lineTo(r * 0.72, r * 0.8);
    g.lineTo(0, r * 0.38);
    g.lineTo(-r * 0.72, r * 0.8);
    g.closePath();
    g.fillStyle = color;
    g.fill();
    if (edge) {
      g.strokeStyle = edge;
      g.lineWidth = 2;
      g.stroke();
    }
    g.restore();
  }

  /* ---------- The map ----------
     Turned so that up is the way you fly, and north while you circle: then the bubbles stand still and you go round among them. */
  let up = null; // rad: the direction that is up on the map, clockwise from -z
  // Compass north, rad clockwise from the game's -z (each site is turned its own way).
  function north() {
    const w = E.world,
      st = w && w.start;
    if (!st || !w.wind || typeof w.wind.compass !== 'number') return 0;
    return Math.atan2(st.dx, -st.dz) - w.wind.compass * DEG;
  }
  const turnTo = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

  function map(C, T) {
    const [y0, y1] = LAYOUT.map,
      x0 = LAYOUT.strip,
      w = SCREEN.w - x0,
      h = y1 - y0,
      W = C.wind(),
      N = north(),
      heading = Math.atan2(S.vdir.x, -S.vdir.z),
      track = Math.atan2(S.vdir.x * S.v + W.x, -(S.vdir.z * S.v + W.z)),
      want = C.circling ? N : track;
    up = up === null ? want : turnTo(up, want, C.circling ? 0.35 : 0.25);
    const k = w / wide, // px for each metre
      cx = x0 + w / 2,
      cy = y0 + h * (C.circling ? 0.58 : 0.7), // (more room ahead when gliding)
      c = Math.cos(up),
      s = Math.sin(up);
    const at = (x, z) => {
      const e = (x - S.pos.x) * k,
        n = -(z - S.pos.z) * k;
      return [cx + e * c - n * s, cy - (n * c + e * s)];
    };
    g.save();
    g.beginPath();
    g.rect(x0, y0, w, h);
    g.clip();
    box(x0, y0, w, h, '#c9cdb8');
    ground.show(at, k, up);
    course(C, T, at, k);
    bubbles(C, at);
    marks(C, at, k);
    glider_(cx, cy, heading - up);
    g.restore();
    bankArc(x0 + w / 2, y0 + 112, C.bank());
    // the wind: which way the air goes
    const wx = x0 + 42,
      wy = y0 + 42;
    disc(wx, wy, 32);
    if (W.speed > 0.3) arrow(wx, wy, 22, Math.atan2(W.x, -W.z) - up, INK.sink, INK.pale);
    plate(spdF(W.speed) + ' ' + spdU(), wx, wy + 56);
    // north
    const nx = SCREEN.w - 42;
    disc(nx, wy, 26);
    arrow(nx, wy, 19, N - up, INK.lift);
    plate('N', nx, wy + 50);
    // the scale
    const unit = k * (imperial ? 0.3048 : 1), // px for a foot or a metre
      step = [50, 100, 200, 500, 1000, 2000].find(m => m * unit > 60) || 5000,
      len = step * unit;
    const label = `${step.toLocaleString('en-US')} ${lenU()}`;
    g.font = `800 20px ${FONT}`;
    round(x0 + 6, y1 - 46, Math.max(len, g.measureText(label).width + 10) + 12, 40, 6, 'rgba(226,230,216,.8)'); // (over whatever the map has there)
    box(x0 + 12, y1 - 16, len, 4, INK.dark);
    box(x0 + 12, y1 - 24, 3, 12, INK.dark);
    box(x0 + 9 + len, y1 - 24, 3, 12, INK.dark);
    text(label, x0 + 20, y1 - 24, 20, INK.dark, 'left', 800);
    coreHint(C, heading, y1);
  }
  function disc(x, y, r) {
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fillStyle = 'rgba(16,22,28,.72)';
    g.fill();
  }
  // Words on a dark plate, centred at x.
  function plate(s, x, y, color = INK.pale) {
    g.font = `800 20px ${FONT}`;
    const w = g.measureText(s).width + 14;
    round(x - w / 2, y - 17, w, 23, 6, 'rgba(16,22,28,.72)');
    text(s, x, y + 1, 20, color, 'center', 800);
  }

  // Lines and circles of the task: the course, each point's cylinder, and a line from you to the next one.
  function course(C, T, at, k) {
    const points = onTask() ? SW.xc.points : T ? [T] : [];
    g.lineWidth = 4;
    g.strokeStyle = 'rgba(16,22,28,.45)';
    g.beginPath();
    points.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...at(p.x, p.z)));
    g.stroke();
    for (const p of points) {
      const [x, y] = at(p.x, p.z),
        r = Math.max(9, p.r * k), // (the landing field has no cylinder: a dot)
        last = p.isGoal || p.name === 'LZ';
      g.beginPath();
      g.arc(x, y, Math.min(r, 4000), 0, 7);
      g.fillStyle = last ? 'rgba(67,214,127,.28)' : 'rgba(255,192,33,.28)';
      g.fill();
      g.strokeStyle = p.done ? 'rgba(16,22,28,.5)' : last ? '#0e8a44' : '#b87800';
      g.stroke();
      if (!C.circling && r < 60) text(String(p.name).toUpperCase(), x, y + r + 20, 20, INK.dark, 'center', 800);
    }
    if (!T) return;
    g.setLineDash([12, 8]);
    g.strokeStyle = '#c2189a';
    g.beginPath();
    g.moveTo(...at(S.pos.x, S.pos.z));
    g.lineTo(...at(T.x, T.z));
    g.stroke();
    g.setLineDash([]);
  }

  /* The bubbles, oldest first, over a thin line that joins them. Where they would crowd (zoomed out), neighbours become one with their mean
     climb. */
  function bubbles(C, at) {
    const T = C.trail;
    if (!T.length) return;
    g.beginPath();
    T.forEach((b, i) => g[i ? 'lineTo' : 'moveTo'](...at(b.x, b.z)));
    g.lineTo(...at(S.pos.x, S.pos.z));
    g.strokeStyle = 'rgba(16,22,28,.4)';
    g.lineWidth = 2;
    g.stroke();
    let last = null,
      sum = 0,
      n = 0;
    const life = Math.max(60, elapsed - T[0].t);
    for (const b of T) {
      sum += b.w;
      n++;
      const w = sum / n,
        [r0, r1] = BUBBLE.r,
        r = lerp(r0, r1, Math.pow(clamp(Math.abs(w) / BUBBLE.full, 0, 1), 0.75)),
        [x, y] = at(b.x, b.z);
      if (last && Math.hypot(x - last[0], y - last[1]) < BUBBLE.gap * (r + last[2])) {
        if (n < 25) continue;
      }
      g.globalAlpha = lerp(BUBBLE.old, 0.95, 1 - clamp((elapsed - b.t) / life, 0, 1));
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fillStyle = w >= 0 ? '#e8301c' : '#1f6fe0';
      g.fill();
      g.strokeStyle = w >= 0 ? '#7d0f04' : '#0b2f73';
      g.lineWidth = 1.5;
      g.stroke();
      last = [x, y, r];
      sum = n = 0;
    }
    g.globalAlpha = 1;
  }

  // The core while you circle, and the last thermal while you glide.
  function marks(C, at, k) {
    const ring = (p, r, label) => {
      const [x, y] = at(p.x, p.z);
      for (const [color, wide_] of [
        [INK.dark, 7],
        [INK.mark, 4]
      ]) {
        g.strokeStyle = color;
        g.lineWidth = wide_;
        g.beginPath();
        g.arc(x, y, r, 0, 7);
        g.moveTo(x - 7, y);
        g.lineTo(x + 7, y);
        g.moveTo(x, y - 7);
        g.lineTo(x, y + 7);
        g.stroke();
      }
      if (label) plate(label, x, y + r + 20, INK.mark);
    };
    if (C.circling && C.core) ring(C.core, 24);
    else if (!C.circling && C.last) ring(C.last, 15, climbText(C.last.avg));
  }
  // Your glider from above. a: rad clockwise from up.
  function glider_(x, y, a) {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.beginPath();
    g.moveTo(0, -15);
    g.lineTo(32, 9);
    g.lineTo(28, 14);
    g.lineTo(0, 4);
    g.lineTo(-28, 14);
    g.lineTo(-32, 9);
    g.closePath();
    g.fillStyle = '#ffffff';
    g.fill();
    g.strokeStyle = INK.dark;
    g.lineWidth = 3;
    g.stroke();
    g.restore();
  }

  /* Bank: an arc of 60 degrees each way with a pointer, a small wing that tilts with yours, and the angle in degrees. (x, y): the middle of
     the arc's circle. */
  function bankArc(x, y, bank) {
    const R = 92,
      deg = Math.round(Math.abs(bank) / DEG);
    g.beginPath();
    g.arc(x, y, R + 10, (-90 - 66) * DEG, (-90 + 66) * DEG);
    g.arc(x, y, 26, 0 * DEG, 180 * DEG);
    g.closePath();
    g.fillStyle = 'rgba(16,22,28,.72)';
    g.fill();
    for (const t of [-60, -45, -30, -15, 0, 15, 30, 45, 60]) {
      const a = (t - 90) * DEG,
        r = R - (t % 30 ? 8 : 14);
      g.beginPath();
      g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      g.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R);
      g.strokeStyle = t ? INK.dim : INK.pale;
      g.lineWidth = t % 30 ? 3 : 4;
      g.stroke();
    }
    const a = clamp(bank, -64 * DEG, 64 * DEG);
    g.save();
    g.translate(x, y);
    g.save();
    g.rotate(a);
    g.beginPath(); // the pointer
    g.moveTo(0, -R + 12);
    g.lineTo(10, -R + 32);
    g.lineTo(-10, -R + 32);
    g.fillStyle = INK.mark;
    g.fill();
    g.restore();
    g.rotate(bank); // the wing, seen from behind
    g.beginPath();
    g.moveTo(-34, 9);
    g.lineTo(0, 0);
    g.lineTo(34, 9);
    g.strokeStyle = INK.pale;
    g.lineWidth = 5;
    g.stroke();
    g.restore();
    text(`${deg}\u00b0`, x + 5, y - 16, 38, INK.pale, 'center', 800);
  }

  // Which way the core is from here and how far, when it is worth moving over.
  function coreHint(C, heading, y1) {
    if (!C.circling || !C.core) return;
    const dx = C.core.x - S.pos.x,
      dz = C.core.z - S.pos.z,
      y = y1 - 26;
    round(SCREEN.w - 194, y - 24, 186, 42, 8, 'rgba(16,22,28,.82)');
    arrow(SCREEN.w - 172, y - 3, 15, Math.atan2(dx, -dz) - heading, INK.mark);
    textIn(`CORE ${Math.round(lenF(Math.hypot(dx, dz)) / 10) * 10} ${lenU()}`, SCREEN.w - 16, y + 7, 28, 132, INK.mark, 'right', 800);
  }

  /* ---------- The ground under the map ----------
     One picture of n x n points for each scale (circling, gliding), a good deal larger than the map, laid in the game's own x and z. When you come
     near its edge the next one is begun, and shown when it is done. */
  const ground = (() => {
    const n = 160,
      over = 2.6, // times the map's width
      ROWS = 3, // a frame
      sheets = {}; // scale (m across the map) -> { now, next }
    const col = new THREE.Color();
    function begin(scale) {
      const cv = document.createElement('canvas');
      cv.width = cv.height = n;
      const c = cv.getContext('2d');
      return {
        scale,
        x: S.pos.x,
        z: S.pos.z,
        cell: (scale * over) / n,
        row: 0,
        cv,
        c,
        im: c ? c.createImageData(n, n) : null,
        world: E.world
      };
    }
    // One row: the ground's own colour, lit from the upper left, and paled so that the bubbles stand out.
    function row(P) {
      const { cell, im } = P,
        z = P.z + (P.row + 0.5 - n / 2) * cell,
        d = Math.max(8, cell);
      for (let i = 0; i < n; i++) {
        const x = P.x + (i + 0.5 - n / 2) * cell,
          h = E.sampleH(x, z),
          ex = (E.sampleH(x + d, z) - h) / d,
          ez = (E.sampleH(x, z + d) - h) / d,
          up_ = 1 / Math.sqrt(1 + ex * ex + ez * ez);
        E.world.color(x, h, z, up_, col);
        const shade = clamp(0.92 + 0.9 * (ex + ez) * up_, 0.55, 1.35),
          o = (P.row * n + i) * 4;
        for (const [j, v, paper] of [
          [0, col.r, 226],
          [1, col.g, 224],
          [2, col.b, 208]
        ])
          im.data[o + j] = clamp(lerp(255 * Math.pow(clamp(v, 0, 1), 1 / 2.2), paper, 0.58) * shade, 0, 255);
        im.data[o + 3] = 255;
      }
      if (++P.row === n) P.c.putImageData(im, 0, 0);
    }
    return {
      // Called every frame while the map is on show.
      work() {
        if (typeof E.world.color !== 'function') return;
        const scale = SW.computer.circling ? VIEW.circling : VIEW.glide,
          q = sheets[scale] || (sheets[scale] = { now: null, next: null });
        if (q.now && q.now.world !== E.world) q.now = q.next = null;
        const far = P => Math.max(Math.abs(P.x - S.pos.x), Math.abs(P.z - S.pos.z)) > scale * (over / 2 - 0.85);
        if (!q.next && (!q.now || far(q.now))) q.next = begin(scale);
        if (!q.next) return;
        if (!q.next.im || q.next.world !== E.world) return (q.next = null);
        for (let i = 0; i < ROWS && q.next.row < n; i++) row(q.next);
        if (q.next.row === n) {
          q.now = q.next;
          q.next = null;
        }
      },
      show(at, k, turn) {
        for (const scale of [VIEW.glide, VIEW.circling]) {
          const P = sheets[scale] && sheets[scale].now;
          if (!P || P.world !== E.world || (scale === VIEW.circling && wide > scale * 2.5)) continue;
          const [x, y] = at(P.x, P.z),
            size = P.cell * n * k;
          g.save();
          g.translate(x, y);
          g.rotate(-turn);
          g.imageSmoothingEnabled = true;
          g.drawImage(P.cv, -size / 2, -size / 2, size, size);
          g.restore();
        }
      }
    };
  })();

  return { SCREEN, get, draw, work: ground.work };
})();
