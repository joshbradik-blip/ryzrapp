// The RYZR companion: a creature that grows with the user's consistency.
//
// Two deliberate design rules live in here, and both matter more than the
// maths:
//
//  1. VITALITY NEVER GOES DOWN. Every day the app is opened and every day a
//     workout is logged adds to a running total that is only ever summed from
//     history — there is no decay term, so there is no way for a user to come
//     back from a holiday and find weeks of progress deleted. That failure
//     mode is the single fastest way to turn a retention feature into an
//     uninstall.
//  2. ABSENCE SHOWS IN MOOD, NOT SIZE. Time away from training dims the
//     creature, slows it down and changes what it says, and one workout
//     restores it completely. All of the urgency, none of the loss.
//
// Opening the app is cheap, so it is worth little and it is NOT what the mood
// reads from — otherwise someone could keep the creature bright and happy
// while never training once. Mood is driven purely by workout recency.
//
// Pure TypeScript on purpose: no React, no React Native, no I/O. The caller
// supplies the day keys, this returns a plain object, and `avatar.test.ts`
// pins the whole ladder (`npm run test:avatar`).

/** Local calendar day as `YYYY-MM-DD`. Local, not UTC: a workout at 11pm
 *  belongs to the day the user thinks they trained on. Duplicated rather than
 *  imported from `lib/nutrition` to keep this module dependency-free. */
export function dayKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Vitality earned for a distinct calendar day the app was opened. */
export const VITALITY_PER_OPEN_DAY = 2;
/** Extra vitality for a distinct calendar day with at least one workout, on
 *  top of the open-day award. A workout day is therefore worth 8 — four times
 *  a bare visit, which is the "grows faster when they log a workout" rule. */
export const VITALITY_PER_WORKOUT_DAY = 6;

export type AvatarMood = 'new' | 'fired_up' | 'happy' | 'content' | 'sleepy' | 'cold';

export interface AvatarStage {
  /** Index, 0-based. Also the art tier in `RyzrPet`. */
  readonly index: number;
  readonly id: 'egg' | 'hatchling' | 'cub' | 'scrapper' | 'beast' | 'titan';
  readonly name: string;
  /** Minimum vitality to reach this stage. */
  readonly at: number;
}

// Thresholds are tuned against a realistic 4-workouts-a-week user who opens
// the app daily: 7 x 2 + 4 x 6 = 38 vitality a week.
//   first workout  -> hatches the egg the same day (8)
//   end of week 1  -> Cub
//   week 2-3       -> Scrapper
//   ~week 5        -> Beast
//   ~week 9        -> Titan
// Someone who only ever opens the app earns 14 a week and takes over a month
// to reach Cub, which is the intended gap between showing up and training.
export const STAGES: readonly AvatarStage[] = [
  { index: 0, id: 'egg', name: 'Ember Egg', at: 0 },
  { index: 1, id: 'hatchling', name: 'Hatchling', at: 8 },
  { index: 2, id: 'cub', name: 'Ember Cub', at: 30 },
  { index: 3, id: 'scrapper', name: 'Scrapper', at: 80 },
  { index: 4, id: 'beast', name: 'Beast', at: 160 },
  { index: 5, id: 'titan', name: 'Titan', at: 300 },
];

/** Mood thresholds, in days since the last logged workout. */
const MOOD_COPY: Record<AvatarMood, { line: string; glow: number }> = {
  // `glow` is a 0..1 brightness the renderer multiplies into fill opacity,
  // flame size and animation speed. It is the whole of the "dim" mechanic.
  new: { line: "Log a workout to crack the shell.", glow: 0.82 },
  fired_up: { line: "Fired up — you trained today.", glow: 1 },
  happy: { line: 'Glowing from yesterday’s session.', glow: 0.92 },
  content: { line: 'Warm and waiting on you.', glow: 0.78 },
  sleepy: { line: 'Getting sleepy — it misses training.', glow: 0.5 },
  cold: { line: 'Gone cold. One workout brings it back.', glow: 0.28 },
};

/**
 * Which piece of art a mood is drawn with.
 *
 * Five moods share three images on purpose. A dimmed creature needs closed
 * eyes — tinting a wide-awake grinning face cooler does not read as "it
 * misses you", it reads as a rendering bug. Three expressions is the fewest
 * that makes the mood ladder honest; `glow` then separates the pairs that
 * share one (happy from content, sleepy from cold) by brightness alone,
 * which IS a thing a tint can do convincingly.
 */
export type AvatarCharacterId = 'brawler' | 'runner' | 'flow';

export interface AvatarCharacter {
  readonly id: AvatarCharacterId;
  readonly name: string;
  readonly tagline: string;
  /** What this line calls each stage, indexed by stage index 0..5. */
  readonly stageNames: readonly string[];
}

// Three lines, one ladder. The stage thresholds and the vitality maths are
// shared — a character is a skin and a set of names, never a different rate
// of progress. Switching therefore costs the user nothing, which is the only
// way a picker is safe to offer after someone has grown something.
//
// `flow` is the default and the original line: the procedural `RyzrPet` is a
// fox-like ember cub, so it stands in for Flow convincingly and only ever
// looks slightly wrong for the other two.
export const CHARACTERS: readonly AvatarCharacter[] = [
  {
    id: 'brawler',
    name: 'Brawler',
    tagline: 'Heavy, plated, built to move weight.',
    stageNames: ['Molten Egg', 'Calfling', 'Bullock', 'Bruiser', 'Juggernaut', 'Colossus'],
  },
  {
    id: 'runner',
    name: 'Runner',
    tagline: 'Lean and tireless, built for distance.',
    stageNames: ['Swift Egg', 'Pupling', 'Whelp', 'Courser', 'Strider', 'Tempest'],
  },
  {
    id: 'flow',
    name: 'Flow',
    tagline: 'Quick and supple, built to bend.',
    stageNames: ['Ember Egg', 'Hatchling', 'Ember Cub', 'Scrapper', 'Beast', 'Titan'],
  },
];

export const DEFAULT_CHARACTER: AvatarCharacterId = 'flow';

export function characterById(id: AvatarCharacterId | undefined): AvatarCharacter {
  return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[CHARACTERS.length - 1];
}

export type AvatarExpression = 'fired' | 'calm' | 'rest';

/**
 * Expressions that have a looping clip as well as a still.
 *
 * `rest` is deliberately not animated: the creature is asleep and dimmed, and
 * a still reads as "sleeping" more honestly than a loop does. It also keeps a
 * third of the clips out of the generation set for no loss.
 */
export const ANIMATED_EXPRESSIONS: readonly AvatarExpression[] = ['calm', 'fired'];

export function isAnimated(expression: AvatarExpression): boolean {
  return ANIMATED_EXPRESSIONS.includes(expression);
}

export function expressionForMood(mood: AvatarMood): AvatarExpression {
  switch (mood) {
    case 'fired_up':
      return 'fired';
    case 'sleepy':
    case 'cold':
      return 'rest';
    // 'new', 'happy' and 'content' are all awake and unremarkable.
    default:
      return 'calm';
  }
}

export interface AvatarInput {
  /** Distinct local day keys the app was opened. Duplicates and order are
   *  tolerated; they are de-duplicated here. */
  openDays: readonly string[];
  /** Distinct local day keys with at least one completed workout. */
  workoutDays: readonly string[];
  /** Today, as a day key. Injected so tests don't depend on the clock. */
  today?: string;
  /** Which line the user picked. Defaults to `flow`. */
  character?: AvatarCharacterId;
}

export interface AvatarState {
  vitality: number;
  stage: AvatarStage;
  character: AvatarCharacter;
  /** This character's name for the current stage, e.g. "Bruiser". */
  stageName: string;
  /** This character's name for the next stage; null at the final stage. */
  nextStageName: string | null;
  mood: AvatarMood;
  moodLine: string;
  /** 0..1 brightness/liveliness for the renderer. */
  glow: number;
  /** Whole days since the last workout; null if the user has never logged one. */
  daysSinceWorkout: number | null;
  openDayCount: number;
  workoutDayCount: number;
  /** Vitality at which the next stage unlocks; null at the final stage. */
  nextStageAt: number | null;
  /** 0..1 progress through the current stage; 1 at the final stage. */
  progressToNext: number;
  /** True once the creature has reached the last stage. */
  maxed: boolean;
}

export function wholeDaysBetween(fromKey: string, toKey: string): number {
  // Parsed as noon UTC so daylight-saving shifts can never round a difference
  // to the wrong whole day.
  const parse = (k: string) => {
    const [y, m, d] = k.split('-').map(Number);
    return Date.UTC(y, m - 1, d, 12);
  };
  return Math.round((parse(toKey) - parse(fromKey)) / 86400000);
}

export function stageFor(vitality: number): AvatarStage {
  let out = STAGES[0];
  for (const s of STAGES) if (vitality >= s.at) out = s;
  return out;
}

/** How dark the overlay over the creature gets at glow 0. Kept low on
 *  purpose: the art is already dark, and at 0.55 a cold creature all but
 *  vanished into its tile. Also used by both home screen widgets (the iOS
 *  one repeats it as `dimStrength` in AvatarWidget.swift). */
export const DIM_STRENGTH = 0.25;

/** Overlay opacity for a 0..1 glow. */
export function dimForGlow(glow: number): number {
  return Math.round((1 - Math.max(0, Math.min(1, glow))) * DIM_STRENGTH * 1000) / 1000;
}

/** The line and brightness a mood is shown with. */
export function moodCopy(mood: AvatarMood): { line: string; glow: number } {
  return MOOD_COPY[mood];
}

/** Fewest whole days since the last workout at which each workout-driven
 *  mood starts. Mirrors `moodFor` below; the widget snapshot ships this
 *  ladder so the iOS widget can dim on its own without re-implementing it. */
export const MOOD_LADDER: readonly { readonly fromDays: number; readonly mood: AvatarMood }[] = [
  { fromDays: 0, mood: 'fired_up' },
  { fromDays: 1, mood: 'happy' },
  { fromDays: 2, mood: 'content' },
  { fromDays: 4, mood: 'sleepy' },
  { fromDays: 7, mood: 'cold' },
];

export function moodFor(daysSinceWorkout: number | null): AvatarMood {
  if (daysSinceWorkout === null) return 'new';
  if (daysSinceWorkout <= 0) return 'fired_up';
  if (daysSinceWorkout === 1) return 'happy';
  if (daysSinceWorkout <= 3) return 'content';
  if (daysSinceWorkout <= 6) return 'sleepy';
  return 'cold';
}

export function computeAvatar(input: AvatarInput): AvatarState {
  const today = input.today ?? dayKey();

  // A workout day counts as an open day whether or not the app recorded the
  // visit — you cannot log a session without opening the app, and on a fresh
  // install the backfilled history would otherwise be worth less than it was.
  const open = new Set(input.openDays);
  const workouts = new Set(input.workoutDays);
  for (const d of workouts) open.add(d);

  const openDayCount = open.size;
  const workoutDayCount = workouts.size;
  const vitality =
    openDayCount * VITALITY_PER_OPEN_DAY + workoutDayCount * VITALITY_PER_WORKOUT_DAY;

  const stage = stageFor(vitality);

  const lastWorkout = [...workouts].sort().pop() ?? null;
  // Clamped at 0: a day key ahead of "today" (a clock change, or history
  // synced from a device in another timezone) must not read as negative days.
  const daysSinceWorkout =
    lastWorkout === null ? null : Math.max(0, wholeDaysBetween(lastWorkout, today));

  const mood = moodFor(daysSinceWorkout);
  const next = STAGES[stage.index + 1] ?? null;
  const span = next ? next.at - stage.at : 0;
  const character = characterById(input.character);

  return {
    vitality,
    stage,
    character,
    stageName: character.stageNames[stage.index] ?? stage.name,
    nextStageName: next ? character.stageNames[next.index] ?? next.name : null,
    mood,
    moodLine: MOOD_COPY[mood].line,
    glow: MOOD_COPY[mood].glow,
    daysSinceWorkout,
    openDayCount,
    workoutDayCount,
    nextStageAt: next ? next.at : null,
    progressToNext: next && span > 0 ? Math.min(1, (vitality - stage.at) / span) : 1,
    maxed: next === null,
  };
}

/** Vitality a workout logged today would add, given what is already banked.
 *  Used by the post-workout screen to show the gain the user just earned. */
export function vitalityGainForWorkoutToday(input: AvatarInput): number {
  const today = input.today ?? dayKey();
  if (input.workoutDays.includes(today)) return 0; // already counted today
  const alreadyOpen = input.openDays.includes(today);
  return VITALITY_PER_WORKOUT_DAY + (alreadyOpen ? 0 : VITALITY_PER_OPEN_DAY);
}
