/* What the glider and the pilot are made of on Max graphics, and what the glider in the workshop is made of (src/workshop/): every point of their shapes
   (craft-shapes.js) names one of these slots by its number.
   To change: SLOTS (colours, 0xrrggbb; rough 0 mirror .. 1 matt; metal; coat: clear lacquer on top).
   Phones don't download Ultra. When their workshop opens, this file, craft-shapes.js, craft-frame.js and sail-picture.js are loaded for it, and what they
   make hangs on SW.parts3d instead of SW.ultra.
   Uses: render/vario.js (AMBER), lesson-gear.js (SW.apron.COLORS). Used by: render/ultra/craft-gear.js, craft-pilot.js, craft-pilot-apron.js, craft-frame.js, src/workshop/. */
(function () {
  'use strict';
  const X = SW.ultra || (SW.parts3d = SW.parts3d || {});
  /* kind: 0 plain, 1 flying suit, 2 webbing, 3 carbon, 4 harness (its picture), 5 glove leather, 6 helmet paint, 7 visor, 8 grip tape,
     9 brushed metal, 10 screen, 11 soft cloth, 12 a glove. as: the scheme colour it takes. */
  const SLOTS = {
    pod: { color: 0x1b2a45, rough: 0.62, kind: 4, as: 'pod' },
    pod0: { color: 0x17181a, rough: 0.62, kind: 11, as: 'pod' }, // a harness without the pod's picture (the Woody Valley ones)
    suit: { color: 0x656669, rough: 0.88, kind: 1 },
    chest: { color: 0x656669, rough: 0.88, kind: 11 }, // the suit without its panels
    accent: { color: 0x19a3d6, rough: 0.7, kind: 11, as: 'stripe' },
    black: { color: 0x232428, rough: 0.86, kind: 11 },
    glove: { color: 0x25262a, rough: 0.6, kind: 5 },
    hand: { color: 0x303136, rough: 0.6, kind: 12 }, // the glove itself: its panels and seams
    palm: { color: 0x4b4d50, rough: 0.72, kind: 5 },
    helmet: { color: 0xf3f6f9, rough: 0.35, kind: 6, coat: 1, as: 'helmet' },
    visor: { color: 0x05070a, rough: 0.04, kind: 7 },
    webbing: { color: 0x2a2b2f, rough: 0.8, kind: 2 },
    loop: { color: 0x8d2f28, rough: 0.75, kind: 2 }, // the hang loop and the parachute handle
    alloy: { color: 0xc4c8cc, rough: 0.34, metal: 1, kind: 9 },
    dark: { color: 0x2b2d31, rough: 0.38, metal: 0.8, kind: 9 }, // black anodised
    steel: { color: 0xb9bbbd, rough: 0.24, metal: 1, kind: 0 },
    carbon: { color: 0x2a2b2e, rough: 0.42, metal: 0.55, kind: 3, coat: 1 },
    grip: { color: 0x252527, rough: 0.9, kind: 8 },
    plastic: { color: 0x232428, rough: 0.5, kind: 0 },
    rubber: { color: 0x18191b, rough: 0.72, kind: 0 },
    white: { color: 0xe6e8ea, rough: 0.4, kind: 0 },
    screen: { color: 0xffffff, rough: 0.5, kind: 10, coat: 0.45 },
    bumper: { color: SW.vario.AMBER, rough: 0.62, kind: 0 }, // the instrument's rubber edge
    cord: { color: 0xf0b91e, rough: 0.75, kind: 0 }, // the VG rope (render/vg-rope.js COLOR.rope)
    sole: { color: 0x5b5a56, rough: 0.85, kind: 0 },
    boot: { color: 0x2c2b2a, rough: 0.7, kind: 5 },
    brass: { color: 0x9a7b3e, rough: 0.35, metal: 1, kind: 0 },
    cone: { color: 0xdfe3e6, rough: 0.36, kind: 13, coat: 0.5, as: 'le' }, // the nose cone
    pocket: { color: 0x1b2a45, rough: 0.75, kind: 11, as: 'te' }, // the cloth round the keel
    tint: { color: 0x808890, rough: 0.35, metal: 0.9, kind: 9 }, // anodised in the scheme's colour (set by paint)
    // at the training hills (craft-pilot-apron.js; the colours of render/lesson-gear.js)
    apron: { color: SW.apron.COLORS.cloth, rough: 0.92, kind: 11 },
    shirt: { color: SW.apron.COLORS.shirt, rough: 0.9, kind: 11 },
    denim: { color: SW.apron.COLORS.jeans, rough: 0.92, kind: 11 },
    skin: { color: SW.apron.COLORS.skin, rough: 0.55, kind: 0 },
    lid: { color: 0xf3f6f9, rough: 0.35, kind: 0, coat: 1, as: 'helmet' },
    sneaker: { color: SW.apron.COLORS.shoes, rough: 0.8, kind: 11 }
  };
  const NAMES = Object.keys(SLOTS),
    slot = Object.fromEntries(NAMES.map((n, i) => [n, i]));
  X.slots = { SLOTS, NAMES, slot };
})();
