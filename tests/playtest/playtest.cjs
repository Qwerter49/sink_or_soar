/* Play-test: runs the whole game page in Node with a real (software) WebGL picture, so a build can be flown and LOOKED AT without a browser.
   What it is for: seeing new features on screen before anyone plays them. The other tests (smoke, controls) only check numbers.
   Uses: npm three@0.128.0 (the game's version), gl (WebGL in Node), jsdom (the page: menus, buttons, texts), @napi-rs/canvas (2D canvases
     and saving pictures). gl needs an X display: start it through xvfb-run. See PLAYTEST.md for how to run it.
   Used by: the flight scripts beside it (look.cjs).

   How it works:
   - index.html is opened in jsdom and its scripts run in Node's global scope, in their listed order, as a browser would.
   - Time is virtual. tick(seconds) advances the game's own frame loop at 60 frames a second, however slow the computer is, and
     Math.random is seeded, so a script plays the same every time.
   - Frames are only drawn when shot() asks for one: drawing takes about a second here, simulating takes milliseconds.
   What it can't show: page text and buttons drawn over the 3D view (read them with screenText()), sound, touch, tilt, real frame rates. */
'use strict';
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const { JSDOM } = require('jsdom'),
  { createCanvas } = require('@napi-rs/canvas'),
  createGL = require('gl');

const FRAME_MS = 1000 / 60; // the simulated frame time; the game clamps a frame to 50 ms, so keep this below that

/* Start the game. Options:
   root   the folder that holds index.html
   out    where shot() saves pictures
   width, height   picture size, px (small is quicker)
   gfx    'phone' or 'full': the graphics profile, as ?gfx= in the address
   level  'max', 'ultra', 'high' or 'low': the graphics level, as in SETTINGS > GRAPHICS (these need gfx 'full'). Max and Ultra are drawn with
          WebGL 2, all in the processor: about a second a picture of 640 x 360, and the first one on Max takes most of a minute
   saved  settings to start with, by their name in the game's store: { windLevel: '2', world: 'hensons' }
   storage  localStorage keys to start with, as they are (competitions are saved this way): { 'comp.v1': {...} }
   seed   another number gives other weather and rivals */
function start({ root, out = '.', width = 800, height = 450, gfx = 'phone', level = null, saved = {}, storage = {}, seed = 1 }) {
  const g = global,
    errors = [];
  seedRandom(seed);

  /* ---------- The page ---------- */
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/<!--[\s\S]*?-->/g, ''); // (comments name <script> tags)
  const css = ['src/ui/base.css', 'src/ui/styles.css', 'src/workshop/workshop.css']
    .map(f => fs.readFileSync(path.join(root, f), 'utf8'))
    .join('\n');
  const markup = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<link[^>]*>/g, '');
  const dom = new JSDOM(markup, { url: 'http://localhost/?gfx=' + gfx, pretendToBeVisual: false });
  const win = dom.window,
    doc = win.document;
  const style = doc.createElement('style');
  style.textContent = css; // so that hidden parts of the page count as hidden in screenText()
  doc.head.appendChild(style);
  for (const [k, v] of Object.entries({ callsign: 'Tester', ctrlSeen: 'touch,tilt,keys,pad,twin', ...saved }))
    win.localStorage.setItem('groundhorny.' + k, String(v)); // (no name, and the first start asks for one)
  for (const [k, v] of Object.entries(storage)) win.localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); // raw keys
  addCanvas2D(win);

  /* ---------- Virtual time ---------- */
  const clock = { now: 0, frames: [], timers: new Map(), id: 1 };
  const addTimer = (fn, ms, every) => {
    clock.timers.set(clock.id, { fn, at: clock.now + (ms || 0), every });
    return clock.id++;
  };

  /* ---------- What a browser's window offers ---------- */
  const define = (k, value) => Object.defineProperty(g, k, { value, configurable: true, writable: true });
  const quiet = silentObject();
  const browser = {
    window: g,
    self: g,
    document: doc,
    localStorage: win.localStorage,
    location: win.location,
    navigator: { userAgent: 'playtest', maxTouchPoints: 0, getGamepads: () => [] },
    screen: { width, height, orientation: { type: 'landscape-primary', addEventListener() {} } },
    innerWidth: width,
    innerHeight: height,
    devicePixelRatio: 1,
    performance: { now: () => clock.now },
    requestAnimationFrame: fn => clock.frames.push(fn),
    cancelAnimationFrame: () => {},
    setTimeout: (fn, ms) => addTimer(fn, ms, 0),
    setInterval: (fn, ms) => addTimer(fn, ms, Math.max(1, ms)),
    clearTimeout: id => clock.timers.delete(id),
    clearInterval: id => clock.timers.delete(id),
    addEventListener: win.addEventListener.bind(win),
    removeEventListener: win.removeEventListener.bind(win),
    dispatchEvent: win.dispatchEvent.bind(win),
    getComputedStyle: win.getComputedStyle.bind(win),
    matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
    ResizeObserver: function () {
      return quiet;
    },
    AudioContext: function () {
      return quiet;
    },
    // no network (the shared scoreboard stays offline), but the game's own files are there
    fetch: file =>
      !String(file).startsWith('src/')
        ? new Promise(() => {})
        : Promise.resolve({
            ok: true,
            arrayBuffer: async () => Uint8Array.from(fs.readFileSync(path.join(root, String(file).split('?')[0]))).buffer
          }),
    scrollTo: () => {}
  };
  for (const [k, v] of Object.entries(browser)) define(k, v);
  for (const k of [
    'Event',
    'MouseEvent',
    'KeyboardEvent',
    'PointerEvent',
    'HTMLElement',
    'HTMLCanvasElement',
    'Node',
    'Image',
    'MutationObserver'
  ])
    if (win[k]) define(k, win[k]);

  // three.js warns about the same harmless thing hundreds of times: print each warning once.
  const warned = new Set(),
    warn = console.warn;
  console.warn = (...a) => {
    if (!warned.has(String(a[0]))) warn(...a);
    warned.add(String(a[0]));
  };

  /* ---------- three.js, drawing into the software WebGL picture ---------- */
  const THREE = require('three');
  define('THREE', Object.assign({}, THREE));
  const best = level === 'ultra' || level === 'max',
    canvas = doc.getElementById('c'),
    gl = createGL(width, height, { preserveDrawingBuffer: true, antialias: !best }, { contextType: best ? 'webgl2' : 'webgl' });
  if (!gl) throw new Error('No WebGL: run this through xvfb-run (see PLAYTEST.md)');
  Object.assign(canvas, { width, height });
  if (best) define('WebGL2RenderingContext', gl.constructor); // (three.js and the game ask for it by name)
  // Without WebGL 2 no logarithmic depth: that WebGL can't write depth per pixel. shot() moves the near plane instead.
  g.THREE.WebGLRenderer = function (o) {
    if (o && o.canvas && o.canvas !== canvas) return new THREE.WebGLRenderer({ ...o, context: glFor(o.canvas) });
    return new THREE.WebGLRenderer({ ...o, canvas, context: gl, logarithmicDepthBuffer: best });
  };
  // Another canvas that is drawn on in 3D (the workshop's): its own software WebGL. `real` is its picture, for whoever draws it onto another canvas
  function glFor(el) {
    const its = createGL(width, height, { preserveDrawingBuffer: true, antialias: true, alpha: true }, { contextType: 'webgl2' });
    if (!g.WebGL2RenderingContext) define('WebGL2RenderingContext', its.constructor);
    Object.defineProperty(el, 'real', { get: () => pixels(its, el.width, el.height) });
    return its;
  }
  function pixels(from, w, h) {
    const px = new Uint8Array(w * h * 4);
    from.readPixels(0, 0, w, h, from.RGBA, from.UNSIGNED_BYTE, px);
    const cv = createCanvas(w, h),
      c = cv.getContext('2d'),
      im = c.createImageData(w, h);
    for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); // WebGL's rows start at the bottom
    c.putImageData(im, 0, 0);
    return cv;
  }
  const skyFile = path.join(path.dirname(require.resolve('three/package.json')), 'examples/js/objects/Sky.js');
  vm.runInThisContext(fs.readFileSync(skyFile, 'utf8'), { filename: 'Sky.js' });

  /* ---------- The game's own scripts, in the page's order ---------- */
  /* The world loads with the page here, as on a computer, also with the phone's graphics: these scripts start in the air of a built world.
     (On a real phone it loads at launch: src/world/world-files.js; tests/phone-menu.cjs tests that.) */
  const scripts = page => [...page.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)].map(([, attrs, code]) => [attrs, code]);
  const queue = scripts(html);
  doc.write = written => queue.unshift(...scripts(written)); // a script that writes script tags: they run next
  while (queue.length) {
    const [attrs, code] = queue.shift();
    const src = (attrs.match(/src="([^"]+)"/) || [])[1];
    if (src && !src.startsWith('src/')) continue; // three.js and Sky.js: loaded above
    if (src) g.SW_STILL_MENU = false; // (set by the page's own start-up script, before the first file)
    try {
      vm.runInThisContext(src ? fs.readFileSync(path.join(root, src), 'utf8') : code, { filename: src || 'index.html' });
    } catch (e) {
      errors.push(`${src || 'inline script'}: ${e.stack.split('\n').slice(0, 3).join(' | ')}`);
    }
  }
  // Files that the page asks for later on (the workshop's)
  const append = doc.head.append.bind(doc.head);
  doc.head.append = (...all) => {
    append(...all);
    for (const el of all) {
      const src = el.tagName === 'SCRIPT' && el.getAttribute('src');
      if (!src || !src.startsWith('src/')) continue;
      vm.runInThisContext(fs.readFileSync(path.join(root, src), 'utf8'), { filename: src });
      setImmediate(() => el.onload && el.onload());
    }
  };
  const run = code => vm.runInThisContext(code);
  const drawWorld = g.SW.gfx.render,
    { vanHome } = g.SW,
    drawVan = vanHome ? vanHome.draw : () => {},
    draw = () => (drawWorld(), drawVan()); // (as drawPicture in src/app/main-loop.js)
  g.SW.gfx.render = () => {}; // drawn on request only (shot)
  if (vanHome) vanHome.draw = () => {};
  if (level) g.SW.gfx.setQuality(level);
  if (best) g.SW.ultra.fixed = true; // full resolution, however long a picture takes

  /* ---------- Playing ---------- */
  function frame() {
    clock.now += FRAME_MS;
    for (const [id, t] of [...clock.timers])
      if (t.at <= clock.now) {
        if (t.every) t.at += t.every;
        else clock.timers.delete(id);
        if (typeof t.fn === 'function') t.fn();
      }
    for (const fn of clock.frames.splice(0)) fn(clock.now);
  }
  // Let the game run for some seconds, or until the test (a function, or code in the game's scope) is true. Returns the seconds it took.
  function tick(seconds, until) {
    const t0 = clock.now,
      done = typeof until === 'string' ? () => run(until) : until;
    while (clock.now - t0 < seconds * 1000) {
      if (done && done()) break;
      frame();
    }
    return (clock.now - t0) / 1000;
  }
  const key = (type, code) =>
    doc.body.dispatchEvent(new win.KeyboardEvent(type, { code, key: code === 'Space' ? ' ' : code, bubbles: true, cancelable: true }));
  const down = code => key('keydown', code),
    up = code => key('keyup', code);
  // Press a key for a time (seconds), as a player does.
  function hold(code, seconds) {
    down(code);
    tick(seconds);
    up(code);
  }
  // Click a button by CSS selector or by the words on it: await click('LAUNCH'). (The await lets the game's own promises finish.) Throws when it isn't on the screen, so a script can't click hidden buttons.
  async function click(what) {
    const all = [...doc.querySelectorAll('button, a, [role=radio], [role=button]')].filter(shown);
    const said = e => words(e).toUpperCase(),
      want = what.toUpperCase();
    const el = /^[#.[]/.test(what)
      ? all.find(e => e.matches(what))
      : all.find(e => said(e) === want) || all.find(e => said(e).startsWith(want)) || all.find(e => said(e).includes(want));
    if (!el) throw new Error(`"${what}" is not on the screen. Buttons: ${all.map(words).join(' / ')}`);
    el.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
    await new Promise(setImmediate);
    tick(0.1);
  }

  /* ---------- Looking ---------- */
  const shown = el => {
    for (let e = el; e && e !== doc.documentElement; e = e.parentElement) {
      if (e.hidden) return false;
      const s = win.getComputedStyle(e);
      if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0') return false;
    }
    return true;
  };
  const words = el => el.textContent.replace(/\s+/g, ' ').trim();
  // Every text now on the screen (menus, instruments, results), one line for each element.
  function screenText(sel = 'body') {
    const lines = [];
    const walk = el => {
      if (!shown(el) || ['STYLE', 'SCRIPT'].includes(el.tagName)) return;
      const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
      if (own) lines.push(words(el));
      else for (const c of el.children) walk(c);
    };
    doc.querySelectorAll(sel).forEach(walk);
    return lines.join('\n');
  }
  /* Draw the game and save a picture (JPEG). With no view: exactly what the player's camera sees, without the page's texts and buttons.
     view: { at: [right, up, ahead], look: [right, up, ahead], fov } puts the camera beside the glider: metres from the hang point, turned
     with the way the glider points but kept level. view.object: follow another object (such as another pilot's glider) instead.
     view.world: at and look are places in the game's own frame, metres.
     draws: how many times it is drawn first (Ultra and Max build their picture up). 1 is enough for each of a row of pictures, as in a film. */
  function shot(name, view, draws = level === 'max' ? 12 : best ? 2 : 1) {
    const cam = g.SW.engine.camera,
      keep = { p: cam.position.clone(), q: cam.quaternion.clone(), u: cam.up.clone(), near: cam.near, fov: cam.fov };
    if (view) {
      const o = view.object || run('glider'),
        ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(o.quaternion).setY(0).normalize(),
        right = new THREE.Vector3(-ahead.z, 0, ahead.x);
      const place = ([r, u, a]) =>
        view.world
          ? new THREE.Vector3(r, u, a)
          : o.position
              .clone()
              .addScaledVector(right, r)
              .addScaledVector(ahead, a)
              .add(new THREE.Vector3(0, u, 0));
      cam.position.copy(place(view.at));
      cam.position.y = Math.max(cam.position.y, g.SW.engine.groundAt(cam.position.x, cam.position.z) + 0.5); // (never from under the ground)
      cam.up.set(0, 1, 0);
      cam.lookAt(place(view.look || [0, 0, 0]));
      cam.fov = view.fov || 50;
      cam.updateMatrixWorld();
      run('SW.dayLight && SW.dayLight.frame(); updateSun()'); // the sky, the sun and the haze as seen from there
    }
    // The game's own near plane where depth is logarithmic, as in the game; else what a phone has (src/render/own-body.js NEAR, camera.js).
    if (view || !best) cam.near = view || run('camMode') === 'helmet' ? 0.3 : 1;
    cam.updateProjectionMatrix();
    for (let i = draws; i > 0; i--) {
      if (best) clock.now += FRAME_MS;
      draw();
    }
    const cv = pixels(gl, width, height);
    solid(cv);
    cam.position.copy(keep.p);
    cam.quaternion.copy(keep.q);
    cam.up.copy(keep.u);
    cam.near = keep.near;
    cam.fov = keep.fov;
    cam.updateProjectionMatrix();
    fs.mkdirSync(out, { recursive: true });
    const file = path.join(out, name + '.jpg');
    fs.writeFileSync(file, cv.toBuffer('image/jpeg', 82));
    return file;
  }
  function solid(cv) {
    const c = cv.getContext('2d'),
      im = c.getImageData(0, 0, cv.width, cv.height);
    for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255;
    c.putImageData(im, 0, 0);
  }
  // A picture of another canvas of the page that is drawn on in 3D: shotOf('#workshop canvas', 'bar')
  function shotOf(what, name) {
    const cv = doc.querySelector(what).real,
      file = path.join(out, name + '.jpg');
    solid(cv);
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(file, cv.toBuffer('image/jpeg', 88));
    return file;
  }
  return { run, tick, hold, down, up, click, screenText, shot, shotOf, errors, document: doc };
}

/* ---------- Helpers ---------- */
// The same "random" numbers every run (mulberry32), so a play-test repeats exactly.
function seedRandom(seed) {
  let s = seed >>> 0;
  Math.random = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// jsdom's canvases can't draw. Give each one a real 2D canvas behind it (sail patterns, signs and the flight analysis draw on these).
function addCanvas2D(win) {
  win.HTMLCanvasElement.prototype.getContext = function (type) {
    if (type !== '2d') return null;
    const w = this.width,
      h = this.height;
    if (!this.real || this.real.width !== w || this.real.height !== h) {
      this.real = createCanvas(w, h);
      // one of the page's canvases drawn onto another: the real one behind it (the ground on the instrument's map)
      const g = this.real.getContext('2d'),
        drawImage = g.drawImage;
      g.drawImage = (from, ...at) => drawImage.call(g, from.real || from, ...at);
    }
    return this.real.getContext('2d');
  };
  win.HTMLCanvasElement.prototype.toDataURL = function (type) {
    return this.real ? this.real.toDataURL(type || 'image/png') : 'data:,';
  };
}
// Stands in for sound and other parts nobody looks at: every call and property gives the same harmless object.
function silentObject() {
  const p = new Proxy(function () {}, {
    get: (t, k) => {
      if (k === Symbol.toPrimitive) return () => 0;
      if (k === Symbol.iterator) return function* () {};
      if (k === 'length') return 0;
      return k === 'then' ? undefined : p;
    },
    apply: () => p,
    construct: () => p,
    set: () => true
  });
  return p;
}
module.exports = { start };
