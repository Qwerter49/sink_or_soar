/* Menus: world/mode/glider/wind/colour pickers, pause menu, result screen.
   Game script part 18/20: all game parts share ONE global scope and must load in the order listed in index.html. */
'use strict';
  /* ---------- Menus ---------- */
  const menu = $('menu'), pauseMenu = $('pauseMenu'), result = $('result'), count = $('count'), loading = $('loading');
  function radioGroup(container, items, attr, current, onPick) {
    container.innerHTML = '';
    items.forEach(it => {
      const b = document.createElement('button');
      b.className = (it.swatch ? 'swatch' : 'opt') + (it.locked ? ' locked' : ''); b.setAttribute('role', 'radio'); b.dataset[attr] = it.key;
      b.setAttribute('aria-checked', String(it.key === current));
      if (it.swatch) { const s = document.createElement('span'); s.className = 'sail'; s.style.background = it.swatch; b.append(s); }
      const t = document.createElement('span'); t.className = 'opt-t'; t.textContent = it.name; b.append(t);
      if (it.sub) { const sub = document.createElement('span'); sub.className = 'opt-s'; sub.textContent = it.sub; b.append(sub); }
      b.addEventListener('click', () => { container.querySelectorAll('[role=radio]').forEach(x => x.setAttribute('aria-checked', String(x === b))); onPick(it.key); });
      container.append(b);
    });
  }
  // Every flying mode (the scoreboard lists them all). The menu groups the cross-country tasks under Sport class and Open class (drawModes).
  const MODES = [{ key: 'free', name: 'Free flight', sub: 'thermals, no gates' }, { key: 'race', name: 'Race', sub: 'gates against the clock' }, { key: 'trick', name: 'Freestyle', sub: 'tricks and swoops' }, { key: 'xc', name: 'Cross-country', sub: 'turnpoints' },
    { key: 'xs2', name: 'Sport: North ridge', sub: '' }, { key: 'xs3', name: 'Sport: South ridge', sub: '' }, { key: 'xs4', name: 'Sport: Valley triangle', sub: '' }, { key: 'xs5', name: 'Sport: Sand Mtn hop', sub: '' },
    { key: 'xco', name: 'Open: Cloudland + Sand', sub: '' }, { key: 'xcp', name: 'Open: Point Park', sub: '' },
    { key: 'xcs', name: 'Open: Sand Mountain', sub: '' }, { key: 'xcr', name: 'Open: Ridge N + S', sub: '' }, { key: 'xct', name: 'Open: Big triangle', sub: '' },
    { key: 'xs6', name: 'Sport: Across the valley', sub: '' }, { key: 'xcn', name: 'Open: North ranges', sub: '' },
    { key: 'comps', name: 'Sport competition', sub: '5 days' }, { key: 'comp', name: 'Open competition', sub: '5 days' }, { key: 'milk', name: 'Milk run', sub: 'to the other site' }];
  radioGroup($('worlds'), Object.values(SW.worlds).map(w => ({ key: w.key, name: w.name, sub: w.sub })), 'world', worldKey, k => { if (k !== worldKey) switchWorld(k); });
  let quality = store.get('gfx') === 'low' || store.get('gfx') === 'high' ? store.get('gfx') : SW.gfx.defaultQuality;
  SW.gfx.setQuality(quality);
  radioGroup($('quality'), [{ key: 'high', name: 'High', sub: 'best look' }, { key: 'low', name: 'Low', sub: 'smoother on phones' }], 'q', quality, k => {
    quality = k; store.set('gfx', k); SW.gfx.setQuality(k);
  });
  radioGroup($('ctlModes'), [{ key: 'real', name: 'Realistic', sub: 'current bar feel' }, { key: 'simple', name: 'Simplistic', sub: 'original controls' }], 'c', ctlMode, k => setCtlMode(k));
  let fpsT = 0, fpsN = 0, autoDone = false;
  function autoQuality(dt) {
    if (autoDone || quality !== 'high' || state !== 'flying') return;
    fpsT += dt; fpsN++;
    if (fpsT < 6) return;
    autoDone = true;
    if (fpsN / fpsT < 28) {
      quality = 'low'; store.set('gfx', 'low'); SW.gfx.setQuality('low');
      $('quality').querySelectorAll('[role=radio]').forEach(x => x.setAttribute('aria-checked', String(x.dataset.q === 'low')));
      showFlash('GRAPHICS SET TO LOW', false);
    }
  }
  /* The mode menu (Jay, 2026-12-14: just Race, Free flight and Cross country). On a world with classes (Lookout, Henson's Gap), Cross country
     opens a CLASS row (Sport class, Open class); the class opens its TASK row: its tasks, the milk run (where the world has one) and its
     competition (comps = sport, comp = open); a competition adds Continue / Restart (COMP). The milk run belongs to no class, so it is flown
     in the class picked above it (xcCls), with that class's gliders. A world with a single task (the others) goes straight to it. */
  let xcCls = store.get('xcClass') === 'open' ? 'open' : 'sport';
  const classes = () => SW.xc.has('xco');
  const CLS = { sport: { list: SW.SPORT, comp: 'comps', last: 'lastSport' }, open: { list: SW.OPEN, comp: 'comp', last: 'lastOpen' } };
  function pickMode(k) {
    mode = k; store.set('mode', k);
    if (SW.OPEN.includes(k) || k === 'comp') xcCls = 'open'; else if ((SW.SPORT.includes(k) && classes()) || k === 'comps') xcCls = 'sport';
    if (xcMode() && classes()) { store.set('xcClass', xcCls); store.set(CLS[xcCls].last, k); }
    // (the milk run has its own map (milk-map.js): the world is rebuilt for it at LAUNCH, see ensureWorld)
    E.setMode(k); resetRun(); refreshMenu(); if (typeof drawModes === 'function') drawModes();
  }
  const SHORT = n => n.replace(/^(Sport|Open): /, ''); // the task row sits under its class already (Jay, 2026-12-13)
  const MODE_NAME = k => (SW.xc.tasks[k] && SW.xc.tasks[k].task.short) || (k === 'xc' && SW.xc.has('xco') ? 'Sport: Valley loop' : (MODES.find(m => m.key === k) || { name: k }).name);
  const classOf = m => (!classes() || !xcMode() ? null : SW.OPEN.includes(m) || m === 'comp' ? 'open' : SW.SPORT.includes(m) || m === 'comps' ? 'sport' : xcCls);
  const topOf = m => (m === 'free' || m === 'trick' || m === 'race' ? m : 'xc');
  const kmSpan = L => { const d = L.filter(k => SW.xc.tasks[k]).map(k => Math.round(distF(SW.xc.tasks[k].total))); return d.length ? (Math.min(...d) === Math.max(...d) ? `${d[0]} ${distU()}` : `${Math.min(...d)}-${Math.max(...d)} ${distU()}`) : ''; }; // from the world's own tasks (Henson's Gap has its own)
  const taskSub = k => (SW.xc.tasks[k] && SW.xc.tasks[k].task.sub) || '';
  const lastIn = c => { const C = CLS[c], v = store.get(C.last); return (C.list.includes(v) || v === C.comp || SW.MILK.includes(v)) && modeOK(v) ? v : C.list.find(modeOK); };
  const modeList = () => { // the top row
    const rows = [{ key: 'free', name: 'Free flight', sub: 'thermals, no gates' }, { key: 'trick', name: 'Freestyle', sub: 'tricks and swoops' }]; // (Freestyle: Jay, 2026-12-16, src/modes/freestyle.js)
    if (modeOK('race')) { const R = (SW.worlds[SW.menuWorld || worldKey] || {}).race; rows.push({ key: 'race', name: R.name, sub: R.sub }); } // (Lookout's race: Jay, 2026-12-21, gates in world.gates())
    if (classes()) rows.push({ key: 'xc', name: 'Cross country', sub: 'sport or open class' });
    else if (modeOK('xc')) rows.push({ key: 'xc', name: 'Cross country', sub: 'turnpoints' });
    return rows;
  };
  function pickTop(k) {
    if (k !== 'xc') pickMode(k);
    else if (classes()) pickMode(lastIn(xcCls));
    else pickMode('xc');
  }
  function pickClass(c) {
    if (c === classOf(mode)) return;
    xcCls = c; store.set('xcClass', c);
    pickMode(SW.MILK.includes(mode) ? mode : lastIn(c)); // on the milk run, changing class keeps the task and swaps the gliders
  }
  function drawModes() {
    const cls = classOf(mode);
    radioGroup($('modes'), modeList(), 'mode', topOf(mode), pickTop);
    const kp = $('classPick'), tp = $('taskPick'), cp = $('compPick');
    if (kp) {
      kp.hidden = !cls;
      if (cls) radioGroup($('classes'), [{ key: 'sport', name: 'Sport class', sub: `Falcon, Sport 3 · ${SW.SPORT.filter(modeOK).length} tasks · ${kmSpan(SW.SPORT)}` },
        { key: 'open', name: 'Open class', sub: `Litespeed RX · ${SW.OPEN.filter(modeOK).length} tasks · ${kmSpan(SW.OPEN)}` }], 'cls', cls, pickClass);
    }
    if (tp) {
      tp.hidden = !cls;
      if (cls) {
        const C = CLS[cls], cs = SW.comps[C.comp];
        radioGroup($('tasks'), [...C.list.filter(modeOK).map(k => ({ key: k, name: SHORT(MODE_NAME(k)), sub: taskSub(k).replace(' · no Stunt Wing', '') })),
          ...SW.MILK.filter(modeOK).map(k => ({ key: k, name: 'Milk run', sub: SW.xc.tasks[k].task.menu })), // (Jay, 2026-12-14: a task, not a mode)
          ...(modeOK(C.comp) ? [{ key: C.comp, name: 'Competition', sub: cs.done() ? 'finished' : cs.day ? `day ${cs.day + 1} of ${cs.nDays()}` : `${cs.nDays()} days, scores add up` }] : [])], 'task', mode, pickMode);
      }
    }
    if (cp) {
      cp.hidden = !isComp();
      if (isComp()) drawComp();
    }
    const wp = $('winds') && $('winds').closest('.pick'); if (wp) wp.hidden = isComp(); // a competition day brings its own wind
  }
  let restartArm = 0;
  function drawComp() {
    const box = $('compBtns'); box.innerHTML = ''; const C = SW.comp, started = C.day > 0 && !C.done();
    const info = document.createElement('span'); info.className = 'opt-s compInfo';
    info.textContent = C.done() ? 'The last competition is over. Launching starts a new one.' : started ? `Day ${C.day + 1} of ${C.nDays()} next · ${SHORT(MODE_NAME(C.taskKey()))}. Launching continues it.` : `Day 1 of ${C.nDays()} · ${SHORT(MODE_NAME(C.taskKey()))}. Wind is random each day.`;
    box.append(info);
    if (started || C.done()) {
      const b = document.createElement('button'); b.className = 'opt'; b.id = 'btnCompRestart';
      b.innerHTML = `<span class="opt-t">${restartArm > performance.now() ? 'TAP AGAIN TO RESTART' : 'Restart'}</span><span class="opt-s">back to day 1, totals cleared</span>`;
      b.addEventListener('click', () => {
        if (restartArm > performance.now()) { restartArm = 0; C.reset(); E.setMode(mode); resetRun(); refreshMenu(); drawModes(); showFlash('COMPETITION RESTARTED', false); return; }
        restartArm = performance.now() + 3000; drawComp(); setTimeout(() => { if (restartArm && restartArm <= performance.now()) { restartArm = 0; if (isComp()) drawComp(); } }, 3100);
      });
      box.append(b);
    }
  }
  drawModes();
  function buildSwatches() {
    radioGroup($('swatches'), Object.entries(SCHEMES).map(([key, sc]) => ({ key, name: sc.name, locked: false, sub: '',
      swatch: `linear-gradient(180deg,${sc.le} 0 26%,${sc.body} 26% 58%,${sc.te} 58%)` })), 'scheme', schemeKey, applyScheme);
  }
  buildSwatches();
  applyScheme(schemeKey);
  const windItems = WLEVELS.map(l => ({ key: l.key, name: l.name, sub: WIND_SUB(l) }));
  radioGroup($('winds'), windItems, 'wind', String(wind.level), k => { wind.level = +k; wind.on = wind.level > 0; store.set('windLevel', k); updateWind(); });
  // Aerotow (Jay, Build 458): free flight and freestyle can start on tow behind the Dragonfly instead of running off the ramp, released by a
  // tap at 2000 ft over launch (the dev tow start, src/dev/dev-tools.js startAirborne('l2000')). beginCountdown starts the tow; its bests are
  // kept apart (.tow) because the run starts 2000 ft up.
  SW.towOn = () => (mode === 'free' || mode === 'trick') && store.get('launchKind') === 'tow';
  radioGroup($('launchKinds'), [{ key: 'ramp', name: 'From launch', sub: 'run off the ramp' }, { key: 'tow', name: 'Aerotow', sub: 'tap to release, 2000 ft over launch' }], 'launch', store.get('launchKind') === 'tow' ? 'tow' : 'ramp', k => { store.set('launchKind', k); refreshMenu(); });
  const refreshWindSubs = () => $('winds').querySelectorAll('[role=radio]').forEach(b => { const e = b.querySelector('.opt-s'); if (e) e.textContent = WIND_SUB(WLEVELS[+b.dataset.wind]); });
  // Class gliders (Jay, 2026-12-13): open class (its tasks, its competition, the milk run flown in it) flies only the open class glider; sport class
  // only the Falcon and the Sport 3. A glider a mode does not allow is not listed at all (Jay, 2026-12-14). The other pilots fly copies of your glider.
  // Jay, 2026-12-15: the open class glider is the Moyes Litespeed RX (it replaces the Stunt Wing there), and the Stunt Wing is banned at
  // Lookout and Henson's Gap in every mode; it stays on the other worlds.
  const gClass = () => classOf(mode), OPEN_GL = 'rx', SPORT_GL = ['falcon', 'sport'];
  const stuntBanned = () => worldKey === 'lookout' || worldKey === 'hensons';
  const gliderOK = k => { if (k === 'stunt' && stuntBanned()) return false; const c = gClass(); return !c || (c === 'open' ? k === OPEN_GL : SPORT_GL.includes(k)); };
  const drawGliders = () => radioGroup($('gliders'), Object.values(GLIDERS).filter(g => gliderOK(g.key)).map(g => ({ key: g.key, name: g.name, sub: g.sub })), 'glider', GL.key, applyGlider);
  drawGliders();
  applyGlider(GL.key);
  const bestKey = () => `best.${worldKey}.${mode}${bestSuffix(worldKey, mode, SW.towOn && SW.towOn())}`; // (Lookout free flight has its own scoring since 2026-12-09)
  // Save-key versions: .v2 free flight (2026-12-09) and freestyle (scoring audit 2026-12-18), .v3 cross-country and comps (task scoring, 2026-12-18).
  function bestSuffix(w, m, tow) { return (m === 'race' || m === 'trick' || m === 'free' ? '.v2' : '.v3') + (tow ? '.tow' : ''); } // (race .v2: the new Lookout course, 2026-12-21)
  const getBest = () => { const b = parseFloat(store.get(bestKey())); return isFinite(b) ? b : null; };
  function refreshMenu() {
    if (!gliderOK(GL.key)) applyGlider(gClass() === 'open' ? OPEN_GL : 'sport'); // entering a class on a glider it does not allow: switch to its glider
    drawGliders();
    const w = SW.worlds[worldKey], b = getBest();
    $('worldTag').textContent = w.tag; $('worldBlurb').textContent = w.blurb;
    $('gearNote').textContent = (gClass() ? `${gClass() === 'open' ? 'Open' : 'Sport'} class flies ${gClass() === 'open' ? 'only the Litespeed RX' : 'the Falcon or the Sport 3'}; pick the other class in the task step for other gliders.` : '') + (isComp() ? ' A competition day brings its own wind.' : '');
    { const lp = $('launchPick'); if (lp) lp.hidden = !(mode === 'free' || mode === 'trick'); }
    $('bestMenu').textContent = b ? `Your best here: ${fmtN(b)} points.` : '';
    radioGroup($('worlds'), Object.values(SW.worlds).map(x => ({ key: x.key, name: x.name, sub: x.sub })), 'world', worldKey, k2 => { if (k2 !== worldKey) switchWorld(k2); });
    if (typeof menuSync === 'function') menuSync();
    const tagEl = $('pScore').querySelector('.tag'); if (tagEl) tagEl.textContent = xcMode() && !ffOn() ? 'DISTANCE' : 'SCORE';
  }
  /* Picking a site only changes the menu (task list from the world's data, no 3D). The world is built once, at LAUNCH (ensureWorld). */
  function switchWorld(k) {
    worldKey = k; store.set('world', k);
    if (k === E.world.key) { SW.menuWorld = null; SW.xc.unpreview(); } else { SW.menuWorld = k; SW.xc.preview(SW.worlds[k]); }
    if (!modeOK(mode)) { mode = 'free'; store.set('mode', mode); }
    drawModes(); refreshMenu();
  }
  function ensureWorld(cb) {
    const milk = SW.MILK.includes(mode);
    if (!SW.menuWorld && SW.milkMap.on === milk) { cb(); return; }
    state = 'loading'; loading.hidden = false; $('loadingW').textContent = SW.worlds[worldKey].name.toUpperCase();
    setTimeout(() => SW.milkMap.want(milk, () => { // (the milk run's map data first, the first time)
      SW.menuWorld = null; SW.xc.real = null;
      E.loadWorld(worldKey);
      if (!modeOK(mode)) { mode = 'free'; store.set('mode', mode); }
      E.setMode(mode); resetRun(); drawModes(); refreshMenu();
      loading.hidden = true; state = 'menu'; cb();
    }), 40);
  }

  const CAUSE = { ground: 'Hit the ground', tree: 'Clipped a tree', chalet: 'Hit a building', station: 'Hit the cable car station', 'cable car pylon': 'Hit a cable car pylon',
    gondola: 'Hit a gondola', cable: 'Caught the cable', church: 'Hit the church', 'church spire': 'Hit the church spire', 'gate pole': 'Hit a gate pole',
    'gate flag': 'Hit a gate flag', 'safety net': 'Went into the safety net', 'finish arch': 'Hit the finish arch', grandstand: 'Hit the grandstand',
    'start hut': 'Hit the start hut', office: 'Hit the flight park office', 'gondola station': 'Hit the gondola station', 'stone arch': 'Hit the stone arch', 'rock fin': 'Hit the rock fin',
    hoodoo: 'Hit a hoodoo', butte: 'Hit the butte', 'floating island': 'Hit a floating island', 'stone wheel': 'Caught by the stone wheel', 'wheel stand': 'Hit the wheel stand',
    balloon: 'Hit a balloon', 'needle spire': 'Hit the needle', 'finish stone': 'Hit the finish stones', rock: 'Hit the rock', cliff: 'Hit the cliff',
    'launch-pop': 'Blew the launch: the nose popped up', 'launch-nose': 'Blew the launch: the nose went in', 'launch-wing': 'Blew the launch: the wind lifted a wing',
    belly: 'Belly landing: go upright on final (tap below 50 ft)', whack: 'Whacked: flared too late', balloon: 'Flared too early: ballooned and stalled in', lawndart: 'Lawn darted: ballooned the flare, stalled and went in nose first' };
  /* Competition day points (Jay, 2026-12-12): placement first, everything else second. Each place is worth 1,000 more than the one below
     (goal times first, then distance), and all the other points (turnpoints, goal, height, distance, triangles, landing...) are scaled into
     0-999 against the day's best, so they add up over the days but can never lift a pilot above someone who placed ahead of them.
     Injured that day, or already out of the competition (Jay, 2026-12-14): no points. */
  function compDayPts(rows) {
    const live = rows.filter(r => !r.dnf), n = live.length, other = r => Math.max(0, r.pts - (n - r.place) * FF_PTS.place), top = Math.max(1, ...live.map(other));
    return rows.map(r => ({ ...r, flight: r.dnf ? 0 : other(r), pts: r.dnf || r.injured ? 0 : (n - r.place + 1) * 1000 + Math.round(999 * other(r) / top) })).sort((a, b) => a.place - b.place);
  }
  /* You are out injured: the other pilots fly the rest of the competition's days now (as the day is flown out when you land), so the
     final standings are complete. */
  function simRestOfComp() {
    const from = SW.comp.day + 1;
    while (!SW.comp.done()) {
      E.setMode(mode); resetRun(); SW.rivals.quickDay(); // (from each pilot's form, not flown: flying every day at once froze the game)
      let rows = SW.rivals.results({ pts: 0, dist: 0, goalTime: 0 }).filter(r => !r.you).sort((a, b) => a.place - b.place);
      rows.forEach((r, i) => { if (!r.dnf) r.place = i + 1; });
      rows = rows.concat([{ name: 'YOU', you: true, pts: 0, status: 'OUT (INJURED)', place: rows.length + 1, dnf: true, out: true }]);
      SW.comp.recordDay(compDayPts(rows));
    }
    return from;
  }
  // FINISH COMPETITION on the result screen (you are out injured): fly the other days and show the final standings there.
  SW.compFinish = () => {
    if (!isComp() || SW.comp.done() || !SW.comp.out().includes('YOU')) return false;
    const from = simRestOfComp(), n = SW.comp.nDays(), tot = SW.comp.totals(), me = tot.findIndex(r => r.you) + 1;
    const esc = t => String(t).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
    $('resTable').innerHTML = `<h3>${esc(`FINAL STANDINGS · THE OTHER PILOTS FLEW DAY${from < n ? `S ${from}-${n}` : ` ${n}`} WITHOUT YOU`)}</h3><table><tbody>${tot.map((r, i) => `<tr class="${r.you ? 'you' : ''}"><td>${i + 1}</td><td>${esc(r.name)}</td><td>${esc(fmtN(r.pts))}</td></tr>`).join('')}</tbody></table>`;
    $('resTag').textContent = `INJURED · OUT OF THE COMPETITION · ${ordinal(me)}`; $('btnAgain').textContent = 'NEW COMPETITION';
    return true;
  };
  /* Everyone's points for the day (Jay, 2026-12-12), under the result: cross-country with the other pilots. In the competition the day is
     added to the running totals (src/modes/comp.js) and the table shows the day and the totals; the next launch is the next day's task. */
  function showDayTable(final) {
    const el = $('resTable'), X = SW.xc;
    el.hidden = true; el.innerHTML = ''; $('btnAgain').textContent = 'LAUNCH AGAIN'; delete $('resTitle').dataset.comp;
    if (!xcMode() || !X.task || X.task.solo || !ffOn()) return null;
    let rows = SW.rivals.results({ pts: final, dist: X.distance(S.pos), goalTime: X.reachedGoal ? X.goalTime : 0 });
    const hurt = isComp() && youInjured(); // (Jay, 2026-12-14: an injury ends your competition)
    if (hurt) rows = rows.map(r => (r.you ? { ...r, status: `INJURED · ${r.status}`, injured: true, out: true } : r));
    if (isComp()) {
      rows = compDayPts(rows);
      const me = rows.find(r => r.you); if (me) $('resTitle').dataset.comp = me.pts;
    }
    const esc = t => String(t).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
    const table = (title, list, cols) => `<h3>${esc(title)}</h3><table><tbody>${list.map((r, i) => `<tr class="${r.you ? 'you' : ''}"><td>${i + 1}</td><td>${esc(r.name)}</td>${cols(r).map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    let html = table(isComp() ? `DAY ${SW.comp.day + 1} · ${X.task.name.replace(/^Lookout /, '')} · PLACE ×1000 + FLIGHT POINTS (UP TO 999)` : 'TODAY', rows,
      r => isComp() ? (r.dnf || r.injured ? [r.status, '-', '0'] : [r.status, `${fmtN((rows.length - r.place + 1) * 1000)} + ${fmtN(r.pts - (rows.length - r.place + 1) * 1000)}`, fmtN(r.pts)]) : [r.status, fmtN(r.pts)]), tag = null;
    if (isComp() && !SW.comp.done()) {
      const day = SW.comp.day + 1, n = SW.comp.nDays(); SW.comp.recordDay(rows);
      const tot = SW.comp.totals(), me = tot.findIndex(r => r.you) + 1;
      html += table(SW.comp.done() ? 'FINAL STANDINGS' : `TOTAL AFTER DAY ${day} OF ${n}`, tot, r => [fmtN(r.pts)]);
      if (SW.comp.done()) { tag = SW.comp.out().includes('YOU') ? `INJURED · OUT OF THE COMPETITION · ${ordinal(me)}` : me === 1 ? 'COMPETITION WINNER' : `COMPETITION OVER · ${ordinal(me)}`; $('btnAgain').textContent = 'NEW COMPETITION'; }
      else if (SW.comp.out().includes('YOU')) { tag = `INJURED · OUT OF THE COMPETITION`; $('btnAgain').textContent = 'FINISH COMPETITION'; } // (the others fly the last days: SW.compFinish)
      else { tag = `DAY ${day} OF ${n} · ${ordinal(me)} OVERALL`; $('btnAgain').textContent = `FLY DAY ${day + 1}`; E.setMode(mode); } // tomorrow's task
    }
    el.innerHTML = html; el.hidden = false;
    return tag;
  }
  function showResult(kind, lost) {
    if (WATCH.on) { WATCH.pending = [kind, lost]; return; } // watching the other pilots after you landed: the result waits until you come back (src/modes/spectate.js)
    hud.hidden = true; result.hidden = false; pauseMenu.hidden = true;
    $('btnHowRes').hidden = kind !== 'crash'; window.__howCrash = /^launch/.test(crashCause) ? 'launch' : /^(belly|lawndart|balloon|whack|ground)$/.test(crashCause) ? 'landing' : 'steer'; // crash screen: link to the matching help section (src/ui/howto.js)
    const total = elapsed + penalty, list = gates();
    let final, tag, sub, partsRows = null;
    const why = `${CAUSE[crashCause] || 'Crashed'} at ${spdF(S.v)} ${spdU()}.${CRASH.damage ? ' ' + CRASH.damage : ''}`; // (what broke: src/render/crash-fx.js)
    if (xcMode() && !ffOn()) {
      final = SW.xc.score(S.pos, elapsed);
      const km = SW.xc.distance(S.pos) / 1000, tot = SW.xc.total / 1000;
      tag = SW.xc.reachedGoal ? 'GOAL' : kind === 'crash' ? 'CRASHED' : 'LANDED OUT';
      const place = xcPlace(), n = SW.rivals.count(), bonus = SW.xc.reachedGoal ? (n - place) * 250 : 0;
      final += bonus;
      if (SW.xc.reachedGoal && place === 1) tag = 'WINNER';
      if (!SW.xc.started) sub = 'The race had not started yet. Stay up in the climb window until the start.';
      else sub = SW.xc.reachedGoal ? `Made goal ${ordinal(place)} of ${n} in ${fmt(SW.xc.goalTime)} on a ${dist1(tot * 1000)} task${bonus ? `, +${bonus} placing bonus` : ''}.`
        : `${distF(km * 1000).toFixed(1)} of ${dist1(tot * 1000)}. ${kind === 'crash' ? why : 'Landed safely.'}`;
    } else if (ffOn()) { // Lookout free flight: the flight scored on its own terms (src/sim/free-score.js)
      if (xcMode() && SW.xc.task && !SW.xc.task.solo) SW.rivals.finishDay(rivalT); // the other pilots fly out the day first: placing is final
      const parts = ffParts(); final = ffTotal();
      tag = kind === 'crash' ? 'CRASHED' : 'LANDED';
      if (xcMode()) { // Lookout cross-country: free-flight points with the turnpoints on top
        tag = SW.xc.reachedGoal ? (!SW.xc.task.solo && xcPlace() === 1 ? 'WINNER' : 'GOAL') : kind === 'crash' ? 'CRASHED' : 'LANDED OUT';
        if (!SW.xc.started) parts.unshift(['Start', 0, 'the task had not started (climb window)']);
      }
      const why1 = kind === 'crash' ? why + (FF.landPts < 0 ? '' : ' No landing points.') : xcMode() && !SW.xc.reachedGoal ? 'Landed safely, short of goal.' : 'Landed safely.'; // one sentence on why
      sub = why1; partsRows = parts.filter(q => q[1] > 0 || /Airtime|Landing|Spot|Turnpoints|Start|Placing/.test(q[0]));
    } else {
      const timeBonus = kind === 'finish' ? Math.max(0, Math.round((E.world.timeBase - total) * 30)) : 0;
      final = Math.round(score.banked + timeBonus);
      if (kind === 'finish') {
        tag = 'FINISH';
        sub = `Style ${fmtN(score.banked)} + time bonus ${fmtN(timeBonus)}. ${hits === list.length ? 'Every gate.' : `${list.length - hits} gate${list.length - hits > 1 ? 's' : ''} missed.`}`;
      } else if (kind === 'end') { tag = 'FLIGHT OVER'; sub = 'Landed it safely. Points banked.'; }
      else if (kind === 'landed') { tag = 'LANDED'; sub = 'You landed before the finish. Race scores count only when you finish.'; }
      else { tag = 'CRASHED'; sub = lost > 0 ? `${why} Unbanked combo of ${fmtN(lost)} lost.` : why; }
    }
    if (freestyle()) { sub = `${sub}\n${fsSummary()}`; } // (the swoops and tricks: src/modes/freestyle.js)
    if (S.injured || (ffOn() && xcMode() && youInjured())) { final = 0; tag = 'INJURED'; sub = `${why} The pilot is injured: no points for this flight.`; } // a hard lawn dart (src/sim/landing.js)
    if (isComp() && youInjured()) sub = `${sub}\nInjured: out of the competition.`; // (Jay, 2026-12-14: a crash that hurts you ends your competition)
    const dayTag = showDayTable(final);
    let best = getBest();
    const counts = racing() ? kind === 'finish' : final > 0;
    const isBest = counts && final > 0 && (best === null || final > best);
    if (isBest) { store.set(bestKey(), final); store.set('date.' + bestKey(), new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short' })); best = final; tag = 'NEW BEST'; const tr = SW.analysis.pack(); if (tr) store.set('track.' + bestKey(), tr); } // your best flight's track, for the scoreboard's analysis
    if (dayTag) tag = dayTag + (isBest ? ' · NEW BEST' : ''); // (competition day)
    $('btnHighlights').hidden = !(freestyle() && hlCan()); // (the highlight reel: src/modes/highlights.js)
    if (SW.highlights) SW.highlights.recShow(); // (SAVE REEL beside it)
    $('resTag').textContent = tag; $('resSub').textContent = sub; $('resSub').style.whiteSpace = freestyle() ? 'pre-line' : '';
    $('resTitle').textContent = $('resTitle').dataset.comp ? `${fmtN(+$('resTitle').dataset.comp)} day pts` : `${fmtN(final)} pts`; // (competition: placement-first day points; the flight points below are the secondary part)
    { // the score breakdown as a small table (free flight, cross-country, competition)
      const esc = t => String(t).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]), pr = $('resParts'); pr.hidden = !partsRows;
      pr.innerHTML = partsRows ? `<table><tbody>${partsRows.map(([a, p, v]) => `<tr><td>${esc(a)}</td><td>${esc(String(v))}</td><td>${esc(fmtN(p))}</td></tr>`).join('')}</tbody></table>` : '';
      const tile = (id, on) => { $(id).parentElement.hidden = !on; }; // only the numbers that mean something for this flight
      tile('resTime', true); tile('resGates', racing() || xcMode()); tile('resTop', true); tile('resLoops', racing() || freestyle()); tile('resRolls', racing() || freestyle()); tile('resBest', true);
      $('resTimeL').textContent = racing() ? 'TIME' : 'AIRTIME'; $('resGatesL').textContent = racing() ? 'GATES' : 'TURNPOINTS';
    }
    $('resTime').textContent = fmt(total);
    $('resGates').textContent = racing() ? `${hits}/${list.length}` : xcMode() ? `${SW.xc.next + (SW.xc.reachedGoal ? 1 : 0)}/${SW.xc.points.length}` : '-';
    $('resTop').textContent = `${spdF(S.maxV)} ${spdU()}`;
    $('resLoops').textContent = score.loops; $('resRolls').textContent = score.rolls;
    $('resBest').textContent = best ? fmtN(best) : '-';
    if (score.orbs) $('resSub').textContent += ` ${score.orbs} orb${score.orbs > 1 ? 's' : ''} collected.`;
    postRun(kind, final, total);
    refreshMenu(); $('btnAgain').focus();
  }


  /* ---------- Menu as steps (Friends release Phase 3) ----------
     Home (SIMULATOR / ARCADE cards) -> Site -> Flight type -> [Task, cross-country and competition only] -> Glider and wind.
     LAUNCH only appears on the last step; picking an option on Site, Type or Task auto-advances. Settings is its own page. The pickers above are unchanged; only which one is on screen changes. */
  const TYPE_HELP = { free: 'Fly where you like. Points for airtime, height, distance and a good landing. No gates.', trick: 'Loops, rolls, wingovers and low swoops score points. Show off.',
    xc: 'Fly a course around turnpoints with other pilots. Goal first scores most; landing out still counts distance.' };
  let menuPg = 'home';
  const stepList = () => ['site', 'type', ...(classes() && xcMode() ? ['task'] : []), 'gear'];
  function menuPage(p) {
    menuPg = p;
    document.querySelectorAll('#menuCard .mpage').forEach(e => { e.hidden = e.dataset.page !== p; });
    menuSync();
  }
  function menuSync() {
    const st = stepList(), i = st.indexOf(menuPg), inStep = i >= 0;
    $('stepBar').hidden = !(inStep || menuPg === 'settings');
    $('btnFly').hidden = !(inStep && i === st.length - 1); $('btnStepNext').hidden = !inStep || i === st.length - 1;
    $('btnStepBack').textContent = menuPg === 'settings' ? 'DONE' : 'BACK';
    $('stepDots').textContent = inStep ? `STEP ${i + 1} OF ${st.length}` : '';
    ['type', 'task', 'gear'].forEach(k => { const e = document.querySelector(`#menuCard [data-page=${k}] .eyebrow`), j = st.indexOf(k); if (e && j >= 0) e.textContent = `STEP ${j + 1} OF ${st.length}`; });
    $('typeHelp').textContent = TYPE_HELP[topOf(mode)] || '';
    const sum = `${SW.worlds[worldKey].name} · ${MODE_NAME(mode)} · ${GL.name}${isComp() ? '' : ' · ' + (wind.level ? WLEVELS[wind.level].name + ' wind' : 'calm air')}`;
    $('flyLastSub').textContent = sum;
  }
  /* Auto-advance: picking an option on Site, Flight type or Task moves straight to the next step (Class and the Glider/Wind step stay put). LAUNCH only shows on the last step. */
  $('menuCard').addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[role=radio]'); if (!b) return;
    const from = menuPg, box = b.parentElement && b.parentElement.id;
    if (!(from === 'site' || from === 'type' || (from === 'task' && box === 'tasks'))) return;
    setTimeout(() => { const st = stepList(), i = st.indexOf(menuPg); if (menuPg === from && i >= 0 && i < st.length - 1) menuPage(st[i + 1]); }, 140);
  }, true);
  $('btnSim').addEventListener('click', () => menuPage('site'));
  $('btnFlyLast').addEventListener('click', () => $('btnFly').click());
  $('btnSettings').addEventListener('click', () => menuPage('settings'));
  $('btnHudMenu').addEventListener('click', () => { drawHudOpts(); menu.hidden = true; $('hudSet').hidden = false; });
  $('btnStepBack').addEventListener('click', () => { const st = stepList(), i = st.indexOf(menuPg); menuPage(i > 0 ? st[i - 1] : 'home'); });
  $('btnStepNext').addEventListener('click', () => { const st = stepList(), i = st.indexOf(menuPg); if (i >= 0 && i < st.length - 1) menuPage(st[i + 1]); });
  document.title = 'Sink or Soar';
  menuSync();
