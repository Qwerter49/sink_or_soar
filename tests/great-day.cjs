/* The scene of a great flying day (src/scenes/great-day.js): the stunt pilot skims the ramp without touching it and keeps clear of trees and of the other pilots,
   loops once and banks to 160 degrees both ways; the three in the lift hang 50 to 100 ft over the launch at about 3 mph; you walk clear of the gliders that
   stand there; and leaving it puts everything back as it was.
   Run: node tests/great-day.cjs
   Uses: page.cjs, three (npm install). What it can't show: how it looks (tests/playtest/great-day.cjs takes the pictures). */
'use strict';
let failed = 0;
function check(what, ok, got) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok ? '' : ` (got ${JSON.stringify(got)})`}`);
}

async function main() {
  const P = require('./page.cjs').open({ saved: { flights: 3, world: 'hensons', mode: 'comp', glider: 'falcon', windLevel: 3 } });
  const wind = P.run('wind.level');
  P.run("$('btnGreatDay').click()");
  await P.wait(60, "state === 'show'");
  await P.wait(0.5);
  check('the button on the DEV screen opens it at Lookout', P.run("state === 'show' && E.world.key === 'lookout'"), P.run('state'));
  check(
    'only its own two buttons are on the screen',
    P.run("$('hud').hidden && $('menu').hidden && $('devScreen').hidden && !$('show').hidden")
  );
  check(
    'three pilots and the stunt pilot fly, two gliders stand there, and yours is away',
    P.run(
      'SW.rivals.list.filter(r => r.mesh.visible).length === 4 && SW.parked.list.filter(g => g.mesh.visible).length === 2 && !glider.visible'
    )
  );

  // The flights, from the script itself
  const F = P.run(`(() => {
    const F = SW.showFlights, stunt = F.stunt(), at = SW.greatDay.lip, a = F.pose(), b = F.pose(), v = new V3(), up = new V3(), q = new THREE.Quaternion(),
      out = { deck: 9, trees: 99, apart: 99, right: 0, left: 0, jump: 0, over: 0, inLift: [] };
    for (let t = stunt.from; t < stunt.to; t += 1 / 30) {
      stunt.at(t, a);
      v.set(at.x + a.p[0], at.y + a.p[1], at.z + a.p[2]);
      if (t > -0.3 && t < 0.4) out.deck = Math.min(out.deck, v.y - E.groundAt(v.x, v.z));
      else out.trees = Math.min(out.trees, E.treeClear(v), E.boxClear(v));
      for (const p of F.parked) for (let lap = 0; lap < 5; lap++) {
        p.at(t - stunt.from + lap * SW.greatDay.LAP, b);
        out.apart = Math.min(out.apart, Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]));
      }
      q.set(...a.q).normalize();
      up.set(0, 1, 0).applyQuaternion(q);
      const right = new V3(1, 0, 0).applyQuaternion(q), bank = Math.atan2(-right.y, up.y) * 180 / Math.PI;
      if (t > 3 && t < 8 && up.y < -0.95) out.over++;
      if (t > 9) { out.right = Math.max(out.right, bank); out.left = Math.min(out.left, bank); }
      stunt.at(t + 1 / 30, b);
      out.jump = Math.max(out.jump, q.angleTo(new THREE.Quaternion(...b.q).normalize()) * 30 * 180 / Math.PI);
    }
    for (const p of F.parked) {
      const one = { low: 999, high: 0, mph: 0, bank: 0 };
      for (let t = 0; t < 400; t += 0.25) {
        p.at(t, a);
        p.at(t + 0.1, b);
        const ft = (at.y + a.p[1] - E.groundAt(at.x - 22, at.z + 12)) / 0.3048;
        one.low = Math.min(one.low, ft);
        one.high = Math.max(one.high, ft);
        one.mph = Math.max(one.mph, Math.hypot(b.p[0] - a.p[0], b.p[2] - a.p[2]) / 0.1 / 0.44704);
      }
      out.inLift.push(one);
    }
    return out;
  })()`);
  check(
    'the stunt pilot passes the ramp 2.3 to 2.8 m over it by the hang point (the body is 2.1 m lower)',
    F.deck > 2.3 && F.deck < 2.8,
    F.deck
  );
  check('the rest of the way he is over 5 m from trees, buildings and the rock', F.trees > 5, F.trees);
  check('he stays over 25 m from the others, on any lap', F.apart > 25, F.apart);
  check('he goes over the top in the loop', F.over > 3, F.over);
  check('the two wingovers bank about 160 degrees, one to each side', F.right > 152 && F.right < 168 && F.left < -152 && F.left > -168, [
    F.right,
    F.left
  ]);
  check('nothing jerks: he never turns over 200 degrees a second', F.jump < 200, F.jump);
  check(
    'the three in the lift stay 50 to 100 ft over the launch, at 4 mph or less',
    F.inLift.every(o => o.low >= 50 && o.high <= 100 && o.mph < 4),
    F.inLift
  );

  // Your walk, and everything at any second of two laps
  const W = P.run(`(() => {
    const G = SW.greatDay, out = { bad: 0, near: 99, low: 99 };
    for (let s = 0; s < 2 * G.LAP; s += 0.5) {
      G.now = s;
      G.frame(s * 1000, 1 / 60);
      if (![...camera.position.toArray(), ...camera.quaternion.toArray(), camera.fov].every(Number.isFinite)) out.bad++;
      for (const g of SW.parked.list.slice(0, 2)) out.near = Math.min(out.near, Math.hypot(camera.position.x - g.mesh.position.x, camera.position.z - g.mesh.position.z));
      out.low = Math.min(out.low, camera.position.y - E.groundAt(camera.position.x, camera.position.z));
    }
    return out;
  })()`);
  check('the camera is somewhere at every second', !W.bad, W);
  check('you walk past the gliders, not through their middle, on your feet', W.near > 2.5 && W.low > 1.5, W);

  P.run('SW.greatDay.close()');
  await P.wait(0.5);
  check('BACK leads to the main menu', P.run("state === 'menu' && $('show').hidden && !$('menu').hidden"));
  check(
    'and all is as before: the site, the flight type, the wind, your glider',
    P.run("worldKey === 'hensons' && mode === 'comp' && glider.visible && !SW.day.on") && P.run('wind.level') === wind,
    [P.run('worldKey'), P.run('mode'), P.run('wind.level'), wind]
  );
  check('nobody of the scene is left', P.run('!SW.rivals.list.some(r => r.mesh.visible) && !SW.parked.list.some(g => g.mesh.visible)'));
  console.log(failed ? `${failed} FAILED` : 'All good');
  process.exit(failed ? 1 : 0);
}
main();
