/* The training hills' lessons (src/modes/lessons.js): flown through the real menus by a test pilot who flares, or doesn't. A lesson sets its hill,
   wind, glider and hour, passes when flown as asked, opens the next one, and leaves your own picks as they were. The cues are flown by a pilot who
   does only what they say.
   Run: npm run lessons (falcon: the course on the Falcon in career mode). Needs three (npm install).
   What it can't show: how the line before the run and the results screen look. */
'use strict';
const { open } = require('./page.cjs');

let failed = 0;
function check(what, ok, got) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok || got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
}
/* The test pilot: holds the wings level and the bar a little in until the feet leave the ground, then hands off; flare: all the way out just above
   the grass. turn: the barrel it flies at after take-off (its angle, minus to the left; 0 the middle one), from: s after take-off. A barrel under the nose: straight on */
const pilot = (flare, turn = 0, from = 0.8) => `readInput = () => {
  const standing = state === 'ready' || state === 'launch',
    low = S.airT > 2 && S.pos.y - E.groundAt(S.pos.x, S.pos.z) - SW.hillFlight.WHEELS < 1.3;
  input.pitch = standing ? clamp(0.12 + S.lA / 12, -1, 1) : ${flare} && low ? -1 : 0;
  if (standing) input.roll = clamp(-S.lB / 10, -1, 1);
  else {
    axes();
    const st = E.world.start,
      way = Math.atan2(st.dx * S.vel.z - st.dz * S.vel.x, st.dx * S.vel.x + st.dz * S.vel.z) / DEG,
      bank = Math.atan2(-_r.y, _u.y) / DEG,
      B = SW.hillsGround.barrels(GL.key).find(b => b.angle === ${turn}),
      dx = B.x - S.pos.x,
      dz = B.z - S.pos.z,
      to = Math.atan2(st.dx * dz - st.dz * dx, st.dx * dx + st.dz * dz) / DEG,
      want = S.airT > ${from} && !low && Math.hypot(dx, dz) > 8 ? clamp((to - way) * 1.2, -30, 30) : 0;
    input.roll = clamp((want - bank) / 10, -1, 1);
  }
}`;
const NOW = `({ on: SW.lessons.on(), n: SW.lessons.current(), glider: GL.key, hill: SW.hill(), wind: wind.level, cross: wind.dayCross,
  hour: SW.dayLight.morning, kind: S.landKind, title: $('resTitle').textContent, button: $('btnAgain').textContent, tag: $('resTag').textContent,
  sub: $('resSub').textContent, saved: store.get('lessons') || '0' })`;

/* A pilot who does nothing but what the cues say */
const follower = `readInput = () => {
  const standing = state === 'ready' || state === 'launch',
    cue = standing ? '' : SW.lessons.cue();
  if (standing) {
    window.SAID = new Set();
    window.BAR = 0;
    input.pitch = clamp(0.12 + S.lA / 12, -1, 1);
    input.roll = clamp(-S.lB / 10, -1, 1);
    return;
  }
  if (cue) SAID.add(cue);
  if (cue === 'PULL IN A LITTLE') BAR = 0.3;
  if (cue === 'EASE OUT') BAR = 0.2;
  if (cue === 'LET IT OUT') BAR = 0;
  input.pitch = cue === 'PUSH NOW' ? -1 : BAR;
  axes();
  const want = { 'TURN LEFT': -30, 'TURN RIGHT': 30, 'STEER LEFT': -12, 'STEER RIGHT': 12 }[cue] || 0;
  input.roll = clamp((want - Math.atan2(-_r.y, _u.y) / DEG) / 10, -1, 1);
}`;
/* S turn: at the left barrel until the lesson has seen it for a second, then at the right one. Speed run: hands off but the bar a little (bar) in from
   just after take-off until `until` s */
const sturn = `readInput = () => {
  const standing = state === 'ready' || state === 'launch';
  input.pitch = standing ? clamp(0.12 + S.lA / 12, -1, 1) : 0;
  if (standing) {
    window.HELD = 0;
    window.LAST = 0;
    input.roll = clamp(-S.lB / 10, -1, 1);
    return;
  }
  axes();
  const st = E.world.start,
    angle = (x, z) => Math.atan2(st.dx * z - st.dz * x, st.dx * x + st.dz * z) / DEG,
    way = angle(S.vel.x, S.vel.z),
    to = a => { const b = SW.hillsGround.barrels(GL.key).find(q => q.angle === a); return angle(b.x - S.pos.x, b.z - S.pos.z); };
  if (HELD <= 1.3 && way <= Math.min(-16, to(-45) + 8)) HELD += S.airT - LAST;
  LAST = S.airT;
  const want = S.airT > 0.6 ? clamp(((HELD > 1.3 ? to(45) : Math.min(-22, to(-45))) - way) * 1.2, -30, 30) : 0;
  input.roll = clamp((want - Math.atan2(-_r.y, _u.y) / DEG) / 10, -1, 1);
}`;
const speedRun = (bar, until = 9) => `readInput = () => {
  const standing = state === 'ready' || state === 'launch';
  input.pitch = standing ? clamp(0.12 + S.lA / 12, -1, 1) : S.airT > 0.5 && S.airT < ${until} ? ${bar} : 0;
  input.roll = standing ? clamp(-S.lB / 10, -1, 1) : 0;
}`;

// Dusty talks on a card before a new lesson and after a flight (src/ui/talk.js): press through it
async function hear(P) {
  for (let i = 0; i < 60 && P.run('SW.careerUi.open()'); i++) {
    P.run(`$('ccBtns').lastElementChild.click()`);
    await P.wait(0.1);
  }
}
async function fly(P, flare, turn, script) {
  await hear(P);
  P.run(script || pilot(flare, turn));
  await P.wait(1.5);
  P.run('startLaunch()');
  await P.wait(60, '!result.hidden');
  const now = P.run(NOW);
  now.said = P.run('SW.careerUi.open()') ? P.run(`$('ccBody').textContent`) : '';
  now.sub = `${now.said.trim()} ${now.sub}`.trim(); // (what was said is part of what you are told)
  await hear(P);
  return now;
}

// The Falcon's course in career mode, from the big hill on: every lesson can be flown, and each wants its own barrel
async function falcon() {
  const P = open({
    saved: {
      flights: 3,
      world: 'lookout',
      mode: 'free',
      glider: 'sport',
      lessons: '9',
      career: JSON.stringify({ step: 2, lesson: 0, day: 3, flights: 2, seen: { welcome: 1, h1: 1, h2: 1, mountain: 1 } })
    }
  });
  const next = async from => {
    await P.click(from);
    await hear(P);
    await P.wait(20, "state === 'ready'");
    await P.wait(1);
  };
  await next('#btnCareer');
  const flown = [[0], [-45], [45], [-90, pilot(false, -90, 2.2)], [90], [0, sturn], [0, speedRun(0.2)]];
  for (const [i, [turn, script]] of flown.entries()) {
    let s;
    if (i === 1) {
      s = await fly(P, false, 0);
      check('the Falcon, 45 left flown straight: try again', s.title === 'Try again' && P.run('SW.career.progress().lesson') === 1, s);
      await next('#btnAgain');
    }
    s = await fly(P, false, turn, script);
    check(`the Falcon, lesson ${i + 1} flown as asked passes`, s.glider === 'falcon' && s.title === 'Passed', s);
    if (i < 6) await next('#btnAgain');
  }
  check('then it is off to Lookout', P.run('SW.career.progress().step') === 3, P.run('SW.career.progress()'));
  check('no errors', !P.errors.length, P.errors);
  process.exit(failed ? 1 : 0);
}

(process.argv[2] === 'falcon'
  ? falcon
  : async () => {
      const P = open({ saved: { world: 'hills', mode: 'free', flights: 3, windLevel: 2, hill: 'big', gliderHills: 'falcon' } });
      await P.click('CUSTOM FLIGHT');
      await P.click('Training Hills');
      await P.click('Free flight');
      check('the lessons are on the hills’ page', P.shows('#lessonPick'));
      check('lesson 2 is shut until lesson 1 is passed', P.run("$('lessons').children[1].disabled && !$('lessons').children[0].disabled"));

      await P.click('1. First flight');
      check('Dusty says hello first', /Dusty/.test(P.text('#ccTitle')), P.text('#ccTitle'));
      await hear(P);
      check('lesson 1 starts', await P.wait(20, "state === 'ready'"), P.errors);
      let s = P.run(NOW);
      check('on the Alpha, the small hill, calm air at 8', s.glider === 'alpha' && s.hill === 'small' && s.wind === 0 && s.hour === 8, s);
      await P.wait(0.3);
      check('Dusty has said what to do: the screen only says how to start', P.run("$('lessonLine').textContent") === '');

      s = await fly(P, false);
      check('rolling in does not pass', s.title === 'Try again' && s.button === 'TRY AGAIN' && s.saved === '0', s);
      await P.click('#btnAgain');
      await P.wait(1);
      check('the next try is the same lesson', P.run('SW.lessons.current()') === 0 && P.run('state') === 'ready');

      s = await fly(P, true);
      check('on your feet passes', s.title === 'Passed' && s.button === 'NEXT LESSON' && s.saved === '1', s);
      check('the results say which lesson it was', s.tag === 'LESSON 1 · FIRST FLIGHT', s.tag);
      await P.click('#btnAgain');
      await P.wait(1);
      s = P.run(NOW);
      check(
        'the next one has a light wind straight up the slope, at 8:15',
        s.n === 1 && s.wind === 1 && s.cross === 0 && s.hour === 8.25,
        s
      );

      s = await fly(P, true);
      check('lesson 2 can be landed on your feet in its wind', s.title === 'Passed' && s.saved === '2', s);
      check('the big hill comes next', s.button === 'NEXT LESSON', s);

      // The big hill: each lesson is failed by flying the wrong way, then passed, and leads on to the next
      const BIG = [
        [2, 8.5, 0, 45, /wandered \d+ degrees to the right/],
        [3, 8.75, -45, 45, /turn to the right\. This one goes left/],
        [4, 9, 45, 0, /degrees short of the barrel/],
        [5, 9 + 10 / 60, -90, -45, /degrees short of the barrel/],
        [6, 9 + 20 / 60, 90, 45, /degrees short of the barrel/]
      ];
      for (const [n, hour, turn, wrong, says] of BIG) {
        await P.click('#btnAgain');
        await P.wait(1);
        s = P.run(NOW);
        const label = `lesson ${n + 1}`;
        check(
          `${label}: the big hill, calm, on the Alpha`,
          s.n === n && s.hill === 'big' && s.wind === 0 && s.glider === 'alpha' && Math.abs(s.hour - hour) < 1e-9,
          s
        );
        s = await fly(P, false, wrong);
        check(`${label}: flown the wrong way it is not passed, and says why`, s.title === 'Try again' && says.test(s.sub), s);
        await P.click('#btnAgain');
        await P.wait(1);
        s = await fly(P, false, turn);
        check(
          `${label}: flown as asked and rolled in, it passes`,
          s.title === 'Passed' && s.kind === 'wheels' && s.saved === String(n + 1),
          s
        );
      }
      // The S turn and the speed run: no help, until three tries have failed
      const again = async () => {
        await P.click('#btnAgain');
        await P.wait(1);
      };
      await again();
      s = P.run(NOW);
      check('lesson 8: the S turn, on the big hill', s.n === 7 && s.hill === 'big' && s.wind === 0, s);
      s = await fly(P, false, 45);
      check('lesson 8: without the left turn first it is not passed', s.title === 'Try again' && /Go left first/.test(s.sub), s);
      await again();
      s = await fly(P, false, 0, sturn);
      check('lesson 8: left, then right, passes', s.title === 'Passed' && s.saved === '8', s);
      await again();
      for (let i = 1; i <= 3; i++) {
        s = await fly(P, false, 0, follower);
        check(`lesson 9: no help on try ${i}, so hands off fails`, s.title === 'Try again' && /bar in 0\.0 seconds/.test(s.sub), s);
        await again();
      }
      s = await fly(P, false, 0, follower);
      check('lesson 9: after three tries the cues come back, and following them passes', s.title === 'Passed' && s.saved === '9', s);
      check('the cues said to pull in', P.run("SAID.has('PULL IN A LITTLE')"), P.run('[...SAID]'));
      check('that is the whole course', s.button === 'FLY IT AGAIN' && /whole course/.test(s.sub) && P.run('SW.lessons.done()'), s);
      await again();
      s = await fly(P, false, 0, speedRun(1));
      check('the speed run fails with the bar all the way in', s.title === 'Try again' && /too much bar/.test(s.sub), s);
      await again();
      s = await fly(P, false, 0, speedRun(0.2));
      check('and passes with it a little in', s.title === 'Passed', s);
      for (const [bar, until, ok, words] of [
        [0.2, 2.5, false, 'only two seconds of it are too short'],
        [0.2, 4, true, 'three and a half seconds are enough'],
        [0.5, 5, true, 'half in passes too'],
        [0.3, 99, true, 'and so does a little in all the way to the ground']
      ]) {
        P.run('SW.lessons.set(8)');
        await again();
        s = await fly(P, false, 0, speedRun(bar, until));
        check(`the speed run: ${words}`, s.title === (ok ? 'Passed' : 'Try again'), s);
      }
      check('the cue is gone on the results page', P.run("$('lessonCue').textContent") === '');

      // The cues of the earlier lessons, followed
      for (const [n, label, word] of [
        [0, '1. First flight', 'PUSH NOW'],
        [3, '4. 45 left', 'TURN LEFT'],
        [6, '7. 90 right', 'TURN RIGHT']
      ]) {
        await P.click('#btnMenu');
        await P.wait(1);
        P.run(`SW.lessons.start(${n})`);
        await P.wait(20, "state === 'ready'");
        s = await fly(P, false, 0, follower);
        check(`following the cues passes lesson ${label}`, s.title === 'Passed', s);
        check(`lesson ${label}: it said ${word}`, P.run(`SAID.has('${word}')`), P.run('[...SAID]'));
      }

      await P.click('#btnMenu');
      await P.wait(1);
      s = P.run(NOW);
      check('the menu has your own glider, hill and wind again', !s.on && s.glider === 'falcon' && s.hill === 'big' && s.wind === 2, s);
      await P.click('#btnFlyLast');
      await P.wait(20, "state === 'ready'");
      s = P.run(NOW);
      check('a free flight afterwards is no lesson', !s.on && s.glider === 'falcon' && s.wind === 2, s);
      await P.wait(0.3);
      check('and has no lesson line', P.run("$('lessonLine').textContent") === '');
      check('no errors', !P.errors.length, P.errors);

      console.log(failed ? `\n${failed} checks FAILED` : '\nAll checks of the lessons passed');
      process.exit(failed ? 1 : 0);
    })().catch(e => {
  console.error(e);
  process.exit(1);
});
