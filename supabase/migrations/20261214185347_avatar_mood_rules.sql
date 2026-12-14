-- Tunable thresholds for the companion's mood (src/lib/avatarMood.ts).
-- The app compiles the same values in as defaults; any key here overrides
-- one, and a missing, mistyped or out-of-range key keeps its default. Edit in
-- the Table Editor: no build, no OTA. Read by initMoodRules() in avatarStore.
-- No grants needed: app_config already exists and keeps its own.
insert into public.app_config (key, value) values (
  'avatar_mood_rules',
  '{
    "streakFiredUpDays": 3,
    "sleepyFromDays": 3,
    "coldFromDays": 7,
    "recoveringGlow": 0.7,
    "hardFeltRating": 4,
    "hardDurationMultiple": 1.5,
    "hardMedianWindowDays": 30,
    "hardMedianMinSessions": 3,
    "quickStartDaysPerWeek": 3,
    "goodSleepMinutes": 420,
    "poorSleepMinutes": 360,
    "unreliableSleepMinutes": 60,
    "hrvGoodWithinPct": 10,
    "hrvPoorBelowPct": 15,
    "restingHrPoorAboveBpm": 5,
    "baselineDays": 14,
    "baselineMinDays": 7,
    "milestones": [1, 10, 25, 50, 100],
    "nameMaxLength": 20,
    "healthPromptCooldownDays": 30
  }'::jsonb
)
on conflict (key) do nothing;
