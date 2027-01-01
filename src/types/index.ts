import type { NavigatorScreenParams } from '@react-navigation/native';
export type FitnessLevel = 'beginner' | 'some_experience' | 'experienced' | 'advanced';
export type GoalCategory =
  | 'build_muscle'
  | 'lose_fat'
  | 'specific_activity'
  | 'rehab'
  | 'general_fitness';
export type InjurySeverity = 'cautious' | 'active_pain' | 'avoid';
export type FeltRating = 'easy' | 'just_right' | 'hard';
export type SubscriptionTier = 'free' | 'premium';

export interface UserProfile {
  id: string;
  name: string;
  age: number;
  sex: 'male' | 'female';
  height_cm: number;
  weight_kg: number;
  fitness_level: FitnessLevel;
  onboarding_complete: boolean;
  subscription_tier: SubscriptionTier;
  weight_unit: 'kg' | 'lbs';
}

export interface Injury {
  id: string;
  body_part: string;
  severity: InjurySeverity;
  notes?: string;
}

export interface SchedulePrefs {
  days_per_week: number;
  minutes_per_session: number;
  preferred_time: 'morning' | 'lunch' | 'evening' | 'flexible';
}

export interface Goal {
  id: string;
  category: GoalCategory;
  specific_activity?: string;
  target_weeks: number;
}

export interface Exercise {
  id: string;
  name: string;
  category: string;
  muscles_primary: string[];
  muscles_secondary: string[];
  equipment_required: string[];
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  setup_cues: string[];
  execution_cues: string[];
  common_mistakes: string[];
  video_url?: string;
  media_url?: string;
  contraindications: string[];
}

export interface WorkoutExercise {
  id: string;
  exercise: Exercise;
  target_sets: number;
  target_reps: string;
  target_rpe: number;
  rest_seconds: number;
  notes?: string;
  order: number;
}

export interface Workout {
  id: string;
  name: string;
  focus: string;
  estimated_duration_min: number;
  exercises: WorkoutExercise[];
  week_number: number;
  day_number: number;
}

/**
 * A predesigned program from the `workout_programs` Supabase table — the
 * focused sections (Flexibility, Balance, Strength, ...). Edited from the
 * dashboard, so the app must treat every field as untrusted. See
 * `src/lib/programs.ts` and the migration for the authoring rules.
 */
export interface WorkoutProgram {
  id: string;
  /** Stable key, e.g. 'hamstring-reset'. Safe to use for analytics. */
  slug: string;
  /** Section heading the program is listed under, e.g. 'Flexibility'. */
  category: string;
  name: string;
  description: string;
  /** The specific outcome, e.g. 'Looser hamstrings'. Absent on older rows. */
  goal?: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  durationMin: number;
  /** Empty means bodyweight — nothing needed. */
  equipment: string[];
  /** Ionicons name. */
  icon: string;
  /**
   * Not gated anywhere today: the app is free and premium means no ads. Carried
   * so a program can be gated later without a migration.
   */
  isPremium: boolean;
  /**
   * Exercises in order, already resolved against the compiled-in library.
   * Entries this build does not recognise are dropped, so this can be shorter
   * than the row count in the table.
   */
  exercises: WorkoutExercise[];
}

/** Programs grouped under their category heading, both in display order. */
export interface WorkoutProgramCategory {
  title: string;
  programs: WorkoutProgram[];
}

export interface SessionSet {
  id: string;
  workout_exercise_id: string;
  set_number: number;
  reps: number;
  weight_kg: number;
  rpe?: number;
  form_score?: number;
  completed_at: string;
}

export interface Session {
  id: string;
  workout_id: string;
  started_at: string;
  completed_at?: string;
  felt_rating?: FeltRating;
  sets: SessionSet[];
}

export interface BodyMeasurement {
  id: string;
  recorded_at: string;
  weight_kg: number | null;
  neck_cm: number | null;
  waist_cm: number | null;
  hip_cm: number | null;
  body_fat_pct: number | null;
  lean_mass_kg?: number | null;
  /** 'manual' | 'apple_health' | 'health_connect' */
  source?: string;
}

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

/** A single logged food item. Macros in grams, energy in kcal. */
export interface NutritionEntry {
  id: string;
  user_id: string;
  logged_on: string; // YYYY-MM-DD (local calendar day)
  meal: MealType;
  name: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  created_at: string;
}

/** Fields needed to create an entry (server fills id/created_at). */
export type NewNutritionEntry = Omit<NutritionEntry, 'id' | 'user_id' | 'created_at'>;

/** Daily calorie + macro goals, derived from profile/goal (see lib/nutrition). */
export interface NutritionTargets {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

export type RootStackParamList = {
  Intro: undefined;
  Auth: undefined;
  ResetPassword: undefined;
  RestoreSetup: undefined;
  Onboarding: undefined;
  BuddySetup: { from?: 'onboarding' | 'profile' } | undefined;
  // Params let a deep link (the home screen widget's ryzr://today) pick a tab.
  Main: NavigatorScreenParams<MainTabParamList> | undefined;
};

export type AuthStackParamList = {
  Welcome: undefined;
  SignUp: undefined;
  Login: undefined;
};

export type OnboardingStackParamList = {
  PlanChoice: undefined;
  PlanReady: { choice: 'full_gym' | 'bodyweight' };
  GuidedSetup: undefined;
  ProfileBasics: undefined;
  Injuries: undefined;
  Schedule: undefined;
  Equipment: undefined;
  Goals: undefined;
  GeneratingPlan: undefined;
};

export type MainTabParamList = {
  Today: undefined;
  Progress: undefined;
  Nutrition: undefined;
  Store: { tab?: 'membership' | 'gear' | 'faq'; source?: string; nonce?: number } | undefined;
  Profile: undefined;
};

export type ProfileStackParamList = {
  ProfileHome: undefined;
  BuddySetup: { from?: 'onboarding' | 'profile' } | undefined;
  Wearables: undefined;
  Referral: undefined;
  // Shared with OnboardingStackParamList — same route names/param shapes so
  // the onboarding questionnaire screens typecheck when reused here (see
  // ProfileNavigator.tsx) to let premium users re-run the AI questionnaire.
  ProfileBasics: undefined;
  Injuries: undefined;
  Schedule: undefined;
  Equipment: undefined;
  Goals: undefined;
  GeneratingPlan: undefined;
};

export type TodayStackParamList = {
  Home: undefined;
  TodayHome: undefined;
  ExerciseLibrary: undefined;
  WorkoutSession: { workoutId: string };
  // `exercise` carries a full record for entries ExerciseDetail cannot resolve
  // on its own — an ExerciseDB result browsed from the library that is in no
  // plan, so neither getExerciseById nor the workout store knows it.
  ExerciseDetail: { exerciseId: string; workoutId?: string; workoutExerciseId?: string; exercise?: Exercise };
  SubstituteExercise: { exerciseId: string; workoutId: string; workoutExerciseId: string };
  /** Retired live camera coach. Not registered in TodayNavigator. */
  FormCoach: { exerciseId: string; exerciseName: string };
  VideoFormReview: { exerciseId: string };
  WorkoutComplete: { sessionId: string };
  // Predesigned programs (src/lib/programs.ts). The category screen lists one
  // section in full; the detail screen starts a program.
  ProgramCategory: { category: string };
  ProgramDetail: { programId: string };
};

export interface ExerciseDBExercise {
  id: string;
  name: string;
  bodyPart: string;
  equipment: string;
  target: string;
  secondaryMuscles: string[];
  instructions: string[];
  description: string;
  difficulty: string;
  category: string;
  gifUrl?: string;
}

export type SubstituteSource = 'local' | 'exercisedb';

export interface SubstituteOption {
  source: SubstituteSource;
  localExercise?: Exercise;
  dbExercise?: ExerciseDBExercise;
  isEquipmentCompatible: boolean;
  isInjurySafe: boolean;
  id: string;
  name: string;
  equipment: string;
  difficulty: string;
  muscles: string;
}
