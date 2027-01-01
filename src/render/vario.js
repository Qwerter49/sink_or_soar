/* The flight instrument on the base tube: which one it is, on which side it hangs, the pod that carries it, and the look at it from the helmet cam.
     KINDS    the two instruments: CLASSIC, and the THERMAL NAV with its map and thermal assistant. Their faces: src/render/vario-screen.js
     OFF      no instrument at all: nothing on the bar, and nothing to look at (the gauge on the HUD and the sound have their own switches)
     side     left or right on the bar, mirrored; or tube: on the left down tube, inside the frame, on a short arm
     the pod  a flat teardrop of carbon, clamped to the bar beside the corner of the control frame, that points ahead with the instrument in its thick end
     the look squeeze the trigger on its side (LT left, RT right): in the helmet cam the head turns to the instrument as far as the trigger is
              squeezed, from a glance to its glass filling most of the view, and stays there while the trigger does. Q, E and a finger on the
              HUD's vario are all or nothing.
   Picked in HUD SETTINGS (every .varioPick on the page gets the buttons) and in the workshop (pick), saved as varioKind and varioSide.

   This file gives the instrument its place and its shapes. High, Low and phones draw it here (plain). On Ultra craft.js lays the same shapes on the
   bar of every glider, and on Max craft-frame.js builds a finer one in the same place.

   To change: KINDS (sizes, m), PLACE (where on the bar), POD (how far it reaches ahead, its shape), LOOK (how large the glass gets, how the look follows
   the trigger). To find a better place, move it about in flight: DEV > VARIO shows buttons for it (MOVES; dev/dev-screen.js), and tells what to put here.
   Uses: app/shared.js, render/glider-model.js (FRAME, glider, rig), render/base-tube.js, render/vario-screen.js, input/devices.js (pad),
     input/input-state.js (keys), app/run-state.js (state), THREE.
   Used by: render/camera.js (look, unzoom), app/main-loop.js (frame), ui/settings.js (hold), render/ultra/craft.js and craft-frame.js (KINDS, place, shapes).
*/
'use strict';
SW.vario = (() => {
  /* w, h, d: the case (m). bumper: has the amber rubber edge. The glass leaves EDGE of the case free. */
  const KINDS = {
    classic: { name: 'Classic', w: 0.088, h: 0.146, d: 0.021, bumper: false },
    thermal: { name: 'Thermal Nav', w: 0.1, h: 0.176, d: 0.017, bumper: true }
  };
  const OFF = 'off'; // the third choice for X.kind: none of them
  const EDGE = { x: 0.009, y: 0.025, up: 0.006 }, // m: case less glass, across and down, and how far the glass sits above the middle
    TUBE = { down: 0.6, in: 0.1, back: 0.045 }, // on the down tube: how far down it (0 its top .. 1 the corner), and m from it into the frame and toward the pilot
    PLACE = 0.9, // the clamp on the bar, 0 the middle .. 1 the corner; the hands hold it at 0.545
    /* The pod reaches ahead from the corner, as on real gliders, so that the instrument is still ahead of the pilot's eyes when the bar is pulled in a bit: it
       is in the picture then without turning the head. All in m. up and ahead are where the owner put it with the buttons of DEV > VARIO: 7.5 inches higher
       and half an inch farther ahead than level with the bar (docs/VARIO.md: how to build in new numbers). */
    POD = {
      ahead: 0.433, // the middle of the instrument, ahead of the hands. More: it can be seen with the bar pulled in farther, and the pod is longer
      in: 0.15, // ...nearer to the middle of the bar than the clamp
      up: 0.25, // ...and over the bar
      /* The glass turns to the pilot's eyes, as far as it can: it lies flat along the pod. Where they are with the bar a little in: over the bar, and
         ahead of the hands. */
      eyes: { over: 0.39, ahead: 0 },
      nose: 0.045, // how far the pod reaches past the case...
      rim: 0.008, // ...and how much is left of it above and below the case
      tail: 0.021, // half its height at the clamp
      thick: 0.034 // how deep it is behind the glass
    },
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

  /* What the buttons of DEV > VARIO add to that place, in inches and degrees, as the pilot sees it: up, out (ahead, away from the pilot), side (to the
     right), and the glass: tilt (looks up more), turn (looks to its right), lean (turned clockwise). most: as far as each goes, to both sides. */
  const MOVES = { up: 12, out: 12, side: 12, tilt: 60, turn: 60, lean: 90 },
    INCH = 0.0254, // m
    /* Where what they add is saved. Count this up whenever numbers from the buttons were built into POD: what a player has saved is then forgotten, or it
       would be added a second time. */
    MOVED = 'varioMove2.';
  const saved = (key, values, first) => (values.includes(store.get(key)) ? store.get(key) : first);
  const X = {
    KINDS,
    AMBER,
    kind: saved('varioKind', ['classic', 'thermal', OFF], 'thermal'),
    side: saved('varioSide', ['left', 'right', 'tube'], 'left'), // (left: clear of the VG rope, which is always on the right)
    moved: Object.fromEntries(Object.keys(MOVES).map(k => [k, +store.get(MOVED + k) || 0])),
    held: false, // a finger rests on the HUD's vario
    looking: 0, // 0..1: how far the head has gone over
    key,
    place,
    podAt,
    shapes,
    look,
    frame,
    move,
    pick,
    as
  };
  // Names the instrument as it hangs now: when this changes, its shapes have to be made again.
  function key() {
    return `${SW.baseTube.id} ${wheels()} ${X.kind} ${X.side} ${Object.values(X.moved)}`;
  }
  const wheels = () => (SW.apron.on ? 'big' : SW.gliderSetup.now.wheels); // (every glider has big ones at the training hills: lesson-gear.js)
  // Moves it by d (inches, degrees) in one of the ways of MOVES; without one, back to where the game has it.
  function move(way, d) {
    for (const k of way ? [way] : Object.keys(MOVES)) {
      X.moved[k] = way ? clamp(X.moved[k] + d, -MOVES[k], MOVES[k]) : 0;
      store.set(MOVED + k, String(X.moved[k]));
    }
  }

  /* ---------- Where it hangs ---------- */
  /* In the glider's own frame, real metres: { m: the matrix that puts a case centred on 0 there, its glass toward +z and its top toward +y;
     t, bar: the clamp on the bar (base-tube.js), and the middle of the bar there; on the down tube t is null, bar the middle of that tube, and along
     which way it runs; tail: the same point as bar, seen from the case; w, h: the glass }. */
  let placed = null;
  function place() {
    if (placed && placed.key === key()) return placed;
    const K = KINDS[X.kind],
      onTube = X.side === 'tube',
      sd = X.side === 'right' ? 1 : -1,
      rolls = SW.wheels.WHEELS[wheels()],
      t = onTube ? null : sd * (rolls ? rolls.vario : PLACE), // (inside the wheel)
      top = new V3().copy(FRAME.A).multiply(rig.scale),
      corner = new V3().copy(FRAME.BL).multiply(rig.scale),
      bar = onTube ? top.clone().lerp(corner, TUBE.down) : SW.baseTube.point(t, new V3()).multiply(rig.scale),
      hands = FRAME.BR.z * rig.scale.z + FRAME.grip.z, // (z of the bar where they hold it)
      by = X.moved,
      mid = onTube
        ? new V3(bar.x + TUBE.in + K.w / 2, bar.y, bar.z + TUBE.back)
        : new V3(bar.x - sd * POD.in + by.side * INCH, bar.y + POD.up + by.up * INCH, hands - POD.ahead - by.out * INCH),
      along = new V3().subVectors(bar, mid).normalize(), // the pod, from the instrument back to the clamp
      n = new V3(0, corner.y + POD.eyes.over, hands - POD.eyes.ahead).sub(mid), // to the eyes
      x = new V3(0, 1, 0).cross(n.addScaledVector(along, -n.dot(along)).normalize()).normalize(),
      y = new V3().crossVectors(n, x),
      turn = new THREE.Euler(-by.tilt * DEG, by.turn * DEG, -by.lean * DEG, 'YXZ'),
      m = new THREE.Matrix4().makeBasis(x, y, n).multiply(new THREE.Matrix4().makeRotationFromEuler(turn)).setPosition(mid);
    return (placed = {
      key: key(),
      sd,
      t,
      bar,
      along: corner.sub(top).normalize(),
      tail: bar.clone().applyMatrix4(new THREE.Matrix4().copy(m).invert()),
      m,
      w: K.w - EDGE.x,
      h: K.h - EDGE.y
    });
  }

  /* The skin of the pod, seen from the case (place().m puts it on the glider): u goes round it, v from the clamp (0) to its nose (1), both 0..1.
     From the clamp it grows to its full height behind the instrument, like a teardrop, and ends in half an ellipse. The side of the glass is nearly flat.
     When the glass was turned away from the line to the clamp (DEV > VARIO), the pod bends there. */
  function podAt(u, v, out) {
    const K = KINDS[X.kind],
      { tail } = place(),
      long = Math.hypot(tail.x, tail.y),
      ex = tail.x / long, // along the pod, toward the clamp, in the plane of the glass...
      ey = tail.y / long,
      nose = (K.w * Math.abs(ex) + K.h * Math.abs(ey)) / 2 + POD.nose, // (the case may lie in it at an angle)
      s = lerp(long, -nose, v), // m, along it: 0 the middle of the instrument
      full = (K.w * Math.abs(ey) + K.h * Math.abs(ex)) / 2 + POD.rim,
      k = clamp(s / long, 0, 1), // 1 at the clamp
      round = s < 0 ? Math.sqrt(Math.max(0, 1 - (s / nose) ** 2)) : 1,
      half = s < 0 ? full * round : lerp(POD.tail, full, Math.pow(0.5 + 0.5 * Math.cos(Math.PI * k), 1.6)), // (more than 1.6: slimmer in between)
      a = u * 2 * Math.PI,
      c = Math.cos(a) * half, // ...and across it
      deep = Math.sin(a) > 0 ? 0.012 * k * Math.sqrt(Math.sin(a)) : lerp(POD.thick, 0.012, k) * Math.sin(a);
    return out.set(ex * s - ey * c, ey * s + ex * c, deep * round - 0.003 * (1 - k) + tail.z * k * k); // (the case stands out of it a little)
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
  // The clamp of the pod: round the bar, or round the down tube
  function clampOn({ t, bar, along }) {
    const T = SW.baseTube;
    if (t !== null)
      return T.sweep(T.rows(t - 0.035, t + 0.035), (at, a, o) => T.section(at, a, o, T.FAR + 0.0025), 18).scale(...rig.scale.toArray());
    return new THREE.CylinderGeometry(1, 1, 0.07, 18)
      .scale(0.034, 1, 0.056)
      .applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, -1, 0), along)))
      .translate(bar.x, bar.y, bar.z);
  }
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
  // The pod as a mesh (render/ultra/craft-frame.js lays a finer one over the same formula).
  function podShape(around = 20, long = 22) {
    const pos = [],
      uv = [],
      index = [],
      p = new V3();
    for (let j = 0; j <= long; j++)
      for (let i = 0; i <= around; i++) {
        podAt((i % around) / around, Math.sin((j / long) * Math.PI * 0.5), p); // (the rings closer together at the nose, which is rounder)
        pos.push(p.x, p.y, p.z);
        uv.push(i / around, j / long);
        if (j === long || i === around) continue;
        const a = j * (around + 1) + i,
          b = a + around + 1;
        if (X.side !== 'right') index.push(a, b, a + 1, a + 1, b, b + 1);
        else index.push(a, a + 1, b, a + 1, b + 1, b);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  }
  // { key, body: the case, its pod and its clamp, bumper, glass }: geometries in the frame of rig, for the levels under Max. Switched off they are empty.
  function shapes() {
    if (made && made.key === key()) return made;
    for (const part of made ? ['body', 'bumper', 'glass'] : []) made[part].dispose();
    if (X.kind === OFF) return (made = { key: key(), body: none(), bumper: none(), glass: none() });
    const K = KINDS[X.kind],
      P = place();
    made = {
      key: key(),
      body: join([slab(K.w, K.h, K.d, 0.01).applyMatrix4(P.m), podShape().applyMatrix4(P.m), clampOn(P)]),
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
     The screen is drawn again only as often as it can be read: closely while you look at it, and not at all where its glass is a speck, as from the
     chase cam: drawing it and sending it to the graphics chip makes that frame a slow one on a phone. */
  const HZ = { look: 12, helmet: 6, far: 1, phone: 3 }, // times a second
    SPECK = 0.03; // part of the view's height: a glass smaller than this is left as it is
  let sinceDrawn = 9,
    face = '';
  // Is its glass large enough in the view to see what it shows?
  function seen() {
    const P = place();
    _at.setFromMatrixPosition(P.m).applyMatrix4(glider.matrixWorld);
    return P.h > SPECK * 2 * Math.tan((camera.fov * DEG) / 2) * camera.position.distanceTo(_at);
  }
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
    if (X.kind === OFF) return;
    const helmet = camMode === 'helmet' && !['watch', 'replay', 'analysis'].includes(state);
    if (!helmet) X.looking = speed = 0;
    if (helmet && X.kind === 'thermal' && state !== 'paused') SW.varioScreen.work();
    sinceDrawn += dt;
    const hz = X.looking > 0.1 ? HZ.look : !helmet ? HZ.far : SW.PHONE ? HZ.phone : HZ.helmet;
    if (face === X.kind && (sinceDrawn < 1 / hz || !(helmet || seen()))) return;
    sinceDrawn = 0;
    face = X.kind;
    SW.varioScreen.draw(X.kind, SW.PHONE && !X.looking ? 0.5 : 1); // (half the size is still finer than a phone shows it before you look)
  }

  /* ---------- The look ---------- */
  // How much of it the player asks for now, 0..1.
  let wanted = 0;
  function asked() {
    if (X.kind === OFF) return 0;
    if (state === 'paused') return wanted; // (as it was)
    if (!['ready', 'launch', 'flying', 'finished', 'landed'].includes(state)) return 0;
    const left = X.side !== 'right',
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
    if (X.kind === OFF) X.looking = speed = 0; // (switched off in the middle of a look)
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
  let most = 'thermal'; // the best instrument there is to pick: OFF for none (career mode, what you own: src/ui/career-ui.js)
  const allowed = kind => (kind === 'thermal' ? most : most === OFF ? OFF : kind);
  X.limit = best => {
    if (best === most) return;
    most = best;
    X.kind = allowed(saved('varioKind', ['classic', 'thermal', OFF], 'thermal'));
    sync();
  };
  function pick(what, value) {
    X[what] = what === 'kind' ? allowed(value) : value;
    store.set(what === 'kind' ? 'varioKind' : 'varioSide', value);
    sync();
  }
  // Runs fn as if this instrument hung there, owned or not (what you try on in the workshop: src/workshop/glider.js)
  function as(kind, side, fn) {
    const was = { kind: X.kind, side: X.side };
    Object.assign(X, { kind, side });
    try {
      return fn();
    } finally {
      Object.assign(X, was);
    }
  }
  function sync() {
    for (const b of document.querySelectorAll('.varioPick [data-vario]')) {
      const [what, value] = b.dataset.vario.split(' ');
      b.setAttribute('aria-checked', String(X[what] === value));
      b.disabled = what === 'side' ? X.kind === OFF : allowed(value) !== value;
    }
  }
  boxes.forEach(box => {
    for (const [what, label, options] of [
      [
        'kind',
        'Vario',
        [
          ['classic', 'CLASSIC'],
          ['thermal', 'THERMAL NAV'],
          [OFF, 'OFF']
        ]
      ],
      [
        'side',
        'Where it hangs',
        [
          ['left', 'LEFT'],
          ['right', 'RIGHT'],
          ['tube', 'DOWN TUBE']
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
