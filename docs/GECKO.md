# The Moyes Gecko 155

A kingposted intermediate glider from Moyes, between the Malibu and the Litesport. In the game since DEV Build 633: in the glider list, in the sport
class, in the Wingman Weekend and in career mode's shop (used $700, new $2,800). The Arcade does not have it.

## Sources

- Moyes' pages for the Gecko: product, specifications, options and prices, colours (moyes.com.au/products/hang-gliders/gecko).
- The Gecko owner's manual, version 3 (December 2016), and the German manual of the DHV type test (01-0490-16).
- Wills Wing's Sport 3 155 specifications and owner's manual, for the comparison.
- The owner's screenshots of Moyes' four colour selectors, two photos of the name on a sail, Moyes' logo and a photo of the bird on a sail: project
  files `sail-designs/gecko_*`, `moyes_logos.png`, `moyes_bird_on_sail.jpg`.

## The real glider against the Sport 3

| | Gecko 155 | Sport 3 155 |
|---|---|---|
| Area | 14.4 m² (155 sq ft) | 14.4 m² (155 sq ft) |
| Span | 9.66 m (31.7 ft) | 9.6 m (31.5 ft) |
| Aspect ratio | 6.5 | 6.4 |
| Nose angle | 124° | 127° to 129° |
| Weight | 29.5 kg (65 lb) | 26.3 kg (58 lb) |
| Battens a side | 8 on top, 2 under | 8 on top, 2 under |
| Double surface | 70% at the root to 90% at the tip | about 80% |
| Never-exceed, manoeuvring speed | 85 km/h, 74 km/h | 85 km/h, 74 km/h |
| Stall | 32 km/h on the spec page, 26 km/h in the manual | 30 km/h (min sink) |
| Top speed | "90+ km/h" (56 mph) on the spec page | 85 km/h (53 mph) |
| Best glide | 13:1 at 40 km/h | not published |
| Pilot weight | 55 to 86 kg, best 70 to 85 kg | 68 to 113 kg |

On paper they are twins. What the makers and the reviews single out on the Gecko is its VG: loose it is a docile glider, full it is a different one.

## What it is in the game (the owner's description, 2026-12-30)

- **VG loose: the Sport 3.** Every flight number that the Gecko's entry in `GLIDERS` (`src/config/gliders.js`) leaves out is copied from the Sport 3
  below the table. Its own with the VG loose: span, weight, the names, and the wing's outline.
- **VG full: 5 mph faster.** It trims at 35 mph (Sport 3: 30) and tops out at 85 km/h + 5 mph = 93 km/h (`vgFull.vMax`, blended by
  `src/sim/vg.js`); it glides a little better at speed and rolls a little stiffer than the Sport 3 with its VG full.
- **Wingovers: 5° less bank**, 140° (`woBankMax`; Sport 3 145°).

Where the published numbers say something else:

- The top speed gap is 3 mph on paper (56 against 53), not 5. The manual's never-exceed speed is 85 km/h, the same as the Sport 3's; the game's
  93 km/h at full VG is the owner's wish, above the placard.
- The 35 mph trim at full VG is the game's way to make "the VG does more" felt. It is 2 mph above the Litespeed RX's (33). No source gives a trim
  speed with the VG full.
- No maker publishes a bank angle for wingovers: both manuals forbid aerobatics and limit bank to 60°. The 5° is the owner's.
- The real Gecko is 3 kg heavier and is built for lighter pilots. Neither is in the flight model.

## The wing

`OUTLINES.gecko` in `src/render/wing-shape.js`: the Sport 3's plan swept to the Gecko's 124° nose angle, 9.66 m span, 14.4 m², 8 battens a side, the
undersail from 70% of the chord at the root to 90% at the tip. `npm run wing-shape` checks span and area against these.

The trailing edge is drawn in between the battens with the VG loose and is a clean line with it full (the owner, 2026-12-30). That holds for
every glider with a VG: `skin` in `wing-shape.js`.

## The sails

The Gecko gets what Moyes' colour selector offers and nothing else: none of the game's own designs, and Moyes' colours in place of the workshop's
twelve. `src/render/sail-layouts.js` (geckoTechnora, geckoFlash, geckoAsym, geckoDacron) paints them; `MAKERS` in `src/config/glider-setup.js`
keeps the other designs away. One design is the whole sail: its undersail and the top that goes with it. Without a pick every row has the colour of
the selector's own picture.

| Design | Rows (stock colour) | Painted as |
|---|---|---|
| Technora, one panel (as it comes) | Batten tapes (black), Undersurface (orange) | A top of film that shows the undersurface through it, grey film behind the end of the undersail, a white rim, tapes on the battens |
| Flash | Batten tapes (black), Inner section (orange), Flash (black), Flash shade (cobalt blue), Outer section (neon red) | The same top; underneath a flash and its shade from the front edge at a third of the span back to the trailing edge near the tip |
| Asymmetric | Batten tapes (black), Right panel (neon red), Left panel (true blue) | The same top; underneath the right panel's colour runs on to a black Moyes bird on the left wing, with the left panel behind it |
| Dacron | Leading edge (white), Top surface (white), Undersurface (white) | Cloth all over |

Colours: the 14 of the selector for cloth, 7 for batten tapes, 3 for the Dacron leading edge. The rim of a Technora sail is white only, so it has no row.
The colour values are the selector's chips; "Black" is drawn a little off black.

**Print** (workshop, Topsail): the Gecko name or the Moyes bird.

- The name is traced from a photo of it on a sail. It lies on the left wing only, 1.2 m wide, and reads from behind the glider, as on the real one.
  Dark on a light sail, white on the rest.
- The bird is traced from Moyes' logo: the bird alone, without the lettering (the owner's word). It lies across the keel, 2.2 m from wing tip to
  wing tip, its body about 45% of the root chord behind the nose, as in the photo of a Litespeed.
- Both are loops of points, printed in real metres on the wing (`printed` in `sail-layouts.js`), so they keep their shape on any outline.

**Litespeed RX.** The row that Moyes' selector calls Boomerang now colours the Moyes bird across the keel, on top and (mirrored, to read from below)
underneath. The row's id is still `boom`, so colours picked before carry over.

**Career mode.** A used Gecko comes with the Dacron sail in white, which stays until a new sail is bought (`USED` in `glider-setup.js`); a new one
comes as Technora and opens the workshop.

## Choices that are not the owner's

Made while building; change them freely: the prices ($700 used, $2,800 new, $900 for a new sail); Technora as the sail it comes with; the used
Gecko's white Dacron; the bird's place and size on the Gecko; the full-VG trim, glide and roll numbers; the Gecko in the middle storage box of a
free Full day when it is the glider you picked last; `strength: 46`, the weakest of them (PHYSICS.md section 2, Breaking up).
