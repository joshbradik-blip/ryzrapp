// Coach Ryz's guided setup: the questions he asks, and how an answer becomes
// profile fields. Pure TS (no React Native imports) so it runs under
// `npm run test:setup`. The screen is src/screens/onboarding/GuidedSetupScreen.tsx.
//
// The model only ever reports what it heard, in the units it heard. Everything
// that reaches the profile is converted, range-checked and matched against the
// app's own vocabulary here, and the user confirms it all before it is saved.

import type { FitnessLevel, Goal, GoalCategory, Injury, InjurySeverity, SchedulePrefs, UserProfile } from '../types';
import { humanizeBodyPart, normalizeBodyParts } from './injuries';

export interface DraftInjury {
  body_part: string;
  severity: InjurySeverity;
}

/** Undefined means "not answered yet"; an empty list means "none". */
export interface SetupDraft {
  name?: string;
  goal?: GoalCategory;
  activity?: string;
  age?: number;
  height_cm?: number;
  height_unit?: 'cm' | 'ft';
  weight_kg?: number;
  weight_unit?: 'kg' | 'lbs';
  sex?: 'male' | 'female';
  fitness_level?: FitnessLevel;
  injuries?: DraftInjury[];
  disabilities?: string[];
  days_per_week?: number;
  minutes_per_session?: number;
  preferred_time?: SchedulePrefs['preferred_time'];
  equipment?: string[];
}

export type StepId = 'name' | 'goal' | 'age' | 'size' | 'sex' | 'level' | 'injuries' | 'schedule' | 'equipment';

export const STEP_ORDER: StepId[] = ['name', 'goal', 'age', 'size', 'sex', 'level', 'injuries', 'schedule', 'equipment'];

// ── Vocabulary. Must match the typed screens; pinned by guidedSetup.test.ts ──

export const EQUIPMENT_LABELS: Record<string, string> = {
  dumbbell: 'Dumbbells',
  barbell: 'Barbell + Plates',
  kettlebell: 'Kettlebells',
  resistance_band: 'Resistance Bands',
  pull_up_bar: 'Pull-Up Bar',
  bench: 'Bench',
  cable_machine: 'Cable Machine',
  cardio_treadmill: 'Treadmill',
  cardio_bike: 'Exercise Bike',
  cardio_rower: 'Rowing Machine',
  box: 'Plyo Box',
  jump_rope: 'Jump Rope',
};
export const ALL_EQUIPMENT = Object.keys(EQUIPMENT_LABELS);

export const DISABILITY_LABELS: Record<string, string> = {
  wheelchair: 'Wheelchair user',
  amputee_arm_left: 'Missing / prosthetic left arm',
  amputee_arm_right: 'Missing / prosthetic right arm',
  amputee_leg_left: 'Missing / prosthetic left leg',
  amputee_leg_right: 'Missing / prosthetic right leg',
  visually_impaired: 'Visually impaired / blind',
  hearing_impaired: 'Hearing impaired / deaf',
  limited_upper: 'Limited upper body mobility',
  limited_lower: 'Limited lower body mobility',
};

export const GOAL_LABELS: Record<GoalCategory, string> = {
  build_muscle: 'Get stronger & build muscle',
  lose_fat: 'Lose fat & get leaner',
  specific_activity: 'Get better at a sport',
  rehab: 'Come back from an injury',
  general_fitness: 'General fitness & feel better',
};

export const LEVEL_LABELS: Record<FitnessLevel, string> = {
  beginner: 'New to it',
  some_experience: 'Some experience',
  experienced: 'Experienced',
  advanced: 'Advanced',
};

export const SEVERITY_LABELS: Record<InjurySeverity, string> = {
  cautious: 'Cautious',
  active_pain: 'Active pain',
  avoid: 'Avoid entirely',
};

const TIME_LABELS: Record<SchedulePrefs['preferred_time'], string> = {
  morning: 'mornings',
  lunch: 'lunchtime',
  evening: 'evenings',
  flexible: 'any time',
};

// ── Questions ────────────────────────────────────────────────────────────────

export interface QuickAnswer {
  label: string;
  patch: Partial<SetupDraft>;
}

export interface StepInfo {
  question: string;
  hint: string;
  quick: QuickAnswer[];
}

export const STEPS: Record<StepId, StepInfo> = {
  name: {
    question: 'What should I call you?',
    hint: 'Just your first name is fine.',
    quick: [{ label: 'Skip this one', patch: { name: '' } }],
  },
  goal: {
    question: 'What do you want to get out of training?',
    hint: 'Say it in your own words, like "I want to keep up with my grandkids."',
    quick: (Object.keys(GOAL_LABELS) as GoalCategory[]).map((g) => ({ label: GOAL_LABELS[g], patch: { goal: g, activity: undefined } })),
  },
  age: { question: 'How old are you?', hint: 'For example, "I\'m 52."', quick: [] },
  size: {
    question: 'How tall are you, and what do you weigh?',
    hint: 'For example, "five foot eight, 180 pounds."',
    quick: [],
  },
  sex: {
    question: 'Should I plan for a man or a woman?',
    hint: 'This only sets starting weights and targets.',
    quick: [
      { label: 'Man', patch: { sex: 'male' } },
      { label: 'Woman', patch: { sex: 'female' } },
    ],
  },
  level: {
    question: 'How much working out have you done?',
    hint: 'No wrong answer. New is a great place to start.',
    quick: [
      { label: 'New to it', patch: { fitness_level: 'beginner' } },
      { label: 'Some, on and off', patch: { fitness_level: 'some_experience' } },
      { label: 'Regularly for 2+ years', patch: { fitness_level: 'experienced' } },
      { label: '5+ years, or I compete', patch: { fitness_level: 'advanced' } },
    ],
  },
  injuries: {
    question: 'Anything that hurts, any old injuries, or a disability I should plan around?',
    hint: 'For example, "bad left knee, and my back gets sore."',
    quick: [{ label: 'No, nothing', patch: { injuries: [], disabilities: [] } }],
  },
  schedule: {
    question: 'How many days a week can you train, and for how long?',
    hint: 'For example, "three days, half an hour, in the morning."',
    quick: [
      { label: '2 days, 30 min', patch: { days_per_week: 2, minutes_per_session: 30 } },
      { label: '3 days, 30 min', patch: { days_per_week: 3, minutes_per_session: 30 } },
      { label: '3 days, 45 min', patch: { days_per_week: 3, minutes_per_session: 45 } },
      { label: '5 days, 45 min', patch: { days_per_week: 5, minutes_per_session: 45 } },
    ],
  },
  equipment: {
    question: 'What do you have to work out with?',
    hint: 'A gym, a few things at home, or nothing at all. All good.',
    quick: [
      { label: 'I go to a full gym', patch: { equipment: [...ALL_EQUIPMENT] } },
      { label: 'Just dumbbells', patch: { equipment: ['dumbbell'] } },
      { label: 'Nothing, just me', patch: { equipment: [] } },
    ],
  },
};

export function isAnswered(step: StepId, d: SetupDraft): boolean {
  switch (step) {
    case 'name': return d.name !== undefined;
    case 'goal': return !!d.goal && (d.goal !== 'specific_activity' || !!d.activity);
    case 'age': return d.age !== undefined;
    case 'size': return d.height_cm !== undefined && d.weight_kg !== undefined;
    case 'sex': return !!d.sex;
    case 'level': return !!d.fitness_level;
    case 'injuries': return d.injuries !== undefined;
    case 'schedule': return d.days_per_week !== undefined && d.minutes_per_session !== undefined;
    case 'equipment': return d.equipment !== undefined;
  }
}

/**
 * The next thing to ask, or null when it is time to review. Anything already
 * volunteered is skipped, except injuries: those are always asked about once,
 * because a missed one makes the plan unsafe rather than just less tailored.
 */
export function nextStep(d: SetupDraft, asked: readonly StepId[]): StepId | null {
  return STEP_ORDER.find((s) => !isAnswered(s, d) || (s === 'injuries' && !asked.includes('injuries'))) ?? null;
}

/** The question to put, narrowed when part of the answer is already in.
 *  `editing` is a change from the review, where the whole answer is open. */
export function questionFor(step: StepId, d: SetupDraft, editing = false): string {
  if (!isAnswered(step, d)) {
    if (step === 'goal' && d.goal === 'specific_activity') return 'Which sport or activity?';
    if (step === 'size' && d.height_cm !== undefined) return 'And what do you weigh? Say pounds or kilos.';
    if (step === 'size' && d.weight_kg !== undefined) return 'And how tall are you?';
    if (step === 'schedule' && d.days_per_week !== undefined) return 'And how many minutes each time?';
    if (step === 'schedule' && d.minutes_per_session !== undefined) return 'And how many days a week?';
  }
  if (step === 'injuries' && editing) return 'Tell me everything I should plan around.';
  if (step === 'injuries' && (d.injuries?.length || d.disabilities?.length)) {
    return 'Is there anything else that hurts, or that I should plan around?';
  }
  return STEPS[step].question;
}

/** Quick answers that still make sense for the question being asked. */
export function quickFor(step: StepId, d: SetupDraft, editing = false): QuickAnswer[] {
  if (step === 'goal' && d.goal === 'specific_activity' && !d.activity) return [];
  if (step === 'injuries' && editing) {
    return [{ label: 'Nothing. Clear this list', patch: { injuries: [], disabilities: [] } }];
  }
  if (step === 'injuries' && (d.injuries?.length || d.disabilities?.length)) {
    return [{ label: "No, that's everything", patch: { injuries: d.injuries ?? [], disabilities: d.disabilities ?? [] } }];
  }
  if (step === 'schedule' && d.days_per_week !== undefined && d.minutes_per_session === undefined) {
    return [15, 30, 45, 60].map((m) => ({ label: `${m} min`, patch: { minutes_per_session: m } }));
  }
  if (step === 'schedule' && d.minutes_per_session !== undefined && d.days_per_week === undefined) {
    return [2, 3, 4, 5].map((n) => ({ label: `${n} days`, patch: { days_per_week: n } }));
  }
  return STEPS[step].quick;
}

// ── Reading an answer ────────────────────────────────────────────────────────

/** The prompt that turns one spoken answer into JSON. */
export function buildExtractionPrompt(step: StepId, said: string, d: SetupDraft, editing = false): string {
  return `You turn what a new fitness-app user said into JSON. They may have used speech-to-text, so allow for misheard words. They were asked: "${questionFor(step, d, editing)}"

Already known: ${JSON.stringify({ goal: d.goal, activity: d.activity, injuries: d.injuries, disabilities: d.disabilities, equipment: d.equipment })}

They said: ${JSON.stringify(said.slice(0, 1200))}

Include ONLY keys they actually gave an answer for, even if it wasn't the question asked. Never guess, never fill in a typical value, never convert units.
- "name": first name
- "goal": build_muscle | lose_fat | specific_activity | rehab | general_fitness. Use specific_activity only for a named sport or activity.
- "activity": the sport or activity, if named
- "age": number
- "height": {"feet": n, "inches": n} or {"cm": n}
- "weight": {"value": n, "unit": "lbs" | "kg" | "stone" | null}. unit is null if they didn't say one. For "12 stone 4" use {"value": 12, "unit": "stone", "extra_lbs": 4}
- "sex": male | female, only if stated
- "fitness_level": beginner (new or long out of it) | some_experience (6 months to 2 years) | experienced (2-5 years, consistent) | advanced (5+ years or competes)
- "injuries": [{"body_part": "left knee", "severity": s}]. severity: active_pain if it hurts now, avoid if they can't or mustn't use it, cautious if old or minor, null if unclear. If they add to or correct the known list, return the FULL updated list. [] only if they clearly said none.
- "disabilities": same full-list rule. Use these ids where they fit, else a short phrase: ${Object.keys(DISABILITY_LABELS).join(', ')}
- "days_per_week": number
- "minutes_per_session": number
- "preferred_time": morning | lunch | evening | flexible
- "equipment": same full-list rule. Use these ids where they fit, else a short name: ${ALL_EQUIPMENT.join(', ')}. A commercial or full gym is ["full_gym"]. No equipment is [].

Respond with ONLY the JSON object. If nothing usable was said, respond {}.`;
}

const num = (v: unknown): number | undefined => {
  const n = typeof v === 'string' && v.trim() ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : undefined;
};
const inRange = (n: number | undefined, lo: number, hi: number) => (n !== undefined && n >= lo && n <= hi ? n : undefined);
const oneOf = <T extends string>(v: unknown, allowed: readonly T[]): T | undefined =>
  typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : undefined;
const text = (v: unknown, max: number): string | undefined => {
  if (typeof v !== 'string') return undefined;
  const t = v.trim().replace(/\s+/g, ' ').slice(0, max);
  return t || undefined;
};
const round1 = (n: number) => Math.round(n * 10) / 10;

const LBS_TO_KG = 0.45359237;

/** Checks and converts what the model heard. Anything out of range is dropped. */
export function coerceAnswer(raw: unknown): Partial<SetupDraft> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const r = raw as Record<string, any>;
  const out: Partial<SetupDraft> = {};

  const name = text(r.name, 40);
  if (name && !name.includes('@')) out.name = name;

  const goal = oneOf(r.goal, Object.keys(GOAL_LABELS) as GoalCategory[]);
  if (goal) out.goal = goal;
  const activity = text(r.activity, 60);
  if (activity) out.activity = activity;

  const age = inRange(num(r.age), 13, 100);
  if (age !== undefined) out.age = Math.round(age);

  if (r.height && typeof r.height === 'object') {
    const cm = num(r.height.cm);
    const feet = num(r.height.feet);
    const value = cm ?? (feet !== undefined ? (feet * 12 + (num(r.height.inches) ?? 0)) * 2.54 : undefined);
    const ok = inRange(value, 120, 230);
    if (ok !== undefined) {
      out.height_cm = round1(ok);
      out.height_unit = cm !== undefined ? 'cm' : 'ft';
    }
  }

  if (r.weight && typeof r.weight === 'object') {
    const value = num(r.weight.value);
    let unit = oneOf(r.weight.unit, ['lbs', 'kg', 'stone'] as const);
    // A bare "180" is pounds. A bare "75" could be either, so it is asked again.
    if (!unit && value !== undefined && value > 130) unit = 'lbs';
    if (value !== undefined && unit) {
      const kg =
        unit === 'kg' ? value
          : unit === 'lbs' ? value * LBS_TO_KG
            : (value * 14 + (num(r.weight.extra_lbs) ?? 0)) * LBS_TO_KG;
      const ok = inRange(kg, 30, 300);
      if (ok !== undefined) {
        out.weight_kg = round1(ok);
        out.weight_unit = unit === 'kg' ? 'kg' : 'lbs';
      }
    }
  }

  const sex = oneOf(r.sex, ['male', 'female'] as const);
  if (sex) out.sex = sex;
  const level = oneOf(r.fitness_level, Object.keys(LEVEL_LABELS) as FitnessLevel[]);
  if (level) out.fitness_level = level;

  if (Array.isArray(r.injuries)) {
    const byPart = new Map<string, InjurySeverity>();
    for (const item of r.injuries.slice(0, 12)) {
      const part = text(item?.body_part, 40);
      if (!part) continue;
      const severity = oneOf(item?.severity, Object.keys(SEVERITY_LABELS) as InjurySeverity[]) ?? 'cautious';
      for (const p of normalizeBodyParts(part.replace(/_/g, ' '))) byPart.set(p, severity);
    }
    // A list that was all noise is not the same as "no injuries".
    if (byPart.size > 0 || r.injuries.length === 0) {
      out.injuries = [...byPart].map(([body_part, severity]) => ({ body_part, severity }));
    }
  }
  if (Array.isArray(r.disabilities)) {
    out.disabilities = [...new Set(r.disabilities.map((x: unknown) => text(x, 80)).filter((x): x is string => !!x))].slice(0, 8);
  }

  const days = inRange(num(r.days_per_week), 1, 7);
  if (days !== undefined) out.days_per_week = Math.round(days);
  const minutes = inRange(num(r.minutes_per_session), 5, 180);
  if (minutes !== undefined) out.minutes_per_session = Math.min(90, Math.max(15, Math.round(minutes / 5) * 5));
  const time = oneOf(r.preferred_time, ['morning', 'lunch', 'evening', 'flexible'] as const);
  if (time) out.preferred_time = time;

  if (Array.isArray(r.equipment)) {
    const items = r.equipment.map((x: unknown) => text(x, 40)).filter((x): x is string => !!x);
    if (items.includes('full_gym')) {
      out.equipment = [...new Set([...ALL_EQUIPMENT, ...items.filter((x) => x !== 'full_gym')])];
    } else if (items.length > 0 || r.equipment.length === 0) {
      out.equipment = [...new Set(items)];
    }
  }
  return out;
}

/** Parses the model's reply. Never throws; junk reads as "nothing heard". */
export function parseExtraction(reply: string): Partial<SetupDraft> {
  const start = reply.indexOf('{');
  const end = reply.lastIndexOf('}');
  if (start === -1 || end <= start) return {};
  try {
    return coerceAnswer(JSON.parse(reply.slice(start, end + 1)));
  } catch {
    return {};
  }
}

const PLAIN_NO = /^(no|nope|nah|none|nothing|not really)([ ,.]+(no|nope|none|nothing|nothing else|not really|sir|ma'?am|thanks|thank you|i'?m (good|fine|okay|ok)|that'?s (it|all|everything)))*[.!]?$|^(that'?s (it|all|everything)|nothing else|i'?m (good|fine))[.!]?$/i;

/** Answers simple enough to read without a round trip. */
export function readLocally(step: StepId, said: string, d: SetupDraft = {}, editing = false): Partial<SetupDraft> | null {
  const t = said.trim();
  // "No" to "anything else?" keeps what is already known; it never clears it.
  if (step === 'injuries' && PLAIN_NO.test(t)) {
    return editing ? { injuries: [], disabilities: [] } : { injuries: d.injuries ?? [], disabilities: d.disabilities ?? [] };
  }
  if (step === 'age' && /^\d{1,3}$/.test(t)) {
    const patch = coerceAnswer({ age: Number(t) });
    return patch.age !== undefined ? patch : null;
  }
  return null;
}

/**
 * Folds an answer into the draft. Injuries and disabilities only ever grow
 * during the conversation: a reply that forgets one already mentioned must not
 * erase it. Removing one is a deliberate change from the review (`editing`).
 */
export function mergeDraft(d: SetupDraft, patch: Partial<SetupDraft>, editing = false): SetupDraft {
  const next = { ...d, ...patch };
  if (!editing && d.injuries && patch.injuries) {
    const heard = new Set(patch.injuries.map((i) => i.body_part));
    next.injuries = [...d.injuries.filter((i) => !heard.has(i.body_part)), ...patch.injuries];
  }
  if (!editing && d.disabilities && patch.disabilities) {
    next.disabilities = [...new Set([...d.disabilities, ...patch.disabilities])];
  }
  // A disability on its own answers the injuries question too.
  if (patch.disabilities?.length && next.injuries === undefined) next.injuries = [];
  if (patch.goal && patch.goal !== 'specific_activity') delete next.activity;
  // Naming a sport while being asked for one is enough; naming one alongside
  // another goal ("lose weight for hiking") must not override that goal.
  if (patch.activity && !next.goal) next.goal = 'specific_activity';
  return next;
}

// ── Saying it back ───────────────────────────────────────────────────────────

export function formatHeight(d: SetupDraft): string {
  if (d.height_cm === undefined) return '';
  if (d.height_unit === 'cm') return `${Math.round(d.height_cm)} cm`;
  const total = Math.round(d.height_cm / 2.54);
  return `${Math.floor(total / 12)}'${total % 12}"`;
}

export function formatWeight(d: SetupDraft): string {
  if (d.weight_kg === undefined) return '';
  return d.weight_unit === 'kg' ? `${round1(d.weight_kg)} kg` : `${Math.round(d.weight_kg / LBS_TO_KG)} lbs`;
}

const equipmentText = (list: string[]) => {
  if (list.length === 0) return 'No equipment';
  const full = ALL_EQUIPMENT.every((id) => list.includes(id));
  const names = list.filter((id) => !full || !EQUIPMENT_LABELS[id]).map((id) => EQUIPMENT_LABELS[id] ?? id);
  return (full ? ['Full gym', ...names] : names).join(', ');
};

export const disabilityText = (id: string) => DISABILITY_LABELS[id] ?? id;

export function describe(step: StepId, d: SetupDraft): string {
  switch (step) {
    case 'name': return d.name || 'Not given';
    case 'goal':
      return d.goal === 'specific_activity' && d.activity ? `Get better at ${d.activity}` : d.goal ? GOAL_LABELS[d.goal] : '';
    case 'age': return d.age !== undefined ? String(d.age) : '';
    case 'size': return [formatHeight(d), formatWeight(d)].filter(Boolean).join(', ');
    case 'sex': return d.sex === 'male' ? 'Man' : d.sex === 'female' ? 'Woman' : '';
    case 'level': return d.fitness_level ? LEVEL_LABELS[d.fitness_level] : '';
    case 'injuries': {
      const all = [...(d.injuries ?? []).map((i) => humanizeBodyPart(i.body_part)), ...(d.disabilities ?? []).map(disabilityText)];
      return all.length ? all.join(', ') : 'Nothing to plan around';
    }
    case 'schedule':
      return [
        d.days_per_week !== undefined ? `${d.days_per_week} ${d.days_per_week === 1 ? 'day' : 'days'} a week` : '',
        d.minutes_per_session !== undefined ? `${d.minutes_per_session} min` : '',
        d.preferred_time ? TIME_LABELS[d.preferred_time] : '',
      ].filter(Boolean).join(', ');
    case 'equipment': return equipmentText(d.equipment ?? []);
  }
}

/** Review order. Injuries lead: they are the answer that matters most to get
 *  right, and must not sit below the fold of the confirm button. */
export const REVIEW_ORDER: StepId[] = ['injuries', ...STEP_ORDER.filter((s) => s !== 'injuries')];

export const REVIEW_LABELS: Record<StepId, string> = {
  name: 'Name',
  goal: 'Goal',
  age: 'Age',
  size: 'Height and weight',
  sex: 'Plan for',
  level: 'Experience',
  injuries: 'Plan around',
  schedule: 'Schedule',
  equipment: 'Equipment',
};

/** "Got it. 5'8", 180 lbs." Says back everything that changed, so a
 *  mishearing is caught on the spot and not only at the review. */
export function acknowledge(before: SetupDraft, after: SetupDraft): string {
  const changed = STEP_ORDER.filter((s) => {
    const now = describe(s, after);
    return now && now !== describe(s, before) && !(s === 'name' && !after.name)
      && !(s === 'equipment' && after.equipment === undefined) && !(s === 'injuries' && after.injuries === undefined);
  });
  // "Nothing" and "no equipment" read the same before and after, but were answered.
  if (before.equipment === undefined && after.equipment?.length === 0 && !changed.includes('equipment')) changed.push('equipment');
  if (changed.length === 1 && changed[0] === 'name') return `Good to meet you, ${after.name}.`;
  if (changed.length === 0) return 'Got it.';
  const line = (s: StepId) => {
    if (s === 'age') return `Age ${after.age}`;
    if (s === 'injuries' && (after.injuries?.length || after.disabilities?.length)) return `I'll plan around: ${describe(s, after)}`;
    return describe(s, after);
  };
  return `Got it. ${changed.map(line).join('. ')}.`;
}

/** How a line should be read aloud: `5'8", 180 lbs` is for eyes only. */
export function spoken(line: string): string {
  return line
    .replace(/(\d+)'(\d+)"/g, '$1 foot $2')
    .replace(/\blbs\b/g, 'pounds')
    .replace(/\bkg\b/g, 'kilos')
    .replace(/(\d) min\b/g, '$1 minutes')
    .replace(/ & /g, ' and ')
    // "Ryz" is said like "rise"; text-to-speech reads the spelling as "rizz".
    .replace(/\bRyz\b/g, 'Rise');
}

/** Line under the card when an answer could not be used. */
export function missedLine(step: StepId, misses: number): string {
  if (misses >= 2) {
    return quickCount(step) > 0
      ? "Sorry, I'm still not getting that. Tap one of the answers below, or type it."
      : "Sorry, I'm still not getting that. Try typing it in the box below.";
  }
  if (step === 'size') return "Sorry, I didn't catch that. Say your weight with pounds or kilos after it.";
  return "Sorry, I didn't catch that. Can you say it another way?";
}
const quickCount = (step: StepId) => STEPS[step].quick.length;

// ── Saving ───────────────────────────────────────────────────────────────────

export interface SetupResult {
  profile: Partial<UserProfile>;
  injuries: Injury[];
  disabilities: string[];
  schedule: SchedulePrefs;
  goals: Goal[];
  equipment: string[];
}

/** The confirmed draft in the shapes profileStore keeps, or null if incomplete. */
export function toProfile(d: SetupDraft, newId: () => string): SetupResult | null {
  if (STEP_ORDER.some((s) => !isAnswered(s, d))) return null;
  return {
    profile: {
      name: d.name ?? '',
      age: d.age!,
      height_cm: d.height_cm!,
      weight_kg: d.weight_kg!,
      weight_unit: d.weight_unit ?? 'lbs',
      sex: d.sex!,
      fitness_level: d.fitness_level!,
    },
    injuries: d.injuries!.map((i) => ({ id: newId(), ...i })),
    disabilities: d.disabilities ?? [],
    schedule: {
      days_per_week: d.days_per_week!,
      minutes_per_session: d.minutes_per_session!,
      preferred_time: d.preferred_time ?? 'flexible',
    },
    // Four weeks is the typed form's default and the free plan's limit.
    goals: [{ id: newId(), category: d.goal!, specific_activity: d.goal === 'specific_activity' ? d.activity : undefined, target_weeks: 4 }],
    equipment: d.equipment!,
  };
}
