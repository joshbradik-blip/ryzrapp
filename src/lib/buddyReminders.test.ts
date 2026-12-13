import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planBuddyReminders } from './buddyReminders';

const base = { name: 'Flow', slipToName: 'Hatchling' };

test('no reminder the day after a workout; the first comes after a missed day', () => {
  const plan = planBuddyReminders({ ...base, lastWorkoutDay: '2026-12-01', today: '2026-12-01' });
  assert.equal(plan[0].day, '2026-12-03');
  assert.match(plan[0].title, /tired/);
});

test('at most one reminder a day, ending on the day it shrinks', () => {
  const plan = planBuddyReminders({ ...base, lastWorkoutDay: '2026-12-01', today: '2026-12-01' });
  const days = plan.map((r) => r.day);
  assert.equal(new Set(days).size, days.length);
  assert.equal(days[days.length - 1], '2026-12-15');
  assert.match(plan[plan.length - 1].title, /shrank back to Hatchling/);
  assert.match(plan[plan.length - 2].title, /Last chance/);
});

test('the countdown names what it shrinks back to', () => {
  const plan = planBuddyReminders({ ...base, lastWorkoutDay: '2026-12-01', today: '2026-12-01' });
  const day10 = plan.find((r) => r.day === '2026-12-11');
  assert.ok(day10);
  assert.match(day10.body, /In 4 days Flow shrinks back to Hatchling/);
});

test('replanning mid-gap drops reminders already past', () => {
  const plan = planBuddyReminders({ ...base, lastWorkoutDay: '2026-12-01', today: '2026-12-09' });
  assert.equal(plan[0].day, '2026-12-09');
});

test('nothing to lose means no shrinking threats', () => {
  const plan = planBuddyReminders({ name: 'Flow', slipToName: null, lastWorkoutDay: '2026-12-01', today: '2026-12-01' });
  assert.ok(plan.every((r) => !/shrink/.test(r.title + r.body)));
});

test('someone who never trained gets two egg nudges only', () => {
  const plan = planBuddyReminders({ ...base, lastWorkoutDay: null, today: '2026-12-01' });
  assert.deepEqual(plan.map((r) => r.day), ['2026-12-02', '2026-12-04']);
});
