import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Workout, WorkoutExercise, Session, SessionSet, Exercise, ExerciseDBExercise } from '../types';
import { EXERCISES } from '../constants/exercises';
import { supabase } from '../lib/supabase';
import { exerciseFromDB } from '../lib/exercisedb';
import { useHistoryStore } from './historyStore';
import { generateExerciseChallenges, ChallengeInput } from '../lib/anthropic';
import type { ReadinessResult } from '../lib/readiness';

interface ActiveSet {
  /** Set for timed holds/intervals; reps and weight are 0 then. */
  durationSeconds?: number;
  workoutExerciseId: string;
  setNumber: number;
  reps: number;
  weight: number;
}

interface WorkoutState {
  workouts: Workout[];
  todayWorkout: Workout | null;
  /**
   * A predesigned program the user started (src/lib/programs.ts), held apart
   * from `workouts`/`todayWorkout` so running one never disturbs the plan.
   */
  programWorkout: Workout | null;
  currentWorkoutIndex: number;
  activeSession: Session | null;
  activeSets: ActiveSet[];
  currentExerciseIndex: number;
  currentSetIndex: number;
  restTimerActive: boolean;
  restSecondsRemaining: number;
  pendingCoachMessages: string[];
  lastCoachMessageDate: string | null;
  exerciseChallenges: Record<string, string>;
  challengesLoading: boolean;
  challengesSessionId: string | null;

  setWorkouts: (workouts: Workout[]) => void;
  setTodayWorkout: (workout: Workout | null) => void;
  setProgramWorkout: (workout: Workout | null) => void;
  advanceWorkout: () => void;
  selectWorkout: (workoutId: string) => void;
  startSession: (workoutId: string) => void;
  logSet: (set: ActiveSet) => void;
  nextExercise: () => void;
  startRestTimer: (seconds: number) => void;
  tickRestTimer: () => void;
  stopRestTimer: () => void;
  completeSession: (feltRating: 'easy' | 'just_right' | 'hard') => void;
  reset: () => void;
  addPendingCoachMessage: (msg: string) => void;
  clearPendingCoachMessages: () => void;
  setLastCoachMessageDate: (date: string) => void;
  saveSession: (weightUnit: 'kg' | 'lbs') => Promise<void>;
  loadChallenges: (
    inputs: ChallengeInput[],
    ctx: { name: string; unit: 'kg' | 'lbs'; readiness?: ReadinessResult | null },
  ) => Promise<void>;

  // Coach chat: append/insert a library exercise into a workout (persists via zustand storage)
  addExerciseToWorkout: (
    workoutId: string,
    exercise: Exercise,
    opts: { targetSets: number; targetReps: string; position: 'next' | 'end' }
  ) => void;

  // Swap for current session only (in-memory)
  swapForSession: (
    workoutId: string,
    workoutExerciseId: string,
    replacement: Exercise | ExerciseDBExercise,
    source: 'local' | 'exercisedb'
  ) => void;

  // Swap permanently — persists to Supabase and updates all workouts in store
  swapForPlan: (
    workoutId: string,
    workoutExerciseId: string,
    originalExerciseId: string,
    replacement: Exercise | ExerciseDBExercise,
    source: 'local' | 'exercisedb'
  ) => Promise<void>;

  // Load saved substitutions from Supabase and apply to workouts
  loadSubstitutions: (userId: string) => Promise<void>;
}

function buildReplacementExercise(
  replacement: Exercise | ExerciseDBExercise,
  source: 'local' | 'exercisedb'
): Exercise {
  if (source === 'local') {
    return replacement as Exercise;
  }
  return exerciseFromDB(replacement as ExerciseDBExercise);
}

function applySwapToWorkout(
  workout: Workout,
  workoutExerciseId: string,
  newExercise: Exercise
): Workout {
  return {
    ...workout,
    exercises: workout.exercises.map((we) =>
      we.id === workoutExerciseId ? { ...we, exercise: newExercise } : we
    ),
  };
}

export const useWorkoutStore = create<WorkoutState>()(persist((set, get) => ({
  workouts: [],
  todayWorkout: null,
  programWorkout: null,
  currentWorkoutIndex: 0,
  activeSession: null,
  activeSets: [],
  currentExerciseIndex: 0,
  currentSetIndex: 0,
  restTimerActive: false,
  restSecondsRemaining: 0,
  pendingCoachMessages: [],
  lastCoachMessageDate: null,
  exerciseChallenges: {},
  challengesLoading: false,
  challengesSessionId: null,

  setWorkouts: (workouts) => set({ workouts, currentWorkoutIndex: 0 }),

  setTodayWorkout: (workout) => set({ todayWorkout: workout }),

  setProgramWorkout: (workout) => set({ programWorkout: workout }),

  // Advance to the next workout in the plan, wrapping back to the first
  // after the last day so the plan repeats.
  advanceWorkout: () =>
    set((s) => {
      if (s.workouts.length === 0) return {};
      const nextIndex = (s.currentWorkoutIndex + 1) % s.workouts.length;
      return { currentWorkoutIndex: nextIndex, todayWorkout: s.workouts[nextIndex] };
    }),

  // Manually jump to any workout in the plan (e.g. picking a different day).
  selectWorkout: (workoutId) =>
    set((s) => {
      const idx = s.workouts.findIndex((w) => w.id === workoutId);
      if (idx === -1) return {};
      return { currentWorkoutIndex: idx, todayWorkout: s.workouts[idx] };
    }),

  startSession: (workoutId) =>
    set({
      activeSession: {
        id: Math.random().toString(36).slice(2),
        workout_id: workoutId,
        started_at: new Date().toISOString(),
        sets: [],
      },
      activeSets: [],
      currentExerciseIndex: 0,
      currentSetIndex: 0,
    }),

  logSet: (newSet) =>
    set((s) => ({ activeSets: [...s.activeSets, newSet] })),

  nextExercise: () =>
    set((s) => ({
      currentExerciseIndex: s.currentExerciseIndex + 1,
      currentSetIndex: 0,
    })),

  startRestTimer: (seconds) =>
    set({ restTimerActive: true, restSecondsRemaining: seconds }),

  tickRestTimer: () =>
    set((s) => {
      const next = s.restSecondsRemaining - 1;
      if (next <= 0) return { restTimerActive: false, restSecondsRemaining: 0 };
      return { restSecondsRemaining: next };
    }),

  stopRestTimer: () => set({ restTimerActive: false, restSecondsRemaining: 0 }),

  completeSession: (feltRating) =>
    set((s) => ({
      activeSession: s.activeSession
        ? { ...s.activeSession, completed_at: new Date().toISOString(), felt_rating: feltRating }
        : null,
    })),

  reset: () =>
    set({
      activeSession: null,
      activeSets: [],
      // Clear the program too: it is persisted, so leaving it would keep a
      // finished one-off session on disk indefinitely.
      programWorkout: null,
      currentExerciseIndex: 0,
      currentSetIndex: 0,
      restTimerActive: false,
      restSecondsRemaining: 0,
      exerciseChallenges: {},
      challengesLoading: false,
      challengesSessionId: null,
    }),

  addPendingCoachMessage: (msg) =>
    set((s) => ({ pendingCoachMessages: [...s.pendingCoachMessages, msg] })),

  clearPendingCoachMessages: () => set({ pendingCoachMessages: [] }),

  setLastCoachMessageDate: (date) => set({ lastCoachMessageDate: date }),

  saveSession: async (weightUnit) => {
    const { activeSession, activeSets, todayWorkout, programWorkout } = get();
    if (!activeSession) return;

    // Resolve by the session's own workout_id rather than assuming the session
    // is today's plan workout — otherwise a predesigned program would be saved
    // under the plan workout's name, with its sets failing to match any
    // exercise. For a plan workout this still lands on todayWorkout, which
    // selectWorkout keeps in step with the chosen day.
    const workout =
      (programWorkout && programWorkout.id === activeSession.workout_id ? programWorkout : null) ??
      todayWorkout;
    if (!workout) return;

    const feltMap: Record<string, number> = { easy: 2, just_right: 3, hard: 5 };
    const duration = activeSession.completed_at
      ? Math.round(
          (new Date(activeSession.completed_at).getTime() -
            new Date(activeSession.started_at).getTime()) / 1000
        )
      : null;

    const sets = activeSets.map((s) => {
      const we = workout.exercises.find((e) => e.id === s.workoutExerciseId);
      return {
        exercise_name: we?.exercise.name ?? 'Unknown',
        exercise_id: we?.exercise.id,
        set_number: s.setNumber,
        reps: s.reps,
        duration_seconds: s.durationSeconds ?? null,
        weight: s.weight,
      };
    });

    try {
      await supabase.functions.invoke('save-workout-session', {
        body: {
          workout_id: activeSession.workout_id,
          workout_name: workout.name,
          week_number: workout.week_number,
          day_number: workout.day_number,
          started_at: activeSession.started_at,
          completed_at: activeSession.completed_at ?? new Date().toISOString(),
          duration_seconds: duration,
          felt_rating: activeSession.felt_rating ? feltMap[activeSession.felt_rating] : null,
          weight_unit: weightUnit,
          sets,
        },
      });
      // Refresh history-derived metrics (streaks, ghost values, volume, heat).
      const { data: { user } } = await supabase.auth.getUser();
      if (user) useHistoryStore.getState().fetchHistory(user.id).catch(() => {});
    } catch (e) {
      console.error('[workoutStore] saveSession failed:', e);
    }
  },

  loadChallenges: async (inputs, ctx) => {
    const { activeSession, challengesSessionId, challengesLoading } = get();
    if (!activeSession) return;
    if (challengesLoading || challengesSessionId === activeSession.id) return;
    set({ challengesLoading: true });
    try {
      const result = await generateExerciseChallenges(inputs, ctx);
      set({
        exerciseChallenges: result,
        challengesSessionId: activeSession.id,
        challengesLoading: false,
      });
    } catch {
      set({ challengesLoading: false });
    }
  },

  addExerciseToWorkout: (workoutId, exercise, opts) => {
    set((s) => {
      const insertInto = (w: Workout): Workout => {
        if (w.id !== workoutId) return w;
        const we: WorkoutExercise = {
          id: Math.random().toString(36).slice(2),
          exercise,
          target_sets: opts.targetSets,
          target_reps: opts.targetReps,
          target_rpe: 7,
          rest_seconds: 90,
          order: w.exercises.length,
        };
        const exercises = [...w.exercises];
        // 'next' lands right after the user's current spot mid-session, or on
        // top of the workout otherwise; 'end' appends.
        const inSession = s.activeSession?.workout_id === w.id;
        const at =
          opts.position === 'next'
            ? inSession
              ? Math.min(s.currentExerciseIndex + 1, exercises.length)
              : 0
            : exercises.length;
        exercises.splice(at, 0, we);
        return { ...w, exercises: exercises.map((x, i) => ({ ...x, order: i })) };
      };
      return {
        workouts: s.workouts.map(insertInto),
        todayWorkout: s.todayWorkout ? insertInto(s.todayWorkout) : s.todayWorkout,
      };
    });
  },

  swapForSession: (workoutId, workoutExerciseId, replacement, source) => {
    const newExercise = buildReplacementExercise(replacement, source);
    set((s) => {
      const updatedWorkouts = s.workouts.map((w) =>
        w.id === workoutId ? applySwapToWorkout(w, workoutExerciseId, newExercise) : w
      );
      const updatedToday =
        s.todayWorkout?.id === workoutId
          ? applySwapToWorkout(s.todayWorkout, workoutExerciseId, newExercise)
          : s.todayWorkout;
      return { workouts: updatedWorkouts, todayWorkout: updatedToday };
    });
  },

  swapForPlan: async (workoutId, workoutExerciseId, originalExerciseId, replacement, source) => {
    // Apply locally first for instant UI feedback
    get().swapForSession(workoutId, workoutExerciseId, replacement, source);

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const dbData = source === 'exercisedb' ? replacement : null;
    const substituteId = source === 'local'
      ? (replacement as Exercise).id
      : `edb_${(replacement as ExerciseDBExercise).id}`;

    await supabase.from('workout_exercise_substitutions').upsert(
      {
        user_id: user.id,
        workout_id: workoutId,
        original_exercise_id: originalExerciseId,
        substitute_exercise_id: substituteId,
        substitute_source: source,
        exercisedb_data: dbData,
      },
      { onConflict: 'user_id,workout_id,original_exercise_id' }
    );
  },

  loadSubstitutions: async (userId) => {
    const { data, error } = await supabase
      .from('workout_exercise_substitutions')
      .select('*')
      .eq('user_id', userId);

    if (error || !data || data.length === 0) return;

    set((s) => {
      let workouts = [...s.workouts];
      let todayWorkout = s.todayWorkout ? { ...s.todayWorkout } : null;

      for (const sub of data) {
        let newExercise: Exercise | null = null;

        if (sub.substitute_source === 'local') {
          newExercise = EXERCISES.find((e) => e.id === sub.substitute_exercise_id) ?? null;
        } else if (sub.substitute_source === 'exercisedb' && sub.exercisedb_data) {
          newExercise = buildReplacementExercise(sub.exercisedb_data as ExerciseDBExercise, 'exercisedb');
        }

        if (!newExercise) continue;

        workouts = workouts.map((w) => {
          if (w.id !== sub.workout_id) return w;
          const we = w.exercises.find(
            (e) => e.exercise.id === sub.original_exercise_id
          );
          return we ? applySwapToWorkout(w, we.id, newExercise!) : w;
        });

        if (todayWorkout && todayWorkout.id === sub.workout_id) {
          const we = todayWorkout.exercises.find(
            (e) => e.exercise.id === sub.original_exercise_id
          );
          if (we) todayWorkout = applySwapToWorkout(todayWorkout, we.id, newExercise!);
        }
      }

      return { workouts, todayWorkout };
    });
  },
}), {
  name: 'ryzr-workouts',
  storage: createJSONStorage(() => AsyncStorage),
  partialize: (state) => ({
    workouts: state.workouts,
    todayWorkout: state.todayWorkout,
    programWorkout: state.programWorkout,
    currentWorkoutIndex: state.currentWorkoutIndex,
    pendingCoachMessages: state.pendingCoachMessages,
    lastCoachMessageDate: state.lastCoachMessageDate,
  }),
}));
