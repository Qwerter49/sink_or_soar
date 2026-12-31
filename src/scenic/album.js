/* Scenic Route: the day's pictures. The mode takes a small picture of the view by itself at each sight that is flown by and after each
   landing, and the player can take their own at any moment in the air (the camera button, or F). The journal page shows them beside the
   leg's note, like prints stuck into a notebook.
   A picture is the game's own picture as it was just drawn (the screens are page elements over it, so none of them is in it), copied
   small and kept as a JPEG in memory for as long as the day lasts. Nothing is saved: a day that is gone on with later starts with none.
   How: app/main-loop.js calls SW.clips.frame() right after each picture is drawn, while the drawing buffer still holds it. While a day
   is on, that call is wrapped, and a picture that is wanted is copied there.
   N.album: { of(i): the pictures of leg i (0 the first) for the journal, in the order they were taken, each { name, url, own },
              snap(): the player's own picture of the view as it is now; false when there is nothing to take one of }.
   Event (N.on): 'photo' { own, name } when a picture has been taken.
   Uses: scenic/core.js; modes/clips.js (SW.clips.frame), world/engine-world.js (the renderer's canvas). Used by: scenic/hud.js. */
'use strict';
(() => {
  const N = SW.scenic;
  const W = 480, // px: how wide a picture is kept...
    W_OWN = 640, // ...and one the player took: it is the one they will want to look at large
    WAIT = 1.8, // s after a sight comes near before its picture is taken: the camera has gone to it by then (scenic/view.js)
    ROW = 3, // pictures a leg shows in the journal at most
    OWN = 2, // of the player's own, the newest this many of a leg are kept
    AIR = ['plan', 'fly', 'climb']; // the phases with a view to take a picture of
  const legs = []; // by leg (0 the first): { own: [], auto: [] }, each picture { name, url, own, at (s on the clock below) }
  let wanted = [], // { into, due (s on the clock) }: pictures to take
    clock = 0,
    frameBefore = null,
    small = null;

  // Copies the picture just drawn into `into.url`.
  function take(into) {
    const src = SW.engine.renderer && SW.engine.renderer.domElement;
    if (!src || !src.width) return;
    const w = Math.min(into.own ? W_OWN : W, src.width);
    small = small || document.createElement('canvas');
    small.width = w;
    small.height = Math.max(1, Math.round((w * src.height) / src.width));
    try {
      small.getContext('2d', { alpha: false }).drawImage(src, 0, 0, small.width, small.height);
      into.url = small.toDataURL('image/jpeg', into.own ? 0.84 : 0.78);
      into.at = clock;
      N.emit('photo', { own: into.own, name: into.name });
    } catch (e) {
      N.fail('album', e);
    }
  }
  // After each picture of the game: the ones that are due.
  function afterPicture() {
    frameBefore();
    if (!wanted.some(w => w.due <= clock)) return;
    for (const w of wanted) if (w.due <= clock) take(w.into);
    wanted = wanted.filter(w => w.due > clock);
  }
  function begin() {
    if (frameBefore) return;
    frameBefore = SW.clips.frame;
    SW.clips.frame = afterPicture;
  }
  function end() {
    if (!frameBefore) return;
    SW.clips.frame = frameBefore;
    frameBefore = null;
    wanted = [];
    legs.length = 0;
  }
  // A picture for leg i, named `name`, taken `wait` s from now. own: the player asked for it.
  function want(i, name, wait, own) {
    const leg = (legs[i] = legs[i] || { own: [], auto: [] }),
      into = { name, url: '', own: !!own, at: 0 };
    if (own) {
      leg.own.push(into);
      if (leg.own.length > OWN) leg.own.shift();
    } else {
      if (leg.auto.length >= ROW + 1) return;
      leg.auto.push(into);
    }
    wanted.push({ into, due: clock + wait });
  }
  // The player's own picture, of the view as it is now.
  function snap() {
    if (!frameBefore || !N.trip || !N.leg || !AIR.includes(N.phase)) return false;
    const to = N.leg.target || N.leg.aim;
    want(N.trip.i, N.phase === 'fly' && to ? `Your picture, on the way to ${to.name || N.leg.field.name}` : 'Your picture', 0, true);
    N.sound(['photo', 'tap']);
    return true;
  }
  /* The pictures of leg i for the journal: the player's own, then as many of the others as the row still holds (the landing first, since
     every leg has one, then the sights), in the order they were taken. */
  function of(i) {
    const leg = legs[i];
    if (!leg) return [];
    const own = leg.own.filter(p => p.url),
      auto = leg.auto.filter(p => p.url),
      room = Math.max(0, ROW - own.length),
      rest = auto.slice(-1).concat(auto.slice(0, -1)).slice(0, room); // (the landing is a leg's last picture)
    return own.concat(rest).sort((a, b) => a.at - b.at);
  }
  N.on('frame', ({ dt }) => (clock += dt));
  N.on('dayStart', () => {
    legs.length = 0;
    begin();
  });
  N.on('sight', ({ sight }) => N.trip && want(N.trip.i, sight.name, WAIT, false));
  N.on('arrive', ({ leg }) => N.trip && want(N.trip.i, `Down at ${leg.field.name}`, 0, false));
  N.on('phase', ({ to }) => to === 'off' && end());
  N.album = { of, snap };
})();
