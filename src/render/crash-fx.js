/* Crash animations and glider breakage. The flight sim and S.pos never see any of it. The tier start() returns is kept as S.crashTier
   (src/sim/scoring.js crash), which a competition reads: tiers 1 and 2 cost a day for repairs, tier 3 ends it (src/modes/comp.js).
   How hard the crash was (the impact speed into whatever was hit) picks what breaks:
     tier 0  under ~20 mph into the ground : nothing breaks (the old whack / stop)
     tier 1  ~20-31 mph                    : one tube snaps, a downtube (side hits, whacks) or the base tube (dropping in, nose-in)
     tier 2  ~31-45 mph                    : the control frame is destroyed: both downtubes and the base tube
     tier 3  ~45 mph and up                : everything: frame, kingpost, both wings fold, a wingtip and some tubes tear off and fall on their own
                                             (wreckAll), the hang strap lets go and the pilot is thrown
   A glider that falls far and hits hard at the bottom (HARD) is wrecked like that too, but that is only drawn: the damage that counts is the first hit's.
   The pilot's arms stay on in every crash: hands that can't hold the bar any more let go and swing loose (looseHand, drawn by glider-model.js poseArm).
   On
   ground to lie on no physics: every motion is a short canned curve. The wreck slides a few metres and settles nose-in on a wingtip; the clipped-in pilot
   swings a little on the strap and settles; a totaled glider's pilot flies a short arc, tumbling, and slides to a stop lying on the ground.
   Anywhere else (a cliff, a steep slope, a tree, a house, a cable) the wreck falls from where it hit until it comes to rest, and a thrown pilot falls
   beside it: render/crash-fall.js, started in fallStart. The crash camera frames the wreck (and a thrown pilot).
   A glider that breaks in the air (src/sim/breakup.js) is folded here as well: foldInAir() folds both wings up over the pilot, landFolded(soft) puts it down.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js, sim/flight-state.js, render/crash-fall.js, render/glider-model.js, audio/sound-engine.js, util/util.js, app/run-state.js, ui/hud.js,
     render/camera.js, input/input-state.js, THREE (three.js r128, loaded from index.html).
   Used by: app/run-state.js, sim/landing.js, sim/scoring.js, sim/breakup.js, render/camera.js, ui/menus.js, modes/highlights.js, app/main-loop.js.
*/
'use strict';
const CRASH = (() => {
  const TIER_V = [9, 14, 20]; // m/s of effective impact for tiers 1, 2, 3
  const GROUND_HIT = ['ground', 'whack', 'lawndart', 'balloon', 'belly', 'downtube'];
  // What every crash starts from (reset puts these back).
  const FRESH = {
    on: false,
    tier: 0,
    eff: 0,
    damage: '',
    wreck: null,
    thrown: null,
    swing: null,
    fold: null,
    fall: null,
    downAt: 0,
    looseAt: -1, // s: when the hands let go; -1: they hold
    all: false, // it is wrecked altogether (wreckAll)
    hitY: 0, // m: how high the fall began
    cam: false,
    t: 0
  };
  // cp / cf: the crash camera's place and what it looks at; pieces: the broken tubes; bits: what has torn off; geo: the player's own copy of the sail.
  const C = { ...FRESH, broke: [], pieces: [], bits: [], camInit: false, shake: 0, geo: null, cp: new V3(), cf: new V3() };
  const _a = new V3(),
    _b = new V3(),
    _c = new V3(),
    _n = new V3();

  // Which side took the hit: 1 right, -1 left, 0 neither (probes 2..5 are the wings, 7 / 8 the side checks: src/sim/collision.js).
  const sideOf = hit => ([2, 4, 8].includes(hit) ? 1 : [3, 5, 7].includes(hit) ? -1 : 0);
  const anySide = () => (Math.random() < 0.5 ? -1 : 1);

  /* ---------- how hard ---------- */
  function groundN(x, z, out) {
    const h = 1;
    return out.set(E.groundAt(x - h, z) - E.groundAt(x + h, z), 2 * h, E.groundAt(x, z - h) - E.groundAt(x, z + h)).normalize();
  }
  /* Effective impact speed: into the ground it is the speed into the slope plus part of the sliding speed (a whack at ~30 mph scores ~9-10);
       trees give a little, solid things none, cables mostly snag. */
  function impact(cause) {
    const v = S.vel,
      sp = v.length();
    if (GROUND_HIT.includes(cause)) {
      groundN(S.pos.x, S.pos.z, _n);
      const vn = Math.max(0, -v.dot(_n)),
        vt = Math.sqrt(Math.max(0, sp * sp - v.dot(_n) ** 2));
      return Math.hypot(vn, 0.7 * vt);
    }
    if (cause === 'tree') return 0.8 * sp;
    if (cause === 'cable') return 0.5 * sp;
    return sp; // buildings, pylons, stations
  }
  function tierOf(eff) {
    if (eff >= TIER_V[2]) return 3;
    if (eff >= TIER_V[1]) return 2;
    if (eff >= TIER_V[0]) return 1;
    return Math.random() < U.smooth(7.5, TIER_V[0], eff) ? 1 : 0; // the top of tier 0 can still snap a tube
  }

  /* ---------- breaking tubes ---------- */
  // Hide the tube and put two halves in its place, each hinged at its own end and kinked toward bend: the snap animates in updateParts.
  // The base tube breaks along its own curve (src/render/base-tube.js), the others are straight rods of radius r.
  function snap(tube, P, Qp, r, bend, angA, angB) {
    tube.visible = false;
    const curved = tube === FRAME.base && SW.baseTube,
      at = 0.38 + Math.random() * 0.24, // where it breaks, 0 .. 1 of the way from P to Qp
      M = curved ? curved.point(2 * at - 1, new V3()) : new V3().copy(P).lerp(Qp, at);
    for (const [end, ang] of [
      [P, angA],
      [Qp, angB]
    ]) {
      const piv = new THREE.Group(),
        d = new V3().subVectors(M, end);
      piv.position.copy(end);
      if (curved) {
        const half = end === P ? curved.piece(-1, 2 * at - 1) : curved.piece(2 * at - 1, 1);
        SW.wheels.onHalf(half, end === P ? -1 : 1);
        half.position.copy(end).negate(); // (its shape is in the rig's frame, the hinge stands at the corner)
        piv.add(half);
      } else piv.add(rod(new V3(), d, r, FRAME.mat));
      const ax = new V3().crossVectors(d.normalize(), bend).normalize();
      rig.add(piv);
      C.pieces.push({ piv, ax, ang, d: new V3().subVectors(M, end) });
    }
  }
  function updateParts() {
    const t = C.t,
      k = 1 - Math.exp(-t * 22) * Math.cos(t * 34); // a fast snap with a little spring
    for (const p of C.pieces) p.piv.quaternion.setFromAxisAngle(p.ax, p.ang * k);
  }
  function breakFrame(tier, hit) {
    const { A, BL, BR } = FRAME,
      big = tier >= 3 ? 1.6 : tier >= 2 ? 1.2 : 1,
      rnd = () => 0.75 + Math.random() * 0.5;
    // Break tube along from .. to: bend is the way it kinks (unit vector), angA / angB how far its two halves turn (rad).
    const down = sd => {
      const bend = new V3(sd * 0.45, 0.25, 1).normalize();
      snap(sd < 0 ? FRAME.dl : FRAME.dr, A, sd < 0 ? BL : BR, 0.045, bend, 0.55 * big * rnd(), -0.5 * big * rnd());
    };
    const base = () => snap(FRAME.base, BL, BR, 0.04, new V3(0, 0.55, 1).normalize(), 0.5 * big * rnd(), -0.45 * big * rnd());
    if (tier === 1) {
      // Side and wingtip hits (probes 2..5, the side checks 7/8) take a downtube on that side; a drop-in or a nose-in takes the base tube;
      // a whack is either.
      const side = sideOf(hit),
        dropIn = -S.vel.y > 0.8 * Math.hypot(S.vel.x, S.vel.z);
      if (crashCause !== 'downtube' && !side && (dropIn || Math.random() < 0.5)) {
        base();
        C.broke.push('base tube');
      } else {
        const sd = side || anySide();
        down(sd);
        C.broke.push(sd < 0 ? 'left downtube' : 'right downtube');
      }
      return;
    }
    // (what the first hit has snapped already stays as it is)
    if (FRAME.dl.visible) down(-1);
    if (FRAME.dr.visible) down(1);
    if (FRAME.base.visible) base();
    FRAME.wires.visible = false;
    C.broke.push('both downtubes', 'base tube');
  }

  /* ---------- folding the wing (tier 3) ---------- */
  // The player's sail gets its own copy of the geometry (rivals and the ghost share the original), folded about a broken leading edge.
  let SG = 5.3; // the sail geometry's half span, as built
  function setupFold(hit) {
    const sd = sideOf(hit) || anySide();
    fold([
      { sd, s0: 0.3 + Math.random() * 0.15, th: (100 + Math.random() * 40) * DEG },
      { sd: -sd, s0: 0.5 + Math.random() * 0.1, th: (50 + Math.random() * 30) * DEG },
      { sd: -sd, s0: 0.2 + Math.random() * 0.1, th: (25 + Math.random() * 25) * DEG }
    ]);
  }
  /* Where the leading edges break, from the tips in. sd: the side (1 right), s0: how far out (0 the keel .. 1 the tip), th: how far what is outside it folds
     up (rad). */
  const IN_AIR = side => [
    { sd: side, s0: 0.62, th: 38 * DEG },
    { sd: -side, s0: 0.55, th: 24 * DEG },
    { sd: side, s0: 0.13, th: 74 * DEG },
    { sd: -side, s0: 0.16, th: 61 * DEG }
  ];
  function fold(wings) {
    SG = Math.abs(sailBase[0]);
    C.fold = { k: 0, wings, seed: Math.random() * 100 };
    // the frame under a single surface wing folds with the cloth
    const A = SW.airframe.mesh;
    C.frame = A.visible ? { was: A.geometry, at: Float32Array.from(A.geometry.attributes.position.array) } : null;
    if (C.frame) A.geometry = A.geometry.clone();
    if (C.geo) C.geo.dispose();
    C.geo = sailGeo.clone(); // (each glider has another shape)
    C.geo.attributes.position.array.set(sailBase);
    sailMesh.geometry = C.geo;
    sailLocked = true;
  }
  function foldPoint(x, y, z, k, out) {
    for (const w of C.fold.wings) {
      const u = x / SG;
      if (u * w.sd <= w.s0) continue;
      const hx = w.sd * w.s0 * SG,
        hy = -0.16 * w.s0 * w.s0,
        rx = x - hx,
        ry = y - hy,
        a = w.sd * w.th * k;
      x = hx + rx * Math.cos(a) - ry * Math.sin(a);
      y = hy + rx * Math.sin(a) + ry * Math.cos(a);
      z += Math.abs(rx) * 0.25 * Math.sin(w.th * k);
    }
    return out.set(x, y, z);
  }
  function updateFold(dt) {
    const F = C.fold;
    if (!F || F.k >= 1) return;
    F.k = Math.min(1, F.k + dt / 0.45);
    const k = U.smooth(0, 1, F.k),
      P = C.geo.attributes.position.array;
    for (let i = 0; i < P.length; i += 3) {
      const n = Math.sin(i * 12.9898 + F.seed) * 43758.5453,
        crumple = (n - Math.floor(n) - 0.5) * 0.22 * k;
      foldPoint(sailBase[i], sailBase[i + 1] + crumple, sailBase[i + 2], k, _c);
      P[i] = _c.x;
      P[i + 1] = _c.y;
      P[i + 2] = _c.z;
    }
    C.geo.attributes.position.needsUpdate = true;
    C.geo.computeVertexNormals();
    if (C.frame) {
      const { at } = C.frame,
        G = SW.airframe.mesh.geometry,
        Q = G.attributes.position.array;
      for (let i = 0; i < Q.length; i += 3) foldPoint(at[i], at[i + 1], at[i + 2], k, _c).toArray(Q, i);
      G.attributes.position.needsUpdate = true;
      G.computeVertexNormals();
    }
  }

  /* ---------- torn off (tier 3, and the bottom of a long fall) ---------- */
  const HARD = { into: 9, drop: 20 }, // m/s into the ground after m of falling: that wrecks the whole glider
    TORN = 0.7; // 0 the keel .. 1 the tip: where a wingtip tears off
  // Something that falls on its own from now on. pts: its ends, in its own frame; air, k2: as render/crash-fall.js body; own: its shapes are its own
  function letFall(mesh, pts, air, k2, own) {
    const any = k => (Math.random() - 0.5) * k,
      v = new V3().copy(C.fall ? C.fall.v : S.vel).multiplyScalar(0.55);
    v.add(_a.set(any(6), 1.5 + Math.random() * 2.5, any(6)));
    const fall = SW.crashFall.body({ pts, k2, air, most: 9 }).start(mesh.position, mesh.quaternion, v, _a.set(any(9), any(9), any(9)));
    C.bits.push({ mesh, fall, own });
  }
  function bitsUpdate(dt) {
    for (const { mesh, fall } of C.bits) {
      fall.step(dt);
      mesh.position.copy(fall.p);
      mesh.quaternion.copy(fall.q);
    }
  }
  // Takes what lies beyond TORN on side sd out of geo and returns it as a shape of its own, in metres round mid. flat: where geo's points were unfolded
  function tipOf(geo, sd, flat, mid) {
    const from = geo.index ? Array.from(geo.index.array) : Array.from({ length: geo.attributes.position.count }, (_, i) => i),
      stays = [],
      goes = [];
    for (let i = 0; i < from.length; i += 3) {
      const t = from.slice(i, i + 3);
      (t.every(k => (flat[3 * k] / SG) * sd > TORN) ? goes : stays).push(...t);
    }
    if (!goes.length) return null;
    geo.setIndex(stays);
    const tip = geo.clone().setIndex(goes),
      P = tip.attributes.position.array,
      { x, y, z } = rig.scale;
    for (let i = 0; i < P.length; i += 3) {
      P[i] = flat[i] * x - mid.x;
      P[i + 1] = flat[i + 1] * y - mid.y;
      P[i + 2] = flat[i + 2] * z - mid.z;
    }
    return tip;
  }
  // From the glider's frame into the scene
  const release = (o, at) => {
    o.position.copy(at).add(rig.position).applyQuaternion(glider.quaternion).add(glider.position);
    o.quaternion.copy(glider.quaternion);
    scene.add(o);
  };
  // A wingtip, the kingpost and two halves of the tubes come off
  function tearOff(hit) {
    glider.updateMatrixWorld(true);
    const sd = sideOf(hit) || C.fold.wings[0].sd,
      mid = new V3(sd * 0.85 * SG * rig.scale.x, 0, 1.1 * rig.scale.z),
      tip = new THREE.Group(),
      shapes = [[C.geo, sailBase, sailMesh]];
    if (C.frame) shapes.push([SW.airframe.mesh.geometry, C.frame.at, SW.airframe.mesh]);
    for (const [geo, flat, like] of shapes) {
      const part = tipOf(geo, sd, flat, mid);
      if (!part) continue;
      const m = new THREE.Mesh(part, like.material);
      m.castShadow = true;
      m.frustumCulled = false; // (its bounds are still the whole wing's)
      tip.add(m);
    }
    release(tip, mid);
    const x = 0.15 * SG * rig.scale.x;
    letFall(tip, [new V3(-x, 0, -0.7), new V3(x, 0, 0.3), new V3(-x, 0, 0.5), new V3(0, 0.1, 0)], [8, 16, 13], 0.5, true);
    if (FRAME.king.visible) {
      FRAME.king.visible = false;
      const post = new THREE.Group(),
        top = new V3(0, KING_TOP.y - 0.12, 0);
      post.add(rod(new V3(), top, 0.03, FRAME.mat));
      release(post, _b.set(0, 0.12, KING_TOP.z * rig.scale.z));
      letFall(post, [new V3(), top], [30, 30, 30], 0.12, true);
    }
    for (const i of [C.pieces.length - 1, 0]) {
      const [p] = C.pieces.splice(i, 1);
      if (!p) continue;
      scene.attach(p.piv);
      letFall(p.piv, [new V3(), p.d], [30, 30, 30], 0.15, false);
    }
  }
  // All of it, once: at the first hit (tier 3), at the bottom of a long fall, or when a glider that broke in the air comes down
  function wreckAll(hit) {
    if (C.all) return;
    C.all = true;
    if (!C.fold) setupFold(hit);
    tearOff(hit);
  }

  /* ---------- the pilot's arms ---------- */
  const LOOSE_S = 0.25, // s: from the bar to hanging loose
    ARM_R = 0.56, // m: from the shoulder to a loose hand (the whole arm is 0.65)
    flop = { at: new V3(0, -1, 0), v: new V3() }, // the way loose arms are pulled, in the scene, late and swinging
    afar = { position: new V3(), quaternion: new Q() };
  // Your body as the arms need it, in the glider's frame: also when it has been thrown off
  function pilotBody() {
    if (body.parent === glider) return body;
    const back = _sq.copy(glider.quaternion).conjugate();
    afar.position.copy(body.position).sub(glider.position).applyQuaternion(back);
    afar.quaternion.copy(back).multiply(body.quaternion);
    return afar;
  }
  function letGo() {
    if (!C.on || C.looseAt >= 0) return;
    C.looseAt = C.t;
    flop.at.set(0, -1, 0);
    flop.v.copy(S.vel).multiplyScalar(0.3);
  }
  const looseNow = () => (C.on && C.looseAt >= 0 ? Math.min(1, (C.t - C.looseAt) / LOOSE_S + 0.01) : 0);
  function armsUpdate(dt) {
    if (C.looseAt < 0) return;
    const F = C.thrown ? C.thrown.fall || (C.thrown.air ? C.thrown : null) : C.fall,
      pull = _b.set(0, -1, 0);
    if (F && !F.rest) pull.addScaledVector(F.v, -0.12); // (falling, they trail behind)
    for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 1 / 120) {
      const h = Math.min(1 / 120, left);
      flop.v.addScaledVector(_c.subVectors(pull, flop.at), 40 * h).multiplyScalar(Math.exp(-4 * h));
      flop.at.addScaledVector(flop.v, h);
    }
  }
  /* Where the hand on side sd of the body b is once it has let go: out to the side, one arm up and one down, and from there the way they are pulled; never
     in the ground. hand comes in as the place on the bar. All in the glider's frame. */
  function looseHand(sd, b, shoulder, hand) {
    const back = _sq.copy(glider.quaternion).conjugate(),
      to = _a.set(sd * 0.8, -0.1, sd > 0 ? -0.55 : 0.5).applyQuaternion(b.quaternion);
    to.addScaledVector(_b.copy(flop.at).applyQuaternion(back), 0.7).setLength(ARM_R).add(shoulder);
    hand.lerp(to, U.smooth(0, 1, looseNow()));
    const w = _b.copy(hand).applyQuaternion(glider.quaternion).add(glider.position),
      under = E.groundAt(w.x, w.z) + 0.08 - w.y;
    if (under > 0 && under < 1) {
      w.y += under;
      hand.copy(w.sub(glider.position).applyQuaternion(back));
    }
    const arm = _b.subVectors(hand, shoulder);
    if (arm.length() > ARM_R * 1.1) hand.copy(shoulder).add(arm.setLength(ARM_R * 1.1)); // (an arm is as long as it is)
  }

  /* ---------- dust / leaves ---------- */
  let dustTex = null;
  const puffs = [];
  function puff(at, strength, color) {
    if (!dustTex)
      dustTex = E.canvasTex(
        64,
        64,
        (g, w) => {
          const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
          gr.addColorStop(0, 'rgba(255,255,255,1)');
          gr.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = gr;
          g.fillRect(0, 0, w, w);
        },
        true
      );
    const n = Math.round(4 + 10 * strength);
    for (let i = 0; i < n; i++) {
      let p = puffs.find(q => !q.live);
      if (!p) {
        if (puffs.length >= 48) break;
        p = { s: new THREE.Sprite(new THREE.SpriteMaterial({ map: dustTex, transparent: true, depthWrite: false })), v: new V3() };
        scene.add(p.s);
        puffs.push(p);
      }
      const a = Math.random() * Math.PI * 2,
        sp = (1.5 + Math.random() * 4) * (0.5 + strength);
      p.live = true;
      p.t = 0;
      p.life = 1.2 + Math.random() * 1.2;
      p.size = 0.8 + Math.random() * 1.2 * (0.5 + strength);
      p.s.position.copy(at);
      p.s.position.y = Math.max(p.s.position.y - 1, E.groundAt(at.x, at.z) + 0.3);
      p.v.set(Math.cos(a) * sp, 0.6 + Math.random() * 2 * strength, Math.sin(a) * sp);
      p.s.material.color.copy(lin(color || 0x9c8463));
      p.s.visible = true;
    }
  }
  function updatePuffs(dt) {
    for (const p of puffs) {
      if (!p.live) continue;
      p.t += dt;
      const k = p.t / p.life;
      if (k >= 1) {
        p.live = false;
        p.s.visible = false;
        continue;
      }
      p.s.position.addScaledVector(p.v, dt);
      p.v.multiplyScalar(Math.exp(-dt * 2.2));
      p.v.y -= 0.3 * dt;
      const sz = p.size * (1 + 3 * k);
      p.s.scale.set(sz, sz, 1);
      p.s.material.opacity = 0.55 * (1 - k) * (1 - k);
    }
  }

  /* ---------- canned motions ---------- */
  const DOWN = new V3(0, -1, 0),
    _sq = new Q(),
    _e = new THREE.Euler();
  const ease = k => 1 - (1 - k) ** 3;
  let strap0 = null;
  // The wreck on the ground: slides along its track and settles nose-in, rolled onto the wingtip that hit (or a random one), in ~0.7 s.
  function wreckStart(tier, hit, ground = true) {
    const yaw = Math.atan2(-S.vdir.x, -S.vdir.z),
      hl = Math.hypot(S.vel.x, S.vel.z),
      side = sideOf(hit) || anySide();
    const slide = Math.min(1.5 + hl * 0.15, tier >= 2 ? 6 : 4),
      dx = hl > 0.1 ? S.vel.x / hl : -Math.sin(yaw),
      dz = hl > 0.1 ? S.vel.z / hl : -Math.cos(yaw);
    const x1 = S.pos.x + dx * slide,
      z1 = S.pos.z + dz * slide;
    if (!ground || !SW.crashFall.lies(S.pos, _a.set(x1, 0, z1))) return fallStart(tier, side);
    _e.set((tier >= 2 ? -24 : -16) * DEG, yaw + side * (8 + Math.random() * 10) * DEG, side * (tier >= 3 ? 38 : 24) * DEG, 'YXZ');
    C.wreck = {
      p0: S.pos.clone(),
      q0: S.q.clone(),
      p1: new V3(x1, E.groundAt(x1, z1) + (tier >= 2 ? 1.35 : 1.7), z1),
      q1: new Q().setFromEuler(_e),
      k: 0,
      p: S.pos.clone(),
      q: S.q.clone(),
      dur: 0.7
    };
    SW.launchFall.wreck(C.wreck); // (a launch that went wrong: from the pose its fall ended in, src/render/launch-fall.js)
  }
  /* Up in the air, or where it is too steep to lie: the wreck bounces off what it hit and falls (render/crash-fall.js). side: the wing that hit. */
  function fallStart(tier, side) {
    const T = S.trouble, // (a launch that went wrong falls on from the pose it is drawn in)
      p = T ? glider.position : S.pos,
      q = T ? glider.quaternion : S.q,
      away = SW.crashFall.out(p, _b),
      v = _a.copy(S.vel),
      into = -v.dot(away),
      hard = clamp(into, 0, 25);
    if (into > 0) v.addScaledVector(away, into * 1.15); // off the wall, not through it
    v.addScaledVector(away, 1.5);
    v.y = Math.min(v.y, 1);
    // it turns about the wing that hit and nose down, more after a hard hit
    _c.set(
      -0.5 - 0.8 * Math.random() - 0.04 * hard,
      side * (0.6 + 0.04 * hard),
      -side * (0.3 + 0.6 * Math.random() + 0.04 * hard)
    ).applyQuaternion(q);
    C.fall = SW.crashFall.glider(tier).start(p, q, v, _c);
    C.wreck = { p: C.fall.p, q: C.fall.q, k: 1 };
    C.hitY = p.y;
    letGo();
  }
  let loudAt = 0;
  // Something of the wreck struck or rubs along something at `at`, `into` m/s hard.
  function struckAt(at, into, along) {
    if (C.t < loudAt) return;
    if (into > 2.5) {
      loudAt = C.t + 0.3;
      puff(at, Math.min(0.8, into / 14));
      if (SW.audio.crunch) SW.audio.crunch(Math.min(0.8, into / 16), into > 7 ? 1 : 0);
    } else if (along > 2) {
      loudAt = C.t + 0.18;
      puff(at, 0.05);
      if (SW.audio.scrape) SW.audio.scrape(0.5);
    }
  }
  const leavesAt = at => puff(at, 0.2, 0x4f6b2f);
  let bottom = false; // it has just hit the ground hard after a long fall
  function wreckHits(at, into, along) {
    bottom = bottom || (into > HARD.into && C.hitY - at.y > HARD.drop);
    struckAt(at, into, along);
  }
  function fallUpdate(dt) {
    bottom = false;
    C.fall.step(dt, wreckHits, leavesAt);
    if (bottom && !C.all && SW.career.worst() >= 3) {
      breakFrame(2, 0);
      wreckAll(0);
      for (const a of C.fall.pts) if (Math.abs(a.x) > 3) a.set(a.x * 0.6, 1.2, a.z * 0.7); // (the wings fold)
      if (SW.audio.crunch) SW.audio.crunch(1, 4);
    }
    if (C.fall.rest && !C.downAt) C.downAt = C.t;
  }
  function wreckUpdate(dt) {
    const W = C.wreck;
    if (C.fall) return fallUpdate(dt);
    if (!W || W.k >= 1) return;
    W.k = Math.min(1, W.k + dt / W.dur);
    const k = ease(W.k);
    W.p.lerpVectors(W.p0, W.p1, k);
    W.p.y += Math.sin(W.k * Math.PI) * 0.6; // a little hop as it digs in
    W.q.copy(W.q0).slerp(W.q1, k);
    if (W.k >= 1) puff(W.p, 0.4);
  }
  // The clipped-in pilot: swings forward (the way the glider was going) up to ~35 degrees on the strap and settles, damped, in ~2 s.
  function swingStart(eff) {
    _sq.copy(glider.quaternion).conjugate();
    const dir = _a.copy(S.vel).applyQuaternion(_sq);
    dir.y = 0;
    if (dir.lengthSq() < 1e-4) dir.set(0, 0, -1);
    dir.normalize();
    C.swing = { ax: new V3().crossVectors(DOWN, dir).normalize(), amp: Math.min(35, 6 + eff * 2) * DEG, t: 0 };
    if (!strap0 && strap) strap0 = { p: strap.position.clone(), q: strap.quaternion.clone() };
  }
  function swingUpdate(dt) {
    const W = C.swing;
    if (!W) return;
    W.t += dt;
    if (C.fall) return dangle(dt);
    const a = W.amp * Math.exp(-W.t * 1.6) * Math.sin(W.t * 4.5);
    _sq.setFromAxisAngle(W.ax, -a);
    body.quaternion.premultiply(_sq);
    body.position.applyQuaternion(_sq);
    if (strap && strap0) {
      strap.position.copy(strap0.p).applyQuaternion(_sq);
      strap.quaternion.copy(strap0.q).premultiply(_sq);
    }
    if (C.wreck) {
      // on the ground the pilot lies on it, never under it
      glider.updateMatrixWorld(true);
      body.getWorldPosition(_c);
      const lift = E.groundAt(_c.x, _c.z) + 0.32 - _c.y;
      if (lift > 0) body.position.add(_a.set(0, lift, 0).applyQuaternion(_sq.copy(glider.quaternion).conjugate()));
    }
  }
  /* The clipped-in pilot of a falling glider: hangs from the strap toward where down is now, late and swinging; on a glider that lies on its back the
     sail is in the way (SWING_MOST). */
  const SWING_MOST = 78 * DEG;
  function dangle(dt) {
    const W = C.swing,
      inv = _sq.copy(glider.quaternion).conjugate(),
      down = _b.set(0, -1, 0).applyQuaternion(inv);
    W.at ||= new V3(0, -1, 0);
    W.go ||= new V3();
    for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 1 / 120) {
      const h = Math.min(1 / 120, left);
      W.go.addScaledVector(_c.subVectors(down, W.at), 14 * h).multiplyScalar(Math.exp(-2.5 * h));
      W.at.addScaledVector(W.go, h);
    }
    const level = Math.hypot(W.at.x, W.at.z),
      off = Math.min(Math.atan2(level, -W.at.y), SWING_MOST);
    if (level > 1e-3) {
      _sq.setFromAxisAngle(_a.set(-W.at.z / level, 0, W.at.x / level), off);
      body.quaternion.premultiply(_sq);
      body.position.applyQuaternion(_sq);
      if (strap && strap0) {
        strap.position.copy(strap0.p).applyQuaternion(_sq);
        strap.quaternion.copy(strap0.q).premultiply(_sq);
      }
    }
    // on the ground the pilot lies on it, head, hips and feet
    let up = 0;
    for (const z of [-0.75, 0, 0.9]) {
      _c.set(0, 0, z).applyQuaternion(body.quaternion).add(body.position).applyQuaternion(glider.quaternion).add(glider.position);
      const under = E.groundAt(_c.x, _c.z) + 0.3 - _c.y;
      if (under < 3) up = Math.max(up, under); // (more: beside a cliff, not under the ground)
    }
    if (up > 0) body.position.add(_a.set(0, up, 0).applyQuaternion(_sq.copy(glider.quaternion).conjugate()));
  }
  // A totaled glider's pilot: a short ballistic arc (fixed tumble), then a slide to a stop, lying on the ground.
  function throwStart() {
    glider.updateMatrixWorld(true);
    const p = body.getWorldPosition(new V3()),
      q = body.getWorldQuaternion(new Q());
    scene.attach(body);
    body.visible = true;
    const hl = Math.hypot(S.vel.x, S.vel.z),
      dx = hl > 0.1 ? S.vel.x / hl : -S.vdir.x,
      dz = hl > 0.1 ? S.vel.z / hl : -S.vdir.z;
    const yaw = Math.atan2(-dx, -dz);
    C.thrown = {
      p,
      q,
      v: new V3(dx * Math.min(hl * 0.6, 16), 3 + Math.random() * 2, dz * Math.min(hl * 0.6, 16)),
      spin: 6 + Math.random() * 4,
      ax: new V3(-dz, 0, dx),
      air: true,
      t: 0,
      rest: new Q().setFromEuler(_e.set(0, yaw + (Math.random() - 0.5), anySide() * 80 * DEG, 'YXZ'))
    };
    if (!C.fall) return;
    // beside the falling glider: off the wall with it, a little ahead
    const T = C.thrown;
    T.v.copy(C.fall.v).multiplyScalar(0.8).y += 2;
    T.fall = SW.crashFall.pilot().start(p, q, T.v, _a.copy(T.ax).multiplyScalar(T.spin * 0.5));
  }
  function throwUpdate(dt) {
    const T = C.thrown;
    if (!T) return;
    T.t += dt;
    if (T.fall) {
      T.fall.step(dt, struckAt, leavesAt);
      T.p.copy(T.fall.p);
      T.q.copy(T.fall.q);
      body.position.copy(T.p);
      body.quaternion.copy(T.q);
      return;
    }
    if (T.air) {
      T.v.y -= G * dt;
      T.p.addScaledVector(T.v, dt);
      T.q.premultiply(_sq.setFromAxisAngle(T.ax, T.spin * dt));
      const g = E.groundAt(T.p.x, T.p.z) + 0.3;
      if (T.p.y <= g && T.v.y < 0) {
        T.p.y = g;
        T.air = false;
        T.v.y = 0;
        T.q1 = T.q.clone();
        T.k = 0;
        puff(T.p, 0.5);
        if (SW.audio.crunch) SW.audio.crunch(0.4, 0);
      }
    } else if (T.k < 1) {
      T.k = Math.min(1, T.k + dt / 0.9);
      const f = Math.exp(-dt * 3.5);
      T.v.x *= f;
      T.v.z *= f;
      T.p.x += T.v.x * dt;
      T.p.z += T.v.z * dt;
      T.p.y = E.groundAt(T.p.x, T.p.z) + 0.3;
      T.q.copy(T.q1).slerp(T.rest, ease(T.k));
    }
    body.position.copy(T.p);
    body.quaternion.copy(T.q);
  }
  // Draw everything once at load (off to the side, invisible to the player) so the first crash has no shader or texture upload hitch.
  let warm = false;
  function prewarm() {
    warm = true;
    try {
      puff(camera.position, 1);
      const r = E.renderer;
      for (const p of puffs) {
        p.s.visible = true;
        p.s.material.opacity = 0;
      }
      if (r && r.compile) r.compile(scene, camera);
      for (const p of puffs) {
        p.live = false;
        p.s.visible = false;
      }
    } catch (e) {
      /* not ready yet: the first crash pays for it */
    }
  }

  /* ---------- broken in the air (src/sim/breakup.js) ---------- */
  // The wing with both sides folded up. side: the one that goes first and farthest (1 right, -1 left)
  function foldInAir(side) {
    Object.assign(C, { on: true, tier: 3, broke: [], t: 0, damage: '' });
    const { A, BL, BR } = FRAME,
      kink = new V3(side * 0.45, 0.25, 1).normalize();
    snap(side < 0 ? FRAME.dl : FRAME.dr, A, side < 0 ? BL : BR, 0.045, kink, 0.5, -0.45);
    FRAME.wires.visible = false; // (they go slack)
    fold(IN_AIR(side));
    if (SW.audio.crunch) SW.audio.crunch(1, 4);
  }
  // It is down. soft: under the parachute, the pilot stands and the broken wing comes to rest over them; else it goes in
  function landFolded(soft) {
    if (soft) {
      puff(S.pos, 0.15);
      return;
    }
    const eff = S.vel.length();
    C.shake = 1;
    wreckStart(3, 0);
    swingStart(eff);
    letGo();
    wreckAll(0);
    puff(S.pos, 1);
    if (SW.audio.crunch) SW.audio.crunch(1, 3);
    showWhack(SW.career.worst() < SW.career.TOTAL ? 'CRASHED!' : 'TOTALED!');
  }

  /* ---------- start / update / reset ---------- */
  function start() {
    const struck = SW.launchTrouble.struck(); // what a blown launch ended on, '' if it costs nothing (src/sim/launch-trouble.js)
    if (C.on || !(S.airT > 0)) return 0;
    if (/^launch/.test(crashCause) && !struck) {
      fallFree();
      return 0;
    }
    const cause = struck || crashCause,
      eff = impact(cause),
      // (at the training hills never more than a bent downtube: src/sim/hill-flight.js. In career mode a tree always breaks something: src/modes/career.js)
      rolled = cause === 'downtube' ? 1 : cause === 'tree' && SW.career.on() ? SW.career.treeTier(S.vel.length()) : tierOf(eff),
      tier = Math.min(Math.max(rolled, struck ? SW.launchTrouble.tier() : 0), SW.career.worst()),
      ground = GROUND_HIT.includes(cause),
      hit = S.hitProbe || 0;
    if (!S.trouble) {
      // (where the flight ended, not where it was last drawn: what comes off starts from there)
      glider.position.copy(S.pos);
      glider.quaternion.copy(S.q);
    }
    Object.assign(C, { on: true, tier, eff, broke: [], t: 0, shake: Math.min(1, eff / 18), camInit: false });
    if (tier >= 1) breakFrame(tier, hit);
    if (tier >= 3) setupFold(hit);
    // On the ground the wreck slides and settles; the whack and the lawn dart keep their own nose-in animation unless the frame went too.
    const lies = ground && SW.crashFall.lies(S.pos, S.pos),
      settle = !lies || tier >= 2 || !['whack', 'lawndart'].includes(cause);
    if (settle) {
      S.landAnim = null;
      S.noseUp = 0;
      wreckStart(tier, hit, ground);
    }
    if (tier >= 3) wreckAll(hit);
    if (tier >= 2) letGo(); // (no bar left to hold)
    if (tier >= 3) throwStart();
    else swingStart(eff); // the pilot: thrown clear of a totaled glider, else a swing on the strap
    C.cam = settle || tier >= 3;
    puff(S.pos, Math.min(1, eff / 20), cause === 'tree' ? 0x4f6b2f : ground ? 0x9c8463 : 0x8a8a8a);
    if (SW.audio.crunch) SW.audio.crunch(Math.min(1, eff / 18), tier ? tier + 1 : 0);
    C.damage =
      tier >= 3
        ? 'The glider is destroyed and the pilot was thrown from it.'
        : tier === 2
          ? 'Broke both downtubes and the base tube.'
          : tier === 1
            ? `Snapped the ${C.broke[0]}.`
            : '';
    if (tier >= 3) showWhack('TOTALED!');
    else if (cause === 'downtube') showFlash('BENT DOWNTUBE!', 'bad');
    else if (tier >= 1) showFlash(tier === 2 ? 'CONTROL FRAME DESTROYED' : `${C.broke[0].toUpperCase()} SNAPPED`, 'bad');
    return tier;
  }
  /* A launch that is lost and breaks nothing: nothing is said, but off the launch it falls on all the same. (At the launch itself it stays, as
     render/launch-fall.js has it.) */
  function fallFree() {
    if (SW.crashFall.lies(S.pos, S.pos)) return;
    Object.assign(C, { on: true, tier: 0, eff: impact('ground'), broke: [], t: 0, shake: 0.3, camInit: false, cam: true });
    wreckStart(0, S.hitProbe || 0);
    swingStart(C.eff);
    puff(S.pos, 0.4);
    if (SW.audio.crunch) SW.audio.crunch(0.4, 0);
  }
  // Every frame, after the flight pose (main-loop.js): the wreck and the thrown pilot replace the glider's and the pilot's pose.
  function step(dt) {
    if (!C.on) return;
    C.t += dt;
    updateParts();
    updateFold(dt);
    updatePuffs(dt);
    if (C.wreck) {
      wreckUpdate(dt);
      glider.position.copy(C.wreck.p);
      glider.quaternion.copy(C.wreck.q);
    }
    swingUpdate(dt);
    throwUpdate(dt);
    bitsUpdate(dt);
    armsUpdate(dt);
  }
  // After the pilot's arms are posed (updatePilot): a thrown pilot has left the strap.
  function post() {
    if (!C.on || !C.thrown) return;
    if (strap) strap.visible = false;
    body.visible = !(
      typeof camMode !== 'undefined' &&
      camMode === 'helmet' &&
      !camOn() &&
      !['watch', 'replay', 'analysis'].includes(state)
    );
    showArms(body.visible);
  }
  const camOn = () => C.on && C.cam && (state === 'crashed' || state === 'landed');
  // The crash camera: eases back to frame the wreck (and the thrown pilot), shaking with the impact; dragging looks around it.
  function camera3(dt) {
    if (C.fall) return SW.crashFall.view(dt, C.fall, camera);
    const W = C.wreck ? C.wreck.p : S.pos;
    _a.copy(W);
    let span = 0;
    if (C.thrown) {
      span = W.distanceTo(C.thrown.p);
      _a.lerp(C.thrown.p, 0.5);
    }
    if (!C.camInit) {
      // start from where the view was; if it was far off (a crash the moment the run started), from behind the crash
      C.camInit = true;
      C.cp.copy(camera.position);
      C.cf.copy(_a);
      if (C.cp.distanceTo(_a) > 60)
        C.cp
          .copy(_a)
          .addScaledVector(_b.set(S.vdir.x, 0, S.vdir.z).normalize(), -12)
          .setY(_a.y + 4);
    }
    C.cf.lerp(_a, 1 - Math.exp(-dt * 4));
    const R = 8.5 + 0.6 * Math.min(span, 40);
    _b.set(C.cp.x - C.cf.x, 0, C.cp.z - C.cf.z);
    if (_b.lengthSq() < 1e-4) _b.set(-S.vdir.x, 0, -S.vdir.z);
    _b.normalize();
    const yw = camLook.yawS || 0;
    if (yw) _b.applyAxisAngle(AY, -yw * dt * 2);
    _c.copy(C.cf).addScaledVector(_b, R);
    _c.y = C.cf.y + 4 + 0.25 * R;
    C.cp.lerp(_c, 1 - Math.exp(-dt * 1.8));
    const gh = E.groundAt(C.cp.x, C.cp.z) + 1.5;
    if (C.cp.y < gh) C.cp.y = gh;
    const sh = C.shake * Math.exp(-C.t * 4) * 0.7;
    camera.position.copy(C.cp);
    camera.position.x += (Math.random() - 0.5) * sh;
    camera.position.y += (Math.random() - 0.5) * sh;
    camera.up.set(0, 1, 0);
    camera.lookAt(C.cf);
    easeFov(60, dt); // (src/render/camera.js)
  }
  function reset() {
    for (const p of C.pieces) rig.remove(p.piv);
    C.pieces = [];
    for (const { mesh, own } of C.bits) {
      scene.remove(mesh);
      if (own) for (const m of mesh.children) m.geometry.dispose();
    }
    C.bits = [];
    FRAME.king.visible = !TOPLESS[GL.key];
    FRAME.dl.visible = FRAME.dr.visible = FRAME.base.visible = FRAME.wires.visible = true;
    if (sailLocked) {
      sailMesh.geometry = sailGeo;
      sailLocked = false;
      if (C.frame) {
        SW.airframe.mesh.geometry.dispose();
        SW.airframe.mesh.geometry = C.frame.was;
        C.frame = null;
      }
    }
    if (body.parent !== glider) glider.add(body);
    body.rotation.set(0, 0, 0);
    body.position.set(0, -1.55, 0);
    body.visible = true; // (the swing and the throw leave the pilot turned)
    if (strap && strap0) {
      strap.position.copy(strap0.p);
      strap.quaternion.copy(strap0.q);
    }
    showArms(true);
    for (const p of puffs) {
      p.live = false;
      p.s.visible = false;
    }
    Object.assign(C, FRESH);
    C.broke = [];
    loudAt = 0;
    if (!warm) prewarm();
  }
  return {
    start,
    foldInAir,
    landFolded,
    step,
    post,
    camOn,
    camera: camera3,
    puff,
    reset,
    get damage() {
      return C.on ? C.damage : '';
    },
    pilotBody,
    letGo,
    looseHand,
    // how many pieces have come off
    get bits() {
      return C.bits.length;
    },
    // 0..1: how far the hands have come off the bar
    get loose() {
      return looseNow();
    },
    get wreck() {
      return C.wreck;
    },
    // It is still on its way down, or has just come to rest (the result waits for it: src/sim/scoring.js)
    get falling() {
      return !!C.fall && !(C.downAt && C.t > C.downAt + 1.2);
    },
    // s from the hit until it lay still; 0: it did not fall (modes/highlights.js)
    get fell() {
      return C.fall ? C.downAt || C.t : 0;
    },
    get swinging() {
      return !!C.swing;
    },
    get t() {
      return C.on ? C.t : 0;
    }
  };
})();
