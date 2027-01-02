// Watching a real flight from an IGC file (src/modes/igc-file.js, igc-play.js), with made-up files: a flight of which every second is known, written down as
// an instrument would, must come back as it was. Real files stay out of the repo: they show where a person was.
// Run: node tests/igc.cjs
'use strict';
global.SW_FEATURES = {
  igc: true,
  jungfrau: true,
  florida: true,
  rio: true,
  moab: true,
  dolomites: true,
  valle: true,
  pointmtn: true
};
const H = require('./harness.cjs')();
const fails = [];
const ok = (what, good, seen = '') => {
  console.log(`${good ? 'ok  ' : 'FAIL'} ${what}${seen === '' ? '' : `  (${seen})`}`);
  if (!good) fails.push(what);
};
ok('the game loads', !H.errors.length, H.errors[0] || '');

/* ---------- A made-up file ---------- */
const two = n => String(n).padStart(2, '0');
// Degrees back from metres: by trial, as the game only goes the other way
function degrees(map, x, z, near) {
  let [lat, lon] = near;
  for (let i = 0; i < 6; i++) {
    const at = (a, b) => map.to(a, b),
      [x0, z0] = at(lat, lon),
      [xa, za] = at(lat + 1e-4, lon),
      [xo, zo] = at(lat, lon + 1e-4),
      [p, q, r, s] = [xa - x0, xo - x0, za - z0, zo - z0],
      det = p * s - q * r,
      dx = x - x0,
      dz = z - z0;
    lat += ((dx * s - dz * q) / det) * 1e-4;
    lon += ((dz * p - dx * r) / det) * 1e-4;
  }
  return [lat, lon];
}
const angle = (v, wide, pos, neg) => {
  const a = Math.abs(v),
    d = Math.floor(a),
    m = Math.round((a - d) * 60000);
  return String(d).padStart(wide, '0') + String(m).padStart(5, '0') + (v < 0 ? neg : pos);
};
const B = (t, lat, lon, baro, gps, sure = 'A') => {
  const s = Math.round(t) % 86400;
  return `B${two(Math.floor(s / 3600))}${two(Math.floor(s / 60) % 60)}${two(s % 60)}${angle(lat, 2, 'N', 'S')}${angle(lon, 3, 'E', 'W')}${sure}${String(Math.round(baro)).padStart(5, '0')}${String(Math.round(gps)).padStart(5, '0')}`;
};
/* Stands at the launch, flies out, circles to the right for 4 minutes in a wind, flies on, and lands at the landing field. Airspeed V, circles of 24 s. */
const V = 11,
  WIND = [1.5, 3]; // m/s: where the air goes, x and z
function flight({ site, map, near, off = 0, from = 50000, jump = false }) {
  const w = H.run(`(() => { worldKey = '${site}'; E.loadWorld('${site}'); const s = E.world.start, l = E.world.lz;
      const q = Math.hypot(s.dx, s.dz); const m = l.map || l; return { x: s.x, z: s.z, dx: s.dx / q, dz: s.dz / q, y: E.groundAt(s.x, s.z), lx: m.x, lz: m.z, ly: E.groundAt(l.x, l.z) }; })()`),
    rows = [],
    lines = ['AXXXTEST', 'HFDTEDATE:150826,01', 'HFPLTPILOTINCHARGE:NOBODY'];
  let { x, z } = w,
    y = w.y + 1,
    h = Math.atan2(w.dx, -w.dz),
    t = 0;
  const put = (flying, bank = 0) => {
    rows.push({ t, x, y, z, flying, bank, h });
    const lost = jump && !flying && t > 400, // the vario is switched off: another pressure from here on
      [lat, lon] = degrees(map, x, z, near);
    if (jump && t === 200)
      lines.push(B(from + t, lat + 0.02, lon, y + off, y + 30)); // the GPS jumps 2 km for a moment
    else lines.push(B(from + t, lat, lon, y + off + (lost ? 400 : 0), y + 30));
    t++;
  };
  const fly = (rate, climb, secs) => {
    for (let i = 0; i < secs; i++) {
      h += rate;
      x += V * Math.sin(h) + WIND[0];
      z += -V * Math.cos(h) + WIND[1];
      y += climb;
      put(true, Math.atan((V * rate) / 9.81));
    }
  };
  for (let i = 0; i < 60; i++) put(false);
  const edge = y;
  fly(0, -0.5, 60);
  fly((2 * Math.PI) / 24, 1.5, 240);
  // to the field: straight, at the sink that gets there
  while (Math.hypot(w.lx - x, w.lz - z) > 12) {
    const far = Math.hypot(w.lx - x, w.lz - z);
    // (the nose so far into the wind that the way goes to the field)
    const ux = (w.lx - x) / far,
      uz = (w.lz - z) / far,
      side = WIND[0] * -uz + WIND[1] * ux,
      a = Math.atan2(ux, -uz) - Math.asin(side / V),
      turn = Math.atan2(Math.sin(a - h), Math.cos(a - h)),
      along = V * Math.cos(Math.asin(side / V)) + WIND[0] * ux + WIND[1] * uz;
    fly(Math.max(-0.2, Math.min(0.2, turn)), (w.ly + 1 - y) / Math.max(1, far / along), 1);
  }
  y = w.ly + 1;
  for (let i = 0; i < 90; i++) put(false);
  return { text: lines.join('\r\n'), rows, edge, w };
}

/* ---------- Reading ---------- */
const F = H.run('SW.igcFile');
ok('something else is no IGC file', F.read('hello') === null && F.read('') === null);
{
  const f = F.read(
    ['I023638FXA3940SIU', B(86399, 10, 20, 100, 110), B(86400, 10, 20.001, 100, 110), B(86401, 10, 20.002, 0, 0, 'V')].join('\n')
  );
  ok('past midnight the clock goes on', f.fixes.length === 2 && f.fixes[1].t - f.fixes[0].t === 1);
  const fine = F.read(['I023636LAD3737LOD', `${B(1, 10, 20, 100, 110)}57`, B(2, 10, 20, 100, 110) + '00'].join('\n')).fixes[0];
  ok('the extra decimals count', Math.abs(fine.lat - 10 - 0.0005 / 60) < 1e-9 && Math.abs(fine.lon - 20 - 0.0007 / 60) < 1e-9);
  ok('no map: null', F.place(f.fixes) === null);
}

/* ---------- Places: launches whose degrees are known ---------- */
for (const [site, lat, lon, within] of [
  ['lookout', 34.8964, -85.4462, 90],
  ['hensons', 35.349393, -85.331656, 90],
  ['murren', 46.5585, 7.8925, 1500],
  ['paradise', 28.5342, -81.8466, 400],
  ['rio', -22.98794, -43.27904, 100],
  ['moab', 38.4668, -109.6279, 400],
  ['rodella', 46.49615, 11.75606, 700],
  ['penon', 19.06162, -100.09058, 100],
  ['pomsouth', 40.4567, -111.9027, 100]
]) {
  const fixes = [0, 1, 2].map(t => ({ t, lat, lon, gps: 1, baro: 1 })),
    p = F.place(fixes);
  if (!H.run(`!!SW.worlds['${site}']`)) continue;
  const m = p && F.MAPS.find(q => q.name === p.map),
    d = p ? Math.hypot(p.pts[0].x - m.sites[site][0], p.pts[0].z - m.sites[site][1]) : NaN;
  ok(`${site}: found, near its launch`, p && p.site === site && d < within, p ? `${p.site}, ${Math.round(d)} m off` : 'no map');
}
// every site of MAPS stands where the world has it
for (const m of F.MAPS)
  for (const [k, [x, z]] of Object.entries(m.sites)) {
    const s = H.run(`SW.worlds['${k}'] && SW.worlds['${k}'].start`);
    if (s)
      ok(`${k}: MAPS has the launch where the world has it`, Math.hypot(s.x - x, s.z - z) < 30, `${Math.round(s.x)}, ${Math.round(s.z)}`);
  }

/* ---------- A flight ---------- */
const lookout = F.MAPS[0],
  made = flight({ site: 'lookout', map: lookout, near: [34.896, -85.446], off: -45, jump: true });
global.TEXT = made.text;
H.run(`mode = 'trick'; store.set('mode', 'trick'); store.set('world', 'lookout'); applyGlider('falcon')`);
ok('the file opens', H.run('SW.igc.open(TEXT)') === '', '');
ok('in the analysis', H.run(`SW.igc.on() && state === 'analysis' && mode === 'free'`));
H.run('SW.analysis.close(true)');
ok('LIVE VIEW plays it', H.run(`state === 'flying' && SW.igc.T().run && elapsed < 1`));
const P = H.run('SW.igc.T().F'),
  at = (k, t) => F.at(P, k, t),
  first = made.rows.findIndex(r => r.flying),
  last = made.rows.filter(r => r.flying).length;
ok('from take-off to landing', Math.abs(P.secs - last) < 8 && P.down, `${P.secs} s of ${last}`);
const shift = made.rows[first - 1].t, // (the recording's second at which it takes off)
  lag = Math.round(made.rows.length - 90 - P.secs - 1); // and at which the playback begins
let worst = 0,
  high = 0,
  bank = 0;
for (let t = 30; t < P.secs - 95; t += 5) {
  const r = made.rows[lag + t] || made.rows[made.rows.length - 1],
    d = Math.min(
      ...[-3, -2, -1, 0, 1, 2, 3].map(k => Math.hypot(at('x', t) - made.rows[lag + t + k].x, at('z', t) - made.rows[lag + t + k].z))
    );
  worst = Math.max(worst, d);
  high = Math.max(high, Math.abs(at('y', t) - r.y));
}
ok('on the track, also where the GPS jumped', worst < 6, `${worst.toFixed(1)} m off at most`);
ok('at the right height, though the file is 45 m low', high < 8, `${high.toFixed(1)} m off at most`);
for (let t = 120; t < 280; t += 20) bank = Math.max(bank, Math.abs(at('bank', t) - Math.atan((V * 2 * Math.PI) / 24 / 9.81)));
ok('banked as the circle asks', bank < 0.07, `${((bank * 180) / Math.PI).toFixed(1)}° off at most`);
const wind = [at('wx', 180), at('wz', 180)];
ok('the wind comes out of the circles', Math.hypot(wind[0] - WIND[0], wind[1] - WIND[1]) < 0.7, wind.map(v => v.toFixed(1)).join(', '));
ok('and the airspeed', Math.abs(at('v', 180) - V) < 1, at('v', 180).toFixed(1));
ok(
  'never in the ground',
  H.run(
    `(() => { const { F } = SW.igc.T(); for (let t = 0; t < F.secs; t += 0.25) if (SW.igcFile.at(F, 'y', t) < E.groundAt(SW.igcFile.at(F, 'x', t), SW.igcFile.at(F, 'z', t)) + 1) return false; return true; })()`
  )
);

/* ---------- Playing it ---------- */
H.run('SW.igc.again(); for (let i = 0; i < 600; i++) { setPace(1 / 60); flyStep(1 / 60, 0); }');
ok('10 s take 10 s at 1x', Math.abs(H.run('elapsed') - 10) < 0.05, H.run('elapsed').toFixed(2));
ok('prone by then', H.run('!S.upright'));
H.run('SW.setSimSpeed(20); for (let i = 0; i < 60; i++) flyStep(1 / 60, 0); SW.setSimSpeed(1)');
ok('20 s in one at 20x', Math.abs(H.run('elapsed') - 30) < 0.1, H.run('elapsed').toFixed(2));
H.run('launchTap(); for (let i = 0; i < 60; i++) flyStep(1 / 60, 0)');
ok('a tap pauses it', Math.abs(H.run('elapsed') - 30) < 0.1);
H.run('launchTap(); SW.igc.jump(200); flyStep(1 / 60, 0)');
ok('the time line goes anywhere', Math.abs(H.run('S.pos.x') - at('x', 200)) < 1 && H.run(`state === 'flying'`));
ok('the whole flight is in the analysis', H.run('FLOG.pts.length') > P.secs - 3);
H.run(`SW.analysis.openFlight(200, 'X')`);
ok('the analysis opens', H.run(`state === 'analysis'`));
H.run('AN.t = 250; SW.analysis.close(true)');
ok('and LIVE VIEW goes to the moment picked in it', H.run(`state === 'flying'`) && Math.abs(H.run('elapsed') - 250) < 0.1);
{
  // what is drawn of the path: the points passed, and one more that the shader puts on the glider
  const n = H.run(`SW.igcView.path(true); SW.igcView.frame(0.1); SW.igcView.drawn()`),
    passed = H.run('FLOG.pts.filter(p => p.t <= elapsed).length');
  ok('the path ends at the glider', n === passed, `${n} of ${passed}`);
  H.run('SW.igcView.top(true); for (let i = 0; i < 30; i++) { camera.position.copy(S.pos); SW.igcView.frame(0.1); }');
  ok(
    'the top view is straight above',
    H.run('Math.hypot(camera.position.x - glider.position.x, camera.position.z - glider.position.z)') < 1
  );
  const up = H.run('(() => { const v = new V3(0, 0, -1).applyQuaternion(camera.quaternion); return v.y; })()');
  ok('and looks down', up < -0.999, up.toFixed(3));
  H.run('toggleCam()');
  ok('the camera button leads back down', !H.run('SW.igcView.isTop()'));
  H.run('SW.igcView.path(false)');
}
const bests = () => H.run(`JSON.stringify([store.get(bestKey()), store.get('flights')])`),
  before = bests();
H.run(`SW.igc.jump(1e9); for (let i = 0; i < 120 && state === 'flying'; i++) flyStep(1 / 60, 0)`);
ok('it lands', H.run(`state === 'landed'`) && H.run('S.pos.y - E.groundAt(S.pos.x, S.pos.z)') < 3, H.run('state'));
const lz = H.run('Math.hypot(S.pos.x - E.world.lz.x, S.pos.z - E.world.lz.z)');
ok('beside the spot, as in the file (which has the true place)', lz < 15, `${Math.round(lz)} m from it`);
H.run(`showResult('end')`);
ok('nothing of it is counted', bests() === before);
H.run('toMenu()');
ok(
  'back to what the player had picked',
  H.run(`!SW.igc.on() && state === 'menu' && mode === 'trick' && store.get('mode') === 'trick'`),
  H.run('mode')
);

/* ---------- Half a file: no landing, no pressure, a fix every 5 s ---------- */
const half = made.text
  .split('\r\n')
  .filter((l, i) => l[0] !== 'B' || (i % 5 === 0 && i < 200))
  .map(l => (l[0] === 'B' ? `${l.slice(0, 25)}00000${l.slice(30)}` : l));
global.TEXT = half.join('\n');
ok('a file that ends in the air opens', H.run('SW.igc.open(TEXT)') === '' && H.run('SW.igc.on() && !SW.igc.T().F.down'));
H.run('SW.analysis.close(true)');
H.run(`SW.igc.jump(1e9); for (let i = 0; i < 60 && state === 'flying'; i++) flyStep(1 / 60, 0)`);
ok('and ends there', H.run(`state === 'ended'`), H.run('state'));
H.run('openAnalysis(); SW.analysis.close()');
ok('CLOSE in the analysis leaves the flight', H.run(`!SW.igc.on() && state === 'menu'`), H.run('state'));

console.log(fails.length ? `\n${fails.length} FAILED` : '\nALL OK');
process.exit(fails.length ? 1 : 0);
