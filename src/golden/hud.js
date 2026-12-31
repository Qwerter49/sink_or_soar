/* Golden Hour: what is on the screen over the picture. Three layers, built here and styled in golden.css:
     #ghHud      in flight: the daylight left (top middle), how far along the course and to the next camp (top left), the flow meter and its
                 boosts (bottom middle), the speed, the light chain, and the lines the game says (toasts)
     #ghTitle    the start screen: the mode's name, the course, the gliders (those not yet open say how to open them), FLY
     #ghResult   after a run: how it ended in one line, what it reached, new bests, what opened, FLY AGAIN
   The layers show by the mode's phase (body[data-golden-phase], set in core.js). Everything is drawn from SW.golden.run, SW.golden.result and
   the events; nothing here changes the game.
   Uses: golden/core.js, rules.js, boot.js (start, restart, open, close), ui/golden.css. Used by: nothing. Load order: before golden/boot.js. */
'use strict';
(() => {
  const GH = SW.golden;
  if (!SW.FEAT.golden) return;
  const cfg = GH.cfg,
    { clamp } = SW.util;
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const MPH = 2.23694;
  const clock = s => {
    s = Math.max(0, Math.ceil(s));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  };
  const dist = m => (m >= 1000 ? (m / 1000).toFixed(1) + ' km' : Math.round(m / 10) * 10 + ' m');

  /* ---------- In flight ---------- */
  const hud = el('div');
  hud.id = 'ghHud';
  hud.innerHTML = `
    <div class="gh-sun"><div class="gh-sun-disc"></div><div class="gh-sun-time">1:20</div><div class="gh-sun-bar"><i></i></div><div class="gh-sun-gain"></div></div>
    <div class="gh-way"><div class="gh-way-stage"></div><div class="gh-way-line"><i></i><b></b></div><div class="gh-way-next"></div></div>
    <div class="gh-flow"><div class="gh-flow-pips"><span></span><span></span><span></span></div><div class="gh-flow-bar"><i></i></div><div class="gh-flow-hint">BOOST</div></div>
    <div class="gh-speed"><b>0</b><span>mph</span></div>
    <div class="gh-chain"><b></b><span>lights</span></div>
    <div class="gh-score"><b>0</b><span></span></div>
    <div class="gh-arrow"><b></b><span>TRAIL</span></div>
    <div class="gh-toast"></div>
    <div class="gh-hit"><b></b><span></span></div>
    <div class="gh-flash"></div>`;
  document.body.appendChild(hud);
  const q = (root, sel) => root.querySelector(sel);
  const H = {
    sun: q(hud, '.gh-sun'),
    time: q(hud, '.gh-sun-time'),
    bar: q(hud, '.gh-sun-bar i'),
    gain: q(hud, '.gh-sun-gain'),
    stage: q(hud, '.gh-way-stage'),
    line: q(hud, '.gh-way-line'),
    done: q(hud, '.gh-way-line i'),
    me: q(hud, '.gh-way-line b'),
    next: q(hud, '.gh-way-next'),
    flow: q(hud, '.gh-flow'),
    pips: [...hud.querySelectorAll('.gh-flow-pips span')],
    flowBar: q(hud, '.gh-flow-bar i'),
    speed: q(hud, '.gh-speed b'),
    chain: q(hud, '.gh-chain'),
    chainN: q(hud, '.gh-chain b'),
    chainNote: q(hud, '.gh-chain span'),
    score: q(hud, '.gh-score b'),
    scoreBest: q(hud, '.gh-score span'),
    arrow: q(hud, '.gh-arrow'),
    arrowText: q(hud, '.gh-arrow span'),
    hint: q(hud, '.gh-flow-hint'),
    toast: q(hud, '.gh-toast'),
    hit: q(hud, '.gh-hit'),
    hitName: q(hud, '.gh-hit b'),
    hitLine: q(hud, '.gh-hit span'),
    flash: q(hud, '.gh-flash')
  };
  let gain = 0, // s of daylight won since the number was last shown
    gainT = 0,
    toastT = 0,
    hitT = 0,
    shown = {};
  // Write text only when it changed (the page lays out again otherwise).
  const put = (e, key, text) => {
    if (shown[key] !== text) e.textContent = shown[key] = text;
  };
  function ticks() {
    const C = GH.course;
    H.line.querySelectorAll('u').forEach(u => u.remove());
    for (const camp of C.camps) {
      const u = el('u');
      u.style.left = (100 * camp.s) / C.len + '%';
      H.line.appendChild(u);
    }
    // the mark to beat: how far the best run so far came
    const best = GH.run.bestS;
    if (best > 400 && best < C.len - 60) {
      const u = el('u');
      u.className = 'best';
      u.style.left = (100 * best) / C.len + '%';
      H.line.appendChild(u);
    }
  }
  const later = []; // toasts that wait for the one on screen: [text, kind, secs]
  let saidNoBoost = -99; // the run's time when "no boost yet" was last said
  let holdT = 0; // s for which the toast on screen is not written over: a camp's pay
  function toast(text, kind, secs, hold) {
    if (holdT > 0 && !hold) return void later.push([text, kind, secs]);
    H.toast.textContent = text;
    H.toast.className = 'gh-toast on ' + (kind || 'info');
    toastT = secs || 2.2;
    holdT = hold ? toastT : 0;
  }
  // A crash, or the gust that saved one: big, in the middle, and no toast writes over it.
  function hit(name, line, kind) {
    H.hitName.textContent = name;
    H.hitLine.textContent = line;
    H.hit.className = 'gh-hit on ' + kind;
    hitT = 2.2;
  }
  function flash(kind) {
    H.flash.className = 'gh-flash';
    void H.flash.offsetWidth; // (start the animation again)
    H.flash.className = 'gh-flash on ' + kind;
  }
  function drawHud(dt) {
    const run = GH.run,
      C = GH.course;
    if (!C) return;
    const down = !(run.daylight > 0);
    put(H.time, 'time', down ? 'SUNSET' : clock(run.daylight));
    H.bar.style.transform = `scaleX(${clamp(run.daylight / cfg.day.max, 0, 1).toFixed(3)})`;
    H.sun.classList.toggle('low', !down && run.daylight <= cfg.day.warn);
    H.sun.classList.toggle('down', down);
    if (gainT > 0) {
      gainT -= dt;
      if (gainT <= 0) {
        H.gain.classList.remove('on');
        gain = 0;
      }
    }
    const stage = C.stages[C.stageAt(run.s)],
      next = C.camps[run.camp];
    put(H.stage, 'stage', stage.name.toUpperCase());
    // the next camp, how far it is, and what it pays as things stand (it grows with the lights taken on the way)
    const P = next ? GH.campPay() : null,
      pay = !P ? '' : P.part >= 1 ? ' · FULL BONUS +' + P.bonus + ' s' : ' · LIGHTS BUY +' + P.bonus + ' s';
    put(H.next, 'next', (next ? next.name : C.finish.name) + ' · ' + dist((next ? next.s : C.len) - run.s) + pay);
    const share = clamp(run.s / C.len, 0, 1);
    H.done.style.transform = `scaleX(${share.toFixed(4)})`;
    H.me.style.left = (100 * share).toFixed(2) + '%';
    const whole = Math.floor(run.flow + 1e-6);
    H.pips.forEach((p, i) => p.classList.toggle('on', i < whole));
    H.flowBar.style.transform = `scaleX(${(whole >= cfg.flow.most ? 1 : run.flow - whole).toFixed(3)})`;
    H.flow.classList.toggle('ready', whole > 0);
    H.flow.classList.toggle('firing', run.boostT > 0);
    put(H.speed, 'speed', String(Math.round(S.v * MPH)));
    H.chain.classList.toggle('on', run.chain >= 5);
    put(H.chainN, 'chain', '×' + run.chain);
    put(H.chainNote, 'chainNote', GH.chainX() > 1 ? 'lights · score ×' + GH.chainX() : 'lights');
    // the score as it stands, and the one to beat
    const score = Math.round(run.s * cfg.score.m + run.points),
      best = GH.bestOf(C.key).score;
    put(H.score, 'score', score.toLocaleString('en-US'));
    put(H.scoreBest, 'best', best ? (score > best ? 'NEW BEST' : 'BEST ' + best.toLocaleString('en-US')) : 'SCORE');
    // the bar under the boosts says what Space will do
    put(H.hint, 'hint', run.boostT > 0 ? 'BOOST!' : whole > 0 ? (SW.PHONE ? 'TAP: BOOST' : 'SPACE: BOOST') : 'LIGHT FILLS THE BAR');
    // off the trail: which way it is
    const A = GH.assist,
      lost = A.lost && GH.phase === 'run';
    H.arrow.classList.toggle('on', lost);
    if (lost) {
      H.arrow.classList.toggle('right', A.turn > 0);
      H.arrow.classList.toggle('left', A.turn <= 0);
      put(H.arrowText, 'arrow', A.back ? 'TURN AROUND' : 'TRAIL');
    }
    if (hitT > 0) {
      hitT -= dt;
      if (hitT <= 0) H.hit.classList.remove('on');
    }
    if (holdT > 0) holdT -= dt;
    if (toastT > 0) {
      toastT -= dt;
      if (toastT <= 0) H.toast.classList.remove('on');
    } else if (later.length && GH.phase === 'run') toast(...later.shift());
  }
  GH.on('runStart', () => {
    shown = {};
    ticks();
    H.toast.classList.remove('on');
    H.hit.classList.remove('on');
    H.gain.classList.remove('on', 'loss'); // (no "−3 s" of the last run beside a fresh sun)
    gain = gainT = 0;
    hitT = 0;
    later.length = 0;
    saidNoBoost = -99;
    const C = GH.course,
      seen = GH.save.seen;
    toast(C.name.toUpperCase() + ' · FOLLOW THE LIGHTS', 'info');
    // the keys, on a player's first runs
    if (!SW.PHONE && !(seen.keys >= 3)) {
      later.push(['← → STEER · ↑ CLIMB · ↓ DIVE FOR SPEED', 'info', 3.4]);
      seen.keys = (seen.keys || 0) + 1;
    }
    // the course's next star, as the run's goal
    const star = GH.starsOf(C.key).find(s => !s.got);
    if (star) later.push(['★ NEXT STAR: ' + star.name.toUpperCase(), 'good', 3]);
  });
  GH.on('frame', e => {
    if (GH.phase === 'run' || GH.phase === 'ending') drawHud(e.dt);
  });
  GH.on('toast', e => toast(e.text, e.kind, e.secs));
  const gained = s => {
    if (H.gain.classList.contains('loss')) gain = 0;
    gain += s;
    gainT = 1.1;
    H.gain.textContent = '+' + (gain < 10 ? gain.toFixed(1) : Math.round(gain)) + ' s';
    H.gain.classList.remove('loss');
    H.gain.classList.add('on');
  };
  // Daylight lost, at the sun, in red.
  const lost = s => {
    gain = 0;
    gainT = 2;
    H.gain.textContent = '−' + s + ' s';
    H.gain.classList.add('on', 'loss');
  };
  GH.on('light', e => gained(e.value));
  GH.on('ring', e => {
    gained(cfg.day.ring);
    flash('ring');
    toast('RING  +' + cfg.day.ring + ' s', 'good', 0.8);
  });
  GH.on('camp', e => {
    gained(e.bonus);
    flash('camp');
    const name = e.camp.name.toUpperCase();
    toast(
      e.saved ? name + ' · THE SUN IS BACK' : name + '  +' + e.bonus + ' s' + (e.whole ? '' : ' · MORE LIGHTS, MORE TIME'),
      'good',
      2.6,
      true
    );
    // a glider that this camp opens is said here, where it is won (a new course waits for the result: it is for the next run)
    for (const u of e.unlocks || []) if (u.glider) later.push([u.glider.name.toUpperCase() + ' UNLOCKED', 'good', 2.4]);
  });
  GH.on('thermalTop', () => gained(cfg.day.top));
  GH.on('burst', () => flash('burst'));
  GH.on('boost', () => flash('boost'));
  GH.on('secondWind', e => {
    if (e.cost) {
      flash('crash');
      hit('CRASH', '−' + e.cost + ' s OF DAYLIGHT · BOOST LOST', 'crash');
      lost(e.cost);
    } else {
      flash(e.early ? 'crash' : 'gust');
      if (e.early) hit('CRASH', 'FREE THIS EARLY IN A RUN · LATER IT COSTS DAYLIGHT', 'crash');
      else hit('SAVED BY A GUST', 'THE NEXT CRASH COSTS DAYLIGHT', 'saved');
    }
    shakeT = 0.5;
    shakeBy = 1;
    H.toast.classList.remove('on'); // (no "tree skim" or the like beside it)
  });
  GH.on('scrape', e => {
    flash('scrape');
    if (e.cost) lost(e.cost);
    shakeT = 0.22;
    shakeBy = 0.45;
  });
  // A crash or a scrape shakes the view: a jolt on the look-around angles, which the camera eases back by itself (render/camera.js).
  let shakeT = 0,
    shakeBy = 0;
  GH.on('frame', e => {
    if (shakeT <= 0) return;
    shakeT -= e.dt;
    if (typeof camLook === 'undefined' || camLook.id !== null || camLook.mouse) return;
    const k = shakeBy * Math.min(1, shakeT / 0.25);
    camLook.yawS += (Math.random() - 0.5) * 0.2 * k;
    camLook.pitS += (Math.random() - 0.5) * 0.14 * k;
  });
  GH.on('flowFull', () => {
    if (!GH.save.seen.boost) {
      toast(SW.PHONE ? 'BOOST READY · TAP' : 'BOOST READY · PRESS SPACE', 'info');
      GH.save.seen.boost = 1;
    }
  });
  GH.on('noBoost', () => {
    if (toastT <= 0 && GH.run.t - saidNoBoost > 12) {
      toast(GH.run.flow % 1 > 0.6 ? 'ALMOST · A BOOST NEEDS THE WHOLE BAR' : 'NO BOOST YET · COLLECT LIGHT TO FILL THE BAR', 'info');
      saidNoBoost = GH.run.t;
    }
    H.flow.classList.remove('no');
    void H.flow.offsetWidth;
    H.flow.classList.add('no');
  });
  GH.on('sunLow', () => toast('THE SUN IS LOW · LIGHTS COUNT DOUBLE', 'bad', 2.6));
  GH.on('beat', () => {
    flash('camp');
    toast('PAST YOUR BEST · EVERY METRE IS NEW', 'good', 2.6);
    const u = q(H.line, 'u.best');
    if (u) u.classList.add('done');
  });
  GH.on('skim', e => {
    if (e.secs >= 2)
      toast((e.kind === 'trees' ? 'TREE SKIM' : e.kind === 'cliff' ? 'CLIFF SKIM' : 'LOW PASS') + '  +' + e.points, 'good', 1.1);
  });

  /* ---------- The start screen ---------- */
  const title = el('div');
  title.id = 'ghTitle';
  title.innerHTML = `
    <div class="gh-t-sky"></div>
    <div class="gh-t-body">
      <div class="gh-t-kicker">SINK OR SOAR</div>
      <h1 class="gh-t-name">GOLDEN HOUR</h1>
      <p class="gh-t-line">Race the sunset along the mountain. Light buys time.</p>
      <div class="gh-t-courses"></div>
      <div class="gh-t-gliders"></div>
      <button class="gh-t-fly" type="button"><b>FLY</b><span></span></button>
      <div class="gh-t-best"></div>
      <div class="gh-t-keys"></div>
    </div>
    <button class="gh-t-classic" type="button">Classic Sink or Soar ›</button>
    <button class="gh-t-scenic" type="button"><b>SCENIC ROUTE</b><span>The calm one: a slow day in the sky ›</span></button>
    <div class="gh-t-busy">BUILDING THE MOUNTAIN…</div>`;
  document.body.appendChild(title);
  const T = {
    courses: q(title, '.gh-t-courses'),
    gliders: q(title, '.gh-t-gliders'),
    fly: q(title, '.gh-t-fly'),
    flyNote: q(title, '.gh-t-fly span'),
    best: q(title, '.gh-t-best'),
    keys: q(title, '.gh-t-keys')
  };
  const statBars = stats =>
    ['speed', 'glide', 'agile'].map(k => `<i class="gh-stat"><em>${k}</em><s style="--n:${stats[k]}"></s></i>`).join('');
  function drawTitle() {
    const save = GH.save;
    T.courses.innerHTML = '';
    if (GH.courses.length > 1)
      for (const c of GH.courses) {
        if (!SW.worlds[c.world]) continue;
        const open = GH.unlocked(c),
          b = el('button', 'gh-card gh-course' + (c.key === save.course ? ' picked' : '') + (open ? '' : ' locked'));
        b.type = 'button';
        const stars = GH.starsOf(c.key)
          .map(s => (s.got ? '★' : '☆'))
          .join('');
        b.innerHTML = `<b>${c.name}</b><span>${open ? c.place : c.how}</span>${open ? `<i class="gh-stars">${stars}</i>` : ''}`;
        if (open)
          b.addEventListener('click', () => {
            save.course = c.key;
            GH.keep();
            drawTitle();
          });
        T.courses.appendChild(b);
      }
    T.gliders.innerHTML = '';
    for (const g of GH.gliders) {
      const open = GH.unlocked(g),
        b = el('button', 'gh-card gh-glider' + (g.key === save.glider ? ' picked' : '') + (open ? '' : ' locked'));
      b.type = 'button';
      b.innerHTML = `<b>${g.name}</b><span>${open ? g.line : '🔒 ' + g.how}</span><div class="gh-stats">${statBars(g.stats)}</div>`;
      if (open)
        b.addEventListener('click', () => {
          save.glider = g.key;
          GH.keep();
          drawTitle();
        });
      T.gliders.appendChild(b);
    }
    const c = GH.courseInfo(save.course),
      best = GH.bestOf(c.key);
    // the stars won so far, of those of the courses that are on this page
    const all = GH.courses.filter(o => SW.worlds[o.world]).flatMap(o => GH.starsOf(o.key)),
      won = all.filter(s => s.got).length;
    T.flyNote.textContent = c.name;
    T.best.textContent =
      `★ ${won} of ${all.length} · ` +
      (best.summit
        ? `Best: finished in ${clock(best.time)} · ${best.score.toLocaleString()} points`
        : best.s
          ? `Best: ${dist(best.s)}${best.camp ? ' · Camp ' + best.camp : ''} · ${best.score.toLocaleString()} points`
          : 'You start in the air. Follow the lights along the cliffs.');
    T.keys.textContent = SW.PHONE
      ? 'Tilt or drag to steer · tap to boost'
      : padOn()
        ? 'Stick: pick a glider and a course · A: fly · In the air the stick steers and A boosts'
        : 'Arrow keys: pick a glider and a course · Space: fly · In the air: arrows or WASD steer, Space boosts, R again';
  }
  // On the start screen the arrow keys, a controller's stick or its D-pad pick: left and right the glider, up and down the course, of
  // those that are open (Space, Enter or A flies: boot.js). On the result a controller's B opens the start screen.
  const thePad = () => (navigator.getGamepads ? Array.from(navigator.getGamepads()).find(g => g && g.connected !== false) : null) || null;
  const padOn = () => !!thePad();
  function pick(dx, dy) {
    const save = GH.save,
      step = (list, key, d) => {
        const open = list.filter(o => GH.unlocked(o) && (!o.world || SW.worlds[o.world])),
          i = open.findIndex(o => o.key === key);
        return open.length ? open[(Math.max(i, 0) + d + open.length) % open.length].key : key;
      };
    if (dx) save.glider = step(GH.gliders, save.glider, dx);
    if (dy) save.course = step(GH.courses, save.course, dy);
    GH.keep();
    drawTitle();
  }
  window.addEventListener('keydown', e => {
    if (GH.phase !== 'title' || e.repeat) return;
    const dx = e.code === 'ArrowRight' ? 1 : e.code === 'ArrowLeft' ? -1 : 0,
      dy = e.code === 'ArrowDown' ? 1 : e.code === 'ArrowUp' ? -1 : 0;
    if (!dx && !dy) return;
    e.preventDefault();
    pick(dx, dy);
  });
  window.addEventListener('gamepadconnected', () => {
    if (GH.phase === 'title') drawTitle();
  });
  let padT = 0, // ms: when the stick last picked (it repeats while held)
    padB = false;
  GH.on('frame', () => {
    if (GH.phase !== 'title' && GH.phase !== 'result') return;
    const g = thePad();
    if (!g) return;
    const b = i => !!(g.buttons[i] && g.buttons[i].pressed),
      ax = g.axes || [];
    if (GH.phase === 'result') {
      const down = b(1);
      if (down && !padB) GH.open();
      padB = down;
      return;
    }
    const dx = b(15) || ax[0] > 0.6 ? 1 : b(14) || ax[0] < -0.6 ? -1 : 0,
      dy = dx ? 0 : b(13) || ax[1] > 0.6 ? 1 : b(12) || ax[1] < -0.6 ? -1 : 0,
      now = performance.now();
    if (!dx && !dy) padT = 0;
    else if (now - padT > 300) {
      padT = now;
      pick(dx, dy);
    }
  });
  T.fly.addEventListener('click', () => GH.start());
  q(title, '.gh-t-classic').addEventListener('click', () => {
    store.set('goldenDoor', 'classic');
    GH.close();
  });
  // The other new mode, Scenic Route (src/scenic/, which loads after this file): its first screen opens over the home page, and when it
  // is left again this start screen comes back.
  const scenic = q(title, '.gh-t-scenic');
  let viaScenic = false; // Scenic Route was opened from here
  scenic.hidden = true;
  function scenicWay() {
    const N = SW.scenic;
    scenic.hidden = !(N && N.boot);
    if (!N || !N.on || N.goldenBack) return;
    N.goldenBack = true;
    N.on('phase', p => {
      if (p.to === 'off' && viaScenic && !GH.active) {
        viaScenic = false;
        GH.open();
      }
    });
  }
  GH.on('phase', e => e.to === 'title' && scenicWay());
  window.addEventListener('load', scenicWay); // (the start screen may be up before that mode's files have run)
  scenic.addEventListener('click', () => {
    viaScenic = true;
    GH.close();
    SW.scenic.boot.open();
  });

  /* ---------- The result ---------- */
  const result = el('div');
  result.id = 'ghResult';
  result.innerHTML = `
    <div class="gh-r-body">
      <div class="gh-r-kicker"></div>
      <h2 class="gh-r-head"></h2>
      <p class="gh-r-line"></p>
      <div class="gh-r-way"><i></i></div>
      <div class="gh-r-goals"></div>
      <div class="gh-r-stats"></div>
      <div class="gh-r-unlocks"></div>
      <div class="gh-r-buttons">
        <button class="gh-r-again" type="button"><b>FLY AGAIN</b><span></span></button>
        <button class="gh-r-menu" type="button">Gliders and courses</button>
      </div>
    </div>`;
  document.body.appendChild(result);
  const R = {
    kicker: q(result, '.gh-r-kicker'),
    head: q(result, '.gh-r-head'),
    line: q(result, '.gh-r-line'),
    way: q(result, '.gh-r-way'),
    wayDone: q(result, '.gh-r-way i'),
    goals: q(result, '.gh-r-goals'),
    stats: q(result, '.gh-r-stats'),
    unlocks: q(result, '.gh-r-unlocks'),
    again: q(result, '.gh-r-again'),
    againNote: q(result, '.gh-r-again span')
  };
  let starsWere = []; // the course's stars as they stood when the run began
  GH.on('runStart', () => {
    starsWere = GH.starsOf(GH.course.key).map(s => s.got);
  });
  function drawResult() {
    const r = GH.result,
      C = GH.course;
    if (!r) return;
    result.dataset.reason = r.reason;
    R.kicker.textContent = C.name.toUpperCase();
    if (r.summit) {
      R.head.textContent = 'YOU BEAT THE SUNSET';
      R.line.textContent = `${C.finish.name} in ${clock(r.time)}, with ${Math.floor(r.left)} s of daylight to spare.`;
    } else {
      R.head.textContent = 'SUNSET';
      R.line.textContent =
        r.toGo < 400
          ? `So close: the sun went down ${dist(r.toGo)} short of ${r.toName}.`
          : `The sun went down ${dist(r.toGo)} short of ${r.toName}. Every light is time.`;
    }
    R.wayDone.style.transform = `scaleX(${clamp(r.share, 0, 1).toFixed(4)})`;
    R.way.querySelectorAll('u').forEach(u => u.remove());
    C.camps.forEach((camp, i) => {
      const u = el('u', i < r.camp ? 'got' : '');
      u.style.left = (100 * camp.s) / C.len + '%';
      R.way.appendChild(u);
    });
    // the course's three stars: won before, won on this run, still to win
    R.goals.innerHTML = GH.starsOf(C.key)
      .map((s, i) => `<span class="${s.got ? (starsWere[i] ? 'got' : 'got new') : ''}">${s.got ? '★' : '☆'} ${s.name}</span>`)
      .join('');
    const stat = (name, value, best) =>
      `<div class="gh-r-stat${best ? ' best' : ''}"><b>${value}</b><span>${name}${best ? ' · NEW BEST' : ''}</span></div>`;
    R.stats.innerHTML =
      stat('distance', dist(r.s), r.best.s && !r.summit) +
      stat('score', r.score.toLocaleString(), r.best.score) +
      stat('lights', r.light, false) +
      stat('longest chain', '×' + r.bestChain, false) +
      stat('top speed', Math.round(r.topSpeed * MPH) + ' mph', false);
    R.unlocks.innerHTML = r.unlocks
      .map(u =>
        u.glider
          ? `<div class="gh-r-unlock"><em>NEW GLIDER</em><b>${u.glider.name}</b><span>${u.glider.line}</span></div>`
          : `<div class="gh-r-unlock"><em>NEW COURSE</em><b>${u.course.name}</b><span>${u.course.line}</span></div>`
      )
      .join('');
    const got = r.unlocks.find(u => u.glider);
    if (got) {
      GH.save.glider = got.glider.key; // (the new wing is the one to fly next)
      GH.keep();
    }
    R.againNote.textContent = (got ? 'with the ' + got.glider.name + ' · ' : '') + (SW.PHONE ? 'tap' : 'Space');
  }
  R.again.addEventListener('click', () => GH.restart());
  q(result, '.gh-r-menu').addEventListener('click', () => GH.open());

  GH.on('phase', e => {
    if (e.to === 'title') drawTitle();
    if (e.to === 'result') drawResult();
  });
  // A tap on one of the mode's screens is not a tap on the game under it.
  for (const screen of [title, result])
    for (const type of ['pointerdown', 'pointerup']) screen.addEventListener(type, e => e.stopPropagation());
})();
