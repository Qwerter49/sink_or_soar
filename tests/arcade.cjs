/* The Arcade is the same as on main: work on the simulator must not change it (the owner's rule, docs/DESIGN-NOTES.md). It loads some of the
   simulator's own files (arcade/index.html lists them), so a change to one of those can reach it.
   Each of its worlds is flown for 20 seconds, on Low and on High graphics, on a stand-in page without a graphics chip. What is compared with
   tests/golden/arcade.json: the flight (place and speed every 2 s), the light, the haze, how many things of each kind and color there are, the
   sharpness of the picture and the shadows, and the texts of its buttons.
   Run: node tests/arcade.cjs                       compares
        node tests/arcade.cjs <root> --update       writes the golden file from the game in <root>. Only from main, when main's own Arcade changed:
                                                    git worktree add ../main-copy main, then --update from there
   Uses: page.cjs, three (npm install). */
'use strict';
const fs = require('fs'),
  path = require('path'),
  [root = path.join(__dirname, '..'), flag] = process.argv.slice(2),
  GOLDEN = path.join(__dirname, 'golden', 'arcade.json');
const P = require('./page.cjs').open({ root: path.join(root, 'arcade'), saved: { flights: 3 } });

P.run(`
  // Random numbers in a fixed order, the same for every run
  var seeded = n => { let a = n >>> 0; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  var rounded = v => (typeof v === 'number' ? +v.toPrecision(9) : v);
  // The flight: a run or a start in the air, then a slow weave
  var flyIn = world => { seeded(5); if (!E.world || E.world.key !== world) E.loadWorld(world); mode = 'free'; E.setMode && E.setMode('free'); resetRun(); state = 'flying';
    const way = [];
    for (let i = 0; i < 1200; i++) { input.roll = 0.5 * Math.sin(i / 90); input.pitch = 0.2 * Math.sin(i / 130); wind.t += 1 / 60; E.update(1 / 60);
      if (state === 'flying') step(1 / 60);
      if (i % 120 === 0) way.push([...S.pos.toArray(), S.v].map(rounded)); }
    return way; };
  // What the picture is made of
  var pictureOf = () => { const n = {}, lights = [];
    E.scene.traverse(o => { if (o.isLight) lights.push([o.type, o.color.getHex(), rounded(o.intensity)]);
      for (const m of [].concat(o.material || [])) { const k = [o.type, m.type, m.color ? m.color.getHexString() : '', o.visible].join(' '); n[k] = (n[k] || 0) + 1; } });
    const f = E.scene.fog, sun = E.sun || {};
    return { things: n, lights, haze: f && [f.color.getHex(), rounded(f.near || 0), rounded(f.far || 0), rounded(f.density || 0)],
      shadows: sun.shadow ? [sun.shadow.mapSize.x, sun.castShadow] : null, sharp: E.renderer.getPixelRatio ? E.renderer.getPixelRatio() : null }; };`);

const now = {
  buttons: P.run(`[...document.querySelectorAll('button')].map(b => b.textContent.trim()).filter(Boolean).sort()`),
  worlds: {}
};
for (const world of P.run('Object.keys(SW.worlds)'))
  for (const level of ['low', 'high']) {
    const at = `${world}, ${level}`;
    try {
      P.run(`SW.gfx.setQuality('${level}')`);
      now.worlds[at] = { flight: P.run(`flyIn('${world}')`), look: P.run('pictureOf()') };
    } catch (e) {
      now.worlds[at] = { stopped: e.message };
    }
  }

const plain = JSON.parse(JSON.stringify(now));
if (flag === '--update') {
  fs.writeFileSync(GOLDEN, JSON.stringify(plain, null, 1) + '\n');
  console.log('written:', GOLDEN);
  process.exit(0);
}
const golden = JSON.parse(fs.readFileSync(GOLDEN, 'utf8'));
let bad = 0;
const check = (what, is, was) => {
  const same = JSON.stringify(is) === JSON.stringify(was);
  if (!same) bad++;
  console.log(
    `${same ? 'ok  ' : 'BAD '} ${what}${same ? '' : `\n     now  ${JSON.stringify(is).slice(0, 300)}\n     main ${JSON.stringify(was).slice(0, 300)}`}`
  );
};
check('the buttons', plain.buttons, golden.buttons);
for (const at in golden.worlds)
  for (const part in golden.worlds[at]) check(`${at}: the ${part}`, plain.worlds[at][part], golden.worlds[at][part]);
check('no errors on the way', P.errors.length, 0);
if (bad) console.log('The Arcade is not as on main. Leave the files it loads alone (arcade/index.html), or give it exactly what it had.');
process.exit(bad ? 1 : 0);
