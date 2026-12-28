import test from 'node:test';
import assert from 'node:assert/strict';
import type { Exercise } from '../types';
import { decide, fromSaved, joinDays, toSaved, whoseSetup, type DecideInput, type Setup, type WhoInput } from './accountSetup';

const ex = (id: string): Exercise => ({
  id, name: id, category: 'strength', muscles_primary: [], muscles_secondary: [], equipment_required: [], difficulty: 'beginner',
  setup_cues: ['long text'], execution_cues: [], common_mistakes: [], contraindications: [],
});
const LIB: Record<string, Exercise> = { squat: ex('squat'), row: ex('row') };
const lookup = (id: string) => LIB[id];
const we = (exercise: Exercise) => ({ id: 'we-' + exercise.id, exercise, target_sets: 3, target_reps: '8', target_rpe: 7, rest_seconds: 60, order: 0 });
const workout = (id: string, ...e: Exercise[]) => ({ id, name: id, focus: '', estimated_duration_min: 30, week_number: 1, day_number: 1, exercises: e.map(we) });

const setup: Setup = {
  profile: { id: 'u1', name: 'Pat', age: 61, sex: 'female', height_cm: 172.7, weight_kg: 81.6, fitness_level: 'beginner', onboarding_complete: true, subscription_tier: 'premium', weight_unit: 'lbs' },
  injuries: [{ id: 'i', body_part: 'knees', severity: 'avoid' }], disabilities: ['wheelchair'],
  schedule: { days_per_week: 3, minutes_per_session: 30, preferred_time: 'morning' },
  goals: [{ id: 'g', category: 'rehab', target_weeks: 4 }], equipment: ['dumbbell'],
  workouts: [workout('a', LIB.squat), workout('b', LIB.row, ex('edb_99'))], workoutIndex: 1,
  buddy: { name: 'Wick', character: 'flow', openDays: ['2026-12-01'], slipsSince: '2026-12-01', introSeenAt: 'x', hatchedAt: 'y', seenMilestones: 1, seenStage: 2 },
};
const trip = (s: unknown, id = 'u1') => fromSaved(JSON.parse(JSON.stringify(s)), id, lookup);

test('a setup survives the round trip, injuries included', () => {
  const back = trip(toSaved(setup, lookup));
  assert.deepEqual(back, { ...setup, profile: { ...setup.profile, subscription_tier: 'free' } });
});

test('library exercises are saved by id, others whole, and the tier is not saved', () => {
  const saved = toSaved(setup, lookup);
  assert.equal(saved.workouts[0].exercises[0].exercise, 'squat');
  assert.equal((saved.workouts[1].exercises[1].exercise as Exercise).id, 'edb_99');
  assert.equal('subscription_tier' in saved.profile, false);
});

test('an unknown exercise is dropped and the current workout stays the same one', () => {
  const saved = toSaved(setup, lookup);
  saved.workouts[0].exercises[0].exercise = 'removed-later';
  const back = trip(saved)!;
  assert.deepEqual(back.workouts.map((w) => w.id), ['b']);
  assert.equal(back.workoutIndex, 0);
});

test('an unusable copy asks again rather than opening a broken app', () => {
  for (const bad of [null, 'x', {}, { v: 2 }, { ...toSaved(setup, lookup), workouts: [] }, { ...toSaved(setup, lookup), profile: { age: 'old' } }]) {
    assert.equal(trip(bad), null);
  }
});

test('junk inside a usable copy is tolerated', () => {
  const back = trip({ ...toSaved(setup, lookup), injuries: [null, 3], goals: 'x', schedule: { days_per_week: 99 }, buddy: { openDays: 'x', seenStage: -4 } })!;
  assert.deepEqual([back.injuries, back.goals, back.schedule, back.buddy.openDays, back.buddy.seenStage], [[], [], null, [], 0]);
});

const who = (o: Partial<WhoInput>) => whoseSetup({ userId: 'me', ownerId: null, hasLocal: true, profileId: '', justSignedIn: false, newAccount: false, ...o });
test("one person never gets another's setup", () => {
  assert.equal(who({ ownerId: 'me' }), 'keep');
  assert.equal(who({ ownerId: 'them' }), 'clear');
  assert.equal(who({ profileId: 'them' }), 'clear');
  assert.equal(who({ justSignedIn: true, newAccount: true }), 'clear');
});
test('existing users keep what is on their phone after the update', () => {
  assert.equal(who({}), 'keep');
  assert.equal(who({ profileId: 'me' }), 'keep');
  assert.equal(who({ justSignedIn: true }), 'keep');
  // Already in when the app opened: new account or not, it is theirs.
  assert.equal(who({ newAccount: true }), 'keep');
});

const pick = (o: Partial<DecideInput>) => decide({ hasLocal: true, dirty: false, changedAt: 0, seenRev: 'r1', justSignedIn: false, remote: { rev: 'r1', changedAt: 5 }, ...o });
test('which copy wins', () => {
  assert.equal(pick({ remote: null }), 'push');
  assert.equal(pick({ remote: null, hasLocal: false }), 'keep');
  assert.equal(pick({ hasLocal: false, seenRev: null }), 'pull');
  assert.equal(pick({}), 'keep');
  assert.equal(pick({ dirty: true }), 'push');
  assert.equal(pick({ seenRev: 'r0' }), 'pull');
  assert.equal(pick({ seenRev: 'r0', dirty: true, changedAt: 4 }), 'pull');
  assert.equal(pick({ seenRev: 'r0', dirty: true, changedAt: 6 }), 'push');
});
test('first sync: signing in takes the account copy, already in keeps the plan on screen', () => {
  assert.equal(pick({ seenRev: null, justSignedIn: true }), 'pull');
  assert.equal(pick({ seenRev: null }), 'keep');
});
test('an empty phone never overwrites the account', () => {
  for (const dirty of [true, false]) for (const seenRev of ['r1', 'r0', null]) assert.equal(pick({ hasLocal: false, dirty, seenRev, changedAt: 99 }), 'pull');
});
test('visits from two phones add up', () => {
  assert.deepEqual(joinDays(['2026-12-02', '2026-12-01'], ['2026-12-02', '2026-12-03']), ['2026-12-01', '2026-12-02', '2026-12-03']);
});
