/* The build shown on the main menu. Set by hand for each build: n is the build number (a plain number on DEV, a string like '464.1r' on
   production) at is when it was made, in UTC, and copy marks this branch's build. (The stamp tool that should write this is not in the repo yet: SOS-12.)
   Uses: util/util.js.
   Used by: dev/dev-tools.js.
*/
'use strict';
window.SW_BUILD = { n: 485, at: '2026-12-24 19:46 UTC', copy: 'no Arcade' };
(() => {
  const el = document.getElementById('buildTag');
  if (el)
    el.textContent = `Build ${SW_BUILD.n} (${SW_BUILD.copy}) · ${SW_BUILD.at}${window.SW_PROFILE === 'phone' ? ' · phone' : ''}${SW.FEAT && SW.FEAT.realDetail ? ' · map data: USGS, © OpenStreetMap contributors, Overture Maps, Meta canopy height (CC BY 4.0)' : ''}`;
})();
/* SOS-6: the menu's SEND FEEDBACK link opens the pilot feedback form on GitHub with this build filled in. */
(() => {
  const a = document.getElementById('feedbackLink');
  if (a)
    a.href =
      'https://github.com/Qwerter49/sink_or_soar/issues/new?template=pilot_feedback.yml&build=' +
      encodeURIComponent(`Build ${SW_BUILD.n} ${SW_BUILD.copy}${window.SW_PROFILE === 'phone' ? ' phone' : ''}`);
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
/* On the DEV page (a plain build number, no 'r') the DEV button always shows on the main menu's settings and in the pause menu, dev mode
   on or off (dev settings reachable from the pause menu). Stable builds (436r etc.) keep it behind dev mode. */
if (typeof SW_BUILD.n === 'number')
  for (const id of ['btnDevPause', 'btnDev']) {
    const e = document.getElementById(id);
    if (e) e.classList.remove('devOnly');
  }
