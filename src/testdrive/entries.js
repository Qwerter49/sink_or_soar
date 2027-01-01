/* What the DEV test menu shows (testdrive/testdrive.js): one entry per change on dev that a player can see and that is not confirmed yet.
   Confirmed entries are taken out.
   An entry: id (its marks are kept under it), builds, title, do and look (a line or two each), saved (game settings for it, without
   'groundhorny.'), run (sets the situation up, once GO is pressed; the page is freshly loaded then).
   Where it comes in the run, all optional (the order in this file does not matter):
     group   'must' (the quick first pass), 'career', 'world' (maps, modes, graphics) or 'flying' (flying, gliders, gear).
             Without one it shows under JUST LANDED, right after the quick pass.
     order   a number, low first within its group. Leave gaps (10, 20, ...). Without one it goes to the end of the group.
     mins    how long trying it takes (2 if left out), for the times on the first page.
     max     true: only for a step that judges the Max graphics: it loads on Max and goes to the group for those, at the end. Others load in High.
     gfx     another level for a step that needs one ('low', 'ultra'). phone: true: worth trying on the phone too.
     quick   true: a long career step, whose flight FLY IT FOR ME skips (TEST_QUICK_FLY below).
     chose   what Claude decided without asking Jay, in a sentence, so that Jay can say no.
     builds  the builds that made or changed it, 'Builds 719, 753'. After a fix, add its build: the step is then to do again for whoever marked it.
   To add one: add it here. Nothing else needs to change.
   Uses: testdrive/testdrive.js; of the game, when an entry runs: ui/menus.js (ensureWorld), dev/dev-tools.js (startAirborne, skipToFinal, towRelease, freshRun, placeFlying), ui/scoreboard-ui.js
     (beginCountdown), modes/career.js (SW.career, its DEV jumps), modes/career-weather.js, ui/career-ui.js, ui/setup-walk.js, ui/setup-stages.js, modes/full-day.js, sim/breakup.js, scenes/great-day.js, scenes/show-flights.js, workshop/door.js, app/shared.js (store),
     golden/boot.js (SW.golden.open), scenic/boot.js (SW.scenic.boot.open).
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
  const world = fn => ensureWorld(fn);
  // In the air off Lookout ('l2000', 'lz', ...: the DEV screen's starts), already off the tow. then: what follows
  const air = (where, then) =>
    world(() => {
      startAirborne(where);
      towRelease();
      if (then) then();
    });
  // Over the slope in front of Lookout's brow, x m along the ridge from launch (north-east is +) and 30 m over the edge, flying on away from launch
  const alongBrow = x =>
    air('l2000', () => {
      const z = E.world.rimZ(x) - 230,
        way = Math.sign(x),
        h = new V3(way, 0, (E.world.rimZ(x + way * 400) - E.world.rimZ(x)) / 400).normalize();
      let top = -1e9;
      for (let q = 0; q < 360; q += 10) top = Math.max(top, E.groundAt(x, z + q));
      placeFlying(h, x, top + 30, z);
    });
  // On the ramp, or at the set-up area on a whole day
  const ramp = () => world(beginCountdown);
  // No morning weather report over what is to be seen (this page load only)
  const noReport = () => (SW.weatherReport.due = () => {});
  // Career mode at one of its DEV jumps (modes/career.js STAGES). patch(save): changes to it. then: once you stand at the set-up area; inVan: or wake up
  // in the van
  const ALL_CARDS =
    'welcome h1 h2 mountain daily ten thermals aero monkey vario free sport3 weekend xc comps promoted solo tow hensons van talk_hensons talk_niederhorn talk_murren talk_mannlichen talk_schilthorn talk_paradise alps alpsNieder alpsWall alpsRidge alpsSummit alpsCup rio talk_rio rioRun rioDone'.split(
      ' '
    );
  const read = (s, ...keys) => keys.forEach(k => (s.seen[k] = 1));
  function career(stage, patch, then, inVan) {
    SW.career.dev.jump(stage);
    if (patch) {
      const s = SW.career.progress();
      patch(s);
      store.set('career', JSON.stringify(SW.career.dev.unhear(s))); // (ALL_CARDS has some that this career can't have heard yet)
    }
    SW.fullDay.forgetCareer();
    if (then) {
      noReport();
      SW.talk.queue = () => {}; // (nor anybody talking over the page)
    }
    SW.careerUi.fly();
    if (then)
      when(
        () => state === 'setup',
        () => {
          if (!inVan) SW.vanHome.arrive(); // (at your glider, not in the van where the day begins)
          then();
        }
      );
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
  // The Tour (modes/tour.js), entering the comp that is next: at the DEV jump `stage`, stop: go to that comp of the season (0 to 5)
  // unread: a card that is still to come
  function tour(stage, stop, kind = 'sport', unread) {
    SW.career.dev.jump(stage);
    const s = SW.career.progress();
    read(s, ...ALL_CARDS.filter(k => k !== unread), 'open');
    s.money = 5000;
    s.tour.next = 0;
    if (kind === 'open') {
      s.wings.rx = { h: 0, broken: 0 };
      s.fly = 'rx';
    }
    if (stop !== undefined) s.tour[kind].stop = stop;
    if (stop) SW.tour.STARS.forEach(n => (s.tour.told.met[n] = 1));
    s.sponsor = GLIDERS[SW.career.WINGS[s.fly].GL].maker; // (signed already: no sponsor's card after the flight)
    store.set('career', JSON.stringify(SW.career.dev.unhear(s)));
    SW.fullDay.forgetCareer();
    SW.career.enter(kind);
    SW.careerUi.fly();
  }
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
  /* FLY IT FOR ME (testdrive.js shows it on a step with quick: true): the career flight that is next is over at once. At the set-up area your glider
     stands ready and you leave; from the ramp, the cart or the air you are put down on your feet in the landing field, round the course if there is
     one. What follows (results, cards, standings) is the game's own. */
  const FLOWN_S = 900; // s in the air that it counts as
  function flown() {
    const { x, z } = E.world.lz,
      X = SW.xc;
    SW.setSimSpeed(1);
    if (xcMode() && X.task) {
      X.started = true;
      for (let i = X.next; i < X.points.length; i++) ffTurnpoint(!!X.points[i].isGoal);
      X.points.forEach(p => (p.done = true));
      X.next = X.points.length - 1;
      X.reachedGoal = true;
      X.goalTime = X.task.ref * 1.1;
      elapsed = Math.max(elapsed, X.START_T + X.goalTime);
    }
    S.airT = FF.air = FLOWN_S;
    S.pos.set(x, E.groundAt(x, z) + 2.7, z);
    S.landKind = 'perfect';
    state = 'flying';
    land();
    snapCamera();
  }
  window.TEST_QUICK_FLY = () => {
    if (state === 'setup') {
      if (SW.vanHome.inside()) SW.vanHome.arrive();
      setupStages.finish();
      setupArea.toRamp();
      when(() => state === 'ready' || SW.aerotow.on(), flown);
    } else flown();
  };

  // The glider breaks, a moment after the start
  const breakIt = () => later(() => SW.breakup.snap(), 2500);

  // The great flying day, its clock put where its own stunt pilot is at(), in s of his flight (scenes/great-day.js)
  const greatDayAt = at => {
    SW.careerUi.fly();
    when(
      () => state === 'show',
      () => (SW.greatDay.now = at() - SW.showFlights.stunt().from)
    );
  };
  // Career mode on a whole day with money for a tow, Jordan's lesson heard or not (taught). then: once you stand at the set-up area
  const towStart = (taught, then) =>
    career(
      'free',
      s => {
        read(s, ...ALL_CARDS, ...(taught ? ['towLesson'] : []));
        s.money = 100;
      },
      then
    );

  // A career flight that starts in the air, `back` m short of a place nobody has found yet and `up` m over it (modes/discovery.js)
  const careerOver = (key, back, up) =>
    career(
      'free',
      s => {
        read(s, ...ALL_CARDS);
        s.sights = { ...s.sights, [key]: 0 };
        s.shots = { ...s.shots, [key]: 0 };
      },
      () => {
        // (whatever the day's wind and hour, this page load only: off the ramp, not on a tow from the field)
        SW.fullDay.towDay = () => false;
        SW.career.stop = () => '';
        SW.career.timeShut = () => false;
        SW.fullDay.setHour(14); // (no morning fog over what is to be seen)
        setupStages.finish();
        setupArea.toRamp();
        when(
          () => state === 'ready',
          () => {
            const p = E.world.sights.find(q => q.key === key),
              h = new V3(0, 0, -1); // (toward -z, at the place)
            freshRun();
            placeFlying(h, p.x, E.world.height(p.x, p.z) + up, p.z + back);
          }
        );
      }
    );

  // Career mode with money to spend, standing where x and the z that z() gives are, facing one of the office's sales
  const atSales = (x, z) =>
    career(
      'free',
      s => {
        read(s, ...ALL_CARDS);
        s.money = 9000;
      },
      () => {
        SW.careerUi.close();
        SW.fullDay.setHour(11); // (in full light)
        Object.assign(setupWalk.at, { x, z: z(E.world.setup.sales), heading: 0 });
      }
    );

  // Career mode on a weather day of a new career (modes/career-weather.js), with `flights` behind you and the days before it flown
  const weatherDay = (key, flights) =>
    career('free', s => {
      read(s, ...ALL_CARDS);
      s.flights = s.falconFlights = flights;
      s.kit = { vario: 1 };
      s.wings = { school: { h: 0, broken: 0 } };
      s.fly = 'school';
      s.gift = 1; // (no first-glider card over Dusty)
      for (const l of SW.careerWeather.LESSONS) {
        if (l.key === key) break;
        s.wxDone[l.key] = 1;
      }
    });

  /* ---------- The changes ---------- */
  window.TEST_CHANGES = [
    {
      id: 'tilt-mountain',
      builds: 'Build 779',
      title: 'Tilt on a mountain launch',
      do: 'On the phone, on tilt. Start with the phone low, bring it to where you fly, hold it still, then pull in and run.',
      look: 'HOLD THE PHONE STILL comes first. After that the nose floats up, and in the air level feels level.',
      phone: true,
      saved: { world: 'lookout', steer: 'tilt' },
      run: () => flight('free')
    },
    {
      id: 'tour-first',
      quick: true,
      group: 'must',
      order: 70,
      mins: 2,
      builds: 'Builds 735, 766, 790',
      title: 'The Tour: your first comp',
      do: 'One day at Lookout. Read the page before the day, press FLY DAY 1, then FLY IT FOR ME at the top of the screen: you are round the course and down at once. Read what one of them says after it. Then look at the results: your place, the standings, what changed and the money, with no paragraph. TURN OVER has everybody’s flights. Then EVENTS on the phone, STANDINGS.',
      look: 'Are they funny? Is it clear what a season is and what you play for? Is the fee of $50 right?',
      chose:
        'The six pilots and every word they say are made up by Claude. The first comp costs $50 and lasts one day, so that anybody gets in, and you can bet 5% of your money.',
      run: () => tour('tour')
    },
    {
      id: 'tour-final',
      quick: true,
      group: 'career',
      order: 300,
      mins: 8,
      builds: 'Build 739',
      title: 'The Tour: the seven-day Final, open class',
      do: 'Two comps are behind you, on a Litespeed. The page before the day has your rival and DROP OUT. Fly a day or two, then drop out to see the season end.',
      look: 'Does a rivalry come across? Do they say too much or too little? Is it fun to be behind, and to be ahead?',
      chose:
        'A sport season is now 3 comps and 6 days, an open one 3 comps and 11 days. The rivals fly for real, and all get a little better after each season you win. Three days lie between comps.',
      run: () => tour('tourFinal', undefined, 'open')
    },
    {
      id: 'tour-florida',
      quick: true,
      group: 'career',
      order: 310,
      mins: 15,
      builds: 'Build 739',
      title: 'The Tour: Florida, three days',
      do: 'The Green Swamp Open. The tug takes you up, the race starts 8 minutes after you go, and the others let go of their tow round the field. Fly with them for a while at 5x or more.',
      look: 'Are the others where you expect them? Is the start fair? Is the day too long?',
      chose: 'The race in Florida starts 8 minutes after your tow begins, outside career mode too.',
      run: () => tour('tour', 2)
    },
    {
      id: 'tour-alps',
      quick: true,
      group: 'career',
      order: 295,
      mins: 12,
      builds: 'Builds 729, 735',
      title: 'The Tour in the Alps: the Jungfrau Cup',
      do: 'Pick a launch with FLY HERE, then EVENTS: enter for $100. Fly the course the next morning, end the day and read the table. After day 3 the Tour points are given.',
      look: 'Do ten pilots circle by launch and set out together? Your rivals are in the air and in the table. STANDINGS on the phone has the Cup under THE SEASON.',
      chose: 'The Cup counts once a season, whenever you fly it, and for the most points of all: 350.',
      run: () =>
        career(
          'alpsCup',
          s => {
            read(s, ...ALL_CARDS);
            SW.tour.played(s, 'sport', 1);
          },
          () => SW.careerUi.page('events')
        )
    },
    {
      id: 'tour-next-season',
      group: 'career',
      order: 320,
      mins: 2,
      builds: 'Build 735',
      title: 'NEXT SEASON',
      do: 'The standings page late in a season. Look through it, then press NEXT SEASON twice at the bottom.',
      look: 'Everybody is back at zero, and your records against the pilots stay. Is anything missing on the page?',
      chose: 'You can go on to the next season at any time between comps. A season cut short pays no champion\u2019s money.',
      run: () =>
        career(
          'tourFinal',
          s => read(s, ...ALL_CARDS, 'open'),
          () => SW.careerUi.page('tour')
        )
    },
    {
      id: 'menu-tabs',
      builds: 'Build 754',
      title: 'Main menu: Golden Hour on its own tab',
      do: 'GO shows the main menu. Look at the first tab, press GOLDEN HOUR, then FLY again. Scenic Route is now only on the DEV screen (SETTINGS, DEV). Try the phone too, upright and sideways.',
      look: 'Do the cards leave enough of the picture free? Is Golden Hour easy to find?',
      chose: 'The two tabs are called FLY and GOLDEN HOUR, and the menu always opens on FLY after a reload.',
      phone: true,
      run: () => {}
    },
    {
      id: 'golden',
      group: 'world',
      order: 20,
      mins: 10,
      builds: 'Build 725',
      title: 'Golden Hour',
      do: 'GO opens its start screen. Press FLY and race the sunset down the line of lights. Outside this test it is on the home page’s GOLDEN HOUR tab. What you win here is not kept.',
      look: 'Is a run fun, is it clear what to do, and do you want another go?',
      run: () => later(() => SW.golden.open())
    },
    {
      id: 'scenic',
      group: 'world',
      order: 10,
      mins: 10,
      builds: 'Build 725',
      title: 'Scenic Route',
      do: 'GO opens its first screen. Press SET OUT. Outside this test it is the SCENIC ROUTE button on the DEV screen. What you find here is not kept.',
      look: 'Is it calm and relaxing: time to plan, a view worth looking at, no rushed button presses?',
      run: () => later(() => SW.scenic.boot.open())
    },
    {
      id: 'swiss',
      group: 'world',
      order: 30,
      mins: 10,
      builds: 'Build 725',
      title: 'Swiss launches',
      do: 'You stand on the launch at Mürren. Fly it, then pick Schilthorn and Männlichen in CUSTOM FLIGHT, and one of their tasks.',
      look: 'Does the mountain look huge and real? Any holes, seams or slowdowns? Names stand on the peaks and villages. In the menu the site’s text must end with "© swisstopo".',
      saved: { world: 'murren' },
      run: ramp
    },
    {
      id: 'niederhorn',
      group: 'world',
      order: 29,
      mins: 10,
      builds: 'Builds 746, 763',
      title: 'Niederhorn: the ramp above Lake Thun',
      do: 'You stand on the wooden ramp on the Niederhorn. Run off, circle in the lift straight ahead, then fly left round the corner to Interlaken and land at Lehn by the lake. Then try the task WATERFALLS AND BACK.',
      look: 'Does the ramp look right on the cliff, with the tower, the restaurant and the lift station behind it? How does the lake look where the map ends, to the west? Are there houses in Interlaken, and names on the peaks, villages and both lakes? Does its card in CUSTOM FLIGHT have a picture?',
      saved: { world: 'niederhorn' },
      run: ramp
    },
    {
      id: 'alps-max',
      group: 'world',
      order: 32,
      mins: 8,
      max: true,
      builds: 'Build 737',
      title: 'The Swiss Alps on Max',
      do: 'Opens on Max. Launch at Mürren, fly along the walls of the Lauterbrunnen valley and over the villages.',
      look: 'Do rock, snow, houses, rivers, waterfalls and the low clouds along the slopes look real? Does it stay smooth? A few seconds after the start the ground gets its photos: is that in your way?',
      saved: { world: 'murren' },
      run: ramp
    },
    {
      id: 'flare-pose',
      group: 'must',
      order: 110,
      mins: 2,
      phone: true,
      chose: "The glider is drawn running on for up to about 1 m after touchdown, so that it doesn't stop dead.",
      builds: 'Build 723',
      title: 'Coming upright, the flare and the steps after it',
      do: 'You are on final, lying down. Tap to go upright, once also with the bar pulled in. Flare at 1 to 2 m, and try one late. Watch from the side: drag or Q / E. Then FLY AGAIN, and tap to lie down after the launch.',
      look: 'Legs, body and hands move together. In the flare the hands hold one place on the uprights and the body comes along. The feet touch the ground and take real steps until you stand.',
      saved: { glider: 'falcon', windLevel: '1' },
      run: () => world(skipToFinal)
    },
    {
      id: 'max-air',
      group: 'world',
      order: 5,
      mins: 3,
      max: true,
      builds: 'Build 745',
      title: 'Bluer sky and clearer air on Max',
      do: 'Opens on Max. Look all round from 7,500 ft, then try the Alps and Florida too.',
      look: 'Is the sky blue enough? Is the distance clear enough, or too clear? Can you see where the map ends?',
      run: () => air('l7500')
    },
    {
      id: 'max-woods',
      group: 'world',
      order: 5,
      mins: 4,
      max: true,
      builds: 'Builds 741, 742',
      title: 'Trees farther out on Max',
      do: 'Opens on Max. Launch, fly low along the ridge, then climb or leave the ridge and look down.',
      look: 'Do you still see a circle of trees loading around you? Do the mountainsides farther off look like woods? Is it as smooth as before?',
      run: () => air('l1000')
    },
    {
      id: 'max-ghosts',
      group: 'world',
      order: 5,
      mins: 3,
      max: true,
      builds: 'Build 720',
      title: 'Ghosts in the clouds and on the pod',
      do: 'Opens on Max. Go upright and prone again (Space), then fly close past a cloud and roll left and right.',
      look: 'Does the pod keep a clean outline? Do the cloud edges and the sky behind the wing stay clean?',
      run: () => air('l7500')
    },
    {
      id: 'van-home',
      group: 'must',
      order: 10,
      mins: 4,
      phone: true,
      builds: 'Builds 713, 717, 730, 734, 786, 787',
      title: 'Live in the van',
      do: 'Career, 6:40 AM. Read the one card, then tap or click the things: weather, stove, bed, work, map, tasks, phone, gear. From the gear, open the WORKSHOP and Done. GO OUTSIDE, then back in.',
      look: 'Is the van about 10 ft nearer the office? Are the names on the things small enough now, and still easy to tap? One card and no more? Is each thing easy to find and tap, also on an upright phone? Does Done bring you back?',
      chose: 'The cards of the people you meet are cut to one to three short pages, and each waits at its thing in the van.',
      run: () =>
        career(
          'free',
          s => (read(s, ...ALL_CARDS), delete s.seen.van),
          () => {},
          true
        )
    },
    {
      id: 'van-day',
      quick: true,
      group: 'career',
      order: 65,
      mins: 8,
      phone: true,
      builds: 'Builds 717, 759',
      title: 'A whole day out of the van',
      do: 'Hear the weather, go outside, hold SPEED UP THE DAY until it says to fly, fly, land, go back to the van, then END THE DAY from the bed. You wake up in it the next morning.',
      look: 'Does the day flow? Do you know when to launch? Is SPEED UP THE DAY easy to find and hold, also on an upright phone?',
      run: () => career('free', s => read(s, ...ALL_CARDS))
    },
    {
      id: 'max-sharp-launch',
      group: 'world',
      order: 4,
      mins: 3,
      max: true,
      builds: 'Builds 684, 716',
      title: 'Max: switch in flight, sharp at launch',
      do: 'Opens on Max. On the ramp pause (P or Esc), GRAPHICS, pick Ultra under LEVEL, BACK, then Max again the same way. Launch and watch the ramp and trees below.',
      look: 'The flight goes on after picking Max (the first time can take a minute). Ground and trees stay sharp. Flicker in leaves on fast turns?',
      run: ramp
    },
    {
      id: 'weather2-cross',
      group: 'career',
      order: 90,
      mins: 4,
      chose: 'A reserve on loan on all the weather days but this one.',
      builds: 'Builds 715, 800',
      title: 'Career weather 1. a light crosswind, flight 6',
      do: 'Read Dusty, SKIP TO 5 PM, then launch and land. Launch a few times without waiting for a good moment.',
      look: 'Since Build 800: 5 mph, a little across. Easy to launch in your Falcon, and is there still something to feel? Is the task YOUR FIRST CROSSWIND?',
      run: () => weatherDay('cross', 5)
    },
    {
      id: 'weather2-glass',
      group: 'career',
      order: 110,
      mins: 5,
      builds: 'Build 715',
      title: 'Career weather 2. the glass-off, flight 9',
      do: 'Read Dusty, SKIP TO 6:30 PM, launch and fly the ridge, then to the field yourself.',
      look: 'Smooth and lifty, and can you get home? Nobody flies you over.',
      run: () => weatherDay('glass', 8)
    },
    {
      id: 'weather2-ridge',
      group: 'career',
      order: 120,
      mins: 5,
      builds: 'Builds 715, 797',
      title: 'Career weather 3. ridge lift, flight 11',
      do: 'Read Dusty, SKIP TO 5 PM, launch and push out a little as you climb away. Then fly along the face in front of the mountain.',
      look: 'No stall after the launch? Can you stay up and get back? Is Dusty clear?',
      run: () => weatherDay('ridge', 10)
    },
    {
      id: 'weather2-thermals',
      group: 'career',
      order: 150,
      mins: 6,
      chose: 'Midday without your own gear on the thermal day, until 2 PM.',
      builds: 'Build 715',
      title: 'Career weather 4. gentle thermals, flight 13',
      do: 'Read Dusty, SKIP TO noon, launch and find a thermal.',
      look: 'Are the thermals gentle and findable on a baggy Falcon?',
      run: () => weatherDay('thermals', 12)
    },
    {
      id: 'weather2-bumpy',
      group: 'career',
      order: 160,
      mins: 5,
      builds: 'Build 715',
      title: 'Career weather 5. a bumpier day, flight 17',
      do: 'Read Dusty, SKIP TO 12:30, launch and fly it to the field.',
      look: 'Bumpy enough to learn from, and still landable?',
      run: () => weatherDay('bumpy', 16)
    },
    {
      id: 'air-start-pose',
      group: 'flying',
      order: 10,
      mins: 1,
      builds: 'Build 714',
      title: 'Flights in the air start lying down',
      do: 'You start on tow, 2,000 ft over launch. Watch the pilot in the first second. Pause and RESTART to see it again.',
      look: 'The pilot lies in the harness with both hands on the bar from the first moment, and never hangs upright first.',
      run: () => world(() => startAirborne('l2000'))
    },
    {
      id: 'first-falcon',
      group: 'must',
      order: 50,
      mins: 2,
      chose:
        'Given after your fourth mountain flight, 80 hours on the sail so no efficiency, sells for $50, and no second Falcon until you sell it. Nothing tells you that you can sell it.',
      builds: 'Builds 712, 786',
      title: 'Your first Falcon, free',
      do: 'Your school flights are just behind you. Hear Dusty out, then open GLIDER & GEAR in the van: your Falcon and the school’s are there.',
      look: 'Is it worn enough, and is $50 right for it? Break it: the rental is still yours to fly.',
      run: () => career('daily', s => delete s.seen.gift)
    },
    {
      id: 'moab',
      group: 'world',
      order: 4,
      mins: 8,
      phone: true,
      builds: 'Builds 804, 806',
      chose:
        'You launch off the northwest cliff and land in Kane Creek valley: both are guesses, and easy to move. The Malibu is out with the Falcon: both are single-surface gliders. The pointer and the spot landing go by whichever of the two fields is nearer. It is an afternoon in May with a northwest wind, and nothing stops you from flying over Arches yet.',
      title: 'Moab: off the cliff at Antichrist',
      do: 'The flight starts on foot at the cliff, never on tow. Run off the edge, climb in front of the cliff, then fly round the end of the mesa to the target in Kane Creek valley, northeast. In a second flight go straight ahead to the nearer field, over the river bank. Also look at GLIDER in the menu: no Falcon and no Malibu here.',
      look: 'Is this the right cliff and the right way to launch? Where do pilots really land? Do the rock and the colors look like Moab? Does it run smoothly on your phone?',
      saved: { world: 'moab', mode: 'free', windLevel: '2' },
      run: () => world(beginCountdown)
    },
    {
      id: 'rio',
      group: 'world',
      order: 5,
      mins: 6,
      phone: true,
      builds: 'Build 791',
      chose:
        'The ramp is 11 m long and falls 19 degrees: I found its real place, height and direction, but not its size. The city is only painted so far, and the statue is not there yet.',
      title: 'Rio: from the ramp to the beach',
      do: 'Launch from Pedra Bonita, look at the big rock on your right, and land on the sand of São Conrado. Go upright below 50 ft. The sea is no landing field. In a second flight, pick a stronger wind and try to soar along the rock.',
      look: 'Does it feel like Rio? Is the ramp fun to run off? Is the beach easy to reach and wide enough? Does it run smoothly on your phone?',
      saved: { world: 'rio', mode: 'free' },
      run: () => world(beginCountdown)
    },
    {
      id: 'rio-look',
      group: 'world',
      order: 6,
      mins: 8,
      phone: true,
      builds: 'Build 792',
      chose:
        'I shaped the statue myself from its real sizes; its face is only an oval with a nose. Nobody on the beach moves. The wave pavement is the one Rio is known for; I did not check that São Conrado has it. You must decide about the rights to the statue’s image before Rio goes live.',
      title: 'Rio: the statue, the beach and the launch',
      do: 'Look round on the deck before you launch. Land on the beach and look at the surf, the people and the promenade. In a second flight pick the strongest wind, climb over the rock and in the thermals, and fly east to the statue on Corcovado, 5 miles away. 10x helps.',
      look: 'Is the statue shown well and with respect? Do the beach and the launch feel alive and like Rio? Is the surf right? Does it still run smoothly on your phone?',
      saved: { world: 'rio', mode: 'free' },
      run: () => world(beginCountdown)
    },
    {
      id: 'rio-ground',
      group: 'world',
      order: 7,
      mins: 5,
      phone: true,
      builds: 'Build 794',
      chose:
        'The heights are the city’s own laser survey. It puts the ramp at 1,710 ft, a magazine says 1,660: I went with the survey. The knoll in front of the ramp is cut down by hand, so that you have room to take off. The sea wall’s look is a guess.',
      title: 'Rio: the real mountains',
      do: 'Launch and turn right along the cliffs of Pedra da Gávea, with its flat head. Then land on the beach, beside the new sea wall.',
      look: 'Do the cliffs look like the real ones? Is the take-off clear? Does the sea wall get in the way of your landing? Is it as smooth on your phone as before?',
      saved: { world: 'rio', mode: 'free' },
      run: () => world(beginCountdown)
    },
    {
      id: 'rio-city',
      group: 'world',
      order: 8,
      mins: 8,
      phone: true,
      builds: 'Build 795',
      chose:
        'Each building stands at its real place with its real size, but most heights are estimates: the map knows only one in sixteen. Colours, windows and trees are guesses. Buildings are solid, trees and palms are not. A phone shows 10,000 buildings, a computer 30,000.',
      title: 'Rio: the city',
      do: 'Glide over the houses of São Conrado and land on the beach. In a second flight pick the strongest wind, climb, and fly east over Rocinha to Leblon and Ipanema. 10x helps.',
      look: 'Does it look like Rio from the air, and from low over the roofs? Does the town leave the beach, the launch and the statue their beauty? Does it run as smoothly as Lookout, above all on your phone?',
      saved: { world: 'rio', mode: 'free' },
      run: () => world(beginCountdown)
    },
    {
      id: 'rio-christ-run',
      group: 'world',
      order: 9,
      mins: 15,
      phone: true,
      builds: 'Build 796',
      chose:
        'The course is 18 km from point to point; the magazine says 30 km, but between its own places it is 18, and I did not stretch it. You turn 400 m short of the statue, and no thermal stands nearer to it than that. Rio’s thermals are a third stronger than before, so that a climb takes about 5 minutes instead of 9. You fly alone, without other pilots.',
      title: 'Rio: the Christ Run',
      do: 'Climb in the thermal in front of the ramp, up to the clouds. Then Rocinha, Leblon, the statue, and home to the beach. Before you leave Leblon, have height for the hills behind it. Use 10x.',
      look: 'Is it fun, and can you get round without help? Do you always know where the next climb is? Is the turn at the statue beautiful and far enough away? Is it too long, or too easy?',
      saved: { world: 'rio', mode: 'xc', glider: 'sport', windLevel: '1' },
      run: () => world(beginCountdown)
    },
    {
      id: 'florida',
      group: 'world',
      order: 40,
      mins: 10,
      builds: 'Build 711, 718',
      title: 'Florida: Paradise Airsports and the Green Swamp',
      do: 'Tow up, find a thermal, climb to 7,500 ft and run under the clouds to the south. Then pick Round the Green Swamp on the menu.',
      look: 'The best thermals climb at 1,500 ft a minute, most at about 500: is that right? Does it look like Florida from up there? Can you find your way by the roads and lakes?',
      saved: { world: 'paradise', mode: 'free' },
      run: () => world(beginCountdown)
    },
    {
      id: 'glider-setup',
      group: 'must',
      order: 60,
      mins: 3,
      phone: true,
      chose:
        'A set-up glider has BREAK DOWN where it had PUT AWAY, and goes away once it lies in its bag. The one you fly still waits by the ramp.',
      builds: 'Builds 706, 724, 765',
      title: 'Break down and set up your stored gliders',
      do: 'Walk to a storage box, open it and set the glider up (on a computer one press plays it all; a phone has three). Then click the glider or its box for BREAK DOWN, and PUT AWAY when it is in the bag. Set up two, and FLY THIS ONE on the other.',
      look: 'Do the stored gliders stand in their old places with the nose to the cliff? Does breaking one down look right?',
      run: () =>
        day(10.5, () => {
          noReport();
          beginCountdown();
          when(
            () => state === 'setup',
            () => setupStages.restart()
          );
        })
    },
    {
      id: 'launch-line',
      group: 'must',
      order: 90,
      mins: 3,
      phone: true,
      chose:
        'A pilot takes 5 minutes to set up, three at a time at most. Who is first in line is who gets to the road first, and nobody is passed.',
      builds: 'Builds 710, 713, 757, 786',
      title: 'Other pilots set up and line up, off the road',
      do: 'Career, just after 11. You stand by the pilots right of the ramp. Watch them set up: one is done, one is halfway, the next ones come with a bag. After a minute they get in line one by one, each when the glider is ready. Walk along.',
      look: 'Each glider goes from the bag to ready in steps, and its pilot walks round it. Then they carry it between the others and into the line on the grass. Nobody steps onto the road or walks through anybody.',
      run: () =>
        career(
          'free',
          s => read(s, ...ALL_CARDS),
          () => {
            SW.careerUi.close();
            SW.fullDay.setHour(11.2);
            const { x } = E.world.ramp;
            Object.assign(setupWalk.at, { x: x + 15, z: E.world.rimZ(x + 15) + 22, heading: 0.9 });
            const five = () => SW.dayRivals.pilots().filter(p => p.role === 'midday');
            when(
              () => five().some(p => p.rig != null),
              () => setTimeout(() => five().forEach(p => !p.now && !p.flights.length && (p.ready = SW.dayRivals.hour())), 60000)
            );
          }
        )
    },
    {
      id: 'setup-hud',
      group: 'career',
      order: 94,
      mins: 2,
      phone: true,
      chose:
        'The windsock’s tag says the wind now and at 2 PM. Temperature, fog and lift words are gone from there (the radio has them). The card, its money and tasks are in the van’s notebook, CHALK TALK is on its map. Daily flying and comps outside career keep the old box.',
      builds: 'Build 789',
      title: 'A career day: only the time, and tags on real things',
      do: 'Look about at the set-up area: find the windsock and your van. Tap the van’s tag. Hold SPEED UP THE DAY.',
      look: 'Is the time easy to read, top left? Do the tags sit on their things without getting in the way? Is anything from the old box missed?',
      run: () =>
        career(
          'free',
          s => read(s, ...ALL_CARDS),
          () => SW.fullDay.setHour(10)
        )
    },
    {
      id: 'ramp-van-tags',
      group: 'career',
      order: 94.5,
      mins: 3,
      phone: true,
      chose:
        'The two tags wait at the side of the screen when you look away from the ramp or the van. A talk ends about 5 m from the pilot. A tap on the picture only goes on with the talk, also when it lands on a box or the van.',
      builds: 'Build 798',
      title: 'Ramp and van tags, and pilot talk',
      do: 'Look about at the set-up area and tap the tags To the ramp and Your van. Talk to a pilot, tap beside the bubble, then talk again and walk away.',
      look: 'Can you always find the ramp and the van? Is the van far enough toward the office? Does the talk go on and close as you expect?',
      saved: { setupPilots: '3' },
      run: () =>
        career(
          'free',
          s => read(s, ...ALL_CARDS),
          () => SW.fullDay.setHour(10)
        )
    },
    {
      id: 'setup-pilots',
      group: 'career',
      order: 95,
      mins: 2,
      phone: true,
      chose:
        'Who each of the ten is and every word they say. The six of the Tour are the same people here. Nobody on half the days, three at most.',
      builds: 'Builds 705, 757, 789',
      title: 'Pilots to talk to at the set-up area',
      do: 'Three pilots are about, one right ahead of you. Press TALK (G, tap or Y), then tap the bubble over their head. Walk away while one talks. Walk round and talk to the others. Fly, and come back.',
      look: 'Is the bubble easy to read and out of the way? Each is somebody: first what is on their mind, another thing each time, then the day in their own words. The wind, the lift and their plan should still fit the day.',
      saved: { setupPilots: '3' },
      run: () =>
        career(
          'free',
          s => read(s, ...ALL_CARDS),
          () => {
            SW.careerUi.close();
            SW.fullDay.setHour(10);
            when(
              () => SW.setupPilots.spots().length > 0,
              () => {
                const p = SW.setupPilots.spots()[0];
                Object.assign(setupWalk.at, { x: p.x + 1, z: p.z + 4, heading: Math.atan2(-1, 4) });
              }
            );
          }
        )
    },
    {
      id: 'why-no-launch',
      group: 'must',
      order: 4,
      mins: 2,
      phone: true,
      builds: 'Build 805',
      chose:
        'The button stays pressable whenever something keeps you down. The card can skip the clock to the hour the wind allows, with the usual 5 energy an hour for resting.',
      title: 'Career: why you can\u2019t launch, and when you can',
      do: 'It is 5:01 PM on flight 5, with 10 mph of wind. Read the red tag at the ramp and tap it. Then press REST UNTIL.',
      look: 'Is it clear at once that it is too windy for you, and until when? After the rest the tag is normal again and takes you to the ramp.',
      run: () =>
        career(
          'daily',
          s => {
            read(s, ...ALL_CARDS);
            s.flights = 4;
          },
          () => {
            // (11.8 mph in the afternoon, whatever the day drawn)
            setWind(2);
            wind.dayCross = wind.dayOff = 0;
            SW.day.weather = null;
            SW.fullDay.setHour(15);
            SW.day.blow *= (11.8 * 0.44704) / SW.dayWind.atLaunch({}).speed;
            SW.fullDay.setHour(17.02);
          }
        )
    },
    {
      id: 'rioTicket',
      group: 'must',
      order: 5,
      mins: 5,
      phone: true,
      builds: 'Build 802',
      chose:
        'The ticket is $200, Dusty brings the postcard, and a new pilot, Bia, meets you there. Five flights count in total, on either glider. Careers that have flown them already are invited at once. A Litespeed or a T3 does not count.',
      title: 'Career: the trip to Rio',
      do: 'You have five flights on a Sport 3 behind you. In the van tap WHERE TO FLY, hear Dusty, and buy the ticket. Watch the flight in, or SKIP. Hear Bia, set up your glider on the deck and fly her points down to the beach.',
      look: 'Is $200 right, so early in a career? Is the flight in beautiful? Do your glider and your van stand well at the ramp? Are the three points easy to follow?',
      run: () => career('rio', s => read(s, ...ALL_CARDS.filter(k => !['rio', 'talk_rio', 'rioRun', 'rioDone'].includes(k))))
    },
    {
      id: 'rioDay',
      quick: true,
      group: 'career',
      order: 270,
      mins: 8,
      builds: 'Build 802',
      chose:
        'Nine tasks and 15 places to find. Rocinha and back opens the Christ Run, which pays $100 and ends the trip’s story. No competition there, and you go home when you like.',
      title: 'Career: a day in Rio, with the Christ Run open',
      do: 'Look at TASKS & LOGBOOK, WORK and WHERE TO FLY in the van. Then fly the Christ Run (10x helps), or press FLY IT FOR ME. Fly home from WHERE TO FLY the next morning.',
      look: 'Are the tasks worth flying, and the pay fair? Does Bia say too much or too little?',
      run: () =>
        career(
          'rioDay',
          s => read(s, ...ALL_CARDS.filter(k => k !== 'rioRun' && k !== 'rioDone')),
          () => {},
          true
        )
    },
    {
      id: 'alpsTicket',
      group: 'must',
      order: 80,
      mins: 3,
      phone: true,
      chose: "Five flights at Henson's Gap first, a ticket for every trip, and no aerotow, boxes, office or big jobs over there.",
      builds: 'Builds 729, 747, 770',
      title: 'Swiss Alps: the invitation, the ticket, the flight in',
      do: 'You wake in the van. Open the PHONE, buy the ticket, watch the flight in (or SKIP) and read Lena. Then go out, press TO THE RAMP once before you set up, set up your glider and fly Lena’s points down to Lehn.',
      look: 'Your van by the set-up area, TO THE RAMP saying to set the glider up first, and in the air one point after another that follows Lena. Are the points where she said, and can you reach them?',
      run: () => career('alps', s => read(s, ...ALL_CARDS.filter(k => !k.startsWith('alps') && k !== 'talk_niederhorn')))
    },
    {
      id: 'alpsDay',
      quick: true,
      group: 'career',
      order: 280,
      mins: 7,
      chose: 'You start at the Niederhorn. Two Alpine tasks open Mürren, five Männlichen, 14 places found the Schilthorn.',
      builds: 'Builds 729, 747, 770',
      title: 'Swiss Alps: a career day on the Niederhorn',
      do: 'Look at TASKS, SITE and WORK. Go to the ramp, run off it, fly past some places and land at Lehn by the lake.',
      look: 'TASKS lists the courses that open later and what opens them. New places are found, an Alpine task is done, and the day goes on as at Lookout. No aerotow, office or boxes.',
      run: () =>
        career(
          'alpsDay',
          s => {
            read(s, ...ALL_CARDS);
            s.alps.arrived = s.alps.trips;
          },
          () => {}
        )
    },
    {
      id: 'alpsTasks',
      mins: 5,
      phone: true,
      builds: 'Build 767',
      chose:
        'Each launch had two sport and two open tasks already, most of the long ones the same Three giants. Five were swapped for new ones; Three giants is now only at Mürren.',
      title: 'Swiss Alps: two sport and two open tasks at each launch',
      do: 'You stand on the Niederhorn on the task Over the Jungfrau (Schynige Platte, the summit, goal at Stechelberg). Fly it, at 10x if you like, or go to the menu: CUSTOM FLIGHT, a Swiss launch, Cross country, then the class.',
      look: 'Two sport and two open tasks at each of the four launches. Do they suit the gliders, and can you get over the Jungfrau?',
      run: () => {
        if (worldKey !== 'niederhorn') switchWorld('niederhorn');
        flight('xcp');
      }
    },
    {
      id: 'cliffs-north-east',
      group: 'world',
      order: 33,
      mins: 4,
      builds: 'Build 738',
      phone: true,
      title: 'The real cliffs, north-east',
      do: 'You start in the air 4 miles north-east of launch, beside the brow, flying away from launch. Follow the rock toward Point Park, close to it.',
      look: 'Tall walls of rock, often two or three over each other, with ledges, cracks and boulders. No trees on the rock, no gaps, and no stutter as you fly along it.',
      run: () => alongBrow(6800)
    },
    {
      id: 'cliffs-south-west',
      group: 'world',
      order: 34,
      mins: 4,
      builds: 'Build 738',
      phone: true,
      chose: 'The launch and a mile round it stay as they were, and the ridge lift stays about as strong as before.',
      title: 'The real cliffs, south-west',
      do: 'You start in the air past Cloudland Canyon, 5 miles south-west of launch, beside the brow. Follow it on away from launch.',
      look: 'The same: real walls and shelves, woods down to their foot. Then fly off the ramp at Lookout: everything there should be as you know it.',
      run: () => alongBrow(-8200)
    },
    {
      id: 'chalkHensons',
      group: 'career',
      order: 181,
      mins: 2,
      phone: true,
      chose:
        'The talk comes once, as you go out of the door the first time. CHALK TALK at the set-up area opens it again. Lookout has a board by Dusty there, which never comes by itself.',
      builds: 'Builds 743, 762',
      title: 'Chalk talk: Greg at Henson’s Gap',
      do: 'Go out of the van’s door. Read Greg’s five points (the last is the landing field close up), then press CHALK TALK. Try it on the phone held upright too.',
      look: 'The board is now painted from the real ground: ridge, woods, fields, roads, houses, a scale and north. Can you plan a flight and a landing from it? Is anything wrong, crowded or hard to read?',
      run: () =>
        career(
          'free',
          s => {
            read(s, ...ALL_CARDS.filter(k => k !== 'talk_hensons'));
            Object.assign(s, { hensons: 1, site: 'hensons', siteDay: s.day });
          },
          () => SW.chalk.show('hensons')
        )
    },
    {
      id: 'chalkAlps',
      group: 'career',
      order: 275,
      mins: 2,
      chose: 'Lena draws each of the four launches the first time you stand on it; her hello is part of the Niederhorn’s board.',
      builds: 'Builds 743, 747, 762',
      title: 'Chalk talk: Lena on the Niederhorn',
      do: 'Read Lena’s board. Then open CHALK TALK at the set-up area.',
      look: 'Do the ramp, the lake, the villages, the field and the wind lie where you see them? Does the close-up of Lehn help you plan the landing?',
      run: () => career('alpsDay', s => read(s, ...ALL_CARDS.filter(k => k !== 'talk_niederhorn')))
    },
    {
      id: 'chalkFlorida',
      group: 'career',
      order: 345,
      mins: 2,
      chose: 'The Florida guru is Bev, made up. There is no set-up area there, so the talk comes once, before your first tow.',
      builds: 'Build 743',
      title: 'Chalk talk: Bev in Florida',
      do: 'Press FLY on the comp’s page. Bev draws the field before the tow.',
      look: 'Field, cloud streets and the Green Swamp where you would expect them? Do you like Bev?',
      run: () => tour('tour', 3, 'sport', 'talk_paradise')
    },
    {
      id: 'hensonsCliff',
      group: 'world',
      order: 84,
      mins: 3,
      phone: true,
      chose:
        'The ridge lift is as strong as before, although the rock now stands where it really does. Trees along the rim and on the talus are made up; the real cliff there is wooded too.',
      builds: 'Build 788',
      title: 'Henson’s Gap: the cliff',
      do: 'Launch in FREE FLIGHT and turn right along the ridge, past the clearing with the house. Then come back past the ramp and go the other way.',
      look: 'A wall of sandstone in beds under the trees, over a mile and a half of it, highest right under the ramp, and woods up to it from above and below. Do you see at a glance what it is? Does the phone stay smooth close to it?',
      run: () => {
        worldKey = SW.menuWorld = 'hensons';
        ramp();
      }
    },
    {
      id: 'hensonsSite',
      group: 'career',
      order: 182,
      mins: 4,
      phone: true,
      chose:
        'The ramp is 18 m long (the real one about 16). You can walk to Burnside, but there is no launching from it or from the paraglider slope.',
      builds: 'Builds 719, 753',
      title: 'Henson’s Gap: the ramp and the set-up area',
      do: 'You wake up in your van. Go out of the door and walk under the trees to the clubhouse and the storage boxes. Then walk the trail through the woods to Burnside. Take a glider out of a box, then TO THE RAMP.',
      look: 'Tall trees over the grass, with room to walk between them. The ramp is a grey wooden fan with a round front. The trail leads off to the right to Burnside, a bare clearing with two gliders tied down. The paraglider slope is to the left. Nothing is for sale. Does the phone stay smooth here?',
      run: () =>
        career(
          'free',
          s => {
            read(s, ...ALL_CARDS);
            Object.assign(s, { hensons: 1, site: 'hensons', siteDay: s.day, money: 120 });
          },
          () => {}
        )
    },
    {
      id: 'hensonsTasks',
      group: 'career',
      order: 185,
      mins: 5,
      chose: 'The new tasks pay $35, and $50 a course; where the big power line runs.',
      builds: 'Builds 703, 719, 762',
      title: 'Henson’s Gap: Greg’s briefing, tasks and landing field',
      do: 'Read Greg’s pages, look at TASKS in the van (TO THE VAN), take off the ramp, fly out to the field and land on either strip.',
      look: 'Greg covers wind, lift, the field and the power lines. Tasks are Henson’s own. Money, energy and new places work as at Lookout. Streamers turn with the wind; a pole, wire or fence says so.',
      run: () =>
        career(
          'free',
          s => {
            read(s, ...ALL_CARDS.filter(k => k !== 'talk_hensons'));
            for (const k of ['thermal', 'ridge', 'thousand', 'base']) s.done[k] = 1;
            Object.assign(s, { hensons: 1, site: 'hensons', siteDay: s.day, money: 120 });
          },
          () => {}
        )
    },
    {
      id: 'hensonsJoin',
      group: 'career',
      order: 180,
      mins: 1,
      chose: "$100 once, you keep flying Henson's until you pick Lookout, and events stay at Lookout.",
      builds: 'Build 703',
      title: 'Henson’s Gap: joining after 20 flights',
      do: 'With 20 flights and $150, press JOIN, then FLY HERE at Henson’s Gap.',
      look: '$100 comes off once, and you stand behind the Henson’s ramp with your glider.',
      run: () =>
        career('free', s => {
          read(s, ...ALL_CARDS.filter(k => k !== 'hensons'));
          s.money = 150;
        })
    },
    {
      id: 'levelling',
      group: 'must',
      order: 120,
      mins: 2,
      phone: true,
      chose:
        'Up to about three quarters of the way out the bar only slows you. The stall needs nearly all of it, held for 2 to 5 s depending on the glider. Flares, launches, wingovers and loops keep the old bar.',
      builds: 'Builds 701, 785',
      title: 'Push out to level the wings',
      do: 'You start in a steep turn on the Litespeed. Push out a little and hold it, then let go. Then push all the way out and hold.',
      look: 'A little push levels the wings and slows you, with no dive, also when you let go. Only all the way out, held for some seconds, drops the nose.',
      saved: { glider: 'rx' },
      run: () =>
        air('l2000', () => {
          S.q.multiply(new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), -50 * DEG));
          snapCamera();
        })
    },
    {
      id: 'snap-push',
      group: 'flying',
      order: 5,
      mins: 2,
      phone: true,
      chose:
        'Only a push that is fast and goes all the way counts: a finger flick of about 70 px, a quick tip of the phone, a stick thrown out, two taps on the key with the second held. It stops just above the stall and stalls if you hold it for about 2 s. Not off the ramp, on final, in a steep bank or above 1x. The dive after it is still 30 degrees at most.',
      builds: 'Build 797',
      title: 'Snap push-out',
      do: 'You start high up. Flick the bar all the way out, wait a second, then pull all the way in. Then push out slowly, to compare.',
      look: 'Does the nose jump up, and do you hang near the stall at once? Does it snap down and get fast when you pull in? The slow push feels as before.',
      run: () => air('l2000')
    },
    {
      id: 'career-link',
      group: 'career',
      order: 260,
      mins: 4,
      phone: true,
      chose:
        'Linking keeps the career with more mountain flights, whichever device it is on. After that the newest save wins, and the last three replaced careers are kept.',
      builds: 'Builds 700, 773',
      title: 'One career on phone and computer',
      do: 'Open this test on both. Computer: SHOW A CODE. Phone: TYPE A CODE, then LINK. BACK, and press CAREER on either.',
      look: 'Both show the phone’s career (day 15), the further one. The computer’s (day 9) is under KEPT CAREERS and can be put back. These are test careers: yours are not touched.',
      run: () => {
        SW.career.dev.jump(SW.careerLink.kind() === 'phone' ? 'free' : 'ten');
        SW.careerUi.draw();
        later(SW.careerLinkUi.show);
      }
    },
    {
      id: 'used-posters',
      group: 'career',
      order: 195,
      mins: 2,
      phone: true,
      chose: 'A bought glider’s poster stays, stamped BOUGHT, for 3 game days, also when the rest of the wall turns over sooner.',
      builds: 'Builds 702, 765',
      title: 'Used gliders on the office wall',
      do: 'You have $9,000. Click a poster (or LOOK) to take it off the wall, read its back, then BUY or PIN IT BACK.',
      look: 'Buy one: does its poster stay in its place and say BOUGHT? Three game days later there should be a new one there.',
      run: () => atSales(-47.9, sales => sales.wall.z + 4.5)
    },
    {
      id: 'porch-gear',
      group: 'career',
      order: 200,
      mins: 2,
      phone: true,
      chose: 'Gear is sold under the porch only, no longer in SHOP.',
      builds: 'Build 702',
      title: 'Gear for sale under the office porch',
      do: 'You have $9,000. Click a thing on the porch table or rack, read the price and stats, then BUY. SHOP no longer sells these.',
      look: 'Can you tell what each thing is? Is anything missing or hard to click?',
      run: () => atSales(-39.4, sales => sales.porch.rim + 15)
    },
    {
      id: 'payment-plans',
      group: 'career',
      order: 210,
      mins: 3,
      phone: true,
      chose: 'A week up to $500 and four weeks above, one plan at a time, a late payment comes out of your next money.',
      builds: 'Build 707',
      title: 'Payment plans in the shop',
      do: 'You have $1,200 and may buy a Sport 3. In SHOP, press $1000 NOW on it: half now. Then work or fly and let days pass.',
      look: 'Is the daily amount clear before you buy, and what you still owe after? The same button is on the posters and the porch gear.',
      run: () => shop(s => Object.assign(s, { money: 1200, flights: 30, air: 4 * 3600 }))
    },
    {
      id: 'discovery-first',
      group: 'career',
      order: 165,
      mins: 2,
      chose: '29 places worth 1 to 3 points. Points buy nothing yet.',
      builds: 'Build 699',
      title: 'Discovery: your first new place',
      do: 'A career flight, in the air just short of the red-roof house. Fly straight over it, then on over the landing field.',
      look: 'NEW PLACE and +1 as you pass over it. Land: the results name the places, and LOG lists them.',
      run: () => careerOver('lk_red', 220, 90)
    },
    {
      id: 'discovery-photo',
      group: 'career',
      order: 170,
      mins: 2,
      phone: true,
      chose: '$5 a photo, once a place, also for a place you have not flown over.',
      builds: 'Build 699',
      title: 'Discovery: a photo that pays',
      do: 'A career flight, the red-roof house ahead and below. With it in the picture, tap the photo button (top of the screen, or K).',
      look: 'PHOTO OF THE RED-ROOF HOUSE: $5, once. The picture is in MY CLIPS on the main menu.',
      run: () => careerOver('lk_red', 250, 110)
    },
    {
      id: 'jordan-lesson',
      group: 'must',
      order: 100,
      mins: 3,
      phone: true,
      builds: 'Builds 698, 790, 801',
      title: 'Jordan and your first aerotow',
      do: 'Press AEROTOW (L, or RB), pick $10, read Jordan, then TO THE CART. Fly the tow and tap the picture a few times: nothing lets go. When the tug rocks its wings, stay on and count: after 10 s it drops you. Land and read what Jordan says.',
      look: 'Is the RELEASE button easy to find and out of the way? Can you tell when to release? Is the lesson clear about both?',
      chose:
        'The button sits bottom middle and turns red at your height. The tug rocks its wings and waves, and the speed drops to 1\u00d7. The old start 2,000 ft over launch uses the same button.',
      run: () => towStart(false, () => SW.careerUi.page('tow'))
    },
    {
      id: 'tow-1000',
      group: 'career',
      order: 70,
      mins: 3,
      builds: 'Builds 698, 801',
      title: 'Career tow: $10 to 1,000 ft',
      do: 'You start on the cart. Tap, wings level, then stay behind the tug. Press RELEASE when it rocks its wings.',
      look: 'The signal comes at 1,000 ft over launch. Enough to get to lift? Is $10 right?',
      run: () => towStart(true, () => setupArea.tow(0))
    },
    {
      id: 'tow-3500',
      group: 'career',
      order: 80,
      mins: 5,
      builds: 'Builds 698, 801',
      title: 'Career tow: $20 to 3,500 ft',
      do: 'You start on the cart. About four minutes on the rope. RELEASE lets go sooner.',
      look: 'The signal comes at 3,500 ft over the field. Too long on the rope? Worth $20?',
      run: () => towStart(true, () => setupArea.tow(1))
    },
    {
      id: 'race-course',
      group: 'world',
      order: 50,
      mins: 5,
      chose: 'Calm air, game speed 150%, no autopilot, and medals at 20,000, 45,000 and 70,000 points.',
      builds: 'Build 696',
      title: 'Cloudland run: the race down the mountain',
      do: 'Launch, turn left along the cliff and follow the gates down. The yellow one is next. R (or RESTART in the pause menu) starts again.',
      look: 'Can you follow the course? Are the gates too tight or too easy? Does it feel fast? Fly it twice: your best run comes along as a ghost.',
      saved: { world: 'lookout', glider: 'sport' },
      run: () => flight('race')
    },
    {
      id: 'controls-card',
      group: 'must',
      order: 20,
      mins: 2,
      phone: true,
      builds: 'Builds 732, 786',
      title: 'Training hills: your controls, at the start',
      do: 'GO opens lesson 1. Read the card, press GOT IT, then launch. Change STEERING in the pause menu and resume while still standing, or press CONTROLS there.',
      look: 'Does the card sit in the middle of the screen, no longer stretched with its words at the top? Does it match how you steer? Nothing to scroll?',
      saved: { world: 'hills', ctrlSeen: '', lessons: 0, lessonList: 5 },
      run: () => SW.lessons.start(0)
    },
    {
      id: 'dream-fly',
      group: 'must',
      order: 40,
      mins: 2,
      phone: true,
      chose: 'It is 7:24 AM as you wake, with the first sun in the van. Without a van on the map Dusty still pops up in the air.',
      builds: 'Builds 695, 728, 761, 786, 803',
      title: 'The great flying day: you wake up in your van',
      do: 'GO jumps to just before the stunt pilot hands over. Fly a bit, then press SKIP and wake up.',
      look: 'Your eyes open in your van, and Dusty leans his head in at the door. Can you see his face, upright and sideways? Are the choices TO THE HILLS, I’M AN H2 and I’M SOARING RATED?',
      run: () => greatDayAt(() => SW.greatDay.FLY - 1)
    },
    {
      id: 'five-lessons',
      group: 'career',
      order: 40,
      mins: 5,
      builds: 'Build 694',
      title: 'Training hills: five lessons',
      do: 'Career on the hills, the first flight behind you. Fly the big hill: straight, 90 left, 90 right, S turn.',
      look: 'Five lessons in all, no 45s or speed run, and each one passes when it should.',
      run: () => career('h1', s => read(s, 'welcome'))
    },
    {
      id: 'sponsor',
      quick: true,
      group: 'career',
      order: 230,
      mins: 7,
      chose:
        'A decent flight is 5 minutes, your own flying, on your feet. The sponsor pays only for flights on its wings and stays for good.',
      builds: 'Builds 693, 760',
      title: 'Sign with a sponsor',
      do: 'Career, flight 21 on a Falcon. Outside the van, hold SPEED UP THE DAY if you want a later hour. Fly at least 5 minutes (the thermal ride helps) and land on your feet.',
      look: 'Wills Wing signs you and pays for that flight. The LOGBOOK shows your sponsor. Does the pay feel right?',
      run: () =>
        career('free', s => {
          read(s, ...ALL_CARDS);
          s.kit.nav = 1;
        })
    },
    {
      id: 'side-jobs',
      group: 'career',
      order: 130,
      mins: 3,
      chose: 'What the side jobs are and pay.',
      builds: 'Build 693',
      title: 'Side jobs and pay for days flown',
      do: 'The TASKS page opens at flight 11. Do a side job or two. Then let a day pass without flying.',
      look: 'Jobs are listed beside your task and pay once. The daily $40 comes only for a day you flew.',
      run: () =>
        career(
          'ten',
          s => read(s, ...ALL_CARDS),
          () => SW.careerUi.page('tasks')
        )
    },
    {
      id: 'solo-ask',
      group: 'career',
      order: 100,
      mins: 2,
      builds: 'Build 693',
      title: 'Fly the whole flight yourself',
      do: 'Career, flight 6. Close the weather report. Dusty asks who flies you to the field: try I’LL FLY IT.',
      look: 'You have the bar from launch to landing, and you can give it back.',
      run: () => career('six', s => read(s, ...ALL_CARDS.filter(k => k !== 'solo')))
    },
    {
      id: 'shop-25',
      group: 'career',
      order: 240,
      mins: 2,
      chose: 'Litespeed and T3 open only after 75 flights and 15 hours.',
      builds: 'Builds 692, 693',
      title: 'Shop at flight 25: what opens',
      do: 'The shop opens at flight 25 with $9,000. Look at the Sport 3, Gecko, Litespeed and T3.',
      look: 'Sport 3 and Gecko are for sale. Litespeed and T3 wait for 75 flights and 15 hours, and the shop says so.',
      run: () => shop(null, 'sport')
    },
    {
      id: 'damaged',
      group: 'career',
      order: 250,
      mins: 2,
      chose: 'A tear takes 25% or 40% off the price.',
      builds: 'Builds 692, 693',
      title: 'Selling a damaged glider',
      do: 'You own a used Sport 3 with a bent frame and a torn sail. Look at what it sells for and what mending costs.',
      look: 'It sells for much less than a sound one, and selling and buying again is no cheaper than mending.',
      run: () =>
        shop(s => {
          s.wings.usedSport = wing({ h: 60, broken: 2, torn: 1 });
          s.fly = 'usedSport';
        }, 'sport')
    },
    {
      id: 'tow-save',
      order: 10,
      mins: 4,
      builds: 'Builds 755, 764',
      title: 'Aerotow: drift off and come back',
      do: 'Tap when ready, wings level, bar alone on the roll. In the air let it drift to a side until the warning, then lean fully to the other side. Then do it from farther out. At the end do nothing at all.',
      look: 'Does a prompt lean back always save it? Does the warning come at the right moment? Doing nothing should still lock you out. Too easy now? The tow line runs over the base tube, in both cameras, also pushed out.',
      chose: 'The tug pilot waits until you are 30 m off to a side, 26 before, and the warning comes at about 6 m, 14 before.',
      saved: { glider: 'falcon', launchKind: 'field' },
      run: () => ramp()
    },
    {
      id: 'dusty-in-flight',
      group: 'must',
      order: 30,
      mins: 6,
      phone: true,
      chose:
        'Dusty takes the bar 5 s after take-off and gives it back on final at about 65 ft. From flight 2 he takes you to the red house. The box pattern is first named on flight 3.',
      builds: 'Builds 733, 736, 761, 790',
      title: 'First mountain flights: you launch and land, then the approach is yours',
      do: 'Fly the launch yourself. Dusty flies the rest; you land. While Dusty flies, drag one finger to look around. LAUNCH AGAIN goes on to flight 2: the approach from the red house is yours, along the arrows.',
      look: '2\u00d7 to the end of the downwind leg, then normal speed? Small cards that never stop the flight and never cover what you need? Are DOWNWIND, BASE and FINAL easy to find and follow?',
      run() {
        SW.career.dev.jump('h2');
        SW.career.readCard('h2');
        SW.careerUi.fly();
      }
    },
    {
      id: 'rating-skip',
      group: 'career',
      order: 10,
      mins: 2,
      chose: 'A pilot with a rating flies the whole flight. TASKS still has FLY ME OVER for one who wants Dusty to do it.',
      builds: 'Builds 689, 690, 786, 803',
      title: 'I’m an H2: skip to the mountain',
      do: 'GO jumps to Dusty’s question at the end of the night. Press I’M AN H2, then fly from the mountain.',
      look: 'Dusty explains the day and the van, one card at each thing with a red dot, with your launch hours at the radio. You wake on day 4 with the Falcon. Nobody asks whether you want the bar: you fly the whole flight yourself.',
      run: () => greatDayAt(() => SW.greatDay.WORDS.card)
    },
    {
      id: 'h3-skip',
      group: 'career',
      order: 11,
      mins: 3,
      chose:
        'The tips stay for five flights, then they are gone. Joe comes after two flights, Jordan waits at AEROTOW. The log starts at 25 flights and 3 hours. Medium condition is 40 hours on the sail, half its efficiency. No warm clothes and no thermal assistant.',
      builds: 'Builds 769, 772, 803',
      title: 'I’m soaring rated: Dusty explains the day and the van',
      do: 'GO jumps to Dusty’s question at the end of the night. Press I’M SOARING RATED. Read the one card as you wake, then tap what has a red dot: WEATHER, TASKS, SLEEP. Go out of the door, set up and go to the ramp.',
      look: 'Do you know now how a day works? One short card at a time, and each only once? Is his chalk board at the door welcome, or too much? On the ramp your controls show once.',
      saved: { ctrlSeen: '' },
      run: () => greatDayAt(() => SW.greatDay.WORDS.card)
    },
    {
      id: 'wind-day',
      group: 'world',
      order: 60,
      mins: 3,
      builds: 'Build 686',
      title: 'A north wind day',
      do: 'Daily flying with the wind from the north. Press AEROTOW FROM THE FIELD.',
      look: 'The set-up area says it is an aerotow day; nobody launches the mountain, and you start into the wind.',
      saved: { dayKind: 'full', dayWeather: 'north' },
      run: () => day(10, beginCountdown)
    },
    {
      id: 'school-falcon',
      group: 'career',
      order: 60,
      mins: 2,
      builds: 'Builds 681, 685',
      title: 'School Falcon: never totaled, free to fix',
      do: 'The shop opens with the school’s Falcon broken. Mend it, then fly and crash it as hard as you like.',
      look: 'Mending costs nothing, and the worst crash only breaks the control frame.',
      run: () =>
        shop(s => {
          s.wings.school = wing({ broken: 2 });
          s.fly = 'school';
        }, 'daily')
    },
    {
      id: 'controller',
      group: 'flying',
      order: 20,
      mins: 3,
      builds: 'Builds 683, 750',
      title: 'Controller roll',
      do: 'With a controller: launch the Falcon. Push the stick over quickly and let go, hold it half over, then all the way. Try it at 10x too, and a wingover: dive, then full stick and push out.',
      look: 'A quick push is only a small roll, and a held stick rolls in slowly and evenly. Gradual enough, or now too slow when you turn onto final?',
      saved: { glider: 'falcon' },
      run: () => ramp()
    },
    {
      id: 'harnesses',
      group: 'flying',
      order: 100,
      mins: 2,
      chose: 'The Tenax 4 costs $300 in career.',
      builds: 'Builds 679, 680',
      title: 'Libero and Tenax 4 harnesses',
      do: 'The workshop opens on GEAR. Try both new harnesses and their colors, on the pilot and in flight.',
      look: 'Libero: black with one side stripe. Tenax 4: a long tail and red top. ($300 in career, 2 efficiency.)',
      run: () => SW.workshop.open('gear')
    },
    {
      id: 'makers',
      group: 'flying',
      order: 90,
      mins: 1,
      phone: true,
      builds: 'Build 678',
      title: 'Workshop sorted by maker',
      do: 'The workshop opens. Switch between Wills Wing and Moyes over the glider cards.',
      look: 'Each maker shows only its own gliders, and all of them are there.',
      run: () => SW.workshop.open('main')
    },
    {
      id: 'gecko-wingovers',
      group: 'flying',
      order: 60,
      mins: 3,
      builds: 'Build 677',
      title: 'Gecko wingovers cost height',
      do: 'You are high on the Gecko. Fly linked wingovers and watch your height.',
      look: 'It loses height as the Sport 3 does, no longer almost nothing.',
      saved: { glider: 'gecko' },
      run: () => air('l2000')
    },
    {
      id: 't3',
      group: 'flying',
      order: 70,
      mins: 4,
      builds: 'Build 676',
      title: 'New glider: Wills Wing T3 144',
      do: 'Fly it, compare with the Litespeed, and look at the sail from above and below.',
      look: 'Climbs and turns a touch better than the Litespeed, glides a touch worse fast. Loops and rolls.',
      saved: { glider: 't3' },
      run: () => air('l2000')
    },
    {
      id: 'malibu',
      group: 'flying',
      order: 80,
      mins: 3,
      builds: 'Build 675',
      title: 'New glider: Moyes Malibu 2',
      do: 'Fly it, and look at it from above and below.',
      look: 'Flies like the Falcon. Scarlet rim, Technora, neon red round the front tube, the name on the left wing.',
      saved: { glider: 'malibu' },
      run: () => air('l2000')
    },
    {
      id: 'waddle',
      group: 'flying',
      order: 110,
      mins: 1,
      phone: true,
      builds: 'Builds 673, 756',
      title: 'Walking: the waddle is gone',
      do: 'Walk around the set-up area.',
      look: 'A light step, hardly any rocking from side to side. As fast as before.',
      saved: { dayKind: 'full' },
      run: () => (noReport(), day(10, beginCountdown))
    },
    {
      id: 'steer-ask',
      group: 'career',
      order: 20,
      mins: 1,
      phone: true,
      chose: 'Asked until one is picked. Players with a career or a score, and computers with a touch screen, are not asked.',
      builds: 'Build 668',
      title: 'First start on a phone: tilt or touch?',
      do: 'The question that a new player gets. Pick one, then open the main menu’s STEERING switch.',
      look: 'Both buttons are easy to read and tap, upright and sideways, and the switch shows what you picked.',
      run: () => steering.ask()
    },
    {
      id: 'tilt-lessons',
      group: 'career',
      order: 30,
      mins: 3,
      phone: true,
      builds: 'Build 667',
      title: 'Lessons on tilt',
      do: 'On the phone. Hold it still until the words change, then fly lesson 3: 90 left.',
      look: 'The glider turns when you lean the phone, and keeps its speed. Go on to the next lessons if you like.',
      saved: { world: 'hills', steer: 'tilt', lessons: 5, lessonList: 5 },
      run: () => SW.lessons.start(2)
    },
    {
      id: 'monkey-stalls',
      group: 'flying',
      order: 40,
      mins: 3,
      phone: true,
      chose: 'In a turn held for about a second the foot on the high side comes off the bar and swings out.',
      builds: 'Builds 664, 756',
      title: 'Monkey bar: how the pilot moves',
      do: 'High wind, 2,000 ft. Press MONKEY BAR (M, or tap Y). Pull in, push out, then roll and hold it, to both sides.',
      look: 'The body leads, the arms and legs bend and stretch with it, and the free foot swings out in a held turn. It flies as before.',
      saved: { windLevel: 3 },
      run: () => air('l2000')
    },
    {
      id: 'chute-20x',
      group: 'flying',
      order: 50,
      mins: 2,
      phone: true,
      builds: 'Build 664',
      title: 'Time under the chute: 20x',
      do: 'Your glider breaks after 2 seconds, high over the landing field. Tap (or Space) to throw the parachute.',
      look: 'Time speeds up to 20x and is normal again by 200 ft. The speed buttons still work.',
      run: () => air('lz', breakIt)
    },
    {
      id: 'loops-top-speed',
      group: 'flying',
      order: 30,
      mins: 3,
      phone: true,
      builds: 'Build 664',
      title: 'Loops at top speed',
      do: 'Pull all the way in until you are at about 60 mph, then push out and hold it. Try it from a slower dive (47 mph) too.',
      look: 'At top speed a loop is easiest: less push is enough, some roll doesn’t matter, and you can level out first.',
      saved: { glider: 'rx' },
      run: () => air('l2000')
    },
    {
      id: 'tasks-what-button',
      group: 'career',
      order: 140,
      mins: 1,
      phone: true,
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
      id: 'name-first',
      group: 'career',
      order: 5,
      mins: 1,
      phone: true,
      chose: 'A name is required, with SUGGEST ONE; DEV flights are hidden on the private page unless asked for, and rows are kept a year.',
      builds: 'Build 722',
      title: 'Your name at the first start',
      do: 'Type a name or tap SUGGEST ONE, then THAT\u2019S ME.',
      look: 'A brand new player is asked this before anything else, on every kind of device.',
      saved: { callsign: '' },
      run: () => SW.careerUi.page('name', SW.careerUi.close, true)
    },
    {
      id: 'whats-new',
      group: 'must',
      order: 5,
      mins: 1,
      phone: true,
      chose:
        'The six highlights and their words; it shows once, only to somebody who has played before, and WHAT’S NEW on the menu opens it again.',
      builds: 'Build 771',
      title: 'The WHAT’S NEW card',
      do: 'Read the card, tap LET’S FLY, then tap What’s new at the top of the menu.',
      look: 'Six short highlights on one page, nothing to scroll, on the phone and the computer. This is what returning players get with the release.',
      run: () => SW.whatsNew.show()
    },
    {
      id: 'modes-recorded',
      group: 'world',
      order: 80,
      mins: 5,
      builds: 'Build 727',
      title: 'Golden Hour and Scenic Route are recorded',
      do: 'Press STOP to leave the run. On the menu, fly one GOLDEN HOUR run (its tab) and one leg of SCENIC ROUTE (the DEV screen). Then open the players page and press "Show them too".',
      look: 'Both show under your name with the course, the time in the air and how it ended. Flights started from this test list are not sent.',
      run: () => {}
    },
    {
      id: 'old-maps',
      group: 'world',
      order: 85,
      mins: 2,
      phone: true,
      builds: 'Build 777',
      title: 'One map after another',
      do: "Lookout, Henson's Gap and Lookout again load by themselves, which takes a little. Then you are in the air.",
      look: 'Ground, cliff, trees, houses and clouds look as always, and on a phone the page does not reload by itself. Each map now leaves the memory when the next one loads.',
      run: () => {
        const next = (site, then) => {
          worldKey = SW.menuWorld = site;
          world(then);
        };
        next('lookout', () => next('hensons', () => next('lookout', () => air('l2000'))));
      }
    },
    {
      id: 'hud-writes',
      group: 'flying',
      order: 210,
      mins: 1,
      phone: true,
      builds: 'Build 778',
      title: 'The boxes and the VG rope look the same',
      do: 'Turn, climb and sink a little, pull the VG, and look at the boxes and at the rope that trails from the bar.',
      look: 'Speed, height, score, vario and wind follow as always, and the rope swings as before. They now take less work in every frame.',
      run: () => air('l2000')
    },
    {
      id: 'fast-map',
      group: 'world',
      order: 86,
      mins: 2,
      phone: true,
      builds: 'Build 781',
      title: 'The mountain is ready sooner',
      do: 'Count the seconds from GO until you stand on the ramp at Lookout. Then look all the way round at once, and launch.',
      look: 'About half the wait of before. No gaps or black ground wherever you look, and after a few seconds the woods, cliffs and hills are as always.',
      chose:
        'What you see from launch is built first. The rest fills in during the first seconds of the flight; if you turn round before that, the picture may stop for a moment.',
      saved: { world: 'lookout' },
      run: () => flight('free')
    },
    {
      id: 'summit-drop',
      group: 'world',
      order: 88,
      mins: 4,
      phone: true,
      builds: 'Build 782',
      title: 'Released over the highest mountain of the Alps',
      do: 'Nothing to set: you start 800 ft over the Finsteraarhorn. Fly. Later, the same from DEV > ALPS SUMMIT, then FLY on free flight.',
      look: 'No tow up: you are at the release, the tug turns away to the left, and the mountain is under you. Is this the mountain you meant?',
      chose:
        'The Finsteraarhorn (4,274 m) is the highest on our map, higher than the Jungfrau (4,158 m). You head for the Jungfraujoch. While the switch is on, every free flight and freestyle starts there; no scoreboard.',
      saved: { summitDrop: '1', mode: 'free', world: 'murren' },
      run: () => ramp()
    },
    {
      id: 'phone-resolution',
      mins: 4,
      phone: true,
      builds: 'Build 799',
      title: 'Sharp picture on the phone',
      do: 'On the phone: fly for about three minutes at 1x. Then pause and open GRAPHICS.',
      look: 'The picture is sharp from the start and flying feels smooth. RESOLUTION says Auto, 100%. If it says less, the flight ran under 40 pictures a second. Does the phone get hot?',
      chose:
        'Phones with 4 GB of memory or less start at 50%. What ran well is kept for a week, then the game tries 100% again. It goes down without a message.',
      saved: { world: 'lookout' },
      run: () => {
        SW.gfxOptions.set('resolution', 'auto');
        flight('free');
      }
    },
    {
      id: 'vario-hitch',
      group: 'flying',
      order: 211,
      mins: 2,
      phone: true,
      builds: 'Build 783',
      title: 'No hitch every second',
      do: 'Switch the FPS meter on (DEV). Stand on the ramp at Lookout for 15 seconds, then take a screenshot.',
      look: 'The meter sits above TAP TO RUN. 1% LOW is well over the 27 of before. In the helmet cam the instrument on the bar still follows, and is sharp when you look at it.',
      chose: 'From the chase cam the instrument keeps its last picture: it is too small there to read.',
      saved: { world: 'lookout' },
      run: () => flight('free')
    },
    {
      id: 'ramp-stripes',
      group: 'world',
      order: 89,
      mins: 1,
      phone: true,
      builds: 'Build 784',
      title: 'No stripes on the ramp',
      do: 'Look at the concrete behind your pilot, on the ramp at Lookout.',
      look: 'Plain, even concrete, with the soft shadow of your glider on it. No faint gray stripes across it.',
      saved: { world: 'lookout' },
      run: () => flight('free')
    },
    {
      id: 'joined-files',
      group: 'world',
      order: 87,
      mins: 1,
      phone: true,
      builds: 'Build 780',
      title: 'The page opens faster',
      do: 'Reload the page, on the phone too, and watch how soon the menu is there. Then fly anything.',
      look: 'The menu comes sooner than before, and everything works as always. The game now arrives in about 25 files instead of 250.',
      run: () => {}
    },
    {
      id: 'no-room',
      group: 'world',
      order: 90,
      mins: 1,
      phone: true,
      chose:
        'When the browser is full, drawings of your best flights (the track on the analysis page) go first, the biggest first; careers, bests and settings never do.',
      builds: 'Build 776',
      title: 'The card for a browser without room',
      do: 'Read the card at the bottom of the screen and tap OK.',
      look: 'It says plainly that saving stopped and what to do. Players see it only when the browser has no room left even without those drawings.',
      run: () => SW.saveRoom.make('test', '', { name: 'QuotaExceededError' })
    }
  ];
  if (window.TEST_DRIVE) TEST_DRIVE.prepare(window.TEST_CHANGES);
})();
