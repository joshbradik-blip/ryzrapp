# Companion art — generation guide

The companion needs **54 stills** and **36 clips**: three characters, six
stages each, three expressions each, with a looping clip for two of the three
expressions.

|  | per character | total |
|---|---|---|
| Stills (`.png`) | 18 | **54** |
| Clips (`.mp4`), `calm` + `fired` only | 12 | **36** |

Nothing is all-or-nothing. The app resolves **clip → still → procedural pet**
for each key independently, so you can ship one character, or one stage of one
character, and everything else keeps working. Start with Flow (the default
character) and the middle stages — those are what most users see first.

Every file lands in the public Supabase `exercise-media` bucket:

```
exercise-media/companion/{character}-{stage}-{expression}.png
exercise-media/companion/{character}-{stage}-{expression}.mp4
```

`character` ∈ `brawler | runner | flow`
`stage` ∈ `egg | hatchling | cub | scrapper | beast | titan`
`expression` ∈ `fired | calm | rest`  (clips: `fired`, `calm`)

e.g. `companion/flow-beast-fired.mp4`, `companion/brawler-titan-rest.png`.

---

## Hard requirements

These are not style notes. Break one and the asset looks broken in the app,
not merely different.

### Stills

1. **Transparent background. PNG.** The stills are drawn over the tile colour
   and the dim overlay sits on top of them. A baked background shows as a
   lighter rectangle inside the tile.
2. **Square, 1:1.** Rendered at 84px (Today card) and 132px (Profile hero).
   Generate at **512 × 512** — enough for a 2x 132px hero with headroom, small
   enough to stay a fast first paint.
3. **Identical framing within a character.** `resizeMode: 'contain'` does not
   re-centre anything. If the cub is centred and the beast sits low-left, the
   creature appears to jump around the tile as it grows. Same centre, same
   baseline, same margin, for all 18 of a character's files.
4. **No drop shadow, no ground shadow, no reflection, no vignette.** All of
   them need a background to fall on. On transparency they become grey smears
   that the dim overlay then darkens into mud.
5. **Fill the frame per the stage table below**, not per your eye. Growth is
   the whole feature; it has to be legible at 84px.
6. **No text, no UI, no frame, no pedestal, no base.**

### Clips

Clips are the one place the rules invert, so read this twice.

1. **Opaque, generated on flat `#0E0E0E`.** Cross-platform alpha video is
   not reliable — iOS wants HEVC-with-alpha, Android wants VP9 in WebM — so
   clips do not attempt it. The app's tile is a moonlit gradient, not
   `#0E0E0E`, but do not prompt for the gradient: generate on flat
   `#0E0E0E`, which models do reliably, and `scripts/rebake-avatar-clips.py`
   bakes the real tile in afterwards (see `docs/avatar.md`). A noisy or
   off-colour background is what breaks the rebake.
2. **H.264 MP4, square, 512 × 512, no audio.** Muted and looping in the app.
3. **Seamless loop, 2–4 seconds.** First and last frame identical. A visible
   cut is a flicker every few seconds on the user's home tab.
4. **The creature stays put.** `resizeMode: COVER` crops to fill — motion
   should be breathing, a tail flick, a blink, an ember drift. Do not let it
   walk, lunge out of frame, or change scale.
5. **No camera move, no push-in, no parallax, no background animation.**
6. **Match the still exactly.** Same pose, same framing, same palette. The
   clip and the still are the same creature, and the app can swap between them
   mid-session (Reduce Motion, leaving the tab) without a visible change.

### Shared art direction

```
Stylised 3D character render, Pixar-adjacent but simpler and chunkier.
Soft matte surfaces, gentle rim light from upper left, no harsh specular
highlights. Limited palette: charcoal-to-ash body with ember-orange accents
(#FF6B22). Friendly, readable silhouette. Three-quarter front view, facing
slightly left, eye level. Centred, full body in frame, generous even margin.
```

The creature is **not** a dragon, not a Pokémon, not a mascot in a costume.
Think "small invented animal made of banked coals".

---

## Stages are tiers, not sizes

Each stage is a **distinct creature** in the same lineage — new limbs, new
proportions, new features — not the previous one scaled up. That is what makes
a stage-up feel like a reward rather than a zoom.

| Stage | id | Frame fill | Silhouette brief |
|---|---|---|---|
| 0 | `egg` | ~45% | An egg. No limbs, no face. Hairline ember cracks. |
| 1 | `hatchling` | ~50% | Head dominates the body. Oversized eyes, stubby limbs, no neck. |
| 2 | `cub` | ~60% | Proportions even out. Four legs, visible tail, small ears. |
| 3 | `scrapper` | ~70% | Lean and upright. Longer limbs, defined tail, alert ears. |
| 4 | `beast` | ~85% | Heavy and powerful. Broad chest, mane or crest, thick tail. |
| 5 | `titan` | ~95% | Fills the tile. Horns or crown, armoured plates, trailing embers. |

The fill percentages are the growth curve made visible. Hold them.

---

## The three characters

Same ladder, three lineages. They are **cosmetic only** — stage thresholds,
vitality and mood are identical for all three (`CHARACTERS` in
`src/lib/avatar.ts` carries nothing but names and copy). A user can switch at
any time and keeps every bit of progress, so the three sets have to feel like
peers, not tiers. Do not make Brawler read as the "advanced" one.

### Brawler — *"Heavy, plated, built to move weight."*

Bull-adjacent. Wide stance, low centre of gravity, blunt snout, stone-like
plates over the shoulders and back. Reads as dense. Warm coal-grey with deep
ember seams between the plates.

| Stage | Name | Form |
|---|---|---|
| 0 | Molten Egg | Thick-shelled, almost geological. Wide base, sits flat. |
| 1 | Calfling | Big blunt head, tiny hooves, stubby horn buds. |
| 2 | Bullock | Four sturdy legs, broad chest, short curved horns. |
| 3 | Bruiser | Upright, heavy shoulders, plated forearms, cropped tail. |
| 4 | Juggernaut | Massive shoulder plates, thick neck, glowing seams. |
| 5 | Colossus | Armoured slab of a creature, full horn crown, molten fissures. |

### Runner — *"Lean and tireless, built for distance."*

Deer- and greyhound-adjacent. Long legs, narrow chest, high head carriage,
light on its feet. Reads as quick. Cooler ash-grey with bright thin ember
striping along the flanks.

| Stage | Name | Form |
|---|---|---|
| 0 | Swift Egg | Narrow, tall, slightly tapered. Fine ember hairlines. |
| 1 | Pupling | Long wobbly legs under a small body. Oversized ears. |
| 2 | Whelp | Slender four-legged form, long thin tail, tall ears. |
| 3 | Courser | Deep chest, long legs, swept-back crest, plumed tail. |
| 4 | Strider | Tall and athletic, antler-like crest, ember trail at the heels. |
| 5 | Tempest | Elongated, wind-swept mane, hooves wreathed in ember, blur-light. |

### Flow — *"Quick and supple, built to bend."*

Fox- and cat-adjacent — this is the lineage the procedural fallback
(`RyzrPet`) already draws, so it is the one to generate first: you can compare
side by side. Soft rounded forms, bushy tapered tail, large pointed ears.
Charcoal with a bright ember tail-flame.

| Stage | Name | Form |
|---|---|---|
| 0 | Ember Egg | Rounded, warm, soft ember glow through the shell. |
| 1 | Hatchling | Round head, huge eyes, tiny paws, one wisp of tail flame. |
| 2 | Ember Cub | Four paws, bushy tail tipped with flame, pointed ears. |
| 3 | Scrapper | Lithe, longer legs, full flame tail, tufted ears. |
| 4 | Beast | Broad-shouldered, thick mane, double flame tail. |
| 5 | Titan | Crowned horns, flowing mane, embers rising from the shoulders. |

---

## The three expressions

Three images cover five moods; `glow` separates the pairs that share one by
brightness alone (see `expressionForMood()` in `src/lib/avatar.ts`). So the
expressions have to be clearly distinct from each other — brightness is doing
the rest of the work.

| Expression | Moods | Clip? | Brief |
|---|---|---|---|
| `fired` | `fired_up` (trained today) | yes | Eyes wide and bright, mouth open in a grin, chest up, ears forward, ember accents at their brightest, tail flame tall. Pleased and ready. |
| `calm` | `new`, `happy`, `content` | yes | Eyes open, neutral-pleasant. Relaxed, settled stance. Ember accents normal. The baseline — generate this one first. |
| `rest` | `sleepy`, `cold` | **no** | **Eyes closed.** Head lowered, body curled or slumped, ears back or drooping, ember accents at their dimmest, tail flame a bare wisp. Asleep, not sad. |

`rest` is deliberately a still. The creature is asleep and darkened; a loop
there costs a third of the clips and adds nothing. It is also why `rest` needs
**closed eyes** rather than a tinted `calm` face — darkening a wide-awake grin
reads as a rendering bug, not as neglect.

### Clip motion by expression

| Expression | Motion |
|---|---|
| `calm` | Slow breathing, 3s loop. One slow blink. Tail sways a few degrees. Embers drift up and fade. |
| `fired` | Quicker breathing, 2s loop. Tail flicks. Ears twitch. Embers pop and rise faster. Maybe one small bounce — but the feet stay planted. |

---

## Composing a prompt

Every prompt is the same four blocks. Do not improvise around them; the
consistency between 54 files is the whole difficulty.

```
[shared art direction]  +  [character lineage]  +  [stage form]  +  [expression]
+  [transparent background, no shadow, square, centred, full body, no text]
```

Worked example — `flow-beast-fired.png`:

> Stylised 3D character render, Pixar-adjacent but simpler and chunkier. Soft
> matte surfaces, gentle rim light from upper left, no harsh speculars.
> Limited palette: charcoal body with ember-orange accents. Three-quarter
> front view, facing slightly left, eye level.
>
> A small invented fox-like creature made of banked coals. Soft rounded forms,
> large pointed ears, bushy tapered tail.
>
> Powerful adult form: broad shoulders, thick mane around the neck, heavy
> double tail each tipped with flame. Fills about 85% of the frame.
>
> Eyes wide and bright, mouth open in a pleased grin, chest lifted, ears
> forward. Ember accents at their brightest; tail flames tall and vivid.
>
> Fully transparent background. No shadow, no ground plane, no reflection, no
> vignette. Square 1:1 composition, creature centred with even margin, full
> body in frame. No text, no frame, no pedestal.

And its clip, `flow-beast-fired.mp4` — same prompt with the background and
motion clauses swapped:

> …Solid flat `#0E0E0E` background, filling the frame edge to edge. Seamless
> 2-second loop, first and last frame identical. The creature breathes
> quickly, flicks its tail, twitches one ear; embers pop and rise. Feet stay
> planted, no scale change, no camera movement, static camera.

---

## Generation order

Consistency across a set comes from **reference chaining**, not from careful
prompting. Each image is generated from the previous one as a reference, so
the palette, the line weight and the material follow along.

Per character:

1. **`{character}-cub-calm`** first. It is the most legible form — four legs,
   plain expression, mid-size — so it is the easiest to judge and the best
   reference for everything else. Iterate here until it is right, then do not
   touch it.
2. From that one: `scrapper-calm`, then `beast-calm`, then `titan-calm`
   (growing up the ladder, each chained from the one below).
3. From `cub-calm` again: `hatchling-calm`, then `egg` (shrinking down). The
   egg has no face, so it is really a palette and material match.
4. Then all six `fired`, each chained from the **same stage's** `calm` — not
   from another stage's `fired`. Same creature, different face.
5. Then all six `rest`, chained from the same stage's `calm` the same way.
6. Then the 12 clips, each from its own still as the first frame. Image-to-
   video keeps the creature identical; text-to-video will not.

That is 18 stills and 12 clips per character. Finish Flow end to end and look
at it in the app before starting Brawler — a systematic problem found on file
3 is much cheaper than on file 54.

### Model notes

- Stills need transparency, so use a model that supports an explicit
  transparent background (`background: transparent`). Check availability
  before committing to a model: catalogs move, and a model that can only fake
  transparency with a checkerboard or a flat colour is no use here.
- Clips are opaque and short, which is the easy case. Image-to-video from the
  matching still, 2–4s, square, static camera.
- Whatever model you pick, keep the **seed and the reference pinned** across a
  character's set. Re-rolling freely is how you end up with 18 cousins instead
  of one creature.

---

## Normalising what the model gives you

Image models are reliably bad at three of the requirements above and fine at
the rest, so rather than fight them in the prompt, fix them mechanically:

```bash
python3 scripts/normalise-avatar-media.py ~/Downloads/companion --check
```

```bash
python3 scripts/normalise-avatar-media.py ~/Downloads/companion -o normalised
```

It removes the background (flood-filled in from the edges, so white eye
glints and pale fur survive — a colour key punches holes through the face;
enclosed gaps such as the inside of a curled tail are cleared too, as long as
they are bigger than an eye glint),
trims to the creature, rescales it to its stage's fill percentage, and
centres it on a transparent square canvas. Name the file for its key —
`flow-cub-calm.png` — and the stage comes from the name; an unrecognised name
is skipped loudly rather than framed wrong silently.

**This means aspect ratio and framing stop mattering for stills.** Generate at
whatever shape the model is happiest with. What still matters is a cleanly
separable background and no shadow or ground plane — a cast shadow becomes a
grey smear in the alpha, and a ground plane merges with the creature's feet.

A model that *paints* a checkerboard instead of writing an alpha channel is
handled too; that is a very common failure and it is indistinguishable from
real transparency by eye.

Clips go through the same command and are padded to square on the tile
colour, with audio stripped and H.264 out. Padding, not recentring — the
script does not track a creature frame by frame — so clips do still want
square-ish framing and the right background. `--check` warns when a clip's
corner pixel is far from `#0E0E0E`.

Then re-bake the normalised clips onto the moonlit tile before uploading:

```bash
python3 scripts/rebake-avatar-clips.py normalised -o rebaked
```

The uploader sends clips to `companion/moonlit/` and refuses a clip whose
corner is not the moonlit tile, so a clip that skipped this step cannot go
live.

## Uploading

The quickest route is straight from the normaliser's output folder: no
manifest, no URLs. Name each file for its key, exactly as the normaliser
writes it:

```bash
node scripts/upload-avatar-media.mjs --dir normalised --check
```

```bash
node scripts/upload-avatar-media.mjs --dir normalised
```

`--dir` refuses any still that is not a 512 × 512 PNG with alpha, which catches
a raw download that skipped the normaliser.

Alternatively, fill the manifest:

Fill the URLs (or local paths, relative to the repo root) into
`scripts/avatar-media.json` — it already holds all 54 keys,
with a `video` slot on the 36 that take a clip:

```json
{
  "flow-beast-fired": { "image": "https://…/still.png", "video": "https://…/loop.mp4" },
  "flow-beast-rest":  { "image": "https://…/still.png" }
}
```

Leave a URL empty to skip it. Then:

```bash
node scripts/upload-avatar-media.mjs --check
```

```bash
node scripts/upload-avatar-media.mjs
```

`--check` validates every key and reports how much of the set is filled
without uploading anything. Run it first — a typo'd key is the one failure the
app cannot show you: the file uploads to a path nothing reads, and the
creature silently stays procedural. The script rejects unknown keys and a
`video` on a `rest` key, and needs `SUPABASE_SERVICE_ROLE_KEY` in `.env`
(Supabase dashboard → Settings → API → `service_role`). That key is a secret
and must never be committed.

The character, stage and expression lists in the script are hardcoded, and a
drift test in `src/lib/avatar.test.ts` asserts they still match
`src/lib/avatar.ts`. Add a character or a stage in one place and
`npm run test:avatar` fails until the other follows.

---

## QA checklist

Per file:

- [ ] Still: transparent background. Open it over white — no grey box, no
      fringe, no shadow remnant.
- [ ] Clip as generated: background is flat `#0E0E0E`, edge to edge. After
      the rebake: no dark halo or pale speckles on the creature (check a
      titan — its crevices are the closest to the old background).
- [ ] Square, 512 × 512.
- [ ] `rest` has **closed** eyes.
- [ ] Clip loops seamlessly — watch it cycle three times without spotting the
      cut.

Per character set:

- [ ] Flip through the six `calm` stills in order: the creature should grow,
      not jump around the frame or change species.
- [ ] Each stage's three expressions are plainly the same individual.
- [ ] Each clip is indistinguishable from its still on the first frame.

In the app:

- [ ] On the Today card at 84px, the stage is still readable. If the titan's
      horns are mush at that size, the silhouette is too busy.
- [ ] On the Profile hero at 132px, no soft edges or upscaling artefacts.
- [ ] A `cold` creature (glow 0.28) is clearly dimmed but still legible — the
      overlay is 55% of `Colors.background` (`#0B0F1A`) at the extreme.
- [ ] Switch characters in the picker: all three read as peers at the same
      stage, with no "best" one.
