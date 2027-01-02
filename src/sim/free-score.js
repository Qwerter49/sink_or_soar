/* Free-flight scoring for Lookout. Proximity does not count here. Points, most to least:
     airtime (10 per second in the air), height gained above launch (3 per m, best reached), distance flown (0.3 per m of track),
     furthest from launch (0.5 per m, straight line), the biggest closed triangle (1,000 + 1 per m of perimeter),
     spot landing (up to 1,000 at the bullseye, fading out ~45 m away), a good landing (perfect 600, firm 300, ran it out 200),
     loops 100, barrel rolls 60, wingovers by peak bank (40 at 90 degrees) and the monkey bar by the second (src/sim/monkey-bar.js). A crash keeps the flight points but scores nothing for the landing.
   Lookout cross-country  scores turnpoints (2,500 each) and goal (5,000).
   Rules that keep the points fair:
   - Cross-country scores the task, not the wandering: task distance made good (0.3 per m, the same distance the standings use), a speed
     bonus in goal (1,500 at the task's reference time, up to 3,000), 1,000 per pilot beaten, and a smaller landing (spot up to 300,
     perfect 300), so landing points (max 600) can never lift you over a pilot who placed ahead. No points for height gained, distance
     flown, furthest out or triangles. A crash that injures you (youInjured, as the other pilots) scores nothing.
   - Free flight: only your biggest closed triangle scores (1,000 + 1 per m).
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/run-state.js, sim/flight-state.js, ui/settings.js, app/shared.js, audio/audio.js, util/util.js,
     modes/xc.js, render/glider-model.js, modes/rivals.js, sim/scoring.js.
   Used by: modes/rivals.js, app/run-state.js, sim/flight.js, sim/tricks.js, sim/scoring.js, ui/hud.js, ui/menus.js, dev/dev-tools.js.
*/
'use strict';
const ffOn = () =>
  (mode === 'free' || xcMode()) &&
  (['lookout', 'hensons', 'hills', 'paradise'].includes(worldKey) ||
    (SW.career.on() && [SW.careerAlps, SW.careerRio, SW.careerMoab, SW.careerValle, SW.careerDolomites].some(t => t.isSite(worldKey)))); // (they all score alike)
const FF = {}; // this flight's tallies (ffReset lists them)
const FF_PTS = {
  crash: { whack: -750, lawndart: -1500 },
  tp: 2500,
  goal: 5000,
  place: 1000,
  air: 10,
  gain: 3,
  dist: 0.3,
  far: 0.5,
  triBase: 1000,
  triPer: 1,
  task: 0.3,
  speed: 1500,
  speedMax: 3000,
  xcSpot: 0.3,
  xcLand: 0.5,
  loop: 100,
  roll: 60,
  wingover: 40,
  land: { perfect: 600, firm: 300, runout: 200 }
};
function ffReset() {
  SW.careerTasks.reset(); // (src/modes/career-tasks.js)
  if (SW.discovery) SW.discovery.reset(); // (src/modes/discovery.js, which loads after this file)
  const { x, y, z } = S.pos;
  Object.assign(FF, { air: 0, gain: 0, dist: 0, far: 0, tris: [], loops: 0, rolls: 0, wos: 0, woPoints: 0, monkey: 0 });
  FF.noTarget = !!SW.career && SW.career.noTarget(); // (the first flights of a career: no target on the field, no points for it)
  Object.assign(FF, { spot: 0, spotD: null, landPts: 0, landKind: null }); // the landing: points and metres from the bullseye
  Object.assign(FF, { tps: 0, goal: false, track: [], triFrom: 0 }); // turnpoints made, in goal; the track and where this triangle began
  Object.assign(FF, { x0: x, y0: y, z0: z, lx: x, lz: z }); // where the flight began, and the last point the distance was counted to
}
ffReset();
// The point of track T, from index `from` on, that scores highest by dist(point), and that distance.
function furthest(T, from, dist) {
  let best = T[from],
    far = 0;
  for (let i = from; i < T.length; i++) {
    const d = dist(T[i]);
    if (d > far) {
      far = d;
      best = T[i];
    }
  }
  return [best, far];
}
/* Triangles: the track is kept as points every 60 m. When it comes back within 250 m of where the current attempt started, the attempt
     is checked: the best triangle on it (start, the point furthest from start, the point furthest off that line) must have a perimeter of
     at least 1.5 km and no leg under 20% of it. Each closed triangle starts a new attempt. */
function triCheck(T, from) {
  // the perimeter of the triangle just closed on track T (from index `from`), or 0 (also used for the other pilots, src/modes/rivals.js)
  const n = T.length,
    a = T[from],
    last = T[n - 1];
  if (n - from < 12 || Math.hypot(last.x - a.x, last.z - a.z) > 250) return 0;
  const [b, bd] = furthest(T, from, p => Math.hypot(p.x - a.x, p.z - a.z));
  if (bd < 400) return 0;
  const ux = (b.x - a.x) / bd,
    uz = (b.z - a.z) / bd,
    [c] = furthest(T, from, p => Math.abs((p.x - a.x) * uz - (p.z - a.z) * ux));
  const l1 = Math.hypot(b.x - a.x, b.z - a.z),
    l2 = Math.hypot(c.x - b.x, c.z - b.z),
    l3 = Math.hypot(a.x - c.x, a.z - c.z),
    P = l1 + l2 + l3;
  return P < 1500 || Math.min(l1, l2, l3) < 0.2 * P ? 0 : P;
}
function ffTriangle() {
  const P = triCheck(FF.track, FF.triFrom);
  if (!P) return;
  const before = ffTriPts();
  FF.tris.push(P);
  FF.triFrom = FF.track.length - 1;
  const add = Math.round(ffTriPts() - before); // (only the biggest triangle scores)
  if (xcMode() || SW.wingman.on()) showFlash(`TRIANGLE ${dist1(P)}`, 'trick');
  else showFlash(`TRIANGLE ${dist1(P)}  ${add > 0 ? '+' + fmtN(add) : 'NOT YOUR BIGGEST'}`, 'trick');
  beep(880, 0.1, 0.15);
  setTimeout(() => beep(1320, 0.18, 0.15), 110);
}
function ffUpdate(dt) {
  // while flying
  FF.air += dt;
  FF.gain = Math.max(FF.gain, S.pos.y - FF.y0);
  const step = Math.hypot(S.pos.x - FF.lx, S.pos.z - FF.lz);
  if (step >= 5) {
    FF.dist += step;
    FF.lx = S.pos.x;
    FF.lz = S.pos.z;
  }
  FF.far = Math.max(FF.far, Math.hypot(S.pos.x - FF.x0, S.pos.z - FF.z0));
  const T = FF.track,
    p = T[T.length - 1];
  if (!p || Math.hypot(S.pos.x - p.x, S.pos.z - p.z) >= 60) {
    T.push({ x: S.pos.x, z: S.pos.z });
    ffTriangle();
  }
}
const ffTriPts = () => (FF.tris.length ? FF_PTS.triBase + FF_PTS.triPer * Math.max(...FF.tris) : 0); // free flight: the biggest triangle only
/* Cross-country speed points in goal: 1,500 at the task's reference time, more the faster (ref/time), capped at 3,000. Same for the
     other pilots (R.pointsOf, src/modes/rivals.js). */
const xcSpeedPts = (goalTime, ref) =>
  goalTime > 0 ? Math.min(FF_PTS.speedMax, (FF_PTS.speed * (ref || 1500)) / Math.max(60, goalTime)) : 0;
// Landing points in cross-country: scaled down so they never outweigh a place (src/modes/rivals.js uses the same).
const xcLandPts = (spot, landPts) => spot * FF_PTS.xcSpot + (landPts > 0 ? landPts * FF_PTS.xcLand : landPts);
function ffTrick(kind, chain, bankMax = 90 * DEG) {
  const pts = kind === 'wingover' ? wingoverPoints(FF_PTS.wingover, bankMax) : FF_PTS[kind] || FF_PTS.roll;
  if (kind === 'loop') FF.loops++;
  else if (kind === 'wingover') {
    FF.wos++;
    FF.woPoints += pts;
  } else FF.rolls++;
  SW.careerTasks.trick(kind, chain);
  const nm = kind === 'loop' ? 'LOOP' : kind === 'wingover' ? (chain > 1 ? `WINGOVER x${chain}` : 'WINGOVER') : 'BARREL ROLL';
  showFlash(xcMode() || SW.wingman.on() ? nm : `${nm}  +${pts}`, 'trick');
  hlMark(kind === 'wingover' ? 'wo' : kind, nm, 1000, { chain: chain || 1 }); // (the highlight reel; off in cross-country)
  beep(990, 0.1, 0.15); // (no trick points in cross-country)
}
/* A crash at the end of the flight: whacks cost points and a lawn dart (ballooned flare stall) costs the most. */
function ffCrash(cause) {
  const p = FF_PTS.crash[cause];
  if (p) {
    FF.landPts = p;
    FF.landKind = cause === 'lawndart' ? 'lawn dart' : cause;
  }
}
function ffLand(kind) {
  // at touchdown, before the run-out moves the pilot
  const W = E.world,
    lz = (W && (W.lzAt ? W.lzAt(S.pos.x, S.pos.z) : W.lz)) || SW.worlds.lookout.lz,
    d = Math.hypot(S.pos.x - lz.x, S.pos.z - lz.z);
  FF.spotD = d;
  FF.spot = FF.noTarget ? 0 : Math.round(1000 * Math.pow(Math.max(0, 1 - d / 45), 1.3));
  FF.landKind = kind;
  FF.landPts = FF_PTS.land[kind] || 0;
}
/* Cross-country turnpoint / goal (from updateXC in src/sim/scoring.js): returns the points for the flash. */
function ffTurnpoint(goal) {
  if (goal) {
    FF.goal = true;
    return FF_PTS.goal;
  }
  FF.tps++;
  return FF_PTS.tp;
}
function ffParts() {
  if (xcMode()) {
    // cross-country: the task (see the header)
    const X = SW.xc,
      xc = [
        ['Turnpoints', FF.tps * FF_PTS.tp, `${FF.tps}/${Math.max(0, X.points.length - 1)}`],
        ['Goal', FF.goal ? FF_PTS.goal : 0, FF.goal ? 'made it' : '-'],
        ['Task distance', X.distance(S.pos) * FF_PTS.task, `${distF(X.distance(S.pos)).toFixed(1)} of ${dist1(X.total)}`]
      ];
    if (FF.goal) xc.push(['Speed', xcSpeedPts(X.goalTime, X.task && X.task.ref), fmt(X.goalTime)]);
    if (X.task && !X.solo() && X.started) {
      // racing the other pilots (1,000 for every pilot you finish ahead of, goal or not)
      const place = xcPlace(),
        n = SW.rivals.count();
      xc.push(['Placing', (n - place) * FF_PTS.place, `${ordinal(place)} of ${n}`]);
    }
    xc.push(
      ['Spot landing', FF.spot * FF_PTS.xcSpot, FF.spotD == null ? '-' : `${Math.round(lenF(FF.spotD))} ${lenU()} out`],
      ['Landing', FF.landPts > 0 ? FF.landPts * FF_PTS.xcLand : FF.landPts, FF.landKind || '-']
    );
    return xc.map(([a, p, v]) => [a, Math.round(p), v]);
  }
  return [
    ['Airtime', FF.air * FF_PTS.air, fmt(FF.air)],
    ['Height gained', FF.gain * FF_PTS.gain, `${fmtN(Math.round(lenF(FF.gain)))} ${lenU()}`],
    ['Distance flown', FF.dist * FF_PTS.dist, dist1(FF.dist)],
    ['Furthest out', FF.far * FF_PTS.far, dist1(FF.far)],
    [
      'Best triangle',
      ffTriPts(),
      FF.tris.length ? `${dist1(Math.max(...FF.tris))}${FF.tris.length > 1 ? ` (${FF.tris.length} closed)` : ''}` : '-'
    ],
    ...(FF.noTarget ? [] : [['Spot landing', FF.spot, FF.spotD == null ? '-' : `${Math.round(lenF(FF.spotD))} ${lenU()} out`]]),
    ['Landing', FF.landPts, FF.landKind || '-'],
    SW.career.loops() // (in career mode nobody speaks of loops before you own a Litespeed)
      ? [
          'Loops / rolls / wingovers',
          FF.loops * FF_PTS.loop + FF.rolls * FF_PTS.roll + FF.woPoints,
          `${FF.loops} / ${FF.rolls} / ${FF.wos}`
        ]
      : ['Wingovers', FF.woPoints, `${FF.wos}`],
    ...(FF.monkey ? [['Monkey bar', FF.monkey, `${SW.monkey.sum().longest.toFixed(1)} s`]] : [])
  ].map(([a, p, v]) => [a, Math.round(p), v]);
}
const ffTotal = () =>
  S.injured || (xcMode() && youInjured())
    ? 0
    : Math.max(
        0,
        ffParts().reduce((s, q) => s + q[1], 0)
      ); // injured: no points at all
