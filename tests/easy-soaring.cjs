// The ideas of docs/EASY-SOARING.md, each flown through the game's own frame step with its switch on (src/app/tryouts.js).
// Run: node tests/easy-soaring.cjs            all of them, on the Falcon and the Litespeed RX, at once
//      node tests/easy-soaring.cjs keys rx    one of them, on one glider, with its numbers
'use strict';
const fs = require('fs'),
  path = require('path');
const DIR = path.join(__dirname, 'easy-soaring');
const [part, glider] = process.argv.slice(2);
if (!part) {
  const { spawn } = require('child_process');
  for (const f of fs.readdirSync(DIR))
    for (const g of ['falcon', 'rx'])
      spawn(process.execPath, [__filename, f.replace('.cjs', ''), g], { stdio: 'inherit' }).on('exit', code => {
        if (code) process.exitCode = 1;
      });
  return;
}
Date.now = () => 1766600000000; // (the same sky every run)
// (own ids: a new object in the world draws no other sky. `levels` counts on the sky it was written for)
const H = require('./harness.cjs')(undefined, 3, part !== 'levels');
H.errors.forEach(e => console.error('LOAD ERROR', e));
let bad = H.errors.length;
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${glider} ${what}`);
  if (!ok) bad++;
};
H.run(`store.set('mode', 'free'); mode = 'free'; worldKey = 'lookout'; if (!E.world || E.world.key !== 'lookout') E.loadWorld('lookout');
applyGlider('${glider || 'falcon'}'); wind.level = 1;
const DT = 1 / 60, liftAt = E.liftAt, bankNow = () => (axes(), Math.atan2(-_r.y, _u.y) / DEG);
const press = (...names) => { for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) keys[k] = names.includes(k); };
// In the air at (x, y, z), flying toward (dx, dz), hands off, long after the launch
const inAir = (x, y, z, dx = 0, dz = -1) => {
  resetRun(); state = 'ready'; readInput(DT); placeFlying(new V3(dx, 0, dz), x, y, z); state = 'flying'; S.airT = 30; S.ldT0 = S.ldT = 0;
  press(); input.roll = input.pitch = 0; SW.setSimSpeed(1);
};
const seconds = (s, each = () => {}) => { for (let i = 0; i < Math.round(s * 60) && state === 'flying'; i++) { if (each(i / 60) === false) break; flyStep(DT, 0); } };
// The strong thermals of a windy day n, and where their middle is at height y. seen: they last another while
const CORE = (f, y, V = wind.mean(y, {})) => [f.x + V.x * f.lk * (y - f.g0), f.z + V.z * f.lk * (y - f.g0)];
const thermal = (n, Y) => {
  wind.level = n; wind.dayCross = wind.dayOff = 0; wind.t = 600 + n * 97;
  E.update(DT, 0);
  const key = f => f.x + ',' + f.z, later = new Set(E.world.rivalThermals(wind.t + 250).map(key)),
    all = E.world.rivalThermals(wind.t).filter(f => f.lk && f.w > 2.2 && f.r < 200 && f.g0 < 700 && later.has(key(f))
      && E.liftAt(new V3(CORE(f, Y)[0], Y, CORE(f, Y)[1])) > 1.5);
  return all[(n * 7) % all.length];
};`);
require(path.join(DIR, part + '.cjs'))(H, check);
process.exit(bad ? 1 : 0);
