#!/usr/bin/env python3
"""
Auto-slice a 2x2 (or cols x rows) AI-generated sprite sheet on pure white background
into a clean, defringed transparent 1-row WebP animation strip ready for SquishPet!

Usage:
  uv run --with pillow --with numpy python3 scripts/slice_sheet.py \
    --input raw_drink_2x2.jpg \
    --output public/scenes/act_hydrate_sheet.webp \
    --cols 2 --rows 2 --frame-size 512
"""

import argparse
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image


def cutout_frame(img: Image.Image, clean_lower_holes: bool = False) -> Image.Image:
    arr = np.array(img.convert("RGBA"), dtype=np.uint8)
    h, w, _ = arr.shape
    r = arr[:, :, 0].astype(np.int16)
    g = arr[:, :, 1].astype(np.int16)
    b = arr[:, :, 2].astype(np.int16)

    is_bg = (r >= 235) & (g >= 235) & (b >= 235) & (np.abs(r - g) <= 16) & (np.abs(g - b) <= 16)
    visited = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()

    for x in range(w):
        if is_bg[0, x]:
            visited[0, x] = True
            q.append((0, x))
        if is_bg[h - 1, x]:
            visited[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if is_bg[y, 0] and not visited[y, 0]:
            visited[y, 0] = True
            q.append((y, 0))
        if is_bg[y, w - 1] and not visited[y, w - 1]:
            visited[y, w - 1] = True
            q.append((y, w - 1))

    if clean_lower_holes:
        pure_white_lower = (r >= 246) & (g >= 246) & (b >= 246) & (np.abs(r - g) <= 6) & (np.abs(g - b) <= 6)
        pure_white_lower[: int(h * 0.56), :] = False
        ys, xs = np.where(pure_white_lower & (~visited))
        for y, x in zip(ys.tolist(), xs.tolist()):
            if not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and is_bg[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))

    alpha = np.where(visited, 0, 255).astype(np.uint8)

    # Anti-halo 1px rim defringing
    dilated = visited.copy()
    dilated[1:, :] |= visited[:-1, :]
    dilated[:-1, :] |= visited[1:, :]
    dilated[:, 1:] |= visited[:, :-1]
    dilated[:, :-1] |= visited[:, 1:]
    edge = dilated & (~visited)
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    fringe = edge & (lum > 200)
    alpha[fringe] = np.clip((255 - lum[fringe]) * 4.0, 0, 255).astype(np.uint8)

    arr[:, :, 3] = alpha
    return Image.fromarray(arr, mode="RGBA")


def center_align_frame(frame: Image.Image, target_size: int) -> Image.Image:
    """Center the opaque character bounding box consistently inside target_size x target_size."""
    bbox = frame.getbbox()
    canvas = Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))
    if not bbox:
        return canvas
    cropped = frame.crop(bbox)
    cw, ch = cropped.size
    max_dim = int(target_size * 0.88)
    scale = min(max_dim / cw, max_dim / ch)
    nw, nh = max(1, int(cw * scale)), max(1, int(ch * scale))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
    ox = (target_size - nw) // 2
    oy = target_size - nh - int(target_size * 0.04)  # anchor near bottom so head/feet don't jump
    canvas.paste(resized, (ox, oy), resized)
    return canvas


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--input", required=True)
    p.add_argument("--output", required=True)
    p.add_argument("--cols", type=int, default=2)
    p.add_argument("--rows", type=int, default=2)
    p.add_argument("--frame-size", type=int, default=512)
    p.add_argument("--clean-lower-holes", action="store_true")
    args = p.parse_args()

    src = Image.open(args.input).convert("RGBA")
    sw, sh = src.size
    fw, fh = sw // args.cols, sh // args.rows

    frames: list[Image.Image] = []
    for r in range(args.rows):
        for c in range(args.cols):
            # Trim 2px seam margin and preserve exact native quadrant alignment so head never jitters
            pad = 2
            cell = src.crop((c * fw + pad, r * fh + pad, (c + 1) * fw - pad, (r + 1) * fh - pad))
            cut = cutout_frame(cell, clean_lower_holes=args.clean_lower_holes)
            aligned = cut.resize((args.frame_size, args.frame_size), Image.Resampling.LANCZOS)
            frames.append(aligned)

    strip = Image.new("RGBA", (args.frame_size * len(frames), args.frame_size), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        strip.paste(f, (i * args.frame_size, 0), f)

    out_path = Path(args.output)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    strip.save(out_path, format="WEBP", quality=92, method=5)
    print(f"Saved {len(frames)}-frame strip -> {out_path} ({strip.size[0]}x{strip.size[1]}, {out_path.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
