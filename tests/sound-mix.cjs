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
const SW = {
  audio: { ctx: () => ctx, out: () => ({}) },
  workshop: { isOpen: false },
  feedback: { mix },
  keptFile(file, { signal }) {
    assert.ok(fs.statSync(path.join(__dirname, '..', file)).size > 10000, file);
    return new Promise(resolve => requests.push({ file, signal, finish: () => resolve({ buffer: file }) }));
  }
};
const env = {
  state: 'menu',
  window: { SW_FEATURES: { music2: true, musicLime: true } },
  racing: () => false,
  isComp: () => env.comp === true,
  SW,
  AbortController,
  console,
  document: {
    hidden: false,
    addEventListener(name, callback) {
      this[name] = callback;
    }
  }
};
const code = fs.readFileSync(path.join(__dirname, '../src/audio/music.js'), 'utf8');
vm.runInNewContext(code, env);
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
  // The second set (SW_FEATURES.music2): its own files and loop points, a piece for competitions and one after the landing
  env.document.hidden = false;
  mix.tracks = 1;
  change('menu');
  await finish('second/menu');
  assert.ok(played.at(-1).loop && played.at(-1).loopEnd > 30);
  change('flying');
  await finish('second/air');
  ctx.currentTime += 110; // past the loop's end: a pause keeps the place inside the loop
  change('paused');
  change('flying');
  await finish('second/air');
  const { offset, loopStart, loopEnd } = played.at(-1);
  assert.ok(offset >= loopStart && offset < loopEnd, String(offset));
  change('landed');
  await finish('second/landing');
  const landing = played.at(-1);
  assert.equal(landing.loop, false);
  landing.onended();
  assert.ok(!SW.music.active(), 'the landing piece plays once');
  env.comp = true;
  change('ready');
  await finish('second/walk');
  change('launch');
  await finish('second/race');
  change('ready');
  await finish('second/walk');
  // (a release leaves lime/ out while its switch is off, docs/DEV-ONLY.md)
  if (fs.existsSync(path.join(__dirname, '../src/audio/music/lime'))) {
    mix.tracks = 2; // all from one song: its own cuts, and the other set's workshop piece
    SW.music.sync();
    await finish('lime/walk');
    SW.workshop.isOpen = true;
    SW.music.sync();
    await finish('second/shop');
    SW.workshop.isOpen = false;
    env.comp = false;
    change('launch');
    await finish('lime/air');
    assert.ok(played.at(-1).loopStart > 11);
    mix.flight = false; // no music in the air: the set-up area keeps its piece
    change('ready');
    await finish('lime/walk');
    change('flying');
    assert.ok(!SW.music.active(), 'flight music off');
    mix.flight = true;
    SW.music.sync();
    await finish('lime/air');
  } else {
    env.window.SW_FEATURES.musicLime = false;
    env.comp = false;
    mix.tracks = 2;
    change('launch');
    await finish('second/air');
  }
  env.window.SW_FEATURES.musicLime = false; // Lime was picked, but this page has none: Mix plays
  SW.music.sync();
  await finish('second/air');
  env.window.SW_FEATURES.music2 = false;
  const before = requests.length;
  change('menu');
  await finish('menu');
  assert.equal(requests.length, before + 1, 'without the switch only the first set');
  console.log('ok   the two other sets: loops, competitions, one landing piece, and off without their switch');

  // The uploaded songs (SW_FEATURES.musicNew): every one has its file, and they play through all places one after the other, at each place's level
  const LIST = /const UPLOADS = (\[[\s\S]*?\]);/;
  for (const { id, title } of JSON.parse(code.match(LIST)[1]))
    assert.ok(title && /^[a-z0-9-]+$/.test(id) && fs.existsSync(path.join(__dirname, '../src/audio/music/new', id + '.mp3')), id);
  const use = songs => {
    change('paused');
    vm.runInNewContext(
      code.replace(LIST, () => 'const UPLOADS = ' + JSON.stringify(songs) + ';'),
      env
    );
  };
  SW.keptFile = (file, { signal }) => new Promise(resolve => requests.push({ file, signal, finish: () => resolve({ buffer: file }) }));
  env.window.SW_FEATURES = { music2: true, musicNew: true };
  mix.tracks = 3;
  mix.music = 50;
  use([]);
  change('menu');
  assert.ok(!SW.music.hasNew());
  await finish('second/menu'); // none uploaded yet: Mix
  use([
    { id: 'b', title: 'Song B' },
    { id: 'a', title: 'Song A' }
  ]);
  change('menu');
  await finish('new/b');
  const first = played.at(-1),
    inMenu = first.level.value,
    asked = requests.length;
  change('setup');
  change('flying');
  assert.equal(requests.length, asked, 'one song goes on from the menu into the flight');
  assert.ok(first.level.value < inMenu && !first.stopped, 'and is quieter there');
  first.onended();
  await finish('new/a');
  assert.equal(SW.music.songTitle(), 'Song A');
  assert.equal(played.at(-1).level.value, first.level.value);
  SW.music.skip();
  await finish('new/b');
  assert.equal(played.at(-1).offset, 0);
  env.window.SW_FEATURES.musicNew = false;
  SW.music.sync();
  await finish('second/air');
  use([{ id: 'a', title: 'Song A' }]);
  env.window.SW_FEATURES.musicNew = true;
  change('menu');
  await finish('new/a');
  assert.ok(played.at(-1).loop, 'a single song goes round');
  console.log('ok   uploaded songs: one after the other, through every place, and off without their switch');
})().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
