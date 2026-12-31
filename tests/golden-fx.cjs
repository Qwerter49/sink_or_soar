/* Golden Hour effects (src/golden/fx/): builds every piece from a made-up course through the wiring file, plays the mode's events at it
   and checks that nothing throws and that the pieces answer. No picture is drawn: shaders are checked by eye with
   tools/golden-fx-shots.cjs.
   Run: node tests/golden-fx.cjs
   Uses: npm three@0.128.0. Stands in for the page (window), SW.golden (events, run, course, cfg), SW.engine and the glider's state S. */
'use strict';
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const THREE = require('three');

const hooks = {};
const errors = [];
const GH = {
  phase: 'run',
  cfg: { day: { start: 80 } },
  run: { daylight: 80, skimT: 0, camp: 0 },
  course: null,
  on: (name, fn) => (hooks[name] = hooks[name] || []).push(fn),
  emit(name, data) {
    (hooks[name] || []).forEach(fn => {
      try {
        fn(data);
      } catch (e) {
        errors.push(name + ': ' + e.stack);
      }
    });
  }
};
const scene = new THREE.Scene(),
  camera = new THREE.PerspectiveCamera(65, 16 / 9, 0.3, 40000);
const SW = {
  golden: GH,
  engine: { scene, camera, renderer: null, groundAt: () => 500, treeClear: () => 99 },
  gfx: { level: () => 'ultra' }
};
const S = { pos: new THREE.Vector3(0, 540, -60), q: new THREE.Quaternion(), vdir: new THREE.Vector3(1, 0, 0), v: 30 };
const sandbox = { THREE, SW, S, SPAN: 5.3, console, Math, Float32Array, Uint8Array, Object, Array };
sandbox.window = sandbox;
sandbox.innerHeight = 720;
vm.createContext(sandbox);
const dir = path.join(__dirname, '..', 'src', 'golden', 'fx');
// the load order the mode uses
const FILES = ['core', 'fire', 'orbs', 'rings', 'lift', 'burst', 'camp', 'beacon', 'birds', 'trails', 'boost', 'stage'];
for (const f of FILES) vm.runInContext(fs.readFileSync(path.join(dir, f + '.js'), 'utf8'), sandbox, { filename: f + '.js' });

/* A straight course along +x, 4 km, with a little of everything. */
const at = (s, out) => Object.assign(out || {}, { x: s, z: 0, y: 500, tx: 1, tz: 0, nx: 0, nz: -1 });
const course = {
  len: 4000,
  at,
  locate: (x, z, out) => Object.assign(out || {}, { s: x, off: -z, y: 500 }),
  dead: s => (s > 1000 && s < 1500 ? 0.8 : 0),
  camps: [1000, 2000, 3000].map((s, i) => Object.assign(at(s), { s, name: 'Camp ' + (i + 1) })),
  finish: { s: 4000, x: 4000, y: 520, z: 0, r: 60 },
  lights: Array.from({ length: 300 }, (_, i) => ({ x: 20 + i * 13, y: 530, z: -40, s: 20 + i * 13, taken: false })),
  rings: [0, 1, 2, 3].map(i => ({
    x: 500 + i * 100,
    y: 560 - i * 10,
    z: -100,
    nx: 1,
    ny: -0.1,
    nz: 0,
    r: 17,
    taken: false,
    missed: false,
    chain: 0,
    last: i === 3
  })),
  bursts: [{ x: 800, y: 520, z: -50, s: 800, used: false }],
  thermals: [{ x: 1500, z: -420, r: 125, y0: 80, top: 930, s: 1500 }]
};
GH.course = course;

let failed = 0;
const check = (what, ok) => {
  if (!ok) failed++;
  console.log((ok ? 'ok   ' : 'FAIL ') + what);
};
const frames = n => {
  for (let i = 0; i < n; i++) {
    S.pos.x += S.v / 60;
    GH.emit('frame', { dt: 1 / 60, gdt: 1 / 60, t: i / 60 });
  }
};

GH.emit('runStart', { course, glider: 'falcon' });
const FX = SW.goldenFx,
  P = FX.stage.pieces;
check('the pieces are built on runStart', !!P && P.orbs.count === 300 && P.rings.count === 4 && FX.stage.gates.length === 3 && !!P.beacon);
check('Ultra and Max draw brighter', (frames(1), FX.u.gain.value === FX.tune.hdrGain));
course.lights[5].taken = true;
GH.emit('light', { item: course.lights[5], chain: 1, value: 1 });
check('a collected light goes out', !P.orbs.shown(5) && P.orbs.shown(6));
course.rings[0].taken = true;
GH.emit('ring', { item: course.rings[0], chain: 1, last: false });
course.rings[1].missed = true;
GH.emit('ringMiss', { item: course.rings[1] });
GH.emit('burst', { item: course.bursts[0] });
GH.emit('boost', { left: 2 });
GH.run.skimT = 1;
frames(90);
GH.emit('boostEnd', {});
GH.emit('secondWind', { left: 0 });
GH.emit('flowFull', {});
GH.emit('scrape', { x: S.pos.x, y: S.pos.y - 1, z: S.pos.z, cost: 2 });
GH.emit('sunLow', { left: 20 });
GH.emit('sunset', {});
GH.emit('thermalTop', { thermal: course.thermals[0] });
GH.run.camp = 1;
GH.emit('camp', { camp: course.camps[0], index: 0, bonus: 35 });
frames(60);
check('only the two nearest camp gates are drawn', FX.stage.gates.filter(g => g.group.visible).length === 2);
check('the scene holds the pieces', scene.children.length >= 10);
// (a shader that fails to compile shows only on a graphics card; this catches the mistake that has happened: an #include after code)
const badShaders = [];
scene.traverse(o => {
  const m = o.material;
  if (!m || !m.vertexShader) return;
  for (const text of [m.vertexShader, m.fragmentShader]) if (/\S[ \t]*#include/.test(text)) badShaders.push(o.parent ? o.parent.name : '?');
});
check('every #include in a shader starts its line', badShaders.length === 0);
GH.emit('runEnd', { reason: 'summit', result: {} });
frames(120);
check('fireworks at the finish', P.fireworks.group.children[0].visible);
GH.emit('runStart', { course, glider: 'falcon' });
check('a new run brings the lights back', P.orbs.shown(5));
frames(10);
GH.phase = 'off';
GH.emit('phase', { from: 'run', to: 'off' });
check('everything is taken away when the mode goes off', scene.children.length === 0 && FX.stage.pieces === null);
check('no listener threw', errors.length === 0);
errors.forEach(e => console.log(e));
process.exit(failed || errors.length ? 1 : 0);
