/* A real page in Node: jsdom for the DOM, three.js drawing through headless-gl, so tests can look at the editor and take pictures.
   NODE_PATH must hold jsdom, gl, @napi-rs/canvas and three@0.128.0; run under xvfb-run. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), { JSDOM, VirtualConsole } = require('jsdom'), cv = require('@napi-rs/canvas');
module.exports = function load(root, o = {}) {
  const W = o.w || 1280, H = o.h || 720, errors = [], vc = new VirtualConsole(); vc.on('jsdomError', e => errors.push('jsdom: ' + (e.detail && e.detail.stack || e.message))); vc.on('error', (...a) => errors.push(a.map(x => x && x.stack || x).join(' '))); if (o.log) vc.on('log', (...a) => console.log(...a));
  let clock = 0; const dom = new JSDOM(fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, ''), { url: 'https://example.test/', runScripts: 'outside-only', virtualConsole: vc });
  const w = dom.window, ctx = dom.getInternalVMContext();
  for (const k of ['Float32Array', 'Float64Array', 'Uint8Array', 'Uint8ClampedArray', 'Int8Array', 'Uint16Array', 'Int16Array', 'Uint32Array', 'Int32Array', 'ArrayBuffer', 'DataView']) w[k] = global[k];
  let s = 1; w.__reseed = () => { s = 1; }; w.Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  Object.defineProperty(w, 'innerWidth', { value: W, configurable: true, writable: true }); Object.defineProperty(w, 'innerHeight', { value: H, configurable: true, writable: true }); w.devicePixelRatio = 1;
  w.matchMedia = q => ({ matches: /any-pointer:\s*fine|pointer:\s*fine|hover:\s*hover/.test(q), addEventListener() {}, removeEventListener() {} });
  const raf = []; w.requestAnimationFrame = f => raf.push(f); w.cancelAnimationFrame = () => {};
  w.HTMLElement.prototype.setPointerCapture = w.HTMLElement.prototype.releasePointerCapture = function () {}; w.PointerEvent = w.PointerEvent || class extends w.MouseEvent { constructor(t, i = {}) { super(t, i); this.pointerId = i.pointerId || 1; this.pointerType = i.pointerType || 'mouse'; } };
  const stub = () => { const f = function () {}; const p = new Proxy(f, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : p, apply: () => p, construct: () => p, set: () => true }); return p; };
  w.AudioContext = w.webkitAudioContext = function () { return stub(); }; w.ResizeObserver = class { observe() {} disconnect() {} }; w.fetch = () => new Promise(() => {}); w.confirm = () => true; w.navigator.getGamepads = () => []; w.performance.now = o.fixed ? () => clock : () => performance.now();
  let gl = null, glCanvas = null;
  const napi = new WeakMap(), get2d = c => { let n = napi.get(c); if (!n || n.width !== c.width || n.height !== c.height) { n = cv.createCanvas(Math.max(1, c.width), Math.max(1, c.height)); napi.set(c, n); } return n; };
  w.HTMLCanvasElement.prototype.getContext = function (type) {
    if (type === '2d') return get2d(this).getContext('2d');
    if (!/^webgl$|experimental/.test(type)) return null; if (gl) return gl;
    gl = require('gl')(W, H, { antialias: false, preserveDrawingBuffer: true }); if (!gl) throw new Error('no GL'); glCanvas = this; gl.canvas = this;
    const t2 = gl.texImage2D.bind(gl), ts = gl.texSubImage2D.bind(gl), px = im => { const c = im.getContext ? get2d(im) : im; return new Uint8Array(c.getContext('2d').getImageData(0, 0, c.width, c.height).data.buffer); }; let flip = false;
    const ps = gl.pixelStorei.bind(gl); gl.pixelStorei = (a, b) => { if (a === gl.UNPACK_FLIP_Y_WEBGL) { flip = b; return; } if (a === 0x9243) return; ps(a, b); };
    const fl = (d, w2, h2) => { if (!flip) return d; const o2 = new Uint8Array(d.length), r = w2 * 4; for (let y = 0; y < h2; y++) o2.set(d.subarray(y * r, y * r + r), (h2 - 1 - y) * r); return o2; };
    gl.texImage2D = (...a) => (a.length === 6 ? t2(a[0], a[1], gl.RGBA, a[5].width, a[5].height, 0, gl.RGBA, gl.UNSIGNED_BYTE, fl(px(a[5]), a[5].width, a[5].height)) : t2(...a)); gl.texSubImage2D = (...a) => (a.length === 7 ? ts(a[0], a[1], a[2], a[3], a[6].width, a[6].height, gl.RGBA, gl.UNSIGNED_BYTE, fl(px(a[6]), a[6].width, a[6].height)) : ts(...a));
    return gl;
  };
  const run = (code, f = 'test') => new vm.Script(code, { filename: f }).runInContext(ctx), T = path.dirname(require.resolve('three/package.json'));
  run(fs.readFileSync(path.join(T, 'build/three.js'), 'utf8'), 'three.js'); run(fs.readFileSync(path.join(T, 'examples/js/objects/Sky.js'), 'utf8'), 'Sky.js');
  if (o.fixed) run(`{ let n = 0; THREE.MathUtils.generateUUID = () => 'u' + n++; }`); // (three's ids draw on Math.random, which would shift every later draw)
  if (o.before) o.before(w, run);
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  for (const m of html.matchAll(/<script(?: src="([^"]+)")?[^>]*>([\s\S]*?)<\/script>/g)) { if (m[1] && /^https?:/.test(m[1])) continue; const f = m[1] || 'inline'; try { run(m[1] ? fs.readFileSync(path.join(root, m[1]), 'utf8') : m[2], f); } catch (e) { errors.push(f + ': ' + e.stack); } }
  const step = (n = 1, dt = 16.7) => { for (let i = 0; i < n; i++) { clock += dt; const q = raf.splice(0); for (const f of q) f((o.fixed ? 0 : performance.now()) + clock); } };
  const shot = file => { const buf = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf); const c = cv.createCanvas(W, H), g = c.getContext('2d'), im = g.createImageData(W, H); for (let y = 0; y < H; y++) for (let x = 0; x < W * 4; x += 4) { const a = (H - 1 - y) * W * 4 + x, b = y * W * 4 + x; im.data[b] = buf[a]; im.data[b + 1] = buf[a + 1]; im.data[b + 2] = buf[a + 2]; im.data[b + 3] = 255; } g.putImageData(im, 0, 0); fs.writeFileSync(file, c.toBuffer('image/png')); };
  return { run, errors, step, shot, w, dom, W, H };
};
