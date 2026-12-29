"""Dessine les images de l'appli : python3 tools/make-images.py"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent


def unit(d, cx, cy, w, air=True):
    h = w * 0.30
    x, y = cx - w / 2, cy - h / 2
    d.rounded_rectangle([x, y, x + w, y + h], w * 0.045, fill="#FFFFFF", outline="#C9D3DE", width=max(1, int(w * 0.006)))
    d.line([x + w * .05, y + h * .66, x + w * .95, y + h * .66], fill="#D5DDE6", width=max(1, int(w * .006)))
    d.rounded_rectangle([x + w * .08, y + h * .76, x + w * .92, y + h * .87], w * .015, fill="#5D6B7A")
    r = w * .011
    d.ellipse([x + w * .87 - r, y + h * .5 - r, x + w * .87 + r, y + h * .5 + r], fill="#2FBF71")
    if air:
        for i, c in enumerate(["#FFB27A", "#FF9A5A", "#FFB27A"]):
            sx = cx + (i - 1) * w * .24
            pts = []
            import math
            for k in range(41):
                p = k / 40
                pts.append((sx + math.sin(p * 2 * math.pi) * w * .03, y + h * 1.18 + p * h * .85))
            d.line(pts, fill=c, width=max(2, int(w * .022)), joint="curve")


def picture(size, bg):
    s = 3
    W, H = size[0] * s, size[1] * s
    im = Image.new("RGB", (W, H), bg[0])
    d = ImageDraw.Draw(im)
    if len(bg) > 1:
        a, b = [tuple(int(c[i:i + 2], 16) for i in (1, 3, 5)) for c in bg]
        for yy in range(H):
            f = yy / H
            d.line([0, yy, W, yy], fill=tuple(int(p + (q - p) * f) for p, q in zip(a, b)))
    unit(d, W / 2, H * .40, min(W * .74, H * 1.0))
    return im.resize(size, Image.LANCZOS)


for name, size in {"small": (250, 175), "large": (500, 350), "xlarge": (1000, 700)}.items():
    picture(size, ["#0B5CAD", "#5FA8E6"]).save(ROOT / f"assets/images/{name}.png", optimize=True)
for name, n in {"small": 75, "large": 500, "xlarge": 1000}.items():
    picture((n, n), ["#FFFFFF"]).save(ROOT / f"drivers/clim/assets/images/{name}.png", optimize=True)
