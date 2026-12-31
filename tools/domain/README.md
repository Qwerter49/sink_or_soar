# The game's own address: sinkorsoar.com

The domain is registered at Cloudflare, in the owner's own account. A Cloudflare Worker (`worker.js`, named `sinkorsoar`) is attached to `sinkorsoar.com` and `www.sinkorsoar.com`
as a custom domain and passes every request on to GitHub Pages, so a push to `dev` or `main` shows up at both addresses with nothing else to do.

**Don't set a custom domain in GitHub Pages.** The old address would then forward everything, and players' saves there could never be read again.

Moving players over (`src/app/move.js`): at the old address the game asks `/move.json` whether to send the player on. `MOVE` in `worker.js` says
for which copy (`dev`, `main`). Deploy the Worker again after changing it. Set both back to `false` to stop sending players on.

The free Workers plan allows 100,000 requests a day, and each file of the game is one request. If that gets tight, serve the files as Workers static
assets instead (free without a limit); the address and the saves stay as they are.
