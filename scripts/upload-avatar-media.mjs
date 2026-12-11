// Download companion art from Higgsfield and upload it to the Supabase
// `exercise-media` bucket under the `companion/` prefix.
//
// Setup: add ONE line to .env (Supabase dashboard → Settings → API → "service_role"):
//   SUPABASE_SERVICE_ROLE_KEY=eyJ...
// Then run:
//   node scripts/upload-avatar-media.mjs
//
// Reads scripts/avatar-media.json:
//   { "cub-fired": "<https url>", "cub-calm": "<https url>", ... }
//
// Keys are {stageId}-{expression}. Stages: egg, hatchling, cub, scrapper,
// beast, titan. Expressions: fired, calm, rest. 18 files for the full set.
//
// Partial sets are fine and expected — upload a stage at a time. The app
// resolves each image independently and falls back to the procedural pet for
// anything missing, so nothing breaks mid-upload and no app release is needed.
//
// Run with --check to validate the manifest keys without uploading anything.

import fs from 'node:fs';

try {
  const env = fs.readFileSync(new URL('../.env', import.meta.url), 'utf8');
  for (const line of env.split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
} catch {}

const STAGES = ['egg', 'hatchling', 'cub', 'scrapper', 'beast', 'titan'];
const EXPRESSIONS = ['fired', 'calm', 'rest'];
const VALID = new Set(STAGES.flatMap((s) => EXPRESSIONS.map((e) => `${s}-${e}`)));

const manifest = JSON.parse(
  fs.readFileSync(new URL('./avatar-media.json', import.meta.url), 'utf8')
);

// A typo in a key uploads a file the app will never ask for, and the only
// symptom is a creature that silently stays procedural. Catch it up front.
const entries = Object.entries(manifest).filter(([, url]) => !!url);
const bad = entries.filter(([k]) => !VALID.has(k)).map(([k]) => k);
if (bad.length) {
  console.error(`Unknown key(s): ${bad.join(', ')}`);
  console.error(`Expected {stage}-{expression} where stage is one of ${STAGES.join('|')} and expression is one of ${EXPRESSIONS.join('|')}.`);
  process.exit(1);
}

const missing = [...VALID].filter((k) => !entries.some(([e]) => e === k));
console.log(`${entries.length}/${VALID.size} images in the manifest.`);
if (missing.length) console.log(`Still to generate: ${missing.join(', ')}`);

if (process.argv.includes('--check')) process.exit(0);

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.EXPO_PUBLIC_SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!SUPABASE_URL || !KEY) {
  console.error('Missing SUPABASE_SERVICE_ROLE_KEY. Add it to .env (Supabase dashboard → Settings → API → service_role).');
  process.exit(1);
}

let ok = 0;
for (const [name, url] of entries) {
  try {
    const res = await fetch(url);
    if (!res.ok) { console.error(`  download FAIL ${name}: ${res.status}`); continue; }
    const buf = Buffer.from(await res.arrayBuffer());
    const up = await fetch(
      `${SUPABASE_URL}/storage/v1/object/exercise-media/companion/${name}.png`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${KEY}`, apikey: KEY, 'Content-Type': 'image/png', 'x-upsert': 'true' },
        body: buf,
      }
    );
    if (up.ok) ok++;
    console.log(`  ${up.ok ? 'OK ' : 'ERR'} companion/${name}.png${up.ok ? '' : ' — ' + (await up.text())}`);
  } catch (e) {
    console.error(`  ERROR ${name}: ${e.message}`);
  }
}
console.log(`Done. ${ok}/${entries.length} uploaded.`);
