/* The graphics picks. Three parts:
     LEVEL                   the levels. Computers: MAX, ULTRA, HIGH, HIGH + EFFECTS, LOW and the phone graphics. Phones have no such row: their
                             levels are on the DEV screen (dev/dev-screen.js). A level fills in all the separate settings. In a paused flight
                             the picks that reload the page are greyed out.
     GRAPHICS SETTINGS       the page LEVEL is on (#gfxSet), from SETTINGS and from the pause menu, where a change shows at once: below the level,
                             resolution, shadows, tree distance, clouds, frame rate, brightness, field of view and the effects, one by one. What can
                             be picked, and what each pick does, is in render/gfx-options.js; the page is drawn from its list, and CLOUDS from
                             cloudLine() here.
     LOW CLOUD               on the DEV screen.
   Uses: ui/menus.js (radioGroup, checkRadio, quality, setQuality, menu, pauseMenu), util/util.js, render/gfx.js, render/gfx-options.js,
     world/cloud-detail.js, app/run-state.js.
*/
'use strict';
/* ---------- The levels ---------- */
const gfxLevels = (() => {
  const row = $('quality');
  let lock = () => {}; // greys out what would reload the page in a paused flight
  if (window.SW_AUTO_PROFILE === 'phone') row.closest('.pick').hidden = true;
  else {
    const phoneBuild = window.SW_PROFILE === 'phone';
    const items = phoneBuild
      ? [
          { key: 'full', name: 'Full', sub: 'PC graphics, reloads' },
          { key: 'phone', name: 'Phone', sub: 'lightest' }
        ]
      : [
          { key: 'max', name: 'Max', sub: 'strong computers' },
          { key: 'ultra', name: 'Ultra', sub: 'realistic' },
          { key: 'high', name: 'High', sub: 'for older computers' },
          { key: 'fx', name: 'High + effects', sub: 'glow, reloads' },
          { key: 'low', name: 'Low', sub: 'smoothest' },
          { key: 'phone', name: 'Phone', sub: 'lightest, reloads' }
        ].filter(l => l.key === 'fx' || l.key === 'phone' || SW.gfx.levels().includes(l.key));
    const current = phoneBuild ? 'phone' : quality === 'high' && window.SW_GFX_FX ? 'fx' : quality;
    radioGroup(row, items, 'q', current, k => {
      SW.gfxOptions.reset(); // a level fills in all of its settings, also when it is the one in use
      SW.gfxPage.sync();
      // The first Max on a build stands still while it is made: in a flight, say so and let that show before it starts.
      if (k === 'max' && state === 'paused' && maxIsNew()) return SW.gfxPage.makeMax();
      if (phoneBuild) {
        if (k === 'phone') return;
        store.set('profile', 'full');
      } else if (k === 'phone') store.set('profile', 'phone');
      else {
        const fx = k === 'fx';
        store.set('gfxFx', fx ? '1' : '0');
        // The effects' scripts load at start only, so switching them on reloads; so does HIGH without them while they are loaded.
        if (!reloads(k)) {
          setQuality(k);
          return SW.gfxPage.sync(); // the page says which level it is
        }
        store.set('gfx', 'high');
      }
      // (?gfx= in the address would undo the pick on the way back in)
      const url = new URL(location.href);
      url.searchParams.delete('gfx');
      history.replaceState(null, '', url);
      location.reload();
    });
    // The effects' scripts load at start only, so switching them on reloads; so does HIGH without them while they are loaded.
    const reloads = k => (phoneBuild ? k === 'full' : k === 'phone' || k === 'fx' || (k === 'high' && !!window.SW_GFX_FX));
    lock = () =>
      items.forEach(it => {
        const b = row.querySelector(`[data-q=${it.key}]`);
        b.disabled = state === 'paused' && reloads(it.key);
        b.querySelector('.opt-s').textContent = b.disabled ? 'in main menu' : it.sub;
      });
  }
  return { lock: () => lock() };
})();
/* ---------- Low cloud ----------
   On the DEV screen: how much low cloud there is, in place of what the day brings. It counts only with dev mode on (world/cloud-detail.js). */
{
  const { pick } = SW.cloudDetail,
    items = [
      { key: 'auto', name: 'By the day' },
      { key: 'none', name: 'None' },
      { key: 'some', name: 'Some' },
      { key: 'lots', name: 'Lots' }
    ];
  if (items.some(i => i.key === store.get('cloudLow'))) pick.low = store.get('cloudLow');
  radioGroup($('cloudLowPick'), items, 'low', pick.low, k => {
    pick.low = k;
    store.set('cloudLow', k);
    checkRadio($('cloudLowPick'), 'low', k);
  });
}
/* ---------- GRAPHICS SETTINGS ----------
   Every control is made once, with a function that shows how its setting stands (shown). sync() calls them all after any change, since a pick can
   change what another one says. */
SW.gfxPage = (() => {
  const O = SW.gfxOptions,
    page = $('gfxSet'),
    shown = [],
    CHASE_FOV = 60; // degrees: the chase cam's field of view at an easy speed (render/camera.js), which FIELD OF VIEW adds to
  const make = (tag, cls, ...inside) => {
    const e = document.createElement(tag);
    e.className = cls;
    e.append(...inside);
    return e;
  };
  // A line with the setting's name and its choices beside it.
  function line(name, box) {
    box.setAttribute('aria-label', name);
    $('gfxRows').append(make('div', 'pick', span('', name), box));
  }

  // One of a few choices.
  function choiceLine(key, o) {
    const box = make('div', 'row'),
      items = O.choices(key).map(([value, name]) => ({ key: String(value), value, name, sub: value === 'auto' && ' ' }));
    box.setAttribute('role', 'radiogroup');
    radioGroup(box, items, 'v', '', k => set(key, items.find(i => i.key === k).value));
    line(o.name, box);
    shown.push(() => checkRadio(box, 'v', String(O.get(key))));
    if (key === 'resolution') shown.push(() => (box.querySelector('.opt-s').textContent = `${autoResolution()}%`));
  }
  // A number that - and + move by a step.
  function numberLine(key, o, words) {
    const value = make('output', 'gfxValue'),
      button = (sign, says, by) => {
        const b = make('button', 'opt opt-t', sign);
        b.setAttribute('aria-label', `${o.name}: ${says}`);
        b.addEventListener('click', () => set(key, clamp(O.get(key) + by, o.from, o.to)));
        return b;
      },
      box = make('div', 'row', button('\u2212', 'less', -o.step), value, button('+', 'more', o.step));
    box.setAttribute('role', 'group');
    line(o.name, box);
    shown.push(() => (value.textContent = words(O.get(key))));
  }
  /* The clouds near the camera (world/cloud-detail.js). Auto suits the device and the graphics level. Full is a PC look, so phones get it in dev
     mode only. A saved look that is no longer there counts as Auto. */
  function cloudLine() {
    const { pick } = SW.cloudDetail,
      box = make('div', 'row'),
      items = [
        { key: 'auto', name: 'Auto' },
        { key: 'light', name: 'Light' },
        { key: 'full', name: 'Full' }
      ];
    if (items.some(i => i.key === store.get('cloudLook'))) pick.look = store.get('cloudLook');
    box.setAttribute('role', 'radiogroup');
    radioGroup(box, items, 'look', pick.look, k => {
      pick.look = k;
      store.set('cloudLook', k);
      checkRadio(box, 'look', k);
    });
    if (window.SW_AUTO_PROFILE === 'phone') box.querySelector('[data-look=full]').classList.add('devOnly');
    line('CLOUDS', box);
  }
  // Something to switch on and off.
  function effectSwitch(key) {
    const box = make('input', ''),
      name = span('', ''),
      label = make('label', 'toggle', box, name);
    box.type = 'checkbox';
    box.addEventListener('change', () => set(key, box.checked));
    $('gfxEffects').append(label);
    shown.push(() => {
      label.hidden = !O.offered(key);
      box.checked = O.get(key);
      name.textContent = nameOf(key);
    });
  }

  const onUltra = () => ['ultra', 'max'].includes(SW.gfx.level());
  const nameOf = key => (key === 'film' && onUltra() ? 'Dark corners and film grain' : O.OPTIONS[key].name);
  // What Auto comes to now: how many of the screen's own pixels are drawn each way, in %.
  function autoResolution() {
    const lowered = onUltra() && SW.ultra.on && O.get('resolution') === 'auto' ? SW.ultra.scale : 1; // (Ultra goes down by itself when the graphics card is late)
    return Math.round((100 * SW.gfx.autoRatio() * lowered) / (window.devicePixelRatio || 1));
  }
  // What 150% has come down to on Ultra and Max, in %, or 0 if it is drawn in full (the brake in render/ultra/post.js).
  function brakedTo() {
    const share = O.get('resolution') > 1 && onUltra() && SW.ultra.on ? SW.ultra.drawnShare() : 1;
    return share < 1 ? Math.round(100 * O.get('resolution') * share) : 0;
  }
  const levelName = () =>
    SW.PHONE ? 'PHONE GRAPHICS' : SW.gfx.level() === 'high' && window.SW_GFX_FX ? 'HIGH + EFFECTS' : SW.gfx.level().toUpperCase();

  function sync() {
    gfxLevels.lock();
    shown.forEach(show => show());
    const mine = O.byHand().map(key => nameOf(key).toLowerCase()),
      mix = `${levelName()} with your changes: ${mine.join(', ')}.`;
    $('gfxNow').textContent = mine.length ? mix : `Everything as in ${levelName()}.`;
    $('btnGfxLevel').hidden = !mine.length;
    $('btnGfxLevel').textContent = `BACK TO ${levelName()}`;
    $('gfxMix').hidden = !mine.length;
    $('gfxMix').textContent = mix;
    const waits = O.needsReload();
    $('btnGfxReload').hidden = !waits;
    $('gfxNote').textContent = waits
      ? `Anti-aliasing changes when the game loads again${state === 'paused' ? ', which ends this flight' : ''}.`
      : brakedTo()
        ? `150% is a lot for this graphics card, so the game draws ${brakedTo()}% for now.`
        : O.slow
          ? 'The last flight ran slowly. A lower resolution helps most, then shadows and tree distance.'
          : window.SW_AUTO_PROFILE !== 'phone' && !onUltra()
            ? 'Ambient occlusion and sunbeams are on ULTRA and MAX.'
            : '';
    $('gfxNotes').hidden = !$('gfxNote').textContent;
  }
  function makeMax() {
    $('gfxNote').textContent = 'Making Max graphics: the screen stands still for up to a minute. Next time it takes seconds.';
    $('gfxNotes').hidden = false;
    $('btnGfxReload').hidden = true;
    const next = fn => requestAnimationFrame(() => setTimeout(fn)); // after the next picture is on the screen
    next(() => {
      setQuality('max');
      next(() =>
        next(() => {
          store.set('maxMade', String(SW_BUILD.n));
          sync();
        })
      );
    });
  }
  function set(key, value) {
    O.set(key, value);
    sync();
  }

  const WORDS = { brightness: v => `${v}%`, fov: v => `${CHASE_FOV + v}\u00b0` };
  for (const [key, o] of Object.entries(O.OPTIONS))
    if (o.choices) choiceLine(key, o);
    else if (o.step) numberLine(key, o, WORDS[key]);
    else effectSwitch(key);
  cloudLine();
  sync();

  // Opens the page over the menu or the pause menu (from), and goes back to where it was opened.
  function open(from) {
    sync();
    from.hidden = true;
    page.hidden = false;
  }
  $('btnGfxMenu').addEventListener('click', () => open(menu));
  $('btnGfx').addEventListener('click', () => open(pauseMenu));
  $('btnGfxBack').addEventListener('click', () => {
    page.hidden = true;
    if (state === 'paused') pauseMenu.hidden = false;
    else if (state === 'menu') menu.hidden = false;
  });
  $('btnGfxLevel').addEventListener('click', () => {
    O.reset();
    sync();
  });
  $('btnGfxReload').addEventListener('click', () => location.reload());
  window.addEventListener('keydown', e => {
    if (!page.hidden && (e.key === 'Escape' || e.code === 'KeyP')) page.hidden = true;
  }); // (the pause key has already resumed the flight)
  return { sync, makeMax };
})();
