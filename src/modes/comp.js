/* Cross-country task keys and the competitions.
   SW.SPORT and SW.OPEN list the sport and open class cross-country tasks; each site (Lookout, Henson's Gap) defines its own course for each
   key it has (world.xcTasks), so the same key can be a different course at each site. A competition flies one task a day, in order. After
   each day everyone's points (you and the other pilots, src/modes/rivals.js) are added to their running totals; the pilot with the top
   score that day launches first the next day, and so on down. The totals are kept on this device until the competition ends.

   Three kinds of competition, picked on the competition page (src/ui/menus.js):
     t5   5 days at one site: the first five tasks of the class there.
     t7   7 days at one site: seven tasks of the class there (each site has a few more; COMP_TASKS says which seven fly).
     t14  14 days: Lookout's seven, then Henson's Gap's seven. The site changes after day 7 (menus.js switches it before day 8 launches).
   Each kind, class and (for t5 and t7) site keeps its own saved competition, so several can be under way at once.

   To change which tasks a competition flies, edit COMP_TASKS below. A competition already under way keeps the tasks it started with
   (they are saved with it), so an edit only reaches new competitions.

   Saved on this device (localStorage), one key per competition:
     t5   comp.v1 / comp.sport.v1 (open / sport), with '.hensons' added at Henson's Gap (the keys older builds used)
     t7   comp7.open.v1.<site> / comp7.sport.v1.<site>
     t14  comp14.open.v1 / comp14.sport.v1
   Each holds { day, days: [{ task, w, rows }], order, winds, out, tasks: [[site, key], ...] }. comp.last names the one flown last
   ('<kind>:<site or both>:<class>'; older builds wrote '<site>:<class>', read as a 5-day one).
   Uses: util/util.js, modes/xc.js, ui/menus.js, world/engine-world.js.
   Used by: modes/xc.js, app/run-state.js, ui/menus.js, ui/scoreboard-ui.js, app/main-loop.js.
*/
(function () {
  'use strict';
  SW.SPORT = ['xc', 'xs2', 'xs3', 'xs4', 'xs5', 'xs6']; // sport class tasks. 'xc' = the first, and the only cross-country task elsewhere
  SW.OPEN = ['xco', 'xcp', 'xcs', 'xcr', 'xct', 'xcn']; // open class tasks (xs6 / xcn: Henson's only)

  // The task lists older builds flew in the competition (5 days at Lookout, 6 at Henson's Gap). Only a competition saved by an older build
  // without its own task list reads these; the menus also use them to check that a site has competitions at all (run-state.js modeOK).
  SW.SPORT_COMP = SW.SPORT.slice();
  SW.OPEN_COMP = SW.OPEN.slice();
  SW.SPORT.push('xs7', 'xs8', 'xs9'); // Lookout: three south down the valley over Cloudland. Henson's: xs7 only (Dunlap and back)
  SW.OPEN.push('xc7', 'xc8', 'xc9'); // Lookout: three south down the valley. Henson's: xc7 only (south brow and far rim)

  SW.COMP_SITES = ['lookout', 'hensons'];
  SW.COMP_KINDS = {
    t5: { days: 5, name: '5 days', sub: 'one site, five tasks' },
    t7: { days: 7, name: '7 days', sub: 'one site, seven tasks' },
    t14: { days: 14, name: '14 days', sub: 'Lookout, then Henson\u2019s' }
  };
  /* Which tasks each competition flies, in flying order, per kind, site and class.
     The 7-day lists leave one task of each class out at Lookout (it has eight), picked by comparing all of them (Dec 22): the other
     pilots' goal rate over four winds, how much of the course has usable lift near the line, the longest stretch without it, and how much
     it repeats other courses. Left out: sport xs9 (Cloudland + Sand: least lift near the line, a 4.5 km dead stretch in calm air, and
     the fewest pilots in goal after xs8) and open xc8 (South valley + Sand: least lift, the longest dead stretch, about as few in goal as
     xc7). Both still fly in Custom flight. The 14-day competition is Lookout's 7-day list, then Henson's Gap's. */
  const FIVE = { sport: ['xc', 'xs2', 'xs3', 'xs4', 'xs5'], open: ['xco', 'xcp', 'xcs', 'xcr', 'xct'] };
  const COMP_TASKS = {
    t5: { lookout: FIVE, hensons: FIVE },
    t7: {
      lookout: { sport: ['xc', 'xs2', 'xs3', 'xs4', 'xs5', 'xs7', 'xs8'], open: ['xco', 'xcp', 'xcs', 'xcr', 'xct', 'xc7', 'xc9'] },
      hensons: { sport: ['xc', 'xs2', 'xs3', 'xs4', 'xs5', 'xs6', 'xs7'], open: ['xco', 'xcp', 'xcs', 'xcr', 'xct', 'xcn', 'xc7'] }
    }
  };
  SW.COMP_TASKS = COMP_TASKS;

  // A site's own tasks (world.xcTasks), so a list never names a course the site does not have.
  const siteHas = (w, k) => {
    const t = SW.worlds[w] && SW.worlds[w].xcTasks;
    return !t || !!t[k];
  };
  // The [site, key] pairs a new competition of this kind flies.
  function freshTasks(kind, cls, site) {
    const own = inCareer() && SW.career.compTasks();
    if (own) return own; // (a comp of the Tour: modes/tour.js)
    const at = w => (COMP_TASKS[kind === 't14' ? 't7' : kind][w] || {})[cls] || [];
    const sites = kind === 't14' ? SW.COMP_SITES : [site];
    return sites.flatMap(w =>
      at(w)
        .filter(k => siteHas(w, k))
        .map(k => [w, k])
    );
  }
  // A 5-day competition saved by an older build has no task list: it flies what those builds flew (5 days at Lookout, 6 at Henson's).
  const legacyTasks = (cls, site) =>
    (cls === 'open' ? SW.OPEN_COMP : SW.SPORT_COMP).filter(k => siteHas(site, k) && SW.worlds[site]).map(k => [site, k]);

  // This device's storage; where the browser blocks it (private mode) nothing is read and a competition lives for this visit only.
  const read = key => {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  };
  const write = (key, text) => {
    try {
      localStorage.setItem(key, text);
    } catch (e) {
      SW.saveRoom.make(key, text, e); // (or private mode: nothing is saved)
    }
  };
  // A saved competition, or null.
  const load = KEY => {
    try {
      const c = JSON.parse(read(KEY));
      return c && Array.isArray(c.days) ? c : null;
    } catch (e) {
      return null;
    }
  };
  // A competition of career mode (src/modes/career.js) keeps a save of its own: a comp of the Tour (modes/tour.js), or 5 days at Lookout
  const inCareer = () => !!(SW.career && SW.career.comp());
  const storageKey = (kind, cls, site) =>
    inCareer()
      ? `career.comp.${cls}.v1`
      : kind === 't14'
        ? `comp14.${cls}.v1`
        : kind === 't7'
          ? `comp7.${cls}.v1.${site}`
          : `${cls === 'sport' ? 'comp.sport.v1' : 'comp.v1'}${site === 'lookout' ? '' : '.' + site}`;

  /* Recovery days: after a crash in a competition a pilot misses the next days, then flies again.
     tube: a broken tube (a snapped base tube or downtube, or the whole control frame), repaired overnight. injury: hurt in the crash.
     A totaled glider puts the pilot out for good. When more than one applies, the longest counts. Missed days score nothing. */
  const RECOVERY_DAYS = (SW.RECOVERY_DAYS = { tube: 1, injury: 3 });
  // A pilot's day: injured? and the crash tier (src/render/crash-fx.js: 1 a snapped tube, 2 the control frame, 3 the glider totaled).
  // Returns what it costs them: { out: true } for good, or { miss: days, why }, or {} for nothing.
  SW.recoveryOf = (injured, tier) =>
    tier >= 3
      ? { out: true, why: 'totaled' }
      : injured
        ? { miss: RECOVERY_DAYS.injury, why: 'injury' }
        : tier >= 1
          ? { miss: RECOVERY_DAYS.tube, why: 'tube' }
          : {};
  // The status shown for a pilot sitting a day out, by why.
  SW.outStatus = why => (why === 'tube' ? 'OUT (REPAIRS)' : why === 'totaled' ? 'OUT (GLIDER DESTROYED)' : 'OUT (INJURED)');
  // The days (numbered from 1) a pilot sat out so far: their rows with status OUT ... in the days flown.
  const missedDays = (c, name) => c.days.map((d, i) => (d.rows.some(r => r.name === name && r.sat) ? i + 1 : 0)).filter(Boolean);

  /* One competition: kind ('t5', 't7', 't14'), class ('sport', 'open') and site (ignored for 't14'). The same object is returned for the
     same three, so every part of the game reads and writes one copy. */
  const made = {};
  function compOf(kind, cls, site) {
    if (!SW.COMP_KINDS[kind]) kind = 't5';
    if (kind === 't14') site = 'both';
    const KEY = storageKey(kind, cls, site);
    if (made[KEY]) return made[KEY];
    let C = null;
    const blank = () => ({ day: 0, days: [], order: [], winds: [], out: [], back: {}, why: {}, tasks: freshTasks(kind, cls, site) });
    const cur = () => {
      if (!C) {
        C = load(KEY) || blank();
        if (!Array.isArray(C.tasks)) C.tasks = C.days.length && kind === 't5' ? legacyTasks(cls, site) : freshTasks(kind, cls, site);
        C.out = C.out || []; // (a competition saved by an older build: everyone in it injured stays out, as it did then)
        C.back = C.back || {};
        C.why = C.why || {};
        C.winds = C.winds || [];
      }
      return C;
    };
    const sv = () => write(KEY, JSON.stringify(cur()));
    const n = () => cur().tasks.length;
    const task = i => cur().tasks[Math.max(0, Math.min(i, n() - 1))] || [site === 'both' ? 'lookout' : site, 'xc'];
    const api = {
      get day() {
        return cur().day;
      },
      get days() {
        return cur().days;
      },
      nDays: n,
      task, // [site, key] of day i (0 = day 1)
      taskKey: () => task(cur().day)[1], // today's task
      taskWorld: () => task(cur().day)[0], // today's site
      // The site the next launch flies at: today's, or day 1's when this one is over (launching then starts a new one).
      nextWorld: () => (api.over() ? freshTasks(kind, cls, site)[0] || task(0) : task(cur().day))[0],
      done: () => cur().day >= n(),
      // Over: every day is flown, or you are out for good (a totaled glider), or the days you must miss reach the end. The other pilots'
      // remaining days are then worked out at once (src/ui/menus.js simDays), and a competition saved by an older build that ended by
      // an injury reads as over too.
      over: () => cur().day >= n() || cur().out.includes('YOU') || (cur().back.YOU || 0) >= n(),
      order: () => cur().order.slice(), // names, first to launch first ('YOU' is you); empty on day 1 (you launch first)
      // Names not flying today ('YOU' is you): out for good, or still missing days (back on a later day).
      out: () => {
        const c = cur();
        return [...new Set([...c.out, ...Object.keys(c.back).filter(k => c.back[k] > c.day)])];
      },
      outForGood: name => cur().out.includes(name),
      // The day (0 = day 1) a pilot can fly again, if they are missing days now; else 0.
      backOn: name => {
        const c = cur(),
          b = c.back[name] || 0;
        return b > c.day ? b : 0;
      },
      // Why a pilot is out or missing days: 'tube' (repairs), 'injury' or 'totaled' (out for good), or '' (an older build's injury).
      why: name => cur().why[name] || '',
      totals() {
        // [{ name, pts, you }] best first
        const t = new Map();
        for (const d of cur().days) for (const r of d.rows) t.set(r.name, (t.get(r.name) || 0) + r.pts);
        return [...t].map(([name, pts]) => ({ name, pts, you: name === 'YOU' })).sort((a, b) => b.pts - a.pts);
      },
      /* rows: the day's results, [{ name, pts, status, miss, why, out }]. Adds them and sets tomorrow's launch order (top score first).
         miss: days to miss after this one (RECOVERY_DAYS); out: out for good (a totaled glider). A longer miss replaces a shorter one
         still running; they never add up. */
      recordDay(rows) {
        if (api.done()) return;
        const c = cur(),
          [w, k] = task(c.day);
        c.days.push({
          task: k,
          w,
          rows: rows.map(r => ({ name: r.name, pts: Math.round(r.pts), status: r.status || '', ...(r.sat ? { sat: 1 } : {}) }))
        }); // (sat: sat the day out)
        for (const r of rows) {
          if (r.out && !c.out.includes(r.name)) {
            c.out.push(r.name);
            c.why[r.name] = 'totaled';
          } else if (r.miss > 0) {
            const b = c.day + 1 + r.miss;
            if (b > (c.back[r.name] || 0)) {
              c.back[r.name] = b;
              c.why[r.name] = r.why || 'injury';
            }
          }
        }
        c.order = rows
          .slice()
          .sort((a, b) => b.pts - a.pts)
          .map(r => r.name);
        c.day++;
        sv();
        if (!inCareer()) write('comp.last', `${kind}:${site}:${cls}`); // (the one flown last, for CONTINUE COMP on the home page)
      },
      // The wind is the day's own: 75% Weak or Medium, 25% None or High, rolled when the day is first flown and kept for it.
      wind() {
        const c = cur();
        if (c.winds[c.day] == null) {
          const r = Math.random();
          c.winds[c.day] = r < 0.75 ? (r < 0.375 ? 1 : 2) : r < 0.875 ? 0 : 3;
          sv();
        }
        return c.winds[c.day];
      },
      // A new competition from day 1 (RESTART, END, or launching after the last one is over). Its tasks are today's lists.
      reset() {
        C = blank();
        sv();
      },
      // End it: the saved competition is removed, as if it had never been started (END COMP on the home and competition pages).
      end() {
        C = null;
        try {
          localStorage.removeItem(KEY);
        } catch (e) {
          /* private mode */
        }
      },
      // What the menus show: days, how far, your place and points, who leads.
      info() {
        const tot = api.totals(),
          i = tot.findIndex(x => x.you),
          day = cur().day;
        return {
          n: n(),
          day,
          started: day > 0,
          done: n() > 0 && api.over(),
          out: cur().out.includes('YOU'), // out for good (or an older build's injury)
          missed: missedDays(cur(), 'YOU'), // days you missed so far ([day numbers from 1], for the menus' text)
          why: cur().why.YOU || '',
          place: i + 1,
          pts: i >= 0 ? tot[i].pts : 0,
          of: tot.length,
          lead: tot[0] ? [tot[0].name, tot[0].pts] : null
        };
      }
    };
    made[KEY] = api;
    return api;
  }
  SW.compOf = compOf;
  // Career mode's saves were changed from outside (services/career-link.js): its competitions are read again
  SW.compReread = () => {
    for (const KEY of Object.keys(made)) if (KEY.startsWith('career.')) delete made[KEY];
  };

  // comp.last as { kind, site, cls } (older builds saved '<site>:<class>', a 5-day competition), or null.
  SW.compLast = () => {
    const p = (read('comp.last') || '').split(':');
    if (p.length === 2) return { kind: 't5', site: p[0], cls: p[1] };
    return p.length === 3 && SW.COMP_KINDS[p[0]] ? { kind: p[0], site: p[1], cls: p[2] } : null;
  };

  // The kind of competition being flown (picked on the competition page; kept on this device).
  const kindOr5 = k => (SW.COMP_KINDS[k] ? k : 't5');
  Object.defineProperty(SW, 'compKind', {
    get: () => (inCareer() ? 't5' : kindOr5(read('comp.kind'))),
    set: k => write('comp.kind', kindOr5(k))
  });
  // The site whose competition the menus and the flight mean: the one picked in the menu, else the one loaded.
  const wk = () => SW.menuWorld || (SW.engine && SW.engine.world ? SW.engine.world.key : 'lookout');
  // Mode 'comp' flies the open class competition of the kind picked, 'comps' the sport class one, at this site.
  SW.comps = {
    get comp() {
      return compOf(SW.compKind, 'open', wk());
    },
    get comps() {
      return compOf(SW.compKind, 'sport', wk());
    }
  };
  Object.defineProperty(SW, 'comp', {
    get() {
      return SW.comps[typeof mode !== 'undefined' && mode === 'comps' ? 'comps' : 'comp'];
    }
  }); // the one being flown
})();
