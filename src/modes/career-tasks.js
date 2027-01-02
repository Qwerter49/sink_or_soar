/* Career mode's flight tasks: what each asks for, what it is worth, and what a flight did (the tracker).
     SCHOOL   flown in this order, one a flight, until you have MOUNTAIN_FLIGHTS behind you (src/modes/career.js); a task not done is the next flight's again
     OPEN     after that: every task that is unlocked counts on every flight. A task opens when the one in its `after` is done, so each one done opens more
     HILLS_TASK  after Greg's talk on cross-country: the only XC task until it is done
   A task: key, name (short, for the HUD and the lists), text (what to do, one sentence), rec (recognition), pay ($, 5 for the easiest to 100;
     both are earned the first time it is done), kind ('xc' or 'aero': which recognition),
     test(f)  is it done? f: see sum(). Every task also wants a safe landing: down() and field() below
     upTo(f)  optional: how far along, in the air ("3 of 5 s"), for the HUD
     course   a sport or open class course to fly to goal (src/modes/comp.js SPORT, OPEN)    rx: only on the Litespeed
     site     only there: 'lookout' or 'hensons'; none: on both mountains
   To add one: a line in SCHOOL or OPEN. A key is saved with the career: do not change it.

   The tracker watches a flight at Lookout or Henson's Gap from take-off: step() each step in the air, trick() for each trick. sum() is what it saw.
   Uses: util/util.js; once the game runs: sim/flight-state.js (S), input/input-state.js (clearOfLaunch), sim/free-score.js (FF, FF_PTS), modes/xc.js,
     modes/freestyle.js (fsAtLaunch), sim/scoring.js (HOT), sim/day.js, app/run-state.js, world/engine-world.js (E).
   Used by: modes/career.js, ui/career-ui.js, app/main-loop.js (step), sim/free-score.js (reset, trick), ui/hud.js (target). */
(function () {
  'use strict';
  const MIN = 60,
    FT = 0.3048,
    MILE = 5280 * FT, // m above sea level: mile high
    FIELD = 320, // m from the target: the landing field, from end to end
    FEET = ['perfect', 'firm', 'runout'],
    TURN = 2 * Math.PI,
    MPH = 0.44704, // m/s
    SWOOP_MPH = 35, // a swoop is at least this fast
    SWOOP_NEAR = 10, // m from the ground, the launch or whatever stands on it
    GAZEBO_NEAR = 16, // m from a gazebo's middle, over the ground; it is 11 x 8 m...
    GAZEBO_HIGH = 14, // ...and 5 m high
    ABOVE = 30; // m over cloudbase that count as above it
  const NEAR = { canyon: 500, covenant: 350, point: 350, hgSouth: 300, hgNorth: 350, hgDunlap: 450, hgFar: 500 }; // where to fly over, and how near its middle counts, m

  /* ---------- What a landing must be ---------- */
  const down = f => f.landed,
    field = f => f.landed && f.spot !== null && f.spot <= FIELD,
    feet = f => field(f) && f.feet;
  const ofS = (v, most) => `${Math.floor(Math.min(v, most))} of ${most} s`,
    ofN = (v, most) => `${Math.min(v, most)} of ${most}`,
    ofFt = (v, most) => `${Math.floor(Math.min(v / FT, most) / 10) * 10} of ${most} ft`,
    ofMin = (v, most) => `${Math.floor(Math.min(v / MIN, most))} of ${most} min`;

  const task = (key, name, rec, pay, text, test, more) => ({ key, name, rec, pay, text, test, kind: 'xc', ...more });
  // The pilot takes over beside the field. Leave the turns for flights with full control, and the target for after TEN_AT flights (modes/career.js).
  // The keys are those of older saves, from when three of these asked for the target.
  const GUIDED = [
    task('guidedField', 'Find the field', 10, 10, 'Go to the LZ, the landing field, and land safely. Anywhere in it is good.', field),
    task('guidedFeet', 'Stand it up', 10, 10, 'Level off over the grass and flare to land on your feet in the field.', feet),
    task(
      'guidedSpot',
      'Out in the open',
      10,
      10,
      'Go to the LZ and land safely in the open middle of the field, well clear of the trees.',
      f => field(f) && f.spot <= 100
    ),
    task(
      'guidedSoft',
      'Soft as butter',
      5,
      10,
      'Flare all the way at the right moment: a perfect landing in the field.',
      f => field(f) && f.perfect
    ),
    task('guidedClose', 'Two in a row', 5, 10, 'Land on your feet in the field two flights running.', f => feet(f) && f.streak >= 2),
    task(
      'guidedRings',
      'Soft again',
      5,
      15,
      'One more perfect landing: flare all the way at the right moment, in the field.',
      f => field(f) && f.perfect
    )
  ];
  /* Side jobs: all of them count on every mountain flight, beside the flight's task, and pay once. Money only: no recognition, so they bring nothing
     else forward. solo: not while the instructor flies you over. met: not before that card was read. target: about the target,
     which is not there on the first flights (noTarget in career.js). f.streak, f.logged, f.logAir and f.hour are the career's (judgeFlight). */
  const extra = (key, name, pay, text, test, more) => task(key, name, 0, pay, text, test, { extra: true, ...more });
  const SUKI_FT = 120, // how close to the target Suki landed
    EXTRA = [
      extra('xSuki', 'Closer than Suki', 10, `Suki landed ${SUKI_FT} ft from the target. Land closer.`, f => field(f) && near(f, SUKI_FT), {
        met: 'suki',
        target: true
      }),
      extra('xFeet3', 'Three in a row', 10, 'Land on your feet in the field three flights running.', f => f.streak >= 3),
      extra('xFeet10', 'Ten in a row', 30, 'Land on your feet in the field ten flights running.', f => f.streak >= 10),
      extra('xEarly', 'Early bird', 5, 'Launch before 8 AM and land in the field.', f => field(f) && f.hour !== null && f.hour < 8),
      extra('xEvening', 'Evening glider', 5, 'Launch after 5 PM and land in the field.', f => field(f) && f.hour !== null && f.hour >= 17),
      extra('xLog10', 'Ten in the logbook', 10, 'Make ten mountain flights, and land the tenth safely.', f => down(f) && f.logged >= 10),
      extra('xHour1', 'An hour in the log', 15, 'One hour in the air, all your flights together.', f => down(f) && f.logAir >= 60 * MIN),
      extra(
        'xHour5',
        'Five hours in the log',
        40,
        'Five hours in the air, all your flights together.',
        f => down(f) && f.logAir >= 300 * MIN
      ),
      extra('xMin2', 'Stay up two minutes', 5, 'Two minutes in the air, then land safely.', f => down(f) && f.air >= 2 * MIN, {
        solo: true
      }),
      extra('xTurn', 'First full circle', 5, 'One 360, either way, then land safely.', f => down(f) && f.left + f.right >= 1, {
        solo: true
      }),
      extra('xTurns5', 'Five circles', 10, 'Five 360s in one flight, then land safely.', f => down(f) && f.left + f.right >= 5, {
        solo: true
      }),
      extra(
        'xMile',
        'A mile out and back',
        15,
        'Get a mile from launch, then come back and land in the field.',
        f => field(f) && f.far >= 1609,
        {
          solo: true
        }
      )
    ];
  // The first crosswind day of a new career asks for nothing but a launch and a landing (modes/career-weather.js)
  const CROSS_TASK = task(
    'crossFirst',
    'Your first crosswind',
    5,
    5,
    'Launch in the light crosswind, holding that wing a touch low, and land safely in the field.',
    field
  );
  // Keep the original keys for saved careers.
  const SCHOOL = [
    task('straight', 'First mountain landing', 5, 5, 'Stay upright, go to the LZ, the landing field, and land safely on your feet.', feet),
    task('bar', 'Prone on the Alpha', 5, 5, 'Go prone. Sit up for the flare and land in the field on your feet.', feet),
    task(
      'falcon',
      'Get to know the Falcon',
      5,
      5,
      'Go prone. Let the Falcon slow down, sit up for the flare and land in the field on your feet.',
      feet
    ),
    task('turn360', 'Prone on the Falcon', 10, 10, 'Go prone. Sit up before landing and flare to land in the field on your feet.', feet),
    task(
      'both360',
      'A 360 each way',
      10,
      10,
      'Out over the valley, one 360 to the left and one to the right. Land in the field.',
      f => field(f) && f.left >= 1 && f.right >= 1,
      { upTo: f => `LEFT ${ofN(f.left, 1)}, RIGHT ${ofN(f.right, 1)}` }
    ),
    task(
      'box',
      'The box pattern',
      10,
      10,
      'Over the field fly the box: windsock, houseline, New England Road, creek, windsock. Land in the field.',
      f => field(f) && f.box >= 1,
      { box: true }
    ),
    task(
      'three360',
      'Three in a row',
      10,
      10,
      'Three 360s the same way, one after the other. Land in the field.',
      f => field(f) && f.row >= 3,
      { upTo: f => ofN(f.row, 3) }
    ),
    task(
      'spot150',
      'Land near the target',
      10,
      10,
      'Fly downwind, base and final, and land within 150 ft of the target.',
      f => f.landed && near(f, 150),
      { target: true }
    ),
    task(
      'eight',
      'Two each way',
      10,
      10,
      'Two 360s to the left and two to the right. Land in the field.',
      f => field(f) && f.left >= 2 && f.right >= 2,
      { upTo: f => `LEFT ${ofN(f.left, 2)}, RIGHT ${ofN(f.right, 2)}` }
    ),
    task(
      'boxSpot',
      'Box, then the target',
      15,
      15,
      'Fly the box pattern, then land within 100 ft of the target.',
      f => f.landed && f.box >= 1 && near(f, 100),
      { box: true, target: true }
    ),
    task(
      'lift',
      'Find rising air',
      10,
      10,
      'Climb for 10 seconds in all, then land in the field. A vario beeps when you climb.',
      f => field(f) && f.rising >= 10,
      { upTo: f => ofS(f.rising, 10) }
    ),
    task(
      'circle',
      'Turn in it',
      15,
      15,
      'Climb 50 ft in one go: when you go up, turn and stay in it. Land in the field.',
      f => field(f) && f.climb >= 50 * FT,
      { upTo: f => ofFt(f.climb, 50) }
    ),
    task('six', 'Six minutes', 15, 15, 'Stay up for 6 minutes. Land in the field.', f => field(f) && f.air >= 6 * MIN, {
      upTo: f => ofMin(f.air, 6)
    }),
    task('spot75', 'Closer to the target', 15, 15, 'Land within 75 ft of the target.', f => f.landed && near(f, 75), { target: true }),
    task('climb150', 'A real climb', 15, 20, 'Climb 150 ft in one go. Land in the field.', f => field(f) && f.climb >= 150 * FT, {
      upTo: f => ofFt(f.climb, 150)
    }),
    task('spot40', 'On the rings', 20, 25, 'Land on the rings of the target, within 37 ft of the middle.', f => f.landed && near(f, 37), {
      target: true
    }),
    // (the first one with ten flights behind you: FROM_TEN in src/modes/career.js)
    task(
      'look',
      'Have a look around',
      5,
      10,
      'Once clear of the mountain, fly around and look for lift. Stay up 4 minutes, then land in the field.',
      f => field(f) && f.air >= 4 * MIN,
      { upTo: f => ofMin(f.air, 4) }
    )
  ];
  function near(f, ft) {
    return f.spot !== null && f.spot <= ft * FT;
  }

  // Greg's first cross-country flight (career.js): the training hills are 5 miles down the valley (world/worlds/lookout-hills.js)
  const HILLS_NEAR = 350; // m from the middle of their big field that count as there
  const atHills = () => {
    const h = E.world && E.world.places && E.world.places.hills;
    return !!h && Math.hypot(S.pos.x - h.x, S.pos.z - h.z) < HILLS_NEAR;
  };
  const HILLS_TASK = task(
    'hills',
    'Land at the training hills',
    40,
    40,
    'Fly 5 miles south-west down the ridge to the training hills, and land safely there.',
    f => down(f) && f.hills,
    { site: 'lookout', upTo: () => (atHills() ? 'THERE: LAND IT' : toGo('hills')) }
  );

  const aero = { kind: 'aero' };
  // Fly over a place in the world (`places` in world/worlds/lookout.js, hensons.js)
  const over = (key, name, rec, pay, after, at, site = 'lookout') =>
    task(key, name, rec, pay, `Fly over ${at}, and land safely.`, f => down(f) && !!f.seen[key], {
      after,
      site,
      upTo: f => (f.seen[key] ? 'DONE, LAND SAFELY' : toGo(key))
    });
  // Proximity flying: so many seconds in one go close to the ground, a ridge, trees or a building. Each opens the next.
  const close = (s, rec, pay, after) =>
    task(
      `prox${s}`,
      `Proximity, ${s} seconds`,
      rec,
      pay,
      `Fly within 40 ft of terrain, trees or a building for ${s} seconds in one go, not on the landing field. Land safely.`,
      f => down(f) && f.prox >= s,
      { ...aero, after, upTo: f => ofS(f.prox, s) }
    );
  const OPEN = [
    task('thermal', 'Catch a thermal', 25, 20, 'Climb 300 ft in one go, and land safely.', f => down(f) && f.climb >= 300 * FT, {
      upTo: f => ofFt(f.climb, 300)
    }),
    task('ten', 'Over ten minutes', 25, 20, 'Stay up for more than 10 minutes, and land safely.', f => down(f) && f.air > 10 * MIN, {
      upTo: f => ofMin(f.air, 10)
    }),
    task(
      'ridge',
      'Above the ridge',
      30,
      25,
      'Get 200 ft above launch, and land safely. You need a parachute up there.',
      f => down(f) && f.over >= 200 * FT,
      { after: 'thermal', upTo: f => ofFt(Math.max(0, f.over), 200) }
    ),
    task('half', 'Half an hour', 40, 35, 'Stay up for 30 minutes, and land safely.', f => down(f) && f.air >= 30 * MIN, {
      after: 'ten',
      upTo: f => ofMin(f.air, 30)
    }),
    task('thousand', '1,000 ft over launch', 45, 40, 'Get 1,000 ft above launch, and land safely.', f => down(f) && f.over >= 1000 * FT, {
      after: 'ridge',
      upTo: f => ofFt(Math.max(0, f.over), 1000)
    }),
    task('hour', 'One hour', 60, 60, 'Stay up for a full hour, and land safely.', f => down(f) && f.air >= 60 * MIN, {
      after: 'half',
      upTo: f => ofMin(f.air, 60)
    }),
    task('two', 'Two hours', 90, 90, 'Stay up for two full hours, and land safely.', f => down(f) && f.air >= 120 * MIN, {
      after: 'hour',
      upTo: f => ofMin(f.air, 120)
    }),
    task('mile', 'Mile high', 80, 80, 'Get 5,280 ft above sea level, a mile up, and land safely.', f => down(f) && f.top >= MILE, {
      after: 'thousand',
      upTo: f => ofFt(f.top, 5280)
    }),
    task('base', 'Get to cloudbase', 75, 60, 'Climb to the base of a cloud, and land safely.', f => down(f) && f.base, {
      after: 'thousand'
    }),
    task('far', 'Five miles out', 60, 70, 'Get 5 miles from launch, and land safely.', f => down(f) && f.far >= 5 * 1609, {
      after: 'thousand',
      upTo: f => `${(f.far / 1609).toFixed(1)} of 5 mi`
    }),
    over('sand', 'Over Sand Mountain', 55, 45, 'ridge', 'Sand Mountain, across the valley'),
    over('canyon', 'Over Cloudland Canyon', 60, 50, 'ridge', 'Cloudland Canyon, 3 miles south-west'),
    over('covenant', 'Over Covenant College', 70, 75, 'thousand', 'Covenant College, 6 miles north-east'),
    over('point', 'Over Point Park', 90, 100, 'covenant', 'Point Park, 9 miles north-east at the end of the mountain'),
    task('above', 'Above cloudbase', 90, 90, 'Get 100 ft above cloudbase, and land safely.', f => down(f) && f.above, {
      after: 'base'
    }),

    task('wo1', 'First wingover', 10, 15, 'Speed, bank and push out: one wingover, high up. Land safely.', f => down(f) && f.wos >= 1, {
      ...aero,
      upTo: f => ofN(f.wos, 1)
    }),
    task('wo3', 'Three wingovers', 15, 20, 'Three wingovers in one flight. Land safely.', f => down(f) && f.wos >= 3, {
      ...aero,
      after: 'wo1',
      upTo: f => ofN(f.wos, 3)
    }),
    task(
      'monkey',
      'Monkey bar',
      20,
      25,
      'Hold the monkey bar for 5 seconds in one go, high up. Land safely.',
      f => down(f) && f.monkey >= 5,
      {
        ...aero,
        after: 'wo3',
        upTo: f => ofS(f.monkey, 5)
      }
    ),
    task(
      'monkey20',
      'Hang in there',
      30,
      45,
      'Hold the monkey bar for 20 seconds in one go. Land safely.',
      f => down(f) && f.monkey >= 20,
      {
        ...aero,
        after: 'monkey',
        upTo: f => ofS(f.monkey, 20)
      }
    ),
    task('link3', 'Link three', 25, 35, 'Three wingovers linked, one out of the other. Land safely.', f => down(f) && f.chain >= 3, {
      ...aero,
      after: 'wo3',
      upTo: f => ofN(f.chain, 3)
    }),
    task('wo10', 'Ten wingovers', 30, 40, 'Ten wingovers in one flight. Land safely.', f => down(f) && f.wos >= 10, {
      ...aero,
      after: 'wo3',
      upTo: f => ofN(f.wos, 10)
    }),
    task(
      'show',
      'Show flight',
      40,
      70,
      '800 trick points in one flight, then land within 75 ft of the target.',
      f => f.landed && f.tricks >= 800 && near(f, 75),
      { ...aero, after: 'link3', upTo: f => ofN(f.tricks, 800) }
    ),
    task(
      'loop',
      'Loop it',
      60,
      90,
      'One loop on the Litespeed or the T3: dive to 50 mph, then push the bar all the way out and hold it. Land safely.',
      f => down(f) && f.loops >= 1,
      { ...aero, after: 'link3', rx: true, upTo: f => ofN(f.loops, 1) }
    ),
    task('roll', 'Barrel roll', 60, 100, 'One barrel roll on the Litespeed or the T3. Land safely.', f => down(f) && f.rolls >= 1, {
      ...aero,
      after: 'loop',
      rx: true,
      upTo: f => ofN(f.rolls, 1)
    }),
    task(
      'gazebo',
      'Swoop a gazebo',
      25,
      30,
      `Dive past a gazebo at either end of the landing field, at ${SWOOP_MPH} mph or faster. Land safely.`,
      f => down(f) && f.gazebo,
      { ...aero, site: 'lookout' }
    ),
    task(
      'swoopLaunch',
      'Swoop launch',
      30,
      40,
      `Come back and swoop launch, within 30 ft, at ${SWOOP_MPH} mph or faster. Land safely.`,
      f => down(f) && f.swooped,
      aero
    ),
    close(2, 15, 10),
    close(5, 20, 25, 'prox2'),
    close(10, 35, 50, 'prox5'),
    close(20, 50, 100, 'prox10'),

    // Henson's Gap (its site guide: two strips, thermals off the foothills, the gap to the north that sinks as the wind picks up)
    task(
      'hgUpper',
      'The upper strip',
      20,
      20,
      'Land on your feet on the short strip along Davis Loop, by the big windsock.',
      f => f.landed && f.feet && f.strip === 'upper',
      { site: 'hensons' }
    ),
    task(
      'hgLow',
      'Low save',
      35,
      35,
      'Get below 700 ft over the field, find lift over the foothills and climb 300 ft again. Land safely.',
      f => down(f) && f.lowSave,
      { site: 'hensons', after: 'thermal', upTo: f => (f.lowSave ? 'DONE, LAND SAFELY' : '') }
    ),
    over('hgSouth', 'The south brow', 40, 35, 'ridge', 'the south brow, 1.5 miles down the ridge', 'hensons'),
    over('hgNorth', 'Across the gap', 50, 45, 'hgSouth', 'the north spur, on the far side of Henson Gap', 'hensons'),
    over('hgDunlap', 'Over Dunlap', 60, 60, 'thousand', 'Dunlap, 3.5 miles out in the valley', 'hensons'),
    over('hgFar', 'The other side', 85, 90, 'hgDunlap', 'the far rim of the Sequatchie Valley, 6 miles across', 'hensons')
  ];
  const courseKey = (site, key) => (site === 'lookout' ? `course.${key}` : `course.${site}.${key}`);
  /* The courses, each opening the next: sport class after cloudbase, open class with the Litespeed. Their names come from the world's file, which on
     phones is only there once the world is. */
  // (Henson's Gap has seven of each as well, with keys of their own in the save)
  const course = (key, i, all, first, rec, rx, site = 'lookout') => ({
    pay: Math.min(100, rec + 5 * i),
    key: courseKey(site, key),
    get name() {
      const w = SW.wingman.taskWords(key, site);
      return w ? `Course: ${w.name}` : 'Course';
    },
    get text() {
      const w = SW.wingman.taskWords(key, site);
      return `Fly the ${rx ? 'open' : 'sport'} class course to goal${w ? `: ${w.sub}` : ''}. Land safely.`;
    },
    rec: Math.round(((rec + 5 * i) * 1.5) / 5) * 5,
    kind: 'xc',
    course: key,
    site,
    rx,
    after: i ? courseKey(site, all[i - 1]) : first,
    test: f => down(f) && f.course === key && f.goal
  });
  const T7 = site => SW.COMP_TASKS.t7[site];
  OPEN.push(...T7('lookout').sport.map((k, i, all) => course(k, i, all, 'base', 60, false)));
  OPEN.push(...T7('lookout').open.map((k, i, all) => course(k, i, all, null, 80, true)));
  // Less for each at Henson's: you know how by then
  OPEN.push(...T7('hensons').sport.map((k, i, all) => course(k, i, all, 'base', 35, false, 'hensons')));
  OPEN.push(...T7('hensons').open.map((k, i, all) => course(k, i, all, null, 50, true, 'hensons')));

  /* ---------- What a flight did ---------- */
  const T = {};
  function reset() {
    Object.assign(T, {
      left: 0,
      right: 0,
      row: 0,
      runWay: 0,
      runN: 0,
      turned: { left: 0, right: 0 },
      head: null,
      rising: 0,
      low: Infinity,
      seen: {},
      run: 0,
      prox: 0,
      above: false,
      gazebo: false,
      swooped: false,
      lowSave: false,
      hour: null,
      towed: null
    });
    if (SW.careerAlps) SW.careerAlps.reset();
    if (SW.careerRio) SW.careerRio.reset();
    if (SW.careerMoab) SW.careerMoab.reset();
    if (SW.careerValle) SW.careerValle.reset();
    if (SW.careerDolomites) SW.careerDolomites.reset();
    Object.assign(T, { climb: 0, top: -Infinity, base: false, corner: 0, box: 0, wos: 0, loops: 0, rolls: 0, chain: 0, monkey: 0 });
  }
  reset();
  const SAVE = { under: 700 * FT, climb: 300 * FT }, // a low save starts this near the height of the field and gets this much back
    fieldY = () => (E.world && E.world.lz ? E.groundAt(E.world.lz.x, E.world.lz.z) : -Infinity);
  const SETTLED = 15; // s after take-off: the dive off the ramp and what comes out of it is no climb
  // A full circle to one side is done: how many in a row the same way
  function circle(way) {
    T[way]++;
    T.runN = T.runWay === way ? T.runN + 1 : 1;
    T.runWay = way;
    T.row = Math.max(T.row, T.runN);
  }
  /* Off the tug's rope, y m above sea level (src/sim/aerotow.js, after ffReset). Height that the tug gave you doesn't count: from here the
     flight's height is what you gain yourself, counted as though you had let go at launch height (sum). */
  function released(y) {
    T.towed = Math.max(y, S.launchG);
  }
  // m above sea level: the hour's, or the own one of a place you travel to
  const cloudbase = () =>
    [SW.careerAlps, SW.careerRio, SW.careerMoab, SW.careerValle, SW.careerDolomites].some(t => t.isSite(E.world.key))
      ? E.world.cloudBase
      : SW.day.now.base;
  function step(dt) {
    if (S.airT <= 0 || (SW.aerotow && SW.aerotow.on())) return; // (nothing on the cart or the rope counts)
    if (T.hour === null && SW.day.on) T.hour = SW.day.hour; // (when you left the ramp)
    // Turning: how far round to each side, where turning back undoes it
    const head = Math.atan2(S.vdir.x, -S.vdir.z);
    if (T.head !== null) {
      let d = head - T.head;
      d -= TURN * Math.round(d / TURN);
      for (const [way, by] of [
        ['right', d],
        ['left', -d]
      ]) {
        T.turned[way] = Math.max(0, T.turned[way] + by);
        if (T.turned[way] >= TURN) {
          T.turned[way] -= TURN;
          circle(way);
        }
      }
    }
    T.head = head;
    const y = S.pos.y;
    T.top = Math.max(T.top, y);
    if (S.airT > SETTLED) {
      T.low = Math.min(T.low, y);
      T.climb = Math.max(T.climb, y - T.low);
      if (y - T.low >= SAVE.climb && T.low < SAVE.under + fieldY()) T.lowSave = true;
      if (S.vario > 0.1) T.rising += dt;
      const own = T.towed === null || y > T.towed + 60; // (the cloud you are towed up to is not one you climbed to)
      if (own && y > cloudbase() - 60) T.base = true;
      if (own && y > cloudbase() + ABOVE) T.above = true;
    }
    places(dt);
    SW.careerAlps.step();
    SW.careerRio.step();
    SW.careerMoab.step();
    SW.careerValle.step();
    SW.careerDolomites.step();
    const to = target();
    if (to && Math.hypot(S.pos.x - to.x, S.pos.z - to.z) < BOX_NEAR && ++T.corner >= corners().length) {
      T.corner = 1; // (the last corner is the first of the next box)
      T.box++;
    }
  }
  // The places flown over, and what was flown close to
  function places(dt) {
    const at = (E.world && E.world.places) || null;
    if (at) {
      for (const [key, near] of Object.entries(NEAR))
        if (at[key] && Math.hypot(S.pos.x - at[key].x, S.pos.z - at[key].z) < near) T.seen[key] = true;
      if (at.sandBrow && S.pos.z < at.sandBrow(S.pos.x)) T.seen.sand = true;
    }
    const flying = clearOfLaunch() >= 1 && !S.upright && !S.stalled,
      field = S.proxKind === 'ground' && !!(E.world && E.world.lzM) && E.world.lzM(S.pos.x, S.pos.z) < 1.2;
    T.run = flying && !field && S.prox < HOT ? T.run + dt : 0;
    T.prox = Math.max(T.prox, T.run);
    if (!flying || S.v < SWOOP_MPH * MPH) return;
    if (S.prox < SWOOP_NEAR && fsAtLaunch()) T.swooped = true;
    const by = g => Math.hypot(S.pos.x - g.x, S.pos.z - g.z) < GAZEBO_NEAR && S.pos.y - g.y < GAZEBO_HIGH;
    if (at && at.gazebos && at.gazebos.some(by)) T.gazebo = true;
  }
  // How far it still is to a place, for the HUD
  function toGo(key) {
    const at = E.world && E.world.places;
    if (!at || !(key === 'sand' ? at.sandBrow : at[key])) return '';
    const m = key === 'sand' ? Math.max(0, S.pos.z - at.sandBrow(S.pos.x)) : Math.hypot(S.pos.x - at[key].x, S.pos.z - at[key].z);
    return `${(m / 1609).toFixed(1)} mi to go`;
  }
  function trick(kind, chain) {
    if (kind === 'loop') T.loops++;
    else if (kind === 'wingover') {
      T.wos++;
      T.chain = Math.max(T.chain, chain || 1);
    } else T.rolls++;
  }
  // The monkey bar, held for t s so far (src/sim/monkey-bar.js)
  const held = t => (T.monkey = Math.max(T.monkey, t));
  // The corners of the box pattern over the field, in order (`box` in world/worlds/lookout.js); the windsock is the first and the last
  const BOX_NEAR = 85; // m from a corner that count as over it
  const corners = () => {
    const box = (E.world && E.world.box) || [];
    return box.length ? [...box, box[0]] : [];
  };
  const target = () => corners()[T.corner] || null;

  /* The flight in numbers: landed (safely), feet (on them), spot (m from the target, null: not landed), air (s), left, right, row (360s: each way, the
     most in a row the same way), rising (s), climb (m, the most in one go), over (m over launch, the highest), top (m above sea level), base (reached
     cloudbase), above (got over it), seen (places flown over), prox (s close to things,
     the most in one go), gazebo, swooped (the launch), lowSave (climbed out from low down), strip (landed on: 'upper', 'lower' or ''), hills (landed at the training hills), box (patterns flown), far, dist (m), wos, loops, rolls, chain, monkey (s, the longest), tricks (points), course (flown), goal (reached) */
  function sum(state, landKind) {
    const { left, right, row, rising, climb, base, box, wos, loops, rolls, chain, top } = T,
      { seen, prox, above, gazebo, swooped, monkey, lowSave } = T,
      landed = state === 'landed' && !S.injured,
      flew = S.airT > 0,
      over = flew && top > -Infinity ? top - (T.towed === null ? S.launchG : T.towed) : 0; // (towed: released)
    return {
      ...{ left, right, row, rising, climb, base, box, wos, loops, rolls, chain },
      ...{ seen, prox, above, gazebo, swooped, monkey, lowSave },
      strip: landed && E.world.stripAt ? E.world.stripAt(S.pos.x, S.pos.z) : '',
      landed,
      hills: landed && atHills(),
      feet: landed && FEET.includes(landKind),
      perfect: landed && landKind === 'perfect',
      hour: T.hour,
      spot: FF.spotD,
      air: flew ? FF.air : 0,
      towed: T.towed !== null,
      top: flew && top > -Infinity ? (T.towed === null ? top : S.launchG + Math.max(0, over)) : 0,
      over,
      far: FF.far,
      dist: FF.dist,
      tricks: loops * FF_PTS.loop + rolls * FF_PTS.roll + FF.woPoints + FF.monkey,
      alps: SW.careerAlps.flown(), // over the Swiss Alps: what you flew past, and whose field you stand in
      rio: SW.careerRio.flown(), // the same in Rio
      moab: SW.careerMoab.flown(), // ...and in Moab
      valle: SW.careerValle.flown(), // ...and at Valle de Bravo
      dolomites: SW.careerDolomites.flown(), // ...and in the Dolomites
      course: SW.wingman.solo(),
      goal: SW.xc.reachedGoal
    };
  }

  SW.careerTasks = {
    task, // (modes/career-alps.js and career-rio.js make their own with it)
    SCHOOL,
    GUIDED,
    OPEN,
    HILLS_TASK,
    CROSS_TASK,
    EXTRA,
    SUKI_FT,
    get: key =>
      [
        ...SW.careerAlps.all(),
        ...SW.careerRio.all(),
        ...SW.careerMoab.all(),
        ...SW.careerValle.all(),
        ...SW.careerDolomites.all(),
        ...EXTRA,
        ...GUIDED,
        ...SCHOOL,
        ...OPEN,
        HILLS_TASK,
        CROSS_TASK
      ].find(t => t.key === key),
    reset,
    released,
    step,
    trick,
    held,
    sum,
    target,
    corner: () => T.corner
  };
})();
