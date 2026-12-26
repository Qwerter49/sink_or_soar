/* The highlight reel's drone camera (src/modes/highlights.js). Not the chase or helmet cam: it flies its own path for each clip, keeps the
   horizon level (no roll), moves with eased motion and a little hover drift, and uses longer lenses. One shot per kind of clip:
     reveal  (the launch)        right beside the pilot and a little ahead down the ramp, then follows you off the lip like a chase drone
     orbit   (a loop)            parked off to the side, square to the loop so the whole circle shows, drifting slowly round it
     track   (a wingover set)    above and to the side, moving with you, looking down so the S-turns show
     lead    (a barrel roll)     ahead of you looking back, pulling away as you roll toward it
     flyby   (a swoop)           parked well out on the open side (a launch swoop 130 m out, 20 m up, to show the surroundings), you scream past and it pans
     dolly   (the landing)       low and close beside the touchdown, pushing in through the flare, then craning up and back
     blooper (a crash)           low and square to the side of the impact; a tree crash from the side and 22 m above
   Every shot keeps the camera 1.2 m over the ground and checks a few points between it and the glider; if the hill is in the way the
   camera rises until it is not. Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js, render/camera.js, modes/highlights.js, sim/flight-state.js, render/glider-model.js, THREE (three.js r128, loaded from index.html).
   Used by: modes/highlights.js, app/main-loop.js.
*/
'use strict';
const DR = { p: new THREE.Vector3(), look: new THREE.Vector3(), tgt: new THREE.Vector3(), snap: true, fov: 45, t: 0 };
const _d1 = new THREE.Vector3(),
  _d2 = new THREE.Vector3();
const V3n = () => new THREE.Vector3();
// The open side of a line through P heading h: the side whose ground is lower (or 1 = right if equal). Returns the unit side vector.
function droneSide(P, h, out, far = 30) {
  out.set(-h.z, 0, h.x);
  const gR = E.groundAt(P.x + out.x * far, P.z + out.z * far),
    gL = E.groundAt(P.x - out.x * far, P.z - out.z * far);
  return gL < gR - 0.5 ? out.negate() : out;
}
function droneMean(c, a, b, out) {
  // the mean position over [a, b]
  out.set(0, 0, 0);
  let n = 0;
  for (let t = a; t <= b; t += 0.25) {
    out.add(hlPos(t, _d1));
    n++;
  }
  return out.divideScalar(Math.max(1, n));
}
// Once per clip: work out where the shot stands.
function droneSetup(c) {
  DR.snap = true;
  DR.t = 0;
  const a = c.a,
    b = c.b;
  c.h = hlHead(a + 0.5, V3n());
  c.s = V3n();
  if (c.shot === 'reveal') {
    // Beside the run, on the side away from the office (+x on a world with a ramp). off: when the pilot passes the end of the ramp
    // (3 s in where there is none); from then on the camera follows them (droneShot).
    const rp = E.world && E.world.ramp;
    c.s.set(-c.h.z, 0, c.h.x);
    if (rp && c.s.x < 0) c.s.negate();
    c.off = a + 3;
    if (rp) {
      const sg = Math.sign(rp.zTop - rp.zEnd) || 1;
      for (c.off = a; c.off < b && (hlPos(c.off, _d1).z - rp.zEnd) * sg > 0;) c.off += 0.1;
    }
    DR.fov = 55;
  } else if (c.shot === 'orbit') {
    const m = (c.items || []).find(x => x.kind === 'loop'),
      l1 = m ? m.t : b - 1.5,
      l0 = Math.max(a, l1 - 4.5); // the loop itself: the ~4.5 s before it counted
    c.P = droneMean(c, l0, l1, V3n());
    c.h = hlHead(l0, V3n());
    droneSide(c.P, c.h, c.s, 40);
    let r = 0;
    for (let t = l0; t <= l1; t += 0.25) r = Math.max(r, hlPos(t, _d1).distanceTo(c.P));
    c.R = clamp(30 + r * 1.3, 40, 75);
    DR.fov = 40;
  } else if (c.shot === 'track') {
    hlPos(b, _d1).sub(hlPos(a, _d2));
    _d1.y = 0;
    if (_d1.lengthSq() > 25) c.h.copy(_d1.normalize());
    c.P = droneMean(c, a, b, V3n());
    droneSide(c.P, c.h, c.s, 50);
    DR.fov = 42;
  } else if (c.shot === 'lead') {
    c.P = hlPos(a, V3n());
    droneSide(c.P, c.h, c.s, 30);
    DR.fov = 45;
  } else if (c.shot === 'flyby') {
    const tm = c.peak != null ? c.peak : (a + b) / 2;
    c.P = hlPos(tm, V3n());
    c.h = hlHead(tm, V3n());
    c.far = (c.items || []).some(m => m.launch) ? 1 : 0;
    droneSide(c.P, c.h, c.s, c.far ? 90 : 50);
    DR.fov = c.far ? 44 : 42;
    const rp = c.far && E.world && E.world.ramp; // a launch swoop: stand at the side of the ramp opposite the office, at eye height
    if (rp) {
      const sg = Math.sign(rp.zTop - rp.zEnd) || 1;
      c.stand = V3n().set(rp.x + (rp.wF + 7), 0, rp.zEnd + 3 * sg);
      c.stand.y = E.groundAt(c.stand.x, c.stand.z) + 1.7;
      DR.fov = 50;
    }
  } else if (c.shot === 'dolly') {
    const tl = c.items[0].t;
    c.P = hlPos(tl + 1, V3n());
    c.h = hlHead(tl - 1, V3n());
    c.tl = tl;
    droneSide(c.P, c.h, c.s, 20);
    DR.fov = 42;
  } else if (c.shot === 'blooper') {
    const tc = HL.crash ? HL.crash.t : b;
    c.P = hlPos(tc, V3n());
    c.h = hlHead(tc - 0.8, V3n());
    c.tree = !!(HL.crash && HL.crash.snap && HL.crash.snap.cause === 'tree');
    droneSide(c.P, c.h, c.s, 30);
    DR.fov = 45;
  } else {
    c.P = hlPos(a, V3n());
    droneSide(c.P, c.h, c.s);
  }
}
// Where the shot wants the camera at flight time tf (into DR.tgt).
function droneShot(c, tf, G) {
  const k = clamp((tf - c.a) / Math.max(0.1, c.b - c.a), 0, 1),
    e = U.smooth(0, 1, k),
    T = DR.tgt,
    P = c.P,
    h = c.h,
    s = c.s;
  switch (c.shot) {
    case 'reveal': {
      // Beside the run, then off the lip it swings in behind and follows the line just flown, a little late, like a drone on a chase.
      const f = U.smooth(c.off, c.off + 2.2, tf),
        t = tf - 0.45 * f,
        fw = f ? hlHead(t, _d2) : h;
      hlPos(t, T)
        .addScaledVector(s, lerp(9, 3.5, f))
        .addScaledVector(fw, lerp(3.6, -5, f));
      T.y += lerp(-0.2, 1.8, f);
      break;
    }
    case 'orbit': {
      const ang = lerp(-0.4, 0.4, e);
      _d1.copy(s).applyAxisAngle(AY, ang);
      T.copy(P).addScaledVector(_d1, c.R);
      T.y = P.y - 0.35 * c.R;
      break;
    }
    case 'track':
      droneMean(c, Math.max(c.a, tf - 1.2), Math.min(c.b, tf + 1.2), T)
        .addScaledVector(s, 60)
        .addScaledVector(h, -12);
      T.y -= 22;
      break;
    case 'lead':
      droneMean(c, Math.max(c.a, tf - 0.8), Math.min(c.b, tf + 0.8), T)
        .addScaledVector(h, lerp(30, 45, e))
        .addScaledVector(s, 12);
      T.y -= 10;
      break;
    case 'flyby':
      if (c.far && c.stand) {
        T.copy(c.stand);
      } else if (c.far) {
        T.copy(P).addScaledVector(h, 70).addScaledVector(s, 130);
        T.y = P.y + 20;
      } else {
        T.copy(P).addScaledVector(h, 50).addScaledVector(s, 75);
        T.y = P.y + 6;
      }
      break; // launch swoops far out, others well out
    case 'dolly': {
      const near = U.smooth(c.a, c.tl + 1, tf),
        up = U.smooth(c.tl + 1.5, c.b, tf);
      T.copy(P)
        .addScaledVector(h, lerp(9, 5, near) + 4 * up)
        .addScaledVector(s, lerp(10, 8, near) + 3 * up);
      T.y = E.groundAt(T.x, T.z) + 1.2 + 4 * up;
      break;
    }
    case 'blooper':
      if (c.tree) {
        T.copy(P).addScaledVector(h, 6).addScaledVector(s, 34);
        T.y = P.y + 22;
      } else {
        T.copy(P).addScaledVector(h, 3).addScaledVector(s, 30);
        T.y = E.groundAt(T.x, T.z) + 3;
      }
      break; // square to the flight path: crashes from the side, tree crashes from the side and above
    default:
      T.copy(G).addScaledVector(h, -15);
      T.y += 5;
  }
  // hover drift
  T.x += 0.35 * Math.sin(DR.t * 0.7);
  T.y += 0.25 * Math.sin(DR.t * 0.53 + 1);
  T.z += 0.35 * Math.cos(DR.t * 0.61);
}
// Keep it over the ground and the glider in sight: raise the camera until the line to the glider clears the hill by 1.5 m.
function droneClear(T, G) {
  T.y = Math.max(T.y, E.groundAt(T.x, T.z) + 1.2);
  let need = 0;
  for (let i = 1; i <= 5; i++) {
    const f = i / 6,
      x = T.x + (G.x - T.x) * f,
      y = T.y + (G.y - T.y) * f,
      z = T.z + (G.z - T.z) * f,
      g = E.groundAt(x, z) + 1.5;
    if (g > y) need = Math.max(need, (g - y) / (1 - f));
  }
  T.y += need;
}
// Main loop, in place of the chase camera, while the reel plays.
function droneCamera(dt) {
  const R = HL.reel;
  if (!R) return;
  const c = R.clips[R.i],
    G = glider.position;
  DR.t += dt;
  droneShot(c, R.tf, G);
  // (the launch camera is close: it keeps exact pace, and is not lifted to clear the slope as the far shots are)
  const close = c.shot === 'reveal';
  if (!close) droneClear(DR.tgt, G);
  if (DR.snap) {
    DR.p.copy(DR.tgt);
    DR.look.copy(G);
    DR.snap = false;
    camera.fov = DR.fov;
    camera.updateProjectionMatrix();
  } else {
    if (close) DR.p.copy(DR.tgt);
    else DR.p.lerp(DR.tgt, 1 - Math.exp(-dt * 2.5));
    DR.look.lerp(G, 1 - Math.exp(-dt * 9));
  }
  if (DR.p.y < E.groundAt(DR.p.x, DR.p.z) + 1.2) DR.p.y = E.groundAt(DR.p.x, DR.p.z) + 1.2;
  camera.position.copy(DR.p);
  camera.up.set(0, 1, 0);
  camera.lookAt(DR.look);
  easeFov(DR.fov, dt); // (src/render/camera.js)
}
