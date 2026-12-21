/* The build shown on the main menu: written by tools/stamp-version.mjs (do not edit by hand). */
'use strict';
window.SW_BUILD = { n: '425r', at: '2026-12-21 17:55 UTC' };
(() => { const el = document.getElementById('buildTag'); if (el) el.textContent = `Build ${SW_BUILD.n} · ${SW_BUILD.at}${window.SW_PROFILE === 'phone' ? ' · phone' : ''}${SW.FEAT && SW.FEAT.realDetail ? ' · map data: USGS, © OpenStreetMap contributors, Overture Maps' : ''}`; })();
