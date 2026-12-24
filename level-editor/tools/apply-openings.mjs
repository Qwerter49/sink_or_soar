/* The small openings site-edits.js needs in the engine. Safe to run twice; stops loudly if the engine moved on.
   node tools/apply-openings.mjs <game folder> */
import fs from 'node:fs'; import path from 'node:path';
export const OPENINGS = [
  ['src/world/engine-world.js', "  E.slopeAt = (x, z) => slopeAt(x, z);\n", "  // Site edits (site-edits.js): the loaded site's own grids and lists, live.\n  E.siteParts = () => ({ NEAR, MID, FAR, group: worldGroup, gateGroup, mount, tiles, boxes, hashBoxes, trees, treeHash, treeTiles, cableSegs, TREE_CELL, treeH });\n", 'siteParts'],
  ['src/world/engine-world.js', "  function setMode(m) { mode = m;", "  // Site edits: swap the race's gates for another list (or stand the same ones on changed ground).\n  E.setGates = defs => { if (gateGroup) worldGroup.remove(gateGroup); let k = 0; for (const b of boxes) if (!b.gate) boxes[k++] = b; boxes.length = k; buildGates(defs); hashBoxes(); E.gates = gates; };\n", 'E.setGates', 'before'],
  ['src/world/terrain-tiles.js', "    return {\n      settle,", "    // Site edits: rebuild the tiles over changed ground ([x0, z0, x1, z1] areas), each in place.\n    function dirty(rects) {\n      for (const t of [...cache.values()]) {\n        const s = sizeOf(t.L), x0 = T.x0 + t.ix * s, z0 = T.z0 + t.iz * s, m = s / N;\n        if (!rects.some(r => r[0] <= x0 + s + m && r[2] >= x0 - m && r[1] <= z0 + s + m && r[3] >= z0 - m)) continue;\n        group.remove(t.mesh); t.mesh.geometry.dispose(); cache.delete(key(t.L, t.ix, t.iz)); build(t.L, t.ix, t.iz);\n      }\n      pickTiles();\n    }\n", 'function dirty(rects)', 'before'],
  ['src/world/terrain-tiles.js', "      settle, //", "      dirty,\n", '      dirty,\n', 'before'],
  ['src/world/terrain-tiles.js', "      mesh.matrixAutoUpdate = false;", " mesh.userData.sys = true;", 'userData.sys'],
  ['src/world/canopy.js', "    update(true);\n    api.onUpdate(() => update(false));\n", "    // Site edits: redo the canopy over changed ground or forest; mat: the level editor can hide the woods.\n    SW.canopyEd = { mat, dirty(rects) {\n      for (const S of subs) {\n        if (!rects.some(r => r[0] <= S.x0 + SUB && r[2] >= S.x0 && r[1] <= S.z0 + SUB && r[3] >= S.z0)) continue;\n        if (job && job.S === S) job = null;\n        const l = S.lod; for (const k of ['near', 'mid']) { if (S[k]) S[k].dispose(); S[k] = undefined; }\n        if (l) { S[l] = runAll(buildTile(S.x0, S.z0, SUB, l === 'near' ? 8 : 25)); show(S, l); }\n      }\n    } };\n", 'SW.canopyEd'],
  ['src/world/canopy.js', "S.mesh = new THREE.Mesh(g, mat);", " S.mesh.userData.sys = true;", 'S.mesh.userData.sys'],
];
export function apply(root) {
  for (const [f, anchor, add, mark, where] of OPENINGS) {
    const p = path.join(root, f); let s = fs.readFileSync(p, 'utf8'); if (s.includes(mark)) continue;
    if (s.split(anchor).length !== 2) throw new Error(`${f}: cannot find the spot for "${mark}" (the engine changed there)`);
    s = where === 'before' ? s.replace(anchor, () => add + anchor) : s.replace(anchor, () => anchor + add); fs.writeFileSync(p, s);
  }
}
if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) { apply(process.argv[2]); console.log('openings in place'); }
