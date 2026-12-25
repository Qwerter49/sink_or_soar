/* Menus: world/mode/glider/wind/colour pickers, pause menu, result screen.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js, util/util.js, app/run-state.js, render/gfx.js, ui/hud.js, modes/xc.js, render/glider-model.js, sim/wind.js,
     config/gliders.js, modes/medals.js, sim/scoring.js, ui/settings.js, sim/flight-state.js, modes/rivals.js, modes/ghost.js.
   Used by: render/glider-model.js, ui/settings.js, sim/scoring.js, ui/scoreboard-ui.js, app/main-loop.js.
*/
'use strict';
/* ---------- Menus ---------- */
const menu = $('menu'),
  pauseMenu = $('pauseMenu'),
  result = $('result'),
  count = $('count'),
  loading = $('loading');
function radioGroup(container, items, attr, current, onPick) {
  container.innerHTML = '';
  items.forEach(it => {
    const b = document.createElement('button');
    b.className = (it.swatch ? 'swatch' : 'opt') + (it.locked ? ' locked' : '');
    b.setAttribute('role', 'radio');
    b.dataset[attr] = it.key;
    b.setAttribute('aria-checked', String(it.key === current));
    if (it.swatch) {
      const s = document.createElement('span');
      s.className = 'sail';
      s.style.background = it.swatch;
      b.append(s);
    }
    const t = document.createElement('span');
    t.className = 'opt-t';
    t.textContent = it.name;
    b.append(t);
    if (it.sub) {
      const sub = document.createElement('span');
      sub.className = 'opt-s';
      sub.textContent = it.sub;
      b.append(sub);
    }
    b.addEventListener('click', () => {
      container.querySelectorAll('[role=radio]').forEach(x => x.setAttribute('aria-checked', String(x === b)));
      onPick(it.key);
    });
    container.append(b);
  });
}
const MODES = [
  { key: 'race', name: 'Race', sub: 'gates and clock' },
  { key: 'free', name: 'Free flight', sub: 'thermals, no gates' },
  { key: 'xc', name: 'Cross-country', sub: 'turnpoints' }
];
radioGroup(
  $('worlds'),
  Object.values(SW.worlds).map(w => ({ key: w.key, name: w.name, sub: w.sub })),
  'world',
  worldKey,
  k => {
    if (k !== worldKey) switchWorld(k);
  }
);
let quality = store.get('gfx') === 'low' || store.get('gfx') === 'high' ? store.get('gfx') : SW.gfx.defaultQuality();
SW.gfx.setQuality(quality);
radioGroup(
  $('quality'),
  [
    { key: 'high', name: 'High', sub: 'best look' },
    { key: 'low', name: 'Low', sub: 'smoother on phones' }
  ],
  'q',
  quality,
  k => {
    quality = k;
    store.set('gfx', k);
    SW.gfx.setQuality(k);
  }
);
let fpsT = 0,
  fpsN = 0,
  autoDone = false;
function autoQuality(dt) {
  if (autoDone || quality !== 'high' || state !== 'flying') return;
  fpsT += dt;
  fpsN++;
  if (fpsT < 6) return;
  autoDone = true;
  if (fpsN / fpsT < 28) {
    quality = 'low';
    store.set('gfx', 'low');
    SW.gfx.setQuality('low');
    $('quality')
      .querySelectorAll('[role=radio]')
      .forEach(x => x.setAttribute('aria-checked', String(x.dataset.q === 'low')));
    showFlash('GRAPHICS SET TO LOW', false);
  }
}
function pickMode(k) {
  mode = k;
  store.set('mode', k);
  E.setMode(k);
  resetRun();
  refreshMenu();
}
// Cross-country needs a task; worlds without one (Lookout) offer race and free flight only.
const modeList = () => (SW.xc.task ? MODES : MODES.filter(m => m.key !== 'xc'));
radioGroup($('modes'), modeList(), 'mode', mode, pickMode);
function buildSwatches() {
  radioGroup(
    $('swatches'),
    Object.entries(SCHEMES).map(([key, sc]) => ({
      key,
      name: sc.name,
      locked: !unlocked(key),
      sub: unlocked(key) ? '' : `${sc.unlock} medals`,
      swatch: `linear-gradient(180deg,${sc.le} 0 26%,${sc.body} 26% 58%,${sc.te} 58%)`
    })),
    'scheme',
    schemeKey,
    applyScheme
  );
}
buildSwatches();
applyScheme(schemeKey);
const windItems = WLEVELS.map(l => ({ key: l.key, name: l.name, sub: WIND_SUB(l) }));
radioGroup($('winds'), windItems, 'wind', String(wind.level), k => {
  wind.level = +k;
  wind.on = wind.level > 0;
  store.set('windLevel', k);
  updateWind();
});
const refreshWindSubs = () =>
  $('winds')
    .querySelectorAll('[role=radio]')
    .forEach(b => {
      const e = b.querySelector('.opt-s');
      if (e) e.textContent = WIND_SUB(WLEVELS[+b.dataset.wind]);
    });
radioGroup(
  $('gliders'),
  Object.values(GLIDERS).map(g => ({ key: g.key, name: g.name, sub: g.sub })),
  'glider',
  GL.key,
  applyGlider
);
applyGlider(GL.key);
const bestKey = () => `best.${worldKey}.${mode}`;
const getBest = () => {
  const b = parseFloat(store.get(bestKey()));
  return isFinite(b) ? b : null;
};
function refreshMenu() {
  const w = SW.worlds[worldKey],
    b = getBest();
  $('worldTag').textContent = w.tag;
  $('worldBlurb').textContent = w.blurb;
  $('bestMenu').textContent = b ? `Your best here: ${fmtN(b)} points.` : '';
  const medalMode = mode === 'free' ? null : mode;
  radioGroup(
    $('worlds'),
    Object.values(SW.worlds).map(x => ({
      key: x.key,
      name: x.name,
      sub: medalMode ? `${x.sub}  ${SW.medals.dots(x.key, medalMode)}` : x.sub
    })),
    'world',
    worldKey,
    k2 => {
      if (k2 !== worldKey) switchWorld(k2);
    }
  );
  let own = false;
  try {
    own = !!store.get(`ghost2.${worldKey}`);
  } catch (e) {
    own = false;
  }
  $('ghostInfo').textContent =
    mode !== 'race'
      ? ''
      : pickedGhost && pickedGhost.world === worldKey
        ? `Ghost: ${pickedGhost.name}`
        : own
          ? 'Ghost: your best run'
          : 'Finish a race to get a ghost to beat.';
  $('medalInfo').textContent = `Medals: ${SW.medals.total()} of ${Object.keys(SW.worlds).filter(SW.medals.has).length * 6}`;
  const tagEl = $('pScore').querySelector('.tag');
  if (tagEl) tagEl.textContent = mode === 'xc' ? 'DISTANCE' : 'SCORE';
}
function switchWorld(k) {
  worldKey = k;
  store.set('world', k);
  state = 'loading';
  loading.hidden = false;
  $('loadingW').textContent = SW.worlds[k].name.toUpperCase();
  refreshMenu();
  setTimeout(() => {
    E.loadWorld(k);
    if (mode === 'xc' && !SW.xc.task) {
      mode = 'free';
      store.set('mode', mode);
    }
    E.setMode(mode);
    resetRun();
    radioGroup($('modes'), modeList(), 'mode', mode, pickMode);
    refreshMenu();
    loading.hidden = true;
    state = 'menu';
  }, 40);
}

const CAUSE = {
  ground: 'Hit the ground',
  tree: 'Clipped a tree',
  chalet: 'Hit a building',
  station: 'Hit the cable car station',
  'cable car pylon': 'Hit a cable car pylon',
  gondola: 'Hit a gondola',
  cable: 'Caught the cable',
  church: 'Hit the church',
  'church spire': 'Hit the church spire',
  'gate pole': 'Hit a gate pole',
  'gate flag': 'Hit a gate flag',
  'safety net': 'Went into the safety net',
  'finish arch': 'Hit the finish arch',
  grandstand: 'Hit the grandstand',
  'start hut': 'Hit the start hut',
  'gondola station': 'Hit the gondola station',
  'stone arch': 'Hit the stone arch',
  'rock fin': 'Hit the rock fin',
  hoodoo: 'Hit a hoodoo',
  butte: 'Hit the butte',
  'floating island': 'Hit a floating island',
  'stone wheel': 'Caught by the stone wheel',
  'wheel stand': 'Hit the wheel stand',
  balloon: 'Hit a balloon',
  'needle spire': 'Hit the needle',
  'finish stone': 'Hit the finish stones',
  rock: 'Hit the rock',
  cliff: 'Hit the cliff'
};
function showResult(kind, lost) {
  hud.hidden = true;
  result.hidden = false;
  pauseMenu.hidden = true;
  const total = elapsed + penalty,
    list = gates();
  let final,
    medal = 0,
    tag,
    sub;
  const why = `${CAUSE[crashCause] || 'Crashed'} at ${spdF(S.v)} ${spdU()}.`;
  if (xcMode()) {
    final = SW.xc.score(S.pos, elapsed);
    const km = SW.xc.distance(S.pos) / 1000,
      tot = SW.xc.total / 1000;
    medal = SW.medals.xc(SW.xc.next, SW.xc.points.length - 1, SW.xc.reachedGoal);
    tag = SW.xc.reachedGoal ? 'GOAL' : kind === 'crash' ? 'CRASHED' : 'LANDED OUT';
    const place = xcPlace(),
      n = SW.rivals.count(),
      bonus = SW.xc.reachedGoal ? (n - place) * 250 : 0;
    final += bonus;
    if (SW.xc.reachedGoal && place === 1) tag = 'WINNER';
    if (!SW.xc.started) sub = 'The race had not started yet. Stay up in the climb window until the start.';
    else
      sub = SW.xc.reachedGoal
        ? `Made goal ${ordinal(place)} of ${n} in ${fmt(SW.xc.goalTime)} on a ${tot.toFixed(1)} km task${bonus ? `, +${bonus} placing bonus` : ''}.`
        : `${km.toFixed(1)} of ${tot.toFixed(1)} km. ${kind === 'crash' ? why : 'Landed safely.'}`;
  } else {
    const timeBonus = kind === 'finish' ? Math.max(0, Math.round((E.world.timeBase - total) * 30)) : 0;
    final = Math.round(score.banked + timeBonus);
    if (kind === 'finish') {
      medal = SW.medals.race(worldKey, final);
      tag = 'FINISH';
      sub = `Style ${fmtN(score.banked)} + time bonus ${fmtN(timeBonus)}. ${hits === list.length ? 'Every gate.' : `${list.length - hits} gate${list.length - hits > 1 ? 's' : ''} missed.`}`;
    } else if (kind === 'end') {
      tag = 'FLIGHT OVER';
      sub = 'Landed it safely. Points banked.';
    } else if (kind === 'landed') {
      tag = 'LANDED';
      sub = 'You landed before the finish. Race scores count only when you finish.';
    } else {
      tag = 'CRASHED';
      sub = lost > 0 ? `${why} Unbanked combo of ${fmtN(lost)} lost.` : why;
    }
  }
  let best = getBest();
  const counts = racing() ? kind === 'finish' : final > 0;
  const isBest = counts && final > 0 && (best === null || final > best);
  if (isBest) {
    store.set(bestKey(), final);
    best = final;
    tag = 'NEW BEST';
  }
  let ghost = null;
  if (racing() && kind === 'finish') {
    ghost = SW.ghost.pack();
    if (isBest) store.set(`ghost2.${worldKey}`, JSON.stringify(ghost));
  }
  const before = SW.medals.total(),
    fresh = medal > 0 && SW.medals.award(worldKey, mode, medal),
    after = SW.medals.total();
  const unlockedNow = Object.entries(SCHEMES)
    .filter(([, sc]) => sc.unlock && before < sc.unlock && after >= sc.unlock)
    .map(([, sc]) => sc.name);
  $('resMedal').textContent = medal
    ? `${SW.medals.NAMES[medal]} MEDAL${fresh ? ' · NEW' : ''}${unlockedNow.length ? ` · ${unlockedNow.join(', ')} sail unlocked` : ''}`
    : '';
  $('resMedal').dataset.m = medal;
  if (unlockedNow.length) buildSwatches();
  $('resTag').textContent = tag;
  $('resSub').textContent = sub;
  $('resTitle').textContent = `${fmtN(final)} pts`;
  $('resTime').textContent = fmt(total);
  $('resGates').textContent = racing()
    ? `${hits}/${list.length}`
    : xcMode()
      ? `${SW.xc.next + (SW.xc.reachedGoal ? 1 : 0)}/${SW.xc.points.length}`
      : '-';
  $('resTop').textContent = `${spdF(S.maxV)} ${spdU()}`;
  $('resLoops').textContent = score.loops;
  $('resRolls').textContent = score.rolls;
  $('resBest').textContent = best ? fmtN(best) : '-';
  if (score.orbs) $('resSub').textContent += ` ${score.orbs} orb${score.orbs > 1 ? 's' : ''} collected.`;
  postRun(kind, final, total, ghost);
  refreshMenu();
  $('btnAgain').focus();
}
