#!/usr/bin/env python3
"""Re-bake companion clips onto the current companion tile.

Clips cannot carry transparency reliably across iOS and Android, so each one
bakes the tile it sits on into every frame. The first 36 were made on a flat
#0E0E0E tile; when the tile changes, this swaps that flat background for the
new one frame by frame, so nothing has to be regenerated.

    python3 scripts/rebake-avatar-clips.py --download -o rebaked
    python3 scripts/rebake-avatar-clips.py IN_DIR -o rebaked
    python3 scripts/rebake-avatar-clips.py IN_DIR -o rebaked --still-frames previews

--download fetches every live clip from the public bucket first (reads
EXPO_PUBLIC_SUPABASE_URL from .env). Output files keep their key names, so
upload them with:

    node scripts/upload-avatar-media.mjs --dir rebaked --clips-to moonlit --check

How the background comes off, per frame:
  * flood-fill in from the edges over pixels within --tol of the old
    background (the old background is perfectly flat, so a small tolerance
    is enough and the creature's own dark shadows survive);
  * clear enclosed pockets (the gap in a curled tail) too, but only at a
    much stricter tolerance, since the creature's crevices get close;
  * soften the cut edge: pixels just outside the filled region are
    un-mixed from the old colour and re-mixed with the new tile, in
    proportion to how close they are to the old colour, so the anti-aliased
    outline does not keep a dark halo.

Deterministic per frame, so a seamless loop stays seamless.

Requires Pillow, numpy and ffmpeg. The tile itself comes from
src/constants/companionTile.json, the same spec the app draws.
"""

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.request

try:
    import numpy as np
except ImportError:
    sys.exit("numpy is needed: pip install numpy")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SPEC_PATH = os.path.join(ROOT, "src", "constants", "companionTile.json")

CHARACTERS = ("brawler", "runner", "flow")
STAGES = ("egg", "hatchling", "cub", "scrapper", "beast", "titan")
ANIMATED = ("fired", "calm")
# Loops ({c}-{stage}-{expr}) and play-once stage-up clips ({c}-{from}-to-{to}).
KEY_RE = re.compile(r"^(%s)-(?:(%s)-(%s)|(%s)-to-(%s))\.mp4$" % (
    "|".join(CHARACTERS), "|".join(STAGES), "|".join(ANIMATED),
    "|".join(STAGES), "|".join(STAGES)))


def hex_rgb(h):
    h = h.lstrip("#")
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], dtype=np.float32)


def tile_image(size, spec):
    """The tile as float RGB, matching an SVG radialGradient in bounding-box
    units with the same centre, radius and stops (and a CSS radial-gradient
    `circle at` the centre, sized to the farthest corner)."""
    cx, cy = spec["center"]
    r = spec["radius"]
    ys, xs = np.mgrid[0:size, 0:size].astype(np.float32)
    # Pixel centres, normalised to 0..1.
    d = np.hypot((xs + 0.5) / size - cx, (ys + 0.5) / size - cy) / r
    d = np.clip(d, 0.0, 1.0)
    offs = np.array([s[0] for s in spec["stops"]], dtype=np.float32)
    cols = np.stack([hex_rgb(s[1]) for s in spec["stops"]])
    out = np.empty((size, size, 3), dtype=np.float32)
    for c in range(3):
        out[..., c] = np.interp(d, offs, cols[:, c])
    # A fixed (not per-frame) ordered dither, so the gradient does not band
    # after H.264 and the dither does not crawl from frame to frame.
    bayer = np.array([[0, 8, 2, 10], [12, 4, 14, 6],
                      [3, 11, 1, 9], [15, 7, 13, 5]], dtype=np.float32)
    bayer = (bayer + 0.5) / 16.0 - 0.5
    out += np.tile(bayer, (size // 4 + 1, size // 4 + 1))[:size, :size, None]
    return out


def _dilate(m):
    o = m.copy()
    o[1:, :] |= m[:-1, :]
    o[:-1, :] |= m[1:, :]
    o[:, 1:] |= m[:, :-1]
    o[:, :-1] |= m[:, 1:]
    return o


def _fill_from(seed, allowed):
    """Grow `seed` through 4-connected `allowed` pixels until it stops."""
    filled = seed & allowed
    while True:
        grown = _dilate(filled) & allowed
        if (grown == filled).all():
            return filled
        filled = grown


def _label_small(mask):
    """Connected components of a (small) boolean mask, numpy only:
    propagate the minimum index through each component until stable."""
    h, w = mask.shape
    big = np.int64(h * w)
    lab = np.where(mask, np.arange(h * w, dtype=np.int64).reshape(h, w), big)
    while True:
        m = lab.copy()
        m[1:, :] = np.minimum(m[1:, :], lab[:-1, :])
        m[:-1, :] = np.minimum(m[:-1, :], lab[1:, :])
        m[:, 1:] = np.minimum(m[:, 1:], lab[:, :-1])
        m[:, :-1] = np.minimum(m[:, :-1], lab[:, 1:])
        m = np.where(mask, m, big)
        if (m == lab).all():
            return lab
        lab = m


def background_alpha(frame, bg, tol, soft, pocket_tol=1.0):
    """0 where the old background was, 1 on the creature, a ramp between."""
    h, w, _ = frame.shape
    dist = np.abs(frame - bg).max(axis=2)
    near = dist <= tol

    edge = np.zeros((h, w), dtype=bool)
    edge[0, :] = edge[-1, :] = edge[:, 0] = edge[:, -1] = True
    filled = _fill_from(edge, near)

    # Enclosed pockets (the gap in a curled tail, between two legs) are not
    # reachable from the edges. They are only cleared at a much stricter
    # tolerance than the edge fill: the creature's own crevices come within a
    # few levels of the old background too, and clearing them at --tol punches
    # pale speckles through the body. Real background is perfectly flat, so
    # at `pocket_tol` every pocket of a usable size is genuine (checked by eye
    # on cub, beast and titan clips).
    pockets = (dist <= pocket_tol) & ~filled
    if pockets.any():
        min_pocket = max(64, (w * h) // 8000)
        lab = _label_small(pockets)
        ids, counts = np.unique(lab[pockets], return_counts=True)
        keep = ids[counts >= min_pocket]
        if keep.size:
            # Grow each kept pocket back out through the looser tolerance so
            # its edge is cut like the outline, not at the strict core.
            core = np.isin(lab, keep) & pockets
            filled |= _fill_from(core, near & ~filled)

    # Anti-aliased outline: a band just outside the filled region gets a
    # partial alpha from how far it sits from the old background colour.
    band = _dilate(_dilate(filled)) & ~filled
    a = np.ones((h, w), dtype=np.float32)
    a[filled] = 0.0
    ramp = np.clip((dist - tol) / soft, 0.0, 1.0)
    a[band] = ramp[band]
    return a


def composite(frame, bg, tile, tol, soft):
    """Put one frame on the new tile: un-mix the old background, mix in the
    new one, in proportion to how much background each pixel holds.

    The flames keep a thin dark rim: they were rendered as light over black,
    so their outer glow still carries the black. Screen-blending them onto the
    tile was tried and is worse (a pink halo, and a grey fringe on the body);
    the rim is 1-3px at 512, under a point at the sizes the app shows.
    """
    a = background_alpha(frame, bg, tol, soft)
    return frame + (1.0 - a)[..., None] * (tile - bg)


def rebake_clip(src, dst, tile, bg, tol, soft, preview=None):
    size = tile.shape[0]
    probe = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0",
         "-show_entries", "stream=width,height,r_frame_rate",
         "-of", "csv=p=0", src],
        check=True, capture_output=True, text=True).stdout.strip().split(",")
    w, h, rate = int(probe[0]), int(probe[1]), probe[2]
    if (w, h) != (size, size):
        raise ValueError(f"{os.path.basename(src)} is {w}x{h}; normalise it to "
                         f"{size}x{size} first (normalise-avatar-media.py)")

    dec = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-i", src, "-f", "rawvideo",
         "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    enc = subprocess.Popen(
        ["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
         "-s", f"{size}x{size}", "-r", rate, "-i", "-", "-an",
         "-c:v", "libx264", "-preset", "slow", "-crf", "18",
         "-pix_fmt", "yuv420p", "-movflags", "+faststart", dst],
        stdin=subprocess.PIPE)

    n = 0
    frame_bytes = size * size * 3
    try:
        while True:
            raw = dec.stdout.read(frame_bytes)
            if len(raw) < frame_bytes:
                break
            f = np.frombuffer(raw, dtype=np.uint8).reshape(size, size, 3).astype(np.float32)
            out = composite(f, bg, tile, tol, soft)
            out = np.clip(np.rint(out), 0, 255).astype(np.uint8)
            if preview is not None and n == 0:
                from PIL import Image
                Image.fromarray(out).save(preview)
            enc.stdin.write(out.tobytes())
            n += 1
    finally:
        enc.stdin.close()
        enc.wait()
        dec.wait()
    if enc.returncode or dec.returncode or n == 0:
        raise RuntimeError(f"ffmpeg failed on {src}")
    return n


def download_all(dest):
    url = os.environ.get("EXPO_PUBLIC_SUPABASE_URL", "")
    env = os.path.join(ROOT, ".env")
    if not url and os.path.exists(env):
        for line in open(env):
            m = re.match(r"\s*EXPO_PUBLIC_SUPABASE_URL\s*=\s*(.*)\s*$", line)
            if m:
                url = m.group(1).strip().strip("\"'")
    if not url.startswith("http"):
        sys.exit("Set EXPO_PUBLIC_SUPABASE_URL (in .env) to download the live clips")
    os.makedirs(dest, exist_ok=True)
    got = 0
    for c in CHARACTERS:
        for s in STAGES:
            for e in ANIMATED:
                key = f"{c}-{s}-{e}.mp4"
                path = os.path.join(dest, key)
                src = f"{url}/storage/v1/object/public/exercise-media/companion/{key}"
                try:
                    urllib.request.urlretrieve(src, path)
                    got += 1
                except Exception as err:  # a missing clip is allowed
                    print(f"  skip {key}: {err}")
    print(f"downloaded {got} clips to {dest}/")


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("input", nargs="?", default="original-clips",
                    help="folder of {key}.mp4 clips (default original-clips)")
    ap.add_argument("-o", "--out", required=True, help="output folder")
    ap.add_argument("--download", action="store_true",
                    help="first download the live clips into INPUT")
    ap.add_argument("--old-bg", default="#0D0D0D",
                    help="the clips' current flat background (default #0D0D0D, "
                         "#0E0E0E after H.264)")
    ap.add_argument("--tol", type=float, default=7,
                    help="how far from --old-bg still counts as background")
    ap.add_argument("--soft", type=float, default=22,
                    help="width of the edge ramp above --tol")
    ap.add_argument("--still-frames", metavar="DIR",
                    help="also save each clip's first frame as a PNG, to check")
    ap.add_argument("--only", help="only keys containing this text")
    args = ap.parse_args()

    if not (shutil.which("ffmpeg") and shutil.which("ffprobe")):
        sys.exit("ffmpeg and ffprobe are needed")
    if args.download:
        download_all(args.input)

    spec = json.load(open(SPEC_PATH))
    tile = tile_image(512, spec)
    bg = hex_rgb(args.old_bg)
    os.makedirs(args.out, exist_ok=True)
    if args.still_frames:
        os.makedirs(args.still_frames, exist_ok=True)

    names = sorted(os.listdir(args.input))
    done = 0
    for name in names:
        if not name.endswith(".mp4"):
            continue
        if not KEY_RE.match(name):
            print(f"  skip {name}: not a companion clip key")
            continue
        if args.only and args.only not in name:
            continue
        preview = (os.path.join(args.still_frames, name[:-4] + ".png")
                   if args.still_frames else None)
        n = rebake_clip(os.path.join(args.input, name),
                        os.path.join(args.out, name), tile, bg,
                        args.tol, args.soft, preview)
        done += 1
        print(f"  {name}: {n} frames")
    print(f"re-baked {done} clips into {args.out}/ on the "
          f"'{spec['clipFolder']}' tile")


if __name__ == "__main__":
    main()
