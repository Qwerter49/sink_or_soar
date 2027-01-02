/* A glider that hits something up in the air and falls (src/render/crash-fall.js), as strips of small pictures, the time written on every picture.
   Run: xvfb-run -a node crash-fall.cjs <game folder> <picture folder> [hits=cliff,tree,house] [view=game,side,near] [world=lookout] [glider=falcon] [v=14]
          [times=0,0.4,...] [px=400x260] [level=ultra] [probe=1: no pictures, only where it goes]
     hits   cliff: nose first into the steepest wall near the launch;  wing: along that wall, a wingtip hits;  top: into it just below its edge;
            tree: into a treetop;  house: into the nearest house or pylon;  hard: the cliff at 27 m/s
     near   close on the pilot, from away from the wall
   Uses: playtest.cjs, crash-places.js. */
'use strict';
const path = require('path'),
  fs = require('fs'),
  { createCanvas, loadImage } = require('@napi-rs/canvas'),
  { start } = require('./playtest.cjs');
const [root, out, ...words] = process.argv.slice(2),
  opt = Object.assign({ hits: 'cliff,wing,top,tree,house,hard', view: 'game', world: 'lookout', glider: 'falcon', v: '14', times: '0.1,0.5,0.9,1.3,1.8,2.4,3.2,4.2,5.5,7.5', px: '400x260', probe: '', level: '' }, Object.fromEntries(words.map(w => w.split('=')))), // prettier-ignore
  [W, H] = opt.px.split('x').map(Number),
  TIMES = opt.times.split(',').map(Number);

const P = start({
  root,
  out,
  width: W,
  height: H,
  ...(opt.level ? { gfx: 'full', level: opt.level } : {}),
  saved: { glider: opt.glider, windLevel: 1, world: opt.world }
});
if (P.errors.length) console.log('Scripts that failed to load:\n' + P.errors.join('\n'));
P.tick(0.5);
P.run("menuPage('home')");
P.run(fs.readFileSync(path.join(__dirname, 'crash-places.js'), 'utf8'));

const VIEWS = {
  game: () => undefined,
  side: () => ({ at: [9, 2, 4], look: [0, -0.5, 0], fov: 50 }),
  near: () => {
    const { b, o } = P.run(`(() => { glider.updateMatrixWorld(true); const b = body.getWorldPosition(new V3()), o = SW.crashFall.out(b, new V3()); return { b: b.toArray(), o: o.toArray() }; })()`); // prettier-ignore
    return { world: true, at: [b[0] + o[0] * 4.5, b[1] + 1.2, b[2] + o[2] * 4.5], look: b, fov: 45 };
  }
};
(async () => {
  for (const hit of opt.hits.split(','))
    for (const view of opt.view.split(',')) {
      P.run(`mode = 'free'; E.setMode('free'); menu.hidden = true; result.hidden = true; beginCountdown();`);
      P.tick(1);
      const place = P.run(`crashPlaces.fly('${hit}', ${+opt.v})`);
      if (!place) {
        console.log(`${hit}: no such place here`);
        continue;
      }
      P.tick(8, "state !== 'flying'");
      console.log(`${hit}: ${P.run('state + " " + crashCause + ", tier " + S.crashTier')} at ${P.run('S.vel.length().toFixed(0)')} m/s`);
      const files = [],
        from = P.run('glider.position.clone()');
      let t = 0;
      for (const to of TIMES) {
        P.tick(to - t);
        t = to;
        const g = P.run('({ y: glider.position.y, agl: glider.position.y - E.groundAt(glider.position.x, glider.position.z), falling: CRASH.falling, fell: CRASH.fell, res: !result.hidden })'); // prettier-ignore
        const label = `${to} s  ${(from.y - g.y).toFixed(0)} m down, ${g.agl.toFixed(1)} over ground${g.falling ? '' : ', still'}${g.res ? ', result' : ''}`;
        if (opt.probe) console.log('  ' + label);
        else files.push([P.shot(`${hit}-${view}-${to}`, VIEWS[view]()), label]);
      }
      console.log(`  at rest after ${P.run('CRASH.fell.toFixed(1)')} s`);
      if (!opt.probe) await sheet(files, `${opt.world}-${hit}-${view}`);
      P.tick(6);
    }
})();
async function sheet(files, name) {
  const cols = Math.min(files.length, 5),
    cv = createCanvas(cols * W, Math.ceil(files.length / cols) * H),
    c = cv.getContext('2d');
  for (let i = 0; i < files.length; i++) {
    const x = (i % cols) * W,
      y = Math.floor(i / cols) * H;
    c.drawImage(await loadImage(files[i][0]), x, y, W, H);
    fs.unlinkSync(files[i][0]);
    c.fillStyle = 'rgba(0,0,0,0.55)';
    c.fillRect(x, y, W, 18);
    c.fillStyle = '#fff';
    c.font = '13px sans-serif';
    c.fillText(files[i][1], x + 5, y + 13);
  }
  const file = path.join(out, name + '.jpg');
  fs.writeFileSync(file, cv.toBuffer('image/jpeg', 85));
  console.log(file);
}
