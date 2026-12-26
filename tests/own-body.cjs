/* The prone pilot and the helmet cam (src/render/pilot-pose.js hang, glider-model.js hangOwnPilot, ownEye and poseArm), flown on every glider through the
   game's own frame(): trim, pulled in, pushed out hard, weight shifts, a hard push-out from full speed, and with the head turned down, aside and to the
   instrument. In every one of them
     - the camera is in the head of the pilot that the chase cam shows, and it moves smoothly
     - the arms keep their lengths, from the shoulders to the hands on the bar, and no shoulder is pulled out farther than a shoulder goes
     - the hands hold the angled part of the base tube, square to it, the pocket between thumb and index finger at the thumb rest
     - the hands work the bar (hands.js): they cup it when you pull, push it when you push, one of each in a roll, by as much as you do; smoothly, with
       the fingers round the bar and no wrist bent farther than a wrist goes
     - the pilot hangs from the strap, clear of the bar
     - looking down you never see your own back or harness
     - at trim, pushed out and half pulled in the instrument is in the picture without turning the head, and at speed the control frame hardly shakes
   Run: node tests/own-body.cjs      (-v prints every number, in metres and degrees) */
'use strict';
const H = require('./harness.cjs')(undefined, 3);
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
const seen = [];
// what has to lie between lo and hi
const check = (glider, move, what, v, lo, hi) => {
  seen.push(`${glider.padEnd(7)}${move.padEnd(26)}${what.padEnd(48)}${v.toFixed(3)}   (${lo} to ${hi})`);
  if (v >= lo && v <= hi) return;
  bad++;
  console.error(`${glider}, ${move}: ${what} ${v.toFixed(3)}, should be ${lo} to ${hi}`);
};

H.run(`store.set('mode', 'free'); store.set('windLevel', '0'); mode = 'free'; camMode = 'helmet'; stillMenu.rest = () => false;
  var clock = 1000, held = null, eyeWas = null, gripWas = null, gripWent = 0, worst = null, keysInput = readInput;
  // The bar and the head held where a test wants them: [pull, shift, yaw, pit, look], each -1..1.
  readInput = dt => {
    keysInput(dt);
    if (!held) return;
    input.pitch = lerp(input.pitch, held[0], Math.min(1, dt * 8));
    input.roll = lerp(input.roll, held[1], Math.min(1, dt * 8));
    Object.assign(camLook, { mouse: true, yaw: held[2] || 0, pit: held[3] || 0 });
    keys[SW.vario.side === 'left' ? 'KeyQ' : 'KeyE'] = !!held[4];
  };
  var place = (o, p = new V3()) => glider.worldToLocal(o.getWorldPosition(p)); // in the glider's frame
  // The pilot's trunk as High draws it: the corners of its shapes, in the world.
  var trunk = () => {
    const out = [];
    for (const part of [FIGURE.children[0], FIGURE.children[1], ...LEGS.tail.children]) {
      const A = part.geometry.attributes.position;
      part.updateWorldMatrix(true, false);
      for (let i = 0; i < A.count; i++) out.push(new V3().fromBufferAttribute(A, i).applyMatrix4(part.matrixWorld));
    }
    return out;
  };
  // Everything a test wants to know about this moment, m and degrees.
  var see = whole => {
    glider.updateMatrixWorld(true);
    const { upper, fore, palm } = SW.pilotPose.BODY, eye = glider.worldToLocal(camera.position.clone()), hand = handAt(1, 1, new V3()), v = new V3(),
      o = { eyeBehind: eye.z - hand.z, eyeOver: eye.y - hand.y, head: camera.position.distanceTo(PILOT_HELMET.getWorldPosition(v)), bone: 0, off: 0, pulled: 0, elbow: 180 };
    for (const a of arms) {
      const { shoulder, elbow, hand } = a.arm.userData.at;
      o.bone = Math.max(o.bone, Math.abs(shoulder.distanceTo(elbow) - upper), Math.abs(elbow.distanceTo(hand) - fore - palm));
      o.off = Math.max(o.off, hand.distanceTo(handAt(a.sd, handsProne(a.sd), v)));
      o.pulled = Math.max(o.pulled, shoulder.distanceTo(shoulderJoint(body, a.sd, v)));
      o.elbow = Math.min(o.elbow, (elbow.clone().sub(shoulder).angleTo(hand.clone().sub(elbow))) / DEG);
    }
    o.strap = v.set(0, 1.25 * strap.scale.y, 0).applyQuaternion(strap.quaternion).multiply(rig.scale).length(); // (it hangs in rig, which is stretched)
    o.step = eyeWas ? eye.distanceTo(eyeWas) : 0;
    eyeWas = eye;
    if (whole) {
      camera.updateMatrixWorld(true);
      const all = trunk(), bar = hand.y;
      o.clear = 9;
      o.inView = 0;
      const p = new V3();
      for (const w of all) {
        p.copy(w).applyMatrix4(camera.matrixWorldInverse.copy(camera.matrixWorld).invert());
        const t = Math.tan((camera.fov * DEG) / 2);
        if (p.z < 0 && Math.abs(p.y) < -p.z * t && Math.abs(p.x) < -p.z * t * 1.78) o.inView++;
        glider.worldToLocal(p.copy(w));
        o.clear = Math.min(o.clear, Math.hypot(p.y - bar, p.z - hand.z));
      }
    }
    return o;
  };
  // Your hands: how each grips (left, right: -1 pushing .. 1 cupping), how far its fingers and thumb are off the bar at the least and the most (mm; the glove
  // gives a little), and how far a wrist is bent up or down (deg).
  var grips = () => {
    const o = { left: SW.hands.grip(-1), right: SW.hands.grip(1), near: 99, far: -99, wrist: 0 }, b = SW.baseTube, form = SW.hands.now(b.FAR);
    for (const a of arms) {
      const { roll, elbow, wrist, hand, x, y, z } = a.arm.userData.at, c = Math.cos(roll), s = Math.sin(roll);
      form.set(SW.hands.grip(a.sd), roll, 0);
      for (const list of [...form.fingers, form.thumb])
        for (const { x: along, y: up, z: back, r } of list.slice(1)) {
          // round the bar, which is rolled the other way in the hand's own frame: off its outline at that place, along the line from its middle
          const Y = up * c - back * s, Z = up * s + back * c, t = b.HAND + (along * 0.81) / 0.7, out = [0, 0];
          let best = 9;
          for (let d = 0; d < 360; d += 3) {
            b.section(t, d * DEG, out, b.FAR);
            best = Math.min(best, Math.hypot(-Z - out[0], Y - out[1]));
          }
          o.near = Math.min(o.near, 1000 * (best - r));
          o.far = Math.max(o.far, 1000 * (best - r));
        }
      const knuckles = form.fingers[1][0], palm = form.wrist.clone().sub(knuckles).setX(0).normalize(), fore = elbow.clone().sub(wrist).normalize();
      o.wrist = Math.max(o.wrist, (Math.hypot(fore.dot(z), fore.dot(y)) * Math.abs(Math.atan2(fore.dot(z), fore.dot(y)) - Math.atan2(palm.z, palm.y))) / DEG);
    }
    return o;
  };
  // The corners of the instrument's glass in a view of 16:9: how far out the farthest one is (1: at the edge of the picture; 9: behind the eyes).
  var glassOut = () => {
    const P = SW.vario.place(), t = Math.tan((camera.fov * DEG) / 2), p = new V3();
    glider.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);
    let out = 0;
    for (const x of [-1, 1])
      for (const y of [-1, 1]) {
        p.set((x * P.w) / 2, 0.006 + (y * P.h) / 2, 0).applyMatrix4(P.m).applyMatrix4(glider.matrixWorld);
        p.applyMatrix4(camera.matrixWorldInverse.copy(camera.matrixWorld).invert());
        out = Math.max(out, p.z < 0 ? Math.max(Math.abs(p.y) / (-p.z * t), Math.abs(p.x) / (-p.z * t * 1.78)) : 9);
      }
    return out;
  };
  // How far the glass is turned away from the eyes, deg.
  var glassTurned = () => {
    const P = SW.vario.place(), to = glider.worldToLocal(camera.position.clone()).sub(new V3().setFromMatrixPosition(P.m));
    return new V3().setFromMatrixColumn(P.m, 2).angleTo(to) / DEG;
  };
  // How far the bar jumps about in the view over n frames, m: the most it is off the straight line between the frames before and after.
  var shakes = n => {
    const at = [];
    for (let i = 0; i < n; i++) {
      tick(1);
      glider.updateMatrixWorld(true);
      camera.updateMatrixWorld(true);
      at.push(glider.localToWorld(handAt(1, 1, new V3())).applyMatrix4(camera.matrixWorldInverse.copy(camera.matrixWorld).invert()));
    }
    let most = 0;
    for (let i = 3; i < n - 3; i++) most = Math.max(most, at[i].distanceTo(at[i - 3].clone().add(at[i + 3]).multiplyScalar(0.5)));
    return most;
  };
  // n frames of the game; keeps the worst of what see() finds.
  var tick = (n, watch) => {
    for (let i = 0; i < n; i++) {
      frame((clock += 1000 / 60));
      result.hidden = true;
      if (!watch) continue;
      const o = see(), g = SW.hands.grip(1), went = gripWas === null ? 0 : g - gripWas;
      worst = worst || { bone: 0, off: 0, pulled: 0, elbow: 180, strapLong: 0, strapShort: 9, step: 0, grip: 0, jerk: 0 };
      worst.grip = Math.max(worst.grip, Math.abs(went));
      worst.jerk = Math.max(worst.jerk, Math.abs(went - gripWent));
      [gripWas, gripWent] = [g, went];
      for (const k of ['bone', 'off', 'pulled', 'step']) worst[k] = Math.max(worst[k], o[k]);
      worst.elbow = Math.min(worst.elbow, o.elbow);
      worst.strapLong = Math.max(worst.strapLong, o.strap);
      worst.strapShort = Math.min(worst.strapShort, o.strap);
    }
  };`);

// name: [the bar and the head, frames]; from speed: pulled right in first
const MOVES = {
  trim: [[0, 0], 90],
  'half pulled in': [[0.5, 0], 90],
  'pulled in': [[1, 0], 90],
  'pushed out': [[-1, 0], 60],
  'pushed out from speed': [[-1, 0], 45, 'speed'],
  'shifted left': [[0, -1], 40],
  'shifted right, pulled in': [[1, 1], 40],
  'pushed out in a bank': [[-1, 1], 45],
  'looking down': [[0, 0, 0, -1], 90],
  'looking down, pulled in': [[1, 0, 0, -1], 90],
  'looking down, pushed out': [[-1, 0, 0, -1], 45],
  'looking left': [[0, 0, -1, -0.5], 90],
  'looking right': [[0, 0, 1, -0.5], 90],
  'at the vario': [[0, 0, 0, 0, 1], 60],
  'at the vario, pushed out': [[-1, 0, 0, 0, 1], 60]
};
for (const glider of ['falcon', 'sport', 'rx']) {
  H.run(`applyGlider('${glider}'); freshRun(); startAirborne('l7500'); SW.tow.on = false; S.upright = false; S.pose = 1; tick(60)`);
  // the bar (src/render/base-tube.js), in shares of its length and mm: its middle ahead of the corners, and round the hand
  const bar =
    H.run(`(() => { const T = SW.baseTube, at = t => T.point(t, new V3()).multiply(rig.scale), end = at(1), long = 2 * end.x, wide = t => 1000 * (T.width(t)[0] + T.width(t)[1]),
    way = T.along(T.HAND, new V3()), hand = handAt(1, 1, new V3()), x = new V3(); handWay(1, 0, x, new V3(), new V3());
    return { ahead: (end.z - at(0).z) / long, turn: Math.atan2(way.z, way.x) / DEG, off: hand.distanceTo(at(T.HAND)), square: x.angleTo(way) / DEG, left: Math.abs(at(-0.5).z - at(0.5).z),
      grip: wide(T.HAND), rest: wide(0.45), end: wide(0.8), room: 1000 * at(0.605).distanceTo(at(0.475)),
      pocket: 1000 * at(T.HAND).distanceTo(at(T.REST)) + (500 * (SW.hands.now().fingers[0][0].x + SW.hands.now().thumb[1].x)) / 0.81 }; })()`);
  check(glider, 'the bar', 'its middle ahead of the corners, of its length', bar.ahead, 0.09, 0.104);
  check(glider, 'the bar', 'the hands on the angled part, deg', bar.turn, 33, 39);
  check(glider, 'the bar', 'a hand off its line', bar.off, 0, 0.001);
  check(glider, 'the bar', 'a hand not square to it, deg', bar.square, 0, 1);
  check(glider, 'the bar', 'left and right differ by', bar.left, 0, 0.001);
  check(glider, 'the bar', 'the grip, mm wide', bar.grip, 28, 38);
  check(glider, 'the bar', 'room for a hand on it, mm', bar.room, 85, 130);
  check(glider, 'the bar', 'the thumb pocket from the thumb rest, mm', Math.abs(bar.pocket), 0, 10);
  // flat with a thumb rest, or on the Falcon a round tube
  check(glider, 'the bar', 'the thumb rest sticks out by, mm', bar.rest - bar.grip, ...(glider === 'falcon' ? [0, 0] : [10, 22]));
  check(glider, 'the bar', 'the end, mm wide', bar.end, ...(glider === 'falcon' ? [28, 30] : [65, 80]));
  for (const [name, [held, frames, from]] of Object.entries(MOVES)) {
    H.run(
      `held = [0, 0]; tick(${from ? 0 : 200}); held = [${from ? 1 : 0}, 0]; tick(${from ? 200 : 1}); eyeWas = gripWas = worst = null; gripWent = 0; held = ${JSON.stringify(held)}; tick(${frames}, true)`
    );
    const now = H.run('see(true)'),
      worst = H.run('worst'),
      ahead = held.length === 2; // (the head not turned)
    check(glider, name, 'the camera from the middle of the head', now.head, 0.05, ahead ? 0.15 : 0.3);
    check(glider, name, 'the eye moves in the frame in one picture', worst.step, 0, 0.07);
    check(glider, name, 'an arm bone against its length', worst.bone, 0, 0.002);
    check(glider, name, 'a hand off the bar', worst.off, 0, 0.001);
    check(glider, name, 'a shoulder out of its place', worst.pulled, 0, 0.051);
    check(glider, name, 'the straightest elbow, deg of bend', worst.elbow, 1, 130);
    check(glider, name, 'the strap, shortest', worst.strapShort, 1.4, 1.58);
    check(glider, name, 'the strap, longest', worst.strapLong, 1.4, 1.58);
    // the hands at work
    const g = H.run('grips()'),
      wants = sd => Math.max(-1, Math.min(1, held[0] + 0.85 * sd * held[1])); // (what the input asks of a hand; keys and sticks give 0.85 to 1 of it)
    for (const [side, sd] of [
      ['left', -1],
      ['right', 1]
    ])
      check(glider, name, `the ${side} hand, -1 pushing .. 1 cupping`, g[side], wants(sd) - 0.28, wants(sd) + 0.28);
    check(glider, name, 'fingers in the bar, mm', -g.near, -9, 4);
    check(glider, name, 'fingers off the bar, mm', g.far, -1, 22);
    check(glider, name, 'a wrist bent, deg', g.wrist, 0, 55);
    check(glider, name, 'a grip changes in one picture', worst.grip, 0, 0.09);
    check(glider, name, 'a grip jerks by', worst.jerk, 0, 0.02);
    check(glider, name, 'the body from the middle of the bar', now.clear, 0.03, 9);
    if (name.startsWith('looking down')) check(glider, name, 'corners of your own trunk in view', now.inView, 0, 0);
    // where the owner wants the eyes (docs/DESIGN-NOTES.md: 0.2 m behind the bar at trim, 0.43 m past it pulled in)
    if (name === 'trim') check(glider, name, 'the eyes behind the bar', now.eyeBehind, 0.14, 0.24);
    if (name === 'pulled in') check(glider, name, 'the eyes behind the bar', now.eyeBehind, -0.47, -0.3);
    // (half pulled in, on the Litespeed RX, the outer edge of the glass just leaves the picture: the owner chose the place, src/render/vario.js POD)
    if (['trim', 'pushed out', 'half pulled in'].includes(name))
      check(glider, name, 'the glass in the view, 1: at its edge', H.run('glassOut()'), 0, name === 'half pulled in' ? 1.06 : 1);
    if (['trim', 'pushed out', 'half pulled in', 'pulled in'].includes(name))
      check(glider, name, 'the glass turned from the eyes, deg', H.run('glassTurned()'), 0, 45);
    if (name === 'pulled in') check(glider, name, 'the bar shakes in the view by', H.run('shakes(60)'), 0, 0.005);
    if (name === 'pushed out') check(glider, name, 'the eyes behind the bar', now.eyeBehind, 0.21, 0.42);
  }
}
// The chase cam and back: the same pilot, and nothing breaks on the way.
H.run("held = [0, 0]; tick(200); camMode = 'chase'; tick(30); camMode = 'helmet'; eyeWas = worst = null; tick(5)");
check('rx', 'back from the chase cam', 'the camera from the middle of the head', H.run('see(true)').head, 0.05, 0.13);
if (process.argv.includes('-v')) console.log(seen.join('\n'));
console.log(bad ? `${bad} FAILED` : 'own body OK');
process.exit(bad ? 1 : 0);
