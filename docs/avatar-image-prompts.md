# RYZR Companion — Image Prompts

18 images: six evolution stages × three expressions. Drop the URLs into
`scripts/avatar-media.json`, run `node scripts/upload-avatar-media.mjs`, done.
No app release — the app resolves each image by convention and falls back to
the procedural pet for anything missing, so you can ship one stage at a time.

```
exercise-media/companion/{stage}-{expression}.png
```

Stages: `egg` `hatchling` `cub` `scrapper` `beast` `titan`
Expressions: `fired` `calm` `rest`

---

## Hard requirements

**Transparent background. This one is not negotiable.** The companion is drawn
on two different backdrops — the Today card is `#1A1A1A` and the Profile hero
is `#0A0A0A`. Any baked-in background, including a "black" one, shows as a
visible rectangle on at least one of them. Export PNG with real alpha.

**Square 1:1**, 1024×1024 or larger. The app renders it with `resizeMode:
contain`, so a non-square image letterboxes itself smaller than it should be.

**Identical framing across the three expressions of a stage.** The app swaps
one image for another in place, with no transition. If the creature's scale or
baseline moves between `calm` and `rest`, it looks like a glitch rather than a
mood. Same feet line, same margins, same distance from camera — only the pose,
the face and the flames change.

**Scale grows with stage, not with mood.** Growth is carried by how much of
the frame the creature fills:

| Stage | Fills roughly | Baseline |
|---|---|---|
| `egg` | 55% of frame height | centred, sitting |
| `hatchling` | 60% | feet at ~85% down |
| `cub` | 70% | feet at ~85% down |
| `scrapper` | 80% | feet at ~88% down |
| `beast` | 88% | feet at ~90% down |
| `titan` | 95% | feet at ~92% down |

**No drop shadow.** A grey contact shadow on alpha looks like dirt on a dark
card. A soft semi-transparent *ember glow pool* under the feet is welcome —
that is light, not shadow.

No text, no watermark, no UI, no props, no ground plane.

---

## Which model

Worth checking before you spend a batch: the Higgsfield connector's catalog
currently lists **Seedream 5.5**, not 4.5, and does **not** tag it as
unlimited. The image models it does tag unlimited are GPT Image 2.6, GPT
Image 2, Nano Banana 2.1, Nano Banana Pro and Soul 2.0. Your web UI may well
differ from what the connector reports — confirm there.

Either of these does the job:

- **Seedream 5.5** (`seedream_5_5`) — supports `background: transparent`, PNG
  out, up to 10 reference images, and the catalog describes its purpose as
  character sheets and edits that keep everything untargeted unchanged. That
  is exactly this job. Use it if it is unlimited for you.
- **GPT Image 2.6** (`gpt_image_2_6`) — tagged unlimited, `background:
  transparent`, `output_format: png`, up to 16 reference images, 4k. The safe
  fallback.

Avoid Nano Banana 2.1 here despite it being unlimited and good at cartoon
characters: it exposes no transparent-background option.

Settings: `background: transparent`, `output_format: png`, `aspect_ratio: 1:1`,
`resolution: 2k`.

---

## Consistency recipe

The whole set has to look like one creature's life, not 18 unrelated drawings.
Generate in this order and never from text alone after step 1:

1. **Generate `cub-calm` first**, from the prompt below. The cub is the
   midpoint of the line — it fixes the palette, the eye shape, the flame
   language and the material. Iterate here until it is genuinely right. Every
   other image inherits from it, so time spent here is multiplied by 18.
2. **Generate the other two cub expressions** with `cub-calm` as a reference
   image, changing only pose and face.
3. **Generate each remaining stage's `calm`** with `cub-calm` as a reference,
   plus the previous stage's `calm` once you have it — so `scrapper-calm`
   references `cub-calm` and `beast-calm` references `scrapper-calm`. This
   keeps the line continuous.
4. **Generate each stage's `fired` and `rest`** referencing that stage's own
   `calm`. Never generate an expression from a different stage's art.

Keep a fixed `seed` where the model offers one. Re-roll a bad image rather
than rewording the prompt — a reworded prompt drifts the character.

---

## Shared style block

Include this verbatim in every prompt.

> **STYLE:** Stylized 3D-rendered creature mascot, chunky mobile-game
> proportions, large expressive eyes. Body is matte obsidian-black rock with
> molten ember-orange light (#FF6B22) glowing from the cracks between the
> plates. Flames are warm orange fading to pale gold, stylized and simplified,
> not photoreal fire. Soft ember rim light from the upper right. Fully
> transparent background, no ground plane, no drop shadow. Creature centred,
> square 1:1, clean silhouette readable at 84 pixels. No text, no watermark.

The silhouette line matters: this is displayed at **84px** on the Today card.
Anything fussier than a bold shape disappears.

---

## The evolution line

Six distinct forms, not one creature scaled up. Each should read as a clear
step up from the last at a glance.

---

### 0. Ember Egg

An obsidian-black egg, slightly tapered, veined with molten orange cracks,
resting in a small bed of glowing embers. No face.

- **`egg-fired.png`** — STYLE. An obsidian-black egg veined with molten orange cracks, sitting in a bed of embers. The cracks blaze bright hot orange, a few embers lifting off the shell, the egg rocking very slightly as if something inside just moved.
- **`egg-calm.png`** — STYLE. An obsidian-black egg veined with molten orange cracks, sitting in a bed of embers. The cracks glow a steady warm orange. Still, intact, waiting.
- **`egg-rest.png`** — STYLE. An obsidian-black egg sitting in a bed of grey, spent embers. The cracks have dimmed almost to dark, only the faintest orange left deep inside, a thin wisp of smoke rising. Cold and dormant, not broken.

---

### 1. Hatchling

A tiny fire kit, barely out of the shell. Oversized round head, huge eyes,
stubby legs, a single small flame tuft for a tail. Palm-sized and clumsy.

- **`hatchling-fired.png`** — STYLE. A tiny newly hatched ember kit with an oversized round head and huge bright eyes, standing on stubby legs, mouth open in a delighted squeak, its small flame tail tuft flaring upward, body glowing hot.
- **`hatchling-calm.png`** — STYLE. A tiny newly hatched ember kit with an oversized round head and huge eyes, sitting upright on stubby legs, alert and curious, a small steady flame tuft for a tail.
- **`hatchling-rest.png`** — STYLE. A tiny newly hatched ember kit curled into a ball, eyes closed, head tucked against its body, flame tail tuft reduced to a dim smoulder. Dark and cooled, sleeping.

---

### 2. Cub — **generate this stage first**

A fox-like fire cub on four legs. Lean, quick, bushy flame tail, small pointed
ear tufts. The anchor for the whole set.

- **`cub-calm.png`** — STYLE. A fox-like ember cub standing on four legs, lean and alert, pointed ear tufts, a bushy flame tail curling up behind it, calm steady orange glow in the cracks of its obsidian body, looking straight ahead with an even, friendly expression.
- **`cub-fired.png`** — STYLE. A fox-like ember cub standing on four legs, chest forward and head raised in a triumphant grin, eyes bright, its bushy flame tail flared tall and burning hot, cracks across its body blazing orange, sparks lifting around it.
- **`cub-rest.png`** — STYLE. A fox-like ember cub curled up asleep on the ground, nose tucked under its bushy flame tail, eyes closed, flames low and smoky, the orange in its cracks faded to a deep dull red.

---

### 3. Scrapper

An adolescent. Taller, standing more upright on its hind legs, a scruffy flame
mane running from neck down the spine, one ear notched, visibly stronger
forelimbs. Scrappy, not yet powerful.

- **`scrapper-fired.png`** — STYLE. An adolescent ember creature reared up on its hind legs, forelimbs raised, grinning fiercely with bright eyes, scruffy flame mane down its neck and spine blazing, one ear notched from a scrap, cracks across its body burning hot orange.
- **`scrapper-calm.png`** — STYLE. An adolescent ember creature standing upright on its hind legs, weight settled, scruffy flame mane down its neck and spine burning steadily, one ear notched, looking ahead with a level confident expression.
- **`scrapper-rest.png`** — STYLE. An adolescent ember creature sitting slumped with its head lowered and eyes closed, scruffy mane guttered down to a low smoulder, the glow in its cracks faded to dull red, thin smoke rising from its shoulders.

---

### 4. Beast

Powerful and broad-chested, standing upright. Two curved obsidian horns, a
full flame mane, thick plated limbs with wide molten seams. Clearly dangerous.

- **`beast-fired.png`** — STYLE. A powerful broad-chested ember beast standing upright, two curved obsidian horns, full flame mane roaring upward, head thrown back mid-roar, thick plated limbs with wide molten seams blazing orange, embers streaming off its shoulders.
- **`beast-calm.png`** — STYLE. A powerful broad-chested ember beast standing upright and still, two curved obsidian horns, full flame mane burning steadily, thick plated limbs with glowing molten seams, watching ahead with a calm, heavy gaze.
- **`beast-rest.png`** — STYLE. A powerful broad-chested ember beast seated with shoulders dropped and eyes closed, horns lowered, its mane burned down to embers, the molten seams in its plating faded to dark red, smoke curling from its back.

---

### 5. Titan

The final form. Massive, heavily armoured obsidian plating with deep molten
seams, a crown of fire, long curved horns, embers orbiting it. Heroic stance.

- **`titan-fired.png`** — STYLE. A massive ember titan in a heroic stance, heavily armoured obsidian plating with deep molten seams blazing white-hot orange, long curved horns, a crown of fire burning above its head, embers orbiting it, arms wide and head raised in triumph.
- **`titan-calm.png`** — STYLE. A massive ember titan standing squarely at rest, heavily armoured obsidian plating with deep molten seams glowing steadily, long curved horns, a crown of fire burning calmly above its head, a few embers drifting around it, gaze level and composed.
- **`titan-rest.png`** — STYLE. A massive ember titan standing with its head bowed and eyes closed, armoured plating gone dark grey, the molten seams dimmed to faint red lines, its fire crown reduced to a low smoulder, embers around it burned out and grey.

---

## Upload

1. Put each generated image's URL into `scripts/avatar-media.json` under its
   `{stage}-{expression}` key.
2. Dry run: `node scripts/upload-avatar-media.mjs --check` — validates the keys
   and lists what is still missing. It uploads nothing.
3. Upload: `node scripts/upload-avatar-media.mjs` (needs
   `SUPABASE_SERVICE_ROLE_KEY` in `.env`).

A typo'd key is the one failure that is silent in the app — the file uploads
to a path nothing reads and the creature just stays procedural. `--check`
catches it.

## Before you call the set done

- Open each PNG over `#1A1A1A` **and** over `#0A0A0A`. Any visible rectangle
  means the alpha is wrong.
- Flip between a stage's three expressions at 84px. The creature must not
  jump, resize or shift its baseline.
- Look at the six `calm` images in stage order. It should read as one animal
  growing up, and each step should be obviously bigger or more formidable than
  the last.
- Check `rest` really reads as dimmed and asleep at 84px. It carries the
  "it misses you" half of the feature on its own — the app only darkens it
  further, it cannot fake a closed eye.
