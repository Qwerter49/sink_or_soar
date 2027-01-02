/* Runs inside the game: places to crash at, and a flight into them. Used by crash-fall.cjs (here) and tests/crash-fall.cjs. */
globalThis.crashPlaces = (() => {
  // The highest steep wall within 900 m of the launch: where it stands and the way out from it, level
  function wall() {
    const s = E.world.start,
      far = 7;
    let best = null;
    for (let x = s.x - 900; x <= s.x + 900; x += 15)
      for (let z = s.z - 900; z <= s.z + 900; z += 15) {
        const g = E.groundAt(x, z);
        for (let i = 0; i < 8; i++) {
          const dx = Math.cos((i * Math.PI) / 4),
            dz = Math.sin((i * Math.PI) / 4),
            drop = g - E.groundAt(x + dx * far, z + dz * far);
          if (drop < 12 || (best && drop <= best.drop)) continue;
          // (room to fly up to it)
          const open = [25, 45].every(f => {
            const p = new THREE.Vector3(x + dx * f, g - drop / 2, z + dz * f);
            return E.groundAt(p.x, p.z) < p.y - 12 && E.treeClear(p) > 9 && E.boxClear(p) > 9;
          });
          if (open) best = { x, z, g, dx, dz, drop };
        }
      }
    return best;
  }
  // Put the glider in the air at p, flying the level way d, at v m/s
  function put(p, d, v) {
    resetPilot();
    state = 'flying';
    S.airT = 30;
    S.pos.copy(p);
    S.v = v;
    setAttitude(-0.1, Math.atan2(-d.x, -d.z), 0);
    S.vdir.copy(d).normalize();
    S.vel.copy(S.vdir).multiplyScalar(v);
    return { x: p.x, y: p.y, z: p.z };
  }
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  function fly(hit, v) {
    if (hit === 'tree' || hit === 'house') {
      const s = E.world.start,
        clear = hit === 'tree' ? E.treeClear : E.boxClear;
      for (let far = 60; far < 2500; far += 10)
        for (let a = 0; a < 6.28; a += 0.1) {
          const x = s.x + Math.sin(a) * far,
            z = s.z + Math.cos(a) * far,
            p = V(x, E.groundAt(x, z) + (hit === 'tree' ? 15 : 6), z);
          if (clear(p) > 0 || E.groundAt(x + 30, z) > p.y - 4) continue;
          const from = V(x + 30, p.y + 3, z);
          if (E.treeClear(from) > 8 && E.boxClear(from) > 8 && E.groundAt(from.x, z) < from.y - 5) return put(from, V(-1, 0, 0), v);
        }
      return null;
    }
    const w = wall();
    if (!w) return null;
    const out = V(w.dx, 0, w.dz),
      y = hit === 'top' ? w.g - 1 : w.g - w.drop / 2 + 3;
    if (hit === 'wing')
      return put(
        V(w.x + w.dx * 16, y, w.z + w.dz * 16).addScaledVector(V(-w.dz, 0, w.dx), -25),
        V(-w.dz, 0, w.dx).addScaledVector(out, -0.6),
        v
      );
    const far = hit === 'hard' ? 14 : 35; // (the air slows a fast glider soon)
    return put(V(w.x + w.dx * far, y + 2, w.z + w.dz * far), out.multiplyScalar(-1), hit === 'hard' ? Math.max(27, v) : v);
  }
  return { fly, wall };
})();
