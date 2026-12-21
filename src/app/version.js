/* The build shown on the main menu: written by tools/stamp-version.mjs (do not edit by hand). */
'use strict';
window.SW_BUILD = { n: '401r', at: '2026-12-21 00:00 UTC' };
(() => { const el = document.getElementById('buildTag'); if (el) el.textContent = `Build ${SW_BUILD.n} · ${SW_BUILD.at}${window.SW_PROFILE === 'phone' ? ' · phone' : ''}`; })();
