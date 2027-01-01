# Hosting, downloads and what stays on a player's device

Measured on 2027-01-01 with DEV Build 774 and the live v1.1.1 in Chromium, sizes as sent (compressed). MB = 1,000,000 bytes.

## What a player downloads

|                                                        | Phone                                 | PC (Ultra)                                          |
| ------------------------------------------------------ | ------------------------------------- | --------------------------------------------------- |
| The menu, first visit                                  | 2.05 MB in 268 files                  | 2.56 MB in 309 files                                |
| Lookout or Henson's Gap (one shared map), first flight | 1.96 MB in 35                         | 1.96 MB in 35                                       |
| Swiss Alps (one map for the four launches)             | 0.81 MB in 11                         | 2.99 MB in 13                                       |
| Swiss Alps on Max                                      | not on phones                         | 9.26 MB in 16 (two photos, 6.05 MB, and the houses) |
| Florida (DEV only)                                     | 1.70 MB in 7                          | 1.70 MB in 7                                        |
| Training hills                                         | 0.09 MB in 4                          | 0.09 MB in 4                                        |
| Music, each track when it first plays                  | 0.64 to 0.98 MB, 2.94 MB for all four | the same                                            |

Coming back with nothing published in between: nothing but the page itself. **After any publish, also of DEV, a browser had to download everything again:** every address carries
the build, and GitHub Pages gives every file a new date, so a browser can't even be told "unchanged". Since Build 776 the maps, the mountain photos and the
music are kept (next part). The menu's scripts still come again with every release.

**The wait is the phone's work, not the download.** On a slowed down processor (a quarter of the test computer) and a 10 Mbit/s line, Lookout took
about 2 s to download and 15 to 20 s to unpack and build. Since Build 781 that is about 9 s in all.

## How a launch got twice as fast (Build 781)

The first launch at Lookout, phone settings, processor slowed down to a quarter, 10 Mbit/s with 80 ms delay, drawing itself left out:

|                             | Build 778 | Build 781 |
| --------------------------- | --------- | --------- |
| Map downloaded and unpacked | 4.0 s     | 2.1 s     |
| Map built                   | 11.3 s    | 3.4 s     |
| Loading screen gone         | 16.9 s    | 9.1 s     |
| The picture moves           | 19.4 s    | 9.4 s     |

From one run to the next it differs by about 0.4 s. Until the picture moves, Henson's Gap went from 14.9 to 6.8 s and the training hills from 4.6 to 3.8 s. A computer at full
speed on the same line, Lookout on High: 9.9 to 6.9 s.

What does it, and where:

- **Work beside the page** (`src/util/away.js`): workers unpack the map data and work out the pictures of the rock and the clouds while the download runs. Meanwhile
  the page makes the renderer and the first shaders (`SW.whileLoading` and `EARLY` in `src/world/world-files.js`). A browser without workers does it all on the page:
  about 2 s longer.
- **What the camera sees first** (`E.completeView` in `src/world/engine-world.js`, called before every picture): the ground's tiles, the near ground's colours (phones),
  the woods and Lookout's cliffs (phones). The rest follows, a few ms a frame. What comes into view before its turn is built at once, so there is never a hole:
  `tests/first-view.cjs`.
- **The plan for the trees** (`src/world/worlds/tree-plan-data.js`, 18 KB): which of the 230,000 to 280,000 spots that the scatter tries get a tree. It counts only while the ground,
  the houses and the roads are those it was made with; otherwise the spots are all tried again, 1.7 s longer, and `tests/tree-plan.cjs` fails until
  `npm run site-cards` has run.
- **Heights only where asked for:** the 40 m and the far grid fill in point by point (`startGrid` in `engine-world.js`).
- **The sun's shadows** (`sunVis`) leave out the fine detail of the ground where it can't reach the line to the sun (`fineOver` in `lookout.js`, held to by `tests/cliff.cjs`).

## The flight in on a career trip (Build 820)

Its camera does some 1,000 m/s. On the slowed phone above, a piece of ground took 28 ms and 4 were made a second, so at Moab the ground was still coarse at the end
of the 28 s, and up to 217 pieces waited, many for places long passed. Now no picture at Moab, Rio or the Niederhorn is short of a piece, and the first one comes
0.3 to 1.1 s sooner. What does it:

- **A piece takes 8 to 12 ms.** Most of the time was the walk toward the sun for the hills' shadows (`sunVis` in `engine-world.js`). It gives the same values, but asks only
  the grids that it comes over, and the grids are laid out so that the browser reads them faster. Every launch and flight gains from it.
- **The ground is made ahead of the camera** (`prepare` in `src/scenes/alps-arrival.js`, `E.readyFor`, `readyFor` in `terrain-tiles.js`): up to 6 s ahead, with 42% of the time
  on a phone. A device that can't keep up sees the coarser ground a little longer, as before, not a standstill. A new flight in only needs its path in `WAYS`.
- **What the camera has passed is no longer built,** in any flight.

Test: `tests/arrival-ground.cjs`. Not measured on a real phone.

## Files that stay on the device (Build 776)

`src/util/kept-files.js`: a big file is asked for by a mark of its own content (`SW.fileMarks` in `site-cards.js`) and the browser uses its copy however old. The
address changes only when the file does. Each copy is checked against its mark. `npm run check` fails when a file changed and its mark did not:
run `npm run site-cards`. To add a file: `EXTRA` in `tools/file-marks.cjs`, and load it with `SW.keptFile`. The browser cleans up its cache by itself.

A map file that fails is tried twice more by itself (once more when it stalled) before the launch says so.

## What the game saves on a device

| What                                                | Where                                                                    | How much                                                            | When it is full                                                                                                      |
| --------------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Career, bests, competitions, settings               | localStorage, about 5 MB for the game, DEV and the try-out page together | a career: 1 KB new, about 5 KB with everything done                 | `src/services/save-room.js`: drawings of best flights go first, biggest first, nothing else; then the player is told |
| Drawings of best flights (`track.*`, `dayTracks.*`) | the same                                                                 | about 7 KB for half an hour of flying; one for each best            | as above                                                                                                             |
| Photos and videos (MY CLIPS)                        | IndexedDB                                                                | no limit of ours: the player deletes them, the page shows the total | the new clip stays in memory and the player is told to save it                                                       |
| Maps, scripts, pictures, music                      | the browser's cache                                                      | at most some 25 MB for everything there is                          | the browser throws out the oldest                                                                                    |

- Browsers clear a site's saves when the device runs out of space, the least used sites first, unless the site asked to be kept. The game asks once a career has a
  flight (not in Firefox, which would put a question on screen).
- **Safari clears everything a site saved after seven days of use without a visit to it.** Only a linked career (`tools/careers`) survives that.

## Where it runs, and its limits

| Part                   | Service                                                                      | Limit                                                              | Today                      |
| ---------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------ | -------------------------- |
| The files              | GitHub Pages                                                                 | site 1 GB; 100 GB of traffic a month (soft)                        | three copies, 44 MB packed |
| sinkorsoar.com         | Worker `sinkorsoar-files` on Cloudflare, static files only, since 2027-01-01 | **no limit on requests, no charge**; 20,000 files, 25 MiB a file   | 1,267 files                |
| www.sinkorsoar.com     | Worker `sinkorsoar`, Workers Free                                            | 100,000 requests a day, one for each visitor who types `www`       | a few                      |
| Scoreboard and careers | two Workers and D1 in another account, free                                  | 100,000 requests and 100,000 rows written a day, 500 MB a database | see their READMEs          |

### Why the files are on Cloudflare

Until 2027-01-01 a Worker passed every file on from GitHub Pages, and each one counted against 100,000 free requests a day. A first visit with one flight is some 310
requests on a phone and 350 on a PC, or some 85 and 125 with the page's files joined (`tools/join-files.mjs`): 300 to 1,200 first visits a day, and after that the
whole game was unreachable until midnight UTC. Requests for static files are free and not counted, and the address and the saves stayed as they were. An unchanged file keeps its
ETag from one publish to the next, so a browser that asks is told "unchanged". R2 is not needed: it asks for a payment method and charges past its free part.

How it is set up, checked and undone: [tools/domain/README.md](../tools/domain/README.md).

## The repository

67 MB to clone: about 18 MB of it is world data, 8 MB pictures in `docs/`. Nothing needs cleaning. Rewriting its history would save little and break every clone. One new map photo adds its
full size for good each time it changes, so commit those rarely.
