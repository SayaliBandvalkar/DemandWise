"""Generate the raster DemandWise brand assets from the vector design.

The source of truth is the SVG mark in frontend/public/favicon.svg (and the
matching React component frontend/src/components/Logo.tsx). This script
redraws the same geometry with Pillow and writes:

    frontend/public/favicon.png    32×32 tab icon fallback
    frontend/public/favicon.ico    16/32/48 multi-size icon
    frontend/public/logo-icon.png  180×180 apple-touch icon
    frontend/public/logo.png       horizontal mark + wordmark

Run from the repository root:  python scripts/make_favicon.py
"""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

PUBLIC = Path(__file__).resolve().parent.parent / "frontend" / "public"

BG = (26, 28, 32, 255)  # #1A1C20
GOLD = (200, 169, 106, 255)  # #C8A96A
GOLD_SOFT = (227, 207, 163, 255)  # #E3CFA3
GOLD_RING = (200, 169, 106, 90)
TEXT = (244, 241, 234, 255)  # #F4F1EA

SS = 8  # supersampling factor for smooth edges


def draw_mark(size: int) -> Image.Image:
    """Draw the 64-unit mark at `size` px (supersampled, then downscaled)."""
    big = size * SS
    u = big / 64.0
    img = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    # Rounded tile with a faint gold ring
    d.rounded_rectangle([1 * u, 1 * u, 63 * u, 63 * u], radius=16 * u, fill=BG, outline=GOLD_RING, width=max(1, round(1.5 * u)))

    # "D": stem + top/bottom bars + right semicircle (centre (31,32), r=16.5)
    w = max(1, round(3 * u))
    d.line([(19 * u, 15.5 * u), (31 * u, 15.5 * u)], fill=GOLD, width=w)
    d.line([(19 * u, 48.5 * u), (31 * u, 48.5 * u)], fill=GOLD, width=w)
    d.line([(19 * u, 15.5 * u - w / 2), (19 * u, 48.5 * u + w / 2)], fill=GOLD, width=w)
    r = 16.5 * u
    cx, cy = 31 * u, 32 * u
    d.arc([cx - r - w / 2, cy - r - w / 2, cx + r + w / 2, cy + r + w / 2], start=-90, end=90, fill=GOLD, width=w)

    # Rising bars
    for x, y, h, colour in ((24, 35, 8, GOLD), (30.5, 30, 13, GOLD), (37, 24, 19, GOLD_SOFT)):
        d.rounded_rectangle([x * u, y * u, (x + 4) * u, (y + h) * u], radius=1 * u, fill=colour)

    return img.resize((size, size), Image.LANCZOS)


def load_font(names: list[str], size: int) -> ImageFont.FreeTypeFont:
    for name in names:
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default()


def draw_wordmark_logo(height: int = 160) -> Image.Image:
    """Horizontal logo: mark + 'Demand' (serif) + 'Wise' (gold italic serif)."""
    mark = draw_mark(height)
    font_size = int(height * 0.5)
    serif = load_font(["georgia.ttf", "C:/Windows/Fonts/georgia.ttf", "DejaVuSerif.ttf"], font_size)
    serif_it = load_font(["georgiai.ttf", "C:/Windows/Fonts/georgiai.ttf", "DejaVuSerif-Italic.ttf"], font_size)

    gap = int(height * 0.28)
    w1 = serif.getlength("Demand")
    w2 = serif_it.getlength("Wise")
    width = int(height + gap + w1 + w2 + height * 0.1)
    img = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    img.paste(mark, (0, 0), mark)
    d = ImageDraw.Draw(img)
    baseline_y = height / 2
    x = height + gap
    d.text((x, baseline_y), "Demand", font=serif, fill=TEXT, anchor="lm")
    d.text((x + w1, baseline_y), "Wise", font=serif_it, fill=GOLD, anchor="lm")
    return img


def main() -> None:
    draw_mark(32).save(PUBLIC / "favicon.png")
    draw_mark(256).save(PUBLIC / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    draw_mark(180).save(PUBLIC / "logo-icon.png")
    draw_wordmark_logo(160).save(PUBLIC / "logo.png")
    print("Brand assets written to", PUBLIC)


if __name__ == "__main__":
    main()
