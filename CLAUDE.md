# RYZR — Claude Code Instructions

## Project overview
RYZR is a React Native + Expo workout app with AI-generated training plans, a Form Coach that reviews recorded video clips, social features, and an in-app store.

## Tech stack
- **Framework**: React Native + Expo SDK 54
- **Language**: TypeScript (strict)
- **Navigation**: React Navigation v7 (native stack + bottom tabs)
- **State**: Zustand (stores in `src/store/`)
- **Backend**: Supabase (auth + postgres + storage) — see `src/lib/supabase.ts`
- **Styling**: Inline StyleSheet objects (dark theme, no NativeWind classes in JSX yet)
- **AI**: Anthropic Claude API — `claude-sonnet-4-6` for plans, `claude-haiku-4-5-20251001` for form feedback
- **Form Coach**: recorded video review (`VideoFormReviewScreen`) — the user records or picks a 2–20s clip and submits it to `services/form-review/` (hosted separately, URL in `EXPO_PUBLIC_FORM_REVIEW_URL`), five exercises only. **Not live**: the old live camera `FormCoachScreen` is retired and unregistered; never link it again. The server reuses the pose rules in `src/lib/pose/` (pure TS, `npm run test:pose`; server tests `npm run test:review`). Remote off switch: `app_config.form_coach_enabled`. See `docs/form-coach.md`.
- **Subscriptions**: RevenueCat (`react-native-purchases`) — configure keys in `src/store/subscriptionStore.ts`
- **Camera**: `expo-camera`
- **Voice**: `expo-speech` (TTS, on-device) + `expo-speech-recognition` (STT, on-device, native module — requires a new native build to ship, does NOT work via EAS Update/OTA)

## Code conventions
- All screens live in `src/screens/<tab>/ScreenName.tsx`
- All navigation types in `src/types/index.ts`
- Color tokens in `src/constants/theme.ts` — always use `Colors.*`/`Gradients.*`, never hardcode hex values
- Shared UI primitives in `src/components/ui/`: `GradientButton` (primary CTAs), `StatTile`, `SectionLabel` (small monospaced uppercase labels), `TabIcon` (the custom tab glyphs). Compose these on new screens for consistency.
- Fonts: `Fonts.*` in `theme.ts` — Archivo (regular/medium/bold/black) for words and numbers, JetBrains Mono for data labels. Loaded in `App.tsx` from per-weight `@expo-google-fonts/*` imports (ships over OTA). Each weight is its own family: use `fontFamily: Fonts.black`, never `fontWeight` with a custom font (Android cannot synthesise weights).
- Exercise library in `src/constants/exercises.ts` — 30 exercises, add more here
- Exercise demo art: in the public Supabase `exercise-media` bucket, resolved by convention — looping clip `exercise-media/{id}.mp4` → step pictures `exercise-media/steps/{key}_step_{n}.jpg` (one per written cue, `StepPictures`; key is the id, or the name in snake_case for ExerciseDB entries; step 1 must exist, a missing later step shows step 1 again) → still `exercise-media/{id}.png` → branded fallback (see `src/lib/exerciseMedia.ts` + `ExerciseHero`). All optional; missing media degrades gracefully. Generation prompts in `docs/exercise-image-prompts.md`.
- Never hardcode API keys — use `process.env.EXPO_PUBLIC_*` and `.env` (see `.env.example`)

## Supabase migrations
- **Every migration that creates a table in `public` must grant access in the same migration.** From 2026-10-30 Supabase no longer auto-grants the Data API roles on new tables, so a table created without grants is invisible to supabase-js, PostgREST and GraphQL — the client gets `permission denied`, not an empty result. Existing tables keep the grants they already have; this only bites new ones.
  ```sql
  grant select                         on public.your_table to anon;
  grant select, insert, update, delete on public.your_table to authenticated;
  grant select, insert, update, delete on public.your_table to service_role;
  ```
  Narrow it where the table warrants it — a config table nobody writes from the app wants `select` only for `anon`/`authenticated`. Grants are not a substitute for RLS: they say which roles may reach the table at all, RLS policies say which rows.
- This matters most when the whole schema is rebuilt — a preview branch, a second project, `supabase db reset`. Every table comes back from the migrations, so a migration missing its grants takes that environment's table down with it, not just the newest one.

## Premium vs free
- **Free**: manual workout logging, exercise library, basic progress/streak
- **Premium**: AI workout generation, Form Coach video review, advanced charts, plan regeneration
- Gate premium features by checking `useSubscriptionStore().isPremium`

## Store products
- Subscription: Monthly + Annual + Founder Lifetime via RevenueCat (live prices from RC; constants in `subscriptionStore.ts`)
- Gear tab: Amazon affiliate storefront (no in-app programs)
- Post-workout "Refuel" card (`src/components/workout/RefuelCard.tsx`) below the Done button on `WorkoutCompleteScreen`: rotates through the `Recovery & Fuel` rows of `gear_products` — each workout starts on the next product, and it cross-fades every 7s while on screen (off under Reduce Motion). Shown to all users
- Today tab pop-up (`src/components/store/FeaturedGearPopup.tsx`, on `HomeScreen`): a different active `gear_products` row each day, in Store order and looping, starting from `FIRST_POPUP_ASIN` in `src/lib/gear.ts`; at most once a day, all users, never on the day of the companion intro. Remote off switch: `app_config.today_gear_popup_enabled` = false. Hand-made Associates links go in `AFFILIATE_LINKS` there and are used wherever that product appears
- Predesigned workout programs: focused sections (Flexibility, Balance, Strength, ...) backed by the Supabase `workout_programs` + `workout_program_exercises` tables (`src/lib/programs.ts`). Add/retune/retire a program in the Table Editor — no build, no OTA. `exercise_id` resolves against `src/constants/exercises.ts`; ids an installed build doesn't know are skipped, and a program left with no resolvable exercises is dropped rather than shown empty. `programToWorkout()` turns one into a `Workout` the normal session flow runs. Free for everyone; the `is_premium` column exists but nothing reads it
- Ads: one AdMob interstitial after Done on a completed workout, free users only, none in the first 3 workouts, never mid-session (`src/lib/ads.ts`). Remote off switch: `app_config.post_workout_ads_enabled`. Native module — needs a new build, not OTA. Real AdMob App IDs are in `app.json`; the interstitial ad unit IDs are constants in `src/lib/ads.ts` (dev builds always use Google's test ads). Setup notes and remaining store steps: `docs/admob-setup.md`

## Companion avatar
- A creature on the launch screen (`HomeScreen`) and Profile hero that grows with consistency: +2 vitality per distinct day the app is opened, +8 per distinct day with a logged workout, across six stages (Flow's names: Ember Egg → Hatchling → Ember Cub → Scrapper → Beast → Titan). Free for everyone.
- **A few missed days tire it; two full weeks cost a stage.** Time away dims the creature (closed eyes, slower) via a `glow` value, tired from 3 days. On the 14th day without a workout (and every 14 after) it slips to the start of the stage below, never below an empty egg; vitality is replayed day by day in `computeAvatar`. The rule starts per install (`slipsSince`), so old breaks don't count. Mood reads workout recency only — opening the app must not keep it bright. Pinned by `npm run test:avatar`. Companion reminders (`src/lib/buddyReminders.ts`) fire after a missed day, max one a day, toggle in Profile.
- **Moods and milestones** (`src/lib/avatarMood.ts`, pure TS, in `npm run test:avatar`): egg until the first workout; then a fixed precedence — poor night/low recovery from a wearable → recovering (glow 0.7), workout today → fired up, hard session yesterday → recovering, 7+ days off → cold, 3–6 → sleepy, 3+ streak → fired up, yesterday → happy, 2 days → content. Days off skip planned rest days against the weekly target (onboarding days/week, 3 for Quick Start). Lines never count missed days. Every threshold is tunable in `app_config.avatar_mood_rules` (no build). Milestones at 1/10/25/50/100 lifetime workouts add gear overlays (`companion/gear/…`), never taken away — hidden (only the hatch counts) until `showGear: true` is set in `app_config.avatar_mood_rules`, which waits on the gear art; stage-ups play `companion/{clipFolder}/{c}-{from}-to-{to}.mp4` once, banner if missing. First open shows `CompanionIntro` (pick + name, hatch for existing users); tapping the launch-screen card opens `CompanionSheet` (rename, streak, milestones, sleep-permission ask). Name is `avatar.name`, saved with the account's setup. Full notes: `docs/avatar.md`
- Model is pure TS in `src/lib/avatar.ts` (no RN imports, like `pose`/`usageCost`). `src/store/avatarStore.ts` owns only the open-day keys in AsyncStorage; workout days are derived from `historyStore` so the creature can't drift from real training history. Saved with the account's setup (`docs/account-setup.md`).
- Three characters to choose from — Brawler / Runner / Flow (`CHARACTERS` in `avatar.ts`, default `flow`), picked on the welcome screen (`IntroScreen`, before sign-up) and in Profile (`CompanionPicker`, shared `CharacterChoices`). New users finish onboarding on `BuddySetupScreen` (add widget — one tap on Android via `requestPinWidget`, numbered steps on iPhone, where apps can't add widgets — then reminders); Profile → Your buddy reopens it. **Cosmetic only**: same thresholds, same maths, only the six stage names differ, so switching keeps all progress. Read the stage name from `avatar.stageName`, never `STAGES[i].name`.
- Art: 54 stills + 36 clips (3 characters × 6 stages × 3 expressions — `fired`/`calm`/`rest`; `calm` and `fired` also get a loop, `rest` is a still because the creature is asleep) in the public Supabase `exercise-media` bucket as `companion/{character}-{stage}-{expression}.{png|mp4}`, resolved by convention in `src/lib/avatarMedia.ts`. `CompanionArt` resolves clip → still → procedural pet per asset, so every file is optional and a 404 on one key never condemns another. Generated art goes through `scripts/normalise-avatar-media.py` first (strips the background to real alpha, trims, rescales to the stage's fill %, centres on a square canvas — so framing and aspect ratio need not be prompt-perfect). Prompts, composition recipe and QA: `docs/avatar-image-prompts.md`; upload via `scripts/avatar-media.json` + `node scripts/upload-avatar-media.mjs` (`--check` validates keys and reports coverage first).
- Everything renders in a fixed **square moonlit tile** (a slate radial spotlight, `CompanionTileBackground`), specified once in `src/constants/companionTile.json`, and that gradient is a contract with the art: **stills must be transparent PNGs** (they sit over the tile under a dim overlay) but **clips must be opaque with the tile baked in**, because cross-platform alpha video isn't reliable. Clips are generated on flat `#0E0E0E`, then `scripts/rebake-avatar-clips.py` bakes the tile in; they live at `companion/{clipFolder}/{key}.mp4` (`moonlit`) so older app versions keep their black-tile clips at `companion/`. Changing the gradient means bumping `clipFolder`, re-running the rebake and re-uploading (the uploader refuses clips whose corner isn't the current tile).
- Fallback is procedural `react-native-svg` in `src/components/avatar/RyzrPet.tsx`. Its gradient ids must stay unique per instance (`useId`) — SVG ids are document-global and a shared id makes every pet render in the first one's colours. It draws the Flow shape for all three characters, so generate Flow's art first. Full notes: `docs/avatar.md`
- Home screen widget (iOS small+medium, Android 2x2+4x2), free, tap opens `ryzr://today`. The app writes a snapshot (`src/lib/avatarWidget.ts`: stills + last workout day + the mood ladder) so the widget dims on its own while the app is closed; stills only, never clips. iOS is SwiftUI in `targets/avatar-widget/` (`@bacons/apple-targets`, App Group `group.com.ryzr.app`), Android is `src/widgets/` (`react-native-android-widget`). Native: needs a new build, not OTA. Full notes: `docs/avatar-widget.md`

## Switching to a new OTA update
- `src/lib/appUpdates.ts` checks for an update when the app returns to the foreground (at most every 10 minutes) and restarts into a downloaded one on return, but only where nothing can be lost: the launch screen after 30s away, other tab roots after 30 minutes, never during a workout. Rules are pure TS in `src/lib/appUpdateRules.ts` (`npm run test:updates`), keyed on route names — a screen not listed there is never restarted, so renaming a tab route means updating the list

## Setup saved to the account
- Profile, injuries, plan and companion are saved to `user_setup` (one private row per account) by `src/store/setupSync.ts`; rules are pure TS in `src/lib/accountSetup.ts` (`npm run test:account`). Any new setup field must be added to `Setup`/`toSaved`/`fromSaved` there or it won't follow the user to a new phone. Never let a setup reach a different account, or make someone with a setup on the phone wait for the network. Full notes: `docs/account-setup.md`

## Coach Ryz guided setup
- `GuidedSetupScreen` asks one question at a time, aloud and on screen; the user talks, taps or types, then confirms everything before it is saved. Same fields and same `GeneratingPlan` as the typed form. Logic is pure TS in `src/lib/guidedSetup.ts` (`npm run test:setup`); its ids must match the typed screens (the test checks). Haiku reads answers (`readSetupAnswer`, feature `guided_setup`) but only reports what it heard: conversion, range checks and matching happen in code
- **Injuries are safety-critical**: always asked even if volunteered, never shrink during the conversation, removable only from the review. Remote off switch: `app_config.guided_setup_enabled` = false. Full notes: `docs/guided-setup.md`

## Cost telemetry
- Every Claude call writes a row to the Supabase `api_usage` table via `logUsage()` in `src/lib/usage.ts`, called from the `callAnthropic`/`callWorkoutCoach` choke points in `src/lib/anthropic.ts`. Each call site passes a stable `feature` label — renaming one splits its history. Cost maths lives in `src/lib/usageCost.ts` (pure TS, no imports, `npm run test:usage`); `PRICING` there is hardcoded and must be kept in step with published rates. Queries to read it: `docs/api-cost.md`

## Setup checklist (first run)
1. Copy `.env.example` → `.env` and fill in your keys
2. Create a Supabase project at supabase.com, paste URL + anon key
3. Create a RevenueCat project, add iOS/Android API keys to `src/store/subscriptionStore.ts`
4. Get an Anthropic API key from console.anthropic.com (for production: wrap in a Supabase Edge Function)
5. Run `npm start` and scan with Expo Go

## Current state
- All screens built and wired up
- Auth flow: companion welcome (meet the buddies, pick one) → Sign Up / Login
- Returning user on a new phone: `RestoreSetupScreen` finds their saved setup and skips onboarding
- Onboarding: plan choice → Coach Ryz guided setup (`GuidedSetupScreen`, the main path; talk, tap or type), the typed 5-step form, or Quick Start → AI plan generation → buddy setup (widget + reminders, first time only) → Main tabs
- Launch screen (`HomeScreen`, first screen of the Today tab): companion avatar card (carries the streak), large tile per destination
- Today workout screen: recovery-readiness card (wearable HRV/RHR/sleep → `src/lib/readiness.ts`), injury-risk card (`src/lib/injuryRisk.ts`), workout card, real stat tiles, session tracking, rest timer, form coach, AI coach chat with voice input/output (`CoachChatSheet.tsx`)
- Progress tab: training volume card, muscle-group heatmap, calendar heatmap, strength chart, PRs, body weight
- Store tab: Premium subscription cards + Amazon gear storefront
- Profile tab: companion avatar as the hero (tap to swap character), real stats, settings, regenerate plan, sign out
- (Social removed in 1.0.8 — to be rebuilt once the user base grows)

## Design language
- **Night Track** — deep navy: background `#0B0F1A`, surface `#141A2A`, borders `#2A3550`
- **Accent**: ember orange `#FF6B22` for the one thing to act on (gradients via `Gradients.primary`/`Gradients.ember`); ice blue `Colors.ice` (`#7CC4FF`) for information (coach, links) — never a CTA
- **Typography**: Archivo Black for headings and big numbers (32px+ in-workout), JetBrains Mono for data labels ("SAT 13.12 · WK01 D03", "3×12")
- **Layout**: Today and Profile use rounded bento cells (radius 24) on navy; Today's session card is the single solid-ember block
- Minimum touch targets: 44px
