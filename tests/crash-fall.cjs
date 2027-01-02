/* A glider that hits something up in the air falls to the ground and comes to rest (src/render/crash-fall.js). Only what is drawn moves: S.pos and what
   broke stay as the hit left them. On level ground the short slide is as before. About 10 s.
   Run: node tests/crash-fall.cjs [rootDir]
   Uses: harness.cjs, playtest/crash-places.js. */
'use strict';
const fs = require('fs'),
  path = require('path'),
  H = require('./harness.cjs')(process.argv[2]);
let bad = 0;
const check = (what, ok) => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'BAD '} ${what}`);
};
H.run(fs.readFileSync(path.join(__dirname, 'playtest', 'crash-places.js'), 'utf8'));
H.run(`store.set('mode', 'free'); mode = 'free'; worldKey = 'lookout'; readInput = () => {}; store.set('windLevel', '1'); applyGlider('falcon');
  var draw = dt => { glider.position.copy(S.pos); glider.quaternion.copy(S.q); SW.launchFall.draw(glider, dt); body.position.set(0, -1.55, 0); body.rotation.set(0, 0, 0); CRASH.step(dt); updatePilot(0); CRASH.post(); };
  // From the moment of the crash until it lies still: what was seen
  var watch = () => { const from = glider.position.clone(), at = S.pos.clone(), r = { state, cause: crashCause, tier: S.crashTier, t: 0, under: 0, jump: 0, arm: 0, off: 0, hidden: 0 }, was = new THREE.Vector3();
    draw(1 / 60); from.copy(glider.position); was.copy(from);
    for (; r.t < 90 && (r.t < 1 || CRASH.falling); r.t += 1 / 60) { draw(1 / 60); r.jump = Math.max(r.jump, was.distanceTo(glider.position)); was.copy(glider.position);
      for (const a of arms) { const { shoulder, hand, elbow } = a.arm.userData.at; r.arm = Math.max(r.arm, CRASH.loose < 1 ? 0 : shoulder.distanceTo(elbow) + elbow.distanceTo(hand));
        r.off = Math.max(r.off, shoulder.distanceTo(shoulderJoint(CRASH.pilotBody(), a.sd, new V3()))); if (!a.arm.visible || !a.fore.visible || !a.hand.visible) r.hidden++; }
      r.under = Math.max(r.under, E.groundAt(was.x, was.z) - was.y); }
    draw(1 / 60); r.still = was.distanceTo(glider.position) < 1e-6; r.fell = CRASH.fell; r.down = from.y - was.y; r.over = was.y - E.groundAt(was.x, was.z); r.kept = at.equals(S.pos);
    r.box = E.boxClear(was); r.bits = CRASH.bits; r.pilotUnder = Math.max(0, ...[-0.75, 0, 0.9].map(z => { const b = CRASH.pilotBody(), p = new V3(0, 0, z).applyQuaternion(b.quaternion).add(b.position).applyQuaternion(glider.quaternion).add(glider.position); return E.groundAt(p.x, p.z) - p.y; })); r.numbers = Number.isFinite(was.x + was.y + was.z + glider.quaternion.w); return r; };
  var hit = (what, v) => { resetRun(); if (!crashPlaces.fly(what, v)) return null; for (let t = 0; t < 8 && state === 'flying'; t += 1 / 60) { input.pitch = input.roll = 0; flyStep(1 / 60, 0); draw(1 / 60); } return watch(); };`);
const whole = r => !r.hidden && r.arm < 0.75 && r.off < 0.2, // the arms: always drawn, as long as they are, at the shoulders
  fine = r => whole(r) && r.pilotUnder < 0.5 && r.state === 'crashed' && r.still && r.kept && r.numbers && r.jump < 1.5 && r.under < 2.5,
  say = r => `${r.cause}, tier ${r.tier}: ${r.down.toFixed(0)} m down in ${r.fell.toFixed(1)} s, ${r.over.toFixed(1)} m over the ground, at most ${r.jump.toFixed(2)} m in a picture, ${r.under.toFixed(1)} m under ground; arms ${r.arm.toFixed(2)} m long, ${r.off.toFixed(2)} m off the shoulder, hidden ${r.hidden}; ${r.bits} pieces off`; // prettier-ignore
for (const [what, v] of [
  ['cliff', 14],
  ['wing', 14],
  ['hard', 45]
]) {
  const r = H.run(`hit('${what}', ${v})`);
  check(`${what}: ${say(r)}`, fine(r) && r.down > 20 && r.over < 4 && r.fell < 15);
}
const tree = H.run(`hit('tree', 14)`);
check(`tree: ${say(tree)}`, fine(tree) && tree.fell > 0.5 && tree.fell < 15);
H.run('resetRun()');
check(
  'a new flight has a whole glider again',
  H.run('!CRASH.wreck && !CRASH.falling && !CRASH.fell && !CRASH.bits && !CRASH.loose && FRAME.king.visible && body.parent === glider')
);

// Into a house, and down a wall of 600 m, both put there for the test
const made = (ground, box, v = 14) =>
  H.run(`(() => { const keep = [E.groundAt, E.treeClear, E.boxClear]; E.groundAt = ${ground}; E.treeClear = () => 99; E.boxClear = ${box};
    try { resetRun(); state = 'flying'; S.airT = 30; S.pos.set(0, 606, 0); S.v = ${v}; setAttitude(0, 0, 0); S.vel.set(0, -1, -${v}); S.vdir.set(0, 0, -1); S.hitProbe = 0;
      crashCause = '${box === '() => 99' && v < 20 ? 'ground' : 'building'}'; glider.position.copy(S.pos); crash(); const r = watch(); r.pilot = body.parent === glider ? null : body.position.y - E.groundAt(body.position.x, body.position.z); return r; } finally { [E.groundAt, E.treeClear, E.boxClear] = keep; } })()`);
const house = made(
  '() => 600',
  'p => Math.hypot(Math.max(0, Math.abs(p.x) - 6), Math.max(0, p.y - 609), Math.max(0, Math.abs(p.z + 8) - 6))'
);
check(`house: ${say(house)}, ${house.box.toFixed(1)} m from it`, fine(house) && house.down > 3 && house.box > 0);
const wall = made('(x, z) => (z < -2 ? 700 : 0)', '() => 99');
check(`a wall of 600 m: ${say(wall)}`, wall.still && wall.numbers && wall.down > 595 && wall.over < 4 && wall.fell > 20);

const thrown = made('(x, z) => (z < -2 ? 700 : 570)', '() => 99', 26);
check(`totaled: ${say(thrown)}; the pilot, thrown clear, lies ${(thrown.pilot ?? 99).toFixed(1)} m over the ground`, thrown.tier === 3 && thrown.down > 25 && thrown.over < 4 && whole(thrown) && thrown.bits >= 4 && thrown.pilot !== null && Math.abs(thrown.pilot) < 1.5); // prettier-ignore

// On level ground nothing falls: the short slide
const level = made('() => 604', '() => 99');
check(`level ground: ${say(level)}`, whole(level) && level.bits === 0 && level.fell === 0 && level.still && Math.abs(level.down) < 2);

// A launch that is lost and turns back into the hill: its own animation first, then down the hill
H.run(`resetRun(); resetPilot(); state = 'ready'; for (let i = 0; i < 6; i++) flyStep(1 / 60, 0); SW.launchTrouble.rehearse('W3', 1, 0.7, -1);
  for (let t = 0; t < 12 && state !== 'crashed'; t += 1 / 60) { flyStep(1 / 60, 0); draw(1 / 60); }`);
const launch = H.run('watch()');
check(`a blown launch: ${say(launch)}`, fine(launch) && launch.fell > 0);
if (H.errors.length) {
  bad++;
  console.log('Scripts that failed:\n' + H.errors.join('\n'));
}
console.log(bad ? `${bad} FAILED` : 'crash-fall: all ok');
process.exit(bad ? 1 : 0);
