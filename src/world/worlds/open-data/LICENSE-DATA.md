# Open map data in this folder

The game code is MIT licensed. The data in this folder is not: each source keeps its own terms.

- **lookout-detail.js**, `chm` (canopy heights): derived from USGS 3D Elevation Program lidar (GA Statewide B1 2018). U.S. Government public domain. Credit: U.S. Geological Survey.
- **cloudland-detail.js**, `chm` and `dem` (ground heights): derived from USGS 3D Elevation Program lidar (GA Statewide B1 2018 point cloud; GA Statewide 2018 B18 1 m DEM). U.S. Government public domain. Credit: U.S. Geological Survey.
- **covenant-detail.js**, **pointpark-detail.js** and the Lookout backside sets (**backl-detail.js**, **backm-detail.js**, **backn-detail.js**, **backs-detail.js**): `chm` from Meta and World Resources Institute global canopy height maps v2 (10 m p95), CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/), resampled; `dem` from USGS 3DEP 1 m lidar DEMs (GA Statewide 2018 B18, TN Hamilton County B25), public domain.
- **lookout-detail.js**, **cloudland-detail.js**, **covenant-detail.js**, **pointpark-detail.js** and the four backside sets, `bld` (buildings) and `pow` (power lines (none shipped now)): derived from Overture Maps release 2026-12-16.0, which includes data © OpenStreetMap contributors. Available under the Open Database License 1.0 (https://opendatacommons.org/licenses/odbl/1-0/). This extract is a derivative database and is shared under the same license.

- **hills-detail.js** (the training hills): `near` and `wide` (ground heights) and `trees` (tree heights) from USGS 3DEP lidar (GA Statewide 2018 B18), public domain; `cover` from ESA WorldCover 2021, CC BY 4.0. Made by `tools/make-hills-data.mjs`. The two buildings in `../hills-ground.js` are from Overture Maps, ODbL 1.0, as above.

- **../jungfrau-data.js** and **../jungfrau-fine-data.js** (the Jungfrau map, one folder up: `base`, the ground of the whole region every 40 m, and `fly`, the ground of the flying area every 10 m): derived from swissALTI3D, the lidar ground model of the Swiss Federal Office of Topography, 2 m grid, editions of 2022 to 2025. Free geodata of swisstopo: it may be used, distributed, processed and used commercially, and the source must be named. Credit: **©swisstopo** (Bundesamt für Landestopografie swisstopo), https://www.swisstopo.admin.ch/en/terms-of-use-free-geodata-and-geoservices. Made by `tools/jungfrau/` (fetch.mjs, mosaic.mjs, make-data.mjs); the downloaded tiles are not in this repo.
- **../jungfrau-cover-data.js** (the Jungfrau map's land cover, a kind of ground every 20 m): from ESA WorldCover 2021 v200, CC BY 4.0. Credit: © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. Made by `tools/jungfrau/cover.mjs`.

Generator scripts: `map-detail/tools/` (fetch_lidar.py, fetch_overture.py, build_lookout_detail.py).

Henson's Gap sets (h*-detail.js, HENSONS MAP DEV, 2026-12-22): ground from USGS 3DEP lidar DEMs (TN West 2019, public domain); tree heights from USGS lidar (hlaunch, hridge) and from Meta and WRI global canopy height v2, CC BY 4.0 (hvalley); buildings from Overture Maps 2026-12-16 under ODbL 1.0, as above.
