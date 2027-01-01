/* Play-test in a real browser: the game page in a hidden Chrome or Edge on this computer's graphics card, flown by a script.
   What it is for: pictures of the game as a computer shows it, Ultra graphics too, which the software 3D of playtest.cjs cannot draw.
   Uses: Chrome or Edge (the installed one, with an empty profile of its own that is thrown away after), Node 22 or newer. No packages.
   Used by: screenshots.cjs, views.cjs.

   How it works:
   - open() serves the game folder on this computer only, starts the browser without a window and talks to it over its DevTools port.
   - Each load() opens the page in a new tab. Before the page's first script runs, beforePage() puts in a clock of its own and seeded random
     numbers, so that time passes only in tick() and a flight plays the same every time on one build.
   - The scripts that fly run inside the page and get P, which works as in playtest.cjs: run, tick, hold, down, up, click, shot.
   - Frames are only drawn when shot() asks for one. It first lets the ground, trees and clouds round the camera finish building.
   - load({ clock: 'real' }) leaves the page its own clock and frames, for measuring; there is no P then.
   Used that way by views.cjs; with pace: ms, the page's frames come that far apart (gently.cjs).
   What differs from playtest.cjs: shot() gives a picture back (a data: address) instead of saving it, and there is no screenText(). */
'use strict';
const fs = require('fs'),
  os = require('os'),
  path = require('path'),
  http = require('http'),
  { spawn, spawnSync } = require('child_process');

const BROWSERS = [
  process.env.BROWSER_PATH, // another place: set this
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium'
];
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp'
};

/* ---------- Inside the page ---------- */
// Runs before the page's first script: settings, random numbers and the clock. o: { seed, saved, storage } as in playtest.cjs.
function beforePage(o) {
  localStorage.clear();
  // (goldenDoor: the classic game's play-tests go in past Golden Hour's start screen; tests/playtest/golden.cjs asks for it)
  for (const [k, v] of Object.entries(Object.assign({ goldenDoor: 'classic' }, o.saved)))
    localStorage.setItem('groundhorny.' + k, String(v));
  for (const [k, v] of Object.entries(o.storage || {})) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
  let s = (o.seed || 1) >>> 0;
  Math.random = () => {
    s = (s + 0x6d2b79f5) >>> 0; // (mulberry32, as in playtest.cjs)
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  if (o.pace) window.requestAnimationFrame = fn => window.setTimeout(() => fn(performance.now()), o.pace); // (gently.cjs)
  if (o.clock === 'real') return;
  const clock = { now: 0, frames: [], timers: new Map(), id: 1, realTimeout: window.setTimeout.bind(window) };
  const addTimer = (fn, ms, every) => {
    clock.timers.set(clock.id, { fn, at: clock.now + (ms || 0), every });
    return clock.id++;
  };
  performance.now = () => clock.now;
  window.requestAnimationFrame = fn => clock.frames.push(fn);
  window.cancelAnimationFrame = () => {};
  window.setTimeout = (fn, ms) => addTimer(fn, ms, 0);
  window.setInterval = (fn, ms) => addTimer(fn, ms, Math.max(1, ms));
  window.clearTimeout = window.clearInterval = id => clock.timers.delete(id);
  window.fetch = () => new Promise(() => {}); // no network: the shared scoreboard stays offline
  window.PLAY_CLOCK = clock;
}
// Runs once the page is loaded: the player P. Nothing here may use anything from outside this function.
function makePlayer() {
  const clock = window.PLAY_CLOCK,
    FRAME_MS = 1000 / 60,
    run = code => (0, eval)(code), // (in the game's own scope)
    draw = SW.gfx.render;
  SW.gfx.render = () => {}; // drawn on request only (shot)
  if (SW.ultra) SW.ultra.fixed = true; // full resolution, however long a picture takes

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
      document.body.dispatchEvent(new KeyboardEvent(type, { code, key: code === 'Space' ? ' ' : code, bubbles: true, cancelable: true })),
    down = code => key('keydown', code),
    up = code => key('keyup', code);
  function hold(code, seconds) {
    down(code);
    tick(seconds);
    up(code);
  }
  const words = el => el.textContent.replace(/\s+/g, ' ').trim();
  async function click(what) {
    const all = [...document.querySelectorAll('button, a, [role=radio], [role=button]')].filter(e => e.getClientRects().length),
      said = e => words(e).toUpperCase(),
      want = what.toUpperCase();
    const el = /^[#.[]/.test(what)
      ? all.find(e => e.matches(what))
      : all.find(e => said(e) === want) || all.find(e => said(e).startsWith(want)) || all.find(e => said(e).includes(want));
    if (!el) throw new Error(`"${what}" is not on the screen. Buttons: ${all.map(words).join(' / ')}`);
    el.click();
    // The page's own promises finish between two ticks. A launch that has to load or build a site first takes many.
    do {
      await new Promise(r => clock.realTimeout(r, 0));
      tick(0.1);
    } while (run('state') === 'loading');
  }
  /* A picture of the game, without the page's texts and buttons: a JPEG as a data: address, width x height px, scaled down from the larger
     picture the page draws. view as in playtest.cjs: { at, look, fov } in metres right, up, ahead of the glider or of view.object. */
  function shot({ view, width, height, quality }) {
    const cam = E.camera,
      canvas = E.renderer.domElement,
      keep = { p: cam.position.clone(), q: cam.quaternion.clone(), u: cam.up.clone(), near: cam.near, fov: cam.fov, aspect: cam.aspect };
    if (view) {
      const o = view.object || run('glider'),
        ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(o.quaternion).setY(0).normalize(),
        right = new THREE.Vector3(-ahead.z, 0, ahead.x),
        place = ([r, u, a]) =>
          o.position
            .clone()
            .addScaledVector(right, r)
            .addScaledVector(ahead, a)
            .add(new THREE.Vector3(0, u, 0));
      cam.position.copy(place(view.at));
      cam.position.y = Math.max(cam.position.y, E.groundAt(cam.position.x, cam.position.z) + 0.5); // (never from under the ground)
      cam.up.set(0, 1, 0);
      cam.lookAt(place(view.look || [0, 0, 0]));
      cam.fov = view.fov || 50;
      cam.near = 0.3;
    }
    // A picture of another shape is the middle of what the page draws, as large as fits: widen the view so that its height keeps view.fov.
    const w = Math.min(canvas.width, (canvas.height * width) / height),
      h = (w * height) / width;
    if (h < canvas.height) cam.fov = (360 / Math.PI) * Math.atan((Math.tan((cam.fov * Math.PI) / 360) * canvas.height) / h);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    for (const sky of [run('skyObj'), E.gradSky]) if (sky) sky.position.copy(cam.position);
    for (let i = 0; i < 240; i++) E.update(0, 0.02); // the ground and the woods round this place finish building
    for (let i = 0; i < 12; i++) draw();
    const small = document.createElement('canvas');
    Object.assign(small, { width, height });
    const c = small.getContext('2d');
    c.imageSmoothingQuality = 'high';
    draw(); // (in the same breath as the copy: the browser clears the canvas after)
    c.drawImage(canvas, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h, 0, 0, width, height);
    cam.position.copy(keep.p);
    cam.quaternion.copy(keep.q);
    cam.up.copy(keep.u);
    Object.assign(cam, { near: keep.near, fov: keep.fov, aspect: keep.aspect });
    cam.updateProjectionMatrix();
    return small.toDataURL('image/jpeg', quality);
  }
  return { run, tick, hold, down, up, click, shot };
}

/* ---------- The browser ---------- */
// The game folder on http://127.0.0.1, any free port. Resolves to { port, close }.
function serve(root) {
  const base = path.resolve(root);
  const server = http.createServer((q, a) => {
    const name = decodeURIComponent(new URL(q.url, 'http://x').pathname),
      file = path.join(base, name.endsWith('/') ? name + 'index.html' : name);
    if (!file.startsWith(base) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      a.writeHead(404);
      a.end();
      return;
    }
    a.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(a);
  });
  return new Promise(done => server.listen(0, '127.0.0.1', () => done({ port: server.address().port, close: () => server.close() })));
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
// An empty browser profile. Those that earlier runs could not delete (the browser holds its files a little longer than it runs) go now.
function newProfile() {
  const PREFIX = 'sink-or-soar-profile-',
    OLD = 20 * 60e3; // ms: no run takes this long
  for (const name of fs.readdirSync(os.tmpdir()).filter(n => n.startsWith(PREFIX)))
    try {
      const dir = path.join(os.tmpdir(), name);
      if (Date.now() - fs.statSync(dir).mtimeMs > OLD) fs.rmSync(dir, { recursive: true, force: true });
    } catch (e) {
      /* still in use */
    }
  return fs.mkdtempSync(path.join(os.tmpdir(), PREFIX));
}

/* Start the server and the browser. width, height: how large the page draws, px. Returns:
     load({ seed, saved, storage, clock, gfx })  a tab with the game in it, on its menu: { call(fn, ...args) } runs a function inside the page (it may use
                                     P and nothing from outside itself) and resolves to what it returns; close()
     close()                         stops everything and throws the profile away */
async function open({ root, width, height }) {
  const exe = BROWSERS.find(f => f && fs.existsSync(f));
  if (!exe) throw new Error('No Chrome or Edge found: put its place in the environment variable BROWSER_PATH');
  const site = await serve(root),
    kept = process.env.BROWSER_PROFILE, // a folder to keep the browser's profile in: shaders made once are ready in the next run
    profile = kept || newProfile();
  const portFile = path.join(profile, 'DevToolsActivePort');
  fs.rmSync(portFile, { force: true }); // (a kept profile still has the last run's)
  const browser = spawn(
    exe,
    [
      '--headless=new',
      '--remote-debugging-port=0',
      '--user-data-dir=' + profile,
      '--no-first-run',
      '--no-default-browser-check',
      '--mute-audio',
      // BROWSER_SOFT=1: the processor draws instead of the graphics card. Very slow; for seeing whether shaders build while others use the card
      ...(process.env.BROWSER_SOFT
        ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
        : ['--ignore-gpu-blocklist']),
      'about:blank'
    ],
    { stdio: 'ignore' }
  );
  for (let i = 0; i < 100 && !(fs.existsSync(portFile) && fs.readFileSync(portFile, 'utf8').includes('\n')); i++) await sleep(100);
  const [port, where] = fs.readFileSync(portFile, 'utf8').split('\n'),
    socket = new WebSocket(`ws://127.0.0.1:${port}${where.trim()}`),
    waiting = new Map(),
    heard = [];
  await new Promise((ok, no) => {
    socket.onopen = ok;
    socket.onerror = no;
  });
  let id = 0;
  socket.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id) {
      const { ok, no } = waiting.get(m.id);
      waiting.delete(m.id);
      if (m.error) no(new Error(m.error.message));
      else ok(m.result);
    } else for (const fn of heard) fn(m);
  };
  const send = (method, params = {}, sessionId) =>
    new Promise((ok, no) => {
      waiting.set(++id, { ok, no });
      socket.send(JSON.stringify({ id, method, params, sessionId }));
    });

  async function load(options = {}) {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' }),
      { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }),
      tell = (method, params) => send(method, params, sessionId);
    const errors = [];
    heard.push(m => {
      if (m.sessionId !== sessionId) return;
      if (m.method === 'Runtime.exceptionThrown') {
        const d = m.params.exceptionDetails;
        errors.push((d.exception && d.exception.description) || d.text);
      }
    });
    async function evaluate(expression) {
      const r = await tell('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception || {}).description || r.exceptionDetails.text);
      return r.result.value;
    }
    await tell('Page.enable');
    await tell('Runtime.enable');
    await tell('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await tell('Page.addScriptToEvaluateOnNewDocument', { source: `(${beforePage})(${JSON.stringify(options)})` });
    const loaded = new Promise(done => heard.push(m => m.sessionId === sessionId && m.method === 'Page.loadEventFired' && done()));
    await tell('Page.navigate', { url: `http://127.0.0.1:${site.port}/?gfx=${options.gfx || 'full'}&menu=live` });
    await loaded;
    if (options.clock !== 'real') await evaluate(`window.P = (${makePlayer})(); 1`);
    // The phone's page brings no map with it, and its own way to one (world-files.js) needs the clock that P holds: so the files are run here
    if (options.gfx === 'phone' && options.clock !== 'real')
      await evaluate(`(async () => {
        for (const src of SW.worldFiles.of(${JSON.stringify((options.saved || {}).world || 'lookout')}))
          await new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'), { src, onload: ok, onerror: no, async: false })));
      })()`);
    return {
      errors,
      evaluate,
      tell, // (a DevTools command for this tab, such as Page.captureScreenshot: tests/playtest/golden.cjs)
      call: (fn, ...args) => evaluate(`(${fn})(...${JSON.stringify(args)})`),
      close: () => send('Target.closeTarget', { targetId })
    };
  }
  async function close() {
    const gone = new Promise(done => browser.once('exit', done));
    send('Browser.close').catch(() => {});
    await Promise.race([gone, sleep(5000)]);
    if (browser.exitCode === null) {
      // (a page still busy does not hear it: end it with its helpers)
      if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(browser.pid), '/T', '/F'], { stdio: 'ignore' });
      else browser.kill('SIGKILL');
      await Promise.race([gone, sleep(3000)]);
    }
    site.close();
    if (kept) return;
    try {
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    } catch (e) {
      /* a later run deletes it (newProfile) */
    }
  }
  return { load, close };
}
module.exports = { open };
