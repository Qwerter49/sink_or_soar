/* Your own arms in the helmet cam (src/render/own-body.js): however hard and fast the bar goes, both shoulders stay under your eyes, both hands stay
   on the bar, and the arms between them stay an arm's length. Flown on every glider: trim, pulled in, pushed out hard, pushed out while banking,
   the launch run and a flare, looking ahead, down, to the sides and at the instrument on either side.
   Run: node tests/own-body.cjs      (-v prints every number, in metres) */
'use strict';
const H = require('./harness.cjs')(undefined, 3);
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));
const check = (what, v, lo, hi) => {
  if (v >= lo && v <= hi) return;
  bad++;
  console.error(`${what}: ${v.toFixed(3)}, should be ${lo} to ${hi}`);
};

H.run(`store.set('mode','free'); mode='free'; camMode='helmet';
  /* The worst seen since freshWorst(), m:
       reach   from a shoulder to its hand
       drop    from the eye to a shoulder
       clear   from the camera to the middle line of an arm
       hands   from a hand to its place on the bar */
  var worst, freshWorst = () => (worst = { reach: 0, drop: 0, clear: 9, hands: 0 });
  /* s seconds of flying as main-loop.js does it, with the bar at pitch (1 pulled in, -1 pushed out) and roll, the head turned to yaw and pit
     (-1..1) and, with look, over to the instrument. */
  var fly = (s, pitch, roll, yaw = 0, pit = 0, look = 0) => {
    for (let i = 0; i < s * 60; i++) {
      const dt = 1 / 60;
      wind.t += dt;
      elapsed += dt;
      input.pitch = lerp(input.pitch, pitch, dt * 8);
      input.roll = lerp(input.roll, roll, dt * 8);
      if (state === 'flying') step(dt);
      S.pose = lerp(S.pose, S.upright ? 0 : 1, Math.min(1, dt * 3));
      glider.position.copy(S.pos);
      glider.quaternion.copy(S.q);
      body.rotation.set((1 - S.pose) * 90 * DEG, 0, 0);
      body.position.set(input.roll * 0.35 * S.pose, -1.55, -input.pitch * 0.35 * S.pose);
      launchHangPose();
      updateFlarePose(dt);
      camLook.mouse = true;
      camLook.yaw = yaw;
      camLook.pit = pit;
      keys[SW.vario.side === 'left' ? 'KeyQ' : 'KeyE'] = look > 0;
      updateCamera(dt);
      updatePilot(elapsed);
      measureArms();
    }
  };
  // The arms as they are drawn, in the glider's frame: each a tube 1 m long, placed, turned and stretched.
  var measureArms = () => {
    const eye = camera.position.clone().sub(glider.position).applyQuaternion(glider.quaternion.clone().conjugate()),
      p = new V3();
    for (const a of arms) {
      a.arm.updateMatrix();
      const shoulder = new V3(0, -0.5, 0).applyMatrix4(a.arm.matrix),
        hand = new V3(0, 0.5, 0).applyMatrix4(a.arm.matrix);
      worst.reach = Math.max(worst.reach, shoulder.distanceTo(hand));
      worst.drop = Math.max(worst.drop, eye.distanceTo(shoulder));
      worst.clear = Math.min(worst.clear, new THREE.Line3(shoulder, hand).closestPointToPoint(eye, true, p).distanceTo(eye));
      worst.hands = Math.max(worst.hands, hand.distanceTo(handAt(a.sd, handsProne(), p)));
    }
  };`);

const seen = [];
for (const glider of ['falcon', 'sport', 'rx']) {
  const moves = {
    trim: '3, 0, 0',
    'pulled in': '3, 1, 0',
    'pushed out hard from speed': '3, -1, 0',
    'pushed out in a bank': '2, -1, 1',
    'full weight shift': '2, 0, -1',
    'looking down': '2, 0, 0, 0, -1',
    'looking down, pushed out': '2, -1, 0, 0, -1',
    'looking left': '2, 0, 0, -1, -0.5',
    'looking right': '2, 0, 0, 1, -0.5'
  };
  H.run(`applyGlider('${glider}'); freshRun(); startAirborne('l2000'); SW.tow.on = false; S.upright = false; S.pose = 1;
    input.pitch = input.roll = 0; freshWorst(); fly(2, 0, 0)`);
  const measure = (name, code) => {
    H.run(`freshWorst(); ${code}`);
    const w = H.run('worst');
    seen.push({ glider, name, ...w });
    check(`${glider}, ${name}: shoulder to hand, m`, w.reach, 0.2, 0.98);
    check(`${glider}, ${name}: eye to shoulder, m`, w.drop, 0.2, 0.62);
    check(`${glider}, ${name}: the arm's distance from the camera, m`, w.clear, 0.12, 9);
    check(`${glider}, ${name}: the hand off the bar, m`, w.hands, 0, 0.001);
  };
  for (const [name, how] of Object.entries(moves)) measure(name, `fly(${how})`);
  for (const side of ['left', 'right'])
    measure(`looking at the vario on the ${side}`, `SW.vario.side = '${side}'; fly(2, 0, 0, 0, 0, 1); fly(1, -1, 0, 0, 0, 1)`);
  measure('upright', 'S.upright = true; fly(3, 0, 0)');
  measure('flare', 'S.noseUp = 0; S.fl = 1; fly(2, -1, 0)');
}
if (process.argv.includes('-v'))
  for (const s of seen)
    console.log(
      `${s.glider.padEnd(7)}${s.name.padEnd(36)} arm ${s.reach.toFixed(2)}, eye to shoulder ${s.drop.toFixed(2)}, camera to arm ${s.clear.toFixed(2)}`
    );
console.log(bad ? `${bad} FAILED` : 'own body OK');
process.exit(bad ? 1 : 0);
