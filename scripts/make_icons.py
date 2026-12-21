#!/usr/bin/env python3
"""Generate a project's grid icons from its hover-animation GIF(s) and, optionally, full-size stills.

Sources in assets/icon-sources/<slug>/:
  light.gif, dark.gif   the hover animation, dark / light line art on transparency (dark.gif optional)
  light.png, dark.png   optional original drawings of the resting icon, any size, on the GIF's square
                        canvas (same framing as frame 0). When present they make icon.png / icon_dark.png.
Only shapes are used: light icons are drawn in black and dark icons in white, so a missing dark
source falls back to the light one.

GIF transparency is on/off, so a GIF's alpha alone gives stair-stepped edges. A dark.gif
whose light strokes were blended toward a dark matte keeps its anti-aliasing in the edge
greys, so its coverage is read from luminance. When light.gif has the same shape, the
light icons use that smooth coverage too.

Outputs in public/projects/<slug>/, matching the existing project icons:
  icon.png, icon_dark.png              480x480 RGBA with smooth alpha, from the stills or else frame 0
  icon_hover.gif, icon_hover_dark.gif  480x480, transparent, loops forever like the other hover GIFs.
  The light GIF uses pure black pixels; the dark GIF blends its edges toward the dark-mode
  page background (#121212), like the other dark hover GIFs.

    python3 scripts/make_icons.py memento
"""
import os
import sys

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SIZE = 480
DARK_BG = 18            # #121212, the dark-mode page background
# Per-project artwork scale inside the 480px canvas, about its centre. Use it when a drawing's
# strokes are heavier than the other icons' (9.3-10.5px at 480, measured as 2 x ink / outline
# length): shrinking evens out the visual weight.
ART_SCALE = {
    'memento': 0.85,    # ~10px strokes at 0.85 with dark.gif's smooth edges, art 62% of the canvas
}
DARK_LEVELS = 16        # grey steps for the dark GIF's anti-aliased edges
SAME_SHAPE_TOLERANCE = 0.001  # share of canvas pixels two sources' masks may differ by and still count as one shape
STILL_MIN_OVERLAP = 0.9       # a still must match frame 0's shape this closely, or the icon would jump on hover


def frames_coverage(path, scale=1.0, from_luminance=False):
    """Each frame's coverage at SIZE px (0..255), drawn at `scale` about the centre, and its duration in ms.

    With from_luminance (light strokes on a dark matte), each opaque pixel's coverage is how far its
    grey sits from the dark page background toward the frame's brightest stroke grey."""
    gif = Image.open(path)
    side = round(SIZE * scale)
    offset = (SIZE - side) // 2
    out = []
    for i in range(getattr(gif, 'n_frames', 1)):
        gif.seek(i)
        rgba = np.asarray(gif.convert('RGBA')).astype(np.float32)
        coverage = rgba[..., 3] / 255
        if from_luminance and coverage.any():
            lum = rgba[..., :3] @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
            top = lum[coverage > 0].max()
            if top > DARK_BG:
                coverage *= np.clip((lum - DARK_BG) / (top - DARK_BG), 0, 1)
        art = Image.fromarray(np.rint(coverage * 255).astype(np.uint8), 'L').resize((side, side), Image.LANCZOS)
        alpha = Image.new('L', (SIZE, SIZE), 0)
        alpha.paste(art, (offset, offset))
        out.append((alpha, gif.info.get('duration', 70)))
    return out


def still_coverage(path, scale=1.0):
    """An original drawing's alpha at SIZE px, drawn at `scale` about the centre like the GIF frames."""
    side = round(SIZE * scale)
    offset = (SIZE - side) // 2
    art = Image.open(path).convert('RGBA').getchannel('A').resize((side, side), Image.LANCZOS)
    alpha = Image.new('L', (SIZE, SIZE), 0)
    alpha.paste(art, (offset, offset))
    return alpha


def overlap(alpha_a, alpha_b):
    """Intersection over union of two coverages' shapes (coverage of at least 50%)."""
    a = np.asarray(alpha_a) >= 128
    b = np.asarray(alpha_b) >= 128
    return (a & b).sum() / max((a | b).sum(), 1)


def same_shape(path_a, path_b):
    """True when two GIFs have the same frame count and their opaque masks match in every frame."""
    a, b = Image.open(path_a), Image.open(path_b)
    if getattr(a, 'n_frames', 1) != getattr(b, 'n_frames', 1) or a.size != b.size:
        return False
    for i in range(getattr(a, 'n_frames', 1)):
        a.seek(i)
        b.seek(i)
        mask_a = np.asarray(a.convert('RGBA'))[..., 3] > 0
        mask_b = np.asarray(b.convert('RGBA'))[..., 3] > 0
        if (mask_a != mask_b).mean() > SAME_SHAPE_TOLERANCE:
            return False
    return True


def save_png(alpha, rgb, path):
    icon = Image.new('RGBA', (SIZE, SIZE), rgb + (0,))
    icon.putalpha(alpha)
    icon.save(path, optimize=True)


def light_frame(alpha):
    a = np.asarray(alpha)
    frame = Image.fromarray(np.where(a >= 128, 1, 0).astype(np.uint8), 'P')
    frame.putpalette([255, 255, 255, 0, 0, 0])      # 0 = transparent, 1 = black
    return frame


def dark_frame(alpha):
    a = np.asarray(alpha).astype(np.float32) / 255
    level = np.clip(np.rint(a * (DARK_LEVELS - 1)), 0, DARK_LEVELS - 1).astype(np.uint8)
    frame = Image.fromarray(np.where(a >= 0.125, np.maximum(level, 1), 0).astype(np.uint8), 'P')
    palette = []
    for i in range(DARK_LEVELS):                       # 0 = transparent; 1.. = bg -> white
        v = round(DARK_BG + (255 - DARK_BG) * i / (DARK_LEVELS - 1))
        palette += [v, v, v]
    frame.putpalette(palette)
    return frame


def save_gif(frames, make_frame, path):
    images = [make_frame(alpha) for alpha, _ in frames]
    images[0].save(path, save_all=True, append_images=images[1:], duration=[d for _, d in frames],
                   loop=0, transparency=0, disposal=2, optimize=False)   # loop=0: repeat forever


def build(slug):
    src = os.path.join(ROOT, 'assets', 'icon-sources', slug)
    out = os.path.join(ROOT, 'public', 'projects', slug)
    os.makedirs(out, exist_ok=True)
    scale = ART_SCALE.get(slug, 1.0)
    light_path = os.path.join(src, 'light.gif')
    dark_path = os.path.join(src, 'dark.gif')
    light = frames_coverage(light_path, scale)
    dark = light
    if os.path.exists(dark_path):
        dark = frames_coverage(dark_path, scale, from_luminance=True)
        if same_shape(light_path, dark_path):
            light = dark
    # The resting icons come from the original drawings when there are any, otherwise from frame 0.
    light_icon, dark_icon = light[0][0], dark[0][0]
    light_still = os.path.join(src, 'light.png')
    dark_still = os.path.join(src, 'dark.png')
    if os.path.exists(light_still):
        light_icon = dark_icon = still_coverage(light_still, scale)
    if os.path.exists(dark_still):
        dark_icon = still_coverage(dark_still, scale)
    for theme, icon, frame in (('light', light_icon, light[0][0]), ('dark', dark_icon, dark[0][0])):
        match = overlap(icon, frame)
        if match < STILL_MIN_OVERLAP:
            sys.exit(f'{slug}: the {theme} icon does not match frame 0 of the hover GIF (overlap {match:.2f}); '
                     'draw the still on the same square canvas as the GIF')
    save_png(light_icon, (0, 0, 0), os.path.join(out, 'icon.png'))
    save_png(dark_icon, (255, 255, 255), os.path.join(out, 'icon_dark.png'))
    save_gif(light, light_frame, os.path.join(out, 'icon_hover.gif'))
    save_gif(dark, dark_frame, os.path.join(out, 'icon_hover_dark.gif'))
    for name in ('icon.png', 'icon_dark.png', 'icon_hover.gif', 'icon_hover_dark.gif'):
        print(f'  {slug}/{name:22s} {os.path.getsize(os.path.join(out, name)) // 1024:4d} KB')


if __name__ == '__main__':
    for slug in sys.argv[1:] or sorted(os.listdir(os.path.join(ROOT, 'assets', 'icon-sources'))):
        build(slug)
