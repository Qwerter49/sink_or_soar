/* Music switching with a controllable audio clock. Uses src/audio/music.js, no browser or hardware required.
   Run with npm run sound-mix. The phone-menu and workshop tests cover the page entry points. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const requests = [],
  played = [];
const ctx = {
  currentTime: 0,
  decodeAudioData: async file => ({ file, duration: 45 }),
  createGain() {
    return {
      connect() {},
      disconnect() {},
      gain: {
        setTargetAtTime(v) {
          this.value = v;
        }
      }
    };
  },
  createBufferSource() {
    return {
      connect(gain) {
        this.level = gain.gain;
        return gain;
      },
      disconnect() {},
      start(t, offset) {
        this.offset = offset;
        played.push(this);
      },
      stop(t) {
        this.stopped = t;
      }
    };
  }
};
const mix = { music: 40, muted: false };
const SW = { audio: { ctx: () => ctx, out: () => ({}) }, workshop: { isOpen: false }, feedback: { mix } };
const env = {
  state: 'menu',
  SW,
  AbortController,
  console,
  document: {
    hidden: false,
    addEventListener(name, callback) {
      this[name] = callback;
    }
  },
  fetch(file, options) {
    assert.ok(fs.statSync(path.join(__dirname, '..', file)).size > 10000, file);
    return new Promise(resolve =>
      requests.push({ file, signal: options.signal, finish: () => resolve({ ok: true, arrayBuffer: async () => file }) })
    );
  }
};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/audio/music.js'), 'utf8'), env);
const change = s => {
  env.state = s;
  SW.music.sync();
};
const finish = async key => {
  const request = requests.findLast(r => r.file === 'src/audio/music/' + key + '.mp3');
  assert.ok(request, key);
  request.finish();
  await new Promise(resolve => setImmediate(resolve));
};
(async () => {
  assert.equal(requests.length, 0);
  change('menu');
  change('menu');
  assert.equal(requests.length, 1);
  await finish('menu');
  const menu = played[0],
    menuLevel = menu.level.value;
  assert.ok(menu.loop && menu.level.value > 0);
  ctx.currentTime = 8;
  SW.workshop.isOpen = true;
  SW.music.sync();
  SW.workshop.isOpen = false;
  change('menu');
  assert.ok(requests[1].signal.aborted);
  await finish('shop');
  assert.deepEqual(played, [menu], 'a stale workshop decode cannot take over');
  change('setup');
  await finish('walk');
  assert.ok(menu.stopped > 8, 'crossfade stops the old track');
  change('ready');
  assert.equal(requests.length, 3);
  SW.workshop.isOpen = true;
  SW.music.sync();
  await finish('shop');
  assert.ok(played[1].stopped);
  SW.workshop.isOpen = false;
  change('launch');
  await finish('air');
  change('flying');
  change('finished');
  const air = played.at(-1);
  assert.ok(air.level.value < menuLevel);
  const volume = air.level.value;
  mix.music = 20;
  SW.music.sync();
  assert.equal(air.level.value, volume / 2);
  assert.equal(requests.length, 5, 'no restarts across launch, flight and finish');
  change('paused');
  assert.ok(air.stopped && !SW.music.active());
  change('menu');
  await finish('menu');
  assert.equal(played.at(-1).offset, 8, 'return to the previous position');
  mix.muted = true;
  SW.music.sync();
  assert.ok(!SW.music.active());
  mix.muted = false;
  mix.music = 0;
  SW.music.sync();
  assert.equal(requests.length, 6, 'no requests while muted or turned down');
  mix.music = 50;
  SW.music.sync();
  env.document.hidden = true;
  env.document.visibilitychange();
  await finish('menu');
  assert.ok(!SW.music.active() && requests.at(-1).signal.aborted);
  console.log('ok   four loops, crossfades, resume, mixer volume, stale requests and hidden tabs');
})().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
