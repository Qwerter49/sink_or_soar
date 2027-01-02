/* The big files that stay on a player's device through an update (src/util/kept-files.js): asked for by their own mark, used from the browser's
   copy, never a wrong copy; and a map download that fails once is tried again by itself (src/world/world-files.js).
   Run: npm run kept-files. Uses: page.cjs, tools/file-marks.cjs. What it can't show: how long a real browser keeps them. */
'use strict';
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const { outOfDate } = require('../tools/file-marks.cjs');
let failed = 0;
function check(what, ok, got) {
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '}${what}${ok || got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
}

// A browser with a server that sends what `serve(address)` says
function browser(serve) {
  const asked = [],
    page = {
      window: { SW: { fresh: '?v=build' } },
      console: { warn() {} },
      fetch: async (address, { cache }) => (asked.push(`${address} ${cache}`), new Response(serve(address)))
    };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/util/kept-files.js'), 'utf8'), page);
  return { SW: page.window.SW, asked };
}
const text = bytes => Buffer.from(bytes).toString();

(async () => {
  check('the marks in site-cards.js are those of the files (else: npm run site-cards)', !outOfDate().length, outOfDate());

  let B = browser(() => 'new map');
  const mark = B.SW.fileMark(Buffer.from('new map'));
  check('another content has another mark', mark !== B.SW.fileMark(Buffer.from('old map')));
  B.SW.fileMarks = { 'a.js': mark };
  let came = 0;
  check('the file comes', text(await B.SW.keptFile('a.js', { onBytes: n => (came += n) })) === 'new map' && came === 7);
  check('asked for once, by its mark, from the cache first', B.asked.join() === `a.js?v=${mark} force-cache`, B.asked);
  await B.SW.keptFile('b.js');
  check('one without a mark has the address of the build', B.asked[1] === 'b.js?v=build default', B.asked[1]);

  B = browser(address => (address.endsWith('-2') ? 'new map' : 'old map'));
  B.SW.fileMarks = { 'a.js': mark };
  check('a wrong copy is not used', text(await B.SW.keptFile('a.js')) === 'new map' && !B.SW.keptFile.updated);
  B = browser(() => 'old map');
  B.SW.fileMarks = { 'a.js': mark };
  check(
    'with nothing better on the server it is used, not waited for',
    text(await B.SW.keptFile('a.js')) === 'old map' && B.asked.length === 3
  );
  check('and the game knows that it was updated meanwhile', B.SW.keptFile.updated === true);

  const P = require('./page.cjs').open({ saved: { flights: 3, world: 'hills', mode: 'free' } });
  P.net.mode = 'offline';
  P.run("SW.worldFiles.get('hills', { download() {}, run() {} }).then(() => (SW.came = 'yes'), e => (SW.came = e.why))");
  await P.wait(0.5);
  P.net.mode = 'ok';
  await P.wait(3);
  check('a download that fails once is tried again by itself', P.run('SW.came') === 'yes', P.run('SW.came'));

  // A page from before an update, whose map the update took apart in another way (Build 868 did that to the speed races): say so, and offer a new page
  P.run(
    "switchWorld('lookout'); SW.fileMarks['src/world/worlds/lookout.js'] = 'older'; E.loadWorld = () => { throw new TypeError('of two builds'); }"
  );
  P.run('ensureWorld(() => {})');
  await P.wait(12);
  const says = P.run("$('loadStep').textContent + ' | ' + $('btnLoadRetry').textContent");
  check('a map of another build: the loading screen offers RELOAD', /game was updated.* \| RELOAD$/.test(says), says);
  process.exit(failed ? 1 : 0);
})();
