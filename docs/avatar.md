# The companion (avatar)

A creature that grows with how consistently the user shows up. Every distinct
day the app is opened earns vitality; every distinct day with a logged workout
earns four times as much. Vitality drives the creature up a six-stage ladder,
from an egg to a titan.

Free for everyone — it is a retention feature, not a premium one.

## The two rules

**Vitality never goes down.** It is summed from history every time it is read:
there is no decay term and no subtraction anywhere in `src/lib/avatar.ts`. A
user who disappears for three months comes back to exactly the creature they
left. Shrinking it was considered and rejected — losing weeks of visible
progress is one of the fastest ways to turn a retention feature into an
uninstall.

**Absence shows in mood, not size.** Days since the last *workout* set a mood,
and the mood sets a `glow` from 1 down to 0.28. A dim creature loses its ember
colour towards ash, shrinks its tail flame, closes its eyes and breathes more
slowly. One workout restores it to full. All of the urgency of decay, none of
the loss.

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

Tuned against a user who opens the app daily and trains four times a week —
38 vitality a week:

- the first workout hatches the egg **the same day**
- Ember Cub by the end of week 1
- Scrapper in weeks 2–3
- Beast around week 5
- Titan around week 9

Someone who only ever opens the app earns 14 a week and takes over a month to
reach Cub. That gap between showing up and training is the point.

| Mood | Days since workout | Glow |
|---|---|---|
| `new` | never trained | 0.82 |
| `fired_up` | 0 | 1.0 |
| `happy` | 1 | 0.92 |
| `content` | 2–3 | 0.78 |
| `sleepy` | 4–6 | 0.5 |
| `cold` | 7+ | 0.28 |

## Where the code lives

| File | Role |
|---|---|
| `src/lib/avatar.ts` | The whole model. Pure TS — no React, no RN, no I/O. |
| `src/lib/avatar.test.ts` | Pins the ladder and both rules. `npm run test:avatar` |
| `src/store/avatarStore.ts` | Owns the open-day keys; `useAvatar()` composes them with history. |
| `src/components/avatar/RyzrPet.tsx` | The creature, drawn with `react-native-svg`. |
| `src/components/avatar/AvatarCard.tsx` | The Today-tab card, including stage-up banners. |

Workout days are **not** stored. They are derived from `historyStore`, which
is already the synced source of truth, so the creature can never drift from
the user's real training log and it rebuilds itself after a reinstall as soon
as history loads.

Open days are local-only, in AsyncStorage under `ryzr-avatar`, capped at the
most recent 730. Nothing here touches the network, so the feature ships over
OTA with no migration.

## The art

The companion is **generated art with a procedural fallback**.

`CompanionArt` resolves a PNG per stage and expression from the public
Supabase `exercise-media` bucket under a `companion/` prefix:

```
exercise-media/companion/{stageId}-{expression}.png
```

Six stages times three expressions — `fired`, `calm`, `rest` — is 18 files.
Five moods share three images because a dimmed creature needs closed eyes:
tinting a wide-awake grinning face cooler reads as a rendering bug, not as
sadness. `glow` separates the pairs that share art (happy from content,
sleepy from cold) by brightness, which is the one thing a tint does
convincingly. `expressionForMood()` owns that mapping and is tested.

Every file is optional, **per stage and expression** — not all-or-nothing.
`CompanionArt` remembers *which* image failed, so a missing `titan-rest.png`
does not push `titan-fired.png` to the fallback too. Art can be uploaded one
stage at a time with no app release.

Prompts, the generation order that keeps the character consistent, and the
model notes: `docs/avatar-image-prompts.md`. Upload with
`scripts/avatar-media.json` + `node scripts/upload-avatar-media.mjs`
(`--check` validates keys without uploading).

**Transparency is a hard requirement.** The companion is drawn on
`#1A1A1A` on the Today card and `#0A0A0A` on the Profile hero. Any baked-in
background shows as a rectangle on at least one of them.

### The fallback: `RyzrPet`

A procedural `react-native-svg` creature, drawn entirely in code. It shipped
first, before any art existed, and it stays as the fallback: it needs no
files, scales to any size, and takes its colours from `Colors`. Nothing can
make the companion render as an empty box.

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

## Not built yet

- No Supabase sync. Open days live only on the device, so a reinstall loses
  them (workout days survive, via history). If the feature earns its keep,
  `openDays` is the one field worth moving to a table — and per the migration
  rule in `CLAUDE.md`, that migration must grant the Data API roles.
- No naming. Users cannot name the creature.
- No image prefetching. Art loads on first view and is then cached by the
  platform image cache; the procedural pet covers the gap.
- No remote kill switch. Add an `app_config` flag if it needs one.
- Day rollover is only picked up at launch, not while the app sits open across
  midnight.
