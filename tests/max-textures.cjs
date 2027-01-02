/* Counts the pictures (textures) that the ground's shaders read on Max and Ultra, on every map. A graphics card on Windows gives a shader 16; with more the ground is not drawn
   and you see through it. The software drawing in the cloud allows 32, so no picture made there shows it (the Dolomites and Valle de Bravo had 18, up to DEV Build 852).
   The shaders are put together as three.js does it (includes, #if), then every sampler that code reached from main() reads is counted.
   Run: node tests/max-textures.cjs     Ends with code 1 when a shader reads more than MOST.
   Uses: tests/harness.cjs. */
'use strict';
global.SW_FEATURES = { florida: true, rio: true, moab: true, jungfrau: true, dolomites: true, valle: true, pointmtn: true };
const fs = require('fs'),
  path = require('path'),
  ROOT = path.join(__dirname, '..');
const H = require('./harness.cjs')(undefined, 1, true),
  MOST = 16;
// The harness leaves out Ultra's files, which the page writes in by a list of names
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
for (const [, names] of html.matchAll(/SW_ULTRA\((\[[^\]]*\])\)/g))
  for (const f of H.run(names)) H.run(fs.readFileSync(path.join(ROOT, `src/render/ultra/${f}.js`), 'utf8'));
let bad = H.errors.length;
H.errors.forEach(e => console.error('LOAD ERROR', e));

// What three.js defines for the ground: fog, shadows from one sun, colours at the corners, depth worked out per pixel
const DEFINED = {
  PHONG: 1,
  USE_FOG: 1,
  USE_COLOR: 1,
  USE_SHADOWMAP: 1,
  SHADOWMAP_TYPE_PCF_SOFT: 1,
  USE_LOGDEPTHBUF: 1,
  USE_LOGDEPTHBUF_EXT: 1,
  NUM_DIR_LIGHTS: 1,
  NUM_DIR_LIGHT_SHADOWS: 1,
  NUM_HEMI_LIGHTS: 1,
  GAMMA_FACTOR: 0
};
const include = text => text.replace(/^[ \t]*#include +<([\w\d./]+)>/gm, (_, name) => include(THREE.ShaderChunk[name]));
// The lines that are left after #if, #ifdef, #else ...
function preprocess(text, max) {
  const defs = { ...DEFINED, ...(max ? { SW_MAX: 1 } : {}) },
    open = [], // for each #if around: [is this part in, was one before it]
    isTrue = code =>
      !!new Function(
        'return ' +
          code
            .replace(/defined\s*\(?\s*(\w+)\s*\)?/g, (_, n) => (n in defs ? '1' : '0'))
            .replace(/\b[A-Za-z_]\w*\b/g, n => (n in defs ? defs[n] : '0'))
      )();
  const out = [];
  for (const line of text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '')
    .split('\n')) {
    const [, word, rest] = line.match(/^\s*#\s*(\w+)\s*(.*)$/) || [],
      last = open[open.length - 1],
      around = open.slice(0, -1).every(o => o[0]);
    if (word === 'ifdef') open.push([rest.trim() in defs, rest.trim() in defs]);
    else if (word === 'ifndef') open.push([!(rest.trim() in defs), !(rest.trim() in defs)]);
    else if (word === 'if') {
      const yes = open.every(o => o[0]) && isTrue(rest);
      open.push([yes, yes]);
    } else if (word === 'elif') {
      last[0] = around && !last[1] && isTrue(rest);
      last[1] = last[1] || last[0];
    } else if (word === 'else') last[0] = !last[1];
    else if (word === 'endif') open.pop();
    else if (open.every(o => o[0])) {
      if (word === 'define') {
        const [name, ...value] = rest.split(/\s+/);
        defs[name] = value.join(' ') || 1;
      }
      out.push(line);
    }
  }
  return out.join('\n');
}
// The samplers that main() reads, itself or through the functions it calls
function read(text) {
  const samplers = [...text.matchAll(/uniform\s+(?:\w+p\s+)?i?sampler\w+\s+([^;]+);/g)].flatMap(m =>
      m[1].split(',').map(s => s.trim().replace(/\[.*/, ''))
    ),
    bodies = {};
  for (const m of text.matchAll(/\b\w+\s+(\w+)\s*\([^(){};]*\)\s*\{/g)) {
    let i = m.index + m[0].length;
    for (let deep = 1; deep && i < text.length; i++) deep += text[i] === '{' ? 1 : text[i] === '}' ? -1 : 0;
    bodies[m[1]] = (bodies[m[1]] || '') + text.slice(m.index + m[0].length, i); // (one name can have several)
  }
  // (a #define can name a function or a sampler)
  const names = [...text.matchAll(/^\s*#define\s+(\w+)(.*)$/gm)];
  for (const [, n, what] of names) bodies[n] = (bodies[n] || '') + what;
  const seen = new Set(),
    go = name => {
      if (seen.has(name)) return;
      seen.add(name);
      for (const w of new Set((bodies[name] || '').match(/\b[A-Za-z_]\w*\b/g))) if (w in bodies || samplers.includes(w)) go(w);
    };
  go('main');
  return [...new Set(samplers)].filter(s => seen.has(s));
}

H.run('readInput = () => {}');
const KINDS = ['close by', 'far', 'cut fine'];
for (const world of H.run('Object.keys(SW.worlds)')) {
  H.run('SW.ultra.on = SW.ultra.max = false'); // (nothing of Ultra's is built: there is no graphics card here)
  H.run(`E.loadWorld('${world}')`);
  for (const max of [true, false]) {
    H.run(`SW.ultra.on = true; SW.ultra.max = ${max}`);
    for (const k of max ? [0, 1, 2] : [0, 1]) {
      const m = H.run(`SW.ultra.groundMaterial(${k})`),
        phong = THREE.ShaderLib.phong,
        sh = { uniforms: { ...phong.uniforms }, vertexShader: phong.vertexShader, fragmentShader: phong.fragmentShader };
      if (H.run('E.world').dressGround) H.run('E.world').dressGround(m);
      m.onBeforeCompile(sh, null);
      const list = read(preprocess(include(sh.fragmentShader), max)),
        what = `${world}, ${max ? 'Max' : 'Ultra'}, ground ${KINDS[k]}: ${list.length} pictures`,
        ok = list.length <= MOST && list.length > 2;
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok ? '' : ': ' + list.join(' ')}`);
      if (!ok) bad++;
    }
  }
}
process.exit(bad ? 1 : 0);
