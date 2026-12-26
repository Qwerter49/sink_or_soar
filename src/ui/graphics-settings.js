/* The graphics picks in SETTINGS. Computers: MAX, ULTRA, HIGH, HIGH + EFFECTS, LOW and the phone graphics. Phones have no GRAPHICS row: their
   levels are on the DEV screen (dev/dev-screen.js). Every device: the clouds near you and how much low cloud there is.
   Uses: ui/menus.js (radioGroup, checkRadio, quality, setQuality), util/util.js, render/gfx.js, world/cloud-detail.js.
*/
'use strict';
{
  const row = $('quality');
  if (window.SW_AUTO_PROFILE === 'phone') row.closest('.pick').hidden = true;
  else {
    const phoneBuild = window.SW_PROFILE === 'phone';
    const items = phoneBuild
      ? [
          { key: 'full', name: 'Full', sub: 'PC graphics, reloads' },
          { key: 'phone', name: 'Phone', sub: 'lightest' }
        ]
      : [
          { key: 'max', name: 'Max', sub: 'for strong graphics cards' },
          { key: 'ultra', name: 'Ultra', sub: 'realistic' },
          { key: 'high', name: 'High', sub: 'for older computers' },
          { key: 'fx', name: 'High + effects', sub: 'glow and colour, reloads' },
          { key: 'low', name: 'Low', sub: 'smoothest' },
          { key: 'phone', name: 'Phone', sub: 'lightest, reloads' }
        ].filter(l => l.key === 'fx' || l.key === 'phone' || SW.gfx.levels().includes(l.key));
    const current = phoneBuild ? 'phone' : quality === 'high' && window.SW_GFX_FX ? 'fx' : quality;
    radioGroup(row, items, 'q', current, k => {
      if (phoneBuild) {
        if (k === 'phone') return;
        store.set('profile', 'full');
      } else if (k === 'phone') store.set('profile', 'phone');
      else {
        const fx = k === 'fx';
        store.set('gfxFx', fx ? '1' : '0');
        // The effects' scripts load at start only, so switching them on reloads; so does HIGH without them while they are loaded.
        if (!fx && !(k === 'high' && window.SW_GFX_FX)) return setQuality(k);
        store.set('gfx', 'high');
      }
      // (?gfx= in the address would undo the pick on the way back in)
      const url = new URL(location.href);
      url.searchParams.delete('gfx');
      history.replaceState(null, '', url);
      location.reload();
    });
  }
}
// Clouds near the camera (world/cloud-detail.js). AUTO suits the device and the graphics level. FULL is a PC look, so phones get it in dev mode only.
{
  const C = SW.cloudDetail;
  for (const [what, id, saved, list] of [
    [
      'look',
      'cloudLookPick',
      'cloudLook',
      [
        ['auto', 'Auto'],
        ['old', 'Old look'],
        ['light', 'Light'],
        ['full', 'Full']
      ]
    ],
    [
      'low',
      'cloudLowPick',
      'cloudLow',
      [
        ['auto', 'By the day'],
        ['none', 'None'],
        ['some', 'Some'],
        ['lots', 'Lots']
      ]
    ]
  ]) {
    const items = list.map(([key, name]) => ({ key, name }));
    if (items.some(i => i.key === store.get(saved))) C.pick[what] = store.get(saved);
    radioGroup($(id), items, what, C.pick[what], k => {
      C.pick[what] = k;
      store.set(saved, k);
      checkRadio($(id), what, k);
    });
    if (what === 'look' && window.SW_AUTO_PROFILE === 'phone') $(id).querySelector('[data-look=full]').classList.add('devOnly');
  }
}
