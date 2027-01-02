import type { Exercise } from '../types';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';

// Convention: curated exercises have a stylized PNG at exercise-media/{id}.png
// and (optionally) a short looping demo clip at exercise-media/{id}.mp4.
// Media is uploaded to the public Supabase Storage "exercise-media" bucket via the
// dashboard — no app release needed to add or swap art. ExerciseHero resolves
// video → still → branded fallback, so missing files degrade gracefully.
export function exerciseImageUrl(exerciseId: string): string {
  return `${SUPABASE_URL}/storage/v1/object/public/exercise-media/${exerciseId}.png`;
}

export function exerciseVideoUrl(exerciseId: string): string {
  return `${SUPABASE_URL}/storage/v1/object/public/exercise-media/${exerciseId}.mp4`;
}

/** File-name stem for an exercise's step pictures. ExerciseDB entries go by name,
 *  the thing whoever makes the art can read off the screen; ours go by id. */
export function exerciseStepKey({ id, name }: Pick<Exercise, 'id' | 'name'>): string {
  if (!id.startsWith('edb_')) return id;
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

/** One picture per written step, at exercise-media/steps/{key}_step_{n}.jpg,
 *  numbered like the setup + execution cues. Step 1 decides whether the set
 *  exists; a later step with no file ("repeat for reps") shows step 1 again. */
export function exerciseStepUrls(exercise: Pick<Exercise, 'id' | 'name'>, steps: number): string[] {
  const base = `${SUPABASE_URL}/storage/v1/object/public/exercise-media/steps/${exerciseStepKey(exercise)}_step_`;
  return Array.from({ length: steps }, (_, i) => `${base}${i + 1}.jpg`);
}

/** The demo media `ExerciseHero` plays: a looping clip, then step pictures, then a still. */
export function exerciseHeroMedia(exercise: Pick<Exercise, 'id' | 'name' | 'media_url' | 'setup_cues' | 'execution_cues'>) {
  const { id, media_url, setup_cues, execution_cues } = exercise;
  return {
    mediaUrl: media_url ?? exerciseImageUrl(id),
    videoUrl: id.startsWith('edb_') ? undefined : exerciseVideoUrl(id),
    stepUrls: exerciseStepUrls(exercise, setup_cues.length + execution_cues.length),
  };
}
