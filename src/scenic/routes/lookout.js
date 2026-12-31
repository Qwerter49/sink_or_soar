/* Scenic Route: the route at Lookout Mountain, "Lookout Valley". A day out from the mountain's edge down into the valley and round it,
   leg by leg, from the morning to the evening.

   A leg:
     name    its title on the leg's card and in the journal
     line    one sentence about it, on the leg's card
     hour    the time of day (24 h): the light of the leg
     fog     0..1: how much of the morning's valley fog is left (left out: none)
     glass   0..1: the evening's smooth lift along the ridge (left out: what the hour gives)
     clouds  the leg's thermals, each under its own cloud: { x, z } in the world's metres; r (m, how wide) and name may be added
     start   which of them the leg starts under (left out: the first)
     field   { name, x, z }: where the leg ends, by a windsock
   The route's sights: { key, kind (what the effects build there), name, x, z, r (m: flown by this close it is seen; left out: cfg.sight.r) }.

   To add a leg: put the field on open, flat ground, and the clouds so that the gentlest glider gets from each to the next and from the last
   to the field (tests/scenic.cjs flies every leg with every glider and says where one falls short).
   Uses: scenic/core.js. Load it after core.js. */
'use strict';
SW.scenic.addRoute({
  key: 'lookout',
  world: 'lookout',
  name: 'Lookout Valley',
  place: 'Lookout Mountain, Georgia',
  sights: [],
  legs: [
    {
      name: 'Down from the mountain',
      line: 'The morning air is still. One long glide from the cloud at the cliff down to the landing field.',
      hour: 9.25,
      fog: 0.08,
      clouds: [
        { x: 0, z: -420, name: 'The cliff cloud' },
        { x: 620, z: -1000 }
      ],
      field: { name: 'the landing field', x: 8, z: -1545 }
    },
    {
      name: 'Along the valley',
      line: 'Too far for one glide in a gentle wing. There is a cloud on the way.',
      hour: 10.5,
      clouds: [{ x: 150, z: -1560 }, { x: 1150, z: -1500 }, { x: 1500, z: -700 }],
      field: { name: 'the east meadow', x: 2400, z: -1300 }
    }
  ]
});
