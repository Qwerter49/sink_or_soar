/* Post-flight analysis, in the style of SeeYou: a 3D view of your flight and a timeline.
   The flight is logged once a second of sim time (flogStep, called by the main loop while flying). From the result screen, ANALYSIS opens
   a full-screen view: the track drawn in 3D over the world, coloured by climb and sink, with its shadow on the ground and thin drop lines;
   drag to orbit, wheel or pinch to zoom. Along the bottom a timeline of altitude (ground under it), speed and vario: tap or drag it to move
   the glider marker, or play the flight back. On the right: flight stats, every thermal (time, gain, average climb) and every glide (L/D),
   and the task's turnpoints with the time each was reached. openDay() shows all flights of a day of daily flying over each other.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/run-state.js, app/shared.js, sim/flight-state.js, render/glider-model.js, modes/xc.js, util/util.js, ui/settings.js,
     modes/rivals.js, ui/hud.js, ui/menus.js, THREE (three.js r128, loaded from index.html).
   Used by: app/run-state.js, ui/menus.js, ui/scoreboard-ui.js, app/main-loop.js.
*/
'use strict';
/* ---------- Flight log ---------- */
const FLOG = { pts: [], acc: 0, tps: [], lastNext: 0, task: null };
function flogReset() {
  FLOG.pts.length = 0;
  Object.assign(FLOG, { acc: 1, tps: [], lastNext: 0, task: null });
}
function flogPush() {
  const p = FLOG.pts,
    prev = p[p.length - 1],
    t = elapsed;
  if (prev && t - prev.t < 0.2) return;
  const g = E.groundAt(S.pos.x, S.pos.z),
    vz = prev ? (S.pos.y - prev.y) / Math.max(0.2, t - prev.t) : 0;
  p.push({ t, rt: rivalT, x: S.pos.x, y: S.pos.y, z: S.pos.z, g, v: S.v, vz, hd: Math.atan2(S.vdir.x, -S.vdir.z) });
}
function flogStep(dt) {
  FLOG.acc += dt;
  if (FLOG.acc >= 1) {
    FLOG.acc = 0;
    flogPush();
  }
  if (!onTask()) return;
  const X = SW.xc;
  if (X.task) FLOG.task = X.task.name;
  if (X.task && X.next !== FLOG.lastNext) {
    // a turnpoint reached
    const p = X.points[FLOG.lastNext];
    if (p) FLOG.tps.push({ t: elapsed, name: p.name });
    FLOG.lastNext = X.next;
    flogPush();
  }
  if (X.reachedGoal && !FLOG.tps.some(q => q.goal)) {
    const p = X.points[X.points.length - 1];
    FLOG.tps.push({ t: elapsed, name: p ? p.name : 'GOAL', goal: true });
  }
}

/* ---------- Analysis of the log ---------- */
// An angle (rad) brought into -PI..PI.
function wrapPi(d) {
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}
function analyse(P = FLOG.pts) {
  // P: your log, or a pilot's track made into the same points (pilotPts)
  const A = { thermals: [], glides: [] };
  if (P.length < 2) return A;
  // turn rate (rad/s), smoothed over ~8 s: circling when it stays above ~7 deg/s
  const tr = P.map((q, i) => {
    if (!i) return 0;
    return wrapPi(q.hd - P[i - 1].hd) / Math.max(0.2, q.t - P[i - 1].t);
  });
  const circ = P.map((q, i) => {
    let a = 0,
      n = 0;
    for (let j = Math.max(1, i - 4); j <= Math.min(P.length - 1, i + 4); j++) {
      a += tr[j];
      n++;
    }
    return Math.abs(a / Math.max(1, n)) > 7 * DEG;
  });
  let i = 0;
  while (i < P.length - 1) {
    const c = circ[i];
    let j = i;
    while (j < P.length - 1 && circ[j + 1] === c) j++;
    const a = P[i],
      b = P[j],
      dur = b.t - a.t;
    if (c && dur >= 20) A.circT = (A.circT || 0) + dur;
    if (c && dur >= 20 && b.y > a.y) A.thermals.push({ t0: a.t, dur, gain: b.y - a.y, climb: (b.y - a.y) / dur });
    else if (!c && dur >= 30) {
      let d = 0;
      for (let k = i + 1; k <= j; k++) d += Math.hypot(P[k].x - P[k - 1].x, P[k].z - P[k - 1].z);
      const loss = a.y - b.y;
      A.glides.push({ t0: a.t, dist: d, loss, ld: loss > 1 ? d / loss : Infinity, v: d / dur });
    }
    i = j + 1;
  }
  let dist = 0,
    top = -1e9,
    lo = 1e9,
    gain = 0,
    vmax = 0,
    best20 = -1e9,
    worst = 1e9;
  for (let k = 0; k < P.length; k++) {
    const q = P[k];
    if (k) dist += Math.hypot(q.x - P[k - 1].x, q.z - P[k - 1].z);
    top = Math.max(top, q.y);
    lo = Math.min(lo, q.y);
    gain = Math.max(gain, q.y - lo);
    vmax = Math.max(vmax, q.v);
    for (let m = k + 1; m < P.length; m++)
      if (P[m].t - q.t >= 20) {
        const c = (P[m].y - q.y) / (P[m].t - q.t);
        best20 = Math.max(best20, c);
        worst = Math.min(worst, c);
        break;
      }
  }
  const f = P[0],
    l = P[P.length - 1];
  Object.assign(A, {
    dur: l.t - f.t,
    dist,
    straight: Math.hypot(l.x - f.x, l.z - f.z),
    top,
    gain,
    vmax,
    best20,
    worst,
    avgV: dist / Math.max(1, l.t - f.t)
  });
  const total = (list, f) => list.reduce((s, q) => s + f(q), 0);
  const tc = total(A.thermals, q => q.dur),
    loss = total(A.glides, q => q.loss);
  A.circPct = A.dur > 0 ? (A.circT || 0) / A.dur : 0;
  A.thGain = total(A.thermals, q => Math.max(0, q.gain));
  A.thClimb = tc > 0 ? total(A.thermals, q => q.gain) / tc : 0;
  A.glideLD = loss > 1 ? total(A.glides, q => q.dist) / loss : Infinity;
  return A;
}

/* ---------- Units ---------- */
const fAlt = m => `${fmtN(Math.round(lenF(m)))} ${lenU()}`,
  fV = v => `${spdF(v)} ${spdU()}`;
const fDist = m => (imperial ? `${(m / 1609.34).toFixed(1)} mi` : `${(m / 1000).toFixed(1)} km`);
const fT = s => {
  s = Math.max(0, Math.round(s));
  const h = Math.floor(s / 3600),
    m = Math.floor(s / 60) % 60,
    ss = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}` : `${m}:${String(ss).padStart(2, '0')}`;
};
const fLD = x => (isFinite(x) ? `${x.toFixed(1)}:1` : 'level');

/* ---------- Colours: SeeYou-like climb / sink scale ---------- */
const _c = new THREE.Color();
const cssHex = col => '#' + col.toString(16).padStart(6, '0'); // 0xff4fd8 -> '#ff4fd8'
// m/s and colour: strong sink blue, sink cyan, level white, climb yellow, strong climb red
const VZ_STOPS = [
  [-3, 0x2244ff],
  [-1.2, 0x33ccff],
  [0, 0xf2f2f2],
  [1.2, 0xffd400],
  [3, 0xff2a00]
];
function vzColor(w, out) {
  const stops = VZ_STOPS;
  if (w <= stops[0][0]) return out.setHex(stops[0][1]);
  for (let k = 1; k < stops.length; k++)
    if (w <= stops[k][0]) {
      const [a, ca] = stops[k - 1],
        [b, cb] = stops[k];
      return out.setHex(ca).lerp(_c.setHex(cb), (w - a) / (b - a));
    }
  return out.setHex(stops[stops.length - 1][1]);
}

/* ---------- The analysis screen ---------- */
const AN = {
  on: false,
  prev: null, // the game state to go back to on CLOSE
  riv: [], // the other pilots' lines (buildRivals), or the flights of a day (buildDay)
  day: null, // the flights of a day laid over each other (openDay), else null
  grp: null,
  marker: null,
  drop: null,
  A: null,
  t: 0,
  play: false,
  rate: 20,
  yaw: 0.6,
  pit: 0.55,
  dist: 1500,
  tgt: new V3(),
  follow: false,
  ptrs: new Map(),
  pinch: 0
};
const anEl = $('anal'),
  anCv = $('analGraph'),
  anView = $('analView');
// A geometry from flat lists of numbers: x, y, z a corner, and r, g, b a corner when col is given.
function geoOf(pos, col) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
// Add a line, mesh or marker to grp, drawn wherever the camera looks (the tracks are far larger than one view).
function addTo(grp, obj, renderOrder = 0) {
  obj.frustumCulled = false;
  obj.renderOrder = renderOrder; // (higher: drawn later, over the others)
  grp.add(obj);
  return obj;
}
// Fill AN.grp with your track and what goes with it. AN.L lists the parts the LAYERS panel can switch, by its key in LAY.
function buildTrack() {
  const grp = new THREE.Group();
  AN.ribs = [];
  AN.ribH = 3;
  AN.L = { track: [], shadow: [], drops: [] };
  if (AN.day) buildDay(grp);
  else drawTrack(grp, FLOG.pts, q => vzColor(q.vz, _c));
  // the marker that moves with the timeline, and its own drop line
  AN.marker = ball(9, 16, 12, 0xff00ff);
  AN.marker.renderOrder = 3;
  grp.add(AN.marker);
  AN.drop = addTo(
    grp,
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new V3(), new V3()]),
      new THREE.LineBasicMaterial({ color: 0xff00ff, fog: false })
    )
  );
  AN.marker.visible = AN.drop.visible = !AN.day; // (each flight of a day has a marker of its own)
  scene.add(grp);
  AN.grp = grp;
  if (!AN.day) buildRivals(grp);
}
// Draw the track of log points P into grp: the line and its ribbon, its shadow and the drop lines. paint(q) puts the color of a point in _c.
function drawTrack(grp, P, paint) {
  const pos = [],
    col = [],
    ground = [],
    drops = [],
    ribPos = [], // a fat ribbon so the track reads from far away: the same path drawn as a vertical band 6 m tall
    ribCol = [],
    ribIdx = [];
  P.forEach((q, k) => {
    paint(q);
    pos.push(q.x, q.y, q.z);
    col.push(_c.r, _c.g, _c.b);
    ground.push(q.x, q.g + 1.5, q.z);
    if (k % 10 === 0) drops.push(q.x, q.y, q.z, q.x, q.g, q.z); // drop lines every 10 s
    ribPos.push(q.x, q.y + 3, q.z, q.x, q.y - 3, q.z);
    ribCol.push(_c.r, _c.g, _c.b, _c.r * 0.7, _c.g * 0.7, _c.b * 0.7);
    if (k) {
      const a = 2 * k - 2;
      ribIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  });
  // it is drawn over everything
  const onTop = { vertexColors: true, fog: false, toneMapped: false, depthTest: false };
  const line = addTo(grp, new THREE.Line(geoOf(pos, col), new THREE.LineBasicMaterial(onTop)), 4);
  const ribGeo = geoOf(ribPos, ribCol);
  ribGeo.setIndex(ribIdx);
  const rib = addTo(
    grp,
    new THREE.Mesh(ribGeo, new THREE.MeshBasicMaterial({ ...onTop, side: THREE.DoubleSide, transparent: true, opacity: 0.95 })),
    4
  );
  AN.ribs.push({ rib, P });
  const faint = (color, opacity) => new THREE.LineBasicMaterial({ color, transparent: true, opacity, fog: false });
  const shadow = addTo(grp, new THREE.Line(geoOf(ground), faint(0x202020, 0.55))); // the track's shadow on the ground
  const dropLines = addTo(grp, new THREE.LineSegments(geoOf(drops), faint(0xffffff, 0.18)));
  AN.L.track.push(line, rib);
  AN.L.shadow.push(shadow);
  AN.L.drops.push(dropLines);
}
// The flights of a day, each in its own color with a marker and a name tag.
function buildDay(grp) {
  AN.riv = AN.day.map(f => {
    const g = new THREE.Group(),
      m = ball(8, 12, 8, f.col),
      tag = nameTag(f.name, f.col);
    drawTrack(g, f.P, () => _c.setHex(f.col));
    m.renderOrder = 5;
    g.add(m, tag);
    grp.add(g);
    return { r: f, P: f.P, g, m, tag, col: f.col, A: analyse(f.P) };
  });
}
const ball = (r, w, h, color) =>
  new THREE.Mesh(new THREE.SphereGeometry(r, w, h), new THREE.MeshBasicMaterial({ color, fog: false, toneMapped: false }));
/* The other pilots: each one's whole day as a thin line in its own colour, with a marker and name tag that move with the timeline. */
const RIV_COL = [0xff4fd8, 0x9b6bff, 0x7dff3a, 0x22e0c8, 0xff9e3d, 0xc8a26b, 0x5fa8ff, 0xff6f91, 0xd4ff5c, 0xb0b0b0];
function nameTag(txt, col) {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 64;
  const c = cv.getContext('2d');
  if (c && c.fillText) {
    c.font = 'bold 34px sans-serif';
    c.textAlign = 'center';
    c.lineWidth = 7;
    c.strokeStyle = 'rgba(0,0,0,0.8)';
    c.strokeText(txt, 128, 44);
    c.fillStyle = cssHex(col);
    c.fillText(txt, 128, 44);
  }
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, fog: false, transparent: true })
  );
  sp.renderOrder = 5;
  return sp;
}
function buildRivals(grp) {
  AN.riv = [];
  const list = AN.saved || !FLOG.task || SW.day.on ? [] : SW.rivals.list; // (a saved flight shows only yours)
  list.forEach((r, k) => {
    const P = r.path || [];
    if (P.length < 2) return;
    const col = RIV_COL[k % RIV_COL.length],
      g = new THREE.Group();
    addTo(
      g,
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(P.map(q => new V3(q.x, q.y, q.z))),
        new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.55, fog: false, toneMapped: false })
      )
    );
    const m = ball(6, 12, 8, col),
      tag = nameTag(r.name, col);
    g.add(m, tag);
    grp.add(g);
    AN.riv.push({ r, P, g, m, tag, col });
  });
}
/* Where time t falls in P (points with a rising t, t inside them): the point before, the point after, and how far between them (0..1). */
function between(P, t) {
  let lo = 0,
    hi = P.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (P[m].t <= t) lo = m;
    else hi = m;
  }
  const a = P[lo],
    b = P[hi];
  return [a, b, (t - a.t) / Math.max(1e-6, b.t - a.t)];
}
// A pilot's position at day-clock time rt (null before their launch).
function rivalAt(P, rt) {
  if (!P.length || rt < P[0].t) return null;
  if (rt >= P[P.length - 1].t) return P[P.length - 1];
  const [a, b, f] = between(P, rt);
  return { x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f), z: lerp(a.z, b.z, f) };
}
function freeTrack() {
  if (!AN.grp) return;
  AN.grp.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) o.material.dispose();
  });
  scene.remove(AN.grp);
  AN.grp = null;
}
function sampleAt(t) {
  const P = leadPts();
  if (!P.length) return null;
  if (t <= P[0].t) return P[0];
  if (t >= P[P.length - 1].t) return P[P.length - 1];
  const [a, b, f] = between(P, t),
    q = { t };
  for (const k of ['rt', 'x', 'y', 'z', 'g', 'v', 'vz']) q[k] = lerp(a[k], b[k], f);
  return q;
}
// Another pilot's track as log points, on your timeline: their stats are worked out the same way as yours.
function pilotPts(v) {
  const f = FLOG.pts[0],
    off = f && f.rt != null ? f.t - f.rt : 0,
    P = v.P,
    out = [];
  P.forEach((q, k) => {
    const p = P[k - 1],
      dt = p ? Math.max(0.5, q.t - p.t) : 2,
      jump = p && Math.hypot(q.x - p.x, q.z - p.z) / dt > 45,
      h = p && !jump ? Math.hypot(q.x - p.x, q.z - p.z) / dt : 0,
      vz = p && !jump ? (q.y - p.y) / dt : 0; // (a jump: placed on the ramp, not flown)
    out.push({
      t: q.t + off,
      rt: q.t,
      x: q.x,
      y: q.y,
      z: q.z,
      g: E.groundAt(q.x, q.z),
      v: Math.hypot(h, vz),
      vz,
      hd: p && h > 0.5 ? Math.atan2(q.x - p.x, -(q.z - p.z)) : out[k - 1] ? out[k - 1].hd : 0
    });
  });
  // (on the ground before launch and after landing: only the flight counts)
  let a = 0,
    b = out.length - 1;
  while (a < b && out[a].y - out[a].g < 8 && out[a + 1].v < 3) a++;
  while (b > a && P[b].end) b--;
  return out.slice(a, b + 1);
}
function selPilot() {
  const n = AN.riv.length;
  return LAY.pilots === 'one' && n ? AN.riv[clamp(AN.one || 0, 0, n - 1)] : null;
}
function renderStats() {
  const v = selPilot(),
    el = $('analStats');
  if (v && !v.A) v.A = analyse(pilotPts(v));
  el.innerHTML =
    (v
      ? `<p class="anwho"><b style="color:${cssHex(v.col)}">${v.r.name}</b> <button class="lay" data-me="1">${AN.day ? 'Show all' : 'Show mine'}</button></p>`
      : '') + (AN.day && !v ? dayHTML() : statsHTML(v ? v.A : AN.A, v));
  el.querySelectorAll('label[data-riv]').forEach(l =>
    l.addEventListener('click', () => {
      AN.one = +l.dataset.riv;
      setLay('pilots', 'one');
    })
  );
  el.querySelectorAll('[data-me]').forEach(b => b.addEventListener('click', () => setLay('pilots', 'all')));
  el.querySelectorAll('tr[data-t]').forEach(tr =>
    tr.addEventListener('click', () => {
      AN.t = +tr.dataset.t;
      AN.play = false;
      AN.follow = true;
      drawGraph();
    })
  );
}
function statsHTML(A, v) {
  const row = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  // a table with a heading row and one line for each q in list; a tap on a line jumps to time at(q)
  const table = (heads, list, at, cells) =>
    list.length
      ? `<table class="antab"><tr>${heads.map(t => `<th>${t}</th>`).join('')}</tr>${list
          .map(
            (q, k) =>
              `<tr data-t="${at(q)}">${cells(q, k)
                .map(t => `<td>${t}</td>`)
                .join('')}</tr>`
          )
          .join('')}</table>`
      : '';
  let h = `<h3>FLIGHT</h3><dl class="anstats">${row('Time', fT(A.dur || 0))}${row('Track', fDist(A.dist || 0))}${row('Launch to landing', fDist(A.straight || 0))}${row('Max height', fAlt(A.top || 0))}
      ${row('Max gain', fAlt(A.gain || 0))}${row('Best 20 s climb', vzS(A.best20 > -1e8 ? A.best20 : 0))}${row('Worst 20 s', vzS(A.worst < 1e8 ? A.worst : 0))}${row('Top speed', fV(A.vmax || 0))}${row('Average speed', fV(A.avgV || 0))}</dl>`;
  h += `<h3>THERMALS · ${A.thermals.length}</h3><dl class="anstats">${row('Average climb', vzS(A.thClimb || 0))}${row('Height gained', fAlt(A.thGain || 0))}${row('Time circling', `${Math.round(100 * (A.circPct || 0))}%`)}</dl>`;
  h += table(
    ['#', 'at', 'for', 'gain', 'avg'],
    A.thermals,
    q => q.t0,
    (q, k) => [k + 1, fT(q.t0), fT(q.dur), fAlt(q.gain), vzS(q.climb)]
  );
  h += `<h3>GLIDES · ${A.glides.length}</h3><dl class="anstats">${row('Average glide', fLD(A.glideLD))}</dl>`;
  h += table(
    ['#', 'at', 'dist', 'L/D', 'speed'],
    A.glides,
    q => q.t0,
    (q, k) => [k + 1, fT(q.t0), fDist(q.dist), fLD(q.ld), fV(q.v)]
  );
  if (AN.day) return h + flightsList();
  if (v) {
    const r = v.r;
    h += `<h3>TASK</h3><p class="fine">${r.goalTime ? `GOAL in ${fT(r.goalTime)}` : r.mode === 'out' || r.mode === 'down' || v.P[v.P.length - 1].end ? 'Landed out' : 'Still flying when you landed'}</p>`;
  } else if (FLOG.task) {
    h += `<h3>TASK</h3><p class="fine">${FLOG.task}</p>`;
    h +=
      table(
        ['turnpoint', 'reached'],
        FLOG.tps,
        q => q.t,
        q => [q.name, fT(q.t)]
      ) || '<p class="fine">No turnpoints reached.</p>';
  }
  if (AN.riv.length)
    h += `<h3>PILOTS</h3><div class="anpil">${AN.riv.map((v, k) => `<label data-riv="${k}"><i style="background:${cssHex(v.col)}"></i>${v.r.name}<span>${v.r.goalTime ? 'GOAL' : `${(Math.hypot(v.P[v.P.length - 1].x - v.P[0].x, v.P[v.P.length - 1].z - v.P[0].z) / 1000).toFixed(1)} km out`}</span></label>`).join('')}</div>`;
  return h;
}
// The day's flights with their colors; a tap on one shows it alone.
const flightsList = () =>
  `<h3>FLIGHTS</h3><div class="anpil">${AN.riv
    .map(
      (v, k) =>
        `<label data-riv="${k}"><i style="background:${cssHex(v.col)}"></i>${v.r.name}<span>${SW.fullDay.inAir(v.r.air)}, ${fAlt(v.r.top)}</span></label>`
    )
    .join('')}</div>`;
// What the flights of a day add up to.
function dayHTML() {
  const row = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`,
    all = AN.riv.map(v => v.A),
    sum = f => all.reduce((s, A) => s + f(A), 0),
    most = f => Math.max(...all.map(f)),
    air = AN.day.reduce((s, f) => s + f.air, 0),
    circling = sum(A => A.thermals.reduce((s, t) => s + t.dur, 0));
  return (
    `<h3>THE DAY</h3><dl class="anstats">${row('Time in the air', fT(air))}${row('Longest flight', fT(Math.max(...AN.day.map(f => f.air))))}${row('Max height', fAlt(most(A => A.top)))}${row('Max gain', fAlt(most(A => A.gain)))}` +
    `${row('Track', fDist(sum(A => A.dist)))}${row('Top speed', fV(most(A => A.vmax)))}${row(
      'Best 20 s climb',
      vzS(
        Math.max(
          0,
          most(A => A.best20)
        )
      )
    )}</dl>` +
    `<h3>THERMALS \u00b7 ${sum(A => A.thermals.length)}</h3><dl class="anstats">${row('Average climb', vzS(circling > 0 ? sum(A => A.thermals.reduce((s, t) => s + t.gain, 0)) / circling : 0))}${row('Height gained', fAlt(sum(A => A.thGain)))}</dl>` +
    flightsList()
  );
}
function openAnalysis() {
  if (FLOG.pts.length < 3) {
    showFlash('FLIGHT TOO SHORT TO ANALYSE', 'bad');
    return;
  }
  flogPush(); // the last moment (landing or crash)
  AN.back = 'result';
  AN.title = '';
  result.hidden = true;
  startAnalysis();
}
// The flight of an IGC file (modes/igc-play.js), opened at t s.
function openFlight(t, title) {
  AN.back = 'hud';
  AN.title = title;
  startAnalysis();
  AN.t = t;
  drawGraph();
}
/* Saved flights (analysis of your bests from MY BESTS). A track is packed every
     2 s as int16 x, y, z in 2 m steps (6 bytes a point, base64): about 5 KB for a half-hour flight. */
function packTrack() {
  flogPush();
  const P = FLOG.pts;
  if (P.length < 3) return null;
  const out = [];
  let next = -1e9;
  for (const q of P)
    if (q.t >= next) {
      out.push(q);
      next = q.t + 2;
    }
  const a = new Int16Array(out.length * 3);
  out.forEach((q, k) => {
    a[k * 3] = clamp(Math.round(q.x / 2), -32767, 32767);
    a[k * 3 + 1] = clamp(Math.round(q.y / 2), -32767, 32767);
    a[k * 3 + 2] = clamp(Math.round(q.z / 2), -32767, 32767);
  });
  let bin = '';
  const u = new Uint8Array(a.buffer);
  for (let k = 0; k < u.length; k++) bin += String.fromCharCode(u[k]);
  return btoa(bin);
}
function unpackTrack(b64) {
  // -> [{ t, x, y, z }] every 2 s from launch, or null
  try {
    const bin = atob(b64),
      u = new Uint8Array(bin.length);
    for (let k = 0; k < bin.length; k++) u[k] = bin.charCodeAt(k);
    const a = new Int16Array(u.buffer, 0, Math.floor(u.length / 6) * 3),
      out = [];
    for (let k = 0; k < a.length / 3; k++) out.push({ t: k * 2, x: a[k * 3] * 2, y: a[k * 3 + 1] * 2, z: a[k * 3 + 2] * 2 });
    return out.length >= 2 ? out : null;
  } catch (e) {
    return null;
  }
}
// Open a saved flight as "yours" (the timeline, stats and coloured track). back = the overlay to return to.
function openSaved(mine, back, title) {
  if (!mine) {
    showFlash('NO SAVED FLIGHT', 'bad');
    return;
  }
  putAside(logOf(mine));
  AN.title = title;
  AN.back = back;
  $(back).hidden = true;
  startAnalysis();
}
// Show these log points in place of your last flight's, which closeAnalysis puts back.
function putAside(pts) {
  AN.saved = { pts: FLOG.pts.slice(), tps: FLOG.tps.slice(), task: FLOG.task };
  FLOG.pts.length = 0;
  for (const p of pts) FLOG.pts.push(p);
  FLOG.tps = [];
  FLOG.task = null;
}
// An unpacked track ([{ t, x, y, z }]) as the points of a flight log.
const logOf = mine =>
  mine.map((q, k) => {
    const p = mine[k - 1],
      dt = p ? q.t - p.t : 2,
      g = E.groundAt(q.x, q.z),
      h = p ? Math.hypot(q.x - p.x, q.z - p.z) / dt : 0;
    return {
      t: q.t,
      rt: q.t,
      x: q.x,
      y: q.y,
      z: q.z,
      g,
      v: Math.hypot(h, p ? (q.y - p.y) / dt : 0),
      vz: p ? (q.y - p.y) / dt : 0,
      hd: p ? Math.atan2(q.x - p.x, -(q.z - p.z)) : 0
    };
  });
/* All flights of a day in one analysis (Daily flying, src/ui/setup-area.js), laid over each other: each starts at 0 on the timeline and has its own
   color on the map, on the timeline and in the list. flights: [{ name, col (CSS color), track, at, air, top, how }]. They are drawn the way the other
   pilots of a task are (AN.riv), so the LAYERS panel shows all of them or one at a time; the longest one sets the timeline. */
function openDay(flights, back) {
  const list = flights.map(f => ({ ...f, col: parseInt(f.col.slice(1), 16), P: logOf(f.track) })).filter(f => f.P.length >= 3);
  if (!list.length) {
    showFlash('NO FLIGHT TO ANALYSE', 'bad');
    return;
  }
  AN.day = list;
  AN.one = 0;
  LAY.pilots = 'all';
  putAside(longest(list).P);
  AN.title = `YOUR DAY \u00b7 ${list.length} FLIGHT${list.length === 1 ? '' : 'S'}`;
  AN.back = back;
  $(back).hidden = true;
  startAnalysis();
}
const longest = list => list.reduce((a, b) => (b.P[b.P.length - 1].t > a.P[a.P.length - 1].t ? b : a));
// The points the marker, the numbers on top and FOLLOW go by: your flight's, or in a day's analysis the flight picked or the longest.
const leadPts = () => (AN.day && selPilot() ? selPilot().P : FLOG.pts);
function startAnalysis() {
  if (scene.fog && AN.fog == null) {
    AN.fog = scene.fog.density;
    scene.fog.density = 0;
  } // no haze in the analysis: the whole track reads clearly
  $('analTitle').textContent = AN.title || 'FLIGHT ANALYSIS';
  anEl.classList.toggle('ofDay', !!AN.day);
  $('analLive').hidden = !SW.igc.on();
  AN.A = analyse();
  AN.prev = state;
  state = 'analysis';
  stillMenu.wake(); // the frame loop stood still on the menu
  AN.on = true;
  setPlay(false);
  AN.t = FLOG.pts[0].t;
  AN.follow = false;
  hud.hidden = true;
  anEl.hidden = false;
  buildTrack();
  AN.yaw = Math.atan2(-S.heading.x, -S.heading.z) + 0.8;
  AN.one = clamp(AN.one || 0, 0, Math.max(0, AN.riv.length - 1));
  drawLayers(); // (draws the stats: yours, or the pilot picked in Pilots: One)
  drawGraph();
  fitView(true); // (after the stats panel and timeline are drawn: the fit uses the space they leave)
}
/* Fit YOUR whole track into the free part of the screen (left of the stats panel, between the top bar and the timeline). The points
     are projected through the real camera, so perspective and the 31 deg tilt are allowed for; the closest distance that still shows
     every point wins, and the track is then slid to the middle of the free area. On opening, the compass direction that shows the
     track largest is picked (12 tried); the FIT button keeps the direction you turned to. */
const _fp = new V3(),
  _op = new V3();
// Where the camera stands to look at tgt from compass direction yaw, d metres away, at the current tilt (AN.pit).
function orbitPos(tgt, yaw, d) {
  const ce = Math.cos(AN.pit);
  return _op.set(tgt.x + Math.sin(yaw) * ce * d, tgt.y + Math.sin(AN.pit) * d, tgt.z + Math.cos(yaw) * ce * d);
}
function fitView(pickYaw) {
  stopFollow();
  AN.pit = 0.55;
  const P = AN.day ? AN.day.flatMap(f => f.P) : FLOG.pts,
    n = P.length,
    stp = Math.max(1, Math.floor(n / 500)),
    pts = [];
  for (let k = 0; k < n; k += stp) pts.push(P[k]);
  pts.push(P[n - 1]);
  const middle = new THREE.Box3().setFromPoints(pts).getCenter(new V3());
  viewOffset();
  camera.fov = 55;
  camera.updateProjectionMatrix();
  const W = window.innerWidth,
    H = window.innerHeight,
    F = freeArea(),
    m = Math.min(28, 0.05 * Math.min(W, H));
  const L = m,
    R = F.r - m,
    T = F.t + m,
    B = F.b - m;
  const box = (tgt, yaw, d) => {
    // the track's screen box at this view (px), or null when a point is behind the camera
    camera.position.copy(orbitPos(tgt, yaw, d));
    camera.up.set(0, 1, 0);
    camera.lookAt(tgt);
    camera.updateMatrixWorld();
    let a = 1e9,
      b = -1e9,
      c = 1e9,
      e = -1e9;
    for (const q of pts) {
      _fp.set(q.x, q.y, q.z).project(camera);
      if (_fp.z > 1) return null;
      const sx = ((_fp.x + 1) / 2) * W,
        sy = ((1 - _fp.y) / 2) * H;
      a = Math.min(a, sx);
      b = Math.max(b, sx);
      c = Math.min(c, sy);
      e = Math.max(e, sy);
    }
    return { a, b, c, e };
  };
  const fits = bx => bx && bx.b - bx.a <= R - L && bx.e - bx.c <= B - T;
  const solve = yaw => {
    // closest distance whose screen box fits the free area, with the track recentred into it
    const tgt = middle.clone();
    let d = 300;
    for (let it = 0; it < 3; it++) {
      let lo = 40,
        hi = 60000;
      for (let k = 0; k < 26; k++) {
        const md = Math.sqrt(lo * hi);
        if (fits(box(tgt, yaw, md))) hi = md;
        else lo = md;
      }
      d = hi;
      const bx = box(tgt, yaw, d);
      if (!bx) break; // slide the target so the box sits in the middle of the free area (pan, as the mouse does)
      const ex = (bx.a + bx.b - (L + R)) / 2,
        ey = (bx.c + bx.e - (T + B)) / 2,
        mpp = (2 * d * Math.tan(27.5 * DEG)) / H,
        s = Math.sin(yaw),
        c = Math.cos(yaw),
        dn = (ey * mpp) / Math.max(0.35, Math.sin(AN.pit));
      tgt.x += ex * mpp * c + dn * s;
      tgt.z += -ex * mpp * s + dn * c; // (screen right = (cos, -sin) of yaw on the ground, screen down = toward the camera)
      if (Math.abs(ex) < 4 && Math.abs(ey) < 4) break;
    }
    return { tgt, d };
  };
  let yaw = AN.yaw,
    best = solve(yaw);
  if (pickYaw)
    for (let i = 1; i < 12; i++) {
      const y = AN.yaw + (i * Math.PI) / 6,
        r = solve(y);
      if (r.d < best.d * 0.95) {
        best = r;
        yaw = y;
      }
    } // (a clear gain only: else the usual direction from behind launch)
  AN.yaw = yaw;
  AN.tgt.copy(best.tgt);
  AN.dist = clamp(best.d * 1.12, 40, 40000); // (a little further out than the tightest fit)
}
function freeArea() {
  // the part of the screen the 3D view has to itself (px)
  const W = window.innerWidth,
    H = window.innerHeight,
    st = $('analStats'),
    top = anEl.querySelector('.analTop');
  const r = !st.hidden && st.offsetWidth ? st.getBoundingClientRect().left : W,
    t = top ? top.getBoundingClientRect().bottom : 0,
    b = !anCv.hidden && anCv.offsetHeight ? anCv.getBoundingClientRect().top : H;
  return { r: r < W * 0.4 ? W : r, t, b };
}
function viewOffset() {
  // move the picture's centre to the middle of the free area
  const W = window.innerWidth,
    H = window.innerHeight,
    F = freeArea(),
    fx = clamp(F.r / 2, W * 0.3, W / 2),
    fy = clamp((F.t + F.b) / 2, H * 0.3, H * 0.7);
  camera.setViewOffset(W, H, W / 2 - fx, H / 2 - fy, W, H);
  camera.updateProjectionMatrix();
}
function closeAnalysis(live = false) {
  if (!AN.on) return;
  AN.on = false;
  setPlay(false);
  freeTrack();
  camera.clearViewOffset();
  camera.updateProjectionMatrix();
  if (scene.fog && AN.fog != null) {
    scene.fog.density = AN.fog;
    AN.fog = null;
  }
  anEl.hidden = true;
  state = AN.prev || 'landed';
  $(AN.back || 'result').hidden = false;
  AN.day = null;
  if (AN.saved) {
    FLOG.pts.length = 0;
    for (const p of AN.saved.pts) FLOG.pts.push(p); // (hours of flying are too many for push(...))
    FLOG.tps = AN.saved.tps;
    FLOG.task = AN.saved.task;
    AN.saved = null;
  } // put this flight's log back
  SW.igc.seen(AN.t, live); // (a real flight from a file: LIVE VIEW goes to this moment of it, CLOSE leaves it)
}
function updateAnalysis(dt) {
  if (!AN.on) return;
  const tEnd = FLOG.pts[FLOG.pts.length - 1].t;
  if (AN.play) {
    AN.t += dt * AN.rate;
    if (AN.t >= tEnd) {
      AN.t = tEnd;
      setPlay(false);
    }
    drawGraph();
  }
  const q = sampleAt(AN.t);
  if (!q) return;
  AN.marker.position.set(q.x, q.y, q.z);
  const pa = AN.drop.geometry.attributes.position;
  pa.setXYZ(0, q.x, q.y, q.z);
  pa.setXYZ(1, q.x, q.g, q.z);
  pa.needsUpdate = true;
  glider.position.set(q.x, q.y, q.z);
  const sc = Math.max(0.6, AN.dist / 1500); // markers and names grow as you zoom out
  AN.marker.scale.setScalar(sc);
  // your ribbon keeps about the same width on screen however far you zoom out
  const h = clamp(AN.dist / 300, 3, 60);
  if (Math.abs(h - AN.ribH) > AN.ribH * 0.15) {
    for (const { rib, P } of AN.ribs) {
      const a = rib.geometry.attributes.position;
      P.forEach((p, k) => {
        a.setY(2 * k, p.y + h);
        a.setY(2 * k + 1, p.y - h);
      });
      a.needsUpdate = true;
    }
    AN.ribH = h;
  }
  for (const k in AN.L) for (const o of AN.L[k]) o.visible = LAY[k];
  AN.riv.forEach((v, k) => {
    v.g.visible = LAY.pilots === 'all' || (LAY.pilots === 'one' && k === AN.one);
    if (!v.g.visible) return;
    const p = rivalAt(v.P, AN.day ? AN.t : q.rt);
    v.m.visible = !!p;
    v.tag.visible = !!p && LAY.tags;
    if (!p) return;
    v.m.position.set(p.x, p.y, p.z);
    v.m.scale.setScalar(sc);
    v.tag.position.set(p.x, p.y + 22 * sc, p.z);
    v.tag.scale.set(60 * sc, 15 * sc, 1);
  });
  if (AN.follow || AN.play) AN.tgt.lerp(_v.set(q.x, q.y, q.z), Math.min(1, dt * 3));
  camera.position.copy(orbitPos(AN.tgt, AN.yaw, AN.dist));
  const gy = E.groundAt(camera.position.x, camera.position.z) + 20;
  if (camera.position.y < gy) camera.position.y = gy;
  camera.up.set(0, 1, 0);
  camera.lookAt(AN.tgt);
  if (Math.abs(camera.fov - 55) > 0.05) {
    camera.fov = 55;
    camera.updateProjectionMatrix();
  }
  $('analNow').textContent = `${fT(q.t)} · ${fAlt(q.y)} · ${vzS(q.vz)} · ${fV(q.v)} · ${fAlt(q.y - q.g)} AGL`;
}
const _v = new V3();
const vzCss = w => {
  vzColor(w, _c);
  return `rgb(${(_c.r * 255) | 0},${(_c.g * 255) | 0},${(_c.b * 255) | 0})`;
};
/* the timeline graph */
function drawGraph() {
  const P = FLOG.pts;
  if (!P.length) return;
  const lines = !AN.day ? [{ P }] : selPilot() ? [selPilot()] : AN.riv; // (the heights to draw: yours, or those of a day's flights)
  const dpr = Math.min(2, window.devicePixelRatio || 1),
    W = anCv.clientWidth,
    H = anCv.clientHeight;
  if (anCv.width !== Math.round(W * dpr) || anCv.height !== Math.round(H * dpr)) {
    anCv.width = Math.round(W * dpr);
    anCv.height = Math.round(H * dpr);
  }
  const c = anCv.getContext('2d');
  if (!c || !c.fillRect) return;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, W, H);
  const t0 = P[0].t,
    t1 = P[P.length - 1].t,
    X = t => 40 + ((t - t0) / Math.max(1, t1 - t0)) * (W - 50);
  let lo = 1e9,
    hi = -1e9,
    vmx = 1;
  for (const line of lines)
    for (const q of line.P) {
      lo = Math.min(lo, q.g);
      hi = Math.max(hi, q.y);
      vmx = Math.max(vmx, q.v);
    }
  const HA = H - 34,
    Y = y => 6 + (1 - (y - lo) / Math.max(1, hi - lo)) * (HA - 12);
  c.fillStyle = 'rgba(10,16,24,0.78)';
  c.fillRect(0, 0, W, H);
  if (AN.day) heightLines(c, lines, X, Y);
  else yourFlight(c, P, { X, Y, HA, H, vmx, t0, t1 });
  // axis labels
  c.fillStyle = 'rgba(255,255,255,0.8)';
  c.font = '10px sans-serif';
  c.fillText(fAlt(hi), 2, 12);
  c.fillText(fAlt(lo), 2, HA - 2);
  c.fillText(fT(t1 - t0), W - 40, H - 2);
  // cursor
  const cx = X(AN.t);
  c.fillStyle = '#ff00ff';
  c.fillRect(cx - 1, 0, 2, H);
  AN.tr = [t0, t1];
}
// The timeline of a day: every flight's height in its own color, all from their launch.
function heightLines(c, lines, X, Y) {
  c.lineWidth = 2;
  for (const { P, col } of lines) {
    c.strokeStyle = cssHex(col);
    c.beginPath();
    P.forEach((q, k) => (k ? c.lineTo(X(q.t), Y(q.y)) : c.moveTo(X(q.t), Y(q.y))));
    c.stroke();
  }
}
// The timeline of one flight: thermals, ground, speed, height by vario, vario bars and turnpoints. at: the axes X(t) and Y(height), the sizes and ends.
function yourFlight(c, P, { X, Y, HA, H, vmx, t0, t1 }) {
  // thermals shaded
  for (const th of AN.A.thermals) {
    c.fillStyle = 'rgba(255,212,0,0.12)';
    c.fillRect(X(th.t0), 0, X(th.t0 + th.dur) - X(th.t0), HA);
  }
  // ground
  c.beginPath();
  c.moveTo(X(t0), HA);
  P.forEach(q => c.lineTo(X(q.t), Y(q.g)));
  c.lineTo(X(t1), HA);
  c.closePath();
  c.fillStyle = 'rgba(120,96,64,0.75)';
  c.fill();
  // speed (faint)
  c.beginPath();
  P.forEach((q, k) => {
    const yy = 6 + (1 - q.v / vmx) * (HA - 12);
    k ? c.lineTo(X(q.t), yy) : c.moveTo(X(q.t), yy);
  });
  c.strokeStyle = 'rgba(120,200,255,0.55)';
  c.lineWidth = 1;
  c.stroke();
  // altitude coloured by vario
  c.lineWidth = 2.2;
  for (let k = 1; k < P.length; k++) {
    c.strokeStyle = vzCss(P[k].vz);
    c.beginPath();
    c.moveTo(X(P[k - 1].t), Y(P[k - 1].y));
    c.lineTo(X(P[k].t), Y(P[k].y));
    c.stroke();
  }
  // vario bars along the bottom
  for (const q of P) {
    c.fillStyle = vzCss(q.vz);
    const h = clamp(q.vz / 4, -1, 1) * 12;
    c.fillRect(X(q.t) - 1, H - 16 - Math.max(0, h), 2, Math.abs(h) || 1);
  }
  // turnpoints
  c.fillStyle = '#ff66ff';
  c.font = '10px sans-serif';
  for (const tp of FLOG.tps) {
    c.fillRect(X(tp.t) - 0.5, 0, 1, HA);
    c.fillText(tp.name.slice(0, 14), X(tp.t) + 3, 12);
  }
}
function scrubTo(ev) {
  const r = anCv.getBoundingClientRect(),
    W = r.width,
    [t0, t1] = AN.tr || [0, 1];
  AN.t = clamp(t0 + ((ev.clientX - r.left - 40) / Math.max(1, W - 50)) * (t1 - t0), t0, t1);
  AN.follow = true;
  drawGraph();
}
function setPlay(on) {
  AN.play = on;
  $('analPlay').textContent = on ? '❚❚ PAUSE' : '▶ PLAY';
}
function stopFollow() {
  AN.follow = false;
  $('analFollow').classList.remove('on');
}
let scrubbing = false;
anCv.addEventListener('pointerdown', e => {
  e.stopPropagation();
  scrubbing = true;
  setPlay(false);
  anCv.setPointerCapture && anCv.setPointerCapture(e.pointerId);
  scrubTo(e);
});
anCv.addEventListener('pointermove', e => {
  if (scrubbing) scrubTo(e);
});
anCv.addEventListener('pointerup', () => {
  scrubbing = false;
});
// Map controls (zoom and pan). Mouse: drag pans, right-drag or Shift+drag orbits and tilts, wheel zooms toward the pointer.
// Touch: one finger pans; two fingers pinch to zoom, twist to turn and slide up or down together to tilt.
function pan(dx, dy) {
  const k = (AN.dist * 1.04) / Math.max(200, window.innerHeight),
    s = Math.sin(AN.yaw),
    c = Math.cos(AN.yaw),
    fk = k / Math.max(0.35, Math.sin(AN.pit));
  AN.tgt.x += -c * dx * k - s * dy * fk;
  AN.tgt.z += s * dx * k - c * dy * fk;
  stopFollow();
  AN.tgt.y = Math.max(AN.tgt.y, E.groundAt(AN.tgt.x, AN.tgt.z));
}
function orbit(dx, dy) {
  AN.yaw -= dx * 0.006;
  AN.pit = clamp(AN.pit + dy * 0.005, 0.05, 1.5);
}
function zoomBy(f, cx, cy) {
  // toward the pointer: the ground under it stays roughly put
  const d0 = AN.dist;
  AN.dist = clamp(AN.dist * f, 40, 40000);
  if (cx !== undefined) {
    const r = anView.getBoundingClientRect(),
      mx = cx - r.left - r.width / 2,
      my = cy - r.top - r.height / 2,
      g = 1 - AN.dist / d0;
    pan((-mx * g * d0) / AN.dist, (-my * g * d0) / AN.dist);
  }
}
anView.addEventListener('contextmenu', e => e.preventDefault());
anView.addEventListener('pointerdown', e => {
  e.preventDefault();
  AN.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, orb: e.button === 2 || e.shiftKey });
  anView.setPointerCapture && anView.setPointerCapture(e.pointerId);
  AN.pinch = null;
});
anView.addEventListener('pointermove', e => {
  const p = AN.ptrs.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p.x,
    dy = e.clientY - p.y;
  p.x = e.clientX;
  p.y = e.clientY;
  if (AN.ptrs.size >= 2) {
    const [a, b] = [...AN.ptrs.values()],
      d = Math.hypot(a.x - b.x, a.y - b.y),
      ang = Math.atan2(b.y - a.y, b.x - a.x),
      my = (a.y + b.y) / 2;
    if (AN.pinch) {
      zoomBy(AN.pinch.d / Math.max(1, d));
      AN.yaw += wrapPi(ang - AN.pinch.ang);
      AN.pit = clamp(AN.pit + (my - AN.pinch.my) * 0.005, 0.05, 1.5);
    }
    AN.pinch = { d, ang, my };
    return;
  }
  if (p.orb) orbit(dx, dy);
  else pan(dx, dy);
});
const ptrUp = e => {
  AN.ptrs.delete(e.pointerId);
  AN.pinch = null;
};
anView.addEventListener('pointerup', ptrUp);
anView.addEventListener('pointercancel', ptrUp);
anView.addEventListener(
  'wheel',
  e => {
    e.preventDefault();
    zoomBy(Math.exp(e.deltaY * 0.0012), e.clientX, e.clientY);
  },
  { passive: false }
);
$('analFit').addEventListener('click', () => fitView());
$('analPlay').addEventListener('click', () => {
  const P = FLOG.pts;
  if (AN.t >= P[P.length - 1].t - 0.5) AN.t = P[0].t;
  setPlay(!AN.play);
});
$('analRate').addEventListener('click', () => {
  AN.rate = AN.rate === 20 ? 60 : AN.rate === 60 ? 5 : 20;
  $('analRate').textContent = `${AN.rate}x`;
});
$('analFollow').addEventListener('click', () => {
  AN.follow = !AN.follow;
  $('analFollow').classList.toggle('on', AN.follow);
});
$('analClose').addEventListener('click', () => closeAnalysis());
$('analLive').addEventListener('click', () => closeAnalysis(true));
$('btnAnalysis').addEventListener('click', openAnalysis);
window.addEventListener('resize', () => {
  if (AN.on) {
    drawGraph();
    viewOffset();
  }
});
window.addEventListener(
  'keydown',
  e => {
    if (AN.on && e.key === 'Escape') {
      e.stopImmediatePropagation();
      closeAnalysis();
    }
  },
  true
);
/* Layers: every overlay can be switched, from one small LAYERS panel so a phone screen stays clear. Pilots: all, just you,
     or one at a time (◀ ▶ steps through them). Your track is always drawn on top. Remembered between flights. */
const LAY = Object.assign(
  { track: true, shadow: true, drops: true, tags: true, pilots: 'all', stats: window.innerWidth > 640, graph: true },
  (() => {
    try {
      return JSON.parse(store.get('analLayers') || '{}');
    } catch (e) {
      return {};
    }
  })()
);
function setLay(k, v) {
  LAY[k] = v;
  store.set('analLayers', JSON.stringify(LAY));
  drawLayers();
}
function drawLayers() {
  $('analStats').hidden = !LAY.stats;
  if (AN.on) renderStats();
  anCv.hidden = !LAY.graph;
  anEl.classList.toggle('noGraph', !LAY.graph);
  if (AN.on) viewOffset();
  const el = $('analLayers'),
    n = AN.riv.length,
    one = selPilot();
  const tg = (k, label) => `<button class="lay${LAY[k] ? ' on' : ''}" data-lay="${k}">${label}</button>`;
  el.innerHTML =
    `<div class="layRow">${tg('track', AN.day ? 'Tracks' : 'Your track')}${tg('shadow', 'Shadow')}${tg('drops', 'Drop lines')}${tg('graph', 'Timeline')}${tg('stats', 'Stats')}</div>` +
    (n
      ? `<div class="layRow"><span>${AN.day ? 'FLIGHTS' : 'PILOTS'}</span>${(AN.day ? ['all', 'one'] : ['all', 'me', 'one']).map(m => `<button class="lay${LAY.pilots === m ? ' on' : ''}" data-pm="${m}">${m === 'all' ? 'All' : m === 'me' ? 'Just me' : 'One'}</button>`).join('')}${tg('tags', 'Names')}</div>` +
        (one
          ? `<div class="layRow"><button class="lay" data-step="-1">◀</button><b style="color:${cssHex(one.col)}">${one.r.name}</b><button class="lay" data-step="1">▶</button></div>`
          : '')
      : '');
  el.querySelectorAll('[data-lay]').forEach(b => b.addEventListener('click', () => setLay(b.dataset.lay, !LAY[b.dataset.lay])));
  el.querySelectorAll('[data-pm]').forEach(b => b.addEventListener('click', () => setLay('pilots', b.dataset.pm)));
  el.querySelectorAll('[data-step]').forEach(b =>
    b.addEventListener('click', () => {
      AN.one = (AN.one + +b.dataset.step + n) % n;
      drawLayers();
    })
  );
  if (LAY.graph) drawGraph();
}
$('analLayBtn').addEventListener('click', () => {
  const el = $('analLayers');
  el.hidden = !el.hidden;
  el.style.top = `${anEl.querySelector('.analTop').offsetHeight + 4}px`;
  $('analLayBtn').classList.toggle('on', !el.hidden);
});
SW.analysis = { openFlight, openSaved, openDay, pack: packTrack, unpack: unpackTrack, close: closeAnalysis };
