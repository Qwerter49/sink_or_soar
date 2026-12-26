/* The flight instrument on the base tube: which one it is, on which side it hangs, and the look at it from the helmet cam.
     KINDS    the two instruments: CLASSIC, and the THERMAL NAV with its map and thermal assistant. Their faces: src/render/vario-screen.js
     side     left or right on the bar, mirrored
     the look squeeze the trigger on its side (LT left, RT right): in the helmet cam the head turns to the instrument as far as the trigger is
              squeezed, from a glance to its glass filling most of the view, and stays there while the trigger does. Q, E and a finger on the
              HUD's vario are all or nothing.
   Picked in SETTINGS and in HUD SETTINGS (every .varioPick on the page gets the buttons), saved as varioKind and varioSide.

   This file gives the instrument its place and its shapes. High, Low and phones draw it here (plain). On Ultra craft.js lays the same shapes on the
   bar of every glider, and on Max craft-frame.js builds a finer one in the same place.

   To change: KINDS (sizes, m), PLACE (where on the bar), ARM (how far ahead of it), LOOK (how large the glass gets, how the look follows the trigger).
   Uses: app/shared.js, render/glider-model.js (FRAME, glider, rig), render/base-tube.js, render/vario-screen.js, input/devices.js (pad),
     input/input-state.js (keys), app/run-state.js (state), THREE.
   Used by: render/camera.js (look, unzoom), app/main-loop.js (frame), ui/settings.js (hold), render/ultra/craft.js and craft-frame.js (KINDS, place, shapes).
*/
'use strict';
SW.vario = (() => {
  /* w, h, d: the case (m). lift: how far its middle stands over the bar (m). face: which way the glass looks when it hangs on the right (x is turned
     round on the left): toward the pilot's eyes, as they are with the bar pulled in a little, so that it can be read pulled in and pushed out. bumper: has the amber rubber edge. The glass leaves EDGE of the case free. */
  const KINDS = {
    classic: { name: 'Classic', w: 0.088, h: 0.146, d: 0.021, lift: 0.086, face: [-0.7, 0.44, 0.56], bumper: false },
    thermal: { name: 'Thermal Nav', w: 0.1, h: 0.176, d: 0.017, lift: 0.103, face: [-0.72, 0.42, 0.55], bumper: true }
  };
  const EDGE = { x: 0.009, y: 0.025, up: 0.006 }, // m: case less glass, across and down, and how far the glass sits above the middle
    PLACE = 0.8, // on the bar, 0 the middle .. 1 the corner; the hands hold it at 0.56
    /* It stands out in front of the bar on an arm, so that it is still ahead of the pilot's eyes when the bar is pulled in: at trim it is in the picture without
       turning the head, and stays there until about half way in. ahead, m: longer, and it can be seen with the bar pulled in farther. in, m: toward the middle. */
    ARM = { ahead: 0.44, in: 0.15 },
    LOOK = {
      fill: 0.66, // part of the view's height that the glass fills
      most: 0.92, // and of its width at most (phones held upright)
      // How the look follows the trigger. Its travel from slack to full (0..1) is the look from nothing to all of it, evenly.
      slack: 0.04, // (worn triggers do not come back all the way to 0, or reach 1)
      full: 0.96,
      quick: 14, // 1/s: how closely the head follows. Up: snappier; down: calmer (at 14 it is about 0.15 s behind a moving trigger)
      turn: 1.8 // the head turns a little ahead of the zoom, so that the instrument moves evenly to the middle of the view (1: with it; more: earlier)
    },
    AMBER = 0xd98a1a; // 0xrrggbb: the bumper

  const saved = (key, values, first) => (values.includes(store.get(key)) ? store.get(key) : first);
  const X = {
    KINDS,
    AMBER,
    kind: saved('varioKind', ['classic', 'thermal'], 'thermal'),
    side: saved('varioSide', ['left', 'right'], 'left'), // (left: clear of the VG rope, which is always on the right)
    held: false, // a finger rests on the HUD's vario
    looking: 0, // 0..1: how far the head has gone over
    key,
    place,
    shapes,
    look,
    frame
  };
  // Names the instrument as it hangs now: when this changes, its shapes have to be made again.
  function key() {
    return `${SW.baseTube.key} ${X.kind} ${X.side}`;
  }

  /* ---------- Where it hangs ---------- */
  /* In the glider's own frame, real metres: { m: the matrix that puts a case centred on 0 there, its glass toward +z and its top toward +y;
     bar: the point of the bar under it; back: its ball joint; w, h: the glass }. */
  let placed = null;
  function place() {
    if (placed && placed.key === key()) return placed;
    const K = KINDS[X.kind],
      sd = X.side === 'left' ? -1 : 1,
      bar = SW.baseTube.point(sd * PLACE, new V3()).multiply(rig.scale),
      n = new V3(K.face[0] * sd, K.face[1], K.face[2]).normalize(),
      x = new V3(0, 1, 0).cross(n).normalize(),
      y = new V3().crossVectors(n, x),
      mid = bar.clone().add(new V3(-sd * ARM.in, K.lift, -ARM.ahead));
    return (placed = {
      key: key(),
      sd,
      bar,
      m: new THREE.Matrix4().makeBasis(x, y, n).setPosition(mid),
      back: mid
        .clone()
        .addScaledVector(n, -K.d / 2 - 0.012)
        .addScaledVector(y, -0.03),
      w: K.w - EDGE.x,
      h: K.h - EDGE.y
    });
  }

  /* ---------- Its shapes ---------- */
  const none = () => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3));
  // A slab w x h x d with corners of radius r and a small bevel, centred on 0.
  function slab(w, h, d, r) {
    const b = Math.min(0.0025, d / 4),
      a = w / 2 - b,
      c = h / 2 - b,
      s = new THREE.Shape();
    s.moveTo(-a + r, -c);
    s.lineTo(a - r, -c);
    s.quadraticCurveTo(a, -c, a, -c + r);
    s.lineTo(a, c - r);
    s.quadraticCurveTo(a, c, a - r, c);
    s.lineTo(-a + r, c);
    s.quadraticCurveTo(-a, c, -a, c - r);
    s.lineTo(-a, -c + r);
    s.quadraticCurveTo(-a, -c, -a + r, -c);
    return new THREE.ExtrudeGeometry(s, {
      depth: d - 2 * b,
      bevelThickness: b,
      bevelSize: b,
      bevelSegments: 2,
      curveSegments: 5
    }).translate(0, 0, b - d / 2);
  }
  // A shape made along y, turned to point along d (a unit vector).
  const turned = (geo, d) =>
    geo.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new Q().setFromUnitVectors(new V3(0, 1, 0), d)));
  // Several shapes as one, from real metres into the frame of rig, which is stretched for each glider.
  function join(list) {
    const pos = [],
      nor = [],
      uv = [];
    for (const q of list) {
      const p = q.index ? q.toNonIndexed() : q;
      pos.push(...p.attributes.position.array);
      nor.push(...p.attributes.normal.array);
      uv.push(...p.attributes.uv.array);
    }
    const o = new THREE.BufferGeometry();
    o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    o.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return o.scale(1 / rig.scale.x, 1 / rig.scale.y, 1 / rig.scale.z);
  }
  let made = null;
  // { key, body: the case, its arm and its clamp, bumper, glass }: geometries in the frame of rig, for the levels under Max.
  function shapes() {
    if (made && made.key === key()) return made;
    const K = KINDS[X.kind],
      P = place(),
      arm = new V3().subVectors(P.back, P.bar),
      stem = turned(new THREE.CylinderGeometry(0.009, 0.0125, arm.length(), 14), arm.clone().normalize()).translate(
        ...P.bar.clone().addScaledVector(arm, 0.5).toArray()
      ),
      joint = new THREE.SphereGeometry(0.0135, 14, 10).translate(P.back.x, P.back.y, P.back.z),
      along = SW.baseTube
        .point(P.sd * (PLACE + 0.02), new V3())
        .multiply(rig.scale)
        .sub(P.bar)
        .normalize(), // (the bar is curved)
      grip = turned(new THREE.CylinderGeometry(0.0215, 0.0215, 0.032, 18), along).translate(P.bar.x, P.bar.y, P.bar.z);
    made = {
      key: key(),
      body: join([slab(K.w, K.h, K.d, 0.01).applyMatrix4(P.m), stem, joint, grip]),
      bumper: K.bumper
        ? join([
            slab(K.w + 0.007, K.h + 0.007, K.d * 0.55, 0.013)
              .translate(0, 0, -0.001)
              .applyMatrix4(P.m)
          ])
        : none(),
      glass: join([new THREE.PlaneGeometry(P.w, P.h).translate(0, EDGE.up, K.d / 2 + 0.0008).applyMatrix4(P.m)])
    };
    return made;
  }

  /* ---------- High, Low and phones: drawn here ----------
     It hangs from the base tube, so it goes with the bar when a crash breaks it. */
  const plain = { root: new THREE.Group(), key: '' };
  for (const [part, m] of [
    ['body', new THREE.MeshLambertMaterial({ color: lin(0x23262b) })],
    ['bumper', new THREE.MeshLambertMaterial({ color: lin(AMBER) })],
    ['glass', new THREE.MeshBasicMaterial({ toneMapped: false, fog: false })]
  ])
    plain.root.add((plain[part] = new THREE.Mesh(none(), m)));
  plain.root.userData.apart = true; // (Ultra leaves it alone: craft.js)
  FRAME.base.add(plain.root);

  /* ---------- Every frame ----------
     The screen is drawn again only as often as it can be read: closely while you look at it, now and then from the chase cam. */
  const HZ = { look: 12, helmet: 6, far: 1, phone: 3 }; // times a second
  let sinceDrawn = 9,
    face = '';
  function frame(dt) {
    const own = !(SW.ultra && SW.ultra.on);
    plain.root.visible = own;
    if (own && plain.key !== key()) {
      const s = shapes();
      plain.key = s.key;
      for (const p of ['body', 'bumper', 'glass']) {
        plain[p].geometry.dispose();
        plain[p].geometry = s[p].clone();
      }
      plain.glass.material.map = SW.varioScreen.get();
      plain.glass.material.needsUpdate = true;
    }
    const helmet = camMode === 'helmet' && !['watch', 'replay', 'analysis'].includes(state);
    if (!helmet) X.looking = speed = 0;
    if (helmet && X.kind === 'thermal' && state !== 'paused') SW.varioScreen.work();
    sinceDrawn += dt;
    const hz = X.looking > 0.1 ? HZ.look : !helmet ? HZ.far : SW.PHONE ? HZ.phone : HZ.helmet;
    if (sinceDrawn < 1 / hz && face === X.kind) return;
    sinceDrawn = 0;
    face = X.kind;
    SW.varioScreen.draw(X.kind);
  }

  /* ---------- The look ---------- */
  // How much of it the player asks for now, 0..1.
  let wanted = 0;
  function asked() {
    if (state === 'paused') return wanted; // (as it was)
    if (!['ready', 'launch', 'flying', 'finished', 'landed'].includes(state)) return 0;
    const left = X.side === 'left',
      trigger = pad.on ? pad.trig[left ? 0 : 1] : 0; // (the trigger of the other side has nothing to look at)
    return keys[left ? 'KeyQ' : 'KeyE'] || X.held ? 1 : clamp((trigger - LOOK.slack) / (LOOK.full - LOOK.slack), 0, 1);
  }
  /* The head goes where the trigger says as if drawn by a spring that never overshoots: it starts and stops softly, holds still when the trigger does,
     and follows a slow squeeze all the way. (The exact motion of that spring over dt seconds, so it is the same at every frame rate.) */
  let speed = 0; // 1/s: how fast X.looking changes
  function follow(dt) {
    const w = LOOK.quick,
      gone = Math.exp(-w * dt),
      off = X.looking - wanted,
      push = (speed + w * off) * dt;
    X.looking = wanted + (off + push) * gone;
    speed = (speed - w * push) * gone;
    if (wanted === 0 && X.looking < 0.002) X.looking = speed = 0;
  }
  const _at = new V3(),
    _up = new V3(),
    _turn = new THREE.Matrix4(),
    _to = new THREE.Quaternion(),
    _ahead = new THREE.Quaternion();
  let wideFov = 0; // the helmet cam's own field of view (deg), put back at the start of each frame (unzoom)
  /* The helmet cam looks where the head does (camera.js helmetView); this turns it to the instrument, X.looking of the way. Only the head turns, on the
     pilot's neck: eyesTo puts the camera where that takes the eyes. dt: s. */
  function look(dt, eyesTo) {
    wanted = asked();
    follow(dt);
    wideFov = camera.fov;
    if (!X.looking) return;
    const P = place();
    _at.set(0, EDGE.up, 0).applyMatrix4(P.m).applyMatrix4(glider.matrixWorld);
    _up.setFromMatrixColumn(P.m, 1).transformDirection(glider.matrixWorld);
    _ahead.copy(camera.quaternion);
    // (turning moves the eyes, and from there the instrument lies a little elsewhere: three rounds settle it)
    for (let i = 0; i < 3; i++) {
      eyesTo();
      _to.setFromRotationMatrix(_turn.lookAt(camera.position, _at, _up));
      camera.quaternion.copy(_ahead).slerp(_to, 1 - Math.pow(1 - Math.min(1, X.looking), LOOK.turn));
    }
    // and zoomed in, every step by the same factor (even steps in degrees would leave most of the zoom to the end)
    const far = camera.position.distanceTo(_at),
      tall = Math.max(P.h / LOOK.fill, P.w / (LOOK.most * camera.aspect)),
      wide = Math.tan((wideFov * DEG) / 2),
      close = Math.min(wide, tall / 2 / far);
    camera.fov = (2 * Math.atan(wide * Math.pow(close / wide, X.looking))) / DEG;
    camera.updateProjectionMatrix();
  }
  // Before the next frame's camera: the view as wide as the helmet cam had it.
  X.unzoom = () => {
    if (X.looking) camera.fov = wideFov;
  };

  /* ---------- Picking it ---------- */
  const boxes = document.querySelectorAll('.varioPick');
  function pick(what, value) {
    X[what] = value;
    store.set(what === 'kind' ? 'varioKind' : 'varioSide', value);
    sync();
  }
  function sync() {
    for (const b of document.querySelectorAll('.varioPick [data-vario]')) {
      const [what, value] = b.dataset.vario.split(' ');
      b.setAttribute('aria-checked', String(X[what] === value));
    }
  }
  boxes.forEach(box => {
    for (const [what, label, options] of [
      [
        'kind',
        'Vario',
        [
          ['classic', 'CLASSIC'],
          ['thermal', 'THERMAL NAV']
        ]
      ],
      [
        'side',
        'Side of the bar',
        [
          ['left', 'LEFT'],
          ['right', 'RIGHT']
        ]
      ]
    ]) {
      const group = document.createElement('div');
      group.className = 'row varioSet';
      group.setAttribute('role', 'radiogroup');
      group.setAttribute('aria-label', label);
      for (const [value, words] of options) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'opt opt-t';
        b.setAttribute('role', 'radio');
        b.dataset.vario = `${what} ${value}`;
        b.textContent = words;
        b.addEventListener('click', () => pick(what, value));
        group.append(b);
      }
      box.append(group);
    }
  });
  sync();
  return X;
})();
