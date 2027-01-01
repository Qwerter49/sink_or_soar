/* Henson's Gap: what stands there (src/world/worlds/hensons-launch.js, hensons-site.js) leaves the ramp, the walk round the set-up area and the final glides free, and its own tasks and courses in career mode (src/modes/career-tasks.js, `site: 'hensons'`) come up there and only there, and can be done.
   Run: npm run hensons
   Uses: page.cjs, three (npm install). What it can't show: how it looks (tests/playtest/hensons.cjs), and how the courses fly. */
'use strict';
let failed = 0;
function check(what, ok, got) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok || got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
}

(async () => {
  const P = require('./page.cjs').open({
    saved: { flights: 3, world: 'lookout', mode: 'free', glider: 'sport', dayWeather: 'steady', callsign: 'Test' }
  });
  const j = code => JSON.parse(P.run(`JSON.stringify(${code})`));
  // The cards that are due: read them all; returns which
  const read = async () => {
    const cards = [];
    for (let i = 0; i < 60 && P.run('SW.careerUi.open()'); i++) {
      const card = P.run('SW.career.card()');
      if (card && !cards.includes(card)) cards.push(card);
      P.run(`$('ccBtns').lastElementChild.click()`);
      await P.wait(1);
    }
    await P.wait(2);
    return cards;
  };
  const save = patch => P.run(`{ const s = SW.career.progress(); (${patch})(s); store.set('career', JSON.stringify(s)); }`);
  const tasks = () => j('SW.career.tasks().map(t => [t.key, t.name])');

  await P.click('#btnCareer');
  await P.wait(2);
  P.run(`SW.careerUi.page('dev')`);
  P.run(`document.querySelector('[data-act="jump:free"]').click()`);
  await P.wait(2);
  await read();
  const DONE = `for (const k of ['thermal', 'ridge', 'thousand', 'base', 'hills', 'hgSouth', 'hgDunlap']) s.done[k] = 1; s.seen.xc = 1`;
  save(`s => { ${DONE} }`);
  let keys = tasks().map(t => t[0]);
  check('at Lookout none of Henson’s tasks', keys.includes('sand') && !keys.some(k => /hensons|^hg/.test(k)), keys);

  save(`s => { Object.assign(s, { hensons: 1, site: 'hensons', siteDay: s.day }); s.seen.hensons = 1; }`);
  P.run('SW.careerUi.fly()');
  for (let i = 0; i < 40 && P.run('E.world.key') !== 'hensons'; i++) await P.wait(1);
  await P.wait(2);
  const cards = await read();
  check('you are there', P.run('E.world.key + state') === 'hensonssetup', P.run('E.world.key + " " + state'));
  const talk = P.run(`SW.chalk.pages('hensons').map(p => p.who + (p.html.includes('<svg') ? '' : ' no board'))`);
  check('and Greg draws you the site', !!P.run('SW.career.look().seen.talk_hensons') && talk.join() === 'greg,greg,greg,greg,greg', [
    cards,
    talk
  ]);

  /* ---------- Tasks ---------- */
  const list = tasks();
  keys = list.map(t => t[0]);
  check(
    'its own tasks, and none of Lookout’s',
    ['hgUpper', 'hgLow', 'hgNorth', 'hgFar', 'course.hensons.xc'].every(k => keys.includes(k)) &&
      !keys.some(k => ['sand', 'canyon', 'gazebo', 'course.xc'].includes(k)),
    keys
  );
  check('its course has its own name', /Valley loop/i.test(list[keys.indexOf('course.hensons.xc')][1]), list);
  P.run(
    `SW.careerUi.page('tasks'); document.querySelector('[data-act="course:xc"]') && document.querySelector('[data-act="course:xc"]').click()`
  );
  check('picking it puts up Henson’s turnpoints', P.run(`SW.wingman.solo() === 'xc' && SW.xc.points[1].name === 'VALLEY SOUTH'`), j('SW.xc.points.map(p => p.name)')); // prettier-ignore
  await read();

  const all = P.run(`SW.careerTasks.OPEN.every(t => !t.site || SW.worlds[t.site])`);
  check('every task’s site is a real one', all);
  // A flight in steps: up, down to 600 ft over the field, up 320 ft, over the far rim
  P.run(`{ const T = SW.careerTasks, lz = E.world.lz, y0 = E.groundAt(lz.x, lz.z), at = (x, y, z) => { S.pos.set(x, y, z); S.airT += 20; T.step(0.1); };
    T.reset(); S.airT = 1; S.agl = 200; S.upright = false;
    at(0, 760, -400); at(0, y0 + 260, -1200); at(0, y0 + 400, -1200); globalThis._no = T.sum('landed', 'perfect').lowSave;
    at(0, y0 + 180, -1300); at(0, y0 + 280, -1300); globalThis._yes = T.sum('landed', 'perfect').lowSave;
    const far = E.world.places.hgFar; at(far.x + 100, 900, far.z); }`);
  check('a climb from higher up is no low save, one from 600 ft is', P.run('!_no && _yes'));
  check('flying over the far rim counts', P.run(`SW.careerTasks.sum('landed').seen.hgFar === true`));
  check(
    'the two strips are told apart',
    P.run(`(() => { const at = ([x, z]) => [x + 58, z + 25], w = E.world, [a, b] = SW.hensonsLZ.edge.map(at), m = [(a[0] + b[0]) / 2 + 15, (a[1] + b[1]) / 2 - 5];
      return w.stripAt(...m) === 'upper' && w.stripAt(w.lz.x, w.lz.z) === 'lower' && w.stripAt(0, 40) === ''; })()`)
  );

  /* ---------- Places ---------- */
  const both = j(`[SW.worlds.lookout.sights, SW.worlds.hensons.sights].map(l => l.map(p => p.key))`);
  check('over 20 places, with keys of their own', both[1].length >= 20 && new Set(both.flat()).size === both.flat().length, both[1]);

  /* ---------- What is built ---------- */
  const near = (x, up, z) =>
    P.run(`{ const p = new V3(${x}, E.groundAt(${x}, ${z}) + ${up}, ${z}); Math.min(E.boxClear(p), E.cableClear(p)) }`);
  const van = j('E.world.setup.van'); // (tests run without the van itself: page.cjs)
  check('the van’s place is free, 5 m all round', near(van.x, 1.2, van.z) > 5, [van, near(van.x, 1.2, van.z)]);
  check(
    '...and the ground there is nearly level',
    P.run(`(() => { const v = E.world.setup.van, g = k => E.groundAt(v.x + 3 * k * Math.cos(v.yaw), v.z - 3 * k * Math.sin(v.yaw)); return Math.abs(g(1) - g(-1)) < 1.4; })()`) // prettier-ignore
  );
  // Walk everywhere from where you stand, in half metres, with the other pilots' gliders all there
  const walked = j(`(() => {
    const { you, boxes, rigs, van, glider } = E.world.setup, k = (x, z) => x + ',' + z, seen = new Set([k(you.x, you.z)]), todo = [[you.x, you.z]],
      ends = { clubhouse: [-22, 46.5], ramp: [0, 34], van: [van.x, van.z - 2], glider: [glider.x, glider.z + 3.5], picnic: [-37.6, 48], burnside: [82, 40],
        ...Object.fromEntries(boxes.map(b => [b.name, [b.x, b.z - 5]])), ...Object.fromEntries(rigs.map((r, i) => ['rig' + i, [r.x + 1.5, r.z + 2]])) },
      near = Object.fromEntries(Object.keys(ends).map(e => [e, 1e9]));
    while (todo.length) {
      const [x, z] = todo.pop();
      for (const e in ends) near[e] = Math.min(near[e], Math.hypot(x - ends[e][0], z - ends[e][1]));
      for (const [a, b] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) {
        const q = [x + a, z + b];
        if (!seen.has(k(...q)) && setupWalk.free(...q, { x, z })) { seen.add(k(...q)); todo.push(q); }
      }
    }
    return near; })()`);
  check(
    'you can walk to the clubhouse, the ramp, the van, Burnside, the boxes and every glider',
    Object.values(walked).every(d => d < 1.5),
    walked
  );
  // Trees: over the set-up area, but no trunk where a glider stands, comes out of a box or waits in line
  const shade = j(`(() => {
    const { glider, boxes, rigs, line, van } = E.world.setup, trunks = E.treeList().filter(t => Math.hypot(t.x, t.z - 55) < 60), out = [];
    const hit = (what, x, z, wide, back, front) => { for (const t of trunks) if (Math.abs(t.x - x) < wide && t.z - z < back && z - t.z < front) out.push([what, +t.x.toFixed(1), +t.z.toFixed(1)]); };
    hit('glider', glider.x, glider.z, 5.3, 1.8, 2.8);
    boxes.forEach(b => hit(b.name, b.glider.x, b.glider.z, 5.3, 1.8, 2.8));
    rigs.forEach((r, i) => hit('rig' + i, r.x, r.z, 5.3, 1.8, 2.8));
    line.forEach(([x, z], i) => i < 5 && hit('line' + i, x, z, 5.3, 2, 3));
    hit('van', van.x, van.z, 4, 1.6, 1.6);
    return { trunks: trunks.length, out }; })()`);
  check('it lies under trees, and no trunk stands in the way of a glider or the van', shade.trunks > 25 && !shade.out.length, shade);
  // Final glides at 7:1 to the target, both ways along the main strip, and to the upper strip from the south
  const clear =
    P.run(`(() => { const at = ([x, z]) => [x + 58, z + 25], w = E.world, [a, b] = SW.hensonsLZ.main.map(at), [n, s] = SW.hensonsLZ.edge.map(at), out = [];
    const glide = (x, z, dx, dz) => { let least = 1e9; const l = Math.hypot(dx, dz), y = E.groundAt(x, z);
      for (let d = 0; d < 450; d += 3) { const p = new V3(x + dx / l * d, y + 2 + d / 7, z + dz / l * d); least = Math.min(least, E.boxClear(p), E.cableClear(p)); }
      return +least.toFixed(1); };
    out.push(glide(w.lz.x, w.lz.z, a[0] - b[0], a[1] - b[1]), glide(w.lz.x, w.lz.z, b[0] - a[0], b[1] - a[1]));
    out.push(glide((n[0] + s[0]) / 2 + 15, (n[1] + s[1]) / 2 - 5, s[0] - n[0], s[1] - n[1]));
    return JSON.stringify(out); })()`);
  check(
    'the final glides are clear of everything built by 1.5 m or more',
    JSON.parse(clear).every(v => v > 1.5),
    clear
  );
  check('the power line can be flown into', P.run(`(() => { const t = E.world.sights.find(p => p.key === 'hg_wires'); let least = 1e9; for (let h = 5; h < 30; h += 0.5) least = Math.min(least, E.cableClear(new V3(t.x + 60, E.groundAt(t.x, t.z) + h, t.z - 20.6))); return least < 3; })()`)); // prettier-ignore
  /* ---------- The cliff (src/world/worlds/lookout-cliff.js) ---------- */
  const cliff = j(`(() => {
    const w = E.world, out = { n: 0, over: 0, step: 0, high: 0, trees: 0, deck: -1e9 };
    for (let x = -1400; x < 1340; x += 7) {
      let lo = 1e9, hi = -1e9;
      for (let z = -250; z < 420; z += 4) {
        out.step = Math.max(out.step, Math.abs(E.groundAt(x + 1, z) - E.groundAt(x, z)));
        const y = w.standing(x, z);
        if (y < -1e8) continue;
        out.n++;
        out.over = Math.max(out.over, E.sampleH(x, z) - y);
        out.high = Math.max(out.high, (w.standing(x, z + 2) - y) / 2);
      }
    }
    for (const t of E.treeList()) {
      const rise = Math.abs(w.standing(t.x, t.z + 2) - w.standing(t.x, t.z - 2)) / 4;
      if (rise > 1.6 && rise < 100) out.trees++;
    }
    for (let z = w.ramp.zEnd; z <= w.ramp.zTop; z++) for (const x of [-3, 0, 3]) if (w.standTop(x, z) > -1e8) out.deck = Math.max(out.deck, w.standing(x, z) - w.standTop(x, z));
    return out; })()`);
  check('the real cliff is there, with upright rock', cliff.n > 5000 && cliff.high > 3, cliff);
  check('the terrain grid stays under it', cliff.over < 0.3, cliff.over);
  check('no step in the ground where it begins and ends', cliff.step < 12, cliff.step);
  check('no tree on a rock face', cliff.trees < 5, cliff.trees);
  check('it stays under the boards of the ramp', cliff.deck > -50 && cliff.deck < 0, cliff.deck);
  check('no errors', !P.errors.length, P.errors);
  process.exit(failed ? 1 : 0);
})();
