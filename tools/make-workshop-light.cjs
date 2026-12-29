/* Works out the light in the workshop's garage (src/workshop/room.js) and writes it to src/workshop/room-light.bin: for each corner point of the room how much
   light falls on it from the sky and the sun through the open door, from the windows and from the lamps, with the light that walls and floor throw on.
     node tools/make-workshop-light.cjs            a few minutes on 4 cores
     RAYS=30 node tools/make-workshop-light.cjs    a quick, grainy try
   Run it after every change to room.js or room-pictures.js.

   How: from each point RAYS rays go out over the half of the room that it faces. A ray that leaves through the door brings the sky, one that meets a wall goes
   on from there in another direction, BOUNCES times at most, and at each stop the lamps and the sun are asked whether they can be seen. For the rays every box
   and can of the room is a turned box (`solids`), sorted into a tree. After that each point takes the mean of its neighbours on the same face (smooth), which
   takes out the grain that so few rays leave.
   To change: LIGHTS (red, green, blue; 1 is about white paper in a well lit room), RAYS, BOUNCES.
   Uses: three (npm install), src/workshop/room.js, room-pictures.js, worker threads. Used by: nobody; the game reads the file it makes (src/workshop/stage.js). */
'use strict';
const fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { Worker, isMainThread, workerData, parentPort } = require('worker_threads');
global.THREE = require('three');
global.SW = { workshop: {} };
for (const file of ['room-pictures.js', 'room.js'])
  require('vm').runInThisContext(fs.readFileSync(path.join(__dirname, '../src/workshop', file), 'utf8'));
const OUT = path.join(__dirname, '../src/workshop/room-light.bin'),
  RAYS = +process.env.RAYS || 100,
  BOUNCES = 3,
  { room } = SW.workshop,
  built = room.build(),
  names = room.lit(built.shapes);
const LIGHTS = {
  sky: [7.6, 8.3, 9.2],
  ground: [2.2, 2.3, 1.6], // the grass outside
  window: [13, 14, 15.5],
  sun: [15, 12.4, 8.8],
  sunFrom: unit([-0.8, 0.44, 0.34]), // through the door, from the left and a little behind you
  tube: [6, 5.6, 4.8],
  bulb: [3, 1.9, 0.8],
  lamp: [2, 1.2, 0.5]
};
const LAMP = [room.SIZE.side - 0.5, 1.62, 4.75]; // the one beside the couch

function unit(v) {
  const l = Math.hypot(...v);
  return v.map(x => x / l);
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/* ---------- Rays against the room ---------- */
// Each solid with the way into its own frame, and the upright box round it
const solids = built.solids.map(({ m, half, tone, glow }) => {
  const at = m.elements,
    low = [Infinity, Infinity, Infinity],
    high = [-Infinity, -Infinity, -Infinity];
  for (let corner = 0; corner < 8; corner++)
    for (let a = 0; a < 3; a++) {
      const side = i => (corner & (1 << i) ? half[i] : -half[i]),
        v = at[a] * side(0) + at[4 + a] * side(1) + at[8 + a] * side(2) + at[12 + a];
      low[a] = Math.min(low[a], v);
      high[a] = Math.max(high[a], v);
    }
  return { into: m.clone().invert().elements, at, half, tone, glow, low, high };
});
function treeOf(list) {
  const low = [0, 1, 2].map(a => Math.min(...list.map(s => s.low[a]))),
    high = [0, 1, 2].map(a => Math.max(...list.map(s => s.high[a])));
  if (list.length <= 3) return { low, high, list };
  const long = [0, 1, 2].map(a => high[a] - low[a]),
    a = long.indexOf(Math.max(...long)),
    sorted = [...list].sort((p, q) => p.low[a] + p.high[a] - q.low[a] - q.high[a]),
    half = sorted.length >> 1;
  return { low, high, left: treeOf(sorted.slice(0, half)), right: treeOf(sorted.slice(half)) };
}
const tree = treeOf(solids),
  hit = { far: 0, solid: null, normal: [0, 0, 0] }; // what cast() found
function meets({ low, high }, from, way, far) {
  let near = 0;
  for (let a = 0; a < 3; a++) {
    const k = 1 / way[a],
      one = (low[a] - from[a]) * k,
      two = (high[a] - from[a]) * k;
    near = Math.max(near, Math.min(one, two));
    far = Math.min(far, Math.max(one, two));
    if (near > far) return false;
  }
  return true;
}
const from_ = [0, 0, 0],
  way_ = [0, 0, 0];
// Does the ray enter this solid nearer than hit.far? Then that is the hit
function enters(solid, from, way) {
  const v = solid.into;
  let near = -Infinity,
    far = Infinity,
    axis = 0;
  for (let a = 0; a < 3; a++) {
    from_[a] = v[a] * from[0] + v[4 + a] * from[1] + v[8 + a] * from[2] + v[12 + a];
    way_[a] = v[a] * way[0] + v[4 + a] * way[1] + v[8 + a] * way[2];
    const k = 1 / way_[a],
      one = (-solid.half[a] - from_[a]) * k,
      two = (solid.half[a] - from_[a]) * k;
    if (Math.min(one, two) > near) {
      near = Math.min(one, two);
      axis = a;
    }
    far = Math.min(far, Math.max(one, two));
    if (near > far) return false;
  }
  if (near < 1e-3 || near >= hit.far) return false;
  hit.far = near;
  hit.solid = solid;
  const out = way_[axis] > 0 ? -1 : 1;
  for (let a = 0; a < 3; a++) hit.normal[a] = solid.at[axis * 4 + a] * out;
  return true;
}
// The first thing the ray meets within `far` m, in `hit`; any: anything at all will do
const waiting = [];
function cast(from, way, far, any) {
  hit.far = far;
  hit.solid = null;
  waiting.length = 0;
  waiting.push(tree);
  while (waiting.length) {
    const node = waiting.pop();
    if (!meets(node, from, way, hit.far)) continue;
    if (!node.list) waiting.push(node.left, node.right);
    else for (const s of node.list) if (enters(s, from, way) && any) return true;
  }
  return !!hit.solid;
}

/* ---------- The light at one point ---------- */
// A direction on the side that `normal` faces, more often straight out than aslant, as matt surfaces take light
// (round, share: 0..1, where round the normal and how far from it)
function scatter(normal, out, round = Math.random(), share = Math.random()) {
  const turn = round * Math.PI * 2,
    across = Math.sqrt(share),
    up = Math.sqrt(1 - share),
    u = Math.abs(normal[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0],
    x = unit([u[1] * normal[2] - u[2] * normal[1], u[2] * normal[0] - u[0] * normal[2], u[0] * normal[1] - u[1] * normal[0]]),
    y = [normal[1] * x[2] - normal[2] * x[1], normal[2] * x[0] - normal[0] * x[2], normal[0] * x[1] - normal[1] * x[0]];
  for (let a = 0; a < 3; a++) out[a] = x[a] * Math.cos(turn) * across + y[a] * Math.sin(turn) * across + normal[a] * up;
}
const add = (to, light, k) => {
  for (let c = 0; c < 3; c++) to[c] += light[c] * k;
};
// What the sun and the lamps bring to a point by the straight way
function straight(point, normal, to) {
  const way = unit(LIGHTS.sunFrom.map(x => x + (Math.random() - 0.5) * 0.02)),
    facing = dot(way, normal);
  if (facing > 0 && !cast(point, way, 60, true)) add(to, LIGHTS.sun, facing);
  const lamp = (at, light, long, k) => {
    const x = at[0] + (Math.random() - 0.5) * long,
      d = [x - point[0], at[1] - point[1], at[2] - point[2]],
      square = dot(d, d) + 0.02,
      far = Math.sqrt(square),
      to_ = d.map(v => v / far),
      facing = dot(to_, normal);
    if (facing > 0 && !cast(point, to_, far - 0.12, true)) add(to, light, (k * facing) / square);
  };
  for (const at of built.lamps.tubes) lamp(at, LIGHTS.tube, 2.3, 1);
  const { bulbs } = built.lamps,
    TRY = 4; // some of the bulbs, for all of them
  for (let i = 0; i < TRY; i++) lamp(bulbs[Math.floor(Math.random() * bulbs.length)], LIGHTS.bulb, 0, bulbs.length / TRY);
  lamp(LAMP, LIGHTS.lamp, 0, 1);
}
function lightAt(point, normal) {
  const sum = [0, 0, 0],
    way = [0, 0, 0],
    start = Math.random();
  for (let r = 0; r < RAYS; r++) {
    if (r % 4 === 0) {
      const direct = [0, 0, 0];
      straight(point, normal, direct);
      add(sum, direct, 4 / Math.PI);
    }
    let at = point,
      facing = normal,
      left = [1, 1, 1]; // how much of the light on the ray gets back here
    for (let b = 0; b < BOUNCES; b++) {
      // (the first steps are spread evenly over the half sphere, which leaves much less grain than chance does)
      if (b) scatter(facing, way);
      else scatter(facing, way, (start + r * 0.618034) % 1, (r + Math.random()) / RAYS);
      const from = at;
      if (!cast(from, way, 80, false)) {
        const out = way[1] > 0 ? LIGHTS.sky : LIGHTS.ground;
        for (let c = 0; c < 3; c++) sum[c] += left[c] * out[c];
        break;
      }
      const { solid, far } = hit,
        side = [...hit.normal];
      if (solid.glow) {
        if (solid.glow === 'window') for (let c = 0; c < 3; c++) sum[c] += left[c] * LIGHTS.window[c];
        break;
      }
      at = from.map((v, a) => v + way[a] * far + side[a] * 0.004);
      facing = side;
      left = left.map((v, c) => v * solid.tone[c]);
      const direct = [0, 0, 0];
      straight(at, facing, direct);
      for (let c = 0; c < 3; c++) sum[c] += (left[c] * direct[c]) / Math.PI;
    }
  }
  return sum.map(v => v / RAYS);
}

/* ---------- Taking out the grain ---------- */
function smooth(name, light) {
  const { position, normal } = built.shapes[name].geometry.attributes,
    P = position.array,
    N = normal.array,
    reach = name === 'floor' ? 0.42 : name === 'paint' ? 0.2 : 0.55, // m
    cells = new Map(),
    cell = a => Math.floor(a / reach),
    before = light.slice(),
    bright = i => before[i * 3] + before[i * 3 + 1] + before[i * 3 + 2] + 0.02;
  for (let i = 0; i < position.count; i++) {
    const key = `${cell(P[i * 3])},${cell(P[i * 3 + 1])},${cell(P[i * 3 + 2])}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(i);
  }
  const near = [-1, 0, 1];
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]],
      mean = [0, 0, 0];
    let sum = 0;
    for (const a of near)
      for (const b of near)
        for (const c of near)
          for (const j of cells.get(`${cell(x) + a},${cell(y) + b},${cell(z) + c}`) || []) {
            if (N[i * 3] * N[j * 3] + N[i * 3 + 1] * N[j * 3 + 1] + N[i * 3 + 2] * N[j * 3 + 2] < 0.98) continue; // (faces another way)
            const d = [P[j * 3] - x, P[j * 3 + 1] - y, P[j * 3 + 2] - z];
            if (Math.abs(d[0] * N[i * 3] + d[1] * N[i * 3 + 1] + d[2] * N[i * 3 + 2]) > 0.02) continue; // (behind or in front of this face)
            const far = dot(d, d) / (reach * reach);
            if (far > 1) continue;
            const step = Math.log(bright(j) / bright(i)), // (over an edge of light and shadow less)
              share = (1 - far) * Math.exp(-step * step * 2.2);
            sum += share;
            for (let k = 0; k < 3; k++) mean[k] += share * before[j * 3 + k];
          }
    if (sum) for (let k = 0; k < 3; k++) light[i * 3 + k] = mean[k] / sum;
  }
}

/* ---------- The work, shared by the processor's cores ---------- */
const OFF = 0.012, // m in front of its face that a point's light is measured
  IN = 0.03; // m from the edge of its face: right in the corner of floor and wall the rays would slip out between the two
/* Where the light of each point of a shape is measured: [x, y, z] by its number. */
function measuredAt({ attributes, index }) {
  const { position, normal } = attributes,
    middle = new Float32Array(position.count * 3), // of the triangles that a point belongs to
    share = new Uint8Array(position.count),
    corners = index ? index.array : Array.from({ length: position.count }, (_, i) => i),
    at = i => [position.getX(i), position.getY(i), position.getZ(i)];
  for (let t = 0; t < corners.length; t += 3) {
    const three = [corners[t], corners[t + 1], corners[t + 2]],
      [p, q, r] = three.map(at);
    for (const i of three) {
      share[i]++;
      for (let a = 0; a < 3; a++) middle[i * 3 + a] += (p[a] + q[a] + r[a]) / 3;
    }
  }
  return i => {
    const from = at(i),
      face = [normal.getX(i), normal.getY(i), normal.getZ(i)],
      inward = from.map((v, a) => middle[i * 3 + a] / share[i] - v),
      far = Math.hypot(...inward) || 1;
    return from.map((v, a) => v + face[a] * OFF + (inward[a] / far) * Math.min(IN, far * 0.4));
  };
}
if (isMainThread) {
  const workers = Math.min(4, os.cpus().length),
    light = Object.fromEntries(names.map(n => [n, new Float32Array(built.shapes[n].geometry.attributes.position.count * 3)])),
    points = Object.values(light).reduce((sum, l) => sum + l.length / 3, 0);
  console.log(`${points} points, ${solids.length} solids, ${RAYS} rays`);
  let left = workers;
  for (let w = 0; w < workers; w++)
    new Worker(__filename, { workerData: { w, workers }, env: process.env }).on('message', list => {
      for (const [name, i, value] of list) light[name].set(value, i * 3);
      if (--left) return;
      const bytes = [];
      for (const name of names) {
        smooth(name, light[name]);
        for (const v of light[name]) bytes.push(Math.min(255, Math.round(Math.sqrt(Math.min(1, v / room.BRIGHTEST)) * 255)));
      }
      fs.writeFileSync(OUT, Buffer.from(bytes));
      console.log(`${path.basename(OUT)}: ${(bytes.length / 1024).toFixed(0)} KB`);
    });
} else {
  const { w, workers } = workerData,
    list = [];
  let n = 0;
  for (const name of names) {
    const { geometry } = built.shapes[name],
      { normal } = geometry.attributes,
      place = measuredAt(geometry);
    for (let i = 0; i < normal.count; i++) {
      if (n++ % workers !== w) continue;
      list.push([name, i, lightAt(place(i), [normal.getX(i), normal.getY(i), normal.getZ(i)])]);
    }
  }
  parentPort.postMessage(list);
}
