/* Does the level editor still work with this build of the game? Run it after any change to the game's engine, sites or main loop, and to the
   editor itself: npm run editor (about half a minute). The Check workflow runs it on every push, so a build that breaks the editor shows there.
   It builds the editor and an edited game from this repo into a temporary folder and uses them in the stand-in page of tests/page.cjs (real
   scripts and three.js, no picture). The parts run side by side, each in a process of its own: a page needs the whole global scope.
     node level-editor/tests/editor.cjs           all parts
     node level-editor/tests/editor.cjs edit      one part (see PARTS)
   What it can't show: the picture, and real mouse and keys. For those open level-editor/ in a browser.
   Uses: tests/page.cjs, level-editor/tools/, three (npm install). Used by: package.json, .github/workflows/check.yml. */
'use strict';
const fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { spawn, execFileSync } = require('child_process');
const EDITOR = path.join(__dirname, '..'),
  ROOT = path.join(EDITOR, '..');

/* ---------- Helpers of the parts ---------- */
let bad = 0;
function ok(name, good, seen) {
  if (!good) bad++;
  console.log(`${good ? 'ok  ' : 'FAIL'} ${name}${good || seen === undefined ? '' : '  [' + JSON.stringify(seen) + ']'}`);
}
const near = (a, b, by) => Math.abs(a - b) <= by;
const open = (folder, o) => require(path.join(ROOT, 'tests/page.cjs')).open({ root: folder, phone: false, ...o });
async function openEditor(dir, o) {
  const P = open(path.join(dir, 'editor'), o);
  await P.wait(3, `!!(window.SOS_EDITOR && SOS_EDITOR.ready)`);
  if (!P.run(`!!(window.SOS_EDITOR && SOS_EDITOR.ready)`)) {
    // (needs.js names what is gone from the game)
    console.log('FAIL the editor opens\n' + (P.find('#edStop') ? P.text('#edStop') : P.errors.join('\n')));
    process.exit(1);
  }
  P.run(`var ED = window.SOS_EDITOR, SE = SW.siteEdits, W = () => SW.worlds[SE.site];`);
  P.run(`var place = (piece, x, z) => { ED.opt.piece = piece; return ED.place(x, z); };`);
  P.run(FINGERPRINT);
  P.run(FLY);
  return P;
}
/* What a site is made of, in a few numbers: heights and ground picture, what you can hit, everything drawn. Equal = the same site. */
const FINGERPRINT = `var fingerprint = () => {
  let sum = 0, n = 0;
  const add = v => { sum = (Math.imul(sum, 31) + Math.round(v * 1000)) | 0; n++; };
  const p = new THREE.Vector3();
  for (let x = -5000; x < 8000; x += 173) for (let z = -4000; z < 2500; z += 191) {
    add(E.gridH(x, z)); add(E.sampleH(x, z)); p.set(x, E.gridH(x, z) + 12, z); add(E.boxClear(p)); add(E.treeClear(p)); add(E.cableClear(p));
  }
  const s = E.siteParts();
  for (const b of s.boxes) add(b.x + b.z + b.y0 + b.y1);
  for (const t of s.trees) add(t.x + t.y + t.z);
  for (const v of s.ground.geometry.attributes.position.array) add(v);
  for (const v of s.ground.geometry.attributes.normal.array) add(v);
  for (const v of s.ground.geometry.attributes.color.array) add(v);
  return [sum, n, s.boxes.length, s.trees.length, s.cables.length, E.gates.length].join();
};`;
// Build the site again from a set point in the page's chance numbers (the sun's place is drawn from them).
const SAME_START = `{ let s = 1; Math.random = () => (s = (s * 48271) % 2147483647) / 2147483647; E.loadWorld('lookout'); } `;
// Fly for some seconds with a simple hand on the bar. air: stop after this long off the ground.
const FLY = `var fly = (seconds, air) => {
  const dt = 1 / 60;
  for (let t = 0; t < seconds; t += dt) {
    wind.t += dt; E.update(dt, 0); updateLaunchWind(dt);
    if (state === 'launch') { input.pitch = clamp(0.12 + S.lA / 12, -1, 1); input.roll = clamp(-S.lB / 10, -1, 1); stepLaunch(dt); }
    else if (state === 'flying') { input.roll = input.pitch = 0; step(dt); if (measureProx() < 0) return 'crash: ' + crashCause; if (S.airT > air) return 'air'; }
    else return state + ' ' + crashCause;
  }
  return 'timeout ' + state;
};
// (as a pilot does, it waits on the ramp until the line there says that the wind is good: a strong cross wind drops a wing however it is held)
var launch = () => {
  state = 'ready';
  for (let t = 0; t < 120 && !launchWindGrade()[1]; t += 1 / 60) { wind.t += 1 / 60; updateLaunchWind(1 / 60); }
  startLaunch(); return fly(20, 5);
};`;

/* The edits used to test a game: one of each kind that changes the site. (x, z: Lookout's valley floor) */
const EDITS = `
  place('foothill', -700, -1500);
  place('barn', -300, -1754);
  ED.tx('road', () => ED.add({ t: 'path', k: 'road', pts: [[200, -1700], [300, -1760], [420, -1700]], seed: 3 }));
  ED.tx('power line', () => ED.add({ t: 'path', k: SW.pieces.list.find(p => p.line && p.line.cable).key, pts: [[500, -1700], [700, -1700]], seed: 3 }));
  ED.tx('task', () => { for (const [n, z] of [[1, -900], [2, -1500]]) ED.add({ t: 'tp', n, name: 'TP ' + n, x: 0, z, rad: 250 }); });
`;

const PARTS = {
  /* The page, and the list of what the editor needs. */
  async page(dir) {
    const P = await openEditor(dir);
    ok('the editor opens', P.run('ED.ready'), P.errors);
    ok('it has all it needs from the game', !P.run('SW.editorNeeds.missing().length'), P.run('SW.editorNeeds.missing()'));
    P.run('var keep = E.setGates; delete E.setGates');
    ok('something gone from the game is named', P.run('SW.editorNeeds.missing().join()') === 'SW.engine.setGates');
    P.run('E.setGates = keep');
    ok(
      'Ultra graphics stay out of the editor',
      P.run(`!SW.ultra && quality === 'high' && !SW.gfx.levels().includes('ultra')`),
      P.run('quality')
    );

    // the list against the code, both ways
    const code = ['editor/editor.js', 'editor/needs.js', 'editor/pre.js', 'src/world/site-edits.js', 'src/world/site-pieces.js']
      .map(f => fs.readFileSync(path.join(EDITOR, f), 'utf8'))
      .join('\n')
      .replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
    const uses = name => new Set([...code.matchAll(new RegExp(`(?<![\\w.])${name}\\.([A-Za-z_]\\w*)`, 'g'))].map(m => m[1]));
    for (const [name, list] of [
      ['E', 'engine'],
      ['SW', 'shared']
    ]) {
      const listed = new Set(P.run(`SW.editorNeeds.${list}`).trim().split(/\s+/)),
        used = uses(name);
      const notListed = [...used].filter(n => !listed.has(n) && n !== 'siteEditsData'),
        notUsed = [...listed].filter(n => !used.has(n));
      ok(`every ${name}.<name> the editor uses is in needs.js`, !notListed.length, notListed);
      ok(`and needs.js lists no ${name}.<name> it does not use`, !notUsed.length, notUsed);
    }

    P.run(`store.set('world', 'hensons')`);
    ok('test flights stay out of the game’s saves', !P.store.has('groundhorny.world') && P.run(`store.get('world')`) === 'hensons');
    return P;
  },

  /* Changing Lookout, and undoing it. */
  async edit(dir) {
    const P = await openEditor(dir),
      R = P.run,
      before = R('fingerprint()');
    // ground: every way the game asks for the height gives the edited one
    const heights = `(() => { const [x, z] = [-700, -1500], s = E.siteParts(), g = s.near, a = Math.round((x - g.x0) / g.sx), b = Math.round((z - g.z0) / g.sz);
      const p = new THREE.Vector3(x, 0, z);
      return { hit: E.groundAt(x, z), sample: E.sampleH(x, z), drawn: SE.api.drawnH(x, z), world: W().height(x, z),
        picture: s.ground.geometry.attributes.position.getY(b * (g.gx + 1) + a), ridge: SW.ridgeLift.inst.lookout.sample(x, z).h }; })()`;
    const h0 = R(heights);
    const hill = R(`place('foothill', -700, -1500); SE.items[0].h`);
    const h1 = R(heights);
    for (const k of ['hit', 'sample', 'drawn', 'world', 'picture'])
      ok(`a hill raises the ground: ${k}`, h1[k] - h0[k] > hill * 0.6, [h0[k], h1[k], hill]);
    // (the ground drawn far away: the finest streamed piece there, at its point nearest the spot)
    const far = `(() => {
      const size = b => b.max.x - b.min.x, over = b => b && b.min.x <= 12000 && b.max.x > 12000 && b.min.z <= -3000 && b.max.z > -3000;
      const t = E.siteParts().group.children.filter(o => o.userData.sys && o.geometry && over(o.geometry.boundingBox)).sort((a, b) => size(a.geometry.boundingBox) - size(b.geometry.boundingBox))[0];
      const p = t.geometry.attributes.position; let best = 1e9, y = 0;
      for (let i = 0; i < p.count; i++) { const d = Math.hypot(p.getX(i) - 12000, p.getZ(i) + 3000); if (d < best) { best = d; y = p.getY(i); } }
      return y;
    })()`;
    R(`E.siteParts().tiles.settle()`); // (what the camera doesn't see is built later: here all of it at once)
    const f0 = R(far);
    R(`place('mountain', 12000, -3000); SE.items[1].h`);
    ok('far away it shows in the streamed ground', R(far) > f0 + 20, [f0, R(far)]);

    // things you can hit
    const at = (x, z, up) => `E.boxClear(new THREE.Vector3(${x}, E.groundAt(${x}, ${z}) + ${up}, ${z}))`;
    R(`place('barn', -300, -1754)`);
    ok('a placed barn is solid', R(at(-300, -1754, 2)) <= 0, R(at(-300, -1754, 2)));
    R(
      `var H = SE.parts.boxes.find(q => q.b.kind === 'chalet' && !q.b.fn && Math.hypot(q.x, q.z + 1500) < 4000), HX = H.x, HZ = H.z, HY = (H.y0 + H.y1) / 2;`
    );
    const inHouse = `E.boxClear(new THREE.Vector3(HX, HY, HZ))`;
    ok('a house of the site is solid', R(inHouse) <= 0, R(inHouse));
    R(`ED.setSel([ED.origOf(H.b)]); ED.del()`);
    ok('hidden, it is gone', R(inHouse) > 0, R(inHouse));
    const trees = R(
      `var T = SE.parts.trees.find(t => !SE.parts.trees.some(o => o !== t && Math.hypot(o.x - t.x, o.z - t.z) < 8)); SE.parts.trees.filter(t => t.t.y > -1e6).length`
    );
    R(
      `ED.setSel([]); ED.tx('cut', () => ED.add({ t: 'orig', tree: true, off: true, x: T.x, z: T.z, name: 'Tree', hw: 1, hd: 1, y0: 0, y1: 0 }))`
    );
    ok('one tree cut', R(`T.t.y < -1e6 && SE.parts.trees.filter(t => t.t.y > -1e6).length`) === trees - 1);
    ok(
      'every tree knows where it is drawn',
      R(
        `SE.parts.trees.every(t => { const m = t.im.userData.m0, o = t.k * 16; return Math.abs(m[o + 12] + t.im.position.x - t.x) < 0.1 && Math.abs(m[o + 14] + t.im.position.z - t.z) < 0.1; })`
      )
    );

    // lines
    R(
      `ED.tx('wire', () => ED.add({ t: 'path', k: SW.pieces.list.find(p => p.line && p.line.cable).key, pts: [[500, -1700], [700, -1700]], seed: 3 }))`
    );
    ok('a power line can be hit', R('E.siteParts().cables.length') > 0);
    for (const k of R(`SW.pieces.list.filter(p => p.line).map(p => p.key)`))
      R(`ED.tx('line', () => ED.add({ t: 'path', k: '${k}', pts: [[-100, -1900], [0, -1950], [100, -1900]], seed: 5 }))`);
    R(
      `ED.tx('all', () => { let i = 0; for (const q of SW.pieces.list) if (q.build) ED.add({ t: 'obj', k: q.key, x: -560 + (i % 10) * 45, z: -1900 + Math.floor(i++ / 10) * 45, r: 0.3, s: 1, c: q.tint }); })`
    );
    ok('every kind of piece and line can be placed', !P.errors.length, P.errors);
    R(
      `ED.tx('erase', () => ED.add({ t: 'wipe', x: 0, z: 100, rad: 120 })); ED.tx('lay', () => ED.add({ t: 'lay', x: 300, z: 100, rad: 90 }))`
    );

    // brushes
    R(
      `ED.tx('brush', () => { for (let i = -8; i < 8; i++) for (let j = -170; j < -155; j++) { SE.ground.set(i, j, 6); SE.forest.set(i, j, -1); SE.paint.set(i, j, 2); } })`
    );
    ok(
      'the brushes change ground, woods and colour',
      R('SE.clearAt(0, -1620) > 0.9 && SE.paintAt(0, -1620) === 2') && near(R('E.groundAt(0, -1620) - SE.baseH(0, -1620)'), 6, 0.1)
    );

    const found = R(`(() => { const F = ED.find().R; return Object.fromEntries(Object.entries(F).map(([k, l]) => [k, l.length])); })()`);
    ok('Find problems looks through the site', Object.values(found).reduce((a, b) => a + b, 0) > 0, found);

    // the panels
    for (const t of ['select', 'piece', 'line', 'ground', 'forest', 'paint', 'erase', 'task', 'gate', 'lift', 'find']) R(`ED.tool('${t}')`);
    R(`for (const it of SE.items.slice()) ED.setSel([it])`);
    await P.wait(0.3);
    ok('all tools and panels open', !P.errors.length, P.errors);

    const file = R('JSON.stringify(SE.toJSON())');
    R(`SE.fromJSON(JSON.parse(${JSON.stringify(file)}))`);
    ok('a file comes back as it was saved', R('JSON.stringify(SE.toJSON())') === file);
    R('SE.fromJSON(null); SE.refresh([[-2e4, -2e4, 2e4, 2e4]]); ');
    ok('with the edits taken off, the site is exactly as it was', R('fingerprint()') === before, [before, R('fingerprint()')]);
    return P;
  },

  /* Test flights: from launch, in the air, off a ramp, a task, a race. */
  async fly(dir) {
    const P = await openEditor(dir),
      R = P.run;
    const back = async name => {
      R('ED.edit()');
      await P.wait(0.2);
      ok(`back in the editor after ${name}`, R(`state === 'edit' && mode === 'free'`), R('[state, mode]'));
    };
    R(`ED.fly('launch')`);
    await P.wait(0.2);
    const run = R('launch()');
    ok('a launch gets into the air', run === 'air', run);
    await back('a flight');
    R(`ED.goTo(-300, -1500, 300, 0); ED.fly('here')`);
    await P.wait(0.3);
    ok('Fly from here starts in the air', R(`state === 'flying' && S.agl > 40`), R('[state, S.agl]'));
    await back('that');

    const start = R('[W().start.x, W().start.z]');
    R(
      `place('mountain', -700, -1500); var RP = place(SW.pieces.list.find(q => q.ramp && !q.ramp.bare).key, -700, -1545); ED.fly('ramp', RP)`
    );
    await P.wait(0.2);
    ok('a placed ramp is the start', R('Math.hypot(S.pos.x + 700, S.pos.z + 1545)') < 30, R('[S.pos.x, S.pos.z]'));
    const ramp = R('launch()');
    ok('and it can be launched from', ramp === 'air', ramp);
    await back('the ramp');
    ok('the site has its own launch again', R('[W().start.x, W().start.z]').join() === start.join());

    R(
      `ED.tx('task', () => { [[0, -500], [0, -900], [0, -1400]].forEach(([x, z], i) => ED.add({ t: 'tp', n: i + 1, name: 'TP ' + (i + 1), x, z, rad: 250 })); })`
    );
    ok('turnpoints make a task', R('SW.xc.has(SE.TASK) && SW.xc.tasks[SE.TASK].points.length') === 3);
    R(`ED.fly('task')`);
    await P.wait(0.2);
    ok('the task is flown', R('mode === SE.TASK && SW.xc.key === SE.TASK && SW.xc.task.name') === 'My task', R('[mode, SW.xc.key]'));
    const inTask = R('launch()');
    ok('launches in the task', inTask === 'air', inTask);
    R(`elapsed = 6; SW.xc.update(S.pos, 6); for (const t of SE.tps()) SW.xc.update(new THREE.Vector3(t.x, 500, t.z), 60)`);
    ok('the turnpoints count, up to goal', R('SW.xc.reachedGoal'));
    await back('the task');

    const gates = R('E.gates.length');
    R(
      `ED.tx('gates', () => { ED.add({ t: 'gate', k: 'ring', n: 1, x: 0, z: -500, rad: 22, up: 60 }); ED.add({ t: 'gate', k: 'poles', n: 2, x: 0, z: -1200, w: 40, h: 22 }); })`
    );
    ok('race gates replace the site’s', R('E.gates.length') === 2);
    R(`ED.fly('race')`);
    await P.wait(0.2);
    ok('the race is flown', R(`mode === 'race' && racing()`), R('mode'));
    await back('the race');
    R('ED.undo()');
    ok('undo brings the site’s race back', R('E.gates.length') === gates, [gates, R('E.gates.length')]);

    R(`ED.tx('lift', () => ED.add({ t: 'lift', k: 'thermal', x: -400, z: -1500, rad: 120, s: 4, bot: 600, top: 1000 }))`);
    // (the most lift at each height: the column leans with the wind)
    const lift = R(
      `[400, 800, 1150].map(y => { let most = 0; for (let x = -1600; x < 800; x += 20) for (let z = -2700; z < -300; z += 20) most = Math.max(most, SE.liftAt(new THREE.Vector3(x, y, z))); return most; })`
    );
    ok('a thermal lifts only between its heights', near(lift[0], 0, 0.05) && lift[1] > 1.5 && near(lift[2], 0, 0.05), lift);
    return P;
  },

  /* The other site, and coming back to kept work. */
  async sites(dir) {
    const P = await openEditor(dir),
      R = P.run;
    R(EDITS);
    await P.wait(1); // (work is kept in the browser half a second after a change)
    const kept = JSON.parse(P.store.get('sosEditor.v1.lookout') || '{}');
    ok('work is kept in the browser', kept.doc && kept.doc.items.length === 6, kept.doc && kept.doc.items.length);
    fs.writeFileSync(path.join(dir, 'kept.json'), JSON.stringify(kept));
    R(`ED.switchSite('hensons')`);
    await P.wait(3, `E.world.key === 'hensons' && state === 'edit'`);
    ok('Henson’s Gap opens', R(`E.world.key + SE.site`) === 'hensonshensons');
    const before = R('fingerprint()'),
      h0 = R('E.groundAt(300, -1500)');
    R(`place('foothill', 300, -1500); place('barn', 400, -2000)`);
    ok('it can be edited', R('E.groundAt(300, -1500)') > h0 + 10);
    R('ED.undo(); ED.undo()');
    ok('and undone', R('fingerprint()') === before);
    R(`ED.switchSite('lookout')`);
    await P.wait(3, `E.world.key === 'lookout' && state === 'edit'`);
    ok('Lookout has its edits again', R('SE.items.length') === 6, R('SE.items.length'));
    return P;
  },

  /* Edited games, as players would get them, on a computer and on a phone (worlds loaded at launch); and with no edits at all, where the
     site is built as the page opens (stillMenu: false), to compare it with the game. */
  async gameComputer(dir) {
    return game(dir, 'edited', false);
  },
  async gamePhone(dir) {
    return game(dir, 'edited', true);
  },
  async gameUnedited(dir) {
    const P = open(path.join(dir, 'unedited'), { stillMenu: false });
    P.run(FINGERPRINT);
    fs.writeFileSync(path.join(dir, 'unedited.txt'), P.run(SAME_START + 'fingerprint()'));
    return P;
  },
  async gamePlain(dir) {
    const P = open(ROOT, { stillMenu: false });
    P.run(FINGERPRINT);
    fs.writeFileSync(path.join(dir, 'plain.txt'), P.run(SAME_START + 'fingerprint()'));
    return P;
  }
};
async function game(dir, folder, phone) {
  const P = open(path.join(dir, folder), { phone, saved: { world: 'lookout', mode: 'free', flights: 1 } });
  await P.click('#btnFlyLast');
  ok('it launches', await P.wait(20, `state === 'ready'`), P.errors);
  const at = `(x, z, up) => E.boxClear(new THREE.Vector3(x, E.groundAt(x, z) + up, z))`;
  ok('the edits are in the site', P.run('SW.siteEdits.on && SW.siteEdits.items.length') === 6);
  ok('the hill stands', P.run('E.groundAt(-700, -1500) - SW.siteEdits.baseH(-700, -1500)') > 10);
  ok('the barn is solid', P.run(`(${at})(-300, -1754, 2)`) <= 0);
  ok('the task can be flown', P.run('SW.xc.has(SW.siteEdits.TASK)'));
  if (!phone) {
    P.run(`var T = E.siteParts().trees, planted = 0; T[0].y = -1e7; T.push({ x: 0, y: 0, z: 0, s: 1, s2: 1 }); var UL = E.treeList();
      SW.ultra.parts.push({ world: () => planted++ }); E.loadWorld('lookout');`);
    ok('Ultra leaves out trees that edits took away or draw themselves', P.run('UL.length && UL.every(t => t.col && t.y > -1e6)'));
    ok('Ultra plants again once the edits are in', P.run('planted') === 2, P.run('planted'));
  }
  ok('no editor in it', !P.run('window.SOS_EDITOR || SW.editorNeeds'));
  return P;
}

/* ---------- Running the parts ---------- */
async function onePart(name, dir) {
  process.exitCode = 1; // (until the end is reached)
  const P = await PARTS[name](dir);
  ok('no page errors', !P.errors.length, P.errors.slice(0, 3));
  process.exitCode = bad ? 1 : 0;
}
function start(name, dir) {
  return new Promise(done => {
    let text = '';
    const child = spawn(process.execPath, [__filename, name, dir]);
    for (const s of [child.stdout, child.stderr]) s.on('data', d => (text += d));
    child.on('close', code => {
      console.log(`${name}\n${text.trimEnd().replace(/^/gm, '  ')}`);
      done(code === 0);
    });
  });
}
async function all(names) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sos-editor-')),
    tool = (file, ...args) =>
      execFileSync(process.execPath, [path.join(EDITOR, 'tools', file), ...args], { stdio: ['ignore', 'ignore', 'inherit'] });
  try {
    tool('check-no-editor.mjs');
    tool('build-editor.mjs', path.join(dir, 'editor'));
    tool('pack-page.mjs', path.join(dir, 'editor'), path.join(dir, 'packed.html'));
    tool('apply-to-game.mjs', path.join(dir, 'unedited'));
    // side by side, but no more than the computer has room for
    const run = async list => {
      const left = [...list],
        results = [];
      const lane = async () => {
        while (left.length) results.push(await start(left.shift(), dir));
      };
      await Promise.all(Array.from({ length: Math.max(1, Math.min(4, os.cpus().length - 1)) }, lane));
      return results.every(Boolean);
    };
    const inGame = names.filter(n => n.startsWith('game'));
    let good = await run([...new Set([...names.filter(n => !n.startsWith('game')), ...(inGame.length ? ['sites'] : [])])]);
    if (inGame.length && !fs.existsSync(path.join(dir, 'kept.json'))) ok('the edits for the edited game were kept', false);
    else if (inGame.length) {
      // the edited game is made from the edits that "sites" kept
      const edits = path.join(dir, 'edits.json');
      fs.writeFileSync(edits, JSON.stringify(JSON.parse(fs.readFileSync(path.join(dir, 'kept.json'), 'utf8')).doc));
      tool('apply-to-game.mjs', path.join(dir, 'edited'), edits);
      good = (await run(inGame)) && good;
      if (inGame.includes('gamePlain') && inGame.includes('gameUnedited')) {
        const [a, b] = ['plain', 'unedited'].map(f => fs.readFileSync(path.join(dir, f + '.txt'), 'utf8'));
        ok('with the edit layer in but no edits, the game is exactly the same', a === b, [a, b]);
      }
    }
    good = good && !bad;
    console.log(
      good
        ? '\nThe level editor works with this build'
        : '\nTHE LEVEL EDITOR DOES NOT WORK WITH THIS BUILD: see level-editor/README.md, "When a build breaks it"'
    );
    process.exitCode = good ? 0 : 1;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const [part, dir] = process.argv.slice(2);
if (dir) onePart(part, dir);
else all(part ? [part] : Object.keys(PARTS));
