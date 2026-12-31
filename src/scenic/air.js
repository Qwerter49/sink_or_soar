/* Scenic Route: the mode's own sky and air. A leg brings its hour of the day and its clouds; this file turns them into the light, a low
   cloud base, one cumulus over every thermal, and the lift under it. The site's own thermals and clouds rest while the mode is on, so every
   cloud in the sky means what the mode says it means: a place to circle up.

   The air of a thermal has two strengths. A glider that only flies through gets cfg.thermal.pass, about its own sink: it holds its height
   there. A glider that circles in it (rules.js) gets the thermal's whole climb. So nothing throws the glider about on a glide.

   How it is done:
     - the day: SW.day.now is given numbers of our own (setDay): the hour's light, cloud base at cfg.sky.base, no gusts, none of the site's
       thermals (strength, places and cover 0), a steady light breeze. The game's clock cannot move them on, and the player's own Full day
       is not written to while the mode is on. SW.day.stop() puts midday back when the mode ends.
     - the lift: SW.engine.liftAt is wrapped while the mode is on. What the site still gives (the ridge, the evening's glass-off) stays, and
       the thermals of the leg are added.
     - the clouds: each is a group of soft puffs, as the sites make theirs (world/worlds/site-air.js cloudGroup), so the engine merges it and
       Ultra and Max draw it as a real body of cloud (world/engine-world.js mergePuffs, render/ultra/clouds.js).
   Uses: scenic/core.js; in a trip world/engine-world.js (E), sim/day.js, modes/full-day.js, sim/wind.js (setWind, wind), util/util.js, THREE.
   Used by: scenic/rules.js, scenic/view.js, scenic/flight.js. */
'use strict';
(() => {
  const N = SW.scenic,
    { cfg } = N,
    { smooth, lerp, clamp, makeRand } = SW.util;
  const BRIGHT = 1.3; // how white a cumulus is (as the sites' own)
  /* The thermals of the leg being flown. Each: x, z (m), r (m), climb (m/s), ground (m above sea level under it), top (m above sea level: as
     high as it takes a glider), y (= top, for whoever aims at it), kind 'cloud', name and sight (the leg's own, or none), cloud (its puffs),
     k (0..1: how much of it there is; it grows in when the leg starts), def (the leg's own entry). */
  const thermals = [];
  let liftBefore = null, // SW.engine.liftAt as the game has it
    dayBefore = null, // SW.fullDay's launch and keepHour as the game has them
    tex = null,
    on = false;
  const base = () => SW.day.LZ_ASL + cfg.sky.base; // m above sea level

  /* ---------- The day ---------- */
  /* The numbers of the hour (sim/day.js), bent to the mode's weather. glass: 0..1, the evening's smooth lift along the ridge.
     A day that is on has a clock, and the game moves it on every picture and works the hour's numbers out anew (ui/setup-area.js step,
     SW.day.tick). The mode's day stands still at the leg's hour and keeps its own weather, so SW.day.now is given an object whose numbers
     cannot be written over: each is read from `held`, and writing to it does nothing. */
  const held = {};
  let pinned = null;
  function setDay(hour, { glass = null, fog = 0 } = {}) {
    const now = SW.day.at(hour);
    for (const k in held) delete held[k];
    Object.assign(held, now, {
      base: base(),
      fog,
      wind: 1, // the whole of the light breeze, at every hour
      valley: 0.6,
      night: 0, // no night wind down the slopes
      gusts: 0, // smooth air
      field: 0,
      edges: 0,
      strength: 0, // the site's own thermals rest...
      places: 0,
      cover: 0, // ...and their clouds with them
      cloud: 1,
      tall: 1,
      glass: glass === null ? now.glass : glass
    });
    pinned = {};
    for (const k in held) Object.defineProperty(pinned, k, { get: () => held[k], set() {}, enumerable: true });
    SW.day.now = pinned;
    setWind(cfg.sky.wind);
    wind.dayCross = wind.dayOff = 0; // straight up the ridge
  }

  /* ---------- The clouds ---------- */
  // The soft puff the sites' clouds are made of, or one of our own where no site has made any yet.
  function puffTexture() {
    if (tex) return tex;
    const lent = E.puffSets.find(s => s.mat && s.mat.map);
    if (lent) return (tex = lent.mat.map);
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d'),
      fill = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    fill.addColorStop(0, 'rgba(255,255,255,1)');
    fill.addColorStop(0.55, 'rgba(255,255,255,0.55)');
    fill.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fill;
    g.fillRect(0, 0, 128, 128);
    return (tex = new THREE.CanvasTexture(c));
  }
  /* A cumulus `wide` m across at full size, of n puffs. rnd: its random numbers. Returns { grp, mat, wide }. Its middle is drawn SW.CLOUD.up
     over cloud base, as the sites' clouds are. */
  function makeCloud(wide, n, rnd) {
    const mat = new THREE.SpriteMaterial({ map: puffTexture(), transparent: true, opacity: 0, depthWrite: false, fog: false });
    mat.color.setScalar(BRIGHT);
    const grp = new THREE.Group(),
      k = wide / 520; // (the sites' big cumulus are about 520 m across)
    for (let j = 0; j < n; j++) {
      const sp = new THREE.Sprite(mat),
        size = (300 + rnd() * 240) * k;
      sp.scale.set(size, size * 0.6, 1);
      sp.position.set((rnd() - 0.5) * 440 * k, (rnd() - 0.1) * 125 * k, (rnd() - 0.5) * 340 * k);
      grp.add(sp);
    }
    scene.add(grp);
    return { grp, mat, wide };
  }
  // Puts a cloud over (x, z) on cloud base, grown to k (0..1) and `tall` high for its width. high: m its own base is over the sky's.
  function showCloud(c, x, z, k, tall = 1, high = 0) {
    const size = 0.55 + 0.45 * k;
    c.grp.visible = k > 0.01;
    c.grp.position.set(x, base() + high + SW.CLOUD.up * size * tall * (c.wide / 510), z);
    c.grp.scale.set(size, size * tall, size);
    c.mat.opacity = 0.95 * k;
  }
  function removeCloud(c) {
    scene.remove(c.grp);
    c.mat.dispose();
  }

  /* ---------- The thermals of a leg ---------- */
  function clearThermals() {
    for (const t of thermals) removeCloud(t.cloud);
    thermals.length = 0;
  }
  /* list: the leg's clouds, each { x, z, r, climb, name, high, sight } (all but x and z may be left out). seed: for the shapes of the clouds.
     high: m its top is over (+) or under (-) the others': a small low cloud, or a tall one that carries further.
     sight: the key of the route's sight that it stands over; the glide to such a cloud comes in low for a close look (scenic/flight.js). */
  function setThermals(list, seed) {
    clearThermals();
    const rnd = makeRand(seed || 9);
    for (const def of list || []) {
      const r = def.r || cfg.thermal.r,
        high = def.high || 0;
      thermals.push({
        def,
        kind: 'cloud',
        name: def.name || '',
        sight: (def.sight && N.route && (N.route.sights || []).find(s => s.key === def.sight)) || null,
        x: def.x,
        z: def.z,
        r,
        climb: def.climb || cfg.thermal.climb,
        ground: E.groundAt(def.x, def.z),
        high,
        top: base() - cfg.thermal.under + high,
        y: base() - cfg.thermal.under + high,
        k: 0,
        cloud: makeCloud(r * 3.4 * clamp(1 + high / 320, 0.5, 1.5), 12, rnd) // (a low cloud is a small one, a tall one is wide)
      });
    }
  }
  // How much of thermal t there is at p, 0..1: all of it in the middle, none at the edge, near the ground and at its top.
  function share(t, p) {
    const d = Math.hypot(p.x - t.x, p.z - t.z);
    if (d >= t.r) return 0;
    const floor = Math.max(t.ground, E.groundAt(p.x, p.z));
    return (
      t.k *
      smooth(t.r, t.r * cfg.thermal.core, d) *
      smooth(floor + cfg.thermal.floor * 0.4, floor + cfg.thermal.floor, p.y) *
      smooth(t.top + 25, t.top - 35, p.y)
    );
  }
  // The thermal whose air p is in (the one with the most of it there), or null.
  function thermalAt(p) {
    let best = null,
      most = 0.02;
    for (const t of thermals) {
      const k = share(t, p);
      if (k > most) {
        most = k;
        best = t;
      }
    }
    return best;
  }
  // The lift of the leg's thermals at p, m/s.
  function thermalLift(p) {
    const riding = N.leg && (N.phase === 'climb' || N.phase === 'plan') ? N.leg.thermal : null;
    let lift = 0;
    for (const t of thermals) {
      const k = share(t, p);
      if (k > 0) lift = Math.max(lift, k * (t === riding ? t.climb : cfg.thermal.pass));
    }
    return lift;
  }
  // The sink that a bar pulled in adds, m/s: the mode's way down (cfg.hands.brake, all of it with the bar all the way in), less what the air
  // does on the last slope to the windsock (scenic/flight.js follow). Only for the glider itself, while the player flies it.
  const brake = p => (p === S.pos ? cfg.hands.brake * smooth(0.3, 0.9, N.flight.bar()) - N.flight.slopeAir() : 0);

  /* ---------- On and off ---------- */
  function begin() {
    if (on) return;
    on = true;
    liftBefore = E.liftAt;
    E.liftAt = p => liftBefore(p) + thermalLift(p) - brake(p);
    // A Full day writes its clock into the player's record at every launch and now and then (modes/full-day.js). The mode's hours are not
    // that day's: while it is on, nothing is written.
    dayBefore = { launch: SW.fullDay.launch, keepHour: SW.fullDay.keepHour };
    SW.fullDay.launch = SW.fullDay.keepHour = () => {};
  }
  function end() {
    if (!on) return;
    on = false;
    E.liftAt = liftBefore;
    liftBefore = null;
    Object.assign(SW.fullDay, dayBefore);
    dayBefore = null;
    clearThermals();
    SW.day.stop();
  }
  // Every picture: the clouds grow in over their thermals. dt: s of the game.
  function frame(dt) {
    for (const t of thermals) {
      t.k = Math.min(1, t.k + dt / 2.5);
      showCloud(t.cloud, t.x, t.z, t.k, lerp(0.85, 1.1, (t.r - 100) / 150) * (t.high > 0 ? 1.25 : 1), t.high);
    }
  }

  N.air = {
    thermals,
    base,
    setDay,
    setThermals,
    clearThermals,
    thermalAt,
    thermalLift,
    share,
    begin,
    end,
    frame,
    makeCloud,
    showCloud,
    removeCloud
  };
})();
