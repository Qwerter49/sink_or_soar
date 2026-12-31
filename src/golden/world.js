/* Golden Hour: the air. While a run is flown the mode brings its own rising and sinking air in place of the site's, so that the lift is where
   the game shows it and nowhere else:
     the ridge band   rising air along the rim of the course (cfg.ridge): strongest close beside the cliff and just over it, gone 300 m out
                      and 190 m over it, and weaker in the coves and gaps the course marks as dead
     the thermals     the course's columns of fast lift (cfg.thermal), flat in the middle and fading at the edge and under their top
     the valley       gently sinking air beyond the band (cfg.sink): the valley is not a place to cruise
     a burst, a boost a few seconds of strong lift after an updraft burst, and a little with every boost
   SW.golden.liftBand(x, y, z) gives the ridge band's share there, 0 .. 1, for whatever draws it.
   Uses: golden/core.js, course.js, world/engine-world.js (SW.engine.liftAt, which this file wraps). Used by: sim/flight.js through
   SW.engine.liftAt, golden/fx/. */
'use strict';
(() => {
  const GH = SW.golden,
    cfg = GH.cfg,
    E = SW.engine,
    { smooth } = SW.util;
  const _l = {};
  // The ridge band's share, 0 .. 1, at `off` m out from the rim and `over` m over it.
  function band(off, over) {
    const R = cfg.ridge;
    return (
      smooth(R.out[0], R.out[1], off) * smooth(R.out[3], R.out[2], off) * smooth(R.up[0], R.up[1], over) * smooth(R.up[3], R.up[2], over)
    );
  }
  // The share of the ridge lift that is left at s, `over` m over the rim. A dead stretch takes it away at the rim's height and above; well
  // under the rim the face still lifts, so a glider that has sunk out of the trail there is held under it and not put on the ground.
  const alive = (C, s, over) => 1 - C.dead(s) * smooth(-95, -45, over);
  // m/s of a thermal's lift at a point.
  function thermalAt(t, x, y, z) {
    const d = Math.hypot(x - t.x, z - t.z);
    if (d >= t.r || y < t.y0) return 0;
    const T = cfg.thermal;
    return T.climb * smooth(t.r, t.r * T.core, d) * smooth(t.top, t.top - T.ease, y) * smooth(t.y0, t.y0 + 40, y);
  }
  // m/s of rising (+) or sinking air at p (a Vector3), with a run on.
  function airAt(p) {
    const C = GH.course,
      run = GH.run;
    C.locate(p.x, p.z, _l, run.at);
    let up = cfg.ridge.lift * band(_l.off, p.y - _l.y) * alive(C, _l.s, p.y - _l.y),
      thermal = 0;
    for (const t of C.thermals) if (Math.abs(t.s - _l.s) < 1200) thermal = Math.max(thermal, thermalAt(t, p.x, p.y, p.z));
    up += thermal;
    if (!thermal) up -= cfg.sink * smooth(cfg.ridge.out[3], cfg.ridge.out[3] + 250, _l.off);
    if (run.kickT > 0) up += cfg.burst.v * smooth(0, 0.35, run.kickT);
    if (run.boostT > 0) up += cfg.boost.lift;
    return up;
  }
  GH.liftBand = (x, y, z) => {
    const C = GH.course;
    if (!C) return 0;
    C.locate(x, z, _l, GH.run && GH.run.at);
    return band(_l.off, y - _l.y) * alive(C, _l.s, y - _l.y);
  };
  GH.airAt = airAt;
  const siteAir = E.liftAt;
  E.liftAt = p => (GH.arcade && GH.course ? airAt(p) : siteAir(p));
})();
