// The game speed (SW.gameSpeed, src/app/main-loop.js): Custom 175 / 125% unless picked otherwise on the DEV screen. (And with a clean save the
// calm camera and the thermal ride are on: src/app/tryouts.js.) Flying, a real second is that many
// seconds of the game, times the sim speed button; it comes in after takeoff; no step is longer than 0.05 s; the launch run and the pause keep real time.
// Run: node tests/game-speed.cjs
'use strict';
Date.now = () => 1766600000000;
process.env.SW_CLEAN_SAVE = '1';
const H = require('./harness.cjs')(undefined, 3);
H.errors.forEach(e => console.error('LOAD ERROR', e));
let bad = H.errors.length;
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) bad++;
};
H.run(`store.set('mode', 'free'); mode = 'free'; worldKey = 'lookout'; if (!E.world || E.world.key !== 'lookout') E.loadWorld('lookout');
var clockT = 0, longestStep = 0;
const noGusts = () => Object.assign(turb, { w: 0, roll: 0, pitch: 0, x: 0, z: 0, I: 0 });
const realStep = step; step = h => { longestStep = Math.max(longestStep, h); realStep(h); };
// s of flight in 2 s of real time: high over launch, at the sim speed, game speed and frame rate
const flown = (sim, speed, fps = 60) => {
  if (speed) SW.gameSpeed.set(speed);
  resetRun(); placeFlying(new V3(0, 0, -1), 0, 1900, -300); state = 'flying'; S.airT = 30; S.ldT0 = S.ldT = 0; SW.setSimSpeed(sim);
  last = clockT;
  for (let i = 0; i < 4 * fps; i++) frame((clockT += 1000 / fps)); // (the speed comes in after takeoff)
  S.pos.set(0, 1900, -300); elapsed = 0; longestStep = 0;
  for (let i = 0; i < 2 * fps; i++) frame((clockT += 1000 / fps));
  return elapsed;
};`);
const near = (a, b) => Math.abs(a - b) < b * 0.01;

check(H.run('SW.gameSpeed.get()') === 'custom', 'the game speed is Custom 175 / 125% with nothing picked');
check(
  H.run(`localStorage.removeItem('groundhorny.tryouts'); SW.tryouts.on('calmCam') && SW.tryouts.on('ride') && !SW.tryouts.on('cruise')`),
  'calm camera and thermal ride are on by default'
);
let s = H.run(`store.set('tryouts', '0'); flown(1); flown(1)`);
check(near(s, 3.5), `2 s at 1x, high up, are ${s.toFixed(2)} s of flight (3.5)`);
// (the DEV screen offers 100% and Custom; 175% and 200% test the clock itself)
for (const speed of [1, 1.75, 2])
  for (const sim of [1, 5, 20]) {
    s = H.run(`flown(${sim}, ${speed})`);
    check(near(s, 2 * speed * sim), `${speed * 100}% at ${sim}x: ${s.toFixed(1)} s of flight (${2 * speed * sim})`);
  }
s = H.run('flown(1, 2, 20)');
const longest = H.run('longestStep');
check(near(s, 4) && longest <= 0.0501, `200% at 20 pictures a second: ${s.toFixed(2)} s of flight, longest step ${longest.toFixed(3)} s`);
// (in calm air: nobody holds the wing here, and a side wind would drop it)
s =
  H.run(`SW.gameSpeed.set(2); resetRun(); const day = wind.level; wind.level = 0; state = 'ready'; frame((clockT += 1000 / 60)); launchTap(); elapsed = 0;
  for (let i = 0; i < 30; i++) frame((clockT += 1000 / 60)); wind.level = day; [state, elapsed]`);
check(s[0] === 'launch' && near(s[1], 0.5), `the launch run keeps real time: ${s[1].toFixed(2)} s in 0.5 s (${s[0]})`);
s =
  H.run(`resetRun(); frame((clockT += 1000 / 60)); placeFlying(new V3(0, 0, -1), 0, 1900, -300); state = 'flying'; S.airT = 30; S.ldT0 = S.ldT = 0;
  frame((clockT += 1000 / 60)); gamePace`);
check(s < 1.02, `the speed comes in after takeoff: ${s.toFixed(3)} at first`);
s = H.run(
  `SW.gameSpeed.set(1.5); flown(1); state = 'paused'; elapsed = 0; for (let i = 0; i < 60; i++) frame((clockT += 1000 / 60)); gamePace`
);
check(s === 1, 'the pause keeps real time');
/* A tap on the stick at 20x turns no more at 150% than it may at 100% */
s = H.run(`(() => {
  const near = d => d - Math.round(d / 360) * 360, heading = () => Math.atan2(S.vdir.x, -S.vdir.z) / DEG, liftAt = E.liftAt;
  // (still air: a gust left over in the warm-up banks the wing a little, and 45 s of flight turn that into degrees of their own)
  const gusts = turbulence; turbulence = noGusts;
  E.liftAt = () => 0; wind.level = 0; SW.gameSpeed.set(1.5);
  flown(20);
  let all = 0, was = heading();
  for (let i = 0; i < 90; i++) {
    keys.ArrowRight = i < 5;
    frame((clockT += 1000 / 60));
    all += near(heading() - was); was = heading();
  }
  E.liftAt = liftAt; turbulence = gusts; return all;
})()`);
check(s > 0.3 && s < 8, `150% at 20x: a tap on a key turns ${s.toFixed(1)} degrees (under 8)`);
// Custom: one speed to fly, another for tricks and landing
s = H.run(`(() => {
  const go = secs => { let most = 0; for (let i = 0, was = gamePace; i < secs * 60; i++) { frame((clockT += 1000 / 60)); most = Math.max(most, Math.abs(gamePace - was)); was = gamePace; } return most; };
  const liftAt = E.liftAt, land = E.world.landable, gusts = turbulence; E.liftAt = () => 0;
  turbulence = noGusts; // (a gust that banks the wing past 60 degrees counts as a trick, and slows the flight)
  const o = { long: flown(1, 'custom') / 2, kept: store.get('flySpeed') };
  WO.on = true; const real = SW.gameSpeed.CUSTOM.after; o.jump = 0;
  // (a wingover: only that it is on counts here)
  for (let i = 0; i < 90; i++) { WO.on = true; const was = gamePace; setPace(1 / 60); o.jump = Math.max(o.jump, Math.abs(gamePace - was)); }
  o.trick = gamePace; WO.on = false; go(5); o.after = gamePace;
  E.world.landable = () => true; S.pos.y = E.groundAt(S.pos.x, S.pos.z) + 50; go(1.5); o.land = gamePace; o.agl = S.agl;
  E.world.landable = () => false; S.pos.set(0, 1900, -300); go(4); S.pos.y = E.groundAt(S.pos.x, S.pos.z) + 50; go(0.5); o.ridge = gamePace;
  E.world.landable = land; E.liftAt = liftAt; turbulence = gusts; return o;
})()`);
check(near(s.long, 1.75) && s.kept === 'custom', `custom: ${(s.long * 100).toFixed(0)}% flying`);
check(s.trick === 1.25 && s.after === 1.75 && s.jump < 0.02, `custom: ${s.trick * 100}% in a wingover, ${s.after * 100}% again after it`);
check(
  s.land === 1.25 && s.ridge === 1.75,
  `custom: ${s.land * 100}% ${s.agl.toFixed(0)} m over a landing area, ${s.ridge * 100}% low over a ridge`
);
process.exit(bad ? 1 : 0);
