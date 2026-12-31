/* For pictures and timings of the PC graphics on a computer whose graphics card must not be pushed: checks before a run, a watch during it, and
   frames drawn one by one with pauses. (A Max run without pauses made this project's test computer lose its graphics driver.)
     const gentle = require('./gently.cjs'), watch = gentle.start(folder);   throws when the card's power limit is over LIMIT or another test browser runs
     await browser.load({ clock: 'real', pace: gentle.PACE, ... })           the page's own frames come this far apart, ms (browser.cjs)
     await page.evaluate(gentle.PAGE)                                        GENTLY in the page: GENTLY.frames(n) draws n frames, each finished by the card
                                                                             before a pause; resolves to { whole, page, longest, name }: ms of the quickest
                                                                             whole frame, of the page's own part in it, and the longest single draw pass
     watch.stop()                                                            ends the log card.csv; returns { hottest, power, lost }: lost: display driver
                                                                             errors (event 4101) since the start
   A run ends itself after MOST ms, whatever it is doing.
   Uses: nvidia-smi, PowerShell (Windows). Used by: alps-max.cjs. */
'use strict';
const fs = require('fs'),
  path = require('path'),
  { spawn, spawnSync } = require('child_process');
const LIMIT = 175, // W
  PACE = 400, // ms
  MOST = 58e3; // ms
const ask = (exe, args) => (spawnSync(exe, args, { encoding: 'utf8', windowsHide: true }).stdout || '').trim(),
  shell = command => ask('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command]);

function start(folder) {
  const limit = parseFloat(ask('nvidia-smi', ['--query-gpu=power.limit', '--format=csv,noheader,nounits']));
  if (!(limit <= LIMIT)) throw new Error(`The graphics card's power limit is ${limit} W, not ${LIMIT} W: no run`);
  const others = shell(
    `@(Get-CimInstance Win32_Process -Filter "Name='chrome.exe' or Name='msedge.exe'" | Where-Object { $_.CommandLine -like '*--headless*' }).Count`
  );
  if (others !== '0') throw new Error(`Another test browser is running (${others} processes): no run`);
  const file = path.join(folder, 'card.csv'),
    from = Date.now(),
    out = fs.openSync(file, 'w'),
    log = spawn(
      'nvidia-smi',
      [
        '--query-gpu=timestamp,temperature.gpu,power.draw,utilization.gpu,memory.used,clocks.sm',
        '--format=csv,noheader,nounits',
        '-l',
        '1'
      ],
      {
        stdio: ['ignore', out, 'ignore'],
        windowsHide: true
      }
    );
  return {
    stop() {
      log.kill();
      fs.closeSync(out);
      const rows = fs
          .readFileSync(file, 'utf8')
          .trim()
          .split('\n')
          .map(l => l.split(',').map(s => parseFloat(s))),
        most = k => Math.max(...rows.map(r => r[k]).filter(Number.isFinite)),
        lost = shell(
          `@(Get-WinEvent -FilterHashtable @{LogName='System';Id=4101;StartTime=(Get-Date).AddSeconds(-${Math.ceil((Date.now() - from) / 1000) + 5})} -ErrorAction SilentlyContinue).Count`
        );
      return { hottest: most(1), power: most(2), lost: +lost };
    }
  };
}

// In the page. Every pass is waited for, so no two are ever queued up; that also times each.
const PAGE = `window.GENTLY = (() => {
  const r = E.renderer, gl = r.getContext(), draw = SW.gfx.render, real = r.render.bind(r), dot = new Uint8Array(4), rest = ms => { const t = performance.now(); while (performance.now() - t < ms); };
  let page = 0, whole = 0, longest = 0, name = '';
  const wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
  const settled = () => { const was = r.getRenderTarget(); r.setRenderTarget(null); wait(); r.setRenderTarget(was); };
  r.render = (scene, camera) => {
    const a = performance.now(); real(scene, camera); const b = performance.now(); settled(); const c = performance.now();
    page += b - a; whole += c - a; if (c - b > longest) { longest = c - b; name = (scene.material && scene.material.name) || (scene.isScene ? 'scene' : 'pass'); }
    if (c - a > 8) rest(4);
  };
  SW.gfx.render = () => {}; // (the page's own frames draw nothing any more)
  return {
    draw,
    async frames(n, pause = 120) {
      let best = 1e9, own = 0; longest = 0;
      for (let i = 0; i < n; i++) { page = whole = 0; const t = performance.now(); draw(); settled(); const all = performance.now() - t; if (all < best) { best = all; own = all - (whole - page); } await new Promise(ok => setTimeout(ok, pause)); }
      return { whole: +best.toFixed(1), page: +own.toFixed(1), longest: +longest.toFixed(1), name };
    }
  };
})(); 1`;
module.exports = { start, PAGE, PACE, MOST };
