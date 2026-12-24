#!/usr/bin/env python3
import base64
import colorsys
import io
import os

from PIL import Image, ImageChops, ImageDraw, ImageFilter

OUT = os.path.join(os.path.dirname(__file__), "..", "apps", "vega", "src", "bench", "assets")
os.makedirs(OUT, exist_ok=True)

CARD = (384, 216)
BACKDROP = (1280, 720)
BLUR_SOURCE = (320, 180)
CARD_RADIUS = 12
SHADOW_BLUR = 40
SHADOW_OFFSET_Y = 20
SHADOW_ALPHA = 0.6


def gradient(size, hue, shift):
    w, h = size
    img = Image.new("RGB", size)
    px = img.load()
    for y in range(h):
        for x in range(w):
            t = (x / w * 0.6 + y / h * 0.4)
            r, g, b = colorsys.hsv_to_rgb((hue + shift * t) % 1.0, 0.55, 0.35 + 0.5 * t)
            px[x, y] = (int(r * 255), int(g * 255), int(b * 255))
    draw = ImageDraw.Draw(img)
    for i in range(6):
        cx = int(w * (0.15 + 0.15 * i))
        cy = int(h * (0.3 + 0.4 * ((i * 37) % 10) / 10))
        radius = int(min(w, h) * (0.08 + 0.02 * (i % 3)))
        draw.ellipse([cx - radius, cy - radius, cx + radius, cy + radius], outline=(255, 255, 255), width=3)
    return img


for i in range(6):
    gradient(CARD, i / 6, 0.12).save(os.path.join(OUT, f"card{i + 1}.png"), optimize=True)

gradient(BACKDROP, 0.58, 0.15).save(os.path.join(OUT, "backdrop-a.png"), optimize=True)
gradient(BACKDROP, 0.08, 0.2).save(os.path.join(OUT, "backdrop-b.png"), optimize=True)
gradient(BLUR_SOURCE, 0.75, 0.2).save(os.path.join(OUT, "blur-source.png"), optimize=True)

margin = SHADOW_BLUR * 2
w, h = CARD[0] + margin * 2, CARD[1] + margin * 2
mask = Image.new("L", (w, h), 0)
ImageDraw.Draw(mask).rounded_rectangle(
    [margin, margin + SHADOW_OFFSET_Y, margin + CARD[0], margin + SHADOW_OFFSET_Y + CARD[1]],
    radius=CARD_RADIUS,
    fill=int(255 * SHADOW_ALPHA),
)
mask = mask.filter(ImageFilter.GaussianBlur(SHADOW_BLUR / 2))
shadow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
shadow.putalpha(mask)
shadow.save(os.path.join(OUT, "shadow-card.png"), optimize=True)

ACCUEIL_ART = os.path.join(OUT, "..", "accueilArt.bench.ts")
ACCUEIL_HUES = ((0.58, 0.15), (0.08, 0.2), (0.33, 0.18))
JPEG_QUALITY = 70


def data_uri(img):
    buffer = io.BytesIO()
    img.save(buffer, format="JPEG", quality=JPEG_QUALITY)
    return "data:image/jpeg;base64," + base64.b64encode(buffer.getvalue()).decode("ascii")


with open(ACCUEIL_ART, "w", encoding="utf-8") as out:
    out.write("export const ACCUEIL_ARTS: readonly string[] = [\n")
    for hue, shift in ACCUEIL_HUES:
        out.write("  '" + data_uri(gradient(BACKDROP, hue, shift)) + "',\n")
    out.write("];\n")

print("assets:", sorted(os.listdir(OUT)))
