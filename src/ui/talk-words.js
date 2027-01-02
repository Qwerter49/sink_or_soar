/* What the people of career mode say (the card: ui/talk.js). Dusty, the laid back hill instructor: what a novice (H1, H2) learns, a little at a time
   before the lesson that needs it, what he thought of the flight, and the mountain. Willie runs the events, Roxy is your mentor in a Wingman Weekend,
   Joe leads the aerobatics crew, Greg flies cross-country, Jordan runs the aerotows. A page is one short screen of words: keep it under about 200 letters.
     SW.talkWords.brief(n, glider)  Dusty before lesson n of modes/lessons.js, the first time: pages, or []
     SW.talkWords.heard(key), once(key)   was it said already? once(): true the first time, and then it was
     SW.talkWords.hill(sentence)    Dusty after a flight at the hills
     SW.talkWords.today(skipTo)     Dusty at the set-up area: a weather day of a new career, the first ridge soarable day, a glass-off
     SW.talkWords.morning(skipTo), radio(skipTo), outside(pick)   in the van: as you wake up, before the report, as you step out. One page each, mostly
     SW.talkWords.suki(what, off)   Suki after a landing, from flight 11 on: her bet ('hello'), and when you won it ('beaten')
     SW.talkWords.landOut()         Dusty after the first landing outside the field
     SW.talkWords.card(key)         the pages of a career card that a person tells (CARDS in modes/career.js), or null
     SW.talkWords.tasks(fresh)      Joe and Greg, after tasks done for the first time: [{ name, kind }]
     SW.talkWords.towLesson()       Jordan before the first aerotow: pages, or []. afterTow(why, tows): a word after one of the first few
     SW.talkWords.daySystem()       Dusty at the first whole day: the clock and your launch hours, in other words for a pilot with a rating
     SW.talkWords.wingDay()         Roxy before a day of the weekend: the weather, when to fly and when not to
     SW.talkWords.wingFlight(r, at) Roxy after a flight of it: r is SW.wingman.yours(), at is the hour it was launched
   Uses: modes/career.js, modes/wingman.js, modes/full-day.js, modes/forecast.js, sim/day.js, ui/career-cards.js, app/shared.js.
   Used by: ui/career-ui.js, ui/menus.js. */
'use strict';
SW.talkWords = (() => {
  const JOE_AT = 10, // aero recognition from which Joe comes to say well done (a first wingover)...
    JOE_COMP_AT = 200, // ...and talks about aero comps; Greg from the recognition that opens the sport comps (modes/career.js SPORT_AT)
    says = (who, ...texts) => texts.map(text => ({ who, text })),
    dusty = (...t) => says('dusty', ...t);

  // Heard once: in the career's own save, or outside it in the game's store
  const saved = () => SW.career.on() || !!store.get('career'),
    others = () => (store.get('talk') || '').split(','),
    heard = key => (saved() ? !!SW.career.look().seen[key] : others().includes(key));
  function once(key) {
    if (heard(key)) return false;
    if (saved()) SW.career.readCard(key);
    else store.set('talk', [...others(), key].join(','));
    return true;
  }

  // By the lesson's number in modes/lessons.js LESSONS
  // One short card before a lesson; how to do it he says as you fly it (HILL in ui/flight-talk.js). In career mode the card before it says it: TOLD
  const HI = "Heyyy, I'm Dusty. ",
    TOLD = ['welcome', 'h1'];
  const BRIEF = [
    HI + 'First one: run, fly straight and land on your feet. I’ll talk you through it in the air.',
    'Big hill! Breathe. Fly straight at the middle barrel, the one with the marker, and land before it.',
    'Turns now. Ninety degrees to the left, past the trees, and land facing the barrel.',
    'Ninety to the right this time. Get turning early, nice and smooth.',
    'The S turn: left, hold it, then right, and land facing that barrel. It’s like dancing, man.'
  ];
  function brief(n) {
    if (!BRIEF[n] || !once(`brief:${SW.lessons.LESSONS[n].name}`)) return [];
    return TOLD[n] && heard(TOLD[n]) ? [] : dusty(BRIEF[n]);
  }
  // Before a morning at school on the mountain (f: SW.career.next()): one short card
  function school(f) {
    if (!once(`school ${f.glider} ${f.upright ? 'upright' : 'prone'}`)) return [];
    return dusty(
      f.glider !== 'alpha'
        ? 'Meet the Falcon! She’s quicker than the Alpha, so let her slow down before you flare. In the field, on your feet.'
        : f.upright
          ? 'The Alpha, upright, in the apron. Land in the field, on your feet.'
          : 'The Alpha again, but prone. I take you to the red house, and this time the approach is yours too.'
    );
  }
  /* ---------- What he says as you fly your first mountain flights (ui/flight-talk.js picks the moment) ---------- */
  // His mountain card was just read: from now on the rest is said in the air. The card before the first school flight is that one.
  function startTour() {
    const C = SW.career,
      f = C.next();
    C.readCard('tour');
    if (f.site === 'lookout' && !f.daily && f.upright) once(`school ${f.glider} upright`);
  }
  // One small card in the air: { text, leg: 0 downwind, 1 base, 2 final, none: not about the landing pattern }
  function flight(id) {
    const way = SW.controlsCard.way(), // 'touch', 'tilt', 'keys', 'pad' or 'twin'
      tap = way === 'keys' ? 'press Space' : way === 'pad' || way === 'twin' ? 'press A' : 'tap the screen';
    return {
      launch: {
        text: `The launch is yours. Wings level, nose a little down, ${tap}, and run till she takes you. Then I’ll fly us to the LZ, the landing field. Your job: land safely.`
      },
      mine: { text: 'Nice launch! I’ve got the bar now. Enjoy the view. You get it back for the landing.' },
      downwind: { leg: 0, text: 'Downwind: we fly with the wind, past the field. The arrows on the ground show the way.' },
      base: { leg: 1, text: 'Base: we turn across, behind the field.' },
      final: { leg: 2, text: 'Final: into the wind, down the middle of the field. Hands ready, the landing is yours.' },
      land: { leg: 2, text: 'You’ve got the glider! Wings level. Just over the grass, push all the way out.' },
      yours: {
        leg: 0,
        text: 'The approach is yours this time! Go to the LZ and land safely. Downwind first: with the wind. Follow the arrows.'
      },
      yourBase: { leg: 1, text: 'Base: turn across, behind the field. Too low? Cut the corner.' },
      yourFinal: {
        leg: 2,
        text: `Final: into the wind. Anywhere in the field is good. Under 50 ft, ${tap} to sit up. Just over the grass, push all the way out.`
      },
      // (to who flies it all)
      safe: { text: 'Whatever else you do up here: get to the LZ with height to spare, and land safely. Anywhere in the field is good.' },
      // At the training hills
      hRun: { text: `Wings level, ${tap}, and keep running till she lifts you. Does it say NOSE HIGH? Hold the bar in.` },
      hBar: { text: 'You’re flying! Bar in: faster. Bar out: slower. Gentle, man.' },
      hFlare: { text: 'Just over the grass, push all the way out. Land on your feet!' },
      hLean: { text: 'To turn, don’t twist the bar: move your body where you wanna go. Shift back, and she levels.' },
      hDrift: { text: 'Straight at the barrel. Drifting off? A tiny lean back, early.' },
      hSpeed: { text: 'A slow wing is a lazy wing. Before you lean left, pull in a touch.' },
      hLeft: { text: 'Now left! She sinks more in a turn. Don’t push out, just ride it.' },
      hLevel: { text: 'There’s your barrel. Wings level, then land.' },
      hRight: { text: 'Turn right now. And be level before you’re low.' },
      hFirst: { text: 'Pull in, lean left and hold it a second.' },
      hThen: { text: 'Now right! Rolling over takes a while. Level, then flare.' },
      box: { text: 'Too high for downwind? Circle the field in a box first: windsock, houses, road, creek. Then follow the arrows.' }
    }[id];
  }
  // Suki, who started a little before you: a bet on your next landing, and when you won it. off: ft from the target you landed
  function suki(what, off) {
    const { SUKI_FT } = SW.careerTasks;
    return what === 'hello'
      ? says(
          'suki',
          'Hi! I’m Suki. I’m new too! I saw you land, and it looked SO good. I write all of mine in my notebook.',
          `Today I got ${SUKI_FT} ft from the target. My best ever! Bet you can’t land closer. If you do, I owe you $10. I’ll be watching!`
        )
      : what === 'beaten'
        ? says(
            'suki',
            `${off} ft! That’s closer than me! Here’s your $10. I’m writing it all down. And I’m going to practice, so watch out!`
          )
        : [];
  }
  // After one of the first mountain flights, if the landing went wrong (on your feet, the results say it all)
  const DOWN_WORDS = {
    tree: 'Trees don’t move, man. Stay high over them and keep the field in front of you.',
    crash: 'Rough one. Shake it off. Slow down your thinking and set up earlier.',
    out: 'You landed outside the field. When in doubt, head for the field early and box it there.',
    flop: 'Belly flop. Wait till you’re just over the grass, then push all the way, like you mean it.',
    wheels: 'Rolled in safe. To stand it up, push all the way out right as the glider slows over the grass.'
  };
  function afterFlight(state, landKind, landedOut) {
    const how = state === 'crashed' ? (S.hitTree ? 'tree' : 'crash') : state !== 'landed' ? null : landedOut ? 'out' : landKind;
    return DOWN_WORDS[how] && once(`down ${how}`) ? dusty(DOWN_WORDS[how]) : []; // (each said once in a career)
  }
  const hill = sentence => (sentence ? dusty(sentence) : []);

  /* ---------- Jordan: aerotows (src/sim/aerotow.js). Said before the first tow of a career, and a word after the first few ---------- */
  const jordan = (...t) => says('jordan', ...t);
  function towLesson() {
    if (!once('towLesson')) return [];
    const pages = jordan(
      'Right, your first tow. You sit on a little cart, and the Dragonfly pulls us down the field. Tap when you’re ready to go.',
      'On the cart, do nothing clever. Wings level and leave the bar alone. It flies off by itself. Push out early and you drop back hard.',
      'In the air your job is height: keep the tug on the horizon. Climbing above it? Pull in a little. Sinking below it? Ease out. Small moves, early.',
      'Side to side, the rope does most of it. If you do drift, lean back toward the tug, gently. Too far out, too high or too low, and the tug pilot drops the rope.',
      'Turns: the tug circles left, and the rope pulls you round. Just don’t roll yourself to the outside.',
      'RELEASE ROPE at the bottom lets go of the tug; so does Space, or A on a controller. It counts down the feet to your height. Tapping the picture won’t do it. If I wave on the way up, there’s lift there.',
      'At your height I rock my wings and the button turns red: release. Still on the rope ten seconds later, and I drop you.'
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
        ? 'That was a lockout. The moment you drift off, lean back toward the tug and hold it till you swing in. Waiting is what gets you.'
        : /^TOO HIGH/.test(why)
          ? 'You ballooned up over the tug. When it starts to drop below the horizon, pull in a little and hold it there.'
          : /^TOO LOW/.test(why)
            ? 'You got down under the tug. Ease the bar out early, before it has climbed away from you.'
            : /TUG PILOT/.test(why)
              ? 'You hung on till I dropped you. When I rock my wings, press RELEASE yourself.'
              : 'Clean release. That height is yours to use: go looking for lift while you have plenty of air under you.'
    );
  }

  // Did Willie tell you about this already? (he says who he is the first time only)
  const met = key => (key === 'sponsor' ? !!SW.career.look().sponsor : !!SW.career.look().seen[key]);
  function card(key) {
    const C = SW.career,
      list = {
        welcome: () =>
          dusty(
            'Morning! You start down here on the grass. Help out a bit, and lessons and gear are free. First one: run, fly straight, land on your feet. I’ll talk you through it in the air.'
          ),
        free: () =>
          dusty(
            `${C.FREE_AT} flights! No more limits on wind or hour, man. It’s your call now. Midday still takes all your own gear.`,
            'Your tasks are all open too, and count on every flight. Five good pilots fly midday, from 12:30. Watch who climbs, and where.'
          ),
        promoted: () =>
          dusty(
            `The school wants you instructing at the training hills, dude, like me. $${C.DAILY.hill} for every day you fly now, and work pays $${C.WAGE.hill} an hour.`
          ),
        rio: () => {
          const [first, card, last] = says(
            'dusty',
            'Dude, mail. From Rio! Bia, my old wing buddy. I told her you fly a real glider now.',
            '“Run off our ramp in the forest and land on the beach. Water is warm. Come! Bia”',
            `$${SW.careerRio.RULE.price}, there and back, gliders on board. Buy the ticket any morning: it’s on the map of where to fly.`
          );
          card.html = SW.careerRioUi.POSTCARD;
          return [first, card, last];
        },
        moab: () => {
          const [first, card, last] = says(
            'dusty',
            'Another postcard, dude. Red dust came out of it. Cody flies the desert at Moab, and heard what you fly now.',
            '“Got a cliff here they call Antichrist. No ramp, no trees, big air. Bring a real wing, no Falcons. Cody”',
            `$${SW.careerMoab.RULE.price}, there and back. Buy the ticket any morning: it’s on the map of where to fly.`
          );
          card.html = SW.careerMoabUi.POSTCARD;
          return [first, card, last];
        },
        valle: () => {
          const [first, card, last] = says(
            'willie',
            'This one came to the meet office, but it’s for you. Lupe teaches in Valle de Bravo, Mexico, and reads our results.',
            '“Winter at home? Here it is thermals and pine woods. Fly with us, and if you are quick, race with us. Lupe”',
            `That’s the ${SW.careerValle.CUP.name}, the big one of the winter. The ticket is $${SW.careerValle.RULE.price}, there and back: it’s on the map of where to fly.`
          );
          card.html = SW.careerValleUi.POSTCARD;
          return [first, card, last];
        },
        valleRace: () => {
          const { CUP } = SW.careerValle;
          return says(
            'lupe',
            `Now you know our air. So: the ${CUP.name}! Three days from this launch, a task a day, each longer than the last. Your best flight of the day counts.`,
            `Eleven of us fly it. Greg, Bia and Cody are coming too. $${CUP.entry} to enter, $${fmtN(CUP.prize[0])} for the winner. On a Litespeed or a T3 you fly the open class.`,
            'Get high before you leave a climb, and keep height for the last ridge before the lake. Enter under EVENTS.'
          );
        },
        dolomites: () => {
          const [first, card, last] = says(
            'greg',
            'I have something for you that I keep for pilots who have put in the hours. Nives guides in the Dolomites, in Italy, and she asked who is ready.',
            '“Bon dì! Here you fly between walls of rock a mile high, and in the evening they turn pink. I keep you a place on Col Rodella. Nives”',
            `I flew there once and still dream of it. The ticket is $${SW.careerDolomites.RULE.price}, there and back: it’s on the map of where to fly.`
          );
          card.html = SW.careerDolomitesUi.POSTCARD;
          return [first, card, last];
        },
        doloEast: () =>
          says(
            'nives',
            'You know my valley now. Time to cross the mountains: Duca d’Aosta, over Cortina, right under the walls of the Tofane.',
            'That slope looks to the east, so the sun leaves it early. Best is around noon. You pick the launch before your first flight, under SITE.'
          ),
        doloDone: () =>
          says(
            'nives',
            'The whole Fassa tour! Sassolungo, Vajolet, the Marmolada, the Sella, and home for supper. Some pilots here wait years for that day.',
            'Nobody gives a cup for it. But tonight, at the hut, everybody will want to hear it. Stay as long as you like.'
          ),
        moabDone: () =>
          says(
            'cody',
            'Cliff to town! That’s the flight we all talk about out here. Stay as long as you like. The way home is under SITE.'
          ),
        rioRun: () =>
          says(
            'bia',
            'You came back from Rocinha! Then you are ready for our big one, the Christ Run.',
            'Rocinha, Leblon, turn at the statue and home to the beach. Leave Leblon high: the next climb is far. It is under TASKS.'
          ),
        rioDone: () =>
          says('bia', 'To the Christ and back! Pilots here wait years for that day. Stay as long as you like. The way home is under SITE.'),
        alps: () => {
          const [, second, ...rest] = says(
            'greg',
            '',
            'A postcard came for you. From Switzerland. Lena, a friend of mine from Mürren. I may have told her about you.',
            '“Greg says you fly well. Here you run off a ramp at 6,300 feet, over a lake, and still look UP at the mountains. Come and see. There is a bed. Lena”',
            `Straight talk: this is the trip pilots save for. The ticket is $${SW.careerAlps.RULE.price}, there and back, and your gliders ride along.`,
            'Four launches, real cross-country, and if you earn it, three days of the Jungfrau Cup. Your home hills won’t run away. Buy the ticket any morning: it’s on the map of where to fly.'
          );
          rest[0].html = SW.careerAlpsUi.POSTCARD;
          return [second, ...rest];
        },
        alpsNieder: () =>
          says(
            'lena',
            'Good that you are back in the air. We have a new main launch now: the Niederhorn, a real hang gliding ramp over Lake Thun.',
            'You land at Lehn, by the lake. It is under SITE in the morning, and the launches you know stay open.'
          ),
        alpsWall: () =>
          says(
            'lena',
            'Good, the ramp and the lake you know now. Time for my home: Mürren, a meadow on the wall over the Lauterbrunnen valley.',
            'The Jungfrau stands straight ahead of you there. You land at Stechelberg, at the foot of the wall. Pick the launch in the morning, under SITE.'
          ),
        alpsRidge: () =>
          says(
            'lena',
            'Good flying. Now you are ready for Männlichen, the ridge between the two valleys. From there you go under the north face of the Eiger.',
            'You land on the other side, at Grund by Grindelwald. It is under SITE.'
          ),
        alpsSummit: () =>
          says(
            'lena',
            'You know these mountains almost as well as I do now. So: the Schilthorn. The summit, 9,700 feet.',
            'It is short and stony, and there is nearly 7,000 feet of air under it. Run like you mean it. It is under SITE.'
          ),
        alpsCup: () =>
          says(
            'lena',
            `${SW.careerAlps.CUP.name}! Three days, a launch and a course each day: the Niederhorn first, then two of the others. Your best flight of each day counts.`,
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
            'Duuude. You landed on your feet. That’s an H1! Next, the big hill: straight at the middle barrel, the one with the marker, and land before it.'
          ),
        // The evening after the school's last flight; you wake up in the van
        debrief: () => {
          const { flights, air } = C.look();
          return dusty(
            `That’s school done, dude! ${flights} mountain flights, ${SW.fullDay.inAir(air)} in the air, and every launch and landing was yours. I’m proud of you.`,
            'There’s a van by launch for you to live in. From tomorrow you pick when you fly, and how often. Crash early tonight. Cya in the morning!'
          );
        },
        gift: () =>
          dusty(
            `The club had an old Falcon in the rafters, dude, and now it’s yours. Free. She’s bagged out, but she flies. The school’s Falcon stays too, and you can’t total that one.`
          ),
        tow: () =>
          jordan(
            'Hi, I’m Jordan. I run the aerotows down in the field, on any flying day. Only what you climb after the release counts for tasks, not the height the tug gives you.'
          ),
        spot: () =>
          dusty(
            'You get down safe now, dude. So let’s talk spot landings! From your next flight there’s a target in the LZ, white and red rings. Landing right on it means you can land anywhere.',
            'Fly the same downwind, base and final every time, and point final at the rings. Came up short? Turn base sooner. Went long? Turn later. And safe beats close: if it looks wrong, forget the target and just land.'
          ),
        ten: () => {
          const [, , late] = C.LIMITS;
          return dusty(
            `${C.TEN_AT} mountain flights, dude! You launch till ${SW.day.text(late.to)} now, or from ${SW.day.text(17)} till dark, in up to ${late.wind} mph. At ${C.FREE_AT} flights the wind and the clock are your call.`,
            'Work a shift now and then and get your own harness. Your own stuff flies better, and it opens up midday.'
          );
        },
        thermals: () =>
          dusty(
            'Looking for thermals? Young clouds, circling birds, a wing that lifts. And dead serious: don’t get above the ridge without a parachute. For that you need your own harness first.'
          ),
        vario: () =>
          dusty(
            `Time to get a vario, man. It beeps when you’re going up, faster when it’s better. $${C.PRICE.vario} under the office porch, or $${C.PRICE.nav} for the one with a thermal assistant.`
          ),
        h2: () => dusty('That’s your H2, friend. Novice pilot! Which means tomorrow... the mountain. Sleep good.'),
        aero: () =>
          says(
            'joe',
            'I’m Joe. I run the aerobatics crew, if anybody actually runs it. Start with a wingover: pull in for speed, roll into a turn, then push out so she climbs.',
            'At the top she goes slow, swings over the low wingtip and dives out. That dive gives you your speed back. Then roll the other way.',
            'Do it high, clear of the ridge and everybody else. Hang up there with the wings level and she stalls. One wingover and a safe landing: it’s on your task list.'
          ),
        monkey: () =>
          says(
            'joe',
            'Three wingovers in one flight! You’re ready for the monkey bar. Let go of the base tube, grab the down tubes and plant both feet on the bar.',
            'You drop twice as fast and only get slow, flat rolls. The longer you hold it, and the closer to things, the more it’s worth. Crash out of it and you get nothing.',
            `Start high, on a calm day, and get prone again before you land. ${matchMedia('(pointer:coarse)').matches ? 'The MONKEY BAR button puts you up there, and back.' : 'M puts you up there, and M again brings you back. On a controller, tap Y.'}`
          ),
        dayTasks: () =>
          dusty(
            'There’s always something to fly for in here. A task pays a little and gets you known, and with enough XC recognition they ask you to the comps. Have a look before you go out.'
          ),
        dayRest: () =>
          dusty(
            `Flying and work take energy. Breakfast, a nap or a night gives it back. The day’s clock only runs outside. Done? Turn in here, and a day you flew on pays $${C.DAILY.odd}.`
          ),
        weekend: () =>
          says(
            'willie',
            `${met('sponsor') ? 'Willie again. You’re' : 'Name’s Willie. I run the events round here, and you’re'} ready for Wingman Weekend. Three days, ten other pilots, and only your best flight of each day counts.`,
            'Bring your own Falcon or Sport 3, pod, full face helmet and parachute. You’ll get a mentor, and everyone earns XC recognition. Sign up under EVENTS.'
          ),
        xc: () =>
          says(
            'greg',
            'Greg. I fly cross-country: climb, glide, climb again, and go as far as the day lets you. From now on landing out costs you no XC recognition, just the ride home.',
            'First one: the training hills, 5 miles south-west. Left off launch, get high, then glide out to them. Pick an open field and land into the wind.'
          ),
        comps: () =>
          says(
            'willie',
            ...(met('sponsor') || met('weekend') ? [] : ['Name’s Willie. I run the events round here.']),
            SW.tour.on()
              ? `Greg wants you on the Tour: ${SW.tour.STOPS.sport.length} comps a season, a task a day through the turnpoints to goal. The next one waits for you. Enter under EVENTS.`
              : `Greg wants you in the sport class competition: five days, a task a day, through the turnpoints to goal. Entry $100, first prize $${C.PRIZE[0]}. With a Litespeed, open class is yours too. Enter under EVENTS.`
          )
      };
    return list[key] ? list[key]() : null;
  }

  function tasks(fresh) {
    const { xc, aero } = SW.career.look(),
      names = kind => fresh.filter(t => t.kind === kind).map(t => t.name),
      pages = [];
    const flew = names('aero'),
      went = names('xc');
    if (flew.length && aero >= JOE_AT && SW.career.look().seen.aero)
      pages.push(...says('joe', `Ha! ${flew.join(' and ')}. The whole crew saw that. Nicely done.`));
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
      evening = SW.day.text(C.MIDDAY[1]);
    if (C.ratedNew())
      return dusty(
        l
          ? `Hear this every morning. Calm early, thermals around midday, smooth by evening. For now you launch before ${SW.day.text(l.to)} or from ${evening} on, in up to ${l.wind} mph. Shut out? SPEED UP THE DAY, or nap.`
          : `Hear this first every morning. Calm early, thermals around midday, smooth again in the evening. Any hour is fine with your gear. Not good yet? Hold SPEED UP THE DAY outside, or nap.`
      );
    return dusty(
      l
        ? `New pilots fly the mellow air: launch before ${SW.day.text(l.to)} or from ${evening} on, in up to ${l.wind} mph. It opens up as you fly. Shut out? Work, or rest till evening.`
        : `No limits for you, man. Midday still takes your own glider, pod, full face helmet and parachute.`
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
  const roxy = () =>
    once('roxy')
      ? says('roxy', "Hi, I'm Roxy. Willie paired us up for the weekend. I'll tell you when I'd fly, and what I see after each flight.")
      : [];
  function wingDay() {
    if (!once(`wingDay${SW.career.look().day}`)) return [];
    const report = SW.fullDay.forecast(),
      left = report.filter(h => h.hour >= Math.floor(SW.day.hour)),
      good = left.filter(h => !badWind(h)),
      hello = roxy();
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
    // (in the van: her plan and what to stay away from, over the report that has the rest)
    if (SW.vanHome.on()) return says('roxy', ...plan, ...(bad.length ? [bad.join(' ')] : []));
    return [
      ...hello,
      ...says('roxy', ...breakdown(report), ...plan, ...bad, 'The report can be wrong, so check the windsock before you run.')
    ];
  }
  /* ---------- Dusty, before a weather day of a new career (modes/career-weather.js) ---------- */
  const lessonDay = () => {
    const day = SW.careerWeather.today();
    return day && !SW.career.look().wxDone[day.key] ? day : null;
  };
  function lesson(day) {
    const C = SW.career;
    const l = C.limits() || day,
      till = SW.day.text(l.to),
      evening = SW.day.text(C.MIDDAY[1]),
      spell = SW.fullDay.weather().spells[0],
      side = spell && spell.aim < 0 ? 'left' : 'right',
      loan = C.look().kit.chute ? '' : ' The school lends you a reserve for it.';
    // What is new, and how to fly it
    const words = {
      ridge: () => {
        once('ridge'); // (not to be told again)
        return [
          `New one today, man: ridge soaring. The wind hits the mountain, goes up and holds you up. It builds all day, so the good stuff for you is after ${evening}.${loan}`,
          'Fly along the face, out front, and always turn away from the mountain. Head on? Whoever has the mountain on their left turns out. Down at the top of the red hill, head for the field.'
        ];
      },
      cross: () => [
        `First new kind of air, man, and an easy one: a light crosswind from your ${side}.`,
        `Crosswind from your ${side}: hold that wing a touch low, run hard and straight, then point a little ${side} to hold your line. At the field, wings level before the flare.`
      ],
      thermals: () => {
        // (at Lookout there is a house thermal over each of the two little hills: world/worlds/lookout.js)
        const hills = worldKey === 'lookout';
        return [
          `First real thermals today, dude. Gentle ones, from about 11.${hills ? ' There’s always one over each of the two little hills on the way down to the field, left and right.' : ''} You’re signed off till ${till} on whatever you fly.${loan}`,
          `${hills ? 'Head for a hill. ' : ''}Feel a wing lift? Turn toward it and keep circling. Lose it, widen out and feel around. Stay where you can reach the field.`
        ];
      },
      glass: () => [
        `Glass-off tonight. When the sun gets low, about 6, the air goes smooth and lifty along the ridge.${loan}`,
        'Fly along the face in front of the mountain. You keep the bar the whole flight tonight, so save some height for the field, and be down before dark.'
      ],
      bumpy: () => [
        `Bumpier day, man. The air’s got some shove in it, and you’re signed off till ${till} to go feel it.${loan}`,
        'Keep a little extra speed and relaxed hands. Fly your final faster than usual, and get the wings level before you flare.'
      ]
    };
    return words[day.key]();
  }
  // The news of the day. In the van only what is new; how to fly it comes as you step out (outside())
  function weatherDay(skipTo) {
    const day = lessonDay();
    if (!day || !once(`wx:${day.key}:${SW.career.look().day}`)) return [];
    const words = lesson(day);
    // The bumpier day: time for a glider of your own, said once, to who still flies the school's or the first one they were given
    if (day.key === 'bumpy' && SW.career.firstWingOnly() && once('upgradeTip'))
      words[0] += ' And dude, it’s time you moved up from that tired old Falcon. Get yourself a better glider in the SHOP.';
    const pages = dusty(...(SW.vanHome.on() ? words.slice(0, 1) : words));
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
    if (SW.careerWeather.today() || SW.career.abroad()) return lesson; // (that says it all; and Dusty stays at home when you travel)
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
          'It’s ridge soarable today! Fly along the face, out front, and the wind holds you up. Always turn away from the mountain. Head on? Whoever has the mountain on their left turns out.'
        )
      );
    else if (
      !toCome('glass') &&
      s.flights >= C.TEN_AT &&
      s.flights < C.FREE_AT &&
      !s.glassFlown &&
      may.some(h => h.lift === SW.forecast.GLASS) &&
      once(`glass${s.day}`)
    )
      pages.push(...dusty('Glass-off coming this evening, dude. Smooth, buttery air along the mountain, about 6 till dark.'));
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
      `${met('weekend') || met('comps') ? 'Hey!' : 'Hey! I’m Willie, I run the events round here.'} The ${maker} rep watched that flight and wants you flying their wings. I told them you’re all right.`,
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
  // ...and of the El Peñón Classic Race
  function raceOver(place) {
    return says(
      'lupe',
      place === 1
        ? 'You won the Classic! On our mountain! Here the winner buys the tacos, so bring your money.'
        : place <= 3
          ? 'On the podium of the Classic. My students will ask me how you did that, and I will tell them you listened to me.'
          : 'Three days, three tasks, and you are still smiling. That is how everybody here started.',
      'Stay as long as you like. The next race is in a week, and the way home is under SITE.'
    );
  }
  /* ---------- In the van (ui/van-home.js) ---------- */
  // As you wake up in it: one page, if there is anything
  function morning(skipTo) {
    if (SW.career.event() === 'wing') return roxy();
    if (once('van'))
      return dusty(
        'Nice van, dude. This is home now. Have a look around! A red dot means there’s something new at that thing, so tap it. Then go out and fly, as often as you like till dark.'
      );
    return today(skipTo).slice(0, 1);
  }
  // Before the weather report, once a day at most
  const radio = skipTo => (SW.career.event() === 'wing' ? wingDay() : today(skipTo).slice(0, 1));
  // As you step out: how to fly the day's new weather, else who takes the bar
  function outside(pick) {
    const C = SW.career,
      s = C.look(),
      day = lessonDay();
    if (day && once(`wxOut:${day.key}:${s.day}`)) return dusty(lesson(day)[1]);
    return C.soloChoice() && s.flew && !s.seen.solo ? solo(pick) : [];
  }
  return {
    heard,
    once,
    cupOver,
    raceOver,
    towLesson,
    morning,
    radio,
    outside,
    afterTow,
    solo,
    sponsor,
    brief,
    school,
    startTour,
    flight,
    afterFlight,
    suki,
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
