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
import {
  DEFAULT_MOOD_RULES,
  MilestoneProgress,
  MoodHealthDay,
  MoodResult,
  MoodRules,
  computeMood,
  milestoneProgress,
  parseMoodRules,
} from '../lib/avatarMood';
import { avatarImageUrl } from '../lib/avatarMedia';
import { supabase } from '../lib/supabase';
import { useProfileStore } from './profileStore';
import { useWearablesStore } from './wearablesStore';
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
  /** The name the user gave their companion; null means the character's own. */
  name: string | null;
  /** When the first-open pop-up was completed (character picked, maybe named). */
  introSeenAt: string | null;
  /** When the hatch was celebrated, so it plays exactly once. */
  hatchedAt: string | null;
  /** How many milestones have been celebrated; later ones play once each. */
  seenMilestones: number;
  /** Local day the wake-up moment was last shown. */
  wakeSeenDay: string | null;
  /** Last time the user said no to sharing sleep and recovery. */
  healthPromptDeclinedAt: string | null;
  /** `day:mood`, so the mood is logged for analytics once a day. */
  moodLogged: string | null;
  setName: (name: string | null) => void;
  completeIntro: (seenMilestones: number) => void;
  markHatched: () => void;
  setSeenMilestones: (count: number) => void;
  markWakeSeen: (day: string) => void;
  declineHealthPrompt: () => void;
  setMoodLogged: (key: string) => void;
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
      name: null,
      introSeenAt: null,
      hatchedAt: null,
      seenMilestones: 0,
      wakeSeenDay: null,
      healthPromptDeclinedAt: null,
      moodLogged: null,
      setName: (name) => {
        const clean = (name ?? '').trim().replace(/\s+/g, ' ').slice(0, useMoodRules.getState().nameMaxLength);
        set({ name: clean || null });
      },
      completeIntro: (seenMilestones) => set({ introSeenAt: new Date().toISOString(), seenMilestones }),
      markHatched: () => set({ hatchedAt: new Date().toISOString() }),
      setSeenMilestones: (count) => set({ seenMilestones: count }),
      markWakeSeen: (day) => set({ wakeSeenDay: day }),
      declineHealthPrompt: () => set({ healthPromptDeclinedAt: new Date().toISOString() }),
      setMoodLogged: (key) => set({ moodLogged: key }),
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

      reset: () => set({
        openDays: [], seenStage: 0, character: DEFAULT_CHARACTER, slipsSince: null, setupPending: false,
        name: null, introSeenAt: null, hatchedAt: null, seenMilestones: 0, wakeSeenDay: null,
        healthPromptDeclinedAt: null, moodLogged: null,
      }),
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

// ── Mood rules (remote, tunable) ───────────────────────────────────────────

/** Every mood threshold, from `app_config.avatar_mood_rules` merged over the
 *  compiled-in defaults, so they can change without an app release. The last
 *  value fetched is cached; before any fetch the defaults apply. */
export const useMoodRules = create<MoodRules>(() => ({ ...DEFAULT_MOOD_RULES }));

const RULES_CACHE_KEY = 'avatar_mood_rules_v1';
let rulesStarted = false;

/** Call once at app start, next to `initFeatureFlags`. Never throws. */
export function initMoodRules(): void {
  if (rulesStarted) return;
  rulesStarted = true;
  AsyncStorage.getItem(RULES_CACHE_KEY)
    .then((raw) => { if (raw) useMoodRules.setState(parseMoodRules(JSON.parse(raw))); })
    .catch(() => {})
    .finally(async () => {
      try {
        const { data, error } = await supabase
          .from('app_config')
          .select('value')
          .eq('key', 'avatar_mood_rules')
          .maybeSingle();
        if (error || !data) return;
        useMoodRules.setState(parseMoodRules(data.value));
        AsyncStorage.setItem(RULES_CACHE_KEY, JSON.stringify(data.value)).catch(() => {});
      } catch {
        // Keep whatever we had.
      }
    });
}

export interface UseAvatarOptions {
  /** Counts today as a workout day even if history hasn't caught up yet.
   *  The post-workout screen needs this: it renders before `saveSession`
   *  has round-tripped, so without it the creature would appear not to have
   *  grown from the session the user just finished. */
  assumeWorkoutToday?: boolean;
}

/** The creature, plus today's mood and what it has earned. */
export interface CompanionState extends AvatarState {
  /** What to call it: the user's name for it, or the character's. */
  name: string;
  /** Today's mood, why, and what to suggest. `mood`, `moodLine` and `glow`
   *  above are taken from here. */
  moodInfo: MoodResult;
  /** Lifetime completed workouts: what milestones count. */
  lifetimeWorkouts: number;
  milestones: MilestoneProgress;
}

/** A session completed this recently is assumed to be the one the user just
 *  finished, already back from the server. */
const JUST_FINISHED_MS = 15 * 60 * 1000;

/**
 * The creature's current state. Size is recomputed from the two day-key
 * sets; mood from sessions, the weekly target and, with a wearable, last
 * night. Both react as soon as history or health data refresh.
 */
export function useAvatar(options: UseAvatarOptions = {}): CompanionState {
  const openDays = useAvatarStore((s) => s.openDays);
  const character = useAvatarStore((s) => s.character);
  const slipsSince = useAvatarStore((s) => s.slipsSince);
  const customName = useAvatarStore((s) => s.name);
  const sessions = useHistoryStore((s) => s.sessions);
  const daysPerWeek = useProfileStore((s) => s.schedulePrefs?.days_per_week ?? null);
  const connected = useWearablesStore((s) => s.connected.length > 0);
  const healthHistory = useWearablesStore((s) => s.history);
  const healthToday = useWearablesStore((s) => s.today);
  const rules = useMoodRules();

  const assume = options.assumeWorkoutToday ?? false;

  return useMemo(() => {
    const workoutDays = [...new Set(sessions.map((s) => dayKey(new Date(s.started_at))))];
    if (assume) workoutDays.push(dayKey());
    const avatar = computeAvatar({ openDays, workoutDays, character, historyStart: slipStart(sessions, slipsSince) });

    const done = sessions.filter((s) => !!s.completed_at);
    const now = Date.now();
    const alreadyIn = done.some((s) => now - new Date(s.completed_at!).getTime() < JUST_FINISHED_MS);
    const moodSessions = done.map((s) => ({
      completedAt: s.completed_at,
      feltRating: s.felt_rating ?? null,
      durationSeconds: s.duration_seconds ?? null,
    }));
    if (assume && !alreadyIn) moodSessions.push({ completedAt: new Date().toISOString(), feltRating: null, durationSeconds: null });

    const health: MoodHealthDay[] = healthHistory.map((h) => ({
      date: h.date, sleepMinutes: h.sleepMinutes, hrvMs: h.hrvMs, restingHr: h.restingHr,
    }));
    if (healthToday) {
      const i = health.findIndex((h) => h.date === healthToday.date);
      const row = { date: healthToday.date, sleepMinutes: healthToday.sleepMinutes, hrvMs: healthToday.hrvMs, restingHr: healthToday.restingHr };
      if (i >= 0) health[i] = row; else health.push(row);
    }

    const moodInfo = computeMood({
      sessions: moodSessions,
      weeklyTarget: daysPerWeek,
      wearableConnected: connected,
      health,
      rules,
    });
    const lifetimeWorkouts = moodSessions.length;

    return {
      ...avatar,
      mood: moodInfo.mood,
      moodLine: moodInfo.line,
      glow: moodInfo.glow,
      name: customName ?? avatar.character.name,
      moodInfo,
      lifetimeWorkouts,
      milestones: milestoneProgress(lifetimeWorkouts, rules),
    };
  }, [openDays, sessions, assume, character, slipsSince, customName, daysPerWeek, connected, healthHistory, healthToday, rules]);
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

  const name = avatar.name;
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
    // The widget shows the companion's own name where it shows the character's.
    const named = { ...avatar, character: { ...avatar.character, name: avatar.name } };
    syncAvatarWidget(buildWidgetSnapshot(named, lastWorkoutDay, avatarImageUrl));
  }, [avatar, lastWorkoutDay, loaded, hydrated]);
}
