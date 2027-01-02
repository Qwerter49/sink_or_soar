/* The animation of a launch that goes wrong (src/render/launch-fall.js) draws on top of the physics and never changes it: the wingtip that drags is
   drawn on its place, the pilot goes to the right side of the control frame, the sail goes slack, the camera pans softly and never whips round or jumps, and a clean launch is drawn as before. About 3 s.
   Run: node tests/launch-fall.cjs [rootDir]
   Uses: harness.cjs. */
'use strict';
const H = require('./harness.cjs')(process.argv[2]);
let bad = 0;
const check = (what, ok) => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'BAD '} ${what}`);
};
H.run(`store.set('mode', 'free'); mode = 'free'; worldKey = 'lookout'; readInput = () => {}; store.set('windLevel', '1'); applyGlider('falcon');
  // One launch, drawn every step as the game's own loop does. kind '': a clean one, held level. Returns what was seen on the way.
  var play = (kind, side, help) => { resetRun(); resetPilot(); state = 'ready'; for (let i = 0; i < 6; i++) flyStep(1 / 60, 0);
    if (kind) SW.launchTrouble.rehearse(kind, side, 0.7, help); else startLaunch();
    const seen = { kinds: [], tipOff: 0, moved: 0, out: [], pedal: 0, slack: 0, cam: 0, stumble: 0, sways: 1, changed: 0, end: '', turn: 0, noCam: '' },
      tip = new THREE.Vector3(), was = new THREE.Vector3(), wasQ = new THREE.Quaternion(), ahead = new THREE.Vector3(), now = new THREE.Vector3();
    let first = true;
    for (let t = 0; t < 4; t += 1 / 60) {
      if (!kind && state === 'launch') { input.pitch = 0.28 + S.lA * 0.05; input.roll = -S.lB * 0.12; }
      flyStep(1 / 60, 0);
      was.copy(S.pos); wasQ.copy(S.q);
      glider.position.copy(S.pos); glider.quaternion.copy(S.q);
      SW.launchStance.drawWing(glider);
      const before = glider.position.clone(), beforeQ = glider.quaternion.clone();
      SW.launchFall.draw(glider, 1 / 60);
      if (!was.equals(S.pos) || !wasQ.equals(S.q)) seen.changed++;
      seen.moved = Math.max(seen.moved, before.distanceTo(glider.position) + Math.abs(1 - Math.abs(beforeQ.dot(glider.quaternion))));
      const T = S.trouble, P = SW.launchFall.pose();
      if (T && !seen.kinds.includes(T.kind)) seen.kinds.push(T.kind);
      if (T && T.tip && T.tk > 0.25) {
        tip.set(T.side * SW.wing.HALF * rig.scale.x, 0.05, 1.55 * rig.scale.z).add(rig.position).applyQuaternion(glider.quaternion).add(glider.position);
        seen.tipOff = Math.max(seen.tipOff, tip.distanceTo(T.tip)); seen.sways = Math.min(seen.sways, SW.launchFall.sways());
      }
      if (T) seen.out.push([T.kind, T.phase, P.aside]);
      seen.pedal = Math.max(seen.pedal, P.pedal); seen.stumble = Math.max(seen.stumble, P.stumble);
      seen.slack = Math.max(seen.slack, SW.launchFall.slack());
      // the view, as the game's loop places it after the glider is drawn: how fast it turns, deg/s
      const mine = SW.launchFall.camOn();
      if (mine) seen.cam++;
      try { updateCamera(1 / 60); } catch (e) { seen.noCam = String(e); }
      now.set(0, 0, -1).applyQuaternion(camera.quaternion);
      if (!first && T) seen.turn = Math.max(seen.turn, Math.acos(Math.min(1, now.dot(ahead))) * 60 / DEG);
      ahead.copy(now); first = false;
    }
    seen.end = state + (S.trouble ? ' ' + S.trouble.phase : '');
    return seen; };`);
const clean = H.run(`play('')`);
check(`a clean launch is drawn as before: no trouble (${clean.kinds}), nothing moved (${clean.moved.toFixed(4)}), no camera, no slack`, !clean.kinds.length && clean.moved < 1e-6 && !clean.cam && !clean.slack && clean.pedal < 1e-6); // prettier-ignore

for (const side of [1, -1]) {
  const w = H.run(`play('W3', ${side})`),
    pivot = w.out.filter(o => o[0] === 'W3' && o[1] === 'ground'),
    fall = w.out.filter(o => o[0] === 'W3' && o[1] === 'air'),
    mean = a => a.reduce((s, o) => s + o[2], 0) / Math.max(1, a.length);
  check(`W3 to the ${side > 0 ? 'right' : 'left'}: the physics is left alone (${w.changed})`, w.changed === 0);
  check(`  the dragging tip is drawn on its place (off by ${w.tipOff.toFixed(2)} m at most), and the sway about the bar is gone (${w.sways.toFixed(2)})`, w.tipOff < 0.4 && w.sways < 0.05); // prettier-ignore
  check(`  round the tip the pilot swings to the high side (${mean(pivot).toFixed(2)} m), in the fall to the low side (${mean(fall.slice(-10)).toFixed(2)} m)`, pivot.length > 5 && mean(pivot) * side < -0.03 && mean(fall.slice(-10)) * side > 0.1); // prettier-ignore
  check(`  the camera takes over (${w.cam} pictures), and it ends ${w.end}`, w.cam > 40 && /down/.test(w.end));
}
const n4 = H.run(`play('N4', 1)`);
check(`N4: the legs run on in the air (${n4.pedal.toFixed(2)}), the sail flogs (${n4.slack.toFixed(3)} m), the camera takes over (${n4.cam})`, n4.pedal > 0.6 && n4.slack > 0.06 && n4.cam > 40); // prettier-ignore
const n2 = H.run(`play('N2', 1)`);
check(`N2 saved: it ends ${n2.end}`, /flying/.test(n2.end));
const trip = H.run(`play('trip', 1)`);
check(`a trip: the pilot stumbles (${trip.stumble.toFixed(2)})`, trip.stumble > 0.3);
// The view pans: it never whips round with the glider, and never jumps (in Build 858 it turned at up to 800 deg/s)
for (const [kind, side, help] of [
  ['W3', 1],
  ['W3', -1],
  ['N2', 1, -0.6],
  ['N4', 1],
  ['W4', 1],
  ['W2', -1, 1],
  ['N2', 1],
  ['W1', 1]
]) {
  const v = H.run(`play('${kind}', ${side}${help === undefined ? '' : ', ' + help})`);
  check(
    `${kind}${help === undefined ? '' : ' with help ' + help}: the view turns at ${v.turn.toFixed(0)} deg/s at most (${v.kinds}, ends ${v.end}) ${v.noCam}`,
    !v.noCam && v.turn < 120
  );
}
if (H.errors.length) {
  bad++;
  console.log('Scripts that failed:\n' + H.errors.join('\n'));
}
console.log(bad ? `${bad} FAILED` : 'launch-fall: all ok');
process.exit(bad ? 1 : 0);
