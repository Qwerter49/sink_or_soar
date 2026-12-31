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
     field   { name, x, z }: where the leg ends, by a windsock. own: true where the site has its own landing target and windsock there
   The route's sights: { key, kind (what the effects build there), name, x, z, r (m: flown by this close it is seen; left out: cfg.sight.r),
   and whatever the effects read for that kind (scenic/fx/sights.js), such as water: false for a pond that the map already has }.

   To add a leg: put the field on open, flat ground, and the clouds so that the gentlest glider gets from each to the next and from the last
   to the field (tests/scenic.cjs flies every leg with every glider and says where one falls short).
   Uses: scenic/core.js. Load it after core.js. */
'use strict';
SW.scenic.addRoute({
  key: 'lookout',
  world: 'lookout',
  name: 'Lookout Valley',
  place: 'Lookout Mountain, Georgia',
  sights: [
    { key: 'barn', kind: 'barn', name: 'The red barn', x: 1850, z: -1450 },
    { key: 'pond', kind: 'pond', name: 'The pond', x: 2925, z: -2600, water: false }, // (the map has a pond of its own there)
    { key: 'balloon', kind: 'balloon', name: 'The balloon', x: 4950, z: -3250 },
    { key: 'camp', kind: 'camp', name: 'The camp', x: 2925, z: -5350 },
    { key: 'chapel', kind: 'chapel', name: 'The chapel', x: 275, z: -3375 },
    { key: 'tower', kind: 'tower', name: 'The old tower', x: -700, z: -1700 }
  ],
  legs: [
    {
      name: 'Down from the mountain',
      line: 'The morning air is smooth. One glide from the cloud at the cliff down to the landing field.',
      hour: 9.25,
      clouds: [
        { x: 0, z: -420, name: 'the cliff cloud' },
        { x: 750, z: -1050, name: 'the valley cloud' }
      ],
      field: { name: 'the landing field', x: 8, z: -1545, own: true }
    },
    {
      name: 'Along the valley',
      line: 'Too far for one glide in a gentle wing, so take a cloud on the way. Look out for the red barn.',
      hour: 10.75,
      clouds: [
        { x: 50, z: -1650, name: 'the field cloud' },
        { x: 1500, z: -1450, name: 'the cloud before the barn' },
        { x: 1300, z: -800, name: 'the cloud at the slope' }
      ],
      field: { name: 'the east meadow', x: 2450, z: -1300 }
    },
    {
      name: 'Over to the creek fields',
      line: 'Straight on over the woods, or the pretty way round by the pond.',
      hour: 12.5,
      clouds: [
        { x: 2550, z: -1500, name: 'the meadow cloud' },
        { x: 3450, z: -2200, name: 'the cloud over the woods' },
        { x: 2950, z: -2500, name: 'the cloud over the pond' }
      ],
      field: { name: 'the creek fields', x: 4350, z: -2950 }
    },
    {
      name: 'Up to the far pasture',
      line: 'A short hop north. A balloon is up this afternoon, off to the east.',
      hour: 15,
      clouds: [
        { x: 4350, z: -3150, name: 'the creek cloud' },
        { x: 4900, z: -3400, name: 'the cloud by the balloon' },
        { x: 3850, z: -4000, name: 'the cloud on the way' }
      ],
      field: { name: 'the far pasture', x: 3900, z: -4725 }
    },
    {
      name: 'The long way west',
      line: 'The longest leg of the day, with the wind behind you. Someone has a fire going at the camp by the woods.',
      hour: 17.75,
      clouds: [
        { x: 3800, z: -4900, name: 'the pasture cloud' },
        { x: 2700, z: -4500, name: 'the cloud over the hill' },
        { x: 2900, z: -5200, name: 'the cloud over the camp' },
        { x: 1850, z: -4250, name: 'the west cloud' }
      ],
      field: { name: 'the town meadow', x: 875, z: -3650 }
    },
    {
      name: 'Home before dark',
      line: 'The evening air is like glass. One long glide home, or the scenic way past the chapel and the old tower.',
      hour: 19.4,
      clouds: [
        { x: 950, z: -3450, name: 'the town cloud' },
        { x: 250, z: -3250, name: 'the cloud over the chapel' },
        { x: -650, z: -1900, name: 'the cloud by the tower' }
      ],
      field: { name: 'the landing field', x: 8, z: -1545, own: true }
    }
  ]
});
