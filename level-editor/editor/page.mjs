/* The editor's page: the game's own index.html with the edit layer and the editor added. One place for both ways of making it: live in the
   browser (level-editor/index.html) and as a copy (tools/build-editor.mjs).
   It depends on two things in the game's page, found by the script's name whatever else changes around them:
     - src/world/world-files.js, the script that loads every world: the edit layer goes right after it
     - src/app/main-loop.js, the last game script: the editor goes right after it
   The page also leaves out Ultra graphics (editor/no-ultra.js).
   Used by: level-editor/index.html, tools/build-editor.mjs. Test: npm run editor. */
const HERE = 'level-editor/';
const script = file => `<script src="${HERE}${file}"></script>`;
const LAYER = ['src/world/site-pieces.js', 'src/world/site-edits.js', 'editor/pre.js'].map(script).join('\n');
const EDITOR = [`<link rel="stylesheet" href="${HERE}editor/editor.css">`, script('editor/needs.js'), script('editor/editor.js')].join(
  '\n'
);
const ABOUT =
  'A level editor for a 3D hang gliding game, for a computer with a mouse. Shape the ground, cut or plant forest, move, swap or hide ' +
  'buildings, place ready-made pieces such as ramps, foothills and fields, draw roads and fences, set turnpoints and lift, find map ' +
  'problems, then test fly the result. A 3D view with tool panels at the sides.';

// Put text right after the one place that matches.
function after(html, place, text, what) {
  const found = html.match(new RegExp(place, 'g')) || [];
  if (found.length !== 1) throw new Error(`The game's index.html has ${found.length} of ${what}; the editor needs exactly one.`);
  return html.replace(found[0], () => found[0] + text);
}
const tag = file => `<script[^>]*src="${file.replace(/\./g, '\\.')}"[^>]*></script>`;

/* html: the game's index.html. base: where the game is, seen from the page that shows this ('' = the same folder). */
export function editorPage(html, base = '') {
  const first = (base ? `<base href="${base}">` : '') + script('editor/own-saves.js') + script('editor/no-ultra.js');
  html = after(html, '<head>', first, '<head>');
  html = after(html, tag('src/world/world-files.js'), '\n' + LAYER, 'world-files.js');
  html = after(html, tag('src/app/main-loop.js'), '\n' + EDITOR, 'main-loop.js');
  return html
    .replace(/<title>[^<]*<\/title>/, '<title>Sink or Soar editor</title>')
    .replace(/(<meta name="claude:search" content=")[^"]*/, (_, start) => start + ABOUT);
}
