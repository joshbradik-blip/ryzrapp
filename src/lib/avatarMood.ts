// The companion's mood for today, and the milestones it has earned.
//
// Spec: "RYZR avatar moods spec" (December 2026). The six moods are the ones
// `avatar.ts` already draws (new, fired up, happy, content, sleepy, cold);
// this decides which one applies from streaks, hard sessions and, for users
// with a wearable, last night's sleep and recovery. "Recovering" is not a
// seventh mood: it is Sleepy with its own line, reason chip and a lighter dim.
//
// The rule that holds it together: the avatar never shames. Lines talk about
// the next step, never the gap, and never count missed days. Sleep numbers
// only ever appear in the reason chip.
//
// Rules are checked top to bottom and the first match wins (`computeMood`).
// Every threshold lives in `MoodRules`, which `app_config.avatar_mood_rules`
// can override without a release.
//
// Pure TypeScript like `avatar.ts`: no React, no React Native, no I/O.
// Pinned by `npm run test:avatar`.

import { dayKey, moodCopy, wholeDaysBetween } from './avatar';
import type { AvatarMood } from './avatar';

// ── Tunables ───────────────────────────────────────────────────────────────

export interface MoodRules {
  /** Streak length (days) ending yesterday that makes it Fired up. */
  streakFiredUpDays: number;
  /** Rest-adjusted days since the last workout at which it turns Sleepy… */
  sleepyFromDays: number;
  /** …and Cold. */
  coldFromDays: number;
  /** Brightness while Sleepy-recovering (Sleepy after missed days is dimmer). */
  recoveringGlow: number;
  /** felt_rating at or above this (1..5, 5 hardest) is a hard session. */
  hardFeltRating: number;
  /** A session this many times the user's median length is a hard session. */
  hardDurationMultiple: number;
  /** Window for that median, and the fewest sessions it needs to mean anything. */
  hardMedianWindowDays: number;
  hardMedianMinSessions: number;
  /** Weekly target for Quick Start users, who chose no schedule. */
  quickStartDaysPerWeek: number;
  /** Sleep at or above this is a good night; under `poorSleepMinutes` a poor one. */
  goodSleepMinutes: number;
  poorSleepMinutes: number;
  /** Sleep under this is a nap or a bad sync: treated as missing. */
  unreliableSleepMinutes: number;
  /** HRV within this % of the 14-day average is good… */
  hrvGoodWithinPct: number;
  /** …and this % or more below it flags low recovery. */
  hrvPoorBelowPct: number;
  /** Resting HR this many bpm above the 14-day average flags low recovery. */
  restingHrPoorAboveBpm: number;
  /** Baseline window for HRV and resting HR, and the fewest days it needs. */
  baselineDays: number;
  baselineMinDays: number;
  /** Lifetime completed workouts at which each milestone unlocks. */
  milestones: number[];
  /** Off until the gear art is uploaded: hides every milestone after the
   *  hatch (overlays, aura, unlock banners, the sheet's list). Flip it on in
   *  `app_config` once the art is live; no build needed. */
  showGear: boolean;
  /** Longest companion name. */
  nameMaxLength: number;
  /** After a declined health prompt, days before it is offered again. */
  healthPromptCooldownDays: number;
}

export const DEFAULT_MOOD_RULES: MoodRules = {
  streakFiredUpDays: 3,
  sleepyFromDays: 3,
  coldFromDays: 7,
  recoveringGlow: 0.7,
  hardFeltRating: 4,
  hardDurationMultiple: 1.5,
  hardMedianWindowDays: 30,
  hardMedianMinSessions: 3,
  quickStartDaysPerWeek: 3,
  goodSleepMinutes: 420,
  poorSleepMinutes: 360,
  unreliableSleepMinutes: 60,
  hrvGoodWithinPct: 10,
  hrvPoorBelowPct: 15,
  restingHrPoorAboveBpm: 5,
  baselineDays: 14,
  baselineMinDays: 7,
  milestones: [1, 10, 25, 50, 100],
  showGear: false,
  nameMaxLength: 20,
  healthPromptCooldownDays: 30,
};

/** Merges a remote `avatar_mood_rules` JSON over the defaults. Anything
 *  missing, mistyped or out of range keeps its default, so a bad edit in the
 *  dashboard can never break the avatar. */
export function parseMoodRules(raw: unknown): MoodRules {
  const out: MoodRules = { ...DEFAULT_MOOD_RULES, milestones: [...DEFAULT_MOOD_RULES.milestones] };
  if (!raw || typeof raw !== 'object') return out;
  const src = raw as Record<string, unknown>;
  for (const key of Object.keys(DEFAULT_MOOD_RULES) as (keyof MoodRules)[]) {
    const v = src[key];
    if (key === 'milestones') {
      if (Array.isArray(v) && v.length === DEFAULT_MOOD_RULES.milestones.length
        && v.every((n, i) => Number.isInteger(n) && n > 0 && (i === 0 || n > v[i - 1]))) {
        out.milestones = v as number[];
      }
    } else if (key === 'showGear') {
      if (typeof v === 'boolean') out.showGear = v;
    } else if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
      (out as unknown as Record<string, number>)[key] = v;
    }
  }
  return out;
}

// ── Inputs ─────────────────────────────────────────────────────────────────

export interface MoodSession {
  /** ISO timestamp. Sessions without one are ignored: they never finished. */
  completedAt: string | null;
  /** 1..5, 5 hardest; null when the user skipped the question. */
  feltRating: number | null;
  durationSeconds: number | null;
}

export interface MoodHealthDay {
  /** Local wake-up day: a night's sleep is stored on the morning it ended. */
  date: string;
  sleepMinutes: number | null;
  hrvMs: number | null;
  restingHr: number | null;
}

export interface MoodInput {
  sessions: readonly MoodSession[];
  /** Days per week the user plans to train; null for Quick Start. */
  weeklyTarget: number | null;
  /** True while Apple Health / Health Connect is connected. */
  wearableConnected: boolean;
  health: readonly MoodHealthDay[];
  rules?: MoodRules;
  today?: string;
}

// ── Output ─────────────────────────────────────────────────────────────────

export type MoodVariant =
  | 'egg'
  | 'poor_night'
  | 'poor_night_trained'
  | 'woke_up'
  | 'trained_today'
  | 'hard_yesterday'
  | 'cold'
  | 'missed'
  | 'streak'
  | 'yesterday'
  | 'two_days';

export type NightQuality = 'good' | 'mixed' | 'poor';

export interface MoodResult {
  mood: AvatarMood;
  /** Which rule matched; drives the line and the chip. */
  variant: MoodVariant;
  /** Sleepy because of recovery, not because of missed days. */
  recovering: boolean;
  glow: number;
  /** The avatar's line: one sentence, never counts missed days. */
  line: string;
  /** The small chip saying why, e.g. "4-day streak" or "Slept 5h 40m". */
  reason: string;
  /** What the workout card should offer first, if anything. */
  nudge: 'lighter' | 'short' | null;
  /** Consecutive days with a workout, rest days skipped, ending today or yesterday. */
  streak: number;
  /** Days since the last workout, planned rest days not counted; null if never. */
  daysSince: number | null;
  /** First workout back after missed days: play the wake-up moment once. */
  wokeUp: boolean;
  /** Last night, or null when there is no usable wearable data for it. */
  night: NightQuality | null;
  sleepMinutes: number | null;
}

// ── Days and rest ──────────────────────────────────────────────────────────

function parseDay(k: string): number {
  const [y, m, d] = k.split('-').map(Number);
  return Date.UTC(y, m - 1, d, 12);
}

export function addDays(k: string, n: number): string {
  const t = new Date(parseDay(k) + n * 86400000);
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
}

/** 0 = Monday … 6 = Sunday, matching the app's Monday-anchored weeks. */
function weekdayIndex(k: string): number {
  return (new Date(parseDay(k)).getUTCDay() + 6) % 7;
}

/**
 * A day off counts as a planned rest day while the user is still on track
 * for their weekly target: the workouts already done that week, plus the
 * days left in it, can still reach the target. RYZR plans (Quick Start
 * included) are a sequence of workouts with no dated days, so this is the
 * only honest definition of "planned".
 */
export function isPlannedRestDay(day: string, workoutDays: ReadonlySet<string>, target: number): boolean {
  if (workoutDays.has(day)) return false;
  const offset = weekdayIndex(day);
  const monday = addDays(day, -offset);
  let done = 0;
  for (let i = 0; i <= offset; i++) if (workoutDays.has(addDays(monday, i))) done++;
  const left = 6 - offset;
  return done + left >= target;
}

/** Days since `last`, with planned rest days in between not counted. */
export function restAdjustedDaysSince(
  last: string,
  today: string,
  workoutDays: ReadonlySet<string>,
  target: number,
): number {
  if (last >= today) return 0;
  let days = 1;
  for (let d = addDays(last, 1); d < today; d = addDays(d, 1)) {
    if (!isPlannedRestDay(d, workoutDays, target)) days++;
  }
  return days;
}

/** Consecutive workout days ending today (or yesterday), rest days skipped. */
export function streakLength(workoutDays: ReadonlySet<string>, today: string, target: number): number {
  if (workoutDays.size === 0) return 0;
  const first = [...workoutDays].sort()[0];
  let streak = 0;
  for (let d = workoutDays.has(today) ? today : addDays(today, -1); d >= first; d = addDays(d, -1)) {
    if (workoutDays.has(d)) streak++;
    else if (!isPlannedRestDay(d, workoutDays, target)) break;
  }
  return streak;
}

// ── Sessions ───────────────────────────────────────────────────────────────

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** A completed session that was hard: rated at the hard end, or far longer
 *  than the user's usual session over the last month. */
export function isHardSession(
  session: MoodSession,
  recent: readonly MoodSession[],
  rules: MoodRules,
): boolean {
  if (session.feltRating !== null && session.feltRating >= rules.hardFeltRating) return true;
  if (!session.durationSeconds) return false;
  const durations = recent.map((s) => s.durationSeconds).filter((d): d is number => !!d && d > 0);
  if (durations.length < rules.hardMedianMinSessions) return false;
  return session.durationSeconds >= rules.hardDurationMultiple * median(durations);
}

// ── Wearable ───────────────────────────────────────────────────────────────

function average(values: number[]): number {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/**
 * How last night went, from today's row (the sync stores a night on the day
 * the user woke up). Null when there is nothing usable: no row, no sleep, or
 * a sleep too short to be real. HRV and resting HR join in once the user has
 * a baseline, and are always compared to the user's own baseline only —
 * Apple reports HRV as SDNN and Health Connect as RMSSD.
 */
export function nightQuality(
  health: readonly MoodHealthDay[],
  today: string,
  rules: MoodRules,
): { night: NightQuality; sleepMinutes: number; lowSleep: boolean } | null {
  const row = health.find((h) => h.date === today);
  const sleep = row?.sleepMinutes ?? null;
  if (!row || sleep === null || sleep < rules.unreliableSleepMinutes) return null;

  const from = addDays(today, -rules.baselineDays);
  const window = health.filter((h) => h.date >= from && h.date < today);
  const hrvs = window.map((h) => h.hrvMs).filter((v): v is number => v !== null && v > 0);
  const rhrs = window.map((h) => h.restingHr).filter((v): v is number => v !== null && v > 0);

  const sleepGood = sleep >= rules.goodSleepMinutes;
  const lowSleep = sleep < rules.poorSleepMinutes;

  let hrvGood = true;
  let hrvPoor = false;
  if (row.hrvMs !== null && hrvs.length >= rules.baselineMinDays) {
    const avg = average(hrvs);
    hrvGood = row.hrvMs >= avg * (1 - rules.hrvGoodWithinPct / 100);
    hrvPoor = row.hrvMs <= avg * (1 - rules.hrvPoorBelowPct / 100);
  }

  let rhrGood = true;
  let rhrPoor = false;
  if (row.restingHr !== null && rhrs.length >= rules.baselineMinDays) {
    const avg = average(rhrs);
    rhrGood = row.restingHr <= avg;
    rhrPoor = row.restingHr >= avg + rules.restingHrPoorAboveBpm;
  }

  const night: NightQuality = lowSleep || hrvPoor || rhrPoor
    ? 'poor'
    : sleepGood && hrvGood && rhrGood
      ? 'good'
      : 'mixed';
  return { night, sleepMinutes: sleep, lowSleep };
}

export function formatSleep(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m ? `${h}h ${String(m).padStart(2, '0')}m` : `${h}h`;
}

// ── Lines ──────────────────────────────────────────────────────────────────

// 4 to 6 per variant so it doesn't feel canned. Under 60 characters, about
// the next step, never the gap. `{n}` is the streak.
export const MOOD_LINES: Record<MoodVariant, readonly string[]> = {
  egg: [
    "Something's stirring… one workout and I'm out.",
    'Tap tap. One workout and I hatch.',
    "It's warm in here. Ready when you are.",
    "I can feel it. One session and I'm out.",
  ],
  trained_today: [
    'That session? Huge.',
    'Look at us go!',
    "Now that's how it's done.",
    "I'm buzzing. Great work today.",
    'We showed up today. Love it.',
  ],
  woke_up: [
    "You're back! Let's ease in.",
    'Hey, you woke me up. That felt good.',
    "Back in it. I'm fired up.",
    "There you are! Let's keep it rolling.",
  ],
  streak: [
    'Look at us go. {n} days straight!',
    '{n} in a row. Keep it rolling?',
    "On a roll. What's today?",
    "{n}-day streak. I'm fired up.",
  ],
  yesterday: [
    "Still buzzing from yesterday. What's next?",
    'Yesterday was great. Again?',
    "Feeling strong. What's next?",
    "Good energy today. Let's use it.",
  ],
  two_days: [
    'Feeling good. What are we hitting today?',
    'Ready when you are.',
    "Steady and ready. What's the plan?",
    "Let's pick something fun today.",
  ],
  missed: [
    'Stretch with me? A quick 15 would wake us up.',
    'Ready for a quick one?',
    'A short session would feel great.',
    "Let's ease in with something short.",
  ],
  cold: [
    'Zzz…',
    'Zzz… a gentle start would wake me.',
    'Zzz… ready when you are.',
    'Zzz… one easy session and I’m up.',
  ],
  poor_night: [
    'Rough night. Want an easier session today?',
    'Low battery. Mobility might feel great.',
    "Let's go gentle today. Recovery counts.",
    'Easy day? Your body will thank you.',
  ],
  poor_night_trained: [
    "Great work today. I'm wiped after a short night.",
    'Huge effort today. Early night?',
    "Done and dusted. Let's rest up tonight.",
    'Nice work. Recovery is on the menu now.',
  ],
  hard_yesterday: [
    'Big day yesterday. Mobility might feel great.',
    'Still feeling yesterday? Go lighter today.',
    'Yesterday was a big one. Easy does it.',
    'Recovery day? A light session is perfect.',
  ],
};

/** A line that stays the same all day, then moves on. */
export function pickLine(variant: MoodVariant, today: string, streak = 0): string {
  const lines = MOOD_LINES[variant];
  let h = 0;
  const seed = `${today}:${variant}`;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return lines[h % lines.length].replace('{n}', String(streak));
}

// ── The function ───────────────────────────────────────────────────────────

export function computeMood(input: MoodInput): MoodResult {
  const rules = input.rules ?? DEFAULT_MOOD_RULES;
  const today = input.today ?? dayKey();
  const target = Math.min(7, Math.max(1, Math.round(input.weeklyTarget ?? rules.quickStartDaysPerWeek)));

  const done = input.sessions
    .filter((s) => !!s.completedAt)
    .map((s) => ({ ...s, day: dayKey(new Date(s.completedAt!)) }));
  const workoutDays = new Set(done.map((s) => s.day));
  const pastDays = [...workoutDays].filter((d) => d < today).sort();
  const trainedToday = workoutDays.has(today);
  const last = [...workoutDays].sort().pop() ?? null;
  const daysSince = last === null ? null : restAdjustedDaysSince(last, today, workoutDays, target);
  const streak = streakLength(workoutDays, today, target);

  const nightInfo = input.wearableConnected ? nightQuality(input.health, today, rules) : null;
  const night = nightInfo?.night ?? null;

  const make = (mood: AvatarMood, variant: MoodVariant, reason: string, extra: Partial<MoodResult> = {}): MoodResult => {
    const recovering = variant === 'poor_night' || variant === 'poor_night_trained' || variant === 'hard_yesterday';
    return {
      mood,
      variant,
      recovering,
      glow: recovering ? rules.recoveringGlow : moodCopy(mood).glow,
      line: pickLine(variant, today, streak),
      reason,
      nudge: recovering ? 'lighter' : variant === 'missed' || variant === 'cold' ? 'short' : null,
      streak,
      daysSince,
      wokeUp: false,
      night,
      sleepMinutes: nightInfo?.sleepMinutes ?? null,
      ...extra,
    };
  };
  const nightReason = nightInfo
    ? nightInfo.lowSleep ? `Slept ${formatSleep(nightInfo.sleepMinutes)}` : 'Low recovery'
    : '';

  // The egg never turns Sleepy or Cold, and nothing else applies to it.
  if (last === null) return make('new', 'egg', 'First workout hatches me');

  // 1. Wearable shows a poor night or low recovery. Beats a streak and a
  //    workout today: the line credits the workout and says why it's tired.
  if (night === 'poor') {
    return trainedToday
      ? make('sleepy', 'poor_night_trained', nightReason)
      : make('sleepy', 'poor_night', nightReason);
  }

  // 2. Completed a workout today. If it ended a run of missed days, the
  //    avatar wakes up first.
  if (trainedToday) {
    const prev = pastDays[pastDays.length - 1] ?? null;
    const wokeUp = prev !== null
      && restAdjustedDaysSince(prev, today, workoutDays, target) >= rules.sleepyFromDays;
    return wokeUp
      ? make('fired_up', 'woke_up', 'Back in action', { wokeUp: true })
      : make('fired_up', 'trained_today', streak > 1 ? `${streak}-day streak` : 'Trained today');
  }

  // 3. Hard session yesterday.
  const yesterday = addDays(today, -1);
  const windowStart = addDays(today, -rules.hardMedianWindowDays);
  const recent = done.filter((s) => s.day >= windowStart && s.day < today);
  if (done.some((s) => s.day === yesterday && isHardSession(s, recent, rules))) {
    return make('sleepy', 'hard_yesterday', 'Big session yesterday');
  }

  const gap = daysSince ?? 0;
  // 4. Long break.
  if (gap >= rules.coldFromDays) return make('cold', 'cold', 'Gentle start');
  // 5. A few missed days.
  if (gap >= rules.sleepyFromDays) return make('sleepy', 'missed', 'Quick session?');

  // 6. A streak ending yesterday. With a wearable, it also needs a good night.
  if (streak >= rules.streakFiredUpDays) {
    if (night === null || night === 'good') return make('fired_up', 'streak', `${streak}-day streak`);
    return make('happy', 'yesterday', `${streak}-day streak`);
  }

  // 7. Last workout yesterday (rest days skipped).
  if (gap <= 1) return make('happy', 'yesterday', streak > 1 ? `${streak}-day streak` : 'Trained yesterday');
  // 8. Two days ago.
  return make('content', 'two_days', 'Rested and ready');
}

// ── Milestones ─────────────────────────────────────────────────────────────

export type MilestoneId = 'hatch' | 'gear' | 'outfit' | 'sport' | 'signature';

export interface Milestone {
  id: MilestoneId;
  /** Lifetime completed workouts that unlock it. */
  at: number;
  title: string;
  detail: string;
}

const MILESTONE_COPY: readonly Omit<Milestone, 'at'>[] = [
  { id: 'hatch', title: 'Hatched', detail: 'Your egg hatches into your companion.' },
  { id: 'gear', title: 'First gear', detail: 'A headband and wristbands to train in.' },
  { id: 'outfit', title: 'New colours', detail: 'A fresh outfit and colourway.' },
  { id: 'sport', title: 'Sport look', detail: 'A look that matches your training.' },
  { id: 'signature', title: 'Signature look', detail: 'The signature look and a visible aura.' },
];

export function milestones(rules: MoodRules = DEFAULT_MOOD_RULES): Milestone[] {
  const all = MILESTONE_COPY.map((m, i) => ({ ...m, at: rules.milestones[i] }));
  return rules.showGear ? all : all.slice(0, 1);
}

export interface MilestoneProgress {
  /** Every milestone earned so far, oldest first. Never taken away. */
  earned: Milestone[];
  next: Milestone | null;
  /** Workouts still needed for `next`; null once everything is earned. */
  toNext: number | null;
}

/** Lifetime count, not the streak: a break never costs progress. Two
 *  workouts in one day count twice here (but once for streaks). */
export function milestoneProgress(lifetimeWorkouts: number, rules: MoodRules = DEFAULT_MOOD_RULES): MilestoneProgress {
  const all = milestones(rules);
  const earned = all.filter((m) => lifetimeWorkouts >= m.at);
  const next = all.find((m) => lifetimeWorkouts < m.at) ?? null;
  return { earned, next, toNext: next ? next.at - lifetimeWorkouts : null };
}

/** Whole days between two day keys; re-exported for the store. */
export { wholeDaysBetween };
