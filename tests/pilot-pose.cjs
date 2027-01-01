/* The pilot on launch and landing (src/render/pilot-pose.js, glider-model.js), flown on every glider through the game's own frame():
     waiting   legs straight, the torso near upright, the soles on the ground
     the run   a hard lean, long steps, and a foot that is down stays where it came down
     off       the strap goes tight and the pilot hangs lower in the control frame than standing
     prone     the feet go into the harness before a hand leaves the uprights, then one hand after the other goes to the bar
     final     the change from prone takes its time: the legs first, then one hand after the other, and it ends leaning forward
     crossed   upright for 2 s the ankles cross; 10 ft over the ground they come apart; low and fast the knees come up
     landing   the hands stay on the uprights and hardly slide along them, the feet are on the ground from the touchdown on, the pilot ends standing
   and always: no part of the pose jumps from one frame to the next, the bones of the arms keep their length, and in the helmet cam the eyes are the drawn
   pilot's own.
   Run: node tests/pilot-pose.cjs      (-v prints what was measured) */
'use strict';
const H = require('./harness.cjs')(undefined, 5);
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
const seen = [];
// what has to lie between lo and hi
const check = (glider, what, v, lo, hi) => {
  seen.push(`${glider.padEnd(7)}${what.padEnd(58)}${v.toFixed(2)}   (${lo} to ${hi})`);
  if (v >= lo && v <= hi) return;
  bad++;
  console.error(`${glider}, ${what}: ${v.toFixed(3)}, should be ${lo} to ${hi}`);
};

H.run(`store.set('mode', 'free'); store.set('windLevel', '0'); mode = 'free'; camMode = 'helmet'; stillMenu.rest = () => false;
  var clock = 1000, last_ = null, PILOT_BODY = body;
  // One frame of the game, 1/60 s, with these keys held.
  var tick = (...held) => {
    for (const k of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) keys[k] = held.includes(k);
    frame((clock += 1000 / 60));
    result.hidden = true;
  };
  // Everything there is to know about the pilot right now. m and degrees; feet: in the world, null while in the air.
  var see = () => {
    const P = PILOT,
      body = SW.pilotPose.BODY,
      deg = v => v / DEG,
      ground = E.groundAt(glider.position.x, glider.position.z);
    glider.updateMatrixWorld(true);
    const soles = LEGS.l.map(l => {
      const at = l.so.getWorldPosition(new V3());
      // over: of the middle of the sole (the shoe is 0.08 m high); lowest: of the shoe's lowest corner, the toes when the heel is up
      const g = l.so.geometry,
        lowest = v => l.so.localToWorld(v).y - drawnGround(v.x, v.z);
      if (!g.boundingBox) g.computeBoundingBox();
      const { min, max } = g.boundingBox;
      return { x: at.x, z: at.z, over: at.y - 0.04 - drawnGround(at.x, at.z), lowest: Math.min(...[min.z, max.z].map(z => lowest(new V3(0, min.y, z)))) };
    });
    const arm = arms.map(a => {
      const { shoulder, elbow, hand } = a.arm.userData.at;
      return Math.max(shoulder.distanceTo(elbow) / body.upper, elbow.distanceTo(hand) / (body.fore + body.palm));
    });
    /* The elbows, as a person's go. Seen from the torso: how far the upper arm points behind the back (deg), and how far the elbow is from the middle of
       the body (m). Level with the horizon, while the hand is not over the head: how far the elbow is under the shoulder and behind the hand (m). */
    const level = new THREE.Quaternion().setFromAxisAngle(new V3(1, 0, 0), pitchOf(glider)),
      torso = PILOT_BODY.quaternion.clone().conjugate(),
      elbows = arms.map(a => {
        const { shoulder, elbow, hand } = a.arm.userData.at,
          up = elbow.clone().sub(shoulder).normalize(),
          reach = hand.clone().sub(shoulder).applyQuaternion(torso);
        return {
          back: deg(Math.asin(up.clone().applyQuaternion(torso).y)),
          side: a.sd * figurePlace(new V3()).applyQuaternion(PILOT_BODY.quaternion).add(PILOT_BODY.position).sub(elbow).negate().applyQuaternion(torso).x,
          over: -reach.z / reach.length(),
          under: shoulder.clone().sub(elbow).applyQuaternion(level).y,
          behind: elbow.clone().sub(hand).applyQuaternion(level).z
        };
      });
    return {
      elbows,
      grip: P.grip,
      bent: arms.map(a => a.arm.userData.at.elbow.clone()),
      state, lean: deg(P.lean), knees: P.legs.map(l => deg(l.kap)), slack: P.slack, low: -P.y - P.lower, hands: [...P.hands], out: P.legsOut, lower: P.lower,
      footing: P.footing, up: P.up, agl: S.agl, speed: OWN.speed, soles, arm: Math.max(...arm),
      eye: camera.position.distanceTo(glider.localToWorld(ownEye(new V3(), glider.quaternion.clone().conjugate().multiply(camera.quaternion))))
    };
  };`);

// The rest of the world is built for a few ms of real time a frame (engine-world.js fillMore), which draws random numbers at other moments in every run:
// the air then differed, and now and then the rx drifted into the houses on final. With the clock still it is all built at once.
H.run('performance.now = () => 0');
for (const glider of ['falcon', 'sport', 'rx']) {
  H.run(`applyGlider('${glider}'); resetRun(); state = 'ready'; for (let i = 0; i < 90; i++) tick();`);
  const all = [];
  const tick = (...held) => {
    H.run(`tick(${held.map(k => `'${k}'`).join()})`);
    all.push(H.run('see()'));
    return all[all.length - 1];
  };
  const most = (list, f) => Math.max(...list.map(f)),
    least = (list, f) => Math.min(...list.map(f));

  // waiting
  const wait = tick();
  check(glider, 'waiting: the knees, deg', Math.max(...wait.knees), 0, 10);
  check(glider, 'waiting: the lean, deg', wait.lean, 3, 14);
  check(
    glider,
    'waiting: a sole over the ground, m',
    least(wait.soles, s => Math.abs(s.over)),
    0,
    0.04
  );

  // the run, with the keys as a player holds it straight
  H.run('startLaunch()');
  const run = [];
  for (let i = 0; i < 300 && H.run("state === 'launch'"); i++)
    run.push(tick(...H.run("[S.lA > -3 ? 'ArrowDown' : '', S.lB > 3 ? 'ArrowLeft' : S.lB < -3 ? 'ArrowRight' : '']")));
  check(glider, 'the run: ends in the air (1)', H.run("state === 'flying'") ? 1 : 0, 1, 1);
  check(
    glider,
    'the run: the hardest lean, deg',
    most(run, p => p.lean),
    45,
    60
  );
  // a foot on the ground in two frames running (the drawn ground lies up to 3 cm off the one it is posed on): how far it slid between them
  let slid = 0,
    sunk = 0;
  for (let i = 12; i < run.length; i++)
    run[i].soles.forEach((s, k) => {
      const was = run[i - 1].soles[k];
      sunk = Math.max(sunk, -s.over);
      if (Math.abs(s.over) < 0.03 && Math.abs(was.over) < 0.03) slid = Math.max(slid, Math.hypot(s.x - was.x, s.z - was.z));
    });
  check(glider, 'the run: a foot that is down slides in a frame, m', slid, 0, 0.035);
  check(glider, 'the run: a sole under the ground, m', sunk, 0, 0.06);

  // off the ramp
  const off = [];
  for (let i = 0; i < 100; i++) off.push(tick());
  const hang = off[99];
  check(glider, 'hanging: the strap, m of slack', hang.slack, 0, 0.02);
  check(glider, 'hanging: the shoulders lower in the frame than standing, m', hang.low - wait.low, 0.1, 0.4);
  // How high in the control frame, as in two photos of real launches (docs/PILOT-POSE.md): the shoulders under the keel's hang point
  const swinging = off[29];
  check(glider, 'waiting: the shoulders under the hang point, m', wait.low, 0.7, 0.9);
  check(
    glider,
    'the run: the shoulders under the hang point, m',
    most(run.slice(0, 40), p => p.low), // (after that the wing lifts off them)
    0.8,
    1.1
  );
  check(glider, 'just off the ramp: the shoulders under the hang point, m', swinging.low, 0.95, 1.25);
  check(glider, 'hanging: the lean, deg', hang.lean, 12, 32);

  // prone, then final
  H.run('S.upright = false');
  const going = [];
  for (let i = 0; i < 240; i++) going.push(tick());
  const feetIn = going.findIndex(p => p.out < 0.05);
  check(
    glider,
    'going prone: hands off the uprights with the feet still out',
    going.slice(0, feetIn).filter(p => Math.min(...p.hands) < 0.95).length,
    0,
    0
  );
  check(
    glider,
    'going prone: frames with both hands on the move',
    going.filter(p => p.hands.every(h => h > 0.01 && h < 0.99)).length,
    0,
    0
  );
  check(glider, 'going prone: takes, s', going.findIndex(p => p.up < 0.01 && Math.max(...p.hands) < 0.01) / 60, 1.5, 2.1);
  check(glider, 'prone: the legs away (1)', H.run('PILOT.legsOut < 0.01 && PILOT.up === 0') ? 1 : 0, 1, 1);
  H.run("skipToFinal(); S.upright = false; S.pose = 1; tick(); for (let i = 0; i < 4000 && state === 'flying' && S.agl > 14; i++) tick()");
  H.run('S.upright = true');
  const final = [];
  while (H.run("state === 'flying'") && final.length < 1500) final.push(tick(...(H.run('S.agl') < 2.6 ? ['ArrowUp'] : [])));
  const change = final.findIndex(p => p.up > 0.99 && Math.min(...p.hands) === 1);
  check(glider, 'final: the change to upright, s', change / 60, 1.9, 2.6);
  check(
    glider,
    'final: hands off the bar with the legs still in',
    final.filter(p => p.out < 0.95 && Math.max(...p.hands) > 0.05).length,
    0,
    0
  );
  check(glider, 'final: frames with both hands on the move', final.filter(p => p.hands.every(h => h > 0.01 && h < 0.99)).length, 0, 0);
  check(glider, 'final: frames with only one hand off the bar', final.filter(p => p.hands[0] > 0.9 && p.hands[1] < 0.1).length, 3, 99);
  check(glider, 'final: the lean once upright, deg', final[change + 20].lean, 20, 35);
  check(glider, 'landing: on the feet (1)', H.run("state === 'landed'") ? 1 : 0, 1, 1);
  const down = [];
  for (let i = 0; i < 240; i++) down.push(tick());
  check(glider, 'landed: the knees at the end, deg', Math.max(...down[239].knees), 0, 25); // (one foot a little ahead of the other)
  // From the start of the flare to the end: the hands go up a little, hold on, and come down once. The feet carry: one of them is always on the ground.
  const flared = [...final.filter(p => p.agl < 2.6), ...down],
    along = 1.85; // m: an upright
  check(
    glider,
    'flare and landing: a hand slides, m in all',
    flared.slice(1).reduce((a, p, i) => a + Math.abs(p.grip - flared[i].grip), 0) * along,
    0,
    0.7
  );
  check(
    glider,
    'flare and landing: a hand moves in a frame, m',
    most(flared.slice(1), p => Math.abs(p.grip - flared[flared.indexOf(p) - 1].grip)) * along,
    0,
    0.02
  );
  check(
    glider,
    'landed: the lower shoe over the ground, m',
    most(down.slice(4), p => Math.min(...p.soles.map(s => s.lowest))),
    -0.05,
    0.04
  );
  check(
    glider,
    'landed: a sole over the ground at the end, m',
    least(down[239].soles, s => Math.abs(s.over)),
    0,
    0.04
  );
  check(
    glider,
    'landing: how much lower the glider is drawn, m',
    most([...final, ...down], p => p.lower),
    0,
    1.1
  );

  // always
  const upright = all.filter(p => p.up === 1);
  check(
    glider,
    'upright: an arm bone against its true length',
    most(upright, p => p.arm),
    0.98,
    1.1
  );
  const elbows = upright.flatMap(p => p.elbows),
    beside = elbows.filter(e => e.over < 0.25); // (the hand no more than a little higher than the shoulder)
  check(
    glider,
    'upright: an upper arm behind the back, deg',
    most(elbows, e => e.back),
    0,
    50
  );
  check(
    glider,
    'upright: an elbow from the middle of the body, m',
    least(elbows, e => e.side),
    0.19, // (a perfect flare's pose comes to 0.195)
    0.6
  );
  check(
    glider,
    'upright: an elbow under its shoulder, m',
    least(beside, e => e.under),
    0.02,
    0.3
  );
  check(
    glider,
    'upright: an elbow behind its hand, m',
    least(beside, e => e.behind),
    0.05,
    0.4
  );
  check(
    glider,
    "upright: the helmet cam away from the pilot's eyes, m",
    most(upright, p => p.eye),
    0,
    0.06
  );
  let jump = 0,
    drop = 0;
  for (const part of [run, off, going, final, down])
    for (let i = 1; i < part.length; i++) {
      jump = Math.max(jump, Math.abs(part[i].lean - part[i - 1].lean));
      drop = Math.max(drop, Math.abs(part[i].low - part[i - 1].low));
    }
  check(glider, 'always: the torso turns in a frame, deg', jump, 0, 7);
  check(glider, 'always: the shoulders move in the frame in one picture, m', drop, 0, 0.16);
}
// Coming upright with the bar pulled in, as on a fast final: no elbow flips over
{
  H.run(
    `applyGlider('falcon'); resetRun(); skipToFinal(); S.upright = false; S.pose = 1; for (let i = 0; i < 90; i++) tick('ArrowDown'); S.upright = true;`
  );
  let far = 0,
    was = null;
  for (let i = 0; i < 100 && H.run("state === 'flying'"); i++) {
    H.run("tick('ArrowDown')");
    const now = H.run('see().bent');
    if (was) now.forEach((e, k) => (far = Math.max(far, e.distanceTo(was[k]))));
    was = now;
  }
  check('falcon', 'upright with the bar pulled in: an elbow moves in a frame, m', far, 0.001, 0.07);
}
// The legs of a pilot who hangs upright, level, at a height and a speed of our own (the pose alone, without a flight)
{
  const legs = H.run(`(() => {
    const pose = SW.pilotPose, P = pose.fresh(), DEG_ = 180 / Math.PI, out = {};
    let high = 30, speed = 9, flying = true;
    // the soles of straight legs hang about 3 m under the glider's middle
    const go = (s, sink = 0) => { for (let t = 0; t < s; t += 1 / 60) { high -= sink / 60;
      pose.step(P, { up: 1, pitch: 0, sx: 1, sz: 1, ground: () => -high, speed, air: speed, push: 0, final: 1, rests: false, flying, runLean: 0.4, thrown: 0,
        prone: { f: 0.975, y: -1.505, turn: 0 } }, 1 / 60); } };
    const knees = () => P.legs.reduce((a, l) => a + l.kap, 0) / 2 * DEG_,
      gap = () => { const x = l => 0.43 * Math.sin(l.phi) + 0.43 * Math.sin(l.phi - l.kap); return x(P.legs[0]) - x(P.legs[1]); };
    go(1.9); out.early = P.cross;
    go(1.5); out.later = P.cross; out.side = pose.ankleSide(P, 0.105); out.gap = gap(); out.free = knees();
    const hang = high; while (P.cross === 1 && high > 0) go(1 / 60, 1.2); out.apart = high;
    go(0.7); out.open = P.cross;
    while (P.tuck < 0.5 && high > 1) go(1 / 60, 1.2); go(0.8); out.low = knees(); out.tuck = P.tuck;
    speed = 3; go(1); out.slow = P.tuck;
    high = 30; speed = 9; go(4); out.again = P.cross; P.set = false; go(1 / 60); out.reset = P.cross;
    return out;
  })()`);
  check('pilot', 'crossed: after 1.9 s upright (0 not yet)', legs.early, 0, 0);
  check('pilot', 'crossed: after 3.4 s upright (1)', legs.later, 1, 1);
  check('pilot', 'crossed: an ankle over the middle, m', -legs.side, 0.04, 0.08);
  check('pilot', 'crossed: one ankle ahead of the other, m', legs.gap, 0.09, 0.18);
  check('pilot', 'crossed: the glider over the ground as they come apart, m', legs.apart, 5.2, 6.4);
  check('pilot', 'crossed: 0.7 s later (0 apart)', legs.open, 0, 0);
  check('pilot', 'crossed: high up again (1)', legs.again, 1, 1);
  check('pilot', 'crossed: put somewhere else, as on RESTART (0 at once)', legs.reset, 0, 0);
  check('pilot', 'low and fast: the knees bend more than high up, deg', legs.low - legs.free, 15, 60);
  check('pilot', 'low and slow: the knees are down again for the run (0)', legs.slow, 0, 0.05);
}
if (process.argv.includes('-v')) console.log(seen.join('\n'));
console.log(bad ? `${bad} FAILED` : 'pilot pose OK');
process.exit(bad ? 1 : 0);
