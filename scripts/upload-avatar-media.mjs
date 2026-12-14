// Download companion media from Higgsfield and upload it to the Supabase
// `exercise-media` bucket under the `companion/` prefix.
//
// Setup: add ONE line to .env (Supabase dashboard → Settings → API → "service_role"):
//   SUPABASE_SERVICE_ROLE_KEY=eyJ...
// Then:
//   node scripts/upload-avatar-media.mjs --check    validate keys, upload nothing
//   node scripts/upload-avatar-media.mjs            upload
//
// Reads scripts/avatar-media.json:
//   { "brawler-cub-fired": { "image": "<url>", "video": "<url>" }, ... }
// An "image"/"video" value may also be a local path (relative to the repo
// root), not only an http(s) URL.
//
// Or upload a folder of normalised files straight from disk, no manifest:
//   node scripts/upload-avatar-media.mjs --dir normalised --check
//   node scripts/upload-avatar-media.mjs --dir normalised
// Files must be named for their key: flow-cub-calm.png, flow-cub-calm.mp4.
// A file in the folder wins over the manifest entry for the same key.
//
// Keys are {character}-{stage}-{expression}. 54 stills; `calm` and `fired`
// also take a looping clip, so 36 clips. `rest` is a still only — the
// creature is asleep.
//
// Two optional families ride along (see src/lib/avatarMedia.ts):
//   {character}-{from}-to-{to}     play-once stage clip (hatch / grow-up), 15,
//                                  uploaded next to the loops in the clip folder
//   {character}-{stage}-{gear}     milestone gear overlay still (gear, outfit,
//                                  sport, signature), to companion/gear/
//
// Partial sets are expected: upload a character or a stage at a time. The app
// resolves clip → still → procedural pet per key, so nothing breaks mid-upload
// and no app release is needed.
//
// Clips go to companion/{clipFolder}/{key}.mp4, where clipFolder comes from
// src/constants/companionTile.json — clips bake the tile in, so each tile
// design gets its own folder and older app versions keep reading theirs.
// A local clip whose corner is not the current tile is refused: run it
// through scripts/rebake-avatar-clips.py first.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

try {
  const env = fs.readFileSync(new URL('../.env', import.meta.url), 'utf8');
  for (const line of env.split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
} catch {}

// Kept in step with src/lib/avatar.ts by a drift test in src/lib/avatar.test.ts
// — add a character there and this list must follow, or its keys are rejected.
const CHARACTERS = ['brawler', 'runner', 'flow'];
const STAGES = ['egg', 'hatchling', 'cub', 'scrapper', 'beast', 'titan'];
const EXPRESSIONS = ['fired', 'calm', 'rest'];
const ANIMATED = new Set(['fired', 'calm']);

const GEAR = ['gear', 'outfit', 'sport', 'signature'];

const EXPECTED = new Map();
for (const c of CHARACTERS)
  for (const s of STAGES)
    for (const e of EXPRESSIONS)
      EXPECTED.set(`${c}-${s}-${e}`, { image: true, video: ANIMATED.has(e) });
// Play-once stage clips: a clip, never a still.
for (const c of CHARACTERS)
  for (let i = 1; i < STAGES.length; i++)
    EXPECTED.set(`${c}-${STAGES[i - 1]}-to-${STAGES[i]}`, { image: false, video: true, moment: true });
// Gear overlays: a still, never a clip.
for (const c of CHARACTERS)
  for (const s of STAGES)
    for (const g of GEAR)
      EXPECTED.set(`${c}-${s}-${g}`, { image: true, video: false, gear: true });
const isCore = (k) => !EXPECTED.get(k).moment && !EXPECTED.get(k).gear;

const TILE = JSON.parse(
  fs.readFileSync(new URL('../src/constants/companionTile.json', import.meta.url), 'utf8')
);
const CLIP_PREFIX = `companion/${TILE.clipFolder}`;

// The colour the tile has at a clip's top-left pixel, from the same spec the
// app and the rebake script draw.
function tileCorner() {
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [cx, cy] = TILE.center;
  const px = 0.5 / 512;
  const d = Math.min(1, Math.hypot(px - cx, px - cy) / TILE.radius);
  const stops = TILE.stops;
  for (let i = 1; i < stops.length; i++) {
    if (d <= stops[i][0]) {
      const t = (d - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]);
      const a = hex(stops[i - 1][1]), b = hex(stops[i][1]);
      return a.map((v, k) => v + (b[k] - v) * t);
    }
  }
  return hex(stops[stops.length - 1][1]);
}

function clipCorner(file) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', 'crop=4:4:0:0,scale=1:1',
    '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
  if (r.error || r.status !== 0 || r.stdout.length < 3) return null;
  return [...r.stdout.subarray(0, 3)];
}

const manifest = JSON.parse(
  fs.readFileSync(new URL('./avatar-media.json', import.meta.url), 'utf8')
);

// --dir <folder>: every {key}.png / {key}.mp4 in it is uploaded from disk.
const dirArg = process.argv.indexOf('--dir');
if (dirArg !== -1) {
  const dir = process.argv[dirArg + 1];
  if (!dir || dir.startsWith('--')) {
    console.error('--dir needs a folder, e.g. --dir normalised');
    process.exit(1);
  }
  const abs = path.resolve(dir);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isDirectory()) {
    console.error(`Not a folder: ${abs}`);
    process.exit(1);
  }
  for (const name of fs.readdirSync(abs).sort()) {
    const m = name.match(/^(.+)\.(png|mp4)$/i);
    if (!m) continue;
    const [, key, ext] = m;
    if (key.startsWith('preview-')) continue; // QA contact sheets, not assets
    manifest[key] = { ...(manifest[key] || {}) };
    manifest[key][ext.toLowerCase() === 'png' ? 'image' : 'video'] = path.join(abs, name);
  }
}

// A typo'd key is the one failure the app cannot show: the file uploads to a
// path nothing reads, and the creature silently stays procedural.
const bad = Object.keys(manifest).filter((k) => !EXPECTED.has(k));
if (bad.length) {
  console.error(`Unknown key(s): ${bad.join(', ')}`);
  console.error(`Expected {character}-{stage}-{expression}: ${CHARACTERS.join('|')} / ${STAGES.join('|')} / ${EXPRESSIONS.join('|')}`);
  console.error(`  or {character}-{stage}-to-{next stage} (a play-once clip), or {character}-{stage}-{${GEAR.join('|')}} (a gear still)`);
  process.exit(1);
}

// A still on a play-once clip key would upload a file the app never asks for.
const strayImage = Object.entries(manifest)
  .filter(([k, m]) => m?.image && !EXPECTED.get(k).image)
  .map(([k]) => k);
if (strayImage.length) {
  console.error(`These keys take a clip only, never a still: ${strayImage.join(', ')}`);
  process.exit(1);
}

// A clip on `rest` would upload a file the app never asks for.
const strayVideo = Object.entries(manifest)
  .filter(([k, m]) => m?.video && !EXPECTED.get(k).video)
  .map(([k]) => k);
if (strayVideo.length) {
  console.error(`These keys take a still only, never a clip: ${strayVideo.join(', ')}`);
  process.exit(1);
}

const jobs = [];
for (const [key, m] of Object.entries(manifest)) {
  if (m?.image) jobs.push({ key, kind: 'image', url: m.image });
  if (m?.video) jobs.push({ key, kind: 'video', url: m.video });
}

const haveImage = new Set(jobs.filter((j) => j.kind === 'image').map((j) => j.key));
const haveVideo = new Set(jobs.filter((j) => j.kind === 'video').map((j) => j.key));
const coreKeys = [...EXPECTED.keys()].filter(isCore);
const wantVideo = coreKeys.filter((k) => EXPECTED.get(k).video);
const momentKeys = [...EXPECTED.keys()].filter((k) => EXPECTED.get(k).moment);
const gearKeys = [...EXPECTED.keys()].filter((k) => EXPECTED.get(k).gear);

console.log(`stills ${coreKeys.filter((k) => haveImage.has(k)).length}/${coreKeys.length} · clips ${wantVideo.filter((k) => haveVideo.has(k)).length}/${wantVideo.length}`);
console.log(`stage clips ${momentKeys.filter((k) => haveVideo.has(k)).length}/${momentKeys.length} · gear overlays ${gearKeys.filter((k) => haveImage.has(k)).length}/${gearKeys.length} (both optional)`);
for (const c of CHARACTERS) {
  const mine = coreKeys.filter((k) => k.startsWith(`${c}-`));
  const got = mine.filter((k) => haveImage.has(k)).length;
  console.log(`  ${c.padEnd(8)} ${got}/${mine.length} stills`);
}
const missingStills = coreKeys.filter((k) => !haveImage.has(k));
const missingClips = wantVideo.filter((k) => !haveVideo.has(k));
if (missingStills.length) console.log(`\nstills still to make (${missingStills.length}): ${missingStills.join(', ')}`);
if (missingClips.length) console.log(`\nclips still to make (${missingClips.length}): ${missingClips.join(', ')}`);
const missingMoments = momentKeys.filter((k) => !haveVideo.has(k));
if (missingMoments.length) console.log(`\nstage clips still to make (${missingMoments.length}): ${missingMoments.join(', ')}`);

// Local stills must be what the app needs: a 512x512 PNG with an alpha
// channel. Anything else is almost certainly a raw download that skipped
// scripts/normalise-avatar-media.py, and would show as a pale box in the tile.
const isRemote = (src) => /^https?:\/\//i.test(src);
const localPath = (src) => (path.isAbsolute(src) ? src : path.join(REPO_ROOT, src));
const notNormalised = [];
for (const j of jobs) {
  if (isRemote(j.url)) continue;
  const p = localPath(j.url);
  if (!fs.existsSync(p)) { notNormalised.push(`${j.key}: file not found (${p})`); continue; }
  if (j.kind !== 'image') continue;
  const head = Buffer.alloc(26);
  const fd = fs.openSync(p, 'r');
  fs.readSync(fd, head, 0, 26, 0);
  fs.closeSync(fd);
  const isPng = head.toString('latin1', 1, 4) === 'PNG';
  const w = head.readUInt32BE(16), h = head.readUInt32BE(20), colour = head[25];
  if (!isPng || w !== 512 || h !== 512 || (colour !== 6 && colour !== 4))
    notNormalised.push(`${j.key}: ${isPng ? `${w}x${h}, ${colour === 6 || colour === 4 ? 'alpha' : 'no alpha'}` : 'not a PNG'} — run it through scripts/normalise-avatar-media.py`);
}
// Clips must already sit on the current tile.
const expectCorner = tileCorner();
let warnedNoFfmpeg = false;
for (const j of jobs) {
  if (j.kind !== 'video') continue;
  if (isRemote(j.url)) {
    console.log(`  note: ${j.key} clip is remote, so its tile is not checked — prefer a local file from rebake-avatar-clips.py`);
    continue;
  }
  const p = localPath(j.url);
  if (!fs.existsSync(p)) continue;
  const got = clipCorner(p);
  if (!got) {
    if (!warnedNoFfmpeg) console.log('  note: ffmpeg not found, clip tiles not checked');
    warnedNoFfmpeg = true;
    continue;
  }
  const off = Math.max(...got.map((v, k) => Math.abs(v - expectCorner[k])));
  if (off > 14)
    notNormalised.push(`${j.key}: clip corner is rgb(${got.join(',')}), the '${TILE.clipFolder}' tile is rgb(${expectCorner.map(Math.round).join(',')}) — run it through scripts/rebake-avatar-clips.py`);
}
if (notNormalised.length) {
  console.error(`\nNot ready to upload:\n  ${notNormalised.join('\n  ')}`);
  process.exit(1);
}

if (process.argv.includes('--check')) process.exit(0);

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.EXPO_PUBLIC_SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!SUPABASE_URL || !KEY) {
  console.error('Missing SUPABASE_SERVICE_ROLE_KEY. Add it to .env (Supabase dashboard → Settings → API → service_role).');
  process.exit(1);
}

const prefixFor = (key, kind) =>
  kind === 'video' ? CLIP_PREFIX : EXPECTED.get(key).gear ? 'companion/gear' : 'companion';

let ok = 0;
for (const { key, kind, url } of jobs) {
  const ext = kind === 'image' ? 'png' : 'mp4';
  const contentType = kind === 'image' ? 'image/png' : 'video/mp4';
  try {
    let body;
    if (isRemote(url)) {
      const res = await fetch(url);
      if (!res.ok) { console.error(`  download FAIL ${key}.${ext}: ${res.status}`); continue; }
      body = Buffer.from(await res.arrayBuffer());
    } else {
      body = fs.readFileSync(localPath(url));
    }
    const up = await fetch(
      `${SUPABASE_URL}/storage/v1/object/exercise-media/${prefixFor(key, kind)}/${key}.${ext}`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${KEY}`, apikey: KEY, 'Content-Type': contentType, 'x-upsert': 'true' },
        body,
      }
    );
    if (up.ok) ok++;
    console.log(`  ${up.ok ? 'OK ' : 'ERR'} ${prefixFor(key, kind)}/${key}.${ext}${up.ok ? '' : ' — ' + (await up.text())}`);
  } catch (e) {
    console.error(`  ERROR ${key}.${ext}: ${e.message}`);
  }
}
console.log(`Done. ${ok}/${jobs.length} uploaded.`);
