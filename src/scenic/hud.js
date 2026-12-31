/* Scenic Route: the screens. Everything the mode writes on the screen, as one layer over the picture (#scenic), in the look of a paper journal:
     title     the mode's first screen: the route, the sights found so far as a row of stamps, SET OUT
     flyover   the leg's card: its name, where it goes, a line about it, the glider to take; beside it a sketch map of the leg to plan by
     plan      the look around: a mark over every place that can be picked, and a panel at the foot with what the glide there comes to
     fly       the leg (top left), the place being flown to and its distance (top right), the camera button for a picture of the view, and
               one line at the foot for the one thing a tap would do now
     climb     the same, with "circling up"
     down      where the glider came down
     arrive    the leg's note for the journal
     journal   the day's page after the last leg: each leg's note with the pictures taken on it (scenic/album.js), and the sights
   The layer is built the first time the mode opens, so the page and the tests carry nothing of it until then. The simulator's own HUD is
   hidden while the mode is on (scenic.css, body.scenic).
   Uses: scenic/core.js, scenic/rules.js, scenic/view.js (it sets the camera before the marks are placed); ui/settings.js (imperial),
     sim/day.js (SW.day.text), config/gliders.js (GL), ui/scoreboard-ui.js (togglePause), world/engine-world.js (camera), app/shared.js ($),
     scenic/album.js (the day's pictures: read when the journal is drawn, taken by the camera button), input/devices.js (typing), THREE. Used by: scenic/boot.js (SW.scenic.hud). */
'use strict';
(() => {
  const N = SW.scenic,
    { cfg } = N,
    { clamp } = SW.util;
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
  const high = m => (imperial ? `${(Math.round((m * 3.28084) / 10) * 10).toLocaleString('en-US')} ft` : `${Math.round(m / 5) * 5} m`);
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
  <button class="sTool sSnap" id="scenicSnap" aria-label="Take a picture" title="Take a picture for your journal (F)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.6"/></svg></button>
  <button class="sTool" id="scenicMenu" aria-label="Pause">II</button>
</div>
<div id="scenicMarks" hidden></div>
<button class="sMore" id="scenicMoreL" hidden></button>
<button class="sMore sRight" id="scenicMoreR" hidden></button>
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
<div id="scenicMap" hidden><svg viewBox="0 0 300 210" aria-hidden="true"></svg><i id="scenicMapNote"></i></div>
<div class="sCard" id="scenicArrive" hidden>
  <span class="sEyebrow" id="scenicArriveTop"></span>
  <h2 id="scenicArriveName"></h2>
  <p class="sMeta" id="scenicArriveHow"></p>
  <p class="sLine" id="scenicArriveSaw"></p>
  <div class="sShots" id="scenicArriveShots" hidden></div>
  <div class="sRow"><button class="sGo" id="scenicOn">THE NEXT LEG</button><button class="sGo sGhost" id="scenicPeek">YOUR JOURNAL</button></div>
</div>
<div class="sCard sWide" id="scenicJournal" hidden>
  <span class="sEyebrow" id="scenicJournalTop"></span>
  <h2 id="scenicJournalName"></h2>
  <div class="sNotes" id="scenicNotes"></div>
  <div class="sStamps" id="scenicJournalSights"></div>
  <p class="sMeta" id="scenicJournalSaw"></p>
  <div class="sRow"><button class="sGo" id="scenicJournalBack" hidden>BACK TO THE FIELD</button><button class="sGo" id="scenicAgain">ANOTHER DAY</button><button class="sGo sGhost" id="scenicHome">HOME</button></div>
</div>
<div class="sCard sWide" id="scenicTitle" hidden>
  <span class="sEyebrow">A SLOW DAY IN THE SKY</span>
  <h1>Scenic Route</h1>
  <p class="sLine">Circle under a cloud, look around, and pick where to glide next. The glider follows your line while you enjoy the view. No clock, no crash, nothing to beat.</p>
  <p class="sMeta" id="scenicRoute"></p>
  <div class="sStamps" id="scenicTitleSights"></div>
  <p class="sMeta sSmall" id="scenicTitleSaw"></p>
  <div class="sRow"><button class="sGo" id="scenicPlay">SET OUT</button><button class="sGo sGhost" id="scenicGoOn" hidden></button><button class="sGo sGhost" id="scenicBack">BACK</button></div>
</div>
<div id="scenicBig" hidden><figure><img id="scenicBigImg" alt=""><figcaption id="scenicBigText"></figcaption></figure></div>
<div id="scenicFade"></div>
<div id="scenicFlash"></div>`;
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
    tap('peek', () => peek(true));
    tap('journalBack', () => peek(false));
    tap('again', () => N.rules.startTrip(N.trip ? N.trip.route.key : N.save.route));
    tap('home', () => N.boot.close());
    tap('play', () => N.boot.play(false));
    tap('goOn', () => N.boot.play(true));
    tap('back', () => N.boot.close());
    tap('pickPrev', () => pick(-1));
    tap('pickNext', () => pick(1));
    tap('prev', () => N.rules.aimStep(-1));
    tap('moreL', () => N.rules.aimStep(-1));
    tap('moreR', () => N.rules.aimStep(1));
    tap('next', () => N.rules.aimStep(1));
    tap('go', () => N.rules.go());
    tap('menu', () => togglePause());
    // the player's own picture of the view: the camera button, or F (it makes its own sound)
    el.snap.addEventListener('click', e => {
      e.stopPropagation();
      el.snap.blur();
      N.album.snap();
    });
    window.addEventListener('keydown', e => {
      if (!N.active || e.code !== 'KeyF' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (typeof typing === 'function' && typing(e)) return;
      N.album.snap();
    });
    // a tap on a picture in the journal or on a landing's card holds it up large, with what it shows written under it; a tap anywhere
    // puts it back
    const hold = e => {
      if (e.target.tagName !== 'IMG') return;
      e.stopPropagation();
      el.bigImg.src = e.target.src;
      el.bigText.textContent = cap(e.target.alt);
      show('big', true);
    };
    el.notes.addEventListener('click', hold);
    el.arriveShots.addEventListener('click', hold);
    el.big.addEventListener('click', e => {
      e.stopPropagation();
      show('big', false);
    });
    return true;
  }

  /* ---------- The glider to take ---------- */
  function pick(step) {
    const at = N.gliders.findIndex(g => g.key === GL.key),
      to = N.gliders[(Math.max(0, at) + step + N.gliders.length) % N.gliders.length];
    N.rules.pick(to.key);
    drawPick();
    drawMap(N.leg);
  }
  const _one = {};
  function drawPick() {
    const g = N.glider(GL.key),
      leg = N.leg;
    set('pickName', g.name);
    set('pickLine', g.line);
    // (what the card says of the way must hold for the glider in hand)
    if (leg)
      set(
        'flyMeta',
        `To ${leg.field.name} · ${far(leg.len)} · ${N.flight.lineTo(leg.field, _one, leg.start).ok ? 'one glide' : 'more than one glide'} in the ${g.name}`
      );
  }

  /* ---------- The leg's map: a sketch to plan by ----------
     Beside the leg's card: the cloud the leg starts under, the other clouds, the field, the sights near the way (a question mark until
     one has been found), and a dashed line round everything that one glide from the top reaches in the glider in hand. It is drawn anew
     when another glider is picked, so the choice of glider can be seen. Across is x, down is z, as the world lies. */
  const MAP = { w: 300, h: 210, pad: 38, near: 450 }; // near: m round the leg's own places within which a sight is drawn
  const CLOUD = 'M-9 4a4.6 4.6 0 0 1 1.2-8.6a6 6 0 0 1 10.8-1.2a4.6 4.6 0 0 1 2.6 9.8z';
  const _reach = {};
  const esc = t => String(t).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  function drawMap(leg) {
    const from = { x: leg.start.x, y: leg.start.y, z: leg.start.z },
      clouds = N.air.thermals.filter(t => t !== leg.start.cloud),
      seen = N.seenOf(N.route.key);
    let x0 = from.x,
      x1 = from.x,
      z0 = from.z,
      z1 = from.z;
    const take = p => {
      x0 = Math.min(x0, p.x);
      x1 = Math.max(x1, p.x);
      z0 = Math.min(z0, p.z);
      z1 = Math.max(z1, p.z);
    };
    [...clouds, leg.field].forEach(take);
    const sights = (N.route.sights || []).filter(
      q => q.x > x0 - MAP.near && q.x < x1 + MAP.near && q.z > z0 - MAP.near && q.z < z1 + MAP.near
    );
    sights.forEach(take);
    const k = Math.min((MAP.w - 2 * MAP.pad) / Math.max(1, x1 - x0), (MAP.h - 2 * MAP.pad) / Math.max(1, z1 - z0)),
      X = x => +(MAP.w / 2 + (x - (x0 + x1) / 2) * k).toFixed(1),
      Z = z => +(MAP.h / 2 + (z - (z0 + z1) / 2) * k).toFixed(1),
      // (a label stays on the slip: its middle is kept half its own width from the edges, at about 6.4 px a letter)
      label = (x, z, text, cls) => {
        const half = Math.min(MAP.w / 2 - 4, text.length * 3.2 + 4);
        return `<text class="${cls}" x="${clamp(X(x), half, MAP.w - half).toFixed(1)}" y="${Z(z) > MAP.h - 26 ? Z(z) - 13 : Z(z) + 18}">${esc(text)}</text>`;
      },
      // where a sight's sign goes: at its place, but clear of the nearest cloud's own sign
      sign = q => {
        let x = X(q.x),
          z = Z(q.z);
        for (const t of [...clouds, from]) {
          const dx = x - X(t.x),
            dz = z - Z(t.z),
            d = Math.hypot(dx, dz);
          if (d < 17) {
            x = X(t.x) + (d > 0.5 ? dx / d : 0) * 17;
            z = Z(t.z) + (d > 0.5 ? dz / d : -1) * 17;
          }
        }
        return { x: +x.toFixed(1), z: +z.toFixed(1) };
      },
      ring = [];
    // how far one glide from the top goes, every 12 degrees: to where it would still be cfg.plan.cloud m over the field's height
    for (let a = 0; a < 360; a += 12) {
      const dx = Math.sin(a * DEG),
        dz = -Math.cos(a * DEG);
      N.flight.lineTo({ kind: 'cloud', x: from.x + dx * 1000, z: from.z + dz * 1000 }, _reach, from);
      const d = ((from.y - leg.field.y - cfg.plan.cloud) * 1000) / Math.max(1, from.y - _reach.at);
      ring.push(`${X(from.x + dx * d)},${Z(from.z + dz * d)}`);
    }
    const unit = imperial ? 1609.34 : 1000,
      bar = unit * k > MAP.w * 0.45 ? unit / 2 : unit;
    el.map.firstChild.innerHTML =
      `<polygon class="mReach" points="${ring.join(' ')}"/>` +
      clouds
        .map(
          t =>
            `<path class="mCloud" transform="translate(${X(t.x)} ${Z(t.z)}) scale(${t.high > 0 ? 1.35 : t.high < 0 ? 0.72 : 1})" d="${CLOUD}"/>`
        )
        .join('') +
      sights
        .map(q => {
          const p = sign(q);
          return seen[q.key]
            ? `<text class="mStar" x="${p.x}" y="${p.z + 4}">★</text><text class="mName" x="${clamp(p.x, q.name.length * 2.8 + 4, MAP.w - q.name.length * 2.8 - 4).toFixed(1)}" y="${p.z < 22 ? p.z + 16 : p.z - 9}">${esc(q.name)}</text>`
            : `<circle class="mAsk" cx="${p.x}" cy="${p.z}" r="6.5"/><text class="mQ" x="${p.x}" y="${p.z + 3.6}">?</text><text class="mName mDim" x="${clamp(p.x, q.name.length * 2.8 + 4, MAP.w - q.name.length * 2.8 - 4).toFixed(1)}" y="${p.z < 22 ? p.z + 18 : p.z - 10}">${esc(q.name)}</text>`;
        })
        .join('') +
      `<g class="mField" transform="translate(${X(leg.field.x)} ${Z(leg.field.z)})"><circle r="2.2"/><path d="M0 0V-13"/><path class="mSock" d="M0-13l9 2.6l-9 2.6z"/></g>` +
      label(leg.field.x, leg.field.z, cap(leg.field.name), 'mName mTo') +
      `<path class="mCloud mFrom" transform="translate(${X(from.x)} ${Z(from.z)})" d="${CLOUD}"/>` +
      label(from.x, from.z, 'you', 'mName mYou') +
      `<path class="mBar" d="M12 ${MAP.h - 9}v-4v4h${(bar * k).toFixed(1)}v-4"/><text class="mUnit" x="${(16 + bar * k).toFixed(1)}" y="${MAP.h - 8}">${
        bar === unit ? (imperial ? '1 mi' : '1 km') : imperial ? 'half a mile' : '500 m'
      }</text>`;
    set('mapNote', `Dashed: one glide in the ${N.glider(GL.key).name}. Small clouds are low, big ones carry far.`);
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
  /* A mark over every place that is in the picture. A place out of the picture has none: the two chips at the sides say how many more
     lie to the left and to the right, and step to them. Marks that would lie on one another are stacked, the lower place's mark below. */
  const laid = []; // the marks in the picture: { b, x, y, w }
  function drawMarks(leg) {
    const W = window.innerWidth || 1,
      H = window.innerHeight || 1,
      at = leg.aim ? leg.aim.side : 0;
    let left = 0,
      right = 0;
    laid.length = 0;
    for (const o of leg.targets) {
      const b = markFor(o);
      _p.set(o.x, o.kind === 'field' ? o.y + 30 : o.y + 45, o.z).project(camera);
      const x = (_p.x * 0.5 + 0.5) * W,
        y = (-_p.y * 0.5 + 0.5) * H,
        text = o.sight ? o.sight.name : nameOf(o),
        how = `${far(o.d)}${o.sight ? (o.high < 0 ? ' · under a small cloud' : ' · by a cloud') : ''}${o.ok ? '' : ' · out of reach'}`,
        w = Math.max(text.length * 9.5, how.length * 6.5) + 26,
        off = _p.z > 1 || x < w / 2 + 6 || x > W - w / 2 - 6;
      b.classList.toggle('sOff', off);
      if (off) {
        // which side it lies on: by where it is from the place looked at
        if (Math.atan2(Math.sin(o.side - at), Math.cos(o.side - at)) < 0) left++;
        else right++;
        continue;
      }
      b.classList.toggle('sOk', o.ok);
      b.classList.toggle('sAim', leg.aim === o);
      b.classList.toggle('sSight', !!o.sight);
      if (b.firstChild.textContent !== text) b.firstChild.textContent = text;
      if (b.lastChild.textContent !== how) b.lastChild.textContent = how;
      laid.push({ b, x, y: Math.min(H - 230, Math.max(110, y)), w });
    }
    laid.sort((p, q) => q.y - p.y);
    for (let i = 0; i < laid.length; i++) {
      const m = laid[i];
      for (let n = 0; n < 6; n++) {
        const hit = laid.slice(0, i).find(q => Math.abs(q.x - m.x) < (q.w + m.w) / 2 && Math.abs(q.y - m.y) < 50);
        if (!hit) break;
        m.y = hit.y - 52;
      }
      m.b.style.transform = `translate(${m.x.toFixed(1)}px, ${m.y.toFixed(1)}px) translate(-50%, -100%)`;
    }
    show('moreL', left > 0);
    show('moreR', right > 0);
    if (left) set('moreL', `‹ ${left} more`);
    if (right) set('moreR', `${right} more ›`);
  }
  function drawPlan(leg) {
    const o = leg.aim;
    drawMarks(leg);
    if (!o) {
      set('planName', 'Look around');
      set('planHow', 'Pick a cloud or the field.');
    } else if (o.kind === 'field') {
      set('planName', `${nameOf(o)} · ${far(o.d)}`);
      set(
        'planHow',
        o.ok ? 'Your glide reaches it. The glider lands on the spot by itself.' : 'Too far to glide from here. Pick a cloud on the way.'
      );
    } else {
      // a cloud: what there is to see, how high it carries, and what is in reach from its top
      const on = o.onward
          ? `From its top ${leg.field.name} ${/s$/.test(leg.field.name) ? 'are' : 'is'} in one glide's reach.`
          : 'From its top you need one more cloud.',
        the = o.sight ? o.sight.name.replace(/^The/, 'the') : '',
        what = !o.sight
          ? `${o.high > 0 ? 'A tall cloud: it' : 'It'} lifts you to ${high(o.top)} over the valley.`
          : o.sight.kind === 'balloon'
            ? `A close look at ${the}: the glide comes in level with it, and the cloud lifts you to ${high(o.top)}.`
            : `A close look at ${the}: the glide comes in low, and the small cloud lifts you to ${high(o.top)}.`;
      set('planName', `${nameOf(o)} · ${far(o.d)}`);
      set('planHow', o.ok ? `${what} ${on}` : 'Out of reach from here.');
    }
    el.go.classList.toggle('sNo', !o || !o.ok);
    set('planHint', coarse() ? 'Tap a place to look at it' : '← → look around · SPACE glide there');
  }

  /* ---------- The sights, as a row of stamps ---------- */
  // A small pen drawing of each kind of sight, in a box of 32.
  const STAMP = {
    barn: '<path d="M5 27V14l5-7h12l5 7v13z"/><path d="M12 27v-8h8v8m-8-8 8 8m0-8-8 8"/>',
    pond: '<ellipse cx="15" cy="20" rx="11" ry="6"/><path d="M9 20q2-1.5 4 0t4 0m-5 3q2-1.5 4 0M26 16V6m-3 9V9"/>',
    balloon:
      '<path d="M16 3c-5.5 0-9 4-9 8.5 0 4 3.5 7.5 6.5 10.5h5c3-3 6.5-6.5 6.5-10.5C25 7 21.5 3 16 3z"/><path d="M12.5 4.5c-1.5 3.5-1.5 9.5 1 17.5m6-17.5c1.5 3.5 1.5 9.5-1 17.5M13.5 25h5v4h-5zm0 0v-3m5 3v-3"/>',
    camp: '<path d="M3 26 16 6l13 20z"/><path d="M16 6v20m-4.5 0 4.5-9 4.5 9M14 4l2 2 2-2"/>',
    chapel: '<path d="M5 28V18l8-5v15zm8 0V11l5-6 5 6v17z"/><path d="M18 5V1.5M16.5 3h3m-3 25v-5.5a1.5 1.5 0 0 1 3 0V28"/>',
    tower: '<path d="M9 12h14V8l-7-4-7 4z"/><path d="M11 12 7 29m14-17 4 17M9.5 19h13M8 25h16m-13-13 11.5 7M21 12 9.5 19"/>'
  };
  /* The route's sights in a row: the ones that are in the journal as stamps with their names, the others as empty rings.
     fresh: the names of the ones flown by today, which get a mark. */
  function stamps(route, fresh = []) {
    const seen = N.seenOf(route.key);
    return (route.sights || [])
      .map(s => {
        const got = !!seen[s.key],
          cls = `sStamp${got ? ' sGot' : ''}${got && fresh.includes(s.name) ? ' sNew' : ''}`,
          draw = got ? STAMP[s.kind] || STAMP.barn : '';
        return `<span class="${cls}" title="${got ? esc(s.name) : 'Still out there'}"><svg viewBox="0 0 32 32" aria-hidden="true">${draw}</svg>${
          got ? '' : '<b>?</b>'
        }<i>${got ? esc(s.name.replace(/^The /, '')) : '&nbsp;'}</i></span>`;
      })
      .join('');
  }

  /* ---------- What each phase shows ---------- */
  function drawFlyover(leg) {
    set('flyTop', `LEG ${leg.n} OF ${leg.of} · ${SW.day.text(leg.hour)}`);
    set('flyName', leg.def.name);
    set('flyLine', leg.def.line || '');
    drawPick();
    drawMap(leg);
  }
  function drawArrive(leg) {
    const n = leg.note,
      parts = [`${near(n.dist)} from the spot${n.closest && N.save.trips ? ', your closest here' : ''}`];
    if (n.clouds) parts.push(count(n.clouds, 'cloud', 'clouds'));
    parts.push(`${mins(n.secs)} in the air`);
    set('arriveTop', `LEG ${leg.n} OF ${leg.of} · ${SW.day.text(leg.hour)}`);
    set('arriveName', n.spot ? `Right on the spot at ${n.field}` : `Down at ${n.field}`);
    set('arriveHow', parts.join(' · '));
    set('arriveSaw', n.sights.length ? `On the way: ${n.sights.join(', ')}.` : '');
    set('on', leg.n < leg.of ? 'THE NEXT LEG' : 'THE JOURNAL');
    show('peek', leg.n < leg.of);
    drawArriveShots();
  }
  // On a landing's card: a look into the journal as it stands so far, and back to the card. (The day's last landing goes on to the
  // journal itself.)
  function peek(on) {
    if (N.phase !== 'arrive') return;
    if (on) drawJournal();
    show('journal', on);
    show('arrive', !on);
    show('journalBack', on);
    show('again', !on);
    show('home', !on);
  }
  // The leg's pictures on its landing card, as they will lie in the journal (the landing's own picture comes a moment after the card)
  function drawArriveShots() {
    const shots = N.album && N.trip ? N.album.of(N.trip.i) : [];
    el.arriveShots.innerHTML = shots.map(p => `<img src="${p.url}" alt="${esc(p.name)}" title="${esc(p.name)}">`).join('');
    show('arriveShots', shots.length > 0);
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
    // each leg's note, and beside it the pictures taken on that leg (scenic/album.js): the sights flown by, then the landing
    el.notes.innerHTML = T.notes
      .map((n, i) => {
        const shots = N.album ? N.album.of(i) : [],
          prints = shots.map(p => `<img src="${p.url}" alt="${esc(p.name)}" title="${esc(p.name)}">`).join('');
        return `<div class="sNote${shots.length ? ' sHas' : ''}"><i>${SW.day.text(T.route.legs[i].hour || 12)}</i><b>${cap(n.field)}</b><span>${near(n.dist)} from the spot${
          n.spot ? ' ★' : ''
        }${n.sights.length ? ' · ' + n.sights.join(', ') : ''}</span>${shots.length ? `<div class="sShots">${prints}</div>` : ''}</div>`;
      })
      .join('');
    el.journalSights.innerHTML = stamps(
      T.route,
      T.notes.reduce((a, n) => a.concat(n.sights), [])
    );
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
    set('route', `${route.name} · ${route.place} · ${count(route.legs.length, 'leg', 'legs')}`);
    el.titleSights.innerHTML = stamps(route);
    set(
      'titleSaw',
      !all.length
        ? ''
        : found === all.length
          ? 'All the sights are in your journal'
          : found
            ? `Sights in your journal: ${found} of ${all.length}`
            : `${all.length} sights to find along the way`
    );
    show('goOn', !!under);
    if (under) set('goOn', `GO ON FROM LEG ${under.i + 1}`);
    set('play', under ? 'A NEW DAY' : 'SET OUT');
    // with a day under way, going on with it is the main button and comes first; a new day is the quiet one
    el.goOn.classList.toggle('sGhost', !under);
    el.goOn.style.order = under ? '-1' : '';
    el.play.classList.toggle('sGhost', !!under);
  }
  function onPhase({ to }) {
    if (!build()) return;
    root.hidden = to === 'off';
    const leg = N.leg,
      air = to === 'fly' || to === 'climb';
    show('top', air || to === 'plan' || to === 'down' || to === 'lift');
    show('to', to !== 'plan'); // (while looking around, the marks and the panel say what is in reach)
    show('snap', air || to === 'plan');
    show('fly', to === 'flyover');
    show('map', to === 'flyover');
    show('arrive', to === 'arrive');
    show('journal', to === 'journal');
    show('journalBack', false); // (shown only for a look into the journal from a landing's card: peek())
    show('again', true);
    show('home', true);
    show('big', false);
    show('title', to === 'title');
    show('down', to === 'down' || to === 'lift');
    show('plan', to === 'plan');
    show('marks', to === 'plan');
    if (to !== 'plan') {
      clearMarks();
      show('moreL', false);
      show('moreR', false);
    }
    if (!air) show('prompt', false);
    root.classList.toggle('sFaded', to === 'lift');
    if (to === 'flyover') drawFlyover(leg);
    if (to === 'arrive') drawArrive(leg);
    if (to === 'journal') drawJournal();
    if (to === 'title') drawTitle();
    if (to === 'down') {
      const { onField, dist, kind } = leg.touch;
      set(
        'downB',
        onField
          ? dist <= cfg.land.spot
            ? 'Right on the spot'
            : `Down at ${leg.field.name}`
          : kind === 'tree'
            ? 'Into the treetops'
            : 'Down in the open'
      );
      set(
        'downS',
        onField
          ? `${near(dist)} from the spot`
          : `No harm done, ${far(dist)} short of ${leg.field.name}. A breeze lifts you back to your cloud.`
      );
    }
    if (to === 'lift') {
      set('downB', 'A breeze carries you back up');
      set('downS', 'Back to your cloud for another look');
    }
    if (leg && (to === 'flyover' || to === 'plan' || to === 'fly')) drawLeg();
  }
  // The box at the top left: the leg, the hour, and how many of the route's sights are in the journal.
  function drawLeg() {
    const leg = N.leg;
    if (!root || !leg) return;
    const all = (N.route.sights || []).length,
      found = Object.keys(N.seenOf(N.route.key)).length;
    set('no', `LEG ${leg.n} OF ${leg.of} · ${SW.day.text(leg.hour)}${all ? ` · SIGHTS ${found} OF ${all}` : ''}`);
    set('name', leg.def.name);
  }
  // Every picture: the numbers, the marks, and the one line at the foot.
  function onFrame() {
    const leg = N.leg;
    if (!root || !leg) return;
    if (N.phase === 'plan') drawPlan(leg);
    if (N.phase !== 'fly' && N.phase !== 'climb' && N.phase !== 'plan') return;
    const t = leg.target;
    const up = `${high(S.agl)} up`; // (over the ground under the glider)
    if (t && t.kind === 'cloud') {
      set('dist', `${t.sight ? t.sight.name : cap(t.name || 'your cloud')} · ${far(Math.hypot(t.x - S.pos.x, t.z - S.pos.z))}`);
      set('reach', `on the way · ${up}`);
    } else {
      set('dist', `${cap(leg.field.name)} · ${far(leg.dist)}`);
      set('reach', `${leg.reaches ? 'your glide reaches it' : 'not in reach yet'} · ${up}`);
    }
    el.reach.classList.toggle('sOk', !!t || leg.reaches);
    if (N.phase === 'plan') return;
    let big = '',
      small = '';
    if (leg.look) {
      big = leg.look.sight.name.toUpperCase();
      small = leg.look.fresh ? 'New in your journal' : 'In your journal';
    } else if (N.phase === 'climb') {
      big = 'CIRCLING UP';
      small = leg.thermal ? `It stops by itself at the top, ${high(leg.thermal.top - leg.field.y)} over the valley` : '';
    } else if (leg.canCircle && leg.inside !== t && !N.flight.following()) {
      // (only with a hand on the bar: a glider that flies itself to the place picked passes other clouds without a word)
      big = `${tapWord()} · CIRCLE UP HERE`;
      small = 'Lift under this cloud';
    } else if (S.upright && S.agl < cfg.land.upright && t && t.kind === 'field' && leg.dist < cfg.follow.final + 150) {
      big = 'COMING IN';
      small = 'Steer for the spot, or let it land itself';
    } else if (t && leg.t < 9 && !N.save.seen.line) {
      big = 'THE GLIDER FOLLOWS YOUR LINE';
      small = 'Steer any time. Let go, and it finds the line again.';
    } else if (t && leg.t >= 9 && leg.t < 20 && !N.save.seen.view) {
      big = 'ENJOY THE VIEW';
      small = coarse()
        ? 'The camera at the top takes a picture for your journal.'
        : 'Drag to look around. F takes a picture for your journal.';
    }
    if (t && leg.t >= 9 && !N.save.seen.line) {
      N.save.seen.line = true;
      N.keep();
    }
    if (t && leg.t >= 20 && !N.save.seen.view) {
      N.save.seen.view = true;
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
  // A picture was taken (scenic/album.js): the player's own gets a blink of the screen and a word.
  function onPhoto({ own }) {
    if (!build()) return;
    if (N.phase === 'arrive') drawArriveShots();
    if (!own) return;
    el.flash.classList.remove('sOn');
    void el.flash.offsetWidth; // (so that the blink starts anew)
    el.flash.classList.add('sOn');
    onToast({ text: 'A picture for your journal' });
  }
  N.on('phase', onPhase);
  N.on('frame', onFrame);
  N.on('toast', onToast);
  N.on('photo', onPhoto);
  N.on('sight', drawLeg);
  N.hud = { build, far, near, high, tapWord };
})();
