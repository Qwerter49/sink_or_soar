/* The frame of the Jungfrau map (docs/JUNGFRAU.md), shared by the tools that make its data.
   The game's frame: metres, x to the east, z to the south (-z is north), 0,0 at HOME: the Swiss grid point 2,640,000 / 1,160,000 (LV95),
   which lies on the meadows of Kleine Scheidegg, under the Eiger's north face. Heights are metres above the sea.
   Swiss grid north is taken as true north: here the two differ by less than one degree. */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const RAW = path.join(root, 'tmp', 'jf'); // the downloads and what is worked out from them on the way (not in Git)
export const HOME = { e: 2640000, n: 1160000 };
export const HALF = 20480; // m: the fine map is a square this far to each side of HOME (the engine's ground tiles: 10 m x 32 cells x 2^7)
export const BOX = { e0: HOME.e - HALF - 520, e1: HOME.e + HALF + 520, n0: HOME.n - HALF - 520, n1: HOME.n + HALF + 520 }; // whole km tiles around it

/* Swiss grid (LV95) <-> longitude and latitude (WGS84): swisstopo's short formulas, good to about a metre. */
export function lonLat(e, n) {
  const y = (e - 2600000) / 1e6,
    x = (n - 1200000) / 1e6,
    lon = 2.6779094 + 4.728982 * y + 0.791484 * y * x + 0.1306 * y * x * x - 0.0436 * y * y * y,
    lat = 16.9023892 + 3.238272 * x - 0.270978 * y * y - 0.002528 * x * x - 0.0447 * y * y * x - 0.014 * x * x * x;
  return [(lon * 100) / 36, (lat * 100) / 36];
}
export function swissGrid(lon, lat) {
  const p = (lat * 3600 - 169028.66) / 10000,
    l = (lon * 3600 - 26782.5) / 10000;
  return [
    2600072.37 + 211455.93 * l - 10938.51 * l * p - 0.36 * l * p * p - 44.54 * l * l * l,
    1200147.07 + 308807.95 * p + 3745.25 * l * l + 76.63 * p * p - 194.56 * l * l * p + 119.79 * p * p * p
  ];
}
