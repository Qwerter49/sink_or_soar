# The shared scoreboard

A Cloudflare Worker (`worker.js`, named `sinkorsoar-scores`) with a D1 database (`schema.sql`, binding `DB`), on Cloudflare's free plan
(5 million rows read and 100,000 written a day). The game's half is `src/services/online.js` (sending and fetching) and the ALL PILOTS side of
the scoreboard page (`src/ui/scoreboard-ui.js`). Test: `npm run scores`.

**What is stored:** a random id made on the device, the pilot name, when that device first and last opened the game, its build, how many flights
ended, the best flight on each board, and one row a flight (when, mode, site, glider, how it started and ended, time, distance, height,
score, phone or computer, build). No email, password, IP address or location.

**Boards** (all time and this week, the week starting Monday UTC; the game and the DEV page are kept apart):
`time` the longest airtime, `dist` the farthest from launch (or the task distance, if more), `comp` the best competition day, `aero` the best
freestyle flight. A crash, an injury, a tow start, a DEV start and the training hills don't count. A flight under 30 s goes on no board.

**Private page:** `<worker address>/admin`, password = the Worker's secret `ADMIN_KEY`. All players with flights, airtime and favorites, one
pilot's flights, the newest flights and each day's totals, in New York time. DEV, the try-out page and devices marked as the owner's are left
out unless asked for. It can hide a pilot from the boards. Change the password by setting the secret again.

**Free plan:** at most 4,000 flight rows a day and 200 a pilot are written (`ROWS_PER_DAY`), and rows older than a year are removed when the
page is opened. The plan has no charges: past a limit the database refuses until the next day, and the game goes on without it.

It is at `https://sinkorsoar-scores.sinkorsoar.workers.dev` (`SCORES_URL` in `src/services/online.js`), set up on 2026-12-30.

**Update** (with `wrangler`, logged in to the Cloudflare account): `wrangler deploy`; after a change to `schema.sql`,
`wrangler d1 execute sinkorsoar-scores --remote --file schema.sql`; new password: `wrangler secret put ADMIN_KEY`.
Deploy again after changing `worker.js`: a push to GitHub does not do it.

**Limits:** the game runs in the player's browser, so a determined player can send a made-up score. The Worker refuses impossible ones and floods.
