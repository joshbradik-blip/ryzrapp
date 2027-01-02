// When the app may restart itself into a downloaded update. Pure TS, no RN
// imports (`npm run test:updates`); the wiring is in appUpdates.ts.

/** A short hop out of the app (permission prompt, picker, copying a code). */
export const MIN_AWAY_MS = 30 * 1000;
/** Away this long and the other tabs count as finished with too. */
export const LONG_AWAY_MS = 30 * 60 * 1000;
/** Ask the server for a new update at most this often. */
export const CHECK_INTERVAL_MS = 10 * 60 * 1000;

/** Nothing in progress can live here, so a restart costs the user nothing. */
const LAUNCH_ROUTE = 'Home';
/** May hold something half-typed, which half an hour away makes stale. */
const TAB_ROUTES = ['TodayHome', 'Progress', 'Nutrition', 'Store', 'ProfileHome'];

export interface RestartContext {
  updateReady: boolean;
  /** How long the app was in the background before this return. */
  awayMs: number;
  /** Deepest focused route, undefined before navigation is ready. */
  route: string | undefined;
  /** Logged sets live in memory only until the workout is saved. */
  workoutInProgress: boolean;
}

/** Any route not named here (sign-in, onboarding, a workout, video review,
 *  a detail screen) is never restarted under the user. */
export function shouldRestartForUpdate(c: RestartContext): boolean {
  if (!c.updateReady || c.workoutInProgress || !c.route) return false;
  if (c.route === LAUNCH_ROUTE) return c.awayMs >= MIN_AWAY_MS;
  return TAB_ROUTES.includes(c.route) && c.awayMs >= LONG_AWAY_MS;
}
