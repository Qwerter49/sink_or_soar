/* Golden Hour sound (src/audio/golden-sound.js): records the pretend run of src/dev/golden-sound.html in a real browser's sound engine,
   with no sound card, and checks the levels: never silent while flying, never clipping, the band builds along the run, and it ends in the
   calm afterglow. Also that every call is safe with no sound at all.
   Run: node tests/golden-sound.cjs [out.wav]   (with a path, the recording is saved there to listen to)
   Needs Playwright with Chromium (as tests/playtest does); not part of the GitHub check. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const SECONDS = 104;

// 1. Without a browser and without sound: every call must be a quiet no-op.
{
  const box = vm.createContext({ SW: {}, document: { hidden: false }, setInterval: () => 1, clearInterval() {} });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/audio/golden-sound.js'), 'utf8'), box);
  const G = box.SW.goldenSound;
  for (const name of Object.keys(G)) if (typeof G[name] === 'function' && !['attach', 'pump'].includes(name)) G[name]();
  G.begin({ seed: 3 });
  assert.equal(G.on, true, 'begin() turns it on even before there is sound');
  G.end();
  assert.equal(G.on, false);
  console.log('ok  every call is safe with no sound');
}

function wav(rate, left, right) {
  const n = left.length,
    out = Buffer.alloc(44 + n * 4);
  out.write('RIFF', 0);
  out.writeUInt32LE(36 + n * 4, 4);
  out.write('WAVEfmt ', 8);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(2, 22);
  out.writeUInt32LE(rate, 24);
  out.writeUInt32LE(rate * 4, 28);
  out.writeUInt16LE(4, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36);
  out.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, left[i])) * 32767), 44 + i * 4);
    out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, right[i])) * 32767), 46 + i * 4);
  }
  return out;
}

(async () => {
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('file://' + path.join(__dirname, '../src/dev/golden-sound.html'));
  // The page sends the samples back as base64 16 bit numbers: plain arrays of a few million numbers are too slow to pass.
  const got = await page.evaluate(async seconds => {
    const r = await renderRun(seconds);
    const pack = a => {
      const bytes = new Uint8Array(Int16Array.from(a, x => Math.round(Math.max(-1, Math.min(1, x)) * 32767)).buffer);
      let s = '';
      for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
      return btoa(s);
    };
    let peak = 0;
    for (const a of [r.left, r.right]) for (let i = 0; i < a.length; i++) peak = Math.max(peak, Math.abs(a[i]));
    return { rate: r.rate, left: pack(r.left), right: pack(r.right), log: r.log, peak };
  }, SECONDS);
  await browser.close();
  assert.deepEqual(errors, [], 'no errors on the page');
  const unpack = b64 => {
    const b = Buffer.from(b64, 'base64');
    return Float32Array.from(new Int16Array(b.buffer, b.byteOffset, b.length / 2), x => x / 32767);
  };
  const left = unpack(got.left),
    right = unpack(got.right);
  if (process.argv[2]) fs.writeFileSync(process.argv[2], wav(got.rate, left, right));

  // Loudness in 4 s windows (root mean square, both ears).
  const windows = [];
  for (let from = 0; from + 4 <= SECONDS; from += 4) {
    let sum = 0;
    for (let i = from * got.rate; i < (from + 4) * got.rate; i++) sum += left[i] * left[i] + right[i] * right[i];
    windows.push(Math.sqrt(sum / (8 * got.rate)));
  }
  console.log('    peak ' + got.peak.toFixed(3) + ', loudness by 4 s: ' + windows.map(x => x.toFixed(3)).join(' '));
  console.log(
    '    band: ' + got.log.map(s => `${s.t}s ${s.mode} ${s.intensity.toFixed(2)}>${s.target.toFixed(2)}${s.low ? 'L' : ''}`).join(' | ')
  );
  assert.ok(got.peak < 0.98, 'never clips (peak ' + got.peak + ')');
  assert.ok(got.peak > 0.15, 'loud enough to hear (peak ' + got.peak + ')');
  const flying = windows.slice(0, 22);
  assert.ok(Math.min(...flying) > 0.008, 'never silent while flying');
  assert.ok(Math.max(...windows) < 0.3, 'never a wall of sound');
  const at = t => got.log.find(s => s.t === t);
  assert.ok(at(85).intensity > at(10).intensity + 0.3, 'the band builds along the run');
  assert.equal(at(100).mode, 'glow', 'after the win the calm afterglow plays');
  assert.ok(windows[25] < windows[20], 'the afterglow is quieter than the finish');
  console.log('ok  the recorded run: levels, build and afterglow');
})().catch(e => {
  console.error(e);
  process.exit(1);
});
