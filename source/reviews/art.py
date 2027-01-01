"""Draws the blue curtains: one per review, cut to the film's screen shape, plus share images.

Reads a JSON job list on stdin. Needs only Pillow. The fold maths matches source/reviews/curtain.js.
"""
import json, math, random, sys
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

HERE = Path(__file__).parent
STOPS = [(0.0, (4, 9, 38)), (0.22, (9, 24, 88)), (0.5, (23, 58, 178)), (0.76, (56, 104, 232)), (1.0, (148, 186, 255))]


def ramp(v):
    v = min(1.0, max(0.0, v))
    for (a, ca), (b, cb) in zip(STOPS, STOPS[1:]):
        if v <= b:
            t = (v - a) / (b - a)
            return tuple(round(x + (y - x) * t) for x, y in zip(ca, cb))
    return STOPS[-1][1]


LUT = [ramp(i / 1023) for i in range(1024)]


def curtain(width, height, seed=0, light=(0.66, 0.34), lift=1.0):
    """Shade folds at low resolution, then scale up; folds are smooth so nothing is lost."""
    rng = random.Random(seed)
    w = 420
    h = max(120, round(w * height / width))
    aspect = width / height
    folds = (6.2 + rng.random() * 2.6) * max(0.62, aspect / 1.6)
    a, b, c = (rng.random() * 6.283 for _ in range(3))
    img = Image.new('RGB', (w, h))
    px = img.load()
    for j in range(h):
        y = j / (h - 1)
        drape = 0.10 * math.sin(y * 2.1 + a) * y
        for i in range(w):
            x = i / (w - 1)
            p = (x + drape * (x - 0.5) * 0.5) * folds + 0.10 * math.sin(y * 2.6 + x * 5 + b)
            t = p * 6.28318
            u1, u2, u3 = t + 0.55 * math.sin(t * 0.5 + a), t * 0.53 + b, t * 2.31 + c
            hgt = math.cos(u1) + 0.5 * math.cos(u2) + 0.16 * math.cos(u3)
            slope = -math.sin(u1) - 0.27 * math.sin(u2) - 0.37 * math.sin(u3)
            occ = 0.5 + 0.5 * hgt / 1.66
            side = 0.5 + 0.5 * slope / 1.64
            body = (occ ** 1.25) * (0.42 + 0.72 * side)
            dx, dy = (x - light[0]) * 1.25, (y - light[1]) * 1.1
            spot = math.exp(-(dx * dx + dy * dy) * 3.2)
            foot = 0.24 * math.exp(-(1 - y) * 9) * occ
            v = body * (0.25 + 1.02 * spot) * lift + foot + 0.02
            px[i, j] = LUT[min(1023, max(0, int(v * 1023)))]
    img = img.resize((width, height), Image.Resampling.BICUBIC)
    # A little grain keeps the dark blues from banding.
    grain = Image.effect_noise((width, height), 7).convert('RGB')
    return ImageChops.add(img, grain, scale=1, offset=-128)


def font(size, weight=300):
    return ImageFont.truetype(str(HERE / 'fonts' / f'ysabeau-{weight}.ttf'), size)


def wrap(draw, text, face, width):
    lines, line = [], ''
    for word in text.split():
        trial = (line + ' ' + word).strip()
        if line and draw.textlength(trial, font=face) > width:
            lines.append(line)
            line = word
        else:
            line = trial
    return lines + [line]


def star(draw, x, y, r, fill):
    pts = []
    for k in range(10):
        rad = r if k % 2 == 0 else r * 0.45
        ang = -math.pi / 2 + k * math.pi / 5
        pts.append((x + rad * math.cos(ang), y + rad * math.sin(ang)))
    draw.polygon(pts, fill=fill)


def share(job):
    W, H, S = 1200, 630, 2
    img = curtain(W, H, job['seed'], (0.72, 0.3), 0.92)
    shade = Image.linear_gradient('L').resize((W, H)).point(lambda v: int(v * 0.62))
    img.paste(Image.new('RGB', (W, H), (5, 12, 50)), mask=shade)
    img = img.resize((W * S, H * S), Image.Resampling.BICUBIC)
    d = ImageDraw.Draw(img)
    pale = (238, 245, 255)
    left, width = 72 * S, (W - 144) * S
    size = 92
    while True:
        face = font(size * S)
        lines = wrap(d, job['title'], face, width)
        if len(lines) <= 3 and max(d.textlength(l, font=face) for l in lines) <= width or size <= 44:
            break
        size -= 6
    y = (H - 72) * S
    small = font(30 * S, 600)
    d.text((left, y), job.get('foot', 'drews.click'), font=small, fill=pale, anchor='ls')
    y -= 66 * S
    if job.get('rating'):
        r = 21 * S
        for k in range(5):
            cx, cy = left + r + k * 54 * S, y - r + 4 * S
            star(d, cx, cy, r, (46, 78, 176))
            part = min(1, max(0, job['rating'] - k))
            if part:
                layer = Image.new('L', img.size, 0)
                star(ImageDraw.Draw(layer), cx, cy, r, 255)
                if part < 1:
                    ImageDraw.Draw(layer).rectangle((cx, 0, img.width, img.height), fill=0)
                img.paste(Image.new('RGB', img.size, pale), mask=layer)
        y -= 74 * S
    for line in reversed(lines):
        d.text((left - 3 * S, y), line, font=face, fill=pale, anchor='ls')
        y -= round(size * 1.02) * S
    return img.resize((W, H), Image.Resampling.LANCZOS)


def icon():
    img = curtain(512, 512, 5, (0.5, 0.4), 1.25).resize((180, 180), Image.Resampling.LANCZOS)
    return img


for job in json.load(sys.stdin):
    out = Path(job['out'])
    out.parent.mkdir(parents=True, exist_ok=True)
    if job['kind'] == 'share':
        share(job).save(out, quality=86, optimize=True, progressive=True)
    elif job['kind'] == 'icon':
        icon().save(out, optimize=True)
    else:
        curtain(job['width'], job['height'], job['seed'], tuple(job.get('light', (0.66, 0.34))), job.get('lift', 1.0)).save(out, quality=job.get('quality', 62), method=6)
