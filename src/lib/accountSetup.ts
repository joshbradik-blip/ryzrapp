// What "setup" is when it is saved to an account, and which copy wins. Pure TS
// (no React Native), pinned by `npm run test:account`. The moving parts are in
// src/store/setupSync.ts; full notes in docs/account-setup.md.

import type { Exercise, Goal, Injury, SchedulePrefs, UserProfile, Workout, WorkoutExercise } from '../types';

export interface BuddySetup {
  name: string | null;
  character: string;
  openDays: string[];
  slipsSince: string | null;
  introSeenAt: string | null;
  hatchedAt: string | null;
  seenMilestones: number;
  seenStage: number;
}

/** Everything setup covers, in the shapes the stores keep. */
export interface Setup {
  profile: UserProfile;
  injuries: Injury[];
  disabilities: string[];
  schedule: SchedulePrefs | null;
  goals: Goal[];
  equipment: string[];
  workouts: Workout[];
  workoutIndex: number;
  buddy: BuddySetup;
}

type SavedExercise = Omit<WorkoutExercise, 'exercise'> & { exercise: string | Exercise };
type SavedProfile = Pick<UserProfile, 'name' | 'age' | 'sex' | 'height_cm' | 'weight_kg' | 'fitness_level' | 'weight_unit'>;

export interface SavedSetup {
  v: 1;
  profile: SavedProfile;
  injuries: Injury[];
  disabilities: string[];
  schedule: SchedulePrefs | null;
  goals: Goal[];
  equipment: string[];
  workouts: (Omit<Workout, 'exercises'> & { exercises: SavedExercise[] })[];
  workoutIndex: number;
  buddy: BuddySetup;
}

export type ExerciseLookup = (id: string) => Exercise | undefined;

/**
 * The saved form. Library exercises are kept by id, so a plan is small and
 * picks up later improvements to an exercise; anything else is kept whole.
 * Subscription tier is left out on purpose: it is not the user's to save.
 */
export function toSaved(s: Setup, lookup: ExerciseLookup): SavedSetup {
  const { name, age, sex, height_cm, weight_kg, fitness_level, weight_unit } = s.profile;
  return {
    v: 1,
    profile: { name, age, sex, height_cm, weight_kg, fitness_level, weight_unit },
    injuries: s.injuries,
    disabilities: s.disabilities,
    schedule: s.schedule,
    goals: s.goals,
    equipment: s.equipment,
    workouts: s.workouts.map((w) => ({
      ...w,
      exercises: w.exercises.map((e) => ({ ...e, exercise: lookup(e.exercise.id) ? e.exercise.id : e.exercise })),
    })),
    workoutIndex: s.workoutIndex,
    buddy: s.buddy,
  };
}

const list = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const strings = (v: unknown): string[] => list<unknown>(v).filter((x): x is string => typeof x === 'string');
const number = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && v >= lo && v <= hi;
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);

/**
 * A saved setup back in the stores' shapes, or null if it can't be used. Null
 * means the user is asked again, so it is reserved for a copy with no usable
 * body or plan; an exercise this version doesn't know is just dropped.
 */
export function fromSaved(raw: unknown, userId: string, lookup: ExerciseLookup): Setup | null {
  const r = raw as Partial<SavedSetup> | null;
  if (!r || typeof r !== 'object' || r.v !== 1) return null;
  const p = r.profile;
  if (!p || !number(p.age, 1, 130) || !number(p.height_cm, 50, 300) || !number(p.weight_kg, 10, 500)) return null;

  const workouts: Workout[] = [];
  let index = 0;
  list<SavedSetup['workouts'][number]>(r.workouts).forEach((w, i) => {
    if (!w || typeof w.id !== 'string') return;
    const exercises = list<SavedExercise>(w.exercises).flatMap((e) => {
      const exercise = typeof e?.exercise === 'string' ? lookup(e.exercise) : e?.exercise;
      return exercise?.id && exercise.name ? [{ ...e, exercise }] : [];
    });
    if (exercises.length === 0) return;
    if (i === r.workoutIndex) index = workouts.length;
    workouts.push({ ...w, exercises });
  });
  if (workouts.length === 0) return null;

  const b = (r.buddy ?? {}) as Partial<BuddySetup>;
  return {
    profile: {
      id: userId,
      name: str(p.name) ?? '',
      age: p.age,
      sex: p.sex === 'female' ? 'female' : 'male',
      height_cm: p.height_cm,
      weight_kg: p.weight_kg,
      fitness_level: p.fitness_level ?? 'some_experience',
      weight_unit: p.weight_unit === 'kg' ? 'kg' : 'lbs',
      onboarding_complete: true,
      subscription_tier: 'free',
    },
    injuries: list<Injury>(r.injuries).filter((i) => typeof i?.body_part === 'string'),
    disabilities: strings(r.disabilities),
    schedule: r.schedule && number(r.schedule.days_per_week, 1, 7) ? r.schedule : null,
    goals: list<Goal>(r.goals).filter((g) => typeof g?.category === 'string'),
    equipment: strings(r.equipment),
    workouts,
    workoutIndex: index,
    buddy: {
      name: str(b.name),
      character: str(b.character) ?? '',
      openDays: strings(b.openDays),
      slipsSince: str(b.slipsSince),
      introSeenAt: str(b.introSeenAt),
      hatchedAt: str(b.hatchedAt),
      seenMilestones: number(b.seenMilestones, 0, 1000) ? b.seenMilestones : 0,
      seenStage: number(b.seenStage, 0, 100) ? b.seenStage : 0,
    },
  };
}

/** Visits on either phone count, so days are joined rather than replaced. */
export const joinDays = (a: string[], b: string[]): string[] => [...new Set([...a, ...b])].sort();

// ── Whose setup is on this phone? ────────────────────────────────────────────

export interface WhoInput {
  userId: string;
  /** Whose setup this phone last held, or null before this feature existed. */
  ownerId: string | null;
  hasLocal: boolean;
  /** An account id recorded inside the setup itself, '' if none. */
  profileId: string;
  /** The user signed in during this launch, rather than already being in. */
  justSignedIn: boolean;
  /** The account was created moments before this sign-in. */
  newAccount: boolean;
}

/** `keep`: it is theirs. `clear`: it is someone else's and must go first. */
export function whoseSetup(i: WhoInput): 'keep' | 'clear' {
  if (i.ownerId) return i.ownerId === i.userId ? 'keep' : 'clear';
  if (!i.hasLocal) return 'keep';
  if (i.profileId && i.profileId !== i.userId) return 'clear';
  // From before owners were recorded. Someone already signed in made it. A
  // brand-new account cannot have. Anyone else is most likely the same person
  // coming back, and wiping their only copy would be worse than keeping it.
  return i.justSignedIn && i.newAccount ? 'clear' : 'keep';
}

// ── Which copy wins? ─────────────────────────────────────────────────────────

export interface DecideInput {
  hasLocal: boolean;
  /** Local changes the account has not received. */
  dirty: boolean;
  changedAt: number;
  /** The account revision this phone last read or wrote. */
  seenRev: string | null;
  justSignedIn: boolean;
  remote: { rev: string; changedAt: number } | null;
}

/** `keep` leaves both alone and lets the next change on this phone save. */
export function decide(i: DecideInput): 'push' | 'pull' | 'keep' {
  if (!i.remote) return i.hasLocal ? 'push' : 'keep';
  if (!i.hasLocal) return 'pull';
  if (i.remote.rev === i.seenRev) return i.dirty ? 'push' : 'keep';
  // First sync of a phone that already had a setup. Signing in means wanting
  // the account's copy; someone already signed in keeps the plan in front of them.
  if (i.seenRev === null) return i.justSignedIn ? 'pull' : 'keep';
  return i.dirty && i.changedAt > i.remote.changedAt ? 'push' : 'pull';
}
