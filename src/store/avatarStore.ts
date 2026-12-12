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
  /** Highest stage index the user has actually been shown, so a stage-up can
   *  be celebrated exactly once. */
  seenStage: number;
  /** Which of the three lines the user picked. */
  character: AvatarCharacterId;

  /** Records today's visit. Idempotent — safe to call on every app open. */
  recordOpen: () => void;
  /** Marks a stage as celebrated. */
  markStageSeen: (index: number) => void;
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

      recordOpen: () => {
        const today = dayKey();
        const { openDays } = get();
        if (openDays.includes(today)) return;
        const next = [...openDays, today].sort();
        set({ openDays: next.slice(-MAX_OPEN_DAYS) });
      },

      markStageSeen: (index: number) =>
        set((s) => (index > s.seenStage ? { seenStage: index } : s)),

      setCharacter: (character: AvatarCharacterId) => set({ character }),

      reset: () => set({ openDays: [], seenStage: 0, character: DEFAULT_CHARACTER }),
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
  const sessions = useHistoryStore((s) => s.sessions);

  const assume = options.assumeWorkoutToday ?? false;

  return useMemo(() => {
    const workoutDays = [...new Set(sessions.map((s) => dayKey(new Date(s.started_at))))];
    if (assume) workoutDays.push(dayKey());
    return computeAvatar({ openDays, workoutDays, character });
  }, [openDays, sessions, assume, character]);
}

/** Vitality a workout finished right now would add. */
export function pendingWorkoutGain(): number {
  return vitalityGainForWorkoutToday({
    openDays: useAvatarStore.getState().openDays,
    workoutDays: workoutDaysFromHistory(),
  });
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
