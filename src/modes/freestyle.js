/* Freestyle mode: points for tricks (wingovers, loops, barrel rolls on high end gliders) and for swooping close to things, with extra for
   swooping the launch.
   Points come from two things, and they share one combo (score.combo x score.mult, banked when you leave it alone for a moment):
   - Tricks: wingovers (linked ones build a chain), loops and barrel rolls (the RX: GL.canLoop, GL.canRoll). Each one goes into the combo and raises the multiplier (award() in src/sim/tricks.js).
   - The monkey bar (src/sim/monkey-bar.js): it pays by the second and keeps the combo open while it is held.
   - Swoops: a pass close to something (the ground or a ridge, trees, buildings, cables), measured by the proximity probes
     (src/sim/collision.js, S.prox / S.proxKind). The closer and faster, the more it scores while you are in it, and what you swoop counts:
     trees and buildings more than open ground, cables the most. When the pass ends it gets its bonuses and a flash:
       LAUNCH SWOOP: back at the launch (not the take-off itself) x2 and +300
       DIVE SWOOP: started out of a dive (push-out / stall recovery dive) x1.5
       STALL DIVE SWOOP: started out of the light stall swoop dive (S.lightStall / S.swoopDive, src/sim/flight.js) x1.75
       a close one: under 4 m +25%, under 2 m +50%
     Upright on final (landing) is not a swoop.
   A crash loses the combo that is not banked yet. Your best freestyle flight is kept per world (best.<world>.trick).
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/run-state.js, app/shared.js, sim/flight-state.js, input/input-state.js, sim/scoring.js, ui/settings.js, audio/audio.js.
   Used by: app/run-state.js, sim/tricks.js, sim/scoring.js, ui/hud.js, ui/menus.js, modes/highlights.js.
*/
'use strict';
const freestyle = () => mode === 'trick';
const FS_ZONE = 30,
  FS_HOT = 12; // a swoop: closer than 30 m to something; under 12 m the multiplier builds (the same as the proximity combo)
const FS_PASS = 6; // seconds of full-rate swoop per pass
const FS_KIND = { ground: 1, tree: 1.4, cable: 2.5 }; // anything else the probes hit is a building or a structure: 1.8
const FS_KIND_NAME = k => (k === 'ground' ? 'TERRAIN' : k === 'tree' ? 'TREES' : k === 'cable' ? 'CABLE' : 'BUILDING');
// A new flight. on: in a swoop now; then this pass: pts so far, min closest (m), vMax, t seconds in it, out seconds since it was last close,
// kinds seconds near each kind of thing, launch / dive / sdive which bonuses it earned. diveAgo, sdAgo: s since the last dive / stall dive.
// swoops, launchSwoops, diveSwoops, best, bestName: the flight's totals.
const fsFresh = () => ({
  on: false,
  pts: 0,
  min: 99,
  vMax: 0,
  t: 0,
  out: 0,
  kinds: {},
  launch: false,
  dive: false,
  diveAgo: 99,
  sdive: false,
  sdAgo: 99,
  swoops: 0,
  launchSwoops: 0,
  diveSwoops: 0,
  best: 0,
  bestName: ''
});
const FS = fsFresh();
const fsReset = () => Object.assign(FS, fsFresh());
// Near the launch: within 150 m of the start and not far above it (the take-off run itself is kept out by clearOfLaunch and airT).
function fsAtLaunch() {
  const st = E.world && E.world.start;
  if (!st) return false;
  return S.airT > 12 && Math.hypot(S.pos.x - st.x, S.pos.z - st.z) < 150 && S.pos.y < S.launchG + 45;
}
function fsUpdate(dt) {
  // while flying (from updateScore)
  // a dive to swoop out of: the push-out / stall recovery dive (S.pdT), the light stall (S.lightSt), a stall recovering
  FS.diveAgo = S.pdT > 0 || S.lightSt > 0 || S.stalled ? 0 : FS.diveAgo + dt;
  FS.sdAgo = S.lightStall || S.swoopDive ? 0 : FS.sdAgo + dt; // the light stall swoop dive
  const prox = S.prox,
    live = clearOfLaunch() >= 1 && !S.upright && !S.stalled;
  if (live && prox < FS_ZONE) {
    if (!FS.on)
      Object.assign(FS, { on: true, pts: 0, min: 99, vMax: 0, t: 0, kinds: {}, launch: false, dive: FS.diveAgo < 4, sdive: FS.sdAgo < 4 });
    const c = 1 - Math.max(0, prox) / FS_ZONE,
      k = FS_KIND[S.proxKind] || 1.8;
    /* A swoop is a pass, not ridge soaring: after FS_PASS seconds in one pass its rate halves every 3 s, and the multiplier only builds in
         the first FS_PASS seconds. */
    const fade = FS.t < FS_PASS ? 1 : Math.pow(0.5, (FS.t - FS_PASS) / 3);
    const p = 140 * c * c * (S.v / 22) * k * score.mult * fade * dt;
    FS.pts += p;
    score.combo += p;
    FS.t += dt;
    FS.out = 0;
    score.outT = 0;
    FS.min = Math.min(FS.min, Math.max(0, prox));
    FS.vMax = Math.max(FS.vMax, S.v);
    FS.kinds[S.proxKind] = (FS.kinds[S.proxKind] || 0) + c * dt;
    if (fsAtLaunch()) FS.launch = true;
    if (prox < FS_HOT && FS.t < FS_PASS) score.mult = Math.min(10, score.mult + dt * 0.4);
    return;
  }
  if (FS.on && (FS.out += dt) > 0.5) fsEndSwoop();
  if (score.combo > 0) {
    score.outT += dt;
    if (score.outT > 1.6 && !FS.on) bankCombo();
  }
}
// The pass is over: bonuses, a flash, and it counts toward the flight's swoops. (The combo banks a little later, with any tricks after it.)
function fsEndSwoop() {
  FS.on = false;
  if (FS.t < 0.4 || FS.pts < 5) return; // a brush past something, not a swoop
  let mul = 1,
    add = 0;
  const tags = [];
  if (FS.launch) {
    mul *= 2;
    add += 300;
    tags.push('LAUNCH');
    FS.launchSwoops++;
  }
  if (FS.sdive) {
    mul *= 1.75;
    tags.push('STALL DIVE');
    FS.diveSwoops++;
  } else if (FS.dive) {
    mul *= 1.5;
    tags.push('DIVE');
    FS.diveSwoops++;
  }
  if (FS.min < 2) mul *= 1.5;
  else if (FS.min < 4) mul *= 1.25;
  const main = Object.entries(FS.kinds).sort((a, b) => b[1] - a[1])[0],
    what = main ? FS_KIND_NAME(main[0]) : 'TERRAIN';
  const bonus = Math.round(FS.pts * (mul - 1) + add * score.mult),
    total = Math.round(FS.pts) + bonus;
  score.combo += bonus;
  score.outT = 0;
  FS.swoops++;
  const swoop = `${[...tags, 'SWOOP'].join(' ')} · ${what}`,
    name = `${swoop} · ${Math.round(lenF(FS.min))} ${lenU()}`;
  if (total > FS.best) {
    FS.best = total;
    FS.bestName = name;
  }
  hlMark('swoop', swoop, total, { dur: FS.t, min: FS.min, launch: FS.launch }); // (the highlight reel, src/modes/highlights.js)
  showFlash(`${name}  +${fmtN(total)}`, 'trick');
  beep(FS.launch ? 1175 : 880, 0.1, 0.14);
  if (FS.launch || FS.dive || FS.sdive) setTimeout(() => beep(1568, 0.16, 0.14), 100);
  vibrate(30);
}
// HUD combo meter text in freestyle (src/ui/hud.js)
function fsHud() {
  if (SW.monkey.on() && SW.monkey.time() > 0) return [`MONKEY BAR ×${score.mult.toFixed(1)}`, `+${fmtN(score.combo)}`];
  if (score.combo > 0) return [`${FS.on ? 'SWOOP' : 'COMBO'} ×${score.mult.toFixed(1)}`, `+${fmtN(score.combo)}`];
  return ['SWOOP CLOSE · TRICKS FOR POINTS', ''];
}
// The result screen's breakdown
function fsSummary() {
  const wos = score.wos || 0,
    L = [
      `Swoops ${FS.swoops}${FS.launchSwoops ? ` (launch ${FS.launchSwoops})` : ''}${FS.diveSwoops ? ` (out of a dive ${FS.diveSwoops})` : ''}`
    ];
  if (FS.best) L.push(`Best swoop: ${FS.bestName.replace(/ · \d+ \w+$/, '')} +${fmtN(FS.best)}`);
  L.push(`Wingovers ${wos} · loops ${score.loops} · barrel rolls ${score.rolls}`);
  const bars = SW.monkey.sum(); // (src/sim/monkey-bar.js)
  if (bars.count) L.push(`Monkey bar ${bars.count} · longest ${bars.longest.toFixed(1)} s`);
  return L.join('\n');
}
