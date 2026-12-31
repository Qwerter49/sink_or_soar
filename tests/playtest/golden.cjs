/* Golden Hour, flown by its own bot in a hidden Chrome on this computer's graphics card (browser.cjs), on a scripted clock.
   It flies one whole run, prints how it went (where the daylight stood every 20 s, what was collected, how it ended) and saves pictures of
   the screen, HUD and all.
   Usage: node tests/playtest/golden.cjs [--course lookout] [--glider falcon] [--skill 0.8] [--shots 6] [--max 600] [--out folder]
            [--gfx ultra] [--width 1600] [--height 900] [--result] [--title]
     --shots   pictures spread over the run (0: none; a run without pictures takes well under a minute)
     --max     s of flying after which the run is stopped
     --result  also a picture of the result screen;  --title  also one of the start screen
   Uses: tests/playtest/browser.cjs, the game's src/golden/bot.js. */
'use strict';
const fs = require('fs'),
  path = require('path'),
  { open } = require('./browser.cjs');
const arg = (name, fallback) => {
  const i = process.argv.indexOf('--' + name);
  return i < 0 ? fallback : process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true;
};
const course = arg('course', 'lookout'),
  glider = arg('glider', 'falcon'),
  skill = +arg('skill', 0.8),
  shots = +arg('shots', 6),
  most = +arg('max', 600),
  gfx = arg('gfx', 'ultra'),
  width = +arg('width', 1600),
  height = +arg('height', 900),
  out = path.resolve(arg('out', path.join(__dirname, 'out', 'golden')));

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await open({ root: path.join(__dirname, '..', '..'), width, height });
  const page = await browser.load({ seed: +arg('seed', 1), saved: { world: 'lookout', mode: 'free', goldenDoor: 'golden' } });
  const picture = async name => {
    await page.call(() => {
      P.shot({ width: 16, height: 9 }); // (draws the game's picture: the page's own frames draw nothing here)
      return 1;
    });
    const { data } = await page.tell('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
    const file = path.join(out, name + '.jpg');
    fs.writeFileSync(file, Buffer.from(data, 'base64'));
    console.log('picture', file);
  };
  try {
    if (arg('title', false)) await picture(`${course}-title`);
    const started = await page.call(
      async (course, glider, skill, gfx) => {
        const GH = SW.golden;
        if (SW.gfx.level() !== gfx) SW.gfx.setQuality(gfx);
        GH.unlocked = () => true; // (every glider and course, for the test)
        GH.start(course, glider);
        for (let i = 0; i < 900 && GH.phase !== 'run'; i++) {
          await new Promise(r => PLAY_CLOCK.realTimeout(r, 0));
          P.tick(0.1);
        }
        GH.bot.skill = skill;
        GH.bot.on = true;
        return {
          phase: GH.phase,
          level: SW.gfx.level(),
          len: GH.course && Math.round(GH.course.len),
          lights: GH.course && GH.course.lights.length,
          errors: GH.errors
        };
      },
      course,
      glider,
      skill,
      gfx
    );
    console.log('started', JSON.stringify(started));
    if (started.phase !== 'run') throw new Error('the run did not start');
    const slice = 5; // s of flying between looks
    let flown = 0,
      nextShot = shots ? 8 : 1e9,
      n = 0,
      state = null;
    while (flown < most) {
      state = await page.call(secs => {
        const GH = SW.golden;
        P.tick(secs, () => GH.phase !== 'run');
        const run = GH.run;
        return { phase: GH.phase, t: run.t, s: run.s, len: GH.course.len, day: run.daylight, errors: GH.errors };
      }, slice);
      flown += slice;
      if (state.phase !== 'run') break;
      if (flown >= nextShot) {
        await picture(`${course}-${glider}-${String(++n).padStart(2, '0')}-${Math.round(state.t)}s`);
        nextShot += Math.max(10, (state.len / 45 - 8) / Math.max(1, shots - 1)); // (spread over a run of the usual length)
      }
    }
    const end = await page.call(wantResult => {
      const GH = SW.golden;
      if (GH.phase === 'run') GH.finish('sunset'); // (stopped by --max)
      P.tick(wantResult ? 9 : 0.1);
      const r = GH.result || {},
        log = GH.bot.log;
      return {
        result: {
          reason: r.reason,
          s: Math.round(r.s),
          len: Math.round(r.len),
          camp: r.camp,
          time: Math.round(r.time),
          left: Math.round(r.left),
          light: r.light,
          lights: r.lights,
          rings: r.rings,
          tops: r.tops,
          touches: r.touches,
          topSpeed: Math.round(r.topSpeed * 2.237),
          score: r.score,
          bestChain: r.bestChain
        },
        log: log.filter((e, i) => i % 20 === 0 || i === log.length - 1),
        touches: GH.bot.touches,
        errors: GH.errors,
        phase: GH.phase
      };
    }, !!arg('result', false));
    console.log('result', JSON.stringify(end.result));
    for (const e of end.log)
      console.log(
        `  t ${String(e.t).padStart(3)} s  ${String(e.s).padStart(5)} m  day ${String(e.day).padStart(5)}  ${String(Math.round(e.v * 2.237)).padStart(3)} mph  high ${String(e.high).padStart(4)}  off ${String(e.off).padStart(4)}  lights ${String(e.light).padStart(3)}  camp ${e.camp}  touches ${e.touches}  flow ${e.flow}`
      );
    for (const e of end.touches)
      console.log(
        `  ${e.kind} (${e.what}) at ${e.t} s  ${e.s} m  off ${e.off}  high ${e.high}  ${Math.round(e.v * 2.237)} mph  flying to a ${e.to} (off ${e.toOff})`
      );
    if (end.errors.length) console.log('errors in the mode:', end.errors);
    if (page.errors.length) console.log('errors on the page:', page.errors.slice(0, 8));
    if (arg('result', false)) await picture(`${course}-${glider}-result`);
  } finally {
    await page.close().catch(() => {});
    await browser.close();
  }
})().catch(e => {
  console.error(e);
  process.exit(1);
});
