/* What a glider looks like before it is set up (yours: ui/setup-stages.js; the other pilots': modes/pilot-gliders.js): its bag, the folded wing on its control frame, the wing spread
   without battens, the battens laid out and the empty bag. Built by code for one glider, at its size, with its own sail on the loose wing.

     make(at, of)  at: where it is parked, { x, z, yaw }. of: which glider, { key (in GLIDERS), scale (of its rig), sail (its material) }; none: the one
                   you fly. Returns the kit, added to the scene:
       bag(k)      the closed bag: k 0 lying on the ground .. 1 up on the control frame, which unfolds under it
       wing(f, t)  the wing without its bag: f 0 folded .. 1 spread; t 0 no battens (the cloth hangs) .. 1 as it flies
       battens(k)  the battens on the ground, k 0 all of them .. 1 all in the sail, and the empty bag
       show(part)  'bag', 'wing' or null; the battens and empty bag show with `true` as the second argument
       middle(out) a point to aim at
       slide(x, y, z)   moves all of it by that much, m (the bag on its way out of a storage box)
       remove()
       parts       what render/setup-film.js plays the PC set-up with

   Everything on the glider is in the frame of its rig (render/glider-model.js): x right, y up, z back.
   To change: BAG (size and color of the bag), HANG (how far the cloth hangs without battens), BATTENS (their lengths).
   Uses: util/util.js, render/airframe.js, wing-shape.js, glider-model.js (rig, FRAME, sailMat, TOPLESS), parked-gliders.js, world/engine-world.js,
     config/gliders.js, app/shared.js (V3), THREE (three.js r128, loaded from index.html).
   Used by: ui/setup-stages.js, modes/pilot-gliders.js, render/setup-film.js.
*/
(function () {
  'use strict';
  const { lerp, smooth, clamp, lin } = SW.util;
  const BAG = { half: 0.28, high: 0.155, box: 0.3, color: '#a8342b' }, // half width and height in the rig's frame; box: 1 round .. 0 square
    NOSE = -2.5, // z of the nose in the rig
    BAG_Y = -0.07, // the middle of the bag, about the keel
    HANG = { base: 0.2, mid: 0.55, tip: 0.25 }, // m: how far the back of the cloth sags at the root, in mid wing and at the tip
    BATTENS = [2.55, 2.4, 2.22, 2.02, 1.8, 1.55, 1.25]; // m, on a glider of 1:1 depth; two of each

  function make(at, of = { key: GL.key, scale: rig.scale, sail: sailMat }) {
    const { key } = of,
      scale = of.scale.clone(),
      root = new THREE.Group(),
      made = []; // shapes, materials and pictures of this kit, freed by remove()
    E.scene.add(root);
    const keep = x => (made.push(x), x);
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const mat = (hex, more) => keep(new THREE.MeshLambertMaterial({ color: lin(hex), ...more }));
    const web = mat(0x111216),
      zip = mat(0xb9bec6),
      black = mat(0x14161b),
      metal = mat(0xaab0b8),
      dark = mat(0x2a2e36),
      line = keep(new THREE.LineBasicMaterial({ color: 0x2c323c }));
    const picture = (w, h, draw) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      draw(c.getContext('2d'), w, h);
      const t = keep(new THREE.CanvasTexture(c));
      t.encoding = THREE.sRGBEncoding;
      t.anisotropy = 8;
      return keep(new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide }));
    };
    const cloth = picture(256, 512, (c, w, h) => {
      c.fillStyle = BAG.color;
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 2500; i++) {
        c.fillStyle = i % 2 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.09)';
        c.fillRect((i * 197.3) % w, (i * 83.7) % h, 2, 2);
      }
      c.fillStyle = '#14161b';
      c.fillRect(0, 0, w, 32);
      c.fillRect(0, h - 32, w, 32);
    });
    const patch = picture(512, 128, (c, w, h) => {
      c.fillStyle = '#e9edf2';
      c.fillRect(0, 0, w, h);
      c.fillStyle = BAG.color;
      c.fillRect(0, 0, 26, h);
      c.fillStyle = '#14233f';
      c.font = '900 56px Arial, sans-serif';
      c.textAlign = 'center';
      c.fillText(GLIDERS[key].name.toUpperCase(), w / 2 + 12, 84, w - 60);
    });
    const add = (parent, geo, material) => {
      const m = new THREE.Mesh(keep(geo), material);
      m.castShadow = SW.gfx.quality === 'high';
      parent.add(m);
      return m;
    };
    const power = (v, p) => Math.sign(v) * Math.abs(v) ** p;
    /* A tube along points. r: its radius; sx, sy: its width and height as shares of r; box: below 1 the section is squared; soft: the cloth's
       creases. */
    function tube(parent, points, r, material, { sides = 8, steps = 40, sx = 1, sy = 1, box = 1, soft = 0 } = {}) {
      const curve = new THREE.CatmullRomCurve3(points),
        pos = [],
        uv = [],
        idx = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps,
          p = curve.getPoint(t),
          d = curve.getTangent(t),
          side = V(0, 1, 0).cross(d).normalize(),
          up = d.clone().cross(side).normalize();
        for (let j = 0; j <= sides; j++) {
          const a = (j / sides) * Math.PI * 2,
            k = r * (1 + soft * (Math.sin(t * 37 + a * 3) * 0.6 + Math.sin(t * 91 - a * 2) * 0.4)),
            q = p
              .clone()
              .addScaledVector(side, power(Math.cos(a), box) * k * sx)
              .addScaledVector(up, power(Math.sin(a), box) * k * sy);
          pos.push(q.x, q.y, q.z);
          uv.push(j / sides, t);
        }
      }
      for (let i = 0; i < steps; i++)
        for (let j = 0; j < sides; j++) {
          const k = i * (sides + 1) + j,
            m = k + sides + 1;
          idx.push(k, m, k + 1, k + 1, m, m + 1);
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      return add(parent, g, material);
    }
    const rod = (parent, a, b, r, material) => tube(parent, [a, a.clone().lerp(b, 0.5), b], r, material, { sides: 7, steps: 2 });
    const lines = (parent, points) => {
      const l = new THREE.LineSegments(keep(new THREE.BufferGeometry().setFromPoints(points)), line);
      parent.add(l);
      return l;
    };

    /* The ground: x to the right and z back from where the glider is parked, h m over it */
    const sin = Math.sin(at.yaw),
      cos = Math.cos(at.yaw);
    const onGround = (x, z, h) => {
      const wx = at.x + cos * x + sin * z,
        wz = at.z - sin * x + cos * z;
      return V(wx, E.gridH(wx, wz) + h, wz);
    };

    // Where the glider stands when set up, and the wing's length from the nose to a tip, in the rig's frame
    const rest = { p: new V3(), q: new THREE.Quaternion() };
    SW.parked.rest(at, scale, rest.p, rest.q, key);
    const tip = SW.airframe.skin(key, 1, 1, 0.02, V(0, 0, 0)),
      long = Math.hypot(tip.x * scale.x, (tip.z - NOSE) * scale.z) / scale.z,
      z0 = NOSE - 0.1,
      z1 = NOSE + long + 0.1;
    const rigged = parent => {
      const g = new THREE.Group(),
        r = new THREE.Group();
      r.scale.copy(scale);
      g.add(r);
      parent.add(g);
      return [g, r];
    };

    /* ---------- The bag, closed ---------- */
    const [bagAt, bagRig] = rigged(root),
      frameRig = new THREE.Group(); // the control frame, which unfolds out of it
    const section = (z, k, a) => V(power(Math.cos(a), BAG.box) * BAG.half * k, BAG_Y + power(Math.sin(a), BAG.box) * BAG.high * k, z);
    const around = (z, k) => Array.from({ length: 33 }, (_, i) => section(z, k, (i / 32) * Math.PI * 2));
    const spine = Array.from({ length: 13 }, (_, i) => V(0, BAG_Y, lerp(z0, z1, i / 12)));
    tube(bagRig, spine, 1, cloth, { sides: 32, steps: 80, sx: BAG.half, sy: BAG.high, box: BAG.box, soft: 0.02 });
    for (const z of [z0, z1]) {
      const pos = [],
        ring = around(z, 1);
      for (let i = 0; i < 32; i++) pos.push(0, BAG_Y, z, ...ring[i].toArray(), ...ring[i + 1].toArray());
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals();
      add(bagRig, g, mat(0x14161b, { side: THREE.DoubleSide }));
      tube(bagRig, ring, 0.017, web, { sides: 5, steps: 64 });
    }
    for (const k of [0.2, 0.52, 0.84]) tube(bagRig, around(lerp(z0, z1, k), 1.05), 0.022, web, { sides: 5, steps: 64, sy: 0.3 });
    for (const sd of [-1, 1]) {
      const m = add(bagRig, new THREE.PlaneGeometry(0.85, 0.19), patch);
      m.position.set(sd * (BAG.half + 0.015), BAG_Y, lerp(z0, z1, 0.37));
      m.rotation.y = (sd * Math.PI) / 2;
    }
    rod(bagRig, V(0, BAG_Y + BAG.high + 0.008, z0 + 0.1), V(0, BAG_Y + BAG.high + 0.008, z1 - 0.1), 0.02, zip);
    bagRig.add(frameRig);
    const { A, BL, BR } = FRAME,
      legs = [rod(frameRig, V(0, 0, 0), BL.clone().sub(A), 0.026, dark), rod(frameRig, V(0, 0, 0), BR.clone().sub(A), 0.026, dark)];
    rod(frameRig, BL.clone().sub(A), BR.clone().sub(A), 0.022, metal);
    lines(frameRig, [BL, V(0, -0.22, 1.4), BR, V(0, -0.22, 1.4)].map(p => p.clone().sub(A))); // prettier-ignore
    frameRig.position.copy(A);
    frameRig.userData.legs = legs;

    // Lying on the ground: flat along the slope. Up: nose high, the frame's base and the bag's tail on the ground.
    const lie = { p: V(0, 0, 0), q: new THREE.Quaternion() },
      up = { p: V(0, 0, 0), q: new THREE.Quaternion() },
      under = (BAG_Y - BAG.high) * scale.y;
    {
      const e = new THREE.Euler(0, 0, 0, 'YXZ');
      const front = onGround(0, z0 * scale.z, 0),
        back = onGround(0, z1 * scale.z, 0),
        slope = Math.atan2(front.y - back.y, (z1 - z0) * scale.z);
      lie.q.setFromEuler(e.set(slope, at.yaw, 0));
      const nose = V(0, under, z0 * scale.z).applyQuaternion(lie.q);
      lie.p.set(front.x - nose.x, front.y + 0.02 - nose.y, front.z - nose.z);
      // the pitch that puts the tail of the bag on the ground, with the base tube standing where it will stand
      const base = V(0, BL.y * scale.y, BL.z * scale.z),
        tail = V(0, under, z1 * scale.z),
        foot = V(0, base.y, base.z).applyQuaternion(rest.q).add(rest.p);
      const place = pitch => {
        up.q.setFromEuler(e.set(pitch, at.yaw, 0));
        up.p.copy(foot).sub(base.clone().applyQuaternion(up.q));
        const t = tail.clone().applyQuaternion(up.q).add(up.p);
        return t.y - E.gridH(t.x, t.z);
      };
      let low = -0.2,
        high = 0.9;
      for (let i = 0; i < 30; i++) {
        const mid = (low + high) / 2;
        if (place(mid) > 0.03) low = mid;
        else high = mid;
      }
      place(low);
    }
    function bag(k) {
      const e = smooth(0.12, 1, k); // (the frame goes on first, then the glider is rolled up onto it)
      bagAt.position.lerpVectors(lie.p, up.p, e);
      bagAt.quaternion.copy(lie.q).slerp(up.q, e);
      frameRig.visible = k > 0.001;
      const open = Math.max(0.02, smooth(0, 0.12, k));
      frameRig.scale.set(open, open, open);
    }

    /* ---------- The wing without battens ---------- */
    const [wingAt, wingRig] = rigged(root);
    const W = SW.wing.of(key);
    const sailGeo = keep(
      W ? SW.wing.build(W, { step: 4, top: 20, low: 10 }) : SW.airframe.sheet({ step: 6, top: 30, low: 0, wrap: SW.airframe.wraps(key) })
    );
    add(wingRig, sailGeo, of.sail);
    const taut = Float32Array.from(sailGeo.attributes.position.array),
      loose = new Float32Array(taut.length),
      where = sailGeo.attributes.aWing,
      a = V(0, 0, 0),
      b = V(0, 0, 0);
    for (let i = 0; i < where.count; i++) {
      const u = where.getX(i),
        c = where.getY(i),
        s = Math.min(1, Math.abs(u)),
        x = taut[i * 3],
        y = taut[i * 3 + 1],
        z = taut[i * 3 + 2];
      const side = where.getZ(i); // 1 the upper cloth, -1 an undersail
      SW.airframe.skin(key, 1, u, 0, a);
      SW.airframe.skin(key, 1, u, 1, b);
      const flat = lerp(a.y, b.y, c),
        mid = Math.sin(Math.PI * Math.min(1, s * 0.92 + 0.04)),
        hang = c * c * (HANG.base + HANG.mid * mid + HANG.tip * s),
        folds = c * (0.085 * Math.sin(s * 26 + c * 5) + 0.05 * Math.sin(s * 61 - c * 13) + 0.035 * Math.sin((s + c) * 33));
      loose[i * 3] = x;
      // (the two skins of a glider with an undersail hang one on the other, a little apart so that neither shows through)
      loose[i * 3 + 1] = flat + (W ? side * 0.03 : (y - flat) * 0.15) - hang + folds;
      loose[i * 3 + 2] = a.z + (z - a.z) * (1 - 0.13 * mid * c) + 0.05 * c * Math.sin(s * 44);
    }
    // Folding: every point turns toward the keel about the nose, open 1 as it flies .. 0 along the keel
    const turn = (v, open) => {
      const back = v.z - NOSE,
        r = Math.hypot(v.x, back),
        angle = Math.atan2(v.x, back) * open;
      v.x = r * Math.sin(angle);
      v.z = NOSE + r * Math.cos(angle);
      return v;
    };
    const out = new THREE.Matrix4(),
      back = new THREE.Matrix4();
    // From the pose of the bag on its frame (f 0) to the glider's own (f 1)
    const stand = f => {
      const e = smooth(0, 1, f);
      wingAt.position.lerpVectors(up.p, rest.p, e);
      wingAt.quaternion.copy(up.q).slerp(rest.q, e);
      wingAt.updateMatrixWorld(true);
      out.copy(wingRig.matrixWorld);
      back.copy(out).invert();
    };
    const overGround = v => {
      v.applyMatrix4(out);
      v.y = Math.max(v.y, E.gridH(v.x, v.z) + 0.035);
      return v.applyMatrix4(back);
    };
    // The tubes: front tubes, keel, crossbar (a single sheet shows it), king post and wires. They follow the fold.
    const frame = new THREE.Group();
    wingRig.add(frame);
    rod(wingRig, V(0, -0.055, -2.42), V(0, -0.055, SW.wing.keelEnd(key)), 0.026, metal);
    rod(wingRig, A, BL, 0.026, dark);
    rod(wingRig, A, BR, 0.026, dark);
    rod(wingRig, BL, BR, 0.022, metal);
    const single = SW.airframe.single(key),
      post = !TOPLESS[key],
      top = V(0, 1.05, -0.5);
    if (post) rod(wingRig, V(0, 0.1, -0.5), top, 0.022, dark);
    const sag = (from, to, drop) => {
      const points = [];
      let last = from;
      for (let i = 1; i <= 8; i++) {
        const n = from.clone().lerp(to, i / 8);
        n.y -= drop * Math.sin((Math.PI * i) / 8);
        points.push(last, n);
        last = n;
      }
      return points;
    };
    const freeFrame = () => {
      for (const m of [...frame.children]) {
        frame.remove(m);
        m.geometry.dispose();
        made.splice(made.indexOf(m.geometry), 1);
      }
    };
    function tubesAt(open, t) {
      freeFrame();
      const onSail = (u, c) => turn(SW.airframe.skin(key, 1, u, c, V(0, 0, 0)), open);
      const ends = [-1, 1].map(sd => onSail(sd * 0.56, 0.04));
      for (const sd of [-1, 1]) {
        tube(frame, Array.from({ length: 13 }, (_, i) => onSail((sd * i) / 12, 0.004)), 0.034, metal, { steps: 30 }); // prettier-ignore
        if (!single) continue;
        const bar = Array.from({ length: 9 }, (_, i) => {
          const p = turn(SW.airframe.cross((sd * i) / 8, V(0, 0, 0)), open);
          p.y -= 0.12 * (1 - t) * Math.sin((Math.PI * i) / 9);
          return p;
        });
        tube(frame, bar, 0.028, metal, { steps: 16 });
      }
      const nose = V(0, -0.05, -2.4),
        loosely = 1 - t,
        wires = [BL, BR].flatMap((corner, i) => [
          ...sag(corner, ends[i], 0.04),
          ...sag(corner, V(0, 0.02, 1), 0.05),
          // the front wires are not on the nose yet: they lie on the ground
          ...sag(corner, overGround(V((i ? 1 : -1) * 0.35, -2.4, -2)).lerp(nose, t), 0.25 * loosely)
        ]);
      if (post) wires.push(...ends.flatMap(end => sag(top, end, 0.08 * loosely)), ...sag(top, V(0, 0.1, -2.45), 0.05 * loosely), ...sag(top, V(0, 0.12, 0.92), 0.12 * loosely)); // prettier-ignore
      lines(frame, wires);
    }
    let drawn = '';
    function wing(f, t) {
      const now = `${f.toFixed(3)} ${t.toFixed(3)}`;
      if (now === drawn) return;
      drawn = now;
      stand(f);
      const open = lerp(lerp(0.08, 0.9, smooth(0, 1, f)), 1, t),
        pos = sailGeo.attributes.position,
        v = V(0, 0, 0),
        e = smooth(0, 1, t);
      for (let i = 0; i < pos.count; i++) {
        const j = i * 3;
        v.set(lerp(loose[j], taut[j], e), lerp(loose[j + 1], taut[j + 1], e), lerp(loose[j + 2], taut[j + 2], e));
        turn(v, open);
        if (t < 1) overGround(v);
        pos.setXYZ(i, v.x, v.y, v.z);
      }
      pos.needsUpdate = true;
      sailGeo.computeVertexNormals();
      tubesAt(open, e);
    }

    /* ---------- The battens and the empty bag ---------- */
    const loot = new THREE.Group();
    root.add(loot);
    const alu = mat(0xc9ced6),
      white = mat(0xf4f4f0),
      behind = 2.4; // m: behind the glider, away from the fence that its nose points at
    const pairs = BATTENS.flatMap((length, i) =>
      [-1, 1].map(sd => {
        const g = new THREE.Group(),
          x = sd * (0.2 + i * 0.13) - 0.2,
          from = behind,
          len = length * scale.z;
        const points = Array.from({ length: 9 }, (_, k) => onGround(x, from + (len * k) / 8, 0.09 + 0.07 * Math.sin((Math.PI * k) / 8)));
        tube(g, points, 0.017, alu, { sides: 5, steps: 12 });
        rod(g, points[8], onGround(x, from + len + 0.14, 0.09), 0.027, sd < 0 ? white : black);
        loot.add(g);
        return g;
      })
    );
    const flat = Array.from({ length: 11 }, (_, k) => onGround(-2.35 - 0.04 * Math.sin(k * 0.9), behind + 0.1 + 0.27 * k, 0.045));
    const empty = new THREE.Group();
    loot.add(empty);
    tube(empty, flat, 1, cloth, { sides: 20, steps: 40, sx: 0.3, sy: 0.035, box: 0.25, soft: 0.12 });
    tube(empty, flat.map(p => p.clone().add(V(0, 0.04, 0))), 0.017, web, { sides: 5, steps: 30 }); // prettier-ignore
    function battens(k) {
      const gone = Math.floor(clamp(k, 0, 1) * pairs.length + 1e-6); // longest first, a pair at a time
      pairs.forEach((g, i) => (g.visible = i >= gone));
    }

    bag(0);
    wing(0, 0);
    return {
      key,
      bag,
      wing,
      battens,
      show(part, lootToo = false) {
        bagAt.visible = part === 'bag';
        wingAt.visible = part === 'wing';
        loot.visible = lootToo;
      },
      middle: out => out.copy(onGround(0, 0, 0.8)).add(root.position),
      // (what render/setup-film.js builds its pictures from)
      parts: {
        root,
        scale,
        keep,
        mat,
        add,
        tube,
        rod,
        lines,
        cloth,
        patch,
        web,
        zip,
        metal,
        dark,
        onGround,
        lie,
        up,
        rest,
        z0,
        z1,
        behind,
        bagAt,
        wingAt,
        wingRig,
        loot,
        empty,
        flat,
        pairs,
        BAG,
        BAG_Y
      },
      slide: (x, y, z) => root.position.set(x, y, z),
      remove() {
        E.scene.remove(root);
        for (const x of made) x.dispose();
        made.length = 0;
      }
    };
  }
  SW.setupKit = { make };
})();
