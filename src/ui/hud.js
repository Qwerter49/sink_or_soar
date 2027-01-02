/* HUD: speed/alt/vario/wind boxes, gate pip, combo meter, flash messages, hints.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js, input/devices.js, sim/day.js, app/run-state.js, modes/xc.js, util/util.js, sim/flight-state.js, ui/settings.js, sim/wind.js,
     modes/freestyle.js, sim/landing.js, sim/scoring.js, input/input-state.js, sim/free-score.js, modes/rivals.js, render/glider-model.js.
   Used by: 17 other files (most of the game).
*/
'use strict';
/* ---------- HUD ---------- */
const hud = $('hud'),
  flash = $('flash');
let flashTO = 0;
// Pop-ups that only chatter: status lines with nothing to act on are dropped here, so no caller needs to know. Shown: points, gates, turnpoints, goal, misses, warnings, crash damage, landing grade and errors.
const QUIET_FLASH = /^(GO!|AIRBORNE|CLIFF DIVE!|RECOVERED|LEVEL SET|HELMET CAM|CHASE CAM|FREE CAMERA|WATCHING |BOOST$)/;
function showFlash(text, kind) {
  if (QUIET_FLASH.test(String(text))) return;
  flash.textContent = text;
  flash.classList.toggle('bad', kind === 'bad');
  flash.classList.toggle('trick', kind === 'trick');
  flash.classList.add('show');
  clearTimeout(flashTO);
  flashTO = setTimeout(() => flash.classList.remove('show'), 1300);
}
const whackEl = $('whack');
function showWhack(text) {
  whackEl.textContent = text || 'WHACK!';
  whackEl.classList.remove('show');
  void whackEl.offsetWidth; // (makes the browser start the animation again)
  whackEl.classList.add('show');
}
// Once it has played, or a new run starts: otherwise showing the HUD again replays it.
function clearWhack() {
  whackEl.classList.remove('show');
}
whackEl.addEventListener('animationend', clearWhack);
// All vibration goes through here. The setting Vibration switches off the phone's (SW.gf.vibOn), Rumble the controller's (padPulse).
function vibrate(p) {
  try {
    if (SW.gf.vibOn && navigator.vibrate) navigator.vibrate(p);
  } catch (e) {
    /* unsupported */
  }
  if (typeof padPulse === 'function') padPulse(p); // (src/input/devices.js)
}
const pip = $('pip'),
  pipD = $('pipD'),
  pipA = $('pipA'),
  pv = new V3();
const pipT = new V3();
// Project in camera space, then reserve space for the controls at each edge. Only measure after layout changes.
let hudFrame;
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(() => {
    hudFrame = hud.getBoundingClientRect();
  }).observe(hud);
}
function placeMarker(box, arrow, target) {
  pv.copy(target).project(camera);
  let x = pv.x,
    y = pv.y;
  const behind = pv.z > 1;
  if (behind) {
    x = -x;
    y = -y;
  }
  const w = hudFrame?.width || innerWidth,
    h = hudFrame?.height || innerHeight;
  const left = hudFrame?.left || 0,
    top = hudFrame?.top || 0;
  const margin = $('flareTape').hidden ? 74 : 115; // room for the vario and, on final, the height tape
  const xLimit = Math.max(0.25, 1 - (2 * (x < 0 ? margin + left : 74 + innerWidth - w - left)) / innerWidth);
  const yLimit = Math.max(0.2, 1 - (2 * (y > 0 ? 94 + top : 88 + innerHeight - h - top)) / innerHeight);
  const on = !behind && Math.abs(x) < xLimit && Math.abs(y) < yLimit;
  if (!on) {
    const m = Math.max(Math.abs(x) / xLimit, Math.abs(y) / yLimit);
    if (m < 1e-3) {
      x = 0;
      y = -yLimit;
    } else {
      x /= m;
      y /= m;
    }
    arrow.style.transform = `rotate(${Math.atan2(-y, x)}rad)`;
  }
  box.classList.toggle('edge', !on);
  box.style.transform = `translate(${(x * 0.5 + 0.5) * innerWidth - left}px,${(-y * 0.5 + 0.5) * innerHeight - top}px)`;
}
function updatePip() {
  let target = null,
    tp = null;
  const list = gates(),
    leg = state === 'flying' && SW.approachMarks.corner(); // (the turn of the landing pattern you fly to)
  if (leg) target = pipT.set(leg.x, E.groundAt(leg.x, leg.z) + 2, leg.z);
  else if (state === 'flying' && racing() && nextGate < list.length) target = list[nextGate].pos;
  else if (['ready', 'launch', 'flying'].includes(state) && SW.lessons.aim()) {
    const b = SW.lessons.aim(); // (the lesson's barrel)
    target = pipT.set(b.x, E.groundAt(b.x, b.z) + 2, b.z);
  } else if (state === 'flying' && (tp = SW.careerUi.corner())) {
    tp = tp.mark; // (on the ground, at its landmark)
    target = pipT.set(tp.x, E.groundAt(tp.x, tp.z), tp.z);
  } else if (state === 'flying' && onTask() && (tp = SW.xc.target())) target = pipT.set(tp.x, S.pos.y, tp.z);
  else if (state === 'flying' && (tp = SW.alpsGuide && SW.alpsGuide.target()))
    target = pipT.set(tp.x, S.pos.y, tp.z); // (ui/alps-guide.js)
  // a map with place names (worlds/jungfrau-labels.js): the way to the landing field, when nothing else is pointed at
  else if (state === 'flying' && (tp = SW.mapNames && SW.mapNames.lz())) target = pipT.set(tp.x, E.groundAt(tp.x, tp.z) + 2, tp.z);
  pip.hidden = !target;
  if (!target) return;
  placeMarker(pip, pipA, target);
  if (leg) {
    pipD.textContent = leg.label;
    return;
  }
  pipD.textContent = tp
    ? dist1(Math.max(0, Math.hypot(tp.x - S.pos.x, tp.z - S.pos.z) - (tp.r || 0)))
    : `${Math.round(lenF(target.distanceTo(S.pos)))} ${lenU()}`;
}
/* The browser works out the page's layout again after every write, also when the words are the ones already there. So nothing here writes what shows.
     hudLine(node)             a text of the display. Set its textContent as often as you like: updateHUD puts the last one on the page, if it is another.
     hudPut(node, key, value)  sets a property (hidden, className) or, with node.style, a style, if it is not that already. */
const hudLines = [];
function hudLine(node) {
  const one = {
    next: null, // what it is to say, null: no change asked for
    get textContent() {
      return this.next === null ? node.textContent : this.next;
    },
    set textContent(words) {
      this.next = String(words ?? '');
    },
    show() {
      if (this.next !== null && node.textContent !== this.next) node.textContent = this.next;
      this.next = null;
    }
  };
  hudLines.push(one);
  return one;
}
const hudPut = (node, key, value) => {
  if (node[key] !== value) node[key] = value;
};
const el = {
  score: hudLine($('score')),
  time: hudLine($('timeL')),
  spd: hudLine($('spd')),
  agl: hudLine($('agl')),
  alt: hudLine($('alt')),
  gate: hudLine($('gateC')),
  stall: $('stall'),
  combo: $('combo'),
  comboLab: hudLine($('comboLab')),
  comboPts: hudLine($('comboPts')),
  comboFill: $('comboFill'),
  comboBar: $('comboBar'),
  danger: $('danger'),
  scoreTag: hudLine($('pScore').querySelector('.tag'))
};
const elV = { val: hudLine($('vVal')), fill: $('vFill'), lift: $('vLift') };
const elW = { arrow: $('wArrow'), lab: hudLine($('wLab')), val: hudLine($('wVal')), gs: hudLine($('gsVal')) };
const hudGauge = x => `${Math.round(x * 5) / 5}%`; // (a fifth of a percent of these small bars: less than a pixel)
let pulse = 0;
function updateHUD(dt) {
  fillHUD(dt);
  for (const one of hudLines) one.show();
}
function fillHUD(dt) {
  const hills = worldKey === 'hills'; // no points there: how far from the launch instead
  const timed = racing() && SW.race.timed(); // a race for time (src/modes/race.js)
  el.scoreTag.textContent = hills ? `FROM LAUNCH · ${lenU().toUpperCase()}` : timed ? 'RACE TIME' : 'SCORE';
  el.score.textContent = timed ? fmt(SW.race.time()) : fmtN(score.banked);
  // (a flight that is no race: the time in the air, from leaving the ground)
  el.time.textContent = timed
    ? `CLOSE -${SW.race.close().toFixed(1)} s${penalty ? ` · MISSED +${penalty} s` : ''}`
    : racing() || xcMode()
      ? `TIME ${fmt(elapsed + penalty)}${penalty ? ` · +${penalty} s` : ''}`
      : airTime();
  el.spd.textContent = spdF(S.v);
  el.agl.textContent = Math.max(0, Math.round(lenF(S.agl)));
  el.alt.textContent = fmtN(lenF(S.pos.y));
  {
    // vario gauge: bar = vertical speed (+-5 m/s full scale), yellow notch = the air itself rising
    const vz = S.vario,
      pv = clamp(vz / 5, -1, 1) * 50,
      sg = vz < 0 ? '-' : '+';
    elV.val.textContent = sg + (imperial ? Math.round(Math.abs(vz) * 19.685) * 10 : Math.abs(vz).toFixed(1));
    hudPut(elV.fill.style, 'top', hudGauge(pv >= 0 ? 50 - pv : 50));
    hudPut(elV.fill.style, 'height', hudGauge(Math.abs(pv)));
    hudPut(elV.fill, 'className', vz >= 0 ? 'up' : 'dn');
    hudPut(elV.lift, 'hidden', S.lift < 0.05);
    hudPut(elV.lift.style, 'top', hudGauge(50 - clamp(S.lift / 5, 0, 1) * 50));
  }
  {
    // wind: arrow shows where the air is going relative to your heading (down = headwind), plus ground speed
    const fl = Math.hypot(S.vdir.x, S.vdir.z) || 1,
      ax = S.vdir.x / fl,
      az = S.vdir.z / fl;
    const along = wind.x * ax + wind.z * az,
      right = -wind.x * az + wind.z * ax,
      calm = wind.speed < 0.2;
    const turned = `rotate(${Math.round((Math.atan2(right, along) * 180) / Math.PI)})`;
    if (elW.arrow.getAttribute('transform') !== turned) elW.arrow.setAttribute('transform', turned);
    hudPut(elW.arrow.style, 'opacity', calm ? '0.25' : '1');
    const wd = E.world && E.world.wind,
      bear = wd && typeof wd.compass === 'number' ? (((wd.compass + wind.from) % 360) + 360) % 360 : null; // compass bearing the wind comes from
    const nm =
      bear === null
        ? ''
        : ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'][
            Math.round(bear / 22.5) % 16
          ] + ' ';
    elW.lab.textContent = calm
      ? 'CALM'
      : nm +
        (Math.abs(along) > 1.7 * Math.abs(right)
          ? along < 0
            ? 'HEADWIND'
            : 'TAILWIND'
          : Math.abs(right) > 1.7 * Math.abs(along)
            ? 'CROSSWIND'
            : 'WIND');
    elW.val.textContent = spdF(wind.speed);
    elW.gs.textContent = spdF(S.gs);
  }
  updateGlideBox();
  const summary = ffOn() || xcMode();
  hudPut(el.comboBar, 'hidden', summary);
  if (xcMode()) {
    xcHud();
    return;
  }
  if (SW.igc.on()) return SW.igc.hud(el); // a real flight from a file (src/modes/igc-play.js)
  const list = gates();
  el.gate.textContent = freestyle()
    ? 'FREESTYLE'
    : !racing()
      ? SW.day.on
        ? `${SW.fullDay.comp() ? `DAY ${SW.fullDay.info().no} OF ${SW.fullDay.days()}` : 'DAILY'} \u00b7 ${SW.day.text(SW.day.hour)}`
        : SW.lessons.on()
          ? `LESSON ${SW.lessons.number()}`
          : 'FREE FLIGHT'
      : nextGate >= list.length
        ? 'FINISH'
        : `GATE ${nextGate + 1}/${list.length}`;
  updateStallAndDanger();
  const flying = state === 'flying',
    c = flying ? clamp(1 - S.prox / ZONE, 0, 1) * clearOfLaunch() : 0;
  if (ffOn()) {
    el.score.textContent = fmtN(hills ? lenF(Math.hypot(S.pos.x - E.world.start.x, S.pos.z - E.world.start.z)) : ffTotal());
    el.comboLab.textContent = `${ffSummary()} · OUT ${dist1(FF.far)}`;
    el.comboPts.textContent = FF.tris.length ? `△ ${FF.tris.length}` : '';
    hudPut(el.comboFill.style, 'width', '0%');
    el.combo.classList.toggle('hot', false); // (unlike remove, it writes nothing if it was not there)
    if (SW.wingman.on()) wingmanHud();
    else if (SW.career.on()) careerHud();
  } else if (freestyle()) {
    [el.comboLab.textContent, el.comboPts.textContent] = fsHud();
  } // (src/modes/freestyle.js)
  else if (timed) {
    const now = SW.race.stretch();
    el.comboLab.textContent = now ? 'FLYING CLOSE' : 'FLY CLOSE: TIME OFF';
    el.comboPts.textContent = now ? `-${now.toFixed(1)} s` : '';
  } else if (score.combo > 0) {
    el.comboLab.textContent = `PROXIMITY ×${score.mult.toFixed(1)}`;
    el.comboPts.textContent = `+${fmtN(score.combo)}`;
  } else {
    el.comboLab.textContent = 'FLY LOW FOR POINTS';
    el.comboPts.textContent = '';
  }
  if (!ffOn()) {
    hudPut(el.comboFill.style, 'width', hudGauge(c * 100));
    el.combo.classList.toggle('hot', flying && S.prox < HOT && clearOfLaunch() >= 1);
  }
  pulse += dt * 5;
  if (!racing()) {
    if (!SW.wingman.on() && !SW.career.on() && !SW.lessons.on() && (!pip.hidden || (SW.mapNames && SW.mapNames.lz()))) updatePip(); // (a map with place names: the way to the landing field)
    return;
  }
  list.forEach((g, i) => {
    const sc = i === nextGate ? 1 + Math.sin(pulse) * 0.05 : 1;
    const [color, opacity] =
      g.state === 'hit'
        ? [0x1fa35a, 0.4]
        : g.state === 'miss'
          ? [0x777777, 0.3]
          : i === nextGate
            ? [g.last ? 0xffffff : 0xffc21a, 1]
            : [0xe2231a, 0.9];
    g.mat.color.setHex(color);
    g.mat.opacity = opacity;
    if (!g.meshes.length) return; // (the world draws it itself)
    if (g.type === 'ring') g.meshes[0].scale.setScalar(sc);
    else for (const m of g.meshes) m.scale.set(3 * sc, 3.4 * sc, 1);
  });
  updatePip();
}

/* Glide box: the glide ratio (L/D) now and the one needed to reach the next task point. L/D now = ground covered / height lost,
     both measured over the last 15 s like a flight computer (an instant value jumps around with every bump). Needed L/D = distance to the edge of
     the next turnpoint's cylinder / height above the ground there; on other flights the target is the landing field. Green when your
     current glide makes it, amber when it is close (within 15%), red when it doesn't. */
const elLD = { now: hudLine($('ldNow')), req: hudLine($('ldReq')), to: hudLine($('ldTo')), box: $('ldReq') };
const ldTxt = x => (x >= 99 ? '99+' : x.toFixed(x < 10 ? 1 : 0));
function glideTarget() {
  if (onTask()) {
    const tp = SW.xc.target();
    return tp ? { x: tp.x, z: tp.z, r: tp.r, name: tp.isGoal ? 'GOAL' : tp.name } : null;
  }
  const W = E.world,
    lz = W && (W.lzAt ? W.lzAt(S.pos.x, S.pos.z) : W.lz); // (lzAt: a site with more than one field names the nearer one)
  return lz ? { x: lz.x, z: lz.z, r: 0, name: lz.name || 'LZ' } : null;
}
function updateGlideBox() {
  const air = state === 'flying' || state === 'finished';
  const now = air ? SW.computer.glide : NaN;
  elLD.now.textContent = Number.isNaN(now) ? '--' : isFinite(now) ? ldTxt(now) : '↑';
  const t = glideTarget();
  let req = null;
  if (t) {
    const d = Math.max(0, Math.hypot(S.pos.x - t.x, S.pos.z - t.z) - t.r),
      h = S.pos.y - E.groundAt(t.x, t.z);
    req = d < 1 ? 0 : h > 1 ? d / h : Infinity;
  }
  elLD.to.textContent = t ? `TO ${t.name}` : 'TO TP';
  elLD.req.textContent = req === null ? '--' : req === 0 ? 'IN' : isFinite(req) ? ldTxt(req) : '∞';
  const fits = req === null || Number.isNaN(now) ? '' : req <= now ? 'ok' : req <= now * 1.15 ? 'near' : 'bad';
  hudPut(elLD.box, 'className', fits);
}

// The Wingman Weekend: this flight's points so far, and on a task the next turnpoint, with the day on the line below.
function wingmanHud() {
  const X = SW.xc,
    tp = X.target();
  el.score.textContent = SW.wingman.yours().fly;
  updatePip();
  if (!onTask()) return;
  el.time.textContent = airAndHour();
  el.gate.textContent = tp
    ? `${tp.isGoal ? 'GOAL' : `TP ${X.next + 1}/${X.points.length - 1}`} \u00b7 ${tp.name}`
    : 'TASK DONE \u00b7 LAND IT';
}
// Career mode: the flight's task and how far along it is (src/ui/career-ui.js), with the time in the air and the time of day under the score.
function careerHud() {
  updatePip();
  const line = SW.careerUi.hud();
  if (!line) return;
  el.time.textContent = airAndHour();
  el.gate.textContent = line;
}
function xcHud() {
  const X = SW.xc,
    tp = X.target(),
    solo = X.task && X.task.solo, // flown alone: no other pilots to count or to place among (the Jungfrau map's tasks, the level editor's)
    pilots = SW.rivals.count();
  el.score.textContent = fmtN(ffTotal());
  if (!X.started) {
    const left = Math.max(0, X.START_T - elapsed),
      m = Math.floor(left / 60),
      sec = Math.ceil(left - m * 60);
    el.gate.textContent = `START IN ${sec === 60 ? m + 1 : m}:${String(sec % 60).padStart(2, '0')} · CLIMB!`;
    el.time.textContent = solo ? 'PRE-START · GET HIGH' : `PRE-START · ${pilots} PILOTS · GET HIGH`;
    lastPlace = 0;
  } else {
    const place = xcPlace();
    el.time.textContent = `TIME ${fmt(X.raceTime(elapsed))} · ${dist1(X.distance(S.pos)).toUpperCase()}${solo ? '' : ` · ${ordinal(place)}/${pilots}`}`;
    if (state === 'flying') {
      SW.rivals.events.shift(); // (the other pilots' news is not shown: your place is in the time line)
      lastPlace = place;
    }
    el.gate.textContent = X.reachedGoal
      ? 'GOAL ✓  LAND IT'
      : tp
        ? `${tp.isGoal ? 'GOAL' : `TP ${X.next + 1}/${X.points.length - 1}`} · ${tp.name}`
        : 'CROSS-COUNTRY';
  }
  // the bottom bar shows the flight so far, as in free flight; the vario on the left is the only vario
  el.comboLab.textContent = `${ffSummary()} · TP ${FF.tps}${FF.goal ? ' · GOAL' : ''}`;
  el.comboPts.textContent = '';
  hudPut(el.comboFill.style, 'width', '0%');
  el.combo.classList.toggle('hot', false);
  updateStallAndDanger();
  updatePip();
}
const airTime = () => `AIR ${fmt(ffOn() ? FF.air : S.airT).replace(/\.\d+$/, '')}`;
// ...and the hour, on a whole day
const airAndHour = () => `${airTime()}${SW.day.on ? ` \u00b7 ${SW.day.text(SW.day.hour)}` : ''}`;
// Time in the air, height gained and distance, for the bottom bar.
const ffSummary = () => `${airTime()} · +${Math.round(lenF(FF.gain))} ${lenU()} · ${dist1(FF.dist)}`;
// The STALL warning (a full stall only) and the red screen edge near terrain (never on the ramp or just off it).
function updateStallAndDanger() {
  const flying = state === 'flying';
  hudPut(el.stall, 'hidden', !(S.stalled && flying && !quietWarn()));
  // (at the training hills a whole flight is near the ground, which is where it should be: only trees and buildings count)
  const near = flying && !(staysUpright() && S.proxKind === 'ground');
  hudPut(el.danger.style, 'opacity', String(near ? clamp((6 - S.prox) / 6, 0, 1) * 0.9 * clearOfLaunch() : 0));
}

/* ---------- Sun glare ---------- */
const glare = $('glare'),
  glareSpots = [...glare.querySelectorAll('i')],
  sunP = new V3(),
  camDir = new V3();
let glareVis = 0,
  glareT = 0;
function updateGlare(dt) {
  camera.getWorldDirection(camDir);
  const facing = camDir.dot(SUN_DIR);
  glareT -= dt;
  if (glareT <= 0) {
    glareT = 0.15;
    glareVis = facing > 0.6 ? clamp(E.sunVis(camera.position.x, camera.position.y, camera.position.z, SUN_DIR), 0, 1) : 0;
  }
  // (Max draws the sun's glare itself, in the picture: render/ultra/lens.js)
  const low = SW.dayLight.now ? U.smooth(0.05, 0.6, SW.dayLight.now.sun.g) : 1, // (a Full day: you can look into a sun that is about to set)
    op = SW.ultra && SW.ultra.max ? 0 : U.smooth(0.72, 0.97, facing) * glareVis * low;
  glare.style.opacity = op.toFixed(3);
  if (op < 0.01) return;
  sunP.copy(camera.position).addScaledVector(SUN_DIR, 1000).project(camera);
  const sx = (sunP.x * 0.5 + 0.5) * innerWidth,
    sy = (-sunP.y * 0.5 + 0.5) * innerHeight,
    cx = innerWidth / 2,
    cy = innerHeight / 2;
  glareSpots.forEach((el2, i) => {
    const t = [0, 0.55, 0.85, 1.25, 1.6][i];
    el2.style.transform = `translate(${sx + (cx - sx) * t}px,${sy + (cy - sy) * t}px)`;
  });
}

/* HUD settings: every part of the HUD can be switched off from the pause menu (HUD SETTINGS). The glide box and the bottom
     score bar start off. Stored per device (hud.<id> = '1' shown / '0' hidden). */
const HUD_OPTS = [
  ['pScore', 'Score and time', true],
  ['pSpeed', 'Speed and height', true],
  ['windBox', 'Wind and ground speed', true],
  ['ldBox', 'Glide ratio (GLIDE box)', false],
  ['vario', 'Vario', true],
  ['vgRope', 'VG rope', true],
  ['flareTape', 'Flare height tape', true],
  ['combo', 'Bottom score bar', false],
  ['pip', 'Gate / turnpoint pointer', true],
  ['speedBar', 'Sim speed buttons', true],
  ['flash', 'Pop-up messages', true],
  ['capBtns', 'Photo and record buttons', true]
];
const hudShown = (id, def) => {
  const v = store.get('hud.' + id);
  return v === null ? def : v === '1';
};
function applyHud() {
  for (const [id, , def] of HUD_OPTS) $(id).classList.toggle('hudOff', !hudShown(id, def));
}
function drawHudOpts() {
  const box = $('hudOpts');
  box.innerHTML = '';
  for (const [id, label, def] of HUD_OPTS) {
    if (id === 'capBtns' && $(id).hidden) continue; // (recording is switched off on the DEV screen: src/modes/clips.js)
    const l = document.createElement('label');
    l.className = 'toggle';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = hudShown(id, def);
    cb.addEventListener('change', () => {
      store.set('hud.' + id, cb.checked ? '1' : '0');
      applyHud();
    });
    l.append(cb, ' ' + label);
    box.append(l);
  }
}
// Open HUD SETTINGS from the pause menu or the settings page (fromCard: the overlay to hide meanwhile).
function openHudSet(fromCard) {
  drawHudOpts();
  fromCard.hidden = true;
  $('hudSet').hidden = false;
}
$('btnHud').addEventListener('click', () => openHudSet($('pauseMenu')));
$('btnHudBack').addEventListener('click', () => {
  $('hudSet').hidden = true;
  if (state === 'paused') $('pauseMenu').hidden = false;
  else if (state === 'menu') $('menu').hidden = false;
});
window.addEventListener('keydown', e => {
  if (!$('hudSet').hidden && (e.key === 'Escape' || e.code === 'KeyP')) {
    $('hudSet').hidden = true;
  }
}); // (the pause key has already resumed the flight)
applyHud();
