/* Career mode's cards: the words you read on the way (WORDS), the drawing of the box pattern, and the odd jobs with their pictures (JOBS).
     SW.careerCards.get(key)   { tag, title, html, button } of a card. When each one is due: CARDS in src/modes/career.js
     SW.careerCards.job()      a job by chance: { doing, svg }; job(true): one of a hill instructor's; gig(key): a big one, { name, doing, svg }
   To add a job: a line in JOBS, with a picture of 320 x 180 on the lawn that scene() draws.
   Uses: modes/career.js (limits, prices), sim/day.js.   Used by: ui/career-ui.js. */
'use strict';
SW.careerCards = (() => {
  const p = (...lines) => lines.map(t => `<p class="lede">${t}</p>`).join(''),
    list = (...lines) => `<ul class="ccList">${lines.map(t => `<li>${t}</li>`).join('')}</ul>`,
    limit = i => SW.career.LIMITS[i];

  /* The landing field from above, the way you come to it from launch (launch at the bottom: east), as it lies in the game
     (src/world/worlds/lookout-lz.js): the box pattern in yellow, then the way in to land in white, here for a wind from the north (from the
     right). The drawing under the labels is laid out north up and turned a quarter. */
  const arrow = (id, color) =>
    `<marker id="${id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${color}"/></marker>`;
  const words = list =>
    `<g fill="#fff" font-family="Barlow Condensed,Arial Narrow,sans-serif" font-weight="700" font-size="15">${list
      .map(([x, y, t]) => `<text x="${x}" y="${y}">${t}</text>`)
      .join('')}</g>`;
  const picture = (w, h, label, what) =>
    `<svg class="ccMap" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}"><defs>${arrow('ccA', '#ffd23c')}${arrow('ccB', '#fff')}</defs>${what}</svg>`;
  const spot = (x, y) =>
    `<circle cx="${x}" cy="${y}" r="12" fill="#fff"/><circle cx="${x}" cy="${y}" r="8" fill="#d63a2f"/><circle cx="${x}" cy="${y}" r="4" fill="#fff"/>`;
  const PATTERN = picture(
    270,
    440,
    'The landing field from above, launch at the bottom: the box pattern goes from the windsock to the houseline, New England Road, the creek and back. Then downwind, base and final.',
    `<g transform="translate(270 0) rotate(90)"><rect width="440" height="270" fill="#35582f"/><rect x="142" y="8" width="150" height="254" rx="26" fill="#7fa650"/>
    <path d="M128 0V270M0 176Q70 158 128 182" stroke="#8d8f92" stroke-width="7" fill="none"/>
    <path d="M318 0Q302 70 322 130T312 270" stroke="#4f8791" stroke-width="9" fill="none"/>
    <g fill="#d8c9ae" stroke="#6b5b45">${[84, 100, 116, 132, 148].map(y => `<rect x="108" y="${y}" width="12" height="10"/>`).join('')}</g>
    ${spot(214, 104)}<path d="M262 112V92" stroke="#eee" stroke-width="3"/><path d="M262 92L268 112L258 110Z" fill="#ff7a1a"/>
    <g fill="none" stroke="#ffd23c" stroke-width="4" stroke-dasharray="9 5" marker-end="url(#ccA)"><path d="M252 88H136"/><path d="M118 96V186"/><path d="M128 200H304"/><path d="M314 190V96"/></g>
    <g fill="none" stroke="#fff" stroke-width="3" marker-end="url(#ccB)"><path d="M284 100V216"/><path d="M278 226H222"/><path d="M214 220V126"/></g></g>` +
      words([
        [180, 252, '1 WINDSOCK'],
        [118, 98, '2 HOUSELINE'],
        [6, 154, '3 NEW ENGLAND ROAD'],
        [130, 338, '4 CREEK'],
        [88, 300, 'DOWNWIND'],
        [8, 246, 'BASE'],
        [88, 208, 'FINAL'],
        [186, 424, 'FROM LAUNCH']
      ])
  );
  const CIRCUIT = picture(
    300,
    270,
    'Landing: downwind past the spot with the wind behind you, base across, final into the wind to the spot.',
    `<rect width="300" height="270" fill="#7fa650"/>${spot(110, 90)}
    <g fill="none" stroke="#fff" stroke-width="4" marker-end="url(#ccB)"><path d="M215 50V220"/><path d="M208 232H122"/><path d="M110 224V110"/></g>
    <path d="M40 30V100" stroke="#ffd23c" stroke-width="5" marker-end="url(#ccA)"/>` +
      words([
        [20, 22, 'WIND'],
        [222, 140, '1 DOWNWIND'],
        [138, 256, '2 BASE'],
        [46, 165, '3 FINAL'],
        [128, 94, 'YOUR SPOT']
      ])
  );
  const ANGLES = picture(
    320,
    200,
    'From the side: level with the top of the red hill, go downwind. A steep look down at your spot means you are high, a flat one that you are low.',
    `<rect width="320" height="200" fill="#8fbcd8"/><path d="M0 170H320V200H0Z" fill="#5f8a3c"/>
    <path d="M210 170Q262 40 320 110V170Z" fill="#35582f"/><path d="M247 92Q262 75 281 86Q265 94 247 92Z" fill="#b4532e"/>
    <path d="M20 82H262" stroke="#ffd23c" stroke-width="3" stroke-dasharray="8 6"/>
    <path d="M60 82L90 170" stroke="#fff" stroke-width="3"/><path d="M160 82L90 170" stroke="#fff" stroke-width="3" stroke-dasharray="4 4"/>
    <path d="M44 82L60 72L76 82L60 79Z M144 82L160 72L176 82L160 79Z" fill="#e0a526" stroke="#33486b" stroke-width="2"/>${spot(90, 170)}` +
      words([
        [20, 62, 'LEVEL WITH THE RED HILL'],
        [14, 130, 'STEEP'],
        [138, 130, 'ABOUT 45°'],
        [72, 196, 'YOUR SPOT']
      ])
  );
  // Asleep: a night sky over the hill
  const SLEEP = `<svg class="ccJob" viewBox="0 0 320 180" role="img" aria-label="Night"><rect width="320" height="180" fill="#1b2742"/><circle cx="250" cy="44" r="20" fill="#f4ecc2"/><circle cx="260" cy="38" r="17" fill="#1b2742"/>
    <g fill="#fff"><circle cx="30" cy="30" r="1.5"/><circle cx="80" cy="60" r="1"/><circle cx="130" cy="24" r="1.5"/><circle cx="180" cy="70" r="1"/><circle cx="295" cy="90" r="1.5"/><circle cx="52" cy="92" r="1"/></g>
    <path d="M0 140Q90 80 180 122T320 112V180H0Z" fill="#101a12"/><path d="M96 150L122 120L150 150Z" fill="#c8572d"/><text x="150" y="112" fill="#fff" font-size="22">z</text><text x="166" y="94" fill="#fff" font-size="28">Z</text></svg>`;

  const WORDS = {
    welcome: () => ({
      tag: 'CAREER',
      title: 'Welcome to WatchOut Flight Park',
      html: p(
        'Your career in free flight starts today, erm, tomorrow. Your lessons will begin at 7 AM tomorrow.',
        'Normally lessons cost money, but luckily for you there is work available at WatchOut! By taking odd jobs not only are your lessons and rental gear free, but you can also save up for your own gear.'
      ),
      button: 'SEE YOU AT 7'
    }),
    h1: () => ({
      tag: 'CONGRATULATIONS',
      title: 'You are an H1 pilot',
      html: p(
        'You have cleared the small hill: you can launch, fly straight and land on your feet. Next is the big hill, where you learn to turn.'
      ),
      button: 'TO THE BIG HILL'
    }),
    h2: () => ({
      tag: 'CONGRATULATIONS',
      title: 'You are an H2 pilot',
      html: p('You have cleared the big hill. That makes you a novice pilot, and it means one thing: tomorrow you fly off the mountain.'),
      button: 'TO THE MOUNTAIN'
    }),
    mountain: () => ({
      tag: 'FIRST MOUNTAIN FLIGHT',
      title: 'The whole flight',
      html:
        list(
          '<b>Launch.</b> Wings level, nose a little down, a light wind up the ramp. Run hard and keep running until the glider carries you. Pull in a little as you leave.',
          '<b>Flying.</b> Fly straight out, away from the hill, toward the field. Let the bar find its own place. In is faster, out is slower; never push far out up high.',
          '<b>The box pattern.</b> Too high over the field? Lose height in a box, always within reach of it: windsock, houseline, New England Road, creek, and back to the windsock.',
          '<b>Landing.</b> Read the wind first, from the windsock and the streamers: you land into it. Then downwind past the target, a turn onto base, a turn onto final. Fly final fast, wings level, sit upright, level off just over the grass, and push out all the way as the glider slows.'
        ) + PATTERN,
      button: 'READY'
    }),
    daily: () => ({
      tag: 'MOUNTAIN PILOT',
      title: 'Your first full day',
      html:
        p(
          'On your first five Falcon flights, Dusty flies you to downwind. Take control at 150 ft. The DOWNWIND, BASE and FINAL markers guide you on your first three.'
        ) +
        p(
          'From now on you start in the set-up area at dawn. Check the weather report, then head to the ramp when the wind is right. You can fly several times before dusk.'
        ) +
        list(
          `<b>Launch hours.</b> After ${limit(0).flights} mountain flights, launch before ${SW.day.text(limit(1).to)} or from ${SW.day.text(17)} on, in winds up to ${limit(1).wind} mph. Tasks earn recognition and money.`,
          '<b>Time.</b> Getting back up after a flight takes an hour. Hold SPEED UP THE DAY to wait for better conditions, or end the day to rest.',
          `<b>Work.</b> No good for flying? Take an odd job for $${SW.career.WAGE.odd} an hour. It takes hours of your day. On top of it you get $${SW.career.DAILY.odd} every day, work or no work. Now and then a big job comes up that pays more: take it soon, or it is gone.`,
          `<b>Energy.</b> A flight takes ${SW.career.ENERGY.flight}, and 1 more for every ${SW.career.ENERGY.per / 60} minutes in the air. An hour of work takes ${SW.career.ENERGY.work}. Tired pilots have slow hands, and below ${SW.career.ENERGY.flight} you can’t fly. A night gives back ${SW.career.REST.night}, sleeping in until noon ${SW.career.REST.sleep}, a day off all of it.`,
          `<b>Shop.</b> For now you fly the school's Falcon: baggy, and it sinks. Your own gear is more efficient, and midday air (${SW.day.text(12)} to ${SW.day.text(17)}) takes your own glider, a pod, a full face helmet and a parachute. Gliders you buy stay yours, up to ${SW.career.BOXES}: one for each storage box between the office and the shop. Click a box there to set its glider up. Fly the one you like, or sell one for half its price.`,
          '<b>Broken?</b> Fix it in the shop before you fly it again. A tree can cost you a tube, a torn sail or the whole glider, and a totaled one you have to replace. In a Wingman Weekend the school lends you its Falcon if yours is totaled, or you can’t pay to mend it.',
          `<b>Landing out</b> costs $${SW.career.RIDE} for the ride back. That, trees and a totaled glider also cost you recognition.`,
          '<b>Parachute.</b> Fly over the ridge without one and you are grounded until you buy one.'
        ),
      button: 'LET ME FLY'
    }),
    vario: () => ({
      tag: 'FLIGHT 11',
      title: 'Thermals, and a vario to find them',
      html:
        p(
          `Until now you flew by feel. A vario tells you whether you go up or down: $${SW.career.PRICE.vario} in the shop, or $${SW.career.PRICE.nav} for one with a thermal assistant, whose map shows where the lift was strongest. That one also circles up by itself once you have turned a full circle in a thermal. At first it often misses the core; it gets better with the hours you fly with it.`
        ) +
        list(
          '<b>It beeps</b> when you climb, faster the stronger the climb. A low drone means heavy sink: get out of there.',
          '<b>The bar</b> on the left of the screen shows the same. The yellow notch is the air itself.',
          '<b>Thermals</b> are bubbles of warm air. They begin about 11 AM over sunny ground. Look for young clouds, circling birds, and a wing that lifts.',
          '<b>When it beeps,</b> count two, then turn toward the wing that lifted and keep circling where it beeps most.'
        ) +
        p(
          `You can now launch until ${SW.day.text(limit(2).to)} and from ${SW.day.text(17)} on, in up to ${limit(2).wind} mph. Stay below the ridge unless you own a parachute.`
        ),
      button: 'GOOD TO KNOW'
    }),
    free: () => ({
      tag: 'TWENTY FLIGHTS',
      title: 'Any time of the day',
      html: p(
        'No more limits on the wind or the hour: it is your call now. Midday still takes all your own gear. Five good pilots fly then, from 12:30 on, most of them on better gliders: watch who climbs, and where.',
        'Your tasks are open too. All that are unlocked count on every flight, and each one you do opens more. Find them under TASKS.'
      ),
      button: 'MY CALL'
    }),
    aero: () => ({
      tag: 'THE AEROBATICS CREW',
      title: '“Nice flying. Ever been upside down?”',
      html: p(
        'Three pilots walk over from the ramp. They have watched you fly, and they want you to try wingovers with them.',
        'Aero tasks are now in your list. They earn aero recognition; cross-country and soaring tasks earn XC recognition.'
      ),
      button: 'I’M IN'
    }),
    weekend: () => ({
      tag: 'THIRTY FLIGHTS',
      title: 'Wingman Weekend',
      html: p(
        'Three days, ten other pilots, and your best flight of each day counts. You fly your own gear, so you need your own Falcon or Sport 3, a pod, a full face helmet and a parachute.',
        'Everyone who flies it gets XC recognition, more the higher you place. Win it, and you are in the sport class competitions. Enter under EVENTS.',
        'It comes back every four days until the competitions take you, and less often after that.',
        'Between flights you can work and repair your gear. All ten fly the same glider as you.'
      ),
      button: 'COUNT ME IN'
    }),
    comps: () => ({
      tag: 'YOU HAVE MADE A NAME',
      title: 'Competitions',
      html: p(
        `The sport class competitions take you now. Entry is $100. First place wins $${SW.career.PRIZE[0]}, second $${SW.career.PRIZE[1]} and third $${SW.career.PRIZE[2]}, and a lot of recognition.`,
        'Every day you fly also earns recognition: for the distance, airtime, height and goal of your flight, and for your place that day.',
        'With a Litespeed you can fly the open class too. Enter under EVENTS.'
      ),
      button: 'BRING IT ON'
    }),
    promoted: () => ({
      tag: `${SW.career.SENIOR.flights} FLIGHTS, ${SW.career.SENIOR.air} HOURS`,
      title: 'You are a hill instructor',
      html: p(
        `The school wants you at the training hills. From now on you get $${SW.career.DAILY.hill} every day, and work pays $${SW.career.WAGE.hill} an hour.`,
        'You also know enough for a faster glider: the shop now sells you the Sport 3 and the Litespeed.'
      ),
      button: 'I’LL TAKE IT'
    })
  };

  /* ---------- Odd jobs ---------- */
  const scene = (what, sky = '#a9d3ea') =>
    `<svg class="ccJob" viewBox="0 0 320 180" aria-hidden="true"><rect width="320" height="180" fill="${sky}"/><circle cx="270" cy="34" r="15" fill="#fff3b8"/>
    <path d="M0 98Q60 62 130 76T320 58V180H0Z" fill="#5f8a6c"/><path d="M0 122Q110 104 320 116V180H0Z" fill="#79a94f"/>${what}</svg>`;
  // A person: x, y the feet; a the arms as a path from the shoulder at (0,-34)
  const person = (x, y, shirt, arms, more = '') =>
    `<g transform="translate(${x} ${y})"><path d="M0 -22L-7 0M0 -22L7 0" stroke="#33486b" stroke-width="6" stroke-linecap="round"/><path d="M0 -38V-22" stroke="${shirt}" stroke-width="13" stroke-linecap="round"/>
    <path d="${arms}" stroke="#d9a57f" stroke-width="4" stroke-linecap="round" fill="none"/><circle cx="1" cy="-53" r="7.5" fill="#d9a57f"/><path d="M-7 -55Q1 -66 9 -55L15 -54" fill="#c8372d" stroke="#c8372d" stroke-width="2"/>${more}</g>`;
  const wheel = (x, y, r) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="#222"/><circle cx="${x}" cy="${y}" r="${r * 0.5}" fill="#f08a24"/>`;
  const JOBS = [
    {
      key: 'kubota',
      doing: 'You are driving the Kubota',
      svg: scene(
        `<path d="M232 128H300V146H232Z" fill="#8a6a44"/><path d="M240 128L292 112" stroke="#e8e8e8" stroke-width="9" stroke-linecap="round"/>${wheel(250, 150, 10)}${wheel(284, 150, 10)}<path d="M206 142H234" stroke="#333" stroke-width="4"/>
        ${person(166, 128, '#2f6f9f', 'M0 -34L-20 -26')}<path d="M96 108H150L156 132H206V146H92Z" fill="#f26a1b"/><path d="M146 110L138 92" stroke="#222" stroke-width="4"/><path d="M106 108V88" stroke="#333" stroke-width="5"/>${wheel(188, 142, 23)}${wheel(108, 150, 14)}`
      )
    },
    {
      key: 'weeds',
      doing: 'You are weed whacking around the ramp',
      svg: scene(
        `<path d="M200 170L300 108V170Z" fill="#a57c50"/><path d="M216 160V170M244 143V170M272 126V170" stroke="#6d4c2c" stroke-width="5"/>${person(110, 160, '#e0a526', 'M0 -34L20 -26L26 -18')}
        <path d="M100 138L172 160" stroke="#d13b2a" stroke-width="4"/><path d="M160 161H190" stroke="#222" stroke-width="4"/><path d="M164 154L158 140M174 152V136M184 154L192 142" stroke="#3f7a2c" stroke-width="3"/><path d="M196 170L202 150L208 170M176 172L180 158L186 172" fill="#4c8a35"/>`
      )
    },
    {
      key: 'mowing',
      doing: 'You are mowing the landing field',
      svg: scene(
        `<path d="M0 150H150V180H0Z" fill="#94c464"/><path d="M0 164H150" stroke="#86b558" stroke-width="7"/>${person(180, 134, '#7d4fa0', 'M0 -34L20 -28')}<path d="M150 134H214L226 148V160H150Z" fill="#2f9145"/><path d="M168 134V116" stroke="#222" stroke-width="7"/><path d="M204 134L200 108" stroke="#222" stroke-width="3"/>
        <path d="M172 158H208V166H172Z" fill="#d8c12a"/>${wheel(164, 158, 15)}${wheel(220, 162, 10)}<path d="M284 150V112" stroke="#ddd" stroke-width="3"/><path d="M284 112L312 118L284 124Z" fill="#ff7a1a"/>`
      )
    },
    {
      key: 'steps',
      doing: 'You are fixing the steps up to launch',
      svg: scene(
        `<path d="M130 172V154H168V136H206V118H244V100H320V172Z" fill="#b98d5c"/><path d="M130 154H170M168 136H208M206 118H246M244 100H320" stroke="#8a6238" stroke-width="6"/><path d="M160 129L204 122" stroke="#e3c08d" stroke-width="7"/>
        ${person(112, 172, '#c04a3a', 'M0 -34L22 -40L30 -54')}<path d="M138 120L150 108" stroke="#6b4a2a" stroke-width="4"/><path d="M144 104L156 114" stroke="#444" stroke-width="8"/>`
      )
    },
    {
      key: 'clubhouse',
      doing: 'You are painting the clubhouse',
      svg: scene(
        `<path d="M150 80H300V166H150Z" fill="#efe6cf"/><path d="M150 80H226V166H150Z" fill="#4f8fb8"/><path d="M138 82L225 42L312 82Z" fill="#7a3b2e"/><path d="M246 112H280V166H246Z" fill="#6d4c2c"/>${person(118, 168, '#e9e9e9', 'M0 -34L22 -46')}
        <path d="M140 122L156 108" stroke="#8a6238" stroke-width="4"/><path d="M150 98H162V114H150Z" fill="#4f8fb8"/><path d="M80 154H100V170H80Z" fill="#c9ccd0"/><path d="M80 154H100" stroke="#4f8fb8" stroke-width="5"/>`
      )
    },
    {
      key: 'truck',
      doing: 'You are loading gliders on the truck',
      svg: scene(
        `<path d="M150 124H290V150H150Z" fill="#c8372d"/><path d="M236 124L246 98H280L290 124Z" fill="#c8372d"/><path d="M250 122L256 104H276L281 122Z" fill="#cfe6f2"/><path d="M160 124V92M228 124V92" stroke="#333" stroke-width="4"/>
        <path d="M126 88H262" stroke="#2f6f9f" stroke-width="9" stroke-linecap="round"/><path d="M130 78H258" stroke="#e0a526" stroke-width="9" stroke-linecap="round"/><path d="M34 118H176" stroke="#7d4fa0" stroke-width="9" stroke-linecap="round"/>${wheel(178, 152, 14)}${wheel(266, 152, 14)}${person(84, 168, '#3d8b5a', 'M0 -34L8 -48')}`
      )
    }
  ];

  // Big jobs (GIGS in src/modes/career.js), by their key: name, doing, and pic: the key of the job in JOBS whose picture it has
  const GIGS = {
    fence: { name: 'Clear the farmer’s fence line', doing: 'You are clearing the fence line', pic: 'weeds' },
    clubhouse: { name: 'Paint the whole clubhouse', doing: 'You are painting the whole clubhouse', pic: 'clubhouse' },
    steps: { name: 'Build new steps up to launch', doing: 'You are building new steps', pic: 'steps' },
    truck: { name: 'Deliver gliders to another flight park', doing: 'You are delivering gliders', pic: 'truck' },
    festival: { name: 'Set up the field for a festival', doing: 'You are setting up for the festival', pic: 'kubota' }
  };
  // ...and what a hill instructor does
  const HILL = '<path d="M130 180Q210 96 320 92V180Z" fill="#6f9f45"/>',
    wing = (x, y) =>
      `<path d="M${x - 44} ${y + 10}L${x} ${y - 8}L${x + 44} ${y + 6}L${x} ${y + 4}Z" fill="#e0a526" stroke="#33486b" stroke-width="2"/>`;
  const HILL_JOBS = [
    {
      doing: 'You are teaching a first flight',
      svg: scene(
        `${HILL}${wing(214, 74)}<path d="M214 78L204 104H224Z" fill="none" stroke="#333" stroke-width="3"/>${person(214, 132, '#2f6f9f', 'M0 -34L-8 -28')}${person(120, 166, '#c8372d', 'M0 -34L20 -48')}`
      )
    },
    {
      doing: 'You are showing how to flare',
      svg: scene(
        `${HILL}${person(96, 166, '#c8372d', 'M0 -34L14 -58')}${person(168, 160, '#3d8b5a', 'M0 -34L10 -52')}${person(212, 144, '#7d4fa0', 'M0 -34L10 -52')}`
      )
    }
  ];

  let last = -1;
  return {
    PATTERN,
    CIRCUIT,
    ANGLES,
    SLEEP,
    get: key => WORDS[key](),
    gig: key => ({ ...GIGS[key], svg: JOBS.find(j => j.key === GIGS[key].pic).svg }),
    JOBS,
    // instructor: work at the training hills instead of an odd job
    job(instructor) {
      if (instructor) return HILL_JOBS[Math.floor(Math.random() * HILL_JOBS.length)];
      // (not the same one twice in a row)
      const i = Math.floor(Math.random() * (JOBS.length - 1));
      last = i >= last && last >= 0 ? i + 1 : i;
      return JOBS[last];
    }
  };
})();
