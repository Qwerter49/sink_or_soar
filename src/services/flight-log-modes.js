/* The flight record (services/flight-log.js) for the modes that start in the air and keep their own count: Golden Hour, one record a run, and
   Scenic Route, one a leg. It only listens to what the modes announce; a run or leg left early is sent by resetRun, as any flight is.
   Uses: services/flight-log.js, services/online.js, golden/core.js (GH.on), scenic/core.js (N.on), config/gliders.js (GL). Load it after
   both modes' boot files. */
'use strict';
(() => {
  if (!SW.FEAT.flightLog) return;
  const ended = (how, score) => {
    const log = SW.flightLog.end(how, score);
    if (log) SW.online.flight({ log });
  };
  const GH = SW.golden;
  if (SW.FEAT.golden && GH) {
    GH.on('runStart', e => {
      const run = GH.run;
      SW.flightLog.begin('air', {
        mode: 'golden',
        site: e.course.key,
        measure: () => ({ air: run.t, dist: run.s }) // s of flying, and m along the course
      });
    });
    GH.on('runEnd', e => ended(e.reason, e.result.score));
  }
  const N = SW.scenic;
  if (SW.FEAT.scenic && N) {
    N.on('legStart', e => {
      const leg = e.leg,
        trip = N.trip;
      SW.flightLog.begin('air', {
        mode: 'scenic',
        site: `${trip.route.key} leg ${e.n}`,
        measure: () => ({ air: leg.air, glider: trip.glider }) // s in the air; the glider may be changed during the flyover
      });
    });
    N.on('arrive', e => ended(e.spot ? 'on the spot' : 'landed'));
  }
})();
