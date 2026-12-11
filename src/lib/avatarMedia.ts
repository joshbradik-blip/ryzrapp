import type { AvatarExpression, AvatarStage } from './avatar';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';

// Convention: the companion's art lives in the public Supabase `exercise-media`
// bucket under a `companion/` prefix, one PNG per stage and expression:
//
//   exercise-media/companion/{stageId}-{expression}.png
//
// e.g. companion/cub-fired.png, companion/titan-rest.png — 18 files for the
// six stages times three expressions.
//
// It shares the existing bucket rather than taking a new one so there is no
// dashboard setup to forget: that bucket is already public and already
// uploaded to by `scripts/upload-exercise-media.mjs`. The prefix keeps it
// tidy, and moving to a dedicated bucket later is a one-line change here.
//
// Every file is optional. `CompanionArt` falls back to the procedural
// `RyzrPet` for any image that is missing or fails to load, so art can be
// uploaded one stage at a time, in any order, with no app release.
export function avatarImageUrl(stageId: AvatarStage['id'], expression: AvatarExpression): string {
  return `${SUPABASE_URL}/storage/v1/object/public/exercise-media/companion/${stageId}-${expression}.png`;
}

/** Every file the full set needs, for the upload manifest and for prefetching. */
export function avatarMediaFilenames(stages: readonly AvatarStage[]): string[] {
  const expressions: AvatarExpression[] = ['fired', 'calm', 'rest'];
  return stages.flatMap((s) => expressions.map((e) => `${s.id}-${e}.png`));
}
