// Loads the whole game page in Node (no browser): real three.js maths, stubbed DOM / WebGL / audio. Used by tests/smoke.cjs and
// tests/controls.cjs. run(code) evaluates code in the game's shared global scope. Math.random is seeded, so runs repeat exactly.
// Usage: const H = require('./harness.cjs')(rootDir) (rootDir = the folder that holds index.html; default: this repo).
'use strict';
const fs = require('fs'),
  vm = require('vm'),
  path = require('path');
module.exports = function load(root = path.join(__dirname, '..'), seed = 1, ownIds = false) {
  const THREE = require('three');
  const deep = () => {
    const f = function () {};
    const p = new Proxy(f, {
      get: (t, k) =>
        k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? function* () {} : k === 'length' ? 0 : k === 'then' ? undefined : p,
      apply: () => p,
      construct: () => p,
      set: () => true,
      has: () => true
    });
    return p;
  };
  let s = seed >>> 0,
    id = 1;
  if (ownIds) Error.stackTraceLimit = 4;
  Math.random = () => {
    // ownIds: the ids that three.js draws for new objects come from elsewhere, so that a new object in the game does not change the weather of a test
    if (ownIds && /generateUUID/.test(new Error().stack)) return (id = (id * 16807) % 2147483647) / 2147483647;
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }; // mulberry32
  // The same moment in every run, unless the test has set one: some of the weather is drawn from the clock.
  if (/native code/.test(Date.now)) Date.now = () => 1766600000000;
  // The tests that time things run at 100% game speed; tests/game-speed.cjs asks for a clean save.
  const store = process.env.SW_CLEAN_SAVE ? { 'groundhorny.tryouts': '0' } : { 'groundhorny.flySpeed': '1', 'groundhorny.tryouts': '0' },
    g = global,
    errors = [];
  Object.assign(g, {
    window: g,
    self: g,
    THREE,
    document: deep(),
    localStorage: {
      getItem: k => store[k] ?? null,
      setItem: (k, v) => {
        store[k] = String(v);
      },
      removeItem: k => {
        delete store[k];
      }
    },
    location: { search: '', href: 'http://localhost/', hash: '' },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    addEventListener: () => {},
    requestAnimationFrame: () => 0,
    setTimeout: () => 0,
    setInterval: () => 0,
    innerWidth: 1280,
    innerHeight: 720,
    devicePixelRatio: 1,
    MutationObserver: function () {
      return deep();
    },
    ResizeObserver: function () {
      return deep();
    },
    AudioContext: function () {
      return deep();
    },
    Image: function () {
      return deep();
    },
    fetch: () => new Promise(() => {}),
    screen: deep()
  });
  Object.defineProperty(g, 'navigator', {
    value: { userAgent: 'node', maxTouchPoints: 0, getGamepads: () => [] },
    configurable: true,
    writable: true
  });
  THREE.Sky = function () {
    return deep();
  };
  THREE.WebGLRenderer = function () {
    return deep();
  };
  console.warn = () => {};
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const srcs = [...html.matchAll(/<script src="(src\/[^"]+)"/g)].map(m => m[1]);
  const runFile = f => {
    try {
      vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f });
    } catch (e) {
      errors.push(`${f}: ${e.message}`);
    }
  };
  let ran = 0,
    worlds;
  for (const f of srcs) {
    runFile(f);
    ran++;
    if (worlds || !(worlds = (g.SW || {}).worldFiles)) continue; // (right after world-files.js, or the joined file that ends with it)
    for (const w of worlds.list) runFile(w); // (it writes their script tags into the page, as a computer loads them)
    ran += worlds.list.length;
  }
  return { run: c => vm.runInThisContext(c), errors, scripts: ran };
};
