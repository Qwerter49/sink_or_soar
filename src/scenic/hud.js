/* Scenic Route: the screens. Everything the mode writes on the screen, as one layer over the picture (#scenic), in the look of a paper journal:
     title     the mode's first screen: the route, the sights found so far, SET OUT
     flyover   the leg's card: its name, where it goes, a line about it, the glider to take
     plan      the look around: a mark over every place that can be picked, and a panel at the foot with what the glide there comes to
     fly       the leg (top left), the place being flown to and its distance (top right), and one line at the foot for the one thing a tap
               would do now
     climb     the same, with "circling up"
     down      where the glider came down
     arrive    the leg's note for the journal
     journal   the day's page after the last leg
   The layer is built the first time the mode opens, so the page and the tests carry nothing of it until then. The simulator's own HUD is
   hidden while the mode is on (scenic.css, body.scenic).
   Uses: scenic/core.js, scenic/rules.js, scenic/view.js (it sets the camera before the marks are placed); ui/settings.js (imperial),
     sim/day.js (SW.day.text), config/gliders.js (GL), ui/scoreboard-ui.js (togglePause), world/engine-world.js (camera), app/shared.js ($),
     THREE. Used by: scenic/boot.js (SW.scenic.hud). */
'use strict';
(() => {
  const N = SW.scenic,
    { cfg } = N;
  let root = null;
  const el = {}; // the parts of the layer, by name
  const shown = {}; // what each text holds now, so that the page is only touched when something changes

  /* ---------- Words and numbers ---------- */
  // A long way: miles or kilometres, and feet or metres when it is short.
  const far = m =>
    imperial
      ? m < 300
        ? `${Math.round((m * 3.28084) / 10) * 10} ft`
        : `${(m / 1609.34).toFixed(1)} mi`
      : m < 950
        ? `${Math.round(m / 10) * 10} m`
        : `${(m / 1000).toFixed(1)} km`;
  // A short way, to the windsock: feet or metres.
  const near = m => (imperial ? `${Math.round(m * 3.28084)} ft` : m < 10 ? `${m.toFixed(1)} m` : `${Math.round(m)} m`);
  // A height: feet or metres, rounded.
  const high = m => (imperial ? `${Math.round((m * 3.28084) / 10) * 10} ft` : `${Math.round(m / 5) * 5} m`);
  const mins = s => (s < 90 ? 'a minute' : `${Math.round(s / 60)} minutes`);
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  const count = (n, one, many) => (n === 1 ? `one ${one}` : `${n} ${many}`);
  const coarse = () => !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  const tapWord = () => (coarse() ? 'TAP' : 'SPACE');
  const set = (name, text) => {
    if (shown[name] === text) return;
    shown[name] = text;
    el[name].textContent = text;
  };
  const show = (name, on) => {
    if (el[name].hidden === !on) return;
    el[name].hidden = !on;
  };

  /* ---------- The layer ---------- */
  const make = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  };
  function build() {
    if (root) return true;
    if (!document.body || !document.body.append) return false;
    root = make('div');
    root.id = 'scenic';
    root.innerHTML = `
<div id="scenicTop" hidden>
  <div class="sBox sLeg"><b id="scenicNo"></b><i id="scenicName"></i></div>
  <div class="sBox sTo" id="scenicTo"><b id="scenicDist"></b><span id="scenicReach"></span></div>
  <button class="sTool" id="scenicMenu" aria-label="Pause">II</button>
</div>
<div id="scenicMarks" hidden></div>
<div id="scenicPlan" hidden>
  <span class="sEyebrow">WHERE TO NEXT?</span>
  <b id="scenicPlanName"></b>
  <span id="scenicPlanHow"></span>
  <div class="sRow"><button class="sStep" id="scenicPrev" aria-label="Look left">&#8249;</button><button class="sGo" id="scenicGo">GLIDE THERE</button><button class="sStep" id="scenicNext" aria-label="Look right">&#8250;</button></div>
  <i id="scenicPlanHint"></i>
</div>
<div id="scenicPrompt" hidden><b></b><span></span></div>
<div id="scenicToast" hidden></div>
<div id="scenicDown" hidden><b></b><span></span></div>
<div class="sCard" id="scenicFly" hidden>
  <span class="sEyebrow" id="scenicFlyTop"></span>
  <h2 id="scenicFlyName"></h2>
  <p class="sMeta" id="scenicFlyMeta"></p>
  <p class="sLine" id="scenicFlyLine"></p>
  <div class="sPick"><button id="scenicPickPrev" aria-label="Another glider">&#8249;</button><div><b id="scenicPickName"></b><span id="scenicPickLine"></span></div><button id="scenicPickNext" aria-label="Another glider">&#8250;</button></div>
  <button class="sGo" id="scenicSetOff">LOOK AROUND</button>
</div>
<div class="sCard" id="scenicArrive" hidden>
  <span class="sEyebrow" id="scenicArriveTop"></span>
  <h2 id="scenicArriveName"></h2>
  <p class="sMeta" id="scenicArriveHow"></p>
  <p class="sLine" id="scenicArriveSaw"></p>
  <button class="sGo" id="scenicOn">THE NEXT LEG</button>
</div>
<div class="sCard sWide" id="scenicJournal" hidden>
  <span class="sEyebrow" id="scenicJournalTop"></span>
  <h2 id="scenicJournalName"></h2>
  <div class="sNotes" id="scenicNotes"></div>
  <p class="sMeta" id="scenicJournalSaw"></p>
  <div class="sRow"><button class="sGo" id="scenicAgain">ANOTHER DAY</button><button class="sGo sGhost" id="scenicHome">HOME</button></div>
</div>
<div class="sCard sWide" id="scenicTitle" hidden>
  <span class="sEyebrow">A SLOW DAY IN THE SKY</span>
  <h1>Scenic Route</h1>
  <p class="sLine">Circle under a cloud, look around, and pick where to glide next. The glider follows your line while you enjoy the view. No clock, no crash, nothing to beat.</p>
  <p class="sMeta" id="scenicRoute"></p>
  <div class="sRow"><button class="sGo" id="scenicPlay">SET OUT</button><button class="sGo sGhost" id="scenicGoOn" hidden></button><button class="sGo sGhost" id="scenicBack">BACK</button></div>
</div>
<div id="scenicFade"></div>`;
    document.body.append(root);
    root.querySelectorAll('[id]').forEach(e => (el[e.id.replace(/^scenic/, '').replace(/^./, c => c.toLowerCase())] = e));
    el.promptB = el.prompt.querySelector('b');
    el.promptS = el.prompt.querySelector('span');
    el.downB = el.down.querySelector('b');
    el.downS = el.down.querySelector('span');
    const tap = (id, fn) =>
      el[id].addEventListener('click', e => {
        e.stopPropagation();
        N.sound('tap');
        fn();
      });
    tap('setOff', () => N.rules.setOff());
    tap('on', () => N.rules.next());
    tap('again', () => N.rules.startTrip(N.trip ? N.trip.route.key : N.save.route));
    tap('home', () => N.boot.close());
    tap('play', () => N.boot.play(false));
    tap('goOn', () => N.boot.play(true));
    tap('back', () => N.boot.close());
    tap('pickPrev', () => pick(-1));
    tap('pickNext', () => pick(1));
    tap('prev', () => N.rules.aimStep(-1));
    tap('next', () => N.rules.aimStep(1));
    tap('go', () => N.rules.go());
    tap('menu', () => togglePause());
    return true;
  }

  /* ---------- The glider to take ---------- */
  function pick(step) {
    const at = N.gliders.findIndex(g => g.key === GL.key),
      to = N.gliders[(Math.max(0, at) + step + N.gliders.length) % N.gliders.length];
    N.rules.pick(to.key);
    drawPick();
  }
  function drawPick() {
    const g = N.glider(GL.key);
    set('pickName', g.name);
    set('pickLine', g.line);
  }

  /* ---------- The look around: a mark over every place ---------- */
  const marks = new Map(); // by target: its button
  const _p = new THREE.Vector3();
  function clearMarks() {
    for (const b of marks.values()) b.remove();
    marks.clear();
  }
  function markFor(o) {
    let b = marks.get(o.t);
    if (b) return b;
    b = make('button', 'sMark ' + (o.kind === 'field' ? 'sField' : 'sCloud'));
    b.innerHTML = '<b></b><span></span>';
    b.addEventListener('click', e => {
      e.stopPropagation();
      N.sound('tap');
      if (N.leg && N.leg.aim === o && o.ok) N.rules.go();
      else N.rules.aimAt(N.leg.targets.find(x => x.t === o.t));
    });
    el.marks.append(b);
    marks.set(o.t, b);
    return b;
  }
  // What a place is called on its mark and in the panel.
  const nameOf = o => cap(o.name || (o.kind === 'field' ? 'the field' : 'a cloud'));
  function drawMarks(leg) {
    const W = window.innerWidth || 1,
      H = window.innerHeight || 1,
      edge = 70;
    for (const o of leg.targets) {
      const b = markFor(o);
      _p.set(o.x, o.kind === 'field' ? o.y + 30 : o.y + 45, o.z).project(camera);
      const behind = _p.z > 1;
      let x = (_p.x * 0.5 + 0.5) * W,
        y = (-_p.y * 0.5 + 0.5) * H;
      if (behind) {
        x = _p.x > 0 ? edge : W - edge; // (behind the eye: at the edge on its side)
        y = H * 0.4;
      }
      const off = x < edge || x > W - edge || behind;
      x = Math.min(W - edge, Math.max(edge, x));
      y = Math.min(H - 230, Math.max(96, y));
      b.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      b.classList.toggle('sOk', o.ok);
      b.classList.toggle('sAim', leg.aim === o);
      b.classList.toggle('sOff', off);
      const text = nameOf(o),
        how = `${far(o.d)}${o.ok ? '' : ' · out of reach'}`;
      if (b.firstChild.textContent !== text) b.firstChild.textContent = text;
      if (b.lastChild.textContent !== how) b.lastChild.textContent = how;
    }
  }
  function drawPlan(leg) {
    const o = leg.aim;
    drawMarks(leg);
    if (!o) {
      set('planName', 'Look around');
      set('planHow', 'Pick a cloud or the field.');
    } else if (o.kind === 'field') {
      set('planName', `${nameOf(o)} · ${far(o.d)}`);
      set('planHow', o.ok ? 'Your glide reaches it. Land by the windsock.' : 'Too far to glide from here. Pick a cloud on the way.');
    } else {
      set('planName', `${nameOf(o)} · ${far(o.d)}`);
      set('planHow', o.ok ? `You get there ${high(o.over)} up and circle back to the top.` : 'Out of reach from here.');
    }
    el.go.classList.toggle('sNo', !o || !o.ok);
    set('planHint', coarse() ? 'Tap a place to look at it' : '← → look around · SPACE glide there');
  }

  /* ---------- What each phase shows ---------- */
  function drawFlyover(leg) {
    set('flyTop', `LEG ${leg.n} OF ${leg.of} · ${SW.day.text(leg.hour)}`);
    set('flyName', leg.def.name);
    set('flyMeta', `To ${leg.field.name} · ${far(leg.len)}`);
    set('flyLine', leg.def.line || '');
    drawPick();
  }
  function drawArrive(leg) {
    const n = leg.note,
      parts = [`${near(n.dist)} from the windsock${n.closest && N.save.trips ? ', your closest here' : ''}`];
    if (n.clouds) parts.push(count(n.clouds, 'cloud', 'clouds'));
    parts.push(`${mins(n.secs)} in the air`);
    set('arriveTop', `LEG ${leg.n} OF ${leg.of} · ${SW.day.text(leg.hour)}`);
    set('arriveName', n.spot ? `Right by the windsock at ${n.field}` : `Down at ${n.field}`);
    set('arriveHow', parts.join(' · '));
    set('arriveSaw', n.sights.length ? `On the way: ${n.sights.join(', ')}.` : '');
    set('on', leg.n < leg.of ? 'THE NEXT LEG' : 'THE JOURNAL');
  }
  function drawJournal() {
    const T = N.trip,
      all = T.route.sights || [],
      seen = N.seenOf(T.route.key),
      found = all.filter(s => seen[s.key]).length,
      today = T.notes.reduce((a, n) => a + n.sights.length, 0);
    set('journalTop', `${T.route.name.toUpperCase()} · ${T.route.place.toUpperCase()}`);
    set(
      'journalName',
      today
        ? `${count(T.notes.length, 'field', 'fields')}, ${count(today, 'sight', 'sights')}`
        : `A day out: ${count(T.notes.length, 'field', 'fields')}`
    );
    el.notes.innerHTML = T.notes
      .map(
        (n, i) =>
          `<div class="sNote"><i>${SW.day.text(T.route.legs[i].hour || 12)}</i><b>${cap(n.field)}</b><span>${near(n.dist)} from the windsock${n.spot ? ' ★' : ''}${
            n.sights.length ? ' · ' + n.sights.join(', ') : ''
          }</span></div>`
      )
      .join('');
    set(
      'journalSaw',
      all.length
        ? `Sights in your journal: ${found} of ${all.length}${found < all.length ? '. The rest are still out there.' : '. You have seen them all.'}`
        : ''
    );
  }
  function drawTitle() {
    const route = N.routeOf(N.save.route),
      all = route.sights || [],
      seen = N.seenOf(route.key),
      found = all.filter(s => seen[s.key]).length,
      under = N.save.under && N.save.under.route === route.key ? N.save.under : null;
    set(
      'route',
      `${route.name} · ${route.place} · ${count(route.legs.length, 'leg', 'legs')}${all.length ? ` · sights found ${found} of ${all.length}` : ''}`
    );
    show('goOn', !!under);
    if (under) set('goOn', `GO ON FROM LEG ${under.i + 1}`);
    set('play', under ? 'A NEW DAY' : 'SET OUT');
  }
  function onPhase({ to }) {
    if (!build()) return;
    root.hidden = to === 'off';
    const leg = N.leg,
      air = to === 'fly' || to === 'climb';
    show('top', air || to === 'plan' || to === 'down' || to === 'lift');
    show('to', to !== 'plan'); // (while looking around, the marks and the panel say what is in reach)
    show('fly', to === 'flyover');
    show('arrive', to === 'arrive');
    show('journal', to === 'journal');
    show('title', to === 'title');
    show('down', to === 'down' || to === 'lift');
    show('plan', to === 'plan');
    show('marks', to === 'plan');
    if (to !== 'plan') clearMarks();
    if (!air) show('prompt', false);
    root.classList.toggle('sFaded', to === 'lift');
    if (to === 'flyover') drawFlyover(leg);
    if (to === 'arrive') drawArrive(leg);
    if (to === 'journal') drawJournal();
    if (to === 'title') drawTitle();
    if (to === 'down') {
      const { onField, dist } = leg.touch;
      set('downB', !onField ? 'Not the field yet' : dist <= cfg.land.spot ? 'Right by the windsock' : `Down at ${leg.field.name}`);
      set('downS', onField ? `${near(dist)} from the windsock` : `${far(dist)} short of ${leg.field.name}`);
    }
    if (to === 'lift') {
      set('downB', 'A breeze carries you back up');
      set('downS', 'Back to your cloud for another look');
    }
    if (leg && (to === 'flyover' || to === 'plan' || to === 'fly')) {
      set('no', `LEG ${leg.n} OF ${leg.of} · ${SW.day.text(leg.hour)}`);
      set('name', leg.def.name);
    }
  }
  // Every picture: the numbers, the marks, and the one line at the foot.
  function onFrame() {
    const leg = N.leg;
    if (!root || !leg) return;
    if (N.phase === 'plan') drawPlan(leg);
    if (N.phase !== 'fly' && N.phase !== 'climb' && N.phase !== 'plan') return;
    const t = leg.target;
    if (t && t.kind === 'cloud') {
      set('dist', `${cap(t.name || 'your cloud')} · ${far(Math.hypot(t.x - S.pos.x, t.z - S.pos.z))}`);
      set('reach', 'the glider is on its way');
    } else {
      set('dist', `${cap(leg.field.name)} · ${far(leg.dist)}`);
      set('reach', leg.reaches ? 'your glide reaches it' : 'not in reach yet');
    }
    el.reach.classList.toggle('sOk', !!t || leg.reaches);
    if (N.phase === 'plan') return;
    let big = '',
      small = '';
    if (N.phase === 'climb') {
      big = 'CIRCLING UP';
      small = `${tapWord().toLowerCase()} when it is high enough`;
    } else if (leg.canCircle && leg.inside !== t) {
      big = `${tapWord()} · CIRCLE UP HERE`;
      small = 'Lift under this cloud';
    } else if (S.upright && S.agl < cfg.land.upright) {
      big = 'COMING IN';
      small = t && t.kind === 'field' ? 'Steer for the windsock, or let it land itself' : 'Setting down';
    } else if (t && leg.t < 9 && !N.save.seen.line) {
      big = 'THE GLIDER FOLLOWS YOUR LINE';
      small = 'Steer any time. Let go, and it finds the line again.';
    }
    if (t && leg.t >= 9 && !N.save.seen.line) {
      N.save.seen.line = true;
      N.keep();
    }
    show('prompt', !!big);
    if (big) {
      set('promptB', big);
      set('promptS', small);
    }
  }
  let toastT = 0;
  function onToast({ text }) {
    if (!build()) return;
    set('toast', text);
    show('toast', true);
    clearTimeout(toastT);
    toastT = setTimeout(() => show('toast', false), 5200);
  }
  N.on('phase', onPhase);
  N.on('frame', onFrame);
  N.on('toast', onToast);
  N.hud = { build, far, near, high, tapWord };
})();
