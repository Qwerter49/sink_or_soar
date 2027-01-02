/* Scenic Route: the route at Lookout Mountain, "Lookout Valley". A day out from the mountain's edge down into the valley and round it,
   leg by leg, from the morning to the evening.

   A leg:
     name    its title on the leg's card and in the journal
     line    one sentence about it, on the leg's card
     hour    the time of day (24 h): the light of the leg
     fog     0..1: how much of the morning's valley fog is left (left out: none)
     glass   0..1: the evening's smooth lift along the ridge (left out: what the hour gives)
     clouds  the leg's thermals, each under its own cloud: { x, z } in the world's metres; r (m, how wide) and name may be added.
             high (m, left out: 0): how much higher or lower than the day's cloud base this cloud's top is: a small low cloud lifts
             less far, a tall one carries far. sight (a sight's key): the cloud stands over that sight, and the glide to it comes in
             low over the sight (cfg.sight.pass over the ground, or the sight's own pass) so that it is seen from close
     start   which of them the leg starts under (left out: the first)
     field   { name, x, z }: where the leg ends: the spot the glider lands on (the effects lay a chalk spot there and stand a windsock to
             one side, scenic/fx/field.js). own: true where the site has its own landing target and windsock there
   The route's sights: { key, kind (what the effects build there), name, x, z, r (m: flown by this close and low it is seen; left out:
   cfg.sight.r), pass (m over the ground: how low the glide to its cloud comes in; left out: cfg.sight.pass), and whatever the effects
   read for that kind (scenic/fx/sights.js), such as water: false for a pond that the map already has }.

   To add a leg: put the field on open, flat ground, and the clouds so that from every cloud's top the gentlest glider reaches the field or
   another cloud that leads on: a leg must have no dead end, whichever cloud is picked (tests/scenic.cjs flies every leg and says where
   one falls short). Give the leg a choice: a low cloud over a sight against a tall cloud for the quick way.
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
    { key: 'balloon', kind: 'balloon', name: 'The balloon', x: 4950, z: -3250, pass: 190 }, // (it rides 150 to 235 m up: the glide comes in level with it)
    { key: 'camp', kind: 'camp', name: 'The camp', x: 2925, z: -5350 },
    { key: 'chapel', kind: 'chapel', name: 'The chapel', x: 275, z: -3375 },
    { key: 'tower', kind: 'tower', name: 'The old tower', x: -700, z: -1700 }
  ],
  legs: [
    {
      name: 'Down from the mountain',
      line: 'The morning air is smooth. One glide from the cloud at the cliff down to the landing field: pick it, and let the glider fly.',
      hour: 9.25,
      clouds: [
        { x: 520, z: -430, name: 'the cliff cloud' }, // (east of the launch: the glide from here comes in well clear of the site's tall windsock)
        { x: 750, z: -1050, name: 'the valley cloud' }
      ],
      field: { name: 'the landing field', x: 36, z: -1575, own: true }
    },
    {
      name: 'Along the valley',
      line: 'Two ways east. Down to the red barn under its small cloud, for a close look. Or high along the slope, where a tall cloud carries you far.',
      hour: 10.75,
      clouds: [
        { x: 50, z: -1650, name: 'the field cloud' },
        { x: 1830, z: -1400, name: 'the small cloud over the barn', sight: 'barn', high: -150 },
        { x: 1300, z: -800, name: 'the tall cloud at the slope', high: 110 }
      ],
      field: { name: 'the east meadow', x: 2450, z: -1300 }
    },
    {
      name: 'Over to the creek fields',
      line: 'Straight on over the woods under a tall cloud, or the pretty way round: down to the pond, where a boat lies at the dock.',
      hour: 12.5,
      clouds: [
        { x: 2550, z: -1500, name: 'the meadow cloud' },
        { x: 3450, z: -2200, name: 'the tall cloud over the woods', high: 110 },
        { x: 2925, z: -2540, name: 'the small cloud over the pond', sight: 'pond', high: -130 }
      ],
      field: { name: 'the creek fields', x: 4350, z: -2950 }
    },
    {
      name: 'Up to the far pasture',
      line: 'A short hop north. Or east first: a balloon is up this afternoon, and its cloud lets you circle right beside it.',
      hour: 15,
      clouds: [
        { x: 4350, z: -3150, name: 'the creek cloud' },
        { x: 4950, z: -3250, name: 'the cloud by the balloon', sight: 'balloon' },
        { x: 3850, z: -4000, name: 'the cloud on the way' }
      ],
      field: { name: 'the far pasture', x: 3900, z: -4725 }
    },
    {
      name: 'The long way west',
      line: 'The longest leg of the day. The tall cloud over the hill is the quick way. South of it someone has a fire going at the camp by the woods.',
      hour: 17.75,
      clouds: [
        { x: 3800, z: -4900, name: 'the pasture cloud' },
        { x: 2700, z: -4500, name: 'the tall cloud over the hill', high: 110 },
        { x: 2925, z: -5290, name: 'the small cloud over the camp', sight: 'camp', high: -100 },
        { x: 1850, z: -4250, name: 'the west cloud' }
      ],
      field: { name: 'the town meadow', x: 875, z: -3650 }
    },
    {
      name: 'Home before dark',
      line: 'The evening air is like glass. One long glide home, or the scenic way: the chapel with its lit window, and the old tower by the field.',
      hour: 19.4,
      clouds: [
        { x: 950, z: -3450, name: 'the town cloud' },
        { x: 275, z: -3320, name: 'the small cloud over the chapel', sight: 'chapel', high: -120 },
        { x: 330, z: -2480, name: 'the tall evening cloud', high: 110 },
        { x: -690, z: -1770, name: 'the small cloud by the tower', sight: 'tower', high: -130 }
      ],
      field: { name: 'the landing field', x: 36, z: -1575, own: true }
    }
  ]
});
