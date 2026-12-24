/* The clouds: pictures from launch, on the ridge, over the valley, at cloud base and in a cloud, and what they cost to draw.
   Run: xvfb-run -a node clouds.cjs <game folder> <picture folder> [full or phone] [look] [low cloud]   (set up: PLAYTEST.md)
     full or phone: the graphics profile; look: auto (default), old, light or full; low cloud: lots (default), some or none (docs/CLOUDS.md).
   For each place it saves a picture and prints how many layers of cloud the graphics chip draws per pixel (on average over the screen, and at the
   busiest pixel), beside the same for the old look. Speed on a real device can't be measured here; the layers compare two looks.
   Uses: playtest.cjs, look.cjs. */
'use strict';
const { start } = require('./playtest.cjs'),
  { freeFlight } = require('./look.cjs');

const WIDTH = 1280,
  HEIGHT = 720;

/* Runs in the game: draws only the clouds, every puff adding 1/255 of white where it covers a pixel, seen or not, and reads the picture back.
   Returns [average layers a pixel, the most at one pixel]. */
function countLayers(width, height) {
  const E = SW.engine,
    r = E.renderer,
    put = [],
    plain = 'void main() { gl_FragColor = vec4(1.0 / 255.0); }';
  const isCloud = o => (o.geometry && o.geometry.attributes.corner) || ['near clouds', 'white-out'].includes(o.name);
  E.scene.traverse(o => {
    if (!(o.isMesh || o.isLine || o.isSprite || o.isPoints)) return;
    const { mask } = o.layers,
      { material, onBeforeRender } = o;
    put.push(() => {
      o.layers.mask = mask;
      Object.assign(o, { material, onBeforeRender });
    });
    if (!isCloud(o)) {
      o.layers.mask = 0;
      return;
    }
    const m = material.clone();
    if (m.isShaderMaterial) Object.assign(m, { uniforms: material.uniforms, fragmentShader: plain });
    else
      m.onBeforeCompile = sh => {
        material.onBeforeCompile(sh);
        sh.fragmentShader = plain;
      };
    m.customProgramCacheKey = () => 'count';
    Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, toneMapped: false });
    o.material = m;
    o.onBeforeRender = () => {};
  });
  const { background } = E.scene,
    { outputEncoding } = r;
  E.scene.background = new THREE.Color(0, 0, 0);
  r.outputEncoding = THREE.LinearEncoding;
  r.render(E.scene, E.camera);
  E.scene.background = background;
  r.outputEncoding = outputEncoding;
  for (const back of put) back();
  const gl = r.getContext(),
    px = new Uint8Array(width * height * 4);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, px);
  let sum = 0,
    most = 0;
  for (let i = 0; i < px.length; i += 4) {
    sum += px[i];
    most = Math.max(most, px[i]);
  }
  return [sum / (width * height), most];
}

async function main() {
  Date.now = () => 1766600000000; // (the thermals between the sites and the small clouds start from the clock: this gives every run the same sky)
  const [root, out, gfx = 'full', look = 'auto', low = 'lots'] = process.argv.slice(2);
  const P = start({
    root,
    out,
    gfx,
    width: WIDTH,
    height: HEIGHT,
    saved: { glider: 'sport', windLevel: 1, cloudLook: look, cloudLow: low }
  });
  if (P.errors.length) console.log('Scripts that failed to load:\n' + P.errors.join('\n'));
  P.run(`window.countLayers = ${countLayers}`);
  // Layers a pixel: on average, and at the busiest one.
  const layers = pick => {
    P.run(`SW.cloudDetail.pick.look = '${pick}'`);
    for (let i = 0; i < 60; i++) P.run('SW.cloudDetail.frame()'); // (hidden puffs take a few frames to fade out)
    const [average, most] = P.run(`countLayers(${WIDTH}, ${HEIGHT})`);
    return `${average.toFixed(2)} (${most})`;
  };
  const tell = name => {
    const before = layers('old'),
      now = layers(look);
    P.shot(name);
    console.log(`${name}: layers a pixel ${now}, old look ${before}; ${P.run('SW.cloudDetail.drawn')} puffs`);
  };
  // A picture from one point toward another, metres in the game's own frame.
  const from = (name, at, to) => {
    const cam = P.run('SW.engine.camera'),
      keep = [cam.position.clone(), cam.quaternion.clone()];
    cam.position.set(...at);
    cam.up.set(0, 1, 0);
    cam.lookAt(...to);
    cam.updateMatrixWorld(true);
    tell(name);
    cam.position.copy(keep[0]);
    cam.quaternion.copy(keep[1]);
  };

  await freeFlight(P);
  tell('01-ramp');
  from('02-ridge', [900, 760, -900], [-2600, 520, 300]);
  from('03-over-the-valley', [0, 1000, 200], [0, 400, -3000]);
  from('04-low-in-the-valley', [-900, 460, -900], [-3500, 280, -3500]);

  P.run("startAirborne('base')"); // the DEV screen's start just under cloud base over launch
  P.tick(3);
  P.down('Space'); // off the tow
  P.up('Space');
  P.tick(2);
  tell('05-at-base');
  const [x, y, z] = JSON.parse(P.run('JSON.stringify(S.pos.toArray())'));
  from('06-along-the-base', [x, y - 6, z], [x - 1000, y - 66, z]);
  // The nearest full-grown cumulus.
  const [cx, cy, cz] = JSON.parse(
    P.run(`JSON.stringify(SW.engine.puffSets
      .filter(s => s.mat.opacity > 0.6 && s.mesh.parent.visible && s.mesh.geometry.attributes.corner.count < 80)
      .map(s => s.mesh.getWorldPosition(new THREE.Vector3()))
      .sort((a, b) => a.distanceTo(S.pos) - b.distanceTo(S.pos))[0].toArray())`)
  );
  from('07-cloud-at-900-m', [cx + 900, cy - 140, cz], [cx, cy, cz]);
  from('08-cloud-at-350-m', [cx + 330, cy - 90, cz + 100], [cx, cy + 20, cz]);
  from('09-from-under-it', [cx + 100, cy - 260, cz], [cx, cy, cz]);
  // In the cloud, as the pilot sees it.
  P.run(`S.pos.set(${cx}, ${cy + 40}, ${cz + 150})`);
  P.tick(1);
  tell('10-in-the-cloud');
  P.hold('KeyC', 0.1);
  P.tick(0.5);
  tell('11-in-the-cloud-helmet-cam');
}
if (require.main === module) main();
