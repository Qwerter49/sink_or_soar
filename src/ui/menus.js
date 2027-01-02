/* Menus: world/mode/glider/wind/colour pickers, pause menu, result screen.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js, util/util.js, app/run-state.js, render/gfx.js, render/gfx-options.js, ui/settings.js, ui/hud.js, modes/xc.js, modes/comp.js,
     render/glider-model.js, sim/wind.js, config/gliders.js, sim/free-score.js,
     world/world-files.js, ui/loading-screen.js, app/still-menu.js, modes/rivals.js,
     sim/day.js, modes/full-day.js, ui/setup-area.js, sim/flight-state.js, sim/scoring.js, modes/freestyle.js, ui/analysis.js, modes/highlights.js, input/devices.js, audio/audio.js.
   Used by: modes/comp.js, ui/settings.js, app/run-state.js, sim/launch.js, sim/scoring.js, ui/scoreboard-ui.js, dev/dev-tools.js,
     ui/analysis.js, modes/spectate.js, modes/highlights.js, app/main-loop.js.
*/
'use strict';
/* ---------- Menus ---------- */
const menu = $('menu'),
  pauseMenu = $('pauseMenu'),
  result = $('result'),
  count = $('count');
// A <span> with a class and plain text, as the option buttons use for their lines.
function span(cls, text) {
  const s = document.createElement('span');
  s.className = cls;
  s.textContent = text;
  return s;
}
/* Fill container with one option button for each item { key, name, sub }: sub is the small second line. The key goes in data-<attr>, current is the picked key, and onPick(key) runs on a tap. */
function radioGroup(container, items, attr, current, onPick) {
  container.innerHTML = '';
  items.forEach(it => {
    const b = document.createElement('button');
    b.className = 'opt';
    b.setAttribute('role', 'radio');
    b.dataset[attr] = it.key;
    b.setAttribute('aria-checked', String(it.key === current));
    b.append(span('opt-t', it.name));
    if (it.sub) b.append(span('opt-s', it.sub));
    b.addEventListener('click', () => {
      checkRadio(container, attr, it.key);
      onPick(it.key);
    });
    container.append(b);
  });
}
// Mark the option with this key as the picked one, without calling onPick.
function checkRadio(container, attr, key) {
  container.querySelectorAll('[role=radio]').forEach(x => x.setAttribute('aria-checked', String(x.dataset[attr] === key)));
}
/* A button that needs two taps (RESTART, END): the first tap arms it for 3 s and the button says so; a second tap in that time does it.
   redraw: draws the button again (its words ask armed()). stillShown: whether it is still on screen when the 3 s are over. */
function twoTaps(redraw, stillShown = () => true) {
  let until = 0; // performance.now() time the arming ends; 0 = not armed
  const armed = () => until > performance.now();
  function tap(act) {
    if (armed()) {
      until = 0;
      act();
      return;
    }
    until = performance.now() + 3000;
    redraw();
    setTimeout(() => {
      if (!until || armed()) return;
      until = 0;
      if (stillShown()) redraw();
    }, 3100);
  }
  return { armed, tap };
}
// Every flying mode (the scoreboard lists them all). The menu groups the cross-country tasks under Sport class and Open class (drawModes).
const MODES = [
  { key: 'free', name: 'Free flight' },
  { key: 'race', name: 'Race' },
  { key: 'trick', name: 'Freestyle' },
  { key: 'xc', name: 'Cross-country' },
  { key: 'xs2', name: 'Sport: North ridge' },
  { key: 'xs3', name: 'Sport: South ridge' },
  { key: 'xs4', name: 'Sport: Valley triangle' },
  { key: 'xs5', name: 'Sport: Sand Mtn hop' },
  { key: 'xco', name: 'Open: Cloudland + Sand' },
  { key: 'xcp', name: 'Open: Point Park' },
  { key: 'xcs', name: 'Open: Sand Mountain' },
  { key: 'xcr', name: 'Open: Ridge N + S' },
  { key: 'xct', name: 'Open: Big triangle' },
  { key: 'xs6', name: 'Sport: Across the valley' },
  { key: 'xcn', name: 'Open: North ranges' },
  { key: 'xs7', name: 'Sport: Cloudland Canyon' },
  { key: 'xs8', name: 'Sport: South valley' },
  { key: 'xs9', name: 'Sport: Cloudland + Sand' },
  { key: 'xc7', name: 'Open: Far south brow' },
  { key: 'xc8', name: 'Open: South valley + Sand' },
  { key: 'xc9', name: 'Open: South triangle' },
  { key: 'comps', name: 'Sport competition' },
  { key: 'comp', name: 'Open competition' }
];
/* Custom flight asks for the part of the world first, then for the site in it. A new site goes in the list of its region here; tests/regions.cjs
   says when one is missing (until then it stands as a region of its own). A region with one site is that site: picking it picks both.
   place: the region's small line, before what it offers. Its picture is beside the sites' in card-rack.css ([data-region]).
   The Arcade's page has no #regions: there the sites stay one row. */
const REGIONS = [
  { key: 'southeast', name: 'Tennessee & Georgia', place: 'USA', sites: ['lookout', 'hensons', 'hills'] },
  { key: 'utah', name: 'Utah', place: 'USA', sites: ['moab', 'wilson', 'pomsouth', 'pomnorth'] },
  { key: 'florida', name: 'Florida', place: 'USA', sites: ['paradise'] },
  { key: 'alps', name: 'Swiss Alps', place: '', sites: ['niederhorn', 'murren', 'schilthorn', 'mannlichen', 'lauberhorn', 'inferno'] },
  { key: 'dolomites', name: 'Dolomites', place: 'Italy', sites: ['rodella', 'cortina', 'saslong', 'notch'] },
  { key: 'rio', name: 'Rio de Janeiro', place: 'Brazil', sites: ['rio'] },
  { key: 'valle', name: 'Valle de Bravo', place: 'Mexico', sites: ['penon', 'torre'] }
];
// The regions this build has sites in, each with those sites (some maps are on DEV only).
function regionList() {
  const list = REGIONS.map(r => ({ ...r, sites: r.sites.filter(k => SW.worlds[k]) })).filter(r => r.sites.length);
  const placed = new Set(list.flatMap(r => r.sites));
  for (const w of Object.values(SW.worlds)) if (!placed.has(w.key)) list.push({ key: w.key, name: w.name, place: '', sites: [w.key] });
  return list;
}
const regionOf = k => regionList().find(r => r.sites.includes(k));
let regionKey = null; // the region whose sites the site page shows; the picked site's own unless the player is looking round
const regionNow = () => regionList().find(r => r.key === regionKey) || regionOf(worldKey);
// "Italy · 2 launches, 2 races", or the name of the one launch there is
function regionSub(r) {
  const many = (n, word) => (n ? [`${n} ${word}${n > 1 ? (word.endsWith('ch') ? 'es' : 's') : ''}`] : []),
    races = r.sites.filter(k => (SW.worlds[k].only || []).join() === 'race').length,
    has =
      r.sites.length === 1 ? SW.worlds[r.sites[0]].name : [...many(r.sites.length - races, 'launch'), ...many(races, 'race')].join(', ');
  return [r.place, has].filter(Boolean).join(' · ');
}
function drawWorlds() {
  const regions = $('regions') && regionList(),
    here = regions && regionNow(),
    sites = regions ? here.sites.map(k => SW.worlds[k]) : Object.values(SW.worlds);
  if (regions) {
    radioGroup(
      $('regions'),
      regions.map(r => ({ key: r.key, name: r.name, sub: regionSub(r) })),
      'region',
      here.key,
      k => {
        regionKey = k;
        const { sites } = regionNow();
        if (sites.length === 1 && sites[0] !== worldKey) switchWorld(sites[0]);
        else drawWorlds();
      }
    );
    $('worldTag').textContent = here.name.toUpperCase();
    $('siteInfo').hidden = !here.sites.includes(worldKey); // (it describes the picked site)
  }
  // (a site's small line starts with its region on other screens; here that is said already)
  const sub = w => (here && w.sub.startsWith(here.name + ' · ') ? w.sub.slice(here.name.length + 3) : w.sub);
  radioGroup(
    $('worlds'),
    sites.map(w => ({ key: w.key, name: w.name, sub: sub(w) })),
    'world',
    worldKey,
    k => {
      if (k !== worldKey) switchWorld(k);
    }
  );
}
drawWorlds();
let quality = SW.gfx.levels().includes(store.get('gfx')) ? store.get('gfx') : SW.gfx.defaultQuality();
// High was the best look before there was Ultra: a computer that saved High starts on Ultra once (never over a level picked in DEV).
if (quality === 'high' && SW.gfx.defaultQuality() === 'ultra' && !store.get('gfxUltra') && !window.SW_GFX_DEV) quality = 'ultra';
store.set('gfxUltra', '1');
SW.gfx.setQuality(quality);
/* The first start on Max makes some 140 shaders, which takes up to a minute; the browser keeps them for the next time. The loading screen says so
   (ensureWorld). Picked with a world already built there would be no loading screen, so the page starts afresh then; in a paused flight it is
   made where it is (ui/graphics-settings.js, makeMax), since a reload would end the flight. */
const maxIsNew = () => quality === 'max' && store.get('maxMade') !== String(SW_BUILD.n);
function setQuality(k) {
  quality = k;
  store.set('gfx', k);
  if (maxIsNew() && E.renderer && SW.STILL_MENU && state !== 'paused') return location.reload();
  SW.gfx.setQuality(k);
}
/* Steps the graphics down when this computer is too slow for them, going by the first seconds of flying, measured 6 s at a time.
   Max and Ultra first lower their own resolution (render/ultra/post.js), so they get three goes: Max steps down to Ultra, and Ultra to High,
   at once under 24 frames a second, or when the third 6 s are still under 42. High steps down to Low when its first 6 s are under 28. A level
   that passes is kept.
   With a FRAME RATE limit the numbers are at most 85% of the limit, since no more pictures than that are asked for.
   A player who picked any of the level's settings by hand (render/gfx-options.js) is in charge: the level stays, and the game only says, once, that it is
   slow and where to change that. */
const STEP_DOWN = { max: 'ultra', ultra: 'high', high: 'low' };
let fpsT = 0,
  fpsN = 0,
  fpsGoes = 0,
  autoDone = false;
function autoQuality(dt, t) {
  const phone = SW.gfxOptions.phoneAuto; // a phone has one level, and lowers its resolution instead
  if (phone.on()) return phone.frame(t, simSpeed === 1, state !== 'flying');
  if (autoDone || quality === 'low' || state !== 'flying' || window.SW_GFX_DEV) return; // (never over a level picked in DEV)
  fpsT += dt;
  fpsN++;
  if (fpsT < 6) return;
  const fps = fpsN / fpsT,
    ultra = quality === 'ultra' || quality === 'max',
    last = !ultra || ++fpsGoes === 3;
  fpsT = fpsN = 0;
  const least = ultra ? (last ? 42 : 24) : 28,
    limit = SW.gfxOptions.get('fps');
  if (fps < (limit ? Math.min(least, 0.85 * limit) : least)) {
    if (SW.gfxOptions.byHand().length) {
      autoDone = SW.gfxOptions.slow = true; // (the GRAPHICS SETTINGS page says what helps)
      return showFlash('RUNNING SLOWLY: SEE GRAPHICS IN THE PAUSE MENU', false);
    }
    const to = STEP_DOWN[quality];
    fpsGoes = 0;
    setQuality(to);
    checkRadio($('quality'), 'q', to);
    showFlash(`GRAPHICS SET TO ${to.toUpperCase()}`, false);
  } else autoDone = last;
}
/* The mode menu: free flight, freestyle, race (sites that have one) and cross country. Cross country opens a CLASS row (sport, open) and
     the class its TASK row. mode is the key of what is picked: free, trick, race, a task's key, or a class's competition (comps = sport,
     comp = open: from the competition page only). A site without classes has the one task 'xc'. */
let xcCls = store.get('xcClass') === 'open' ? 'open' : 'sport';
const classes = () => SW.xc.has('xco');
const CLS = { sport: { list: SW.SPORT, last: 'lastSport' }, open: { list: SW.OPEN, last: 'lastOpen' } };
function pickMode(k) {
  mode = k;
  store.set('mode', k);
  if (SW.OPEN.includes(k) || k === 'comp') xcCls = 'open';
  else if ((SW.SPORT.includes(k) && classes()) || k === 'comps') xcCls = 'sport';
  if (xcMode() && classes()) {
    store.set('xcClass', xcCls);
    if (!isComp()) store.set(CLS[xcCls].last, k);
  }
  E.setMode(k);
  resetRun();
  refreshMenu();
  drawModes();
}
const SHORT = n => n.replace(/^(Sport|Open): /, ''); // the task row sits under its class already
const MODE_NAME = k =>
  (SW.xc.tasks[k] && SW.xc.tasks[k].task.short) ||
  (k === 'xc' && SW.xc.has('xco') ? 'Sport: Valley loop' : (MODES.find(m => m.key === k) || { name: k }).name);
const classOf = m =>
  !classes() || !xcMode() ? null : SW.OPEN.includes(m) || m === 'comp' ? 'open' : SW.SPORT.includes(m) || m === 'comps' ? 'sport' : xcCls;
// The top row's keys: the modes themselves, 'xc' for every task, and the ways of flying a whole day, which are free flights to the rest of the
// game (src/modes/full-day.js): 'day' Daily flying, 'daycomp' the Daily comp, 'wingman' the Wingman Weekend. The last two are on the competition page.
const DAY_TYPES = { day: 'full', daycomp: 'comp', wingman: 'wing' },
  DAY_NAMES = { day: 'Daily flying', daycomp: 'Daily comp', wingman: 'Wingman Weekend' };
const topOf = m =>
  m === 'free' && SW.fullDay.picked()
    ? SW.fullDay.weekend()
      ? 'wingman'
      : SW.fullDay.comp()
        ? 'daycomp'
        : 'day'
    : m === 'free' || m === 'trick' || m === 'race'
      ? m
      : 'xc';
const kmSpan = L => {
  const d = L.filter(k => SW.xc.tasks[k]).map(k => Math.round(distF(SW.xc.tasks[k].total)));
  return d.length ? (Math.min(...d) === Math.max(...d) ? `${d[0]} ${distU()}` : `${Math.min(...d)}-${Math.max(...d)} ${distU()}`) : '';
}; // from the world's own tasks (Henson's Gap has its own)
const taskSub = k => (SW.xc.tasks[k] && SW.xc.tasks[k].task.sub) || '';
// The task of a site that has just one and says what it is (help): the menu shows it by its own name (Rio's Christ Run)
const onlyTask = () => {
  const b = !classes() && SW.xc.tasks.xc;
  return b && b.task.help ? b.task : null;
};
const lastIn = c => {
  const C = CLS[c],
    v = store.get(C.last);
  return C.list.includes(v) && modeOK(v) ? v : C.list.find(modeOK);
};
const modeList = () => {
  // the top row
  const rows = modeOK('free')
    ? [{ key: 'free', name: 'Free flight', sub: worldKey === 'hills' ? 'off the hill you pick' : 'thermals, no gates' }]
    : []; // (a speed race is nothing else)
  if (modeOK('trick')) rows.push({ key: 'trick', name: 'Freestyle', sub: 'tricks and swoops' });
  if (worldKey === 'lookout') rows.splice(1, 0, { key: 'day', name: DAY_NAMES.day, sub: 'sunrise to sunset, as many flights as you like' });
  if (modeOK('race')) {
    const R = (SW.worlds[SW.menuWorld || worldKey] || {}).race;
    rows.push({ key: 'race', name: R.name, sub: R.sub });
  }
  if (classes())
    rows.push({
      key: 'xc',
      name: 'Cross country',
      sub: `${SW.SPORT.filter(modeOK).length} sport and ${SW.OPEN.filter(modeOK).length} open class tasks`
    });
  else if (modeOK('xc'))
    rows.push(
      onlyTask() ? { key: 'xc', name: MODE_NAME('xc'), sub: taskSub('xc') } : { key: 'xc', name: 'Cross country', sub: 'turnpoints' }
    );
  return rows;
};
function pickTop(k) {
  if (k === 'free' || DAY_TYPES[k]) {
    SW.fullDay.pick(DAY_TYPES[k] || 'mid');
    pickMode('free');
  } else if (k !== 'xc') pickMode(k);
  else if (classes()) pickMode(lastIn(xcCls));
  else pickMode('xc');
}
function pickClass(c) {
  if (c === classOf(mode)) return;
  xcCls = c;
  store.set('xcClass', c);
  pickMode(lastIn(c));
}
function drawModes() {
  const cls = classOf(mode);
  radioGroup($('modes'), modeList(), 'mode', topOf(mode), pickTop);
  $('classPick').hidden = $('taskPick').hidden = !cls;
  if (cls) {
    radioGroup(
      $('classes'),
      [
        {
          key: 'sport',
          name: 'Sport class',
          sub: `Falcon, Malibu, Sport 3, Gecko · ${SW.SPORT.filter(modeOK).length} tasks · ${kmSpan(SW.SPORT)}`
        },
        { key: 'open', name: 'Open class', sub: `Litespeed RX, T3 · ${SW.OPEN.filter(modeOK).length} tasks · ${kmSpan(SW.OPEN)}` }
      ],
      'cls',
      cls,
      pickClass
    );
    radioGroup(
      $('tasks'),
      CLS[cls].list.filter(modeOK).map(k => ({ key: k, name: SHORT(MODE_NAME(k)), sub: taskSub(k) })),
      'task',
      mode,
      pickMode
    );
  }
  $('windPick').hidden = isComp() || SW.fullDay.picked() || (SW.race.on && racing()); // a competition day brings its own wind, and so does a day of daily flying
}
/* The restart button of the Daily comp and the Wingman Weekend (the last page). The cross-country competitions have END. restart: what clears it. */
function restartButton(id, arm, restart) {
  const b = document.createElement('button');
  b.className = 'opt';
  b.id = id;
  b.append(span('opt-t', arm.armed() ? 'TAP AGAIN TO RESTART' : 'Restart'), span('opt-s', 'back to day 1, totals cleared'));
  b.addEventListener('click', () =>
    arm.tap(() => {
      restart();
      compChanged('COMPETITION RESTARTED');
    })
  );
  return b;
}
// After a competition was restarted or ended: set its mode up again and redraw the menus.
function compChanged(text) {
  if (isComp()) {
    E.setMode(mode);
    resetRun();
  }
  refreshMenu();
  drawModes();
  showFlash(text, false);
  refreshComp();
}
drawModes();
applyScheme(schemeKey);
const windItems = WLEVELS.map(l => ({ key: l.key, name: l.name, sub: WIND_SUB(l) }));
// The winds that the picked site offers (windMost, app/run-state.js). The pick itself is kept for the other sites.
function drawWinds() {
  if (!isComp() && !SW.fullDay.picked()) setWind(pickedWind());
  const one = steadyRow(SW.worlds[worldKey]); // (a site with one steady wind only says what it is)
  if (one) return radioGroup($('winds'), [{ key: one.key, name: one.name, sub: WIND_SUB(one) }], 'wind', one.key, () => {});
  radioGroup($('winds'), windItems.slice(0, windMost() + 1), 'wind', String(wind.level), k => {
    setWind(+k);
    store.set('windLevel', k);
    updateWind();
  });
}
drawWinds();
/* The skies that the picked site offers (a world's `skies`: [{ key, name, sub }], the first is its usual one; Rio has a sunset and a sea of cloud).
   The pick is kept for each site as 'sky.<site>', and the world reads it itself (SW.skyOf). Only in free flight and freestyle. */
SW.skyOf = key => {
  const w = SW.worlds[key],
    picked = store.get('sky.' + key);
  return !w || !w.skies || !skyOffered() ? null : (w.skies.find(s => s.key === picked) || w.skies[0]).key;
};
const skyOffered = () => (mode === 'free' || mode === 'trick') && !SW.fullDay.picked() && !SW.career.on();
function drawSkies() {
  const w = SW.worlds[worldKey],
    has = !!(w && w.skies) && skyOffered();
  $('skyPick').hidden = !has;
  if (!has) return;
  radioGroup($('skies'), w.skies, 'sky', SW.skyOf(worldKey), k => {
    store.set('sky.' + worldKey, k);
    if (E.world) resetRun(); // (the flight's hour is picked anew)
  });
}
drawSkies();
// Aerotow: free flight and freestyle can start on tow behind the Dragonfly instead of running off the ramp, released by a
// tap at 2000 ft over launch (the dev tow start, src/dev/dev-tools.js startAirborne('l2000')). beginCountdown starts the tow; its bests are
// kept apart (.tow) because the run starts 2000 ft up.
// The tug flies at Lookout only (and at Paradise Airsports, where every flight starts behind it: towOnly). A start on tow picked at Lookout is
// remembered, and counts for nothing at another site.
SW.towChoice = () => worldKey === 'lookout' && (mode === 'free' || mode === 'trick') && !SW.fullDay.picked();
SW.towOn = () => SW.towChoice() && store.get('launchKind') === 'tow' && !SW.career.on();
radioGroup(
  $('launchKinds'),
  [
    { key: 'ramp', name: 'From launch', sub: 'run off the ramp' },
    { key: 'tow', name: 'Aerotow', sub: 'let go any time, 2000 ft over launch' },
    // (DEV, Lookout only: from the cart in the landing field, src/sim/aerotow.js)
    ...(SW.aerotow && SW.aerotow.feat()
      ? [{ key: 'field', name: 'Aerotow from the field', sub: 'Lookout: off the cart behind the tug' }]
      : [])
  ],
  'launch',
  ['tow', 'field'].includes(store.get('launchKind')) && (store.get('launchKind') === 'tow' || (SW.aerotow && SW.aerotow.feat()))
    ? store.get('launchKind')
    : 'ramp',
  k => {
    store.set('launchKind', k);
    refreshMenu();
  }
);
/* Training hills: which of the two you launch from, 'small' or 'big' (LAUNCHES in src/world/worlds/hills-ground.js). The site's start follows it. */
SW.hill = () => SW.lessons.hill() || ((SW.career.hill() || store.get('hill')) === 'big' ? 'big' : 'small'); // (a lesson has its own)
const drawHills = () =>
  radioGroup(
    $('hills'),
    [
      { key: 'small', name: 'Small hill', sub: 'faces southeast' },
      { key: 'big', name: 'Big hill', sub: 'faces north' }
    ],
    'hill',
    SW.hill(),
    k => {
      store.set('hill', k);
      refreshMenu();
    }
  );
drawHills();
/* The training hills' lessons (src/modes/lessons.js): a button for each on the hills' page, which flies it at once. The next one opens when the one
   before it is passed. */
function drawLessons() {
  $('lessonPick').hidden = worldKey !== 'hills';
  $('lessons').replaceChildren(
    ...SW.lessons.LESSONS.map((l, n) => {
      const b = document.createElement('button');
      b.className = 'btn ghost';
      b.textContent = `${n + 1}. ${l.name}${SW.lessons.passed(n) ? ' \u2713' : ''}`;
      b.disabled = !SW.lessons.open(n);
      b.addEventListener('click', () => {
        const words = SW.talkWords.brief(n, 'alpha');
        if (words.length) SW.talk.show(words, () => SW.lessons.start(n));
        else SW.lessons.start(n);
      });
      return b;
    })
  );
}
/* A lesson has the Alpha, its own hill and its own wind, and none of that changes what you picked for yourself: your glider and wind come back when
   you leave for the menu (leaveLesson). */
let ownPicks = null;
SW.lessons.start = (n = SW.lessons.next()) => {
  if (state === 'loading' || !SW.lessons.open(n)) return;
  if (worldKey !== 'hills') switchWorld('hills');
  ownPicks = ownPicks || { glider: GL.key, wind: wind.level };
  SW.lessons.set(n);
  applyGlider('alpha');
  const perm = enableSensors();
  initAudio();
  tryFullscreen();
  requestWake();
  perm.then(() => ensureWorld(beginCountdown, leaveLesson));
};
function leaveLesson() {
  SW.lessons.leave();
  if (!ownPicks) return;
  if (worldKey === 'hills') applyGlider(ownPicks.glider);
  setWind(ownPicks.wind);
  ownPicks = null;
}
const dayCompArm = twoTaps(refreshMenu, () => SW.fullDay.comp());
// The last page for the flight types that fly a whole day: the fog, where the comp stands, and the button's words.
function drawDays() {
  const comp = SW.fullDay.comp(),
    d = SW.fullDay.info(),
    under = d.started && !d.over;
  $('windPick').hidden = isComp() || SW.fullDay.picked() || (SW.race.on && racing());
  $('gearTitle').textContent = SW.fullDay.picked() ? 'Your glider' : 'Glider and wind'; // (the day brings its wind)
  $('fogPick').hidden = !SW.fullDay.picked() || comp;
  radioGroup(
    $('dayFogs'),
    [
      { key: 'chance', name: 'By chance', sub: '7 mornings in 10' },
      { key: 'thick', name: 'Thick', sub: 'the whole valley' },
      { key: 'light', name: 'Light', sub: 'thin, and gone early' },
      { key: 'none', name: 'None', sub: 'clear all day' }
    ],
    'fog',
    SW.fullDay.fogPick(),
    k => {
      SW.fullDay.pickFog(k);
      refreshMenu();
    }
  );
  $('btnFly').textContent = !SW.fullDay.picked()
    ? 'LAUNCH'
    : under
      ? 'CONTINUE'
      : !comp
        ? 'START DAY'
        : SW.fullDay.waiting()
          ? `SEE DAY ${d.no}`
          : d.compOver
            ? SW.fullDay.weekend()
              ? 'NEW WEEKEND'
              : 'NEW COMP'
            : `START DAY ${d.done + 1}`;
  $('dayCompState').hidden = !comp;
  $('dayCompRow').innerHTML = '';
  if (!comp) return;
  $('dayCompState').textContent = dayCompLine(d, under);
  if ((d.done && !d.compOver) || under) $('dayCompRow').append(restartButton('btnDayCompRestart', dayCompArm, SW.fullDay.restartComp));
}
// Where the Daily comp or the Wingman Weekend stands, in a sentence or two.
function dayCompLine(d, under) {
  const all = SW.fullDay.standings(),
    you = all.findIndex(r => r.you),
    n = SW.fullDay.days(),
    week = SW.fullDay.weekend();
  const placed = !d.done
    ? ''
    : week
      ? `${ordinal(you + 1)} of ${all.length} with ${all[you].pts} of ${100 * d.done} points`
      : `${ordinal(you + 1)} of ${all.length} with ${fmtN(all[you].pts)} points and ${SW.fullDay.inAir(all[you].air)} in the air`;
  if (d.compOver)
    return `The last ${week ? 'weekend' : 'comp'} is over: you came ${placed}. NEW ${week ? 'WEEKEND' : 'COMP'} starts another from day 1.`;
  if (SW.fullDay.waiting()) return `Day ${d.no} of ${n} is over for you. SEE DAY ${d.no} shows how the others did.`;
  const today = under ? `Day ${d.done + 1} of ${n} is under way, ${SW.day.text(d.hour)}.` : `Day ${d.done + 1} of ${n} is next.`;
  const course = week && likeOf(GL.key) !== 'falcon' ? ` The task: ${SW.fullDay.course().sub}.` : '';
  return today + course + (placed ? ` You are ${placed}.` : '');
}
// What a flight of the Wingman Weekend is worth, for the glider picked (src/modes/wingman.js).
const weekendNote = () => {
  const fly =
    likeOf(GL.key) === 'falcon'
      ? 'The Falcon gets a point for every minute in the air, up to 60'
      : 'The Sport 3 flies a cross-country task, another one each day: 60 points for all of it, shared evenly between its turnpoints and goal';
  const [bull, ...rings] = SW.wingman.RINGS.map(r => r[1]);
  return (
    'Three days against ten other pilots, who launch right behind you. Only your best flight of each day counts, up to 100 points, so 300 is a perfect weekend. ' +
    `${fly}. The landing: ${bull} for the bullseye, ${rings.join(', ')} for the rings around it, ${SW.wingman.SAFE} for a safe landing anywhere else. ` +
    'The best three win a trophy. You keep your glider to the end; open class gliders are not allowed. '
  );
};
function dayNote() {
  const d = SW.fullDay.info(),
    n = d.flights.length;
  return (
    (d.started && !d.over && !SW.fullDay.comp()
      ? `Your day stands at ${SW.day.text(d.hour)}, with ${n} flight${n === 1 ? '' : 's'}, ${SW.fullDay.inAir(d.air)} in the air and ${fmtN(d.pts)} points. `
      : '') +
    (SW.fullDay.weekend()
      ? weekendNote()
      : SW.fullDay.comp()
        ? 'Five days in a row against five other pilots. Each day the most time in the air is worth 1,000 points, and so is the most height over launch; everyone else gets their share of that. The most points after day 5 wins. '
        : '') +
    'Fly as often as you like from 6:40 AM, just before sunrise, to 8:20 PM, just after sunset. Time runs normally at setup, on the ramp and in flight. You return to the top an hour after landing. ' +
    'A broken tube takes 4 hours to mend. Anything worse, an injury, or hitting a tree ends the day. ' +
    'Every day has a wind of its own, mostly 4 to 12 mph and seldom calm or very strong; before 9:30 AM it blows from behind. ' +
    'Thermals start at 11, small and rough, and are strongest from 2 to 4 PM. ' +
    'After 6 the whole ridge gives off smooth, gentle lift until just before sunset. ' +
    'Morning fog is gone by 10:30. When it is thick it hides the landing field until 8 to 9:30, longer with less wind.'
  );
}
const refreshWindSubs = () =>
  $('winds')
    .querySelectorAll('[role=radio]')
    .forEach(b => {
      const e = b.querySelector('.opt-s');
      if (e) e.textContent = WIND_SUB(steadyRow(SW.worlds[worldKey]) || WLEVELS[+b.dataset.wind]);
    });
// Class gliders: open class (its tasks, its competition) flies only the Moyes Litespeed RX and the Wills Wing T3, sport class only the Falcon, the Malibu, the Sport 3 and the Gecko. A
// glider a mode does not allow is not listed at all. The other pilots fly copies of your glider.
// To let a class fly another glider, add its key (src/config/gliders.js) here; refreshMenu says which one you get when yours is not allowed.
const CLASS_GL = { sport: ['falcon', 'malibu', 'sport', 'gecko'], open: ['rx', 't3'] };
const gClass = () => classOf(mode);
const glidersIn = () => (gClass() ? CLASS_GL[gClass()] : SW.fullDay.gliders()); // null: all of them
// Some gliders fly only at some sites (GL.sites), and the training hills have only some gliders
const gliderHere = k => {
  if (SW.career.on()) return k === SW.career.current().glider; // (career mode says which, also the Alpha at Lookout)
  const { gliders } = SW.worlds[worldKey];
  return (!GLIDERS[k].sites || GLIDERS[k].sites.includes(worldKey)) && (!gliders || gliders.includes(k));
};
const gliderOK = k => gliderHere(k) && (!glidersIn() || glidersIn().includes(k));
// The glider for a site or class that does not have yours: your pick there, else the Sport 3, else the first it has.
function otherGlider() {
  const hills = worldKey === 'hills',
    all = hills ? SW.worlds.hills.gliders : Object.keys(GLIDERS),
    ok = all.filter(k => GLIDERS[k] && gliderOK(k)),
    was = store.get(hills ? 'gliderHills' : 'glider');
  return !glidersIn() && ok.includes(was) ? was : ok.includes('sport') ? 'sport' : ok[0];
}
const drawGliders = () =>
  radioGroup(
    $('gliders'),
    Object.values(GLIDERS)
      .filter(g => gliderOK(g.key))
      .map(g => ({ key: g.key, name: g.name, sub: g.sub })),
    'glider',
    GL.key,
    k => {
      applyGlider(k);
      if (SW.fullDay.weekend()) refreshMenu(); // (its page says what this glider scores)
    }
  );
drawGliders();
applyGlider(worldKey === 'hills' ? otherGlider() : GL.key);
// The save key of the best score here. The version (.v2, .v3) goes up when a mode's scoring changes, so old scores no longer count; flights
// that start on tow (.tow) those of a Full day (.day) and of a Wingman Weekend (.wing) are kept apart.
const bestKey = () =>
  `best.${worldKey}.${mode}${bestSuffix(mode, SW.towOn() || !!(SW.aerotow && (SW.aerotow.picked() || SW.aerotow.dropPicked())), SW.fullDay.picked())}${SW.career.on() ? '.career' : ''}`;
// world: whose task it is. A task that got another course under its old key (rev) starts afresh
function bestSuffix(m, tow, day, world = worldKey) {
  const t = ((SW.worlds[world] || {}).xcTasks || {})[m];
  if (day && SW.fullDay.weekend()) return '.v2.wing'; // (up to 100 points a flight)
  if (m === 'race' && SW.race.timed(world)) return '.time1'; // (seconds: the lowest is the best)
  if (m === 'race' && SW.race.on) return '.course1'; // (the course down toward Cloudland)
  return (
    (['race', 'trick', 'free'].includes(m) ? '.v2' : '.v3') +
    (t && t.rev > 1 ? `.c${t.rev}` : '') +
    (tow ? '.tow' : '') +
    (day ? '.day' : '')
  );
}
// A result in words: points, or the time of a race for time (src/modes/race.js)
const timedRace = () => mode === 'race' && SW.race.timed();
const bestWords = b => (timedRace() ? fmt(b) : `${fmtN(b)} points`);
const getBest = () => {
  const b = parseFloat(store.get(bestKey()));
  return isFinite(b) ? b : null;
};
function refreshMenu() {
  if (!gliderOK(GL.key)) applyGlider(otherGlider()); // entering a class or site on a glider it does not have: switch to one it has
  drawGliders();
  const w = SW.worlds[worldKey],
    b = getBest();
  $('worldTag').textContent = w.tag;
  $('worldBlurb').textContent = w.blurb;
  const credit = $('worldCredit'); // whose map data it is, for a site that has to say so (the Simulator's page only)
  if (credit) {
    credit.textContent = w.credit || '';
    credit.hidden = !w.credit;
  }
  $('gearNote').textContent =
    (gClass()
      ? `${gClass() === 'open' ? 'Open' : 'Sport'} class flies ${gClass() === 'open' ? 'the Litespeed RX or the T3' : 'the Falcon, the Malibu, the Sport 3 or the Gecko'}; pick the other class in the task step for other gliders.`
      : '') +
    (isComp() ? ' A competition day brings its own wind.' : '') +
    (SW.fullDay.picked() ? dayNote() : '');
  drawDays();
  drawLessons();
  $('hillPick').hidden = worldKey !== 'hills';
  $('launchPick').hidden = !SW.towChoice();
  $('bestMenu').textContent = b ? `Your best here: ${bestWords(b)}.${mode === 'race' ? SW.race.best(b) : ''}` : '';
  drawWinds();
  drawSkies();
  drawWorlds();
  menuSync();
}
/* Picking a site (switchWorld) only changes the menu (task list from the world's data, no 3D). The world is built once, at LAUNCH (ensureWorld).
   SW.menuWorld: the picked site while it is not the one that is built. On phones that is also so at start-up, when none is. */
// Go to free flight, or to the race of a site that has nothing else, when the site picked has no race, task or competition of the saved kind.
function fallbackMode() {
  if (modeOK(mode)) return;
  mode = modeOK('free') ? 'free' : 'race';
  store.set('mode', mode);
}
function switchWorld(k) {
  const moved = (k === 'hills') !== (worldKey === 'hills');
  worldKey = k;
  regionKey = null;
  store.set('world', k);
  if (E.world && k === E.world.key) {
    SW.menuWorld = null;
    SW.xc.unpreview();
  } else {
    SW.menuWorld = k;
    SW.xc.preview(SW.worlds[k]);
  }
  fallbackMode();
  drawModes();
  if (moved) applyGlider(otherGlider()); // (the hills remember their own glider)
  refreshMenu();
}
/* Have the picked site's world ready, then call cb (which launches, or opens the flight analysis). At once when it is already built.
   Otherwise the loading screen shows and, in order:
     1. the first time: the world files are downloaded, then run (src/world/world-files.js), with a progress bar and BACK;
     2. the world is built (E.loadWorld). That blocks the page for some seconds, so the screen says so before it starts.
   When something fails the loading screen says what, with TRY AGAIN and BACK. onBack: anything the caller must put back on BACK. */
function ensureWorld(cb, onBack) {
  if (E.world && !SW.menuWorld) {
    cb();
    return;
  }
  const site = SW.worlds[worldKey].name,
    before = state; // 'menu', or the results screen's state when a competition moves to the other site
  const pause = ms => new Promise(done => setTimeout(done, ms)); // (40 ms: enough for the screen to draw what it was just told)

  function back() {
    SW.worldFiles.stop();
    loadingScreen.close();
    state = before;
    if (onBack) onBack();
    stillMenu.hush();
  }
  const files = () =>
    SW.worldFiles.get(worldKey, {
      download(part) {
        loadingScreen.cancelable(back);
        loadingScreen.step(`Step 1 of 3: downloading the map, ${Math.floor(100 * part)}%`, part);
      },
      run(done, all) {
        loadingScreen.cancelable(null);
        loadingScreen.step(`Step 2 of 3: unpacking the map, ${done + 1} of ${all}`, done / all);
      }
    });
  function build() {
    SW.menuWorld = null;
    SW.xc.real = null;
    E.loadWorld(worldKey);
    fallbackMode();
    E.setMode(mode);
    resetRun();
    drawModes();
    refreshMenu();
  }
  function failed(e) {
    if (e.why === 'stopped') return; // BACK was pressed
    console.error(e);
    SW.menuWorld = worldKey; // still to be built
    SW.xc.preview(SW.worlds[worldKey]);
    // This page is older than the map files it just got: trying again can't help, a new page does. The site, mode and glider picked are saved
    if (SW.keptFile.updated)
      return loadingScreen.failed(
        'The game was updated while this page was open. Reload to fly with the new version.',
        () => location.reload(),
        back,
        'RELOAD'
      );
    loadingScreen.failed(
      e.why === 'download'
        ? 'The map did not finish downloading. Check your signal and try again; what has arrived is kept.'
        : !E.renderer
          ? 'This browser could not start the 3D view. Close other tabs or apps and try again.'
          : 'The mountain could not be built. Try again, or reload the page.',
      start,
      back
    );
  }
  async function start() {
    const firstTime = !SW.worldFiles.ready(worldKey);
    state = 'loading';
    loadingScreen.open(site);
    await pause(40);
    try {
      await files();
      if (maxIsNew())
        loadingScreen.step(
          'First start on Max: making its graphics. The screen stands still for up to a minute; next time it takes seconds.',
          1
        );
      else if (firstTime) loadingScreen.step('Step 3 of 3: building the mountain. The screen stands still for a few seconds.', 1);
      if (firstTime || maxIsNew()) await pause(40);
      build();
    } catch (e) {
      failed(e);
      return;
    }
    state = 'menu';
    cb();
    stillMenu.whenDrawn(() => {
      if (quality === 'max') store.set('maxMade', String(SW_BUILD.n));
      loadingScreen.close();
    });
  }
  start();
}

// What the result screen says you hit or did wrong, by crash cause (the kind of thing hit, or how the launch or landing failed).
const CAUSE = {
  'tow-tip': 'A wing tip caught the ground on the cart',
  'tow-early': 'Pushed out on the cart: it came off too slow and dropped',
  ground: 'Hit the ground',
  tree: 'Clipped a tree',
  downtube: 'A bent downtube',
  chalet: 'Hit a building',
  'cable car pylon': 'Hit a cable car pylon',
  gondola: 'Hit a gondola',
  cable: 'Flew into a power line',
  'power pole': 'Hit a power pole',
  fence: 'Hit a fence',
  car: 'Hit a parked car',
  clubhouse: 'Hit the clubhouse',
  glider: 'Hit a parked glider',
  church: 'Hit the church',
  'church spire': 'Hit the church spire',
  'gate pole': 'Hit a gate pole',
  'gate flag': 'Hit a gate flag',
  office: 'Hit the flight park office',
  rock: 'Hit the rock',
  cliff: 'Hit the cliff',
  'launch-pop': 'Blew the launch: the nose popped up',
  'launch-nose': 'Blew the launch: the nose went in',
  'launch-wing': 'Blew the launch: the wind lifted a wing',
  'launch-trip': 'Blew the launch: you tripped on the run',
  'launch-dive': 'Blew the launch: you dived off before the wing carried you',
  'launch-tail': 'Blew the launch: with the wind from behind the wing had too little air',
  belly: 'Belly landing: go upright on final (tap below 50 ft)',
  whack: 'Whacked: flared too late',
  balloon: 'Flared too early: ballooned and stalled in',
  lawndart: 'Lawn darted: ballooned the flare, stalled and went in nose first'
};
/* What your crash costs you in a competition (src/modes/comp.js SW.recoveryOf: a broken tube 1 day, an injury 3, a totaled glider out
     for good), from the crash tier (S.crashTier, src/sim/scoring.js crash) and whether you were hurt. {} when it costs nothing. */
const youRecovery = () => {
  if (!isComp() || state !== 'crashed') return {};
  const tier = S.crashTier || 0; // (a spare part of career mode mends the break: then only an injury costs days)
  return SW.recoveryOf(youInjured(), SW.career.spared() && tier < 3 ? 0 : tier);
};
const dayList = (a, b) => (a === b ? `day ${a}` : b === a + 1 ? `days ${a} and ${b}` : `days ${a} to ${b}`);
// The result's line for it, in plain words. day: today's day number (from 1); n: days in the competition.
function recoveryText(rec, day, n) {
  if (rec.out) return 'The glider is destroyed. Your competition is over; the others fly the remaining days.';
  if (!rec.miss) return '';
  const a = day + 1,
    b = Math.min(n, day + rec.miss),
    what = rec.why === 'tube' ? 'You miss' : 'You are injured and miss'; // (the crash line above already says what broke)
  if (a > n) return '';
  return `${what} ${dayList(a, b)}${rec.why === 'tube' ? ' while it\u2019s repaired' : ''}.${
    day + rec.miss >= n
      ? ' That is the end of the competition for you; the others fly the remaining days.'
      : ` You are back on day ${b + 1}.`
  }`;
}
/* Competition day points: placement first, everything else second. Each place is worth 1,000 more than the one below
     (goal times first, then distance), and all the other points (turnpoints, goal, height, distance, triangles, landing...) are scaled into
     0-999 against the day's best, so they add up over the days but can never lift a pilot above someone who placed ahead of them.
     Injured that day, or already out of the competition: no points. */
function compDayPts(rows) {
  const live = rows.filter(r => !r.dnf),
    n = live.length,
    other = r => Math.max(0, r.pts - (n - r.place) * FF_PTS.place),
    top = Math.max(1, ...live.map(other));
  return rows
    .map(r => ({
      ...r,
      flight: r.dnf ? 0 : other(r),
      pts: r.dnf || r.injured ? 0 : (n - r.place + 1) * 1000 + Math.round((999 * other(r)) / top)
    }))
    .sort((a, b) => a.place - b.place);
}
/* You are missing days (a broken tube or an injury) or out for good: the other pilots fly those days now, so the standings on the results
     screen of the day you crashed are complete and the next launch is the first day you can fly. until: the day (0 = day 1) to stop
     before; the end of the competition when left out. Each day is worked out from each pilot's form (SW.rivals.quickDay), not flown.
     It must not disturb the flight you just flew, because its results screen, ANALYSIS and HIGHLIGHTS still need it: so this does not call
     resetRun (which clears the flight log and the highlight recording). It saves the other pilots, the task and the wind first, sets up each
     remaining day with only what quickDay reads, and puts everything back at the end. Returns the first day the others flew without you. */
function simDays(until) {
  const X = SW.xc,
    from = SW.comp.day + 1,
    keep = {
      pilots: SW.rivals.saveDay(),
      task: { key: X.key, next: X.next, reachedGoal: X.reachedGoal, goalTime: X.goalTime, started: X.started },
      done: X.points.map(p => [p.done, p.mat.opacity]),
      wind: { level: wind.level, on: wind.on, dayCross: wind.dayCross, dayOff: wind.dayOff }
    };
  let away = false; // a day at a site that is not loaded (a 14-day competition's Henson's Gap days)
  while (!SW.comp.done() && (until == null || SW.comp.day < until)) {
    const site = SW.comp.taskWorld();
    if (site === E.world.key)
      E.setMode(mode); // that day's task
    else away = X.useData(SW.worlds[site], SW.comp.taskKey()) || away; // (its task as data only; nothing is loaded)
    setWind(SW.comp.wind()); // that day's wind
    X.reset();
    SW.rivals.order = SW.comp.order();
    SW.rivals.outNames = SW.comp.out();
    SW.rivals.reset();
    SW.rivals.quickDay(site === E.world.key ? null : SW.worlds[site]);
    let rows = SW.rivals
      .results({ pts: 0, dist: 0, goalTime: 0 })
      .filter(r => !r.you)
      .sort((a, b) => a.place - b.place);
    rows.forEach((r, i) => {
      if (!r.dnf) r.place = i + 1;
    });
    rows = rows.concat([
      { name: 'YOU', you: true, pts: 0, status: SW.outStatus(SW.comp.why('YOU')), place: rows.length + 1, dnf: true, sat: true }
    ]);
    SW.comp.recordDay(compDayPts(rows));
  }
  // put the day you flew back: its task and progress, its wind, and the other pilots where they were
  if (away) X.unpreview();
  X.select(keep.task.key);
  X.showOnly(keep.task.key);
  Object.assign(X, keep.task);
  X.points.forEach((p, i) => {
    [p.done, p.mat.opacity] = keep.done[i];
  });
  Object.assign(wind, keep.wind);
  SW.rivals.restoreDay(keep.pilots);
  return from;
}
// Text made safe to put in html.
const escHtml = t => String(t).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
/* Everyone's points for the day, under the result: cross-country with the other pilots. In the competition the day is
     added to the running totals (src/modes/comp.js) and the table shows the day and the totals; the next launch is the next day's task. */
function showDayTable(final) {
  const el = $('resTable'),
    X = SW.xc;
  el.hidden = true;
  el.innerHTML = '';
  $('btnAgain').textContent = 'LAUNCH AGAIN';
  $('btnAgain').disabled = false;
  delete $('resTitle').dataset.comp;
  delete $('resTitle').dataset.day;
  el.classList.remove('tsRes');
  const brief = !!SW.tour.event(); // (a comp of the Tour: its summary comes first, ui/tour-ui.js, so these tables are short)
  if (!xcMode() || !X.task) return null;
  let rows = SW.rivals.results({ pts: final, dist: X.distance(S.pos), goalTime: X.reachedGoal ? X.goalTime : 0 });
  if (isComp()) {
    // your crash: an injury scores nothing that day; what it costs in days comes from youRecovery (the rows' miss / why / out)
    const rec = youRecovery(),
      hurt = youInjured(),
      tier = S.crashTier || 0,
      what = hurt ? 'INJURED' : tier >= 3 ? 'GLIDER DESTROYED' : tier === 2 ? 'BROKE THE FRAME' : tier === 1 ? 'BROKE A TUBE' : '';
    rows = rows.map(r => (r.you ? { ...r, ...rec, status: what ? `${what} · ${r.status}` : r.status, injured: hurt } : r));
    rows = compDayPts(rows);
    const me = rows.find(r => r.you);
    if (me) $('resTitle').dataset.comp = me.pts;
  }
  const table = (title, list, cols) =>
    `<h3>${escHtml(title)}</h3><table><tbody>${list
      .map(
        (r, i) =>
          `<tr class="${r.you ? 'you' : ''}"><td>${i + 1}</td><td>${escHtml(r.name)}</td>${cols(r)
            .map(c => `<td>${escHtml(c)}</td>`)
            .join('')}</tr>`
      )
      .join('')}</tbody></table>`;
  const placePts = r => (rows.length - r.place + 1) * 1000; // (1,000 for each place)
  let html = table(
      brief
        ? `EVERYBODY ON DAY ${SW.comp.day + 1}`
        : isComp()
          ? `DAY ${SW.comp.day + 1} · ${X.task.name.replace(/^Lookout /, '')} · PLACE ×1000 + FLIGHT POINTS (UP TO 999)`
          : 'TODAY',
      rows,
      r =>
        !isComp() || brief
          ? [r.status, r.dnf || r.injured ? '0' : fmtN(r.pts)]
          : r.dnf || r.injured
            ? [r.status, '-', '0']
            : [r.status, `${fmtN(placePts(r))} + ${fmtN(r.pts - placePts(r))}`, fmtN(r.pts)]
    ),
    tag = null;
  if (isComp() && !SW.comp.done()) {
    const day = SW.comp.day + 1,
      n = SW.comp.nDays();
    // Adds the competition's standings so far under a title; returns your place in them ("3rd").
    const standings = title => {
      const tot = SW.comp.totals();
      html += table(title, tot, r => [fmtN(r.pts)]);
      return ordinal(tot.findIndex(r => r.you) + 1);
    };
    const why = () => ({ totaled: 'GLIDER DESTROYED', tube: 'REPAIRS' })[SW.comp.why('YOU')] || 'INJURED',
      outTag = place => `${why()} · OUT OF THE COMPETITION · ${place}`;
    SW.comp.recordDay(rows);
    const place = standings(SW.comp.done() ? 'FINAL STANDINGS' : `TOTAL AFTER DAY ${day} OF ${n}`);
    let again = 'NEW COMPETITION'; // the words on the launch button
    if (SW.comp.done()) {
      tag = SW.comp.outForGood('YOU') ? outTag(place) : place === '1st' ? 'COMPETITION WINNER' : `COMPETITION OVER · ${place}`;
    } else if (SW.comp.over()) {
      // out for good, or the days you must miss reach the end: the others fly the remaining days now and the final standings show here
      const fromDay = simDays();
      tag = outTag(standings(`FINAL STANDINGS · THE OTHER PILOTS FLEW ${dayList(fromDay, n).toUpperCase()} WITHOUT YOU`));
    } else {
      const back = SW.comp.backOn('YOU');
      if (back) {
        // missing days: the others fly them now; you are back on the first day you can fly
        const fromDay = simDays(back);
        tag = `${why()} · BACK ON DAY ${back + 1} · ${standings(
          `TOTAL AFTER DAY ${back} OF ${n} · THE OTHER PILOTS FLEW ${dayList(fromDay, back).toUpperCase()} WITHOUT YOU`
        )} OVERALL`;
      } else tag = `DAY ${day} OF ${n} · ${place} OVERALL`;
      again = `FLY DAY ${(back || day) + 1}`;
      E.setMode(mode); // the next day's task
    }
    $('btnAgain').textContent = again;
  }
  el.innerHTML = html;
  el.hidden = false;
  return tag;
}
// The parts of the results screen that belong to one flight. Hidden when it shows a whole Full day (src/ui/setup-area.js endDay).
function flightParts(on) {
  result.classList.remove('brief'); // (career mode: only the main thing, and the rest behind DETAILS: ui/career-ui.js brief())
  $('resMore').textContent = '';
  $('btnResMore').hidden = true;
  $('resStats').hidden = $('btnAnalysis').hidden = !on;
  $('btnDayAnalysis').hidden = $('btnDayWeather').hidden = $('resTrophies').hidden = true; // (setup-area.js shows them with a day's results)
  if (on) return;
  for (const id of ['resParts', 'btnHowRes', 'btnHighlights', 'btnSaveReel']) $(id).hidden = true;
  $('resBoard').textContent = '';
}
function showResult(kind, lost) {
  if (SW.igc.on()) return SW.igc.showEnd(); // a real flight from a file: no points (src/modes/igc-play.js)
  if (WATCH.on) {
    WATCH.pending = [kind, lost];
    return;
  } // watching the other pilots after you landed: the result waits until you come back (src/modes/spectate.js)
  hud.hidden = true;
  result.hidden = false;
  pauseMenu.hidden = true;
  flightParts(true);
  $('btnHowRes').hidden = kind !== 'crash';
  window.__howCrash = /^launch/.test(crashCause)
    ? 'launch'
    : /^(belly|lawndart|balloon|whack|ground)$/.test(crashCause)
      ? 'landing'
      : 'steer'; // crash screen: link to the matching help section (src/ui/howto.js)
  const total = elapsed + penalty,
    list = gates();
  let final,
    tag,
    sub,
    partsRows = null;
  const speed = ['launch-tail', 'breakup'].includes(crashCause) ? '' : ` at ${spdF(S.v)} ${spdU()}`; // (its sentence speaks of the wind, and this isn't the wind's speed)
  const why = `${crashCause === 'breakup' ? SW.breakup.words() : CAUSE[crashCause] || 'Crashed'}${speed}.${CRASH.damage ? ' ' + CRASH.damage : ''}`; // (what broke: src/render/crash-fx.js)
  if (ffOn()) {
    // free flight and cross-country: the flight scored on its own terms (src/sim/free-score.js)
    if (xcMode() && SW.xc.task) SW.rivals.finishDay(rivalT); // the other pilots fly out the day first: placing is final
    const parts = ffParts();
    final = ffTotal();
    tag = kind === 'crash' ? (SW.breakup.soft() ? 'DOWN BY PARACHUTE' : 'CRASHED') : 'LANDED';
    if (xcMode()) {
      // cross-country: free-flight points with the turnpoints on top
      tag = SW.xc.reachedGoal ? (xcPlace() === 1 ? 'WINNER' : 'GOAL') : kind === 'crash' ? 'CRASHED' : 'LANDED OUT';
      if (!SW.xc.started) parts.unshift(['Start', 0, 'the task had not started (climb window)']);
    }
    sub =
      kind === 'crash'
        ? why + (FF.landPts < 0 ? '' : ' No landing points.')
        : xcMode() && !SW.xc.reachedGoal
          ? 'Landed safely, short of goal.'
          : 'Landed safely.'; // one sentence on why
    if (SW.wingman.on()) {
      // a flight of the Wingman Weekend has points of its own (src/modes/wingman.js)
      const won = SW.wingman.yours();
      final = won.pts;
      if (won.where === 'NOT LANDED') sub = 'You ended the flight in the air: nothing for the landing.';
      if (won.where === 'SAFE') sub = `Landed safely, outside the rings: ${won.land} points.`;
    }
    partsRows = SW.wingman.on()
      ? SW.wingman.parts()
      : parts.filter(q => q[1] > 0 || /Airtime|Landing|Spot|Turnpoints|Start|Placing/.test(q[0]));
  } else {
    const timeBonus = kind === 'finish' ? Math.max(0, Math.round((E.world.timeBase - total) * (E.world.timePoints || 30))) : 0;
    final = Math.round(score.banked + timeBonus);
    if (timedRace()) final = kind === 'finish' ? Math.round(SW.race.time() * 100) / 100 : 0;
    if (kind === 'finish' && timedRace()) {
      const off = SW.race.close(),
        missed = list.length - hits;
      tag = 'FINISH';
      sub =
        `Flown in ${fmt(elapsed)}, minus ${off.toFixed(1)} s for flying close${missed ? `, plus ${penalty} s for ${missed} missed gate${missed > 1 ? 's' : ''}` : ''}. ${missed ? '' : 'Every gate.'}`.trim();
    } else if (kind === 'finish') {
      tag = 'FINISH';
      sub = `Style ${fmtN(score.banked)} + time bonus ${fmtN(timeBonus)}. ${hits === list.length ? 'Every gate.' : `${list.length - hits} gate${list.length - hits > 1 ? 's' : ''} missed.`}`;
    } else if (kind === 'end') {
      tag = 'FLIGHT OVER';
      sub = 'Landed it safely. Points banked.';
    } else if (kind === 'landed') {
      tag = 'LANDED';
      sub = `You landed before the finish. ${timedRace() ? 'A time counts' : 'Race scores count'} only when you finish.`;
    } else {
      tag = 'CRASHED';
      sub = lost > 0 ? `${why} Unbanked combo of ${fmtN(lost)} lost.` : why;
    }
  }
  if (racing()) sub = `${sub} ${SW.race.result(kind, final).words}`.trim(); // (the medal: src/modes/race.js)
  if (freestyle()) {
    sub = `${sub}\n${fsSummary()}`;
  } // (the swoops and tricks: src/modes/freestyle.js)
  const hills = worldKey === 'hills' ? SW.hillResult(kind) : null; // the training hills: no points (src/ui/hill-result.js)
  if (hills) {
    final = 0;
    partsRows = null;
    ({ tag } = hills);
    sub = ''; // (Dusty says it, on a card of his own: src/ui/talk.js)
  }
  if (S.injured || (xcMode() && youInjured())) {
    final = 0;
    tag = 'INJURED';
    sub = `${why} The pilot is injured: no points for this flight.`;
  } // a hard lawn dart (src/sim/landing.js)
  const career = SW.careerUi ? SW.careerUi.judge() : () => {}; // (before the day writes the flight down, and before what a crash costs: a spare part)
  if (isComp() && !SW.comp.done()) {
    const rt = recoveryText(youRecovery(), SW.comp.day + 1, SW.comp.nDays());
    if (rt) sub = `${sub}\n${rt}`;
  } // (what the crash costs you in the competition: days missed, or the end of it)
  const compTag = showDayTable(final),
    flown = setupArea.flightDone(final, tag), // (a flight of a day of daily flying: { tag, note })
    dayTag = compTag || (flown && flown.tag);
  if (flown && flown.note) sub = `${sub} ${flown.note}`;
  let best = getBest();
  const counts = racing() ? kind === 'finish' : final > 0;
  const isBest = counts && final > 0 && (best === null || (timedRace() ? final < best : final > best));
  if (isBest) {
    store.set(bestKey(), final);
    store.set(
      'date.' + bestKey(),
      SW.career.on() ? `Day ${SW.career.current().day}` : new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
    );
    best = final;
    tag = 'NEW BEST';
    const tr = SW.analysis.pack();
    if (tr) store.set('track.' + bestKey(), tr);
  } // your best flight's track, for the scoreboard's analysis
  if (dayTag) tag = dayTag + (isBest ? ' · NEW BEST' : ''); // (competition day)
  $('btnAnalysis').hidden = !!hills; // (no analysis, highlights or SAVE REEL at the training hills)
  $('btnHighlights').hidden = !!hills || !hlCan(); // (the highlight reel, freestyle and free flight: src/modes/highlights.js)
  SW.highlights.recShow(); // (SAVE REEL beside it)
  $('resTag').textContent = tag;
  $('resSub').textContent = sub;
  $('resSub').style.whiteSpace = freestyle() ? 'pre-line' : '';
  $('resTitle').textContent =
    $('resTitle').dataset.day ||
    ($('resTitle').dataset.comp
      ? `${fmtN(+$('resTitle').dataset.comp)} day pts`
      : timedRace()
        ? final
          ? fmt(final)
          : 'No time'
        : `${fmtN(final)} pts`); // (competition: placement-first day points; the flight points below are the secondary part)
  if (hills) $('resTitle').textContent = hills.title;
  const lesson = hills && SW.lessons.judge(kind); // a lesson: passed, or try again (src/modes/lessons.js)
  if (hills) {
    SW.talk.queue(SW.talkWords.hill((lesson && lesson.sentence) || hills.sub));
    // (passed: what the next lesson is about, while they're at it)
    // (in career mode that waits until the next lesson starts, after any card that is due: H1 before the big hill)
    if (lesson && lesson.button === 'NEXT LESSON' && !SW.career.on()) SW.talk.queue(SW.talkWords.brief(SW.lessons.current() + 1, 'alpha'));
  }
  if (lesson) {
    $('resTag').textContent = lesson.tag;
    $('resTitle').textContent = lesson.title;
    $('resSub').textContent = lesson.note || '';
    $('btnAgain').textContent = lesson.button;
  }
  // the score breakdown as a small table (free flight, cross-country, competition)
  $('resParts').hidden = !partsRows;
  $('resParts').innerHTML = partsRows
    ? `<table><tbody>${partsRows.map(([a, p, v]) => `<tr><td>${escHtml(a)}</td><td>${escHtml(v)}</td><td>${escHtml(fmtN(p))}</td></tr>`).join('')}</tbody></table>`
    : '';
  // only the numbers that mean something for this flight
  $('resGates').parentElement.hidden = !(racing() || xcMode() || hills);
  $('resBest').parentElement.hidden = $('btnResBoard').hidden = !!hills;
  $('resLoops').parentElement.hidden = $('resRolls').parentElement.hidden = !((racing() && !timedRace()) || freestyle());
  $('resTimeL').textContent = racing() ? (timedRace() ? 'FLOWN IN' : 'TIME') : 'AIRTIME';
  $('resGatesL').textContent = hills ? 'FROM LAUNCH' : racing() ? 'GATES' : 'TURNPOINTS';
  $('resTime').textContent = flown ? SW.fullDay.inAir(FF.air) : fmt(timedRace() ? elapsed : total); // (a day of daily flying counts from leaving the ramp, as its table does; `total` has the launch run in it)
  $('resGates').textContent = hills
    ? hills.far
    : racing()
      ? `${hits}/${list.length}`
      : xcMode()
        ? `${SW.xc.next + (SW.xc.reachedGoal ? 1 : 0)}/${SW.xc.points.length}`
        : '-';
  $('resTop').textContent = `${spdF(S.maxV)} ${spdU()}`;
  $('resLoops').textContent = score.loops;
  $('resRolls').textContent = score.rolls;
  $('resBest').textContent = best ? (timedRace() ? fmt(best) : fmtN(best)) : '-';
  // What the table or the title has said already gets no box of its own
  $('resTime').parentElement.hidden = !!partsRows && partsRows.some(([name]) => name === 'Airtime');
  if (isBest) $('resBest').parentElement.hidden = true;
  if (score.orbs) $('resSub').textContent += ` ${score.orbs} orb${score.orbs > 1 ? 's' : ''} collected.`;
  postRun(kind, final, total);
  refreshMenu();
  career();
  $('btnAgain').focus();
  SW.talk.flush();
}

/* ---------- Menu as steps ----------
     Home -> Region -> [Site, where the region has more than one] -> Flight type -> [Task, cross-country only] -> Glider and wind.
     LAUNCH only appears on the last step; picking an option on Region, Site, Type or Task moves on by itself. Settings and Competition are pages of
     their own. The pickers above fill the pages; this part only decides which page is on screen. */
const TYPE_HELP = {
  day: 'One day at Lookout from dawn to dusk, with its own wind, sun and thermals. Fly as often as you like and see what the day adds up to.',
  free: 'Fly where you like. Points for airtime, height, distance and a good landing. No gates.',
  trick: 'Loops, rolls, wingovers and low swoops score points. Show off.',
  xc: 'Fly a course around turnpoints with other pilots. Goal first scores most; landing out still counts distance.'
};
let menuPg = 'home';
// (the Daily comp and the Wingman Weekend come from the competition page and have the last page only)
const stepList = () =>
  SW.fullDay.comp()
    ? ['gear']
    : ['region', ...(regionNow().sites.length > 1 ? ['site'] : []), 'type', ...(classes() && xcMode() ? ['task'] : []), 'gear'];
// The step n steps on from the page shown; undefined past either end, and on a page that is no step.
const stepFrom = n => {
  const st = stepList(),
    i = st.indexOf(menuPg);
  return i < 0 ? undefined : st[i + n];
};
function menuPage(p) {
  menuPg = p;
  document.querySelectorAll('#menuCard .mpage').forEach(e => {
    e.hidden = e.dataset.page !== p;
  });
  menuSync();
}
function menuSync() {
  $('menu').classList.toggle('rackOpen', menuPg === 'home');
  if ((menuPg === 'home' || menuPg === 'comp') && SW._compReady) refreshComp();
  const st = stepList(),
    i = st.indexOf(menuPg),
    inStep = i >= 0;
  $('stepBar').hidden = !(inStep || menuPg === 'settings' || menuPg === 'comp');
  $('btnFly').hidden = !(inStep && !stepFrom(1));
  $('btnCompGo').hidden = menuPg !== 'comp'; // (the competition's start sits where LAUNCH does)
  $('btnStepNext').hidden = !stepFrom(1) || (menuPg === 'site' && !regionNow().sites.includes(worldKey)); // NEXT only on a step that has one after it, and a site picked
  if (menuPg !== 'comp') $('btnCompEnd').hidden = true; // (refreshComp shows it on the competition page while one is under way)
  $('btnStepBack').textContent = menuPg === 'settings' ? 'DONE' : 'BACK';
  $('stepDots').textContent = inStep && st.length > 1 ? `STEP ${i + 1} OF ${st.length}` : '';
  ['region', 'type', 'task', 'gear'].forEach(k => {
    const e = document.querySelector(`#menuCard [data-page=${k}] .eyebrow`),
      j = st.indexOf(k);
    if (e && j >= 0) e.textContent = st.length > 1 ? `STEP ${j + 1} OF ${st.length}` : DAY_NAMES[topOf(mode)].toUpperCase();
  });
  $('typeHelp').textContent =
    (topOf(mode) === 'xc' && onlyTask() && onlyTask().help) ||
    TYPE_HELP[topOf(mode)] ||
    (mode === 'race' && (menuSite().race || {}).help) ||
    '';
  const sum = `${SW.worlds[worldKey].name} · ${SW.fullDay.picked() ? DAY_NAMES[topOf(mode)] : MODE_NAME(mode)} · ${GL.name}${isComp() || SW.fullDay.picked() ? '' : ' · ' + (wind.level ? (steadyRow(SW.worlds[worldKey]) || WLEVELS[wind.level]).name + ' wind' : 'calm air')}`;
  $('flyLastSub').textContent = sum;
  $('btnFlyLast').hidden = !hasFlown(); // (FLY AGAIN only once you have flown on this device)
}
/* A real past flight on this device: the launch counter or, for saves older than the counter, a best score or a competition day. */
function hasFlown() {
  if ((parseInt(store.get('flights') || '0', 10) || 0) > 0) return true;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || '';
      if (k.startsWith('groundhorny.best.')) return true;
      if (/^comp\.(sport\.)?v1(\.|$)/.test(k) && /"days":\s*\[\s*\{/.test(localStorage.getItem(k) || '')) return true;
    }
  } catch (e) {
    /* storage blocked */
  }
  return false;
}
/* Auto-advance: picking an option on Region, Site, Flight type or Task moves straight to the next step (Class and the Glider/Wind step stay put). LAUNCH only shows on the last step. */
$('menuCard').addEventListener(
  'click',
  e => {
    const b = e.target.closest && e.target.closest('[role=radio]');
    if (!b) return;
    const from = menuPg,
      box = b.parentElement && b.parentElement.id;
    if (!(from === 'region' || from === 'site' || from === 'type' || (from === 'task' && box === 'tasks'))) return;
    setTimeout(() => {
      const next = stepFrom(1);
      if (menuPg === from && next) menuPage(next);
    }, 140);
  },
  true
);
/* Competition page. The USA card offers COMPETITION (this page) or CUSTOM FLIGHT (the steps: site, flight type, task, glider and wind).
     This page picks the kind of competition (5 days or 7 days at one site, or 14 days at both: src/modes/comp.js), the class, the site
     and the glider, and starts or continues that competition (pickMode 'comp' / 'comps', ensureWorld, beginCountdown). Each kind, class
     and site keeps its own competition. A finished one starts afresh only when the new one is flown (beginCountdown); END
     (two taps, here and on the home page) removes one under way, so another can be started.
     compSel is the pick: w site, c class, g glider, t kind. A 14-day competition has no site of its own; w then only says which site the
     5- and 7-day rows show. */
const COMP_SITES = SW.COMP_SITES;
// x names a competition: w site, c class, t kind (as compSel below)
const compObj = x => SW.compOf(x.t, x.c, x.w);
const compInfo = x => compObj(x).info();
const underWay = x => {
  const i = compInfo(x);
  return i.started && !i.done;
};
const className = c => (c === 'open' ? 'Open' : 'Sport');
// Every competition the menus can show: each kind and class, and for 5 and 7 days each site.
const compAll = () =>
  Object.keys(SW.COMP_KINDS).flatMap(t =>
    (t === 't14' ? ['both'] : COMP_SITES.filter(w => SW.worlds[w])).flatMap(w => ['sport', 'open'].map(c => ({ w, c, t })))
  );
const compName = ({ w, c, t }) =>
  `${className(c)} class, ${SW.COMP_KINDS[t].name}${t === 't14' ? '' : ' at ' + (SW.worlds[w] ? SW.worlds[w].name : w)}`;
const compSel = (() => {
  // the saved pick, else one under way (this site first), else this site and class, 5 days
  const s = (store.get('compSel') || '').split(':');
  const sel =
    COMP_SITES.includes(s[0]) && CLASS_GL[s[1]]
      ? { w: s[0], c: s[1] }
      : compAll()
          .sort((a, b) => (b.w === worldKey) - (a.w === worldKey))
          .find(underWay) || { w: COMP_SITES.includes(worldKey) ? worldKey : 'lookout', c: xcCls };
  if (!COMP_SITES.includes(sel.w)) sel.w = COMP_SITES.includes(worldKey) ? worldKey : 'lookout';
  sel.t = SW.COMP_KINDS[s[3]] ? s[3] : sel.t || SW.compKind;
  sel.g = CLASS_GL[sel.c].includes(s[2]) ? s[2] : !newPilot && CLASS_GL[sel.c].includes(GL.key) ? GL.key : CLASS_GL[sel.c][0];
  return sel;
})();
const compSave = () => store.set('compSel', `${compSel.w}:${compSel.c}:${compSel.g}:${compSel.t}`);
function compLine(i, t) {
  if (!i.n) return 'No competition at this site for this class.';
  const missed =
    i.missed && i.missed.length
      ? ` You missed ${dayList(i.missed[0], i.missed[i.missed.length - 1])}${i.why === 'tube' ? ' for repairs' : i.why === 'injury' ? ' injured' : ''}.`
      : '';
  const placed = i.place ? `ou placed ${ordinal(i.place)} of ${i.of} with ${fmtN(i.pts)} points` : '',
    fresh = ' NEW starts a new competition from day 1.';
  if (i.done && i.out)
    return `Finished: ${i.why === 'totaled' ? 'your glider was destroyed' : 'you were injured'}, which ended your competition${placed && `. Y${placed}`}.${fresh}`;
  if (i.done && missed) return `Finished:${missed}${placed && ` Y${placed}.`}${fresh}`;
  if (i.done) return `Finished${placed && `: y${placed}`}.${fresh}`;
  if (!i.started)
    return `${i.n} days, one task a day${t === 't14' ? ': Lookout first, then Henson\u2019s Gap' : ''}. Not started yet: START flies day 1.`;
  const lead = i.place > 1 && i.lead ? ` ${i.lead[0]} leads with ${fmtN(i.lead[1])}.` : i.place === 1 ? ' You lead.' : '';
  return `Day ${i.day} of ${i.n} flown.${missed} You are ${ordinal(i.place)} of ${i.of} with ${fmtN(i.pts)} points.${lead} CONTINUE flies day ${i.day + 1}.`;
}
const compShort = x => (x.started && !x.done ? `day ${x.day + 1} of ${x.n} next` : x.done ? 'finished' : `${x.n} days`);
// HOW IT WORKS on the competition page: Willie, who runs the events, on a card of his own (ui/talk.js)
const COMP_HOW = [
  'One task a day: a cross-country course. Launch, fly the turnpoints in order and reach goal. Each competition is saved, so stop after any day.',
  'Ten other pilots launch with you and race the same task. The wind is the day\u2019s own, and the day\u2019s winner launches first next day.',
  'Points: 0.3 a metre, 2,500 a turnpoint, 5,000 for goal plus 1,500 to 3,000 for speed, 1,000 for each pilot you beat, up to 600 for your landing.',
  'A hard landing costs points. A broken tube: you miss a day. Hurt: no score, and you miss three. A destroyed glider and you\u2019re out.',
  'Highest total after the last day wins. Sport class is the Falcon 4, Malibu 2, Sport 3 or Gecko; open class, the Litespeed RX or T3. Tap END twice to drop one.'
];
$('btnCompHow').addEventListener('click', () => SW.talk.show(COMP_HOW.map(text => ({ who: 'willie', text }))));
/* END on this page (endArm.page) or beside the home page's red button (endArm.home), two taps. It ends the
     competition picked here, or the one the red button continues; the home page then offers the next one under way, if any. */
const endArm = { home: twoTaps(refreshComp), page: twoTaps(refreshComp) };
function endComp(x) {
  compObj(x).end();
  compChanged('COMPETITION ENDED');
}
// Show or hide an END button, with the words for its first or second tap.
function drawEnd(btn, arm, show) {
  btn.hidden = !show;
  btn.textContent = arm.armed() ? 'TAP AGAIN' : 'END';
  btn.setAttribute('aria-label', arm.armed() ? 'Tap again to end this competition' : 'End this competition');
}
// One row of options on the competition page. field: the part of compSel it sets (w, c, g or t). The other rows depend on all but the glider.
function compRow(id, attr, field, items) {
  radioGroup($(id), items, attr, compSel[field], k => {
    compSel[field] = k;
    compSave();
    if (field !== 'g') refreshComp();
  });
}
function refreshComp() {
  const t = compSel.t,
    i = compInfo(compSel);
  if (!CLASS_GL[compSel.c].includes(compSel.g)) compSel.g = CLASS_GL[compSel.c][0];
  compRow(
    'compKind',
    'ckind',
    't',
    Object.entries(SW.COMP_KINDS).map(([k, d]) => {
      const x = compInfo({ ...compSel, t: k });
      return { key: k, name: d.name, sub: x.started ? compShort(x) : d.sub };
    })
  );
  compRow(
    'compCls',
    'ccls',
    'c',
    ['sport', 'open'].map(c => ({ key: c, name: `${className(c)} class`, sub: compShort(compInfo({ ...compSel, c })) }))
  );
  $('compSiteRow').hidden = t === 't14'; // (14 days: both sites, in order)
  compRow(
    'compSite',
    'csite',
    'w',
    COMP_SITES.filter(w => SW.worlds[w]).map(w => ({ key: w, name: SW.worlds[w].name, sub: compShort(compInfo({ ...compSel, w })) }))
  );
  compRow(
    'compGl',
    'cgl',
    'g',
    CLASS_GL[compSel.c].map(k => ({ key: k, name: GLIDERS[k].name, sub: GLIDERS[k].sub }))
  );
  $('compHead').textContent = compName(compSel);
  $('compState').textContent = compLine(i, t);
  // (short labels so it fits the bottom bar; the box above says what it does)
  const [label, aria] = !i.started
    ? ['START', 'Start the competition, day 1']
    : i.done
      ? ['NEW', 'Start a new competition, day 1']
      : ['CONTINUE', `Continue the competition, day ${i.day + 1}`];
  $('btnCompGo').textContent = label;
  $('btnCompGo').setAttribute('aria-label', aria);
  $('btnCompGo').disabled = !i.n;
  const under = i.started && !i.done;
  drawEnd($('btnCompEnd'), endArm.page, under && menuPg === 'comp');
  const others = compAll().filter(x => !(x.w === (t === 't14' ? 'both' : compSel.w) && x.c === compSel.c && x.t === t) && underWay(x));
  $('compOthers').textContent = others.length
    ? 'Also under way: ' + others.map(x => `${compName(x)}, day ${compInfo(x).day + 1} next`).join('; ') + '.'
    : '';
  compHome();
}
/* The home page's red button: CONTINUE COMP while a competition is under way (any kind, site or class), else COMPETITION.
     Its line names the one it opens: the one under way flown last (comp.last, saved when a day is recorded), else this site's first.
     END beside it ends that one (two taps). */
function compUnderway() {
  const all = compAll().filter(underWay);
  const L = SW.compLast(),
    last = L ? all.find(x => x.t === L.kind && x.w === L.site && x.c === L.cls) : null;
  return last || all.find(x => x.w === worldKey) || all[0] || null;
}
function compHome() {
  const u = compUnderway();
  $('btnComp').querySelector('.flyT').textContent = u ? 'CONTINUE COMP' : 'COMPETITION';
  if (u) {
    const i = compInfo(u),
      site = SW.worlds[u.t === 't14' ? compObj(u).taskWorld() : u.w].name;
    $('compSub').textContent = `${className(u.c)}, ${site}: day ${i.day + 1} of ${i.n}`;
    $('btnComp').setAttribute('aria-label', `Continue competition: ${compName(u)}, day ${i.day + 1}`);
  } else {
    $('compSub').textContent = 'Race other pilots';
    $('btnComp').setAttribute('aria-label', 'Competition');
  }
  drawEnd($('btnCompEndHome'), endArm.home, !!u);
}
// Set the game up for the picked competition: its kind, its next day's site (a 14-day one changes site after day 7), class and glider.
function compSetup() {
  SW.compKind = compSel.t;
  const w = compSel.t === 't14' ? compObj(compSel).nextWorld() : compSel.w;
  if (worldKey !== w) switchWorld(w);
  pickMode(compSel.c === 'open' ? 'comp' : 'comps');
  if (gliderOK(compSel.g) && GL.key !== compSel.g) {
    applyGlider(compSel.g);
    refreshMenu();
  }
  compSave();
}
/* Before a competition day launches from the results screen (FLY DAY n, NEW COMPETITION): a 14-day competition flies days 8-14 at
     Henson's Gap and starts again at Lookout, so the site may have to change (and load) first. cb launches. */
function compNextDay(cb) {
  const w = isComp() ? SW.comp.nextWorld() : worldKey;
  if (w !== worldKey) switchWorld(w);
  ensureWorld(cb);
}
$('btnCompGo').addEventListener('click', () => {
  if (state === 'loading') return;
  compSetup();
  const perm = enableSensors();
  initAudio();
  tryFullscreen();
  requestWake();
  perm.then(() => ensureWorld(beginCountdown));
});
$('btnCompEnd').addEventListener('click', () => endArm.page.tap(() => endComp(compSel)));
$('btnCompEndHome').addEventListener('click', () => {
  const u = compUnderway();
  if (u) endArm.home.tap(() => endComp(u));
});
$('btnComp').addEventListener('click', () => {
  const u = compUnderway();
  if (u) {
    if (u.w !== 'both') compSel.w = u.w;
    compSel.c = u.c;
    compSel.t = u.t;
    compSel.g = CLASS_GL[u.c].includes(compSel.g) ? compSel.g : CLASS_GL[u.c].includes(GL.key) ? GL.key : CLASS_GL[u.c][0];
    compSave();
  }
  refreshComp();
  menuPage('comp');
}); // (opens on the one under way, flown last)
// The Daily comp and the Wingman Weekend start from the competition page: these buttons lead to their only other page.
for (const [id, type] of [
  ['btnDayComp', 'daycomp'],
  ['btnWingman', 'wingman']
])
  $(id).addEventListener('click', () => {
    if (state === 'loading') return;
    if (worldKey !== 'lookout') switchWorld('lookout');
    pickTop(type);
    menuPage('gear');
  });
SW._compReady = true;
refreshComp();
$('btnSim').addEventListener('click', () => {
  if (isComp()) pickMode(lastIn(xcCls) || 'free');
  if (SW.fullDay.comp()) pickTop('free');
  regionKey = null;
  drawWorlds();
  menuPage('region');
}); // (custom flight: competitions live on their own page now)
$('btnFlyLast').addEventListener('click', () => $('btnFly').click());
$('btnWorkshop').addEventListener('click', () => SW.workshop.open()); // (the garage where you set up your glider: src/workshop/door.js)
$('btnSettings').addEventListener('click', () => menuPage('settings'));
$('btnHudMenu').addEventListener('click', () => openHudSet(menu));
// (from the last page of a Daily comp or a weekend, the only one it has, BACK leads to the competition page)
$('btnStepBack').addEventListener('click', () => menuPage(stepFrom(-1) || (menuPg === 'gear' ? 'comp' : 'home')));
$('btnStepNext').addEventListener('click', () => {
  const next = stepFrom(1);
  if (next) menuPage(next);
});
document.title = 'Sink or Soar';
menuSync();
