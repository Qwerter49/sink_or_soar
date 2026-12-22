/* Ground Horny: the open class keys and the competition.
   SW.OPEN lists the open class cross-country tasks (Lookout). Competition mode ('comp') flies all of them, one task a day, in order.
   After each day everyone's points (you and the other pilots, src/modes/rivals.js) are added to their running totals; the pilot with the
   top score that day launches first the next day, and so on down. The totals are kept on this device until the competition ends.
   Uses: util/util.js, modes/xc.js, ui/menus.js, world/engine-world.js.
   Used by: modes/xc.js, world/worlds/milk-run.js, app/run-state.js, ui/menus.js, ui/scoreboard-ui.js, app/main-loop.js.
*/
(function () {
  'use strict';
  SW.SPORT = ['xc', 'xs2', 'xs3', 'xs4', 'xs5', 'xs6']; // sport class tasks (Lookout;: four more around the valley loop's length). 'xc' = the first, and the only cross-country task elsewhere
  SW.MILK = SW.FEAT.milkRun ? ['milk'] : []; // the milk run: Lookout <-> Henson's Gap on the joined map (src/world/worlds/milk-run.js)
  SW.OPEN = ['xco', 'xcp', 'xcs', 'xcr', 'xct', 'xcn']; // (xs6 / xcn: Henson's only, across the Sequatchie to the far ranges and back) // Sand Mtn + Cloudland, Point Park, Sand Mountain tour, ridge north and south, big triangle
  const load = KEY => {
    try {
      const c = JSON.parse(localStorage.getItem(KEY));
      if (c && Array.isArray(c.days)) return c;
    } catch (e) {
      /* none yet */
    }
    return null;
  };
  const save = (KEY, c) => {
    try {
      localStorage.setItem(KEY, JSON.stringify(c));
    } catch (e) {
      /* private mode: lives for this visit only */
    }
  };
  function mk(KEY, ALL) {
    const LIST = {
      get length() {
        return ALL.filter(k => SW.xc.has(k)).length;
      }
    }; // a world's own tasks only (Lookout has the first five of each class)
    const at = i => ALL.filter(k => SW.xc.has(k))[i];
    // Each world keeps its own competitions (Henson's Gap has its own sport and open competitions); Lookout keeps the old keys.
    const wk = () => SW.menuWorld || (SW.engine && SW.engine.world ? SW.engine.world.key : 'lookout'),
      keyOf = w => (w === 'lookout' ? KEY : `${KEY}.${w}`),
      cache = {};
    const sv = c => save(keyOf(wk()), c);
    const cur = () => {
      const w = wk();
      if (!cache[w]) cache[w] = load(keyOf(w)) || { day: 0, days: [], order: [] };
      return cache[w];
    }; // days: [{ task, rows: [{ name, pts, status }] }], order: launch order for the next day
    let C = null;
    const C2 = {
      get day() {
        C = cur();
        return C.day;
      },
      get days() {
        C = cur();
        return C.days;
      },
      nDays: () => LIST.length,
      taskKey: () => {
        C = cur();
        return at(Math.min(C.day, LIST.length - 1));
      },
      done: () => {
        C = cur();
        return C.day >= LIST.length;
      },
      // Over: every day is flown, or you are out injured. An injury ends your competition; the other pilots' remaining days are worked
      // out at once (src/ui/menus.js simRestOfComp), and a competition saved by an older build in that state reads as over too.
      over: () => {
        C = cur();
        return C.day >= LIST.length || (C.out || []).includes('YOU');
      },
      order: () => {
        C = cur();
        return C.order.slice();
      },
      out: () => {
        C = cur();
        return (C.out || []).slice();
      }, // names out of the competition, injured ('YOU' is you) // names, first to launch first ('YOU' is you); empty on day 1 (you launch first)
      totals() {
        // [{ name, pts }] best first
        C = cur();
        const t = new Map();
        for (const d of C.days) for (const r of d.rows) t.set(r.name, (t.get(r.name) || 0) + r.pts);
        return [...t].map(([name, pts]) => ({ name, pts, you: name === 'YOU' })).sort((a, b) => b.pts - a.pts);
      },
      // rows: the day's results, [{ name, pts, status, you }]. Adds them and sets tomorrow's launch order (top score first).
      recordDay(rows) {
        if (C2.done()) return;
        C = cur();
        C.days.push({ task: C2.taskKey(), rows: rows.map(r => ({ name: r.name, pts: Math.round(r.pts), status: r.status || '' })) });
        C.out = [...new Set([...(C.out || []), ...rows.filter(r => r.out).map(r => r.name)])]; // injured: out for the rest of the competition
        C.order = rows
          .slice()
          .sort((a, b) => b.pts - a.pts)
          .map(r => r.name);
        C.day++;
        sv(C);
        try {
          localStorage.setItem('comp.last', `${wk()}:${KEY.includes('sport') ? 'sport' : 'open'}`);
        } catch (e) {
          /* private mode */
        } // (Build 463: the one flown last, for CONTINUE COMP on the home page)
      },
      // The wind is the day's own: 75% Weak or Medium, 25% None or High, rolled when the day is first flown and kept for it.
      wind() {
        C = cur();
        C.winds = C.winds || [];
        if (C.winds[C.day] == null) {
          const r = Math.random();
          C.winds[C.day] = r < 0.75 ? (r < 0.375 ? 1 : 2) : r < 0.875 ? 0 : 3;
          sv(C);
        }
        return C.winds[C.day];
      },
      reset() {
        C = cache[wk()] = { day: 0, days: [], order: [], winds: [], out: [] };
        sv(C);
      }
    };
    return C2;
  }
  // Two competitions, each its own five days and totals: 'comp' flies the open class tasks, 'comps' the sport class tasks.
  // The competitions keep the tasks they always flew (Build 464): the south valley tasks (xs7-9, xc7-9, Lookout) are free flights only, so
  // a competition under way keeps its days and its number of days. SOS-150 (random comp tasks) would draw from the whole lists.
  SW.SPORT_COMP = SW.SPORT.slice();
  SW.OPEN_COMP = SW.OPEN.slice();
  SW.SPORT.push('xs7', 'xs8', 'xs9');
  SW.OPEN.push('xc7', 'xc8', 'xc9'); // (three each for sport and open, south down the valley over Cloudland)
  SW.comps = { comp: mk('comp.v1', SW.OPEN_COMP), comps: mk('comp.sport.v1', SW.SPORT_COMP) };
  Object.defineProperty(SW, 'comp', {
    get() {
      return SW.comps[typeof mode !== 'undefined' && mode === 'comps' ? 'comps' : 'comp'];
    }
  }); // the one being flown
})();
