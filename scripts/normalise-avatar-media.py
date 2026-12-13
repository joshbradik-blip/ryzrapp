#!/usr/bin/env python3
"""Normalise generated companion art to what the app actually needs.

Image models are bad at three of the companion's requirements and good at the
rest, so rather than fight them in the prompt, fix them mechanically here:

  * square frame               - models drift to 16:9 or 3:4
  * real transparency          - models often *paint* a checkerboard instead
  * consistent size and centre - the growth curve across stages is the whole
                                 feature, and it only reads if every stage is
                                 framed to the same rule

What it does NOT do is touch the creature. It removes the background, finds
the creature, scales it to the fill percentage its stage is supposed to have,
and centres it on a square canvas.

Usage:
    python3 scripts/normalise-avatar-media.py IN [-o OUT] [--size 512]
    python3 scripts/normalise-avatar-media.py IN --check

IN is a file or a directory. Files are matched by name: a file called
`flow-cub-calm.png` is recognised as the cub, and gets the cub's fill. A name
the convention does not recognise is reported and skipped, because guessing
its stage would silently frame it wrong.

Stills (.png .webp .jpg) -> transparent PNG, square.
Clips  (.mp4 .mov .webm) -> H.264 MP4, square, no audio, background flattened
                            to the tile colour.

Requires Pillow; clips also require ffmpeg.
"""

import argparse
import os
import re
import shutil
import subprocess
import sys
from collections import deque

try:
    from PIL import Image, ImageFilter
except ImportError:
    sys.exit("Pillow is needed: pip install pillow")

# Kept in step with src/lib/avatar.ts and docs/avatar-image-prompts.md.
CHARACTERS = ("brawler", "runner", "flow")
STAGES = ("egg", "hatchling", "cub", "scrapper", "beast", "titan")
EXPRESSIONS = ("fired", "calm", "rest")
ANIMATED = {"fired", "calm"}

# Fraction of the frame's height the creature's bounding box should occupy.
# This is the growth curve, and it is the reason the script exists: eyeballing
# it across 54 files does not hold, and a cub framed as large as a titan makes
# levelling up look like nothing happened.
STAGE_FILL = {
    "egg": 0.45,
    "hatchling": 0.50,
    "cub": 0.60,
    "scrapper": 0.70,
    "beast": 0.85,
    "titan": 0.95,
}

# The flat background clips are generated and normalised on. It is no longer
# the tile the app draws (that is the moonlit gradient in
# src/constants/companionTile.json): a flat colour is what video models do
# reliably, and scripts/rebake-avatar-clips.py swaps it for the real tile
# afterwards. Keep the two scripts agreeing on it (rebake's --old-bg).
TILE = (0x0E, 0x0E, 0x0E)

STILL_EXT = {".png", ".webp", ".jpg", ".jpeg"}
CLIP_EXT = {".mp4", ".mov", ".webm", ".m4v"}

KEY_RE = re.compile(
    r"^(%s)-(%s)-(%s)$" % ("|".join(CHARACTERS), "|".join(STAGES), "|".join(EXPRESSIONS))
)


def parse_key(path):
    """-> (character, stage, expression) or None."""
    stem = os.path.splitext(os.path.basename(path))[0]
    m = KEY_RE.match(stem.lower())
    return m.groups() if m else None


# --- background removal ---------------------------------------------------

def _is_background(px, ref, tol):
    return all(abs(px[i] - ref[i]) <= tol for i in range(3))


def strip_background(im, tol=26):
    """Flood-fill the background in from the edges and make it transparent.

    Flood fill rather than "every light pixel", because the creature has white
    eye glints and light fur tufts. Knocking those out by colour alone punches
    holes straight through the face.

    Handles a painted checkerboard too: both of its greys are light and within
    tolerance of each other, so the fill crosses between squares.
    """
    im = im.convert("RGBA")
    w, h = im.size
    px = im.load()

    # Reference colour: the most common of the four corners.
    corners = [px[0, 0], px[w - 1, 0], px[0, h - 1], px[w - 1, h - 1]]
    ref = max(set(c[:3] for c in corners), key=[c[:3] for c in corners].count)

    seen = bytearray(w * h)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            q.append((x, y))

    while q:
        x, y = q.popleft()
        i = y * w + x
        if seen[i]:
            continue
        if not _is_background(px[x, y], ref, tol):
            continue
        seen[i] = 1
        if x > 0:
            q.append((x - 1, y))
        if x < w - 1:
            q.append((x + 1, y))
        if y > 0:
            q.append((x, y - 1))
        if y < h - 1:
            q.append((x, y + 1))

    # Background trapped inside the creature - the gap in a curled tail, the
    # space between a leg and the body - is not reachable from the edges, so
    # the fill above leaves it as an opaque patch of checkerboard. Clear any
    # enclosed background-coloured region big enough that it cannot be an eye
    # glint or a light fur tuft (those are tiny by comparison).
    min_pocket = max(64, (w * h) // 8000)
    visited = bytearray(seen)
    for start in range(w * h):
        if visited[start]:
            continue
        sx, sy = start % w, start // w
        if not _is_background(px[sx, sy], ref, tol):
            visited[start] = 1
            continue
        region = []
        q.append((sx, sy))
        visited[start] = 1
        while q:
            x, y = q.popleft()
            region.append(y * w + x)
            for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                if 0 <= nx < w and 0 <= ny < h:
                    j = ny * w + nx
                    if not visited[j] and _is_background(px[nx, ny], ref, tol):
                        visited[j] = 1
                        q.append((nx, ny))
        if len(region) >= min_pocket:
            for j in region:
                seen[j] = 1

    mask = Image.frombytes("L", (w, h), bytes(255 if b else 0 for b in seen))
    # Feather by a hair so the cut edge is not a hard jaggy, then use it as
    # alpha. Without this the creature gets a stair-stepped outline that is
    # very visible against the dark tile.
    mask = mask.filter(ImageFilter.GaussianBlur(0.8))
    alpha = mask.point(lambda v: 255 - v)
    im.putalpha(alpha)
    return im


def content_bbox(im, threshold=24):
    a = im.getchannel("A")
    return a.point(lambda v: 255 if v > threshold else 0).getbbox()


def has_real_alpha(im):
    """True only when the alpha channel actually cuts something out.

    Many exports are RGBA with every pixel fully opaque - often over a painted
    checkerboard - which is no transparency at all. Trusting the mode alone
    leaves that background in place.
    """
    if not (im.mode in ("RGBA", "LA") or "transparency" in im.info):
        return False
    a = im.convert("RGBA").getchannel("A")
    lo, _ = a.getextrema()
    if lo == 255:  # opaque everywhere
        return False
    return a.point(lambda v: 255 if v > 24 else 0).getbbox() is not None


def normalise_still(src, dst, size, stage, tol):
    im = Image.open(src)
    had_alpha = has_real_alpha(im)
    if had_alpha:
        im = im.convert("RGBA")
    else:
        im = strip_background(im, tol)

    box = content_bbox(im)
    if box is None:
        raise ValueError("nothing left after background removal - check --tol")
    crop = im.crop(box)

    fill = STAGE_FILL[stage]
    target_h = size * fill
    scale = target_h / crop.height
    # Never let a wide stage spill out of the frame sideways.
    if crop.width * scale > size * 0.96:
        scale = size * 0.96 / crop.width
    new = (max(1, round(crop.width * scale)), max(1, round(crop.height * scale)))
    crop = crop.resize(new, Image.LANCZOS)

    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    canvas.paste(crop, ((size - new[0]) // 2, (size - new[1]) // 2), crop)
    canvas.save(dst, "PNG", optimize=True)
    return {"source_size": im.size, "fill": fill, "placed": new, "stripped": not had_alpha}


# --- clips ----------------------------------------------------------------

def normalise_clip(src, dst, size):
    if not shutil.which("ffmpeg"):
        raise RuntimeError("ffmpeg not found - needed for clips")
    bg = "0x%02X%02X%02X" % TILE
    # Fit the whole frame inside the square and pad with the tile colour,
    # rather than cropping to fill: a crop silently eats ear tips and paws,
    # and a clip that has lost them no longer matches its still.
    vf = (
        f"scale={size}:{size}:force_original_aspect_ratio=decrease,"
        f"pad={size}:{size}:(ow-iw)/2:(oh-ih)/2:color={bg},"
        f"format=yuv420p"
    )
    cmd = [
        "ffmpeg", "-y", "-loglevel", "error", "-i", src,
        "-vf", vf, "-an",
        "-c:v", "libx264", "-preset", "slow", "-crf", "20",
        "-movflags", "+faststart", dst,
    ]
    subprocess.run(cmd, check=True)
    return {"filter": "scale+pad", "background": bg}


def probe_clip_background(src):
    """Report the clip's corner colour so a wrong background is caught early."""
    if not shutil.which("ffmpeg"):
        return None
    try:
        out = subprocess.run(
            ["ffmpeg", "-v", "error", "-i", src, "-vf",
             "crop=8:8:0:0,scale=1:1", "-frames:v", "1", "-f", "rawvideo",
             "-pix_fmt", "rgb24", "-"],
            check=True, capture_output=True).stdout
        return tuple(out[:3]) if len(out) >= 3 else None
    except subprocess.CalledProcessError:
        return None


# --- driver ---------------------------------------------------------------

def collect(path):
    if os.path.isfile(path):
        return [path]
    out = []
    for root, _, names in os.walk(path):
        for n in sorted(names):
            if os.path.splitext(n)[1].lower() in STILL_EXT | CLIP_EXT:
                out.append(os.path.join(root, n))
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("input", help="file or directory of generated art")
    ap.add_argument("-o", "--out", default="normalised", help="output directory")
    ap.add_argument("--size", type=int, default=512, help="square edge (default 512)")
    ap.add_argument("--tol", type=int, default=26,
                    help="background colour tolerance, 0-128 (default 26)")
    ap.add_argument("--check", action="store_true",
                    help="report what would happen, write nothing")
    args = ap.parse_args()

    files = collect(args.input)
    if not files:
        sys.exit(f"no images or clips found in {args.input}")

    if not args.check:
        os.makedirs(args.out, exist_ok=True)

    ok = skipped = failed = 0
    for src in files:
        key = parse_key(src)
        name = os.path.basename(src)
        if not key:
            print(f"  SKIP  {name}")
            print(f"        name must be {{character}}-{{stage}}-{{expression}}, "
                  f"e.g. flow-cub-calm.png")
            skipped += 1
            continue
        character, stage, expression = key
        ext = os.path.splitext(src)[1].lower()
        is_clip = ext in CLIP_EXT

        if is_clip and expression not in ANIMATED:
            print(f"  SKIP  {name}")
            print(f"        '{expression}' is a still only - the creature is asleep")
            skipped += 1
            continue

        dst_name = f"{character}-{stage}-{expression}" + (".mp4" if is_clip else ".png")
        dst = os.path.join(args.out, dst_name)

        try:
            if args.check:
                if is_clip:
                    bg = probe_clip_background(src)
                    note = ""
                    if bg and max(abs(bg[i] - TILE[i]) for i in range(3)) > 12:
                        note = f"  (corner is rgb{bg}, will be padded not recoloured)"
                    print(f"  clip  {name} -> {dst_name}{note}")
                else:
                    im = Image.open(src)
                    has_a = has_real_alpha(im)
                    print(f"  still {name} -> {dst_name}  {im.size[0]}x{im.size[1]}"
                          f"  alpha={'yes' if has_a else 'NO, will strip'}"
                          f"  fill->{int(STAGE_FILL[stage]*100)}%")
                ok += 1
                continue

            if is_clip:
                info = normalise_clip(src, dst, args.size)
                print(f"  clip  {name} -> {dst_name}  bg {info['background']}")
            else:
                info = normalise_still(src, dst, args.size, stage, args.tol)
                w, h = info["source_size"]
                print(f"  still {name} -> {dst_name}  {w}x{h} -> {args.size}x{args.size}"
                      f"  fill {int(info['fill']*100)}%"
                      f"{'  (background stripped)' if info['stripped'] else ''}")
            ok += 1
        except Exception as e:  # noqa: BLE001 - report and keep going
            print(f"  FAIL  {name}: {e}")
            failed += 1

    print()
    verb = "would process" if args.check else "wrote"
    print(f"{verb} {ok}, skipped {skipped}, failed {failed}")
    if not args.check and ok:
        print(f"output in {os.path.abspath(args.out)}/")
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    main()
