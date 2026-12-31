/* The other pilots' gliders at the set-up area of a Full day: each pilot who means to fly sets theirs up there, on a place of its own, and stands beside
   it (the pilots themselves: ui/setup-pilots.js) until it is time to take it to the line for the ramp (modes/launch-line.js).

   Who has one there: whoever is on top with a flight ahead of them today. Career mode's pilots (modes/day-rivals.js CREW) come EARLY hours before they mean to
   go. A glider comes in its bag and is set up in the nine steps of render/setup-film.js, spread over SET_UP: each step moves for some seconds and then stands
   until the next, so that a glider costs work only now and then. Its pilot walks round it to where the step is done (WORK). What stands there at the end is the
   pilot's own glider, the one that is seen flying later, without its pilot. Nobody takes a glider to the line before that.

     frame(pilots, day)    once a picture: pilots of the day (modes/day-rivals.js), day: { hour, crew, dt (s since the last picture) }
     take(p)               the pilot picks the glider up: returns where it stood, for launchLine.join, or null when it does not stand there
     of(name)              where that pilot is beside their glider: { x, z, step (0 .. 8 of setting up; 9: done), way ([[x, z]]: how they get there from the
                           step before), at ([x, z]: the glider) }, or null
     busy(p)               is the pilot still setting up?
     blocks(x, z, from)    is there a glider or a pilot with one in your way at (x, z), coming from `from`?
     clear()               none of them is there any more
   A pilot of the day keeps: rig (the number of its place, or null), up (0 in its bag .. 1 set up),
   from (the hour they began), still (it comes back set up: they only left the line).
   To change: where they stand is `setup.rigs` in the world's file, the best place first; when they come EARLY, how long setting up takes SET_UP,
   where the pilot stands for each step WORK.
   Uses: util/util.js, render/parked-gliders.js (rest, shade), render/setup-kit.js, render/setup-film.js, render/ground-shadow.js, ui/setup-walk.js (footprint, inGlider), modes/rivals.js, modes/full-day.js, sim/day.js,
     world/engine-world.js, THREE (three.js r128, loaded from index.html).
   Used by: modes/day-rivals.js, ui/setup-pilots.js, ui/setup-walk.js. */
(function () {
  'use strict';
  const { clamp } = SW.util;
  const EARLY = 0.5, // h before a career pilot's next flight that they come up with their glider...
    NOON = [11.1, 0.06], // ...and those of midday together, to be ready when it goes up: the hour of the first, and h between two
    SET_UP = 300, // s that setting up takes
    PACE = 0.4, // how fast a step moves, x the film's own speed
    KITS = SW.PHONE ? 2 : 3, // so many at a time are set up; the next one comes when there is room, or stands there ready when you arrive
    RUSH = 30, // s of the day in one picture: too fast to show the steps
    FAR = 900, // m from the camera: too small to draw
    BESIDE = [1.7, -3], // m to the right of the hang point and behind it: where the pilot stands, by the nose
    WORK = [
      [
        [1.2, -1.8],
        [1.2, 2.2]
      ], // unzip, from the nose to the tail
      [[1.3, -0.6]], // down tubes
      [[1.4, 0.4]], // base tube
      [[1.5, 0]], // over onto the control frame
      [
        [1.5, 2.6],
        [-1.6, 3.2]
      ], // bag off
      [
        [-1.6, 2.4],
        [-4.6, 1.9],
        [-1.6, 2.4],
        [1.6, 2.4],
        [4.6, 1.9]
      ], // one wing out, then the other
      [[1.8, 2.4]], // battens on the ground
      [
        [1.8, 2.1],
        [3.6, 1.9],
        [1.6, 2.1],
        [-1.6, 2.1],
        [-3.6, 1.9]
      ], // ...and into the sail
      [[1.8, 2.2], [5.7, 1.9], [5.7, 0.4], BESIDE], // nose wires
      [BESIDE]
    ], // m right of and behind the hang point: the way to each step's place // prettier-ignore
    BODY = 0.65; // m: how close you come to a pilot who carries one
  const _pos = new THREE.Vector3(),
    _q = new THREE.Quaternion(),
    _e = new THREE.Euler();
  let list = []; // the pilots of the day, as frame() had them last
  const places = () => (SW.engine.world && SW.engine.world.setup && SW.engine.world.setup.rigs) || [];
  const home = p => p.r.home && !p.now && !p.out;

  // Does this pilot's glider belong on the grass at this hour? When does setting it up begin?
  const busy = p => p.rig != null && p.up < 1;
  function due(p, i, { hour, crew }) {
    if (!home(p) || SW.fullDay.towDay() || hour > SW.day.DUSK - 0.4) return null;
    const from = crew
      ? p.role === 'midday'
        ? Math.min(p.ready - EARLY, NOON[0] + NOON[1] * i)
        : p.ready - EARLY
      : p.flights.length
        ? p.ready - SET_UP / 3600
        : SW.day.DAWN + 0.02 + 0.08 * i;
    return hour < from && p.rig == null ? null : from; // (one that stands there stays, also when its pilot has put the flight off)
  }
  // Its mesh with or without the pilot in it
  function manned(r, on) {
    const { pilot } = r.mesh.userData;
    if (on === !r.bare) return;
    r.bare = !on;
    const parts = [pilot.rb, pilot.strap, ...pilot.arms.flatMap(a => [a.arm, a.fore, a.hand])];
    if (!on) r.was = parts.map(o => o.visible);
    parts.forEach((o, i) => (o.visible = on ? r.was[i] : false));
    const label = r.mesh.children.find(o => o.isSprite);
    if (label) label.visible = on; // (the name is on the pilot's button there)
  }
  function rest(p) {
    const key = p.r.mesh.userData.glider || GL.key,
      size = p.r.mesh.getObjectByName('rig').scale,
      spot = places()[p.rig];
    SW.parked.rest(spot, size, _pos, _q, key);
    return spot;
  }
  function draw(p, dt) {
    const { r } = p,
      spot = rest(p),
      cam = SW.engine.camera.position,
      near = (spot.x - cam.x) ** 2 + (spot.z - cam.z) ** 2 < FAR * FAR,
      ready = p.up >= 1;
    r.mesh.visible = near && ready;
    manned(r, false);
    r.mesh.position.copy(_pos);
    r.mesh.quaternion.copy(_q);
    SW.parked.shade(r, r.mesh.visible, _pos, _q, 1, r.mesh.getObjectByName('rig').scale);
    if (ready || !near) return dropKit(p);
    if (rushed) return;
    const ends = SW.setupFilm.ENDS,
      step = stepOf(p),
      from = step ? ends[step - 1] : 0;
    if (!kits.has(p)) {
      const kit = SW.setupKit.make(spot, {
        key: r.mesh.userData.glider || GL.key,
        scale: r.mesh.getObjectByName('rig').scale,
        sail: r.mesh.getObjectByName('sail').material
      });
      kits.set(p, { kit, film: SW.setupFilm.make(kit), s: from, shown: 0 });
    }
    const own = kits.get(p);
    own.s = Math.min(ends[step], Math.max(from, own.s + dt * PACE));
    if (own.s !== own.shown) own.film.at((own.shown = own.s));
  }
  const stepOf = p => Math.min(WORK.length - 1, Math.floor(p.up * (WORK.length - 1)));
  const kits = new Map(); // pilot -> { kit, film, s (s into the film), shown }: those being set up
  function dropKit(p) {
    if (!kits.has(p)) return;
    kits.get(p).film.remove();
    kits.get(p).kit.remove();
    kits.delete(p);
  }

  let hourWas = 0,
    rushed = false, // the day goes by too fast to show the steps
    seen = false; // you were at the set-up area a picture ago
  function frame(pilots, day) {
    list = pilots;
    rushed = (day.hour - hourWas) * 3600 > RUSH;
    hourWas = day.hour;
    const live = atSetup && !rushed && seen;
    seen = atSetup;
    pilots.forEach((p, i) => {
      const from = due(p, i, day);
      if (from === null) {
        p.rig = p.from = null;
        dropKit(p);
      } else if (p.rig == null && !(live && kits.size >= KITS)) {
        // (more than that come one after the other)
        const at = places().findIndex((s, k) => !pilots.some(o => o.rig === k));
        p.rig = at < 0 ? null : at;
        p.up = p.still ? 1 : 0;
        p.still = false;
        if (p.from == null) p.from = live ? day.hour : from; // (whoever comes while you watch begins with the bag)
      }
      if (p.rig != null && p.up < 1) {
        p.up = Math.max(p.up, clamp(((day.hour - Math.min(p.from, day.hour)) * 3600) / SET_UP, 0, 1));
        if (!kits.has(p) && kits.size >= KITS) p.up = 1;
      }
      if (p.rig != null) return draw(p, day.dt);
      manned(p.r, true);
      // carried on top, it has its shadow under it too
      const { r } = p,
        carried = r.mesh.visible && !r.home && SW.rivals.onRamp(r);
      SW.parked.shade(r, carried, r.mesh.position, r.mesh.quaternion, 1, r.mesh.getObjectByName('rig').scale);
    });
  }
  function take(p) {
    if (p.rig == null || !places()[p.rig]) return null;
    const { x, z, yaw, way } = rest(p);
    _e.setFromQuaternion(_q, 'YXZ');
    p.rig = p.from = null;
    dropKit(p);
    manned(p.r, true);
    return { x, z, yaw, way, y: _pos.y, pitch: _e.x };
  }
  function around({ x, z, yaw }, step) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw),
      way = WORK[step].map(([right, back]) => [x + c * right + s * back, z - s * right + c * back]),
      [ex, ez] = way[way.length - 1];
    return { x: ex, z: ez, step, way, at: [x, z] };
  }
  function of(name) {
    const p = list.find(p => p.r.name === name);
    return p && p.rig != null && places()[p.rig] ? around(places()[p.rig], stepOf(p)) : null;
  }

  /* ---------- In your way ---------- */
  function inside(p, x, z) {
    const { r } = p;
    if (p.rig != null) {
      const spot = places()[p.rig];
      if (Math.abs(x - spot.x) > 7 || Math.abs(z - spot.z) > 7) return false;
      const k = r.mesh.getObjectByName('rig').scale;
      return setupWalk.inGlider(x, z, setupWalk.footprint(spot.x, spot.z, spot.yaw, { x: k.x * (p.up < 5 / 9 ? 0.1 : 1), z: k.z }));
    }
    // (you can walk under the wings of those in line)
    return !r.home && SW.rivals.onRamp(r) && Math.hypot(x - r.pos.x, z - r.pos.z) < BODY;
  }
  const blocks = (x, z, from) => list.some(p => inside(p, x, z) && !inside(p, from.x, from.z)); // (whoever is in one gets out)

  SW.pilotGliders = {
    frame,
    take,
    busy,
    of,
    blocks,
    clear() {
      for (const p of list) {
        p.rig = null;
        dropKit(p);
        manned(p.r, true);
        SW.parked.shade(p.r, false);
      }
      list = [];
      seen = false;
    }
  };
})();
