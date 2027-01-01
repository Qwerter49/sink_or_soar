/* A Cloudflare Worker that shows the GitHub Pages site under the game's own address, and sends www.sinkorsoar.com on to sinkorsoar.com. Since
   2027-01-01 it does only the second: the first is the way back (README.md beside this file).
   GitHub Pages keeps serving the old address as well, so that players' saves can be fetched from it (src/app/move.js). */
const PAGES = 'https://qwerter49.github.io',
  FOLDER = '/sink_or_soar',
  SITE = 'https://sinkorsoar.com',
  // Which copy's players are sent on from the old address: dev is /dev/, main is the game. Turn one on only after trying this address.
  MOVE = { dev: true, main: true };

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.hostname !== 'sinkorsoar.com') return Response.redirect(SITE + url.pathname + url.search, 301);
    if (url.pathname === '/move.json')
      return Response.json(MOVE, { headers: { 'access-control-allow-origin': PAGES, 'cache-control': 'no-store' } });
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Not allowed', { status: 405 });
    const answer = await fetch(PAGES + FOLDER + url.pathname + url.search, {
      method: request.method,
      headers: request.headers,
      redirect: 'manual'
    });
    const to = answer.headers.get('location'); // (a folder without its closing slash: send it on within this address)
    if (!to) return answer;
    const next = new URL(to, PAGES);
    if (next.host !== new URL(PAGES).host || !next.pathname.startsWith(FOLDER + '/')) return answer;
    return Response.redirect(SITE + next.pathname.slice(FOLDER.length) + next.search, answer.status);
  }
};
