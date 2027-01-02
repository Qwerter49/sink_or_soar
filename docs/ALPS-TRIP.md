# The Swiss Alps in career mode (DEV Builds 729, 747)

The owner, 2026-12-31: the Alps "should unlock maybe 10 flights after you get a sport 3/gecko and it should be a big deal. You need to pay for your
plane ticket there, $300. Build out a career progression out there. With sport and open tasks as well as discovery points and it ends in a
3 day comp." And: a pilot should never be bored of a map, so Lookout, then Henson's Gap, then Europe.

Behind `SW_FEATURES.alpsCareer` (docs/DEV-ONLY.md). The rules are in `src/modes/career-alps.js`, the pages in `src/ui/career-alps-ui.js`, the
flight in over the peaks in `src/scenes/alps-arrival.js`, the set-up areas and places in `src/world/worlds/jungfrau-career.js`. The map itself
is docs/JUNGFRAU.md. The days' weather there, clouds and lift are the map's. The Cup's scoring also runs the race at Valle de Bravo
(docs/VALLE.md): a change in `raceFlight`, `closeRace` or `readRace` changes both.

## The way through it

1. **The invitation.** 10 flights after your first Sport 3 or Gecko, and once you know Henson's Gap (5 flights there), Greg brings a postcard
   from Lena in Mürren. The goal line counts down to it from the day you buy the glider.
2. **The ticket.** $300, there and back, every trip. You need your own glider, pod, helmet and parachute. All your gliders come along.
3. **The arrival.** The camera flies past the Eiger, the Mönch and the Jungfrau, over Interlaken
   and down to the ramp on the Niederhorn, and Lena meets you. You can skip it.
4. **Four launches.** The Niederhorn is the main one, where every trip begins (the owner, 2026-12-31: "probably make it the main one"). Two
   Alpine tasks open Mürren, five open Männlichen, 14 places found open the Schilthorn. Which one you fly is picked in the morning, as at
   Henson's Gap. A career whose first trip was before the Niederhorn was there keeps the old gates (`RULE.early`): nothing closes again.
5. **Tasks.** Alpine ones (time, height, the Eiger, the Jungfraujoch, landing in the other valley), then the map's sport courses at each
   launch, and its open ones once you have made goal on a sport course there. The TASKS page lists those not open yet with what opens them (Build 767). Those far from the Niederhorn (the Eiger, the passes, the
   Schilthorn) are on its list only once Männlichen is open. Any double surface glider may fly both.
6. **The Jungfrau Cup.** Eight Alpine tasks, one of them a course to goal, open it. Three days, one launch and one course a day: the Niederhorn, then two of
   the others, drawn. A day is noon to 4 PM with your glider set up (Build 823). Your best
   flight of the day counts, ten other pilots, a trophy.
7. **Home** whenever you like. The next trip is another ticket, and the Cup is back seven days after the last one.

The trip to Rio (docs/RIO.md, "In career mode"; DEV only) comes before this one and works the same way.

## Numbers Claude picked (the owner may change any)

With the Tour (docs/TOUR.md) the Cup also pays Tour points, once a season, and its field is the Tour's six rivals, Lena, Reto, Anouk and Greg.

Ticket for each trip; 5 flights at Henson's first; 2 tasks for Mürren, 5 for Männlichen, 14 places for the Schilthorn, 8 tasks for the Cup; Cup entry $100,
prizes $1,500, $750 and $400, recognition 300, 180 and 120, for everybody else 40. A Cup flight is worth up to 1,000 points: 500 for the
distance, 100 for goal, 300 for speed, 100 for a safe landing. The other pilots' results are worked out by their skill and the day, and
`src/modes/cup-pilots.js` flies them round the course so on your first flight of the day: they wait in the air by launch and set out as the climb
window ends. There is no aerotow, storage box, office or big job in the Alps; work by the hour is.

## Your van and your first flights (DEV Build 770)

- The van stands at all four launches (`VANS` in `src/world/worlds/jungfrau-career.js`), and the day begins in it (docs/VAN-HOME.md).
- You set your glider up from its bag before you fly (`SW_FEATURES.setupFirst`, at every site with a set-up area).
- The first flight off each launch follows Lena's chalk talk as task points (`GUIDE` in `src/modes/career-alps.js`, shown by `src/ui/alps-guide.js`,
  `SW_FEATURES.alpsGuide`). They stay until you have landed in a landing field from that launch. No course is flown with them unless you picked one.
  If a chalk talk's route changes, change `GUIDE` with it.
