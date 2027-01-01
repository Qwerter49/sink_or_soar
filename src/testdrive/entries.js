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
    'welcome h1 h2 mountain daily ten thermals aero monkey vario free sport3 weekend xc comps promoted solo tow hensons van talk_hensons talk_niederhorn talk_murren talk_mannlichen talk_schilthorn talk_paradise alps alpsNieder alpsWall alpsRidge alpsSummit alpsCup rio talk_rio rioRun rioDone moab talk_moab moabDone'.split(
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
      id: 'tour-final',
      quick: true,
      group: 'career',
      order: 300,
      mins: 8,
      builds: 'Builds 735, 739',
      title: 'The Tour: the seven-day Final, and the next season',
      do: 'Two comps are behind you, on a Litespeed. The page before the day has your rival and DROP OUT. Fly a day or two, then drop out to see the season end, and press NEXT SEASON.',
      look: 'Does a rivalry come across? Do they say too much or too little? Is it fun to be behind, and to be ahead?',
      chose:
        'A sport season is now 3 comps and 6 days, an open one 3 comps and 11 days. The rivals fly for real, and all get a little better after each season you win. Three days lie between comps.',
      run: () => tour('tourFinal', undefined, 'open')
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
      builds: 'Builds 684, 716, 720, 741, 742, 745',
      title: 'Max: switching, sharp ground, far woods, clear air',
      do: 'Opens on Max. On the ramp pause (P or Esc), GRAPHICS, pick Ultra, BACK, then Max again. Launch, fly low along the ridge, then climb past a cloud and look far round.',
      look: 'The flight goes on after picking Max. Ground and trees stay sharp, no circle of trees loading round you, clean edges on the pod and the clouds, sky blue enough, distance neither hazy nor too clear.',
      run: ramp
    },
    {
      id: 'weather2-cross',
      phone: true,
      group: 'must',
      order: 30,
      mins: 4,
      chose: 'A reserve on loan on all the weather days but this one.',
      builds: 'Builds 715, 800',
      title: 'Career weather 1. a light crosswind, flight 6',
      do: 'Read Dusty, SKIP TO 5 PM, then launch and land. If he asks who flies, take I’LL FLY IT. Launch a few times without waiting for a good moment.',
      look: 'Since Build 800: 5 mph, a little across. Easy to launch in your Falcon, and is there still something to feel? Is the task YOUR FIRST CROSSWIND?',
      run: () => weatherDay('cross', 5)
    },
    {
      id: 'weather2-ridge',
      phone: true,
      group: 'must',
      order: 40,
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
      id: 'dolomites',
      group: 'world',
      order: 4,
      mins: 10,
      phone: true,
      builds: 'Build 811',
      chose:
        'Two launches on one map, both from the hang gliding list of the German federation: Col Rodella and Duca d’Aosta over Cortina. It is a calm September day, 2 PM at Rodella with cloud base at 12,100 ft, 11 AM at Cortina with base at 10,800 ft. Every glider may fly there. The towns are plain houses so far, the towers are soft at the edges, and there are no tasks yet.',
      title: 'The Dolomites: Col Rodella to Campitello',
      do: 'Launch, turn in the thermal just in front of the launch until you are high, then fly along the walls of the Sassolungo behind you. Land at Campitello, by the river. Then pick Duca d’Aosta in the menu: climb along the Tofana and land at Campo di Sotto, south of Cortina.',
      look: 'Does it feel like a good day in the Dolomites, or is the lift too strong or too weak? Are these the right launches and fields? Do the mountains look right? Does it run smoothly on your phone?',
      saved: { world: 'rodella', mode: 'free', windLevel: '2' },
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
        'I shaped the statue myself from its real sizes; its face is simple. Nobody on the beach moves. The wave pavement is the one Rio is known for; I did not check that São Conrado has it.',
      title: 'Rio: the statue, the beach and the launch',
      do: 'Look round on the deck before you launch. Land on the beach and look at the surf, the people and the promenade. In a second flight pick the strongest wind, climb over the rock and in the thermals, and fly east to the statue on Corcovado, 5 miles away. 10x helps.',
      look: 'Is the statue shown well and with respect? Do the beach and the launch feel alive and like Rio? Is the surf right? Does it still run smoothly on your phone?',
      saved: { world: 'rio', mode: 'free' },
      run: () => world(beginCountdown)
    },
    {
      id: 'rio-sky',
      group: 'world',
      order: 6.5,
      mins: 8,
      phone: true,
      builds: 'Build 810',
      chose:
        'The skies are looks only: wind and lift are the same under each, and flying through the cloud does not turn the screen white. The sunset and sunrise are the game’s own hours, not Rio’s real ones. I put the cloud’s top at 1,300 ft. The statue is reshaped from your photos; its face is still simple from close.',
      title: 'Rio: sunset and a sea of cloud',
      do: 'In the menu pick Rio and free flight, and under SKY pick Sea of cloud. Look round from the deck, launch, fly over the cloud and come down through it to the beach. Then pick Sunset and the strongest wind, and fly east to the statue, 5 miles away, with 10x.',
      look: 'Is the sea of cloud beautiful from the ramp, and does it hold up when you fly low over it and through it? Is the sunset one you would film? Does the statue look like the real one now? Does it still run smoothly on your phone?',
      saved: { world: 'rio', mode: 'free', 'sky.rio': 'clouds' },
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
      id: 'ramp-van-tags',
      group: 'must',
      order: 20,
      mins: 6,
      phone: true,
      chose:
        'The two tags wait at the side of the screen when you look away from the ramp or the van. A talk ends about 5 m from the pilot. A tap on the picture only goes on with the talk, also when it lands on a box or the van.',
      builds: 'Builds 756, 757, 759, 786, 789, 798',
      title: 'A career day at the set-up area',
      do: 'Tap the tags To the ramp and Your van, and look at things in the van. Outside, talk to a pilot, tap beside the bubble, then walk away. Walk about, hold SPEED UP THE DAY past 11 and watch the others line up.',
      look: 'Can you always find the ramp and the van? Is the van far enough toward the office now? Does the talk go on and close as you expect? No waddle, and nobody on the road?',
      saved: { setupPilots: '3' },
      run: () =>
        career(
          'free',
          s => read(s, ...ALL_CARDS),
          () => SW.fullDay.setHour(10)
        )
    },
    {
      id: 'why-no-launch',
      group: 'must',
      order: 10,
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
      id: 'moabTicket',
      group: 'career',
      order: 265,
      mins: 5,
      phone: true,
      builds: 'Build 808',
      chose:
        'The first flight on a Litespeed or a T3 brings the invitation. On a Gecko it takes 8 flights, on a Sport 3 16, and they add up. The ticket is $150. No Falcon or Malibu flies there: if you only have one of those in one piece, you can’t go. A new pilot, Cody, meets you. Eight tasks, up to the real flight to the town of Moab, and 8 places to find.',
      title: 'Career: the trip to Moab',
      do: 'You own a Falcon and a Gecko and are invited. In the van tap WHERE TO FLY, hear Dusty, and buy the ticket. Watch the flight in, or SKIP. Hear Cody, set up on the cliff and fly to one of the two fields. Look at GLIDER & GEAR too: the Falcon can’t be picked there.',
      look: 'Are 8 flights on a Gecko and 16 on a Sport 3 right? Is the flight in beautiful? Do your glider and the van stand well behind the cliff? Is it clear which field to take?',
      run: () => career('moab', s => read(s, ...ALL_CARDS.filter(k => !['moab', 'talk_moab', 'moabDone'].includes(k))))
    },
    {
      id: 'rioTicket',
      group: 'career',
      order: 265,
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
      id: 'hensonsCliff',
      group: 'must',
      order: 70,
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
      id: 'hensonsTasks',
      phone: true,
      group: 'career',
      order: 185,
      mins: 8,
      chose: 'The new tasks pay $35, and $50 a course; where the big power line runs.',
      builds: 'Builds 703, 719, 753, 762',
      title: 'Henson’s Gap: join, Greg’s board, Burnside, the field',
      do: 'In the van tap WHERE TO FLY, JOIN for $100, then FLY HERE. Go out of the van’s door and read Greg’s board. Walk the trail to Burnside and back. Then take off, fly out to the field and land on either strip.',
      look: 'Is Greg’s board real enough now to plan the flight and the landing from it? Is Burnside worth the walk? Do the set-up area and the tasks feel like a place of their own?',
      run: () =>
        career('free', s => {
          read(s, ...ALL_CARDS.filter(k => k !== 'hensons' && k !== 'talk_hensons'));
          s.money = 150;
        })
    },
    {
      id: 'snap-push',
      group: 'must',
      order: 50,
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
      id: 'discovery-first',
      phone: true,
      group: 'career',
      order: 165,
      mins: 3,
      chose: '29 places worth 1 to 3 points, and points buy nothing yet. $5 a photo, once a place.',
      builds: 'Build 699',
      title: 'Discovery: a photo that pays, and your first new place',
      do: 'A career flight, the red-roof house ahead and below. With it in the picture tap the photo button (top of the screen, or K), then fly straight over it and land.',
      look: '$5 for the photo, NEW PLACE and +1 over the house, and both in the results. Is it fun to look for places? Is $5 worth it?',
      run: () => careerOver('lk_red', 250, 110)
    },
    {
      id: 'jordan-lesson',
      group: 'must',
      order: 60,
      mins: 3,
      phone: true,
      builds: 'Builds 698, 790, 801',
      title: 'Jordan and your first aerotow',
      do: 'Press AEROTOW (L, or RB), pick $10, read Jordan, then TO THE CART. Fly the tow and tap the picture a few times: nothing lets go. When the tug rocks its wings, stay on and count: after 10 s it drops you. Land and read what Jordan says. If you like, tow again for $20 to 3,500 ft.',
      look: 'Is the RELEASE button easy to find and out of the way? Can you tell when to release? Is the lesson clear about both?',
      chose:
        'The button sits bottom middle and turns red at your height. The tug rocks its wings and waves, and the speed drops to 1\u00d7. The old start 2,000 ft over launch uses the same button.',
      run: () => towStart(false, () => SW.careerUi.page('tow'))
    },
    {
      id: 'dream-fly',
      group: 'must',
      order: 100,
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
      id: 'rating-skip',
      group: 'must',
      order: 110,
      mins: 2,
      chose: 'A pilot with a rating flies the whole flight. TASKS still has FLY ME OVER for one who wants Dusty to do it.',
      builds: 'Builds 689, 690, 786, 803, 809',
      title: 'I’m an H2: skip to the mountain',
      do: 'GO jumps to Dusty’s question at the end of the night. Press I’M AN H2, then fly from the mountain.',
      look: 'Dusty explains the day and the van, one card at each thing with a red dot, with how the day’s air changes and your launch hours at the radio. You wake on day 4 with the Falcon. Nobody asks whether you want the bar: you fly the whole flight yourself.',
      run: () => greatDayAt(() => SW.greatDay.WORDS.card)
    },
    {
      id: 'h3-skip',
      group: 'must',
      order: 120,
      mins: 3,
      chose:
        'The tips stay for five flights, then they are gone. Joe comes after two flights, Jordan waits at AEROTOW. The Sport 3 card comes on the fourth day. The log starts at 25 flights and 3 hours. Medium condition is 40 hours on the sail, half its efficiency. No warm clothes and no thermal assistant.',
      builds: 'Builds 769, 772, 803, 809',
      title: 'I’m soaring rated: Dusty explains the day and the van',
      do: 'GO jumps to Dusty’s question at the end of the night. Press I’M SOARING RATED. Read the one card as you wake, then tap what has a red dot: WEATHER, TASKS, SLEEP. Go out of the door, set up and go to the ramp.',
      look: 'Do you know now how a day works? One short card at a time, and each only once? Is his chalk board at the door welcome, or too much? On the ramp your controls show once.',
      saved: { ctrlSeen: '' },
      run: () => greatDayAt(() => SW.greatDay.WORDS.card)
    },
    {
      id: 'new-van-days',
      group: 'career',
      order: 5,
      mins: 4,
      phone: true,
      chose: 'Joe comes after 14 flights and the vario tip after 18, so that flights 10 to 20 bring one talk every other flight.',
      builds: 'Build 809',
      title: 'New pilot: the first days in the van',
      do: 'Career, flight 5. Read Dusty’s card as you wake. Tap what has a red dot: WEATHER, TASKS, SLEEP. Go out for his chalk board, and fly. Later, at the door, he asks who flies you to the field.',
      look: 'Is it clear what a red dot is? Is each tip short enough? Does the board come at a good moment?',
      run: () => career('daily')
    },
    {
      id: 'suki-bet',
      group: 'career',
      order: 6,
      mins: 4,
      phone: true,
      chose:
        'She comes once, after a landing in the field on flight 7, 8 or 9, when nobody else has something to say. Her bet stays open until you win it.',
      builds: 'Build 809',
      title: 'Suki bets on your landing',
      do: 'Career, flight 7. Fly and land in the field. Suki comes over. Fly again and land closer to the target than her 120 ft.',
      look: 'Is she a nice change in flights 7 and 8? Is 120 ft a fair bet for a new pilot?',
      run: () => career('suki')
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
      id: 'old-maps',
      group: 'must',
      order: 90,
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
      order: 80,
      group: 'must',
      mins: 6,
      phone: true,
      builds: 'Builds 778, 780, 781, 783, 784, 799',
      title: 'The phone: quick, sharp and smooth',
      do: 'On the phone: count the seconds from GO to the ramp at Lookout, look all the way round, then fly for about three minutes at 1x. Pause and open GRAPHICS.',
      look: 'About 10 s to the ramp, no gaps or black ground, plain concrete without stripes. Sharp, no hitch every second, all boxes right. RESOLUTION says Auto, 100%; less means the flight ran slowly. Does the phone get hot?',
      chose:
        'Phones with 4 GB of memory or less start at 50%. What ran well is kept for a week, then the game tries 100% again. It goes down without a message.',
      saved: { world: 'lookout' },
      run: () => {
        SW.gfxOptions.set('resolution', 'auto');
        flight('free');
      }
    }
  ];
  if (window.TEST_DRIVE) TEST_DRIVE.prepare(window.TEST_CHANGES);
})();
