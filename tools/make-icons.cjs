/* Makes the PNG sizes of the game's icon from the drawing src/icons/icon.svg. Run it after changing the drawing, and commit the PNGs.
   Run: node tools/make-icons.cjs   (needs @napi-rs/canvas, the play-test's drawing library: run npm install in tests/playtest first)
   Used by: index.html, arcade/index.html and src/icons/manifest.webmanifest load the files it makes. To add a size, add it to SIZES and
   name the new file there. */
'use strict';
const fs = require('fs'),
  path = require('path');
const root = path.join(__dirname, '..'),
  icons = path.join(root, 'src/icons');
const { createCanvas, loadImage } = require(require.resolve('@napi-rs/canvas', { paths: [path.join(root, 'tests/playtest')] }));

// Pixels: 32 for browser tabs, 180 for iPhone and iPad, 192 and 512 for Android. The pictures are full squares: phones round the corners.
const SIZES = [32, 180, 192, 512];

async function main() {
  const drawing = await loadImage(fs.readFileSync(path.join(icons, 'icon.svg')));
  for (const size of SIZES) {
    const canvas = createCanvas(size, size),
      c = canvas.getContext('2d');
    c.imageSmoothingQuality = 'high';
    c.drawImage(drawing, 0, 0, size, size);
    fs.writeFileSync(path.join(icons, `icon-${size}.png`), canvas.toBuffer('image/png'));
    console.log(`Made src/icons/icon-${size}.png`);
  }
}
main();
