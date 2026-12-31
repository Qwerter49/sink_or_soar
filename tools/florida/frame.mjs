/* The frame of the Florida map (docs/FLORIDA.md), shared by the tools here: metres, x to the east, z to the south, 0,0 in the middle of the
   airfield of Wilotree Park at Groveland. A degree has one fixed length each way over the whole map, which is off by no more than 0.4% at
   its north and south edges (150 m).
   BOX: the square of the map, m. lonLat(x, z) and xz(lon, lat): between the frame and degrees (WGS84). */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const RAW = path.join(root, 'tmp', 'fl'); // the downloads and the pictures to check by (ignored by Git)
export const HOME = { lon: -81.8466, lat: 28.5342 };
export const SIDE = 81920; // m
export const BOX = { x0: -48000, z0: -17000, x1: -48000 + SIDE, z1: -17000 + SIDE };
const MID = ((HOME.lat - (BOX.z0 + BOX.z1) / 2 / 110850) * Math.PI) / 180; // the map's middle latitude
export const PER_LON = 111412.84 * Math.cos(MID) - 93.5 * Math.cos(3 * MID), // m to a degree
  PER_LAT = 111132.92 - 559.82 * Math.cos(2 * MID);
export const lonLat = (x, z) => [HOME.lon + x / PER_LON, HOME.lat - z / PER_LAT];
export const xz = (lon, lat) => [(lon - HOME.lon) * PER_LON, (HOME.lat - lat) * PER_LAT];
