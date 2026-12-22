/* Launch angles: for each glider and wind, the nose angle (deg, + = up), airspeed, height over the ground and the closest the wing comes to
   the ground over the first 3.5 s after leaving the ramp, hands off and with a small push out (push out held 0.3 s from 1.5 s).
   Run: xvfb-run -a node launchangle.cjs <game folder> <picture folder> [lookout | hensons] [pictures]
   With 'pictures', side pictures of the run and the first 3 s are saved for the Falcon in each wind.
   Uses: playtest.cjs, look.cjs. */
'use strict';
const { start } = require('./playtest.cjs'),
  { launch, SIDE } = require('./look.cjs');
const [root, out, world = 'lookout', pics] = process.argv.slice(2);
const P = start({ root, out, saved: { glider: 'falcon', windLevel: 0, world } });
if (P.errors.length) console.log('Scripts that failed to load:\n' + P.errors.join('\n'));
P.tick(0.5);
P.run("menuPage('home')");
const nose = () => P.run('(() => { const f = new THREE.Vector3(0, 0, -1).applyQuaternion(S.q); return Math.asin(f.y) / DEG; })()');
const WN = ['none', 'weak', 'medium', 'high'];
console.log(
  world +
    ': glider, wind, push | nose at lift-off, deepest nose, nose at 1 s / 2 s / 3 s | airspeed min..at 3 s (mph) | height lost below the lip, lowest clearance (m)'
);
for (const g of ['falcon', 'sport', 'rx'])
  for (const w of [0, 1, 2, 3])
    for (const push of [false, true]) {
      const shots = pics && g === 'falcon' && !push;
      let res = '';
      for (let tries = 0; tries < 4 && res !== 'flying'; tries++) {
        // (the scripted run sometimes loses a wing in a gusty crosswind: try again, as a player would)
        P.run(
          `store.set('windLevel', '${w}'); applyGlider('${g}'); mode = 'free'; E.setMode('free'); menu.hidden = true; result.hidden = true; beginCountdown();`
        );
        P.tick(1.5);
        res = launch(P, i => shots && i === 25 && P.shot(`launch-${world}-${WN[w]}-run`, SIDE));
      }
      if (res !== 'flying') {
        console.log(g, WN[w], push ? 'push' : 'hands off', '| ' + res);
        continue;
      }
      const y0 = P.run('S.pos.y'),
        a0 = nose();
      let deepest = a0,
        vmin = 99,
        lost = 0,
        clear = 99;
      const at = [];
      for (let f = 1; f <= 210; f++) {
        if (push && f === 90) P.down('ArrowUp');
        if (push && f === 108) P.up('ArrowUp');
        P.tick(1 / 60);
        if (P.run('state') !== 'flying') break;
        const a = nose();
        deepest = Math.min(deepest, a);
        vmin = Math.min(vmin, P.run('S.v'));
        lost = Math.max(lost, y0 - P.run('S.pos.y'));
        clear = Math.min(clear, P.run('S.pos.y - 1.95 - E.groundAt(S.pos.x, S.pos.z)'));
        if (f % 60 === 0) at.push(a.toFixed(0));
        if (shots && (f === 30 || f === 90 || f === 180)) P.shot(`launch-${world}-${WN[w]}-${(f / 60).toFixed(1)}s`, SIDE);
      }
      const mph = v => (v * 2.237).toFixed(0);
      console.log(
        [g, WN[w], push ? 'push' : 'hands off'].join(' ').padEnd(24),
        '|',
        a0.toFixed(0),
        deepest.toFixed(0),
        at.join(' / '),
        '|',
        mph(vmin) + '..' + mph(P.run('S.v')),
        '|',
        lost.toFixed(1),
        clear.toFixed(1),
        P.run('state') !== 'flying' ? '| ' + P.run("state + ' ' + crashCause") : ''
      );
    }
