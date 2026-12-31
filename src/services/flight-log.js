/* What one flight was, for the owner's page on the shared scoreboard (tools/scores/README.md): when a flight starts it is noted, its farthest and
   highest points are sampled once a second, and it is handed over when it ends or is left. Only with SW_FEATURES.flightLog.
     SW.flightLog.begin(start, own)  the run began ('foot'), or the glider was put in the air ('tow', 'aerotow', 'air'). own: a mode with its own
                                   counting gives { mode, site, measure() -> { air, dist, ... } } (services/flight-log-modes.js)
     SW.flightLog.down(kind)       on the ground, the result screen not up yet (sim/scoring.js): a flight left from here still ended that way
     SW.flightLog.end(how, score)  the result screen: the record to send with the flight, or null
     (left, by resetRun or a closed page: sent from here)
   Uses: app/run-state.js, sim/flight-state.js, sim/free-score.js, config/gliders.js, input/devices.js, services/online.js.
   Used by: sim/launch.js, sim/scoring.js, ui/scoreboard-ui.js, app/run-state.js. */
'use strict';
(() => {
  let now = null, // the flight in progress
    timer = 0;
  const place = () => (location.pathname.includes('/no-arcade/') ? 'try' : location.pathname.includes('/dev/') ? 'dev' : 'main');
  function modeName() {
    if (SW.career.on()) return 'career';
    if (worldKey === 'hills') return 'training';
    if (SW.wingman.on()) return 'wingman';
    if (SW.fullDay.picked()) return 'daily';
    if (racing()) return 'race';
    if (isComp()) return 'comp';
    if (freestyle()) return 'freestyle';
    return xcMode() ? 'xc' : 'free';
  }
  function sample() {
    if (!now) return;
    now.dist = Math.max(now.dist, Math.hypot(S.pos.x - now.x, S.pos.z - now.z));
    now.high = Math.max(now.high, S.pos.y - now.y);
  }
  function record(how, score) {
    if (!now) return null;
    sample();
    clearInterval(timer);
    const { x, y, z, at, down, measure, ...f } = now,
      own = measure ? measure() : { air: ffOn() ? FF.air : elapsed };
    now = null;
    Object.assign(f, own);
    return {
      ...f,
      air: Math.round(f.air),
      dist: Math.round(f.dist),
      high: Math.round(f.high),
      how,
      cause: how === 'crash' || how === 'injured' || how === 'parachute' ? String(crashCause || '') : '',
      score: Math.round(score || 0),
      real: Math.round((Date.now() - at) / 1000) // s by the clock, so that fast time shows
    };
  }
  function left() {
    if (!now) return;
    const own = !!now.measure,
      log = record(now.down || 'left', 0);
    if (own && log.air < 3) return; // (a mode left from its first screen: nothing was flown)
    SW.online.left(log);
  }
  SW.flightLog = {
    begin(start, own) {
      if (!SW.FEAT.flightLog) return;
      left(); // (one that never got its end)
      now = {
        mode: modeName(),
        site: worldKey,
        glider: GL.key,
        start,
        device: (window.SW_PROFILE === 'phone' ? 'phone' : 'computer') + (pad.on ? ', controller' : ''),
        place: place(),
        x: S.pos.x,
        y: S.pos.y,
        z: S.pos.z,
        at: Date.now(),
        dist: 0,
        high: 0,
        down: '',
        ...own
      };
      timer = setInterval(sample, 1000);
    },
    down(kind) {
      if (now) now.down = kind === 'crash' ? 'crash' : kind === 'finish' ? 'finish' : 'landed';
    },
    end: record,
    left
  };
  addEventListener('pagehide', e => {
    if (!e.persisted) left();
  });
})();
