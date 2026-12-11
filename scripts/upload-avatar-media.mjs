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
//
// Keys are {character}-{stage}-{expression}. 54 stills; `calm` and `fired`
// also take a looping clip, so 36 clips. `rest` is a still only — the
// creature is asleep.
//
// Partial sets are expected: upload a character or a stage at a time. The app
// resolves clip → still → procedural pet per key, so nothing breaks mid-upload
// and no app release is needed.

import fs from 'node:fs';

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

const EXPECTED = new Map();
for (const c of CHARACTERS)
  for (const s of STAGES)
    for (const e of EXPRESSIONS)
      EXPECTED.set(`${c}-${s}-${e}`, { video: ANIMATED.has(e) });

const manifest = JSON.parse(
  fs.readFileSync(new URL('./avatar-media.json', import.meta.url), 'utf8')
);

// A typo'd key is the one failure the app cannot show: the file uploads to a
// path nothing reads, and the creature silently stays procedural.
const bad = Object.keys(manifest).filter((k) => !EXPECTED.has(k));
if (bad.length) {
  console.error(`Unknown key(s): ${bad.join(', ')}`);
  console.error(`Expected {character}-{stage}-{expression}: ${CHARACTERS.join('|')} / ${STAGES.join('|')} / ${EXPRESSIONS.join('|')}`);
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
const wantVideo = [...EXPECTED].filter(([, v]) => v.video).map(([k]) => k);

console.log(`stills ${haveImage.size}/${EXPECTED.size} · clips ${haveVideo.size}/${wantVideo.length}`);
for (const c of CHARACTERS) {
  const mine = [...EXPECTED.keys()].filter((k) => k.startsWith(`${c}-`));
  const got = mine.filter((k) => haveImage.has(k)).length;
  console.log(`  ${c.padEnd(8)} ${got}/${mine.length} stills`);
}
const missingStills = [...EXPECTED.keys()].filter((k) => !haveImage.has(k));
const missingClips = wantVideo.filter((k) => !haveVideo.has(k));
if (missingStills.length) console.log(`\nstills still to make (${missingStills.length}): ${missingStills.join(', ')}`);
if (missingClips.length) console.log(`\nclips still to make (${missingClips.length}): ${missingClips.join(', ')}`);

if (process.argv.includes('--check')) process.exit(0);

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.EXPO_PUBLIC_SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!SUPABASE_URL || !KEY) {
  console.error('Missing SUPABASE_SERVICE_ROLE_KEY. Add it to .env (Supabase dashboard → Settings → API → service_role).');
  process.exit(1);
}

let ok = 0;
for (const { key, kind, url } of jobs) {
  const ext = kind === 'image' ? 'png' : 'mp4';
  const contentType = kind === 'image' ? 'image/png' : 'video/mp4';
  try {
    const res = await fetch(url);
    if (!res.ok) { console.error(`  download FAIL ${key}.${ext}: ${res.status}`); continue; }
    const up = await fetch(
      `${SUPABASE_URL}/storage/v1/object/exercise-media/companion/${key}.${ext}`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${KEY}`, apikey: KEY, 'Content-Type': contentType, 'x-upsert': 'true' },
        body: Buffer.from(await res.arrayBuffer()),
      }
    );
    if (up.ok) ok++;
    console.log(`  ${up.ok ? 'OK ' : 'ERR'} companion/${key}.${ext}${up.ok ? '' : ' — ' + (await up.text())}`);
  } catch (e) {
    console.error(`  ERROR ${key}.${ext}: ${e.message}`);
  }
}
console.log(`Done. ${ok}/${jobs.length} uploaded.`);
