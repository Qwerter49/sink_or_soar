/* The wing of a single surface glider (`single: true` in src/config/gliders.js: the Falcon): one sheet of cloth on top and none below, so that
   from below you look at its frame. Every graphics level takes the shapes from here:
     - the cloth: one sheet over the battens. In front it goes round the front tube and back to itself, as a sleeve about 20 cm deep.
     - the front tubes, inside that sleeve
     - the crossbar: two tubes from over the keel out to the front tubes, where the side wires meet them too
     - the battens, just under the cloth
     - the keel, for the levels that draw none of their own
   A glider with an undersail (the Sport 3, the Litespeed RX) hides all this but the keel, whose end stands out behind the sail. Its wing:
   render/wing-shape.js, which also says how much the cloth of every glider stands up between the battens (CLOTH).

   Everything is in the frame of the glider's rig (render/glider-model.js): x to the right, y up, z back, the wing HALF to each side before the
   rig is scaled to a glider's size. s: 0 the middle .. 1 the tip; c: 0 the front edge .. 1 the back edge.
   To change: CROSS (where the crossbar sits), BATTENS (how many on a side), SLEEVE and TUBE (m), CAMBER (how much the cloth is arched).
   Uses: util/util.js, render/wing-shape.js, THREE (three.js r128, loaded from index.html); once the game runs: render/glider-model.js (rig), base-tube.js, config/gliders.js.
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
    WRAP = 0.42, // m: how far back it goes on a glider with a color of its own there (`wrap` in config/gliders.js)
    CAMBER = { arch: 0.11, foil: 0.045, puff: 1.2 }, // arch: m, and puff x what the cloth stands up between two battens on top of it
    CROSS = { s: 0.56, middle: [0, 0.012, -0.9], under: 0.062 }, // the place on the front tube, over the keel (m), and how far under the front tube
    KEEL = { y: -0.055, r: 0.021, from: -2.42, to: 1.32 };

  const frontZ = s => -2.5 + 2.9 * s + 0.05 * s ** 6,
    frontY = s => -0.16 * s * s,
    backZ = s => 0.98 - 0.1 * s,
    backY = s => 0.12 - 0.24 * s * s,
    foil = c => 5 * (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c ** 3 - 0.1036 * c ** 4),
    bayAt = s => Math.sin(((s * BAYS) % 1) * Math.PI), // 0 on a batten .. 1 between two
    single = key => !!(GLIDERS[key || SW.baseTube.key] || {}).single,
    // m that the cloth of the glider now flown (or of the copy that is being built) stands up between two battens
    puffNow = () => {
      const key = SW.baseTube && SW.baseTube.key;
      return SW.wing.CLOTH[key && single(key) ? key : 'falcon'].puff;
    };

  // Where the sleeve ends, as a share of the chord
  const wraps = key => typeof GLIDERS !== 'undefined' && !!(GLIDERS[key || SW.baseTube.key] || {}).wrap, // (also asked before config/gliders.js has run)
    sleeveEnd = (s, deep = SLEEVE.deep) => Math.min(0.5, deep / ((backZ(s) - frontZ(s)) * rig.scale.z));
  /* A point of the cloth, for u -1 (left tip) .. 1. sign 1: the sheet; -1: the underside of the sleeve (c up to sleeveEnd; from there on it is the
     sheet again). */
  function cloth(sign, u, c, out, deep) {
    const s = Math.abs(u),
      bay = bayAt(s),
      stands = puffNow(),
      z0 = frontZ(s),
      z1 = backZ(s) - (0.03 + stands) * bay * bay * (1 - 0.6 * s), // (the back edge is drawn in between the battens)
      d = c * (z1 - z0), // m behind the front edge
      r = SLEEVE.r,
      line = lerp(frontY(s), backY(s), c),
      arch =
        (CAMBER.arch + CAMBER.puff * stands) * Math.sin(Math.PI * Math.pow(c, 0.75)) * (1 - 0.6 * s) + CAMBER.foil * (z1 - z0) * foil(c),
      puff = stands * bay * bay * smooth(0.02, 0.3, c) * (1 - 0.35 * s),
      round = d < r ? Math.sqrt(Math.max(0, r * r - (r - d) ** 2)) : r,
      top = line + arch * smooth(0, 3 * r, d) + puff + (d < r ? round : r * Math.exp(-(((d - r) / 0.25) ** 2)));
    let y = top;
    if (sign < 0) y = d < r ? line - round : lerp(line - r, top, smooth(r, sleeveEnd(s, deep) * (z1 - z0), d));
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

  /* The plain sheet of the game's own model (glider-model.js), which Phone, Low and High draw: the cloth above, without the sleeve. Between its
     few points it is flat, so a batten hangs `gap` under it (make). */
  const plain = (u, c, out) => cloth(1, u, c, out);
  /* The sheet and its sleeve in triangles. step: columns to a bay; top, low: rows on the sheet and on the underside of the sleeve (0: without it);
     scale: the rig's, for a shape in real metres; wrap: the underside of the sleeve is deeper and lies in the lower half of the sail's picture, as an
     undersail does. Its points carry the same as those of a wing with an undersail: render/wing-shape.js (build). */
  function sheet({ step, top, low, scale = null, wrap = false }) {
    if (wrap) low = low || 4;
    const deep = wrap ? WRAP : SLEEVE.deep,
      end = s => sleeveEnd(s, deep);
    const n = BAYS * step,
      wide = n * 2 + 1,
      size = scale || new Vec(1, 1, 1),
      list = { position: [], normal: [], uv: [], aFlap: [], aWing: [], aRib: [] },
      idx = [],
      [p, a, b, nor] = [0, 0, 0, 0].map(() => new Vec()),
      at = (sign, u, c, out) => cloth(sign, u, c, out, deep).multiply(size),
      E = 0.0015;
    const skins = (rows, end, sign) => {
      const base = list.position.length / 3;
      for (let j = 0; j <= rows; j++) {
        const q = j / rows,
          part = q * q * (1.6 - 0.6 * q); // (closer together at the front, where it curves most)
        for (let i = -n; i <= n; i++) {
          const u = i / n,
            s = Math.abs(u),
            c = part * end(s);
          // the slope: along the wing, and from front to back (at the very front both skins meet in one round edge)
          at(sign, Math.min(1, u + E), c, a).sub(at(sign, Math.max(-1, u - E), c, b));
          if (j) at(sign, u, Math.min(1, c + 0.004), nor).sub(at(sign, u, Math.max(0, c - 0.004), b));
          else nor.set(0, sign, 0);
          nor.cross(a).normalize();
          if (j ? sign < 0 : nor.z > 0) nor.negate();
          at(sign, u, c, p);
          const chord = (backZ(s) - frontZ(s)) * rig.scale.z;
          list.position.push(p.x, p.y, p.z);
          list.normal.push(nor.x, nor.y, nor.z);
          list.uv.push(u * 0.5 + 0.5, (wrap && sign < 0 ? 0.5 : 1) - c * 0.5);
          list.aFlap.push(c * c);
          list.aWing.push(u, c, sign, end(s));
          list.aRib.push(s * BAYS, (HALF * rig.scale.x) / BAYS, chord);
          if (j === rows || i === n) continue;
          const v = base + j * wide + i + n,
            w = v + wide;
          if (sign > 0) idx.push(v, w, v + 1, v + 1, w, w + 1);
          else idx.push(v, v + 1, w, v + 1, w + 1, w);
        }
      }
    };
    skins(top, () => 1, 1);
    if (low) skins(low, end, -1);
    const g = new THREE.BufferGeometry(),
      sizes = { uv: 2, aFlap: 1, aWing: 4 };
    for (const [name, data] of Object.entries(list)) g.setAttribute(name, new THREE.Float32BufferAttribute(data, sizes[name] || 3));
    g.setIndex(idx);
    return g;
  }

  const metal = new THREE.MeshLambertMaterial({ color: SW.util.lin(0x868c92) });
  let mesh = null;
  const made = {}; // glider -> its frame, as Phone, Low and High draw it
  const none = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3)).setIndex([]);
  // The keel alone: from the nose to its own end, which stands out behind the sail
  const keelOf = key => tubes([{ at: (k, out) => out.set(0, KEEL.y, lerp(KEEL.from, SW.wing.keelEnd(key), k)), r: KEEL.r, sides: 7 }]);
  const rootEnd = key => (SW.wing.of(key) ? SW.wing.of(key).back(0) : backZ(0));
  SW.airframe = {
    BAYS,
    TUBE,
    CROSS,
    cloth,
    front,
    cross,
    sleeveEnd,
    metal,
    none,
    sheet,
    // A point of the sail of any glider, as SW.wing.skin has it for those with an undersail, in the frame of the rig
    skin: (key, sign, u, c, out) => (SW.wing.of(key) ? SW.wing.skin(SW.wing.of(key), sign, u, c, 0, out) : cloth(sign, u, c, out)),
    // z where the sail ends over the keel, and how high the cloth is over the keel at z: the lower skin, or the upper one behind it
    rootEnd,
    rootY(key, z) {
      const W = SW.wing.of(key),
        c = clamp((z - frontZ(0)) / (rootEnd(key) - frontZ(0)), 0, 1),
        end = W ? W.low(0) : sleeveEnd(0);
      return SW.airframe.skin(key, c < end + 0.03 ? -1 : 1, 0.008, c, new Vec()).y;
    },
    // Is this glider a single surface one? key: its key, or none for the glider flown now
    single,
    wraps,
    /* What the game's own model shows under the sail of glider `key`: the whole frame under a single sheet, else the keel. Shared by all that fly this
       glider. */
    plain: key => (made[key] = made[key] || (single(key) ? frame({ sheet: plain, gap: 0.06, keel: true, drop: 0.03 }) : keelOf(key))),
    // glider-model.js hangs it in the rig (also in the other pilots' copies).
    make() {
      mesh = new THREE.Mesh(none, metal);
      mesh.name = 'airframe'; // (found by name in the copies: glider-model.js styleCopy)
      return mesh;
    },
    get mesh() {
      return mesh;
    },
    // Ultra's: close under its own cloth, and without a keel, because Ultra has one
    fine: () => frame({ sheet: (u, c, out) => cloth(1, u, c, out), gap: 0.015, keel: false, fine: true }),
    // Another glider is flown (applyGlider in config/gliders.js)
    set(key) {
      if (mesh) mesh.geometry = SW.airframe.plain(key);
    }
  };
})();
