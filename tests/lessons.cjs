/* The training hills' lessons (src/modes/lessons.js): flown through the real menus by a test pilot who flares, or doesn't. A lesson sets its hill,
   wind, glider and hour, passes when flown as asked, opens the next one, and leaves your own picks as they were. The cues are flown by a pilot who
   does only what they say.
   Run: npm run lessons. Needs three (npm install).
   What it can't show: how the line before the run and the results screen look. */
'use strict';
const { open } = require('./page.cjs');

let failed = 0;
function check(what, ok, got) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok || got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
}
/* The test pilot: holds the wings level and the bar a little in until the feet leave the ground, then hands off; flare: all the way out just above
   the grass. turn: the direction it rolls onto after take-off, degrees, minus to the left (rolling out of the turn as it gets there) */
const pilot = (flare, turn = 0) => `readInput = () => {
  const standing = state === 'ready' || state === 'launch',
    low = S.airT > 2 && S.pos.y - E.groundAt(S.pos.x, S.pos.z) - SW.hillFlight.WHEELS < 1.3;
  input.pitch = standing ? clamp(0.12 + S.lA / 12, -1, 1) : ${flare} && low ? -1 : 0;
  if (standing) input.roll = clamp(-S.lB / 10, -1, 1);
  else {
    axes();
    const st = E.world.start,
      way = Math.atan2(st.dx * S.vel.z - st.dz * S.vel.x, st.dx * S.vel.x + st.dz * S.vel.z) / DEG,
      bank = Math.atan2(-_r.y, _u.y) / DEG,
      want = S.airT > 0.8 && !low ? clamp((${turn} - way) * 1.2, -30, 30) : 0;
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
/* S turn: left to 45 and held, then right to 45. Speed run: hands off but the bar a little (bar) in from just after take-off until late */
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
    way = Math.atan2(st.dx * S.vel.z - st.dz * S.vel.x, st.dx * S.vel.x + st.dz * S.vel.z) / DEG;
  if (way <= -34) HELD += S.airT - LAST;
  LAST = S.airT;
  const want = S.airT > 0.6 ? clamp(((HELD > 1.2 ? 47 : -47) - way) * 1.2, -30, 30) : 0;
  input.roll = clamp((want - Math.atan2(-_r.y, _u.y) / DEG) / 10, -1, 1);
}`;
const speedRun = bar => `readInput = () => {
  const standing = state === 'ready' || state === 'launch';
  input.pitch = standing ? clamp(0.12 + S.lA / 12, -1, 1) : S.airT > 0.5 && S.airT < 9 ? ${bar} : 0;
  input.roll = standing ? clamp(-S.lB / 10, -1, 1) : 0;
}`;

async function fly(P, flare, turn, script) {
  P.run(script || pilot(flare, turn));
  await P.wait(1.5);
  P.run('startLaunch()');
  await P.wait(60, '!result.hidden');
  return P.run(NOW);
}

(async () => {
  const P = open({ saved: { world: 'hills', mode: 'free', flights: 3, windLevel: 2, hill: 'big', gliderHills: 'falcon' } });
  await P.click('CUSTOM FLIGHT');
  await P.click('Training Hills');
  await P.click('Free flight');
  check('the lessons are on the hills’ page', P.shows('#lessonPick'));
  check('lesson 2 is shut until lesson 1 is passed', P.run("$('lessons').children[1].disabled && !$('lessons').children[0].disabled"));

  await P.click('1. First flight');
  check('lesson 1 starts', await P.wait(20, "state === 'ready'"), P.errors);
  let s = P.run(NOW);
  check('on the Alpha, the small hill, calm air at 8', s.glider === 'alpha' && s.hill === 'small' && s.wind === 0 && s.hour === 8, s);
  await P.wait(0.3);
  check('you read what to do before the run', /^LESSON 1: /.test(P.run("$('lessonLine').textContent")));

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
  check('the next one has a light wind straight up the slope, at 8:15', s.n === 1 && s.wind === 1 && s.cross === 0 && s.hour === 8.25, s);

  s = await fly(P, true);
  check('lesson 2 can be landed on your feet in its wind', s.title === 'Passed' && s.saved === '2', s);
  check('the big hill comes next', s.button === 'NEXT LESSON', s);

  // The big hill: each lesson is failed by flying the wrong way, then passed, and leads on to the next
  const BIG = [
    [2, 8.5, 0, 45, /drifted \d+ degrees to the right/],
    [3, 8.75, -45, 45, /turn to the right\. This one goes left/],
    [4, 9, 45, 0, /stopped \d+ degrees short/],
    [5, 9 + 10 / 60, -90, -45, /stopped \d+ degrees short/],
    [6, 9 + 20 / 60, 90, 45, /stopped \d+ degrees short/]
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
    check(`${label}: flown as asked and rolled in, it passes`, s.title === 'Passed' && s.kind === 'wheels' && s.saved === String(n + 1), s);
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
    check(`lesson 9: no help on try ${i}, so hands off fails`, s.title === 'Try again' && /bar was in for 0%/.test(s.sub), s);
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
