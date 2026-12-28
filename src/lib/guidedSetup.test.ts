import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  ALL_EQUIPMENT, DISABILITY_LABELS, GOAL_LABELS, STEPS, STEP_ORDER, type SetupDraft,
  acknowledge, coerceAnswer, describe, isAnswered, mergeDraft, missedLine, nextStep, parseExtraction,
  questionFor, quickFor, readLocally, spoken, toProfile,
} from './guidedSetup';

const screen = (name: string) => readFileSync(fileURLToPath(new URL(`../screens/onboarding/${name}.tsx`, import.meta.url).href), 'utf8');
const ids = (src: string, from: string, key: string) =>
  [...src.slice(src.indexOf(from), src.indexOf('];', src.indexOf(from))).matchAll(new RegExp(`${key}: '([^']+)'`, 'g'))].map((m) => m[1]);

const full: SetupDraft = {
  name: 'Pat', goal: 'general_fitness', age: 61, height_cm: 172.7, height_unit: 'ft', weight_kg: 81.6, weight_unit: 'lbs',
  sex: 'female', fitness_level: 'beginner', injuries: [], disabilities: [], days_per_week: 3, minutes_per_session: 30, equipment: [],
};

test('vocabulary matches the typed onboarding screens', () => {
  assert.deepEqual(ids(screen('EquipmentScreen'), 'const EQUIPMENT_OPTIONS', 'id').sort(), [...ALL_EQUIPMENT].sort());
  assert.deepEqual(ids(screen('InjuriesScreen'), 'const DISABILITY_OPTIONS', 'id').sort(), Object.keys(DISABILITY_LABELS).sort());
  assert.deepEqual(ids(screen('GoalsScreen'), 'const GOAL_OPTIONS', 'value').sort(), Object.keys(GOAL_LABELS).sort());
});

test('converts height and weight from the units spoken', () => {
  const imperial = coerceAnswer({ height: { feet: 5, inches: 8 }, weight: { value: 180, unit: 'lbs' } });
  assert.equal(imperial.height_cm, 172.7);
  assert.equal(imperial.weight_kg, 81.6);
  assert.equal(describe('size', imperial), `5'8", 180 lbs`);
  const metric = coerceAnswer({ height: { cm: 180 }, weight: { value: 75, unit: 'kg' } });
  assert.equal(describe('size', metric), '180 cm, 75 kg');
  assert.equal(coerceAnswer({ weight: { value: 12, unit: 'stone', extra_lbs: 4 } }).weight_kg, 78);
});

test('an ambiguous or impossible number is asked again, never guessed', () => {
  assert.equal(coerceAnswer({ weight: { value: 75, unit: null } }).weight_kg, undefined);
  assert.equal(coerceAnswer({ weight: { value: 180, unit: null } }).weight_unit, 'lbs');
  assert.deepEqual(coerceAnswer({ age: 520 }), {});
  assert.deepEqual(coerceAnswer({ height: { feet: 58 } }), {});
  assert.deepEqual(coerceAnswer({ days_per_week: 0 }), {});
});

test('injuries land on the tags that filter exercises', () => {
  const r = coerceAnswer({ injuries: [{ body_part: 'left knee', severity: 'active_pain' }, { body_part: 'shoulder', severity: null }] });
  assert.deepEqual(r.injuries, [
    { body_part: 'knees', severity: 'active_pain' },
    { body_part: 'left_shoulder', severity: 'cautious' },
    { body_part: 'right_shoulder', severity: 'cautious' },
  ]);
  // Known injuries go back to the model as tags and must survive the trip.
  assert.deepEqual(coerceAnswer({ injuries: [{ body_part: 'left_shoulder', severity: 'avoid' }] }).injuries,
    [{ body_part: 'left_shoulder', severity: 'avoid' }]);
});

test('unreadable injuries are not taken as "none"', () => {
  assert.equal(coerceAnswer({ injuries: [{ foo: 1 }] }).injuries, undefined);
  assert.deepEqual(coerceAnswer({ injuries: [] }).injuries, []);
});

test('equipment: full gym expands, nothing stays an answer', () => {
  assert.deepEqual(coerceAnswer({ equipment: ['full_gym', 'sled'] }).equipment, [...ALL_EQUIPMENT, 'sled']);
  assert.equal(isAnswered('equipment', coerceAnswer({ equipment: [] })), true);
  assert.equal(describe('equipment', { equipment: [...ALL_EQUIPMENT, 'sled'] }), 'Full gym, sled');
});

test('junk replies read as nothing heard', () => {
  assert.deepEqual(parseExtraction('sorry, what?'), {});
  assert.deepEqual(parseExtraction('{"age": '), {});
  assert.deepEqual(parseExtraction('```json\n{"age": 44}\n```'), { age: 44 });
  assert.deepEqual(coerceAnswer([1, 2]), {});
  assert.deepEqual(coerceAnswer({ sex: 'robot', goal: 'fly', fitness_level: 7 }), {});
});

test('volunteered answers are skipped, but injuries are always asked once', () => {
  assert.equal(nextStep({}, []), 'name');
  const known = { ...full, injuries: [{ body_part: 'knees', severity: 'cautious' as const }] };
  assert.equal(nextStep(known, ['name']), 'injuries');
  assert.equal(questionFor('injuries', known), 'Is there anything else that hurts, or that I should plan around?');
  assert.deepEqual(quickFor('injuries', known)[0].patch.injuries, known.injuries);
  assert.equal(nextStep(known, ['name', 'injuries']), null);
});

test('half an answer gets a narrower follow-up', () => {
  assert.match(questionFor('size', { height_cm: 170 }), /weigh/);
  assert.match(questionFor('schedule', { days_per_week: 3 }), /minutes/);
  assert.equal(quickFor('schedule', { days_per_week: 3 })[0].patch.minutes_per_session, 15);
  assert.match(questionFor('goal', { goal: 'specific_activity' }), /Which sport/);
});

test('merging keeps goals and disabilities consistent', () => {
  assert.equal(mergeDraft({}, { activity: 'surfing' }).goal, 'specific_activity');
  assert.equal(mergeDraft({ goal: 'specific_activity', activity: 'surfing' }, { goal: 'lose_fat' }).activity, undefined);
  assert.deepEqual(mergeDraft({}, { disabilities: ['wheelchair'] }).injuries, []);
});

test('says back what changed', () => {
  assert.equal(acknowledge({}, { name: 'Pat' }), 'Good to meet you, Pat.');
  assert.equal(acknowledge({ name: '' }, { name: '', age: 61 }), 'Got it. Age 61.');
  assert.equal(acknowledge({}, { equipment: [] }), 'Got it. No equipment.');
  assert.equal(acknowledge({}, mergeDraft({}, { injuries: [], disabilities: [] })), 'Got it.');
  assert.equal(acknowledge({}, { injuries: [{ body_part: 'knees', severity: 'cautious' }] }), "Got it. I'll plan around: Knees.");
});

test('plain ages skip the round trip', () => {
  assert.deepEqual(readLocally('age', ' 61 '), { age: 61 });
  assert.equal(readLocally('age', '610'), null);
  assert.equal(readLocally('size', '61'), null);
});

test('an injury already mentioned is never lost mid-conversation', () => {
  const knee = [{ body_part: 'knees', severity: 'active_pain' as const }];
  const d: SetupDraft = { injuries: knee, disabilities: ['wheelchair'] };
  for (const no of ['no', 'No.', 'nope', "no that's it", "No, that's everything", 'nothing else', "that's all", 'no thanks', "I'm good"]) {
    assert.deepEqual(mergeDraft(d, readLocally('injuries', no, d)!), d, no);
  }
  // The model forgetting it, or returning an empty list, does not erase it either.
  assert.deepEqual(mergeDraft(d, { injuries: [] }).injuries, knee);
  assert.equal(mergeDraft(d, { injuries: [{ body_part: 'neck', severity: 'cautious' }] }).injuries!.length, 2);
  // A newer severity wins; an edit from the review replaces the list.
  assert.equal(mergeDraft(d, { injuries: [{ body_part: 'knees', severity: 'avoid' }] }).injuries![0].severity, 'avoid');
  assert.deepEqual(mergeDraft(d, { injuries: [] }, true).injuries, []);
});

test('a "no" with something after it goes to the model', () => {
  for (const s of ['no just my knee', 'nothing except a bad back', 'no but my shoulder clicks', 'not anymore']) {
    assert.equal(readLocally('injuries', s), null, s);
  }
  assert.deepEqual(readLocally('injuries', 'no'), { injuries: [], disabilities: [] });
});

test('switching to a sport while editing asks which one', () => {
  const pick = STEPS.goal.quick.find((q) => q.patch.goal === 'specific_activity')!;
  assert.equal(isAnswered('goal', mergeDraft({ goal: 'specific_activity', activity: 'surfing' }, pick.patch, true)), false);
});

test('lines are written for eyes and read for ears', () => {
  assert.equal(spoken(`I'm Coach Ryz. Got it: 5'8", 180 lbs. 3 days a week, 30 min.`), "I'm Coach Rise. Got it: 5 foot 8, 180 pounds. 3 days a week, 30 minutes.");
});

test('a second miss points at another way to answer', () => {
  assert.match(missedLine('age', 2), /typing/);
  assert.match(missedLine('level', 2), /Tap one/);
});

test('only a complete draft can be saved', () => {
  let n = 0;
  const id = () => String(++n);
  for (const s of STEP_ORDER) {
    const d = { ...full } as Record<string, unknown>;
    ({ name: ['name'], goal: ['goal'], age: ['age'], size: ['weight_kg'], sex: ['sex'], level: ['fitness_level'], injuries: ['injuries'], schedule: ['days_per_week'], equipment: ['equipment'] })[s].forEach((k) => delete d[k]);
    assert.equal(toProfile(d as SetupDraft, id), null, s);
  }
  const r = toProfile(full, id)!;
  assert.equal(r.schedule.preferred_time, 'flexible');
  assert.equal(r.goals[0].target_weeks, 4);
  assert.equal(r.profile.weight_unit, 'lbs');
  assert.equal(STEPS.age.quick.length, 0);
});
