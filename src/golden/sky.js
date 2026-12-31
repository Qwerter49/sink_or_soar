/* Golden Hour: the sky. The sun in the sky is the run's clock: the hour of the day follows the daylight left (cfg.day), from late afternoon
   with all of it (hourFull) down to the sun on the horizon with none (hourSet), and on to just after sunset during the last glide (hourDusk). It uses the Full day's clock
   (sim/day.js), so the light, the shadows, the colours of the sky and the clouds all follow by themselves (render/day-light.js).
   The hour is eased, so that daylight won back (a camp gives half a minute at once) is seen as the sun climbing, not jumping.
   Uses: golden/core.js, sim/day.js (SW.day). Used by: nothing. ui/setup-area.js leaves the clock alone while the mode is open. */
'use strict';
(() => {
  const GH = SW.golden,
    cfg = GH.cfg,
    { clamp, lerp } = SW.util;
  let hour = 0; // the hour shown now
  // The hour the run's daylight stands for.
  function hourOf(run) {
    const D = cfg.day;
    if (run.daylight > 0) return lerp(D.hourSet, D.hourFull, clamp(run.daylight / D.max, 0, 1));
    return lerp(D.hourSet, D.hourDusk, clamp(run.sunDown / D.afterglow, 0, 1));
  }
  function show(to, dt) {
    const was = hour;
    hour = dt == null ? to : hour + clamp(to - hour, -dt * 0.5, dt * 0.5); // (at most half an hour of the day in a second)
    if (dt == null || Math.abs(hour - was) > 1e-5 || !SW.day.on) SW.day.start(hour);
  }
  GH.on('runStart', () => show(hourOf(GH.run)));
  GH.on('frame', e => {
    if (GH.phase === 'run' || GH.phase === 'ending' || GH.phase === 'result') show(hourOf(GH.run), e.dt);
  });
  GH.on('phase', e => {
    if ((e.to === 'off' || e.to === 'title') && SW.day.on) SW.day.stop();
  });
})();
