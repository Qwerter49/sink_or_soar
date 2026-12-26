/* The 3D glider and pilot model (sail texture, frame, harness), colour schemes.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js, util/util.js, world/engine-world.js, render/gfx.js, render/own-body.js (once it runs), modes/rivals.js, modes/xc.js,
     THREE (three.js r128, loaded from index.html).
   Used by: 17 other files (most of the game).
*/
'use strict';
/* ---------- Glider ---------- */
// Sail colour schemes. Colours in order: leading edge, sail body, trailing edge, wingtips, harness pod, harness stripe, helmet.
const scheme = (name, le, body, te, tip, pod, stripe, helmet) => ({ name, le, body, te, tip, pod, stripe, helmet });
const SCHEMES = {
  glacier: scheme('Glacier', '#19a3d6', '#f3f6f9', '#1b2a45', '#19a3d6', '#1b2a45', '#19a3d6', '#f3f6f9'),
  ember: scheme('Ember', '#ff5b1f', '#fff0e2', '#3a1d34', '#ff2e63', '#2a1726', '#ff5b1f', '#ff2e63'),
  volt: scheme('Volt', '#d2f53c', '#262a33', '#0f1115', '#d2f53c', '#0f1115', '#d2f53c', '#262a33'),
  sunset: scheme('Sunset', '#ff8a1f', '#ffd166', '#7b2cbf', '#ef476f', '#3c1053', '#ff8a1f', '#ffd166'),
  carbon: scheme('Carbon', '#e8e8e8', '#2b2d31', '#121316', '#e2231a', '#121316', '#e2231a', '#121316'),
  gold: scheme('Gold', '#ffe08a', '#d4a017', '#5a3d00', '#fff4cc', '#3a2800', '#ffe08a', '#d4a017')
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
// m: tubes and arms are built in rings no farther apart than this, so that one that passes your face is drawn right (own-body.js, closeUp)
const PIECE = 0.25;
function rod(a, b, r, mat) {
  const d = new V3().subVectors(b, a),
    m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 6, Math.ceil(d.length() / PIECE)), mat);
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
   The arms and the hang strap follow the drop. In your own helmet cam the figure is put where your eyes are instead (render/own-body.js). */
const UPRIGHT_DROP = 0.2, // m: how much lower the upright pilot hangs (8 in)
  FIGURE = new THREE.Group();
FIGURE.name = 'figure';
let PILOT_HELMET = null, // the helmet's mesh
  hangDrop = 0; // m: the drop right now (0 prone .. UPRIGHT_DROP upright)
const LEGS = { g: null, tail: null, hipZ: 0.12, l: [], ph: 0, lastT: 0, lp: new V3(), on: 0, lift: 0, liftS: 0 }; // your pilot's legs (poseLegs)
/* The control frame's parts, for the crash breakage (src/render/crash-fx.js): tubes dl/dr/base, wires, corner points A/BL/BR.
   grip: how far the hands' place on a curved base tube is from the straight line between the corners (m, in the glider's frame), gripTurn: how
   the bar is turned there on the right (rad); both from src/render/base-tube.js, 0 for a straight bar. */
const FRAME = { grip: new V3(), gripTurn: 0 };
/* Helmet cam (v false): you are the pilot's head, so your own helmet and the hang strap are not drawn. The rest of the body is drawn where your
   eyes say it is (render/own-body.js, posed in updatePilot); the legs are left out (updatePilot). */
function setPilotSelfVisible(v) {
  body.visible = true;
  PILOT_HELMET.visible = v;
  if (strap) strap.visible = v;
  for (const a of arms) a.arm.visible = a.hand.visible = true;
  SW.ownBody.set(!v);
}
/* Where the prone pilot's eye is, in the glider's frame. At neutral bar it sits a little behind the base tube; pulling in slides it forward
     past the bar, pushing out slides it back, as the body swings on the hang strap. Sideways it follows the weight shift. Scales with the
     glider's control frame. */
function helmetEyeLocal(out) {
  const p = (S.eyeP != null ? S.eyeP : input.pitch || 0) * (S.pose || 0),
    barZ = -1.05 * rig.scale.z;
  return out.set(body.position.x, -1.3, barZ + 0.45 + 0.065 - (p > 0 ? 0.6 * p : 0.3 * p));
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
  FRAME.base.name = 'bar'; // (found by name in the rival copies: SW.rivals.styleModels below)
  Object.assign(FRAME, { A, BL, BR, mat: carbon });
  rig.add(FRAME.dl, FRAME.dr, FRAME.base, strap);
  // Bracing wires: one line from `from` to each point of `to`.
  const wireMat = new THREE.LineBasicMaterial({ color: 0x3a414c, transparent: true, opacity: 0.6 });
  const wireLines = pairs => new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pairs.flat()), wireMat);
  const cornerWires = (l, r) => [
    [BL, l],
    [BR, r]
  ];
  const nose = new V3(0, -0.05, -2.4),
    rear = new V3(0, 0.08, 0.9);
  FRAME.wires = wireLines([
    ...cornerWires(nose, nose),
    ...cornerWires(new V3(-SPAN * 0.55, -0.1, -0.85), new V3(SPAN * 0.55, -0.1, -0.85)),
    ...cornerWires(rear, rear)
  ]);
  rig.add(FRAME.wires);
  // Kingpost and top wires: the Falcon and Sport 3 have them; the RX is topless.
  const KT = new V3(0, 1.05, -0.4),
    king = new THREE.Group();
  king.add(rod(new V3(0, 0.12, -0.4), KT, 0.03, carbon));
  king.add(
    wireLines([
      [KT, new V3(0, 0, -2.45)],
      [KT, new V3(0, 0.12, 0.92)],
      [KT, new V3(-SPAN * 0.55, -0.05, -0.9)],
      [KT, new V3(SPAN * 0.55, -0.05, -0.9)]
    ])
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
  // One piece of the pilot: its shape, colour, size and place, added to parent.
  const part = (parent, geo, mat, scale, at, shadow) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.scale.set(...scale);
    mesh.position.set(...at);
    mesh.castShadow = shadow;
    parent.add(mesh);
    return mesh;
  };
  part(FIGURE, podGeo, podMat, [0.32, 0.34, 0.62], [0, 0, -0.48], true);
  const stripe = part(FIGURE, new THREE.SphereGeometry(1, 18, 8), stripeMat, [0.33, 0.12, 0.5], [0, 0.1, -0.35], false);
  const tail = new THREE.Group();
  tail.name = 'tail';
  tail.position.set(0, 0, HIP_Z);
  FIGURE.add(tail);
  part(tail, podGeo, podMat, [0.3, 0.32, 0.62], [0, 0, 0.44], true);
  part(tail, stripe.geometry, stripeMat, [0.31, 0.11, 0.45], [0, 0.1, 0.38], false);
  LEGS.tail = tail;
  LEGS.hipZ = HIP_Z;
  PILOT_HELMET = part(FIGURE, new THREE.SphereGeometry(0.22, 14, 10), helmetMat, [1, 1, 1], [0, 0.08, -1.25], false);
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
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 1, 6, 1 / PIECE), suit);
    arm.castShadow = true;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), suit);
    glider.add(arm, hand);
    arms.push({ arm, hand, sd });
  }
})();
/* Legs, for launch and landing. From S.pose alone (0 upright .. 1 prone), so the highlight reel, which replays S.pose, shows them too:
     upright the legs are out of the front of the harness and the boot hangs back behind them; going prone the legs fold back into the boot as
     it swings up into line. On the ground they run in step with how fast the hang point really moves (no sliding feet); in the air they hang
     a little forward. Drawing only: nothing here touches the flying. */
const _H = new V3(),
  _K = new V3(),
  _F = new V3(),
  _d = new V3(),
  UP = new V3(0, 1, 0);
// Stretch and turn a limb (a 1 m cylinder along y) so it runs from a to b.
function limbTo(m, a, b) {
  _d.subVectors(b, a);
  const L = _d.length();
  m.position.copy(a).addScaledVector(_d, 0.5);
  m.scale.set(1, Math.max(0.001, L), 1);
  if (L > 1e-4) m.quaternion.setFromUnitVectors(UP, _d.multiplyScalar(1 / L));
}
const STANCE_HIP = 0.43, // rad (25 deg): thighs forward when standing on the ground
  STANCE_KNEE = 0.88, // rad (50 deg): knees bent, so the shins come back under the hips
  CROUCH_HIP = 1.0, // rad: extra thigh swing at a full crouch (f = 1), when the ground comes up under the feet
  CROUCH_KNEE = 1.9, // rad: extra knee bend at a full crouch (with CROUCH_HIP the shoe stays about under the hip)
  MAX_LIFT = 0.35, // m: most the figure is lifted toward the hang point when a crouch is not enough (just before touchdown)
  SHOE_HALF = 0.04; // m: half the shoe's height (its box is 0.08 m in the figure's z, which is down when upright)
/* Hip, knee and foot of leg l (into _H, _K, _F, in the figure's frame). u: how far the legs are out (0..1); phi: the thigh's swing forward
   from straight down; kap: the knee's bend (rad). The thigh and shin lengths, m: standing on the ground the soles sit on it: the hang point
   is 2.7 m up (src/sim/launch.js) = body 1.55 + UPRIGHT_DROP 0.2 + hip 0.14 + legs 0.75 (thigh x cos(hip) + shin x cos(hip - knee) in the
   stance above) + shoe 0.07, within 2 mm. Change UPRIGHT_DROP and these, or the stance, together. */
function legJoints(l, u, phi, kap) {
  const thigh = 0.345 * u + 0.05,
    shin = 0.375 * u + 0.05,
    a2 = phi - kap;
  _H.set(l.sd * 0.12, lerp(0, -0.07, u), LEGS.hipZ + 0.02);
  _K.set(l.sd * 0.13, _H.y - thigh * Math.sin(phi), _H.z + thigh * Math.cos(phi)); // (phi > 0: the thigh swings forward, to -y)
  _F.set(l.sd * 0.13, _K.y - shin * Math.sin(a2), _K.z + shin * Math.cos(a2));
}
// Put leg l's thigh, shin and shoe on the joints legJoints found.
function drawLeg(l, u) {
  limbTo(l.th, _H, _K);
  limbTo(l.sh, _K, _F);
  l.so.position.set(_F.x, _F.y - 0.07 * u, _F.z + 0.03);
  l.so.scale.setScalar(Math.max(0.01, u));
}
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
    const legTo = f => {
      // f: how far the leg folds up toward a crouch (0 as posed .. 1 knee high), so the shoe stays on the ground (below)
      legJoints(l, u, phi + CROUCH_HIP * f * u, kap + CROUCH_KNEE * f * u);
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
    drawLeg(l, u);
  }
}
const _sh = new V3(),
  _hd = new V3(),
  _ad = new V3();
/* Where the hand on side sd (-1 left, 1 right) holds the control frame, in the glider's frame. pz: 1 prone, hands on the base tube; 0 upright,
   hands part way up the down tubes (from the apex at (0,-0.02,-0.55) to the corners at (+-0.75,-1.8,-1.05)). The bar scales with the glider. */
function handAt(sd, pz, out) {
  const dn = lerp(0.52, 1, pz);
  return out
    .set(sd * lerp(0.75 * dn, 0.42, pz) * rig.scale.x, -0.02 - 1.78 * dn, (-0.55 - 0.5 * dn) * rig.scale.z)
    .addScaledVector(FRAME.grip, pz);
}
/* Draw one arm (a: { arm, hand, sd }) from the shoulder on the hanging body b to the hand on the control frame (handAt). drop: how far the
   figure hangs below the body's origin (m). own: in your helmet cam, where that shoulder is instead (render/own-body.js, the glider's frame). */
function poseArm(a, b, drop, pz, own) {
  if (own) _sh.copy(own);
  else
    _sh
      .set(a.sd * 0.24, 0.12, -0.95 + drop)
      .applyQuaternion(b.quaternion)
      .add(b.position);
  handAt(a.sd, pz, _hd);
  _ad.subVectors(_hd, _sh);
  a.arm.position.copy(_sh).addScaledVector(_ad, 0.5);
  a.arm.scale.set(1, _ad.length(), 1);
  a.arm.quaternion.setFromUnitVectors(UP, _ad.normalize());
  a.hand.position.copy(_hd);
}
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
// 0 upright, hands on the down tubes .. 1 prone, hands on the base tube (handAt).
const handsProne = () => U.smooth(0.15, 0.85, S.pose || 0);
function updatePilot(t) {
  const own = SW.ownBody.on ? SW.ownBody : null; // your own helmet cam: the body goes where your eyes are
  // Upright: the figure hangs lower (UPRIGHT_DROP, eased in with the same curve as the legs). Toward the feet is +z in the body's frame.
  hangDrop = UPRIGHT_DROP * (1 - U.smooth(0.08, 0.75, clamp(S.pose || 0, 0, 1)));
  FIGURE.position.set(0, 0, hangDrop);
  FIGURE.quaternion.set(0, 0, 0, 1);
  FIGURE.scale.set(1, 1, 1);
  poseLegs(t); // (may lift the figure, LEGS.lift, when the ground is close under the feet)
  LEGS.liftS = Math.max(LEGS.lift, LEGS.liftS - 0.02); // what is drawn: eased, so the figure never jumps
  if (LEGS.liftS) {
    FIGURE.position.z = hangDrop - LEGS.liftS;
    FIGURE.updateMatrixWorld(true);
  }
  aimStrap();
  const drop = FIGURE.position.z;
  if (own) {
    own.pose();
    LEGS.g.visible = false;
  }
  for (const a of arms) poseArm(a, body, drop, handsProne(), own && own.shoulders[a.sd]);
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
  // (prone: legs in, boot in line; poseRivalPilot below stands them up on the ground)
  const legs = rb.getObjectByName('legs'),
    tail = rb.getObjectByName('tail'),
    P = (m.userData.pilot = { rb, up: 0, ph: 0, key: '', arms: [], legs, fig: legs.parent, tail });
  legs.visible = false;
  tail.rotation.set(0, 0, 0);
  P.l = [-1, 1].map((sd, k) => ({
    sd,
    th: legs.children[k * 3],
    sh: legs.children[k * 3 + 1],
    so: legs.children[k * 3 + 2],
    ph: sd > 0 ? Math.PI : 0
  }));
  for (const a of arms) {
    const arm = m.children[glider.children.indexOf(a.arm)],
      hand = m.children[glider.children.indexOf(a.hand)];
    P.arms.push({ arm, hand, sd: a.sd });
  }
  poseRivalPilot(m, 0, 0, 0, 0); // prone to start
  return m;
}
/* The other pilots' bodies: the same pose as yours where it is cheap. up: 0 prone .. 1 standing upright
   (src/modes/rivals.js pose eases it: standing while they wait, walk up and run, swinging prone after take-off, upright again on final
   and landed). pitch: the glider's pitch (rad, nose up > 0), which the hanging pilot cancels so they hang plumb, as you do on the ramp.
   sp: their speed over the ground (m/s) for the stride. Legs as in poseLegs, but with no fitting to the ground (their hang point is held
   2.7 m over it while they stand, which puts the soles on it). Prone, with nothing changing, nothing is redone. Drawing only. */
function poseRivalPilot(m, up, pitch, sp, dt) {
  const P = m.userData.pilot;
  const u = 1 - U.smooth(0.08, 0.75, 1 - up), // legs out (as in poseLegs, from pose = 1 - up)
    key = up < 0.001 ? 'prone' : up > 0.999 && sp < 0.05 ? 'stand' + pitch.toFixed(3) : '';
  if (key && P.key === key) return; // (prone, or standing still, and already drawn so: a field of waiting pilots costs nothing)
  P.key = key;
  P.rb.rotation.set(up * (Math.PI / 2) - up * pitch, 0, 0);
  P.rb.position.set(0, -1.55, 0);
  P.fig.position.set(0, 0, UPRIGHT_DROP * u);
  P.tail.rotation.set(-1.15 * (1 - U.smooth(0.05, 0.85, 1 - up)), 0, 0);
  P.legs.visible = u > 0.04;
  if (P.legs.visible) {
    const run = clamp(sp / 4, 0, 1);
    P.ph += (sp / 1.7) * Math.PI * 2 * dt;
    for (const l of P.l) {
      const ph = P.ph + l.ph,
        phi = lerp(-0.9, STANCE_HIP + 0.5 * Math.sin(ph) * run, u),
        kap = (STANCE_KNEE + 1.0 * Math.max(0, Math.sin(ph + 1.3)) * run) * u;
      legJoints(l, u, phi, kap);
      drawLeg(l, u);
    }
  }
  // arms: hands on the base tube prone, part way up the down tubes upright (as updatePilot)
  P.rb.updateMatrix();
  for (const a of P.arms) poseArm(a, P.rb, P.fig.position.z, U.smooth(0.15, 0.85, 1 - up), null);
}
SW.rivals.posePilot = poseRivalPilot;
SW.rivals.init(scene, makeRival);
/* The other pilots' gliders look like the one you fly: the same size (rig scale), the same base tube, and the kingpost on the Falcon and Sport 3. Their copies
   were made when this file loaded, before a glider was picked, so they are matched again every time a flight is set up (SW.rivals.reset
   calls this). Looks only: how they fly comes from the glider numbers in SW.rivals.reset. */
SW.rivals.styleModels = () => {
  for (const r of SW.rivals.list) {
    const rr = r.mesh.getObjectByName('rig'),
      kk = r.mesh.getObjectByName('kingpost'),
      bar = r.mesh.getObjectByName('bar');
    if (rr) rr.scale.copy(rig.scale);
    if (bar) {
      bar.geometry = SW.baseTube ? SW.baseTube.geo : FRAME.base.geometry;
      bar.position.copy(FRAME.base.position);
      bar.quaternion.copy(FRAME.base.quaternion);
    }
    r.mesh.userData.pilot.key = ''; // (their hands: posed again, on this glider's bar)
    if (kk) kk.visible = FRAME.king.visible;
  }
};
let rivalT = 0,
  lastPlace = 0;
const ordinal = n => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
const xcPlace = () => SW.rivals.place(SW.xc.distance(S.pos), SW.xc.reachedGoal ? SW.xc.goalTime : 0);
