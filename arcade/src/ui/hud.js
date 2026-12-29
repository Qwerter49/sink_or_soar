/* HUD: speed/alt/vario/wind boxes, gate pip, combo meter, flash messages, hints.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js, app/run-state.js, sim/flight-state.js, world/thermals.js, util/util.js, modes/xc.js, ui/settings.js, sim/wind.js,
     sim/scoring.js, input/input-state.js, modes/rivals.js, render/glider-model.js.
   Used by: render/glider-model.js, sim/flight.js, sim/tricks.js, sim/scoring.js, render/camera.js, ui/menus.js, ui/scoreboard-ui.js,
     app/main-loop.js.
*/
'use strict';
/* ---------- HUD ---------- */
const hud = $('hud'),
  flash = $('flash');
let flashTO = 0;
function showFlash(text, kind) {
  flash.textContent = text;
  flash.classList.toggle('bad', kind === 'bad');
  flash.classList.toggle('trick', kind === 'trick');
  flash.classList.add('show');
  clearTimeout(flashTO);
  flashTO = setTimeout(() => flash.classList.remove('show'), 1300);
}
function vibrate(p) {
  try {
    if (navigator.vibrate) navigator.vibrate(p);
  } catch (e) {
    /* unsupported */
  }
}
const pip = $('pip'),
  pipD = $('pipD'),
  pipA = $('pipA'),
  pv = new V3();
const pipT = new V3();
function placeMarker(box, arrow, target) {
  pv.copy(target).project(camera);
  let x = pv.x,
    y = pv.y;
  const behind = pv.z > 1;
  if (behind) {
    x = -x;
    y = -y;
  }
  const on = !behind && Math.abs(x) < 0.9 && Math.abs(y) < 0.85;
  if (!on) {
    const m = Math.max(Math.abs(x) / 0.9, Math.abs(y) / 0.8);
    if (m < 1e-3) {
      x = 0;
      y = -0.8;
    } else {
      x /= m;
      y /= m;
    }
    arrow.style.transform = `rotate(${Math.atan2(-y, x)}rad)`;
  }
  box.classList.toggle('edge', !on);
  box.style.transform = `translate(${(x * 0.5 + 0.5) * innerWidth}px,${(-y * 0.5 + 0.5) * innerHeight}px)`;
}
const tpip = $('tpip'),
  tpipA = $('tpipA'),
  tpipD = $('tpipD'),
  tpT = new V3();
let thermalT = 0,
  thermalNear = null;
function updateThermalPip(dt) {
  thermalT -= dt;
  if (thermalT <= 0) {
    thermalT = 0.3;
    thermalNear = state === 'flying' && !racing() && S.climb < 0.8 ? SW.nearestThermal(S.pos, 3500) : null;
  }
  if (!thermalNear) {
    tpip.hidden = true;
    return;
  }
  tpip.hidden = false;
  placeMarker(tpip, tpipA, tpT.set(thermalNear.t.x, Math.min(S.pos.y, thermalNear.t.top), thermalNear.t.z));
  tpipD.textContent = `LIFT ${(Math.hypot(thermalNear.t.x - S.pos.x, thermalNear.t.z - S.pos.z) / 1000).toFixed(1)} km`;
}
function updatePip() {
  let target = null,
    tp = null;
  const list = gates();
  if (state === 'flying' && racing() && nextGate < list.length) target = list[nextGate].pos;
  else if (state === 'flying' && xcMode() && (tp = SW.xc.target())) target = pipT.set(tp.x, S.pos.y, tp.z);
  if (!target) {
    pip.hidden = true;
    return;
  }
  pip.hidden = false;
  placeMarker(pip, pipA, target);
  pipD.textContent = tp
    ? `${(Math.max(0, Math.hypot(tp.x - S.pos.x, tp.z - S.pos.z) - tp.r) / 1000).toFixed(1)} km`
    : `${Math.round(lenF(target.distanceTo(S.pos)))} ${lenU()}`;
}
const el = {
  score: $('score'),
  time: $('timeL'),
  spd: $('spd'),
  agl: $('agl'),
  alt: $('alt'),
  gate: $('gateC'),
  stall: $('stall'),
  hint: $('hint'),
  combo: $('combo'),
  comboLab: $('comboLab'),
  comboPts: $('comboPts'),
  comboFill: $('comboFill'),
  danger: $('danger')
};
const elV = { val: $('vVal'), fill: $('vFill'), lift: $('vLift') };
const elW = { arrow: $('wArrow'), lab: $('wLab'), val: $('wVal'), gs: $('gsVal') };
let pulse = 0;
function updateHUD(dt) {
  el.score.textContent = fmtN(score.banked);
  el.time.textContent = `TIME ${fmt(elapsed + penalty)}${penalty ? ` · +${penalty} s` : ''}`;
  el.spd.textContent = spdF(S.v);
  el.agl.textContent = Math.max(0, Math.round(lenF(S.agl)));
  el.alt.textContent = fmtN(lenF(S.pos.y));
  {
    // vario gauge: bar = vertical speed (+-5 m/s full scale), yellow notch = the air itself rising
    const vz = S.vario,
      pv = clamp(vz / 5, -1, 1) * 50,
      sg = vz < 0 ? '-' : '+';
    elV.val.textContent = sg + (imperial ? Math.round(Math.abs(vz) * 19.685) * 10 : Math.abs(vz).toFixed(1));
    elV.fill.style.top = (pv >= 0 ? 50 - pv : 50) + '%';
    elV.fill.style.height = Math.abs(pv) + '%';
    elV.fill.className = vz >= 0 ? 'up' : 'dn';
    elV.lift.hidden = S.lift < 0.05;
    elV.lift.style.top = 50 - clamp(S.lift / 5, 0, 1) * 50 + '%';
  }
  {
    // wind: arrow shows where the air is going relative to your heading (down = headwind), plus ground speed
    const fl = Math.hypot(S.vdir.x, S.vdir.z) || 1,
      ax = S.vdir.x / fl,
      az = S.vdir.z / fl;
    const along = wind.x * ax + wind.z * az,
      right = -wind.x * az + wind.z * ax,
      calm = wind.speed < 0.2;
    elW.arrow.setAttribute('transform', `rotate(${Math.round((Math.atan2(right, along) * 180) / Math.PI)})`);
    elW.arrow.style.opacity = calm ? 0.25 : 1;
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
  if (xcMode()) {
    xcHud();
    return;
  }
  const list = gates();
  el.gate.textContent = !racing() ? 'FREE FLIGHT' : nextGate >= list.length ? 'FINISH' : `GATE ${nextGate + 1}/${list.length}`;
  el.stall.hidden = !((S.stalled || S.warn > 0.15) && state === 'flying');
  if (!el.stall.hidden) {
    el.stall.textContent = S.stalled ? 'STALL' : 'NEAR STALL';
    el.stall.style.background = S.stalled ? '' : '#d98b00';
    el.stall.style.animationPlayState = S.stalled ? '' : 'paused';
  }
  const flying = state === 'flying',
    c = flying ? clamp(1 - S.prox / ZONE, 0, 1) * clearOfLaunch() : 0;
  if (score.combo > 0) {
    el.comboLab.textContent = `PROXIMITY ×${score.mult.toFixed(1)}`;
    el.comboPts.textContent = `+${fmtN(score.combo)}`;
  } else {
    el.comboLab.textContent = 'FLY LOW FOR POINTS';
    el.comboPts.textContent = '';
  }
  el.comboFill.style.width = `${c * 100}%`;
  el.combo.classList.toggle('hot', flying && S.prox < HOT && clearOfLaunch() >= 1);
  el.danger.style.opacity = flying ? clamp((6 - S.prox) / 6, 0, 1) * 0.9 * clearOfLaunch() : 0;
  pulse += dt * 5;
  if (!racing()) return;
  list.forEach((g, i) => {
    const sc = i === nextGate ? 1 + Math.sin(pulse) * 0.05 : 1;
    if (g.state === 'hit') {
      g.mat.color.setHex(0x1fa35a);
      g.mat.opacity = 0.4;
    } else if (g.state === 'miss') {
      g.mat.color.setHex(0x777777);
      g.mat.opacity = 0.3;
    } else if (i === nextGate) {
      g.mat.color.setHex(g.last ? 0xffffff : 0xffc21a);
      g.mat.opacity = 1;
    } else {
      g.mat.color.setHex(0xe2231a);
      g.mat.opacity = 0.9;
    }
    if (g.type === 'ring') g.meshes[0].scale.setScalar(sc);
    else for (const m of g.meshes) m.scale.set(3 * sc, 3.4 * sc, 1);
  });
  updatePip();
}

function xcHud() {
  const tp = SW.xc.target(),
    c = S.climb;
  el.score.textContent = `${(SW.xc.distance(S.pos) / 1000).toFixed(1)} km`;
  if (!SW.xc.started) {
    const left = Math.max(0, SW.xc.START_T - elapsed),
      m = Math.floor(left / 60),
      sec = Math.ceil(left - m * 60);
    el.gate.textContent = `START IN ${sec === 60 ? m + 1 : m}:${String(sec % 60).padStart(2, '0')} · CLIMB!`;
    el.time.textContent = `PRE-START · ${SW.rivals.count()} PILOTS`;
    lastPlace = 0;
    return finishXcHud(c);
  }
  const place = xcPlace();
  el.time.textContent = `TIME ${fmt(SW.xc.raceTime(elapsed))} · ${ordinal(place)} OF ${SW.rivals.count()}`;
  if (state === 'flying') {
    const ev = SW.rivals.events.shift();
    if (ev) showFlash(`${ev.name} MADE GOAL`, 'bad');
    else if (lastPlace && place < lastPlace) showFlash(`UP TO ${ordinal(place)}`, 'trick');
    lastPlace = place;
  }
  el.gate.textContent = SW.xc.reachedGoal
    ? 'GOAL ✓  LAND IT'
    : tp
      ? `${tp.isGoal ? 'GOAL' : `TP ${SW.xc.next + 1}/${SW.xc.points.length - 1}`} · ${tp.name}`
      : 'CROSS-COUNTRY';
  finishXcHud(c);
}
function finishXcHud(c) {
  el.comboLab.textContent = c > 0.2 ? 'CLIMBING' : c < -2.5 ? 'SINKING' : 'VARIO';
  el.comboPts.textContent = `${c >= 0 ? '+' : '−'}${Math.abs(c).toFixed(1)} m/s`;
  el.comboFill.style.width = `${clamp(c / 5, 0, 1) * 100}%`;
  el.combo.classList.remove('hot');
  el.combo.classList.toggle('lift', c > 0.2);
  el.stall.hidden = !(S.stalled && state === 'flying');
  el.danger.style.opacity = state === 'flying' ? clamp((6 - S.prox) / 6, 0, 1) * 0.9 : 0;
  updatePip();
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
    glareVis = facing > 0.6 ? clamp(E.sunVis(camera.position.x, camera.position.y, camera.position.z), 0, 1) : 0;
  }
  const op = U.smooth(0.72, 0.97, facing) * glareVis;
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
