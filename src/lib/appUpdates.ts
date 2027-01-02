// Moves the app onto a newly published update without waiting for a cold start.
//
// expo-updates only checks at launch and only switches at the launch after
// that, so a phone that keeps the app in memory can sit on old code for days.
// This also checks when the app comes back to the foreground, and restarts into
// a downloaded update on return when nothing can be lost (appUpdateRules.ts).
// Every failure is silent: the normal next-launch switch still applies.

import { AppState } from 'react-native';
import * as Updates from 'expo-updates';
import { createNavigationContainerRef } from '@react-navigation/native';
import { CHECK_INTERVAL_MS, shouldRestartForUpdate } from './appUpdateRules';
import { useWorkoutStore } from '../store/workoutStore';

export const navigationRef = createNavigationContainerRef();

/** Lets a tapped notification or widget link navigate first, so its
 *  destination is the route the rule sees. */
const SETTLE_MS = 800;

let started = false;
let lastCheckAt = 0;
let backgroundedAt: number | null = null;

async function download(): Promise<void> {
  lastCheckAt = Date.now();
  try {
    const { isAvailable } = await Updates.checkForUpdateAsync();
    if (isAvailable) await Updates.fetchUpdateAsync();
  } catch {
    // Offline or the server is down: try again on a later return.
  }
}

function onReturn(awayMs: number): void {
  setTimeout(() => {
    if (AppState.currentState !== 'active') return;
    const restart = shouldRestartForUpdate({
      // True whether the launch check or download() above fetched it.
      updateReady: Updates.latestContext.isUpdatePending,
      awayMs,
      route: navigationRef.isReady() ? navigationRef.getCurrentRoute()?.name : undefined,
      workoutInProgress: useWorkoutStore.getState().activeSession !== null,
    });
    if (restart) Updates.reloadAsync().catch(() => {});
    else if (!Updates.latestContext.isUpdatePending && Date.now() - lastCheckAt > CHECK_INTERVAL_MS) download();
  }, SETTLE_MS);
}

/** Call once at app start. */
export function initAppUpdates(): void {
  if (started || __DEV__ || !Updates.isEnabled) return;
  started = true;
  // The native side has just checked as part of launching.
  lastCheckAt = Date.now();
  AppState.addEventListener('change', (state) => {
    if (state === 'background') backgroundedAt = Date.now();
    else if (state === 'active' && backgroundedAt !== null) {
      const awayMs = Date.now() - backgroundedAt;
      backgroundedAt = null;
      onReturn(awayMs);
    }
  });
}
