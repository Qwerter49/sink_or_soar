/* HUD: speed/alt/vario/wind boxes, gate pip, combo meter, flash messages, hints.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js, input/devices.js, app/run-state.js, modes/xc.js, util/util.js, sim/flight-state.js, ui/settings.js, sim/wind.js,
     modes/freestyle.js, sim/landing.js, sim/scoring.js, input/input-state.js, sim/free-score.js, modes/rivals.js, render/glider-model.js.
   Used by: 17 other files (most of the game).
*/
'use strict';
/* ---------- HUD ---------- */
const hud = $('hud'),
  flash = $('flash');
let flashTO = 0;
// Pop-ups that only chatter ("remove as many pop ups as you can"): status lines with nothing to act on are dropped here, so no
// caller needs changing. Kept: points, gates, turnpoints, goal, misses, warnings, crash damage, landing grade and errors.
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
const rivalNews = ev =>
  ev.type === 'injured'
    ? `${ev.name} CRASHED · INJURED`
    : ev.type === 'whack'
      ? `${ev.name} WHACKED`
      : ev.type === 'out'
        ? `${ev.name} LANDED OUT`
        : `${ev.name} MADE GOAL`; // (the other pilots' news, src/modes/rivals.js)
function showWhack(text) {
  const w = $('whack');
  if (!w) return;
  w.textContent = text || 'WHACK!';
  w.classList.remove('show');
  void w.offsetWidth;
  w.classList.add('show');
}
function clearWhack() {
  const w = $('whack');
  if (w) w.classList.remove('show');
} // (once it has played, or a new run starts: otherwise showing the HUD again replays it)
if ($('whack')) $('whack').addEventListener('animationend', clearWhack);
function vibrate(p) {
  try {
    if (navigator.vibrate) navigator.vibrate(p);
  } catch (e) {
    /* unsupported */
  }
  if (typeof padPulse === 'function') padPulse(p);
} // (and the controller's rumble: src/input/devices.js)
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
  updateGlideBox(dt);
  if (xcMode()) {
    xcHud();
    return;
  }
  const list = gates();
  el.gate.textContent = freestyle()
    ? 'FREESTYLE'
    : !racing()
      ? 'FREE FLIGHT'
      : nextGate >= list.length
        ? 'FINISH'
        : `GATE ${nextGate + 1}/${list.length}`;
  el.stall.hidden = !(S.stalled && state === 'flying' && !quietWarn()); // (only the full stall: no NEAR STALL warning)
  if (!el.stall.hidden) {
    el.stall.textContent = 'STALL';
    el.stall.style.background = '';
    el.stall.style.animationPlayState = '';
  }
  const flying = state === 'flying',
    c = flying ? clamp(1 - S.prox / ZONE, 0, 1) * clearOfLaunch() : 0;
  if (ffOn()) {
    el.score.textContent = fmtN(ffTotal());
    el.comboLab.textContent = `AIR ${fmt(FF.air).replace(/\.\d+$/, '')} · +${Math.round(lenF(FF.gain))} ${lenU()} · ${dist1(FF.dist)} · OUT ${dist1(FF.far)}`;
    el.comboPts.textContent = FF.tris.length ? `△ ${FF.tris.length}` : '';
    el.comboFill.style.width = '0%';
    el.combo.classList.remove('hot');
  } else if (freestyle()) {
    [el.comboLab.textContent, el.comboPts.textContent] = fsHud();
  } // (src/modes/freestyle.js)
  else if (score.combo > 0) {
    el.comboLab.textContent = `PROXIMITY ×${score.mult.toFixed(1)}`;
    el.comboPts.textContent = `+${fmtN(score.combo)}`;
  } else {
    el.comboLab.textContent = 'FLY LOW FOR POINTS';
    el.comboPts.textContent = '';
  }
  if (!ffOn()) {
    el.comboFill.style.width = `${c * 100}%`;
    el.combo.classList.toggle('hot', flying && S.prox < HOT && clearOfLaunch() >= 1);
  }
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

/* Glide box ("a hud icon showing both current l/d and l/d to next task"). L/D now = ground covered / height lost,
     both measured over the last 15 s like a flight computer (an instant value jumps around with every bump). Needed L/D = distance to the edge of
     the next turnpoint's cylinder / height above the ground there; on other flights the target is the landing field. Green when your
     current glide makes it, amber when it is close (within 15%), red when it doesn't. */
const LD = { buf: [], d: 0, px: 0, pz: 0 },
  elLD = { now: $('ldNow'), req: $('ldReq'), to: $('ldTo') };
const ldTxt = x => (x >= 99 ? '99+' : x.toFixed(x < 10 ? 1 : 0));
function glideTarget() {
  if (xcMode() && SW.xc.task) {
    const tp = SW.xc.target();
    return tp ? { x: tp.x, z: tp.z, r: tp.r, name: tp.isGoal ? 'GOAL' : tp.name } : null;
  }
  const lz = E.world && E.world.lz;
  return lz ? { x: lz.x, z: lz.z, r: 0, name: 'LZ' } : null;
}
function updateGlideBox(dt) {
  const air = state === 'flying' || state === 'finished';
  let now = Infinity;
  if (!air) {
    LD.buf.length = 0;
    LD.d = 0;
  } else {
    // ground distance flown (wind drift included) and height over the last 15 s of flight
    if (LD.buf.length) LD.d += Math.hypot(S.pos.x - LD.px, S.pos.z - LD.pz);
    LD.px = S.pos.x;
    LD.pz = S.pos.z;
    LD.buf.push({ t: elapsed, d: LD.d, y: S.pos.y });
    while (LD.buf.length > 2 && elapsed - LD.buf[1].t > 15) LD.buf.shift();
    const a = LD.buf[0],
      loss = a.y - S.pos.y,
      run = LD.d - a.d;
    if (elapsed - a.t > 2) now = loss > 0.3 ? run / loss : Infinity;
    else now = NaN;
  }
  elLD.now.textContent = !air || Number.isNaN(now) ? '--' : isFinite(now) ? ldTxt(now) : '↑';
  const t = glideTarget();
  let req = null;
  if (t) {
    const d = Math.max(0, Math.hypot(S.pos.x - t.x, S.pos.z - t.z) - t.r),
      h = S.pos.y - E.groundAt(t.x, t.z);
    req = d < 1 ? 0 : h > 1 ? d / h : Infinity;
  }
  elLD.to.textContent = t ? `TO ${t.name}` : 'TO TP';
  elLD.req.textContent = req === null ? '--' : req === 0 ? 'IN' : isFinite(req) ? ldTxt(req) : '∞';
  elLD.req.className = req === null || !air || Number.isNaN(now) ? '' : req <= now ? 'ok' : req <= now * 1.15 ? 'near' : 'bad';
}

function xcHud() {
  const tp = SW.xc.target(),
    c = S.climb;
  const solo = ffOn(); // Lookout: points, no rivals
  el.score.textContent = solo ? fmtN(ffTotal()) : dist1(SW.xc.distance(S.pos));
  if (!SW.xc.started) {
    const left = Math.max(0, SW.xc.START_T - elapsed),
      m = Math.floor(left / 60),
      sec = Math.ceil(left - m * 60);
    el.gate.textContent = `START IN ${sec === 60 ? m + 1 : m}:${String(sec % 60).padStart(2, '0')} · CLIMB!`;
    el.time.textContent = solo
      ? SW.xc.task.solo
        ? 'PRE-START · GET HIGH'
        : `PRE-START · ${SW.rivals.count()} PILOTS · GET HIGH`
      : `PRE-START · ${SW.rivals.count()} PILOTS`;
    lastPlace = 0;
    return solo ? soloXcHud() : finishXcHud(c);
  }
  if (solo) {
    el.time.textContent = `TIME ${fmt(SW.xc.raceTime(elapsed))} · ${(SW.xc.distance(S.pos) / 1000).toFixed(1)} KM`;
    if (!SW.xc.task.solo) {
      // Lookout with the other pilots: your place too
      const place = xcPlace();
      el.time.textContent += ` · ${ordinal(place)}/${SW.rivals.count()}`;
      if (state === 'flying') {
        SW.rivals.events.shift();
        lastPlace = place;
      } // (other pilots' news and place changes no longer pop up, 2026-12-21: your place is in the time line)
    }
    el.gate.textContent = SW.xc.reachedGoal
      ? 'GOAL ✓  LAND IT'
      : tp
        ? `${tp.isGoal ? 'GOAL' : `TP ${SW.xc.next + 1}/${SW.xc.points.length - 1}`} · ${tp.name}`
        : 'CROSS-COUNTRY';
    return soloXcHud();
  }
  const place = xcPlace();
  el.time.textContent = `TIME ${fmt(SW.xc.raceTime(elapsed))} · ${ordinal(place)} OF ${SW.rivals.count()}`;
  if (state === 'flying') {
    SW.rivals.events.shift();
    lastPlace = place; // (no pop-ups for other pilots' news or place changes, 2026-12-21)
  }
  el.gate.textContent = SW.xc.reachedGoal
    ? 'GOAL ✓  LAND IT'
    : tp
      ? `${tp.isGoal ? 'GOAL' : `TP ${SW.xc.next + 1}/${SW.xc.points.length - 1}`} · ${tp.name}`
      : 'CROSS-COUNTRY';
  finishXcHud(c);
}
// Lookout cross-country: the bottom bar shows the free-flight summary like free flight; the Lookout vario on the left is the only vario.
function soloXcHud() {
  el.comboLab.textContent = `AIR ${fmt(FF.air).replace(/\.\d+$/, '')} · +${Math.round(lenF(FF.gain))} ${lenU()} · ${dist1(FF.dist)} · TP ${FF.tps}${FF.goal ? ' · GOAL' : ''}`;
  el.comboPts.textContent = '';
  el.comboFill.style.width = '0%';
  el.combo.classList.remove('hot', 'lift');
  el.stall.hidden = !(S.stalled && state === 'flying' && !quietWarn());
  el.danger.style.opacity = state === 'flying' ? clamp((6 - S.prox) / 6, 0, 1) * 0.9 * clearOfLaunch() : 0; // (never on the ramp or just off it)
  updatePip();
}
function finishXcHud(c) {
  el.comboLab.textContent = c > 0.2 ? 'CLIMBING' : c < -2.5 ? 'SINKING' : 'VARIO';
  el.comboPts.textContent = `${c >= 0 ? '+' : '−'}${vzS(Math.abs(c))}`;
  el.comboFill.style.width = `${clamp(c / 5, 0, 1) * 100}%`;
  el.combo.classList.remove('hot');
  el.combo.classList.toggle('lift', c > 0.2);
  el.stall.hidden = !(S.stalled && state === 'flying' && !quietWarn());
  el.danger.style.opacity = state === 'flying' ? clamp((6 - S.prox) / 6, 0, 1) * 0.9 * clearOfLaunch() : 0; // (never on the ramp or just off it)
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
  ['flash', 'Pop-up messages', true]
]; // (the Tips toggle went with the start-of-flight tips, 2026-12-21)
const hudShown = (id, def) => {
  const v = store.get('hud.' + id);
  return v === null ? def : v === '1';
};
function applyHud() {
  for (const [id, , def] of HUD_OPTS) {
    const e = $(id);
    if (e) e.classList.toggle('hudOff', !hudShown(id, def));
  }
}
function drawHudOpts() {
  const box = $('hudOpts');
  box.innerHTML = '';
  for (const [id, label, def] of HUD_OPTS) {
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
$('btnHud').addEventListener('click', () => {
  drawHudOpts();
  $('pauseMenu').hidden = true;
  $('hudSet').hidden = false;
});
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
