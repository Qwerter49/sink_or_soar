# One career on several devices

A Cloudflare Worker (`worker.js`, named `sinkorsoar-careers`) with a D1 database (`schema.sql`, binding `DB`), beside the shared scoreboard
(`tools/scores/`) in the same Cloudflare account, on the Workers Free plan. The game's half is `src/services/career-link.js` (which career wins, the
backups) and `src/ui/career-link-ui.js` (LINK A DEVICE). Test: `npm run career-link`.

**How it works:** one device shows a code of 8 letters, which works once and for 15 minutes. The device that types it gets the career's key, a random
256-bit number, and from then on both save to and read from the same row. Every save has a number (`rev`), and a save counts only on top of the newest one,
so a device that was away can't overwrite what another flew.

**What is stored:** the saves of career mode (`KEYS` in `career-link.js`) with the pilot name in them, whether a phone or a computer saved last, how many
devices are linked, and when. No email, password or IP address. The key itself is only on the devices; the database has its SHA-256. While a code
is valid the key stands beside it. When the last device unlinks, the career is deleted. The game, the DEV page and TEST CHANGES have careers apart.

**Limits:** 10 tries of a code (or new careers) and 60 saves a minute from one address, counted by Cloudflare and never written down; the count is per Cloudflare
location and approximate. What protects a code is its length: 23^8, about 78 billion, for the few that are valid at a time. A career holds 200,000 characters
at most, and 300 new ones a day can be made.

**Cost:** none on the Workers Free plan, which stops at its limits instead of charging (100,000 requests and 100,000 rows written a day, shared with the scoreboard and
the other Workers of the account; 500 MB for a database). A save writes one row, and a device saves at most every 30 s while you play. Over the limit the game says
that there is no connection and saves later. **If the account ever goes to Workers Paid, use past the limits is charged:** set a spending limit then.

It is at `https://sinkorsoar-careers.sinkorsoar.workers.dev` (`CAREERS_URL` in `src/services/career-link.js`), set up on 2026-12-31.

**Update** (with `wrangler`, logged in to the Cloudflare account): `wrangler deploy`; after a change to `schema.sql`,
`wrangler d1 execute sinkorsoar-careers --remote --file schema.sql`. A push to GitHub does not do it.
