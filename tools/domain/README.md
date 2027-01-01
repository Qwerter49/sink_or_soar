# The game's own address: sinkorsoar.com

The domain is registered at Cloudflare, in the owner's own account. Two Workers there serve it:

| Worker                     | Address              | What it does                                                                                                                                 |
| -------------------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `sinkorsoar-files`         | `sinkorsoar.com`     | The published files themselves, as static assets: no code, free, no daily limit. `.github/workflows/pages.yml` uploads them at every publish |
| `sinkorsoar` (`worker.js`) | `www.sinkorsoar.com` | Sends `www` on to the plain address. It can also pass the whole game on from GitHub Pages: the way back, below                               |

`pages.yml` needs the repository secret `CLOUDFLARE_API_TOKEN`: a token of that account with the one permission "Workers Scripts: Edit". Without it only GitHub Pages is
published. A publish that fails at Cloudflare changes neither address.

**Don't set a custom domain in GitHub Pages.** The old address would then forward everything, and players' saves there could never be read again.

Moving players over (`src/app/move.js`): at the old address the game asks `/move.json` whether to send the player on. `pages.yml` writes that file and says for which
copy (`dev`, `main`). Set both to `false` to stop sending players on.

How long browsers keep files is in `_headers`, also written by `pages.yml`: pages are asked for every time, everything under `src/` is used from the browser's copy for
4 hours and after that once more while the browser asks whether it changed. Scripts carry their build in the address (`?v=`), so an old one never meets a new page.

## Check it

`node tools/domain/compare.mjs <folder> <address>` compares every file, byte for byte. Publishing while it runs shows up as differences.

## The way back

In Cloudflare, under Workers, `sinkorsoar`, Settings, Domains: add `sinkorsoar.com` (it is taken from `sinkorsoar-files`). The game then comes from GitHub Pages again, with the
same address and the same saves. That way costs one request of the free 100,000 a day for each file, which is why it is not the normal one.
