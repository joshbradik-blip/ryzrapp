import test from 'node:test';
import assert from 'node:assert/strict';
import { exerciseHeroMedia, exerciseStepKey } from './exerciseMedia';

test('step pictures are keyed by name for ExerciseDB, by id for ours', () => {
  assert.equal(exerciseStepKey({ id: 'edb_0439', name: 'dumbbell zottman curl' }), 'dumbbell_zottman_curl');
  assert.equal(exerciseStepKey({ id: 'edb_1', name: '3/4 sit-up (v. 2)' }), '3_4_sit_up_v_2');
  assert.equal(exerciseStepKey({ id: 'squat', name: 'Back Squat' }), 'squat');
});

test('one url per written step, in order', () => {
  const { stepUrls, videoUrl } = exerciseHeroMedia({
    id: 'edb_0439', name: 'dumbbell zottman curl', setup_cues: ['a', 'b'], execution_cues: ['c', 'd', 'e', 'f'],
  });
  assert.equal(videoUrl, undefined);
  assert.equal(stepUrls.length, 6);
  assert.ok(stepUrls[5].endsWith('/exercise-media/steps/dumbbell_zottman_curl_step_6.jpg'));
});
