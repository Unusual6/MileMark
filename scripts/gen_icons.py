"""Generate MileMark PWA icons (no external dependencies beyond Pillow)."""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "icons"
OUT.mkdir(parents=True, exist_ok=True)

BG_TOP = (23, 33, 49)
BG_BOTTOM = (8, 11, 17)
LIME = (212, 255, 79)
CORAL = (255, 122, 92)
MUTED = (255, 255, 255, 46)


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def draw_icon(size: int, maskable: bool = False, rounded: bool = True) -> Image.Image:
    scale = 4
    s = size * scale
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # diagonal gradient background
    grad = Image.new("RGB", (s, s))
    px = grad.load()
    for y in range(s):
        for x in range(s):
            t = (x / s * 0.35 + y / s * 0.65)
            px[x, y] = lerp(BG_TOP, BG_BOTTOM, t)

    if rounded and not maskable:
        mask = Image.new("L", (s, s), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, s - 1, s - 1], radius=int(s * 0.225), fill=255)
        img.paste(grad, (0, 0), mask)
    else:
        img.paste(grad, (0, 0))

    # content scale: maskable icons need extra safe-zone padding
    k = 0.76 if maskable else 1.0

    def p(x, y):
        # coordinates designed on a 64x64 grid around the center
        cx, cy = 32, 32
        return (cx + (x - cx) * k) * s / 64, (cy + (y - cy) * k) * s / 64

    def stroke(points, width, fill, joint="curve"):
        pts = [p(*pt) for pt in points]
        w = max(1, int(width * k * s / 64))
        draw.line(pts, fill=fill, width=w, joint=joint)
        r = w / 2
        for (x, y) in (pts[0], pts[-1]):
            draw.ellipse([x - r, y - r, x + r, y + r], fill=fill)

    # mountain line (M-shaped ridge)
    stroke([(10, 45), (24.5, 19), (33.5, 33.5), (40, 24), (54, 45)], 4.6, LIME)
    # sun
    cx, cy = p(46.5, 15.5)
    rr = 4.2 * k * s / 64
    draw.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=CORAL)
    # ground line
    stroke([(13, 51.5), (51, 51.5)], 2.6, MUTED)

    return img.resize((size, size), Image.LANCZOS)


def main():
    targets = [
        ("icon-192.png", 192, False, True),
        ("icon-512.png", 512, False, True),
        ("icon-maskable-512.png", 512, True, False),
        ("apple-touch-icon.png", 180, False, False),
        ("favicon-32.png", 32, False, True),
    ]
    for name, size, maskable, rounded in targets:
        draw_icon(size, maskable=maskable, rounded=rounded).save(OUT / name)
        print("generated", name)


if __name__ == "__main__":
    main()
