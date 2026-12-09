#!/usr/bin/env python3
"""
Turn a 3x3 (9-frame) or 2x2 (4-frame) AI sprite sheet into a silky-smooth
20-24 FPS transparent Animated WebP using Bidirectional DIS Optical Flow
interpolation (real pixel-motion warping, not ghosting crossfade!).

Usage:
  uv run --with opencv-python-headless --with pillow --with numpy \
    python3 scripts/interpolate_frames.py \
    --input drinking_water_spritesheet.jpg \
    --output public/scenes/act_hydrate_anim.webp \
    --cols 3 --rows 3 --substeps 5 --fps 20 --size 420 --feather-bust
"""

import argparse
from collections import deque
from pathlib import Path
import cv2
import numpy as np
from PIL import Image


def cutout_white(img: Image.Image) -> np.ndarray:
    """Flood-fill white background removal + 1px anti-halo defringe -> RGBA uint8."""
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

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and is_bg[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))

    alpha = np.where(visited, 0, 255).astype(np.uint8)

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
    return arr


def build_bust_feather_mask(h: int, w: int) -> np.ndarray:
    """Smooth bottom + left/right shoulder feathering below chin so bust floats cleanly."""
    y = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None]
    x = np.linspace(0.0, 1.0, w, dtype=np.float32)[None, :]

    def smoothstep(edge0: float, edge1: float, val: np.ndarray) -> np.ndarray:
        t = np.clip((val - edge0) / (edge1 - edge0), 0.0, 1.0)
        return t * t * (3.0 - 2.0 * t)

    bottom_fade = 1.0 - smoothstep(0.80, 0.97, y)
    lower_zone = smoothstep(0.56, 0.72, y)
    side_fade = 1.0 - smoothstep(0.25, 0.43, np.abs(x - 0.5))
    return bottom_fade * (1.0 * (1.0 - lower_zone) + side_fade * lower_zone)


def interpolate_pair(
    frame_a: np.ndarray,
    frame_b: np.ndarray,
    substeps: int,
    dis: cv2.DISOpticalFlow,
    grid_x: np.ndarray,
    grid_y: np.ndarray,
) -> list[np.ndarray]:
    """Generate substeps-1 intermediate frames between frame_a and frame_b via bidirectional optical flow."""
    # Compute optical flow on white-composited grayscale for clean cup/hand tracking
    def to_gray(rgba: np.ndarray) -> np.ndarray:
        a = rgba[:, :, 3:4].astype(np.float32) / 255.0
        comp = (rgba[:, :, :3].astype(np.float32) * a + 255.0 * (1.0 - a)).astype(np.uint8)
        return cv2.cvtColor(comp, cv2.COLOR_RGB2GRAY)

    gray_a = to_gray(frame_a)
    gray_b = to_gray(frame_b)

    flow_ab = dis.calc(gray_a, gray_b, None)  # A -> B
    flow_ba = dis.calc(gray_b, gray_a, None)  # B -> A

    fa = frame_a.astype(np.float32)
    fb = frame_b.astype(np.float32)
    out: list[np.ndarray] = []

    for s in range(1, substeps):
        t = s / substeps
        # Smooth ease inside each segment
        # Warp A forward toward B (using -t * flow_ab approximation refined by t * flow_ba)
        map_ax = (grid_x - t * flow_ab[:, :, 0]).astype(np.float32)
        map_ay = (grid_y - t * flow_ab[:, :, 1]).astype(np.float32)
        map_bx = (grid_x - (1.0 - t) * flow_ba[:, :, 0]).astype(np.float32)
        map_by = (grid_y - (1.0 - t) * flow_ba[:, :, 1]).astype(np.float32)

        warp_a = cv2.remap(fa, map_ax, map_ay, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))
        warp_b = cv2.remap(fb, map_bx, map_by, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))

        # Alpha-aware premultiplied blend so semi-transparent edges stay razor clean
        aa = warp_a[:, :, 3:4] / 255.0
        ab = warp_b[:, :, 3:4] / 255.0
        w_a = (1.0 - t) * aa
        w_b = t * ab
        w_sum = np.maximum(w_a + w_b, 1e-5)

        rgb = (warp_a[:, :, :3] * w_a + warp_b[:, :, :3] * w_b) / w_sum
        alpha = (1.0 - t) * warp_a[:, :, 3:4] + t * warp_b[:, :, 3:4]
        blended = np.concatenate([np.clip(rgb, 0, 255), np.clip(alpha, 0, 255)], axis=2).astype(np.uint8)
        out.append(blended)

    return out


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--input", required=True)
    p.add_argument("--output", required=True)
    p.add_argument("--cols", type=int, default=3)
    p.add_argument("--rows", type=int, default=3)
    p.add_argument("--substeps", type=int, default=5, help="5x turns 9 frames into 45 frames")
    p.add_argument("--fps", type=int, default=20)
    p.add_argument("--size", type=int, default=420)
    p.add_argument("--feather-bust", action="store_true")
    args = p.parse_args()

    src = Image.open(args.input).convert("RGBA")
    sw, sh = src.size
    fw, fh = sw // args.cols, sh // args.rows

    keyframes: list[np.ndarray] = []
    for r in range(args.rows):
        for c in range(args.cols):
            pad = 2
            cell = src.crop((c * fw + pad, r * fh + pad, (c + 1) * fw - pad, (r + 1) * fh - pad))
            cell = cell.resize((args.size, args.size), Image.Resampling.LANCZOS)
            keyframes.append(cutout_white(cell))

    dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
    dis.setFinestScale(1)
    dis.setPatchSize(8)
    dis.setPatchStride(4)

    grid_y, grid_x = np.mgrid[0:args.size, 0:args.size].astype(np.float32)
    feather = build_bust_feather_mask(args.size, args.size) if args.feather_bust else None

    all_frames: list[Image.Image] = []
    n = len(keyframes)
    for i in range(n):
        fa = keyframes[i]
        fb = keyframes[(i + 1) % n]
        seg = [fa] + interpolate_pair(fa, fb, args.substeps, dis, grid_x, grid_y)
        for fr in seg:
            if feather is not None:
                fr = fr.copy()
                fr[:, :, 3] = np.clip(fr[:, :, 3].astype(np.float32) * feather, 0, 255).astype(np.uint8)
            all_frames.append(Image.fromarray(fr, mode="RGBA"))

    out_path = Path(args.output)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    duration_ms = max(20, round(1000 / args.fps))
    all_frames[0].save(
        out_path,
        format="WEBP",
        save_all=True,
        append_images=all_frames[1:],
        duration=duration_ms,
        loop=0,
        quality=84,
        method=4,
    )
    print(
        f"Generated {len(all_frames)}-frame {args.fps}fps Animated WebP -> {out_path} "
        f"({out_path.stat().st_size // 1024} KB)"
    )


if __name__ == "__main__":
    main()
