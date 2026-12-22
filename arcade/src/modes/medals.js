/* Ground Horny: medals and unlocks. Race medals come from score thresholds per world;
   cross-country medals from how far through the task you got. Medals unlock extra sails.
   Uses: util/util.js.
   Used by: render/glider-model.js, ui/menus.js.
*/
(function () {
  'use strict';
  const RACE = { birg: [25000, 55000, 85000], streif: [25000, 55000, 85000], mystery: [8000, 16000, 26000] };
  const NAMES = ['', 'BRONZE', 'SILVER', 'GOLD'];
  const key = (w, m) => `groundhorny.arcade.medal.${w}.${m}`;
  const read = k => {
    try {
      return parseInt(localStorage.getItem(k), 10) || 0;
    } catch (e) {
      return 0;
    }
  };
  const write = (k, v) => {
    try {
      localStorage.setItem(k, String(v));
    } catch (e) {
      /* storage blocked */
    }
  };

  SW.medals = {
    NAMES,
    UNLOCK: { sunset: 4, carbon: 9, gold: 15 },
    // Worlds without thresholds (Lookout) earn no race medals.
    has: world => !!RACE[world],
    race: (world, score) => {
      const t = RACE[world];
      if (!t) return 0;
      return score >= t[2] ? 3 : score >= t[1] ? 2 : score >= t[0] ? 1 : 0;
    },
    // 1 = first turnpoint, 2 = every turnpoint, 3 = goal.
    xc: (next, tpCount, goal) => (goal ? 3 : next >= tpCount ? 2 : next >= 1 ? 1 : 0),
    thresholds: world => RACE[world] || RACE.birg,
    get: (w, m) => read(key(w, m)),
    // Keeps the best medal; returns true when this one is new or better.
    award(w, m, medal) {
      if (medal <= this.get(w, m)) return false;
      write(key(w, m), medal);
      return true;
    },
    total() {
      let n = 0;
      for (const w of Object.keys(SW.worlds)) for (const m of ['race', 'xc']) n += this.get(w, m);
      return n;
    },
    dots: (w, m) => {
      if (m === 'race' && !RACE[w]) return '';
      const g = SW.medals.get(w, m);
      return '●'.repeat(g) + '○'.repeat(3 - g);
    }
  };
})();
