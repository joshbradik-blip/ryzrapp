// What the companion says in a reminder, and on which days. Pure TS (no RN,
// no I/O) like avatar.ts, so the schedule is pinned by `npm run test:avatar`;
// `notifications.ts` does the actual scheduling.
//
// Rules:
//  - Only after a missed day: nothing on a day after a workout (gap 1), the
//    first reminder is two days after the last workout.
//  - At most one a day, at a fixed early-evening time.
//  - The wording follows the creature: tired, then cold with a countdown to
//    the two-week slip, then the slip itself. Then it stops; the next app
//    open re-plans from the new state, so nobody is nagged forever.

import { SLIP_AFTER_DAYS, wholeDaysBetween } from './avatar';

export interface BuddyReminder {
  /** Local day key the reminder fires on. */
  day: string;
  title: string;
  body: string;
}

export interface BuddyReminderInput {
  /** The companion's name, e.g. "Flow". */
  name: string;
  /** Day key of the last workout, or null if the user has never trained. */
  lastWorkoutDay: string | null;
  today: string;
  /** What it would shrink back to; null when there is nothing to lose. */
  slipToName: string | null;
}

/** Local hour the reminders fire at. */
export const BUDDY_REMINDER_HOUR = 18;

function addDays(k: string, n: number): string {
  const [y, m, d] = k.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n, 12));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
}

function messageFor(gap: number, name: string, slipTo: string | null): Omit<BuddyReminder, 'day'> | null {
  if (gap < 2) return null;
  if (gap === 2) {
    return { title: `${name} is getting tired`, body: `Two days without a workout. A short session perks ${name} right up.` };
  }
  if (gap < 7) {
    return { title: `${name} misses you`, body: `${name} is tired and waiting. Even a 10-minute workout wakes them up.` };
  }
  if (slipTo === null) {
    return gap === 7 || gap === 10 || gap === 13
      ? { title: `${name} has gone cold`, body: `It has been ${gap} days. One workout brings ${name} back to life.` }
      : null;
  }
  const left = SLIP_AFTER_DAYS - gap;
  if (left > 1) {
    return { title: `${name} has gone cold`, body: `In ${left} days ${name} shrinks back to ${slipTo}. One workout saves them.` };
  }
  if (left === 1) {
    return { title: `Last chance for ${name}`, body: `Tomorrow ${name} shrinks back to ${slipTo}. A workout today saves them.` };
  }
  if (left === 0) {
    return { title: `${name} shrank back to ${slipTo}`, body: `Two weeks without training. Start a workout and ${name} grows again.` };
  }
  return null;
}

/** The reminders still to come, from today on, oldest first. */
export function planBuddyReminders(input: BuddyReminderInput): BuddyReminder[] {
  // Someone who has never trained gets two gentle nudges about the egg and
  // nothing more: there is no history yet to warn them about.
  if (input.lastWorkoutDay === null) {
    return [1, 3].map((n) => ({
      day: addDays(input.today, n),
      title: `${input.name} is waiting to hatch`,
      body: `Your first workout cracks ${input.name}'s egg open. It only takes a few minutes.`,
    }));
  }
  const out: BuddyReminder[] = [];
  const gapToday = Math.max(0, wholeDaysBetween(input.lastWorkoutDay, input.today));
  for (let gap = Math.max(2, gapToday); gap <= SLIP_AFTER_DAYS; gap++) {
    const msg = messageFor(gap, input.name, input.slipToName);
    if (msg) out.push({ day: addDays(input.lastWorkoutDay, gap), ...msg });
  }
  return out;
}
