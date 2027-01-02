/* Puts an uploaded song into the game, for the New button of the sound mix (docs/MUSIC-UPLOADS.md). Needs ffmpeg.
     node tools/add-music.mjs look song.wav yamnet.tflite [python]   listens first: voices, and what each part is like (tools/music-look.py)
     node tools/add-music.mjs add song.wav "The title"               makes src/audio/music/new/<id>.mp3, adds it to UPLOADS in src/audio/music.js
     node tools/add-music.mjs remove <id>                            takes it out again
   Then: npm run site-cards. The song's file and name come from somebody else: they are only ever data here. */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'),
  CODE = path.join(root, 'src/audio/music.js'),
  DIR = path.join(root, 'src/audio/music/new'),
  LIST = /const UPLOADS = (\[[\s\S]*?\]);/,
  LONGEST = 600,
  [, , job, what, extra, python = 'python3'] = process.argv;
const stop = why => {
  console.error(why);
  process.exit(1);
};
const list = () => JSON.parse(fs.readFileSync(CODE, 'utf8').match(LIST)[1]);
const write = songs =>
  fs.writeFileSync(
    CODE,
    fs.readFileSync(CODE, 'utf8').replace(LIST, () => `const UPLOADS = [${songs.map(s => '\n    ' + JSON.stringify(s)).join(',')}${songs.length ? '\n  ' : ''}];`)
  );

if (job === 'look') {
  process.stdout.write(execFileSync(python, ['-I', path.join(root, 'tools/music-look.py'), path.resolve(extra), path.resolve(what)], { stdio: ['ignore', 'pipe', 'ignore'] }));
} else if (job === 'add') {
  const file = path.resolve(what);
  const title = (extra || '').normalize('NFC').replace(/[^\p{L}\p{N} .,'&()!#+-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
  if (!title) stop('Give the song a title');
  // Only a plain audio file: nothing that points ffmpeg at other files or addresses
  const safe = ['-protocol_whitelist', 'file', '-format_whitelist', 'mp3,wav,flac,ogg,aac,aiff,mov,w64,caf'];
  const probe = spawnSync('ffprobe', ['-v', 'error', ...safe, '-select_streams', 'a:0', '-show_entries', 'stream=codec_type:format=duration', '-of', 'json', '-i', file], { encoding: 'utf8' });
  const info = probe.status === 0 ? JSON.parse(probe.stdout) : {},
    seconds = +info.format?.duration;
  if (!info.streams?.length || !(seconds > 0)) stop('Not a song that can be read: ' + (probe.stderr || '').trim().slice(0, 300));
  if (seconds > LONGEST) stop(`${Math.round(seconds / 60)} minutes long; the most is ${LONGEST / 60}`);
  const songs = list(),
    base = title.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'song';
  let id = base;
  for (let n = 2; songs.some(s => s.id === id); n++) id = `${base}-${n}`;
  const input = ['-hide_banner', '-nostdin', ...safe, '-i', file, '-map', '0:a:0', '-vn', '-sn', '-dn', '-map_metadata', '-1', '-map_chapters', '-1'];
  const heard = spawnSync('ffmpeg', [...input, '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 28 }).stderr,
    lufs = +heard.slice(heard.lastIndexOf('Summary:')).match(/I:\s+(-?[\d.]+) LUFS/)?.[1];
  if (!(lufs > -60)) stop('There is no sound in it');
  fs.mkdirSync(DIR, { recursive: true });
  const out = path.join(DIR, id + '.mp3');
  // As loud as the other sets (docs in src/audio/music/second/README.md)
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...input, '-af', `volume=${(-18 - lufs).toFixed(2)}dB,alimiter=limit=0.84:level=false`, '-ar', '44100', '-ac', '2', '-b:a', '112k', out]);
  write([{ id, title, seconds: Math.round(seconds) }, ...songs]);
  console.log(`added ${id}: ${Math.round(seconds)} s, ${(fs.statSync(out).size / 1e6).toFixed(1)} MB, was ${lufs} LUFS`);
} else if (job === 'remove') {
  const songs = list();
  if (!songs.some(s => s.id === what)) stop('No such song. There are: ' + songs.map(s => s.id).join(', '));
  fs.rmSync(path.join(DIR, what + '.mp3'), { force: true });
  write(songs.filter(s => s.id !== what));
  console.log('removed ' + what);
} else stop('look, add or remove: see the top of tools/add-music.mjs');
