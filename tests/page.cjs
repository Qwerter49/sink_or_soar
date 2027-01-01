/* A small stand-in browser page for tests of the menus: the real index.html with every element, its real scripts in the page's order, and
   clicks, timers, frames, sound and downloads that a test controls. Nothing is drawn. One page per Node process, because the game's scripts
   share the global scope, as in a browser.
     const P = require('./page.cjs').open({ phone: true, saved: { world: 'hensons' } });
     await P.click('LAUNCH');        press a button by its words or by a selector (it must be on the screen)
     await P.wait(2);                let the page run for 2 seconds of its own time
     P.run('state')                  read or run anything in the game's scope
   open({ stillMenu: false }) keeps the live world behind the menu on a phone, to compare the two ways of loading.
   A Full day here is a hot one, with a glass-off, unless `saved` says otherwise (dayHigh), and its weather report opens by itself only with open({ report: true }).
   Career mode has its buttons at the set-up area, as without SW_FEATURES.vanHome; open({ van: true }) starts its days in the van.
   TO THE RAMP stands a bagged glider up, as without SW_FEATURES.setupFirst; open({ setupFirst: true }) asks for it to be set up.
   Its competitions are the single ones of before, as without SW_FEATURES.tour; open({ tour: true }) has the Tour.
   P.room.most is how much the browser can save. P.net counts the downloads and can break them: P.net.mode = 'ok' | 'offline' | 'stalled'. P.frames counts frames asked for, P.draws
   pictures drawn, P.sound.state the sound device.
   What it can't show: layout, pictures, real touch, speed. Needs three (npm install); without it only the menus run (P.has3D is false).
   Used by: phone-menu.cjs. */
'use strict';
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');

/* ---------- Elements: just enough of a page for the game's own code ---------- */
const VOID = new Set(['meta', 'link', 'input', 'br', 'img', 'hr', 'path', 'circle', 'line', 'rect']);
const camel = s => s.replace(/-(.)/g, (_, c) => c.toUpperCase());
class Text {
  constructor(text) {
    this.text = text;
  }
  get textContent() {
    return this.text;
  }
}
class Element {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.attributes = {};
    this.childNodes = [];
    this.parentElement = null;
    this.listeners = {};
    this.style = { setProperty() {}, removeProperty() {} };
    this.value = '';
    this.checked = false;
    const el = this;
    this.classList = {
      list: () => (el.attributes.class || '').split(/\s+/).filter(Boolean),
      contains: c => el.classList.list().includes(c),
      add: (...cs) => (el.attributes.class = [...new Set([...el.classList.list(), ...cs])].join(' ')),
      remove: (...cs) =>
        (el.attributes.class = el.classList
          .list()
          .filter(c => !cs.includes(c))
          .join(' ')),
      toggle: (c, on = !el.classList.contains(c)) => (on ? el.classList.add(c) : el.classList.remove(c), on)
    };
    this.dataset = new Proxy(
      {},
      {
        get: (_, k) => el.attributes['data-' + String(k).replace(/[A-Z]/g, c => '-' + c.toLowerCase())],
        set: (_, k, v) => ((el.attributes['data-' + String(k).replace(/[A-Z]/g, c => '-' + c.toLowerCase())] = String(v)), true),
        deleteProperty: (_, k) => delete el.attributes['data-' + String(k)] || true
      }
    );
  }
  get children() {
    return this.childNodes.filter(c => c instanceof Element);
  }
  get firstChild() {
    return this.childNodes[0] || null;
  }
  get firstElementChild() {
    return this.children[0] || null;
  }
  get lastElementChild() {
    return this.children[this.children.length - 1] || null;
  }
  get parentNode() {
    return this.parentElement;
  }
  append(...nodes) {
    for (const n of nodes) {
      const node = n instanceof Element || n instanceof Text ? n : new Text(String(n));
      if (node.parentElement) node.remove();
      node.parentElement = this;
      this.childNodes.push(node);
      if (node.tagName === 'SCRIPT' && node.isLive) page.runScript(node);
    }
  }
  contains(n) {
    for (; n; n = n.parentElement) if (n === this) return true;
    return false;
  }
  appendChild(n) {
    this.append(n);
    return n;
  }
  replaceChildren(...nodes) {
    for (const c of [...this.childNodes]) c.remove();
    this.append(...nodes);
  }
  remove() {
    if (this.parentElement) this.parentElement.childNodes = this.parentElement.childNodes.filter(c => c !== this);
    this.parentElement = null;
  }
  get textContent() {
    return this.childNodes.map(c => c.textContent).join('');
  }
  set textContent(t) {
    this.childNodes = [];
    if (t !== '') this.append(new Text(String(t)));
  }
  get innerHTML() {
    return this.textContent;
  }
  set innerHTML(html) {
    this.childNodes = [];
    parseInto(this, String(html));
  }
  get hidden() {
    return 'hidden' in this.attributes;
  }
  set hidden(on) {
    if (on) this.attributes.hidden = '';
    else delete this.attributes.hidden;
  }
  get disabled() {
    return 'disabled' in this.attributes;
  }
  set disabled(on) {
    if (on) this.attributes.disabled = '';
    else delete this.attributes.disabled;
  }
  get id() {
    return this.attributes.id || '';
  }
  set id(v) {
    this.attributes.id = v;
  }
  get className() {
    return this.attributes.class || '';
  }
  set className(v) {
    this.attributes.class = v;
  }
  getAttribute(k) {
    return this.attributes[k] ?? null;
  }
  setAttribute(k, v) {
    this.attributes[k] = String(v);
  }
  removeAttribute(k) {
    delete this.attributes[k];
  }
  addEventListener(type, fn) {
    (this.listeners[type] = this.listeners[type] || []).push(fn);
  }
  removeEventListener() {}
  // An event goes to this element, then up through its parents (the menu card listens for clicks on its buttons).
  dispatchEvent(e) {
    e.target = e.target || this;
    for (let el = this; el; el = el.parentElement) for (const fn of el.listeners[e.type] || []) fn.call(el, e);
    if (typeof this['on' + e.type] === 'function') this['on' + e.type](e);
    return true;
  }
  click() {
    if (this.disabled) return;
    this.dispatchEvent({ type: 'click', detail: 1, preventDefault() {}, stopPropagation() {} });
  }
  focus() {
    page.document.activeElement = this;
  }
  blur() {}
  scrollIntoView() {}
  setPointerCapture() {}
  get onScreen() {
    for (let el = this; el; el = el.parentElement) if (el.hidden) return false;
    return true;
  }
  getClientRects() {
    return this.onScreen ? [this.getBoundingClientRect()] : [];
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: 100, height: 20, right: 100, bottom: 20 };
  }
  getContext() {
    return harmless();
  }
  toDataURL() {
    return 'data:,';
  }
  matches(sel) {
    return sel.split(',').some(s => matchesChain(this, s.trim().split(/\s*>\s*|\s+/)));
  }
  closest(sel) {
    for (let el = this; el; el = el.parentElement) if (el.matches(sel)) return el;
    return null;
  }
  querySelectorAll(sel) {
    const found = [];
    const walk = el =>
      el.children.forEach(c => {
        if (c.matches(sel)) found.push(c);
        walk(c);
      });
    walk(this);
    return found;
  }
  querySelector(sel) {
    return this.querySelectorAll(sel)[0] || null;
  }
}
// "#menuCard .mpage" as ['#menuCard', '.mpage']: the last part fits this element, the ones before fit parents, in order.
function matchesChain(el, parts) {
  if (!matchesOne(el, parts[parts.length - 1])) return false;
  let i = parts.length - 2;
  for (let up = el.parentElement; up && i >= 0; up = up.parentElement) if (matchesOne(up, parts[i])) i--;
  return i < 0;
}
function matchesOne(el, part) {
  const not = [...part.matchAll(/:not\(([^)]*)\)/g)].map(m => m[1]);
  const rest = part.replace(/:not\([^)]*\)/g, '');
  if (not.some(n => matchesOne(el, n))) return false;
  for (const [, tag, id, cls, attr, , value] of rest.matchAll(/([a-z0-9*]+)|#([\w-]+)|\.([\w-]+)|\[([\w-]+)(=["']?([^"'\]]*)["']?)?\]/gi)) {
    if (tag && tag !== '*' && el.tagName !== tag.toUpperCase()) return false;
    if (id && el.id !== id) return false;
    if (cls && !el.classList.contains(cls)) return false;
    if (attr && (!(attr in el.attributes) || (value !== undefined && el.attributes[attr] !== value))) return false;
  }
  return true;
}
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ' };
const plain = t => t.replace(/&(\w+);/g, (all, e) => ENTITIES[e] || all);
// Put the elements of a piece of HTML into parent. Scripts are left out here: open() runs the page's own in order.
function parseInto(parent, html) {
  let at = parent;
  const bare = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '');
  for (const [, close, tag, attrs, text] of bare.matchAll(/<(\/?)([a-z][\w-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>|([^<]+)/gi)) {
    if (text !== undefined) {
      if (text.trim() || at !== parent) at.append(new Text(plain(text)));
    } else if (close) {
      for (let el = at; el && el !== parent; el = el.parentElement)
        if (el.tagName === tag.toUpperCase()) {
          at = el.parentElement;
          break;
        }
    } else {
      const el = new Element(tag);
      for (const [, k, , a, b, c] of attrs.matchAll(/([\w:-]+)(\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g))
        el.attributes[k] = plain(a ?? b ?? c ?? '');
      if (tag === 'input') el.value = el.attributes.value || '';
      at.append(el);
      if (!VOID.has(tag.toLowerCase()) && !/\/\s*$/.test(attrs)) at = el;
    }
  }
}

/* ---------- Things nobody looks at: every call and property gives the same harmless object ---------- */
// (vectors: a three.js vector's length is a function, a list's is a number)
function harmless(vectors) {
  const p = new Proxy(function () {}, {
    get: (_, k) =>
      k === Symbol.toPrimitive
        ? () => 0
        : k === Symbol.iterator
          ? function* () {}
          : k === 'length' && !vectors
            ? 0
            : k === 'then'
              ? undefined
              : p,
    apply: () => p,
    construct: () => p,
    set: () => true,
    has: () => true
  });
  return p;
}

let page = null; // the open page (one per process)
function open({
  root = path.join(__dirname, '..'),
  phone = true,
  stillMenu,
  saved = {},
  storage = {},
  webgl = true,
  seed = 1,
  report = false,
  van = false,
  setupFirst = false,
  tour = false,
  server // (answers the game's requests to http addresses: tests/scores.cjs)
} = {}) {
  const g = global,
    errors = [],
    html = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  let s = seed >>> 0;
  let id = 77;
  Math.random = () => {
    // (three.js draws the ids of its objects apart: otherwise each new object in the game gives these tests other weather)
    if (/generateUUID/.test(new Error().stack)) return (id = (id * 16807) % 2147483647) / 2147483647;
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };

  const document = new Element('html');
  Object.assign(document, {
    documentElement: document,
    title: '',
    activeElement: null,
    fonts: harmless(),
    createElement: tag => Object.assign(new Element(tag), { isLive: true }), // (isLive: a script made by code runs when it is added)
    createElementNS: (_, tag) => new Element(tag),
    createTextNode: t => new Text(t),
    getElementById: id => byId.get(id) || document.querySelector('#' + id)
  });
  Object.defineProperty(document, 'hidden', { value: false, writable: true });
  const byId = new Map();
  parseInto(document, html.replace(/<!doctype[^>]*>|<\/?(html|head|body)[^>]*>/gi, ''));
  (function index(el) {
    if (el.id) byId.set(el.id, el);
    el.children.forEach(index);
  })(document);
  document.body = document.head = document;

  /* ---------- Time ---------- */
  const clock = { now: 0, frames: [], timers: new Map(), id: 1 };
  const timer = (fn, ms, every) => {
    clock.timers.set(clock.id, { fn, at: clock.now + (ms || 0), every });
    return clock.id++;
  };
  const settle = async () => {
    for (let i = 0; i < 40; i++) await null; // the page's promises
    await new Promise(done => realImmediate(done));
  };
  const realImmediate = setImmediate;

  /* ---------- Downloads ---------- */
  // Keep the full request log and measure map budgets independently of the soundtrack.
  const net = { mode: 'ok', bytes: 0, files: [], nonMusic: { bytes: 0, files: [] }, partly: 0 }; // partly: while 'offline', this many downloads still work first
  async function fetchFile(url, { signal } = {}) {
    if (server && /^https?:/.test(url)) return server(String(url), arguments[1] || {});
    if (!String(url).startsWith('src/')) return new Promise(() => {});
    const refused = () => Object.assign(new Error('aborted'), { name: 'AbortError' });
    if (signal && signal.aborted) throw refused();
    if (net.mode === 'stalled') return new Promise((_, no) => signal.addEventListener('abort', () => no(refused())));
    if (net.mode === 'offline' && net.partly-- <= 0) throw new TypeError('Failed to fetch');
    url = String(url).split('?')[0]; // (the mark of a file that stays on the device: src/util/kept-files.js)
    const data = fs.readFileSync(path.join(root, url));
    net.bytes += data.length;
    net.files.push(url);
    if (!/^src\/audio\/music\/((second|lime)\/)?(menu|walk|shop|air|race|landing)\.mp3$/.test(url)) {
      net.nonMusic.files.push(url);
      net.nonMusic.bytes += data.length;
    }
    return new Response(data);
  }

  /* ---------- The browser's window ---------- */
  const store = new Map([
    ['groundhorny.dayHigh', 'hot'],
    ['groundhorny.callsign', 'Tester'], // (career mode asks for a name before anything: ui/career-ui.js)
    ['groundhorny.ctrlSeen', 'touch,tilt,keys,pad,twin'], // (no controls card over a launch at the hills: ui/controls-card.js)
    ['groundhorny.tryouts', '0'], // (the ideas being tried out: app/tryouts.js)
    ['groundhorny.flySpeed', '1'], // (the tests that time things run at 100%: app/main-loop.js)
    ['groundhorny.goldenDoor', 'classic'], // (these tests are of the classic game: they go in past Golden Hour's start screen, golden/boot.js)
    ...Object.entries(saved).map(([k, v]) => ['groundhorny.' + k, String(v)]),
    ...Object.entries(storage)
  ]);
  for (const [k, v] of Object.entries(saved)) if (v === null) store.delete('groundhorny.' + k); // (a first visit: callsign: null)
  // P.room.most: how many characters of saves this browser holds
  const room = { most: Infinity, used: () => [...store].reduce((n, [k, v]) => n + k.length + v.length, 0) };
  const localStorage = new Proxy(
    {
      getItem: k => store.get(k) ?? null,
      setItem(k, v) {
        if (room.used() - (store.get(k) || '').length + String(v).length > room.most)
          throw Object.assign(new Error('full'), { name: 'QuotaExceededError' });
        store.set(k, String(v));
      },
      removeItem: k => void store.delete(k),
      key: i => [...store.keys()][i] ?? null,
      get length() {
        return store.size;
      }
    },
    {
      ownKeys: () => [...store.keys()],
      getOwnPropertyDescriptor: (_, k) => ({ value: store.get(k), enumerable: true, configurable: true })
    }
  );
  const sound = { state: 'none', made: 0 };
  const counts = { frames: 0, draws: 0, renderers: 0 };
  const define = (k, value) => Object.defineProperty(g, k, { value, configurable: true, writable: true });
  const onWindow = {}; // type -> what listens for it on the window
  const browser = {
    window: g,
    self: g,
    top: g,
    document,
    localStorage,
    location: { search: '', href: 'http://localhost/', pathname: '/', hash: '', reload() {} },
    navigator: { userAgent: phone ? 'Android Mobile' : 'computer', maxTouchPoints: phone ? 5 : 0, getGamepads: () => [] },
    screen: { width: 800, height: 400, orientation: { angle: 0, addEventListener() {} } },
    innerWidth: 800,
    innerHeight: 400,
    devicePixelRatio: 1,
    performance: { now: () => clock.now },
    matchMedia: q => ({ matches: phone && /pointer:coarse/.test(q) && !/any/.test(q), addEventListener() {}, addListener() {} }),
    getComputedStyle: () => ({ visibility: 'visible' }),
    addEventListener(type, fn) {
      (onWindow[type] = onWindow[type] || []).push(fn);
    },
    removeEventListener(type, fn) {
      onWindow[type] = (onWindow[type] || []).filter(f => f !== fn);
    },
    dispatchEvent(e) {
      let stopped = false;
      e.stopImmediatePropagation = () => (stopped = true);
      for (const fn of onWindow[e.type] || []) if (!stopped) fn(e);
    },
    requestAnimationFrame: fn => (counts.frames++, clock.frames.push(fn)),
    cancelAnimationFrame() {},
    setTimeout: (fn, ms) => timer(fn, ms, 0),
    setInterval: (fn, ms) => timer(fn, ms, Math.max(1, ms)),
    clearTimeout: id => clock.timers.delete(id),
    clearInterval: id => clock.timers.delete(id),
    fetch: fetchFile,
    MutationObserver: function () {
      return harmless();
    },
    ResizeObserver: function () {
      return harmless();
    },
    Image: function () {
      return harmless();
    },
    AudioContext: function () {
      sound.made++;
      sound.state = 'running';
      return new Proxy(
        { currentTime: 0, sampleRate: 100, suspend: () => (sound.state = 'suspended'), resume: () => (sound.state = 'running') },
        { get: (t, k) => (k === 'state' ? sound.state : k in t ? t[k] : harmless()) }
      );
    }
  };
  for (const [k, v] of Object.entries(browser)) define(k, v);
  // The date starts at the same moment in every run and goes on with the page's own clock: some of the weather is drawn from it.
  if (/native code/.test(Date.now)) Date.now = () => 1766600000000 + Math.floor(clock.now);

  console.warn = () => {}; // (three.js repeats one harmless warning hundreds of times)

  /* ---------- three.js, without a picture ---------- */
  let THREE = null;
  try {
    THREE = Object.assign({}, require('three'));
  } catch (e) {
    /* not installed: the menus still run */
  }
  const has3D = !!THREE;
  define('THREE', THREE || harmless(true));
  if (has3D) {
    THREE.WebGLRenderer = function () {
      if (!webgl) throw new Error('Error creating WebGL context.');
      counts.renderers++;
      const quiet = harmless(),
        kept = { render: () => counts.draws++ }; // and what the game sets on it (the exposure)
      return new Proxy(kept, { get: (_, k) => (k in kept ? kept[k] : quiet) });
    };
    THREE.Sky = undefined; // (the game then paints its own simple sky dome)
  }

  /* ---------- Scripts ---------- */
  const queue = [];
  const scripts = text =>
    [...text.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)].map(([, a, code]) => ({ src: (a.match(/src="([^"]+)"/) || [])[1], code }));
  document.write = text => queue.unshift(...scripts(text)); // a script that writes script tags: they run next
  const start = { bytes: 0, files: 0 }; // what the page itself loads
  function run(code, filename) {
    return vm.runInThisContext(code, { filename: filename || 'test' });
  }
  page = {
    document,
    runScript(el) {
      const { src } = el; // (a file that the page asks for later on: src/workshop/door.js)
      if (!el.textContent && !src) return;
      try {
        if (src) run(fs.readFileSync(path.join(root, src), 'utf8'), src);
        else run(el.textContent, (el.textContent.match(/sourceURL=(\S+)/) || [])[1]);
      } catch (e) {
        errors.push(e.stack.split('\n').slice(0, 3).join(' | '));
      }
      if (src && el.onload) el.onload();
    }
  };
  queue.push(...scripts(html));
  while (queue.length) {
    const { src, code } = queue.shift();
    if (/^https?:/.test(src)) continue; // three.js and Sky.js: above
    if (src && stillMenu !== undefined) g.SW_STILL_MENU = stillMenu; // (set by the page's own start-up script, before the first file)
    const text = src ? fs.readFileSync(path.join(root, src), 'utf8') : code;
    if (src) {
      start.bytes += Buffer.byteLength(text);
      start.files++;
    }
    try {
      run(text, src || 'index.html');
    } catch (e) {
      errors.push(`${src || 'inline script'}: ${e.stack.split('\n').slice(0, 3).join(' | ')}`);
    }
  }

  if (!van) run('if (SW.FEAT) SW.FEAT.vanHome = false;');
  if (!setupFirst) run('if (SW.FEAT) SW.FEAT.setupFirst = false;');
  if (!tour) run('if (SW.FEAT) SW.FEAT.tour = false;');
  if (!report)
    run('if (SW.weatherReport) { SW.weatherReport.due = () => {}; SW.weatherReport.openTomorrow = () => !!SW.fullDay.tomorrow(); }'); // (the next day is drawn all the same)

  /* ---------- What a test does ---------- */
  // Let the page run for some of its own seconds, or until a test in the game's scope is true. Real time is only spent on the work itself.
  async function wait(seconds, until) {
    const end = clock.now + seconds * 1000;
    while (clock.now < end) {
      if (until && run(until)) return true;
      clock.now += 1000 / 60;
      for (const [id, t] of [...clock.timers])
        if (t.at <= clock.now) {
          if (t.every) t.at += t.every;
          else clock.timers.delete(id);
          t.fn();
        }
      for (const fn of clock.frames.splice(0)) fn(clock.now);
      await settle();
    }
    return until ? !!run(until) : true;
  }
  const words = el => el.textContent.replace(/\s+/g, ' ').trim();
  // The element with this selector, or the button on the screen with these words.
  function find(what) {
    if (/^[#.\[]/.test(what)) return document.querySelector(what);
    const buttons = document.querySelectorAll('button, a').filter(b => b.onScreen);
    return buttons.find(b => words(b) === what) || buttons.find(b => words(b).startsWith(what)) || null;
  }
  async function click(what) {
    const el = find(what);
    if (!el || !el.onScreen) throw new Error(`not on the screen: ${what}`);
    el.click();
    await settle();
    await wait(0.2); // (the menu moves on to the next step after a moment)
  }
  return {
    run,
    wait,
    click,
    find,
    text: what => words(find(what)),
    shows: what => {
      const el = find(what);
      return !!el && el.onScreen;
    },
    errors,
    has3D,
    net,
    room,
    sound,
    start,
    store,
    get frames() {
      return counts.frames;
    },
    get draws() {
      return counts.draws;
    },
    get renderers() {
      return counts.renderers;
    }
  };
}
module.exports = { open };
