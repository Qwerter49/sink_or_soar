// Temporary: does the Arcade load, build each of its worlds and fly, with the files it shares with the simulator?
'use strict';
const path = require('path'), { spawnSync } = require('child_process');
const world = process.argv[2];
if (!world) { let bad = 0; for (const w of ['birg', 'streif', 'mystery']) bad += spawnSync(process.execPath, [__filename, w], { stdio: 'inherit' }).status ? 1 : 0; process.exit(bad ? 1 : 0); }
const P = require('./page.cjs').open({ root: path.join(__dirname, '../arcade'), phone: false, saved: { world, gfx: 'ultra' } });
(async () => {
  await P.wait(3);
  console.log(world, 'state', P.run('state'), 'world', P.run('E.world && E.world.key'), 'quality', P.run('SW.gfx.quality'), 'errors', JSON.stringify(P.errors.map(e => String(e.stack || e).slice(0, 400))));
  P.run(`document.querySelector('#btnStart, #btnFly, #btnLaunch, .btn.start') && 0`);
  await P.click('LAUNCH');
  const seen = new Set();
  for (let i = 0; i < 40; i++) { await P.wait(0.5); seen.add(P.run('state')); }
  console.log(world, 'states', [...seen].join(' > '), 'draws', P.draws, 'errors', JSON.stringify(P.errors.map(e => String(e.stack || e).slice(0, 400))));
  process.exit(P.errors.length || !seen.has('flying') ? 1 : 0);
})().catch(e => { console.error(world, e.stack); process.exit(1); });
