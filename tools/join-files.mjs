/* Joins the scripts and style sheets that a page lists one after another into a few files, without their comments and indents, so that a phone asks for
   about 25 files instead of 260 before the menu. Used by .github/workflows/pages.yml on the copy of the game that goes on the web; nothing in the
   repo is changed, and the game runs from there as it is.
     node tools/join-files.mjs <folder with index.html>      changes its index.html and writes src/joined/ beside the files, which all stay:
                                                             the game still loads some of them by itself (maps, the workshop, Ultra graphics)
   What makes a joined file run like its parts:
     - Only tags that follow each other directly are joined. An inline script or a file from elsewhere between them starts a new file, so the order stays.
     - A part that writes script tags into the page (world/world-files.js) is the last of its file: they run right after it.
     - 'use strict' counts for a whole file only at its top. A part that is not strict all through (strictAnyway below) goes in a file without it.
     - Each part keeps its words, strings and lines; only comments, indents and empty lines go. Each is read again afterwards and must be the same program.
   It stops, and changes nothing, when two parts define the same name or a part can't be read.
   What differs: functions of every part exist from the start of the file, and an error while one part starts stops the parts after it too.
   Check: node tests/joined.cjs */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { parse } from 'acorn';

const root = process.argv[2];
if (!root || !existsSync(join(root, 'index.html'))) {
  console.error('Usage: node tools/join-files.mjs <folder with index.html>');
  process.exit(2);
}
const OUT = 'src/joined';
const read = file => readFileSync(join(root, file), 'utf8').replace(/\r\n/g, '\n');
const page = read('index.html');
if (page.includes(`${OUT}/`)) {
  console.error('This copy is joined already');
  process.exit(1);
}

/* ---------- Scripts ---------- */
const isStrict = body => !!body[0] && body[0].directive === 'use strict';
// Whether strict rules at the top would change nothing in this part: it has them already, or it only holds functions that run at once and say so themselves.
function strictAnyway({ body }) {
  return (
    isStrict(body) ||
    body.every(({ type, expression: e }) => {
      if (type === 'EmptyStatement') return true;
      const f = type === 'ExpressionStatement' && e.type === 'CallExpression' && !e.arguments.length && e.callee;
      return !!f && /Function/.test(f.type) && f.body.type === 'BlockStatement' && isStrict(f.body.body);
    })
  );
}
// The names a part gives to the scope that all scripts share
function names({ body }) {
  const found = [];
  const add = p => {
    if (!p) return;
    if (p.type === 'Identifier') found.push(p.name);
    else if (p.type === 'ObjectPattern') p.properties.forEach(q => add(q.value || q.argument));
    else if (p.type === 'ArrayPattern') p.elements.forEach(add);
    else add(p.left || p.argument);
  };
  for (const s of body) {
    if (s.type === 'VariableDeclaration') s.declarations.forEach(d => add(d.id));
    else if (/^(Function|Class)Declaration$/.test(s.type)) add(s.id);
  }
  return found;
}
// What a program says, without where in the file it says it
const program = tree =>
  JSON.stringify(tree, (key, v) => (key === 'start' || key === 'end' ? undefined : typeof v === 'bigint' ? String(v) : v));
function script(file) {
  const code = read(file),
    cuts = [], // the comments
    kept = []; // texts over several lines, whose indents count
  const tree = parse(code, {
    ecmaVersion: 'latest',
    sourceType: 'script',
    onComment: (block, text, start, end) => cuts.push([start, end]),
    onToken: t => /^(template|string)$/.test(t.type.label) && kept.push([t.start, t.end])
  });
  let text = '',
    at = 0;
  const marks = []; // where those texts stand in the new text
  const copy = (from, to) => {
    for (const [a, b] of kept) if (a >= from && b <= to) marks.push([text.length + a - from, text.length + b - from]);
    text += code.slice(from, to);
  };
  for (const [a, b] of cuts) {
    copy(at, a);
    text += code.slice(a, b).includes('\n') ? '\n' : ' '; // (a comment parts two words, and one over two lines ends a statement)
    at = b;
  }
  copy(at, code.length);
  // Line by line: the indent and what is left of a comment's line go, unless the line begins or ends within a text
  let out = '',
    start = 0;
  const within = p => marks.some(([a, b]) => a <= p && p < b);
  for (const line of text.split('\n')) {
    const end = start + line.length,
      a = start > 0 && within(start - 1) ? line : line.trimStart(),
      b = within(end) ? a : a.trimEnd();
    if (b || within(end)) out += b + '\n';
    start = end + 1;
  }
  if (program(parse(out, { ecmaVersion: 'latest', sourceType: 'script' })) !== program(tree))
    throw new Error(`${file} is not the same without its comments`);
  return { file, text: out, writes: /\bdocument\.write\(/.test(out), strict: strictAnyway(tree), names: names(tree) };
}
function joinScripts(files) {
  const groups = [];
  for (const part of files.map(script)) {
    const last = groups[groups.length - 1];
    if (last && last.strict === part.strict && !last.parts[last.parts.length - 1].writes) last.parts.push(part);
    else groups.push({ strict: part.strict, parts: [part] });
  }
  return groups.map(({ strict, parts }) => {
    const text = (strict ? "'use strict';\n" : '') + parts.map(p => `/* ${p.file} */\n${p.text};\n`).join('');
    const seen = new Set();
    for (const p of parts)
      for (const name of new Set(p.names)) {
        if (seen.has(name)) throw new Error(`${p.file}: another file of the page defines ${name} too`);
        seen.add(name);
      }
    parse(text, { ecmaVersion: 'latest', sourceType: 'script' });
    return text;
  });
}

/* ---------- Style sheets ---------- */
function joinStyles(files) {
  const parts = files.map(file => {
    const text = read(file);
    if (/@(import|charset)\b/.test(text)) throw new Error(`${file}: @import and @charset can't be joined`);
    // Comments go, texts in quotes stay, and the address of a picture or font is written from the joined file's folder
    const plain = text.replace(/\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, m => (m.startsWith('/*') ? '' : m));
    const moved = plain.replace(/url\((['"]?)([^'")]+)\1\)/g, (all, quote, to) =>
      /^(data:|https?:|#|\/)/.test(to) ? all : `url(${quote}${posix.relative(OUT, posix.join(posix.dirname(file), to))}${quote})`
    );
    return `/* ${file} */\n${moved.replace(/^\s+/gm, '')}\n`;
  });
  return [parts.join('')];
}

/* ---------- The page ---------- */
// Comments and inline scripts are passed over, so that a tag named in one is not taken for a tag of the page
const PIECES = /<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script>|<link\b[^>]*>/g;
const tagOf = piece => {
  const [, js] = piece.match(/^<script src="(src\/[^"?]+\.js)"><\/script>$/) || [],
    [, css] = piece.match(/^<link rel="stylesheet" href="(src\/[^"?]+\.css)">$/) || [];
  return js ? { kind: 'js', file: js } : css ? { kind: 'css', file: css } : null;
};
const runs = []; // tags that follow each other, with only space and comments between: { kind, files, from, to }
let run = null;
for (const m of page.matchAll(PIECES)) {
  const from = m.index,
    to = from + m[0].length,
    between = run ? page.slice(run.end, from) : '';
  if (between.trim()) run = null;
  if (m[0].startsWith('<!--')) {
    if (run) run.end = to;
    continue;
  }
  const tag = tagOf(m[0]);
  if (!tag) run = null;
  else if (run && run.kind === tag.kind) {
    run.files.push(tag.file);
    run.to = run.end = to;
  } else runs.push((run = { kind: tag.kind, files: [tag.file], from, to, end: to }));
}

const made = []; // [file, text]
let out = '',
  at = 0,
  before = 0;
for (const { kind, files, from, to } of runs) {
  if (files.length < 2) continue;
  before += files.length;
  const tags = (kind === 'js' ? joinScripts : joinStyles)(files).map(text => {
    const file = `${OUT}/${made.length + 1}.${kind}`;
    made.push([file, text]);
    return kind === 'js' ? `<script src="${file}"></script>` : `<link rel="stylesheet" href="${file}">`;
  });
  out += page.slice(at, from) + tags.join('\n');
  at = to;
}
out += page.slice(at);

for (const [file, text] of made) {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), text);
}
writeFileSync(join(root, 'index.html'), out);
console.log(`${before} files of the page joined into ${made.length}`);
