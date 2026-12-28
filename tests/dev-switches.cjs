/* The switches on the DEV screen do what they say on the DEV page, on a phone and on a computer, also for someone who never turned dev mode on
   (src/app/version.js, src/dev/dev-screen.js). Until Build 489 the DEV button showed, but the lift stayed invisible however it was switched.
   In a production build (a number with an r) it first checks that players see none of this and that what stays on DEV is off (docs/DEV-ONLY.md),
   then turns dev mode on with five taps on the title and goes on the same way.
   Run: node tests/dev-switches.cjs          a phone and a computer at once
        node tests/dev-switches.cjs phone    one of them
   Uses: page.cjs, three (npm install). */
'use strict';
const device = process.argv[2];
if (!device) {
  const { spawn } = require('child_process');
  for (const d of ['phone', 'computer'])
    spawn(process.execPath, [__filename, d], { stdio: 'inherit' }).on('exit', code => {
      if (code) process.exitCode = 1;
    });
  return;
}
// (a Full day that was begun before: 9 AM, one flight)
const DAY_BEGUN = { hour: 9, over: false, wind: null, flights: [{ at: 8, air: 600, pts: 500, how: 'LANDED' }] };
const P = require('./page.cjs').open({ phone: device === 'phone', saved: { fullDay: JSON.stringify(DAY_BEGUN) } });
let bad = 0;
const check = (what, ok) => {
  if (!ok) bad++;
  console.log(`${device}: ${ok ? 'ok  ' : 'BAD '} ${what}`);
};
const press = selector => P.run(`document.querySelector('${selector}').click()`),
  // (the stand-in page does not flip a checkbox when it is clicked, as a browser does)
  flip = selector =>
    P.run(`(b => { b.checked = !b.checked; b.dispatchEvent({ type: 'change' }); })(document.querySelector('${selector}'))`),
  // the visible lift: whether it is drawn, and how many of its dots stand in lift of the kinds switched on
  lift = () => P.run(`({ drawn: lvPts.visible, dots: lvA.filter(a => a > 0.05).length })`);

(async () => {
  await P.wait(1);
  const devMode = () => P.run(`document.body.classList.contains('dev')`);
  if (P.run(`typeof SW_BUILD.n`) !== 'number') {
    check(`production build ${P.run('SW_BUILD.n')}: dev mode is off`, !devMode());
    check('no rougher fall out of a thermal', P.run('SW.FEAT.thermalFallout') === false);
    check('career mode and what it needs are on', P.run('SW.FEAT.career && SW.FEAT.fullDay && SW.FEAT.trainingHills && SW.FEAT.launchStance') === true);
    check('...without its DEV buttons', !P.run(`document.body.classList.contains('dev')`) && P.run(`['btnCareerSkip', 'btnCareerDev'].every(id => document.getElementById(id).classList.contains('devOnly'))`));
    check('no DEV graphics level running', P.run('!window.SW_GFX_DEV'));
    for (let i = 0; i < 5; i++) press('#gameTitle');
  }
  check('dev mode is on', devMode());
  check(`graphics level picker on phones only`, P.run(`document.getElementById('gfxDevRow').hidden`) === (device !== 'phone'));
  if (device === 'phone') {
    press('#btnDev');
    const names = P.run(`[...document.querySelectorAll('#gfxDevPick .opt-t')].map(e => e.textContent).join()`);
    check(`phone levels stop at PC HIGH + EFFECTS (${names})`, names === 'AUTO,PHONE,PC LOW,PC HIGH,PC HIGH + EFFECTS');
    press('#btnDevBack');
  }
  check(
    'the DEV button shows on the menu',
    !P.run(`document.getElementById('btnDev').classList.contains('devOnly') && !document.body.classList.contains('dev')`)
  );
  // TIME OF DAY: with no Full day under way the slider shows an hour's numbers and offers to start one there.
  const slide = hour => P.run(`(b => { b.value = '${hour}'; b.dispatchEvent({ type: 'input' }); })(document.getElementById('devDay'))`),
    dayButton = () => P.run(`(b => (b.hidden ? '' : b.textContent))(document.getElementById('btnDevDay'))`);
  press('#btnDev');
  slide(13);
  const at1 = P.run(`document.getElementById('devDayNow').textContent`);
  check(`TIME OF DAY shows 1 PM (${at1.slice(0, 60)}...)`, at1.startsWith('1:00 PM') && at1.includes('cloud base 4,000 ft over the landing field'));
  check(`...no full day runs, and a button offers one (${dayButton()})`, !P.run('SW.day.on') && dayButton().endsWith('FROM 1:00 PM'));
  press('#btnDevBack');
  // Start under cloud base over launch, with nothing switched on: no lift to see.
  press('#btnDev');
  press('button[data-air="base"]');
  for (let i = 0; i < 90 && P.run('state') !== 'flying'; i++) await P.wait(1);
  check('flying at cloud base', P.run('state') === 'flying');
  await P.wait(1);
  check('no lift is drawn while both switches are off', !lift().drawn);
  for (const kind of ['therm', 'ridge']) {
    // to where there is lift of this kind: the core of a thermal, or in front of the brow in High wind
    P.run(`(() => { const p = new V3(), D = SW.liftDbg; let best = 0, at = null; store.set('windLevel', '3'); wind.level = 3; E.update(1 / 60, 1 / 60);
      const r = U.makeRand(4), st = E.world.start;
      for (let i = 0; i < 4000; i++) { p.set(st.x + (r() - 0.5) * 5000, 0, st.z - 2500 * r()); p.y = E.groundAt(p.x, p.z) + 40 + 500 * r();
        const [t, ridge, f, c] = liftParts(p), v = '${kind}' === 'ridge' ? ridge : t + c; if (v > best) { best = v; at = p.clone(); } }
      S.pos.copy(at); return best; })()`);
    flip(`input[data-lift="${kind}"]`);
    await P.wait(1);
    const now = lift();
    check(`${kind === 'ridge' ? 'Show ridge lift' : 'Show thermals'} draws the lift (${now.dots} dots)`, now.drawn && now.dots > 50);
    flip(`input[data-lift="${kind}"]`);
    await P.wait(0.5);
    check('...and switched off it goes away', !lift().drawn);
  }
  // DEV > VARIO: buttons over the flight that move the instrument (render/vario.js MOVES)
  const where = () => P.run('new V3().setFromMatrixPosition(SW.vario.place().m)'),
    tap = words => {
      P.run(`document.querySelector('#varioMove').querySelectorAll('button').find(b => b.textContent === '${words}').dispatchEvent({ type: 'pointerdown', stopPropagation() {}, preventDefault() {} })`);
      P.run(`window.dispatchEvent({ type: 'pointerup' })`);
    },
    before = where();
  check('no vario buttons until they are switched on', !P.run(`document.getElementById('varioMove')`));
  flip('#optVarioMove');
  tap('OUT');
  tap('OUT');
  await P.wait(1);
  check(`Vario buttons: OUT twice moves it an inch ahead (${((before.z - where().z) / 0.0254).toFixed(2)})`, Math.abs(before.z - where().z - 0.0254) < 1e-4);
  tap('RESET');
  check('...and RESET puts it back', where().distanceTo(before) < 1e-6);
  flip('#optVarioMove');
  check('...and switched off they go away', !P.run(`document.getElementById('varioMove')`));
  // TIME OF DAY from a paused midday flight: the flight stays at midday, the button starts a Full day at that hour...
  if (P.run('SW.FEAT.fullDay')) {
    const sunAt = () => P.run('E.SUN_DIR.toArray()'),
      pauseAndOpen = () => {
        P.run('togglePause()');
        press('#btnDevPause');
      };
    pauseAndOpen();
    check('TIME OF DAY stands where the saved day stands', P.run(`document.getElementById('devDay').value`) == 9);
    const midday = sunAt();
    slide(17);
    await P.wait(0.2);
    check('a midday flight stays at midday', !P.run('SW.day.on') && sunAt().join() === midday.join());
    P.run('E.renderer.capabilities = { isWebGL2: true, maxVertexTextures: 16, getMaxAnisotropy: () => 1 }'); // (a graphics chip that can hold the shadow map)
    press('#btnDevDay');
    await P.wait(0.5);
    const day = P.run('SW.day.hour');
    check(`the button starts a Full day there (${P.run('SW.day.text(SW.day.hour)')}, ${P.run('state')})`, P.run('state') === 'setup' && day >= 17 && day < 17.1);
    check('...with the flights it had', P.run('SW.fullDay.info().flights.length') === 1);
    await P.wait(4); // (the map of the mountains' shadows is worked out over the first pictures)
    // ...and in a paused Full day the slider is the clock: the sun, the light and the shadows are there at once.
    pauseAndOpen();
    check('no button while a Full day runs', dayButton() === '');
    slide(8);
    await P.wait(0.2);
    const [x, y] = sunAt(),
      asked = P.run('SW.dayLight.sunDirection(8, new V3()).toArray()');
    check('the slider moves the running day at once, sun and light', P.run('SW.day.hour') === 8 && Math.hypot(x - asked[0], y - asked[1]) < 1e-9 && P.run('SW.dayLight.now.hour') === 8);
    check('...the mountains\u2019 shadows as well', P.run('SW.hillShade.at(0, E.groundAt(0, -250) + 1, -250)') < 0.5);
    check('...and it is saved', P.run(`JSON.parse(store.get('fullDay')).hour`) === 8);
    press('#btnDevBack');
    press('#btnResume');
    check('...and the day goes on from there', P.run('state') === 'setup' && P.run('SW.day.hour') < 8.1);
  }
  console.log(bad ? `${device}: ${bad} wrong` : `${device}: the DEV switches work`);
  process.exit(bad ? 1 : 0);
})().catch(e => {
  console.error(device, e.stack);
  process.exit(1);
});
