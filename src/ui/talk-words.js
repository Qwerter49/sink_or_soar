/* What the people of career mode say (the card: ui/talk.js). Dusty, the laid back hill instructor: what a novice (H1, H2) learns, a little at a time
   before the lesson that needs it, what he thought of the flight, and the mountain. Willie runs the events, Roxy is your mentor in a Wingman Weekend,
   Joe leads the aerobatics crew, Greg flies cross-country. A page is one short screen of words: keep it under about 200 letters.
     SW.talkWords.brief(n, glider)  Dusty before lesson n of modes/lessons.js, the first time: pages, or []
     SW.talkWords.hill(sentence)    Dusty after a flight at the hills
     SW.talkWords.today()           Dusty at the set-up area: the first ridge soarable day, a glass-off
     SW.talkWords.landOut()         Dusty after the first landing outside the field
     SW.talkWords.card(key)         the pages of a career card that a person tells (CARDS in modes/career.js), or null
     SW.talkWords.tasks(fresh)      Joe and Greg, after tasks done for the first time: [{ name, kind }]
     SW.talkWords.wingDay()         Roxy before a day of the weekend: when to fly
     SW.talkWords.wingFlight(r)     Roxy after a flight of it: r is SW.wingman.yours()
   Uses: modes/career.js, modes/wingman.js, modes/full-day.js, modes/forecast.js, sim/day.js, ui/career-cards.js (the box pattern), app/shared.js.
   Used by: ui/career-ui.js, ui/menus.js. */
'use strict';
SW.talkWords = (() => {
  const JOE_AT = 60, // aero recognition from which Joe comes to say well done...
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
  const BRIEF = [
    [
      "Heyyy, I'm Dusty. No rush, the hill's been here a while. The bar is your whole conversation with the glider.",
      'Tap to run when you’re ready. If it says NOSE HIGH down there, hold the bar in till it quits complaining.',
      'Pull it in and you speed up and drop the nose. Push it out and you slow down and the nose comes up. Gentle, man.',
      'First one: run with the wings level and let her lift you. Just above the grass, push all the way out. That’s the flare. Land on your feet.'
    ],
    [
      'Little breeze today. Feel that? Wind up the slope means you’re flying sooner and landing slower. Nature’s doing you a solid.',
      'Same deal as before: wings level, hands soft, push out right over the grass.'
    ],
    [
      'Big hill! Breathe. The marker shows the barrel you want. Now, turning: you don’t twist the bar, you move your body toward where you wanna go. The wing banks, and then it turns.',
      'To stop turning, shift back the other way till the wings are level. Today just go straight at the middle barrel. Tiny corrections, early.'
    ],
    [
      'Here’s the secret about speed, dude: a slow wing is a lazy wing. Near its slowest it hardly rolls at all.',
      'So pull in a touch first, then lean left. Level your wings when you’re pointed at the barrel, not after. Land facing it.'
    ],
    ['Same groove, other side. Pull in a little, weight right, look at your barrel. Then ease back to level and let her glide.'],
    [
      'Ninety degrees to the left, past the trees. That’s a longer turn, so start once you’re clear of the trees and keep that bit of speed on.',
      'In a turn the wing works harder and sinks a bit more. Don’t push out to stop it. Just ride it, then level.'
    ],
    ['Ninety to the right. Get turning early, nice and smooth, and be level before you’re low. Wings level near the ground, always.'],
    [
      'The S turn. Left, hold it, then right. Rolling from one bank to the other takes a while, so it needs speed.',
      'Pull in, lean left, count one, lean right. Level, then flare. It’s like dancing, man.'
    ],
    [
      'Last one. Pull in and feel her go: more wind noise, more sink, and way snappier in the roll. That speed is your control on approach.',
      'Hold it a few seconds, then let the bar out and bleed it off before you flare. Too much, too low, and you plow.'
    ]
  ];
  function brief(n) {
    return once(`brief${n}`) ? dusty(...(BRIEF[n] || [])) : [];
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
            'I’ll fly you out and line you up on downwind. At 150 ft above the ground, you have the bar. Follow the DOWNWIND, BASE and FINAL markers on your first three flights on this wing.'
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

  function card(key) {
    const C = SW.career,
      list = {
        h1: () =>
          says(
            'dusty',
            'Duuude. You launched, you flew straight, you landed on your feet. That’s an H1. Officially. I’m kinda emotional.',
            'Next up is the big hill, where we learn to turn. Bring water.'
          ),
        ten: () => {
          const [, early, late] = C.LIMITS;
          return dusty(
            `Dude! ${C.TEN_AT} mountain flights. I’m so proud I could cry into my sandwich. Let me tell you how things work now.`,
            `Launch till ${SW.day.text(late.to)}, or from ${SW.day.text(17)} till dark, in up to ${late.wind} mph. Midday air still takes all your own gear.`,
            `Next up: ${C.FREE_AT} flights, and the wind and the clock are your call. A Wingman Weekend comes at ${C.WEEKEND_AT}.`,
            'Big one: get your own glider and your own harness. The school’s Falcon is baggy. Your own stuff flies better, and it opens up midday.',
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
            `It’s $${C.PRICE.vario} in the shop. There’s a fancy one with a thermal assistant for $${C.PRICE.nav}, when you’re feeling rich.`
          ),
        h2: () =>
          dusty(
            'That’s your H2, friend. Novice pilot. Turns, speed, the whole enchilada.',
            'Which means tomorrow... the mountain. Sleep good.'
          ),
        mountain: () => [
          ...dusty(
            'Okay. Mountain. Deep breath. Same glider, same you, just way more air underneath.',
            'Launch: wings level, nose a little down, wind coming up the ramp. Run hard and keep running till she takes you.',
            'I\u2019ll take the bar after launch. Watch for the red house just before the field. That\u2019s where we start slowing things down.',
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
            'Nice flying. Ever been upside down? I’m Joe. I run the aerobatics crew, if anybody actually runs it.',
            'We want you trying wingovers with us. Aero tasks are in your list now. They earn aero recognition. Impress me.'
          ),
        weekend: () =>
          says(
            'willie',
            'Name’s Willie. I run the events round here. Thirty flights, so you’re ready for Wingman Weekend.',
            'Three days, ten other pilots, and only your best flight of each day counts. Landing near the bullseye is worth a lot of points.',
            'On a Falcon you score for time in the air. On a Sport 3 you fly a task. All ten fly the same glider as you.',
            'Bring your own Falcon or Sport 3, pod, full face helmet and parachute. You’ll get a mentor. Everyone earns XC recognition.',
            'Sign up under EVENTS. It comes back every four days until the competitions take you, less often after. Between flights you can work and repair.'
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
            'Every day you fly earns recognition for distance, airtime, height, goal and your place. With a Litespeed, open class is yours too. Enter under EVENTS.'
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

  /* The hour of the report with the best lift that can be launched in: not much wind, and not from behind the ramp */
  function bestHour() {
    const good = SW.fullDay
      .forecast()
      .filter(h => h.hour >= Math.floor(SW.day.hour) && h.mph <= 18 && (h.mph < SW.forecast.CALM || Math.abs(h.from) < 70));
    const lift = h => (h.lift === SW.forecast.GLASS ? 1.5 : h.lift);
    return good.reduce((best, h) => (!best || lift(h) > lift(best) ? h : best), null);
  }
  function wingDay() {
    if (!once(`wingDay${SW.career.look().day}`)) return [];
    const h = bestHour(),
      hello = once('roxy')
        ? says('roxy', "Hi, I'm Roxy. Willie paired us up for the weekend. I'll tell you when I'd fly, and what I see after each flight.")
        : [];
    if (!h) return [...hello, ...says('roxy', 'The report has nothing friendly left today. Watch the windsock, and don’t force it.')];
    const at = SW.day.text(h.hour),
      lift = SW.forecast.LIFT[h.lift];
    return [
      ...hello,
      ...says(
        'roxy',
        h.lift
          ? `I'd launch around ${at}. The report calls the lift ${lift} then, wind about ${h.mph} mph. It can be wrong, so watch the birds too.`
          : `No real lift in the report. I'd go around ${at}, about ${h.mph} mph of wind, and put everything into the landing.`
      )
    ];
  }
  // As you get to the set-up area: the first day with ridge lift that you may launch in, and a glass-off while you still hear about those from him
  function today() {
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
      pages = [];
    if (may.some(h => h.hour >= 10 && h.mph >= 7 && Math.abs(h.from) <= 45) && once('ridge'))
      pages.push(
        ...dusty(
          'Hey, it’s ridge soarable today! The wind hits the mountain and has to go up. Fly along the face in that air and you can stay up.',
          `Stay out front, and turn away from the mountain, never toward it. Behind the ridge the air tumbles.${s.kit.chute ? '' : ' No parachute, so stay below the top.'}`,
          'Rules of the air: flying straight at someone? Whoever has the mountain on their left turns out. Look before every turn.'
        )
      );
    if (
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
  function wingFlight(r) {
    const W = SW.wingman;
    if (r.where === 'INJURED' || r.where === 'CRASHED')
      return says(
        'roxy',
        'You okay? A broken landing scores nothing. Tomorrow: set up early, fly final straight and fast, and flare once.'
      );
    if (r.where === 'NOT LANDED') return says('roxy', 'A flight only scores a landing if you land it. Bring it home next time.');
    const fly = r.what.endsWith('min')
        ? r.fly >= W.AIR_MOST
          ? 'A full hour. Maximum air points, beautiful.'
          : `${r.what} up, a point a minute. When it beeps, circle and stay with it. No lift? Work the ridge.`
        : r.what === 'whole task'
          ? 'Whole task! That’s every flying point there is.'
          : `You made ${r.what}. Climb higher before you glide off, and leave a thermal only when you can reach the next.`,
      land =
        r.land >= W.RINGS[0][1]
          ? 'And a bullseye. I have nothing to teach you there.'
          : r.land > W.SAFE
            ? 'Nice spot landing. The middle is worth 40, so plan your final a little tighter.'
            : 'There’s up to 40 points on the target. Do your last turn so final points right at the bullseye.';
    return says('roxy', fly, land);
  }
  return { brief, school, afterFlight, hill, card, tasks, today, landOut, wingDay, wingFlight, JOE_AT };
})();
