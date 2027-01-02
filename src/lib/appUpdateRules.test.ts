import test from 'node:test';
import assert from 'node:assert/strict';
import { LONG_AWAY_MS, MIN_AWAY_MS, shouldRestartForUpdate, type RestartContext } from './appUpdateRules';

const base: RestartContext = { updateReady: true, awayMs: MIN_AWAY_MS, route: 'Home', workoutInProgress: false };

test('restarts on the launch screen after a short time away', () => {
  assert.equal(shouldRestartForUpdate(base), true);
  assert.equal(shouldRestartForUpdate({ ...base, awayMs: MIN_AWAY_MS - 1 }), false);
});

test('never without a downloaded update, or before navigation is ready', () => {
  assert.equal(shouldRestartForUpdate({ ...base, updateReady: false }), false);
  assert.equal(shouldRestartForUpdate({ ...base, route: undefined }), false);
});

test('never during a workout, whatever screen is showing', () => {
  for (const route of ['Home', 'TodayHome', 'Progress']) {
    assert.equal(shouldRestartForUpdate({ ...base, route, awayMs: LONG_AWAY_MS * 10, workoutInProgress: true }), false);
  }
});

test('other tabs only after a long time away', () => {
  for (const route of ['TodayHome', 'Progress', 'Nutrition', 'Store', 'ProfileHome']) {
    assert.equal(shouldRestartForUpdate({ ...base, route, awayMs: LONG_AWAY_MS - 1 }), false);
    assert.equal(shouldRestartForUpdate({ ...base, route, awayMs: LONG_AWAY_MS }), true);
  }
});

test('never on a screen that can hold unsaved work, however long away', () => {
  for (const route of ['Login', 'SignUp', 'GuidedSetup', 'GeneratingPlan', 'WorkoutSession', 'WorkoutComplete', 'VideoFormReview']) {
    assert.equal(shouldRestartForUpdate({ ...base, route, awayMs: LONG_AWAY_MS * 100 }), false);
  }
});
