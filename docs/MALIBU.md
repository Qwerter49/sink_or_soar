# The Moyes Malibu 2 166

A single surface beginner's glider from Moyes. In the game since DEV Build 675: in the glider list, in the sport class, in the Wingman Weekend and in
career mode's shop. The Arcade does not have it.

The owner's word (2026-12-30): "it should basically be a falcon".

## Sources

- [Moyes' specification page](https://www.moyes.com.au/products/hang-gliders/malibu2/specifications), the 166 column: 15.4 m2, 9.2 m span, AR 5.5,
  nose angle 120.5 degrees, 15 battens on top and none below, 23 kg, pilot 60 to 110 kg, Vne 85 km/h, Va 55 km/h, maximum speed 70 km/h, trim 32 km/h,
  stall 22 km/h, best glide 9.5:1 at 38 km/h.
- The owner's screenshot of Moyes' color selector, and a photo of a Malibu 2 with the name on it.

The 166 and not the 188: it is the one nearest the Falcon 170 in size.

## In the game

- **It flies as the Falcon.** Every flight number that its entry in `GLIDERS` leaves out is the Falcon's, and `like: 'falcon'` gives it the Falcon's
  wingovers, flare and tasks. Its card shows Moyes' Vne, Va and best glide; what it does in the air is the Falcon (top speed 77 km/h).
- **The wing** is the Falcon's shape (13 battens, not Moyes' 15), scaled to the Malibu's span and area.
- **The sail** (`malibuRim` in `src/render/sail-layouts.js`): Moyes' colors only. Rim (scarlet), mainsail (Technora, or cloth), undersurface (neon
  red, which shows round the front tube from below), white batten pockets, and the name on the left wing, traced from the photo.

## Choices that are not the owner's

Change them freely: the career prices (used $150, new $450, $300 for a new sail), strength 90 as the Falcon's, the default colors (those of the
selector's picture), and the size and place of the name.
