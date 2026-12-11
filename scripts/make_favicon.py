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

BG = (63, 82, 69, 255)  # #3F5245 deep sage
IVORY = (243, 239, 231, 255)  # #F3EFE7 linen
RING = (243, 239, 231, 56)
TERRACOTTA = (192, 113, 79, 255)  # #C0714F
TERRACOTTA_MID = (211, 139, 105, 255)  # #D38B69
TERRACOTTA_SOFT = (232, 169, 139, 255)  # #E8A98B
TEXT = (47, 58, 49, 255)  # #2F3A31 forest ink (wordmark is for light backgrounds)

SS = 8  # supersampling factor for smooth edges


def draw_mark(size: int) -> Image.Image:
    """Draw the 64-unit mark at `size` px (supersampled, then downscaled)."""
    big = size * SS
    u = big / 64.0
    img = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    # Rounded tile with a faint gold ring
    d.rounded_rectangle([1 * u, 1 * u, 63 * u, 63 * u], radius=16 * u, fill=BG, outline=RING, width=max(1, round(1.5 * u)))

    # "D": stem + top/bottom bars + right semicircle (centre (31,32), r=16.5)
    w = max(1, round(3 * u))
    d.line([(19 * u, 15.5 * u), (31 * u, 15.5 * u)], fill=IVORY, width=w)
    d.line([(19 * u, 48.5 * u), (31 * u, 48.5 * u)], fill=IVORY, width=w)
    d.line([(19 * u, 15.5 * u - w / 2), (19 * u, 48.5 * u + w / 2)], fill=IVORY, width=w)
    r = 16.5 * u
    cx, cy = 31 * u, 32 * u
    d.arc([cx - r - w / 2, cy - r - w / 2, cx + r + w / 2, cy + r + w / 2], start=-90, end=90, fill=IVORY, width=w)

    # Rising bars
    for x, y, h, colour in ((24, 35, 8, TERRACOTTA), (30.5, 30, 13, TERRACOTTA_MID), (37, 24, 19, TERRACOTTA_SOFT)):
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
    """Horizontal logo: mark + 'Demand' (serif) + 'Wise' (terracotta italic serif)."""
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
    d.text((x + w1, baseline_y), "Wise", font=serif_it, fill=TERRACOTTA, anchor="lm")
    return img


def main() -> None:
    draw_mark(32).save(PUBLIC / "favicon.png")
    draw_mark(256).save(PUBLIC / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    draw_mark(180).save(PUBLIC / "logo-icon.png")
    draw_wordmark_logo(160).save(PUBLIC / "logo.png")
    print("Brand assets written to", PUBLIC)


if __name__ == "__main__":
    main()
