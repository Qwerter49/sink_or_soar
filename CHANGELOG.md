# Changelog

Builds are numbered as they are shared. The build in play is shown on the main menu.

## Build 425r (2026-12-21): the back side of Lookout

The map update from DEV Build 425, on top of 424r.

- The ground behind launch now follows the real plateau for about 6.5 km, with light tree, ground and building detail along the east face (four new sets in `src/world/worlds/open-data/`, about 0.38 MB).
- Where the detail sets overlap, the ground comes from the set a point sits deepest inside.
- LICENSE-DATA.md now lists the backside sets (same sources and licenses as Covenant and Point Park).

## Build 424r (2026-12-21): all DEV work through Build 424

Everything from DEV builds 402 to 424, on top of 401r.

- Real map detail: lidar trees and buildings at Lookout, real ground at Cloudland Canyon (replacing the hand-made ridge), and light detail sets at Covenant and Point Park. Credits show on the main menu.
- Open map data lives in `src/world/worlds/open-data/` under its own licenses (USGS public domain, CC BY 4.0, and ODbL 1.0 for building data from Overture Maps and OpenStreetMap). See LICENSE-DATA.md there; the game code stays MIT.
- Finer touch input, fewer popups, a 2x speed button and a second invert option for pull in / push out.
- Wingovers and dives reworked at 2x, and wingover height loss now differs by glider (better gliders lose less).
- Terrain data files are packed smaller (new `src/util/unpack.js`).

## Build 401r (2026-12-21): one link for PC and phone

- One link now picks the graphics for the device: full graphics on PC, the lighter phone profile on touch-first phones and tablets.
- Add `?gfx=full` or `?gfx=phone` to the address to choose by hand; the choice is remembered on that device. `?gfx=auto` goes back to the automatic pick.
- The GRAPHICS (High/Low) picker shows again on PC.

## Build 400r (2026-12-20): first pilot candidate

The first build meant for outside pilots, and the first build in this repository.

- Simulator: Lookout, Henson's Gap, the Milk Run and the joined map; cross-country, competition, freestyle, rivals, highlights, spectate and flight analysis.
- Gliders: Falcon 4 170, Sport 3 155, Litespeed RX 4 and the arcade Stunt Wing.
- Arcade: frozen copy of the original game (Birg, Streif, Mystery Park).
- This build uses the phone profile (lighter graphics, quality picker hidden) on every device.
- To check: earlier builds touched the ground briefly on Lookout launches (SOS-3).
- Known issue: the shared scoreboard only works inside the claude.ai artifact viewer; elsewhere the game keeps local bests.

Earlier builds (up to 400) were developed as claude.ai artifacts under the names Ground Horny and Lift Horny and are not in this history.
