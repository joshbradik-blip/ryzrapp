// The companion on the home screen.
//
// A widget cannot run the app: on iOS it is a separate SwiftUI process, on
// Android it is rendered by a headless JS task that has none of the app's
// in-memory stores. So whenever the creature changes, the app writes a small
// self-contained SNAPSHOT that the widget can draw from on its own, for days,
// without the app being opened again.
//
// The one thing that has to keep moving while the app is closed is mood: a
// creature that stays "fired up" on the home screen for a week after the
// last workout would undo the whole point of the feature. Mood reads only
// workout recency (see `avatar.ts`), so the snapshot carries the date of the
// last workout plus the full mood ladder — the line, brightness and art for
// every rung — and the widget just counts days. Size never changes without
// the app, which is correct: vitality only grows from things the app sees.
//
// Pure TypeScript like `avatar.ts`: no React Native, no I/O. Pinned by
// `npm run test:avatar`.

import {
  MOOD_LADDER,
  dayKey,
  expressionForMood,
  moodCopy,
  wholeDaysBetween,
} from './avatar';
import type {
  AvatarCharacterId,
  AvatarExpression,
  AvatarMood,
  AvatarStage,
  AvatarState,
} from './avatar';

/** Bump when the snapshot's shape changes; the iOS widget checks it. */
export const WIDGET_SNAPSHOT_VERSION = 1;

/** Shared with the iOS widget's entitlements and `app.json`. */
export const WIDGET_APP_GROUP = 'group.com.ryzr.app';
/** UserDefaults (iOS) / AsyncStorage (Android) key the snapshot lives under. */
export const WIDGET_SNAPSHOT_KEY = 'ryzr.avatarWidget';
/** Where a tap on the widget goes. */
export const WIDGET_TAP_URL = 'ryzr://today';

export interface WidgetMoodRung {
  /** Fewest whole days since the last workout at which this rung applies.
   *  -1 is the "never trained" rung. */
  fromDays: number;
  mood: AvatarMood;
  expression: AvatarExpression;
  line: string;
  /** 0..1 brightness; the widget dims the still by `(1 - glow) * 0.55`,
   *  the same overlay `CompanionArt` uses in the app. */
  glow: number;
}

export interface WidgetSnapshot {
  v: number;
  character: AvatarCharacterId;
  characterName: string;
  stage: AvatarStage['id'];
  stageIndex: number;
  stageName: string;
  nextStageName: string | null;
  /** 0..1 through the current stage; 1 at Titan. */
  progress: number;
  /** Local day key of the most recent workout, or null if never. */
  lastWorkoutDay: string | null;
  /** Still URL for each expression of this character and stage. */
  images: Record<AvatarExpression, string>;
  /** Every mood the widget may need, ascending by `fromDays`. */
  ladder: WidgetMoodRung[];
}

export interface WidgetView {
  mood: AvatarMood;
  expression: AvatarExpression;
  line: string;
  glow: number;
  image: string;
  /** 0..0.55 black overlay opacity over the still. */
  dim: number;
}

function rung(fromDays: number, mood: AvatarMood): WidgetMoodRung {
  const copy = moodCopy(mood);
  return { fromDays, mood, expression: expressionForMood(mood), line: copy.line, glow: copy.glow };
}

export function widgetLadder(): WidgetMoodRung[] {
  return [rung(-1, 'new'), ...MOOD_LADDER.map((r) => rung(r.fromDays, r.mood))];
}

export function buildWidgetSnapshot(
  avatar: AvatarState,
  lastWorkoutDay: string | null,
  imageUrl: (character: AvatarCharacterId, stage: AvatarStage['id'], expression: AvatarExpression) => string
): WidgetSnapshot {
  const character = avatar.character.id;
  const stage = avatar.stage.id;
  return {
    v: WIDGET_SNAPSHOT_VERSION,
    character,
    characterName: avatar.character.name,
    stage,
    stageIndex: avatar.stage.index,
    stageName: avatar.stageName,
    nextStageName: avatar.nextStageName,
    progress: Math.round(avatar.progressToNext * 1000) / 1000,
    lastWorkoutDay,
    images: {
      fired: imageUrl(character, stage, 'fired'),
      calm: imageUrl(character, stage, 'calm'),
      rest: imageUrl(character, stage, 'rest'),
    },
    ladder: widgetLadder(),
  };
}

/** What the widget shows on `today`. Mirrors `TimelineProvider` in
 *  `targets/avatar-widget/AvatarWidget.swift`, which does the same lookup. */
export function widgetViewFor(snapshot: WidgetSnapshot, today: string = dayKey()): WidgetView {
  const days =
    snapshot.lastWorkoutDay === null
      ? -1
      : Math.max(0, wholeDaysBetween(snapshot.lastWorkoutDay, today));
  let pick = snapshot.ladder[0];
  for (const r of snapshot.ladder) if (days >= r.fromDays) pick = r;
  const glow = Math.max(0, Math.min(1, pick.glow));
  return {
    mood: pick.mood,
    expression: pick.expression,
    line: pick.line,
    glow,
    image: snapshot.images[pick.expression],
    dim: Math.round((1 - glow) * 0.55 * 1000) / 1000,
  };
}

/** Parses a stored snapshot, or null if it is missing, corrupt or from a
 *  different shape version. */
export function parseWidgetSnapshot(raw: string | null | undefined): WidgetSnapshot | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as WidgetSnapshot;
    if (s?.v !== WIDGET_SNAPSHOT_VERSION || !Array.isArray(s.ladder) || s.ladder.length === 0) return null;
    return s;
  } catch {
    return null;
  }
}
