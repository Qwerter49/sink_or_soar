/* Flights that start in the air: in the very first picture the pilot is already in the pose of that start (src/render/glider-model.js poseAtOnce). Prone:
   in the harness, both hands on the bar, the legs away. On the training hills: upright. Each start is tried from a pilot who stands on the launch, and from
   one who has just landed.
   Run: node tests/air-starts.cjs [rootDir]
   Uses: harness.cjs. To add a kind of start: a line in STARTS. */
'use strict';
const H = require('./harness.cjs')(process.argv[2]);
let failed = 0;
const check = (name, ok, got) => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' (' + JSON.stringify(got) + ')'}`);
};

H.run(`window.SW_FEATURES = { aerotow: true }; store.set('mode', 'free'); mode = 'free'; store.set('windLevel', '0'); applyGlider('falcon'); stillMenu.rest = () => false;
  var clock = 1000, picture = () => { frame((clock += 1000 / 60)); result.hidden = true; };
  var pose = () => ({ state, up: PILOT.up, hands: [...PILOT.hands], legs: PILOT.legsOut, lean: PILOT.lean });
  // The pose in the first picture, and the most it changes in the half second after it
  var first = go => { go(); picture(); const at = pose(); let moved = 0;
    for (let i = 0; i < 30; i++) { picture(); moved = Math.max(moved, Math.abs(PILOT.lean - at.lean), Math.abs(PILOT.up - at.up)); }
    return { ...at, moved }; };
  var before = { launch: () => { resetRun(); state = 'ready'; }, landing: () => { resetRun(); skipToFinal(); S.upright = true; state = 'landed'; landed = true; } };`);

const STARTS = {
  'an air start 1000 ft over launch': "startAirborne('l1000')",
  'an air start under cloud base': "startAirborne('l7500')",
  'an air start over the landing field': "startAirborne('lz')",
  'an air start, let go of the tug at once': "startAirborne('l2000'); towRelease()",
  'a flight set to start on tow': "store.set('launchKind', 'tow'); beginCountdown(); store.set('launchKind', 'foot')",
  'the final before a landing': 'skipToFinal()',
  'a place in the air (test list, sights)': 'freshRun(); placeFlying(new V3(0, 0, -1), S.pos.x, S.pos.y + 300, S.pos.z - 400)',
  'on the cart of an aerotow': "store.set('launchKind', 'field'); beginCountdown(); store.set('launchKind', 'foot')",
  'the flight of the dream':
    'freshRun(); SW.dream.start({ x: S.pos.x, y: S.pos.y + 300, z: S.pos.z - 400, q: new THREE.Quaternion(), v: 14 }, () => {})'
};
for (const [name, go] of Object.entries(STARTS))
  for (const was of ['launch', 'landing']) {
    const p = H.run(`before.${was}(); for (let i = 0; i < 30; i++) picture(); first(() => { ${go}; })`);
    check(
      `${name}, after a ${was}: prone in the first picture, and it stays so`,
      p.state === 'flying' && p.up === 0 && p.hands.every(h => h === 0) && p.legs < 0.01 && p.moved < 0.35,
      p
    );
  }
// where nobody flies prone
const hill = H.run(
  'E.world.uprightOnly = true; before.landing(); picture(); var onHill = first(skipToFinal); E.world.uprightOnly = false; onHill'
);
check('a start in the air at the training hills: upright in the first picture', hill.up === 1 && hill.hands.every(h => h === 1), hill);
console.log(failed ? `${failed} FAILED` : 'air starts OK');
process.exit(failed ? 1 : 0);
