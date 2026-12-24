#!/usr/bin/env python3
import json
import os

from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(__file__), "..")
TOKENS = json.load(open(os.path.join(ROOT, "docs", "identite", "tokens.json")))
OUT = os.path.join(ROOT, "packages", "shared-ui", "src", "assets", "images")

SHADOW = TOKENS["focus"]["shadow"]
RADIUS = TOKENS["card"]["radius"]
MARGIN = SHADOW["blur"] * 2

for variant in ("resume", "landscape", "poster"):
    size = TOKENS["card"][variant]
    w, h = size["width"] + MARGIN * 2, size["height"] + MARGIN * 2
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        [MARGIN, MARGIN + SHADOW["offsetY"], MARGIN + size["width"], MARGIN + SHADOW["offsetY"] + size["height"]],
        radius=RADIUS,
        fill=int(255 * SHADOW["alpha"]),
    )
    mask = mask.filter(ImageFilter.GaussianBlur(SHADOW["blur"] / 2))
    image = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    image.putalpha(mask)
    path = os.path.join(OUT, f"shadow-{variant}.png")
    image.save(path, optimize=True)
    print(path, image.size, os.path.getsize(path))
