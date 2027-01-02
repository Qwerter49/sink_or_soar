/* What the DEV test menu shows (testdrive/testdrive.js): one entry per change on dev that a player can see and that is not confirmed yet.
   Confirmed entries are taken out.
   An entry: id (its marks are kept under it), builds, title, do and look (a line or two each), saved (game settings for it, without
   'groundhorny.'), run (sets the situation up, once GO is pressed; the page is freshly loaded then).
   Where it comes in the run, all optional (the order in this file does not matter):
     group   'must' (what has to pass before a release), 'career', 'world' (maps, modes, graphics) or 'flying' (flying, gliders, gear).
             Without one it shows under JUST LANDED, right after those.
     order   a number, low first within its group. Leave gaps (10, 20, ...). Without one it goes to the end of the group.
     mins    how long trying it takes (2 if left out), for the times on the first page.
     max     true: only for a step that judges the Max graphics: it loads on Max and goes to the group for those, at the end. Others load in High.
     gfx     another level for a step that needs one ('low', 'ultra'). phone: true: worth trying on the phone too.
     quick   true: a long career step, whose flight FLY IT FOR ME skips (TEST_QUICK_FLY below).
     chose   what Claude decided without asking Jay, in a sentence, so that Jay can say no.
     builds  the builds that made or changed it, 'Builds 719, 753'. After a fix, add its build: the step is then to do again for whoever marked it.
   To add one: add it here. Nothing else needs to change.
   Uses: testdrive/testdrive.js; of the game, when an entry runs: ui/menus.js (ensureWorld), dev/dev-tools.js (startAirborne, skipToFinal, towRelease, freshRun, placeFlying), ui/scoreboard-ui.js
     (beginCountdown), modes/career.js (SW.career, its DEV jumps), modes/career-weather.js, ui/career-ui.js, ui/setup-walk.js, ui/setup-stages.js, modes/full-day.js, scenes/great-day.js, scenes/show-flights.js, workshop/door.js, app/shared.js (store),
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
  // On the ramp, or at the set-up area on a whole day
  const ramp = () => world(beginCountdown);
  // No morning weather report over what is to be seen (this page load only)
  const noReport = () => (SW.weatherReport.due = () => {});
  // Career mode at one of its DEV jumps (modes/career.js STAGES). patch(save): changes to it. then: once you stand at the set-up area; inVan: or wake up
  // in the van
  const ALL_CARDS =
    'welcome h1 h2 mountain daily spot ten thermals aero monkey vario free sport3 weekend xc comps promoted solo tow hensons van talk_hensons talk_niederhorn talk_murren talk_mannlichen talk_schilthorn talk_paradise alps alpsNieder alpsWall alpsRidge alpsSummit alpsCup rio talk_rio rioRun rioDone moab talk_moab moabDone valle talk_penon valleRace dolomites talk_rodella doloEast talk_cortina doloDone'.split(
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
  // Caught above the ridge without a parachute, on a Falcon with a broken tube, and with so much money
  function grounded(s, money) {
    read(s, ...ALL_CARDS);
    Object.assign(s, { money, grounded: true, plan: null, kit: {}, fly: 'usedFalcon', boxes: ['usedFalcon'] });
    s.wings = { school: { h: 0, broken: 0 }, usedFalcon: { h: 30, broken: 1 } };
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
      id: 'realSpot',
      mins: 2,
      phone: true,
      builds: 'Build 879',
      chose:
        'The target stands where its rings show on air photos of 2023 and 2025, about 8 m east of where your recorded flight stopped. That is about 40 m from the old place, and right to some 5 m. The windsock did not move.',
      title: 'Lookout: the real landing spot',
      do: 'GO puts you on final at Lookout. Land on the target. Then look around at the clubhouse, the pool and the hangars.',
      look: 'Is the target where it is in real life?',
      saved: { world: 'lookout', mode: 'free' },
      run: () => world(() => skipToFinal())
    },
    {
      id: 'igcReplay',
      mins: 5,
      phone: true,
      builds: 'Builds 878 and @@@',
      chose:
        'It plays at real speed unless you pick another, on the glider you have picked. A take-off next to a launch is moved onto the ramp. The sky and clouds are the game’s, not that day’s. Nothing is scored or saved. CLOSE in the analysis leaves the flight. PATH and TOP VIEW are only there for real flights, not when you fly yourself.',
      title: 'Watch your own flight',
      do: 'Press CHOOSE A FILE and pick one of your IGC files. It opens in the analysis: slide to a thermal and press LIVE VIEW. Press PATH and look behind you, then TOP VIEW, with the wheel or two fingers for the height. Press ANALYSIS, slide close to the end, and watch the landing in LIVE VIEW.',
      look: 'Does it feel like your flight? Do the turns, the bank and the heights look right? Is the bar at the foot in the way? Is the top view high enough?',
      saved: { world: 'lookout', mode: 'free' },
      run: () => $('btnIgc').click()
    },
    {
      id: 'regions',
      mins: 2,
      phone: true,
      builds: 'Build 874',
      chose:
        'Seven regions: Tennessee & Georgia, Utah, Florida, Swiss Alps, Dolomites, Rio de Janeiro and Valle de Bravo. The speed races stand with the launches of their region. Rio and Florida have one launch each, so they go straight on to the kind of flight.',
      title: 'Custom flight by region',
      do: 'GO opens the regions. Open the Swiss Alps, press BACK, open Utah and pick a launch. Then press BACK twice and pick Rio. On a phone, hold it upright and sideways.',
      look: 'Do you find a place faster than before? Are these the right regions and names? Does everything fit on one page?',
      saved: { world: 'lookout', mode: 'free' },
      run: () => $('btnSim').click()
    },
    {
      id: 'grounded-buy',
      group: 'career',
      order: 8,
      mins: 2,
      phone: true,
      builds: 'Build 872',
      chose:
        'The list covers all that stops you at once: repairs, the parachute and, from noon to 5 PM, your own midday gear. Repairs also show when another of your gliders could fly for free.',
      title: 'Grounded: buy all you need with one press',
      do: 'You are grounded and your Falcon has a broken tube. Press the ramp, read the card, press BUY IT ALL, then TO THE RAMP.',
      look: 'Is it clear why you can’t fly and what each thing is for? Does one press settle all of it?',
      run: () =>
        career(
          'free',
          s => grounded(s, 600),
          () => SW.day.start(10)
        )
    },
    {
      id: 'grounded-short',
      group: 'career',
      order: 9,
      mins: 2,
      phone: true,
      builds: 'Build 872',
      chose:
        'Without the money for all of it you can pay half of the gear now and the rest by the day, as in the shop; repairs are always paid in full. With less than that the card says how many hours of work you are short, and opens WORK.',
      title: 'Grounded, and short of money',
      do: 'You need $200 of repairs and gear and have $140. Press the ramp and read the card. Press GET IT ALL, or BACK.',
      look: 'Is it clear what you pay now and later? Would you rather work for it first?',
      run: () =>
        career(
          'free',
          s => grounded(s, 140),
          () => SW.day.start(10)
        )
    },
    {
      id: 'firstHills',
      group: 'career',
      order: 2,
      mins: 3,
      phone: true,
      builds: 'Build 845',
      chose:
        'Energy, points and sponsor pay are behind DETAILS on the results. What Dusty says in the air comes on your first try of a lesson only.',
      title: 'First flights: one short card, the rest in the air',
      do: 'Read the welcome card, fly the first lesson and land. Tap DETAILS on the results.',
      look: 'Is one card enough before the flight? Do Dusty’s tips come when you need them, and are the results short enough?',
      run: () => career('start')
    },
    {
      id: 'firstProneAlpha',
      group: 'career',
      order: 4,
      mins: 4,
      phone: true,
      builds: 'Build 845',
      chose: 'You get the Alpha at 340 ft instead of 400. The Falcon stays at 400 ft, to have height for the box pattern.',
      title: 'First flights: the prone Alpha to the field',
      do: 'Launch and go prone. Dusty flies to the red house; then the bar is yours. Fly the approach and land.',
      look: 'Is the height right to land in the field? Does time go to 1× the moment you have the bar? Do you see your time in the air under the score?',
      run: () => career('prone')
    },
    {
      id: 'noTargetYet',
      group: 'career',
      order: 7,
      mins: 4,
      phone: true,
      builds: 'Build 876',
      chose:
        'Three early tasks that asked for a landing near the target now ask for safe landings. The arrows of the approach stay. The results leave out the spot landing.',
      title: 'No target on the first ten flights',
      do: 'Fly your first mountain flight to the landing field and land. Read what Dusty says on the way.',
      look: 'Is the target gone, and is it clear that you only have to get to the LZ and land safely?',
      run: () => career('h2')
    },
    {
      id: 'spotLandings',
      group: 'career',
      order: 8,
      mins: 5,
      phone: true,
      builds: 'Build 876',
      chose: 'Suki’s bet moved from flight 7 to flight 11, as it is about the target. The first spot landing task comes on flight 12.',
      title: 'Flight 10: Dusty on spot landings',
      do: 'Land flight 10 in the field and read what Dusty says after the results. Then launch again and look at the field.',
      look: 'Does he explain spot landings well, and short enough? Is the target there on flight 11?',
      run: () => career('spot', s => read(s, ...ALL_CARDS.filter(k => k !== 'spot')))
    },
    {
      id: 'firstVanMorning',
      group: 'career',
      order: 6,
      mins: 2,
      phone: true,
      builds: 'Build 845',
      chose: 'The eyes open every morning, with one blink, in two and a half seconds. A tap on a glider or gear tag takes you there.',
      title: 'First flights: the debrief, the morning and the gliders',
      do: 'Read what Dusty says after your last school flight and wake up in the van. Then go outside and tap the tags on the gliders and the gear.',
      look: 'Does the change to the van feel natural now? Do the eyes open nicely? Do you find the used gliders and the gear at once?',
      run: () => career('daily', s => (s.night = true))
    },
    {
      id: 'shopGear',
      group: 'career',
      order: 8,
      mins: 3,
      phone: true,
      builds: 'Build 875',
      chose:
        'The pod for sale is blue, the Libero black and orange, the Tenax red and carbon; in the air a harness still wears the colors you pick in the workshop. Price tags are yellow when you can buy, green when it is yours. The yellow tags pulse until you have been there once.',
      title: 'Career: the gear for sale',
      do: 'Follow the yellow tag to the gliders and gear. Look at the three harnesses, then open a few pieces and a poster. Once on Ultra or Max, look at the posters too.',
      look: 'Did you notice at once that things are for sale? Can you tell the pods apart? Is it clear what you can buy? Does what you aim at light up, also with the controller?',
      run: () =>
        career('free', s => {
          s.money = 1000;
          s.kit = {};
          store.set('saleSeen', '');
        })
    },
    {
      id: 'max-150-brake',
      group: 'world',
      order: 90,
      mins: 4,
      max: true,
      builds: 'Builds 854, 859',
      chose:
        'The brake keeps the graphics card under three quarters of its time. The picture can get a little softer for it, and no softer than Auto can get.',
      title: '150% on Max: the brake',
      do: 'SKIP THIS until we know why the screen went out. Later, with your other work saved: pause, GRAPHICS, RESOLUTION 150%, fly for a minute, then open GRAPHICS again.',
      look: 'Does it stay smooth? If the card had too much to do, the page says how many percent are drawn. Can you see the picture change while you fly?',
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
      id: 'max-sharp-launch',
      group: 'world',
      order: 4,
      mins: 8,
      max: true,
      builds: 'Builds 684, 716, 720, 741, 742, 745, 828',
      chose: 'FRAME RATE starts at 60 on Max. What you picked there yourself stays.',
      title: 'Max: switching, sharp ground, far woods, clear air',
      do: 'Opens on Max. On the ramp pause (P or Esc), GRAPHICS, pick Ultra, BACK, then Max again. Launch, fly low along the ridge, then climb past a cloud and look far round. Then start a flight on another map.',
      look: 'The flight stands still for a second or two after picking Max, then goes on. The far ground sharpens in the first second of a flight: is that in your way? Ground and trees stay sharp, no circle of trees loading round you, clean edges on the pod and the clouds, sky blue enough, distance neither hazy nor too clear.',
      run: ramp
    },
    {
      id: 'dolomites-career',
      group: 'career',
      order: 29,
      mins: 8,
      phone: true,
      builds: 'Build 851',
      chose:
        'Greg brings the postcard after 30 flights on anything above the Falcon and the Malibu. The ticket is $300, there and back. Nives, the guide, is made up. I found no hang gliding competition in these mountains, so there is none: the goal is the Fassa tour, the long round of the valley.',
      title: 'Career: the trip to the Dolomites',
      do: 'This starts with the postcard waiting in your van. Open WHERE TO FLY, buy the ticket, watch the flight in, listen to Nives at the board, then go outside. Wait for noon or later, launch, circle in the thermal right in front of you, and land at Campitello.',
      look: 'Is the flight in good to watch? Do you find the thermal Nives talks about? Is the place where you stand with your van right? Are 30 flights and $300 right? Does it need a contest?',
      run: () => career('dolomites')
    },
    {
      id: 'dolomites-career-east',
      group: 'career',
      order: 29,
      mins: 6,
      phone: true,
      builds: 'Build 851',
      chose:
        'The launch over Cortina opens after five tasks there, or at once when you fly across to it. It has two tasks and two courses of its own. You pick the launch each morning.',
      title: 'Career: the launch over Cortina',
      do: 'You are at Duca d’Aosta, over Cortina. Listen to Nives, wait for noon, launch straight out and climb before you go anywhere. Fly to the Cinque Torri if you get high, then land at Campo di Sotto, past the town.',
      look: 'Is it clear that you have to climb first? Is it too easy to end up in the woods? Do the tasks make you want to stay?',
      run: () => career('dolomitesEast')
    },
    {
      id: 'dolomites-evening',
      group: 'career',
      order: 29,
      mins: 5,
      phone: true,
      builds: 'Build 851',
      chose: 'How strong the evening lift is (up to 350 ft a minute) is a guess: pilots describe it, but nobody gives a number.',
      title: 'Dolomites: sunset in career mode',
      do: 'You stand at Col Rodella at 6:40 PM on a warm day. Launch, turn right, and fly along the slope toward the Sassolungo behind the launch.',
      look: 'Do the walls glow in the last sun? Does the smooth air hold you up in front of the Sassolungo? Is the light on the rock right as the sun goes down?',
      run: () =>
        career(
          'dolomitesDay',
          s => Object.assign(s.dolomites, { guided: { rodella: 1 } }),
          () => {
            SW.career.stop = () => ''; // (no wind that keeps you on the ground)
            SW.career.timeShut = () => false;
            SW.day.weather = null; // (a fine, warm day: only those have the evening's lift)
            SW.day.high = 78;
            SW.day.start(18.67);
            setupStages.finish();
            setupArea.toRamp();
          }
        )
    },
    {
      id: 'valle-career',
      group: 'career',
      order: 30,
      mins: 8,
      phone: true,
      builds: 'Build 848',
      chose:
        'Willie brings the postcard after 20 flights on anything above the Falcon and the Malibu. The ticket is $250, there and back. Lupe, who teaches there, is made up. You always start from El Peñón; La Torre stays in free flight.',
      title: 'Career: the trip to Valle de Bravo',
      do: 'This starts with the postcard waiting in your van. Open WHERE TO FLY, buy the ticket, watch the flight in, listen to Lupe at the board, then go outside and launch. Fly to the points the game shows you and land at the Piano.',
      look: 'Does the trip feel like a big deal? Is the flight in good to watch, with the rock, the lake and the launch? Does Lupe’s talk help in the air? Are 20 flights and $250 right?',
      run: () => career('valle')
    },
    {
      id: 'valle-race',
      group: 'career',
      order: 30,
      mins: 20,
      phone: true,
      builds: 'Build 848',
      chose:
        'Three days, each task longer than the last, with tasks of the real race of 2024. Your best flight of the day counts. It costs $100 to enter and pays $1,200, $600 and $300. The ten other pilots are made up. It opens after five tasks there, and comes again a week after it ends.',
      title: 'Career: the El Peñón Classic Race',
      do: 'Listen to Lupe, open EVENTS and enter. Launch between 12 and 4 pm, climb, and fly as far round the task as you can. Land, look at the standings, and sleep for the next day.',
      look: 'Is the first day a fair start? Do the other pilots give you somebody to race? Do the standings make sense after a flight that ended short of goal? Is the prize worth it?',
      run: () => career('valleRace')
    },
    {
      id: 'valle-evening',
      group: 'world',
      order: 4,
      mins: 6,
      phone: true,
      builds: 'Build 843',
      chose:
        'The evening is a pick beside the afternoon, in free flight only. Its strength is a guess from what pilots tell, because no race track was flown that late. It is meant as the gentle hour for beginners.',
      title: 'Valle de Bravo: the evening glass-off',
      do: 'This starts in the evening. Launch from El Peñón and fly slowly along the edge, left and right of the launch, without circling. Then fly to the rock, and land at the Piano when you have seen enough.',
      look: 'Is it easy to stay up, without being dull? Is the air smooth enough? Does the low light look right? Would a beginner enjoy this as a first flight here?',
      saved: { world: 'penon', mode: 'free', windLevel: '1', 'sky.penon': 'evening' },
      run: () => world(beginCountdown)
    },
    {
      id: 'point-park',
      group: 'world',
      order: 3,
      mins: 4,
      phone: true,
      builds: 'Build 850',
      chose:
        'I took the town of Lookout Mountain as the community near the park. Places, sizes, roof colours and trees are real; wall colours, windows and most driveways are made up. The turnpoint is now over the real memorial, 710 ft from before.',
      title: 'Point Park and its town',
      do: 'This starts on a point run, a mile and a half short of the park. Fly along the cliff, round the memorial, look at the east side, and come back over the town.',
      look: 'Do you know the place? Is anything missing or in the wrong spot? Does it run smoothly when the whole town is in view?',
      saved: { world: 'lookout', mode: 'free', windLevel: '2' },
      run: () =>
        world(() => {
          const x = 13300,
            z = E.world.rimZ(x) - 60;
          freshRun();
          placeFlying(new THREE.Vector3(1, 0, 0), x, E.groundAt(x, E.world.rimZ(x) + 40) + 170, z);
        })
    },
    {
      id: 'valle-tasks',
      group: 'world',
      order: 4,
      mins: 15,
      phone: true,
      builds: 'Build 843',
      chose:
        'The thermals stand where the race pilots climbed in 2024, and are gentler than before: about 350 ft a minute, up to 11,800 ft. The wind is from the south-west at the launch and comes off the lake at the lake field, as the landings there showed. No convergence line, because that week had none. The time to beat in a race task is the real winner’s. You fly without other pilots.',
      title: 'Valle de Bravo: a task of the real race',
      do: 'This starts task 6 of the El Peñón Classic 2024, sport class, 30 miles. Climb in front of the launch, go west along the edge and climb again at the cliffs past the rock. For a short one, pick Down to the Piano or To the lake in the task list instead.',
      look: 'Do you find the thermals where you expect them? Is the climb too slow, or right for a real day? Are the turnpoints clear? On the way to the lake: does the wind off the water feel right when you land?',
      saved: { world: 'penon', mode: 'xs4', windLevel: '2' },
      run: () => world(beginCountdown)
    },
    {
      id: 'blown-launches',
      order: 1,
      mins: 5,
      phone: true,
      builds: 'Build 857',
      chose:
        'A blown launch at Lookout can now break the glider and hurt you, in career mode and competitions too, but not on the first flights of a career. A tidy run never trips. Nobody holds your wires yet. All three are easy to change.',
      title: 'Blown launches at Lookout',
      do: 'Launch a few times in this strong wind and get it wrong on purpose: let a wing come up, or let the nose rise. Once do nothing about it, once lean to the high wing and pull in at once, once push out. Afterwards try it in Weak wind too.',
      look: 'Can you fly out of it when you react in time, and only sometimes when you are late? Does a caught wingtip swing you round and back toward the mountain? Is the price fair? The full animation is still to come: this is how the glider moves and what it costs.',
      saved: { world: 'lookout', mode: 'free', windLevel: '3' },
      run: ramp
    },
    {
      id: 'slope-launch',
      order: 2,
      mins: 3,
      phone: true,
      builds: 'Build 857',
      chose:
        'At the Point the wind lifts you off after about two metres, with no dive. If you push the bar out you hop and stand on the grass again, which costs no try outside competitions.',
      title: 'Launching at the Point',
      do: 'Hold the glider for half a minute, then press a little on the bar, run and fly along the hill. Then launch once with the bar let go, and once with it pushed out.',
      look: 'Does holding it feel calm and the launch easy, like the real place, and clearly different from Lookout? Is the hop right?',
      saved: { world: 'pomsouth', mode: 'free', windLevel: '2' },
      run: () => world(beginCountdown)
    },
    {
      id: 'pom-steady-wind',
      group: 'world',
      order: 4,
      mins: 5,
      phone: true,
      builds: 'Build 853',
      chose:
        'The wind is 14 mph on both sides, the middle of what the local club calls ideal for hang gliders. I found no wind record from the launch, so how few gusts it has (an eighth of Lookout’s in the morning, a fifth in the evening) and how strong the lift is are my choice. There is no Full day at the Point yet, so this is its only wind.',
      title: 'Point of the Mountain: the steady wind',
      do: 'Stand on the South Side for half a minute and feel how little the wing moves. Run whenever you like, fly back and forth along the edge, then land on the field below. Afterwards look at the menu: the site has one wind, and Lookout still has its choice.',
      look: 'Is holding the glider here clearly calmer than at Lookout? Is the launch easy enough? Is the lift smooth and even, and about as high as you expect? Does the field let you down?',
      saved: { world: 'pomsouth', mode: 'free', windLevel: '2' },
      run: () => world(beginCountdown)
    },
    {
      id: 'made-pom-south',
      group: 'world',
      order: 4,
      mins: 6,
      phone: true,
      builds: 'Build 852',
      chose:
        'This map was made by a tool from free data, with little work by hand. It shows July 2024 at 8:15 in the morning. The exact spot to run from and how strong the lift is are guesses, and the field is where the air photo shows open ground.',
      title: 'Point of the Mountain: the South Side',
      do: 'Run off the South Side, turn right along the slope and fly back and forth in front of its edge. Then land on the field below.',
      look: 'Can you stay up easily? Does the hill look like the real one, with the gravel pits behind and the freeway round it? If you have flown there: are the launch and the field in the right place?',
      saved: { world: 'pomsouth', mode: 'free', windLevel: '2' },
      run: () => world(beginCountdown)
    },
    {
      id: 'made-pom-north',
      group: 'world',
      order: 4,
      mins: 8,
      phone: true,
      builds: 'Build 852',
      chose:
        'It is 7:15 on a July evening with a north wind. Nothing we read says where the lower landing field is, so we took the nearest level open ground. The lawn on top, behind the launch, is a landing target too.',
      title: 'Point of the Mountain: bench up on the North Side',
      do: 'Launch from the North Side and climb in front of the edge. Move back over the houses to Steep Mountain and climb along it. Land on the lawn on top or on the field below.',
      look: 'Is moving back to the mountain possible, and not too easy? Do the houses of Draper run smoothly on your phone? Where do hang gliders really land down there?',
      saved: { world: 'pomnorth', mode: 'free', windLevel: '2' },
      run: () => world(beginCountdown)
    },
    {
      id: 'valle-ground',
      group: 'world',
      order: 4,
      mins: 8,
      phone: true,
      builds: 'Builds 836, 840, 842, 844',
      chose:
        'It is late February at 1:30 pm, the week of the real race, with cloud base at 11,800 ft. The launch slope is smoothed by hand, because the free ground data is coarse there. The rock stands on its real outline and is shaped after photos; its single grooves are invented.',
      title: 'Valle de Bravo: El Peñón to the Piano',
      do: 'Launch from El Peñón, climb in the thermal in front of the launch, fly to the rock on your right and along its face, then land at the Piano, on the straw-colored field with the target.',
      look: 'Does the run off the slope feel right? Do the rock and the cliffs beside it look like rock, close up and from the launch? Do dry fields and dark woods look like Mexico at the end of winter? Does it run smoothly on your phone?',
      saved: { world: 'penon', mode: 'free', windLevel: '2' },
      run: () => world(beginCountdown)
    },
    {
      id: 'valle-torre',
      group: 'world',
      order: 4,
      mins: 7,
      phone: true,
      builds: 'Build 844',
      chose:
        'The field is as small as the real one: 130 ft wide and 300 ft long, 13 ft over the water. Pilots really come in over the bay from the south, with the wind from their left. Over the water there you can go upright and flare, but touching it is a crash. La Torre flies in the late afternoon, as the real one does. The church, the boats and the look of each house are invented.',
      title: 'Valle de Bravo: La Torre to the lake field',
      do: 'Launch from La Torre in Light wind, fly out over the town and the bay, and circle down over the water south of the small straw-colored field. Turn north at about 150 ft, go upright over the water and land on the target. Then look round: the piers, the boats, and the Wills Wing school’s sign by the lake, 500 yards north of the field.',
      look: 'Is the field fair to hit, or still too hard? Does the water look like a lake from high up and close by? Does Santa María look like a Mexican town on a shore? Is the short launch in order? Does it run smoothly on your phone?',
      saved: { world: 'torre', mode: 'free', windLevel: '1' },
      run: () => world(beginCountdown)
    },
    {
      id: 'dolomites-winds',
      group: 'world',
      order: 4,
      mins: 15,
      phone: true,
      builds: 'Build 849',
      chose:
        'The wind at Col Rodella and in the Val di Fassa follows what pilots report. The strength of the winds at Cortina, Corvara and Arabba is a guess, and so is the light north-west wind over the peaks. At Cortina it is 11 in the morning, so the valley winds are only starting. No hang gliding competition was found here: the Fassa tour comes from a magazine’s guide, the other tasks are our own. You fly without other pilots.',
      title: 'The Dolomites: valley winds and tasks',
      do: 'This starts Round the Sella side from Col Rodella, 11 miles: climb in front of the launch, go to the Sassolungo, over the Sella Pass to Piz Boè, and land at Campitello. For a short one pick Over to Belvedere, for a long one the Fassa tour or Across to Cortina.',
      look: 'Do you notice the wind change between the valley, the launch and the peaks? Is the air over the Sella Pass bumpy, but not too much? Can you stay in a thermal all the way up? Is a task too hard or too easy?',
      saved: { world: 'rodella', mode: 'xs2', windLevel: '2' },
      run: () => world(beginCountdown)
    },
    {
      id: 'max-bare-ground',
      group: 'world',
      order: 3,
      mins: 3,
      max: true,
      builds: 'Build 864',
      title: 'Max: bare ground right below you',
      do: 'Opens on Max at Moab. Look at the red ground round your feet, launch, and fly low over sand and rock.',
      look: 'Does the ground right below you have grain and stones, with no smooth circle round you that moves along as you fly?',
      saved: { world: 'moab', mode: 'free', windLevel: '2' },
      run: () => world(beginCountdown)
    },
    {
      id: 'max-near-ground',
      group: 'world',
      order: 3,
      mins: 4,
      max: true,
      builds: 'Build 856',
      chose:
        'Close by on Max, loose stones in the Dolomites and at Valle de Bravo use the picture of solid rock: the graphics card had no room for one more.',
      title: 'Max: the ground close by in the Dolomites',
      do: 'Opens on Max at Col Rodella. Look at the ground round the launch, launch, and fly low over the slope and close to the Sassolungo. Then the same from El Peñón at Valle de Bravo.',
      look: 'Is the ground solid everywhere, also right under you? Does it change in a way you notice as you come closer?',
      saved: { world: 'rodella', mode: 'free', windLevel: '2' },
      run: () => world(beginCountdown)
    },
    {
      id: 'dolomites-rock',
      group: 'world',
      order: 4,
      mins: 6,
      phone: true,
      builds: 'Build 821',
      chose:
        'The shapes are laser measurements where they are free: Sassolungo, Cinque Dita, Vajolet, Sella and Marmolada. The Cinque Torri stand on their real outlines. The beds, cracks and streaks on the walls are invented. The mountains round Cortina have no free laser data, so their shapes stay a little softer.',
      title: 'The Dolomites: sharp rock towers',
      do: 'Launch from Col Rodella, climb in the thermal in front of the launch, turn round and fly along the Sassolungo and the Cinque Dita, far off first and then close by. Then pick Duca d’Aosta in the menu and fly south-west to the Cinque Torri, 2.5 miles away.',
      look: 'Do the towers look like real Dolomite rock, from far away and close up? Are the cracks too strong or too weak, is the rock too orange or too gray? Does it still run smoothly, on your phone too?',
      saved: { world: 'rodella', mode: 'free', windLevel: '2' },
      run: () => world(beginCountdown)
    },
    {
      id: 'dolomites-towns',
      group: 'world',
      order: 4,
      mins: 5,
      phone: true,
      builds: 'Build 847',
      chose:
        'Houses, roads, lifts and waterfalls are where OpenStreetMap has them; their colors, windows, church towers and pylon heights are made up. Nothing stands on the landing fields or at the launches. Pylons and houses are solid, the cables are not. No air photos on Max yet.',
      title: 'The Dolomites: towns, roads, lifts and waterfalls',
      do: 'Launch from Col Rodella and glide down the valley over Campitello and Canazei. Land at Campitello. Then launch again and fly north-east over the Sella Pass to the waterfall on the far north side of the Sella.',
      look: 'Do the towns, roads and lifts help you find your way? Does anything float, sink into the ground or stand where it should not? Does it still run smoothly, and is it still quick to load on your phone?',
      saved: { world: 'rodella', mode: 'free', windLevel: '2' },
      run: () => world(beginCountdown)
    },
    {
      id: 'florida-lakes',
      group: 'world',
      order: 5,
      mins: 5,
      phone: true,
      builds: 'Build 838',
      chose:
        'About half of the small basins in the official data are dry grass on the 2025 air photos, so those are not water here. Lakes that have partly dried up have the shape of the photo. The smallest ponds are a quarter of an acre near the field and half an acre farther out.',
      title: 'Florida: the real lakes',
      do: 'Take the tow at Paradise Airsports. Off the rope, look north-west for the Mickey Mouse lake, a mile from the field, then east to the big lakes at Clermont. Climb to cloud base and look round.',
      look: 'Do you know where you are by the lakes? Is a lake you steer by missing, in the wrong place or the wrong shape? Is a pond there that should be dry? Does it run smoothly?',
      saved: { world: 'paradise', mode: 'free', windLevel: '1' },
      run: () => world(beginCountdown)
    },
    {
      id: 'paradiseField',
      mins: 5,
      phone: true,
      builds: 'Build 837',
      chose:
        'The runways are greener than in the photo, so that you can find them from the air. The gliders, bags and people by the clubhouse, and the gliders at the tie-downs, are made up. The south hangars’ height and the windsock’s place are guesses. The power line along Highway 33 is left out.',
      title: 'Paradise: the real landing field',
      do: 'Take the tow: it starts at the road, by the south hangars or in the slot, as the wind blows. Look back at the field on the way up, let go early and come back to land on the grass south of the clubhouse.',
      look: 'Is it the Paradise you know? Are the clubhouse, hangars, trailers, road, slot and ponds in the right places, and what is missing or wrong? Can you tell the runways and the breakdown area from the air?',
      saved: { world: 'paradise', mode: 'free', windLevel: '1' },
      run: () => world(beginCountdown)
    },
    {
      id: 'padMenus',
      group: 'flying',
      mins: 4,
      builds: 'Build 871',
      chose:
        'At the set-up area Y now always goes to the ramp, and A does too while you look at nothing you can use. While your glider still has to be set up, A does its next step. A also presses a tag in the middle of the picture, such as GEAR. D-pad left no longer sets 2x. In menus D-pad left and right only turn pages where there are pages to turn. The small caps use the names of an Xbox controller.',
      title: 'Controller: menus and buttons',
      do: 'With a controller, in the shop: move about with the stick, turn the pages with LT and RT and with the D-pad, and go back with B. Then look at the gear, a glider and a pilot and press A, and press Y for the ramp. In flight, press D-pad up and down.',
      look: 'Is it always clear what you are on, and which button does what? Does the stick stay on the page? Does A do what you expect at the set-up area? Are the speed steps right? Are the small caps good, or too many?',
      saved: { world: 'lookout' },
      run: () => shop()
    },
    {
      id: 'padLook',
      group: 'flying',
      mins: 2,
      builds: 'Build 862',
      chose:
        'The view turns at 160 degrees a second at most with the stick, and starts and stops softly. Small pushes are about as quick as before. The mouse and a finger on the phone are unchanged.',
      title: 'Controller: looking around',
      do: 'With a controller, in flight, push the right stick a little, then throw it from one side to the other, up and down, and let go. Try it in the chase view and the helmet view.',
      look: 'Are big moves smooth now, with no judder? Is the top speed right, or too slow? Do small moves still feel as good?',
      saved: { world: 'lookout', mode: 'free', windLevel: '0' },
      run: () => air('l2000')
    },
    {
      id: 'crashFall',
      group: 'flying',
      mins: 3,
      phone: true,
      builds: 'Builds 861, 865',
      chose:
        'What breaks is still decided by the first hit, so a long fall costs nothing more, even where the glider is drawn in pieces at the bottom. A glider that gets caught in a tree stays there. The result comes when the wreck lies still, or after 9 seconds on a very long fall. In a race it comes at once, as before. The camera always films from outside, also if you fly in the helmet view.',
      title: 'Hit a cliff: the glider falls',
      do: 'Launch at Lookout, turn along the ridge and fly into the cliff face, well below the top. Then fly into a treetop, and blow a launch so that the glider goes over the edge.',
      look: 'Does the glider come off the wall and fall the way you expect, or is it too slow, too fast or too wild? Does it come to rest somewhere that makes sense? Do the arms stay on the pilot? Does a bad crash break the glider up enough, or too much, and do light ones leave it whole? Is the camera calm, and can you see the glider all the way down?',
      saved: { world: 'lookout', mode: 'free', windLevel: '1' },
      run: () => world(beginCountdown)
    },
    {
      id: 'launchFall',
      group: 'flying',
      mins: 4,
      phone: true,
      builds: 'Builds 858, 860',
      chose:
        'Build 860, after you said the camera was too jittery: it now pans softly after the glider from the first moment of trouble, moves on a slow path of its own, and no longer cuts to the crash camera after the impact. No video of a blown launch could be watched from the cloud, so the motion follows written accounts. When the glider is lost the camera leaves the helmet and the chase view and films from out in front of the launch. The glider ends nose in with the tail up, leaning on the low wing. The leading edge does not bend yet.',
      title: 'Blown launches: watch them play out',
      do: 'GO plays a blown launch at Lookout by itself, whatever the wind. Press GO again for the next one, four in all: the wingtip that catches, the stall that turns back into the hill, ripped up and thrown back onto the ramp, and a dragged tip that comes free.',
      look: 'Does the glider pivot round the tip, go over the edge and turn back into the mountain the way you have seen it? Is the pilot believable: stumbling, pulled off the feet, swinging to the side, legs pedalling? Is the camera calm enough now, and in a good place? Can you hear the scrape and the sail? What is missing compared with the videos you know?',
      saved: { world: 'lookout', mode: 'free', windLevel: '1' },
      run: () =>
        world(() => {
          beginCountdown();
          const plays = [['W3', 1], ['N2', -1, -0.6], ['N4', 1], ['W2', -1, 1]], // prettier-ignore
            n = +(localStorage.getItem('sos.testLaunchFall') || 0),
            [kind, side, help] = plays[n % plays.length];
          localStorage.setItem('sos.testLaunchFall', n + 1);
          when(
            () => state === 'ready',
            () => SW.launchTrouble.rehearse(kind, side, 0.7, help)
          );
        })
    },
    {
      id: 'floridaTasks',
      mins: 10,
      phone: true,
      builds: 'Build 841',
      chose:
        'The map is the same size as before, moved 12 miles north and 4 miles west, so Lakeland and Winter Haven are gone. Seven tasks of the 2022 Nationals are in, with their real turnpoints. Left out: the 115 mile one, which needs a map twice as big, and the 63 mile sport class one, which nobody finished. The Tour’s Florida comp still flies the older tasks.',
      title: 'Florida: fly the 2022 Nationals tasks',
      do: 'This starts the shortest one, Center Hill, Cheryl and Lake Panasoffkee, 25 miles to goal. Look north from cloud base to Lake Harris. Then open the task list and pick another, like the one to Wallaby Ranch.',
      look: 'Do the tasks go the way you know them? Are the turnpoints and goals in the right places, and is a name wrong? Does the north look right from the air? Is a part of the map gone that you want back?',
      saved: { world: 'paradise', mode: 'xs7', windLevel: '1' },
      run: () => world(beginCountdown)
    },
    {
      id: 'paradiseTows',
      mins: 8,
      phone: true,
      builds: 'Build 839',
      chose:
        'South, north and east winds are equally likely, and the wind never has any west in it. There is a big target where the two runways cross and a small one on the grass south of the tie-downs, near the clubhouse. The best of the other pilots go for the small one. The house thermal is as strong as the old ones by the field were.',
      title: 'Paradise: tows, landing and the house thermal',
      do: 'Take a tow, then pause and press RESTART until you have seen all three: south from the road, north from the south hangars, east from the slot. On one of them, glide northwest to Mickey Mouse lake and climb, then come home and fly downwind, base and final onto a runway, or land by the clubhouse.',
      look: 'Does each tow start in the right spot, the one in the slot above all? Is the house thermal where you would look for it, and is it too easy or too hard to reach? Are the two targets in good places?',
      saved: { world: 'paradise', mode: 'free', windLevel: '1' },
      run: () => world(beginCountdown)
    },
    {
      id: 'whatsNew120',
      group: 'must',
      order: 80,
      mins: 1,
      phone: true,
      builds: 'Builds 831, 834',
      chose:
        'Six lines for 1.1.0 and 1.2.0 together: the three new places, the career on the road, the Tour, Golden Hour, aerotow and the new music. New gliders, the faster start and the calmer launches are only in the list behind EVERY CHANGE.',
      title: 'What’s New for v1.2.0',
      do: 'Tap WHAT’S NEW on the main menu.',
      look: 'Are these the six things players should hear about first? Does it all fit on the phone?',
      run: () => {}
    },
    {
      id: 'rio-depth',
      group: 'world',
      order: 4,
      mins: 5,
      phone: true,
      builds: 'Build 846',
      chose:
        'Cloud banks far off on the horizon, and hills and hollows in the sea of cloud. The morning sky and the other sites are as before. The wind and lift are unchanged.',
      title: 'Rio: less flat skies',
      do: 'This starts at sunset. Look out from the ramp, launch and turn toward the sun. Then go back, pick SEA OF CLOUD in the menu and fly again.',
      look: 'Do the skies have more depth now? Do the clouds on the horizon look like clouds and not like far mountains? Does the sea of cloud roll? Does it stay smooth on the phone?',
      saved: { world: 'rio', mode: 'free', windLevel: '1', 'sky.rio': 'sunset' },
      run: () => world(beginCountdown)
    },
    {
      id: 'moab-late',
      group: 'world',
      order: 4,
      mins: 4,
      phone: true,
      builds: 'Build 846',
      chose: 'Only the Antichrist map has this rule. Where the sun now reaches, a shadow that lay there at noon is gone too.',
      title: 'Moab: the cliff in the afternoon sun',
      do: 'Career mode at Moab, your glider set up, at 5 PM. Launch and fly along the cliff, both ways, and look back at it from out over the slope.',
      look: 'Is the red cliff lit and easy to read now? Any odd dark patches, or bright ones where there should be shade?',
      run: () =>
        career('moabDay', null, () => {
          SW.career.stop = () => ''; // (no wind that keeps you on the ground)
          SW.career.timeShut = () => false;
          SW.day.start(17);
          setupStages.finish();
          setupArea.toRamp();
        })
    },
    {
      id: 'flightMusic',
      mins: 3,
      phone: true,
      builds: 'Build 833',
      chose:
        'Mix is now what everybody starts with, also players who played before; a Classic picked from now on stays. Flight music is on unless you switch it off, and covers the launch run until you are down. Golden Hour keeps its own music.',
      title: 'Mix from the start, and flight music on or off',
      do: 'Tap SOUND: is MIX picked? Set FLIGHT MUSIC to OFF, fly from Lookout and land. Then pause a flight, open SOUND and switch it back on. Pick CLASSIC and reload.',
      look: 'Is it quiet in the air apart from the wind and vario, with music still in the menu and at set-up? Does the music come back when you switch it on? Is CLASSIC still picked after reloading?',
      run: () => {}
    },
    {
      id: 'speed-saslong',
      group: 'world',
      order: 4,
      mins: 6,
      phone: true,
      builds: 'Build 866',
      chose:
        'The short race, on the summer map. The time is the clock, plus 5 s for a missed gate, minus 1 s for every 100 m flown within 16 ft of anything, less when you are higher, nothing over 100 ft. Calm air, 150% speed. Gold at 1:40, silver at 1:52, bronze at 2:10: these marks come from a simulated pilot who made 1:35.',
      title: 'Speed race: Saslong',
      do: 'This starts on the T3 under the top of Ciampinoi. Run off, dive into the lane and stay low between the blue and red flags to the finish. Then press R (AGAIN on a phone) and race your ghost.',
      look: 'Is it hard enough, or too hard? Can you see the next flags in time? Is it fun to stay low, and do the seconds off feel fair? Are the medals right?',
      saved: { world: 'saslong', mode: 'race' },
      run: () => world(beginCountdown)
    },
    {
      id: 'speed-notch',
      group: 'world',
      order: 4,
      mins: 8,
      phone: true,
      builds: 'Build 866',
      chose:
        'The long race. Rings where the way is in the air, flags where it is low. Gold at 3:11, silver at 3:28, bronze at 3:55. The other four races of the mock-ups come after you have flown these two; snow comes later.',
      title: 'Speed race: The Notch',
      do: 'Run off between the towers of the Sassolungo, fly through the glowing rings down the gap and out over the valley, then get low between the flags in the woods.',
      look: 'Do the rings glow enough, by day and against the rock? Is the gap exciting? Is the middle part too easy? Is the landing of the last ring into the woods clear?',
      saved: { world: 'notch', mode: 'race' },
      run: () => world(beginCountdown)
    },
    {
      id: 'speed-lauberhorn',
      group: 'world',
      order: 4,
      mins: 6,
      phone: true,
      builds: 'Build 868',
      chose:
        'The short race in the Swiss Alps: the real World Cup downhill above Wengen, on the summer map, with the rules of the Dolomites races. Four small rings stand over the jumps. Gold at 2:00, silver at 2:15, bronze at 2:37: a simulated pilot made 1:55.',
      title: 'Speed race: Lauberhorn',
      do: 'This starts on the meadow above Kleine Scheidegg. Run off, stay low between the blue and red flags, go through the small rings over the jumps, and on to the finish at Wengen.',
      look: 'Is it harder than Saslong, and is that good? Are the small rings fair? Can you see the next flags after each jump? Are the medals right?',
      saved: { world: 'lauberhorn', mode: 'race' },
      run: () => world(beginCountdown)
    },
    {
      id: 'speed-inferno',
      group: 'world',
      order: 4,
      mins: 10,
      phone: true,
      builds: 'Build 868',
      chose:
        'The long race: 6.8 miles from the top of the Schilthorn to Lauterbrunnen, about 4:35 of your time at 150% speed. Near the top it keeps to the ridge beside the ski run, because the run itself is too flat to fly low. Gold at 6:20, silver at 6:45, bronze at 7:30 on the race clock.',
      title: 'Speed race: Inferno',
      do: 'Run off the top of the Schilthorn, hug the ridge, keep your speed through the rings down the high valley, then dive past Mürren and race between the flags in the woods.',
      look: 'Is it too long? Do you reach the rings of the high valley without running out of height? Is the last part through the woods exciting?',
      saved: { world: 'inferno', mode: 'race' },
      run: () => world(beginCountdown)
    },
    {
      id: 'widerView',
      mins: 2,
      phone: true,
      builds: 'Build 863',
      chose:
        'You asked for higher field of view settings. FIELD OF VIEW now goes up to 110° (it stopped at 80°), in 5° steps, and no view ever goes past 120°. Nothing changes unless you pick it.',
      title: 'A much wider field of view',
      do: 'SETTINGS, then GRAPHICS SETTINGS: press + on FIELD OF VIEW up to 110°. Fly, switch between the chase view and the helmet view, and try 90° and 100° too.',
      look: 'Is it wide enough? Do the edges of the picture look too bent, or do you see into or through your own body or glider in the helmet view?',
      run: () => {}
    },
    {
      id: 'fastTurns',
      mins: 3,
      phone: true,
      builds: 'Build 877',
      chose:
        'The camera lets the glider turn up to 42° ahead of it in a hard turn. The view does not get narrower in a turn: that would only move the speed from the edges to the middle. The blur is on for everyone.',
      title: 'Fast turns: a calmer view',
      do: 'In the follow camera, pull in a little and roll hard to one side for two circles, then hard to the other side. Then switch off “Blur in fast turns” in the pause menu, GRAPHICS, and do it again.',
      look: 'Is the background easier to watch? Is the glider’s angle in the turn fine, and can you still see where you are going? Is the blur too much or too little?',
      run: () => air('l7500')
    },
    {
      id: 'fastTurnsMax',
      mins: 2,
      max: true,
      builds: 'Build 877',
      chose:
        'On Max the blur is part of a step that runs anyway, so it should cost next to nothing. That is not timed on a real graphics card. Skip this one as long as Max blacks out your screen.',
      title: 'Max: fast turns',
      do: 'The same on Max: two hard circles to one side and two to the other in the follow camera.',
      look: 'Is it easier to watch than before, and as smooth as level flight?',
      run: () => air('l7500')
    },
    {
      id: 'view90',
      mins: 2,
      phone: true,
      builds: 'Build 869',
      chose:
        'Everyone now starts at a 90° field of view, on phones and computers. Anyone who picked another value keeps it. The helmet view is wider than the number says, about 105°, as it always was.',
      title: '90° field of view from the start',
      do: 'SETTINGS, then GRAPHICS SETTINGS: does FIELD OF VIEW say 90°? Then fly with the chase view and the helmet view, on your phone too.',
      look: 'Is 90° right? Is the glider still big enough in the chase view, and does the game run as smoothly as before?',
      run: () => {}
    }
  ];
  if (window.TEST_DRIVE) TEST_DRIVE.prepare(window.TEST_CHANGES);
})();
