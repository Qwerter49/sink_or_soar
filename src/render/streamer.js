/* Launch wind markers: streamers beside the red line and a big windsock beside the ramp, all reading the launch wind (LW, src/sim/launch.js).
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js, util/util.js, sim/flight-state.js, sim/launch.js, THREE (three.js r128, loaded from index.html).
   Used by: app/run-state.js, app/main-loop.js.
*/
'use strict';
/* ---------- Streamers ----------
     Calm: the ribbon hangs. The stronger the wind the flatter it flies (level at about 15 mph); it points the way the air moves and
     flutters faster in a gust, so a cross or a lull can be seen before you go.
: what used to be the "windsock" is a streamer, half its old size, and on a ramp there are two, one at each side of
     the ramp just past the red line, standing on the ground (the old one stood 6 m ahead of the pilot, over the drop). */
const STREAM_K = 0.5,
  STREAM_N = 12,
  STREAM_LEN = 3.6 * STREAM_K,
  STREAM_W = 0.32 * STREAM_K,
  POLE_H = 5.5 * STREAM_K;
const streamPoleMat = new THREE.MeshLambertMaterial({ color: 0x8a8f96 }),
  streamMat = new THREE.MeshBasicMaterial({ color: 0xff5a1f, side: THREE.DoubleSide });
function makeStreamer() {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * STREAM_K * 1.4, 0.07 * STREAM_K * 1.4, POLE_H + 0.6, 6), streamPoleMat);
  pole.position.y = (POLE_H + 0.6) / 2 - 0.6;
  g.add(pole); // (60 cm into the ground: no gap under it on a slope)
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((STREAM_N + 1) * 2 * 3), 3));
  {
    const idx = [];
    for (let i = 0; i < STREAM_N; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    geo.setIndex(idx);
  }
  const rib = new THREE.Mesh(geo, streamMat);
  rib.frustumCulled = false;
  g.add(rib);
  scene.add(g);
  return { g, geo, ph: Math.random() * 10 };
}
const streamers = [makeStreamer(), makeStreamer(), makeStreamer()]; // (the third: world.launchStreamers, e.g. Lookout's paraglider slope)
/* ---------- The launch windsock ----------
: a big sock to the left of and behind the launching pilot, about half way up the ramp, that shows the big movements of
     the launch wind: it follows the wind with a lot of inertia (about 2 s), so it shows the cycles and the general direction, not each flutter.
     Same sock as the LZ's (5 orange/white bands, straight out at 15 kt, half way up by ~5 kt). Only on ramp worlds (world.ramp). */
const SOCK_POLE = 8.5,
  SOCK_K = 1.3;
const sockGrp = new THREE.Group(),
  sockPivot = new THREE.Group();
let sockBase = null;
const sockBend = (droop, fill) => {
  // bend the cloth down from the ring by droop (rad) at the tail; mouth fixed on the ring
  const P = sockSock.geometry.attributes.position,
    a = P.array,
    L = lerp(0.85, 1, fill),
    w = lerp(0.6, 1, fill);
  for (let i = 0; i < a.length; i += 3) {
    const z = sockBase[i + 2] * L,
      k = sockBase[i + 2] / 4.6,
      s = 1 + (w - 1) * k,
      x = sockBase[i] * s,
      y = sockBase[i + 1] * s,
      th = droop * SW.util.smooth(0, 1.8, z);
    const c = Math.cos(th),
      sn = Math.sin(th);
    a[i] = x;
    a[i + 1] = y * c - z * sn;
    a[i + 2] = y * sn + z * c;
  }
  P.needsUpdate = true;
  sockSock.geometry.computeVertexNormals();
};
let sockSock = null;
{
  const cv = document.createElement('canvas');
  cv.width = 16;
  cv.height = 128;
  const c = cv.getContext('2d');
  if (c)
    for (let b = 0; b < 5; b++) {
      c.fillStyle = b % 2 ? '#f6f6f2' : '#ff5a14';
      c.fillRect(0, 128 - ((b + 1) * 128) / 5, 16, 128 / 5);
    }
  const metal = new THREE.MeshLambertMaterial({ color: 0x9a9ea4 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, SOCK_POLE + 0.8, 6), metal);
  pole.position.y = (SOCK_POLE + 0.8) / 2 - 0.8;
  sockGrp.add(pole);
  const geo = new THREE.CylinderGeometry(0.32, 0.62, 4.6, 14, 5, true);
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0, 2.3); // mouth at the pole, tip downwind (+z)
  sockSock = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: new THREE.CanvasTexture(cv), side: THREE.DoubleSide }));
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.04, 6, 18), metal);
  // ("the big O is always standing up ... an O on a pivoting pole with a windsock around it"): the hoop only turns on the pole; the
  // cloth hangs from the top of the hoop and is what droops in light wind.
  // ("in no wind the cloth sock should still be fully connected to the O ring"): the cloth is bent, not swung: its mouth stays on
  // the ring and each ring of the cloth further back bends down a little more (sockBend, every frame).
  sockBase = geo.attributes.position.array.slice();
  sockPivot.position.y = SOCK_POLE - 0.4;
  sockPivot.scale.setScalar(SOCK_K);
  sockPivot.add(sockSock, hoop);
  sockGrp.add(sockPivot);
  sockGrp.visible = false;
  scene.add(sockGrp);
}
let sockYaw = null,
  sockFill = 0,
  sockT = 0,
  sockLast = 0;
/* On a ramp: the streamers just past the red line at its two sides, the sock left of the ramp half way up. Elsewhere (a cliff edge) one
     streamer beside the start, level with the pilot. */
function placeStreamer() {
  const r = E.world && E.world.ramp,
    h = S.heading,
    rx = -h.z,
    rz = h.x; // (rx, rz: to the pilot's right)
  if (r && r.wF) {
    const top = E.groundAt(r.x, r.zEnd + 0.3);
    streamers.slice(0, 2).forEach((s, i) => {
      const side = i ? 1 : -1,
        x = r.x + side * (r.wF - 3); // (a little in onto the ramp) // (both ramps run along z with x across)
      let z = r.zEnd - 1,
        g = E.groundAt(x, z);
      if (g < top - 3) {
        z = r.zEnd + 0.4;
        g = E.groundAt(x, z);
      } // (a deck out over the drop, Henson's: on the deck at the red line instead)
      s.g.position.set(x, g, z);
      s.g.visible = true;
    });
    const ex = E.world.launchStreamers && E.world.launchStreamers[0];
    streamers[2].g.visible = !!ex;
    if (ex) streamers[2].g.position.set(ex.x, E.groundAt(ex.x, ex.z), ex.z);
    const zm = (r.zEnd + r.zTop) / 2,
      hw = lerp(r.wF, r.wB || r.wF, 0.5),
      sx = r.x - rx * (hw + 4),
      sz = zm - rz * (hw + 4);
    sockGrp.position.set(sx, E.groundAt(sx, sz), sz);
    sockGrp.visible = true;
  } else {
    const ahead = S.edgeD >= 0 ? 0.3 : 6,
      side = S.edgeD >= 0 ? 4 : 5;
    const x = S.pos.x + h.x * ahead + rx * side,
      z = S.pos.z + h.z * ahead + rz * side;
    streamers[0].g.position.set(x, Math.max(E.groundAt(x, z), S.launchG - 0.2), z);
    streamers[0].g.visible = true;
    streamers[1].g.visible = false;
    streamers[2].g.visible = false;
    sockGrp.visible = false;
  }
}
const _sd = new V3(),
  _sp = new V3(),
  _sw = new V3(),
  _st = new V3(),
  V3UP = new V3(0, 1, 0);
function updateStreamer(t) {
  const spd = LW.speed,
    mph = spd * 2.237;
  if (spd > 0.05) _sd.set(LW.x, 0, LW.z).divideScalar(spd);
  else _sd.set(-S.heading.x, 0, -S.heading.z);
  const th = Math.min(84, mph * 5.6 + 4) * DEG,
    ct = Math.cos(th),
    st = Math.sin(th); // angle from hanging straight down
  _sp.set(-_sd.z, 0, _sd.x); // across the wind
  _sw
    .copy(_sp)
    .multiplyScalar(1 - st)
    .addScaledVector(V3UP, st)
    .normalize(); // ribbon width: across when hanging, upright when flying
  const seg = STREAM_LEN / STREAM_N,
    f = 5 + spd * 1.6,
    amp = (0.05 + 0.012 * spd) * STREAM_K;
  for (const s of streamers) {
    if (!s.g.visible) continue;
    const P = s.geo.attributes.position.array,
      ts = t + s.ph;
    _st.set(0, POLE_H - 0.05 * STREAM_K, 0);
    for (let i = 0; i <= STREAM_N; i++) {
      if (i > 0) {
        const w = Math.sin(ts * f - i * 0.9) * amp * i,
          sag = 0.03 * i * (1 - Math.min(1, mph / 25)); // the tail sags a little in light air
        _st.x += _sd.x * st * seg + _sp.x * w * 0.35;
        _st.z += _sd.z * st * seg + _sp.z * w * 0.35;
        _st.y += -ct * seg - sag * seg + w * 0.25 * st;
      }
      const k = i * 6,
        hw = (STREAM_W / 2) * (1 - (0.35 * i) / STREAM_N);
      P[k] = _st.x + _sw.x * hw;
      P[k + 1] = _st.y + _sw.y * hw;
      P[k + 2] = _st.z + _sw.z * hw;
      P[k + 3] = _st.x - _sw.x * hw;
      P[k + 4] = _st.y - _sw.y * hw;
      P[k + 5] = _st.z - _sw.z * hw;
    }
    s.geo.attributes.position.needsUpdate = true;
  }
  if (sockGrp.visible) {
    const dt = clamp(t - sockLast, 0, 0.1);
    sockLast = t;
    sockT += dt;
    const kt = spd * 1.944,
      k = Math.pow(clamp(kt / 15, 0, 1), 0.6),
      ease = 1 - Math.exp(-dt * 0.5); // (slow: the big movements only)
    if (spd > 0.2) {
      const y = Math.atan2(LW.x, LW.z);
      if (sockYaw === null) sockYaw = y;
      sockYaw += Math.atan2(Math.sin(y - sockYaw), Math.cos(y - sockYaw)) * ease;
    }
    sockFill += (k - sockFill) * ease;
    sockPivot.rotation.y = (sockYaw || 0) + 0.05 * sockFill * Math.sin(sockT * (1.5 + 2 * sockFill));
    sockBend((1 - sockFill) * 1.42 + 0.04 * sockFill * Math.sin(sockT * 2.9 + 1), sockFill); // the cloth: tail ~81 deg below level when limp, level at 15 kt (the hoop stays upright, the mouth on it)
  }
}
