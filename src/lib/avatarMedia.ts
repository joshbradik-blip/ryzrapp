import { isAnimated } from './avatar';
import type { AvatarCharacterId, AvatarExpression, AvatarStage } from './avatar';
import companionTile from '../constants/companionTile.json';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';

// Convention: the companion's media lives in the public Supabase
// `exercise-media` bucket under a `companion/` prefix, keyed by character,
// stage and expression:
//
//   exercise-media/companion/{character}-{stage}-{expression}.png            still
//   exercise-media/companion/{clipFolder}/{character}-{stage}-{expression}.mp4  loop
//
// Clips bake the tile they sit on (see companionTile.json), so each tile
// design keeps its clips in its own folder. App versions on an older tile keep
// reading the old files at the top level and never get a clip painted for a
// tile they do not draw. Stills are transparent and shared by every version.
//
// e.g. companion/moonlit/brawler-cub-fired.mp4, companion/flow-titan-rest.png
//
// Three characters x six stages x three expressions = 54 stills, plus a clip
// for each of the two animated expressions = 36 clips. Clips are opaque and
// carry the tile background baked in; stills are transparent PNGs.
//
// It shares the existing bucket rather than taking a new one so there is no
// dashboard setup to forget: that bucket is already public and already
// uploaded to by `scripts/upload-exercise-media.mjs`.
//
// Resolution mirrors `ExerciseHero`: clip -> still -> procedural pet. Every
// file is optional and resolved independently, so media can be uploaded one
// character or one stage at a time with no app release.

export function avatarAssetKey(
  character: AvatarCharacterId,
  stageId: AvatarStage['id'],
  expression: AvatarExpression
): string {
  return `${character}-${stageId}-${expression}`;
}

export function avatarImageUrl(
  character: AvatarCharacterId,
  stageId: AvatarStage['id'],
  expression: AvatarExpression
): string {
  return `${SUPABASE_URL}/storage/v1/object/public/exercise-media/companion/${avatarAssetKey(character, stageId, expression)}.png`;
}

/** Null for expressions that are deliberately never animated. */
export function avatarVideoUrl(
  character: AvatarCharacterId,
  stageId: AvatarStage['id'],
  expression: AvatarExpression
): string | null {
  if (!isAnimated(expression)) return null;
  return `${SUPABASE_URL}/storage/v1/object/public/exercise-media/companion/${companionTile.clipFolder}/${avatarAssetKey(character, stageId, expression)}.mp4`;
}

export interface AvatarMediaAsset {
  key: string;
  character: AvatarCharacterId;
  stage: AvatarStage['id'];
  expression: AvatarExpression;
  /** Whether this key also needs a looping clip, not just a still. */
  video: boolean;
}

/** Every asset the full set needs — drives the upload manifest and its check. */
export function avatarMediaAssets(
  characters: readonly AvatarCharacterId[],
  stages: readonly AvatarStage[]
): AvatarMediaAsset[] {
  const expressions: AvatarExpression[] = ['fired', 'calm', 'rest'];
  return characters.flatMap((character) =>
    stages.flatMap((stage) =>
      expressions.map((expression) => ({
        key: avatarAssetKey(character, stage.id, expression),
        character,
        stage: stage.id,
        expression,
        video: isAnimated(expression),
      }))
    )
  );
}
