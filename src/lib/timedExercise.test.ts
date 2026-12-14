import { test } from 'node:test';
import assert from 'node:assert/strict';
import { timedExerciseSeconds, elapsedSeconds, exerciseLogMode } from './timedExercise';

test('detects timed prescriptions without treating reps as seconds', () => {
  for (const prescription of ['30-45s', '30–45 seconds', '30 sec']) {
    assert.equal(timedExerciseSeconds('custom_hold', prescription), 30);
  }
  assert.equal(timedExerciseSeconds('custom_hold', '2 min'), 120);
  assert.equal(timedExerciseSeconds('custom_hold', '1.5 minutes'), 90);
  assert.equal(timedExerciseSeconds('lunge', '10-12/leg'), null);
  assert.equal(timedExerciseSeconds('squat', '8-10'), null);
  assert.equal(timedExerciseSeconds('plank', '30'), 30);
  assert.equal(timedExerciseSeconds('plank', '45'), 45);
  assert.equal(timedExerciseSeconds('ninety_ninety_hip_stretch', '60 each side'), 60);
  assert.equal(timedExerciseSeconds('custom_hold', '45 seconds per side'), 45);
});

test('a stretch never asks for a weight', () => {
  // The library's mobility entries (src/constants/exercises.ts).
  const mobility = [
    { id: 'worlds_greatest_stretch', name: "World's Greatest Stretch", category: 'mobility' },
    { id: 'ninety_ninety_hip_stretch', name: '90/90 Hip Stretch', category: 'mobility' },
    { id: 'thoracic_rotation', name: 'Open-Book Thoracic Rotation', category: 'mobility' },
    { id: 'shoulder_dislocates', name: 'Shoulder Dislocates', category: 'mobility' },
  ];
  for (const e of mobility) {
    assert.notEqual(exerciseLogMode(e, '8 each side'), 'weighted', e.name);
    assert.notEqual(exerciseLogMode(e, '30s'), 'weighted', e.name);
  }
  // A stretch swapped in from ExerciseDB carries a body-part category.
  assert.equal(exerciseLogMode({ id: 'edb_1', name: 'Standing Hamstring Stretch', category: 'upper legs' }, '10'), 'reps');
  assert.equal(exerciseLogMode({ id: 'squat', name: 'Back Squat', category: 'lower_body' }, '8-10'), 'weighted');
  assert.equal(exerciseLogMode({ id: 'plank', name: 'Plank', category: 'core' }, '30'), 'timed');
});

test('background time counts and paused time is excluded on resume', () => {
  assert.equal(elapsedSeconds(1000, 0, 46000), 45);
  // Resume at 60s with 45 seconds accumulated; the pause is not counted.
  assert.equal(elapsedSeconds(60000, 45000, 65000), 50);
  assert.equal(elapsedSeconds(60000, 45000, 59000), 45);
  // Fractional time from before a pause is retained in the resumed effort.
  assert.equal(elapsedSeconds(60000, 1900, 61900), 3);
});
