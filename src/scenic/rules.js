/* Scenic Route: the rules. A day out, leg by leg: the flyover, the look around, the glide, the circle up, the landing, the journal.

   A leg:
     flyover   the camera shows it from its start to its field and comes back to wait (view.js). A tap sets off: there is no hurry.
     plan      the look around. The glider waits, level in its circle at the top of a cloud, while the player looks at the places that
               can be picked: every other cloud of the leg, and the field. Each says whether the glide gets there. Every leg starts so.
     fly       the glide to what was picked. The glider follows that line by itself (flight.js); a hand on the bar flies it anywhere.
               Under the cloud that was picked it starts to circle by itself. In any other cloud a tap does that.
     climb     circling up. At the top, or at a tap ("high enough"), it is the look around again.
     down      touched down. On the field the leg is flown. Anywhere else, in the trees too, a breeze carries the glider back up to the
               cloud it came from ('lift'), and the look around begins again. Nothing is lost.
     arrive    the leg's note for the journal. A tap goes on to the next leg, or to the day's page after the last.
   Nothing is counted against the player. The journal keeps what was found: the fields, the sights flown by, how close to the spot.

   The mode borrows the simulator for a free flight at the route's site and puts back what the menu had picked when it ends (enter, leave).
   Uses: scenic/core.js, scenic/air.js, scenic/flight.js; ui/menus.js (ensureWorld, switchWorld), dev/dev-tools.js (freshRun),
     ui/scoreboard-ui.js (toMenu), config/gliders.js (applyGlider, GL), modes/full-day.js (SW.fullDay.pick), sim/collision.js (crashCause),
     audio/calm-sound.js (through N.sound), input/input-state.js (keys, input), app/run-state.js (state, mode, worldKey),
     world/engine-world.js (E), util/util.js.
   Used by: scenic/boot.js, scenic/hud.js, scenic/view.js, scenic/flight.js, app/main-loop.js (SW.scenic.touch, SW.scenic.frame),
     sim/launch.js (SW.scenic.tapped). */
'use strict';
(() => {
  const N = SW.scenic,
    { cfg } = N,
    { lerp } = SW.util;
  let before = null; // what the menu had picked, to put back

  /* ---------- Into the mode and out of it ---------- */
  // A free flight at the route's site, whatever the menu had picked. cb: when the world stands.
  function enter(route, cb) {
    if (!before) before = { mode, world: worldKey, dayKind: store.get('dayKind'), glider: GL.key, wind: wind.level, landable: undefined };
    if (store.get('dayKind') && store.get('dayKind') !== 'mid') SW.fullDay.pick('mid');
    mode = 'free';
    if (worldKey !== route.world || SW.menuWorld) switchWorld(route.world);
    ensureWorld(() => {
      E.setMode('free');
      // Every flat place is a place to land (Lookout itself lets you land in the valley only).
      if (before.landable === undefined) {
        before.landable = E.world.landable || null;
        E.world.landable = () => true;
      }
      N.air.begin();
      cb();
    });
  }
  // Out of the mode: the simulator as the menu had it. toHome: also back to the home page.
  function leave(toHome = true) {
    if (!N.active && !before) return;
    N.sound('end');
    N.air.end();
    N.setPhase('off');
    N.trip = N.leg = null;
    if (before) {
      if (E.world && before.landable !== undefined) {
        if (before.landable) E.world.landable = before.landable;
        else delete E.world.landable;
      }
      mode = before.mode;
      if (before.dayKind && before.dayKind !== 'mid') SW.fullDay.pick(before.dayKind);
      if (worldKey !== before.world) switchWorld(before.world);
      setWind(before.wind);
      applyGlider(before.glider);
      before = null;
    }
    if (SW.autopilot.on()) SW.autopilot.stop();
    landed = false;
    if (toHome) toMenu();
  }

  /* ---------- A trip ---------- */
  // key: the route. again: go on with the trip that was under way on it.
  function startTrip(key, again = false) {
    const route = N.routeOf(key);
    enter(route, () => {
      const under = again && N.save.under && N.save.under.route === route.key ? N.save.under : null;
      N.route = route;
      for (const s of route.sights || []) s.y = E.groundAt(s.x, s.z);
      N.trip = { route, i: under ? under.i : 0, notes: under ? under.notes.slice() : [], glider: N.save.glider, sights: 0 };
      N.save.route = route.key;
      freshRun(); // (the simulator's own start of a flight: the menus away, a fresh run)
      N.sound('begin', { seed: Date.now() % 9973, hour: hourOf(route, N.trip.i) });
      N.emit('dayStart', { route });
      startLeg(N.trip.i);
    });
  }
  // The hour of the day on leg i: the leg's own, or spread over the day.
  const hourOf = (route, i) =>
    route.legs[i].hour || lerp(cfg.sky.hours[0], cfg.sky.hours[1], route.legs.length > 1 ? i / (route.legs.length - 1) : 0);

  /* ---------- A leg ---------- */
  const dayOf = (def, hour) => N.air.setDay(hour, { glass: def.glass === undefined ? null : def.glass, fog: def.fog || 0 });
  function startLeg(i) {
    const { route } = N.trip,
      def = route.legs[i],
      hour = hourOf(route, i);
    N.trip.i = i;
    dayOf(def, hour);
    N.air.setThermals(def.clouds, 17 + i * 31);
    const field = {
        kind: 'field',
        name: def.field.name,
        own: !!def.field.own,
        x: def.field.x,
        z: def.field.z,
        y: E.groundAt(def.field.x, def.field.z)
      },
      from = N.air.thermals[def.start || 0], // every leg starts in the circle at the top of one of its clouds
      start = { cloud: from, x: from.x, z: from.z, y: from.top };
    N.leg = {
      def,
      n: i + 1,
      of: route.legs.length,
      hour,
      field,
      start,
      len: Math.hypot(field.x - start.x, field.z - start.z),
      thermal: from, // the cloud whose circle the glider is in
      last: from, // the last cloud it circled under: where a breeze takes it back to
      inside: null, // the thermal whose air the glider is in
      canCircle: false, // a tap would start a circle here
      target: null, // what was picked: a thermal of N.air.thermals, or the field
      aim: null, // while planning: the place being looked at, one of targets
      targets: [], // while planning: every place that can be picked (see look())
      reach: { x: start.x, y: start.y, z: start.z, d: 0, far: false }, // where the glide ends (flight.js reach)
      reaches: false, // does it get to the field?
      spare: 0, // m of height over what the glide to the field needs
      dist: 0, // m to the spot
      clouds: 0, // climbs made on this leg
      sights: [], // the sights flown by on this leg
      air: 0, // s of real time in the air
      touch: null, // { onField, dist, soft, at, kind: what it touched ('ground', 'tree' ...) }
      look: null, // a close look at a sight that has just come near: { sight, t (s it has lasted), place, air } (scenic/view.js)
      t: 0, // s of real time in this phase
      note: null // the leg's line in the journal, once it is flown
    };
    applyGlider(N.trip.glider);
    N.setPhase('flyover');
    place(from);
    dayOf(def, hour); // (the reset in place() went back to midday)
    N.sound('legIntro', i + 1);
    N.emit('legStart', { leg: N.leg, n: i + 1 });
  }
  // The glider in the circle at the top of thermal t, level.
  function place(t) {
    N.flight.placeAtTop(t);
    state = 'flying';
    N.flight.askCircle(t, t.top);
    N.leg.thermal = N.leg.last = t;
  }
  // While the flyover runs: another glider for the trip.
  function pick(key) {
    if (N.phase !== 'flyover' || GL.key === key) return;
    applyGlider(key);
    N.trip.glider = N.save.glider = key;
    N.keep();
    place(N.leg.start.cloud);
    dayOf(N.leg.def, N.leg.hour);
  }
  // From the flyover: the first look around.
  function setOff() {
    const leg = N.leg;
    if (!leg || N.phase !== 'flyover') return;
    N.sound('setOff');
    N.emit('setOff', { leg, n: leg.n });
    wait(leg.start.cloud);
  }
  // The glider waits in the circle at the top of thermal t, and the player looks around.
  function wait(t) {
    const leg = N.leg;
    leg.target = null;
    leg.thermal = leg.last = t;
    leg.t = 0;
    held = true;
    N.setPhase('plan');
    look();
    aimAt(best());
    N.sound('plan');
  }

  /* ---------- The look around ---------- */
  const _line = {},
    _on = {},
    _from = new THREE.Vector3(),
    _top = new THREE.Vector3();
  /* Every place that can be picked from here, left to right as seen looking at the field: { t (the thermal or the field), kind, name, x, y, z,
     d (m), over (m over the ground on arrival), ok (the glide gets there), side (rad from the line to the field, + right) }, and for a
     cloud { sight (the sight it stands over, or null), high, top (m over the field: how high it carries), onward (from its top the glide
     gets to the field) }. */
  function look() {
    const leg = N.leg,
      // seen from the middle of the circle, at the glider's height: what is in reach must not change with where on the circle the glider is
      from = _from.set(leg.thermal ? leg.thermal.x : S.pos.x, S.pos.y, leg.thermal ? leg.thermal.z : S.pos.z),
      toField = Math.atan2(leg.field.x - from.x, -(leg.field.z - from.z)),
      list = [];
    for (const t of [...N.air.thermals, leg.field]) {
      if (t === leg.thermal) continue;
      const got = leg.targets.find(o => o.t === t) || { t, kind: t.kind, name: t.name, x: t.x, y: t.y, z: t.z },
        to = Math.atan2(t.x - from.x, -(t.z - from.z)) - toField;
      N.flight.lineTo(t, _line, from);
      got.d = _line.d;
      got.over = _line.over;
      got.ok = _line.ok;
      if (t.kind === 'cloud') {
        got.sight = t.sight; // the sight it stands over: the glide there comes in low for a close look
        got.high = t.high;
        got.top = t.top - leg.field.y; // m over the field: how high it carries
        got.onward = N.flight.lineTo(leg.field, _on, _top.set(t.x, t.top, t.z)).ok; // from its top the glide gets to the field
      }
      got.side = Math.atan2(Math.sin(to), Math.cos(to));
      list.push(got);
    }
    leg.targets = list.sort((a, b) => a.side - b.side);
    if (leg.aim && !list.includes(leg.aim)) leg.aim = null;
  }
  /* The place to look at first, which is the plain way on: the field if the glide gets there, else a cloud in reach: one from whose top the
     field is in reach before one that needs another cloud after it, and the nearest to the field of those. A cloud over a sight is the
     player's own choice, so it comes last. */
  function best() {
    const leg = N.leg,
      field = leg.targets.find(o => o.kind === 'field');
    if (field && field.ok) return field;
    let pick = null,
      least = 1e9;
    for (const o of leg.targets) {
      const d = Math.hypot(o.x - leg.field.x, o.z - leg.field.z) + (o.onward ? 0 : 1e5) + (o.sight ? 1e6 : 0);
      if (o.ok && o.kind === 'cloud' && d < least) {
        least = d;
        pick = o;
      }
    }
    return pick || field;
  }
  function aimAt(o) {
    const leg = N.leg;
    if (!leg || N.phase !== 'plan' || leg.aim === o) return;
    leg.aim = o || null;
    N.sound('aim');
    N.emit('aim', { target: leg.aim });
  }
  // The next place to the right (by 1) or to the left (by -1) of the one looked at.
  function aimStep(by) {
    const leg = N.leg,
      n = leg.targets.length;
    if (N.phase !== 'plan' || !n) return;
    const at = leg.targets.indexOf(leg.aim);
    aimAt(leg.targets[at < 0 ? (by > 0 ? 0 : n - 1) : (at + by + n) % n]);
  }
  // Off to the place looked at. False: the glide does not get there.
  function go() {
    const leg = N.leg,
      o = leg && leg.aim;
    if (N.phase !== 'plan' || !o) return false;
    if (!o.ok) {
      N.toast(o.kind === 'field' ? 'Too far to glide from here. Pick a cloud on the way.' : 'That cloud is out of reach from here.');
      return false;
    }
    leg.target = o.t;
    leg.aim = null;
    leg.t = 0;
    N.flight.leaveCircle();
    N.setPhase('fly');
    N.sound('go');
    N.emit('go', { target: leg.target });
    return true;
  }
  /* The left and right keys, or the stick, step from place to place while planning: one step for each push. A look around begins with the
     stick taken as held over (what the bar last held may still be the circle's own): it counts once it has been at rest. */
  let pushed = 0,
    held = true;
  function planKeys() {
    const stick = SW.autopilot.on() ? SW.autopilot.hands.roll : input.roll, // (the player's own bar: `input` holds what the circle makes of it)
      over = Math.abs(stick) > 0.5 ? Math.sign(stick) : 0;
    if (!over) held = false;
    const by = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0) || (held ? 0 : over);
    if (by && by !== pushed) aimStep(by);
    pushed = by;
  }

  /* ---------- In the air ---------- */
  // May a tap start a circle here and now?
  function canCircle() {
    const leg = N.leg,
      t = leg.inside;
    return !!t && N.phase === 'fly' && state === 'flying' && !S.upright && S.agl > cfg.ride.low && S.pos.y < t.top - cfg.ride.least;
  }
  // flight.js: the circle has taken the glider. waiting: it stays at the height it has.
  function climbBegan(thermal, waiting) {
    const leg = N.leg;
    leg.thermal = thermal;
    leg.last = thermal;
    leg.target = null;
    if (N.phase === 'flyover' || N.phase === 'plan') return; // (put there by place(): it waits already)
    if (waiting) return wait(thermal);
    leg.clouds++;
    leg.from = S.pos.y;
    leg.t = 0;
    N.setPhase('climb');
    N.sound('climbStart');
    N.emit('climbStart', { thermal });
  }
  // flight.js: it is at the top.
  function topped(thermal) {
    if (N.phase !== 'climb') return;
    N.sound('climbEnd', true);
    N.emit('top', { thermal });
    wait(thermal);
  }
  // flight.js: the glider has left the circle.
  function climbEnded(thermal) {
    const leg = N.leg;
    if (!leg) return;
    leg.thermal = null;
    if (N.phase === 'climb' || N.phase === 'plan') N.setPhase('fly'); // (not by a pick: something else broke the circle off)
    N.emit('climbEnd', { thermal });
  }
  // Every picture while the glider is in the air: where it is to the field, the thermals, the sights, the reach.
  function track(dt) {
    const leg = N.leg,
      was = leg.inside;
    leg.air += dt;
    leg.dist = Math.hypot(leg.field.x - S.pos.x, leg.field.z - S.pos.z);
    leg.inside = N.air.thermalAt(S.pos);
    if (leg.inside !== was) {
      if (was) N.emit('thermalOut', { thermal: was });
      if (leg.inside) {
        if (N.phase === 'fly') N.sound('thermal');
        N.emit('thermalIn', { thermal: leg.inside });
      }
    }
    leg.canCircle = canCircle();
    // the cloud that was picked takes the glider by itself
    const t = leg.target;
    if (
      N.phase === 'fly' &&
      t &&
      t.kind === 'cloud' &&
      leg.inside === t &&
      Math.hypot(t.x - S.pos.x, t.z - S.pos.z) < t.r * cfg.ride.take &&
      !S.upright
    )
      N.flight.askCircle(t);
    N.flight.reach(leg.reach);
    leg.spare = N.flight.spareTo(leg.field.x, leg.field.y, leg.field.z);
    const reaches = leg.reaches ? leg.spare > -12 : leg.spare > 0; // (a little slack, so that it does not flicker)
    if (reaches !== leg.reaches) {
      leg.reaches = reaches;
      if (reaches && leg.dist > 250 && N.phase === 'fly') N.sound('reach');
      N.emit('reach', { on: reaches });
    }
    const sights = N.route.sights || [];
    for (let i = 0; i < sights.length; i++) {
      const s = sights[i];
      if (leg.sights.includes(s) || s.seen === N.trip) continue;
      // near enough to see it: flown down to it, since from high up it is a speck (the balloon is in the air itself: near it there).
      // A glide that was sent to the cloud over it has it once it is at that cloud, however high it still is: the plan promised the
      // close look, and a short way there (the chapel's, on the last leg) cannot lose the height.
      const p = placeOf(s, i),
        flat = Math.hypot(p.x - S.pos.x, p.z - S.pos.z),
        sent = N.phase === 'fly' && t && t.sight === s && Math.hypot(t.x - S.pos.x, t.z - S.pos.z) < t.r * cfg.ride.take + cfg.sight.early,
        near =
          p === s
            ? flat < (s.r || cfg.sight.r) && (sent || S.pos.y - s.y < cfg.sight.high)
            : Math.hypot(flat, p.y - S.pos.y) < cfg.sight.r + 60;
      if (!near) continue;
      const seen = N.seenOf(N.route.key),
        fresh = !seen[s.key];
      if (N.phase === 'fly' && N.flight.following()) leg.look = { sight: s, t: 0, place: p, air: p !== s, fresh }; // the camera goes to it (view.js)
      s.seen = N.trip; // (once a trip)
      seen[s.key] = true;
      leg.sights.push(s);
      N.trip.sights++;
      N.keep();
      N.sound('sight', N.trip.sights);
      if (!leg.look) N.toast(fresh ? `${s.name} · new in your journal` : s.name); // (a close look names it at the foot of the screen)
      N.emit('sight', { sight: s, n: N.trip.sights, fresh });
    }
  }

  // Where sight s (the route's i-th) is now: its own place, or for one that drifts in the air (the balloon) where the effects have it.
  function placeOf(s, i) {
    const made = s.kind === 'balloon' && SW.scenicFx && SW.scenicFx.stage && SW.scenicFx.stage.sights[i];
    return made && made.group ? made.group.position : s;
  }

  /* ---------- Down ---------- */
  // app/main-loop.js: the glider has touched something. True: the mode has dealt with it.
  function touch() {
    if (!N.active) return false;
    if (N.phase !== 'fly' && N.phase !== 'climb' && N.phase !== 'plan') return true;
    const leg = N.leg,
      L = cfg.land,
      at = N.flight.setDown(crashCause),
      dist = Math.hypot(at.x - leg.field.x, at.z - leg.field.z),
      onField = at.kind === 'ground' && at.slope <= L.slope && dist <= L.field;
    leg.thermal = leg.target = null;
    leg.touch = { onField, dist, soft: at.soft, at, kind: at.kind };
    leg.look = null;
    leg.t = 0;
    N.setPhase('down');
    N.sound('land', onField && dist <= cfg.land.spot ? 1 : 0.5 * at.soft); // (the bright note is for a landing right on the spot)
    N.emit('touch', { onField, dist, soft: at.soft });
    return true;
  }
  // After the touchdown has been seen: the leg is flown, or a breeze carries the glider back up.
  function afterDown() {
    const leg = N.leg;
    if (leg.touch.onField) return arrive();
    leg.t = 0;
    N.setPhase('lift');
    N.sound('breeze');
    N.emit('lift', {});
  }
  // Back up: to the top of the cloud it came from, or to the open start.
  function afterLift() {
    const leg = N.leg;
    leg.touch = null;
    place(leg.last);
    dayOf(leg.def, leg.hour);
    wait(leg.last);
  }
  function arrive() {
    const leg = N.leg,
      T = N.trip,
      i = T.i,
      { dist } = leg.touch,
      closest = N.save.closest[T.route.key] || (N.save.closest[T.route.key] = []);
    leg.note = {
      field: leg.field.name,
      dist,
      spot: dist <= cfg.land.spot,
      clouds: leg.clouds,
      sights: leg.sights.map(s => s.name),
      secs: Math.round(leg.air),
      hour: leg.hour,
      closest: closest[i] == null || dist < closest[i]
    };
    if (leg.note.closest) closest[i] = dist;
    T.notes[i] = leg.note;
    N.save.under = i + 1 < T.route.legs.length ? { route: T.route.key, i: i + 1, notes: T.notes.slice() } : null;
    N.keep();
    leg.t = 0;
    N.setPhase('arrive');
    N.sound('arrive', leg.note.spot ? 1 : 1 - dist / cfg.land.field);
    N.emit('arrive', { leg, n: leg.n, dist, spot: leg.note.spot, clouds: leg.clouds, sights: leg.sights });
  }
  // From a leg's note: the next leg, or the day's page.
  function next() {
    const T = N.trip;
    if (!T || N.phase !== 'arrive') return;
    if (T.i + 1 < T.route.legs.length) return startLeg(T.i + 1);
    N.save.trips++;
    N.save.under = null;
    N.keep();
    state = 'scenic';
    N.setPhase('journal');
    N.sound('dayDone');
    N.sound('page');
    N.emit('dayEnd', { notes: T.notes });
  }
  // The leg again from its start.
  function again() {
    if (!N.trip) return;
    if (SW.autopilot.on()) SW.autopilot.stop();
    startLeg(N.trip.i);
  }

  /* ---------- The hooks ---------- */
  // A tap, Space or the controller's A (sim/launch.js, and flight.js for a tap while the glider circles). True: the mode has used it.
  let pressed = -1e9; // ms: when a finger or the mouse last went down on the picture
  window.addEventListener('pointerdown', () => (pressed = performance.now()), true);
  function tapped() {
    if (!N.active) return false;
    const leg = N.leg;
    if (!leg) return true;
    if (N.phase === 'flyover' && leg.t > cfg.flyover.skip) setOff();
    else if (N.phase === 'plan' && leg.t > 0.6 && performance.now() - pressed > 900)
      go(); // (not a tap on the open picture: it may have been meant for a mark)
    else if (N.phase === 'fly' && leg.canCircle) N.flight.askCircle(leg.inside);
    else if (N.phase === 'climb' && leg.t > 1.5) {
      // high enough: the look around from here
      N.flight.enough();
      topped(leg.thermal);
    } else if (N.phase === 'arrive' && leg.t > 1.2) next();
    return true;
  }
  // app/main-loop.js: every picture. dt: real s since the last one, gdt: game s, t: s since the page opened.
  function frame(dt, gdt, t) {
    if (!N.active) return;
    const leg = N.leg;
    N.air.frame(gdt || dt);
    if (leg) {
      leg.t += dt;
      if (leg.look) {
        // a close look at a sight: for its time, or until a hand takes the bar
        leg.look.t += dt;
        const air = N.phase === 'fly' || N.phase === 'climb';
        if (!air || leg.look.t > cfg.sight.look || (N.phase === 'fly' && !N.flight.following() && leg.look.t > cfg.sight.least))
          leg.look = null;
      }
      if (N.phase === 'plan') {
        look();
        planKeys();
        track(dt);
      } else if (N.phase === 'fly' || N.phase === 'climb') track(dt);
      else if (N.phase === 'down') {
        // the wing comes down from the flare by the game's landing animation (sim/landing.js), which goes by the pictures drawn: its
        // clock is kept up with the mode's own, so that the wing is down by the time the card comes, however few pictures were drawn
        if (S.landAnim && state === 'landed') S.landAnim.t = Math.max(S.landAnim.t, leg.t);
        if (leg.t >= (leg.touch.onField ? cfg.down.secs : cfg.down.off)) afterDown();
      } else if (N.phase === 'lift' && leg.t >= cfg.lift.secs) afterLift();
      if (N.phase === 'fly' || N.phase === 'climb' || N.phase === 'plan')
        N.sound('frame', {
          dt,
          height: S.agl,
          lift: S.lift,
          speed: S.v,
          hour: leg.hour,
          climb: N.phase === 'climb' && leg.thermal ? (S.pos.y - leg.from) / Math.max(1, leg.thermal.top - leg.from) : 0,
          home: 1 - Math.min(1, leg.dist / 900)
        });
    }
    N.emit('frame', { dt, gdt, t });
  }

  N.rules = { startTrip, startLeg, pick, setOff, aimAt, aimStep, go, next, again, leave, climbBegan, climbEnded, topped };
  N.touch = touch;
  N.tapped = tapped;
  N.frame = frame;
})();
