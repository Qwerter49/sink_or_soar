/* Pictures of the base tube and the hands on it (src/render/base-tube.js), on any graphics level: the bar by itself from above, from the front and from the
   side, the hands on it from outside, at rest and at work, the prone helmet cam looking down at it with the bar at trim, pulled in and pushed out, another pilot's bar, and a
   snapped one.
   Run: xvfb-run -a node bar.cjs <game folder> <picture folder> [level] [glider] [only]
     level    max, ultra, high (if you name none), low or phone
     glider   falcon, sport (if you name none) or rx
     only     names of pictures with commas between, such as bare-above,down (they are below); on Max every picture takes a while
   (set up: PLAYTEST.md). Uses: playtest.cjs. */
'use strict';
const { start } = require('./playtest.cjs');
const [root, out, level = 'high', glider = 'sport', names = ''] = process.argv.slice(2),
  phone = level === 'phone',
  only = names ? names.split(',') : null,
  wanted = what => !only || only.includes(what);

const P = start({
  root,
  out,
  width: 960,
  height: 540,
  gfx: phone ? 'phone' : 'full',
  level: phone ? null : level,
  seed: 3,
  saved: { glider, windLevel: 0, cam: 'helmet', mode: 'free' }
});
if (P.errors.length) console.log('Scripts that failed to load:\n' + P.errors.join('\n'));

/* heldBar: the bar held where it is told to (pitch: -1 pushed out .. 1 pulled in) with the head turned (yaw, pit: -1..1).
   barAt(t, up, ahead, right): a place by the bar, t along it, moved up, ahead and right by so many metres, as shot() wants its views: [right, up, ahead] of the
   glider, level with the horizon. */
P.tick(0.1);
P.run(`var heldBar = { pitch: 0, roll: 0, yaw: 0, pit: 0 }, keysInput = readInput;
  readInput = dt => {
    keysInput(dt);
    input.pitch = lerp(input.pitch, heldBar.pitch, Math.min(1, dt * 8));
    input.roll = lerp(input.roll, heldBar.roll, Math.min(1, dt * 8));
    Object.assign(camLook, { mouse: true, yaw: heldBar.yaw, pit: heldBar.pit });
  };
  var barAt = (t, up = 0, ahead = 0, right = 0) => {
    const p = SW.baseTube.point(t, new V3()).multiply(rig.scale).applyQuaternion(glider.quaternion), a = new V3(0, 0, -1).applyQuaternion(glider.quaternion).setY(0).normalize();
    return [p.x * -a.z + p.z * a.x + right, p.y + up, p.x * a.x + p.z * a.z + ahead];
  };
  startAirborne('l7500'); SW.tow.on = false; S.upright = false; S.pose = 1`);
const barAt = (...a) => P.run(`barAt(${a.join(',')})`);
const hold = (pitch = 0, roll = 0, yaw = 0, pit = 0) => P.run(`heldBar = { pitch: ${pitch}, roll: ${roll}, yaw: ${yaw}, pit: ${pit} }`);
const shot = (what, view) => wanted(what) && P.shot([level, glider, what].join('-'), view);
P.tick(4);

// By itself: the pilot is left out
P.run(
  'var pilotThere = on => { body.visible = on; showArms(on); PILOT_HELMET.visible = strap.visible = on; SW.ownBody.set(false); SW.ownBody.pose(); }; pilotThere(false)'
);
P.tick(1 / 60);
P.run('pilotThere(false)');
shot('bare-above', { at: barAt(0, 1.15, -0.15), look: barAt(0, 0, -0.07), fov: 50 });
shot('bare-front', { at: barAt(0, 0.12, 1.7), look: barAt(0), fov: 50 });
shot('bare-corner', { at: barAt(0.75, 0.32, 0.55), look: barAt(0.6, 0, -0.03), fov: 50 });
shot('bare-side', { at: barAt(1, 0.05, -0.05, 0.9), look: barAt(1, 0, 0), fov: 50 });

// With the pilot
P.run('pilotThere(true)');
P.tick(1 / 60);
P.run('pilotThere(true)');
shot('hands-above', { at: barAt(0, 1.05, -0.12), look: barAt(0, 0, -0.06), fov: 60 });
shot('hands-front', { at: barAt(0, 0.25, 1.35), look: barAt(0, 0.1, -0.1), fov: 55 });
shot('hand-right', { at: barAt(0.5, 0.35, 0.5, 0.1), look: barAt(0.53, 0.02), fov: 40 });
shot('hand-right-behind', { at: barAt(0.3, 0.42, -0.3, 0), look: barAt(0.52, 0.02), fov: 50 });
shot('hand-thumb', { at: barAt(0.33, 0.34, -0.2), look: barAt(0.48, 0.01), fov: 34 });
shot('hand-left-top', { at: barAt(-0.5, 0.6, -0.05), look: barAt(-0.5), fov: 40 });
shot('side', { at: [2.6, -1.2, 0.8], look: [0, -1.4, 0.7], fov: 40 });

// The hands at work (src/render/hands.js): resting, pushing the bar out, pulling it in, rolling to the right; the right hand from the middle of the bar and from
// ahead of it, and both from the front
for (const [what, ...how] of [
  ['rest', 0],
  ['push', -1],
  ['cup', 1],
  ['roll', 0, 1]
]) {
  if (!['', '-inside', '-ahead', '-both'].some(k => wanted(`grip-${what}${k}`))) continue;
  hold();
  P.tick(3);
  hold(...how);
  P.tick(1.2);
  // (from half a metre away: what is closer than the near plane is not drawn)
  shot(`grip-${what}-inside`, { at: barAt(-0.12, 0.13, -0.2), look: barAt(0.5, 0.02, -0.015), fov: 20 });
  shot(`grip-${what}-ahead`, { at: barAt(0.42, 0.14, 0.6), look: barAt(0.51, 0.02), fov: 20 });
  shot(`grip-${what}-both`, { at: barAt(0, 0.35, 0.75), look: barAt(0, 0, -0.05), fov: 60 });
}
hold();
P.tick(3);

// Through the helmet cam
P.run("camMode = 'helmet'; setPilotSelfVisible(false)");
for (const [what, how, seconds, key] of [
  ['trim', [0], 1],
  ['down', [0, 0, 0, -1], 1.5],
  ['down-in', [1, 0, 0, -1], 1.5],
  ['down-push', [-1, 0, 0, -1], 1],
  ['pulled-half', [0.5], 1.5],
  ['pulled-in', [1], 1.5],
  ['push', [-1], 0.7],
  ['left', [0, 0, -0.5, -0.8], 1.5],
  ['right', [0, 0, 0.5, -0.8], 1.5],
  ['vario', [0], 1.2, 'KeyQ']
]) {
  if (!wanted(what)) continue;
  hold();
  P.tick(3);
  hold(...how);
  if (key) P.down(key);
  P.tick(seconds);
  shot(what);
  if (key) P.up(key);
}

// Another pilot's bar and hands, from close by
if (wanted('other')) {
  hold();
  P.run(`camMode = 'chase'; var other = SW.rivals.list[0].mesh; other.visible = true; SW.rivals.styleModels(); other.position.copy(glider.position).add(new V3(6, 0, -4));
    other.quaternion.copy(glider.quaternion); for (let i = 0; i < 3; i++) SW.rivals.posePilot(other, { up: 0, speed: 0 }, 0.1); glider.visible = false`);
  shot('other', { object: P.run('other'), at: [0.7, -1.2, 2.3], look: [0, -1.65, 0.8], fov: 50 });
  P.run('other.visible = false; glider.visible = true');
}
// The VG rope where it leaves the cleat and goes over the bar: in flight, loose and at full VG
if (wanted('rope') && glider !== 'falcon') {
  hold();
  P.run("camMode = 'chase'");
  for (const v of [0, 1]) {
    P.run(`vgS.target = ${v}`);
    P.tick(3);
    P.shot([level, glider, v ? 'rope-full' : 'rope-loose'].join('-'), {
      at: barAt(0.7, 0.35, -0.55),
      look: barAt(0.85, 0.01, -0.05),
      fov: 45
    });
  }
}
// A bar that a hard crash has snapped
if (wanted('snapped')) {
  P.run("camMode = 'chase'; S.vel.set(0, -9, -14); crashCause = 'building'; crash()");
  P.tick(0.5);
  shot('snapped', { at: [1.6, 0.6, 3.2], look: [0, -1.4, 0.6], fov: 55 });
}
