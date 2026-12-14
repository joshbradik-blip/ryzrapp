#!/usr/bin/env python3
"""Put play-once stage-up clips onto the moonlit tile.

Stage-up clips ({character}-{from}-to-{to}.mp4) are made with Seedance from
two Seedream stills as start and end frame, so they come out on the stills'
plain light background, and mid-clip the burst throws shell fragments and
ash across the frame. rebake-avatar-clips.py does not suit them: it only
clears background it can flood-fill from the edges, so every gap enclosed by
flying fragments stays white.

This keys per pixel instead:
  * darkness  - the creature is charcoal, the old background near-white, so
                distance below the background's brightness is opacity
                (ash and the contact shadow come out as a faint haze)
  * colour    - flames and embers are opaque by saturation, unless the pixel
                is light and only faintly tinted (the glow on the floor)
  * small enclosed light spots inside the body (eye glints) are kept
and composites onto the tile with the same un-mix as the rebake.

Usage:
    ffmpeg -i raw.mp4 -vf scale=512:512 -an -crf 16 sq/flow-cub-to-scrapper.mp4
    python3 scripts/key-stage-clips.py sq -o keyed
    node scripts/upload-avatar-media.mjs --dir keyed --check

Requires numpy, scipy and ffmpeg. Check the result frame by frame before
uploading (start, burst, end): this is tuned on the three hatch clips.
"""

import argparse
import importlib.util
import json
import os
import re
import subprocess
import sys

try:
    import numpy as np
    from scipy import ndimage
except ImportError:
    sys.exit("numpy and scipy are needed: pip install numpy scipy")

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SPEC_PATH = os.path.join(ROOT, "src", "constants", "companionTile.json")
STAGES = "egg|hatchling|cub|scrapper|beast|titan"
KEY_RE = re.compile(r"^(brawler|runner|flow)-(%s)-to-(%s)\.mp4$" % (STAGES, STAGES))

# The tile itself comes from the rebake script, so the two never disagree.
_spec = importlib.util.spec_from_file_location(
    "rebake", os.path.join(HERE, "rebake-avatar-clips.py"))
rebake = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(rebake)

SIZE = 512


def key_clip(src, dst, tile, bg):
    bg_l = bg.mean()
    dec = subprocess.Popen(["ffmpeg", "-v", "error", "-i", src, "-f", "rawvideo",
                            "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    enc = subprocess.Popen(
        ["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
         "-s", f"{SIZE}x{SIZE}", "-r", "24", "-i", "-", "-an", "-c:v", "libx264",
         "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p",
         "-movflags", "+faststart", dst], stdin=subprocess.PIPE)
    n = 0
    try:
        while True:
            raw = dec.stdout.read(SIZE * SIZE * 3)
            if len(raw) < SIZE * SIZE * 3:
                break
            f = np.frombuffer(raw, np.uint8).reshape(SIZE, SIZE, 3).astype(np.float32)
            lum = f.mean(2)
            chroma = f.max(2) - f.min(2)
            a_dark = np.clip((bg_l - lum - 22) / 110, 0, 1)
            a_col = np.clip((chroma - 18) / 40, 0, 1)
            a_col = np.where(lum > 170, np.clip((chroma - 55) / 30, 0, 1), a_col)
            a = np.maximum(a_dark, a_col)
            lab, k = ndimage.label(a < 0.5)
            if k:
                border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])))
                sizes = ndimage.sum(np.ones_like(lab), lab, index=np.arange(1, k + 1))
                small = [i + 1 for i, s in enumerate(sizes) if s < 60 and i + 1 not in border]
                if small:
                    a[np.isin(lab, small)] = 1.0
            out = f + (1 - a)[..., None] * (tile - bg)
            enc.stdin.write(np.clip(np.rint(out), 0, 255).astype(np.uint8).tobytes())
            n += 1
    finally:
        # Drain the decoder before waiting, or an early error deadlocks it.
        dec.stdout.read()
        enc.stdin.close()
        enc.wait()
        dec.wait()
    if enc.returncode or dec.returncode or n == 0:
        raise RuntimeError(f"ffmpeg failed on {src}")
    return n


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("input", help="folder of 512x512 {character}-{from}-to-{to}.mp4 clips")
    ap.add_argument("-o", "--out", required=True, help="output folder")
    ap.add_argument("--old-bg", default="#F9FBFC", help="the clips' light background")
    args = ap.parse_args()

    bg = np.array([int(args.old_bg.lstrip("#")[i:i + 2], 16) for i in (0, 2, 4)], np.float32)
    tile = rebake.tile_image(SIZE, json.load(open(SPEC_PATH)))
    os.makedirs(args.out, exist_ok=True)
    done = 0
    for name in sorted(os.listdir(args.input)):
        if not KEY_RE.match(name):
            print(f"  skip {name}: not a stage-up clip key")
            continue
        n = key_clip(os.path.join(args.input, name), os.path.join(args.out, name), tile, bg)
        print(f"  {name}: {n} frames")
        done += 1
    print(f"keyed {done} clips into {args.out}/")


if __name__ == "__main__":
    main()
