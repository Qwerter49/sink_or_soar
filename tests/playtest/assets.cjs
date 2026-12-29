/* The pictures of the asset library (docs/ASSETS.md): every glider, sail, part and piece of gear that the game has a model of, photographed
   in the game itself on Ultra graphics and laid out as five labelled sheets.
   Run: xvfb-run -a node assets.cjs <game folder> [picture folder: <game folder>/docs/assets]   (set up: PLAYTEST.md). About 4 minutes;
   a sheet's name as the last word takes that one alone.
   Uses: playtest.cjs, look.cjs (the flight). Writes gliders.jpg, sails.jpg, parts.jpg, workshop.jpg and gear.jpg.
   To add a picture: a line in one of the SHEETS. */
'use strict';
const fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { spawnSync } = require('child_process'),
  { createCanvas, loadImage } = require('@napi-rs/canvas');

const W = 600,
  H = 400,
  CAPTION = 40, // px of one picture, and of the words under it
  COLUMNS = 3;

/* Where a picture is taken: ramp (standing) or air (prone, high up). aim: what the camera looks at, an expression in the game's scope that
   gives an Object3D (or nothing: the hang point). at: where the camera is from there, [right, up, ahead] in metres. */
const WHOLE = { at: [-5.5, 2.6, 7.5], look: [0, -0.4, 0], fov: 47 },
  ABOVE = { at: [0, 10.5, -1.5], look: [0, 0, -0.2], fov: 40 },
  BAR = { where: 'ramp', at: [0.5, -0.9, 2.1], look: [0, -1.65, 0], fov: 44 },
  UNDER = { at: [0, -8, 7], look: [0, 0, 0.2], fov: 50 },
  POST = { where: 'air', at: [3, 1.6, 3], look: [0, 0.5, 0], fov: 36 },
  // setup: parts of the workshop (config/glider-setup.js), vario: [kind, side]
  part = (label, key, setup, view) => ({ label, key, setup, where: 'air', ...view }),
  glider = (label, key, design) => ({ label, key, design, where: 'air', ...WHOLE }),
  sail = (label, design, scheme) => ({ label, key: design === 'alpha' ? 'alpha' : 'falcon', design, scheme, where: 'air', ...ABOVE });
const SHEETS = {
  gliders: [
    glider('Falcon 4 170', 'falcon'),
    glider('Sport 3 155', 'sport'),
    glider('Litespeed RX 4', 'rx'),
    glider('Alpha 235', 'alpha', 'alpha')
  ],
  sails: [
    sail("School's Falcon (rental red)", 'school'),
    sail('Used Falcon', 'usedFalcon'),
    sail('New Falcon (monarch)', 'falcon'),
    sail('Alpha (rental orange)', 'alpha'),
    ...['glacier', 'ember', 'volt', 'sunset', 'carbon', 'gold'].map(s => sail(`Menu colors: ${s}`, null, s))
  ],
  parts: [
    { label: 'Base tube: Falcon', key: 'falcon', ...BAR },
    { label: 'Base tube: Sport 3, with VG cleat', key: 'sport', ...BAR },
    { label: 'Base tube: Litespeed RX 4', key: 'rx', ...BAR },
    { label: 'Base tube: Alpha, with wheels', key: 'alpha', design: 'alpha', ...BAR, at: [0.9, -1.3, 3.4], look: [0, -1.7, 0] },
    { label: 'Flight instrument (vario)', key: 'sport', where: 'air', at: [1.5, -1, 0.2], look: [0.45, -1.5, 0.85], fov: 36 },
    { label: 'Kingpost and top wires', key: 'sport', where: 'air', at: [3, 1.6, 3], look: [0, 0.5, 0], fov: 36 },
    { label: 'Down tubes and lower wires', key: 'sport', where: 'ramp', at: [0.8, -0.8, 3.6], look: [0, -1.2, 0], fov: 44 },
    { label: 'Single surface frame, from below', key: 'falcon', where: 'air', at: [0.5, -7, 2], look: [0, 0, -0.3], fov: 48 }
  ],
  // what the workshop can put on (src/workshop/)
  workshop: [
    part('Topsail: big front', 'sport', { top: 'front' }, ABOVE),
    part('Topsail: sunburst', 'sport', { top: 'sunburst' }, ABOVE),
    part('Topsail: half and half', 'rx', { top: 'halves' }, ABOVE),
    part('Topsail: tie-dye', 'sport', { top: 'tiedye' }, ABOVE),
    part('Topsail: monarch, purple edge', 'rx', { top: 'monarch', edge: '#6a3aa0' }, ABOVE),
    part('Undersail: plain', 'sport', { under: 'plain' }, UNDER),
    part('Undersail: stripes', 'sport', { under: 'stripes' }, UNDER),
    part('Undersail: arrows', 'rx', { under: 'arrows' }, UNDER),
    part('Undersail: checkers', 'rx', { under: 'checks' }, UNDER),
    part('Straight raw base tube, round tubes', 'falcon', { bar: 'straight' }, BAR),
    part('Black speed bar, slim wheels', 'falcon', { barFinish: 'black', wheels: 'slim' }, BAR),
    part('Raw aero speed bar, big wheels', 'sport', { barFinish: 'raw', wheels: 'big' }, BAR),
    part('Raw aero down tubes, vario on the tube', 'sport', { downFinish: 'raw', varioAt: 'tube' }, { where: 'ramp', at: [0.8, -0.8, 3.6], look: [0, -1.2, 0], fov: 44 }), // prettier-ignore
    part('Raw aero kingpost, red yarn', 'falcon', { king: 'aero', telltale: 'yarn' }, POST),
    part('Black kingpost, prayer flags', 'sport', { telltale: 'flags' }, POST)
  ],
  gear: [
    { label: 'Pod harness, prone', key: 'sport', where: 'air', at: [3.2, -0.5, 0.6], look: [0, -1.25, 0], fov: 38 },
    { label: 'Pod harness, standing', key: 'sport', where: 'ramp', at: [2.8, -0.6, -1.4], look: [0, -1.5, 0], fov: 44 },
    {
      label: 'Apron harness, jeans and sneakers',
      key: 'falcon',
      apron: true,
      where: 'ramp',
      at: [2.8, -0.6, 1.4],
      look: [0, -1.5, 0],
      fov: 44
    },
    { label: 'Full face helmet', key: 'sport', where: 'ramp', aim: 'PILOT_HELMET', at: [0.55, 0.1, 0.75], fov: 40 },
    {
      label: 'Open helmet (with the apron)',
      key: 'falcon',
      apron: true,
      where: 'ramp',
      aim: 'PILOT_HELMET',
      at: [0.55, 0.1, 0.75],
      fov: 40
    },
    { label: 'Gloves', key: 'sport', where: 'ramp', aim: 'arms[1].hand', at: [0.3, 0.15, 0.45], fov: 38 }
  ]
};

/* One game per picture group: the glider, its sail and the harness do not change cleanly in the air, so each shot sets them itself. */
async function sheet(root, name, out) {
  const { start } = require('./playtest.cjs'),
    { launch, freeFlight } = require('./look.cjs');
  const P = start({ root, out, width: W * 2, height: H * 2, gfx: 'full', level: 'ultra', saved: { glider: 'sport', windLevel: 0 } });
  if (P.errors.length) throw new Error(P.errors.join('\n'));
  await freeFlight(P, 'Sport 3');
  const shots = SHEETS[name].map((s, i) => ({ ...s, i }));
  const take = s => {
    const { varioAt = 'left', ...setup } = s.setup || {};
    P.run(`SW.sails.of = () => SW.sails.DESIGNS['${s.design}'] || null;
      store.set('setups', '${JSON.stringify({ [s.key]: setup })}'); SW.vario.pick('side', '${varioAt}');
      applyGlider('${s.key}'); applyScheme('${s.scheme || 'glacier'}'); SW.apron.set(${!!s.apron});`);
    P.tick(1);
    const view = { at: s.at, look: s.look, fov: s.fov };
    if (s.aim) {
      const p = P.run(`(() => { const v = new THREE.Vector3(); (${s.aim}).getWorldPosition(v); return [v.x, v.y, v.z]; })()`),
        at = [p[0] + s.at[0], p[1] + s.at[1], p[2] - s.at[2]]; // (the glider faces -z on the ramp: right is +x, ahead is -z)
      Object.assign(view, { world: true, look: p, at });
    }
    P.shot(String(s.i), view);
  };
  for (const s of shots.filter(s => s.where === 'ramp')) take(s);
  if (shots.some(s => s.where === 'air')) {
    launch(P);
    P.tick(3);
    P.down('Space');
    P.up('Space');
    P.tick(3);
    for (const s of shots.filter(s => s.where === 'air')) {
      P.run('S.pos.set(0, 1500, -600)');
      take(s);
    }
  }
}

async function lay(name, from, to) {
  const list = SHEETS[name],
    canvas = createCanvas(W * COLUMNS, Math.ceil(list.length / COLUMNS) * (H + CAPTION)),
    c = canvas.getContext('2d');
  c.fillStyle = '#14181f';
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.fillStyle = '#fff';
  c.font = '22px sans-serif';
  for (let i = 0; i < list.length; i++) {
    const x = (i % COLUMNS) * W,
      y = Math.floor(i / COLUMNS) * (H + CAPTION);
    c.drawImage(await loadImage(path.join(from, i + '.jpg')), x, y, W, H);
    c.fillText(list[i].label, x + 12, y + H + 28);
  }
  fs.writeFileSync(path.join(to, name + '.jpg'), canvas.toBuffer('image/jpeg', 80));
}

async function main() {
  const [root, out = path.join(root, 'docs/assets'), only] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  for (const name of only ? [only] : Object.keys(SHEETS)) {
    // a process of its own for each sheet: a play-test runs one game
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'assets-'));
    const r = spawnSync(process.execPath, [__filename, '--sheet', path.resolve(root), name, tmp], { stdio: 'inherit' });
    if (r.status) throw new Error(name + ' failed');
    await lay(name, tmp, out);
    fs.rmSync(tmp, { recursive: true, force: true });
    console.log(path.join(out, name + '.jpg'));
  }
}

const [flag, root, name, tmp] = process.argv.slice(2);
(flag === '--sheet' ? sheet(root, name, tmp) : main()).catch(e => {
  console.error(e.stack || e);
  process.exit(1);
});
