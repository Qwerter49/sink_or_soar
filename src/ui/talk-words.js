/* What the people of career mode say (the card: ui/talk.js). Dusty, the laid back hill instructor: what a novice (H1, H2) learns, a little at a time
   before the lesson that needs it, what he thought of the flight, and the mountain. Willie runs the events, Roxy is your mentor in a Wingman Weekend,
   Joe leads the aerobatics crew, Greg flies cross-country, Jordan runs the aerotows. A page is one short screen of words: keep it under about 200 letters.
     SW.talkWords.brief(n, glider)  Dusty before lesson n of modes/lessons.js, the first time: pages, or []
     SW.talkWords.hill(sentence)    Dusty after a flight at the hills
     SW.talkWords.today(skipTo)     Dusty at the set-up area: a weather day of a new career, the first ridge soarable day, a glass-off
     SW.talkWords.landOut()         Dusty after the first landing outside the field
     SW.talkWords.card(key)         the pages of a career card that a person tells (CARDS in modes/career.js), or null
     SW.talkWords.tasks(fresh)      Joe and Greg, after tasks done for the first time: [{ name, kind }]
     SW.talkWords.towLesson()       Jordan before the first aerotow: pages, or []. afterTow(why, tows): a word after one of the first few
     SW.talkWords.daySystem()       Dusty at the first whole day: the clock and your launch hours
     SW.talkWords.wingDay()         Roxy before a day of the weekend: the weather, when to fly and when not to
     SW.talkWords.wingFlight(r, at) Roxy after a flight of it: r is SW.wingman.yours(), at is the hour it was launched
   Uses: modes/career.js, modes/wingman.js, modes/full-day.js, modes/forecast.js, sim/day.js, ui/career-cards.js (the box pattern), app/shared.js.
   Used by: ui/career-ui.js, ui/menus.js. */
'use strict';
SW.talkWords = (() => {
  const JOE_AT = 10, // aero recognition from which Joe comes to say well done (a first wingover)...
    JOE_COMP_AT = 200, // ...and talks about aero comps; Greg from the recognition that opens the sport comps (modes/career.js SPORT_AT)
    says = (who, ...texts) => texts.map(text => ({ who, text })),
    dusty = (...t) => says('dusty', ...t);

  // Heard once: in the career's own save, or outside it in the game's store
  function once(key) {
    const C = SW.career;
    if (C.on() || store.get('career')) {
      if (C.look().seen[key]) return false;
      C.readCard(key);
      return true;
    }
    const heard = (store.get('talk') || '').split(',');
    if (heard.includes(key)) return false;
    store.set('talk', [...heard, key].join(','));
    return true;
  }

  // By the lesson's number in modes/lessons.js LESSONS
  const HI = "Heyyy, I'm Dusty. ";
  const BRIEF = [
    [
      HI + "No rush, the hill's been here a while. The bar is your whole conversation with the glider.",
      'Tap to run when you’re ready. If it says NOSE HIGH down there, hold the bar in till it quits complaining.',
      'Pull it in and you speed up and drop the nose. Push it out and you slow down and the nose comes up. Gentle, man.',
      'First one: run with the wings level and let her lift you. Just above the grass, push all the way out. That’s the flare. Land on your feet.'
    ],
    [
      'Big hill! Breathe. The marker shows the barrel you want. Now, turning: you don’t twist the bar, you move your body toward where you wanna go. The wing banks, and then it turns.',
      'To stop turning, shift back the other way till the wings are level. Today just go straight at the middle barrel. Tiny corrections, early.'
    ],
    [
      'Turns now. A slow wing is a lazy wing, so pull in a touch first, then lean left. Level your wings when you’re pointed at the barrel, not after.',
      'Ninety degrees to the left, past the trees. That’s a long turn, so start once you’re clear of them and keep that bit of speed on.',
      'In a turn the wing works harder and sinks a bit more. Don’t push out to stop it. Just ride it, then level.'
    ],
    ['Ninety to the right. Get turning early, nice and smooth, and be level before you’re low. Wings level near the ground, always.'],
    [
      'The S turn. Left, hold it, then right. Rolling from one bank to the other takes a while, so it needs speed.',
      'Pull in, lean left, count one, lean right. Level, then flare. It’s like dancing, man.'
    ]
  ];
  function brief(n) {
    const pages = BRIEF[n] || [];
    if (!pages.length) return [];
    // (a new career met him the day before, at the set-up area)
    const met = !n && SW.career.progress().seen.greatDay ? [pages[0].replace(HI, ''), ...pages.slice(1)] : pages;
    return once(`brief:${SW.lessons.LESSONS[n].name}`) ? dusty(...met) : [];
  }
  // Before a morning at school on the mountain (f: SW.career.next())
  function school(f) {
    if (!once(`school ${f.glider} ${f.upright ? 'upright' : 'prone'}`)) return [];
    const wing = f.glider === 'alpha' ? 'Alpha' : 'Falcon';
    return dusty(
      f.upright
        ? `This one’s on the ${wing}, upright, in the apron. ${wing === 'Falcon' ? 'She floats farther than the Alpha. Give her time to slow down.' : 'Nothing fancy, just you and the air.'}`
        : `Signed off, man! This one’s on the ${wing}, and you go prone once you’re clear. Tap when it asks.`,
      ...(f.upright
        ? [
            'I’ll fly you out to the field. At the red farmhouse you have the bar, and the approach is yours. Under 300 ft, follow DOWNWIND, BASE and FINAL.'
          ]
        : []),
      `Here’s the job: ${f.task}`,
      'Tap to run. If it says NOSE HIGH, hold the bar in till it quits.'
    );
  }
  const DOWN_WORDS = {
      tree: 'Trees don’t move, man. Stay high over them and keep the field in front of you.',
      crash: 'Rough one. Shake it off. Slow down your thinking and set up earlier.',
      out: 'You landed outside the field. When in doubt, head for the field early and box it there.',
      flop: 'Belly flop. Wait till you’re just over the grass, then push all the way, like you mean it.',
      wheels: 'Rolled in safe. To stand it up, push all the way out right as the glider slows over the grass.',
      feet: 'On your feet! That’s the good stuff.'
    },
    // One thing to think about next, a different one each flight
    TIPS = [
      'Next time, look where you want to go and let the bar find its own speed.',
      'Check the windsock before you’re low. Land into it, always.',
      'Too high over the field? Box it: stay within reach the whole way round.',
      'Going downwind, keep glancing at your spot. The angle tells you when to turn.',
      'Fly final fast and level. Speed is your friend until the grass.'
    ];
  // After one of the first mountain flights. flights: how many you have now
  function afterFlight(state, landKind, landedOut, flights) {
    const how =
      state === 'crashed'
        ? S.hitTree
          ? 'tree'
          : 'crash'
        : state !== 'landed'
          ? null
          : landedOut
            ? 'out'
            : landKind === 'flop' || landKind === 'wheels'
              ? landKind
              : 'feet';
    return how ? dusty(`${DOWN_WORDS[how]} ${TIPS[(flights - 1) % TIPS.length]}`) : [];
  }
  const hill = sentence => (sentence ? dusty(sentence) : []);

  /* ---------- Jordan: aerotows (src/sim/aerotow.js). Said before the first tow of a career, and a word after the first few ---------- */
  const jordan = (...t) => says('jordan', ...t);
  function towLesson() {
    if (!once('towLesson')) return [];
    const pages = jordan(
      'Right, your first tow. You sit on a little cart, and the Dragonfly pulls us down the field. Tap when you’re ready to go.',
      'On the cart, do nothing clever. Wings level and leave the bar alone. It flies off by itself. Push out early and you drop back hard.',
      'In the air, keep the tug on the horizon. Climbing above it? Pull in a little. Sinking below it? Ease out.',
      'Drift to one side and lean back toward the tug, gently. Too far out, too high or too low, and the tug pilot drops the rope.',
      'Turns: the tug circles left. Cheat a little to the inside as it starts, and the rope pulls you round. Never swing to the outside.',
      'Release is one tap, any time. If the tug pilot waves an arm, there’s lift right there. Otherwise I wave you off at your height.'
    );
    pages[pages.length - 1].button = 'TO THE CART';
    return pages;
  }
  // After one of the first TOW_WORDS tows. why: the words the rope ended with (SW.aerotow.state.why)
  const TOW_WORDS = 3;
  function afterTow(why, tows) {
    if (tows > TOW_WORDS || !why) return [];
    return jordan(
      /^LOCKOUT/.test(why)
        ? 'That was a lockout. Start correcting the moment the tug leaves the middle, with small shifts. Waiting is what gets you.'
        : /^TOO HIGH/.test(why)
          ? 'You ballooned up over the tug. When it starts to drop below the horizon, pull in a little and hold it there.'
          : /^TOO LOW/.test(why)
            ? 'You got down under the tug. Ease the bar out early, before it has climbed away from you.'
            : 'Clean release. That height is yours to use: go looking for lift while you have plenty of air under you.'
    );
  }

  function card(key) {
    const C = SW.career,
      list = {
        welcome: () =>
          dusty(
            'Morning! 7 AM, right on time. Yesterday was the ridge on a good day. Your career in free flight starts down here, on the grass.',
            'Lessons cost money, but there’s work here. Do odd jobs, and lessons and rental gear are free. Save up for your own.'
          ),
        free: () =>
          dusty(
            `${C.FREE_AT} flights! No more limits on wind or hour, man. It’s your call now. Midday still takes all your own gear.`,
            'Five good pilots fly midday, from 12:30, most on better gliders. Watch who climbs, and where.',
            'Your tasks are open too. All the unlocked ones count on every flight, and each one opens more. See TASKS.'
          ),
        promoted: () =>
          dusty(
            `${C.SENIOR.flights} flights and ${C.SENIOR.air} hours, dude. The school wants you instructing at the training hills, like me.`,
            `That’s $${C.DAILY.hill} for every day you fly now, and work pays $${C.WAGE.hill} an hour.`,
            `The Litespeed and the T3 wait until ${C.OPEN_CLASS.flights} flights and ${C.OPEN_CLASS.air} hours.`
          ),
        alps: () => {
          const [, second, ...rest] = says(
            'greg',
            '',
            'A postcard came for you. From Switzerland. Lena, a friend of mine from Mürren. I may have told her about you.',
            '“Greg says you fly well. Here you start at 5,600 feet and look UP at the mountains. Come and see. There is a bed. Lena”',
            `Straight talk: this is the trip pilots save for. The ticket is $${SW.careerAlps.RULE.price}, there and back, and your gliders ride along.`,
            'Three launches, real cross-country, and if you earn it, three days of the Jungfrau Cup. Your home hills won’t run away. Buy the ticket any morning: it’s on the map of where to fly.'
          );
          rest[0].html = SW.careerAlpsUi.POSTCARD;
          return [second, ...rest];
        },
        alpsHello: () =>
          SW.career.alpsOf().trips > 1
            ? says('lena', 'You came back! Your bed is where you left it, and the Eiger too. What do we fly today?')
            : says(
                'lena',
                'Grüezi! I am Lena. Breathe first. Everybody forgets that. That is the Jungfrau in front of you: 13,642 feet.',
                'You run down this meadow, and then the wall of the valley drops away under you. The landing field is by the cable car station at Stechelberg.',
                'Things are bigger here than they look. What seems near is three miles away, so keep your height and always know which field you can reach.',
                'Start with my small tasks: TASKS. A few of them, and I take you to Männlichen, under the north face. And look around: the more places you find, the higher we go.'
              ),
        alpsRidge: () =>
          says(
            'lena',
            'Good flying. Now you are ready for Männlichen, the ridge between the two valleys. From there you go under the north face of the Eiger.',
            'You land on the other side, at Grund by Grindelwald. Pick the launch in the morning, under SITE.'
          ),
        alpsSummit: () =>
          says(
            'lena',
            'You know this valley almost as well as I do now. So: the Schilthorn. The summit, 9,700 feet.',
            'It is short and stony, and there is nearly 7,000 feet of air under it. Run like you mean it. It is under SITE.'
          ),
        alpsCup: () =>
          says(
            'lena',
            `${SW.careerAlps.CUP.name}! Three days, a launch and a course each day: Mürren, Männlichen, Schilthorn. Your best flight of each day counts.`,
            `Eleven of us fly it. Greg is coming over too. $${SW.careerAlps.CUP.entry} to enter, and $${fmtN(SW.careerAlps.CUP.prize[0])} for the winner. On a Litespeed or a T3 you fly the open class.`,
            'I have won it twice, and I will not go easy on you. Enter under EVENTS.'
          ),
        sport3: () =>
          dusty(
            `${C.SPORT_CLASS.flights} flights and ${C.SPORT_CLASS.air} hours, man. You’re ready for more wing than a Falcon.`,
            'You can buy the Sport 3 and the Gecko now. Used ones are on the office wall.'
          ),
        open: () =>
          says(
            'greg',
            `${C.OPEN_CLASS.flights} flights and ${C.OPEN_CLASS.air} hours. You’re ready for a topless glider.`,
            'The shop sells you the Litespeed and the T3 now. Either one flies the open class, and loops.'
          ),
        h1: () =>
          says(
            'dusty',
            'Duuude. You launched, you flew straight, you landed on your feet. That’s an H1. Officially. I’m kinda emotional.',
            'Next up is the big hill, where we learn to turn. Bring water.'
          ),
        gift: () =>
          dusty(
            'Dude. You’re done with school. The club had an old Falcon in the rafters, and now it’s yours. Free.',
            `She’s bagged out and bare, so she flies like the rental. Sell her whenever you like, $${C.sellPrice('usedFalcon')} toward something newer.`,
            'Break her and it’s your bill. The school’s Falcon is still there for you, and you can’t total that one.'
          ),
        tow: () => {
          const [low, high] = C.TOWS;
          return jordan(
            'Hi, I’m Jordan. I run the aerotows down in the field. Five flights in, so the tug will take you now.',
            `$${low.price} gets you ${fmtN(low.ft)} ft over launch. $${high.price} gets you ${fmtN(high.ft)} ft over the field. More air, more time to find a thermal.`,
            'Press AEROTOW at the set-up area. It goes on any flying day, and on north and south days it’s the only way up.',
            'Height the tug gives you doesn’t count for tasks. What you climb after the release does.'
          );
        },
        ten: () => {
          const [, early, late] = C.LIMITS;
          return dusty(
            `Dude! ${C.TEN_AT} mountain flights. I’m so proud I could cry into my sandwich. Let me tell you how things work now.`,
            `Launch till ${SW.day.text(late.to)}, or from ${SW.day.text(17)} till dark, in up to ${late.wind} mph. Midday air still takes all your own gear.`,
            `Next up: ${C.FREE_AT} flights, and the wind and the clock are your call. A Wingman Weekend comes at ${C.WEEKEND_AT}.`,
            'Big one: get your own harness, and someday a wing that isn’t baggy. Your own stuff flies better, and it opens up midday.',
            'And work a shift now and then, man. Odd jobs buy wings. No shame in a rake.'
          );
        },
        thermals: () =>
          dusty(
            'Once you’re away from the mountain, don’t beeline for the field. Fly around, look around. If you’re lucky there’s some lift out there.',
            'Thermals are bubbles of warm air going up off sunny ground, from about 11. Look for young clouds, circling birds, a wing that lifts.',
            'Feel one? Turn toward the wing that lifted and keep circling. If it quits, ease the circle over to where it was strongest.',
            'Dead serious: don’t get above the ridge without a parachute. And you can’t buy one till you have your own harness.'
          ),
        vario: () =>
          dusty(
            `${C.VARIO_AT} flights! Time to get a vario, man. It beeps when you’re going up, faster when it’s better. Your butt only tells you so much.`,
            `It’s $${C.PRICE.vario} under the porch. There’s a fancy one with a thermal assistant for $${C.PRICE.nav}, when you’re feeling rich.`
          ),
        h2: () =>
          dusty(
            'That’s your H2, friend. Novice pilot. Turns, speed, the whole enchilada.',
            'Which means tomorrow... the mountain. Sleep good.'
          ),
        mountain: () => [
          ...dusty(
            C.progress().seen.rated
              ? 'Okay. You’ve got a rating, so you’re signed off for the whole day up here. A quick word about our mountain.'
              : 'Okay. Mountain. Deep breath. Same glider, same you, just way more air underneath.',
            'Launch: wings level, nose a little down, wind coming up the ramp. Run hard and keep running till she takes you.',
            `For your first ${SW.career.GUIDE_FLIGHTS} flights we’ll give you a hand getting to the LZ. I’ll take the bar after launch and fly you over there.`,
            'At the red house by the field I let go. From there you set up your own approach, man. Under 300 ft, the markers help.',
            'Want the whole flight to yourself? From your fifth one, just say so.',
            'Read the windsock and streamers before you’re low. You always land into the wind.'
          ),
          ...dusty('On the ramp, tap to run. If it says NOSE HIGH, hold the bar in till it quits complaining.'),
          {
            who: 'dusty',
            text: 'Later, when you fly the whole approach yourself, you can lose extra height in a box. Start at the windsock, pass the houseline, New England Road and the creek, then head back to the windsock.',
            html: SW.careerCards.PATTERN
          },
          {
            who: 'dusty',
            text: 'Then the landing. Downwind: fly with the wind, past your spot. Base: turn across. Final: into the wind, straight at it.',
            html: SW.careerCards.CIRCUIT
          },
          {
            who: 'dusty',
            text: 'When to go downwind? On rental gear, watch the red hill. When you’re down about level with its top, leave the box and head in.',
            html: SW.careerCards.ANGLES
          },
          {
            who: 'dusty',
            text: 'Keep an eye on the angle down to your spot. Staring straight down? Too high, go longer. Way out flat? Low, turn now. About 45 degrees behind you, turn base.',
            html: SW.careerCards.ANGLES
          },
          ...dusty('Fly final fast and level, sit up, level off just over the grass, and push all the way out. That’s the whole trip.')
        ],
        aero: () =>
          says(
            'joe',
            'Nice flying. I’m Joe. I run the aerobatics crew, if anybody actually runs it.',
            'Aerobatics is trading speed for height and back. Start with a wingover: pull in for speed, roll into a turn, then push out so she climbs.',
            'At the top she goes slow and light, swings over the low wingtip and dives out. That dive gives you your speed back. Then roll the other way.',
            'Straight talk: this is riskier than anything you’ve done. Hang up there with the wings level and she stalls, and the dive eats height fast.',
            'So do it high, clear of the ridge and everybody else. Never low. Get it wrong near the ground and you’re hurt, or buying tubes.',
            'One wingover and a safe landing. It’s on your task list and pays aero recognition. No rush, stay in one piece.'
          ),
        monkey: () =>
          says(
            'joe',
            'Three wingovers in one flight! Okay, you’re ready for something advanced. It’s called the monkey bar.',
            'Let go of the base tube, grab the down tubes and plant both feet on the bar. Hang there like a monkey.',
            'You give up most of your control. You only get slow, flat rolls, and you can pull in or push out for a second at most.',
            'Standing up there is a lot of drag, so you drop about twice as fast. And every bump throws you around. Try it on a calm day first.',
            'The longer you hold it, the more it’s worth, and it’s worth the most close to things. Start high anyway. Crash out of it and you get nothing.',
            `Get prone again before you land. ${matchMedia('(pointer:coarse)').matches ? 'The MONKEY BAR button puts you up there, and back.' : 'M puts you up there, and M again brings you back. On a controller, tap Y.'}`
          ),
        hgap: () =>
          says(
            'greg',
            'Welcome to Henson’s. Greg here. The Tree Toppers brief every new pilot, so give me a minute.',
            'The ramp faces north-west. Anything from west round to north will do. 5 to 10 mph is lovely, and 20 is the limit.',
            'The ridge is short. Stay near launch and well out in front. As the wind picks up, the gap to the north sucks air through: less lift, more headwind.',
            'No lift on the ridge? Fly out over the foothills. They set off thermals all day, and the field is an easy glide behind them.',
            'It’s a big field with two mown strips. The long one down the middle is flat. The short one by Davis Loop climbs toward launch: aim short, it sinks there.',
            'The big windsock tells you the wind. If the streamers say something else, believe the one nearest your spot.',
            'Power lines: a big one past the end of the short strip, and tall poles along Henson Gap Road. The fenced bowl over the road is for emergencies.',
            'Pack up by the road, not on the strips. And from noon to four it gets rowdy. Go early or late till you know the place.'
          ),
        weekend: () =>
          says(
            'willie',
            'Name’s Willie. I run the events round here. Thirty flights, so you’re ready for Wingman Weekend.',
            'Three days, ten other pilots, and only your best flight of each day counts. Landing near the bullseye is worth a lot of points.',
            'On a Falcon you score for time in the air. On a Sport 3 you fly a task. All ten fly the same glider as you.',
            'Bring your own Falcon or Sport 3, pod, full face helmet and parachute. You’ll get a mentor. Everyone earns XC recognition.',
            `Sign up under EVENTS${SW.vanHome.on() ? ' on your phone' : ''}. It comes back every four days until the competitions take you, less often after. Between flights you can work and repair.`
          ),
        xc: () =>
          says(
            'greg',
            'Greg. I fly cross-country. Been watching your tracklogs. So far the landing field has been your whole world, hasn’t it?',
            'Cross-country is leaving it behind. Climb, glide, climb again, and go as far as the day lets you.',
            'Landing out is what buys you that freedom. So from now on it costs you no XC recognition. The ride home is still yours to pay.',
            'Pick an open field, check the wind, and land into it. Flying over the ridge takes a parachute.',
            'First one: the training hills, 5 miles south-west. Left off launch, ride the ridge or thermals, get high, then glide out to them.'
          ),
        comps: () => [
          ...says('greg', 'You’ve got the XC bug now, and you’ve earned this: I want you in the sport class competition.'),
          ...says(
            'willie',
            `Willie again. XC comp: five days, a task a day, through the turnpoints to goal. Entry $100. Prizes $${C.PRIZE[0]}, $${C.PRIZE[1]} and $${C.PRIZE[2]}.`,
            `Every day you fly earns recognition for distance, airtime, height, goal and your place. With a Litespeed, open class is yours too. Enter under EVENTS${SW.vanHome.on() ? ' on your phone' : ''}.`
          )
        ]
      };
    return list[key] ? list[key]() : null;
  }

  function tasks(fresh) {
    const { xc, aero } = SW.career.look(),
      names = kind => fresh.filter(t => t.kind === kind).map(t => t.name),
      pages = [];
    const flew = names('aero'),
      went = names('xc');
    if (flew.length && aero >= JOE_AT) pages.push(...says('joe', `Ha! ${flew.join(' and ')}. The whole crew saw that. Nicely done.`));
    if (aero >= JOE_COMP_AT && once('joeSpot'))
      pages.push(
        ...says('joe', 'You’re one of us now. There’s no aero comp on the calendar yet, but when there is, your spot is saved. Stay sharp.')
      );
    if (went.length && xc >= SW.career.SPORT_AT && SW.career.look().seen.xc)
      pages.push(...says('greg', `${went.join(' and ')}, done. That’s real cross-country flying. Keep reading the sky.`));
    return pages;
  }

  // Dusty, the first time you stand at the set-up area for a whole day: how the day and your launch hours work
  function daySystem() {
    const C = SW.career,
      l = C.limits(),
      evening = SW.day.text(C.MIDDAY[1]),
      [, second, third] = C.LIMITS,
      n = C.look().flights + 1;
    return dusty(
      'Welcome to a whole day on the mountain. The clock runs from dawn to dusk, and the air changes with it. Check the report before the ramp.',
      l
        ? `New pilots fly the mellow air. For flight ${n}, launch before ${SW.day.text(l.to)} or from ${evening} on, in up to ${l.wind} mph.`
        : `No more limits for you. Midday still takes your own glider, pod, full face helmet and parachute.`,
      `It opens up as you fly: until ${SW.day.text(second.to)} after ${C.LIMITS[0].flights} flights, ${SW.day.text(third.to)} after ${second.flights}, any time after ${third.flights}.`,
      SW.vanHome.on()
        ? 'Shut out? Get some work in, or rest till evening. You do both in your van, parked right here.'
        : 'Shut out? Get some work in, or rest till evening. SPEED UP THE DAY passes the time, and END THE DAY is your night’s sleep.',
      `The ride back up takes an hour, so you can fly more than once. WORK pays $${C.WAGE.odd} an hour, and every day you fly pays $${C.DAILY.odd} on top.`
    );
  }

  /* ---------- Roxy, in a Wingman Weekend. All she knows is the report (modes/forecast.js), which can be wrong ---------- */
  const MORNING_TO = 11, // the hour from which a flight is no early one
    GOOD_MPH = 18, // more wind than this is too much
    BEHIND_MPH = 2, // from behind...
    CROSS_MPH = 6.7, // ...or across, this much and nobody launches (sim/day-wind.js launchable)
    LIGHT_MPH = 3; // under this, which way it blows is not worth a word
  // Why not to launch in the wind of an hour of the report: a key of WHY, or ''
  function badWind(h) {
    if (h.mph > GOOD_MPH) return 'strong';
    if (h.mph < SW.forecast.CALM) return '';
    const a = (h.from * Math.PI) / 180;
    if (h.mph * Math.cos(a) <= -BEHIND_MPH) return 'back';
    return Math.abs(h.mph * Math.sin(a)) >= CROSS_MPH ? 'cross' : '';
  }
  const WHY = {
    back: 'it’s over the back. You’d be running downwind, never get flying speed and drop off the ramp.',
    cross: 'too much cross wind. It lifts a wing on your run and swings you toward the trees.',
    strong: 'it’s blowing too hard. You can’t hold the wing on the ramp, and it can push you back over the mountain.'
  };
  // The hours of each kind of bad wind, in words: [[kind, '11:00 AM to 2:00 PM']]
  function badTimes(hours) {
    const spans = {};
    for (const h of hours) {
      const kind = badWind(h);
      if (!kind) continue;
      const list = (spans[kind] = spans[kind] || []),
        last = list[list.length - 1];
      if (last && last[1] === h.hour) last[1]++;
      else list.push([h.hour, h.hour + 1]);
    }
    return Object.entries(spans).map(([kind, list]) => [
      kind,
      list.map(([a, b]) => `${SW.day.text(a)} to ${SW.day.text(b)}`).join(' and ')
    ]);
  }
  // The day in a few lines: morning, afternoon and evening, and clouds that shut out the sun
  function breakdown(report) {
    const part = (hour, name) => {
      const h = report.find(q => q.hour === hour);
      if (!h) return '';
      const a = Math.abs(h.from),
        way = h.mph < LIGHT_MPH ? '' : a <= 30 ? ' up the ramp' : a >= 100 ? ' over the back' : ' across';
      return `${name} ${tempWords(h.temp)}, ${h.mph} mph${way}.`;
    };
    const shut = report.find(h => h.hour >= 11 && h.cloud >= 90);
    return [
      `Here’s today. ${[part(9, 'Morning:'), part(14, 'Afternoon:'), part(18, 'Evening:')].filter(Boolean).join(' ')}`,
      ...(shut ? [`Clouds cover the sky around ${SW.day.text(shut.hour)}. Once the sun’s gone, the air goes dead.`] : [])
    ];
  }
  function wingDay() {
    if (!once(`wingDay${SW.career.look().day}`)) return [];
    const report = SW.fullDay.forecast(),
      left = report.filter(h => h.hour >= Math.floor(SW.day.hour)),
      good = left.filter(h => !badWind(h)),
      hello = once('roxy')
        ? says('roxy', "Hi, I'm Roxy. Willie paired us up for the weekend. I'll tell you when I'd fly, and what I see after each flight.")
        : [];
    // The early flight is for a landing on the board, so nothing here about lift
    const early = good.find(h => h.hour >= 8 && h.hour < MORNING_TO),
      later = good.filter(h => h.hour >= (early ? MORNING_TO : Math.floor(SW.day.hour))),
      glass = later.find(h => h.lift === SW.forecast.GLASS),
      best = later.reduce((b, h) => (h.lift < SW.forecast.GLASS && (!b || h.lift > b.lift) ? h : b), null),
      plan = [];
    if (early)
      plan.push(
        `Go early first, around ${SW.day.text(early.hour)}. ${early.mph <= 8 ? 'Calm and easy.' : 'It’s manageable then.'} Only your best flight counts, so get a good landing on the board before anything else.`
      );
    else if (SW.day.hour < MORNING_TO) plan.push('No good early launch in the report today, so don’t force one. Wait for it.');
    if (glass)
      plan.push(
        `${early ? 'Then go back up' : 'I’d go'} for the glass-off, around ${SW.day.text(glass.hour)}. Smooth evening lift along the ridge: that’s your shot at a long one.`
      );
    else if (best)
      plan.push(
        `No glass-off in the report. ${early ? 'For a second go' : 'I’d fly'} around ${SW.day.text(best.hour)}${best.lift ? `, when it calls the lift ${SW.forecast.LIFT[best.lift]}` : ', and make the landing count'}.`
      );
    if (!good.length) plan.push('The report has nothing friendly left today. Watch the windsock, and don’t force it.');
    const bad = badTimes(left).map(([kind, when]) => `Don’t launch ${when}: ${WHY[kind]}`);
    return [
      ...hello,
      ...says('roxy', ...breakdown(report), ...plan, ...bad, 'The report can be wrong, so check the windsock before you run.')
    ];
  }
  /* ---------- Dusty, before a weather day of a new career (modes/career-weather.js) ---------- */
  function weatherDay(skipTo) {
    const C = SW.career,
      day = SW.careerWeather.today();
    if (!day || C.look().wxDone[day.key] || !once(`wx:${day.key}:${C.look().day}`)) return [];
    const l = C.limits() || day,
      till = SW.day.text(l.to),
      evening = SW.day.text(C.MIDDAY[1]),
      spell = SW.fullDay.weather().spells[0],
      side = spell && spell.aim < 0 ? 'left' : 'right',
      loan = C.look().kit.chute ? [] : ['School’s lending you a reserve for today, so you’re covered if you get above the top.'];
    const words = {
      ridge: () => {
        once('ridge'); // (not to be told again)
        return [
          'New one today, man: ridge soaring. The wind hits the mountain and has to go up. Fly along the face, out front, and it can hold you up.',
          `The wind builds all day, so the good stuff for you is after ${evening}. Turn away from the mountain, never toward it.`,
          'Meet someone head on? Whoever has the mountain on their left turns out. Look before every turn.',
          'When you’re sinking toward the top of the red hill, head for the field.',
          ...loan
        ];
      },
      cross: () => [
        `First new kind of air, man, and an easy one: a light crosswind from your ${side}. It’ll nudge your ${side} wing up on the ramp.`,
        `Hold that wing a touch low, run hard and straight, and once you’re off, point a little ${side} to hold your line.`,
        'It’s across the field too. Get your wings level before the flare, even if you’re pointed a bit off your track.'
      ],
      thermals: () => [
        `First real thermals, dude. Gentle ones. The sun gets them going about 11, and today you’re signed off till ${till} on whatever you fly.`,
        'Feel a wing lift? Turn toward it and keep circling. Lose it, widen out and feel around. Stay where you can reach the field.',
        ...loan
      ],
      glass: () => [
        'Glass-off tonight. When the sun gets low the whole valley breathes out, and the air goes smooth and lifty along the ridge.',
        'It comes about 6. Fly along the face in front of the mountain, and be on the ground before dark.',
        'You keep the bar the whole flight tonight, so save some height to reach the field.',
        ...loan
      ],
      bumpy: () => [
        `Bumpier day, man. The air’s got some shove in it, and you’re signed off till ${till} to go feel it.`,
        'Keep a little extra speed and relaxed hands. Let the small stuff go and catch the big ones early.',
        'Fly your final faster than usual. The field’s lumpy too: wings level, then flare.',
        ...loan
      ]
    };
    const pages = dusty(...words[day.key]());
    // (too early in the day for it: he can skip the clock there)
    if (skipTo && SW.day.hour < day.at - 0.25)
      Object.assign(pages[pages.length - 1], {
        button: `SKIP TO ${SW.day.text(day.at)}`,
        act: () => skipTo(day.at),
        other: ['I’LL WAIT']
      });
    return pages;
  }

  // As you get to the set-up area: the first day with ridge lift that you may launch in, and a glass-off while you still hear about those from him
  function today(skipTo) {
    const lesson = weatherDay(skipTo);
    if (SW.careerWeather.today()) return lesson; // (that says it all)
    const C = SW.career,
      s = C.look(),
      l = C.limits(),
      may = SW.forecast
        .truth()
        .filter(
          h =>
            h.hour >= Math.floor(SW.day.hour) &&
            h.mph <= (l ? l.wind : 18) &&
            (!l || h.hour < l.to || h.hour >= 17) &&
            (h.hour < 12 || h.hour >= 17 || C.fullKit())
        ),
      pages = [],
      // (a new career hears of these on their weather day, in its order: modes/career-weather.js)
      toCome = key => s.flights < C.FREE_AT && !s.wxDone[key];
    if (!toCome('ridge') && may.some(h => h.hour >= 10 && h.mph >= 7 && Math.abs(h.from) <= 45) && once('ridge'))
      pages.push(
        ...dusty(
          'Hey, it’s ridge soarable today! The wind hits the mountain and has to go up. Fly along the face in that air and you can stay up.',
          `Stay out front, and turn away from the mountain, never toward it. Behind the ridge the air tumbles.${s.kit.chute ? '' : ' No parachute, so stay below the top.'}`,
          'Rules of the air: flying straight at someone? Whoever has the mountain on their left turns out. Look before every turn.'
        )
      );
    if (
      !toCome('glass') &&
      s.flights >= C.TEN_AT &&
      s.flights < C.FREE_AT &&
      !s.glassFlown &&
      may.some(h => h.lift === SW.forecast.GLASS) &&
      once(`glass${s.day}`)
    )
      pages.push(
        ...dusty(
          'Glass-off coming this evening, dude. Smooth, buttery air along the mountain, about 6 till dark. You should totally go fly it.'
        )
      );
    return pages;
  }
  // After a flight that ended outside the landing field: said once
  function landOut() {
    return once('landOut')
      ? dusty(
          'So you landed out. You’re OK, cool. But strange fields hide wires, fences, ditches and slopes, and help is a long walk off.',
          'Till you’re ready for real cross-country flying, stay where you can reach the LZ. When in doubt, head home early.'
        )
      : [];
  }
  function wingFlight(r, at) {
    const W = SW.wingman;
    if (r.where === 'INJURED' || r.where === 'CRASHED')
      return says(
        'roxy',
        'You okay? A broken landing scores nothing. Tomorrow: set up early, fly final straight and fast, and flare once.'
      );
    if (r.where === 'NOT LANDED') return says('roxy', 'A flight only scores a landing if you land it. Bring it home next time.');
    const land =
      r.land >= W.RINGS[0][1]
        ? 'And a bullseye. I have nothing to teach you there.'
        : r.land > W.SAFE
          ? 'Nice spot landing. The middle is worth 40, so plan your final a little tighter.'
          : 'There’s up to 40 points on the target. Do your last turn so final points right at the bullseye.';
    if (at < MORNING_TO)
      return says('roxy', `That’s ${r.pts} points on the board before lunch. Now you can go again later with nothing to lose.`, land);
    const fly = r.what.endsWith('min')
      ? r.fly >= W.AIR_MOST
        ? 'A full hour. Maximum air points, beautiful.'
        : `${r.what} up, a point a minute. When it beeps, circle and stay with it. No lift? Work the ridge.`
      : r.what === 'whole task'
        ? 'Whole task! That’s every flying point there is.'
        : `You made ${r.what}. Climb higher before you glide off, and leave a thermal only when you can reach the next.`;
    return says('roxy', fly, land);
  }
  // From the fifth mountain flight: who flies to the field? pick(true): you do, all of it
  function solo(pick) {
    const [page] = dusty('You’re getting it, man. Want the bar from launch to landing now? Or I keep flying you over to the field.');
    return [{ ...page, button: 'I’LL FLY IT', act: () => pick(true), other: ['FLY ME OVER', () => pick(false)] }];
  }
  // A maker signs you, after your first decent flight
  function sponsor(maker) {
    const C = SW.career;
    return says(
      'willie',
      `Hey! The ${maker} rep watched that flight and wants you flying their wings. I told them you’re all right.`,
      `Every flight on a ${maker} glider that ends safely pays a little now. Fly longer, higher, farther and cleaner, get known, and it pays more. Never over $${C.SPONSOR.most}.`
    );
  }
  // After the prize giving of the Jungfrau Cup. place: yours
  function cupOver(place) {
    return says(
      'lena',
      place === 1
        ? 'You beat me. In my own valley! I am very angry and very proud. Your name goes on the wall of the hut, next to mine.'
        : place <= 3
          ? 'On the podium, in your first mountains. Do you know how many pilots come here for years for that?'
          : 'You finished the Jungfrau Cup. All three launches, in front of the biggest wall in the Alps. That stays with you.',
      `Stay as long as you like. The next Cup is in a week. When you miss your own hills, the way home is under SITE.`
    );
  }
  // The van you live in, the first day you wake up in it
  const van = () =>
    dusty(
      'Nice van, dude. That’s home now: bed, stove, radio, your whole life on wheels.',
      'Sort the day out in there: weather, work, sleep, tasks, your gliders. Then step outside and just fly. The door’s open at any hour.'
    );
  return {
    cupOver,
    towLesson,
    van,
    afterTow,
    solo,
    sponsor,
    brief,
    school,
    afterFlight,
    hill,
    card,
    tasks,
    daySystem,
    today,
    landOut,
    wingDay,
    wingFlight,
    JOE_AT
  };
})();
