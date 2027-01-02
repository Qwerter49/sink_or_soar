/* Launches that go wrong, as strips of small pictures: one strip for each outcome (docs/LAUNCH-OUTCOMES.md, section 6), the time written on every
   picture. The outcome is played with SW.launchTrouble.rehearse(kind, side, size) (src/sim/launch-trouble.js).
   Run: xvfb-run -a node launch-fall.cjs <game folder> <picture folder> [kinds=W3,N2] [view=game,front,side,near] [world=lookout] [glider=falcon]
          [side=1] [size=0.7] [times=0,0.3,0.6,...] [px=400x260] [standin=1]
     view   game: what the player sees;  front: from out in front of the launch, fixed;  side: from beside the launch, fixed
     standin=1  a rough motion made here in place of the physics, for working on the drawing alone. Never for judging the motion.
   Uses: playtest.cjs. */
'use strict';
const path = require('path'),
  { createCanvas, loadImage } = require('@napi-rs/canvas'),
  fs = require('fs'),
  { start } = require('./playtest.cjs');

const [root, out, ...words] = process.argv.slice(2),
  opt = Object.assign(
    { kinds: 'N1,N2,N3,N4,W1,W2,W3,W4,trip,dive', view: 'game,front', world: 'lookout', glider: 'falcon', side: '1', size: '0.7', times: '', px: '400x260', standin: '' }, // prettier-ignore
    Object.fromEntries(words.map(w => w.split('=')))
  );
const [W, H] = opt.px.split('x').map(Number);
const TIMES = opt.times ? opt.times.split(',').map(Number) : [0.1, 0.4, 0.7, 1.0, 1.3, 1.7, 2.1, 2.6, 3.4];

const P = start({ root, out, width: W, height: H, saved: { glider: opt.glider, windLevel: 1, world: opt.world } });
if (P.errors.length) console.log('Scripts that failed to load:\n' + P.errors.join('\n'));
P.tick(0.5);
P.run("menuPage('home')");

/* The stand-in: keys of [s, m ahead, m to the low side, m up, deg turned to the low side, deg nose up, deg of bank, state, phase, tip on the ground]. */
const KEYS = {
  W3: [
    [0, 0, 0, 0, 0, 0, 20, 'launch', 'ground', 1],
    [0.6, 0, 0, 0, 60, -5, 40, 'launch', 'ground', 1],
    [1.2, 0, 0, 0, 95, -20, 45, 'flying', 'air', 1],
    [2.2, 8, 9, -12, 140, -30, 55, 'flying', 'air', 0],
    [2.6, 8, 12, -17, 150, -32, 55, 'crashed', 'down', 0],
    [5, 8, 12, -17, 150, -32, 55, 'crashed', 'down', 0]
  ],
  N2: [
    [0, 0, 0, 0, 0, 15, 0, 'launch', 'ground', 0],
    [0.3, 2, 0, 0.3, 0, 28, 0, 'flying', 'air', 0],
    [1.0, 4, 0, 2.5, 0, 28, 0, 'flying', 'air', 0],
    [1.3, 4.5, 0.3, 2.3, 5, -10, 20, 'flying', 'air', 0],
    [2.2, 8, 3, -6, 45, -40, 35, 'flying', 'saved', 0],
    [3.4, 18, 8, -12, 30, -15, 0, 'flying', 'saved', 0],
    [5, 30, 14, -14, 30, -5, 0, 'flying', 'saved', 0]
  ],
  N4: [
    [0, 0, 0, 0, 0, 23, 0, 'launch', 'ground', 0],
    [0.4, 0, 0, 1, 0, 45, 0, 'flying', 'air', 0],
    [1.0, -1.5, 0, 4, 0, 55, 0, 'flying', 'air', 0],
    [1.6, -3, 1.5, 2.8, 40, 20, 70, 'flying', 'air', 0],
    [2.2, -4, 2.5, 0.6, 70, -10, 35, 'crashed', 'down', 0],
    [5, -4, 2.5, 0.6, 70, -10, 35, 'crashed', 'down', 0]
  ],
  trip: [
    [0, 0, 0, 0, 0, 0, 0, 'launch', 'ground', 0],
    [5, 3, 0, 0, 0, 0, 0, 'launch', 'ground', 0]
  ],
  W1: [
    [0, 0, 0, 0, 10, -8, 20, 'flying', 'air', 0],
    [1.5, 10, 4, -4, 30, -8, 20, 'flying', 'air', 0],
    [2.5, 18, 8, -7, 30, -5, -5, 'flying', 'saved', 0],
    [5, 40, 18, -10, 30, -5, 0, 'flying', 'saved', 0]
  ]
};
P.run(`globalThis.__standIn = (kind, side, size, keys) => {
  const p0 = S.pos.clone(), h = new THREE.Vector3(S.heading.x, 0, S.heading.z).normalize(), r = new THREE.Vector3(-h.z, 0, h.x),
    yaw0 = Math.atan2(-h.x, -h.z), e = new THREE.Euler(), tipL = new THREE.Vector3(), tip0 = new THREE.Vector3(), own = (globalThis.__own = globalThis.__own || SW.launchFall.draw);
  let t = 0;
  const at = (k, i) => {
    let j = 0;
    while (j < keys.length - 2 && keys[j + 1][0] < t) j++;
    const a = keys[j], b = keys[j + 1], u = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0])));
    return i === undefined ? (u < 1 ? a : b) : a[i] + (b[i] - a[i]) * u;
  };
  S.trouble = { kind, was: kind, side, size, t: 0, tk: 0, phase: 'ground', tip: null };
  tipL.set(side * SW.wing.HALF * rig.scale.x, 0.05, 1.55 * rig.scale.z).add(rig.position);
  SW.launchFall.draw = (g, dt) => {
    if (!S.trouble) return own(g, dt);
    t += dt;
    const T = S.trouble, now = at();
    T.t = T.tk = t;
    T.phase = now[8];
    state = now[7];
    e.set(at(0, 5) * DEG, yaw0 - side * at(0, 4) * DEG, -side * at(0, 6) * DEG, 'YXZ');
    S.q.setFromEuler(e);
    if (t <= dt + 1e-6) { tip0.copy(tipL).applyQuaternion(S.q).add(p0); tip0.y = E.groundAt(tip0.x, tip0.z) + 0.05; }
    if (now[9]) {
      T.tip = tip0;
      S.pos.copy(tip0).sub(tipL.clone().applyQuaternion(S.q));
      S.pos.y = Math.max(S.pos.y, E.groundAt(S.pos.x, S.pos.z) + 1.2);
      T.from = S.pos.clone(); T.fromT = t;
    } else {
      T.tip = null;
      const base = T.from || p0;
      S.pos.copy(base).addScaledVector(h, at(0, 1)).addScaledVector(r, side * at(0, 2));
      S.pos.y = base.y + at(0, 3);
    }
    S.vdir.set(0, 0, -1).applyQuaternion(S.q);
    g.position.copy(S.pos);
    g.quaternion.copy(S.q);
    own(g, dt);
  };
}`);

const VIEWS = {
  game: () => undefined,
  near: () => ({ at: [-opt.side * 3.5, 0.3, 6.5], look: [0, -1.1, 0], fov: 40 }), // (goes with the glider: for the pilot)
  front: home => ({ world: true, at: [home.x + home.hx * 30 + home.hz * 12, home.y + 6, home.z + home.hz * 30 - home.hx * 12], look: [home.x + home.hx * 4, home.y - 6, home.z + home.hz * 4], fov: 62 }), // prettier-ignore
  side: home => ({ world: true, at: [home.x - home.hz * 14 + home.hx * 2, home.y + 2, home.z + home.hx * 14 + home.hz * 2], look: [home.x + home.hx * 2, home.y - 2, home.z + home.hz * 2], fov: 60 }) // prettier-ignore
};

async function strip(kind, view) {
  P.run(
    `S.trouble = null; store.set('windLevel', '1'); applyGlider('${opt.glider}'); mode = 'free'; E.setMode('free'); menu.hidden = true; result.hidden = true; beginCountdown();`
  );
  P.tick(2.5);
  const home = P.run('({ x: S.pos.x, y: S.pos.y, z: S.pos.z, hx: S.heading.x, hz: S.heading.z })');
  const real = P.run('typeof SW.launchTrouble.rehearse') === 'function' && !opt.standin;
  if (real) P.run(`SW.launchTrouble.rehearse('${kind}', ${+opt.side}, ${+opt.size})`);
  else if (KEYS[kind]) P.run(`__standIn('${kind}', ${+opt.side}, ${+opt.size}, ${JSON.stringify(KEYS[kind])})`);
  else return console.log(kind + ': no rehearse() in this build, and no stand-in for it');
  const files = [];
  let t = 0;
  for (const to of TIMES) {
    P.tick(to - t);
    t = to;
    const T = P.run('S.trouble && { kind: S.trouble.kind, phase: S.trouble.phase }') || { kind: 'over', phase: '' };
    files.push([P.shot(`${kind}-${view}-${to}`, VIEWS[view](home)), `${to.toFixed(1)} s  ${T.kind} ${T.phase}  ${P.run('state')}`]);
  }
  const cols = Math.min(files.length, 5),
    rows = Math.ceil(files.length / cols),
    cv = createCanvas(cols * W, rows * H),
    c = cv.getContext('2d');
  for (let i = 0; i < files.length; i++) {
    const x = (i % cols) * W,
      y = Math.floor(i / cols) * H;
    c.drawImage(await loadImage(files[i][0]), x, y);
    fs.unlinkSync(files[i][0]);
    c.fillStyle = 'rgba(0,0,0,0.55)';
    c.fillRect(x, y, W, 18);
    c.fillStyle = '#fff';
    c.font = '13px sans-serif';
    c.fillText(files[i][1], x + 5, y + 13);
  }
  const file = path.join(out, `${opt.world}-${kind}-${view}${real ? '' : '-standin'}.jpg`);
  fs.writeFileSync(file, cv.toBuffer('image/jpeg', 85));
  console.log(file);
  P.tick(3);
}

(async () => {
  for (const kind of opt.kinds.split(',')) for (const view of opt.view.split(',')) await strip(kind, view);
})();
