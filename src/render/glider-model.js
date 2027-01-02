/* The 3D glider and pilot model (sail texture, frame, harness), colour schemes.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js, util/util.js, render/wing-shape.js, render/airframe.js, render/telltale.js, config/glider-setup.js, render/sails.js, render/parked-gliders.js, world/engine-world.js, render/gfx.js, render/pilot-pose.js, render/hands.js, render/own-body.js (once it runs),
     modes/rivals.js, modes/xc.js, THREE (three.js r128, loaded from index.html).
   Used by: 17 other files (most of the game).
*/
'use strict';
/* ---------- Glider ---------- */
// Sail colour schemes. Colours in order: leading edge, sail body, trailing edge, wingtips, harness pod, harness stripe, helmet.
const scheme = (name, le, body, te, tip, pod, stripe, helmet) => ({ name, le, body, te, tip, pod, stripe, helmet });
const SCHEMES = {
  glacier: scheme('Glacier', '#19a3d6', '#f3f6f9', '#1b2a45', '#19a3d6', '#1b2a45', '#19a3d6', '#f3f6f9'),
  ember: scheme('Ember', '#ff5b1f', '#fff0e2', '#3a1d34', '#ff2e63', '#2a1726', '#ff5b1f', '#ff2e63'),
  volt: scheme('Volt', '#d2f53c', '#262a33', '#0f1115', '#d2f53c', '#0f1115', '#d2f53c', '#262a33'),
  sunset: scheme('Sunset', '#ff8a1f', '#ffd166', '#7b2cbf', '#ef476f', '#3c1053', '#ff8a1f', '#ffd166'),
  carbon: scheme('Carbon', '#e8e8e8', '#2b2d31', '#121316', '#e2231a', '#121316', '#e2231a', '#121316'),
  gold: scheme('Gold', '#ffe08a', '#d4a017', '#5a3d00', '#fff4cc', '#3a2800', '#ffe08a', '#d4a017')
};
// Every sail colour is open (medals and sail unlocks belong to the Arcade).
/* The picture of a sail in the colours sc: across from tip to tip, down from the front edge to the back edge. The upper half of the picture is the top of
   the wing, the lower half the undersail (render/sails.js paintUnder).
     key    the glider it is for; a single sheet (the Falcon, the Alpha) has no undersail, so its picture is the top alone, twice as tall as its half
     wide   pixels across */
function drawSail(sc, key = 'sport', wide = 1024) {
  const W = SW.wing.of(key),
    two = !!W || SW.airframe.wraps(key),
    t = E.canvasTex(
      wide,
      (wide / 4) * (two ? 2 : 1),
      g => {
        g.scale(wide / 1024, wide / 1024);
        drawTop(g, sc);
        if (!two) return;
        g.translate(0, 256);
        if (!W) return paintWrap(g, 1024, 256, sc);
        SW.sails.paintUnder(g, 1024, 256, W, sc);
        if (sc.mylar) SW.sails.mylar(g, W, sc.mylar);
      },
      true
    );
  if (!two) topOnly(t);
  return t;
}
// What shows from below of the cloth round the front tube (a `wrap` glider): its maker's painting, else the front edge's color
function paintWrap(g, w, h, sc) {
  if (sc.under && sc.under.paint) return sc.under.paint(g, w, h);
  g.fillStyle = sc.le;
  g.fillRect(0, 0, w, h);
}
// A picture without an undersail fills the upper half of the places that a sail's points have in it
function topOnly(t) {
  t.repeat.set(1, 2);
  t.offset.set(0, -1);
  return t;
}
function drawTop(g, sc) {
  const w = 1024,
    h = 256;
  if (sc.paint) sc.paint(g, w, h);
  else {
    g.fillStyle = sc.body;
    g.fillRect(0, 0, w, h);
    g.fillStyle = sc.te;
    g.fillRect(0, 150, w, h - 150);
    g.fillStyle = sc.le;
    g.fillRect(0, 0, w, 58);
    g.fillStyle = sc.tip;
    g.fillRect(0, 0, 80, h);
    g.fillRect(w - 80, 0, 80, h);
  }
  if (sc.battens) return; // (a painting with its own)
  g.strokeStyle = 'rgba(255,255,255,.16)';
  g.lineWidth = 3;
  for (let x = 120; x < w - 110; x += 44) {
    g.beginPath();
    g.moveTo(x, 58);
    g.lineTo(x, h);
    g.stroke();
  }
}
// m: tubes and arms are built in rings no farther apart than this, so that one that passes your face is drawn right (own-body.js, closeUp)
const PIECE = 0.25;
function rod(a, b, r, mat) {
  const d = new V3().subVectors(b, a),
    m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 6, Math.ceil(d.length() / PIECE)), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.normalize());
  return m;
}
let SPAN = 5.3; // half span (m); the glider table below resizes it
const glider = new THREE.Group(),
  body = new THREE.Group(),
  rig = new THREE.Group(); // rig = sail + frame, scaled per glider
rig.name = 'rig'; // (found by name in the rival copies: SW.rivals.styleModels below)
glider.add(rig);
/* Sailcloth lets light through: seen from below, a sail also shows part of the sun and sky light that falls on its top, in its own colors. Without it
   the underside is lit by the ground alone and its colors are nearly black. THROUGH: how much of the top's light comes through (0 none, 1 all of it).
   For every sail of the three.js materials (yours and the rivals'); Ultra's sail has its own light through (render/ultra/craft-sail.js). */
const THROUGH = 0.6;
function sailCloth(look) {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, ...look });
  m.onBeforeCompile = sh => {
    // The underside: the back face of a single sheet, or an undersail (the lower half of the sail's picture)
    sh.vertexShader =
      'varying float vUnder;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n  vUnder = step(uv.y, 0.4999);');
    sh.fragmentShader =
      'varying float vUnder;\n' +
      sh.fragmentShader.replace(
        '#include <aomap_fragment>',
        `#include <aomap_fragment>
  vec3 onTop = gl_FrontFacing ? (vLightBack + vIndirectBack) * vUnder : vLightFront + vIndirectFront;
  reflectedLight.indirectDiffuse += onTop * BRDF_Diffuse_Lambert(diffuseColor.rgb) * ${THROUGH.toFixed(2)};`
      );
  };
  return m;
}
const sailMat = sailCloth();
const podMat = new THREE.MeshLambertMaterial(),
  stripeMat = new THREE.MeshLambertMaterial(),
  helmetMat = new THREE.MeshLambertMaterial();
let schemeKey = SCHEMES[store.get('scheme')] ? store.get('scheme') : 'glacier';
// The colors under everything that is picked in the workshop: a set of SCHEMES (saved as `scheme`: the ones picked in the menu of earlier builds stay),
// with your harness and helmet over it
let wornColors = null;
const baseColors = () => (wornColors = wornColors || { ...SCHEMES[schemeKey], ...SW.gliderSetup.gear() });
/* What your glider and harness wear: those colors, with the sail that comes with the glider (render/sails.js) and what you picked in
   the workshop (config/glider-setup.js) over them. It is a new object
   whenever something about it changes (render/ultra/craft.js draws its own picture then). */
let ownScheme = null,
  ownDesign = null,
  ownSetup = ''; // the setup that its picture was drawn for (config/glider-setup.js)
// Put the right sail on: after another glider (applyGlider) or other colors
function wearSail() {
  const design = SW.sails.of(GL.key),
    picked = baseColors();
  const setup = JSON.stringify(SW.gliderSetup.now) + (SW.gfx && SW.gfx.level ? SW.gfx.level() : ''); // (film shows more on better graphics)
  if (ownScheme && ownDesign === design && ownScheme.picked === picked && ownSetup === setup) return;
  ownSetup = setup;
  ownDesign = design;
  ownScheme = { ...SW.gliderSetup.colors(SW.gliderSetup.now, { ...picked, ...design }), picked };
  if (sailMat.map) sailMat.map.dispose();
  sailMat.map = drawSail(ownScheme, GL.key);
  SW.sails.film(sailMat, ownScheme.film);
  sailMat.needsUpdate = true;
}
function applyScheme(key) {
  schemeKey = key;
  store.set('scheme', key);
  wearGear();
}
// Your harness and helmet, after other colors for them
function wearGear() {
  wornColors = null;
  const sc = baseColors();
  wearSail();
  podMat.color.copy(lin(sc.pod));
  stripeMat.color.copy(lin(sc.stripe));
  helmetMat.color.copy(lin(sc.helmet));
  dressHarness();
}
// Which stripes are on your pod: the race pod's, or the Libero's
function dressHarness() {
  if (!LEGS.bands) return; // (the figure is not built yet)
  const libero = baseColors().harness === 'libero',
    tenax = baseColors().harness === 'tenax';
  for (const m of LEGS.cones) m.visible = tenax;
  const apron = !!(SW.apron && SW.apron.on); // (no pod at all: lesson-gear.js)
  LEGS.stripes[0].visible = !libero && !tenax && !apron;
  LEGS.stripes[1].visible = !libero && !tenax; // (on the tail, which goes with the pod)
  LEGS.decks[0].visible = tenax && !apron;
  LEGS.decks[1].visible = tenax;
  LEGS.bands[0].visible = libero && !apron;
  LEGS.bands[1].visible = libero;
}
let sailGeo = null,
  sailBase = null,
  sailMesh = null,
  sailLocked = false; // sailLocked: a crash owns the sail shape (src/render/crash-fx.js)
const arms = []; // your arms: { arm (the upper arm), fore, hand, sd (-1 left, 1 right), glove (its fingers: hands.js, given by own-body.js) }
/* Of an arm, in the glider's frame (poseArm): where its joints are (hand: the place on the bar that it holds), which way the elbow points, and which way the
   hand lies (x, y, z: handWay, turned by what it does; hands.js lay sets these, roll and wrist). */
const armPlaces = () => ({
  shoulder: new V3(),
  elbow: new V3(),
  hand: new V3(),
  way: new V3(),
  wrist: new V3(),
  x: new V3(),
  y: new V3(),
  z: new V3(),
  roll: 0
});
let strap = null;
/* The pilot: a figure of 1.80 m. How it stands, runs, hangs and lies is worked out in render/pilot-pose.js; this file builds it and puts it there.
   body is the frame the crash and the highlights move; FIGURE sits in it, always at the same place (figurePlace), and turns with it. FIGURE's own
   frame: the middle between the shoulders; -z to the head, +z to the feet, +y the back, x to the right. The detailed pilot of Max has the same.
   There is one pilot: the helmet cam looks out of the eyes of the figure that the chase cam shows (ownEye). */
const FIGURE = new THREE.Group();
FIGURE.name = 'figure';
let PILOT_HELMET = null; // the helmet's mesh
const PILOT = SW.pilotPose.fresh(), // your own pose right now
  LEGS = { g: null, tail: null, pod: null, mat: null, shoe: null, hipZ: SW.pilotPose.BODY.torso, l: [] }; // the legs' group, the back half of the harness on its hinge, each leg's parts
/* The control frame's parts, for the crash breakage (src/render/crash-fx.js): tubes dl/dr/base, wires, corner points A/BL/BR.
   hold: where the hands are on the base tube (0 the middle .. 1 the corner), grip: how far that place is from the straight line between the corners
   (m, in the glider's frame), gripTurn: how the bar is turned there on the right (rad); all three from src/render/base-tube.js. */
const FRAME = { hold: 0.545, grip: new V3(), gripTurn: 0 };
/* Helmet cam (v false): you look out of the pilot's own head, so the helmet and the hang strap behind it are not drawn. The rest of the body is where the
   chase cam shows it. */
function setPilotSelfVisible(v) {
  body.visible = true;
  SW.apron.look(v); // the helmet, or the open one
  if (strap) strap.visible = v;
  showArms(true);
  SW.ownBody.set(!v);
}
// Your arms: shown, or not (a crash that throws you off the glider, src/render/crash-fx.js).
function showArms(v) {
  for (const a of arms) a.arm.visible = a.fore.visible = a.hand.visible = v;
}
const TOPLESS = { rx: true, t3: true }, // gliders without a kingpost (`topless` in config/gliders.js, which loads after this file)
  KING_TOP = new V3(0, 1.05, -0.4);
/* The tubes of the frame, as the setup of the glider has them (config/glider-setup.js). FINISH: their color. TUBE: how thick a tube is across and from
   front to back, x as built (rod, below), round or streamlined. WIRE: how plain the wires show. (Ultra and Max build their own tubes in the real size:
   render/ultra/craft.js, craft-frame.js.) */
const FINISH = { raw: lin(0x9aa1a8), black: lin(0x1b1e24) },
  TUBE = { round: [0.85, 0.85], aero: [0.72, 1.35] },
  WIRE = { thin: 0.42, stock: 0.6, heavy: 0.85 },
  tubeShapes = {};
// A rod's shape, round or streamlined. what: its name; plain: the shape as built
function tubeShape(what, kind) {
  const id = what + kind,
    [across, deep] = TUBE[kind];
  return (tubeShapes[id] = tubeShapes[id] || tubeShapes[what].clone().scale(across, 1, deep));
}
// Puts the tubes, the kingpost and what flies from it on a glider: yours or a copy, by its rig
function dressFrame(itsRig, setup) {
  const own = itsRig === rig,
    ultra = SW.ultra && SW.ultra.on; // (Ultra has its shapes on them; it calls this again when it is switched off)
  itsRig.traverse(o => {
    if (o.name === 'upright' || o.name === 'post') {
      const post = o.name === 'post';
      if (!ultra) o.geometry = tubeShape(o.name, post ? setup.king : setup.down);
      paint(o, post ? setup.kingFinish : setup.downFinish);
    } else if (o.name === 'bar') paint(o, setup.barFinish);
    else if (o.name === 'telltale') SW.telltale.fit(o, setup.telltale);
  });
  if (own) FRAME.wires.material.opacity = WIRE[setup.wires];
}
/* Colors the part's own material. On Ultra it may wear another one just now: a tube's shares its color with its own (render/ultra/surface.js), but the bar's
   belongs to every bar like it (craft.js fitBar) and must not be touched. */
const ownMaterials = new WeakMap(); // part -> its material on the plain levels
// A glider was just built or copied, and wears nothing of Ultra's yet
const keepMaterials = itsRig => itsRig.traverse(o => o.isMesh && ownMaterials.set(o, o.material));
function paint(o, finish) {
  const own = ownMaterials.get(o);
  if (own) own.color.copy(FINISH[finish]); // (none: half of a snapped tube, render/crash-fx.js)
}
/* The sail of glider `key` as Phone, Low and High draw it: few points, one shape for all who fly that glider. userData.loose: its places with the VG loose
   and nothing trembling. */
const plainSails = {};
function plainSail(key) {
  if (plainSails[key]) return plainSails[key];
  const W = SW.wing.of(key),
    g = W ? SW.wing.build(W, { step: 2, top: 6, low: 4 }) : SW.airframe.sheet({ step: 2, top: 6, low: 0, wrap: SW.airframe.wraps(key) });
  for (const name of ['aWing', 'aRib']) g.deleteAttribute(name); // (only Max reads these)
  Object.assign(g.userData, {
    loose: Float32Array.from(g.attributes.position.array),
    normals: Float32Array.from(g.attributes.normal.array),
    vg: 0
  });
  return (plainSails[key] = g);
}
// The wires of glider `key`: wires, from the corners of the control frame to the nose, the front edges and the keel; topWires, from the kingpost
const wireSets = {};
function wiresOf(key) {
  if (wireSets[key]) return wireSets[key];
  const { BL, BR } = CORNERS,
    end = (sd, sign) => SW.wing.wireEnd(key, sd, sign, new V3()),
    lines = pairs => new THREE.BufferGeometry().setFromPoints(pairs.flat()),
    nose = new V3(0, -0.05, -2.4),
    rear = new V3(0, 0.08, 0.9);
  return (wireSets[key] = {
    wires: lines([
      [BL, nose],
      [BR, nose],
      [BL, end(-1, -1)],
      [BR, end(1, -1)],
      [BL, rear],
      [BR, rear]
    ]),
    topWires: lines([
      [KING_TOP, new V3(0, 0, -2.45)],
      [KING_TOP, new V3(0, 0.12, 0.92)],
      [KING_TOP, end(-1, 1)],
      [KING_TOP, end(1, 1)]
    ])
  });
}
function dressWires(itsRig, key) {
  for (const [name, g] of Object.entries(wiresOf(key))) itsRig.getObjectByName(name).geometry = g;
}
// The corners of the control frame: its top, left and right end of the base tube, in the rig
const CORNERS = { A: new V3(0, -0.02, -0.55), BL: new V3(-0.75, -1.8, -1.05), BR: new V3(0.75, -1.8, -1.05) };
(() => {
  // the sail: another shape for each glider (SW.setWing, below)
  sailGeo = plainSail('falcon');
  sailBase = sailGeo.userData.loose;
  const sail = new THREE.Mesh(sailGeo, sailMat);
  sail.name = 'sail'; // (found by name in the copies: styleCopy below)
  sail.castShadow = true;
  rig.add(sail);
  sailMesh = sail;
  const carbon = new THREE.MeshLambertMaterial({ color: lin(0x1b1e24) });
  const { A, BL, BR } = CORNERS;
  // the hang strap (hidden in the helmet cam): 1.25 m, built hanging from its top, in short pieces so that aimStrap can bend it when it is slack
  strap = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.25, 6, 10).translate(0, -0.625, 0), carbon);
  strap.name = 'strap'; // (found by name in the rival copies)
  // each its own material: raw or black is picked for each (dressFrame)
  const metal = () => Object.assign(carbon.clone(), { userData: { metal: true } }), // (metal: for render/ultra/craft.js)
    mats = (FRAME.mats = { upright: metal(), base: metal(), post: metal() });
  FRAME.dl = rod(A, BL, 0.045, mats.upright);
  FRAME.dr = rod(A, BR, 0.045, mats.upright);
  FRAME.dl.name = FRAME.dr.name = 'upright';
  FRAME.base = rod(BL, BR, 0.04, mats.base);
  FRAME.base.name = 'bar'; // (found by name in the rival copies: SW.rivals.styleModels below)
  Object.assign(FRAME, { A, BL, BR, mat: mats.upright });
  tubeShapes.upright = FRAME.dl.geometry;
  rig.add(FRAME.dl, FRAME.dr, FRAME.base, strap);
  // Bracing wires, and the kingpost with the wires on top: where they end is another place on each glider (wiresOf)
  const wireMat = new THREE.LineBasicMaterial({ color: 0x3a414c, transparent: true, opacity: 0.6 }),
    wireLines = name => {
      const l = new THREE.LineSegments(wiresOf('falcon')[name], wireMat);
      l.name = name; // (found by name in the copies)
      return l;
    };
  FRAME.wires = wireLines('wires');
  rig.add(FRAME.wires);
  const king = new THREE.Group();
  const post = rod(new V3(0, 0.12, KING_TOP.z), KING_TOP, 0.03, mats.post);
  post.name = 'post';
  tubeShapes.post = post.geometry;
  king.add(post, wireLines('topWires'), SW.telltale.make(KING_TOP));
  rig.add(king);
  rig.add(SW.airframe.make()); // the crossbar, front tubes, keel and battens of a single surface wing, seen from below
  FRAME.king = king;
  king.name = 'kingpost'; // (found by name in the copies)
  keepMaterials(rig);
  // Another glider is flown, or it was set up in another way (applyGlider in config/gliders.js): its sail, its frame, and its kingpost, if it has one
  SW.setWing = key => {
    sailGeo = plainSail(key);
    sailBase = sailGeo.userData.loose;
    if (!sailLocked) sailMesh.geometry = sailGeo;
    dressWires(rig, key);
    dressFrame(rig, SW.gliderSetup.now);
    king.visible = !TOPLESS[key];
  };
  /* The harness in two parts (legs for launch and landing): the torso, and the boot (tail) from the hips back, on a hinge at the hips. Prone they
     line up as one pod. Upright the boot hangs back and trails behind while the legs come out of the front (placeFigure). */
  const podGeo = new THREE.SphereGeometry(1, 18, 12),
    HIP_Z = LEGS.hipZ;
  // One piece of the pilot: its shape, colour, size and place, added to parent.
  const part = (parent, geo, mat, scale, at, shadow) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.scale.set(...scale);
    mesh.position.set(...at);
    mesh.castShadow = shadow;
    parent.add(mesh);
    return mesh;
  };
  part(FIGURE, podGeo, podMat, [0.215, 0.205, 0.4], [0, 0, 0.25], true);
  const stripe = part(FIGURE, new THREE.SphereGeometry(1, 18, 8), stripeMat, [0.222, 0.075, 0.31], [0, 0.06, 0.3], false);
  const tail = new THREE.Group();
  tail.name = 'tail';
  tail.position.set(0, 0, HIP_Z);
  FIGURE.add(tail);
  part(tail, podGeo, podMat, [0.185, 0.185, 0.58], [0, 0, 0.42], true);
  part(tail, stripe.geometry, stripeMat, [0.192, 0.068, 0.42], [0, 0.055, 0.36], false);
  LEGS.tail = tail;
  PILOT_HELMET = part(FIGURE, new THREE.SphereGeometry(0.155, 14, 10), helmetMat, [1, 1, 1], [0, 0.118, -0.235], false);
  PILOT_HELMET.name = 'helmet';
  // The Libero's one long stripe down each side, in place of the race pod's (dressHarness)
  const band = part(FIGURE, stripe.geometry, stripeMat, [0.2, 0.034, 0.36], [0, 0.09, 0.3], false), // (high on the flank)
    tailBand = part(tail, stripe.geometry, stripeMat, [0.172, 0.03, 0.54], [0, 0.082, 0.4], false),
    // the Tenax 4's colored top
    deck = part(FIGURE, stripe.geometry, stripeMat, [0.15, 0.06, 0.34], [0, 0.156, 0.3], false),
    tailDeck = part(tail, stripe.geometry, stripeMat, [0.125, 0.052, 0.54], [0, 0.141, 0.4], false);
  body.add(FIGURE);
  LEGS.pod = [FIGURE.children[0], stripe, tail]; // the pod harness (an apron takes its place at the training hills: lesson-gear.js)
  LEGS.stripes = [stripe, tail.children[1]];
  LEGS.bands = [band, tailBand];
  LEGS.decks = [deck, tailDeck];
  for (const m of LEGS.decks) m.name = 'topDeck';
  // The Tenax 4's long tail: a cone out of the end of the boot, with its tip in the stripe's color
  const cone = (mat, radius, length, z) => part(tail, new THREE.ConeGeometry(radius, length, 14).rotateX(Math.PI / 2), mat, [1, 1, 1], [0, 0, z], false); // prettier-ignore
  LEGS.cones = [cone(podMat, 0.1, 0.5, 1.03), cone(stripeMat, 0.037, 0.19, 1.19)];
  for (const m of LEGS.cones) m.name = 'longTail';
  for (const m of LEGS.stripes) m.name = 'raceStripe';
  for (const m of LEGS.bands) m.name = 'sideStripe';
  dressHarness();
  body.position.set(0, -1.55, 0);
  glider.add(body);
  const suit = new THREE.MeshLambertMaterial({ color: lin(0x23272e) });
  {
    // legs: thigh, shin and shoe each side, posed every frame by placeFigure (hidden inside a pod, so they cost nothing in flight)
    const g = new THREE.Group();
    g.name = 'legs';
    FIGURE.add(g);
    LEGS.g = g;
    const limb = new THREE.CylinderGeometry(0.075, 0.056, 1, 6),
      shoeGeo = new THREE.BoxGeometry(0.1, 0.27, 0.08), // (toes to -y, the sole to +z)
      shoeMat = (LEGS.shoe = new THREE.MeshLambertMaterial({ color: lin(0x15171b) })),
      trousers = (LEGS.mat = suit.clone()); // (an own material: jeans at the training hills)
    for (const sd of [-1, 1]) {
      const th = new THREE.Mesh(limb, trousers),
        sh = new THREE.Mesh(limb, trousers),
        so = new THREE.Mesh(shoeGeo, shoeMat);
      th.castShadow = sh.castShadow = true;
      g.add(th, sh, so);
      LEGS.l.push({ sd, th, sh, so });
    }
  }
  for (const sd of [-1, 1]) {
    // the upper arm, the forearm (each 1 m along y, thinner toward the hand) and the fist: posed by poseArm
    const limb = (from, to) => new THREE.Mesh(new THREE.CylinderGeometry(to, from, 1, 7, 0.4 / PIECE), suit),
      arm = limb(0.064, 0.05),
      fore = limb(0.051, 0.04);
    arm.castShadow = fore.castShadow = true;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), suit); // (the other pilots'; own-body.js gives you hands with fingers)
    glider.add(arm, fore, hand);
    arm.userData.at = armPlaces();
    arms.push({ arm, fore, hand, sd });
  }
})();
/* ---------- Putting the figure into its pose ----------
   A pose (render/pilot-pose.js) is a view from the side: metres ahead and up, level with the horizon, and the angles of the torso and the legs. The
   functions here turn it into places in the figure's and the glider's frames. They are used for you and for the other pilots alike. */
const _H = new V3(),
  _K = new V3(),
  _F = new V3(),
  _d = new V3(),
  UP = new V3(0, 1, 0),
  ACROSS = new V3(1, 0, 0),
  ALONG = new V3(0, 0, 1);
// Stretch and turn a limb (a 1 m cylinder along y) so it runs from a to b. thick: 1 as built.
function limbTo(m, a, b, thick = 1) {
  _d.subVectors(b, a);
  const L = _d.length();
  m.position.copy(a).addScaledVector(_d, 0.5);
  m.scale.set(thick, Math.max(0.001, L), thick);
  if (L > 1e-4) m.quaternion.setFromUnitVectors(UP, _d.multiplyScalar(1 / L));
}
// Adds a step of f metres ahead and y metres up to a place v in the figure's frame, whose torso leans forward by lean (rad).
function stepInFigure(v, lean, f, y) {
  v.y += y * Math.sin(lean) - f * Math.cos(lean);
  v.z -= f * Math.sin(lean) + y * Math.cos(lean);
  return v;
}
/* The head, in the figure's frame. bent: how far it is bent back from the line of the torso (rad): 0 a prone pilot looks straight down, PI / 2 straight
   ahead; less than 0 the chin comes to the chest. The neck takes half of that bend, so the head swings on it: up and back, or down and forward. */
const NECK = { from: [-0.012, -0.03], long: 0.238 }; // m: where it begins (y, z), and from there to the middle of the head
const headPlace = (bent, out) => out.set(0, NECK.from[0] + NECK.long * Math.sin(bent / 2), NECK.from[1] - NECK.long * Math.cos(bent / 2));
/* Your eyes, in the glider's frame: in the head of the pilot that the chase cam shows. gaze: the way they look, as a camera has it (-z ahead, +y up; in the
   glider's frame too). Turn it and the head goes along, HEAD_SHARE of the way (the eyes themselves do the rest), and the neck bends with it: looking down takes
   your eyes down and forward. Without it: straight ahead. */
const EYE = { up: 0.04, ahead: 0.09 }, // m from the middle of the head
  HEAD_SHARE = 0.7,
  BENT = [-1.1, 1.75], // rad: chin to the chest .. as far back as a neck goes
  _turned = new THREE.Quaternion(),
  AHEAD = new THREE.Quaternion();
function ownEye(out, gaze) {
  AHEAD.setFromAxisAngle(ACROSS, -PILOT.up * pitchOf(glider)); // (along the wing prone, at the horizon upright)
  if (gaze) AHEAD.slerp(gaze, HEAD_SHARE);
  _turned.copy(body.quaternion).conjugate().multiply(AHEAD); // the head's turn against the torso
  const nod = 2 * Math.atan2(_turned.x, _turned.w), // of that, the nod: 0 looks along the torso
    bent = Math.PI / 2 + (nod > Math.PI ? nod - 2 * Math.PI : nod < -Math.PI ? nod + 2 * Math.PI : nod);
  return headPlace(clamp(bent, ...BENT), out)
    .add(_d.set(0, EYE.up, -EYE.ahead).applyQuaternion(_turned))
    .add(figurePlace(_d))
    .applyQuaternion(body.quaternion)
    .add(body.position);
}
// Hip, knee and ankle of leg i of pose P (into _H, _K, _F, in the figure's frame). sd: its side.
function legJoints(P, i, sd) {
  const { thigh, shin } = SW.pilotPose.BODY,
    l = P.legs[i],
    low = l.phi - l.kap,
    apart = lerp(0.2, 1, P.legsOut); // (close together inside the harness)
  _H.set(sd * 0.085 * apart, 0, LEGS.hipZ);
  stepInFigure(_K.copy(_H), P.lean, thigh * Math.sin(l.phi), -thigh * Math.cos(l.phi)).x = sd * lerp(0.1, 0.075, P.cross) * apart;
  stepInFigure(_F.copy(_K), P.lean, shin * Math.sin(low), -shin * Math.cos(low)).x = sd * SW.pilotPose.ankleSide(P, 0.105 * apart);
  const { k } = P.feet[i];
  if (!k) return;
  _K.lerp(ON_BAR[i].knee, k);
  _F.lerp(ON_BAR[i].foot, k);
}
/* Your legs on the monkey bar, in the figure's frame: the foot of each where the pose has it on the glider (P.feet), and the knee where a thigh and a shin of
   their own length bend to it, ahead of the body and out to the side (MONKEY.knee). b: the body, as it is drawn. Way: which way the knee points. */
const ON_BAR = [0, 1].map(() => ({ foot: new V3(), knee: new V3(), way: new V3() })),
  _back = new THREE.Quaternion();
function legsOnBar(P, b) {
  if (!P.monkey) return;
  const { thigh, shin } = SW.pilotPose.BODY,
    whole = (thigh + shin) * 0.9995;
  _back.copy(b.quaternion).conjugate();
  P.feet.forEach((at, i) => {
    const sd = i ? -1 : 1,
      { foot, knee, way } = ON_BAR[i];
    _H.set(sd * 0.085, 0, LEGS.hipZ);
    foot.set(at.x, at.y, -at.f).sub(b.position).applyQuaternion(_back).sub(figurePlace(_d));
    _d.subVectors(foot, _H);
    const far = Math.min(_d.length(), whole);
    _d.normalize();
    foot.copy(_H).addScaledVector(_d, far);
    way.set(sd * SW.pilotPose.MONKEY.knee, -1, 0);
    way.addScaledVector(_d, -way.dot(_d)).normalize();
    const along = (far * far + thigh * thigh - shin * shin) / (2 * far);
    knee
      .copy(_H)
      .addScaledVector(_d, along)
      .addScaledVector(way, Math.sqrt(Math.max(0, thigh * thigh - along * along)));
  });
}
// Which leg of a pose a side has: the right leg leads.
const legOf = sd => (sd > 0 ? 0 : 1);
/* Pose a figure's own parts. o: { helmet, tail, legs (their group), l: [{ sd, th, sh, so }] }. */
function placeFigure(P, o) {
  headPlace(P.neck, o.helmet.position);
  o.tail.rotation.set(-P.boot, 0, 0);
  o.legs.visible = P.legsOut > 0.04;
  if (!o.legs.visible) return;
  for (const l of o.l) {
    const i = legOf(l.sd),
      thick = lerp(0.3, 1, P.legsOut), // (thin inside the harness, or they would show through it)
      turn = P.lean - P.legs[i].toe; // the shoe about x: its toes (-y) to where the foot points
    legJoints(P, i, l.sd);
    limbTo(l.th, _K, _H, thick);
    limbTo(l.sh, _F, _K, thick);
    l.so.rotation.set(turn, 0, 0);
    l.so.scale.setScalar(thick);
    // the shoe: 0.045 m under the ankle and a little ahead of it
    l.so.position.set(_F.x, _F.y - 0.06 * Math.cos(turn) - 0.045 * Math.sin(turn), _F.z - 0.06 * Math.sin(turn) + 0.045 * Math.cos(turn));
  }
}
// Where the figure sits in its body: the body's own middle, which it tumbles about in a crash, is just under the hips.
const figurePlace = out => out.set(0, 0, -0.6);
const _at = new V3(),
  _tilt = new THREE.Quaternion(),
  LEVEL = { x: 0, roll: 0, yaw: 0 };
/* Move a pilot's body b so that its figure is where pose P has it. pitch: the glider's, as drawn (rad, nose up > 0); higher: m that the glider is drawn lower
   than the pose was worked out for; aside: { x: m to the right, roll, yaw: rad }, how a prone pilot hangs to one side (pilot-pose.js hang), as much of it as
   is left on the way up. */
function placeBody(P, b, pitch, higher, aside = LEVEL) {
  const c = Math.cos(pitch),
    s = Math.sin(pitch),
    y = P.y + higher,
    k = 1 - P.up;
  // (all three axes: a crash swings the pilot about other axes too, src/render/crash-fx.js)
  b.quaternion.setFromAxisAngle(ACROSS, Math.PI / 2 - P.lean - pitch); // 0 in line with the glider
  b.quaternion
    .premultiply(_tilt.setFromAxisAngle(UP, aside.yaw * k + P.yaw))
    .premultiply(_tilt.setFromAxisAngle(ALONG, aside.roll * k + P.roll));
  b.position.set(aside.x * k + P.aside, y * c - P.f * s, -(P.f * c + y * s)).sub(figurePlace(_at).applyQuaternion(b.quaternion));
}
// The other way round: where a body has the shoulders, as a pose tells it (f, y, lean).
function shouldersOf(b, pitch) {
  figurePlace(_at).applyQuaternion(b.quaternion).add(b.position);
  const c = Math.cos(pitch),
    s = Math.sin(pitch);
  return { f: -_at.z * c - _at.y * s, y: _at.y * c - _at.z * s, lean: Math.PI / 2 - b.rotation.x - pitch };
}
/* What render/pilot-pose.js asks of a glider o (its Object3D, as it is drawn): how its nose points, and the ground ahead of it. near: false high
   up, where the ground doesn't matter. */
const _nose = new V3(),
  _top = new V3(),
  _side = new V3();
function pitchOf(o) {
  _nose.set(0, 0, -1).applyQuaternion(o.quaternion);
  _top.set(0, 1, 0).applyQuaternion(o.quaternion);
  _side.set(1, 0, 0).applyQuaternion(o.quaternion);
  return Math.atan2(_nose.y, (_top.y < 0 ? -1 : 1) * Math.hypot(_top.y, _side.y)); // (past straight up in a full flare it goes on counting)
}
function groundAhead(o, near) {
  if (!near) return () => -99;
  _nose.set(0, 0, -1).applyQuaternion(o.quaternion);
  _top.set(0, 1, 0).applyQuaternion(o.quaternion);
  // (the nose straight up: the belly of the wing points ahead)
  const x = _nose.x - _top.x * Math.sign(_nose.y) * (1 - Math.abs(_top.y)),
    z = _nose.z - _top.z * Math.sign(_nose.y) * (1 - Math.abs(_top.y)),
    L = Math.hypot(x, z) || 1,
    p = o.position;
  return f => drawnGround(p.x + (x / L) * f, p.z + (z / L) * f) - p.y;
}
/* The drawn ground: the physics ground (E.groundAt) or, on a launch ramp, the top of its drawn deck (world.standTop, a little higher than
   the ground the physics stands on), plus GROUND_SKIN for the terrain mesh, which sits a few cm over E.groundAt between its points. */
const GROUND_SKIN = 0.08; // m (measured in the landing fields by a ray onto the drawn ground)
function drawnGround(x, z) {
  const E0 = SW.engine,
    w = E0 && E0.world;
  if (!E0 || !E0.groundAt) return -1e9;
  const g = E0.groundAt(x, z) + GROUND_SKIN,
    d = w && w.standTop ? w.standTop(x, z) : -1e9;
  return d > g ? d : g;
}
const _hd = new V3(),
  _ad = new V3();
/* Where the hand on side sd (-1 left, 1 right) holds the control frame, in the glider's frame. pz: 1 prone, on the base tube; 0 upright, on the
   upright, grip of the way down it (from its top at (0,-0.02,-0.55) to the corner at (+-0.75,-1.8,-1.05)). The frame scales with the glider. */
const HAND_ARC = 0.07; // m: half way from the one to the other the hand is this far off the tubes, toward the pilot
function handAt(sd, pz, out, grip = PILOT.grip) {
  const dn = lerp(grip, 1, pz);
  return out
    .set(
      sd * 0.75 * lerp(dn, FRAME.hold, pz) * rig.scale.x,
      -0.02 - 1.78 * dn,
      (-0.55 - 0.5 * dn) * rig.scale.z + HAND_ARC * 4 * pz * (1 - pz)
    )
    .addScaledVector(FRAME.grip, pz);
}
/* How the hand on side sd lies on what it holds, as three unit vectors in the glider's frame. x: along it, from the right, with the little finger outward on the
   bar and down on the upright (on the left the other way round); y: up off it; z: back toward the pilot. up: 0 on the base tube, square to it where it is
   bent .. 1 on the upright. (hands.js lay then turns it by what the hand does.) */
function handWay(sd, up, x, y, z) {
  const g = FRAME.gripTurn;
  _ad
    .set(sd * 0.75 * rig.scale.x, -1.78, -0.5 * rig.scale.z)
    .normalize()
    .multiplyScalar(sd);
  x.set(Math.cos(g), 0, -Math.sin(g) * sd)
    .lerp(_ad, up * up * (3 - 2 * up))
    .normalize();
  z.set(0, 0, 1).addScaledVector(x, -x.z).normalize();
  y.crossVectors(z, x).normalize();
}
// Which hand of a pose a side has: the right one lets go of the bar first (the vario hangs on the left unless you move it).
const handOf = sd => (sd > 0 ? 0 : 1);
// Your hand on side sd: 0 on the upright .. 1 on the base tube (handAt).
const handsProne = sd => 1 - PILOT.hands[handOf(sd)];
// Where the shoulder joint on side sd of a body b is, in the glider's frame.
const shoulderJoint = (b, sd, out) =>
  figurePlace(out)
    .add(_ad.set(sd * SW.pilotPose.BODY.shoulder, 0.012, 0.002))
    .applyQuaternion(b.quaternion)
    .add(b.position);
/* Which way an elbow bends. With the shoulder and the hand where they are, an elbow can still swing round the line between them, and only a part of
   that circle is where a person's elbow goes.
   Prone, the hand on the base tube, in the glider's frame [to the side, up, back]:
     reaching   for the bar: the elbow hangs out and back
     under      the bar pulled in under the chest: it comes up beside the body
   Upright, the hand on the upright:
     beside     the hand at the chest or the shoulder: the elbow hangs down and back, as when you hold two poles in front of you. Leaning into the run it
                so comes to lie along the ribs. [to the side, down, back], level with the horizon
     above      the hand over the head, in the flare: the elbow can't go back there. It points to the side and a little ahead of the chest.
                [to the side, toward the hips, toward the back], seen from the torso */
const ELBOW = {
  reaching: new V3(1, -0.25, 0.75),
  under: new V3(1, 0.45, 0.35),
  beside: { side: 0.2, down: 0.5, back: 0.85 },
  above: new V3(0.9, 0.1, -0.35),
  most: 48 * DEG, // how far behind the back an upper arm goes, however it is held...
  ribs: 0.04 // m: ...and an elbow stays at least this much farther out than its shoulder, beside the ribs
};
const _ew = new V3(),
  _eu = new V3(),
  _eq = new THREE.Quaternion();
/* For side sd, in the glider's frame. up: 0 the hand on the base tube .. 1 on the upright; line: from the shoulder to the hand, of length 1; ahead: m, how far
   the hand is ahead of the shoulder; b: the body; lean: how far the torso leans ahead (rad). */
function elbowWay(sd, up, line, ahead, b, lean, out) {
  out.copy(ELBOW.reaching).lerp(ELBOW.under, U.smooth(0.3, -0.15, ahead));
  if (up > 0) {
    const over = -_eu.copy(line).applyQuaternion(_eq.copy(b.quaternion).conjugate()).z, // 1: the hand straight over the shoulder, along the torso
      { side, down, back } = ELBOW.beside,
      c = Math.cos(lean),
      s = Math.sin(lean);
    _ew.set(side, back * s + down * c, back * c - down * s).lerp(ELBOW.above, U.smooth(0.55, 0.95, over));
    _ew.set(_ew.x * sd, _ew.z, _ew.y).applyQuaternion(b.quaternion); // (the figure's frame: x to the right, y the back, z the hips)
    out.x *= sd;
    return out.lerp(_ew, up);
  }
  out.x *= sd;
  return out;
}
/* A limit of the shoulder: turns the elbow's way w (of length 1, square to line, the line from the shoulder to the hand) round that line until no more than
   `most` of it points along axis (of length 1). Changes axis. */
const _axis = new V3(),
  _free = new V3(),
  _round = new V3(),
  _lies = new THREE.Matrix4();
function limitElbow(w, line, axis, most) {
  if (w.dot(axis) <= most) return;
  // w goes round a circle: farthest along the axis at `axis`, a quarter turn on at _round
  axis.addScaledVector(line, -line.dot(axis));
  const far = axis.length();
  if (far < 1e-3) return;
  axis.multiplyScalar(1 / far);
  _round.crossVectors(line, axis);
  const c = clamp(most / far, -1, 1),
    s = Math.sqrt(1 - c * c) * (w.dot(_round) < 0 ? -1 : 1);
  w.copy(axis).multiplyScalar(c).addScaledVector(_round, s);
}
/* Where a limit ends, or the arm is all but straight, the way an elbow should go can turn right over in one frame. Yours swings round there instead, about
   `line` (of length 1, from the shoulder to the hand), at no more than ELBOW_TURN rad/s. at: the arm's joints. */
const ELBOW_TURN = 8;
function easeElbow(at, line) {
  const was = at.wayWas || (at.wayWas = new V3());
  if (OWN.dt >= 0 && PILOT.set && at.eased) {
    was.addScaledVector(line, -was.dot(line)).normalize();
    const by = Math.atan2(_round.crossVectors(was, at.way).dot(line), was.dot(at.way)),
      most = ELBOW_TURN * OWN.dt;
    if (Math.abs(by) > most) at.way.copy(was).applyAxisAngle(line, clamp(by, -most, most));
  }
  at.eased = PILOT.set;
  was.copy(at.way);
}
/* Draw one arm (a: { arm, fore, hand, sd, glove }) of pose P, from the shoulder of the figure in the body b, over the elbow, to the hand on the control
   frame (handAt). The bones keep their length and the elbow bends as it has to. Close to a straight arm the shoulder joint comes along (pilot-pose.js
   HANDS.give). Bodies are placed so that this is enough; only where one is not (a crash, a replay between two recorded moments) the arm is drawn longer.
   Your own hands (those with a glove) work the bar: hands.js. The joints are kept in arm.userData.at, for the finer arms of Ultra and Max (ultra/craft.js,
   craft-max.js). */
function poseArm(a, b, P) {
  const { upper, fore, palm } = SW.pilotPose.BODY,
    at = a.arm.userData.at,
    { shoulder, elbow, hand, way } = at,
    up = P.hands[handOf(a.sd)],
    lower = fore + palm,
    whole = (upper + lower) * 0.998;
  shoulderJoint(b, a.sd, shoulder);
  handAt(a.sd, 1 - up, hand, P.grip);
  const loose = P === PILOT ? CRASH.loose : 0; // 0..1: a crash has torn the hand off the bar
  if (loose) CRASH.looseHand(a.sd, b, shoulder, hand);
  _ad.subVectors(hand, shoulder);
  let far = _ad.length();
  if (P === PILOT && !loose && far > whole) CRASH.letGo(); // (in a crash: swung out of reach)
  _ad.multiplyScalar(1 / far);
  const give = SW.pilotPose.HANDS.give * clamp((far - 0.9 * whole) / (0.1 * whole + SW.pilotPose.HANDS.give), 0, 1); // (from nine tenths on, softly)
  shoulder.addScaledVector(_ad, give);
  far -= give;
  // the elbow: `along` of the way from the shoulder to the hand, and `aside` from the line between them
  const longer = Math.max(1, far / whole),
    u = upper * longer,
    along = (far * far + u * u - (lower * longer) ** 2) / (2 * far),
    aside = Math.sqrt(Math.max(0, u * u - along * along));
  elbowWay(a.sd, up, _ad, shoulder.z - hand.z, b, P.lean, way);
  way.addScaledVector(_ad, -way.dot(_ad)).normalize();
  if (loose) {
    way.set(a.sd, 0.3, 0.5).applyQuaternion(b.quaternion);
    way.addScaledVector(_ad, -way.dot(_ad)).normalize();
  } else if (up > 0) {
    // (of the upper arm, along / u points to the hand and aside / u the elbow's way)
    const side = Math.max(aside / u, 0.05);
    _free.copy(way);
    _axis.set(-a.sd, 0, 0).applyQuaternion(b.quaternion);
    limitElbow(way, _ad, _axis, (-ELBOW.ribs / u - (along / u) * _ad.dot(_axis)) / side);
    _axis.set(0, 1, 0).applyQuaternion(b.quaternion); // the back
    limitElbow(way, _ad, _axis, (Math.sin(ELBOW.most) - (along / u) * _ad.dot(_axis)) / side);
    // (the limits come in as the hand leaves the bar: at once, the elbow would flip over)
    way.lerpVectors(_free, way, U.smooth(0, 0.6, up)).normalize();
  }
  if (P === PILOT) easeElbow(at, _ad);
  elbow.copy(shoulder).addScaledVector(_ad, along).addScaledVector(way, aside);
  limbTo(a.arm, shoulder, elbow, 1);
  SW.hands.lay(a.sd, up, !!a.glove, at);
  if (loose) looseWrist(a.sd, b, at);
  limbTo(a.fore, elbow, a.glove ? at.wrist : hand, 1);
  a.hand.position.copy(hand);
  if (!a.glove) return;
  a.hand.quaternion.setFromRotationMatrix(_lies.makeBasis(at.x, at.y, at.z));
  a.hand.scale.x = a.sd; // (the left one is the right one in a mirror)
  if (a.hand.geometry === a.glove.geometry) a.glove.shape(SW.hands.grip(a.sd), at.roll, up); // (Ultra and Max draw their own)
}
// A hand that holds nothing (a crash): in line with the forearm, its back the way the pilot's back is.
function looseWrist(sd, b, at) {
  const { x, y, z, hand, elbow, wrist } = at,
    w = SW.hands.now().wrist;
  z.subVectors(elbow, hand).normalize();
  x.set(1, 0, 0).applyQuaternion(b.quaternion);
  x.addScaledVector(z, -x.dot(z)).normalize();
  y.crossVectors(z, x);
  at.roll = 0;
  wrist
    .copy(hand)
    .addScaledVector(x, w.x * sd)
    .addScaledVector(y, w.y)
    .addScaledVector(z, w.z);
}
/* Touchdown, drawn: the flight ends with the hang point about 1.95 m over the ground (src/sim/collision.js), and landing then stands
   the pilot up with it 2.7 m over the ground (src/sim/scoring.js land), a jump of about 0.75 m in one frame. The glider is drawn where it
   was, runs on for a step or two and rises to its new height over TOUCHDOWN_S, as the pilot stands up out of the crouch (render/pilot-pose.js folds the legs to fit meanwhile).
   Drawing only: S.pos is not touched, so the physics, scoring and helmet cam are as they were. Called each frame after the flare pose. */
const TOUCHDOWN_S = 0.6, // s: how long the stand-up takes
  STOP_S = 0.22, // s: how soon the speed that the flight ends with at once is gone (a stop over speed x STOP_S metres)
  TD = { prev: '', y: 0, dy: 0, k: 1, v: 0, slide: 0, t: 0, q: new THREE.Quaternion(), turn: new THREE.Quaternion() };
const _turn = new THREE.Quaternion();
function touchdownEase(dt) {
  const A = S.landAnim,
    p = glider.position;
  if (state === 'landed' && TD.prev === 'flying') {
    TD.dy = clamp(TD.y - S.pos.y, -1, 0);
    TD.k = 0;
    TD.slide = A ? Math.max(0, TD.v - (A.v || 0)) : 0;
    TD.t = 0;
    TD.turn.copy(glider.quaternion).conjugate().premultiply(TD.q); // (the attitude jumps too: from how it flew to level, nose up a little)
  }
  TD.prev = state;
  TD.y = S.pos.y;
  TD.q.copy(glider.quaternion);
  if (state !== 'landed') TD.k = 1;
  if (state === 'landed' && TD.slide && A) {
    TD.t += dt;
    const on = TD.slide * STOP_S * (1 - Math.exp(-TD.t / STOP_S)),
      was = E.groundAt(p.x, p.z);
    p.x += A.dx * on;
    p.z += A.dz * on;
    p.y += E.groundAt(p.x, p.z) - was;
  }
  if (TD.k >= 1) return;
  TD.k = Math.min(1, TD.k + dt / TOUCHDOWN_S);
  const left = 1 - U.smooth(0, 1, TD.k);
  p.y += TD.dy * left;
  glider.quaternion.premultiply(_turn.identity().slerp(TD.turn, left));
}
/* The hang strap st of a glider whose frame is rg, from the hang point on the keel to the back of the harness of the pilot in body b: at the hips
   prone, sliding up toward the shoulders upright. A strap that is longer than it needs to be hangs in a bow behind the pilot (yours only: the
   other pilots' straps share one shape, so theirs are always straight). Built 1.25 m long hanging from its top. */
const _hold = new V3(),
  _down = new V3(0, -1, 0);
function aimStrap(st, rg, b, P, bows) {
  const T = SW.pilotPose.STRAP,
    sz = rg.scale.z;
  st.position.set(0, T.y, (T.behind - 0.55 * sz) / sz);
  figurePlace(_hold)
    .add(_ad.set(0, T.back, T.down))
    .applyQuaternion(b.quaternion)
    .add(b.position);
  const far = Math.hypot(_hold.x, _hold.y - T.y, _hold.z - (T.behind - 0.55 * sz));
  _hold.divide(rg.scale).sub(st.position);
  const L = _hold.length();
  if (L < 1e-3) return;
  st.quaternion.setFromUnitVectors(_down, _hold.multiplyScalar(1 / L));
  st.scale.set(1, L / 1.25, 1);
  if (bows) bendStrap(st.geometry, Math.sqrt(0.375 * far * Math.max(0, T.long - far)) * P.up);
}
// How far the middle of the strap hangs out to the back (m). (A flat curve that is s longer than the straight line d is sqrt(3/8 d s) deep.)
function bendStrap(geo, bow) {
  const data = geo.userData;
  if (data.bow === bow) return;
  data.bow = bow;
  data.straight = data.straight || Float32Array.from(geo.attributes.position.array);
  const A = geo.attributes.position;
  for (let i = 0; i < A.count; i++) {
    const t = -data.straight[i * 3 + 1] / 1.25;
    A.setZ(i, data.straight[i * 3 + 2] + bow * 4 * t * (1 - t));
  }
  A.needsUpdate = true;
}
/* ---------- Your own pilot ---------- */
const UPRIGHT_S = 2.3, // s: how long it takes to come upright on final...
  BAR_S = 0.7, // ...from there onto the monkey bar, or off it...
  PRONE_S = 1.8; // ...and to go prone after take-off
const OWN = {
  push: 0, // how far the launch run has begun (0..1)
  last: new V3(), // where the glider was a frame ago
  drawn: new V3(), // ...and where it was drawn, moved as below
  dt: 0, // s: how long that was
  ahead: 0, // m: after a landing, how far ahead the glider is drawn, so that the wing turns about a pilot who stands still
  pull: 0, // the bar and the weight shift as the body follows them (-1..1)
  shift: 0,
  how: {}, // how the body hangs just now, as SW.pilotPose.hang takes it
  hangs: new THREE.Quaternion(0, 0, 0, 2) // how the wing pointed a moment ago: the body hangs from there still (w = 2: not set yet)
};
/* Hanging prone from the bar and the strap: SW.pilotPose.hang for your own pilot. The body is heavy: it follows the bar over about FOLLOW.pull, and a wing that
   pitches or banks quickly turns over it first and takes it along over FOLLOW.wing (its heading at once: slerpKeepYaw, camera.js). So a pitch twitch does
   not throw the head about. 1/s: larger is quicker; most: rad, and it never lags farther behind (in a loop the load holds it to the wing). */
const _way = new V3(),
  _went = new V3();
const FOLLOW = { pull: 2.6, shift: 6, wing: 3, most: 0.14 },
  _lag = new THREE.Quaternion(),
  _bar = new V3();
function hangOwnPilot(dt) {
  const k = rate => (dt > 0 ? 1 - Math.exp(-dt * rate) : 0);
  OWN.pull += ((input.pitch || 0) - OWN.pull) * k(FOLLOW.pull);
  OWN.shift += ((input.roll || 0) - OWN.shift) * k(FOLLOW.shift);
  SW.hands.step(dt); // (the hands lead, the body follows)
  if (OWN.hangs.w === 2 || state !== 'flying' || visFastK > 0.005) OWN.hangs.copy(glider.quaternion);
  else slerpKeepYaw(OWN.hangs, glider.quaternion, k(FOLLOW.wing));
  _lag.copy(OWN.hangs).conjugate().multiply(glider.quaternion);
  const lag = part => FOLLOW.most * Math.tanh((2 * part * Math.sign(_lag.w || 1)) / FOLLOW.most);
  handAt(1, 1, _bar);
  Object.assign(OWN.how, {
    pull: OWN.pull,
    shift: OWN.shift,
    swing: lag(_lag.x),
    sway: -lag(_lag.z),
    bar: { f: -_bar.z, y: _bar.y, x: _bar.x },
    sz: rig.scale.z,
    sink: (0.05 * SW.gf.load - 0.04 * SW.gf.float) * (1 - stallHush()) // (g-force: deeper in the harness under load, lighter over the top)
  });
  return SW.pilotPose.hang(OWN.how);
}
// The same for the other pilots: hanging still, at trim. how: what they do instead (pull, shift, swing, sway: SW.pilotPose.hang; load: g)
const AT_TRIM = { pull: 0, shift: 0, swing: 0, sway: 0, load: 1 };
function hangStill({ pull, shift, swing, sway, load } = AT_TRIM) {
  handAt(1, 1, _bar);
  return SW.pilotPose.hang({
    pull,
    shift,
    swing,
    sway,
    sink: 0.02 * (load - 1),
    bar: { f: -_bar.z, y: _bar.y, x: _bar.x },
    sz: rig.scale.z
  });
}
/* S.pose: 1 prone .. 0 upright, how far the change has got. It runs evenly; what moves when is in render/pilot-pose.js PARTS. Coming upright
   hurries when there is no time left: in the flare and on the ground. */
function changePose(prone, dt) {
  const bar = SW.monkey.on(); // up on the bar: as coming upright, and then the feet go onto it
  S.barK = clamp((S.barK || 0) + ((bar && S.pose < 0.4 ? 1 : -1) * dt) / BAR_S, 0, 1);
  prone = prone && !bar && !(SW.apron.on && noProne());
  const hurry = bar ? 1.8 : !prone && (landed || S.fl > 0.1 || (state === 'flying' && S.agl < 1.5)) ? 2.5 : 1,
    by = (dt * hurry) / (prone ? PRONE_S : UPRIGHT_S);
  S.pose = prone ? Math.min(1, S.pose + by) : Math.max(0, S.pose - by);
}
// A flight that starts in the air: the pilot is in the pose of that start from the first picture on, prone or (S.upright) hanging upright.
function poseAtOnce() {
  S.pose = S.upright ? 0 : 1;
  S.barK = 0;
  OWN.pull = OWN.shift = 0;
  OWN.hangs.w = 2;
  PILOT.set = false;
}
/* Each frame, once the glider is where it is drawn (main-loop.js): moves your pilot on by dt seconds and hangs the body on the glider. The glider
   is then drawn a little lower or higher than it is (PILOT.lower): with the nose high on the ground your hands have to reach it, and on the launch run it
   lifts off your shoulders before your feet leave the ground. thrown: 0..1, a whack throws you forward.
   In the highlight reel (replay) the body is where it was recorded, and only the legs and hands are worked out. */
function poseOwnPilot(dt, thrown, replay) {
  const p = glider.position;
  if (state === 'paused') {
    p.y -= PILOT.lower;
    return; // (as it was)
  }
  const sway = SW.launchStance.moved, // (the wing swaying over a pilot who stands still)
    went = Math.hypot(p.x - sway.x - OWN.last.x, p.z - sway.z - OWN.last.z);
  OWN.dt = dt;
  if (went > 6) PILOT.set = false; // (put somewhere else: no swing left over from there)
  OWN.last.copy(p).sub(sway);
  const landing = replay ? S.landAnim && !hlFlying() && !CRASH.swinging : state === 'landed';
  OWN.push = state === 'launch' ? Math.min(1, OWN.push + dt / 0.15) : Math.max(0, OWN.push - dt / 0.3);
  const speed = dt > 0 && went < 6 ? Math.min(14, went / dt) : 0, // m/s, as drawn
    launching = state === 'ready' || state === 'launch' || (state === 'flying' && S.ldT0 && S.airT < 8),
    pitch = pitchOf(glider),
    near = p.y - E.groundAt(p.x, p.z) < 8,
    prone = hangOwnPilot(dt),
    at = replay ? shouldersOf(body, pitch) : null,
    was = PILOT.f;
  if (state === 'flying') TD.v = Math.min(speed, S.v);
  _way.set(0, 0, -1).applyQuaternion(S.q).setY(0).normalize();
  if (state !== 'landed') OWN.ahead = 0;
  p.addScaledVector(_way, OWN.ahead);
  const moved = went < 6 ? _went.subVectors(p, OWN.drawn).dot(_way) : 0;
  SW.pilotPose.step(
    PILOT,
    {
      up: 1 - clamp(S.pose || 0, 0, 1),
      pitch,
      sx: rig.scale.x,
      sz: rig.scale.z,
      ground: groundAhead(glider, near),
      speed,
      moved,
      air: speed + Math.max(0, LW.head),
      push: U.smooth(0, 1, OWN.push),
      final: launching ? 0 : 1,
      rests: launching || state === 'landed',
      flying: replay ? hlFlying() : state === 'flying',
      down: !!landing,
      runLean: launching ? SW.pilotPose.RUN.lean : 24 * DEG,
      thrown,
      trouble: replay ? null : SW.launchFall.pose(), // (a launch that goes wrong: src/render/launch-fall.js)
      dragged: SW.hillFlight.getUp(dt),
      prone,
      // (up there the hands get only part of the roll: SW.monkey.bar)
      monkey: { ...OWN.how, k: S.barK || 0, shift: clamp(OWN.shift * Math.max(1, GL.bankMax / SW.monkey.BAR.bank), -1, 1) },
      at
    },
    dt
  );
  if (replay) legsOnBar(PILOT, body);
  if (SW.apron.on) PILOT.legsOut = 1; // (no pod to hide them in: prone they lie straight out behind)
  if (state === 'landed' && PILOT.set) {
    const back = clamp(OWN.ahead + was - PILOT.f, -0.8, 0.8) - OWN.ahead;
    OWN.ahead += back;
    p.addScaledVector(_way, back);
  }
  OWN.drawn.copy(p);
  if (replay) return;
  p.y -= PILOT.lower;
  placeBody(PILOT, body, pitch, PILOT.lower, prone);
  legsOnBar(PILOT, body);
  SW.launchStance.drawPilot(body); // (upright while the wing sways)
}
const OWN_PARTS = { helmet: PILOT_HELMET, tail: LEGS.tail, legs: LEGS.g, l: LEGS.l };
// Each frame, after the camera: draws your pilot in the pose of poseOwnPilot, and the flutter of the sail.
function updatePilot(t) {
  figurePlace(FIGURE.position);
  placeFigure(PILOT, OWN_PARTS);
  SW.apron.pose(PILOT);
  if (state !== 'crashed' && !CRASH.swinging) aimStrap(strap, rig, body, PILOT, true); // (in a crash it is left to render/crash-fx.js)
  for (const a of arms) poseArm(a, CRASH.pilotBody(), PILOT);
  SW.ownBody.pose();
  moveSail(t);
}
/* The cloth of your sail in the wind: its back edge trembles, as much as this glider's does (render/wing-shape.js CLOTH: the Sport 3 and the RX not at
   all), and the VG pulls it flat. Those who fly the same glider share its shape. */
function moveSail(t) {
  if (sailLocked) return;
  const { attributes: A, userData: D } = sailGeo,
    far = Math.max(SW.wing.tremble(GL.key, S.v, S.stalled), SW.launchFall.slack()), // (slack on a launch that goes wrong: render/launch-fall.js)
    vg = A.aTight ? vgS.v : 0;
  if (!far && D.vg === vg) return;
  const P = A.position.array,
    B = D.loose,
    flap = A.aFlap.array;
  if (far) {
    const fast = 14 + S.v * 0.5; // rad/s
    // (a single sheet lifts off its battens, it can't go down through them)
    for (let i = 0; i < flap.length; i++) {
      const k = i * 3;
      P[k + 1] = B[k + 1] + far * flap[i] * (0.5 + 0.5 * Math.sin(t * fast + B[k] * 4.3 + B[k + 2] * 2));
    }
  } else {
    const more = A.aTight.array,
      N = A.normal.array,
      turned = A.aTightN.array;
    for (let i = 0; i < P.length; i++) {
      P[i] = B[i] + vg * more[i];
      N[i] = D.normals[i] + vg * turned[i];
    }
    A.normal.needsUpdate = true;
    D.vg = vg;
  }
  A.position.needsUpdate = true;
}
scene.add(glider);
// Rival gliders for cross-country and competitions: copies of the glider, prone pilot, each in its own sail colours.
// (Rival pilots are built here for SW.rivals, and your own gliders that stand in front of their storage boxes for SW.parked.)
const RIVAL_SAILS = ['ember', 'volt', 'sunset', 'carbon', 'gold'],
  STRAIGHT_STRAP = strap.geometry.clone(); // (yours bends as it goes slack: aimStrap)
const makeRival = i => copyGlider(SCHEMES[RIVAL_SAILS[i % RIVAL_SAILS.length]]);
/* A copy of the glider with its pilot, in the colours sc (one of SCHEMES). cloth: the material of its sail, if not a new one with those colours. Copies
   are made when this file loads: later the glider has parts of its own on it (hands, the instrument, Ultra's shapes). */
function copyGlider(sc, cloth = sailCloth({ map: drawSail(sc, 'sport', 512) })) {
  const m = glider.clone(true);
  const mats = new Map([
    [sailMat, cloth],
    [podMat, new THREE.MeshLambertMaterial({ color: lin(sc.pod) })],
    [stripeMat, new THREE.MeshLambertMaterial({ color: lin(sc.stripe) })],
    [helmetMat, new THREE.MeshLambertMaterial({ color: lin(sc.helmet) })],
    ...Object.values(FRAME.mats).map(m => [m, m.clone()])
  ]);
  m.traverse(o => {
    if (['raceStripe', 'sideStripe', 'longTail', 'topDeck'].includes(o.name)) o.visible = o.name === 'raceStripe'; // (the other pilots fly the race pod)
    if (o.isMesh) {
      o.material = mats.get(o.material) || o.material;
      o.castShadow = false;
    }
  });
  keepMaterials(m.getObjectByName('rig'));
  m.getObjectByName('strap').geometry = STRAIGHT_STRAP;
  const rb = m.children[glider.children.indexOf(body)];
  // (prone: legs in, boot in line; poseRivalPilot below stands them up on the ground)
  const legs = rb.getObjectByName('legs'),
    P = (m.userData.pilot = {
      rb,
      pose: SW.pilotPose.fresh(),
      still: 0, // s: how long nothing has changed
      key: '',
      fig: legs.parent,
      strap: m.getObjectByName('strap'),
      parts: { helmet: rb.getObjectByName('helmet'), tail: rb.getObjectByName('tail'), legs, l: [] },
      arms: arms.map(a => ({
        arm: m.children[glider.children.indexOf(a.arm)],
        fore: m.children[glider.children.indexOf(a.fore)],
        hand: m.children[glider.children.indexOf(a.hand)],
        sd: a.sd
      }))
    });
  for (const a of P.arms) a.arm.userData.at = armPlaces();
  [-1, 1].forEach((sd, k) => P.parts.l.push({ sd, th: legs.children[k * 3], sh: legs.children[k * 3 + 1], so: legs.children[k * 3 + 2] }));
  poseRivalPilot(m, { up: 0, speed: 0 }, 0); // prone to start
  return m;
}
/* The other pilots' bodies: the same pose as yours (render/pilot-pose.js). how: {
     up      0 prone .. 1 upright: how far the change has got (src/modes/rivals.js pose moves it: upright while they wait, walk up and run, prone after
             take-off, upright again on final and landed)
     speed   m/s over the ground, for the stride
     push    true on the launch run
     ramp    true before take-off and just after it, false on final and landed
     flying  false on the ramp and once down
     hang    prone: what the pilot does with the bar (hangStill), else still at trim }
   The mesh has to be where it is drawn already. When nothing changes (prone, or standing and waiting) nothing is redone. Drawing only. */
const STILL_S = 1.5; // s: after this long without a change a pilot has stopped swinging
function poseRivalPilot(m, how, dt) {
  const V = m.userData.pilot,
    pitch = how.up ? pitchOf(m) : 0,
    moves = !!how.hang || how.speed > 0.05 || (how.up > 0 && how.up < 1),
    key = `${how.up} ${how.ramp} ${how.up ? pitch.toFixed(2) : ''}`;
  V.still = moves || V.key !== key ? 0 : V.still + dt;
  if (V.still > STILL_S) {
    m.position.y -= V.pose.lower;
    return; // (a field of waiting pilots costs nothing)
  }
  V.key = key;
  figurePlace(V.fig.position);
  SW.pilotPose.step(
    V.pose,
    {
      up: how.up,
      pitch,
      sx: rig.scale.x,
      sz: rig.scale.z,
      ground: groundAhead(m, how.up > 0),
      speed: how.speed,
      push: how.push ? 1 : 0,
      final: how.ramp ? 0 : 1,
      flying: how.flying,
      down: !how.flying && !how.ramp,
      rests: how.ramp || !how.flying,
      runLean: SW.pilotPose.RUN.lean,
      thrown: 0,
      prone: hangStill(how.hang)
    },
    Math.min(dt, 0.1)
  );
  m.position.y -= V.pose.lower; // (as for you: the glider on the shoulders of a pilot who stands)
  placeBody(V.pose, V.rb, pitch, V.pose.lower);
  placeFigure(V.pose, V.parts);
  aimStrap(V.strap, rig, V.rb, V.pose, false);
  for (const a of V.arms) poseArm(a, V.rb, V.pose);
}
// Runs fn with the rig at the size of the glider that mesh m is, if that is not yours: the hands, straps and wings are worked out from it
SW.rivals.onRig = (m, fn) => {
  if (!m.userData.glider) return fn();
  RIG_SIZE.copy(rig.scale);
  rig.scale.copy(m.getObjectByName('rig').scale);
  try {
    return fn();
  } finally {
    rig.scale.copy(RIG_SIZE);
  }
};
const RIG_SIZE = new V3();
SW.rivals.posePilot = (m, how, dt) => SW.rivals.onRig(m, () => poseRivalPilot(m, how, dt));
SW.rivals.init(scene, makeRival);
SW.parked.init(scene, () => copyGlider(SCHEMES.glacier, sailCloth())); // (src/render/parked-gliders.js; their sails are drawn when they first stand there)
/* The other pilots' gliders look like the one you fly, or like their own where they have one (r.gear, src/modes/day-rivals.js; mesh.userData.glider is
   then its key): the same size (rig scale), the same base tube, the kingpost on the Falcon
   and Sport 3, and the Falcon's open frame. Their copies were made when this file loaded, before a glider was picked, so they are matched again every time a flight is set up (SW.rivals.reset
   calls this). Looks only: how they fly comes from the glider numbers in SW.rivals.reset. */
SW.rivals.styleModels = () => {
  for (const r of SW.rivals.list) styleCopy(r.mesh, r.gear && r.gear.key !== GL.key ? r.gear.key : null); // (the bar and the hands on it are of your glider's kind)
};
/* Copy m becomes glider `key` (of GLIDERS); null: the one you fly. setup: what is on it (config/glider-setup.js); none: as it comes. bar: the shape of its
   base tube */
function styleCopy(m, key, setup = SW.gliderSetup.of(key || GL.key), bar = SW.baseTube ? SW.baseTube.geo : FRAME.base.geometry) {
  const itsRig = m.getObjectByName('rig'),
    itsBar = m.getObjectByName('bar');
  m.userData.glider = key;
  key ? sizeRig(GLIDERS[key], itsRig.scale) : itsRig.scale.copy(rig.scale);
  itsBar.geometry = bar;
  itsBar.position.copy(FRAME.base.position);
  itsBar.quaternion.copy(FRAME.base.quaternion);
  Object.assign(m.userData.pilot, { key: '', still: 0 }); // (the hands and straps: posed again, on this glider's frame)
  const kind = key || GL.key;
  m.getObjectByName('sail').geometry = plainSail(kind);
  m.getObjectByName('kingpost').visible = !TOPLESS[kind];
  m.getObjectByName('airframe').geometry = SW.airframe.plain(kind);
  dressWires(itsRig, kind);
  dressFrame(itsRig, setup);
}
let rivalT = 0,
  lastPlace = 0;
const ordinal = n => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
const xcPlace = () => SW.rivals.place(SW.xc.distance(S.pos), SW.xc.reachedGoal ? SW.xc.goalTime : 0);
