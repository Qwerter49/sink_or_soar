/* The barrels in front of the big training hill (docs/TRAINING-HILLS.md): each has to stand 10 ft past the longest glide toward it in calm air, for
   both gliders, on open mown grass. Flies the best few ways to stretch the glide toward every barrel: turns begun early or a little later, gentle
   or firm, the bar in by several amounts, and held off low down. Where the woods stop many of them (the Falcon's 90 degrees left, past the corner of
   the field), the others may end shorter.
   Run: npm run barrels. A failure says by how much to move the barrel (BARRELS in src/world/worlds/hills-ground.js). Needs three (npm install). */
'use strict';
const { spawn } = require('child_process');
const GLIDERS = ['alpha', 'falcon'],
  ANGLES = [-90, -45, 0, 45, 90];

function part(key, half) {
  global.SW_FEATURES = { trainingHills: true, launchStance: true };
  const H = require('./harness.cjs')(require('path').join(__dirname, '..'), 3, true);
  let failed = 0;
  const check = (what, ok, got) => {
    if (!ok) failed++;
    console.log(`${ok ? 'ok   ' : 'FAIL '}${key}: ${what}${ok ? '' : ` (got ${JSON.stringify(got)})`}`);
  };
  H.run(`store.set('mode', 'free'); mode = 'free'; store.set('windLevel', '0'); wind.level = 0; store.set('hill', 'big');
    E.loadWorld('hills'); worldKey = 'hills'; E.liftAt = () => 0; applyGlider('${key}');
    // One flight toward barrel B. Returns how many feet short of it the glider touched the ground.
    var trees = 0;
    var toward = (B, from, firm, pull, hold) => {
      resetRun(); state = 'ready'; for (let i = 0; i < 60; i++) updateLaunchWind(1 / 60); S.lA = S.lB = 0; startLaunch();
      const high = () => S.pos.y - E.groundAt(S.pos.x, S.pos.z) - SW.hillFlight.WHEELS;
      for (let n = 0; n < 3600; n++) {
        const dt = 1 / 60;
        input.roll = state === 'launch' ? clamp(-S.lB / 10, -1, 1) : 0; // (a clean launch: nose and wings held level)
        input.pitch = state === 'launch' ? SW.launchStance.need() : high() < 1 ? hold : pull;
        if (state === 'flying' && S.airT > from && high() > 0.65) {
          let off = Math.atan2(B.x - S.pos.x, S.pos.z - B.z) - Math.atan2(S.vdir.x, -S.vdir.z); off -= Math.round(off / (2 * Math.PI)) * 2 * Math.PI;
          axes(); input.roll = clamp((clamp(off * 1.6, -0.6 * firm, 0.6 * firm) - Math.atan2(-_r.y, _u.y)) * 2.5 + off * 0.8, -firm, firm);
        }
        wind.t += dt; E.update(dt, 0); updateLaunchWind(dt);
        if (state === 'launch') { stepLaunch(dt); continue; }
        step(dt); SW.hillFlight.low(dt);
        if (measureProx() < 0 && crashCause !== 'ground') { trees++; return NaN; }
        if (S.prox < 0) return Math.hypot(B.x - S.pos.x, B.z - S.pos.z) / 0.3048;
      }
      return NaN;
    };`);
  for (const angle of ANGLES.filter((a, i) => i % 2 === half)) {
    const name = angle ? `${Math.abs(angle)} degrees ${angle < 0 ? 'left' : 'right'}` : 'middle';
    const { least, trees } =
      H.run(`(() => { const B = SW.hillsGround.barrels('${key}').find(b => b.angle === ${angle}), all = []; trees = 0;
      for (const from of ${angle ? '[1, 2.5]' : '[99]'}) for (const firm of ${angle ? '[0.5, 1]' : '[1]'}) for (const pull of [0.12, 0.2, 0.28, 0.36]) for (const hold of [null, -0.4])
        all.push(toward(B, from, firm, pull, hold === null ? pull : hold));
      return { least: Math.min(...all.filter(d => d === d)), trees }; })()`);
    check(`${name}: 10 ft past the longest glide`, least > 6 && (least < 14 || trees > 8), { least, trees });
    const at = H.run(
      `(() => { const G = SW.hillsGround, B = G.barrels('${key}').find(b => b.angle === ${angle}); return [G.mown(B.x, B.z), G.open(B.x, B.z), G.toRoad(B.x, B.z)]; })()`
    );
    check(`${name}: on mown grass, clear of the woods and the road`, at[0] > 0.8 && at[1] > 2 && at[2] > 3, at);
  }
  if (!half) {
    // Run into, a barrel falls over and the next flight has it back
    const tip = H.run(`(() => { resetRun(); const B = SW.hillsGround.barrels('${key}')[2], drum = [];
      E.scene.traverse(o => { if (o.type === 'Group' && Math.hypot(o.position.x - B.x, o.position.z - B.z) < 0.01) drum.push(o); });
      const up = drum[0].quaternion.w; state = 'flying'; S.vel.set(0, 0, -6); S.pos.set(B.x, E.groundAt(B.x, B.z) + 2, B.z);
      for (let i = 0; i < 120; i++) E.update(1 / 60);
      const fell = drum[0].quaternion.w, went = state; resetRun(); return { found: drum.length, up, fell, went, again: drum[0].quaternion.w }; })()`);
    check(
      'run into, it falls over, and stands again for the next flight',
      tip.found === 1 && tip.up === 1 && tip.fell < 0.75 && tip.again === 1,
      tip
    );
  }
  check('no errors', !H.errors.length, H.errors);
  process.exit(failed ? 1 : 0);
}

const [key, half] = process.argv.slice(2);
if (key) part(key, +half);
else
  for (const g of GLIDERS)
    for (const h of [0, 1])
      spawn(process.execPath, [__filename, g, h], { stdio: 'inherit' }).on('exit', code => {
        if (code) process.exitCode = 1;
      });
