/* The cross-country tasks of the Florida map (src/world/worlds/florida.js, TASKS; docs/FLORIDA.md, "The tasks"): each is flown in Node from
   the tow through its turnpoints into goal by a simple pilot of this file's own, to show that it can be flown: that the thermals reach the
   cloud base, that the next one is within a glide, also over the Green Swamp and between the lakes.
   The pilot (flyTask): it holds behind the tug to 2,500 ft. Then it glides straight at the next turnpoint while a cautious glide (PLAN) gets it
   there clear of the ground. Else it goes to the working thermal that is the smallest detour and can be reached (low down the nearest), circles in it to TOP m
   under cloud base, and looks again. The flight ends in goal, on the ground, or at the time limit.
   It is no test of how the game feels, and a player flies a task faster: the pilot climbs to the top of every thermal it takes.
   Run: node tests/florida-tasks.cjs                        every task (sport class on the Falcon and the Sport 3, open class on the
                                                            Litespeed RX), each in a process of its own, at most three at a time;
                                                            one that lands out is flown again on another day
        node tests/florida-tasks.cjs xco rx                 one task, one glider (- for all)
        ... --wind 2                                        the wind level, 0 none .. 4 very strong (1 unless given)
        ... --day 3                                         another day: other thermals (1 unless given)
        ... --trace                                         every decision the pilot takes
   Ends with code 1 when a task is not flown into goal.
   Uses: tests/harness.cjs. */
'use strict';
global.SW_FEATURES = { florida: true, aerotow: true }; // (the map is behind a DEV switch: docs/DEV-ONLY.md)
const DAY = process.argv.indexOf('--day'),
  H = require('./harness.cjs')(undefined, DAY > 0 ? +process.argv[DAY + 1] : 1, true);
H.errors.forEach(e => console.error('LOAD ERROR', e));

const args = process.argv.slice(2),
  flag = name => (args.includes(name) ? args[args.indexOf(name) + 1] : null),
  plain = args.filter((a, i) => !a.startsWith('--') && !(args[i - 1] || '').match(/^--(wind|day)/)),
  [taskArg, gliderArg] = plain.map(a => (a === '-' ? null : a));
const PLAN = {
  glide: 0.7, // of the glider's best glide: what the pilot counts on, with sink and a headwind on the way
  low: 900, // m over the ground: from here down the nearest thermal is the best one
  far: 5000, // m: a thermal further off is likely gone when the pilot gets there
  clear: 120, // m over the ground on the way and at a turnpoint
  intoThermal: 150, // m over the ground where a thermal starts, at the least, to go to it
  top: 200, // m under cloud base: the climb ends here (the game's own thermal ride ends 150 to 250 m under it)
  least: 1.8, // m/s: weaker thermals are not taken
  limit: 5 * 3600 // s of the game: the flight is given up
};

// Runs in the game's page (H.run): one task flown. Returns { ok, why, time, ... }.
function flyTask(site, key, glider, windLevel, PLAN, trace) {
  if (!E.world || E.world.key !== site) {
    worldKey = site;
    E.loadWorld(site);
  }
  mode = key;
  store.set('mode', key);
  E.setMode(key);
  applyGlider(glider);
  store.set('windLevel', String(windLevel));
  beginCountdown();
  launchTap();
  const X = SW.xc,
    W = E.world,
    h = W.height,
    P = S.pos,
    dt = 1 / 60,
    top = W.cloudBase - PLAN.top,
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
      const V = wind.mean(P.y, {});
      return [f.x + V.x * f.lk * (P.y - f.g0), f.z + V.z * f.lk * (P.y - f.g0)];
    };
  // The height a glide from here arrives with at (x, z), or -1 when the ground comes within `clear` m on the way.
  const arrive = (x, z, clear) => {
    const d = Math.hypot(x - P.x, z - P.z),
      n = Math.max(1, Math.ceil(d / 100));
    for (let i = 1; i <= n; i++) {
      const s = (d * i) / n;
      if (P.y - s / GL < h(P.x + ((x - P.x) * s) / d, P.z + ((z - P.z) * s) / d) + clear) return -1;
    }
    return P.y - d / GL;
  };
  // Where to fly to for turnpoint or goal p: half way into its cylinder on this side, and how clear of the ground it has to be there.
  const aimAt = p => {
    const d = Math.hypot(p.x - P.x, p.z - P.z) || 1,
      k = Math.max(0, 1 - (0.5 * p.r) / d);
    return { x: P.x + (p.x - P.x) * k, z: P.z + (p.z - P.z) * k, clear: p.isGoal ? 40 : PLAN.clear };
  };
  let phase = 'go', // 'go' to dest, 'to' a thermal, 'climb' in it
    dest = null,
    th = null,
    since = 0,
    from = 0,
    stuck = '';
  const skip = new Map(); // thermals left because they gave nothing: not taken again for a while
  /* The thermal to go to: one that can be reached, young enough to last (its cloud still builds) or close by. High up the smallest detour and
     the strongest climb, low the nearest. */
  function pick(tgt) {
    if (top < P.y + 150) return null;
    const low = P.y - h(P.x, P.z) < PLAN.low;
    let best = null,
      score = 1e12;
    for (const f of W.rivalThermals(wind.t)) {
      if (f.w < (low ? PLAN.least : PLAN.least + 0.8) || (skip.get(keyOf(f)) || 0) > elapsed) continue;
      const [cx, cz] = core(f),
        d = Math.hypot(cx - P.x, cz - P.z);
      if (d > PLAN.far || (f.young < 0.2 && d > 1500) || arrive(cx, cz, PLAN.clear) < f.g0 + PLAN.intoThermal) continue;
      const s = d * (low ? 2 : 0.5) + Math.hypot(tgt.x - cx, tgt.z - cz) - 500 * f.w - 600 * f.young;
      if (s < score) {
        score = s;
        best = f;
      }
    }
    return best;
  }
  function decide() {
    const tgt = X.target();
    if (!tgt) return;
    const ths = W.rivalThermals(wind.t),
      aim = aimAt(tgt);
    if (phase === 'climb' || phase === 'to') {
      const f = ths.find(g => keyOf(g) === keyOf(th));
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
        // (on the way it takes a better one that comes into reach)
        const other = Math.hypot(cx - P.x, cz - P.z) > 900 && phase === 'to' && pick(tgt);
        if (other && keyOf(other) !== keyOf(th)) {
          th = other;
          say(`a better one ${Math.round(Math.hypot(th.x - P.x, th.z - P.z))} m off`);
        }
        return;
      } else if (P.y >= Math.min(top, f.top - 60)) say('at the top');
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
    if (arrive(aim.x, aim.z, aim.clear) >= 0) {
      if (dest !== tgt) say(`gliding to ${tgt.name}`);
      dest = tgt;
      return;
    }
    const best = pick(tgt);
    if (best) {
      th = best;
      phase = 'to';
      stuck = '';
      say(`to a thermal ${Math.round(Math.hypot(best.x - P.x, best.z - P.z))} m off, from ${Math.round(best.g0)} m`);
    } else {
      if (!stuck) say(`no thermal in reach: gliding on to ${tgt.name}`);
      stuck = `no thermal in reach from ${Math.round(P.x)}/${Math.round(P.z)} at ${Math.round(P.y)} m on the way to ${tgt.name}`;
      dest = tgt;
    }
  }
  let next = 0,
    tagged = 0;
  const A = SW.aerotow.state;
  while (elapsed < PLAN.limit) {
    if (state !== 'flying') {
      out.why = `${state} ${crashCause || ''} at ${Math.round(P.x)}/${Math.round(P.z)}, ${Math.round(P.y)} m, with ${X.next} of ${X.points.length} points done${stuck ? '; ' + stuck : ''}`;
      break;
    }
    if (SW.aerotow.on()) {
      input.roll = clamp(-A.bank * 3 - A.x * 0.08, -1, 1);
      input.pitch = A.phase === 'roll' ? 0 : clamp(A.y * 0.3, -1, 1);
      flyStep(dt, 0);
      continue;
    }
    if (elapsed >= next) {
      next = elapsed + 0.5;
      decide();
    }
    input.pitch = phase === 'climb' ? 0 : 0.35;
    if (phase === 'climb') {
      const [cx, cz] = core(th);
      if (Math.hypot(cx - P.x, cz - P.z) > 0.3 * th.r) steerTo(cx, cz, 0.6);
      else input.roll = 0.35;
    } else if (phase === 'to') steerTo(...core(th));
    else if (dest) steerTo(aimAt(dest).x, aimAt(dest).z);
    else input.roll = 0;
    flyStep(dt, 0);
    out.highest = Math.max(out.highest, P.y);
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

if (!taskArg) {
  // Every task and glider, in processes of their own
  const { spawn } = require('child_process'),
    SPORT = JSON.parse(H.run('JSON.stringify(SW.SPORT)')),
    keys = JSON.parse(H.run(`JSON.stringify(Object.keys(SW.worlds.paradise.xcTasks || SW.florida.TASKS))`)),
    jobs = keys.flatMap(k => (gliderArg ? [gliderArg] : SPORT.includes(k) ? ['falcon', 'sport'] : ['rx']).map(g => [k, g, '1']));
  let bad = 0,
    busy = 0;
  const more = () => {
    if (!jobs.length) return busy || process.exit(bad ? 1 : 0);
    busy++;
    const [task, glider, day] = jobs.shift();
    spawn(process.execPath, [__filename, task, glider, '--day', day, ...args.filter(a => !plain.includes(a))], { stdio: 'inherit' }).on(
      'exit',
      c => {
        busy--;
        // (anybody can land out once: another day decides)
        if (c && day === '1') jobs.push([task, glider, '2']);
        else if (c) bad++;
        more();
      }
    );
  };
  for (let i = 0; i < 3; i++) more();
} else {
  let r;
  const glider = gliderArg || 'rx',
    wind = flag('--wind') || '1';
  H.run(`readInput = () => {}; worldKey = 'paradise'; E.loadWorld('paradise');`);
  try {
    r = JSON.parse(
      H.run(`(${flyTask})('paradise', '${taskArg}', '${glider}', ${wind}, ${JSON.stringify(PLAN)}, ${args.includes('--trace')})`)
    );
  } catch (e) {
    r = { ok: false, why: 'exception: ' + e.stack.slice(0, 600), tags: [], notes: [] };
  }
  const what = `${taskArg} "${r.name}" (${(r.km || 0).toFixed(1)} km) on the ${glider}, wind ${wind}`;
  console.log(
    [
      ...r.notes.map(n => '      ' + n),
      r.ok
        ? `ok   ${what}: goal in ${Math.round(r.time / 60)} min of the race (a good time is ${Math.round(r.ref / 60)}), ${r.thermals} thermals, up to ${Math.round(r.highest)} m`
        : `FAIL ${what}: ${r.why}; ${r.thermals} thermals, up to ${Math.round(r.highest || 0)} m`,
      ...r.tags.map(t => '       ' + t)
    ].join('\n')
  );
  process.exit(r.ok ? 0 : 1);
}
