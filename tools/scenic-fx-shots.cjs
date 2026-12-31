/* Takes pictures of the Scenic Route gallery (tools/scenic-fx-gallery.html) in a headless browser, so that an effect can be
   looked at without the game.
   Run from the repo's root:  node tools/scenic-fx-shots.cjs <picture folder> [high|phone] [dusk 0..1] [scene ...]
   Uses: playwright (with its own Chromium), node's http. Each scene below is a gallery scene and the times (s) to take a picture at. */
'use strict';
const http = require('http'),
  fs = require('fs'),
  path = require('path');
const { chromium } = require('playwright');

const SHOTS = {
  field: [3],
  approach: [2, 5],
  plan: [3],
  lift: [4],
  barn: [3],
  chapel: [3],
  tower: [3],
  pond: [3],
  balloon: [3],
  camp: [3],
  mist: [8],
  puff: [0.7, 1.4],
  leaves: [1.2, 2.4]
};
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

(async () => {
  const out = process.argv[2] || 'scenic-fx-shots',
    quality = process.argv[3] || 'high',
    dusk = process.argv[4] || '0',
    only = process.argv.slice(5);
  fs.mkdirSync(out, { recursive: true });
  const root = path.resolve(__dirname, '..');
  const server = http
    .createServer((req, res) => {
      const file = path.join(root, decodeURIComponent(req.url.split('?')[0]));
      if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return res.writeHead(404).end();
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    })
    .listen(0);
  const port = server.address().port;
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const size = quality === 'phone' ? { width: 844, height: 390 } : { width: 1280, height: 720 };
  const page = await browser.newPage({ viewport: size, deviceScaleFactor: 1 });
  const problems = [];
  page.on('console', m => (m.type() === 'error' || m.type() === 'warning') && problems.push(m.text()));
  page.on('pageerror', e => problems.push(String(e)));
  for (const [name, times] of Object.entries(SHOTS)) {
    if (only.length && !only.includes(name)) continue;
    await page.goto(`http://localhost:${port}/tools/scenic-fx-gallery.html?still&show=${name}&q=${quality}&dusk=${dusk}`);
    let at = 0;
    for (const t of times) {
      const calls = await page.evaluate(s => window.advance(s), t - at);
      at = t;
      const file = path.join(out, `${name}-${quality}-d${dusk}-${String(t).replace('.', '_')}s.png`);
      await page.screenshot({ path: file });
      console.log(file, 'draw calls:', calls);
    }
  }
  if (problems.length) console.log('PROBLEMS:\n' + [...new Set(problems)].join('\n'));
  await browser.close();
  server.close();
})();
