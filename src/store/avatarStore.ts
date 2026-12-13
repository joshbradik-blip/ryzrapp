import { useEffect, useMemo } from 'react';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useHistoryStore } from './historyStore';
import {
  AvatarCharacterId,
  AvatarState,
  DEFAULT_CHARACTER,
  computeAvatar,
  dayKey,
  vitalityGainForWorkoutToday,
} from '../lib/avatar';
import { avatarImageUrl } from '../lib/avatarMedia';
import { buildWidgetSnapshot } from '../lib/avatarWidget';
import { syncAvatarWidget } from '../lib/widgetSync';
import { planBuddyReminders } from '../lib/buddyReminders';
import { cancelBuddyReminders, scheduleBuddyReminders } from '../lib/notifications';
import { useSettingsStore } from './settingsStore';

// The only thing this store actually owns is the set of days the app was
// opened. Workout days are NOT duplicated here — they are derived from
// `historyStore`, which is already the synced source of truth, so the
// creature's size can never drift out of step with the user's real training
// log (and it survives a reinstall as soon as history loads).
//
// Visits are local-only for now by design: nothing here hits the network, so
// the whole feature ships over OTA with no migration. If it earns its keep,
// `openDays` is the one field worth moving to Supabase.

/** Day keys older than this are dropped. Two years of visits is ~730 short
 *  strings — a few KB — and keeping it bounded stops the persisted blob from
 *  growing without limit over the life of an install. Vitality already banked
 *  from trimmed days is lost, so the window is deliberately generous. */
const MAX_OPEN_DAYS = 730;

interface AvatarStoreState {
  /** Distinct local day keys (`YYYY-MM-DD`) the app was opened, ascending. */
  openDays: string[];
  /** Stage index the user was last shown, so a stage-up is celebrated (and
   *  a slip back explained) exactly once. */
  seenStage: number;
  /** Which of the three lines the user picked. */
  character: AvatarCharacterId;
  /** First day the two-week slip rule applied to this install. Set once, on
   *  the first launch of a version that has the rule, so no one loses a
   *  stage for a break they took before the rule existed. */
  slipsSince: string | null;
  /** True between finishing onboarding and finishing the buddy setup step
   *  (home screen widget + reminders), which only new users are shown. */
  setupPending: boolean;
  startSetup: () => void;
  finishSetup: () => void;

  /** Records today's visit. Idempotent — safe to call on every app open. */
  recordOpen: () => void;
  /** Marks a stage as celebrated. */
  markStageSeen: (index: number) => void;
  /** Records the stage shown, even a lower one after a slip, so growing
   *  back into a lost stage is celebrated again. */
  setSeenStage: (index: number) => void;
  /** Switches line. Vitality and stage are shared across characters, so this
   *  only changes the art and the names — nothing the user earned is lost. */
  setCharacter: (character: AvatarCharacterId) => void;
  reset: () => void;
}

export const useAvatarStore = create<AvatarStoreState>()(
  persist(
    (set, get) => ({
      openDays: [],
      seenStage: 0,
      character: DEFAULT_CHARACTER,
      slipsSince: null,
      setupPending: false,
      startSetup: () => set({ setupPending: true }),
      finishSetup: () => set({ setupPending: false }),

      recordOpen: () => {
        const today = dayKey();
        const { openDays, slipsSince } = get();
        if (!slipsSince) set({ slipsSince: today });
        if (openDays.includes(today)) return;
        const next = [...openDays, today].sort();
        set({ openDays: next.slice(-MAX_OPEN_DAYS) });
      },

      markStageSeen: (index: number) =>
        set((s) => (index > s.seenStage ? { seenStage: index } : s)),

      setSeenStage: (index: number) => set({ seenStage: index }),

      setCharacter: (character: AvatarCharacterId) => set({ character }),

      reset: () => set({ openDays: [], seenStage: 0, character: DEFAULT_CHARACTER, slipsSince: null, setupPending: false }),
    }),
    {
      name: 'ryzr-avatar',
      storage: createJSONStorage(() => AsyncStorage),
      // Rehydration from AsyncStorage is async, and App.tsx's effect can run
      // before it finishes. A `recordOpen()` that lands first is then thrown
      // away when the persisted state arrives, so today's visit silently goes
      // unrecorded. Recording again once hydration completes closes that race;
      // `recordOpen` is idempotent per day, so the two calls cannot double up.
      onRehydrateStorage: () => (state, error) => {
        if (!error) state?.recordOpen();
      },
    }
  )
);

/** History is fetched with a row limit. When it is full, the oldest loaded
 *  day is where the record becomes complete: earlier gaps may just be rows
 *  that weren't loaded, and must not count as weeks off. Keep in step with
 *  the `.limit()` in historyStore. */
const HISTORY_LIMIT = 500;
function slipStart(
  sessions: readonly { started_at: string }[],
  slipsSince: string | null,
): string {
  // Until the store has stamped this install, nothing can slip.
  let start = slipsSince ?? dayKey();
  if (sessions.length >= HISTORY_LIMIT) {
    const oldest = sessions.map((s) => dayKey(new Date(s.started_at))).sort()[0];
    if (oldest > start) start = oldest;
  }
  return start;
}

/** Local day keys with at least one workout, from synced history. */
function workoutDaysFromHistory(): string[] {
  const sessions = useHistoryStore.getState().sessions;
  return [...new Set(sessions.map((s) => dayKey(new Date(s.started_at))))];
}

export interface UseAvatarOptions {
  /** Counts today as a workout day even if history hasn't caught up yet.
   *  The post-workout screen needs this: it renders before `saveSession`
   *  has round-tripped, so without it the creature would appear not to have
   *  grown from the session the user just finished. */
  assumeWorkoutToday?: boolean;
}

/**
 * The creature's current state. Recomputed from the two day-key sets, so it
 * reacts to a finished workout as soon as history refreshes — no separate
 * mutation to keep in step.
 */
export function useAvatar(options: UseAvatarOptions = {}): AvatarState {
  const openDays = useAvatarStore((s) => s.openDays);
  const character = useAvatarStore((s) => s.character);
  const slipsSince = useAvatarStore((s) => s.slipsSince);
  const sessions = useHistoryStore((s) => s.sessions);

  const assume = options.assumeWorkoutToday ?? false;

  return useMemo(() => {
    const workoutDays = [...new Set(sessions.map((s) => dayKey(new Date(s.started_at))))];
    if (assume) workoutDays.push(dayKey());
    return computeAvatar({ openDays, workoutDays, character, historyStart: slipStart(sessions, slipsSince) });
  }, [openDays, sessions, assume, character, slipsSince]);
}

/** Vitality a workout finished right now would add. */
export function pendingWorkoutGain(): number {
  return vitalityGainForWorkoutToday({
    openDays: useAvatarStore.getState().openDays,
    workoutDays: workoutDaysFromHistory(),
  });
}

/**
 * Keeps the companion's check-in reminders in step with its state. Mount
 * once, inside the signed-in app, next to the widget sync.
 */
export function useBuddyReminders(): void {
  const avatar = useAvatar();
  const loaded = useHistoryStore((s) => s.loaded);
  const sessions = useHistoryStore((s) => s.sessions);
  const enabled = useSettingsStore((s) => s.buddyReminders);
  const hydrated = useAvatarStore.persist.hasHydrated();

  const lastWorkoutDay = useMemo(() => {
    const days = sessions.map((s) => dayKey(new Date(s.started_at))).sort();
    return days.length ? days[days.length - 1] : null;
  }, [sessions]);

  const name = avatar.character.name;
  const slipTo = avatar.stage.index > 0 ? avatar.slipToName : null;
  const today = dayKey();

  useEffect(() => {
    if (!loaded || !hydrated) return;
    if (!enabled) {
      cancelBuddyReminders();
      return;
    }
    scheduleBuddyReminders(planBuddyReminders({ name, lastWorkoutDay, today, slipToName: slipTo }));
  }, [loaded, hydrated, enabled, name, lastWorkoutDay, today, slipTo]);
}

/**
 * Keeps the home screen widget in step with the creature. Mount once, inside
 * the signed-in app. Waits for real history: before it loads, `sessions` is
 * empty and a snapshot taken then would put a "never trained" egg on the
 * home screen of someone who has a Titan.
 */
export function useAvatarWidgetSync(): void {
  const avatar = useAvatar();
  const loaded = useHistoryStore((s) => s.loaded);
  const sessions = useHistoryStore((s) => s.sessions);
  const hydrated = useAvatarStore.persist.hasHydrated();

  const lastWorkoutDay = useMemo(() => {
    const days = sessions.map((s) => dayKey(new Date(s.started_at))).sort();
    return days.length ? days[days.length - 1] : null;
  }, [sessions]);

  useEffect(() => {
    if (!loaded || !hydrated) return;
    syncAvatarWidget(buildWidgetSnapshot(avatar, lastWorkoutDay, avatarImageUrl));
  }, [avatar, lastWorkoutDay, loaded, hydrated]);
}
