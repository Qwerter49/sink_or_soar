/* The build shown on the main menu. Set by hand for each build: n is the build number on DEV (a plain number) and the version on
   production (a string, '1.1.0': semantic versioning since v1.1.0, build numbers like '672.1r' before), at is when it was made, in UTC, and name is
   how players read it: Build 774, or v1.1.0. (The stamp tool that should write this is not in the repo yet: SOS-12.)
   Uses: util/util.js, dev/dev-screen.js (SW.devPage).
   Used by: dev/dev-tools.js.
*/
'use strict';
window.SW_BUILD = { n: 831, at: '2027-01-01 21:00 UTC' };
SW_BUILD.name = typeof SW_BUILD.n === 'number' ? `Build ${SW_BUILD.n}` : `v${SW_BUILD.n}`;
(() => {
  const el = document.getElementById('buildTag');
  if (el)
    el.textContent = `${SW_BUILD.name} · ${SW_BUILD.at}${window.SW_PROFILE === 'phone' ? ' · phone' : ''} · map data: USGS, © OpenStreetMap contributors, Overture Maps, Meta canopy height and ESA WorldCover (CC BY 4.0)${window.SW && SW.FEAT && SW.FEAT.jungfrau ? ', ©swisstopo' : ''}${window.SW && SW.FEAT && SW.FEAT.rio ? ', Instituto Pereira Passos (PCRJ), Copernicus DEM (© DLR, Airbus) and Sentinel data' : ''}${window.SW && SW.FEAT && SW.FEAT.moab ? ', USDA NAIP' : ''}${window.SW && SW.music && SW.music.credit && window.SW_FEATURES?.music2 ? ` · new music: ${SW.music.credit}` : ''}`;
})();
/* SOS-6: the menu's SEND FEEDBACK link opens the pilot feedback form on GitHub with this build filled in. */
(() => {
  const a = document.getElementById('feedbackLink');
  if (a)
    a.href =
      'https://github.com/Qwerter49/sink_or_soar/issues/new?template=pilot_feedback.yml&build=' +
      encodeURIComponent(`${SW_BUILD.name}${window.SW_PROFILE === 'phone' ? ' phone' : ''}`);
})();
/* The Google Form for pilots without a GitHub account. Paste the form's link between the quotes; the menu shows
   NO GITHUB ACCOUNT? USE THE FORM only once it is set. Questions to put on the form: docs/FEEDBACK-FORM.md. */
window.SW_FEEDBACK_FORM = 'https://docs.google.com/forms/d/e/1FAIpQLSdQvVrZve-88Jp_FBmwQ9mOGFUVkADsG-FKkp3AMs-zQjCD6w/viewform'; // the Google Form for pilots without GitHub (docs/FEEDBACK-FORM.md)
(() => {
  const u = window.SW_FEEDBACK_FORM,
    a = document.getElementById('feedbackForm'),
    w = document.getElementById('feedbackFormWrap');
  if (u && /^https:\/\/(docs\.google\.com\/forms|forms\.gle)\//.test(u) && a && w) {
    a.href = u;
    w.hidden = false;
  }
})();
/* On the DEV page (a plain build number) dev mode is always on: the DEV button shows on the main menu's settings and in the pause
   menu, and its switches work. (Until Build 489 only the button showed with dev mode off, and the FPS meter and the visible lift stayed
   hidden, however they were set.) Production (a version, '1.1.0') keeps it all behind dev mode. */
if (typeof SW_BUILD.n === 'number' && SW.devPage) SW.devPage();
