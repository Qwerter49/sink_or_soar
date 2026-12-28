/* The training hills' lessons (src/modes/lessons.js): flown through the real menus by a test pilot who flares, or doesn't. A lesson sets its hill,
   wind, glider and hour, passes only on your feet, opens the next one, and leaves your own picks as they were.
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
   the grass */
const pilot = flare => `readInput = () => {
  const standing = state === 'ready' || state === 'launch',
    low = S.airT > 2 && S.pos.y - E.groundAt(S.pos.x, S.pos.z) - SW.hillFlight.WHEELS < 1.3;
  input.pitch = standing ? clamp(0.12 + S.lA / 12, -1, 1) : ${flare} && low ? -1 : 0;
  input.roll = standing ? clamp(-S.lB / 10, -1, 1) : 0;
}`;
const NOW = `({ on: SW.lessons.on(), n: SW.lessons.current(), glider: GL.key, hill: SW.hill(), wind: wind.level, cross: wind.dayCross,
  hour: SW.dayLight.morning, kind: S.landKind, title: $('resTitle').textContent, button: $('btnAgain').textContent, tag: $('resTag').textContent,
  sub: $('resSub').textContent, saved: store.get('lessons') || '0' })`;

async function fly(P, flare) {
  P.run(pilot(flare));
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
  check('it is the last one built', s.button === 'FLY IT AGAIN' && /all the lessons so far/.test(s.sub), s);
  check('and the course is not done', !P.run('SW.lessons.done()'));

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
