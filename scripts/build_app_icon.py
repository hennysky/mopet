#!/usr/bin/env python3
"""
Generate a polished Apple-style squircle 3D App Logo for SquishPet (macOS .icns + Windows .ico + PNGs).
"""

from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path("/Users/yinqijun/Desktop/海一云商/08-私人项目/personal-homepage/squish-pet")
SRC_FACE = ROOT / "public/faces/base.webp"
OUT_DIR = ROOT / "src-tauri/icons"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def make_squircle_mask(size: int, margin: int) -> Image.Image:
    """Superellipse (Apple Big Sur squircle) mask with crisp anti-aliasing."""
    hi = size * 2
    m = margin * 2
    y, x = np.mgrid[0:hi, 0:hi].astype(np.float32)
    cx = (hi - 1) / 2.0
    cy = (hi - 1) / 2.0
    rx = (hi - 2 * m) / 2.0
    ry = (hi - 2 * m) / 2.0
    nx = np.abs((x - cx) / rx)
    ny = np.abs((y - cy) / ry)
    # n = 4.6 gives the exact classic macOS squircle curvature
    dist = (nx ** 4.6 + ny ** 4.6) ** (1.0 / 4.6)
    alpha = np.clip((1.0 - dist) * 65.0 + 0.5, 0.0, 1.0)
    mask = Image.fromarray((alpha * 255).astype(np.uint8), mode="L")
    return mask.resize((size, size), Image.Resampling.LANCZOS)


def build_logo(size: int = 1024) -> Image.Image:
    margin = int(size * 0.085)
    mask = make_squircle_mask(size, margin)

    # Rich warm studio radial gradient background (deep royal indigo -> warm sunset glow behind character)
    y, x = np.mgrid[0:size, 0:size].astype(np.float32) / size
    dx = x - 0.5
    dy = y - 0.42
    r = np.sqrt(dx * dx + dy * dy)
    t = np.clip(r / 0.68, 0.0, 1.0)

    # Center warm golden-peach glow -> vibrant cobalt-indigo edge
    c_inner = np.array([255.0, 206.0, 118.0])
    c_mid = np.array([245.0, 134.0, 72.0])
    c_outer = np.array([44.0, 62.0, 168.0])

    bg = np.zeros((size, size, 4), dtype=np.uint8)
    t1 = np.clip(t * 1.65, 0.0, 1.0)[..., None]
    t2 = np.clip((t - 0.35) * 1.55, 0.0, 1.0)[..., None]
    rgb = c_inner * (1.0 - t1) + c_mid * t1
    rgb = rgb * (1.0 - t2) + c_outer * t2
    bg[:, :, :3] = np.clip(rgb, 0, 255).astype(np.uint8)
    bg[:, :, 3] = 255
    bg_img = Image.fromarray(bg, mode="RGBA")

    # Add subtle studio light halo behind the head
    halo = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    hd = ImageDraw.Draw(halo)
    hd.ellipse(
        [int(size * 0.16), int(size * 0.10), int(size * 0.84), int(size * 0.78)],
        fill=(255, 245, 210, 115),
    )
    halo = halo.filter(ImageFilter.GaussianBlur(radius=int(size * 0.08)))
    bg_img = Image.alpha_composite(bg_img, halo)

    # Place Ethan's crisp 3D portrait centered & slightly popped upward inside the squircle
    face = Image.open(SRC_FACE).convert("RGBA")
    face_sz = int(size * 0.84)
    face_resized = face.resize((face_sz, face_sz), Image.Resampling.LANCZOS)

    # Soft drop shadow under character for 3D depth
    shadow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    sh_alpha = face_resized.split()[3]
    dark = Image.new("RGBA", (face_sz, face_sz), (20, 16, 40, 110))
    dark.putalpha(sh_alpha)
    fx = (size - face_sz) // 2
    fy = int(size * 0.12)
    shadow.paste(dark, (fx, fy + int(size * 0.02)), dark)
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=int(size * 0.022)))
    bg_img = Image.alpha_composite(bg_img, shadow)

    # Composite character
    char_layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    char_layer.paste(face_resized, (fx, fy), face_resized)
    bg_img = Image.alpha_composite(bg_img, char_layer)

    # Apply macOS squircle mask
    icon = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    icon.paste(bg_img, (0, 0), mask)

    # Subtle outer drop shadow for floating macOS Big Sur icon polish
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    outer_sh = Image.new("RGBA", (size, size), (15, 23, 42, 95))
    outer_sh.putalpha(mask)
    outer_sh = outer_sh.filter(ImageFilter.GaussianBlur(radius=int(size * 0.022)))
    canvas.paste(outer_sh, (0, int(size * 0.015)), outer_sh)
    canvas = Image.alpha_composite(canvas, icon)

    return canvas


def main():
    logo = build_logo(1024)
    for name, sz in [
        ("32x32.png", 32),
        ("128x128.png", 128),
        ("128x128@2x.png", 256),
        ("icon.png", 512),
    ]:
        logo.resize((sz, sz), Image.Resampling.LANCZOS).save(OUT_DIR / name)

    logo.save(
        OUT_DIR / "icon.ico",
        format="ICO",
        sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
    )
    logo.resize((512, 512), Image.Resampling.LANCZOS).save(OUT_DIR / "icon.icns", format="ICNS")
    print("Generated polished App Logo icons in:", OUT_DIR)


if __name__ == "__main__":
    main()
