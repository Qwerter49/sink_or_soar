/* What the DEV test menu shows (testdrive/testdrive.js): one entry per change on dev that a player can see and that is not confirmed yet. Newest
   first. Confirmed entries are taken out.
   An entry: id (its marks are kept under it), builds, title, do and look (a line or two each), saved (game settings for it, without
   'groundhorny.'), run (sets the situation up, once GO is pressed; the page is freshly loaded then).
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
  // On the ramp, or at the set-up area on a whole day
  const ramp = () => world(beginCountdown);
  // No morning weather report over what is to be seen (this page load only)
  const noReport = () => (SW.weatherReport.due = () => {});
  // Career mode at one of its DEV jumps (modes/career.js STAGES). patch(save): changes to it. then: once you stand at the set-up area; inVan: or wake up
  // in the van
  const ALL_CARDS =
    'welcome h1 h2 mountain daily ten thermals aero monkey vario free sport3 weekend xc comps promoted solo tow hensons van hgap alps alpsHello alpsRidge alpsSummit alpsCup'.split(
      ' '
    );
  const read = (s, ...keys) => keys.forEach(k => (s.seen[k] = 1));
  function career(stage, patch, then, inVan) {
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
      id: 'weather-first',
      builds: 'Build 730',
      title: 'Weather report: when to fly comes first',
      do: 'Tap the radio in the van, on the phone too.',
      look: 'Do you see when to fly at once, without turning a page?',
      run: () => career('free', s => read(s, ...ALL_CARDS))
    },
    {
      id: 'golden',
      builds: 'Build 725',
      title: 'Golden Hour',
      do: 'GO opens its start screen. Press FLY and race the sunset down the line of lights. Outside this test it is the GOLDEN HOUR tile on the home page. What you win here is not kept.',
      look: 'Is a run fun, is it clear what to do, and do you want another go?',
      run: () => later(() => SW.golden.open())
    },
    {
      id: 'scenic',
      builds: 'Build 725',
      title: 'Scenic Route',
      do: 'GO opens its first screen. Press SET OUT. Outside this test it is the SCENIC ROUTE tile on the home page. What you find here is not kept.',
      look: 'Is it calm and relaxing: time to plan, a view worth looking at, no rushed button presses?',
      run: () => later(() => SW.scenic.boot.open())
    },
    {
      id: 'swiss',
      builds: 'Build 725',
      title: 'Swiss launches',
      do: 'You stand on the launch at Mürren. Fly it, then pick Schilthorn and Männlichen in CUSTOM FLIGHT, and one of their tasks.',
      look: 'Does the mountain look huge and real? Any holes, seams or slowdowns? Names stand on the peaks and villages. In the menu the site’s text must end with "© swisstopo".',
      saved: { world: 'murren' },
      run: ramp
    },
    {
      id: 'flare-pose',
      builds: 'Build 723',
      title: 'Coming upright, the flare and the steps after it',
      do: 'You are on final, lying down. Tap to go upright, once also with the bar pulled in. Flare at 1 to 2 m, and try one late. Watch from the side: drag or Q / E. Then FLY AGAIN, and tap to lie down after the launch.',
      look: 'Legs, body and hands move together. In the flare the hands hold one place on the uprights and the body comes along. The feet touch the ground and take real steps until you stand.',
      saved: { glider: 'falcon', windLevel: '1' },
      run: () => world(skipToFinal)
    },
    {
      id: 'max-ghosts',
      builds: 'Build 720',
      title: 'Ghosts in the clouds and on the pod',
      do: 'Computer only, with LEVEL on Max in GRAPHICS (pause menu). Go upright and prone again (Space), then fly close past a cloud and roll left and right.',
      look: 'Does the pod keep a clean outline? Do the cloud edges and the sky behind the wing stay clean?',
      run: () => air('l7500')
    },
    {
      id: 'van-home',
      builds: 'Builds 713, 717',
      title: 'Live in the van',
      do: 'Career, 6:40 in the morning. Look round, then use everything once: weather, stove, bed, work, map, tasks, phone, glider. GO OUTSIDE, walk about, and go back in with TO THE VAN or a tap on the van.',
      look: 'Is anything hard to find or to read? Does the light suit the hour? Is anything missing outside that you want back there?',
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
      builds: 'Build 717',
      title: 'A whole day out of the van',
      do: 'Hear the weather, go when it says to fly, fly, land, go back to the van, then END THE DAY from the bed. You wake up in it the next morning.',
      look: 'Does the day flow? Do you know when to launch? Is there anything you miss, such as a way to make time go by outside?',
      run: () => career('free', s => read(s, ...ALL_CARDS))
    },
    {
      id: 'max-sharp-launch',
      builds: 'Build 716',
      title: 'Sharp ground at launch on Max',
      do: 'Computer only, with LEVEL on Max in GRAPHICS (pause menu). Launch, and watch the ramp and the trees below you.',
      look: 'Do they stay sharp while you move? Any flicker in the leaves when you turn fast?',
      run: ramp
    },
    {
      id: 'weather2-cross',
      builds: 'Build 715',
      title: 'Career weather 1. a light crosswind, flight 6',
      do: 'Read Dusty, SKIP TO 5 PM, then launch and land.',
      look: 'An easy first taste: enough to feel on the ramp and at the field?',
      run: () => weatherDay('cross', 5)
    },
    {
      id: 'weather2-glass',
      builds: 'Build 715',
      title: 'Career weather 2. the glass-off, flight 9',
      do: 'Read Dusty, SKIP TO 6:30 PM, launch and fly the ridge, then to the field yourself.',
      look: 'Smooth and lifty, and can you get home? Nobody flies you over.',
      run: () => weatherDay('glass', 8)
    },
    {
      id: 'weather2-ridge',
      builds: 'Build 715',
      title: 'Career weather 3. ridge lift, flight 11',
      do: 'Read Dusty, SKIP TO 5 PM, fly along the face in front of the mountain.',
      look: 'Can you stay up and get back? Is Dusty clear?',
      run: () => weatherDay('ridge', 10)
    },
    {
      id: 'weather2-thermals',
      builds: 'Build 715',
      title: 'Career weather 4. gentle thermals, flight 13',
      do: 'Read Dusty, SKIP TO noon, launch and find a thermal.',
      look: 'Are the thermals gentle and findable on a baggy Falcon?',
      run: () => weatherDay('thermals', 12)
    },
    {
      id: 'weather2-bumpy',
      builds: 'Build 715',
      title: 'Career weather 5. a bumpier day, flight 17',
      do: 'Read Dusty, SKIP TO 12:30, launch and fly it to the field.',
      look: 'Bumpy enough to learn from, and still landable?',
      run: () => weatherDay('bumpy', 16)
    },
    {
      id: 'air-start-pose',
      builds: 'Build 714',
      title: 'Flights in the air start lying down',
      do: 'You start on tow, 2,000 ft over launch. Watch the pilot in the first second. Pause and RESTART to see it again.',
      look: 'The pilot lies in the harness with both hands on the bar from the first moment, and never hangs upright first.',
      run: () => world(() => startAirborne('l2000'))
    },
    {
      id: 'first-falcon',
      builds: 'Build 712',
      title: 'Your first Falcon, free',
      do: 'Your school flights are just behind you. Hear Dusty out, then open GLIDER & GEAR in the van: your Falcon and the school’s are there. SELL $50 is in the shop, on the PHONE.',
      look: 'Is it worn enough, and is $50 right for it? Break it: the rental is still yours to fly.',
      run: () => career('daily', s => delete s.seen.gift)
    },
    {
      id: 'florida',
      builds: 'Build 711, 718',
      title: 'Florida: Paradise Airsports and the Green Swamp',
      do: 'Tow up, find a thermal, climb to 7,500 ft and run under the clouds to the south. Then pick Round the Green Swamp on the menu.',
      look: 'The best thermals climb at 1,500 ft a minute, most at about 500: is that right? Does it look like Florida from up there? Can you find your way by the roads and lakes?',
      saved: { world: 'paradise', mode: 'free' },
      run: () => world(beginCountdown)
    },
    {
      id: 'glider-setup',
      builds: 'Builds 706, 724',
      title: 'Set up your glider from the bag',
      do: 'You are at the set-up area with your glider in its bag. Press the button three times, or click the bag. Then walk to a storage box and open it, and try SKIP SET-UP.',
      look: 'A closed bag, then up on the control frame, then the wings spread without battens, then ready to fly. Does every glider from a box come out in its bag?',
      run: () =>
        day(10.5, () => {
          noReport();
          when(
            () => state === 'setup',
            () => {
              setupStages.setStyle('presses');
              setupStages.restart();
            }
          );
        })
    },
    {
      id: 'glider-setup-animated',
      builds: 'Build 726',
      title: 'Set up your glider, animated (PC)',
      do: 'Same place, same glider. Press once, or click the bag, and watch it set up. Press again to hurry it. SET-UP at the top right switches between this and the three presses.',
      look: 'Unzip, down tubes up, base tube on, flip, bag off, wings, battens. Which of the two ways do you want? On a phone this one plays as the three presses.',
      run: () =>
        day(10.5, () => {
          noReport();
          when(
            () => state === 'setup',
            () => {
              setupStages.setStyle('keys');
              setupStages.restart();
            }
          );
        })
    },
    {
      id: 'launch-line',
      builds: 'Builds 710, 713',
      title: 'Other pilots set up and line up',
      do: 'Career, just before 12:30. After about 10 seconds five pilots pick up their gliders. Walk along with them and round them. Go TO THE RAMP while they wait.',
      look: 'Gliders stand in rows right of the ramp. Each pilot walks theirs to a line that runs from the ramp to the right, along the kerb. It moves up as they launch. Your camper van is parked by your glider, clear of all of them.',
      run: () =>
        career(
          'free',
          s => read(s, ...ALL_CARDS),
          () => {
            SW.careerUi.close();
            SW.fullDay.setHour(12.3);
            const five = () => SW.dayRivals.pilots().filter(p => p.role === 'midday');
            when(
              () => five().some(p => p.rig != null),
              () => setTimeout(() => five().forEach(p => !p.now && !p.flights.length && (p.ready = SW.dayRivals.hour())), 8000)
            );
          }
        )
    },
    {
      id: 'setup-pilots',
      builds: 'Build 705',
      title: 'Pilots to talk to at the set-up area',
      do: 'Three pilots are about, one right ahead of you. Press TALK (G, tap or Y). Walk round and talk to the others. Fly, and come back.',
      look: 'They tell you the weather now, where the lift is and when they fly. It should fit the day. A pilot who is flying is not on the grass.',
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
      id: 'alpsTicket',
      builds: 'Build 729',
      title: 'Swiss Alps: the invitation, the ticket, the flight in',
      do: 'Read Greg and the postcard, buy the ticket, watch the flight in (or SKIP), then read Lena.',
      look: '$300 comes off, the peaks have their names, and you stand on the meadow in Mürren. Does it feel like a big deal?',
      run: () => career('alps', s => read(s, ...ALL_CARDS.filter(k => !k.startsWith('alps'))))
    },
    {
      id: 'alpsDay',
      builds: 'Build 729',
      title: 'Swiss Alps: a career day in Mürren',
      do: 'Look at TASKS, SITE and WORK. Go to launch, run down the slope, fly past some places and land at Stechelberg.',
      look: 'New places are found, an Alpine task is done, and the day goes on as at Lookout. No aerotow, office or boxes.',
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
      id: 'alpsCup',
      builds: 'Build 729',
      title: 'Swiss Alps: the Jungfrau Cup',
      do: 'EVENTS: enter for $100. Fly the course around noon, end the day, and look at the results. Two more days, two more launches.',
      look: 'Ten pilots circle by launch and set out after three minutes. The table has your points, and after day 3 the prizes are given.',
      run: () =>
        career(
          'alpsCup',
          s => read(s, ...ALL_CARDS),
          () => SW.careerUi.page('events')
        )
    },
    {
      id: 'hensonsSite',
      builds: 'Build 719',
      title: 'Henson’s Gap: the ramp and the set-up area',
      do: 'You wake up in your van. Go out of the door and walk under the trees to the clubhouse, and the storage boxes. Take a glider out of a box, then TO THE RAMP.',
      look: 'Tall trees over the grass, with room to walk between them. The ramp is a grey wooden fan with a round front. Burnside is the bare clearing to the right, the paraglider slope is to the left. Nothing is for sale. Does the phone stay smooth here?',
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
      builds: 'Build 719',
      title: 'Henson’s Gap: Greg’s briefing, tasks and landing field',
      do: 'Read Greg’s pages, look at TASKS, fly out to the field and land on either strip.',
      look: 'Greg tells you about wind, lift, the field and the power lines. Tasks are Henson’s own. The big windsock is by the bend in the road, and streamers turn with the wind at their own spot. Hitting a pole, a wire or a fence says so.',
      run: () =>
        career(
          'free',
          s => {
            read(s, ...ALL_CARDS.filter(k => k !== 'hgap'));
            for (const k of ['thermal', 'ridge', 'thousand', 'base']) s.done[k] = 1;
            Object.assign(s, { hensons: 1, site: 'hensons', siteDay: s.day, money: 120 });
          },
          () => {}
        )
    },
    {
      id: 'hensonsJoin',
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
      id: 'hensonsDay',
      builds: 'Build 703',
      title: 'Henson’s Gap: a career day there',
      do: 'Look at TASKS and SITE, walk about, fly off the ramp and land in the field.',
      look: 'Money, energy, the task and the weather work as at Lookout. New places are found. No aerotow.',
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
      id: 'levelling',
      builds: 'Build 701',
      title: 'Push out to level the wings',
      do: 'You start in a steep turn on the Litespeed. Push out a little. Bank again, and steer against it.',
      look: 'Wings level in a second or two, without steering. A turn that you hold stays a turn, also a little pushed out.',
      saved: { glider: 'rx' },
      run: () =>
        air('l2000', () => {
          S.q.multiply(new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), -50 * DEG));
          snapCamera();
        })
    },
    {
      id: 'career-link',
      builds: 'Build 700',
      title: 'One career on phone and computer',
      do: 'Open this test on both. Computer: SHOW A CODE. Phone: TYPE A CODE, then LINK. BACK, and press CAREER on either.',
      look: 'Both show the computer’s career (day 15). The phone’s (day 9) is under KEPT CAREERS and can be put back. These are test careers: yours are not touched.',
      run: () => {
        SW.career.dev.jump(SW.careerLink.kind() === 'phone' ? 'ten' : 'free');
        SW.careerUi.draw();
        later(SW.careerLinkUi.show);
      }
    },
    {
      id: 'used-posters',
      builds: 'Build 702',
      title: 'Used gliders on the office wall',
      do: 'You have $9,000. Click a poster (or LOOK) to take it off the wall, read its back, then BUY or PIN IT BACK.',
      look: 'Do the posters look right and read well? Are the prices fair for the condition? Buy one and set it up.',
      run: () => atSales(-47.9, sales => sales.wall.z + 4.5)
    },
    {
      id: 'porch-gear',
      builds: 'Build 702',
      title: 'Gear for sale under the office porch',
      do: 'You have $9,000. Click a thing on the porch table or rack, read the price and stats, then BUY. SHOP no longer sells these.',
      look: 'Can you tell what each thing is? Is anything missing or hard to click?',
      run: () => atSales(-39.4, sales => sales.porch.rim + 15)
    },
    {
      id: 'payment-plans',
      builds: 'Build 707',
      title: 'Payment plans in the shop',
      do: 'You have $1,200 and may buy a Sport 3. In SHOP, press $1000 NOW on it: half now. Then work or fly and let days pass.',
      look: 'Is the daily amount clear before you buy, and what you still owe after? The same button is on the posters and the porch gear.',
      run: () => shop(s => Object.assign(s, { money: 1200, flights: 30, air: 4 * 3600 }))
    },
    {
      id: 'discovery-first',
      builds: 'Build 699',
      title: 'Discovery: your first new place',
      do: 'A career flight, in the air just short of the red-roof house. Fly straight over it, then on over the landing field.',
      look: 'NEW PLACE and +1 as you pass over it. Land: the results name the places, and LOG lists them.',
      run: () => careerOver('lk_red', 220, 90)
    },
    {
      id: 'discovery-photo',
      builds: 'Build 699',
      title: 'Discovery: a photo that pays',
      do: 'A career flight, the red-roof house ahead and below. With it in the picture, tap the photo button (top of the screen, or K).',
      look: 'PHOTO OF THE RED-ROOF HOUSE: $5, once. The picture is in MY CLIPS on the main menu.',
      run: () => careerOver('lk_red', 250, 110)
    },
    {
      id: 'jordan-lesson',
      builds: 'Build 698',
      title: 'Jordan teaches your first aerotow',
      do: 'Pick TOW · $10, read Jordan, then TO THE CART. Fly the tow. Land, and read what Jordan says.',
      look: 'Is the lesson clear and short enough, and does it match how the tow flies? Jordan’s face and voice.',
      run: () => towStart(false, () => SW.careerUi.page('tow'))
    },
    {
      id: 'tow-1000',
      builds: 'Build 698',
      title: 'Career tow: $10 to 1,000 ft',
      do: 'You start on the cart. Tap, wings level, then stay behind the tug until it lets you go.',
      look: 'It lets go at 1,000 ft over launch. Enough to get to lift? Is $10 right?',
      run: () => towStart(true, () => setupArea.tow(0))
    },
    {
      id: 'tow-3500',
      builds: 'Build 698',
      title: 'Career tow: $20 to 3,500 ft',
      do: 'You start on the cart. About four minutes on the rope. A tap lets go sooner.',
      look: 'It lets go at 3,500 ft over the field. Too long on the rope? Worth $20?',
      run: () => towStart(true, () => setupArea.tow(1))
    },
    {
      id: 'tow-button',
      builds: 'Build 698',
      title: 'Jordan’s welcome and the AEROTOW button',
      do: 'Read Jordan’s card after 5 flights, then press AEROTOW at the set-up area (L, or RB).',
      look: 'Four buttons fit, also on a phone. TO THE RAMP still works as before.',
      run: () =>
        career('free', s => {
          read(s, ...ALL_CARDS);
          delete s.seen.tow;
          s.money = 100;
        })
    },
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
      id: 'dream-fly',
      builds: 'Build 695, Build 728',
      title: 'You fly the great flying day',
      do: 'GO jumps to just before the stunt pilot hands over. Fly two wingovers and a loop, or try SKIP. Then wake up.',
      look: 'The hand-over is smooth, the card of things to try is clear, nothing can go wrong. At the end your eyes close, the sound fades, and then Dusty pops up.',
      run: () => greatDayAt(() => SW.greatDay.FLY - 1)
    },
    {
      id: 'five-lessons',
      builds: 'Build 694',
      title: 'Training hills: five lessons',
      do: 'Career on the hills, the first flight behind you. Fly the big hill: straight, 90 left, 90 right, S turn.',
      look: 'Five lessons in all, no 45s or speed run, and each one passes when it should.',
      run: () => career('h1', s => read(s, 'welcome'))
    },
    {
      id: 'sponsor',
      builds: 'Build 693',
      title: 'Sign with a sponsor',
      do: 'Career, flight 21 on a Falcon. Fly at least 5 minutes (the thermal ride helps) and land on your feet.',
      look: 'Wills Wing signs you and pays for that flight. The LOGBOOK shows your sponsor. Does the pay feel right?',
      run: () =>
        career('free', s => {
          read(s, ...ALL_CARDS);
          s.kit.nav = 1;
        })
    },
    {
      id: 'side-jobs',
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
      builds: 'Build 693',
      title: 'Fly the whole flight yourself',
      do: 'Career, flight 6. Close the weather report. Dusty asks who flies you to the field: try I’LL FLY IT.',
      look: 'You have the bar from launch to landing, and you can give it back.',
      run: () => career('six', s => read(s, ...ALL_CARDS.filter(k => k !== 'solo')))
    },
    {
      id: 'shop-25',
      builds: 'Builds 692, 693',
      title: 'Shop at flight 25: what opens',
      do: 'The shop opens at flight 25 with $9,000. Look at the Sport 3, Gecko, Litespeed and T3.',
      look: 'Sport 3 and Gecko are for sale. Litespeed and T3 wait for 75 flights and 15 hours, and the shop says so.',
      run: () => shop(null, 'sport')
    },
    {
      id: 'damaged',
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
      id: 'tow-turns',
      builds: 'Build 691',
      title: 'Aerotow: turns and the tug’s sound',
      do: 'Launch off the cart, then follow the tug round its turn. Roll too far into it, then try the outside.',
      look: 'Too far inside swings you back out. The outside still locks out. The engine idles, runs up and fades.',
      saved: { glider: 'falcon', launchKind: 'field' },
      run: () => ramp()
    },
    {
      id: 'rating-skip',
      builds: 'Builds 689, 690',
      title: 'I have a rating: skip to the mountain',
      do: 'GO jumps to Dusty’s question at the end of the night. Press I HAVE A RATING.',
      look: 'You wake at Lookout on day 4 with the Falcon, past the hills and the four school flights, with their pay.',
      run: () => greatDayAt(() => SW.greatDay.WORDS.card)
    },
    {
      id: 'tow-field',
      builds: 'Builds 682, 687',
      title: 'Aerotow from the field',
      do: 'Tap when ready. Wings level, leave the bar alone on the roll. Stay behind the tug; tap to release.',
      look: 'Off the cart by itself, pull and push work as usual, the view shows the tug well. Is it too hard?',
      saved: { glider: 'falcon', launchKind: 'field' },
      run: () => ramp()
    },
    {
      id: 'wind-day',
      builds: 'Build 686',
      title: 'A north wind day',
      do: 'Daily flying with the wind from the north. Press AEROTOW FROM THE FIELD.',
      look: 'The set-up area says it is an aerotow day; nobody launches the mountain, and you start into the wind.',
      saved: { dayKind: 'full', dayWeather: 'north' },
      run: () => day(10, beginCountdown)
    },
    {
      id: 'school-falcon',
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
      id: 'level-in-pause',
      builds: 'Build 684',
      title: 'Max from the pause menu',
      do: 'Pause (P or Esc), GRAPHICS, pick Max under LEVEL, then BACK and fly on.',
      look: 'The flight goes on. The first Max on a new build stands still for up to a minute and says so.',
      run: () => air('l2000')
    },
    {
      id: 'controller',
      builds: 'Build 683',
      title: 'Controller roll',
      do: 'With a controller: launch the Falcon and throw the stick side to side. Then speed up time.',
      look: 'No snap off the launch, still a full turn at full stick, and no time speeding up while you hold a little roll.',
      saved: { glider: 'falcon' },
      run: () => ramp()
    },
    {
      id: 'harnesses',
      builds: 'Builds 679, 680',
      title: 'Libero and Tenax 4 harnesses',
      do: 'The workshop opens on GEAR. Try both new harnesses and their colors, on the pilot and in flight.',
      look: 'Libero: black with one side stripe. Tenax 4: a long tail and red top. ($300 in career, 2 efficiency.)',
      run: () => SW.workshop.open('gear')
    },
    {
      id: 'makers',
      builds: 'Build 678',
      title: 'Workshop sorted by maker',
      do: 'The workshop opens. Switch between Wills Wing and Moyes over the glider cards.',
      look: 'Each maker shows only its own gliders, and all of them are there.',
      run: () => SW.workshop.open('main')
    },
    {
      id: 'gecko-wingovers',
      builds: 'Build 677',
      title: 'Gecko wingovers cost height',
      do: 'You are high on the Gecko. Fly linked wingovers and watch your height.',
      look: 'It loses height as the Sport 3 does, no longer almost nothing.',
      saved: { glider: 'gecko' },
      run: () => air('l2000')
    },
    {
      id: 't3',
      builds: 'Build 676',
      title: 'New glider: Wills Wing T3 144',
      do: 'Fly it, compare with the Litespeed, and look at the sail from above and below.',
      look: 'Climbs and turns a touch better than the Litespeed, glides a touch worse fast. Loops and rolls.',
      saved: { glider: 't3' },
      run: () => air('l2000')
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
      id: 'waddle',
      builds: 'Build 673',
      title: 'Walking is a waddle',
      do: 'Walk around the set-up area.',
      look: 'Rocks foot to foot with a bounce, as fast as before. Funny, or too much?',
      saved: { dayKind: 'full' },
      run: () => (noReport(), day(10, beginCountdown))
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
      do: 'On the phone. Hold it still until the words change, then fly lesson 3: 90 left.',
      look: 'The glider turns when you lean the phone, and keeps its speed. Go on to the next lessons if you like.',
      saved: { world: 'hills', steer: 'tilt', lessons: 5, lessonList: 5 },
      run: () => SW.lessons.start(2)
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
      id: 'name-first',
      builds: 'Build 722',
      title: 'Your name at the first start',
      do: 'Type a name or tap SUGGEST ONE, then THAT\u2019S ME.',
      look: 'A brand new player is asked this before anything else, on every kind of device.',
      saved: { callsign: '' },
      run: () => SW.careerUi.page('name', SW.careerUi.close, true)
    },
    {
      id: 'modes-recorded',
      builds: 'Build 727',
      title: 'Golden Hour and Scenic Route are recorded',
      do: 'Close this list. On the menu, fly one GOLDEN HOUR run and one leg of SCENIC ROUTE from their tiles. Then open the players page and press "Show them too".',
      look: 'Both show under your name with the course, the time in the air and how it ended. Flights started from this test list are not sent.',
      run: () => {}
    }
  ];
  if (window.TEST_DRIVE) TEST_DRIVE.prepare(window.TEST_CHANGES);
})();
