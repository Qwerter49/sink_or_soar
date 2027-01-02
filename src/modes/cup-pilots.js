/* The other pilots of the Jungfrau Cup and of the El Peñón Classic Race in the air (career mode, src/modes/career-alps.js, career-valle.js). The map has no ramp for them to queue at, so they are up when you
   launch, as at a big comp: circling in the lift by launch until the climb window ends. Then they set out and fly the day's course.
   How each one's day ends is known before (SW.careerAlps.others: goal and the time, or how far). They are flown to fit it, not simulated like the pilots of
   src/modes/rivals.js: glide toward the next turnpoint, circle up in a thermal of the map when the ground or the glide ahead asks for it, a little
   faster or slower to keep to their time; and land in goal, or on the nearest field where their day ends.
   They are seen on your first flight of a Cup day. Their gliders are those of rivals.js (R.list), under the Cup's names.
     frame(dt)   once a picture, dt in s of flight
     list        the pilots while they fly: [{ name, pos, how: 'wait' | 'glide' | 'climb' | 'land' | 'down', next }]
   To change how they fly: FLY.
   Uses: util/util.js; once the game runs: modes/career.js, modes/career-alps.js, modes/career-valle.js, modes/rivals.js, modes/xc.js, world/engine-world.js, world/cloud-base.js.
   Used by: app/main-loop.js. Test: tests/career-alps.cjs. */
(function () {
  'use strict';
  const { clamp, lerp } = SW.util,
    wrapPi = a => Math.atan2(Math.sin(a), Math.cos(a));
  const FLY = {
      step: 0.5, // s: the longest step
      glide: 10, // m forward for each m down
      v: [11, 21], // m/s: the slowest and the fastest glide
      circle: 12.5, // m/s in a circle...
      r: 65, // ...of this radius, m
      climb: [1.2, 4.5], // m/s up in a circle
      clear: 170, // m over the ground ahead that they want
      low: 230, // m over the ground under them: time to climb
      reach: 1500, // m: how far off a thermal is worth the way
      wait: 1800, // m from launch: the lift they wait in
      tag: 3000 // m: names are shown this near
    },
    G = 9.81;
  const list = [];
  let on = false,
    clock = 0; // s since your launch
  const S0 = () => SW.engine.world.start,
    ground = (x, z) => SW.engine.groundAt(x, z),
    ceiling = () => SW.cloudBase(SW.engine.world.key) - 130,
    far = (p, q) => Math.hypot(p.pos.x - q.x, p.pos.z - q.z);

  // The best thermal within `reach` of (x, z), or null. skip: the one just left
  function thermal(x, z, reach, skip) {
    let best = null,
      most = 0;
    for (const t of SW.engine.world.rivalThermals ? SW.engine.world.rivalThermals(SW.wind.t) : []) {
      const d = Math.hypot(t.x - x, t.z - z);
      if (d > reach || (skip && Math.hypot(t.x - skip.x, t.z - skip.z) < 300)) continue;
      const worth = t.w * (1 - 0.7 * (d / reach));
      if (worth > most) {
        most = worth;
        best = t;
      }
    }
    return best;
  }
  // A place to circle by (x, z) at height y: clear of the slope all round, or moved back over lower ground until it is
  function clearOf(x, z, y) {
    const c = { x, z };
    for (let n = 0; n < 12; n++) {
      let high = null,
        top = y - 45;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4,
          px = c.x + Math.cos(a) * (FLY.r + 60),
          pz = c.z + Math.sin(a) * (FLY.r + 60),
          g = ground(px, pz);
        if (g > top) {
          top = g;
          high = a;
        }
      }
      if (high === null) break;
      c.x -= Math.cos(high) * 90;
      c.z -= Math.sin(high) * 90;
    }
    return c;
  }
  // The course still to fly from p, m
  function toGo(p) {
    const X = SW.xc;
    let d = far(p, X.points[p.next]);
    for (let i = p.next + 1; i < X.points.length; i++) d += X.legs[i];
    return d;
  }
  // Height wanted to leave a climb for q: over all the ground on the way, by the glide it takes
  function need(p, q) {
    const d = far(p, q),
      n = Math.ceil(d / 250);
    let y = 0;
    for (let i = 0; i <= n; i++) {
      const k = i / Math.max(1, n);
      y = Math.max(y, ground(lerp(p.pos.x, q.x, k), lerp(p.pos.z, q.z, k)) + FLY.clear + (d * k) / FLY.glide);
      if (d * k > 5000) break; // (there is another climb on a long leg)
    }
    return Math.min(ceiling(), y + 80);
  }
  function climb(p, reach = FLY.reach) {
    const t = thermal(p.pos.x, p.pos.z, reach, p.left),
      q = clearOf(t ? t.x : p.pos.x, t ? t.z : p.pos.z, p.pos.y);
    p.how = 'climb';
    p.at = q;
    p.w = t ? t.w : 1.6;
    p.top = t ? t.top : p.pos.y; // m: how high it goes, and what the way ahead asks for
    p.want = ceiling();
    p.look = 0;
  }

  // The trip whose race is on (its rules), or undefined
  const race = s => [SW.careerAlps, SW.careerValle].find(t => t.cupOn(s));
  function begin() {
    const s = SW.career.look(),
      { cup } = race(s).of(s),
      R = SW.rivals,
      st = S0(),
      top = ground(st.x, st.z),
      day = SW.careerAlps.others(cup, cup.days.length);
    clock = 0;
    on = true;
    R.styleModels();
    const near = thermal(st.x, st.z, FLY.wait),
      back = 420; // m out from launch, when no thermal is near it
    day.slice(0, R.list.length).forEach((o, i) => {
      const y = Math.min(ceiling(), top + 170 + 45 * i),
        c = near || { x: st.x + (st.dx || 0) * back, z: st.z + (st.dz || 0) * back },
        at = clearOf(c.x + (i % 3) * 25, c.z + (i % 2) * 25, y),
        a = i * 2.4;
      const p = {
        ...o,
        i,
        r: R.list[i],
        how: 'wait',
        at,
        w: 1,
        next: 0,
        go: SW.xc.START_T + (i % 4) * 4, // s: sets out
        pos: new THREE.Vector3(at.x + Math.cos(a) * FLY.r, y, at.z + Math.sin(a) * FLY.r),
        yaw: wrapPi(Math.PI - a), // (along the circle)
        bank: 0,
        up: 0,
        v: FLY.circle,
        look: 0
      };
      if (!p.tag) {
        p.tag = tags[i] || (tags[i] = R.makeLabel(o.name));
        p.r.mesh.add(p.tag);
      }
      for (const c of p.r.mesh.children) if (c.isSprite) c.visible = false; // (their names at home)
      list.push(p);
    });
  }
  const tags = []; // by glider: the Cup's name tags, made once
  function stop() {
    if (!on) return;
    on = false;
    for (const p of list) {
      p.r.mesh.visible = false;
      for (const c of p.r.mesh.children) if (c.isSprite) c.visible = c !== p.tag;
    }
    list.length = 0;
  }

  // Where they come down: goal, or the nearest landing field in reach, or the low ground below them
  function field(p) {
    const X = SW.xc,
      w = SW.engine.world,
      agl = p.pos.y - ground(p.pos.x, p.pos.z);
    // (in reach, and no hill in the way)
    const open = q => {
      const drop = (p.pos.y - ground(q.x, q.z) - 60) / far(p, q);
      if (drop < 1.25 / FLY.glide) return false;
      for (let k = 0.1; k < 0.95; k += 0.05) {
        const y = p.pos.y - drop * k * far(p, q);
        if (ground(lerp(p.pos.x, q.x, k), lerp(p.pos.z, q.z, k)) > y) return false;
      }
      return true;
    };
    const spots = [X.points[X.points.length - 1], w.lz].filter(q => q && (far(p, q) < 300 || open(q)));
    let q = spots.sort((a, b) => far(p, a) - far(p, b))[0];
    if (!q) {
      let low = Infinity;
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8,
          d = Math.min(1500, agl * 4) * (i % 2 ? 1 : 0.5),
          c = { x: p.pos.x + Math.cos(a) * d, z: p.pos.z + Math.sin(a) * d },
          g = ground(c.x, c.z);
        if (g < low) {
          low = g;
          q = c;
        }
      }
    }
    // (side by side, not on one spot)
    return { x: q.x + ((p.i % 4) - 1.5) * 28, z: q.z + (Math.floor(p.i / 4) - 1) * 28 };
  }

  // One step: where they steer, how fast, up or down
  function step(p, h) {
    if (p.how === 'down') return;
    const X = SW.xc;
    let v = FLY.circle,
      vy,
      want = p.yaw;
    const circle = (c, up) => {
      const dx = p.pos.x - c.x,
        dz = p.pos.z - c.z,
        d = Math.hypot(dx, dz) || 1,
        out = clamp((d - FLY.r) / 90, -1, 1); // -1: at its middle, 1: far out, and then straight in
      // (forward is (-sin yaw, -cos yaw); round the middle it is across the line to it)
      const inward = Math.atan2(dx, dz);
      want = inward + (1 - out) * (Math.PI / 2);
      vy = d < FLY.r * 2.5 ? up : -v / FLY.glide;
    };
    const toward = q => (want = Math.atan2(p.pos.x - q.x, p.pos.z - q.z));
    if (p.how === 'wait') {
      circle(p.at, p.pos.y < ceiling() - 45 * (9 - p.i) ? 0.8 : 0);
      if (clock >= p.go) p.how = 'glide';
    } else if (p.how === 'climb' || p.how === 'glide') {
      const q = X.points[p.next],
        done = X.total - toGo(p),
        due = p.time ? X.START_T + p.time - clock : 0,
        left = toGo(p),
        // late or early: what is left of the way against what is left of their time
        hurry = p.time ? clamp(left / Math.max(60, due) / 8, 0.6, 1.6) : 1,
        early = p.time > 0 && left / 14 + 15 < due; // time in hand: they stay up in the lift, as one does before a long glide
      if (!p.time && done >= p.made * X.total) {
        p.how = 'land';
        p.to = field(p);
      } else if (p.how === 'climb') {
        circle(p.at, p.pos.y < Math.min(ceiling(), Math.max(p.top, p.want)) ? clamp(p.w * hurry, ...FLY.climb) : 0);
        if ((p.look -= h) <= 0) {
          p.look = 2;
          p.want = need(p, q);
          if (p.pos.y >= p.want && !early) {
            p.how = 'glide';
            p.left = p.at;
          }
        }
      } else {
        v = clamp(14.5 * hurry, ...FLY.v);
        toward(q);
        vy = -v / FLY.glide;
        if (far(p, q) < q.r) {
          if (++p.next >= X.points.length) {
            p.next--;
            p.how = 'land';
            p.to = field(p);
          } else p.left = null;
        } else if ((p.look -= h) <= 0) {
          p.look = 1;
          let ahead = 0; // the highest ground on the next kilometre, with the glide to it
          for (let d = 100; d <= 1100 && d < far(p, q); d += 125)
            ahead = Math.max(ahead, ground(p.pos.x - Math.sin(want) * d, p.pos.z - Math.cos(want) * d) + d / FLY.glide);
          const agl = p.pos.y - ground(p.pos.x, p.pos.z);
          if (p.pos.y < ahead + 90) climb(p, 900);
          else if (agl < FLY.low && far(p, q) > 1200) climb(p);
          else if (early && p.pos.y < ceiling() - 60) climb(p, 900);
          else if (p.pos.y < need(p, q) - 150 && thermal(p.pos.x, p.pos.z, 450, p.left)) climb(p, 450);
        }
      }
    }
    if (p.how === 'land') {
      const g = ground(p.pos.x, p.pos.z) + 2.7,
        agl = p.pos.y - g,
        d = far(p, p.to),
        gTo = ground(p.to.x, p.to.z) + 2.7;
      if (d < 260 && p.pos.y - gTo > 70) circle(p.to, p.pos.y - gTo > 500 ? -5 : -2.6);
      else {
        toward(p.to);
        vy = d < 60 ? -1.5 : -Math.max(0.5, Math.min(3, ((p.pos.y - gTo) * v) / d));
      }
      if (agl < 25) v = lerp(7, v, clamp(agl / 25, 0, 1));
      p.up = clamp(1 - (agl - 4) / 20, 0, 1);
      if (agl < 0.4 || (d < 12 && agl < 6)) {
        p.how = 'down';
        p.pos.y = g;
        p.up = 1;
        p.bank = 0;
        return;
      }
    }
    const off = wrapPi(want - p.yaw),
      rate = clamp(off * 1.2, -0.32, 0.32);
    p.yaw = wrapPi(p.yaw + rate * h);
    p.v = lerp(p.v, v, Math.min(1, h * 0.7));
    p.bank = lerp(p.bank, Math.atan((p.v * rate) / G), Math.min(1, h * 1.6));
    p.vy = lerp(p.vy || 0, vy, Math.min(1, h * 0.8));
    p.pos.x -= Math.sin(p.yaw) * p.v * h;
    p.pos.z -= Math.cos(p.yaw) * p.v * h;
    p.pos.y = Math.max(p.pos.y + p.vy * h, ground(p.pos.x, p.pos.z) + (p.how === 'land' ? 2.7 : 30)); // (never through the hill)
  }
  function show(p, dt) {
    const { mesh } = p.r,
      flying = p.how !== 'down';
    mesh.visible = true;
    mesh.position.copy(p.pos);
    mesh.rotation.set(flying ? 0.03 - 0.02 * (p.v - 13) : 0, p.yaw, p.bank, 'YXZ');
    p.tag.visible = camera.position.distanceTo(p.pos) < FLY.tag;
    if (dt) SW.rivals.posePilot(mesh, { up: p.up, speed: flying ? p.v : 0, push: false, ramp: false, flying }, dt);
  }

  // Is this a flight of the Cup, and the first of the day? (kept until the flight is left: your result is written down when you land)
  const wanted = () => {
    if (atSetup || ['menu', 'loading', 'analysis', 'replay', 'show'].includes(state) || !SW.career.on() || !SW.day.on) return false;
    const s = SW.career.look(),
      trip = race(s);
    return !!trip && trip.isSite(SW.engine.world.key) && !!SW.xc.task && (on || !trip.of(s).cup.best);
  };
  function frame(dt) {
    if (!wanted()) return stop();
    if (!on) begin();
    if (['launch', 'flying', 'finished', 'landed'].includes(state)) clock += dt;
    const n = Math.ceil(dt / FLY.step);
    for (const p of list) {
      for (let i = 0; i < n; i++) step(p, dt / n);
      show(p, dt);
    }
  }
  SW.cupPilots = { FLY, list, frame, stop };
})();
