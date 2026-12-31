/* Scenic Route: the day's pictures. The mode takes a small picture of the view by itself, with no button: at each sight that is flown
   by, and after each landing. The journal page shows them beside the leg's note, like prints stuck into a notebook.
   A picture is the game's own picture as it was just drawn (the screens are page elements over it, so none of them is in it), copied
   small and kept as a JPEG in memory for as long as the day lasts. Nothing is saved: a day that is gone on with later starts with none.
   How: app/main-loop.js calls SW.clips.frame() right after each picture is drawn, while the drawing buffer still holds it. While a day
   is on, that call is wrapped, and a picture that is wanted is copied there.
   N.album: { of(i): the pictures of leg i (0 the first), each { name, url } }.
   Uses: scenic/core.js; modes/clips.js (SW.clips.frame), world/engine-world.js (the renderer's canvas). Used by: scenic/hud.js. */
'use strict';
(() => {
  const N = SW.scenic;
  const W = 360, // px: how wide a picture is kept
    WAIT = 0.7, // s after a sight comes in reach before its picture is taken: it is nearer by then
    MOST = 4; // pictures a leg at most
  const legs = []; // by leg (0 the first): its pictures
  let wanted = [], // { into, due (s on N's clock) }: pictures to take
    clock = 0,
    frameBefore = null,
    small = null;

  // Copies the picture just drawn into `into.url`.
  function take(into) {
    const src = SW.engine.renderer && SW.engine.renderer.domElement;
    if (!src || !src.width) return;
    small = small || document.createElement('canvas');
    small.width = W;
    small.height = Math.max(1, Math.round((W * src.height) / src.width));
    try {
      small.getContext('2d', { alpha: false }).drawImage(src, 0, 0, small.width, small.height);
      into.url = small.toDataURL('image/jpeg', 0.78);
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
  // A picture for leg i, named `name`, taken `wait` s from now.
  function want(i, name, wait) {
    const list = (legs[i] = legs[i] || []);
    if (list.length >= MOST) return;
    const into = { name, url: '' };
    list.push(into);
    wanted.push({ into, due: clock + wait });
  }
  N.on('frame', ({ dt }) => (clock += dt));
  N.on('dayStart', () => {
    legs.length = 0;
    begin();
  });
  N.on('sight', ({ sight }) => N.trip && want(N.trip.i, sight.name, WAIT));
  N.on('arrive', ({ leg }) => N.trip && want(N.trip.i, `Down at ${leg.field.name}`, 0));
  N.on('phase', ({ to }) => to === 'off' && end());
  N.album = { of: i => (legs[i] || []).filter(p => p.url) };
})();
