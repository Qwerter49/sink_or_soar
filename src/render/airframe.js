/* The wing of a single surface glider (`single: true` in src/config/gliders.js: the Falcon): one sheet of cloth on top and none below, so that
   from below you look at its frame. Every graphics level takes the shapes from here:
     - the cloth: one sheet over the battens. In front it goes round the front tube and back to itself, as a sleeve about 20 cm deep.
     - the front tubes, inside that sleeve
     - the crossbar: two tubes from over the keel out to the front tubes, where the side wires meet them too
     - the battens, just under the cloth
     - the keel, for the levels that draw none of their own
   A glider with an undersail (the Sport 3, the Litespeed RX) hides all this and keeps the wing it had.

   Everything is in the frame of the glider's rig (render/glider-model.js): x to the right, y up, z back, the wing HALF to each side before the
   rig is scaled to a glider's size. s: 0 the middle .. 1 the tip; c: 0 the front edge .. 1 the back edge.
   To change: CROSS (where the crossbar sits), BATTENS (how many on a side), SLEEVE and TUBE (m), CAMBER (how much the cloth is arched).
   Uses: util/util.js, THREE (three.js r128, loaded from index.html); once the game runs: render/glider-model.js (rig), base-tube.js, config/gliders.js.
   Used by: render/glider-model.js, crash-fx.js, config/gliders.js, render/ultra/craft.js, craft-sail.js, craft-frame.js, craft-max.js.
*/
(function () {
  'use strict';
  const { lerp, smooth, clamp } = SW.util,
    Vec = THREE.Vector3;
  const HALF = 5.3, // m: half the span, as the rig is built (SPAN in glider-model.js)
    BATTENS = 6, // on each side; with the one over the keel that is 13, as on the real Falcon and Alpha
    BAYS = BATTENS + 1,
    TUBE = 0.026, // m: half the thickness of the front tubes and the crossbar
    SLEEVE = { r: 0.034, deep: 0.2 }, // m: how thick round the front tube, and how far back it is sewn to the sheet
    CAMBER = { arch: 0.13, foil: 0.045 },
    CROSS = { s: 0.56, middle: [0, 0.012, -0.9], under: 0.062 }, // the place on the front tube, over the keel (m), and how far under the front tube
    KEEL = { y: -0.055, r: 0.021, from: -2.42, to: 1.32 };

  const frontZ = s => -2.5 + 2.9 * s + 0.05 * s ** 6,
    frontY = s => -0.16 * s * s,
    backZ = s => 0.98 - 0.1 * s,
    backY = s => 0.12 - 0.24 * s * s,
    foil = c => 5 * (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c ** 3 - 0.1036 * c ** 4),
    bayAt = s => Math.sin(((s * BAYS) % 1) * Math.PI); // 0 on a batten .. 1 between two

  // Where the sleeve ends, as a share of the chord
  const sleeveEnd = s => Math.min(0.5, SLEEVE.deep / ((backZ(s) - frontZ(s)) * rig.scale.z));
  /* A point of the cloth, for u -1 (left tip) .. 1. sign 1: the sheet; -1: the underside of the sleeve (c up to sleeveEnd; from there on it is the
     sheet again). */
  function cloth(sign, u, c, out) {
    const s = Math.abs(u),
      bay = bayAt(s),
      z0 = frontZ(s),
      z1 = backZ(s) - 0.045 * bay * bay * (1 - 0.6 * s), // (the back edge is drawn in between the battens)
      d = c * (z1 - z0), // m behind the front edge
      r = SLEEVE.r,
      line = lerp(frontY(s), backY(s), c),
      arch = CAMBER.arch * Math.sin(Math.PI * Math.pow(c, 0.75)) * (1 - 0.6 * s) + CAMBER.foil * (z1 - z0) * foil(c),
      puff = 0.014 * bay * bay * smooth(0.02, 0.25, c) * (1 - 0.5 * s),
      round = d < r ? Math.sqrt(Math.max(0, r * r - (r - d) ** 2)) : r,
      top = line + arch * smooth(0, 3 * r, d) + puff + (d < r ? round : r * Math.exp(-(((d - r) / 0.25) ** 2)));
    let y = top;
    if (sign < 0) y = d < r ? line - round : lerp(line - r, top, smooth(r, sleeveEnd(s) * (z1 - z0), d));
    return out.set(u * HALF, y, lerp(z0, z1, c));
  }
  // The middle of the front tube
  const front = (u, out) => out.set(u * HALF, frontY(Math.abs(u)), frontZ(Math.abs(u)) + SLEEVE.r);
  // The crossbar: t -1 (its left end) .. 0 (over the keel) .. 1
  const crossEnd = front(CROSS.s, new Vec()).add(new Vec(0, -CROSS.under, 0.06)),
    crossMiddle = new Vec(...CROSS.middle);
  const cross = (t, out) => {
    out.copy(crossMiddle).lerp(crossEnd, Math.abs(t));
    out.x *= Math.sign(t) || 1;
    return out;
  };

  // Tubes joined into one shape: each { at(k, out) for k 0..1, r (m), steps, sides }.
  function tubes(list) {
    const pos = [],
      nor = [],
      idx = [],
      p = new Vec(),
      a = new Vec(),
      b = new Vec(),
      along = new Vec(),
      side = new Vec(),
      up = new Vec();
    for (const { at, r, steps = 1, sides = 8 } of list) {
      const base = pos.length / 3;
      for (let i = 0; i <= steps; i++) {
        at(i / steps, p);
        along.subVectors(at(Math.min(1, i / steps + 0.01), a), at(Math.max(0, i / steps - 0.01), b)).normalize();
        side.set(0, 1, 0).cross(along).normalize();
        up.crossVectors(along, side);
        for (let j = 0; j < sides; j++) {
          const w = (j / sides) * Math.PI * 2;
          a.copy(side).multiplyScalar(Math.cos(w)).addScaledVector(up, Math.sin(w));
          pos.push(p.x + a.x * r, p.y + a.y * r, p.z + a.z * r);
          nor.push(a.x, a.y, a.z);
          if (i === steps) continue;
          const k = base + i * sides + j,
            m = base + i * sides + ((j + 1) % sides);
          idx.push(k, m, k + sides, m, m + sides, k + sides);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    return g;
  }
  /* The frame as one shape. sheet(u, c, out): the cloth it hangs under; gap: how far under it the battens lie (m); keel: with the keel; fine: more
     sides and steps for close by; drop: how far the front tubes hang under their place (m), for a sheet without a sleeve round them. */
  function frame({ sheet, gap, keel, fine, drop = 0 }) {
    const list = [],
      sides = fine ? 14 : 7,
      tube = (u, out) => {
        front(u, out).y -= drop;
        return out;
      };
    for (const sd of [-1, 1]) {
      list.push({ at: (k, out) => tube(sd * lerp(0.012, 0.955, k), out), r: TUBE, steps: 8, sides });
      list.push({ at: (k, out) => cross(sd * lerp(0.004, 1, k), out), r: TUBE, sides });
      // the bracket that holds the crossbar's end to the front tube
      list.push({
        at: (k, out) => cross(sd * 0.995, out).lerp(tube(sd * CROSS.s, new Vec()), k),
        r: 0.018,
        sides: fine ? 10 : 5
      });
      for (let i = 1; i <= BATTENS; i++) {
        const u = (sd * i) / BAYS,
          c0 = sleeveEnd(Math.abs(u)) * 0.9;
        list.push({
          at(k, out) {
            sheet(u, lerp(c0, 0.985, k), out);
            out.y -= gap;
            return out;
          },
          r: fine ? 0.0055 : 0.009, // (thicker where the picture is coarse, or it would break up into dots)
          steps: fine ? 24 : 5,
          sides: fine ? 6 : 3
        });
      }
    }
    if (keel) list.push({ at: (k, out) => out.set(0, KEEL.y, lerp(KEEL.from, KEEL.to, k)), r: KEEL.r, sides });
    return tubes(list);
  }

  // The plain sail of the game's own model (glider-model.js), which Phone, Low and High draw
  const plain = (u, c, out) => {
    const s = Math.abs(u);
    return out.set(
      u * HALF,
      lerp(frontY(s), backY(s), c) + 0.16 * Math.sin(Math.PI * c) * (1 - 0.6 * s),
      lerp(-2.5 + 2.9 * s, 0.95 - 0.1 * s + 0.06 * Math.sin(s * Math.PI * 4), c)
    );
  };

  const metal = new THREE.MeshLambertMaterial({ color: SW.util.lin(0x868c92) });
  let mesh = null;
  SW.airframe = {
    BAYS,
    TUBE,
    CROSS,
    cloth,
    front,
    cross,
    sleeveEnd,
    metal,
    // Is this glider a single surface one? key: its key, or none for the glider flown now
    single: key => !!(GLIDERS[key || SW.baseTube.key] || {}).single,
    // The frame that the game's own model shows under a single sheet. glider-model.js hangs it in the rig (also in the other pilots' copies).
    make() {
      mesh = new THREE.Mesh(frame({ sheet: plain, gap: 0.035, keel: true, drop: 0.03 }), metal);
      mesh.name = 'airframe'; // (found by name in the rival copies: SW.rivals.styleModels)
      mesh.visible = false;
      return mesh;
    },
    get mesh() {
      return mesh;
    },
    // Ultra's: close under its own cloth, and without a keel, because Ultra has one
    fine: () => frame({ sheet: (u, c, out) => cloth(1, u, c, out), gap: 0.015, keel: false, fine: true }),
    // Another glider is flown (applyGlider in config/gliders.js)
    set(single) {
      if (mesh) mesh.visible = !!single;
    }
  };
})();
