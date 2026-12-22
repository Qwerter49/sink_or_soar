/* The build shown on the main menu: written by tools/stamp-version.mjs (do not edit by hand). */
'use strict';
window.SW_BUILD = { n: '436.2r', at: '2026-12-22 04:25 UTC' };
(() => { const el = document.getElementById('buildTag'); if (el) el.textContent = `Build ${SW_BUILD.n} · ${SW_BUILD.at}${window.SW_PROFILE === 'phone' ? ' · phone' : ''}${SW.FEAT && SW.FEAT.realDetail ? ' · map data: USGS, © OpenStreetMap contributors, Overture Maps' : ''}`; })();
/* SOS-6: the menu's SEND FEEDBACK link opens the pilot feedback form on GitHub with this build filled in. */
(() => { const a = document.getElementById('feedbackLink'); if (a) a.href = 'https://github.com/Qwerter49/sink_or_soar/issues/new?template=pilot_feedback.yml&build=' + encodeURIComponent(`Build ${SW_BUILD.n}${window.SW_PROFILE === 'phone' ? ' phone' : ''}`); })();
/* The Google Form for pilots without a GitHub account (Jay, 2026-12-21). Paste the form's link between the quotes; the menu shows
   NO GITHUB ACCOUNT? USE THE FORM only once it is set. Questions to put on the form: docs/FEEDBACK-FORM.md. */
window.SW_FEEDBACK_FORM = 'https://docs.google.com/forms/d/e/1FAIpQLSdQvVrZve-88Jp_FBmwQ9mOGFUVkADsG-FKkp3AMs-zQjCD6w/viewform'; // the Google Form for pilots without GitHub (docs/FEEDBACK-FORM.md)
(() => { const u = window.SW_FEEDBACK_FORM, a = document.getElementById('feedbackForm'), w = document.getElementById('feedbackFormWrap'); if (u && /^https:\/\/(docs\.google\.com\/forms|forms\.gle)\//.test(u) && a && w) { a.href = u; w.hidden = false; } })();
