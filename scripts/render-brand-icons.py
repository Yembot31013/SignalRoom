#!/usr/bin/env python3
"""Rasterize Signalroom brand marks into public favicon / apple-touch assets."""

from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / 'public'
ASSETS = Path(
  '/home/codewithyembot/.cursor/projects/home-codewithyembot-programming-lead-management-platform/assets'
)


def draw_mark(size: int, *, background: str, dot: str, arc: str, arc_outer: str) -> Image.Image:
  img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
  draw = ImageDraw.Draw(img)
  radius = int(size * 0.22)
  draw.rounded_rectangle((0, 0, size - 1, size - 1), radius=radius, fill=background)

  # Coordinate system matches the SVG viewBox 0..180
  def xy(x: float, y: float) -> tuple[float, float]:
    return (x / 180 * size, y / 180 * size)

  def stroke() -> float:
    return max(2.0, 10 / 180 * size)

  cx, cy, r = xy(68, 112)[0], xy(68, 112)[1], 12 / 180 * size
  draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=dot)

  def arc_path(points: list[tuple[float, float]], color: str, width: float) -> None:
    # Approximate cubic-ish arcs with dense polylines
    draw.line(points, fill=color, width=max(1, int(round(width))), joint='curve')

  def sample_arc(
    start: tuple[float, float],
    control: tuple[float, float],
    end: tuple[float, float],
    steps: int = 28,
  ) -> list[tuple[float, float]]:
    pts: list[tuple[float, float]] = []
    for i in range(steps + 1):
      t = i / steps
      mt = 1 - t
      x = mt * mt * start[0] + 2 * mt * t * control[0] + t * t * end[0]
      y = mt * mt * start[1] + 2 * mt * t * control[1] + t * t * end[1]
      pts.append(xy(x, y))
    return pts

  w = stroke()
  # Path approximations of the SVG arcs
  arc_path(sample_arc((88, 98), (110, 78), (140, 88)), arc, w)
  arc_path(sample_arc((82, 78), (118, 48), (170, 64)), arc, w)
  arc_path(sample_arc((78, 56), (130, 18), (200, 40)), arc_outer, w)
  return img


def resize_cover(src: Path, dest: Path, size: int) -> None:
  with Image.open(src) as raw:
    img = raw.convert('RGBA')
    # Center-crop to square then resize
    side = min(img.size)
    left = (img.width - side) // 2
    top = (img.height - side) // 2
    cropped = img.crop((left, top, left + side, top + side))
    out = cropped.resize((size, size), Image.Resampling.LANCZOS)
    out.save(dest, format='PNG', optimize=True)


def main() -> None:
  PUBLIC.mkdir(parents=True, exist_ok=True)

  dark = draw_mark(180, background='#111114', dot='#ffc93c', arc='#ffc93c', arc_outer='#ff8a5b')
  light = draw_mark(180, background='#fff8ec', dot='#2e2e2e', arc='#ffc93c', arc_outer='#ff8a5b')

  dark.resize((32, 32), Image.Resampling.LANCZOS).save(PUBLIC / 'icon-dark-32x32.png', format='PNG')
  light.resize((32, 32), Image.Resampling.LANCZOS).save(PUBLIC / 'icon-light-32x32.png', format='PNG')

  # Prefer generated hero mark for apple touch if present; fall back to vector raster.
  generated = ASSETS / 'signalroom-apple-icon.jpg'
  if generated.exists():
    resize_cover(generated, PUBLIC / 'apple-icon.png', 180)
  else:
    dark.save(PUBLIC / 'apple-icon.png', format='PNG', optimize=True)

  # Also keep a crisp vector-based apple fallback copy as icon-180 for OG/social.
  dark.save(PUBLIC / 'icon-180.png', format='PNG', optimize=True)
  print('Wrote Signalroom icons into public/')


if __name__ == '__main__':
  main()
