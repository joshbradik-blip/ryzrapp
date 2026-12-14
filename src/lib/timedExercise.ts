// How a prescribed exercise is logged during a session.
//
//   timed     — a hold or interval: a timer, no weight, no reps
//   reps      — mobility/stretch work done for reps: a rep count, no weight
//   weighted  — everything else: weight and reps
//
// A stretch must never ask for a weight. Pure TS, no RN imports, pinned by
// `npm run test:timed`.

const STATIC_HOLDS = ['plank', 'side_plank', 'wall_sit', 'ninety_ninety_hip_stretch'];

/** Category values that mean mobility, across our library and ExerciseDB. */
const MOBILITY_CATEGORIES = new Set(['mobility', 'stretching', 'stretch', 'flexibility']);

/** ExerciseDB swaps carry a body-part category ("upper legs"), so the name
 *  is the only signal that a swapped-in exercise is a stretch. */
const MOBILITY_NAME = /stretch|mobility|foam.?roll|open.?book|dislocate|cat.?cow|thread the needle|90\s*\/\s*90|yoga|pigeon/i;

export function isStaticHold(exerciseId: string): boolean {
  return STATIC_HOLDS.includes(exerciseId);
}

export function isMobility(exercise: { name?: string | null; category?: string | null }): boolean {
  const category = (exercise.category ?? '').toLowerCase().trim();
  return MOBILITY_CATEGORIES.has(category) || MOBILITY_NAME.test(exercise.name ?? '');
}

// The prescription is authoritative, including for imported/custom exercises.
export function timedExerciseSeconds(exerciseId: string, prescription: string): number | null {
  const match = prescription.trim().match(/^(\d+(?:\.\d+)?)(?:\s*[-–]\s*\d+(?:\.\d+)?)?\s*(s|sec(?:ond)?s?|m|min(?:ute)?s?)\b/i);
  if (match) return Math.max(1, Math.round(Number(match[1]) * (/^m/i.test(match[2]) ? 60 : 1)));
  return isStaticHold(exerciseId)
    ? Math.max(1, Math.round(Number(prescription.trim().match(/^\d+/)?.[0] ?? 30)))
    : null;
}

export type LogMode = 'timed' | 'reps' | 'weighted';

export function exerciseLogMode(
  exercise: { id: string; name?: string | null; category?: string | null },
  prescription: string,
): LogMode {
  if (timedExerciseSeconds(exercise.id, prescription) !== null) return 'timed';
  return isMobility(exercise) ? 'reps' : 'weighted';
}

export function elapsedSeconds(startedAt: number, accumulatedMilliseconds: number, now: number): number {
  return Math.floor((accumulatedMilliseconds + Math.max(0, now - startedAt)) / 1000);
}
