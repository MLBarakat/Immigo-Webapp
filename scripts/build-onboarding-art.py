#!/usr/bin/env python3
"""One-off asset pipeline for the onboarding artwork (not part of the app build).

Source of truth: the two original JPEG-in-SVG files kept in
docs/plans/assets/onboarding-art-source/
  immigo_welcome_background_top.svg     flag + Capitol
  immigo_welcome_background_bottom.svg  stars-and-stripes wave

Output: src/assets/onboarding/{hero,wave}-{780,1170}.webp

What it does, and why
  1. Extract the embedded JPEG from each SVG wrapper.
  2. White-point correction: the originals sit on an opaque cream (#f2f3ed-ish)
     background. Scaling each channel so the cream maps to pure white lets the art
     blend into a white page without a visible seam, and never punches holes in the
     flag's white stripes.
  3. Hero only: key the flat background to transparency (only the near-white region
     that touches the image border, so interior whites survive), feather the edge,
     and trim to the artwork's bounding box. The component paints a pale sky behind
     it and the curved white edges on top.
  4. Resize to 780 and 1170 px wide (2x and 3x of a 390 px phone) and encode WebP.

Requires Pillow, NumPy and SciPy. Run from the repository root:
  python3 scripts/build-onboarding-art.py
"""
import base64
import io
import re
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

SRC = Path('docs/plans/assets/onboarding-art-source')
OUT = Path('src/assets/onboarding')
WIDTHS = (780, 1170)


def extract_jpeg(svg_path: Path) -> Image.Image:
    match = re.search(r'data:image/(?:jpeg|png);base64,([A-Za-z0-9+/=]+)', svg_path.read_text())
    if not match:
        raise SystemExit(f'No embedded raster found in {svg_path}')
    return Image.open(io.BytesIO(base64.b64decode(match.group(1)))).convert('RGB')


def white_point(image: Image.Image, band: tuple[int, int, int, int]) -> np.ndarray:
    pixels = np.asarray(image).astype(np.float32)
    y0, y1, x0, x1 = band
    background = np.median(pixels[y0:y1, x0:x1].reshape(-1, 3), axis=0)
    limit = np.maximum(background - 4.0, 1.0)  # slack for JPEG noise
    return np.clip(pixels * (255.0 / limit), 0, 255).astype(np.uint8)


def key_hero(rgb: np.ndarray) -> Image.Image:
    near_white = rgb.min(axis=2) >= 249
    labels, _ = ndimage.label(near_white)
    border = set(np.unique(np.concatenate([labels[0, :], labels[-1, :], labels[:, 0], labels[:, -1]]))) - {0}
    background = np.isin(labels, list(border))
    alpha = ndimage.gaussian_filter((~background).astype(np.float32), 1.3)
    alpha = np.clip((alpha - 0.15) / 0.7, 0, 1)
    rgba = np.dstack([rgb, (alpha * 255).astype(np.uint8)])
    ys, xs = np.where(rgba[:, :, 3] > 40)
    pad = 2
    box = (max(xs.min() - pad, 0), max(ys.min() - pad, 0),
           min(xs.max() + pad + 1, rgba.shape[1]), min(ys.max() + pad + 1, rgba.shape[0]))
    return Image.fromarray(rgba, 'RGBA').crop(box)


def export(image: Image.Image, name: str, quality: int) -> None:
    for width in WIDTHS:
        height = round(image.height * width / image.width)
        resized = image.resize((width, height), Image.LANCZOS)
        target = OUT / f'{name}-{width}.webp'
        resized.save(target, 'WEBP', quality=quality, method=6)
        print(f'{target}  {width}x{height}  {target.stat().st_size / 1024:.1f} KB')


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    top = extract_jpeg(SRC / 'immigo_welcome_background_top.svg')
    bottom = extract_jpeg(SRC / 'immigo_welcome_background_bottom.svg')
    export(key_hero(white_point(top, (5, 60, 200, 1800))), 'hero', 82)
    export(Image.fromarray(white_point(bottom, (5, 120, 200, 1800))), 'wave', 80)


if __name__ == '__main__':
    main()
