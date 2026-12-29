/* The 3D glider and pilot model (sail texture, frame, harness), colour schemes.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: modes/medals.js, util/util.js, app/shared.js, render/gfx.js, modes/rivals.js, modes/xc.js,
     THREE (three.js r128, loaded from index.html).
   Used by: config/gliders.js, app/run-state.js, sim/collision.js, sim/scoring.js, render/camera.js, ui/hud.js, ui/menus.js,
     app/main-loop.js.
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
    helmet: '#ffd166',
    unlock: 4
  },
  carbon: {
    name: 'Carbon',
    le: '#e8e8e8',
    body: '#2b2d31',
    te: '#121316',
    tip: '#e2231a',
    pod: '#121316',
    stripe: '#e2231a',
    helmet: '#121316',
    unlock: 9
  },
  gold: {
    name: 'Gold',
    le: '#ffe08a',
    body: '#d4a017',
    te: '#5a3d00',
    tip: '#fff4cc',
    pod: '#3a2800',
    stripe: '#ffe08a',
    helmet: '#d4a017',
    unlock: 15
  }
};
const unlocked = k => !SCHEMES[k].unlock || SW.medals.total() >= SCHEMES[k].unlock;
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
glider.add(rig);
const sailMat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
const podMat = new THREE.MeshLambertMaterial(),
  stripeMat = new THREE.MeshLambertMaterial(),
  helmetMat = new THREE.MeshLambertMaterial();
let schemeKey = SCHEMES[store.get('scheme')] && unlocked(store.get('scheme')) ? store.get('scheme') : 'glacier';
function applyScheme(key) {
  if (!unlocked(key)) {
    showFlash(`EARN ${SCHEMES[key].unlock} MEDALS`, 'bad');
    buildSwatches();
    return;
  }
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
  sailBase = null;
const arms = [];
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
  const carbon = new THREE.MeshLambertMaterial({ color: lin(0x1b1e24) });
  const A = new V3(0, -0.02, -0.55),
    BL = new V3(-0.75, -1.8, -1.05),
    BR = new V3(0.75, -1.8, -1.05);
  rig.add(
    rod(A, BL, 0.045, carbon),
    rod(A, BR, 0.045, carbon),
    rod(BL, BR, 0.04, carbon),
    rod(new V3(0, 0, 0), new V3(0, -1.25, 0), 0.02, carbon)
  );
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
  rig.add(new THREE.LineSegments(wires, new THREE.LineBasicMaterial({ color: 0x3a414c, transparent: true, opacity: 0.6 })));
  const pod = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), podMat);
  pod.scale.set(0.32, 0.34, 1.15);
  pod.position.set(0, 0, 0.05);
  pod.castShadow = true;
  body.add(pod);
  const stripe = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 8), stripeMat);
  stripe.scale.set(0.33, 0.12, 0.9);
  stripe.position.set(0, 0.1, 0.1);
  body.add(stripe);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), helmetMat);
  helmet.position.set(0, 0.08, -1.25);
  body.add(helmet);
  body.position.set(0, -1.55, 0);
  glider.add(body);
  const suit = new THREE.MeshLambertMaterial({ color: lin(0x23272e) });
  for (const sd of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 1, 6), suit);
    arm.castShadow = true;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), suit);
    glider.add(arm, hand);
    arms.push({ arm, hand, sd });
  }
})();
const _sh = new V3(),
  _hd = new V3(),
  _ad = new V3(),
  _yUp = new V3(0, 1, 0);
function updatePilot(t) {
  for (const a of arms) {
    _sh
      .set(a.sd * 0.24, 0.12, -0.95)
      .applyQuaternion(body.quaternion)
      .add(body.position);
    _hd.set(a.sd * 0.42 * rig.scale.x, -1.8, -1.05 * rig.scale.z); // hands on the control bar, which scales with the glider
    _ad.subVectors(_hd, _sh);
    const len = _ad.length();
    a.arm.position.copy(_sh).addScaledVector(_ad, 0.5);
    a.arm.scale.set(1, len, 1);
    a.arm.quaternion.setFromUnitVectors(_yUp, _ad.normalize());
    a.hand.position.copy(_hd);
  }
  if (!sailGeo) return;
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
// See-through copy of the glider that replays a ghost run, with the pilot name above it.
const ghostMesh = glider.clone(true);
const ghostMat = new THREE.MeshBasicMaterial({ color: 0xcfeaff, transparent: true, opacity: 0.32, depthWrite: false });
ghostMesh.traverse(o => {
  if (o.isMesh || o.isLine) {
    o.material = o.isLine ? new THREE.LineBasicMaterial({ color: 0xcfeaff, transparent: true, opacity: 0.25 }) : ghostMat;
    o.castShadow = false;
  }
});
// Rival gliders for cross-country: copies of the glider, prone pilot, each in its own sail colours.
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
  for (const a of arms) {
    const arm = m.children[glider.children.indexOf(a.arm)],
      hand = m.children[glider.children.indexOf(a.hand)];
    const sh = new V3(a.sd * 0.24, 0.12 - 1.55, -0.95),
      hd = new V3(a.sd * 0.42, -1.8, -1.05),
      d = new V3().subVectors(hd, sh);
    arm.position.copy(sh).addScaledVector(d, 0.5);
    arm.scale.set(1, d.length(), 1);
    arm.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.normalize());
    hand.position.copy(hd);
  }
  return m;
}
SW.rivals.init(scene, makeRival);
let rivalT = 0,
  lastPlace = 0;
const ordinal = n => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
const xcPlace = () => SW.rivals.place(SW.xc.distance(S.pos), SW.xc.reachedGoal ? SW.xc.goalTime : 0);
let ghostLabel = null;
function setGhostLabel(name) {
  if (ghostLabel) {
    ghostMesh.remove(ghostLabel);
    ghostLabel.material.map.dispose();
    ghostLabel.material.dispose();
  }
  const tex = E.canvasTex(
    256,
    48,
    (g, w, h) => {
      g.fillStyle = 'rgba(12,24,40,.7)';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#cfeaff';
      g.font = 'bold 30px "Barlow Condensed", Arial Narrow, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(`GHOST · ${name}`.slice(0, 26), w / 2, h / 2 + 1);
    },
    true
  );
  ghostLabel = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  ghostLabel.scale.set(8, 1.5, 1);
  ghostLabel.position.set(0, 2.6, 0);
  ghostLabel.renderOrder = 6;
  ghostMesh.add(ghostLabel);
}
ghostMesh.visible = false;
scene.add(ghostMesh);
const ghostQ = new Q();
