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
      id: 'wilson-arch',
      group: 'must',
      order: 66,
      mins: 4,
      phone: true,
      builds: 'Builds 817, @@@',
      chose:
        'That it was Wilson Arch is my conclusion: no page I could read names it. The launch is a guess too: the one level ledge in line with the opening. The two fields are picked on the map. The real arch has a step of rock in its opening on the far side; I left it out, so the hole is about twice as high as the real one. The roof of the arch is a smooth curve between real laser points. The houses nearby are left out.',
      title: 'Wilson Arch: through the opening',
      do: 'Run off the ledge, aim at the arch and pull in to come down to the height of its opening. Fly through, bend left over the highway and land on the far target, or straight on by the road. Then try to hit the rock.',
      look: 'Is the opening free of the cliff wall now? Is the double cliff edge at the launch gone? Does it look like Wilson Arch? Is the launch where the real one was? Is the opening hard enough, or too hard? Did the rock stop you where you saw rock?',
      saved: { world: 'wilson', mode: 'free', windLevel: '1', glider: 'rx' },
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
      id: 'rio-sky',
      group: 'must',
      order: 65,
      mins: 8,
      phone: true,
      builds: 'Builds 810, 818',
      chose:
        'The skies are looks only: wind and lift are the same under each, and flying through the cloud does not turn the screen white. The sunset and sunrise are the game’s own hours, not Rio’s real ones. I put the cloud’s top at 1,300 ft. The statue is reshaped from your photos; its face is still simple from close.',
      title: 'Rio: sunset and a sea of cloud',
      do: 'In the menu pick Rio and free flight, and under SKY pick Sea of cloud. Look round from the deck, launch, fly over the cloud and come down through it to the beach. Then pick Sunset and the strongest wind, and fly east to the statue, 5 miles away, with 10x.',
      look: 'Is the sea of cloud beautiful from the ramp, and does it hold up when you fly low over it and through it? Is the sunset one you would film? Does the statue look like the real one now? Does it still run smoothly on your phone? Is the aerotow gone from the menu here, also after you pick it at Lookout?',
      saved: { world: 'rio', mode: 'free', 'sky.rio': 'clouds' },
      run: () => world(beginCountdown)
    },
    {
      id: 'moabTicket',
      group: 'must',
      order: 70,
      mins: 5,
      phone: true,
      builds: 'Builds 808, 815, 820, @@@',
      chose:
        'The first flight on a Litespeed or a T3 brings the invitation. On a Gecko it takes 8 flights, on a Sport 3 16, and they add up. The ticket is $150. No Falcon or Malibu flies there: if you only have one of those in one piece, you can’t go. A new pilot, Cody, meets you. Eight tasks, up to the real flight to the town of Moab, and 8 places to find.',
      title: 'Career: the trip to Moab',
      do: 'You own a Falcon and a Gecko and are invited. In the van tap WHERE TO FLY, hear Dusty, and buy the ticket. Watch the whole flight in. Hear Cody, set up on the cliff and fly to one of the two fields. Look at GLIDER & GEAR too: the Falcon can’t be picked there.',
      look: 'Are 8 flights on a Gecko and 16 on a Sport 3 right? Is the ground sharp from the first picture of the flight in, with nothing that changes shape as you watch? Does it run smoothly? Do your glider and the van stand well behind the cliff? Is it clear which field to take?',
      run: () => career('moab', s => read(s, ...ALL_CARDS.filter(k => !['moab', 'talk_moab', 'moabDone'].includes(k))))
    },
    {
      id: 'newMusic',
      mins: 8,
      phone: true,
      builds: 'Build 822',
      chose:
        'Six places: menu, set-up area, workshop, flying, competitions and after a landing. The flying song starts from its quiet opening at each launch. Competitions and races get their own faster piece. A crash stays silent, as before. The classic music stays the one you start with.',
      title: 'New music by Static Music',
      do: 'Tap SOUND on the menu and pick NEW MUSIC. Stay on the menu for a minute, go to the workshop, fly from Lookout for at least three minutes and land. Then fly a competition day. Switch back to CLASSIC MUSIC at the end if you like it better.',
      look: 'Does each piece fit its place? Do you hear a bump where a loop starts over (menu after 35 s, flying after 1 min 45 s)? Can you still hear the vario and the wind well? Is any piece too loud or too quiet next to the classic set?',
      run: () => {}
    }
  ];
  if (window.TEST_DRIVE) TEST_DRIVE.prepare(window.TEST_CHANGES);
})();
