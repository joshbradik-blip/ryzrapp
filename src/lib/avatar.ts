// The RYZR companion: a creature that grows with the user's consistency.
//
// The rules, which matter more than the maths:
//
//  1. TRAINING GROWS IT. Every day the app is opened and every day a workout
//     is logged adds vitality; stages unlock at fixed thresholds.
//  2. A FEW MISSED DAYS ONLY TIRE IT. Time away dims the creature, closes
//     its eyes and changes what it says. One workout restores it completely.
//  3. TWO FULL WEEKS AWAY COST A STAGE, like real fitness. On the 14th day
//     without a workout (and every 14 days after that) it slips back to the
//     start of the stage below. It never drops below the egg, a workout on
//     that day prevents the slip, and the app warns about it in advance.
//     Vitality is replayed from history day by day, so the result is still
//     fully derived — nothing is stored that could drift.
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
  // Lines never count missed days: they talk about the next step. The app
  // shows a richer, rotating line from `avatarMood.ts`; these are the
  // defaults, and the ones the home screen widget shows on its own.
  new: { line: "Something's stirring… one workout and I'm out.", glow: 0.82 },
  fired_up: { line: 'That session? Huge.', glow: 1 },
  happy: { line: "Still buzzing from yesterday. What's next?", glow: 0.92 },
  content: { line: 'Feeling good. What are we hitting today?', glow: 0.78 },
  sleepy: { line: 'Ready for a quick one?', glow: 0.5 },
  cold: { line: 'Zzz…', glow: 0.28 },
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

/** Whole days without a workout after which the creature slips back a
 *  stage. It slips again every this-many days after that. */
export const SLIP_AFTER_DAYS = 14;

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
  /** No slip can land on or before this day; earlier days still earn
   *  vitality. The app passes the day this install first had the slip rule
   *  (so no one is punished for a break taken before it existed), or the
   *  oldest loaded workout if history was truncated, whichever is later. */
  historyStart?: string;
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
  /** Days until it next slips back a stage if no workout is logged; null
   *  when there is nothing left to lose (an egg with no vitality). */
  slipsInDays: number | null;
  /** This character's name for what it would slip back to. */
  slipToName: string | null;
  /** Day key of the most recent slip, or null if it has never slipped. */
  lastSlipDay: string | null;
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

function parseDay(k: string): number {
  const [y, m, d] = k.split('-').map(Number);
  return Date.UTC(y, m - 1, d, 12);
}

function addDays(k: string, n: number): string {
  const t = new Date(parseDay(k) + n * 86400000);
  const m = String(t.getUTCMonth() + 1).padStart(2, '0');
  const d = String(t.getUTCDate()).padStart(2, '0');
  return `${t.getUTCFullYear()}-${m}-${d}`;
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
  { fromDays: 3, mood: 'sleepy' },
  { fromDays: 7, mood: 'cold' },
];

export function moodFor(daysSinceWorkout: number | null): AvatarMood {
  if (daysSinceWorkout === null) return 'new';
  if (daysSinceWorkout <= 0) return 'fired_up';
  if (daysSinceWorkout === 1) return 'happy';
  if (daysSinceWorkout === 2) return 'content';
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
  const { vitality, anchor, lastSlipDay } = replay(open, workouts, today, input.historyStart);

  // Every companion is an egg until its first workout: opening the app
  // banks vitality, but only training hatches it.
  const stage = workouts.size === 0 ? STAGES[0] : stageFor(vitality);

  const lastWorkout = [...workouts].sort().pop() ?? null;
  // Clamped at 0: a day key ahead of "today" (a clock change, or history
  // synced from a device in another timezone) must not read as negative days.
  const daysSinceWorkout =
    lastWorkout === null ? null : Math.max(0, wholeDaysBetween(lastWorkout, today));

  const mood = moodFor(daysSinceWorkout);
  const next = STAGES[stage.index + 1] ?? null;
  const span = next ? next.at - stage.at : 0;
  const character = characterById(input.character);

  // Counted from the last workout (or, for someone who has never trained,
  // the first day on record), the same anchor the replay slips from.
  let slipsInDays: number | null = null;
  let slipToName: string | null = null;
  if (anchor !== null && vitality > 0) {
    const gap = Math.max(0, wholeDaysBetween(anchor, today));
    slipsInDays = SLIP_AFTER_DAYS - (gap % SLIP_AFTER_DAYS);
    const to = STAGES[Math.max(0, stage.index - 1)];
    slipToName = character.stageNames[to.index] ?? to.name;
  }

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
    slipsInDays,
    slipToName,
    lastSlipDay,
  };
}

/** Replays vitality day by day so two weeks off can cost a stage. */
function replay(
  open: ReadonlySet<string>,
  workouts: ReadonlySet<string>,
  today: string,
  historyStart?: string,
): { vitality: number; anchor: string | null; lastSlipDay: string | null } {
  const days = [...open].sort();
  if (days.length === 0) return { vitality: 0, anchor: null, lastSlipDay: null };
  const last = days[days.length - 1] > today ? days[days.length - 1] : today;

  let vitality = 0;
  let anchor = days[0];
  let lastSlipDay: string | null = null;
  // Bounded by the span of history: at most a few years of single steps.
  for (let d = days[0]; d <= last; d = addDays(d, 1)) {
    const gap = wholeDaysBetween(anchor, d);
    const slipCounts = !historyStart || d > historyStart;
    if (slipCounts && !workouts.has(d) && gap > 0 && gap % SLIP_AFTER_DAYS === 0 && vitality > 0) {
      const s = stageFor(vitality);
      vitality = s.index > 0 ? STAGES[s.index - 1].at : 0;
      lastSlipDay = d;
    }
    if (open.has(d)) vitality += VITALITY_PER_OPEN_DAY;
    if (workouts.has(d)) {
      vitality += VITALITY_PER_WORKOUT_DAY;
      anchor = d;
    }
  }
  return { vitality, anchor, lastSlipDay };
}

/** Vitality a workout logged today would add, given what is already banked.
 *  Used by the post-workout screen to show the gain the user just earned. */
export function vitalityGainForWorkoutToday(input: AvatarInput): number {
  const today = input.today ?? dayKey();
  if (input.workoutDays.includes(today)) return 0; // already counted today
  const alreadyOpen = input.openDays.includes(today);
  return VITALITY_PER_WORKOUT_DAY + (alreadyOpen ? 0 : VITALITY_PER_OPEN_DAY);
}
