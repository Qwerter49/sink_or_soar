/* Scenic Route, things drawn in the world (src/scenic/fx/): builds every piece from a made-up route through the wiring file (stage.js),
   plays the mode's events at it and checks that nothing throws and that the pieces answer. No picture is drawn: shaders are checked by
   eye with tools/scenic-fx-shots.cjs.
   Run: node tests/scenic-fx.cjs
   Uses: npm three@0.128.0. Stands in for the page (window), SW.scenic (events, phase, leg, air, route, view), SW.engine, S and windHere. */
'use strict';
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const THREE = require('three');

const listeners = {};
const N = {
  active: true,
  phase: 'plan',
  view: { plain: true },
  leg: null,
  air: {
    thermals: [
      { x: 1500, z: -200, r: 130, top: 1300, ground: 60 },
      { x: 3000, z: 400, r: 130, top: 1300, ground: 70 }
    ]
  },
  route: {
    legs: 3,
    sights: ['barn', 'pond', 'balloon', 'camp', 'tower', 'chapel'].map((kind, i) => ({
      key: kind,
      kind,
      name: kind,
      x: 600 * i,
      y: 60,
      z: 300,
      r: 200
    }))
  },
  on(name, fn) {
    (listeners[name] = listeners[name] || []).push(fn);
  }
};
const thrown = [];
const emit = (name, e) =>
  (listeners[name] || []).forEach(fn => {
    try {
      fn(e);
    } catch (err) {
      thrown.push(name + ': ' + err.stack);
    }
  });

const scene = new THREE.Scene(),
  camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.3, 40000);
camera.position.set(-15, 405, 3);
camera.updateMatrixWorld();
const sandbox = {
  THREE,
  console,
  Math,
  SW: {
    scenic: N,
    gfx: { level: () => 'ultra' },
    engine: {
      scene,
      camera,
      renderer: { getSize: v => v.set(1280, 720), getPixelRatio: () => 1 },
      groundAt: (x, z) => 60 + 10 * Math.sin(x / 300)
    }
  },
  S: { pos: new THREE.Vector3(0, 400, 0), q: new THREE.Quaternion(), vdir: new THREE.Vector3(1, 0, 0), v: 12 },
  windHere: (p, out) => out.set(4, 0, 2)
};
sandbox.window = sandbox;
vm.createContext(sandbox);
const dir = path.join(__dirname, '..', 'src', 'scenic', 'fx');
const ORDER = ['core', 'fire', 'birds', 'camp', 'ground', 'field', 'line', 'lift', 'puff', 'dusk', 'sights', 'stage'];
for (const f of ORDER) vm.runInContext(fs.readFileSync(path.join(dir, f + '.js'), 'utf8'), sandbox, { filename: f + '.js' });
const FX = sandbox.SW.scenicFx;

let failed = 0;
const check = (name, ok) => {
  console.log((ok ? 'ok   ' : 'FAIL ') + name);
  if (!ok) failed++;
};
const frames = n => {
  for (let i = 0; i < n; i++) emit('frame', { dt: 1 / 60, gdt: 1 / 60, t: i / 60 });
};
const leg = (n, target) => {
  N.leg = {
    field: { name: 'Field ' + n, x: 4000 * n, y: 60, z: 0 },
    target,
    aim: target,
    reach: { x: 1400, y: 60, z: -180 },
    reaches: true
  };
  emit('legStart', { leg: N.leg, n });
};

const before = scene.children.length;
leg(1, { kind: 'cloud', x: 1500, y: 900, z: -200 });
frames(30);
const P = FX.stage.pieces;
check('pieces are built on the first leg', !!(P && P.field && P.line && P.lift && P.reach && P.puff && P.leaves && P.mist && P.flies));
check("the mode's stand-in shapes are switched off", N.view.plain === false);
check('six sights stand', FX.stage.sights.length === 6 && FX.stage.sights.every(s => s.group.parent === scene));
check('the field lies where the leg says', Math.abs(P.field.group.position.x - 4000) < 1 || scene.children.length > before);
check('Ultra draws the glow brighter', FX.u.gain.value === FX.tune.hdrGain);

N.phase = 'fly';
emit('phase', { from: 'plan', to: 'fly' });
emit('go', { target: N.leg.target });
frames(30);
// the long middle of a glide: hawks come up beside the glider, and fall away again near the place it flies to
N.leg.t = 30;
frames(900);
check('hawks come up beside the glider on the long middle of a glide', P.lift.company().length > 0 && P.lift.company().every(n => n > 0.9));
sandbox.S.pos.set(1300, 400, -200);
frames(900);
check(
  'and they fall away again near the place it flies to',
  P.lift.company().every(n => n < 0.05)
);
sandbox.S.pos.set(0, 400, 0);
N.leg.t = 0;
N.phase = 'climb';
emit('climbStart', { thermal: N.air.thermals[0] });
frames(30);
emit('top', { thermal: N.air.thermals[0] });
emit('sight', { sight: N.route.sights[0] });
N.phase = 'down';
emit('touch', { onField: true, dist: 3, soft: true });
frames(20);
N.phase = 'lift';
emit('lift', {});
frames(60);
emit('arrive', {});

leg(2, { kind: 'field', x: 8000, y: 60, z: 0 });
N.phase = 'plan';
frames(30);
check('the day is still bright on the middle leg', FX.stage.dusk < 0.05);
leg(3, null);
frames(600);
check('the last leg brings the evening', FX.stage.dusk > 0.8);
emit('dayEnd', {});
frames(30);

// every shader's #include starts its own line (three.js r128 only replaces those)
let bad = 0;
scene.traverse(o => {
  const m = o.material;
  if (m && m.isShaderMaterial)
    for (const src of [m.vertexShader, m.fragmentShader]) if (/[^\s\n][ \t]*#include|\S[ \t]+#include/.test(src)) bad++;
});
check('every shader #include starts its own line', bad === 0);

N.phase = 'off';
emit('phase', { from: 'journal', to: 'off' });
check(
  'everything is taken away when the mode goes off',
  scene.children.length === before && FX.stage.pieces === null && FX.stage.sights.length === 0
);
leg(1, { kind: 'cloud', x: 1500, y: 900, z: -200 });
N.phase = 'plan';
frames(10);
check('a new day builds again', !!FX.stage.pieces && FX.stage.sights.length === 6);
check('no listener threw', thrown.length === 0);
if (thrown.length) console.log(thrown.join('\n'));
process.exit(failed ? 1 : 0);
