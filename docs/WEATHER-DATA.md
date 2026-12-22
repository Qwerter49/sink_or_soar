# Real weather data for a future dynamic weather system

Research only (Dec 22, 2026). Nothing in the game changes. Today's thermals (the per-world slots in
`src/world/worlds/lookout.js` and `hensons.js`, cloud base in `src/world/cloud-base.js`) stay as they are.

## XC Skies

- What it is: a subscription map app that runs its own soaring algorithms on NCEP model output
  (layers, Skew-T, point forecasts, route forecasts). Source: xcskies.com/about.
- API or export: none found on its public pages or its docs site (docs.xcskies.com lists only
  account and map tutorials). No developer access is advertised, for subscribers or anyone.
- Terms (xcskies.com/terms): content is "for your personal non-commercial use only"; you may not
  "copy, reproduce, transmit, publish, display, distribute ... or create derivative works";
  "Any other use ... is strictly prohibited" unless they expressly authorize it.
- So: a subscription lets a subscriber look, not pull. Putting its numbers into the game (even by hand, or
  by scraping the logged-in site) needs XC Skies' written permission. The route is to ask them.
- Most of what XC Skies shows comes from the same free NOAA models listed below, so the game can
  get the same raw inputs without them.

## Open and free sources

| Source | What it gives | Resolution | Cost / licence | Browser fetch |
|---|---|---|---|---|
| Open-Meteo (HRRR, RRFS, GFS models) | Boundary layer height, CAPE, lifted index, CIN, sensible heat flux, temp, dew point, low/mid/high cloud, wind at pressure levels; hourly; past days and archived forecasts | HRRR/RRFS 3 km, GFS ~13-25 km | Free, non-commercial, no key, CC BY 4.0 (credit Open-Meteo); limit 10,000 calls/day | Plain JSON over HTTPS; works from a normal web page |
| NOAA HRRR/RRFS raw (AWS/Google open data) | Everything above and more, full grids | 3 km, hourly | Public domain | No: GRIB2 files, needs a build-time script |
| RASP / BLIPMAP sites | Thermal strength (W*), top of lift, cu base, already computed | ~1-4 km, regional | Run by volunteers; terms vary per site | Images, not data; no Southeast US site found |
| Windy soaring layer, meteoblue | Thermal forecasts | varies | Commercial, no free reuse | No |

**Pick: Open-Meteo with the HRRR model** (RRFS when HRRR is retired). It has every input needed,
is free for a free hobby game, gives history for repeatable "real days", and is one HTTP call per site.

Caveat: a Claude artifact page may block calls to outside sites. So the plan bakes data in at build
time first, and treats live fetch as an optional extra later.

## Plan

1. **Weather day file.** A small script (run by hand, not in the game) asks Open-Meteo for one site
   and one date (forecast or past day) and saves `weather/<site>-<date>.json`: hourly zi (boundary
   layer height), surface sensible heat flux, temp, dew point, low cloud cover, CAPE, and wind at
   surface / 850 / 700 hPa. A handful of good real days for Lookout and Henson's ship with the game.
2. **Turn it into sim numbers** (new file, e.g. `src/sim/weather.js`, not touching today's thermals):
   - Thermal strength: W* = (g/T x H x zi)^(1/3), H = heat flux / (rho x cp). Typical 1-3 m/s.
     Climb in a core is about 1.2-1.5 x W*.
   - Cloud base: about 125 m x (temp - dew point) above the ground. Top of lift = lower of zi and
     cloud base. Cumulus only if cloud base is below zi.
   - Thermal spacing: about 1.5 x zi between cores; core radius about 0.1-0.2 x zi.
   - Cloud cover and CAPE: how many thermals get a cumulus, and a cap for overdevelopment.
   - Wind by height: from the surface and pressure-level winds, for drift and ridge lift.
3. **One switch.** A `weather` object (`{wStar, top, cloudBase, spacing, cuChance, windByHeight}`)
   that a world can read when a "real weather" option is on. Off by default, so each world keeps its
   hand-placed thermals until the new system is ready.
4. **Later:** time of day (thermals grow from morning to mid-afternoon using the hourly values),
   a live "today" option if the page can fetch, and credit "Weather data by Open-Meteo.com" on screen.

## Sources

- https://www.xcskies.com/about
- https://www.xcskies.com/terms
- https://docs.xcskies.com/
- https://open-meteo.com/en/docs/gfs-api
- https://open-meteo.com/en/terms
