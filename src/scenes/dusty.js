/* Dusty in person: the instructor of career mode (his words: ui/talk-words.js, his face on the cards: ui/talk.js) as a floating bean, for scenes. A cartoon on
   purpose, with few shapes: a bean in his green shirt, long hair, the red headband, amber glasses, a beard and a wide smile. He has no arms and no legs.
   The other pilots at the set-up area are the same bean with other looks (ui/setup-pilots.js).

     SW.dusty.make(look) a new Dusty: { mesh, pose }. mesh goes into the scene; its place is the ground under him. look (none: Dusty himself):
                           colors   any of COLORS, to change
                           hair     'long', 'short' or 'none'
                           hat      'band', 'cap', 'helmet', 'beanie' or 'none' (its color: colors.band)
                           beard, glasses   true or false
     pose(how)           how he floats at one moment. how:
                           t       s, for the slow floating up and down
                           saw     s since he saw you; below 0: not yet. Then he crouches, jumps, turns to you in the air and lands
                           from    rad, the way he looked before (0: along +z, to the left from there)
                           to      rad, the way he turns to
                           talks   true while his words come: his mouth moves
     SW.dusty.HELLO      s from seeing you until he has landed and settled

   How it is built: every part of him is a patch of the bean's own surface (patch), a little farther out, so hair, beard and band always fit him. To change
   his shape: BEAN. His colours: COLORS. The jump: JUMP.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: util/util.js, THREE (three.js r128, loaded from index.html). Used by: scenes/great-day.js, ui/setup-pilots.js. */
(function () {
  'use strict';
  const { clamp, lerp, smooth } = SW.util,
    PI = Math.PI,
    BEAN = { high: 1.3, wide: 0.33, bend: 0.1, pear: 0.02 }, // m; bend: how far the middle leans back; pear: how much wider the lower half is
    HOVER = 0.27, // m, the air under him
    COLORS = {
      ink: 0x2b2118,
      skin: 0xd79f76,
      shirt: 0x7d8a4a,
      hair: 0x86694a,
      brow: 0x5e4730,
      beard: 0xb5946c,
      band: 0xc0502c,
      mouth: 0x4a1c14,
      eye: 0xf6efe0,
      glass: 0xe8952a
    },
    JUMP = { crouch: 0.28, air: 0.62, high: 0.62, settle: 0.6 }; // s, s, m, s

  /* ---------- The bean ---------- */
  const { high } = BEAN,
    along = y => (2 * y) / high - 1, // -1 at the bottom .. 1 on top
    radius = y => BEAN.wide * Math.sqrt(Math.max(0, 1 - Math.abs(along(y)) ** 2.3)) * (1 - BEAN.pear * along(y)),
    middle = y => BEAN.bend * (along(y) ** 2 - 0.5); // m, how far forward its middle is at that height

  /* A piece of its surface: from angle a to b round it (0 is the front), between the heights low(angle) and top(angle), `out` m farther out. At its edges it
     comes down to the bean, so it looks thick. */
  const ACROSS = 32,
    UP = 14;
  function patch(a, b, low, top, out) {
    const at = [],
      faces = [],
      round = b - a > 6.2;
    for (let j = 0; j <= UP; j++)
      for (let i = 0; i <= ACROSS; i++) {
        const u = i / ACROSS,
          angle = lerp(a, b, u),
          lo = low(angle),
          hi = top(angle),
          capped = round && hi > 0.98 * high,
          // (rows close together near the poles, where the bean curves most)
          v = capped ? Math.sin(((j / UP) * PI) / 2) : round && lo < 0.01 ? 1 - Math.cos(((j / UP) * PI) / 2) : j / UP,
          y = clamp(lerp(lo, hi, v), 0, high),
          edge = (round ? 1 : Math.min(1, 5 * Math.min(u, 1 - u) + 0.1)) * Math.min(1, 5 * Math.min(v, 1 - v) + (capped ? 1 : 0.1)),
          y0 = Math.max(0, y - 0.004),
          y1 = Math.min(high, y + 0.004),
          slope = (radius(y1) - radius(y0)) / (y1 - y0),
          long = Math.hypot(1, slope),
          r = Math.max(0, radius(y) + (out * edge) / long);
        at.push(r * Math.sin(angle), y - (slope / long) * out * edge, middle(y) + r * Math.cos(angle));
        if (i < ACROSS && j < UP) {
          const n = j * (ACROSS + 1) + i,
            over = n + ACROSS + 1;
          faces.push(n, n + 1, over, n + 1, over + 1, over);
        }
      }
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    shape.setIndex(faces);
    shape.computeVertexNormals();
    return shape;
  }
  // A place on his front, x m to the side and `out` m off the bean
  function front(x, y, out) {
    const r = radius(y) + out;
    return new THREE.Vector3(x, y, middle(y) + Math.sqrt(Math.max(0, r * r - x * x)));
  }

  const DUSTY = { colors: {}, hair: 'long', hat: 'band', beard: true, glasses: true };
  function make(look) {
    const { colors, hair, hat, beard, glasses } = { ...DUSTY, ...look },
      mesh = new THREE.Group(), // on the ground
      him = new THREE.Group(), // floats over it
      cloth = {};
    for (const [name, hex] of Object.entries({ ...COLORS, ...colors }))
      cloth[name] = new THREE.MeshLambertMaterial({ color: new THREE.Color(hex).convertSRGBToLinear(), side: THREE.DoubleSide });
    Object.assign(cloth.glass, { transparent: true, opacity: 0.62 });
    const add = (shape, color, to = him) => {
        const part = new THREE.Mesh(shape, cloth[color]);
        to.add(part);
        return part;
      },
      at = share => () => share * high;

    add(patch(-PI, PI, at(0), at(0.47), 0), 'shirt');
    add(patch(-PI, PI, at(0.47), at(1), 0), 'skin');
    if (hair === 'long') add(patch(1.35, 2 * PI - 1.35, at(0.6), at(0.9), 0.02), 'hair');
    if (hair !== 'none')
      add(
        patch(-PI, PI, a => (0.885 - 0.03 * Math.cos(a)) * high, at(1), 0.018),
        'hair'
      );
    if (hat === 'band') add(patch(-PI, PI, at(0.875), at(0.925), 0.03), 'band');
    if (hat === 'cap' || hat === 'beanie') add(patch(-PI, PI, at(hat === 'cap' ? 0.885 : 0.865), at(1), 0.035), 'band');
    if (hat === 'cap') add(patch(-0.55, 0.55, at(0.88), at(0.9), 0.14), 'band'); // the peak
    if (hat === 'helmet') {
      add(patch(-PI, PI, at(0.87), at(1), 0.06), 'band');
      add(patch(1.2, 2 * PI - 1.2, at(0.68), at(0.89), 0.055), 'band');
    }
    const jaw = 1.05; // rad, how far round the beard goes
    if (beard)
      add(
        patch(
          -jaw,
          jaw,
          a => (0.4 + 0.24 * (Math.abs(a) / jaw) ** 1.6) * high,
          a => (0.655 + 0.07 * (a / jaw) ** 2) * high,
          0.025
        ),
        'beard'
      );

    // The smile: a flat shape, laid on the beard
    const smile = new THREE.Shape(),
      lips = 0.6 * high;
    smile.moveTo(-0.1, 0);
    smile.quadraticCurveTo(0, -0.028, 0.1, 0);
    smile.quadraticCurveTo(0.07, -0.1, 0, -0.1);
    smile.quadraticCurveTo(-0.07, -0.1, -0.1, 0);
    const mouth = add(new THREE.ShapeGeometry(smile, 12), 'mouth'),
      dots = mouth.geometry.attributes.position;
    for (let i = 0; i < dots.count; i++) {
      const p = front(dots.getX(i), lips + dots.getY(i), 0.036);
      dots.setXYZ(i, p.x, p.y - lips, p.z);
    }
    mouth.position.y = lips;

    // Eyes behind the glasses, and brows
    const LENS = 0.09, // m
      eyes = 0.755 * high;
    for (const side of [-1, 1]) {
      const eye = new THREE.Group();
      eye.position.copy(front(side * LENS * 1.12, eyes, 0.03));
      eye.rotation.y = side * 0.2;
      him.add(eye);
      add(new THREE.SphereGeometry(LENS * 0.8, 16, 10), 'eye', eye).scale.z = 0.25;
      const pupil = add(new THREE.SphereGeometry(LENS * 0.34, 12, 8), 'ink', eye);
      pupil.scale.z = 0.4;
      pupil.position.set(-side * LENS * 0.1, 0, LENS * 0.19);
      if (glasses) {
        add(new THREE.TorusGeometry(LENS, LENS * 0.13, 8, 24), 'ink', eye).position.z = LENS * 0.36;
        add(new THREE.CircleGeometry(LENS, 24), 'glass', eye).position.z = LENS * 0.36;
      }
      const brow = add(new THREE.CylinderGeometry(0.017, 0.017, LENS * 1.1, 6), 'brow');
      brow.rotation.z = PI / 2 - side * 0.18;
      brow.position.copy(front(side * LENS * 1.1, 0.845 * high, 0.05));
    }
    if (glasses) {
      const bridge = add(new THREE.CylinderGeometry(LENS * 0.1, LENS * 0.1, LENS * 0.6, 6), 'ink');
      bridge.rotation.z = PI / 2;
      bridge.position.copy(front(0, eyes, 0.075));
    }

    him.traverse(o => o.isMesh && (o.castShadow = true));
    // The soft dark spot on the ground that shows that he floats
    const spot = new THREE.Mesh(
      new THREE.CircleGeometry(0.4, 24),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false })
    );
    spot.rotation.x = -PI / 2;
    spot.position.y = 0.03;
    mesh.add(him, spot);

    function pose({ t, saw, from, to, talks }) {
      const { crouch, air } = JUMP,
        up = clamp((saw - crouch) / air, 0, 1), // through the air
        hop = 4 * up * (1 - up),
        flies = up > 0 && up < 1,
        landed = saw - crouch - air,
        // pressed together before the jump and as he lands, with a wobble; long and thin in the air
        press = landed > 0 ? Math.exp(-7 * landed) * Math.cos(15 * landed) : flies ? 0 : smooth(0, crouch, saw),
        tall = 1 + (flies ? 0.16 * Math.abs(1 - 2 * up) : 0) - 0.2 * press + (talks ? 0.012 * Math.sin(11 * t) : 0);
      him.position.y = HOVER + 0.035 * Math.sin(2.6 * t) + JUMP.high * hop - 0.07 * press;
      him.scale.set(1 / Math.sqrt(tall), tall, 1 / Math.sqrt(tall));
      him.rotation.y = from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * smooth(0, 0.9, up);
      mouth.scale.y = talks ? 0.45 + 0.55 * Math.abs(Math.sin(9 * t)) : 1;
      spot.material.opacity = 0.32 - 0.2 * hop;
    }
    return { mesh, pose };
  }

  SW.dusty = { make, HELLO: JUMP.crouch + JUMP.air + JUMP.settle };
})();
