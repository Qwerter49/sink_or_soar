/* The wings with an undersail, the Sport 3 and the Litespeed RX (src/render/wing-shape.js): span and area as their makers give them, a closed and smooth
   shape, what hangs on them, and how the sails move: the better the glider, the flatter its cloth and the calmer its back edge, none of it trembling on
   those two, and flatter still with the VG pulled. That how the gliders fly is not touched: tests/controls.cjs.
   Run: npm run wing-shape. What it can't show: how it looks (tests/playtest). */
'use strict';
const H = require('./harness.cjs')();
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
function check(what, ok, got) {
  if (!ok) bad++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok || got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
}
H.run(`store.set('mode', 'free'); mode = 'free'; store.set('windLevel', '0');`);

for (const key of ['sport', 'gecko', 'rx', 't3']) {
  // The outline on the rig as it is scaled, against the glider's own numbers in config/gliders.js
  const size =
    H.run(`(() => { applyGlider('${key}'); resetRun(); const W = SW.wing.of('${key}'), G = GLIDERS['${key}'], N = 400; let area = 0;
    for (let i = 0; i < N; i++) { const s = (i + 0.5) / N; area += (2 * SW.wing.HALF * rig.scale.x / N) * (W.back(s) - W.front(s)) * rig.scale.z; }
    return { area, want: G.area, span: 2 * SW.wing.HALF * rig.scale.x, wide: G.spanM, tip: Math.abs(W.back(1) - W.front(1)) }; })()`);
  check(`${key}: the area is the maker's, within 2.5%`, Math.abs(size.area / size.want - 1) < 0.025, size);
  check(`${key}: so is the span, and the tip closes`, Math.abs(size.span - size.wide) < 0.01 && size.tip < 0.01, size);

  const shape =
    H.run(`(() => { const W = SW.wing.of('${key}'), a = new THREE.Vector3(), b = new THREE.Vector3(); let fine = true, cross = 0, thick = 0, even = 0;
    for (const tight of [0, 1]) for (let i = -60; i <= 60; i++) for (let j = 0; j <= 30; j++) { const u = i / 60, c = (j / 30) * W.low(Math.abs(u));
      SW.wing.skin(W, 1, u, c, tight, a); SW.wing.skin(W, -1, u, c, tight, b); fine = fine && isFinite(a.x + a.y + a.z + b.y + b.z);
      if (Math.abs(u) < 0.98) { cross = Math.min(cross, a.y - b.y); thick = Math.max(thick, a.y - b.y); }
      SW.wing.skin(W, 1, -u, c, tight, b); even = Math.max(even, Math.abs(a.y - b.y), Math.abs(a.z - b.z)); }
    return { fine, cross, thick, even }; })()`);
  check(`${key}: every point has a place, the same on both sides`, shape.fine && shape.even < 1e-9, shape);
  check(`${key}: the undersail never comes out on top`, shape.cross > -0.004, shape.cross);
  check(`${key}: and the wing is 15 to 45 cm thick`, shape.thick > 0.15 && shape.thick < 0.45, shape.thick);

  const hangs = H.run(`(() => { const W = SW.wing.of('${key}'), p = new THREE.Vector3(), q = new THREE.Vector3(), out = {};
    SW.wing.wireEnd('${key}', 1, -1, p); SW.wing.skin(W, -1, W.cross, 0.1, 0, q); out.wire = p.distanceTo(q); out.tail = SW.wing.keelEnd('${key}') - W.back(0);
    const e = SW.wing.edges('${key}'), n = SW.wing.EDGES - 1; out.edge = Math.max(...[0, 4, 9, n].map(i => Math.abs(e[i * 2] - W.front(i / n)) + Math.abs(e[i * 2 + 1] - W.back(i / n)))); return out; })()`);
  check(`${key}: the side wires end on the wing, the keel behind it`, hangs.wire < 1e-6 && hangs.tail > 0.5 && hangs.edge < 1e-5, hangs);
}

/* How much each sail moves: `cloth` is how far it stands up between two battens (m), `edge` how far its back edge moves in a second of flight at 60 km/h,
   and in a stall. On the model as Phone, Low and High draw it. */
const moves = key =>
  H.run(`(() => { applyGlider('${key}'); resetRun(); const W = SW.wing.of('${key}'), was = vgS.v, out = { edge: 0, stall: 0 }; vgS.v = 0;
    const cloth = SW.wing.CLOTH['${key}'].puff; out.loose = Array.isArray(cloth) ? cloth[0] : cloth; out.full = Array.isArray(cloth) ? cloth[1] : cloth;
    const P = sailGeo.attributes.position.array;
    for (const stalled of [false, true]) { let lo = Float32Array.from(P), hi = Float32Array.from(P); S.stalled = stalled; S.v = 16.7; moveSail(0); lo.set(P); hi.set(P);
      for (let k = 1; k < 60; k++) { moveSail(k / 60); for (let i = 0; i < P.length; i++) { lo[i] = Math.min(lo[i], P[i]); hi[i] = Math.max(hi[i], P[i]); } }
      let most = 0; for (let i = 0; i < P.length; i++) most = Math.max(most, hi[i] - lo[i]); out[stalled ? 'stall' : 'edge'] = most; }
    S.stalled = false; const loose = Float32Array.from(P); let twist = 0;
    if (W) { vgS.v = 1; moveSail(1); for (let i = 1; i < P.length; i += 3) twist = Math.max(twist, loose[i] - P[i]); }
    out.pulled = twist; vgS.v = was; moveSail(2); return out; })()`);
const [falcon, sport, rx] = ['falcon', 'sport', 'rx'].map(moves);
check('the better the glider, the flatter its cloth', falcon.loose > sport.loose && sport.loose > rx.loose, [
  falcon.loose,
  sport.loose,
  rx.loose
]);
check("the Falcon's back edge trembles, more in a stall", falcon.edge > 0.01 && falcon.stall > falcon.edge, falcon);
check(
  'the Alpha is softer still',
  H.run(`SW.wing.CLOTH.alpha.puff > SW.wing.CLOTH.falcon.puff && SW.wing.flutter('alpha') > SW.wing.flutter('falcon')`)
);
for (const [name, m] of [
  ['Sport 3', sport],
  ['RX', rx]
]) {
  check(`the ${name}'s never does, not even in a stall`, m.edge === 0 && m.stall === 0, m);
  check(`the ${name}'s VG pulls its sail flatter and takes twist out of it`, m.full < m.loose / 3 && m.pulled > 0.03, m);
}

// The other pilots' gliders have the shape of what they fly
const topless = key => key === 'rx' || key === 't3';
H.run(`applyGlider('falcon'); resetRun(); SW.rivals.styleModels();`);
for (const key of ['falcon', 'sport', 'gecko', 'rx', 't3']) {
  const copy = H.run(`(() => { const m = SW.rivals.list[0].mesh; styleCopy(m, '${key}'); const at = n => m.getObjectByName(n);
    return { sail: at('sail').geometry === plainSail('${key}'), frame: at('airframe').geometry === SW.airframe.plain('${key}'), king: at('kingpost').visible }; })()`);
  check(
    `another pilot on a ${key}: its sail, its frame, ${topless(key) ? 'no' : 'a'} kingpost`,
    copy.sail && copy.frame && copy.king === !topless(key),
    copy
  );
}
console.log(bad ? `${bad} FAILED` : 'wing-shape OK');
process.exit(bad ? 1 : 0);
