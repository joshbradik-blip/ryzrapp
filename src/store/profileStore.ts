import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { UserProfile, Injury, SchedulePrefs, Goal } from '../types';
import { useWorkoutStore } from './workoutStore';
import { useAvatarStore } from './avatarStore';
import { FULL_GYM_PLAN } from '../constants/plans/fullGymPlan';
import { BODYWEIGHT_PLAN } from '../constants/plans/bodyweightPlan';

interface ProfileState {
  profile: UserProfile | null;
  injuries: Injury[];
  disabilities: string[];
  schedulePrefs: SchedulePrefs | null;
  goals: Goal[];
  equipment: string[];
  onboardingStep: number;

  setProfile: (profile: Partial<UserProfile>) => void;
  setInjuries: (injuries: Injury[]) => void;
  setDisabilities: (disabilities: string[]) => void;
  setSchedulePrefs: (prefs: SchedulePrefs) => void;
  setGoals: (goals: Goal[]) => void;
  setEquipment: (equipment: string[]) => void;
  setOnboardingStep: (step: number) => void;
  completeOnboarding: () => void;
  // Skip the AI questionnaire: load one of the hand-authored static plans,
  // filling in a default profile if the user hasn't gone through ProfileBasics
  // yet. Deliberately does NOT complete onboarding — PlanReadyScreen shows the
  // user what they got first, and completing there is what enters the app.
  applyStaticPlan: (planType: 'full_gym' | 'bodyweight', userId?: string) => void;
  reset: () => void;
}

/**
 * A name fit to greet someone with, or null. Phone autofill readily drops an
 * email address into the first text box on a screen, which is how greetings
 * came to read "Good morning, someone@gmail.com". Anything with an @ is
 * refused, as is the old "Athlete" placeholder, so callers fall back to a
 * greeting without a name instead.
 */
export function cleanName(raw: string | null | undefined): string | null {
  const name = (raw ?? '').trim().replace(/\s+/g, ' ');
  if (!name || name.includes('@') || name.toLowerCase() === 'athlete') return null;
  return name.slice(0, 40);
}

/** First word of a clean name, for "Good evening, Josh". */
export function firstNameOf(raw: string | null | undefined): string | null {
  return cleanName(raw)?.split(' ')[0] ?? null;
}

const DEFAULT_PROFILE: UserProfile = {
  id: '',
  name: '',
  age: 25,
  sex: 'male',
  height_cm: 175,
  weight_kg: 75,
  fitness_level: 'some_experience',
  onboarding_complete: false,
  subscription_tier: 'free',
  weight_unit: 'lbs',
};

export const useProfileStore = create<ProfileState>()(
  persist(
    (set, get) => ({
      profile: null,
      injuries: [],
      disabilities: [],
      schedulePrefs: null,
      goals: [],
      equipment: [],
      onboardingStep: 0,

      setProfile: (data) =>
        set((s) => ({
          profile: {
            ...(s.profile ?? DEFAULT_PROFILE),
            ...data,
            ...(data.name !== undefined ? { name: cleanName(data.name) ?? '' } : {}),
          },
        })),

      setInjuries: (injuries) => set({ injuries }),

      setDisabilities: (disabilities) => set({ disabilities }),

      setSchedulePrefs: (schedulePrefs) => set({ schedulePrefs }),

      setGoals: (goals) => set({ goals }),

      setEquipment: (equipment) => set({ equipment }),

      setOnboardingStep: (step) => set({ onboardingStep: step }),

      completeOnboarding: () => {
        // A first-time finish (not a premium re-run of the questionnaire)
        // goes on to the buddy setup step before the app.
        if (!get().profile?.onboarding_complete) useAvatarStore.getState().startSetup();
        set((s) => ({
          profile: s.profile
            ? { ...s.profile, onboarding_complete: true }
            : null,
        }));
      },

      applyStaticPlan: (planType, userId) => {
        const plan = planType === 'full_gym' ? FULL_GYM_PLAN : BODYWEIGHT_PLAN;
        set((s) => ({
          profile: {
            ...(s.profile ?? DEFAULT_PROFILE),
            id: userId ?? s.profile?.id ?? '',
          },
        }));
        useWorkoutStore.getState().setWorkouts(plan);
        useWorkoutStore.getState().setTodayWorkout(plan[0] ?? null);
      },

      reset: () =>
        set({
          profile: null,
          injuries: [],
          disabilities: [],
          schedulePrefs: null,
          goals: [],
          equipment: [],
          onboardingStep: 0,
        }),
    }),
    {
      name: 'ryzr-profile',
      storage: createJSONStorage(() => AsyncStorage),
      // Clears a name saved before cleanName existed (an email address).
      onRehydrateStorage: () => (state) => {
        const name = state?.profile?.name;
        if (name && !cleanName(name)) state?.setProfile({ name: '' });
      },
    }
  )
);
