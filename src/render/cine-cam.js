/* Cinematic launch and landing: the follow camera goes round to the side of the glider and slightly in front of it while you run and take off, and again
   from the last metres of a landing until you stand. The flight is not touched. It is off unless the player asks for it: with the CINEMATIC button, which shows on the ramp and on the landing
   approach and counts for that one launch or landing, or for all of them with the setting Cinematic launch and landing (SETTINGS and the pause
   menu). Only for the follow camera. Not at the training hills, whose lessons need the view ahead.

   It picks the side with more room, and does nothing where trees or the hill leave none. Looking around works as always (placeChase, render/camera.js).

   To tune it: CINE. Uses: util/util.js, app/shared.js (store, $), THREE (three.js r128, loaded from index.html); in flight render/camera.js (camMode),
     sim/flight-state.js, sim/landing.js (landArea, FINAL_AGL), sim/launch.js (staysUpright), engine world (E). Used by: app/main-loop.js (step),
     render/camera.js (blend). Test: node tests/follow-cam.cjs and tests/cine-cam.cjs. */
(() => {
  'use strict';
  const CINE = {
    nose: 68 * DEG, // from the glider's nose to the camera: 90 is right beside it
    far: [10.5, 15], // m from the glider, on a wide and on an upright picture
    high: 5 * DEG, // over the glider
    over: 1.5, // s of real time to go there...
    back: 2.6, // ...and back behind the glider
    air: 4, // s after takeoff it starts to go back
    land: 13, // m over the ground: it goes to the side for the landing
    offer: 60, // m over the ground: the button shows for the landing
    again: 30, // m: ...and back if you climb away
    room: 1.5, // m that it needs over the ground and to the trees
    ahead: [0, 1.5, 3, 5] // s ahead that it looks for that room
  };
  const p = new V3();
  let k = 0, // 0 behind the glider .. 1 at its side
    on = false,
    tried = false, // it has looked for room on this launch or landing
    side = 1, // 1: to the glider's right
    psi = null, // rad: the glider's heading, smoothed
    offered = false, // the button is showing
    once = null; // what the button asked for: 'up', this launch; 'down', this landing
  const picked = () => store.get('cineOn') === '1';
  const btn = $('btnCine');
  const phase = () => (state === 'ready' ? 'up' : 'down');
  function offer(show) {
    offered = show;
    btn.hidden = !show;
    if (show) btn.setAttribute('aria-pressed', once === phase());
  }
  const heading = () => {
    const v = state === 'ready' || state === 'launch' || landed ? S.heading : S.vdir;
    return Math.atan2(v.x, -v.z);
  };
  const near = a => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
  const far = () => lerp(CINE.far[1], CINE.far[0], U.smooth(0.5, 1.4, camera.aspect));
  // The least room at the place on side s over the next seconds, m
  function roomAt(s) {
    const a = heading() + s * CINE.nose,
      r = far();
    let least = Infinity;
    for (const t of CINE.ahead) {
      const run = state === 'launch' ? Math.max(4, S.v) : S.v;
      p.copy(S.pos).addScaledVector(state === 'launch' ? S.heading : S.vdir, run * t * (state === 'launch' ? 0.6 : 1));
      p.x += Math.sin(a) * r;
      p.z -= Math.cos(a) * r;
      p.y += r * Math.sin(CINE.high);
      const low = state === 'launch' ? 0 : Math.max(0, S.pos.y + S.vdir.y * S.v * t - p.y); // (it goes down with the glider, never under the ground)
      const ground = p.y + low - E.groundAt(p.x, p.z);
      least = Math.min(least, Math.max(ground, state === 'launch' ? -Infinity : 0.1), E.treeClear(p));
    }
    return least;
  }
  // Once a picture. dt: s of real time
  function step(dt) {
    if (state === 'paused') return;
    const can = camMode === 'chase' && !staysUpright();
    if (['ready', 'menu', 'loading', 'setup'].includes(state)) {
      k = 0;
      on = tried = false;
      psi = null;
      if (state !== 'ready' || once !== 'up') once = null;
      offer(state === 'ready' && can && !picked());
      return;
    }
    const off = state === 'launch' || (state === 'flying' && S.airT < CINE.air),
      final = state === 'flying' && S.airT > 8 && landArea(),
      down = (final && S.agl < (on ? CINE.again : CINE.land)) || (landed && on),
      may = can && (picked() || once === (off ? 'up' : 'down'));
    if (!off && once === 'up') once = null;
    offer(can && !picked() && final && S.agl < CINE.offer);
    if (!may || !(off || down)) on = tried = false;
    else if (!on && !tried) {
      tried = true;
      const right = roomAt(1),
        left = roomAt(-1);
      if (k < 0.02) side = right >= left ? 1 : -1;
      on = Math.max(right, left) > (off ? -4 : 0); // (the ramp's own edge is close: placeChase keeps it out of the ground)
    }
    k = clamp(k + (on ? dt / CINE.over : -dt / CINE.back), 0, 1);
    const now = heading();
    psi = psi === null || !k ? now : psi + near(now - psi) * (1 - Math.exp(-3 * dt));
  }
  /* Moves the chase camera's place (from) round centre, the middle of the glider, to its side. Returns how far over it is, 0 .. 1. */
  function blend(from, centre) {
    if (!k) return 0;
    p.copy(from).sub(centre);
    const s = U.smooth(0, 1, k),
      r = p.length() || 1,
      el = Math.asin(clamp(p.y / r, -1, 1)),
      az = near(Math.atan2(p.x, -p.z) - psi) * side, // from the nose, to the chosen side: about 180 deg behind it
      a = psi + side * lerp(az < 0 ? az + 2 * Math.PI : az, CINE.nose, s),
      up = lerp(el, CINE.high, s),
      d = lerp(r, far(), s);
    from.set(centre.x + Math.sin(a) * Math.cos(up) * d, centre.y + Math.sin(up) * d, centre.z - Math.cos(a) * Math.cos(up) * d);
    return s;
  }
  const ticks = ['optCine', 'optCine2'].map($);
  const show = () => ticks.forEach(t => (t.checked = picked()));
  for (const t of ticks)
    t.addEventListener('change', () => {
      store.set('cineOn', t.checked ? '1' : '0');
      show();
    });
  show();
  btn.addEventListener('mousedown', e => e.preventDefault()); // (no focus: Space stays the game's)
  function tap() {
    once = once === phase() ? null : phase();
    btn.setAttribute('aria-pressed', once === phase());
  }
  btn.addEventListener('click', () => {
    tap();
    btn.blur();
  });
  SW.cineCam = { CINE, step, blend, tap, offered: () => offered, k: () => k, side: () => side };
})();
