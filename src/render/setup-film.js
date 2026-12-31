/* The PC set-up of a glider, played in one go (ui/setup-stages.js): the bag unzips, the down tubes swing straight up and the base tube goes onto
   them, the glider rolls over onto its control frame, the bag comes off, the wings come out, the battens are laid on the ground and then go into
   the sail. It moves the shapes of a kit (render/setup-kit.js) and adds its own: a bag that can open, the rolled sail in it and the frame's tubes.

     make(kit)     for one kit; returns:
       at(s)       the picture s seconds in: 0 the closed bag on the ground .. LONG ready to fly
       remove()    before the kit's own remove()
     LONG          how long it all takes, s
     KEYS          [s, name]: the keyframes, for pictures and tests
     ENDS          [s]: when each step ends

   To change: STEPS (what happens and how long each takes, s).
   Uses: util/util.js, render/setup-kit.js, render/airframe.js, glider-model.js (FRAME), world/engine-world.js, THREE (three.js r128).
   Used by: ui/setup-stages.js, modes/pilot-gliders.js.
*/
(function () {
  'use strict';
  const { lerp, smooth, clamp } = SW.util;
  const STEPS = [
    ['unzip', 1.8],
    ['tubes', 1.4],
    ['base', 1.2],
    ['flip', 2.2],
    ['peel', 1.6],
    ['wings', 2.2],
    ['lay', 1.6],
    ['insert', 2.8],
    ['pull', 1]
  ];
  const span = {};
  let LONG = 0;
  for (const [name, takes] of STEPS) span[name] = [LONG, (LONG += takes)];
  const KEYS = [
    [0, 'closed bag'],
    [span.unzip[1], 'unzipped'],
    [span.tubes[1], 'down tubes up'],
    [span.base[1], 'base tube on'],
    [span.flip[1], 'on its control frame'],
    [span.peel[1], 'bag off'],
    [span.wings[1], 'wings out'],
    [span.lay[1], 'battens on the ground'],
    [span.insert[0] + 1.6, 'battens going in'],
    [LONG, 'ready']
  ];
  const OPEN = 2.85; // rad: how far a side of the unzipped bag falls back

  function make(kit) {
    const P = kit.parts,
      { scale, BAG, BAG_Y, z0, z1 } = P;
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const own = new THREE.Group();
    P.root.add(own);
    // A glider-sized thing that can roll about the middle of the bag: at (where it is), roll, rig (the rig's own frame)
    const rolled = () => {
      const at = new THREE.Group(),
        roll = new THREE.Group(),
        rig = new THREE.Group();
      roll.position.y = BAG_Y * scale.y;
      rig.position.y = -BAG_Y * scale.y;
      rig.scale.copy(scale);
      roll.add(rig);
      at.add(roll);
      own.add(at);
      return { at, roll, rig };
    };
    const bag = rolled(),
      inside = rolled();

    /* ---------- The bag, in two sides that hinge open ---------- */
    const power = (v, p) => Math.sign(v) * Math.abs(v) ** p,
      moved = []; // { geo, spots: [side angle, z, size] }
    function sheet(spots, cols, material) {
      const geo = new THREE.BufferGeometry(),
        index = [];
      for (let i = 0; i + cols < spots.length; i += cols)
        for (let j = 0; j < cols - 1; j++) index.push(i + j, i + j + cols, i + j + 1, i + j + 1, i + j + cols, i + j + cols + 1);
      geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(spots.length * 3), 3));
      geo.setAttribute(
        'uv',
        new THREE.Float32BufferAttribute(
          spots.flatMap(([a, z]) => [a / 3, (z - z0) / (z1 - z0)]),
          2
        )
      );
      geo.setIndex(index);
      P.add(bag.rig, geo, material).frustumCulled = false;
      moved.push({ geo, spots });
    }
    const cloth = P.cloth.clone(),
      lining = P.mat(0x23262e, { side: THREE.DoubleSide });
    P.keep(cloth).side = THREE.DoubleSide;
    const around = (z, k, side, from = -Math.PI / 2, to = Math.PI / 2, n = 16) =>
      Array.from({ length: n + 1 }, (_, i) => [lerp(from, to, i / n), z, k, side]);
    const along = n => Array.from({ length: n + 1 }, (_, i) => lerp(z0, z1, i / n));
    for (const side of [-1, 1]) {
      sheet(
        along(48).flatMap(z => around(z, 1, side)),
        17,
        cloth
      );
      sheet(
        along(48).flatMap(z => around(z, 0.96, side)),
        17,
        lining
      );
      sheet(
        along(48).flatMap(z => around(z, 1.02, side, 1.45, Math.PI / 2, 2)),
        3,
        P.zip
      );
      for (const k of [0, 0.2, 0.52, 0.84, 1])
        sheet(
          [-0.02, 0.02].flatMap(d => around(clamp(lerp(z0, z1, k) + d * 2, z0, z1), 1.035, side)),
          17,
          P.web
        );
      for (const z of [z0, z1]) sheet([...around(z, 0, side), ...around(z, 1, side)], 17, lining);
    }
    const labels = [-1, 1].map(sd => {
      const m = P.add(bag.rig, new THREE.PlaneGeometry(0.85, 0.19), P.patch);
      m.position.set(sd * (BAG.half + 0.015), BAG_Y, lerp(z0, z1, 0.37));
      m.rotation.y = (sd * Math.PI) / 2;
      return m;
    });
    let zipped = '';
    // open: 0 shut .. 1 both sides laid back; the zip runs from the nose to the tail
    function unzip(u, fall) {
      const now = `${u.toFixed(3)} ${fall.toFixed(3)}`;
      if (now === zipped) return;
      zipped = now;
      for (const m of labels) {
        m.visible = u * fall < 0.3; // (it is on a side that falls back)
        m.rotation.x = u > 0.5 && fall < 0.5 ? Math.PI : 0; // (the right way up again, on the glider rolled over)
      }
      for (const { geo, spots } of moved) {
        const pos = geo.attributes.position;
        spots.forEach(([a, z, k, side], i) => {
          let x = power(Math.cos(a), BAG.box) * BAG.half * k,
            y = power(Math.sin(a), BAG.box) * BAG.high * k;
          if (y > 0) {
            const t = OPEN * fall * smooth(0, 1, (u * 1.4 - (z - z0) / (z1 - z0)) / 0.4),
              vx = x - BAG.half * k;
            x = BAG.half * k + vx * Math.cos(t) + y * Math.sin(t);
            y = -vx * Math.sin(t) + y * Math.cos(t);
          }
          pos.setXYZ(i, side * x, BAG_Y + y, z);
        });
        pos.needsUpdate = true;
        geo.computeVertexNormals();
        geo.computeBoundingSphere();
      }
    }

    /* ---------- What is in it: the rolled sail and tubes, and the control frame ---------- */
    const roll = new THREE.Group();
    inside.rig.add(roll);
    const spine = (x, y) => Array.from({ length: 9 }, (_, i) => V(x, BAG_Y + y, lerp(z0 + 0.25, z1 - 0.25, i / 8)));
    P.tube(roll, spine(0, 0), 1, P.mat(0xe8e4d8), { sides: 16, steps: 60, sx: 0.19, sy: 0.085, box: 0.6, soft: 0.09 });
    P.tube(roll, spine(0.07, 0.02), 1, P.mat(0x2b5f9e), { sides: 12, steps: 60, sx: 0.09, sy: 0.08, soft: 0.14 });
    for (const x of [-0.2, 0.2]) P.tube(roll, spine(x, 0), 0.032, P.metal, { sides: 7, steps: 4 });
    const { A, BL, BR } = FRAME,
      corners = [BL, BR],
      length = A.distanceTo(BL),
      wide = BL.distanceTo(BR);
    const bar = (len, r, material) => {
      const m = P.add(inside.rig, new THREE.CylinderGeometry(r, r, len, 8), material);
      return m;
    };
    const legs = [bar(length, 0.026, P.dark), bar(length, 0.026, P.dark)],
      base = bar(wide, 0.023, P.metal);
    const UP = V(0, 1, 0),
      a = V(0, 0, 0),
      b = V(0, 0, 0);
    const lay = (m, from, to) => {
      m.position.addVectors(from, to).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(UP, b.subVectors(to, from).normalize());
    };
    const wires = P.lines(inside.rig, corners.flatMap(c => [c, V(0, -0.1, z1 - 0.6), c, V(0, -0.1, z0 + 0.4)])); // prettier-ignore

    const flat = P.flat[5]; // the middle of the empty bag, on the ground
    const turned = new THREE.Quaternion(),
      spot = V(0, 0, 0);

    // Each batten's way from the ground into the sail: from its middle to a spot on the wing as it stands
    let ways = null;
    function findWays() {
      kit.wing(1, 1);
      P.wingRig.updateMatrixWorld(true);
      ways = P.pairs.map((g, i) => {
        const side = i % 2 ? 1 : -1,
          mid = new THREE.Box3()
            .setFromObject(g)
            .getCenter(V(0, 0, 0))
            .sub(P.root.position);
        const to = SW.airframe.skin(kit.key, 1, side * (0.08 + 0.12 * Math.floor(i / 2)), 0.5, V(0, 0, 0));
        return to.applyMatrix4(P.wingRig.matrixWorld).sub(P.root.position).sub(mid);
      });
    }

    function at(s) {
      const k = name => clamp((s - span[name][0]) / (span[name][1] - span[name][0]), 0, 1);
      const flip = smooth(0, 1, k('flip')),
        peel = smooth(0, 1, k('peel')),
        out = s >= span.peel[0] + 0.3; // the bag is lifting: the wing and its frame are the kit's own shapes from here
      if (!ways) findWays();
      kit.show(out ? 'wing' : null, s >= span.lay[0]);
      P.bagAt.visible = false;

      // The glider: on its back in the bag (roll PI), rolled over and up onto its frame
      const rise = smooth(0.35, 1, flip);
      for (const g of [bag, inside]) {
        g.at.position.lerpVectors(P.lie.p, P.up.p, rise);
        g.at.position.y += Math.sin(Math.PI * flip) * 0.75;
        g.at.quaternion.copy(P.lie.q).slerp(P.up.q, smooth(0.4, 1, flip));
        g.roll.rotation.z = Math.PI * (1 - flip);
        g.roll.scale.set(1, 1, 1);
      }
      bag.roll.rotation.z -= Math.PI; // (its zip is up at first, under the glider after the roll)

      // The bag comes off and lies down flat beside
      unzip(k('unzip'), 1 - 0.93 * flip); // (rolled over, the open sides hang down round the wing)
      bag.at.visible = s < span.peel[1];
      if (peel > 0) {
        turned.setFromEuler(new THREE.Euler(0, Math.atan2(P.flat[10].x - P.flat[0].x, P.flat[10].z - P.flat[0].z), 0));
        const mid = V(0, BAG_Y * scale.y, ((z0 + z1) / 2) * scale.z).applyQuaternion(turned);
        spot.copy(flat).sub(mid);
        bag.at.position.lerp(spot, peel);
        bag.at.position.y += Math.sin(Math.PI * peel) * 0.9;
        bag.at.quaternion.slerp(turned, peel);
        bag.roll.rotation.z *= 1 - peel;
        bag.roll.scale.set(lerp(1, 0.8, peel), lerp(1, 0.15, peel), lerp(1, 0.52, peel));
      }

      // Down tubes out of the bag to straight up, then the base tube from the grass onto them
      inside.at.visible = !out;
      roll.visible = k('unzip') > 0.1;
      const swing = smooth(0, 1, k('tubes')),
        fit = smooth(0, 1, k('base'));
      inside.at.updateMatrixWorld(true);
      const ends = corners.map((c, i) => {
        const end = V(0, 0, 0).subVectors(c, A);
        end
          .lerpVectors(V(i ? 0.05 : -0.05, -0.08, length), end, swing)
          .setLength(length)
          .add(A);
        legs[i].visible = s >= span.tubes[0];
        lay(legs[i], A, end);
        return end;
      });
      const lying = [-1, 1].map(sd =>
        inside.rig.worldToLocal(a.copy(P.onGround(1.3, (sd * wide * scale.x) / 2, 0.05)).add(P.root.position)).clone()
      );
      base.visible = k('unzip') > 0.6; // (out of the bag and on the grass)
      lay(base, lying[0].lerp(ends[0], fit), lying[1].lerp(ends[1], fit));
      base.position.y -= Math.sin(Math.PI * fit) * 0.25; // (carried up over the bag: down, for the frame is upside down here)
      wires.visible = fit >= 1;

      // Wings
      const wings = k('wings'),
        put = k('insert') * P.pairs.length * 0.5; // pairs in the sail
      if (out) kit.wing(wings, 0.6 * smooth(0, 1, k('insert')) + 0.4 * smooth(0, 1, k('pull')));

      // Battens: out of the empty bag onto the grass, pair by pair, then up into the sail
      P.empty.visible = s >= span.peel[1];
      P.pairs.forEach((g, i) => {
        const n = Math.floor(i / 2),
          many = P.pairs.length / 2,
          down = smooth(0, 1, (k('lay') * (many + 2) - n) / 3),
          up = smooth(0, 1, (put - n * 0.82) / 1.2);
        g.visible = down > 0 && up < 1;
        g.position.set(0, 0, 0);
        if (down < 1)
          g.position
            .copy(flat)
            .sub(P.onGround(0, P.behind + 1.5, 0.09))
            .multiplyScalar(1 - down);
        g.position.y += Math.sin(Math.PI * down) * 0.5;
        if (up > 0) {
          g.position.copy(ways[i]).multiplyScalar(up);
          g.position.y += Math.sin(Math.PI * up) * 0.7;
        }
      });
    }

    at(0);
    return {
      at,
      remove() {
        P.root.remove(own);
      }
    };
  }
  SW.setupFilm = { make, LONG, KEYS, ENDS: STEPS.map(([name]) => span[name][1]) };
})();
