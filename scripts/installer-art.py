"""Draws the installer's sidebar and header bitmaps from the Hopper mark.

Run on Windows (it uses Segoe UI): python scripts/installer-art.py
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = Path(__file__).resolve().parent.parent / "src-tauri" / "icons"
SCALE = 4  # drawn large, then scaled down for smooth edges

RAIL = (22, 17, 31)
INK = (26, 20, 36)
ORANGE, GREEN, BLUE = (255, 122, 61), (46, 229, 157), (110, 168, 255)
FONT_BOLD = "C:/Windows/Fonts/segoeuib.ttf"
FONT = "C:/Windows/Fonts/segoeui.ttf"


def mix(a, b, t):
    return tuple(round(x + (y - x) * t) for x, y in zip(a, b))


def gradient(t):
    return mix(ORANGE, GREEN, t * 2) if t < 0.5 else mix(GREEN, BLUE, (t - 0.5) * 2)


def logo(draw, x, y, size):
    """The mark from HopperLogo.tsx: viewBox 120, an arc, an arrow and three dots."""
    k = size / 120
    p = lambda px, py: (x + px * k, y + py * k)
    width = max(1, round(9 * k))
    # Arc: cubic bezier M24 70 C 24 6, 96 6, 96 62, colored by x like the SVG gradient.
    pts = [(24, 70), (24, 6), (96, 6), (96, 62)]
    prev = None
    for i in range(201):
        t = i / 200
        bx = sum(c * pt[0] for c, pt in zip(bernstein(t), pts))
        by = sum(c * pt[1] for c, pt in zip(bernstein(t), pts))
        if prev:
            color = gradient((bx - 24) / 72)
            draw.line([p(*prev), p(bx, by)], fill=color, width=width)
            r = width / 2
            cx, cy = p(bx, by)
            draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=color)
        prev = (bx, by)
    arrow = [(85, 54), (96, 66), (107, 54)]
    draw.line([p(*a) for a in arrow], fill=BLUE, width=width, joint="curve")
    for ax, ay in (arrow[0], arrow[2]):
        cx, cy = p(ax, ay)
        r = width / 2
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=BLUE)
    for cx, color in ((24, ORANGE), (60, GREEN), (96, BLUE)):
        (ox, oy), r = p(cx, 92), 13 * k
        draw.ellipse([ox - r, oy - r, ox + r, oy + r], fill=color)


def bernstein(t):
    u = 1 - t
    return (u**3, 3 * u * u * t, 3 * u * t * t, t**3)


def glow(img, center, radius, color, strength):
    layer = Image.new("RGB", img.size, (0, 0, 0))
    d = ImageDraw.Draw(layer)
    cx, cy = center
    d.ellipse([cx - radius, cy - radius, cx + radius, cy + radius], fill=color)
    layer = layer.filter(ImageFilter.GaussianBlur(radius * 0.6))
    return Image.blend(img, Image.composite(layer, img, layer.convert("L")), strength)


def sidebar():
    w, h = 164 * SCALE, 314 * SCALE
    img = Image.new("RGB", (w, h), RAIL)
    img = glow(img, (w * 0.1, h * 1.02), w * 0.55, ORANGE, 0.55)
    img = glow(img, (w * 0.55, h * 1.08), w * 0.5, GREEN, 0.35)
    img = glow(img, (w * 1.0, h * 0.98), w * 0.5, BLUE, 0.5)
    d = ImageDraw.Draw(img)
    size = 84 * SCALE
    logo(d, (w - size) / 2, 58 * SCALE, size)
    title = ImageFont.truetype(FONT_BOLD, 26 * SCALE)
    d.text((w / 2, 166 * SCALE), "Hopper", font=title, fill=(255, 255, 255), anchor="mm")
    body = ImageFont.truetype(FONT, 11 * SCALE)
    for i, line in enumerate(("Hop between your", "AI accounts")):
        d.text((w / 2, (192 + i * 15) * SCALE), line, font=body, fill=(196, 188, 210), anchor="mm")
    return img.resize((164, 314), Image.LANCZOS)


def header():
    w, h = 150 * SCALE, 57 * SCALE
    img = Image.new("RGB", (w, h), (255, 255, 255))
    d = ImageDraw.Draw(img)
    size = 38 * SCALE
    logo(d, 18 * SCALE, (h - size) / 2, size)
    title = ImageFont.truetype(FONT_BOLD, 19 * SCALE)
    d.text((62 * SCALE, h / 2), "Hopper", font=title, fill=INK, anchor="lm")
    return img.resize((150, 57), Image.LANCZOS)


if __name__ == "__main__":
    sidebar().save(OUT / "installer-sidebar.bmp")
    header().save(OUT / "installer-header.bmp")
    print("wrote", OUT / "installer-sidebar.bmp", "and", OUT / "installer-header.bmp")
