import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MOOD_RULES,
  MOOD_LINES,
  addDays,
  computeMood,
  isPlannedRestDay,
  milestoneProgress,
  nightQuality,
  parseMoodRules,
  streakLength,
} from './avatarMood';
import type { MoodHealthDay, MoodInput, MoodSession } from './avatarMood';

// 2026-06-15 is a Monday.
const TODAY = '2026-06-15';
const ago = (n: number) => addDays(TODAY, -n);

/** A completed session on a local day (no Z: parsed as local time). */
function s(day: string, feltRating: number | null = 3, durationSeconds: number | null = 1800): MoodSession {
  return { completedAt: `${day}T18:00:00`, feltRating, durationSeconds };
}

function mood(sessions: MoodSession[], extra: Partial<MoodInput> = {}) {
  return computeMood({ sessions, weeklyTarget: 7, wearableConnected: false, health: [], today: TODAY, ...extra });
}

/** Today's row plus a steady 14-day baseline before it. */
function nights(today: Partial<MoodHealthDay>, baseline = 14): MoodHealthDay[] {
  const rows: MoodHealthDay[] = [];
  for (let i = baseline; i >= 1; i--) rows.push({ date: ago(i), sleepMinutes: 450, hrvMs: 60, restingHr: 55 });
  rows.push({ date: TODAY, sleepMinutes: 450, hrvMs: 60, restingHr: 55, ...today });
  return rows;
}

// --- precedence -----------------------------------------------------------

test('no completed workouts is the egg, even after a poor night', () => {
  const m = mood([], { wearableConnected: true, health: nights({ sleepMinutes: 200 }) });
  assert.equal(m.mood, 'new');
  assert.equal(m.variant, 'egg');
  assert.equal(m.daysSince, null);
});

test('a workout that never finished does not count', () => {
  const m = mood([{ completedAt: null, feltRating: null, durationSeconds: null }]);
  assert.equal(m.mood, 'new');
});

test('rule 1: a poor night beats a workout today, and the line credits it', () => {
  const m = mood([s(TODAY)], { wearableConnected: true, health: nights({ sleepMinutes: 330 }) });
  assert.equal(m.mood, 'sleepy');
  assert.equal(m.variant, 'poor_night_trained');
  assert.equal(m.recovering, true);
  assert.equal(m.reason, 'Slept 5h 30m');
  assert.doesNotMatch(m.line, /\d/, 'sleep numbers only appear in the chip');
});

test('rule 1: a poor night with no workout suggests a lighter day, dimmed less', () => {
  const m = mood([s(ago(1))], { wearableConnected: true, health: nights({ sleepMinutes: 300 }) });
  assert.equal(m.variant, 'poor_night');
  assert.equal(m.nudge, 'lighter');
  assert.equal(m.glow, DEFAULT_MOOD_RULES.recoveringGlow);
});

test('rule 2: a workout today is Fired up', () => {
  const m = mood([s(ago(1)), s(TODAY)]);
  assert.equal(m.mood, 'fired_up');
  assert.equal(m.glow, 1);
  assert.equal(m.streak, 2);
});

test('rule 2: the first workout back after missed days wakes it up once', () => {
  const m = mood([s(ago(5)), s(TODAY)]);
  assert.equal(m.variant, 'woke_up');
  assert.equal(m.wokeUp, true);
  assert.equal(m.mood, 'fired_up');
  assert.equal(mood([s(ago(1)), s(TODAY)]).wokeUp, false);
});

test('rule 3: a hard-rated session yesterday is Sleepy, recovering', () => {
  const m = mood([s(ago(1), 5)]);
  assert.equal(m.mood, 'sleepy');
  assert.equal(m.variant, 'hard_yesterday');
  assert.equal(m.nudge, 'lighter');
  assert.equal(mood([s(ago(1), 3)]).mood, 'happy', 'a normal session is not hard');
});

test('rule 3: a session far longer than usual is hard too', () => {
  const usual = [s(ago(10)), s(ago(8)), s(ago(6))]; // 30 min median
  assert.equal(mood([...usual, s(ago(1), null, 2700)]).variant, 'hard_yesterday');
  assert.equal(mood([...usual, s(ago(1), null, 2400)]).variant, 'yesterday');
  // Too few sessions for a median: length alone decides nothing.
  assert.equal(mood([s(ago(1), null, 9000)]).variant, 'yesterday');
});

test('rules 4-8: the ladder by days since the last workout', () => {
  assert.equal(mood([s(ago(1))]).mood, 'happy');
  assert.equal(mood([s(ago(2))]).mood, 'content');
  assert.equal(mood([s(ago(3))]).mood, 'sleepy');
  assert.equal(mood([s(ago(6))]).mood, 'sleepy');
  assert.equal(mood([s(ago(7))]).mood, 'cold');
  assert.equal(mood([s(ago(40))]).mood, 'cold');
  assert.equal(mood([s(ago(3))]).nudge, 'short', 'sleepy after missed days suggests a short session');
});

test('rule 6: a 3-day streak ending yesterday is Fired up', () => {
  const m = mood([s(ago(3)), s(ago(2)), s(ago(1))]);
  assert.equal(m.mood, 'fired_up');
  assert.equal(m.variant, 'streak');
  assert.equal(m.reason, '3-day streak');
});

test('rule 6: with a wearable the streak also needs a good night', () => {
  const run = [s(ago(3)), s(ago(2)), s(ago(1))];
  assert.equal(mood(run, { wearableConnected: true, health: nights({}) }).mood, 'fired_up');
  assert.equal(mood(run, { wearableConnected: true, health: nights({ sleepMinutes: 390 }) }).mood, 'happy');
  // No row for last night: treated as no wearable.
  assert.equal(mood(run, { wearableConnected: true, health: nights({}).slice(0, -1) }).mood, 'fired_up');
});

test('a disconnected wearable drops straight back to workout-only rules', () => {
  const m = mood([s(ago(1))], { wearableConnected: false, health: nights({ sleepMinutes: 200 }) });
  assert.equal(m.mood, 'happy');
  assert.equal(m.night, null);
});

// --- rest days ------------------------------------------------------------

test('Quick Start defaults to a 3-a-week target', () => {
  // Mon/Wed/Fri last week, weekend off: still on track, so it's a streak.
  const week = [s('2026-06-08'), s('2026-06-10'), s('2026-06-12')];
  const quick = mood(week, { weeklyTarget: null });
  assert.equal(quick.daysSince, 1, 'the weekend was planned rest');
  assert.equal(quick.streak, 3);
  assert.equal(quick.mood, 'fired_up');
  // A daily target makes the same weekend two missed days.
  assert.equal(mood(week, { weeklyTarget: 7 }).mood, 'sleepy');
});

test('a day off only counts as rest while the week can still reach its target', () => {
  const days = new Set(['2026-06-08']); // trained Monday only
  assert.equal(isPlannedRestDay('2026-06-11', days, 3), true, 'Thursday: 1 done + 3 left');
  assert.equal(isPlannedRestDay('2026-06-12', days, 3), true, 'Friday: 1 done + 2 left');
  assert.equal(isPlannedRestDay('2026-06-13', days, 3), false, 'Saturday: 1 done + 1 left');
  assert.equal(isPlannedRestDay('2026-06-08', days, 3), false, 'a workout day is never rest');
});

test('two workouts in one day count once for the streak', () => {
  const day = new Set([ago(1), ago(2)]);
  assert.equal(streakLength(day, TODAY, 7), 2);
  assert.equal(mood([s(ago(1)), s(ago(1)), s(ago(2))]).streak, 2);
});

// --- wearable -------------------------------------------------------------

test('a nap-length sleep is ignored as unreliable', () => {
  assert.equal(nightQuality(nights({ sleepMinutes: 40 }), TODAY, DEFAULT_MOOD_RULES), null);
  assert.equal(nightQuality(nights({ sleepMinutes: null }), TODAY, DEFAULT_MOOD_RULES), null);
});

test('HRV and resting HR flag low recovery against the user’s own baseline', () => {
  const r = DEFAULT_MOOD_RULES;
  assert.equal(nightQuality(nights({}), TODAY, r)?.night, 'good');
  assert.equal(nightQuality(nights({ hrvMs: 50 }), TODAY, r)?.night, 'poor', '17% below');
  assert.equal(nightQuality(nights({ hrvMs: 53 }), TODAY, r)?.night, 'mixed', 'between 10% and 15% below');
  assert.equal(nightQuality(nights({ restingHr: 61 }), TODAY, r)?.night, 'poor', '+6 bpm');
  const p = nightQuality(nights({ hrvMs: 50 }), TODAY, r);
  assert.equal(p?.lowSleep, false);
  assert.equal(mood([s(ago(1))], { wearableConnected: true, health: nights({ hrvMs: 50 }) }).reason, 'Low recovery');
});

test('until there is a 7-day baseline, sleep alone decides', () => {
  assert.equal(nightQuality(nights({ hrvMs: 20 }, 5), TODAY, DEFAULT_MOOD_RULES)?.night, 'good');
  assert.equal(nightQuality(nights({ hrvMs: 20 }, 7), TODAY, DEFAULT_MOOD_RULES)?.night, 'poor');
});

// --- copy -----------------------------------------------------------------

test('lines are short and never count missed days', () => {
  for (const [variant, lines] of Object.entries(MOOD_LINES)) {
    assert.ok(lines.length >= 4 && lines.length <= 6, `${variant} rotates 4-6 lines`);
    for (const line of lines) {
      assert.ok(line.length <= 60, `"${line}" is over 60 characters`);
      assert.doesNotMatch(line, /missed|away|\bdays? off\b|lazy|slow/i, line);
    }
  }
});

test('the line stays put all day', () => {
  assert.equal(mood([s(ago(2))]).line, mood([s(ago(2))]).line);
});

// --- config and milestones ------------------------------------------------

test('remote rules override defaults, and bad values are ignored', () => {
  const r = parseMoodRules({ coldFromDays: 10, sleepyFromDays: 'x', recoveringGlow: -1, milestones: [1, 5, 4, 50, 100] });
  assert.equal(r.coldFromDays, 10);
  assert.equal(r.sleepyFromDays, DEFAULT_MOOD_RULES.sleepyFromDays);
  assert.equal(r.recoveringGlow, DEFAULT_MOOD_RULES.recoveringGlow);
  assert.deepEqual(r.milestones, DEFAULT_MOOD_RULES.milestones, 'milestones must ascend');
  assert.deepEqual(parseMoodRules(null), DEFAULT_MOOD_RULES);
  assert.equal(mood([s(ago(8))], { rules: r }).mood, 'sleepy');
});

test('milestones count lifetime workouts and are never taken away', () => {
  const on = { ...DEFAULT_MOOD_RULES, showGear: true };
  assert.equal(milestoneProgress(0, on).next?.id, 'hatch');
  assert.equal(milestoneProgress(0, on).toNext, 1);
  const ten = milestoneProgress(10, on);
  assert.deepEqual(ten.earned.map((m) => m.id), ['hatch', 'gear']);
  assert.equal(ten.next?.id, 'outfit');
  assert.equal(ten.toNext, 15);
  assert.equal(milestoneProgress(100, on).next, null);
  assert.equal(milestoneProgress(100, on).earned.length, 5);
});

test('gear stays hidden until the art is live, then shows what was earned', () => {
  // Off by default: only the hatch exists, so no overlay, aura or banner.
  assert.deepEqual(milestoneProgress(100).earned.map((m) => m.id), ['hatch']);
  assert.equal(milestoneProgress(100).next, null);
  assert.equal(milestoneProgress(0).next?.id, 'hatch');
  // Switched on remotely, everything already earned appears at once.
  const on = parseMoodRules({ showGear: true });
  assert.equal(on.showGear, true);
  assert.equal(milestoneProgress(30, on).earned.length, 3);
  assert.equal(parseMoodRules({ showGear: 'yes' }).showGear, false, 'only a real boolean flips it');
});
