#!/usr/bin/env python3
"""Build product cut-outs and the three prepared demo ad videos.

Requires Pillow and ffmpeg. Run from the repo root:
    /path/to/venv/bin/python tools/build_assets.py
    FFMPEG=/path/to/ffmpeg /path/to/venv/bin/python tools/build_assets.py

The clips are prepared demo footage animated from Micron's own public product
photos. They are not Runware renders. Live Runware rendering is a separate path.
"""
from __future__ import annotations

import os
import subprocess
from collections import deque
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
PUB = ROOT / "public"
MEDIA = PUB / "media"
FONTS = PUB / "fonts"
FRAMES = ROOT / "tools" / "frames"
FFMPEG = os.environ.get("FFMPEG") or "/tmp/cf/bin/ffmpeg"

W, H = 720, 1280
PANEL_Y = 804
DURATION = 6
FPS = 24

INK = (11, 13, 12)
CREAM = (244, 241, 232)

THEMES = {
    "cost": {
        "src": "micron-1.png",
        "bg": "#D8FF5C",
        "circle": "#EAFF9E",
        "panel": "#0B0D0C",
        "ink": "#F4F1E8",
        "muted": "#A9B49F",
        "accent": "#D8FF5C",
        "topInk": "#0B0D0C",
        "chipBg": "#D8FF5C",
        "chipInk": "#0B0D0C",
        "index": "01 / 03",
        "brand": "MICRON",
        "kicker": "OWNERSHIP COST",
        "lines": ["NO ONGOING", "SAAS FEES."],
        "sub": ["Micron does not charge ongoing SaaS", "subscription fees for this machine."],
        "foot": "Payment, network and other third-party services may cost extra.",
        "chip": "Source · micronvending.com",
    },
    "speed": {
        "src": "micron-2.png",
        "bg": "#FF6A3D",
        "circle": "#FF8E6C",
        "panel": "#F3EEE4",
        "ink": "#0B0D0C",
        "muted": "#605D55",
        "accent": "#FF5A2A",
        "topInk": "#0B0D0C",
        "chipBg": "#0B0D0C",
        "chipInk": "#F3EEE4",
        "index": "02 / 03",
        "brand": "MICRON",
        "kicker": "CAPACITY & LEAD TIME",
        "lines": ["800 UNITS", "A MONTH."],
        "sub": ["30–50 day lead time.", "Minimum order: 1 unit."],
        "foot": "As published on Micron's product page.",
        "chip": "Source · micronvending.com",
    },
    "support": {
        "src": "micron-3.png",
        "bg": "#0E3A2D",
        "circle": "#1C5744",
        "panel": "#EDE6D6",
        "ink": "#0B0D0C",
        "muted": "#5D5A51",
        "accent": "#0E3A2D",
        "topInk": "#F4F1E8",
        "chipBg": "#0B0D0C",
        "chipInk": "#EDE6D6",
        "index": "03 / 03",
        "brand": "MICRON",
        "kicker": "WARRANTY",
        "lines": ["18-MONTH", "WARRANTY."],
        "sub": ["Free replacement parts.", "Online technical support."],
        "foot": "Micron's published warranty terms.",
        "chip": "Source · micronvending.com",
    },
}


def hexrgb(value: str) -> tuple[int, int, int]:
    value = value.lstrip("#")
    return tuple(int(value[i : i + 2], 16) for i in (0, 2, 4))


def font(name: str, size: int, weight: int | None = None) -> ImageFont.FreeTypeFont:
    f = ImageFont.truetype(str(FONTS / name), size)
    if weight is not None:
        try:
            f.set_variation_by_axes([weight])
        except Exception:
            pass
    return f


def remove_white_bg(path: Path) -> Image.Image:
    """Make the exterior white studio background transparent, keeping interior whites."""
    img = Image.open(path).convert("RGBA")
    w, h = img.size
    px = img.load()
    seen = [[False] * w for _ in range(h)]
    q: deque[tuple[int, int]] = deque()

    def is_white(x: int, y: int) -> bool:
        r, g, b, _ = px[x, y]
        return r >= 236 and g >= 236 and b >= 236 and max(r, g, b) - min(r, g, b) <= 16

    for x in range(w):
        for y in (0, h - 1):
            if is_white(x, y) and not seen[y][x]:
                seen[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if is_white(x, y) and not seen[y][x]:
                seen[y][x] = True
                q.append((x, y))
    while q:
        x, y = q.popleft()
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= nx < w and 0 <= ny < h and not seen[ny][nx] and is_white(nx, ny):
                seen[ny][nx] = True
                q.append((nx, ny))
    alpha = Image.new("L", (w, h), 255)
    ap = alpha.load()
    for y in range(h):
        for x in range(w):
            if seen[y][x]:
                ap[x, y] = 0
    # Soften the cut edge slightly.
    alpha = alpha.filter(ImageFilter.GaussianBlur(0.7))
    img.putalpha(alpha)
    bbox = img.getbbox()
    return img.crop(bbox)


def spaced_text(draw: ImageDraw.ImageDraw, xy, text: str, fnt, fill, spacing: int = 2) -> None:
    x, y = xy
    for ch in text:
        draw.text((x, y), ch, font=fnt, fill=fill)
        x += draw.textlength(ch, font=fnt) + spacing


def fit_font(name: str, weight: int, text: str, max_width: int, start: int) -> ImageFont.FreeTypeFont:
    size = start
    while size > 40:
        f = font(name, size, weight)
        if ImageDraw.Draw(Image.new("RGB", (10, 10))).textlength(text, font=f) <= max_width:
            return f
        size -= 2
    return font(name, 40, weight)


def draw_machine(base: Image.Image, cutout: Image.Image, target_h: int, center_x: int, bottom_y: int, shadow: bool = True) -> None:
    ratio = target_h / cutout.height
    mw = int(cutout.width * ratio)
    mh = target_h
    m = cutout.resize((mw, mh), Image.LANCZOS)
    x = center_x - mw // 2
    y = bottom_y - mh
    if shadow:
        sh = Image.new("RGBA", base.size, (0, 0, 0, 0))
        sd = ImageDraw.Draw(sh)
        sd.ellipse(
            [center_x - int(mw * 0.52), bottom_y - 26, center_x + int(mw * 0.52), bottom_y + 20],
            fill=(0, 0, 0, 95),
        )
        sh = sh.filter(ImageFilter.GaussianBlur(16))
        base.alpha_composite(sh)
    base.alpha_composite(m, (x, y))


def build_frame(theme_id: str, cutouts: dict[str, Image.Image], baked: bool) -> Image.Image:
    t = THEMES[theme_id]
    canvas = Image.new("RGBA", (W, H), (*hexrgb(t["bg"]), 255))
    d = ImageDraw.Draw(canvas)

    # Backdrop circle + thin orbit ring behind the machine.
    cx, cy, r = 360, 402, 292
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(*hexrgb(t["circle"]), 255))
    d.ellipse([cx - r - 18, cy - r - 18, cx + r + 18, cy + r + 18], outline=(*hexrgb(t["topInk"]), 48), width=2)

    # Small editorial marks in the top corners.
    mark = hexrgb(t["topInk"])
    for x, y, dx, dy in ((30, 76, 1, 1), (W - 30, 76, -1, 1), (30, PANEL_Y - 24, 1, -1), (W - 30, PANEL_Y - 24, -1, -1)):
        d.line([x, y, x + dx * 16, y], fill=(*mark, 150), width=2)
        d.line([x, y, x, y + dy * 16], fill=(*mark, 150), width=2)

    # Bottom panel.
    d.rectangle([0, PANEL_Y, W, H], fill=(*hexrgb(t["panel"]), 255))
    d.rectangle([0, PANEL_Y, W, PANEL_Y + 7], fill=(*hexrgb(t["chipBg"]), 255))

    # Machine.
    cutout = cutouts[theme_id]
    target_h = 790 if theme_id == "cost" else 800
    draw_machine(canvas, cutout, target_h, 360, PANEL_Y + 2)

    if baked:
        top_ink = hexrgb(t["topInk"])
        ink = hexrgb(t["ink"])
        muted = hexrgb(t["muted"])
        d = ImageDraw.Draw(canvas)
        spaced_text(d, (34, 34), t["brand"], font("InterTight.ttf", 23, 800), (*top_ink, 255), spacing=2)
        d.text((W - 34, 37), t["index"], font=font("IBMPlexMono-Medium.ttf", 14), fill=(*top_ink, 220), anchor="ra")

        x = 40
        spaced_text(d, (x, PANEL_Y + 34), t["kicker"], font("IBMPlexMono-Medium.ttf", 14), (*(hexrgb(t["accent"]) if theme_id == "cost" else muted), 255), spacing=2)

        y = PANEL_Y + 60
        for line in t["lines"]:
            f = fit_font("InterTight.ttf", 860, line, 632, 93)
            d.text((x - 3, y), line, font=f, fill=(*ink, 255), stroke_width=0)
            y += 82

        y = PANEL_Y + 242
        for line in t["sub"]:
            d.text((x, y), line, font=font("InterTight.ttf", 21, 520), fill=(*ink, 235))
            y += 27

        d.text((x, PANEL_Y + 306), t["foot"], font=font("InterTight.ttf", 13.5, 430), fill=(*muted, 255))

        # Source chip.
        chip_font = font("IBMPlexMono-Medium.ttf", 14)
        chip_w = int(d.textlength(t["chip"], font=chip_font)) + 54
        chip = [x, PANEL_Y + 352, x + chip_w, PANEL_Y + 400]
        d.rounded_rectangle(chip, radius=24, fill=(*hexrgb(t["chipBg"]), 255))
        cc = hexrgb(t["chipInk"])
        # tiny north-east arrow in a circle
        acx, acy = x + 25, (chip[1] + chip[3]) // 2
        d.ellipse([acx - 11, acy - 11, acx + 11, acy + 11], outline=(*cc, 255), width=2)
        d.line([acx - 4, acy + 4, acx + 4, acy - 4], fill=(*cc, 255), width=2)
        d.line([acx - 2, acy - 4, acx + 4, acy - 4], fill=(*cc, 255), width=2)
        d.line([acx + 4, acy - 4, acx + 4, acy + 2], fill=(*cc, 255), width=2)
        d.text((x + 44, (chip[1] + chip[3]) // 2 - 1), t["chip"], font=chip_font, fill=(*cc, 255), anchor="lm")

        # Claimframe signature.
        mark_col = muted if theme_id != "cost" else hexrgb(t["accent"])
        d.rounded_rectangle([W - 162, PANEL_Y + 363, W - 144, PANEL_Y + 381], radius=4, fill=(*mark_col, 255))
        d.text((W - 136, PANEL_Y + 372), "CLAIMFRAME", font=font("IBMPlexMono-Medium.ttf", 11), fill=(*muted, 255), anchor="lm")

    return canvas.convert("RGB")


def build_overlay_png(theme_id: str, cutouts: dict[str, Image.Image]) -> Image.Image:
    """Transparent full-size text overlay for the baked ad."""
    # Reuse the baked draw by rendering baked and cleaning? Simpler: re-run the
    # same text placement on an RGBA canvas.
    t = THEMES[theme_id]
    canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    top_ink = hexrgb(t["topInk"])
    ink = hexrgb(t["ink"])
    muted = hexrgb(t["muted"])
    d = ImageDraw.Draw(canvas)
    spaced_text(d, (34, 34), t["brand"], font("InterTight.ttf", 23, 800), (*top_ink, 255), spacing=2)
    d.text((W - 34, 37), t["index"], font=font("IBMPlexMono-Medium.ttf", 14), fill=(*top_ink, 220), anchor="ra")
    x = 40
    kicker_col = hexrgb(t["accent"]) if theme_id == "cost" else muted
    spaced_text(d, (x, PANEL_Y + 34), t["kicker"], font("IBMPlexMono-Medium.ttf", 14), (*kicker_col, 255), spacing=2)
    y = PANEL_Y + 60
    for line in t["lines"]:
        f = fit_font("InterTight.ttf", 860, line, 632, 93)
        d.text((x - 3, y), line, font=f, fill=(*ink, 255))
        y += 82
    y = PANEL_Y + 242
    for line in t["sub"]:
        d.text((x, y), line, font=font("InterTight.ttf", 21, 520), fill=(*ink, 235))
        y += 27
    d.text((x, PANEL_Y + 306), t["foot"], font=font("InterTight.ttf", 13.5, 430), fill=(*muted, 255))
    chip_font = font("IBMPlexMono-Medium.ttf", 14)
    chip_w = int(d.textlength(t["chip"], font=chip_font)) + 54
    chip = [x, PANEL_Y + 352, x + chip_w, PANEL_Y + 400]
    d.rounded_rectangle(chip, radius=24, fill=(*hexrgb(t["chipBg"]), 255))
    cc = hexrgb(t["chipInk"])
    acx, acy = x + 25, (chip[1] + chip[3]) // 2
    d.ellipse([acx - 11, acy - 11, acx + 11, acy + 11], outline=(*cc, 255), width=2)
    d.line([acx - 4, acy + 4, acx + 4, acy - 4], fill=(*cc, 255), width=2)
    d.line([acx - 2, acy - 4, acx + 4, acy - 4], fill=(*cc, 255), width=2)
    d.line([acx + 4, acy - 4, acx + 4, acy + 2], fill=(*cc, 255), width=2)
    d.text((x + 44, (chip[1] + chip[3]) // 2 - 1), t["chip"], font=chip_font, fill=(*cc, 255), anchor="lm")
    mark_col = hexrgb(t["accent"]) if theme_id == "cost" else muted
    d.rounded_rectangle([W - 162, PANEL_Y + 363, W - 144, PANEL_Y + 381], radius=4, fill=(*mark_col, 255))
    d.text((W - 136, PANEL_Y + 372), "CLAIMFRAME", font=font("IBMPlexMono-Medium.ttf", 11), fill=(*muted, 255), anchor="lm")
    return canvas


def ffmpeg(args: list[str]) -> None:
    result = subprocess.run([FFMPEG, "-hide_banner", "-loglevel", "error", "-y", *args], capture_output=True, text=True)
    if result.returncode != 0:
        raise SystemExit(f"ffmpeg failed:\n{result.stderr}")


def main() -> None:
    MEDIA.mkdir(parents=True, exist_ok=True)
    FRAMES.mkdir(parents=True, exist_ok=True)
    ads_dir = MEDIA / "ads"
    ads_dir.mkdir(exist_ok=True)

    cutouts: dict[str, Image.Image] = {}
    for theme_id, t in THEMES.items():
        src = MEDIA / t["src"]
        cut = remove_white_bg(src)
        cutouts[theme_id] = cut
        n = {"cost": "1", "speed": "2", "support": "3"}[theme_id]
        cut.save(MEDIA / f"micron-cut-{n}.png", optimize=True)

    for theme_id in THEMES:
        clean = build_frame(theme_id, cutouts, baked=False)
        clean_path = FRAMES / f"{theme_id}-clean.png"
        clean.save(clean_path)

        baked = build_frame(theme_id, cutouts, baked=True)
        baked_path = FRAMES / f"{theme_id}-baked.png"
        baked.save(baked_path)

        overlay = build_overlay_png(theme_id, cutouts)
        overlay_path = FRAMES / f"{theme_id}-overlay.png"
        overlay.save(overlay_path)

        # Clean loop: slow push-in on the product.
        clean_mp4 = ads_dir / f"ad-{theme_id}.mp4"
        ffmpeg(
            [
                "-loop", "1", "-i", str(clean_path),
                "-vf",
                f"zoompan=z='min(zoom+0.00028,1.04)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={DURATION * FPS}:s={W}x{H}:fps={FPS},format=yuv420p",
                "-frames:v", str(DURATION * FPS),
                "-c:v", "libx264", "-preset", "medium", "-crf", "22",
                "-movflags", "+faststart", str(clean_mp4),
            ]
        )

        # Baked download / proof version: clean video + static text overlay.
        baked_mp4 = ads_dir / f"ad-{theme_id}-baked.mp4"
        ffmpeg(
            [
                "-i", str(clean_mp4),
                "-i", str(overlay_path),
                "-filter_complex", "[0:v][1:v]overlay=0:0:format=auto,format=yuv420p",
                "-c:v", "libx264", "-preset", "medium", "-crf", "22",
                "-movflags", "+faststart", str(baked_mp4),
            ]
        )

        # Posters.
        ffmpeg(["-i", str(clean_mp4), "-frames:v", "1", "-q:v", "2", str(ads_dir / f"ad-{theme_id}-poster.jpg")])
        ffmpeg(["-i", str(baked_mp4), "-frames:v", "1", "-q:v", "2", str(ads_dir / f"ad-{theme_id}-baked.jpg")])

        print(f"built {theme_id}: clean={clean_mp4.stat().st_size // 1024}KB baked={baked_mp4.stat().st_size // 1024}KB")


if __name__ == "__main__":
    main()
