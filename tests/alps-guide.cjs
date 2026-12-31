/* A career day in the Swiss Alps: your van at each launch, the glider set up before you may fly, and on the first flight off a launch the
   points of Lena's chalk talk (src/ui/alps-guide.js, modes/career-alps.js GUIDE, world/worlds/jungfrau-career.js).
   Run: node tests/alps-guide.cjs   (about a minute) */
'use strict';
const P = require('./page.cjs').open({ van: true, setupFirst: true, phone: false });
let bad = 0;
const check = (what, ok, got) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok ? '' : `: ${JSON.stringify(got)}`}`);
  if (!ok) bad++;
};
const cards = async () => {
  for (let i = 0; i < 20; i++) {
    await P.wait(1);
    if (!P.run('SW.careerUi.open()')) return;
    P.run(`$('ccBtns').lastElementChild.click()`);
  }
};

(async () => {
  P.run(`SW.pilot.name = () => 'Tester';
    SW.career.dev.jump('alpsDay');
    {
      const s = SW.career.progress();
      for (const k of 'welcome h1 h2 mountain daily ten thermals aero monkey vario free sport3 weekend xc comps promoted solo tow hensons gift van talk_niederhorn talk_murren talk_mannlichen talk_schilthorn alps alpsNieder alpsWall alpsRidge alpsSummit'.split(' ')) s.seen[k] = 1;
      s.alps.arrived = s.alps.trips;
      for (const t of SW.careerAlps.TASKS.slice(0, 6)) s.done[t.key] = 1; // (courses on the list: none is flown on the guided flight)
      store.set('career', JSON.stringify(s));
    }
    SW.fullDay.forgetCareer();
    SW.careerUi.fly();`);
  await P.wait(90, "state === 'setup'");
  await cards();
  check(
    'the day on the Niederhorn begins in your van',
    P.run(`E.world.key === 'niederhorn' && SW.vanHome.inside()`),
    P.run('[E.world.key, state]')
  );
  P.run('SW.vanHome.leave()');
  await P.wait(3);
  await cards();

  // Set up before you fly
  P.run(`$('btnToRamp').click()`);
  await P.wait(0.5);
  check(
    'TO THE RAMP with the glider in its bag says to set it up',
    P.run('state') === 'setup' && /SET UP YOUR GLIDER/.test(P.text('#btnToRamp')),
    [P.run('state'), P.text('#btnToRamp')]
  );
  await P.wait(4);
  check('...for a few seconds', /TO THE RAMP/.test(P.text('#btnToRamp')), P.text('#btnToRamp'));
  check('the next step of the set-up is on offer', P.run(`!$('boxAct').hidden && setupStages.stage() === 0`), P.text('#boxAct'));
  P.run(`$('boxAct').click()`);
  await P.wait(30, 'setupStages.stage() === 3');
  check('one press plays the set-up through on a computer', P.run('setupStages.stage()') === 3, P.run('setupStages.stage()'));

  // The van at each launch: parked, and its door a place you can walk away from
  for (const k of ['niederhorn', 'murren', 'mannlichen', 'schilthorn']) {
    const got =
      P.run(`(() => { const w = SW.worlds['${k}'].setup, v = w.van, x = v.x + Math.sin(v.yaw) * 2.1, z = v.z + Math.cos(v.yaw) * 2.1,
      inside = p => p.x > w.walk.x[0] && p.x < w.walk.x[1] && p.z > w.walk.edge(p.x) && p.z < w.walk.back(p.x);
      return [inside({ x, z }), Math.hypot(v.x - w.glider.x, v.z - w.glider.z) > 9, Math.hypot(v.x - w.you.x, v.z - w.you.z) > 6]; })()`);
    check(`the van at ${k} stands clear, its door where you can walk`, got.every(Boolean), got);
  }

  // The first flight: Lena's points
  P.run(`$('btnToRamp').click()`);
  await P.wait(5, "state === 'ready'");
  await P.wait(1);
  const now = () => P.run('SW.alpsGuide.now() && SW.alpsGuide.now().name');
  check('on the ramp the first point is up', now() === 'THE CLIFF' && !P.run(`$('guideLine').hidden`), [now(), P.text('#guideLine')]);
  const fly = async (x, z, up) => {
    P.run(`state = 'flying'; S.pos.set(${x}, E.world.launchAlt + ${up}, ${z}); SW.alpsGuide.step()`);
  };
  await fly(-14809, -13192, 50);
  check('the climb is not done under its height', now() === 'THE CLIFF', now());
  await fly(-14809, -13192, 160);
  check('...and is, over it', now() === 'THE CORNER', now());
  await fly(-12762, -11921, 100);
  check('a later point reached: the one you cut is behind you', now() === 'BEATENBERG', now());
  await fly(-12762, -11921, 100);
  check('the last is the landing field', now() === 'LEHN' && !!P.run('SW.alpsGuide.target()'), now());

  // Landed in a field: not asked again
  const left = P.run(`(() => { const s = SW.career.progress(), A = SW.careerAlps;
    const a = !!A.guide(s, 'niederhorn');
    A.flew(s, 'niederhorn', { landed: false, alps: { field: '' } });
    const b = !!A.guide(s, 'niederhorn');
    A.flew(s, 'niederhorn', { landed: true, alps: { field: 'lehn' } });
    return [a, b, !!A.guide(s, 'niederhorn'), !!A.guide(s, 'murren')]; })()`);
  check(
    'a crash keeps the points, a landing in a field ends them, the next launch has its own',
    JSON.stringify(left) === '[true,true,false,true]',
    left
  );

  check('nothing failed on the page', !P.errors.length, P.errors);
  console.log(bad ? `${bad} FAILED` : 'all ok');
  process.exit(bad ? 1 : 0);
})();
