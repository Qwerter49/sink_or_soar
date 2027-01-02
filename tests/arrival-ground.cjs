// The flight in on a trip (src/scenes/alps-arrival.js) goes far faster than the ground is otherwise built, so the ground is made ahead of its camera
// (readyFor in src/world/terrain-tiles.js). On a phone that needs 10 ms for a piece of it, at every place with a flight in:
//   finished  from the first picture to the last the ground is as fine as it will get
//   short     the wait before the first picture is at most WAIT ms of work
//   after     when the scene is over, the rest round the launch is built as always
// Usage: npm install, then: node tests/arrival-ground.cjs [world ...]
'use strict';
global.SW_FEATURES = { jungfrau: true, rio: true, moab: true, valle: true, dolomites: true }; // (behind DEV switches: docs/DEV-ONLY.md)
const PIECE = 10, // ms: what a piece takes on the slowed phone of docs/HOSTING-AND-STORAGE.md
  WAIT = 1300;
const H = require('./page.cjs').open({ phone: true });
// A clock of its own: 33 ms a frame, PIECE for each piece made, and a little for every look at it
let clock = 1e6,
  bad = 0;
performance.now = () => (clock += 0.02);
global.passed = ms => (clock += ms);
const check = (what, ok, got) => {
  if (!ok) bad++;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${what} (${got})`);
};
H.run(`
  var arrived = false;
  E.camera.aspect = 844 / 390;
  E.camera.updateProjectionMatrix();
  SW.gfx.render = () => E.completeView();
  const made = E.readyFor;
  E.readyFor = cam => {
    const done = made(cam);
    if (!done) passed(${PIECE});
    return done;
  };
  function flyIn() {
    const A = SW.alpsArrival, t0 = performance.now(), out = { frames: 0, late: 0, worst: 0 };
    A.open(() => {});
    out.wait = performance.now() - t0;
    while (A.on()) {
      passed(33);
      A.frame(0, 0.033);
      if (!A.on()) break;
      const { position: p } = E.camera, s = E.world.start, look = new V3(s.x - p.x, 0, s.z - p.z).normalize();
      out.end = { deep: p.y - E.groundAt(p.x, p.z), facing: look.dot(E.camera.getWorldDirection(new V3())) };
      out.frames++;
      const { late } = E.tiles.stats();
      if (late) out.late++;
      out.worst = Math.max(out.worst, late);
    }
    for (let i = 0; i < 4000; i++) {
      passed(16);
      E.update(0.016);
      E.completeView();
      const s = E.tiles.stats();
      if (i > 10 && !s.late && !s.queued && !s.bare) break;
      out.after = i;
    }
    return out;
  }`);
(async () => {
  for (const key of process.argv[2] ? process.argv.slice(2) : ['moab', 'rio', 'penon', 'rodella', 'niederhorn']) {
    H.run(`arrived = false; if (worldKey !== '${key}') switchWorld('${key}'); ensureWorld(() => (arrived = true))`);
    for (let i = 0; i < 60 && !H.run('arrived'); i++) await H.wait(0.5);
    const r = H.run(`flyIn()`);
    check(
      `${key}: the ground is finished in every picture`,
      r.frames > 700 && !r.late,
      `${r.late} of ${r.frames} not, ${r.worst} pieces at worst`
    );
    if (key === 'moab') {
      // (the owner: it ends facing the launch cliff, not on top of it looking at the valley)
      const { deep, facing } = r.end;
      check(
        'moab: it ends outside the cliff, looking at the launch',
        deep > 150 && facing > 0.9,
        `${Math.round(deep)} m over the ground, ${facing.toFixed(2)}`
      );
    }
    check(`${key}: a short wait`, r.wait < WAIT, `${Math.round(r.wait)} ms`);
    check(`${key}: building goes on after it`, r.after < 3000, `${r.after} pictures`);
  }
  process.exit(bad ? 1 : 0);
})();
