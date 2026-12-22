/* The 3D glider and pilot model (sail texture, frame, harness), colour schemes.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js, util/util.js, world/engine-world.js, render/gfx.js, modes/rivals.js, modes/xc.js,
     THREE (three.js r128, loaded from index.html).
   Used by: 17 other files (most of the game).
*/
'use strict';
/* ---------- Glider ---------- */
const SCHEMES = {
  glacier: {
    name: 'Glacier',
    le: '#19a3d6',
    body: '#f3f6f9',
    te: '#1b2a45',
    tip: '#19a3d6',
    pod: '#1b2a45',
    stripe: '#19a3d6',
    helmet: '#f3f6f9'
  },
  ember: {
    name: 'Ember',
    le: '#ff5b1f',
    body: '#fff0e2',
    te: '#3a1d34',
    tip: '#ff2e63',
    pod: '#2a1726',
    stripe: '#ff5b1f',
    helmet: '#ff2e63'
  },
  volt: {
    name: 'Volt',
    le: '#d2f53c',
    body: '#262a33',
    te: '#0f1115',
    tip: '#d2f53c',
    pod: '#0f1115',
    stripe: '#d2f53c',
    helmet: '#262a33'
  },
  sunset: {
    name: 'Sunset',
    le: '#ff8a1f',
    body: '#ffd166',
    te: '#7b2cbf',
    tip: '#ef476f',
    pod: '#3c1053',
    stripe: '#ff8a1f',
    helmet: '#ffd166'
  },
  carbon: {
    name: 'Carbon',
    le: '#e8e8e8',
    body: '#2b2d31',
    te: '#121316',
    tip: '#e2231a',
    pod: '#121316',
    stripe: '#e2231a',
    helmet: '#121316'
  },
  gold: {
    name: 'Gold',
    le: '#ffe08a',
    body: '#d4a017',
    te: '#5a3d00',
    tip: '#fff4cc',
    pod: '#3a2800',
    stripe: '#ffe08a',
    helmet: '#d4a017'
  }
};
// Every sail colour is open (medals and sail unlocks belong to the Arcade).
function drawSail(sc) {
  return E.canvasTex(
    1024,
    256,
    (g, w, h) => {
      g.fillStyle = sc.body;
      g.fillRect(0, 0, w, h);
      g.fillStyle = sc.te;
      g.fillRect(0, 150, w, h - 150);
      g.fillStyle = sc.le;
      g.fillRect(0, 0, w, 58);
      g.fillStyle = sc.tip;
      g.fillRect(0, 0, 80, h);
      g.fillRect(w - 80, 0, 80, h);
      g.strokeStyle = 'rgba(255,255,255,.16)';
      g.lineWidth = 3;
      for (let x = 120; x < w - 110; x += 44) {
        g.beginPath();
        g.moveTo(x, 58);
        g.lineTo(x, h);
        g.stroke();
      }
    },
    true
  );
}
function rod(a, b, r, mat) {
  const d = new V3().subVectors(b, a),
    m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 6), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.normalize());
  return m;
}
let SPAN = 5.3; // half span (m); the glider table below resizes it
const glider = new THREE.Group(),
  body = new THREE.Group(),
  rig = new THREE.Group(); // rig = sail + frame, scaled per glider
rig.name = 'rig'; // (found by name in the rival copies: SW.rivals.styleModels below)
glider.add(rig);
const sailMat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
const podMat = new THREE.MeshLambertMaterial(),
  stripeMat = new THREE.MeshLambertMaterial(),
  helmetMat = new THREE.MeshLambertMaterial();
let schemeKey = SCHEMES[store.get('scheme')] ? store.get('scheme') : 'glacier';
function applyScheme(key) {
  schemeKey = key;
  const sc = SCHEMES[key];
  if (sailMat.map) sailMat.map.dispose();
  sailMat.map = drawSail(sc);
  sailMat.needsUpdate = true;
  podMat.color.copy(lin(sc.pod));
  stripeMat.color.copy(lin(sc.stripe));
  helmetMat.color.copy(lin(sc.helmet));
  store.set('scheme', key);
  document.querySelectorAll('[data-scheme]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.scheme === key)));
}
let sailGeo = null,
  sailBase = null,
  sailMesh = null,
  sailLocked = false; // sailLocked: a crash owns the sail shape (src/render/crash-fx.js)
const arms = [];
let strap = null;
/* Upright, the pilot hangs lower in the harness than prone: at the old height the upright pilot sat too high in the control frame.
   The drawn figure (pod, boot, helmet, legs) sits in FIGURE inside body and slides UPRIGHT_DROP towards the feet as the pilot comes
   upright. body itself, the frame the physics, the helmet cam and the highlights use, does not move, so none of them change.
   The arms and the hang strap follow the drop outside the helmet cam (updatePilot). */
const UPRIGHT_DROP = 0.2, // m: how much lower the upright pilot hangs (8 in)
  FIGURE = new THREE.Group();
FIGURE.name = 'figure';
let hangDrop = 0; // m: the drop right now (0 prone .. UPRIGHT_DROP upright)
const LEGS = { g: null, tail: null, hipZ: 0.12, l: [], up: 1, ph: 0, air: 0, lastT: 0, lp: new V3(), on: 0, lift: 0, liftS: 0 }; // (Build 468)
const FRAME = {}; // the control frame's parts, for the crash breakage (src/render/crash-fx.js): tubes dl/dr/base, wires, corner points A/BL/BR
// Helmet cam: you are the pilot's head, so your own body and the hang strap are not drawn. The arms stay ("add
// the arms back in"): in the helmet cam they reach from shoulders just under the eye to the base tube (see updatePilot).
function setPilotSelfVisible(v) {
  body.visible = v;
  if (strap) strap.visible = v;
  for (const a of arms) a.arm.visible = a.hand.visible = true;
}
/* Where the prone pilot's eye is, in the glider's frame ("helmet cam is too far back"). At neutral bar it sits a little
     behind the base tube (0.2 m); pulling in slides it forward past the bar (past it at ~1/3 pull-in, 0.43 m past at full;: 30% less travel); pushing out
     slides it back, as the body swings on the hang strap. Sideways it follows the weight shift. Scales with the glider's control frame. */
function helmetEyeLocal(out) {
  const p = (S.eyeP != null ? S.eyeP : input.pitch || 0) * (S.pose || 0),
    barZ = -1.05 * rig.scale.z;
  return out.set(body.position.x, -1.3, barZ + 0.45 + 0.065 - (p > 0 ? 0.6 * p : 0.3 * p)); // (+0.065: the eye 2.5 in further back, the owner Build 438)
}
(() => {
  const NS = 12,
    NCH = 5,
    pos = [],
    uv = [],
    idx = [];
  for (let j = 0; j <= NCH; j++) {
    const c = j / NCH;
    for (let i = -NS; i <= NS; i++) {
      const u = i / NS,
        s = Math.abs(u);
      const leZ = -2.5 + 2.9 * s,
        leY = -0.16 * s * s,
        teZ = 0.95 - 0.1 * s + 0.06 * Math.sin(s * Math.PI * 4),
        teY = 0.12 - 0.24 * s * s;
      pos.push(u * SPAN, lerp(leY, teY, c) + 0.16 * Math.sin(Math.PI * c) * (1 - 0.6 * s), lerp(leZ, teZ, c));
      uv.push(u * 0.5 + 0.5, 1 - c);
    }
  }
  const row = NS * 2 + 1;
  for (let j = 0; j < NCH; j++)
    for (let i = 0; i < row - 1; i++) {
      const a = j * row + i,
        b = a + 1,
        c = a + row,
        d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  sg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  sg.setIndex(idx);
  sg.computeVertexNormals();
  sailGeo = sg;
  sailBase = Float32Array.from(sg.attributes.position.array);
  const sail = new THREE.Mesh(sg, sailMat);
  sail.castShadow = true;
  rig.add(sail);
  sailMesh = sail;
  const carbon = new THREE.MeshLambertMaterial({ color: lin(0x1b1e24) });
  const A = new V3(0, -0.02, -0.55),
    BL = new V3(-0.75, -1.8, -1.05),
    BR = new V3(0.75, -1.8, -1.05);
  // the hang strap (hidden in the helmet cam): 1.25 m from the keel down, built hanging from its top so updatePilot can lengthen it
  strap = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.25, 6).translate(0, -0.625, 0), carbon);
  FRAME.dl = rod(A, BL, 0.045, carbon);
  FRAME.dr = rod(A, BR, 0.045, carbon);
  FRAME.base = rod(BL, BR, 0.04, carbon);
  Object.assign(FRAME, { A, BL, BR, mat: carbon });
  rig.add(FRAME.dl, FRAME.dr, FRAME.base, strap);
  const wires = new THREE.BufferGeometry().setFromPoints([
    BL,
    new V3(0, -0.05, -2.4),
    BR,
    new V3(0, -0.05, -2.4),
    BL,
    new V3(-SPAN * 0.55, -0.1, -0.85),
    BR,
    new V3(SPAN * 0.55, -0.1, -0.85),
    BL,
    new V3(0, 0.08, 0.9),
    BR,
    new V3(0, 0.08, 0.9)
  ]);
  FRAME.wires = new THREE.LineSegments(wires, new THREE.LineBasicMaterial({ color: 0x3a414c, transparent: true, opacity: 0.6 }));
  rig.add(FRAME.wires);
  // Kingpost and top wires: the Falcon and Sport 3 have them; the RX is topless and the stunt wing keeps its look.
  const KT = new V3(0, 1.05, -0.4),
    king = new THREE.Group();
  king.add(rod(new V3(0, 0.12, -0.4), KT, 0.03, carbon));
  king.add(
    new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints([
        KT,
        new V3(0, 0, -2.45),
        KT,
        new V3(0, 0.12, 0.92),
        KT,
        new V3(-SPAN * 0.55, -0.05, -0.9),
        KT,
        new V3(SPAN * 0.55, -0.05, -0.9)
      ]),
      FRAME.wires.material
    )
  );
  rig.add(king);
  FRAME.king = king;
  king.name = 'kingpost'; // (found by name in the rival copies: SW.rivals.styleModels below)
  SW.setKing = k => {
    king.visible = k === 'falcon' || k === 'sport';
  };
  SW.setKing(typeof GL !== 'undefined' && GL ? GL.key : '');
  /* The harness in two parts (legs for launch and landing): the torso, and the boot (tail) from the hips back, on a hinge at
       the hips. Prone they line up as the one pod they were (same shape). Upright the boot swings back and trails behind while the legs come
       out of the front (updatePilot). Body frame: -z to the head, +z to the feet, +y the back, -y the belly. */
  const podGeo = new THREE.SphereGeometry(1, 18, 12),
    HIP_Z = 0.12;
  const pod = new THREE.Mesh(podGeo, podMat);
  pod.scale.set(0.32, 0.34, 0.62);
  pod.position.set(0, 0, -0.48);
  pod.castShadow = true;
  FIGURE.add(pod);
  const stripe = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 8), stripeMat);
  stripe.scale.set(0.33, 0.12, 0.5);
  stripe.position.set(0, 0.1, -0.35);
  FIGURE.add(stripe);
  const tail = new THREE.Group();
  tail.name = 'tail';
  tail.position.set(0, 0, HIP_Z);
  FIGURE.add(tail);
  const boot = new THREE.Mesh(podGeo, podMat);
  boot.scale.set(0.3, 0.32, 0.62);
  boot.position.set(0, 0, 0.44);
  boot.castShadow = true;
  tail.add(boot);
  const bootStripe = new THREE.Mesh(stripe.geometry, stripeMat);
  bootStripe.scale.set(0.31, 0.11, 0.45);
  bootStripe.position.set(0, 0.1, 0.38);
  tail.add(bootStripe);
  LEGS.tail = tail;
  LEGS.hipZ = HIP_Z;
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), helmetMat);
  helmet.position.set(0, 0.08, -1.25);
  FIGURE.add(helmet);
  body.add(FIGURE);
  body.position.set(0, -1.55, 0);
  glider.add(body);
  const suit = new THREE.MeshLambertMaterial({ color: lin(0x23272e) });
  {
    // legs: thigh, shin and shoe each side, posed every frame in updatePilot (hidden when prone, so they cost nothing in flight)
    const g = new THREE.Group();
    g.name = 'legs';
    FIGURE.add(g);
    LEGS.g = g;
    const limb = new THREE.CylinderGeometry(0.065, 0.055, 1, 6),
      shoeGeo = new THREE.BoxGeometry(0.11, 0.24, 0.08),
      shoeMat = new THREE.MeshLambertMaterial({ color: lin(0x15171b) });
    for (const sd of [-1, 1]) {
      const th = new THREE.Mesh(limb, suit),
        sh = new THREE.Mesh(limb, suit),
        so = new THREE.Mesh(shoeGeo, shoeMat);
      th.castShadow = sh.castShadow = true;
      g.add(th, sh, so);
      LEGS.l.push({ sd, th, sh, so, ph: sd > 0 ? Math.PI : 0 });
    }
  }
  for (const sd of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 1, 6), suit);
    arm.castShadow = true;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), suit);
    glider.add(arm, hand);
    arms.push({ arm, hand, sd });
  }
})();
/* Legs ("The legs should pop out of the front of the harness which should drag behind the pilot. When you
     transition the legs should go into the harness. This should be for launch and landing"). From S.pose alone (0 upright .. 1 prone), so
     the highlight reel, which replays S.pose, shows them too: upright the legs are out of the front of the harness and the boot hangs back
     behind them; going prone the legs fold back into the boot as it swings up into line. On the ground they run in step with how fast the
     pilot really moves (the hang point's own speed over the ground, so no sliding feet); in the air they hang a little forward.
     Drawing only: nothing here touches the flying. */
const _H = new V3(),
  _K = new V3(),
  _F = new V3(),
  _d = new V3(),
  _y1 = new V3(0, 1, 0);
function limbTo(m, a, b) {
  _d.subVectors(b, a);
  const L = _d.length();
  m.position.copy(a).addScaledVector(_d, 0.5);
  m.scale.set(1, Math.max(0.001, L), 1);
  if (L > 1e-4) m.quaternion.setFromUnitVectors(_y1, _d.multiplyScalar(1 / L));
}
const STANCE_HIP = 0.43, // rad (25 deg): thighs forward when standing on the ground
  STANCE_KNEE = 0.88, // rad (50 deg): knees bent, so the shins come back under the hips
  CROUCH_HIP = 1.0, // rad: extra thigh swing at a full crouch (f = 1), when the ground comes up under the feet
  CROUCH_KNEE = 1.9, // rad: extra knee bend at a full crouch (with CROUCH_HIP the shoe stays about under the hip)
  MAX_LIFT = 0.35, // m: most the figure is lifted toward the hang point when a crouch is not enough (just before touchdown)
  SHOE_HALF = 0.04; // m: half the shoe's height (its box is 0.08 m in the figure's z, which is down when upright)
const _Fw = new V3();
// How far the sole of a shoe at foot point F (legs frame) is above the drawn ground under it, m. u: how far the legs are out (0..1).
function soleGap(F, u) {
  _Fw.set(F.x, F.y - 0.07 * u, F.z + 0.03 + SHOE_HALF * u).applyMatrix4(LEGS.g.matrixWorld);
  return _Fw.y - drawnGround(_Fw.x, _Fw.z);
}
/* The drawn ground: the physics ground (E.groundAt) or, on a launch ramp, the top of its drawn deck (world.standTop, a little higher than
   the ground the physics stands on), plus GROUND_SKIN for the terrain mesh, which sits a few cm over E.groundAt between its points. */
const GROUND_SKIN = 0.08; // m (measured in the landing fields by a ray onto the drawn ground)
function drawnGround(x, z) {
  const E0 = SW.engine,
    w = E0 && E0.world;
  if (!E0 || !E0.groundAt) return -1e9;
  const g = E0.groundAt(x, z) + GROUND_SKIN,
    d = w && w.standTop ? w.standTop(x, z) : -1e9;
  return d > g ? d : g;
}
function poseLegs(t) {
  if (!LEGS.g) return;
  LEGS.lift = 0;
  const dt = LEGS.lastT ? clamp(t - LEGS.lastT, 0, 0.1) : 0;
  LEGS.lastT = t;
  const pose = clamp(S.pose || 0, 0, 1),
    u = 1 - U.smooth(0.08, 0.75, pose),
    ut = 1 - U.smooth(0.05, 0.85, pose); // legs out / boot hanging back
  LEGS.tail.rotation.x = -1.15 * ut; // the boot trails back behind the legs (about 66 degrees)
  const gp = glider.position,
    sp = dt > 0 ? Math.hypot(gp.x - LEGS.lp.x, gp.z - LEGS.lp.z) / dt : 0;
  LEGS.lp.copy(gp);
  LEGS.g.visible = u > 0.04;
  if (!LEGS.g.visible) return;
  const gh = SW.engine && SW.engine.groundAt ? gp.y - SW.engine.groundAt(gp.x, gp.z) : 99,
    onG = gh < 3.3 && sp < 40 ? 1 : 0;
  LEGS.on += (onG - LEGS.on) * Math.min(1, dt * 8);
  const run = clamp(sp / 4, 0, 1) * LEGS.on; // 0 standing .. 1 a full run
  LEGS.ph += ((sp * LEGS.on) / 1.7) * Math.PI * 2 * dt; // one stride (both feet) every 1.7 m on the ground
  // Thigh and shin, m. Standing on the ground the soles sit on it: the hang point is 2.7 m up (src/sim/launch.js) = body 1.55 + the
  // upright drop 0.2 + hip 0.14 + legs 0.75 (thigh x cos(hip) + shin x cos(hip - knee), the stance below) + shoe 0.07: measured within 2 mm of the ground.
  // Change UPRIGHT_DROP and these, or the stance, together.
  const L1 = 0.345 * u + 0.05,
    L2 = 0.375 * u + 0.05;
  glider.updateMatrixWorld(true); // (the legs' frame in the world, for the ground check below)
  for (const l of LEGS.l) {
    const ph = LEGS.ph + l.ph,
      swing = 0.5 * Math.sin(ph) * run,
      bend = 1.0 * Math.max(0, Math.sin(ph + 1.3)) * run;
    // phi: the thigh's swing forward from straight down (rad); kap: the knee's bend (rad). In the air the legs hang a little forward with
    // soft knees; on the ground the pilot stands with STANCE_HIP / STANCE_KNEE and the running stride swings and bends around that.
    let phi = lerp(0.22, STANCE_HIP + swing, LEGS.on),
      kap = lerp(0.35, STANCE_KNEE + bend, LEGS.on);
    phi = lerp(-0.9, phi, u);
    kap = kap * u; // going prone: the legs swing back into the boot
    _H.set(l.sd * 0.12, lerp(0, -0.07, u), LEGS.hipZ + 0.02);
    const legTo = f => {
      // f: how far the leg folds up toward a crouch (0 as posed .. 1 knee high), so the shoe stays on the ground (below)
      const p1 = phi + CROUCH_HIP * f * u,
        a2 = p1 - (kap + CROUCH_KNEE * f * u);
      _K.set(l.sd * 0.13, _H.y - L1 * Math.sin(p1), _H.z + L1 * Math.cos(p1)); // knee (phi > 0: the thigh swings forward, to -y)
      _F.set(l.sd * 0.13, _K.y - L2 * Math.sin(a2), _K.z + L2 * Math.cos(a2));
      return soleGap(_F, u);
    };
    // The ground under the shoe (soleGap < 0: the sole is below it). Fold the leg just enough to keep it on top (bisection on f); if even a
    // full crouch is not enough (the last 0.75 m before touchdown: the flight ends with the hang point 1.95 m up, the standing soles are
    // 2.7 m under it), the whole figure is lifted the rest of the way (LEGS.lift, applied in updatePilot).
    if (u > 0.04 && legTo(0) < 0) {
      let lo = 0,
        hi = 1;
      if (legTo(1) < 0) LEGS.lift = Math.max(LEGS.lift, Math.min(MAX_LIFT, -legTo(1)));
      else
        for (let i = 0; i < 7; i++) {
          const mid = (lo + hi) / 2;
          if (legTo(mid) < 0) lo = mid;
          else hi = mid;
        }
      legTo(hi);
    } else legTo(0);
    limbTo(l.th, _H, _K);
    limbTo(l.sh, _K, _F);
    l.so.position.set(_F.x, _F.y - 0.07 * u, _F.z + 0.03);
    l.so.rotation.set(0, 0, 0);
    l.so.scale.setScalar(Math.max(0.01, u)); // toe forward
  }
}
const _sh = new V3(),
  _hd = new V3(),
  _ad = new V3(),
  _yUp = new V3(0, 1, 0),
  _eye = new V3();
/* Touchdown, drawn: the flight ends with the hang point about 1.95 m over the ground (src/sim/collision.js), and landing then stands
   the pilot up with it 2.7 m over the ground (src/sim/scoring.js land), a jump of about 0.75 m in one frame. The glider is drawn where it
   was and rises to its new height over TOUCHDOWN_S, as the pilot stands up out of the crouch (the legs fold to fit meanwhile, poseLegs).
   Drawing only: S.pos is not touched, so the physics, scoring and helmet cam are as they were. Called each frame after the flare pose. */
const TOUCHDOWN_S = 0.6, // s: how long the stand-up takes
  TD = { prev: '', y: 0, dy: 0, k: 1 };
function touchdownEase(dt) {
  if (state === 'landed' && TD.prev === 'flying') {
    TD.dy = clamp(TD.y - S.pos.y, -1, 0);
    TD.k = 0;
  }
  TD.prev = state;
  TD.y = S.pos.y;
  if (state !== 'landed') TD.k = 1;
  if (TD.k >= 1) return;
  TD.k = Math.min(1, TD.k + dt / TOUCHDOWN_S);
  glider.position.y += TD.dy * (1 - U.smooth(0, 1, TD.k));
}
/* The hang strap runs from the hang point on the keel (its top, in rig) to the harness (HARNESS_PRONE on the back when prone, HARNESS_UP
   at the shoulders when upright, in FIGURE's frame), so it reaches the pilot however the wing is tilted against the hanging pilot (the
   flare, the launch run). Built 1.25 m long hanging from its top; here it is turned and stretched to the harness. In a crash the strap
   is left to src/render/crash-fx.js. */
const HARNESS_PRONE = new V3(0, 0.3, 0),
  HARNESS_UP = new V3(0, 0, -0.3),
  _harnessW = new V3(),
  _down = new V3(0, -1, 0);
function aimStrap() {
  if (!strap || state === 'crashed' || (typeof CRASH !== 'undefined' && CRASH.swinging)) return;
  const pz = U.smooth(0.08, 0.75, clamp(S.pose || 0, 0, 1));
  glider.updateMatrixWorld(true);
  _harnessW.lerpVectors(HARNESS_UP, HARNESS_PRONE, pz).applyMatrix4(FIGURE.matrixWorld);
  rig.worldToLocal(_harnessW).sub(strap.position);
  const L = _harnessW.length();
  if (L < 1e-3) return;
  strap.quaternion.setFromUnitVectors(_down, _harnessW.multiplyScalar(1 / L));
  strap.scale.set(1, L / 1.25, 1);
}
function updatePilot(t) {
  const hk =
    typeof camMode !== 'undefined' && camMode === 'helmet' && !['watch', 'replay', 'analysis'].includes(state)
      ? U.smooth(0.2, 0.9, S.pose || 0)
      : 0; // helmet cam, prone
  if (hk > 0) helmetEyeLocal(_eye);
  // Upright: the figure hangs lower (UPRIGHT_DROP, eased in with the same curve as the legs). Toward the feet is +z in the body's frame.
  // In your own helmet cam nothing moves, so the view and your arms stay exactly where they were.
  const ownHelmet = typeof camMode !== 'undefined' && camMode === 'helmet' && !['watch', 'replay', 'analysis'].includes(state);
  hangDrop = UPRIGHT_DROP * (1 - U.smooth(0.08, 0.75, clamp(S.pose || 0, 0, 1)));
  FIGURE.position.set(0, 0, hangDrop);
  poseLegs(t); // (may lift the figure, LEGS.lift, when the ground is close under the feet)
  if (LEGS.lift) {
    // eased, so the figure never jumps; LEGS.liftS is what is drawn
    LEGS.liftS = Math.max(LEGS.lift, LEGS.liftS - 0.02);
  } else LEGS.liftS = Math.max(0, (LEGS.liftS || 0) - 0.02);
  if (LEGS.liftS) {
    FIGURE.position.z = hangDrop - LEGS.liftS;
    FIGURE.updateMatrixWorld(true);
  }
  aimStrap();
  const shDrop = ownHelmet ? 0 : FIGURE.position.z;
  for (const a of arms) {
    _sh
      .set(a.sd * 0.24, 0.12, -0.95 + shDrop)
      .applyQuaternion(body.quaternion)
      .add(body.position);
    if (hk > 0) _sh.lerp(_ad.set(_eye.x + a.sd * 0.22, _eye.y - 0.28, _eye.z + 0.14), hk); // the shoulders just under and beside the eye
    // Prone: hands on the base tube. Upright: hands part way up the down tubes (from the apex at (0,-0.02,-0.55) to the corners at
    // (+-0.75,-1.8,-1.05)), sliding down to the base tube as the pilot swings prone. The bar scales with the glider.
    const pz = U.smooth(0.15, 0.85, S.pose || 0),
      dn = lerp(0.52, 1, pz);
    _hd.set(a.sd * lerp(0.75 * dn, 0.42, pz) * rig.scale.x, -0.02 - 1.78 * dn, (-0.55 - 0.5 * dn) * rig.scale.z);
    _ad.subVectors(_hd, _sh);
    const len = _ad.length();
    a.arm.position.copy(_sh).addScaledVector(_ad, 0.5);
    a.arm.scale.set(1, len, 1);
    a.arm.quaternion.setFromUnitVectors(_yUp, _ad.normalize());
    a.hand.position.copy(_hd);
  }
  if (!sailGeo || sailLocked) return;
  const P = sailGeo.attributes.position.array,
    high = SW.gfx && SW.gfx.quality === 'high';
  const amp = high ? (S.stalled ? 0.09 : 0.008 + 0.03 * clamp(S.v / 50, 0, 1)) : 0,
    row = 25;
  for (let j = 3; j <= 5; j++) {
    const c = j / 5,
      w = c * c;
    for (let i = 0; i < row; i++) {
      const k = (j * row + i) * 3;
      P[k + 1] = sailBase[k + 1] + amp * w * Math.sin(t * (14 + S.v * 0.5) + i * 0.9 + j);
    }
  }
  sailGeo.attributes.position.needsUpdate = true;
}
scene.add(glider);
// Rival gliders for cross-country and competitions: copies of the glider, prone pilot, each in its own sail colours.
// (Rival pilots are built here for SW.rivals.)
const RIVAL_SAILS = ['ember', 'volt', 'sunset', 'carbon', 'gold'];
function makeRival(i) {
  const sc = SCHEMES[RIVAL_SAILS[i % RIVAL_SAILS.length]],
    m = glider.clone(true);
  const mats = new Map([
    [sailMat, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, map: drawSail(sc) })],
    [podMat, new THREE.MeshLambertMaterial({ color: lin(sc.pod) })],
    [stripeMat, new THREE.MeshLambertMaterial({ color: lin(sc.stripe) })],
    [helmetMat, new THREE.MeshLambertMaterial({ color: lin(sc.helmet) })]
  ]);
  m.traverse(o => {
    if (o.isMesh) {
      o.material = mats.get(o.material) || o.material;
      o.castShadow = false;
    }
  });
  const rb = m.children[glider.children.indexOf(body)];
  rb.rotation.set(0, 0, 0);
  rb.position.set(0, -1.55, 0);
  {
    const lg = rb.getObjectByName('legs'),
      tl = rb.getObjectByName('tail');
    if (lg) lg.visible = false;
    if (tl) tl.rotation.set(0, 0, 0);
  } // (prone: legs in, boot in line; poseRivalPilot below stands them up on the ground)
  const P = (m.userData.pilot = { rb, up: 0, ph: 0, key: '', arms: [] });
  {
    const lg = rb.getObjectByName('legs');
    P.legs = lg;
    P.fig = lg && lg.parent;
    P.tail = rb.getObjectByName('tail');
    P.l = lg
      ? [-1, 1].map((sd, k) => ({
          sd,
          th: lg.children[k * 3],
          sh: lg.children[k * 3 + 1],
          so: lg.children[k * 3 + 2],
          ph: sd > 0 ? Math.PI : 0
        }))
      : [];
  }
  for (const a of arms) {
    const arm = m.children[glider.children.indexOf(a.arm)],
      hand = m.children[glider.children.indexOf(a.hand)];
    P.arms.push({ arm, hand, sd: a.sd });
  }
  poseRivalPilot(m, 0, 0, 0, 0); // prone to start
  return m;
}
/* The other pilots' bodies (SOS-176: "stand them up"): the same pose as yours where it is cheap. up: 0 prone .. 1 standing upright
   (src/modes/rivals.js pose eases it: standing while they wait, walk up and run, swinging prone after take-off, upright again on final
   and landed). pitch: the glider's pitch (rad, nose up > 0), which the hanging pilot cancels so they hang plumb, as you do on the ramp.
   sp: their speed over the ground (m/s) for the stride. Legs as in poseLegs, but with no fitting to the ground (their hang point is held
   2.7 m over it while they stand, which puts the soles on it). Prone, with nothing changing, nothing is redone. Drawing only. */
function poseRivalPilot(m, up, pitch, sp, dt) {
  const P = m.userData.pilot;
  if (!P) return;
  const u = 1 - U.smooth(0.08, 0.75, 1 - up), // legs out (as in poseLegs, from pose = 1 - up)
    key = up < 0.001 ? 'prone' : up > 0.999 && sp < 0.05 ? 'stand' + pitch.toFixed(3) : '';
  if (key && P.key === key) return; // (prone, or standing still, and already drawn so: a field of waiting pilots costs nothing)
  P.key = key;
  P.rb.rotation.set(up * (Math.PI / 2) - up * pitch, 0, 0);
  P.rb.position.set(0, -1.55, 0);
  if (P.fig) P.fig.position.set(0, 0, UPRIGHT_DROP * u);
  if (P.tail) P.tail.rotation.set(-1.15 * (1 - U.smooth(0.05, 0.85, 1 - up)), 0, 0);
  if (P.legs) {
    P.legs.visible = u > 0.04;
    if (P.legs.visible) {
      const run = clamp(sp / 4, 0, 1);
      P.ph += (sp / 1.7) * Math.PI * 2 * dt;
      const L1 = 0.345 * u + 0.05,
        L2 = 0.375 * u + 0.05;
      for (const l of P.l) {
        const ph = P.ph + l.ph,
          phi = lerp(-0.9, STANCE_HIP + 0.5 * Math.sin(ph) * run, u),
          kap = (STANCE_KNEE + 1.0 * Math.max(0, Math.sin(ph + 1.3)) * run) * u,
          a2 = phi - kap;
        _H.set(l.sd * 0.12, lerp(0, -0.07, u), LEGS.hipZ + 0.02);
        _K.set(l.sd * 0.13, _H.y - L1 * Math.sin(phi), _H.z + L1 * Math.cos(phi));
        _F.set(l.sd * 0.13, _K.y - L2 * Math.sin(a2), _K.z + L2 * Math.cos(a2));
        limbTo(l.th, _H, _K);
        limbTo(l.sh, _K, _F);
        l.so.position.set(_F.x, _F.y - 0.07 * u, _F.z + 0.03);
        l.so.scale.setScalar(Math.max(0.01, u));
      }
    }
  }
  // arms: hands on the base tube prone, part way up the down tubes upright (as updatePilot)
  P.rb.updateMatrix();
  const pz = U.smooth(0.15, 0.85, 1 - up),
    dn = lerp(0.52, 1, pz),
    drop = P.fig ? P.fig.position.z : 0;
  for (const a of P.arms) {
    _sh
      .set(a.sd * 0.24, 0.12, -0.95 + drop)
      .applyQuaternion(P.rb.quaternion)
      .add(P.rb.position);
    _hd.set(a.sd * lerp(0.75 * dn, 0.42, pz) * rig.scale.x, -0.02 - 1.78 * dn, (-0.55 - 0.5 * dn) * rig.scale.z);
    _ad.subVectors(_hd, _sh);
    const len = _ad.length();
    a.arm.position.copy(_sh).addScaledVector(_ad, 0.5);
    a.arm.scale.set(1, len, 1);
    a.arm.quaternion.setFromUnitVectors(_yUp, _ad.normalize());
    a.hand.position.copy(_hd);
  }
}
SW.rivals.posePilot = poseRivalPilot;
SW.rivals.init(scene, makeRival);
/* The other pilots' gliders look like the one you fly: the same size (rig scale) and the kingpost on the Falcon and Sport 3. Their copies
   were made when this file loaded, before a glider was picked, so they are matched again every time a flight is set up (SW.rivals.reset
   calls this). Looks only: how they fly comes from the glider numbers in SW.rivals.reset. */
SW.rivals.styleModels = () => {
  for (const r of SW.rivals.list) {
    const rr = r.mesh.getObjectByName('rig'),
      kk = r.mesh.getObjectByName('kingpost');
    if (rr) rr.scale.copy(rig.scale);
    if (kk) kk.visible = FRAME.king.visible;
  }
};
let rivalT = 0,
  lastPlace = 0;
const ordinal = n => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
const xcPlace = () => SW.rivals.place(SW.xc.distance(S.pos), SW.xc.reachedGoal ? SW.xc.goalTime : 0);
