/* The milk run: "fly from the starting location to the other location's LZ, with the final task being going over the other
   place's launch". Lookout and Henson's Gap are joined into one map (joined.js), so each site gets one more task, 'milk': launch at home,
   fly the 50 km to the other site, turnpoint over its launch, goal in its LZ.
   Neither site's own lift reaches far past its own valley, so this file adds the air in between: a field of cycling valley/plateau thermals
   (each with its cumulus and shadow) along the corridor, in Lookout's frame, moved into Henson's frame when Henson's is the host. Only where
   neither site's own thermals are (Lookout's past x 5 km, overlapping its last valley thermals; outside Henson's 50 m box), so both sites fly exactly as before.
   Its own random stream: the game's random order is untouched.
   Uses: util/util.js, world/worlds/joined.js, world/worlds/region-data.js, world/worlds/milk-map.js, world/engine-world.js, sim/wind.js,
     modes/xc.js, world/birds.js, world/canopy.js, world/grass.js, render/cloud-shade.js, world/worlds/hensons.js,
     world/worlds/lookout.js, modes/comp.js, THREE (three.js r128, loaded from index.html).
   Used by: modes/rivals.js, world/engine-world.js, world/worlds/milk-map.js, sim/free-score.js.
*/
(function () {
  'use strict';
  const L = SW.worlds.lookout,
    H = SW.worlds.hensons,
    J = SW.joined,
    RG = SW.regionData;
  if (!L || !H || !J || !RG) return;
  const { smooth, lerp, clamp } = SW.util;

  // Land cover of the region (150 m): 0 forest, 1 open, 2 built, 3 water
  const lcB = (t => {
    const b = atob(t),
      o = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i);
    return o;
  })(RG.lc);
  const cover = (x, z) => {
    const M = SW.milkMap;
    if (M && M.on) {
      const k = M.cover(Math.round((x - M.a0) / M.step), Math.round((z - M.c0) / M.step));
      if (k >= 0) return k;
    } // (the milk run's 40 m map when it is on)
    const ia = Math.round((x - RG.a0) / RG.step),
      ic = Math.round((z - RG.c0) / RG.step);
    if (ia < 0 || ic < 0 || ia >= RG.na || ic >= RG.nc) return 0;
    const k = ic * RG.na + ia;
    return (lcB[k >> 2] >> ((k & 3) * 2)) & 3;
  };
  const COVER_K = [0.9, 1.05, 1.12, 0];

  // The real route ("look up someone doing a milk run from Henson's to Lookout and use their route"). No public
  // tracklog turned up; Lucas Ridley's write-up of his Lookout - Henson's - Lookout flight (lucasridley.com, 2015) gives the line:
  // out from Lookout over Sand Mountain, across the Tennessee River gorge (a cloud street there, to 8,300 ft), up Walden Ridge to
  // Henson's; home the more direct way back across the gorge to Lookout. So, from Henson's: down Walden Ridge, over Signal Mountain,
  // across the gorge to Raccoon Mountain, across Lookout Valley onto the brow at Covenant College, down the ridge to launch.
  // Lookout's frame (real, unwarped): origin 34.89604 N -85.44618 W, x = metres along compass 30, z = along compass 120.
  const LL = (lat, lon) => {
    const n = (lat - 34.89604) * 111132,
      e = (lon + 85.44618) * 111320 * Math.cos((34.89604 * Math.PI) / 180);
    return { x: n * 0.8660254 + e * 0.5, z: -n * 0.5 + e * 0.8660254 };
  };
  const RT = { wald: LL(35.235, -85.345), sig: LL(35.1226, -85.3439), racc: LL(35.03, -85.412) }; // Walden Ridge, Signal Mountain (town), Raccoon Mountain
  const q = { x: 0, z: 0 },
    HR = J.H2L(0, -40, { x: 0, z: 0 }),
    B = J.H2L(250, -2075, { x: 0, z: 0 });
  const tpOf = (key, name) => {
    const t = L.xcTasks && L.xcTasks[key];
    const p = t && t.tps.find(p => p.name === name);
    return p ? { x: p.x, z: p.z } : null;
  };
  const COV = () => tpOf('xcp', 'COVENANT COLLEGE') || { x: 6543, z: -330 },
    SAND = () => tpOf('xcs', 'SAND MTN NORTH') || { x: 2600, z: -3700 };
  // More turnpoints along the way ("milk run needs more turnpoints to guide you in the right direction"): no leg longer
  // than ~7 km, each on a real feature of the line: thirds of Walden Ridge, Fairmount (town on the ridge), the Tennessee River gorge
  // crossing, Raccoon Mountain's upper reservoir (TVA pumped storage, the water on the plateau), the fields of Lookout Valley, the brow
  // north of launch, and the middle of the valley on the 9 km hop from launch over to Sand Mountain. Raccoon reservoir: centre of the region map's water cells above 480 m there.
  Object.assign(RT, { fair: LL(35.176143, -85.33319), res: { x: 16814, z: -4713 } });
  const along = (a, b, f) => ({ x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f });
  const NB = () => tpOf('xs2', 'NORTH BROW') || { x: 3400, z: -250 };
  // Henson's -> Lookout ([point in Lookout's frame, radius, name]); the way back runs the same points from Raccoon Mountain on, reversed.
  const toL = () => {
    const gorge = along(RT.sig, RT.racc, 3000 / Math.hypot(RT.racc.x - RT.sig.x, RT.racc.z - RT.sig.z));
    return [
      [along(HR, RT.wald, 1 / 3), 500, 'WALDEN RIDGE NORTH'],
      [along(HR, RT.wald, 2 / 3), 500, 'WALDEN RIDGE CENTRE'],
      [RT.wald, 600, 'WALDEN RIDGE'],
      [RT.fair, 500, 'FAIRMOUNT'],
      [RT.sig, 600, 'SIGNAL MOUNTAIN'],
      [gorge, 500, 'RIVER GORGE'],
      [RT.res, 500, 'RACCOON RESERVOIR'],
      [RT.racc, 600, 'RACCOON MOUNTAIN'],
      [along(RT.racc, COV(), 0.52), 500, 'LOOKOUT VALLEY'],
      [COV(), 400, 'COVENANT COLLEGE'],
      [NB(), 400, 'NORTH BROW']
    ];
  };
  const toH = () => {
    const back = toL().slice(0, 8).reverse(),
      S = SAND();
    return [
      [along({ x: 0, z: -80 }, S, 0.5), 500, 'VALLEY CROSSING'],
      [S, 500, 'SAND MTN NORTH'],
      [along(S, RT.racc, 0.42), 500, 'LOOKOUT VALLEY']
    ].concat(back);
  };
  // The two lines the thermals follow, through every turnpoint (both ways share Raccoon Mountain to Henson's): Henson's -> Lookout by Covenant,
  // and Lookout -> Henson's over Sand Mountain.
  const lines = () => [
    [HR].concat(
      toL().map(t => t[0]),
      [{ x: 0, z: -400 }]
    ),
    [{ x: 0, z: -400 }].concat(
      toH()
        .slice(0, 4)
        .map(t => t[0])
    )
  ];
  const own = (x, z) => (x < 5000 && z > -7000) || J.HW(J.L2H(x, z, q).x, q.z) > 0.8; // where a site's own air is (Lookout's stops short of Sand Mountain's far side)
  const N = 200,
    TOP = SW.CLOUD.base + 120,
    CLOUD_Y = SW.CLOUD.base + SW.CLOUD.up,
    RO_K = [1, 1, 1.05, 0.8, 0.65];
  const F = Array.from({ length: N }, (_, i) => ({ i, lx: 1e9, lz: 1e9, x: 1e9, z: 1e9, g0: 0, S: 0, R: 120, T: 600, ph: 0, on0: 0.65 }));
  let seed = 7,
    host = null,
    api = null;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  function roll() {
    const pts = [],
      segs = [];
    for (const l of lines())
      for (let i = 1; i < l.length; i++) segs.push({ a: l[i - 1], b: l[i], len: Math.hypot(l[i].x - l[i - 1].x, l[i].z - l[i - 1].z) });
    const tot = segs.reduce((s, g) => s + g.len, 0);
    // A milk run day is always the best day ("always a cloud street heavy day in the best direction to do a run"):
    // a cloud street down every leg of the route, a line of strong thermals 650-850 m apart under a line of cumulus, then scattered ones.
    for (const g of segs) {
      const ux = (g.b.x - g.a.x) / g.len,
        uz = (g.b.z - g.a.z) / g.len,
        o0 = (rnd() - 0.5) * 700;
      for (let d = 300 * rnd(); d < g.len; d += 650 + 200 * rnd()) {
        const o = o0 + (rnd() - 0.5) * 260,
          x = g.a.x + ux * d - uz * o,
          z = g.a.z + uz * d + ux * o;
        if (own(x, z) || pts.some(p => Math.hypot(p.x - x, p.z - z) < 450)) continue;
        pts.push({ x, z, S: 3.0 + 0.6 * rnd(), st: 1 });
      }
    }
    for (let k = 0; k < 4000 && pts.length < N; k++) {
      let u = rnd() * tot,
        g = segs[0];
      for (const sg of segs) {
        g = sg;
        if (u < sg.len) break;
        u -= sg.len;
      }
      const s = u / g.len,
        off = (rnd() + rnd() + rnd() - 1.5) * 2600,
        dx = (g.b.x - g.a.x) / g.len,
        dz = (g.b.z - g.a.z) / g.len; // most within ~1.5 km of the line, a few out to 4 km
      const x = g.a.x + (g.b.x - g.a.x) * s - dz * off,
        z = g.a.z + (g.b.z - g.a.z) * s + dx * off;
      if (own(x, z)) continue;
      const c = COVER_K[cover(x, z)];
      if (!c) continue; // never over the river or a lake
      if (rnd() > (c < 1 ? 0.7 : 1)) continue; // fields and towns trigger more of them than the forest
      if (pts.some(p => Math.hypot(p.x - x, p.z - z) < 520)) continue;
      pts.push({ x, z, S: (2.5 + 0.8 * rnd()) * c });
    }
    F.forEach((f, i) => {
      const p = pts[i];
      if (!p) {
        f.lx = f.lz = 1e9;
        f.S = 0;
        return;
      }
      f.lx = p.x;
      f.lz = p.z;
      f.S = p.S;
      f.on0 = p.st ? 0.85 : 0.65;
      f.R = 110 + 45 * rnd();
      f.T = 480 + 300 * rnd();
      f.ph = rnd() * f.T;
    });
    place();
  }
  // Everything here lives in Lookout's frame. When Henson's is the host, Lookout is its mounted site and owns the ground in between
  // (the engine gives the mounted site's lift there), so the field is built inside the mount: lift, clouds and ground all in Lookout's frame.
  const inL = fn => (host === H && SW.engine.mount ? SW.engine.withMount(SW.engine.mount, fn) : fn());
  function place() {
    // on the ground; hx/hz: where it is in the host's frame (the rival pilots and the birds fly in that)
    inL(() => {
      for (const f of F) {
        if (f.S <= 0) {
          f.x = f.z = f.hx = f.hz = 1e9;
          continue;
        }
        f.x = f.lx;
        f.z = f.lz;
        f.g0 = api ? api.gridH(f.x, f.z) : 0;
        if (host === H) {
          J.L2H(f.x, f.z, q);
          f.hx = q.x;
          f.hz = q.z;
        } else {
          f.hx = f.x;
          f.hz = f.z;
        }
      }
    });
  }
  const cyc = (f, t, on) => {
    const a = ((t + f.ph) % f.T) / f.T;
    f.a = a;
    f.on = a < on && f.S > 0;
    f.life = smooth(0, 0.1, a) * smooth(on, on - 0.1, a);
    f.top = smooth(0, 0.15, a);
    f.bot = smooth(on - 0.1, on, a);
    return f;
  };
  const lean = (f, y, Vm, k) => {
    const s = k * Math.max(0, y - f.g0);
    return [f.x + Vm.x * s, f.z + Vm.z * s];
  };
  const colLift = (f, P, Vm) => {
    // as Henson's valley thermals: core, sink ring, grows from the ground up and dies from the ground up
    const [cx, cz] = lean(f, P.y, Vm, 0.3 / 2.8),
      dx = P.x - cx,
      dz = P.z - cz,
      d2 = dx * dx + dz * dz;
    if (d2 > 2.56 * f.R * f.R) return 0;
    const yt = f.g0 + (TOP + 40 - f.g0) * f.top,
      yb = f.g0 + (TOP + 40 - f.g0) * f.bot - 30,
      u = Math.sqrt(d2) / f.R;
    const core = u <= 1 ? smooth(1, 0.55, u) : -0.25 * Math.pow(Math.sin((Math.PI * (u - 1)) / 0.6), 2);
    return core * smooth(yb - 40, yb + 40, P.y) * smooth(yt + 40, yt - 60, P.y);
  };
  const on = () => SW.engine && SW.engine.world === host && host;
  const wl = () => (SW.wind ? clamp(SW.wind.level | 0, 0, 4) : 1);
  const shadows = [];
  const ww = { x: 0, z: 0, speed: 0 },
    rw = { x: 0, z: 0, speed: 0 };

  // Built after each site (an add-on hook: its own random stream, after the joined site is mounted).
  SW.worldHooks = SW.worldHooks || [];
  SW.milkRun = {};
  SW.worldHooks.push((a, world) => {
    host = null;
    api = null;
    shadows.length = 0;
    if (world !== L && world !== H) return;
    host = world;
    api = a;
    const { THREE } = a,
      SUN = a.SUN_DIR,
      hs = []; // hs: each cloud's centre in Lookout's frame (shadows: the same, moved into the host's frame)
    seed = 7;
    roll();
    inL(() => {
      const vis = F.map(f => {
        const c = {
          f,
          grp: new THREE.Group(),
          mat: new THREE.SpriteMaterial({ map: a.cloudTex, transparent: true, opacity: 0, depthWrite: false, fog: false }),
          cs: { x: 0, z: 0, r: 1, op: 0 }
        };
        c.mat.color.setScalar(1.3);
        for (let j = 0; j < 3; j++) {
          const sp = new THREE.Sprite(c.mat),
            s = 300 + rnd() * 220;
          sp.scale.set(s, s * 0.58, 1);
          sp.position.set((rnd() - 0.5) * 320, (rnd() - 0.1) * 100, (rnd() - 0.5) * 260);
          c.grp.add(sp);
        }
        c.grp.visible = false;
        a.add(c.grp);
        hs.push(c.cs);
        shadows.push({ x: 0, z: 0, r: 1, op: 0 });
        return c;
      });
      const cp = new THREE.Vector3();
      a.onUpdate(() => {
        const t = SW.wind ? SW.wind.t : 0,
          Vm = SW.wind && SW.wind.mean ? SW.wind.mean(CLOUD_Y, ww) : ww,
          y = CLOUD_Y;
        a.camera.getWorldPosition(cp);
        if (host === H) {
          J.H2L(cp.x, cp.z, q);
          cp.x = q.x;
          cp.z = q.z;
        }
        for (const c of vis) {
          const f = cyc(c.f, t, c.f.on0),
            k = f.on ? smooth(0.08, 0.16, f.a) * smooth(f.on0, f.on0 - 0.08, f.a) : 0;
          if (k <= 0.01 || Math.abs(f.x - cp.x) > 16000 || Math.abs(f.z - cp.z) > 16000) {
            c.grp.visible = false;
            c.cs.op = 0;
            continue;
          }
          const [cx, cz] = lean(f, y, Vm, 0.3 / 2.8);
          c.grp.visible = true;
          c.grp.position.set(cx, y, cz);
          c.grp.scale.setScalar(0.45 + 0.55 * k);
          c.mat.opacity = 0.95 * k;
          c.cs.up = (y - f.g0) / Math.max(0.2, SUN.y);
          c.cs.x = cx;
          c.cs.z = cz;
          c.cs.r = 220 * (0.45 + 0.55 * k);
          c.cs.op = k;
        }
        hs.forEach((c, i) => {
          const o = shadows[i];
          o.op = c.op;
          o.r = c.r;
          if (host === H) {
            J.L2H(c.x, c.z, q);
            o.x = q.x;
            o.z = q.z;
          } else {
            o.x = c.x;
            o.z = c.z;
          }
          o.x -= SUN.x * c.up;
          o.z -= SUN.z * c.up;
        }); // (the sun is the host's)
      });
      a.setLift(
        (SW.milkRun.lift = P => {
          if (P.y >= TOP) return 0;
          let L0 = 0;
          const t = SW.wind ? SW.wind.t : 0;
          for (const f of F) {
            if (Math.abs(P.x - f.x) > 1500 || Math.abs(P.z - f.z) > 1500) continue;
            cyc(f, t, f.on0);
            if (!f.on) continue;
            const agl = P.y - f.g0;
            if (agl < 6) continue;
            const Vm = SW.wind && SW.wind.mean ? SW.wind.mean(P.y, ww) : ww;
            L0 += f.S * RO_K[wl()] * f.life * smooth(6, 45, agl) * smooth(TOP, TOP - 220, P.y) * colLift(f, P, Vm);
          }
          return L0;
        })
      );
    });
  });

  // The other site's shadows go in with the host's (cloud-shade keeps the nearest 16).
  const cs0 = SW.cloudShade.set;
  SW.cloudShade.set = (list, cam) => cs0(SW.FEAT.cloudShadows && on() && shadows.length ? list.concat(shadows) : list, cam);

  // The rival pilots and the birds see these thermals too; a new flight rolls a new field.
  for (const W of [L, H]) {
    const rtD = Object.getOwnPropertyDescriptor(W, 'rivalThermals'),
      nfD = Object.getOwnPropertyDescriptor(W, 'newFlight');
    Object.defineProperty(W, 'rivalThermals', {
      configurable: true,
      set(f) {
        rtD.set.call(W, f);
      },
      get() {
        const f = rtD.get.call(W);
        if (!f || on() !== W) return f;
        return t => {
          const out = f(t).slice(),
            w = wl();
          for (const g of F) {
            cyc(g, t, g.on0);
            if (g.on && g.life > 0.3 && g.S * RO_K[w] * g.life >= 1.5)
              out.push({ x: g.hx, z: g.hz, r: g.R, w: g.S * RO_K[w] * g.life, top: SW.CLOUD.base - 30, g0: g.g0, lk: 0.3 / 2.8 });
          }
          return out;
        };
      }
    });
    Object.defineProperty(W, 'newFlight', {
      configurable: true,
      set(f) {
        nfD.set.call(W, f);
      },
      get() {
        const f = nfD.get.call(W);
        if (!f || on() !== W) return f;
        return () => {
          f();
          seed = (Date.now() ^ (seed * 31)) >>> 0;
          roll();
        };
      }
    });
  }

  // The tasks: home launch -> the other site's launch -> goal in its LZ. Built when the site loads (the other site's lift and LZ are there by then).
  // The real route's turnpoints (in Lookout's frame, moved into the host's with toHost when Henson's is home). Was solo;
  // the other pilots fly it again so WATCH works on the milk run ("watch mode should be available in milk run").
  const milk = (W, other, toHost) => () => {
    const g = other === H ? SW.hensonsLift && SW.hensonsLift.geo : SW.lookoutLift && SW.lookoutLift.geo,
      lz = other.lz;
    if (!g || !lz) return undefined;
    const oL = toHost(0, g.rimZ(0) - 40, { x: 0, z: 0 }),
      oZ = toHost(lz.x, lz.z, { x: 0, z: 0 });
    const there = other === H ? 'Henson’s Gap' : 'Lookout',
      name = other === H ? 'HENSON’S LAUNCH' : 'LOOKOUT LAUNCH';
    const inHost = (p, r, nm) => {
      const o = other === H ? p : J.L2H(p.x, p.z, { x: 0, z: 0 });
      return { x: o.x, z: o.z, r, name: nm };
    };
    const route = (other === L ? toL() : toH()).map(([p, r, nm]) => inHost(p, r, nm));
    const tps = route.concat([{ x: oL.x, z: oL.z, r: 400, name }]);
    let km = 0,
      p = W.start;
    for (const t of tps.concat([oZ])) {
      km += Math.hypot(t.x - p.x, t.z - p.z);
      p = t;
    }
    const kmS = typeof dist1 === 'function' ? `${Math.round(distF(km))} ${distU()}` : `${Math.round(km / 1000)} km`;
    km = Math.round(km / 1000); // (SOS-9: miles when imperial)
    const via =
      other === L
        ? 'Walden Ridge, Signal Mtn, the gorge, Raccoon Mtn, Lookout Valley, Covenant'
        : 'the valley, Sand Mtn, Lookout Valley, Raccoon Mtn, the gorge, Signal Mtn, Walden Ridge';
    return {
      short: 'Milk run',
      menu: `to ${there} \u00b7 ${kmS}`,
      name: `Milk run to ${there}`,
      sub: `${via}, ${there}'s launch, its LZ, ${kmS}`,
      ref: 4200,
      base: 1830,
      tps,
      goal: { x: oZ.x, z: oZ.z, r: 150, name: `${other === H ? 'HENSON’S' : 'LOOKOUT'} LZ GOAL` }
    };
  };
  const mk = (W, other, toHost) => {
    const f = milk(W, other, toHost);
    Object.defineProperty(W.xcTasks, 'milk', {
      configurable: true,
      enumerable: true,
      get: () => (SW.engine && SW.engine.mount && SW.engine.mount.key === other.key ? f() : undefined)
    });
  };
  mk(L, H, J.H2L);
  mk(H, L, J.L2H);
  // The landing spot on a milk run is the other site's (its LZ goal), for your spot points and the other pilots'.
  const spot = () =>
    SW.MILK && SW.engine && SW.MILK.includes(SW.engine.mode) && SW.xc.task && SW.xc.key === 'milk' ? SW.xc.task.goal : null;
  SW.milkRun = Object.assign(SW.milkRun || {}, { field: F, roll, B, RT, lines, spot });
  // The milk run's own map (milk-map.js): detail on the streamed tiles only along the corridor (tile corners in each host's frame).
  const MM = SW.milkMap,
    hq = { x: 0, z: 0 };
  if (MM) {
    L.tileFine = (x0, z0, s) => !MM.on || MM.fine(x0, z0, s);
    H.tileFine = (x0, z0, s) => {
      if (!MM.on) return true;
      J.H2L(x0 + s / 2, z0 + s / 2, hq);
      return MM.fine(hq.x - s / 2, hq.z - s / 2, s);
    };
  }
})();
