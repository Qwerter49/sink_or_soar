/* HUD sizes: shows the HUD and the flight screens at the sizes of real phones, and measures what goes wrong there.
   Used by: src/dev/hud-sizes.html only; the game never loads it. Uses: index.html of the game (its markup and stylesheets).

   How it works
   - It downloads the game's own index.html, takes the scripts out, and puts the rest in one frame per phone. A frame is as large as the part of
     the phone's screen the page really gets, so the stylesheets' size rules (@media) act as they do on that phone.
   - A browser frame has no notch, so a phone's notch and home bar are passed on through the --sat, --sar, --sab and --sal properties (base.css).
   - SCENES then fills in what the scripts would show, with the longest texts the game really makes.
   - measure() lists the trouble under each phone: parts that lie over each other or off the screen, small print, and buttons too small to hit.
   - CHECK ALL (?scene=all) goes through every screen on every phone, upright and sideways, and leaves only the lists.

   To change it
   - Another phone: a line in PHONES. Another screen: an entry in SCENES. Another part to measure: PARTS.
   What it can't show: the 3D view behind the HUD, tilt, and how the browser bars come and go. */
'use strict';
const params = new URLSearchParams(location.search);

/* Width and height left for the page, in CSS pixels (from the phone makers' sizes less the browser's bars), and the notch insets
   [top, right, bottom, left]. "Full" is the game in full screen, as Android shows it after LAUNCH; an iPhone's browser keeps its bars. */
const PHONES = {
  upright: [
    ['iPhone SE, large text', 320, 454],
    ['Android, large display size', 320, 568],
    ['Android 360 x 640', 360, 560],
    ['Galaxy S22 to S25, bars', 360, 660],
    ['Galaxy S22 to S25, full', 360, 780, [28, 0, 0, 0]],
    ['iPhone 13 mini', 375, 629],
    ['iPhone 14, from home screen', 390, 844, [47, 0, 34, 0]],
    ['Widest that counts as a phone', 620, 700]
  ],
  sideways: [
    ['Android, large display size', 533, 270],
    ['iPhone SE, large text', 568, 270],
    ['Android 360 x 640, bars', 640, 280],
    ['iPhone SE 2 and 3', 667, 331],
    ['Galaxy S22 to S25, bars', 748, 315],
    ['iPhone 13 mini', 812, 325, [0, 50, 21, 50]],
    ['iPhone 14, from home screen', 844, 390, [0, 47, 21, 47]],
    ['Wide phone', 1280, 591],
    ['Compact phone, browser bars', 480, 240]
  ]
};
// Copies of the game on the same web site to look at (.github/workflows/pages.yml), as paths from this copy's folder.
const COPIES = { this: '', main: '../', noArcade: '../no-arcade/' };

/* ---------- What each screen shows ----------
   Each scene gets the frame's page: put(id, text) sets a text, show(...ids) and hide(...ids) switch parts, q(selector) finds one. */
const flight = p => {
  p.show('hud');
  p.hide('menu', 'loading', 'still', 'combo', 'ldBox', 'pip');
  p.put('score', '4,250').put('timeL', 'TIME 4:32.10').put('spd', '34').put('uSpd', 'mph');
  p.put('agl', '1240').put('uAgl', 'ft').put('alt', '3,120').put('uAlt', 'ft').put('gateC', 'FREE FLIGHT');
  p.put('wLab', 'NNW HEADWIND').put('gsVal', '27').put('vVal', '+420').put('vUnit', 'ft/m');
  p.q('#vFill').className = 'up';
  p.q('#vFill').style.cssText = 'top:14%;height:36%';
};
const race = p => {
  flight(p);
  p.show('vgRope');
  p.put('score', '12,480').put('timeL', 'TIME 12:34.56 · 14.3 KM · 3rd/12').put('gateC', 'TP 2/5 · NORTH OF FOOTHILLS').put('vgVal', '50%');
  p.q('#vgLine').style.height = p.q('#vgKnot').style.top = '50%';
};
const prompt = (p, html) => {
  p.show('count', 'countS');
  p.q('#count').classList.add('ready');
  p.q('#countS').innerHTML = html;
};
const launch = (p, brief, wind, trim) => {
  p.show('count', 'launchCard').put('launchAction', 'TAP TO RUN').put('launchBrief', brief).put('launchWind', wind).put('launchTrim', trim);
  p.q('#count').classList.add('ready', 'launching');
  p.q('#launchTrim').classList.add('lwBad');
};
const flash = (p, text, kind) => {
  p.put('flash', text);
  p.q('#flash').className = `show ${kind}`;
};
const steerSwitch = p =>
  p.all('.steerPick').forEach(box => {
    box.innerHTML =
      '<button class="opt opt-t" aria-pressed="true">TILT</button><button class="opt opt-t" aria-pressed="false">TOUCH</button>';
  });
// The button for the storage box or glider you look at (src/ui/glider-boxes.js)
const storageBox = (p, does, what) => {
  p.show('boxAct');
  p.q('#boxAct b').textContent = does;
  p.q('#boxAct span').textContent = what;
};
const SCENES = {
  free: flight,
  high: p => {
    race(p);
    p.show('btnWatch').put('score', '142,550').put('spd', '107').put('agl', '12345').put('alt', '13,460').put('uSpd', 'km/h');
  },
  speeds: p => {
    race(p);
    p.q('#speedBar').classList.add('choosing');
    p.q('#btnRate').setAttribute('aria-expanded', 'true');
  },
  accelerated: p => {
    race(p);
    p.put('rateNow', '20×');
    p.q('#btnSpeed20').classList.add('fast');
    p.q('#speedBar').insertAdjacentHTML('beforeend', '<button id="autoChip">THERMAL ASSIST · 20×</button>');
  },
  walking: p => {
    SCENES.setup(p);
    p.show('careerShow');
    p.put('setupTime', '12:41 PM');
  },
  race,
  launch: p => {
    flight(p);
    p.show('vgRope', 'btnCine').put('score', '0').put('timeL', 'TIME 0:00.00').put('spd', '0').put('agl', '0').put('alt', '2,044');
    p.put('wLab', 'CALM').put('wVal', '0').put('gsVal', '0').put('vVal', '+0').put('vgVal', '25%');
    p.q('#vFill').style.height = '0';
    p.q('#vgLine').style.height = p.q('#vgKnot').style.top = '25%';
    launch(p, '', 'WIND 0 mph · CALM', 'NOSE HIGH · HOLD THE BAR IN');
  },
  ramp: p => {
    race(p);
    p.put('gateC', 'START IN 4:59 · CLIMB!').put('timeL', 'PRE-START · 12 PILOTS · GET HIGH');
    launch(
      p,
      'DAY 1 · WIND MEDIUM · 1:30 PM · HOLD PHONE IN FLYING POSITION',
      'WIND 7 mph · STRAIGHT IN · GOOD',
      'RIGHT WING HIGH · LEAN RIGHT'
    );
  },
  // The set-up area of a Full day (src/ui/setup-area.js), with its longest texts.
  setup: p => {
    p.hide('menu', 'loading', 'still');
    p.show('hud', 'setup');
    p.q('body').classList.add('atSetup');
    p.put('setupTime', '12:41 PM · day 2 of 5').put('setupLine', 'Early morning · 3 mph from behind, don\'t launch, a little fog in the valley · 12 mph by 2 PM · 2 flights, 1:12:40'); // prettier-ignore
    p.q('#setupSun').style.left = '44%';
    p.q('#btnDayRush small').textContent = 'HOLD';
    p.show('walkStick');
    storageBox(p, 'SET UP', 'Litespeed RX 4, green box');
  },
  // ...and in career mode, with its panel (src/ui/career-ui.js)
  setupCareer: p => {
    SCENES.setup(p);
    p.show('setupCareer');
    p.put('careerLine', 'DAY 24 · FLIGHT 38 · $1,240 · XC 165 · AERO 40').put(
      'careerNow',
      'Open tasks: One hour, Mile high, Out and back and 4 more'
    );
    p.put('careerGoal', 'Mountain flights: 37. Next goal: 15 more XC recognition, or win the Wingman Weekend, to enter competitions.');
    p.put('careerUp', 'LIA (Sport 3) is 1,250 ft over launch. 2 in line for the ramp');
    p.q('#careerEnergy span').textContent = 'ENERGY 140 of 200';
    p.all('#careerBtns .devOnly').forEach(b => (b.hidden = true));
    storageBox(p, 'PUT AWAY', 'Used Litespeed, not flown in this competition');
  },
  // The last page of the flight setup with its most rows: Daily flying at Lookout (src/ui/menus.js drawDays). It may scroll.
  gear: p => {
    p.hide('loading', 'still', 'hud');
    p.show('menu', 'fogPick');
    p.all('.mpage').forEach(page => (page.hidden = page.dataset.page !== 'gear'));
    const fill = (id, options) =>
      (p.q('#' + id).innerHTML = options
        .map(
          ([name, sub], i) =>
            `<button class="opt" role="radio" aria-checked="${!i}"><span class="opt-t">${name}</span><span class="opt-s">${sub}</span></button>`
        )
        .join(''));
    fill('gliders', [['Falcon 4', 'single surface'], ['Sport 3', 'sport'], ['Litespeed RX', 'topless']]); // prettier-ignore
    p.hide('windPick');
    fill('dayFogs', [['By chance', '7 mornings in 10'], ['Thick', 'the whole valley'], ['Light', 'thin, and gone early'], ['None', 'clear all day']]); // prettier-ignore
    p.put('btnFly', 'START DAY');
  },
  dayramp: p => {
    race(p);
    p.show('btnSetup', 'btnCine').put('gateC', 'DAY 2 OF 5 · 12:41 PM').put('timeL', 'TIME 0:00.00');
    launch(p, 'HOLD PHONE IN FLYING POSITION', "WIND 7 mph · FROM BEHIND · DON'T LAUNCH", 'NOSE LOW · EASE OFF');
    p.q('#launchWind').classList.add('lwBad');
  },
  warnings: p => {
    race(p);
    p.show('stall');
    flash(p, 'FLAT SPIN · CENTRE + PULL IN TO RECOVER', 'bad');
  },
  everything: p => {
    race(p);
    p.show('combo', 'ldBox');
    p.put('ldNow', '9.4').put('ldReq', '7.8').put('ldTo', 'TO NORTH OF FOOTHILLS').put('comboPts', '');
    p.put('comboLab', 'AIR 12:34 · +1240 ft · 12.3 km · TP 2');
  },
  final: p => {
    flight(p);
    p.show('flareTape', 'btnCine').put('ftVal', '9');
    p.q('#ftBand').style.cssText = 'top:86%;height:6%';
    p.q('#ftMark').style.top = '75%';
    prompt(p, '<span class="lwGood">UPRIGHT · PUSH OUT HARD TO FLARE JUST BEFORE TOUCHDOWN</span>');
  },
  pause: p => {
    race(p);
    p.show('pauseMenu');
    steerSwitch(p);
  },
  hudset: p => {
    race(p);
    p.show('hudSet');
    // The switches as HUD_OPTS in src/ui/hud.js names them.
    p.q('#hudOpts').innerHTML = [
      'Score and time',
      'Speed and height',
      'Wind and ground speed',
      'Glide ratio (GLIDE box)',
      'Vario',
      'VG rope',
      'Flare height tape',
      'Bottom score bar',
      'Gate / turnpoint pointer',
      'Sim speed buttons',
      'Pop-up messages'
    ]
      .map(name => `<label class="toggle"><input type="checkbox" checked> ${name}</label>`)
      .join('');
  },
  gfxset: p => {
    race(p);
    p.show('gfxSet', 'btnGfxLevel');
    p.put('gfxNow', 'PHONE GRAPHICS with your changes: resolution, tree distance, dark corners.').put(
      'btnGfxLevel',
      'BACK TO PHONE GRAPHICS'
    );
    // The lines and switches as a phone shows them: OPTIONS in src/render/gfx-options.js, drawn by src/ui/graphics-settings.js.
    const line = (name, inside) => `<div class="pick"><span>${name}</span><div class="row">${inside}</div></div>`,
      choice = words => words.map((w, i) => `<button class="opt" role="radio" aria-checked="${!i}">${w}</button>`).join(''),
      word = w => `<span class="opt-t">${w}</span>`,
      number = v => `<button class="opt opt-t">\u2212</button><output class="gfxValue">${v}</output><button class="opt opt-t">+</button>`;
    p.q('#gfxRows').innerHTML =
      line('RESOLUTION', choice([word('Auto') + '<span class="opt-s">67%</span>', word('50%'), word('75%'), word('100%')])) +
      line('SHADOWS', choice(['Off', 'Low', 'Medium'].map(word))) +
      line('TREE DISTANCE', choice(['Near', 'Normal', 'Far'].map(word))) +
      line('FRAME RATE', choice(['No limit', '30', '60', '120'].map(word))) +
      line('BRIGHTNESS', number('100%')) +
      line('FIELD OF VIEW', number('60\u00b0'));
    p.q('#gfxEffects').innerHTML = ['Anti-aliasing', 'Dark corners', 'Blur in fast turns']
      .map(name => `<label class="toggle"><input type="checkbox" checked><span>${name}</span></label>`)
      .join('');
    p.show('btnGfxReload').put('gfxNote', 'Anti-aliasing changes when the game loads again, which ends this flight.');
  },
  watch: p => {
    race(p);
    p.show('btnWatch').put('btnWatch', 'BACK');
    p.q('body').classList.add('watching');
    p.put('wName', 'OSKAR').put('wLine1', '3rd/12 · 14.3 km · TP 2/5').put('wLine2', '3,120 ft · +420 ft/m · 34 mph');
    flash(p, 'WATCHING OSKAR', '');
  },
  result: p => {
    p.hide('hud', 'menu', 'loading', 'still');
    p.show('result', 'resTable', 'resParts');
    p.put('resTag', 'DAY 1 OF 7 · 3rd OVERALL').put('resTitle', '10,612 day pts').put('resSub', 'Landed safely, short of goal.');
    p.put('resTimeL', 'AIRTIME').put('resTime', '42:18.30').put('resGatesL', 'TURNPOINTS').put('resGates', '3/6').put('resTop', '61 mph');
    p.put('resBest', '11,040').put('btnAgain', 'FLY DAY 2');
    for (const id of ['resLoops', 'resRolls']) p.q('#' + id).parentElement.hidden = true;
    const row = (n, name, status, pts, you) =>
      `<tr class="${you ? 'you' : ''}"><td>${n}</td><td>${name}</td><td>${status}</td><td>${pts}</td></tr>`;
    const pilots = ['MARA', 'OSKAR', 'YOU', 'JONAS', 'PAULA', 'NINA'];
    const table = (title, cell) =>
      `<h3>${title}</h3><table><tbody>${pilots.map((n, i) => row(i + 1, n, cell(i), `${12 - i},612`, n === 'YOU')).join('')}</tbody></table>`;
    p.q('#resTable').innerHTML =
      table('DAY 1 · FAR RIM SOUTH · PLACE ×1000 + FLIGHT POINTS (UP TO 999)', i => (i < 2 ? 'GOAL 38:12' : `${24 - i}.4 km`)) +
      table('TOTAL AFTER DAY 1 OF 7', () => '');
    p.q('#resParts').innerHTML =
      '<table><tbody>' +
      [
        ['Airtime', '42:18', '846'],
        ['Height gained', '+3,120 ft', '624'],
        ['Turnpoints', '3 of 6', '1,500'],
        ['Landing', 'good', '300']
      ]
        .map(c => `<tr>${c.map(t => `<td>${t}</td>`).join('')}</tr>`)
        .join('') +
      '</tbody></table>';
  },
  analysis: p => {
    p.hide('hud', 'menu', 'loading', 'still');
    p.show('anal').put('analNow', '12:34 · 3,120 ft · +420 ft/m · 34 mph');
    p.q('#analStats').innerHTML =
      '<h3>FLIGHT</h3><dl class="anstats">' +
      '<div><dt>Airtime</dt><dd>42:18</dd></div>'.repeat(10) +
      '</dl><p class="fine">Best climb +640 ft/m</p>';
    p.q('#analGraph').style.background = 'rgba(8,14,22,.78)';
  }
};

/* ---------- The measuring ---------- */
// The parts that must not lie over each other, by the name used in the notes.
const PARTS = {
  score: '#pScore',
  speed: '#pSpeed',
  'gate name': '#gateC',
  CAM: '#btnCam',
  cinematic: '#btnCine',
  'monkey bar': '#btnMonkey',
  watch: '#btnWatch',
  assist: '#autoChip',
  'SET-UP': '#btnSetup',
  clock: '#setupClock',
  'END THE DAY': '#btnDayEnd',
  'SPEED UP': '#btnDayRush',
  'TO THE RAMP': '#btnToRamp',
  joystick: '#walkStick',
  'storage box': '#boxAct',
  career: '#setupCareer',
  pause: '#btnPause',
  wind: '#windBox',
  glide: '#ldBox',
  vario: '#vario',
  'VG rope': '#vgRope',
  'sim speed': '#speedBar',
  'bottom bar': '#combo',
  'flare tape': '#flareTape',
  'watch box': '#watchBox',
  message: '#flash',
  STALL: '#stall',
  prompt: '#countS',
  brief: '#launchBrief',
  lesson: '#lessonLine',
  launch: '#launchCard'
};
// Minimum readable type and tap dimensions are independent of visible button decoration.
const SMALLEST_PRINT = 10, // CSS pixels: anything smaller is hard to read at arm's length
  SMALLEST_TAP = 44, // CSS pixels, each way: the size phone makers ask for
  TOUCHING = 2; // CSS pixels two parts may share before it counts as lying over each other

// The rectangle round what a part really draws: a box with a background as it is, bare text by its lines.
function drawn(doc, el) {
  if (el.id !== 'flash') return el.getBoundingClientRect();
  const r = doc.createRange();
  r.selectNodeContents(el);
  return r.getBoundingClientRect();
}
const visible = el => !!el && el.getClientRects().length > 0 && el.ownerDocument.defaultView.getComputedStyle(el).visibility !== 'hidden';
// How far a tap may land from the button's middle, each way, and still press it.
function tapSize(doc, b) {
  const r = b.getBoundingClientRect(),
    cx = r.left + r.width / 2,
    cy = r.top + r.height / 2,
    hits = (x, y) => b.contains(doc.elementFromPoint(x, y));
  const reach = (dx, dy) => {
    let n = 0;
    while (n < 60 && hits(cx + dx * (n + 1), cy + dy * (n + 1))) n++;
    return n;
  };
  return [reach(-1, 0) + reach(1, 0) + 1, reach(0, -1) + reach(0, 1) + 1];
}
function measure(doc, [w, h, [top, right, bottom, left] = [0, 0, 0, 0]]) {
  const notes = [],
    boxes = Object.entries(PARTS)
      .map(([name, sel]) => [name, doc.querySelector(sel)])
      .filter(([, el]) => visible(el))
      .map(([name, el]) => [name, drawn(doc, el)])
      .filter(([, r]) => r.width > 0); // (no message just now: nothing to measure)
  const menuUp = ['#pauseMenu', '#hudSet', '#gfxSet', '#result', '#anal', '#menu'].map(s => doc.querySelector(s)).find(visible);
  if (!menuUp)
    boxes.forEach(([name, a], i) => {
      if (a.left < left - 1 || a.top < top - 1 || a.right > w - right + 1 || a.bottom > h - bottom + 1)
        notes.push(`${name} is cut off or under the notch`);
      // In the rear launch view the pilot's feet reach about 77% of the screen height.
      if (name === 'launch' && a.top < h * 0.77) notes.push('launch card is over the pilot');
      for (const [other, b] of boxes.slice(i + 1)) {
        const across = Math.min(a.right, b.right) - Math.max(a.left, b.left),
          down = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (across > TOUCHING && down > TOUCHING) notes.push(`${name} and ${other} overlap by ${Math.round(across)} x ${Math.round(down)}`);
      }
    });
  // A panel can fit while a six-digit score spills out over the camera or pause control.
  if (!menuUp) {
    for (const id of ['pScore', 'pSpeed']) {
      const panel = doc.getElementById(id);
      if (visible(panel) && panel.scrollWidth > panel.clientWidth + 1) notes.push(id + ' text overflows');
    }
  }
  const shown = menuUp || [doc.querySelector('#setup'), doc.querySelector('#hud')].find(visible);
  for (const b of shown.querySelectorAll('button, .toggle, #vario, #vgRope')) {
    if (!visible(b)) continue;
    const r = b.getBoundingClientRect(),
      name = b.getAttribute('aria-label') || b.textContent.trim();
    if (b.closest('.mpage') && (r.bottom > h - bottom || r.top < top)) continue; // (a page of the menu scrolls)
    if (r.bottom > h - bottom + 1 || r.right > w - right + 1 || r.top < top - 1 || r.left < left - 1)
      notes.push(`${name} is off the screen`);
    else {
      const [across, down] = tapSize(doc, b);
      if (across < SMALLEST_TAP - 1 || down < SMALLEST_TAP - 1) notes.push(`${name}: tap area ${across} x ${down}`);
    }
  }
  const small = new Set();
  for (const el of shown.querySelectorAll('*')) {
    const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    if (own && visible(el) && parseFloat(doc.defaultView.getComputedStyle(el).fontSize) < SMALLEST_PRINT) small.add(el.textContent.trim());
  }
  if (small.size) notes.push(`smaller than ${SMALLEST_PRINT} px: ${[...small].join(', ')}`);
  return notes;
}

/* ---------- The page ---------- */
const pick = (name, from, first) => (from.includes(params.get(name)) ? params.get(name) : first);
const scene = pick('scene', [...Object.keys(SCENES), 'all'], 'race'),
  hold = pick('hold', Object.keys(PHONES), 'upright'),
  copy = pick('copy', Object.keys(COPIES), 'this'),
  phone = params.get('phone') || ''; // part of a phone's name: only those phones

function link(change, text, on) {
  const a = document.createElement('a');
  a.href = '?' + new URLSearchParams({ scene, hold, copy, ...(phone && { phone }), ...change });
  a.textContent = text;
  if (on) a.setAttribute('aria-current', 'true');
  return a;
}
document
  .getElementById('picks')
  .append(
    ...Object.keys(PHONES).map(k => link({ hold: k }, k, k === hold)),
    '|',
    ...Object.keys(SCENES).map(k => link({ scene: k }, k, k === scene)),
    link({ scene: 'all' }, 'CHECK ALL', scene === 'all'),
    '|',
    ...Object.keys(COPIES).map(k => link({ copy: k }, `copy: ${k}`, k === copy))
  );

// Shows one screen on one phone, with what measure() finds under it. Answers its box on the page and, once measured, the notes.
async function openPhone(html, screen, [name, w, h, insets = [0, 0, 0, 0]]) {
  const box = document.createElement('figure'),
    cap = document.createElement('figcaption'),
    frame = document.createElement('iframe'),
    list = document.createElement('ul');
  cap.textContent = `${name} · ${w} x ${h}`;
  frame.width = w;
  frame.height = h;
  frame.title = cap.textContent;
  list.className = 'notes';
  box.style.width = `${w}px`;
  box.append(cap, frame, list);
  document.getElementById('phones').append(box);
  const [t, r, b, l] = insets.map(n => `${n}px`);
  const loaded = new Promise(done => frame.addEventListener('load', done, { once: true }));
  frame.srcdoc = html.replace(
    '</body>',
    `<style>:root{--sat:${t}!important;--sar:${r}!important;--sab:${b}!important;--sal:${l}!important}#c{display:none}</style></body>`
  );
  await loaded;
  const doc = frame.contentDocument,
    q = s => doc.querySelector(s);
  const p = {
    q,
    all: s => doc.querySelectorAll(s),
    put: (id, text) => ((q('#' + id).textContent = text), p),
    show: (...ids) => (ids.forEach(id => (q('#' + id).hidden = false)), p),
    hide: (...ids) => (ids.forEach(id => (q('#' + id).hidden = true)), p)
  };
  SCENES[screen](p);
  await doc.fonts.ready;
  await new Promise(done => setTimeout(done, 400)); // the messages' fade-in
  const notes = measure(doc, [w, h, insets]);
  showNotes(list, notes);
  return { box, phone: cap.textContent, notes };
}
function showNotes(list, notes) {
  list.className = notes.length ? 'notes' : 'notes ok';
  list.append(...(notes.length ? notes : ['nothing found']).map(n => Object.assign(document.createElement('li'), { textContent: n })));
}
// Every screen on every phone, one screen at a time: the pictures go again, the lists stay.
async function checkAll(html) {
  const phones = Object.values(PHONES).flat(),
    lists = document.createElement('div');
  document.body.append(lists);
  for (const screen of Object.keys(SCENES)) {
    const done = await Promise.all(phones.map(phone => openPhone(html, screen, phone))),
      title = document.createElement('h2'),
      list = document.createElement('ul');
    done.forEach(d => d.box.remove());
    title.textContent = `${screen} · ${phones.length} phone screens`;
    showNotes(
      list,
      done.flatMap(d => d.notes.map(n => `${d.phone}: ${n}`))
    );
    lists.append(title, list);
  }
  lists.append('all done');
}
(async () => {
  const root = new URL(`../../${COPIES[copy]}`, location.href),
    fresh = path => fetch(new URL(path, root), { cache: 'reload' }), // past the browser's cache, and into it for the frames
    page = await (await fresh('index.html')).text();
  await Promise.all([...page.matchAll(/href="(src\/ui\/[^"]+\.css)"/g)].map(m => fresh(m[1])));
  // Without its scripts the page is only markup and styles; <base> keeps its relative addresses pointing at the game's folder.
  const html = page
    .replace(/<!--[\s\S]*?-->/g, '') // comments first: they talk about script tags
    .replace(/<script\b[\s\S]*?<\/script>/g, '')
    .replace('<head>', `<head><base href="${root}">`);
  if (scene === 'all') checkAll(html);
  else PHONES[hold].filter(([name]) => name.includes(phone)).forEach(size => openPhone(html, scene, size));
})();
