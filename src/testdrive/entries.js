/* What the DEV test menu shows (testdrive/testdrive.js): one entry per change on dev that a player can see, DEV Builds 615 on, newest first.
   An entry: id (its marks are kept under it), builds, title, do and look (a line or two each), saved (game settings for it, without
   'groundhorny.'), run (sets the situation up, once GO is pressed; the page is freshly loaded then).
   To add one: add it here. Nothing else needs to change.
   Uses: testdrive/testdrive.js; of the game, when an entry runs: ui/menus.js (ensureWorld), dev/dev-tools.js (startAirborne, towRelease, freshRun,
     placeFlying), ui/scoreboard-ui.js (beginCountdown), modes/career.js (SW.career, its DEV jumps), ui/career-ui.js, modes/full-day.js,
     sim/day.js, sim/vg.js (setVG), sim/breakup.js, world/cloud-air.js, scenes/great-day.js, workshop/door.js, app/shared.js (store).
   Used by: index.html. */
'use strict';
(() => {
  /* ---------- Getting there ---------- */
  const later = (fn, ms = 400) => setTimeout(fn, ms);
  // Call fn once test() is true (checked twice a second, for a minute).
  function when(test, fn, left = 120) {
    if (test()) later(fn, 1500);
    else if (left) setTimeout(() => when(test, fn, left - 1), 500);
  }
  const tap = sel => document.querySelector(sel).click();
  const world = fn => ensureWorld(fn);
  // In the air off Lookout ('l2000', 'lz', ...: the DEV screen's starts), already off the tow. then: what follows
  const air = (where, then) =>
    world(() => {
      startAirborne(where);
      towRelease();
      if (then) then();
    });
  // Flying at x, y, z, heading yaw (rad, 0 = toward -z), nose pitch (rad), v m/s
  function place(x, y, z, yaw, pitch = -0.07, v = 0) {
    const h = new V3(-Math.sin(yaw), 0, -Math.cos(yaw));
    freshRun();
    placeFlying(h, x, y, z);
    S.q.setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
    S.vdir.set(0, 0, -1).applyQuaternion(S.q);
    if (v) S.v = S.prevV = v;
    snapCamera();
  }
  // On the ramp, or at the set-up area on a whole day
  const ramp = () => world(beginCountdown);
  // No morning weather report over what is to be seen (this page load only)
  const noReport = () => (SW.weatherReport.due = () => {});
  // Career mode at one of its DEV jumps (modes/career.js STAGES). patch(save): changes to it. then: once you stand at the set-up area
  const ALL_CARDS = 'welcome h1 h2 mountain daily ten thermals aero monkey vario free sport3 weekend xc comps promoted solo'.split(' ');
  const read = (s, ...keys) => keys.forEach(k => (s.seen[k] = 1));
  function career(stage, patch, then) {
    SW.career.dev.jump(stage);
    if (patch) {
      const s = SW.career.progress();
      patch(s);
      store.set('career', JSON.stringify(s));
    }
    SW.fullDay.forgetCareer();
    if (then) {
      noReport();
      SW.talk.queue = () => {}; // (nor anybody talking over the page)
    }
    SW.careerUi.fly();
    if (then) when(() => state === 'setup', then);
  }
  // The shop, with money in the bank and no card in the way
  const shop = (patch, stage = 'free') =>
    career(
      stage,
      s => {
        read(s, ...ALL_CARDS);
        s.money = 9000;
        if (patch) patch(s);
      },
      () => SW.careerUi.page('shop')
    );
  // A flight of the menu's kind `m`, from the ramp
  const flight = m =>
    world(() => {
      SW.fullDay.pick('mid');
      pickMode(m);
      beginCountdown();
    });
  // A wing of the career save, new, with all three aero parts
  const wing = more => ({ h: 0, broken: 0, ...more });
  const day = (hour, then) => {
    SW.fullDay.pick('full');
    SW.fullDay.setHour(hour);
    world(then);
  };
  // Under a cloud that is building (young 1) or built (young 0), 100 m below cloud base; the nearest to launch
  function underCloud(young) {
    air('l2000', () => {
      for (let i = 0; i < 20; i++) E.update(0, 0.6);
      const st = E.world.start,
        list = SW.cloudAir.list
          .filter(c => c.k > 0.7 && (young ? c.young > 0.7 : c.young < 0.2))
          .sort((a, b) => Math.hypot(a.x - st.x, a.z - st.z) - Math.hypot(b.x - st.x, b.z - st.z));
      const c = list[0];
      if (c) place(c.x, E.world.cloudBase - 100, c.z + 30, 0);
      showFlash(c ? (young ? 'UNDER A BUILDING CLOUD' : 'UNDER A BUILT CLOUD') : 'NO SUCH CLOUD NOW: LOOK AROUND', 'trick');
    });
  }
  // The glider breaks, a moment after the start
  const breakIt = () => later(() => SW.breakup.snap(), 2500);

  /* ---------- The changes ---------- */
  window.TEST_CHANGES = [
    {
      id: 'race-course',
      builds: 'Build 696',
      title: 'Cloudland run: the race down the mountain',
      do: 'Launch, turn left along the cliff and follow the gates down. The yellow one is next. R (or RESTART in the pause menu) starts again.',
      look: 'Can you follow the course? Are the gates too tight or too easy? Does it feel fast? Fly it twice: your best run comes along as a ghost.',
      saved: { world: 'lookout', glider: 'sport' },
      run: () => flight('race')
    },
    {
      id: 'level-in-pause',
      builds: 'Build 684',
      title: 'Max from the pause menu',
      do: 'Pause (P or Esc), GRAPHICS, pick Max under LEVEL, then BACK and fly on.',
      look: 'The flight goes on. The first Max on a new build stands still for up to a minute and says so.',
      run: () => air('l2000')
    },
    {
      id: 'great-day-3',
      builds: 'Builds 666, 672',
      title: 'A new career opens with Dusty and a great day',
      do: 'Press LOOK UP on Dusty’s card, watch and listen. At the end, press SLEEP TILL THE TRAINING HILLS.',
      look: 'Only Dusty and his card at first. Two parked pilots crab along the ridge. Swoop, loop, straight out into the sunset, SINK OR SOAR. Wind only as he swoops by.',
      run: () => SW.careerUi.fly()
    },
    {
      id: 'steer-ask',
      builds: 'Build 668',
      title: 'First start on a phone: tilt or touch?',
      do: 'The question that a new player gets. Pick one, then open the main menu’s STEERING switch.',
      look: 'Both buttons are easy to read and tap, upright and sideways, and the switch shows what you picked.',
      run: () => steering.ask()
    },
    {
      id: 'tilt-lessons',
      builds: 'Build 667',
      title: 'Lessons on tilt',
      do: 'On the phone. Hold it still until the words change, then fly lesson 4: 45 left.',
      look: 'The glider turns when you lean the phone, and keeps its speed. Go on to the next lessons if you like.',
      saved: { world: 'hills', steer: 'tilt', lessons: 8 },
      run: () => SW.lessons.start(3)
    },
    {
      id: 'monkey-stalls',
      builds: 'Build 664',
      title: 'Monkey bar: dives and stalls',
      do: 'High wind, 2,000 ft. Press MONKEY BAR (M, or tap Y). Push out and hold: it stalls. Then pull in for 3 seconds and push out.',
      look: 'It climbs out of the dive, stalls and flies again, and you stay on the bar. The bumps are 60% stronger.',
      saved: { windLevel: 3 },
      run: () => air('l2000')
    },
    {
      id: 'chute-20x',
      builds: 'Build 664',
      title: 'Time under the chute: 20x',
      do: 'Your glider breaks after 2 seconds, high over the landing field. Tap (or Space) to throw the parachute.',
      look: 'Time speeds up to 20x and is normal again by 200 ft. The speed buttons still work.',
      run: () => air('lz', breakIt)
    },
    {
      id: 'loops-top-speed',
      builds: 'Build 664',
      title: 'Loops at top speed',
      do: 'Pull all the way in until you are at about 60 mph, then push out and hold it. Try it from a slower dive (47 mph) too.',
      look: 'At top speed a loop is easiest: less push is enough, some roll doesn’t matter, and you can level out first.',
      saved: { glider: 'rx' },
      run: () => air('l2000')
    },
    {
      id: 'tasks-what-button',
      builds: 'Build 664',
      title: 'Task list: WHAT?',
      do: 'Career, day 15. The TASKS page opens. Tap WHAT? beside a task.',
      look: 'Every open task has a WHAT? button. Before, it was hidden when there were only one or two tasks.',
      run: () =>
        career(
          'free',
          s => read(s, ...ALL_CARDS),
          () => SW.careerUi.page('tasks')
        )
    },
    {
      id: 'wires-workshop',
      builds: 'Build 664',
      title: 'Workshop button on the day card',
      do: 'Career, a whole day. Tap WORKSHOP on the card with TASKS, WORK and SHOP. Change the wires on the down tubes, then Done.',
      look: 'The workshop opens straight from the card, and Done brings you back to the set-up area.',
      run: () =>
        career(
          'free',
          s => {
            read(s, ...ALL_CARDS);
            s.money = 9000;
          },
          () => {}
        )
    },
    {
      id: 'wingover-camera',
      builds: 'Build 657',
      title: 'Smoother camera in wingovers',
      do: 'You are high up. Dive for speed, then fly linked wingovers from side to side, in the chase camera.',
      look: 'The view swings less and more gently. Is it smooth enough, and can you still see where you are going?',
      run: () => air('l2000')
    },
    {
      id: 'new-sail-holds',
      builds: 'Build 656',
      title: 'New gliders hold in wingovers',
      do: 'You are high on a new Litespeed. Fly full wingovers onto its back, as many as you like.',
      look: 'It never breaks and never creaks from the bank. Only a full stall upside down breaks it.',
      saved: { glider: 'rx' },
      run: () => air('l2000')
    },
    {
      id: 'worn-sail-breaks',
      builds: 'Build 656',
      title: 'A bagged out sail still breaks',
      do: 'Career, on a Litespeed with 200 hours on its sail and a parachute. Launch, get high, then full wingovers.',
      look: 'It creaks past about 110° of bank and soon breaks. Is that too often or too rare?',
      run: () =>
        career(
          'free',
          s => {
            read(s, ...ALL_CARDS);
            Object.assign(s.wings, { usedRx: wing({ h: 200 }) });
            Object.assign(s.kit, { pod: 1, helmet: 1, chute: 1 });
            s.fly = 'usedRx';
          },
          () => {}
        )
    },
    {
      id: 'clips',
      builds: 'Build 654',
      title: 'Photos, recording, MY CLIPS',
      do: 'Take a photo (K), then record and stop (R): the two buttons up top. End the flight and tap MY CLIPS.',
      look: 'No display or names in the picture; watch, save and delete work. These clips are real: delete them after.',
      saved: { clipsOn: 1 },
      run: () => air('l1000')
    },
    {
      id: 'pilot-name',
      builds: 'Build 653',
      title: 'Career asks your name',
      do: 'Career asks who you are. Type a name, or press SUGGEST ONE.',
      look: 'Asked once; changed later in SETTINGS or the LOGBOOK. (The name here is not kept.)',
      saved: { callsign: '' },
      run: () => career('start')
    },
    {
      id: 'cloud-weak',
      builds: 'Build 652',
      title: 'Built cloud: weak lift, no suck',
      do: 'You are just under a built (wide) cloud at 1:30 PM. Circle and climb.',
      look: 'A slow climb that comes to a stop near cloud base. No pull into the cloud.',
      saved: { dayKind: 'full' },
      run: () => day(13.5, () => underCloud(false))
    },
    {
      id: 'cloud-suck',
      builds: 'Build 652',
      title: 'Building cloud still sucks',
      do: 'Under a building cloud (narrow and tall). Circle in its core.',
      look: 'Lift that grows near base and can pull you into the cloud. You can tell the clouds apart by shape.',
      saved: { dayKind: 'full' },
      run: () => day(12.5, () => underCloud(true))
    },
    {
      id: 'monkey',
      builds: 'Build 643',
      title: 'Monkey bar: paid by the second',
      do: 'Press MONKEY BAR (M, or tap Y). Hold it, then try beside the trees or the ridge. Press again to go back.',
      look: 'Points that grow while you hold it, more near the ground. Only flat, slow rolls.',
      run: () => air('l1000')
    },
    {
      id: 'launch-site',
      builds: 'Build 641',
      title: "Lookout's launch rebuilt",
      do: 'A whole day starts by the road. Walk to the ramp, the office and the boxes.',
      look: 'Office on your left, ramp on your right: narrower curved ramp, red frame, parked cars, rail fence.',
      saved: { dayKind: 'full' },
      run: () => (noReport(), day(10, beginCountdown))
    },
    {
      id: 'vg-twitch',
      builds: 'Build 640',
      title: 'Full VG dive is twitchy',
      do: 'Litespeed with VG full on. Dive and roll left and right. Then let VG off and compare.',
      look: 'It swings past the bank you ask for and rocks. At 3/4 VG it is calm.',
      saved: { glider: 'rx' },
      run: () => air('l2000', () => later(() => setVG(1)))
    },
    {
      id: 'steep-turns',
      builds: 'Build 639',
      title: 'Steep turns cost height',
      do: 'Circle gently (about 30°), then steeper, then hold a full hard turn. Watch the vario.',
      look: 'Past 40° the sink grows fast. Held hard it slips and shudders; pushing out eases it.',
      run: () => air('l2000')
    },
    {
      id: 'workshop-gear',
      builds: 'Builds 637, 638',
      title: 'Workshop: harness and helmet',
      do: 'The workshop opens on GEAR. Change the colors. On a phone, hold it sideways too.',
      look: 'A pilot wears your colors, and the whole garage shows, with no black top.',
      run: () => SW.workshop.open('gear')
    },
    {
      id: 'breakup',
      builds: 'Build 636',
      title: 'The glider breaks, the chute saves you',
      do: 'Stall it upside down, or wait: it breaks by itself after 20 seconds. Then tap or Space.',
      look: 'The creaking, the wings folding, the camera backing off, the parachute, an unhurt landing.',
      run: () => air('l2000', () => setTimeout(() => state === 'flying' && !SW.breakup.on() && SW.breakup.snap(), 20000))
    },
    {
      id: 'swoop',
      builds: 'Build 635',
      title: 'Easier, safer swoops',
      do: 'You are diving along the ridge toward the ramp. Ease the dive gently, then skim the slope or trees.',
      look: 'The dive eases evenly with your finger or stick. Near misses skim; head on still crashes.',
      saved: { windLevel: 1 },
      run: () => world(() => place(150, 675, -110, Math.PI / 2, -0.35, 20))
    },
    {
      id: 'malibu',
      builds: 'Build 675',
      title: 'New glider: Moyes Malibu 2',
      do: 'Fly it, and look at it from above and below.',
      look: 'Flies like the Falcon. Scarlet rim, Technora, neon red round the front tube, the name on the left wing.',
      saved: { glider: 'malibu' },
      run: () => air('l2000')
    },
    {
      id: 'gecko',
      builds: 'Build 633',
      title: 'New glider: Moyes Gecko 155',
      do: 'Fly it. Turn to look at the trailing edge and move the VG from loose to full.',
      look: 'Moyes sail; waves between the battens pull out with VG. Faster with VG than the Sport 3.',
      saved: { glider: 'gecko' },
      run: () => air('l2000')
    },
    {
      id: 'gecko-sails',
      builds: 'Build 633',
      title: 'Gecko sails in the workshop',
      do: 'Look at the top and under sail pages.',
      look: 'Technora, Flash, Asymmetric with the bird, Dacron, in Moyes colors, with name or bird on top.',
      saved: { glider: 'gecko' },
      run: () => SW.workshop.open('top')
    },
    {
      id: 'first-flight',
      builds: 'Build 632',
      title: 'First mountain flights',
      do: 'Career, your first mountain flight. Tap through the cards, launch, and fly to the field.',
      look: 'The instructor flies you to the red farmhouse and hands over; DOWNWIND, BASE, FINAL below 300 ft.',
      run: () => career('h2')
    },
    {
      id: 'hours',
      builds: 'Build 632',
      title: 'Launch hours and resting',
      do: 'Career, day 4 at 1 PM, outside your hours. Press the ramp button.',
      look: 'The button says until when; a press explains and offers work, or a rest until 5 PM.',
      run: () =>
        career(
          'daily',
          s => read(s, ...ALL_CARDS),
          () => {
            SW.fullDay.devHour(13);
            SW.careerUi.leave();
            toMenu();
            SW.careerUi.fly();
          }
        )
    },
    {
      id: 'willie',
      builds: 'Build 630',
      title: 'Less text in menus',
      do: 'The competition page: tap HOW IT WORKS. Then look at HOW TO FLY from the home page.',
      look: 'Willie explains in a few lines; one topic at a time in short words.',
      run: () => tap('#btnComp')
    },
    {
      id: 'comp',
      builds: 'Builds 626, 627, 634',
      title: 'Daily comp: start and miles',
      do: 'Tap START, pick a glider and fly. Turnpoints are in miles. (To check 634, quit after another pilot lands.)',
      look: 'Starts from this page only; distances in miles; no landed pilot counted twice.',
      run: () => tap('#btnComp')
    },
    {
      id: 'stall',
      builds: 'Build 625',
      title: 'Stalls recover by themselves',
      do: 'Push out in a hard turn until it stalls, then let go. If it rocks, push out a little.',
      look: 'Wings level, nose drops, flying again in under 3 s. No endless spiral.',
      saved: { glider: 'falcon' },
      run: () => air('l2000')
    },
    {
      id: 'settings',
      builds: 'Builds 623, 624, 629',
      title: 'Shorter settings',
      do: 'SETTINGS is open. Also open GRAPHICS SETTINGS and SOUND.',
      look: 'No CONTROLS choice; CLOUDS as Auto, Light or Full; vario muting says so in SOUND.',
      run: () => tap('#btnSettings')
    },
    {
      id: 'joe',
      builds: 'Build 622',
      title: "Joe's first aero tasks",
      do: 'Career, day 11 after 12 flights. Tap through the cards, then open TASKS.',
      look: 'Joe explains the wingover and its risks; one wingover on the list on top of the school task.',
      run: () => career('aero')
    },
    {
      id: 'roxy',
      builds: 'Build 622',
      title: "Roxy's weekend advice",
      do: 'Career, a Wingman Weekend. Read what Roxy says at the set-up area.',
      look: "The day's weather, when to go up early and at the glass-off, and when not to launch.",
      run: () =>
        career('weekend', s => {
          read(s, ...ALL_CARDS);
          s.event = { kind: 'wing', fresh: true };
        })
    },
    {
      id: 'shop-used',
      builds: 'Builds 616, 621',
      title: 'Buying and painting gliders',
      do: 'Turn the shop over, buy a used glider, then a new sail for it.',
      look: 'A used one keeps its sail until you buy one; a new sail takes you to the workshop. Turn over works on a PC.',
      run: () => shop(s => Object.assign(s, { wings: { school: wing() }, fly: 'school' }))
    },
    {
      id: 'sunrise',
      builds: 'Builds 615, 617, 620',
      title: 'Sunrise at the training hills',
      do: 'Look around, then run off the hill.',
      look: 'Orange and pink sky, sun rising over the ridge ahead, warm light, wisps of mist.',
      saved: { world: 'hills', glider: 'alpha', gliderHills: 'alpha', windLevel: 0 },
      run: ramp
    },
    {
      id: 'greg',
      builds: 'Build 619',
      title: 'Greg talks cross-country',
      do: 'Career, day 30. Tap through his talk, launch, and follow the marker south-west.',
      look: 'Land-outs stop costing XC recognition; a task to fly 5 miles to the training hills.',
      run: () => career('comps')
    },
    {
      id: 'hills-map',
      builds: 'Build 619',
      title: "Training hills on Lookout's map",
      do: 'You are high over the training hills. Look down, and try landing there.',
      look: 'The hills with their windsock and dirt road.',
      run: () =>
        world(() => {
          const h = E.world.places.hills;
          place(h.x, E.groundAt(h.x, h.z) + 250, h.z + 500, 0);
        })
    },
    {
      id: 'dusty',
      builds: 'Builds 618, 645',
      title: 'Dusty teaches more',
      do: 'Career, ten flights behind you. Tap through what Dusty says.',
      look: 'How the days work, what comes next, then thermals: spoken, not cards of text.',
      run: () => career('ten')
    },
    {
      id: 'dusty-vario',
      builds: 'Build 618',
      title: 'Dusty: get a vario',
      do: 'Career, flight 16. Tap through, then look for the Have a look around task.',
      look: 'He tells you to get a vario.',
      run: () => career('vario')
    }
  ];
  if (window.TEST_DRIVE) TEST_DRIVE.prepare(window.TEST_CHANGES);
})();
