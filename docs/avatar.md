# The companion (avatar)

A creature that grows with how consistently the user shows up. Every distinct
day the app is opened earns vitality; every distinct day with a logged workout
earns four times as much. Vitality drives the creature up a six-stage ladder,
from an egg to a titan. The user picks one of three creatures to grow; all
three climb the same ladder.

Free for everyone — it is a retention feature, not a premium one.

## The rules

**A couple of missed days only tire it.** Days since the last *workout* set a
mood, and the mood sets a `glow` from 1 down to 0.28: content at 2 days,
tired (eyes closed) from 3, cold from 7. A dim creature closes its eyes and
breathes more slowly. One workout restores it to full.

**Two full weeks away cost a stage**, like real fitness. On the 14th day
without a workout, and every 14 days after that, it slips back to the start of
the stage below (`SLIP_AFTER_DAYS`). It never goes below an empty egg, and a
workout on the 14th day prevents the slip. Vitality is replayed from history
day by day in `computeAvatar`, so it is still fully derived: nothing is
stored that could drift. (Until December 2026 vitality never went down; the
product owner chose real stakes after seeing the app.)

The slip is never a surprise:
- From 3 days away the companion card counts down ("Slips back to Hatchling
  in 4 days"), and after a slip it says what happened once.
- Companion reminders (`src/lib/buddyReminders.ts`, scheduled by
  `useBuddyReminders`) fire at 6pm only after a missed day, at most one a day,
  wording that follows the mood and the countdown, ending on the slip day.
  On a day a reminder covers, the generic streak nudge is skipped. Off switch:
  Profile → Your buddy → Reminders from your buddy.
- The rule only applies from the day an install first runs a version that
  has it (`slipsSince` in `avatarStore`), so nobody loses a stage for a break
  taken before it existed. A truncated history (the 500-row fetch limit) can
  also never cause a slip before its oldest loaded row.

Known gap: the home screen widget dims on its own but does not shrink while
the app stays closed; it shows the lower stage the next time the app opens.

Mood deliberately reads workout recency and **not** app opens. Opening the app
is cheap; if it fed the mood, someone could keep a bright, happy creature
while never training again.

## The numbers

| | |
|---|---|
| Open day | +2 vitality |
| Workout day | +8 vitality (the open-day award plus 6) |

A workout day counts as an open day whether or not the visit was recorded —
you cannot log a session without opening the app, and on a fresh install the
backfilled history would otherwise be worth less than it was.

| Stage | Name | Vitality |
|---|---|---|
| 0 | Ember Egg | 0 |
| 1 | Hatchling | 8 |
| 2 | Ember Cub | 30 |
| 3 | Scrapper | 80 |
| 4 | Beast | 160 |
| 5 | Titan | 300 |

Those are **Flow's** stage names, the default character. Each character names
its own six stages (`CHARACTERS` in `src/lib/avatar.ts`), so stage 4 is a
Beast, a Juggernaut or a Strider depending on the choice. Read the name from
`avatar.stageName`, never from `STAGES` directly — `STAGES[i].name` is only
the fallback.

Tuned against a user who opens the app daily and trains four times a week —
38 vitality a week:

- the first workout hatches the egg **the same day**
- Ember Cub by the end of week 1
- Scrapper in weeks 2–3
- Beast around week 5
- Titan around week 9

Someone who only ever opens the app earns 14 a week and takes over a month to
reach Cub. That gap between showing up and training is the point.

The egg only hatches on the **first workout**: opening the app earns
vitality, but `computeAvatar` keeps a user with no workouts at stage 0.

## Moods (`src/lib/avatarMood.ts`)

Six moods plus a **recovering** variant (`sleepy` art at glow 0.7 with a
"resting, not neglected" line). First rule that matches wins:

| # | Rule | Mood |
|---|---|---|
| 0 | no completed workouts | `new` (egg) |
| 1 | wearable says poor night / low recovery | `sleepy`, recovering — beats a workout today; the line credits the session |
| 2 | workout today | `fired_up` (a wake-up moment if it ends a 3+ day break) |
| 3 | hard session yesterday | `sleepy`, recovering |
| 4 | 7+ days off | `cold` |
| 5 | 3–6 days off | `sleepy` |
| 6 | streak of 3+ ending yesterday | `fired_up` (with a wearable: only after a good night, else `happy`) |
| 7 | last workout yesterday | `happy` |
| 8 | last workout 2 days ago | `content` |

- **Days off skip planned rest days**, judged against the weekly target:
  onboarding's days per week, or 3 for Quick Start. A day off is planned
  rest while that (Monday-anchored) week can still hit the target.
- **Hard session**: felt rating ≥ 4 (1–5, 5 hardest), or duration ≥ 1.5× the
  30-day median.
- **Wearable night**: sleep ≥ 420 min good, < 360 poor, < 60 ignored. HRV
  within 10% of the 14-day mean good, 15%+ below poor. Resting HR at or under
  the mean good, 5+ bpm over poor. HRV/RHR need 7 days of baseline first.
- **Copy**: 4–6 lines per variant, rotated by day; never count missed days,
  under 60 chars. Sleep numbers only appear in the reason chip.
- **Nudge**: recovering, sleepy and cold moods set `nudge`
  (`lighter`/`short`), and the Today session card offers a mobility or the
  shortest program.

Every threshold is a tunable in `app_config.avatar_mood_rules` (JSON,
validated by `parseMoodRules`, cached in AsyncStorage, defaults in
`DEFAULT_MOOD_RULES`) — retune with no build. The model is pure TS and pinned
by `src/lib/avatarMood.test.ts` (`npm run test:avatar`).

Known gap: the home screen widget's native mood ladder still counts plain
calendar days — no rest-day skip and no recovering variant.

## Name, milestones and moments

- **First-open pop-up** (`CompanionIntro`): pick a character, name it (max
  length from the rules; skipping keeps the character's name). Users who
  already trained hatch inside the pop-up afterwards. Rename from the sheet.
- **Milestones** at 1, 10, 25, 50, 100 lifetime workouts: hatch, gear,
  outfit, sport, signature (adds an aura). Never taken away, layered on the
  six stages. All looks are free. Gear art is optional overlays at
  `companion/gear/{character}-{stage}-{gear}.png` (transparent, same canvas
  as the stills).
- **Stage-up clips**: 15 play-once clips (5 per character) at
  `companion/{clipFolder}/{character}-{from}-to-{to}.mp4`, played by
  `CompanionMoment`. Missing clip → the stage-up banner, as before.
- **Launch screen card** (`HomeScreen`, above Daily Workout; moved from the
  workout screen Dec 2026): name, mood line, reason chip, streak (the old streak pill
  folded in). Tap → `CompanionSheet` (mood, why, streak, next milestone, the
  "let your companion see how you slept" ask with a 30-day cooldown after a
  decline). Waits for history before drawing, and holds celebrations until the
  launch screen is in view.
- **Analytics** (`funnel_events`): `avatar_intro_shown`, `avatar_named`,
  `avatar_hatched`, `avatar_mood_shown` (once a day per variant),
  `avatar_milestone_unlocked`, `avatar_health_prompt_shown`/`_accepted`.

## Where the code lives

| File | Role |
|---|---|
| `src/lib/avatar.ts` | The whole model. Pure TS — no React, no RN, no I/O. |
| `src/lib/avatar.test.ts` | Pins the ladder and both rules. `npm run test:avatar` |
| `src/store/avatarStore.ts` | Owns the open-day keys; `useAvatar()` composes them with history. |
| `src/lib/avatarMedia.ts` | The media URL convention. Pure TS. |
| `src/components/avatar/CompanionArt.tsx` | What the user sees: clip → still → procedural pet. |
| `src/components/avatar/RyzrPet.tsx` | The procedural fallback creature (`react-native-svg`). |
| `src/components/avatar/usePetMotion.ts` | The shared breathing hook; owns Reduce Motion. |
| `src/components/avatar/AvatarCard.tsx` | The launch-screen card, including stage-up banners. |
| `src/components/avatar/CompanionPicker.tsx` | The character sheet, opened from the Profile hero. |
| `src/lib/avatarMood.ts` | Mood rules, rest days, wearable night, milestones. Pure TS. |
| `src/components/avatar/CompanionIntro.tsx` | First-open pick + name (+ hatch for existing users). |
| `src/components/avatar/CompanionSheet.tsx` | Tap-through sheet: mood, streak, milestones, health ask, rename. |
| `src/components/avatar/CompanionMoment.tsx` | Play-once stage-up clip. |

Workout days are **not** stored. They are derived from `historyStore`, which
is already the synced source of truth, so the creature can never drift from
the user's real training log and it rebuilds itself after a reinstall as soon
as history loads.

The chosen character is stored alongside the open days. It is cosmetic only
— the thresholds, the vitality maths and the mood are identical for all three
— so switching keeps every bit of progress, which is what the picker's copy
promises.

Open days are local-only, in AsyncStorage under `ryzr-avatar`, capped at the
most recent 730. Nothing here touches the network, so the feature ships over
OTA with no migration.

## The art

The companion is **generated art with a procedural fallback**, resolved per
asset from the public Supabase `exercise-media` bucket under a `companion/`
prefix:

```
exercise-media/companion/{character}-{stage}-{expression}.png   still
exercise-media/companion/{character}-{stage}-{expression}.mp4   loop
```

Three characters x six stages x three expressions is **54 stills**. `calm` and
`fired` also take a looping clip, so **36 clips**; `rest` is a still only,
because the creature is asleep and a loop there buys nothing.

Five moods share three expressions, because a dimmed creature needs closed
eyes: tinting a wide-awake grinning face cooler reads as a rendering bug, not
as sadness. `glow` separates the pairs that share art (happy from content,
sleepy from cold) by brightness, which is the one thing an overlay does
convincingly. `expressionForMood()` owns that mapping and is tested.

Every file is optional, **per character, stage and expression** — not
all-or-nothing. `CompanionArt` remembers *which* asset failed, so a missing
`flow-titan-rest.png` does not push `flow-titan-fired.mp4` to the fallback
too. Art can be uploaded one character or one stage at a time with no app
release.

Prompts, the composition recipe, the generation order that keeps a character
consistent and the QA checklist: `docs/avatar-image-prompts.md`.
`scripts/normalise-avatar-media.py` takes generated art to what the app needs
— background stripped to real alpha, creature trimmed, rescaled to its
stage's fill percentage and centred on a square canvas — so aspect ratio and
framing do not have to be fought for in the prompt. Upload with
`scripts/avatar-media.json` + `node scripts/upload-avatar-media.mjs`
(`--check` validates keys and reports coverage without uploading).

### The tile, and why stills and clips disagree about transparency

Everything renders inside a fixed square alcove: the **moonlit tile**, a cool
radial spotlight from above (slate `#5B6C8E` → `#2E3850` → `#161B28`), drawn
by `CompanionTileBackground`. The creature is charcoal; on the original flat
`#0E0E0E` tile it disappeared, so the tile is lit and blue to put light and a
complementary colour behind it.

The gradient is specified once, in `src/constants/companionTile.json`, and
read by the app (`CompanionTile` in `theme.ts`), by
`scripts/rebake-avatar-clips.py` and by the uploader. The two widgets copy
it by hand (Swift and RemoteViews cannot read JSON).

- **Stills must be transparent.** They are drawn over the tile and the dim
  overlay sits on top of them.
- **Clips must be opaque, with the tile baked in.** Cross-platform alpha
  video is not reliable — iOS wants HEVC-with-alpha, Android VP9-in-WebM — so
  clips do not attempt it. An opaque clip whose background matches the tile
  disappears into it, which is also why the tile is always square: a clip is
  square, and a gradient stretched to another shape would not match it.

Clips are **generated on flat `#0E0E0E`** (what video models do reliably)
and then re-baked onto the tile:

```bash
python3 scripts/rebake-avatar-clips.py --download -o rebaked
node scripts/upload-avatar-media.mjs --dir rebaked --check
node scripts/upload-avatar-media.mjs --dir rebaked
```

The rebake flood-fills the old background in from the edges, clears enclosed
gaps (between legs, inside a curled tail) at a much stricter tolerance so the
creature's own dark crevices survive, and un-mixes the anti-aliased outline.
About 18s a clip.

Re-baked clips live in their own folder, `companion/{clipFolder}/` (now
`moonlit`), while stills stay at `companion/`. App versions from before the
moonlit tile keep reading the black-tile clips at the top level, so an update
to the art never paints a slate square into an old app's black tile. Change
the gradient and you bump `clipFolder`, re-run the rebake and upload; the
uploader refuses a local clip whose corner is not the current tile.

The alcove is what lets clip, still and procedural pet live together: all
three sit on the same tile, so swapping between them mid-session (Reduce
Motion toggled, the tab blurred) is invisible. It is a published contract
with the art, not a theme token to taste.

Two more things `CompanionArt` is careful about:

- **Reduce Motion stops the clip, not just the breathing.** A looping video is
  the larger of the two motions. `usePetMotion`'s `moving` gates both.
- **The clip stops when the screen is not focused** (`useIsFocused`), so a
  video is not decoding behind four other tabs.

### The fallback: `RyzrPet`

A procedural `react-native-svg` creature, drawn entirely in code. It shipped
first, before any art existed, and it stays as the fallback: it needs no
files, scales to any size, and takes its colours from `Colors`. Nothing can
make the companion render as an empty box.

It draws **one lineage** — the fox-like Flow shape — for all three characters.
A Brawler with no art falls back to a Flow-looking pet, which is why Flow is
the character to generate art for first, and why the picker previews are worth
a look once real art exists.

Both creatures share `usePetMotion` so they breathe identically and both
respect Reduce Motion.

Two things in `RyzrPet` are easy to break:

- **Gradient ids must stay unique per instance.** SVG ids are document-global.
  Two pets sharing an id both resolve `url(#...)` to whichever mounted first,
  so every creature renders in the first one's colours and the dimming
  silently stops working. `useId` provides the suffix.
- **The stage-up banner is driven by local state**, not by
  `stage.index > seenStage`. Marking the stage seen is what stops the banner
  returning next launch, but it also makes that comparison false immediately —
  read directly, the banner flashes for one frame and disappears.
- **The breathing scale belongs to the creature, not to the tile.** Wrap the
  alcove in the animated view instead of its contents and the background and
  rounded corners pulse with it — the box breathes, not the animal. Clips are
  excluded from the scale entirely: they carry their own motion, and scaling
  one on top reads as a wobble.

## Not built yet

- **Art still to make — planned for 31 Dec 2026, when Higgsfield credits
  reset.** The 12 growth clips (`hatchling-to-cub` through `beast-to-titan`,
  per character; ~18 credits each on Seedance 2.0, 4s) and the 72 gear
  overlays (~1 credit each on Seedream 4.5; do Flow's 24 first and check the
  alignment). The 3 `egg-to-hatchling` clips exist. Until the rest are
  uploaded, a stage-up shows the banner. **Gear is switched off** until then
  (`showGear: false`, the default in `avatarMood.ts`): only the hatch
  milestone exists, so there are no overlays, no aura, no "Unlocked" banner
  and no Unlocks list in the sheet. Once the 72 overlays are uploaded, set
  `"showGear": true` in `app_config.avatar_mood_rules` — no build; users who
  already passed a milestone get its unlock banner once.
  Recipe for a growth clip (how the hatch clips were made, 14 Dec): Seedance
  2.0, 4s, 720p, 1:1, no audio, with the two stages' `fired` Seedream jobs as
  `start_image`/`end_image` and the prompt keeping the plain light background
  throughout; scale to 512, then `scripts/key-stage-clips.py` (not the rebake:
  shell fragments enclose background it cannot reach) → check start, burst
  and end frames → uploader.
- No Supabase sync. Open days live only on the device, so a reinstall loses
  them (workout days survive, via history). If the feature earns its keep,
  `openDays` is the one field worth moving to a table — and per the migration
  rule in `CLAUDE.md`, that migration must grant the Data API roles.
- The name, like the character, is local-only.
- The procedural fallback has no per-character variants, so an un-generated
  Brawler or Runner looks like a Flow.
- The chosen character is local-only too, so it does not follow the user to a
  new device — it resets to `flow`.
- No image prefetching. Art loads on first view and is then cached by the
  platform image cache; the procedural pet covers the gap.
- No remote kill switch. Add an `app_config` flag if it needs one.
- Day rollover is only picked up at launch, not while the app sits open across
  midnight.
