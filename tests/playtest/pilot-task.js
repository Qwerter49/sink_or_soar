/* A simple pilot for cross-country tasks over mountains, in Node: it shows that a task can be flown. How it decides, and what it does not do, is
   in the header of tests/jungfrau-tasks.cjs, which it was written for. It works on every map whose thermals are worlds/jungfrau-thermals.js.
   PLAN: the numbers it counts on. flyTask: its text runs in the game's page (H.run), so it uses nothing of this file; returns a JSON string.
   Used by: tests/jungfrau-tasks.cjs, rio-task.cjs, valle-tasks.cjs, dolomites-tasks.cjs. */
'use strict';
const PLAN = {
  glide: 0.75, // of the glider's best glide: what the pilot counts on in still air, with sink on the way
  clear: 120, // m over the ground on the way and at a turnpoint
  intoThermal: 110, // m over the ground where a thermal starts, at the least, to go to it
  spare: 150, // m more than the cautious glide needs: with this much in hand a climb is left for the turnpoint
  works: 240, // s: a thermal is gone to when it works on arrival and for this long after
  top: 170, // m under a thermal's top: the climb ends here (under a cloud the game's own thermal ride ends 150 to 250 m under base)
  short: 10, // m nearer that a thermal has to be for each metre more that its top lacks for the turnpoint
  least: 1.8, // m/s: weaker thermals are not taken
  leave: 0, // m more over a turnpoint, while the height does not do for the rest of the course: what the way on from there to the next lift takes (Rio: 300)
  watch: null, // { x, z }: a place whose nearest pass is told (out.nearest, m)
  low: 60, // m over the ground: turn down the hill
  limit: 4 * 3600 // s of the game: the flight is given up
};

// Runs in the game's page (H.run): one task flown. Returns { ok, why, time, ... }.
function flyTask(site, key, glider, windLevel, PLAN, trace, flight) {
  // This flight's own chance and its own hour on the weather's clock (the thermals' cycles run on it)
  let chance = (flight * 2654435761 + 12345) >>> 0;
  const forIds = Math.random; // (the harness's: it knows the ids that three.js draws for new objects)
  Math.random = () => {
    if (/generateUUID/.test(new Error().stack)) return forIds(); // (so that an object more or less in the game does not change this flight's sky)
    chance = (chance + 0x6d2b79f5) >>> 0;
    let t = chance;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  wind.t = 1e5 * (1 + flight);
  if (!E.world || E.world.key !== site) {
    worldKey = site;
    E.loadWorld(site);
  }
  mode = key;
  store.set('mode', key);
  E.setMode(key);
  applyGlider(glider);
  store.set('windLevel', String(windLevel));
  resetRun();
  state = 'ready';
  startLaunch();
  const X = SW.xc,
    W = E.world,
    h = W.height,
    P = S.pos,
    dt = 1 / 60,
    GL = PLAN.glide * GLIDERS[glider].LD,
    notes = [],
    out = { ok: false, thermals: 0, highest: 0, tags: [] };
  const say = text =>
    trace && notes.push(`${Math.round(elapsed)} s, ${Math.round(P.x)}/${Math.round(P.z)} at ${Math.round(P.y)} m: ${text}`);
  const yaw = () => (axes(), Math.atan2(_f.x, _f.z) / DEG),
    wrap = a => ((a + 540) % 360) - 180,
    steerTo = (x, z, most = 0.5) => (input.roll = clamp(-wrap(Math.atan2(x - P.x, z - P.z) / DEG - yaw()) / 50, -most, most)),
    keyOf = f => `${Math.round(f.x)},${Math.round(f.z)}`,
    core = f => {
      if (f.at) return f.at(P.y, [0, 0]);
      const V = wind.mean(P.y, {});
      return [f.x + V.x * f.lk * (P.y - f.g0), f.z + V.z * f.lk * (P.y - f.g0)];
    };
  // The height a glide from here arrives with at (x, z), or -1 when the ground comes within `clear` m on the way.
  // (the glide is over the ground: against the wind of this height it is flatter by the share of the pilot's 12 m/s that the wind takes)
  const arrive = (x, z, clear) => {
    const d = Math.hypot(x - P.x, z - P.z) || 1,
      V = wind.meanAt(P, {}),
      gl = GL * clamp(1 + (V.x * (x - P.x) + V.z * (z - P.z)) / d / 12, 0.3, 1.4),
      n = Math.max(1, Math.ceil(d / 100));
    for (let i = 1; i <= n; i++) {
      const s = (d * i) / n;
      if (P.y - s / gl < h(P.x + ((x - P.x) * s) / d, P.z + ((z - P.z) * s) / d) + clear) return -1;
    }
    return P.y - d / gl;
  };
  // Where to fly to for turnpoint or goal p: half way into its cylinder on this side, and how clear of the ground it has to be there.
  const aimAt = p => {
    const d = Math.hypot(p.x - P.x, p.z - P.z) || 1,
      k = Math.max(0, 1 - (0.5 * p.r) / d);
    return { x: P.x + (p.x - P.x) * k, z: P.z + (p.z - P.z) * k, clear: p.isGoal ? 40 : PLAN.clear };
  };
  // Every thermal of this flight, as the birds see them (world.rivalThermals lists the ones that work at a time), and whether one works
  // from a time on: a pilot reads that from the clouds and the birds, which this pilot has no eyes for.
  const all = new Map(),
    lists = new Map(),
    at = t => {
      const k = Math.round(t / 30);
      if (!lists.has(k)) lists.set(k, new Set(W.rivalThermals(k * 30).map(keyOf)));
      return lists.get(k);
    },
    works = (f, eta) => {
      for (let s = 0; s <= PLAN.works; s += 60) if (!at(wind.t + eta + s).has(keyOf(f))) return false;
      return true;
    };
  for (let t = 0; t <= 2400; t += 60)
    for (const g of W.rivalThermals(wind.t + t)) if (!all.has(keyOf(g)) || all.get(keyOf(g)).w < g.w) all.set(keyOf(g), { ...g });
  // The height that the rest of the course takes from here on the cautious glide: enough to come over each turnpoint that is left
  // clear of its ground, and into goal.
  const restNeeds = () => {
    let d = 0,
      x = P.x,
      z = P.z,
      need = 0;
    for (const p of X.points.slice(X.next)) {
      d += Math.max(0, Math.hypot(p.x - x, p.z - z) - p.r);
      x = p.x;
      z = p.z;
      need = Math.max(need, h(x, z) + PLAN.clear + d / GL);
    }
    return need;
  };
  let phase = 'go', // 'go' to dest, 'to' a thermal, 'climb' in it
    dest = null,
    th = null,
    since = 0,
    from = 0,
    stuck = '';
  const skip = new Map(); // thermals left because they gave nothing: not taken again for a while
  function decide() {
    const tgt = X.target();
    if (!tgt) return;
    const ths = W.rivalThermals(wind.t),
      aim = aimAt(tgt);
    if (phase === 'climb' || phase === 'to') {
      const f = ths.find(g => keyOf(g) === keyOf(th));
      if (!f && phase === 'to' && works(th, Math.hypot(th.x - P.x, th.z - P.z) / 11)) return; // (it starts before the pilot is there)
      if (!f) say('the thermal is gone');
      else if (phase === 'to') {
        th = f;
        const [cx, cz] = core(f);
        if (Math.hypot(cx - P.x, cz - P.z) < 0.5 * f.r) {
          phase = 'climb';
          since = elapsed;
          from = P.y;
          out.thermals++;
          say(`in the thermal (${f.w.toFixed(1)} m/s)`);
        }
        return;
      } else if (P.y >= f.top - PLAN.top) say('at the top');
      else if (P.y >= restNeeds() && arrive(aim.x, aim.z, aim.clear + PLAN.spare) >= 0) say('high enough for the rest of the course');
      else if (elapsed - since > 90 && P.y < from + 20) {
        skip.set(keyOf(f), elapsed + 300);
        say('no climb here');
      } else {
        th = f;
        if (elapsed - since > 90) {
          since = elapsed;
          from = P.y;
        }
        return;
      }
      phase = 'go';
    }
    const leave = tgt.isGoal || !PLAN.leave || P.y >= restNeeds() ? 0 : PLAN.leave;
    if (arrive(aim.x, aim.z, aim.clear) >= (leave && h(aim.x, aim.z) + aim.clear + leave)) {
      if (dest !== tgt) say(`gliding to ${tgt.name}`);
      dest = tgt;
      return;
    }
    // A thermal: one that can be reached, the smallest detour first, stronger ones a little sooner
    let best = null,
      score = 1e12;
    let wait = null,
      nearest = 1e12;
    for (const f of all.values()) {
      if (f.w < PLAN.least || f.top - PLAN.top < P.y + 150 || (skip.get(keyOf(f)) || 0) > elapsed) continue;
      const [cx, cz] = core(f),
        y = arrive(cx, cz, PLAN.clear * 0.5),
        off = Math.hypot(cx - P.x, cz - P.z);
      if (y < f.g0 + PLAN.intoThermal) continue;
      if (!works(f, off / 11)) {
        if (off < nearest) {
          nearest = off;
          wait = f;
        }
        continue;
      }
      // what its top lacks for a glide from it to the turnpoint (the next thermal on the way may make it up: it counts, but does not rule it out)
      const on = Math.hypot(tgt.x - cx, tgt.z - cz),
        lacks = Math.max(0, h(aim.x, aim.z) + aim.clear + leave + on / GL - (f.top - PLAN.top)),
        s = lacks > 0 ? 1e6 + PLAN.short * lacks + off : off + on - 300 * f.w; // one that gets the pilot to the turnpoint before any that does not
      if (s < score) {
        score = s;
        best = f;
      }
    }
    if (best) {
      th = best;
      phase = 'to';
      stuck = '';
      say(`to a thermal ${Math.round(Math.hypot(best.x - P.x, best.z - P.z))} m off, from ${Math.round(best.g0)} m`);
    } else if (wait) {
      // none works: over to the nearest one that will, and round over it till something does
      if (dest !== wait) say(`waiting over a thermal ${Math.round(nearest)} m off, from ${Math.round(wait.g0)} m`);
      dest = wait;
    } else {
      if (!stuck) say(`no thermal in reach: gliding on to ${tgt.name}`);
      stuck = `no thermal in reach from ${Math.round(P.x)}/${Math.round(P.z)} at ${Math.round(P.y)} m on the way to ${tgt.name}`;
      dest = tgt;
    }
  }
  let next = 0,
    tagged = 0;
  while (elapsed < PLAN.limit) {
    elapsed += dt;
    wind.t += dt;
    E.update(dt, 0);
    updateLaunchWind(dt);
    updateVG(dt);
    if (state === 'launch') {
      input.pitch = clamp(0.12 + S.lA / 12, -1, 1);
      input.roll = clamp(-S.lB / 10, -1, 1);
      stepLaunch(dt);
      continue;
    }
    if (state !== 'flying') {
      out.why = `launch: ${state} ${crashCause || ''}`;
      break;
    }
    if (elapsed >= next) {
      next = elapsed + 0.5;
      if (S.airT > 6) decide();
    }
    input.pitch = phase === 'climb' ? 0 : 0.15;
    if (phase === 'climb') {
      const [cx, cz] = core(th);
      if (Math.hypot(cx - P.x, cz - P.z) > 0.3 * th.r) steerTo(cx, cz, 0.6);
      else input.roll = 0.35;
    } else if (phase === 'to') steerTo(...core(th));
    else if (dest && !dest.r) steerTo(dest.x, dest.z);
    else if (dest) steerTo(aimAt(dest).x, aimAt(dest).z);
    else input.roll = 0;
    // Low over a slope, and not at the landing field: down the hill
    if (S.agl < PLAN.low && S.airT > 6 && !(dest && dest.isGoal && Math.hypot(dest.x - P.x, dest.z - P.z) < 1500)) {
      const gx = h(P.x + 30, P.z) - h(P.x - 30, P.z),
        gz = h(P.x, P.z + 30) - h(P.x, P.z - 30);
      if (Math.hypot(gx, gz) > 6) steerTo(P.x - gx * 50, P.z - gz * 50, 0.7);
    }
    step(dt);
    out.highest = Math.max(out.highest, P.y);
    if (PLAN.watch) out.nearest = Math.min(out.nearest ?? 1e9, Math.hypot(P.x - PLAN.watch.x, P.z - PLAN.watch.z));
    if (measureProx() < 0) {
      out.why = `on the ground (${S.proxKind || 'ground'}) at ${Math.round(P.x)}/${Math.round(P.z)}, ${Math.round(P.y)} m, with ${X.next} of ${X.points.length} points done${stuck ? '; ' + stuck : ''}`;
      break;
    }
    updateScore(dt);
    updateXC();
    if (X.next > tagged || X.reachedGoal) {
      tagged = X.next;
      const p = X.points[X.reachedGoal ? X.points.length - 1 : X.next - 1];
      out.tags.push(
        `${p.name} at ${Math.round(P.y)} m (${Math.round(P.y - h(P.x, P.z))} m over the ground) after ${Math.round(elapsed / 60)} min`
      );
      say(`tagged ${p.name}`);
      dest = null;
      if (phase !== 'climb') phase = 'go';
      next = 0;
    }
    if (X.reachedGoal) {
      out.ok = true;
      out.time = X.goalTime;
      break;
    }
  }
  if (!out.ok && !out.why)
    out.why = `still flying after ${Math.round(elapsed / 60)} min, with ${X.next} of ${X.points.length} points done${stuck ? '; ' + stuck : ''}`;
  return JSON.stringify({ ...out, name: X.task.name, km: X.total / 1000, ref: X.task.ref, min: elapsed / 60, notes });
}
module.exports = { PLAN, flyTask };
