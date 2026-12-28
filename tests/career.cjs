/* Career mode (src/modes/career.js, src/ui/career-ui.js): the order of its flights, its save, the school morning at Lookout (a Full day from the hour
   the fog leaves, no launch after 10), the apron and no going prone on the first flight there, and that your own menu picks come back.
   Run: npm run career            every part, each in its own process
        node tests/career.cjs order
   Uses: page.cjs, three (npm install). What it can't show: how it looks, and whether the lessons can be flown. */
'use strict';
const { spawn } = require('child_process');
let failed = 0;
function check(what, ok, got) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok || got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
}
const open = saved => require('./page.cjs').open({ saved: { flights: 3, world: 'lookout', mode: 'free', glider: 'sport', ...saved } });

// Set up the next flight as the button does, and put it on the ground as landKind says
const act = P => ({
  async fly(button = '#btnCareer') {
    await P.click(button);
    await P.wait(3);
  },
  async end(landKind, crash) {
    // (a lesson of the tutorial that judges the flying: fly what it asks, wings level. The S turn's first leg, or the speed run's bar, come first)
    P.run(`{ const n = SW.lessons.current(), l = n === null ? null : SW.lessons.LESSONS[n];
      if (l && !l.feet) {
        const fly = (turn, t, bar) => { const st = E.world.start, a = turn * DEG;
          S.vel.set(10 * (st.dx * Math.cos(a) - st.dz * Math.sin(a)), 0, 10 * (st.dz * Math.cos(a) + st.dx * Math.sin(a)));
          S.q.setFromEuler(new THREE.Euler(0, Math.atan2(-S.vel.x, -S.vel.z), 0, 'YXZ')); S.airT = t; input.pitch = bar; SW.lessons.track(); };
        if (l.via) { fly(l.via, 1, 0); fly(l.via, 2.5, 0); }
        if (l.speed) { fly(0, 1, 0.2); fly(0, 2, 0.2); }
        fly(l.turn || 0, 10, 0);
      } }`);
    P.run(`S.landKind = ${JSON.stringify(landKind)}; crashCause = ${JSON.stringify(crash || '')};`);
    if (crash) P.run(`state = 'flying'; crash()`);
    else P.run(`S.pos.set(E.world.lz.x, E.groundAt(E.world.lz.x, E.world.lz.z) + 2.7, E.world.lz.z); state = 'flying'; land()`);
    await P.wait(6);
  },
  now: () =>
    P.run(
      `({ state, world: worldKey, glider: GL.key, hill: SW.hill(), apron: SW.apron.on, wind: wind.level, hour: SW.day.hour, on: SW.career.on() })`
    ),
  save: () => P.run('SW.career.progress()')
});

const PARTS = {
  async order() {
    const P = open({ windLevel: 3 }),
      A = act(P);
    check('CAREER is on the home page', P.shows('#btnCareer') && /lesson 1 of 9/.test(P.text('#careerSub')), P.text('#careerSub'));
    await A.fly();
    let n = A.now();
    check(
      'it starts the first lesson: the Alpha, the small hill, calm',
      n.state === 'ready' && n.world === 'hills' && n.glider === 'alpha' && n.hill === 'small' && n.wind === 0 && n.apron,
      n
    );
    await A.end('wheels');
    check(
      'rolled in: the small hill wants your feet',
      P.text('#resTitle') === 'Try again' && P.text('#btnAgain') === 'TRY AGAIN' && A.save().lesson === 0,
      P.text('#resSub')
    );
    await A.fly('#btnAgain');
    check('the tutorial sets it up', P.run('SW.lessons.current()') === 0);
    await A.end('perfect');
    check('on your feet passes', P.text('#resTitle') === 'Passed' && A.save().lesson === 1, P.text('#resSub'));
    await A.fly('#btnAgain');
    n = A.now();
    check('the second lesson has a little wind', n.wind === 1 && n.hill === 'small', n);
    await A.end('firm');
    await A.fly('#btnAgain');
    check('then the big hill', A.now().hill === 'big' && A.now().wind === 0, A.now());
    await A.end(null, 'ground');
    check('a crash does not pass', A.save().lesson === 2);
    await A.fly('#btnAgain');
    for (let i = 2; i < 8; i++) {
      await A.end('wheels');
      await A.fly('#btnAgain');
    }
    await A.end('loop');
    check('a lesson is not passed with a ground loop', A.save().lesson === 8, A.save());
    await A.fly('#btnAgain');
    await A.end('wheels');
    check('after the ninth it is off to Lookout', A.save().step === 1 && P.text('#btnAgain') === 'TO LOOKOUT', [
      A.save(),
      P.text('#btnAgain')
    ]);
    await P.click('#btnMenu');
    await P.wait(1);
    n = A.now();
    check(
      'MENU: your own site and glider are back',
      !n.on &&
        n.world === 'lookout' &&
        n.glider === 'sport' &&
        P.run(`store.get('glider')`) === 'sport' &&
        P.run(`store.get('world')`) === 'lookout',
      n
    );
  },

  async morning() {
    const P = open({ career: JSON.stringify({ step: 1, lesson: 0, upright: false, prone: 0, day: 1 }) }),
      A = act(P);
    await A.fly();
    let n = A.now();
    check(
      'the morning starts on the set-up area at Lookout, on the Alpha',
      n.state === 'setup' && n.world === 'lookout' && n.glider === 'alpha',
      n
    );
    check('...as the fog leaves', Math.abs(n.hour - P.run('SW.career.MORNING.from')) < 0.05, n.hour);
    P.run('setupArea.toRamp()');
    await P.wait(1);
    check('the first flight wears the apron', A.now().apron, A.now());
    P.run(`startLaunch(); state = 'flying'; S.upright = true; S.airT = 4; S.agl = 100; goProne(); launchTap()`);
    check('...and nothing makes it go prone', P.run('S.upright') === true);
    await A.end('perfect');
    check('landed on your feet: signed off for prone', A.save().upright === true, P.text('#resSub'));
    await A.fly('#btnAgain');
    n = A.now();
    check('back on top an hour later', n.state === 'setup' && n.hour > 9.2 && n.hour < 9.5, n);
    P.run('setupArea.toRamp()');
    await P.wait(1);
    check('the next flight is in the pod', !A.now().apron);
    P.run(`startLaunch(); state = 'flying'; S.upright = true; S.airT = 4; S.agl = 100; goProne()`);
    check('...and goes prone', P.run('S.upright') === false);
    await A.end('firm');
    check('past 10 the morning is over', P.run('SW.fullDay.info().over') && P.text('#btnAgain') === 'SEE YOUR DAY', [
      P.run('SW.fullDay.info().hour'),
      P.text('#btnAgain')
    ]);
    check('a prone landing on your feet: on to the Falcon', A.save().step === 2 && A.save().day === 2, A.save());
    await A.fly('#btnAgain');
    check('the day says so', /TRAINING HILL/.test(P.text('#btnAgain')), P.text('#btnAgain'));
    await A.fly('#btnAgain');
    n = A.now();
    check(
      'day 2 is the big hill on the Falcon',
      n.world === 'hills' && n.glider === 'falcon' && n.hill === 'big' && !P.run('SW.day.on'),
      n
    );
    check('Daily flying has a record of its own', !P.run(`store.get('fullDay')`));
  },

  async again() {
    const P = open({ career: JSON.stringify({ step: 3, lesson: 0, upright: false, prone: 0, day: 2 }) }),
      A = act(P);
    await A.fly();
    check('the Falcon morning', A.now().glider === 'falcon' && A.now().state === 'setup', A.now());
    P.run('setupArea.toRamp()');
    await P.wait(1);
    await A.end('wheels');
    check('not on your feet: still upright next', !A.save().upright);
    await A.fly('#btnAgain'); // (back on top)
    P.run('SW.day.start(10.01)');
    await P.wait(1);
    check('10 o’clock on top ends the morning', P.run('SW.fullDay.info().over') && /after 10/.test(P.text('#resSub')), P.text('#resSub'));
    check(
      '...and another one follows on the same glider',
      A.save().step === 3 && A.save().day === 3 && P.text('#btnAgain') === 'ANOTHER MORNING',
      A.save()
    );
    await A.fly('#btnAgain');
    check('which starts at the set-up area again', A.now().state === 'setup' && A.now().hour < 8.4, A.now());
  }
};

const part = process.argv[2];
if (!part) {
  for (const p of Object.keys(PARTS))
    spawn(process.execPath, [__filename, p], { stdio: 'inherit' }).on('exit', code => {
      if (code) process.exitCode = 1;
    });
} else
  PARTS[part]().then(() => {
    process.exit(failed ? 1 : 0);
  });
