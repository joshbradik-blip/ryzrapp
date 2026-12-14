import { test } from 'node:test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {
  CHARACTERS,
  DEFAULT_CHARACTER,
  characterById,
  computeAvatar,
  expressionForMood,
  isAnimated,
  ANIMATED_EXPRESSIONS,
  moodFor,
  stageFor,
  vitalityGainForWorkoutToday,
  STAGES,
  VITALITY_PER_OPEN_DAY,
  VITALITY_PER_WORKOUT_DAY,
  dayKey,
  dimForGlow,
  DIM_STRENGTH,
} from './avatar';
import { avatarAssetKey, avatarMediaAssets, avatarImageUrl, avatarVideoUrl } from './avatarMedia';
import companionTile from '../constants/companionTile.json';

// Helper: n consecutive day keys ending on `end` (inclusive).
function daysUpTo(end: string, n: number): string[] {
  const [y, m, d] = end.split('-').map(Number);
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const t = new Date(Date.UTC(y, m - 1, d - i, 12));
    out.push(`${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`);
  }
  return out;
}

const TODAY = '2026-06-15';

test('a brand new user has an egg, no mood history and no vitality', () => {
  const a = computeAvatar({ openDays: [], workoutDays: [], today: TODAY });
  assert.equal(a.vitality, 0);
  assert.equal(a.stage.id, 'egg');
  assert.equal(a.mood, 'new');
  assert.equal(a.daysSinceWorkout, null);
  assert.equal(a.maxed, false);
});

test('an open day is worth less than a workout day', () => {
  const open = computeAvatar({ openDays: [TODAY], workoutDays: [], today: TODAY });
  const trained = computeAvatar({ openDays: [TODAY], workoutDays: [TODAY], today: TODAY });
  assert.equal(open.vitality, VITALITY_PER_OPEN_DAY);
  assert.equal(trained.vitality, VITALITY_PER_OPEN_DAY + VITALITY_PER_WORKOUT_DAY);
  assert.ok(trained.vitality > open.vitality * 3, 'a workout should be worth several visits');
});

test('the very first workout hatches the egg the same day', () => {
  const a = computeAvatar({ openDays: [TODAY], workoutDays: [TODAY], today: TODAY });
  assert.equal(a.stage.id, 'hatchling');
  assert.equal(a.mood, 'fired_up');
});

test('opening the app alone never hatches the egg', () => {
  const a = computeAvatar({ openDays: daysUpTo(TODAY, 10), workoutDays: [], today: TODAY });
  assert.ok(a.vitality >= STAGES[1].at, 'open days still bank vitality');
  assert.equal(a.stage.id, 'egg');
  const hatched = computeAvatar({ openDays: daysUpTo(TODAY, 10), workoutDays: [TODAY], today: TODAY });
  assert.ok(hatched.stage.index >= 1, 'the first workout hatches it, with the banked vitality');
});

test('duplicate day keys are counted once', () => {
  const a = computeAvatar({
    openDays: [TODAY, TODAY, TODAY],
    workoutDays: [TODAY, TODAY],
    today: TODAY,
  });
  assert.equal(a.openDayCount, 1);
  assert.equal(a.workoutDayCount, 1);
  assert.equal(a.vitality, VITALITY_PER_OPEN_DAY + VITALITY_PER_WORKOUT_DAY);
});

test('a workout day counts as an open day even if the visit was never recorded', () => {
  // History synced on a fresh install: workout days exist, openDays is empty.
  const a = computeAvatar({ openDays: [], workoutDays: daysUpTo(TODAY, 4), today: TODAY });
  assert.equal(a.openDayCount, 4);
  assert.equal(a.vitality, 4 * (VITALITY_PER_OPEN_DAY + VITALITY_PER_WORKOUT_DAY));
});

// --- the rule that matters most -------------------------------------------

test('a couple of missed days only tire it: no vitality lost', () => {
  const trained = daysUpTo('2026-01-10', 20);
  const near = computeAvatar({ openDays: trained, workoutDays: trained, today: '2026-01-10' });
  const tired = computeAvatar({ openDays: trained, workoutDays: trained, today: '2026-01-13' });
  assert.equal(tired.vitality, near.vitality);
  assert.equal(tired.stage.id, near.stage.id);
  assert.equal(tired.mood, 'sleepy');
  assert.ok(tired.glow < near.glow, 'time away should lower glow');
});

test('13 days away keeps the stage; the 14th day slips it back one', () => {
  const trained = daysUpTo('2026-01-10', 20); // 160 vitality: Beast
  const before = computeAvatar({ openDays: trained, workoutDays: trained, today: '2026-01-23' });
  assert.equal(before.stage.id, 'beast');
  assert.equal(before.slipsInDays, 1);
  assert.equal(before.slipToName, 'Scrapper');
  const after = computeAvatar({ openDays: trained, workoutDays: trained, today: '2026-01-24' });
  assert.equal(after.stage.id, 'scrapper');
  assert.equal(after.vitality, 80, 'it drops to the start of the stage below');
  assert.equal(after.lastSlipDay, '2026-01-24');
  assert.equal(after.slipsInDays, 14, 'the next slip is two more weeks away');
});

test('every further two weeks costs another stage, down to an empty egg', () => {
  const trained = daysUpTo('2026-01-10', 20);
  const at = (days: number) =>
    computeAvatar({ openDays: trained, workoutDays: trained, today: shift('2026-01-10', days) });
  assert.equal(at(28).stage.id, 'cub');
  assert.equal(at(42).stage.id, 'hatchling');
  assert.equal(at(56).stage.id, 'egg');
  assert.equal(at(70).vitality, 0);
  assert.equal(at(365).vitality, 0, 'never below zero');
  assert.equal(at(365).slipsInDays, null, 'nothing left to lose');
  assert.ok(at(365).glow > 0, 'glow should never reach zero — the creature is dim, not dead');
});

test('a workout on the 14th day prevents the slip', () => {
  const trained = daysUpTo('2026-01-10', 20);
  const back = shift('2026-01-10', 14);
  const a = computeAvatar({ openDays: trained, workoutDays: [...trained, back], today: back });
  assert.equal(a.stage.id, 'beast');
  assert.equal(a.lastSlipDay, null);
});

test('days before a truncated history never cause a slip', () => {
  const opens = daysUpTo('2026-03-01', 60);
  const workouts = daysUpTo('2026-03-01', 5);
  const full = computeAvatar({ openDays: opens, workoutDays: workouts, today: '2026-03-01' });
  const trunc = computeAvatar({ openDays: opens, workoutDays: workouts, today: '2026-03-01', historyStart: workouts[0] });
  assert.ok(full.lastSlipDay !== null, 'with complete history the empty weeks do slip');
  assert.equal(trunc.lastSlipDay, null);
  assert.ok(trunc.vitality > full.vitality);
});

test('one workout restores full glow after a long absence', () => {
  const old = daysUpTo('2026-01-10', 20);
  const back = computeAvatar({
    openDays: [...old, TODAY],
    workoutDays: [...old, TODAY],
    today: TODAY,
  });
  assert.equal(back.mood, 'fired_up');
  assert.equal(back.glow, 1);
});

// --- mood ladder ----------------------------------------------------------

test('mood steps down with days since the last workout', () => {
  assert.equal(moodFor(null), 'new');
  assert.equal(moodFor(0), 'fired_up');
  assert.equal(moodFor(1), 'happy');
  assert.equal(moodFor(2), 'content');
  assert.equal(moodFor(3), 'sleepy');
  assert.equal(moodFor(4), 'sleepy');
  assert.equal(moodFor(6), 'sleepy');
  assert.equal(moodFor(7), 'cold');
  assert.equal(moodFor(400), 'cold');
});

test('opening the app daily cannot keep the creature bright without training', () => {
  // 30 straight days of opening the app, one workout a month ago.
  const opens = daysUpTo(TODAY, 30);
  const a = computeAvatar({ openDays: opens, workoutDays: [opens[0]], today: TODAY });
  assert.equal(a.mood, 'cold', 'mood must read workout recency, not visits');
  assert.ok(a.vitality > 0, 'visits should still have earned vitality');
});

test('glow is monotonic down the mood ladder', () => {
  const order = [0, 1, 2, 3, 7];
  const glows = order.map((d) =>
    computeAvatar({ openDays: [], workoutDays: [TODAY], today: shift(TODAY, d) }).glow
  );
  for (let i = 1; i < glows.length; i++) {
    assert.ok(glows[i] < glows[i - 1], `glow should fall from day ${order[i - 1]} to ${order[i]}`);
  }
});

function shift(key: string, days: number): string {
  const [y, m, d] = key.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days, 12));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
}

// --- stages ---------------------------------------------------------------

test('stage thresholds are strictly increasing and start at zero', () => {
  assert.equal(STAGES[0].at, 0);
  for (let i = 1; i < STAGES.length; i++) {
    assert.ok(STAGES[i].at > STAGES[i - 1].at, `${STAGES[i].id} must sit above ${STAGES[i - 1].id}`);
    assert.equal(STAGES[i].index, i, 'index must match array position');
  }
});

test('stageFor picks the highest stage reached, not the next one', () => {
  for (const s of STAGES) {
    assert.equal(stageFor(s.at).id, s.id, `exactly ${s.at} should be ${s.id}`);
    if (s.index > 0) {
      assert.equal(stageFor(s.at - 1).index, s.index - 1, `one short of ${s.id} is the stage below`);
    }
  }
  assert.equal(stageFor(99999).id, 'titan');
});

test('a realistic 4-workouts-a-week user reaches Cub inside two weeks', () => {
  // Opens daily, trains Mon/Tue/Thu/Sat — 38 vitality a week.
  const opens = daysUpTo(TODAY, 14);
  const workouts = opens.filter((_, i) => i % 7 === 0 || i % 7 === 1 || i % 7 === 3 || i % 7 === 5);
  const a = computeAvatar({ openDays: opens, workoutDays: workouts, today: TODAY });
  assert.ok(a.stage.index >= 2, `expected Cub or better, got ${a.stage.name} at ${a.vitality}`);
});

test('progress runs 0..1 inside a stage and pins at 1 when maxed', () => {
  const mid = computeAvatar({ openDays: daysUpTo(TODAY, 8), workoutDays: [TODAY], today: TODAY });
  assert.ok(mid.progressToNext > 0 && mid.progressToNext < 1);
  assert.equal(mid.nextStageAt, STAGES[mid.stage.index + 1].at);

  const titan = daysUpTo(TODAY, 60);
  const max = computeAvatar({ openDays: titan, workoutDays: titan, today: TODAY });
  assert.equal(max.maxed, true);
  assert.equal(max.nextStageAt, null);
  assert.equal(max.progressToNext, 1);
});

// --- edge cases -----------------------------------------------------------

test('a workout day in the future does not read as negative days', () => {
  const a = computeAvatar({ openDays: [], workoutDays: ['2026-06-20'], today: TODAY });
  assert.equal(a.daysSinceWorkout, 0);
  assert.equal(a.mood, 'fired_up');
});

test('day differences survive a daylight-saving boundary', () => {
  // US DST starts 2026-03-08. Seven calendar days must read as seven.
  const a = computeAvatar({ openDays: [], workoutDays: ['2026-03-05'], today: '2026-03-12' });
  assert.equal(a.daysSinceWorkout, 7);
});

test('dayKey formats a local date zero-padded', () => {
  assert.equal(dayKey(new Date(2026, 0, 2)), '2026-01-02');
  assert.equal(dayKey(new Date(2026, 11, 31)), '2026-12-31');
});

test('the gain preview matches what a workout actually adds', () => {
  const before = { openDays: [TODAY], workoutDays: [] as string[], today: TODAY };
  const gain = vitalityGainForWorkoutToday(before);
  const after = computeAvatar({ ...before, workoutDays: [TODAY] });
  assert.equal(after.vitality - computeAvatar(before).vitality, gain);
});

test('a second workout on the same day adds nothing', () => {
  assert.equal(
    vitalityGainForWorkoutToday({ openDays: [TODAY], workoutDays: [TODAY], today: TODAY }),
    0
  );
});

test('a workout on a day with no recorded visit also earns the open-day award', () => {
  assert.equal(
    vitalityGainForWorkoutToday({ openDays: [], workoutDays: [], today: TODAY }),
    VITALITY_PER_OPEN_DAY + VITALITY_PER_WORKOUT_DAY
  );
});

// --- art ------------------------------------------------------------------

test('every mood maps to one of the three generated expressions', () => {
  const moods = ['new', 'fired_up', 'happy', 'content', 'sleepy', 'cold'] as const;
  const valid = ['fired', 'calm', 'rest'];
  for (const m of moods) {
    assert.ok(valid.includes(expressionForMood(m)), `${m} mapped outside the art set`);
  }
});

test('only training today earns the fired expression', () => {
  assert.equal(expressionForMood('fired_up'), 'fired');
  for (const m of ['new', 'happy', 'content', 'sleepy', 'cold'] as const) {
    assert.notEqual(expressionForMood(m), 'fired', `${m} must not look triumphant`);
  }
});

test('the dimmed moods get the eyes-closed art, not a tinted awake face', () => {
  assert.equal(expressionForMood('sleepy'), 'rest');
  assert.equal(expressionForMood('cold'), 'rest');
  // The awake moods must NOT use it, or the creature looks asleep while lit.
  for (const m of ['new', 'fired_up', 'happy', 'content'] as const) {
    assert.notEqual(expressionForMood(m), 'rest', `${m} must be awake`);
  }
});

test('all three expressions are actually used — no dead art', () => {
  const used = new Set(
    (['new', 'fired_up', 'happy', 'content', 'sleepy', 'cold'] as const).map(expressionForMood)
  );
  assert.equal(used.size, 3, 'an unused expression means wasted generation work');
});

test('the asset set is three stills per stage per character, and unique', () => {
  const ids = CHARACTERS.map((c) => c.id);
  const assets = avatarMediaAssets(ids, STAGES);
  assert.equal(assets.length, ids.length * STAGES.length * 3);
  assert.equal(new Set(assets.map((a) => a.key)).size, assets.length, 'keys must be unique');
});

test('only the animated expressions ask for a clip', () => {
  const assets = avatarMediaAssets(CHARACTERS.map((c) => c.id), STAGES);
  const clips = assets.filter((a) => a.video);
  // calm + fired, every stage, every character.
  assert.equal(clips.length, CHARACTERS.length * STAGES.length * 2);
  assert.ok(clips.every((a) => a.expression !== 'rest'), 'rest must stay a still');
  assert.equal(isAnimated('rest'), false);
  assert.equal(isAnimated('calm'), true);
  assert.equal(isAnimated('fired'), true);
});

test('asset keys are character-scoped so two lines cannot collide', () => {
  assert.equal(avatarAssetKey('brawler', 'cub', 'fired'), 'brawler-cub-fired');
  assert.notEqual(
    avatarAssetKey('brawler', 'cub', 'fired'),
    avatarAssetKey('runner', 'cub', 'fired')
  );
});

// --- characters -----------------------------------------------------------

test('every character names all six stages', () => {
  for (const c of CHARACTERS) {
    assert.equal(c.stageNames.length, STAGES.length, `${c.id} must name every stage`);
    assert.ok(c.stageNames.every((n) => n.length > 0), `${c.id} has an empty stage name`);
  }
});

test('character ids and names are unique', () => {
  assert.equal(new Set(CHARACTERS.map((c) => c.id)).size, CHARACTERS.length);
  assert.equal(new Set(CHARACTERS.map((c) => c.name)).size, CHARACTERS.length);
});

test('switching character changes nothing the user earned', () => {
  const input = { openDays: daysUpTo(TODAY, 30), workoutDays: daysUpTo(TODAY, 20), today: TODAY };
  const a = computeAvatar({ ...input, character: 'brawler' });
  const b = computeAvatar({ ...input, character: 'runner' });
  assert.equal(a.vitality, b.vitality, 'vitality must not depend on the skin');
  assert.equal(a.stage.id, b.stage.id, 'stage must not depend on the skin');
  assert.equal(a.progressToNext, b.progressToNext);
  assert.notEqual(a.stageName, b.stageName, 'but the names should differ');
});

test('an unknown or missing character falls back instead of throwing', () => {
  assert.equal(characterById(undefined).id, DEFAULT_CHARACTER);
  // A character id persisted by a newer build that this one does not know.
  assert.ok(characterById('sabretooth' as never).id);
});

test('stage names come from the chosen character', () => {
  const a = computeAvatar({ openDays: [], workoutDays: [], today: TODAY, character: 'brawler' });
  assert.equal(a.stageName, 'Molten Egg');
  assert.equal(a.nextStageName, 'Calfling');
  const f = computeAvatar({ openDays: [], workoutDays: [], today: TODAY, character: 'flow' });
  assert.equal(f.stageName, 'Ember Egg');
});

test('the final stage has no next name', () => {
  const d = daysUpTo(TODAY, 60);
  const a = computeAvatar({ openDays: d, workoutDays: d, today: TODAY, character: 'runner' });
  assert.equal(a.maxed, true);
  assert.equal(a.nextStageName, null);
  assert.equal(a.stageName, 'Tempest');
});

test('the upload script\'s lists have not drifted from the model', () => {
  // The script cannot import TypeScript, so it repeats these three lists. If
  // a character or stage is added here and not there, the uploader rejects
  // its keys as unknown and the art silently never ships.
  // `.pathname`, not the URL object: this tsconfig pulls in DOM lib, whose
  // URL type is not the one node's fs overloads accept.
  const scriptPath = new URL('../../scripts/upload-avatar-media.mjs', import.meta.url).pathname;
  const src = fs.readFileSync(scriptPath, 'utf8');
  const arrayNamed = (name: string): string[] => {
    const m = src.match(new RegExp(`const ${name} = (?:new Set\\()?\\[(.*?)\\]`, 's'));
    assert.ok(m, `${name} not found in the upload script`);
    return m![1].split(',').map((v) => v.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
  };

  assert.deepEqual(arrayNamed('CHARACTERS'), CHARACTERS.map((c) => c.id));
  assert.deepEqual(arrayNamed('STAGES'), STAGES.map((s) => s.id));
  assert.deepEqual(arrayNamed('EXPRESSIONS').filter((e) => isAnimated(e as never)).sort(),
    [...ANIMATED_EXPRESSIONS].sort());
  assert.deepEqual(arrayNamed('ANIMATED').sort(), [...ANIMATED_EXPRESSIONS].sort());
});

test('clips are read from the tile\'s own folder, stills from the shared one', () => {
  // Clips bake the tile in. An app on the moonlit tile must never fetch a
  // black-tile clip, and old apps must keep theirs — hence the folder.
  const video = avatarVideoUrl('flow', 'cub', 'calm')!;
  assert.match(video, new RegExp(`/companion/${companionTile.clipFolder}/flow-cub-calm\\.mp4$`));
  assert.match(avatarImageUrl('flow', 'cub', 'calm'), /\/companion\/flow-cub-calm\.png$/);
  assert.equal(avatarVideoUrl('flow', 'cub', 'rest'), null);
});

test('the tile gradient reaches the farthest corner, so no clip corner is clamped', () => {
  const [cx, cy] = companionTile.center;
  const farthest = Math.max(...[[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => Math.hypot(x - cx, y - cy)));
  assert.ok(Math.abs(companionTile.radius - farthest) < 0.002, `radius ${companionTile.radius} vs ${farthest}`);
  assert.equal(companionTile.stops[0][0], 0);
  assert.equal(companionTile.stops[companionTile.stops.length - 1][0], 1);
});

test('the mood dim is light enough that a cold creature stays visible', () => {
  assert.equal(dimForGlow(1), 0);
  assert.equal(dimForGlow(0), DIM_STRENGTH);
  assert.ok(DIM_STRENGTH <= 0.3, 'a darker overlay sinks the dark art into its tile');
  assert.equal(dimForGlow(2), 0);
  assert.equal(dimForGlow(-1), DIM_STRENGTH);
});
