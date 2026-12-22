/* Lookout and Henson's Gap joined into one map ("connect the maps").
   Each site stays a world of its own (its own frame, launch, tasks, comps), but each now mounts the other (engine world.mount): load Lookout
   and Henson's Gap is there 51 km to the north-north-east with its fine terrain, ramp, LZ, house thermals, ridge and clouds; load Henson's
   and Lookout is there to the south-south-west. Between and around them the ground is the region scan (region-data.js) through Lookout's
   height. Henson's frame sits in Lookout's turned TH = 20 degrees (its x is compass 50, Lookout's compass 30) with its ramp at (OX, OZ).
   Henson's own ground (its 50 m box) rules inside HW(); everywhere else is Lookout's (with the region).
   Uses: util/util.js, world/worlds/region-data.js, world/engine-world.js, THREE (three.js r128, loaded from index.html).
   Used by: world/worlds/lookout.js, world/worlds/hensons.js, world/worlds/milk-run.js.
*/
(function () {
  'use strict';
  const L = SW.worlds.lookout,
    H = SW.worlds.hensons;
  if (!L || !H || !SW.regionData) return;
  const { smooth, lerp } = SW.util;
  const TH = (20 * Math.PI) / 180,
    C = Math.cos(TH),
    S = Math.sin(TH),
    OX = 48860,
    OZ = -16225; // (from the region file's fitted affine; z: Lookout's brow offset)
  const L2H = (x, z, o) => {
    const dx = x - OX,
      dz = z - OZ;
    o.x = C * dx + S * dz;
    o.z = -S * dx + C * dz;
    return o;
  };
  const H2L = (x, z, o) => {
    o.x = OX + C * x - S * z;
    o.z = OZ + S * x + C * z;
    return o;
  };
  const HW = (x, z) => smooth(9000, 8300, Math.abs(x)) * smooth(-9000, -8300, z) * smooth(4500, 3800, z); // Henson's 50 m box, in its frame
  const HL = H2L(0, 0, { x: 0, z: 0 }),
    LH = L2H(0, 0, { x: 0, z: 0 }); // each launch in the other's frame
  // Henson's air (its lift and thermals, Henson's host only) also covers the valley's far wall to the north-west, past its 50 m box (Henson's
  // XC day across the valley, 2026-12-15): x -9 .. 12.5 km, z down to -13.5 km. The ground there stays the region's.
  const HA = (x, z) =>
    Math.max(HW(x, z), smooth(-9000, -8300, x) * smooth(12500, 11800, x) * smooth(-13500, -12800, z) * smooth(-7000, -7700, z));
  SW.joined = { L2H, H2L, HW, HA, TH, OX, OZ, hensonsInLookout: HL, lookoutInHensons: LH };

  const own = {}; // the sites' own functions (the composites below call these, never each other)
  const KEYS = ['height', 'surface', 'color', 'treeDensity', 'treeScaleAt', 'canopy', 'landable', 'liftCap', 'turbAt', 'noGrass'];
  for (const W of [L, H]) {
    own[W.key] = {};
    for (const k of KEYS) own[W.key][k] = W[k];
  }
  const inMount = fn => (SW.engine && SW.engine.mount ? SW.engine.withMount(SW.engine.mount, fn) : fn());

  function compose(host, guest, toG, wG, wA = wG) {
    // wG: where the guest's ground rules; wA: where its air (lift, thermals) does
    const h = own[host.key],
      g = own[guest.key],
      q = { x: 0, z: 0 },
      cT = new THREE.Color(),
      PG = new THREE.Vector3();
    const at = (x, z) => {
      const k = wG(x, z);
      if (k > 0) toG(x, z, q);
      return k;
    };
    host.height = (x, z) => {
      const k = at(x, z);
      if (k <= 0) return h.height(x, z);
      const gh = g.height(q.x, q.z);
      return k >= 1 ? gh : lerp(h.height(x, z), gh, k);
    };
    host.surface = (x, z) => {
      const k = at(x, z);
      return k > 0.5 ? (g.surface ? g.surface(q.x, q.z) : -1e9) : h.surface ? h.surface(x, z) : -1e9;
    };
    host.color = (x, y, z, ny, out) => {
      const k = at(x, z);
      if (k <= 0) return h.color(x, y, z, ny, out);
      const gx = q.x,
        gz = q.z;
      if (k >= 1) return g.color(gx, y, gz, ny, out);
      h.color(x, y, z, ny, out);
      g.color(gx, y, gz, ny, cT);
      return out.lerp(cT, k);
    };
    host.treeDensity = (x, y, z, sl) => {
      const k = at(x, z);
      if (k <= 0) return h.treeDensity(x, y, z, sl);
      const gd = g.treeDensity(q.x, y, q.z, sl);
      return k >= 1 ? gd : lerp(h.treeDensity(x, y, z, sl), gd, k);
    };
    host.treeScaleAt = (x, y, z) => {
      const k = at(x, z);
      return k > 0.5 ? (g.treeScaleAt ? g.treeScaleAt(q.x, y, q.z) : 1) : h.treeScaleAt ? h.treeScaleAt(x, y, z) : 1;
    };
    host.canopy = (x, z) => {
      const k = at(x, z);
      if (k <= 0) return h.canopy ? h.canopy(x, z) : 0;
      const gc = g.canopy ? g.canopy(q.x, q.z) : 0;
      return k >= 1 ? gc : lerp(h.canopy ? h.canopy(x, z) : 0, gc, k);
    };
    host.landable = (x, z) => {
      const k = at(x, z);
      return k > 0.5 ? g.landable(q.x, q.z) : h.landable(x, z);
    };
    host.liftCap = (P, Lv) => {
      const k = at(P.x, P.z);
      if (k > 0.5) {
        PG.set(q.x, P.y, q.z);
        return g.liftCap ? g.liftCap(PG, Lv) : Lv;
      }
      return h.liftCap ? h.liftCap(P, Lv) : Lv;
    };
    host.turbAt = P => {
      const k = at(P.x, P.z);
      if (k > 0.5) {
        PG.set(q.x, P.y, q.z);
        return g.turbAt ? inMount(() => g.turbAt(PG)) : 0;
      }
      return h.turbAt ? h.turbAt(P) : 0;
    };
    host.noGrass = (x, z) => {
      const k = at(x, z);
      return k > 0.5 ? !!(g.noGrass && g.noGrass(q.x, q.z)) : !!(h.noGrass && h.noGrass(x, z));
    };
    // Set during build (both sites assign these): the host's list gets the guest's thermals too, moved into the host frame.
    let rt = null,
      nf = null,
      lastT = NaN,
      last = null;
    const hostOn = () => SW.engine && SW.engine.world === host && SW.engine.mount && SW.engine.mount.key === guest.key;
    Object.defineProperty(host, 'rivalThermals', {
      configurable: true,
      set(f) {
        rt = f;
      },
      get() {
        if (!rt || !hostOn()) return rt;
        return t => {
          if (t === lastT && last) return last;
          const a = rt(t),
            G = guest._rtOwn ? inMount(() => guest._rtOwn(t)) : [],
            toH = guest === H ? H2L : L2H,
            o = { x: 0, z: 0 };
          last = a.filter(th => wA(th.x, th.z) < 0.5);
          for (const th of G) {
            toH(th.x, th.z, o);
            if (wA(o.x, o.z) >= 0.5) last.push(Object.assign({}, th, { x: o.x, z: o.z }));
          }
          lastT = t;
          return last;
        };
      }
    });
    Object.defineProperty(host, '_rtOwn', {
      configurable: true,
      get() {
        return rt;
      }
    });
    Object.defineProperty(host, 'newFlight', {
      configurable: true,
      set(f) {
        nf = f;
      },
      get() {
        if (!nf || !hostOn()) return nf;
        return () => {
          nf();
          const gf = guest._nfOwn;
          if (gf) inMount(gf);
          last = null;
        };
      }
    });
    Object.defineProperty(host, '_nfOwn', {
      configurable: true,
      get() {
        return nf;
      }
    });
  }
  compose(L, H, L2H, (x, z) => {
    const o = L2H(x, z, { x: 0, z: 0 });
    return HW(o.x, o.z);
  });
  compose(
    H,
    L,
    H2L,
    (x, z) => 1 - HW(x, z),
    (x, z) => 1 - HA(x, z)
  );
  L.mount = {
    key: 'hensons',
    ox: OX,
    oz: OZ,
    th: TH,
    weight: (x, z) => {
      const o = L2H(x, z, { x: 0, z: 0 });
      return HW(o.x, o.z);
    }
  };
  H.mount = { key: 'lookout', ox: LH.x, oz: LH.z, th: -TH, weight: (x, z) => 1 - HA(x, z) }; // (weight: the engine's lift blend)

  // Henson's draws the whole region too (in its frame the region's box is turned: this box holds it), on streamed tiles on its 40 m mid grid.
  H.far = { x0: -71000, x1: 33000, z0: -34600, z1: 45400, gx: 650, gz: 500 };
  H.tiles = { x0: -71000, z0: -34600, roots: [6, 4], levels: 5, cell: 40, k: 1.4 };
  H.treeFar = { z0: -21000, z1: 11000 };
  H.canopyFarK = H.canopyFarK || 0.32;
})();
