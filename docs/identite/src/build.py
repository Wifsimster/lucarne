#!/usr/bin/env python3
"""Génère les SVG et PNG de l'identité lucarne à partir de tokens.json.

Usage : python3 build.py   (fontTools requis ; rsvg-convert pour les PNG)
Police : Inter (OFL-1.1), lue depuis /usr/share/fonts/opentype/inter/.
"""
import json, subprocess, pathlib
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

ROOT = pathlib.Path(__file__).resolve().parent.parent
T = json.loads((ROOT / "tokens.json").read_text())
C = {k: v["value"] for k, v in T["color"].items()}
FONT_DIR = pathlib.Path("/usr/share/fonts/opentype/inter")

# ---------- texte vectorisé (pour le logo, sans dépendance à la police) ----------
_fonts = {}
def text_path(text, font_file, size, x=0.0, y=0.0, tracking=0.0):
    """Retourne (d, largeur) : le texte en tracés SVG, ligne de base en y."""
    if font_file not in _fonts:
        _fonts[font_file] = TTFont(FONT_DIR / font_file)
    f = _fonts[font_file]
    gs, cmap = f.getGlyphSet(), f.getBestCmap()
    upm = f["head"].unitsPerEm
    s = size / upm
    pen = SVGPathPen(gs)
    cx = 0.0
    for ch in text:
        g = cmap[ord(ch)]
        tp = TransformPen(pen, (s, 0, 0, -s, x + cx, y))
        gs[g].draw(tp)
        cx += gs[g].width * s + tracking * size
    return pen.getCommands(), cx - tracking * size

# ---------- la marque v3 : trois pistes, la recommandée sert partout ----------
# Toutes les pistes tiennent dans un carré de 100 unités, de y = 8 (haut) à y = 92 (ligne de base).
# left / right : bords visibles (calage du logotype).
PISTES = {
    "A": {"nom": "Diaphragme", "left": 8, "right": 92},
    "B": {"nom": "Coin", "left": 8, "right": 92},
    "C": {"nom": "Pixels", "left": 8, "right": 92},
}
RECO = "B"  # piste retenue pour le logo, les icônes et la maquette

def _rounded(P, pts, rr):
    """Polygone aux coins arrondis (quadratiques), en coordonnées de la marque."""
    import math
    def towards(a, b, dist):
        L = math.dist(a, b); return (a[0] + (b[0]-a[0])*dist/L, a[1] + (b[1]-a[1])*dist/L)
    d = ""
    for i in range(len(pts)):
        p0, p1, p2 = pts[i - 1], pts[i], pts[(i + 1) % len(pts)]
        a, b = towards(p1, p0, rr), towards(p1, p2, rr)
        d += ("M" if i == 0 else "L") + P(*a) + " Q" + P(*p1) + " " + P(*b) + " "
    return d + "Z"

def tri(cx, cy, h):
    """Sommets du triangle de lecture (pointe à droite) de hauteur h, centre de gravité en (cx, cy)."""
    w = h * 0.88
    tx, ty = cx - w / 3, cy - h / 2
    return [(tx, ty), (tx + w, cy), (tx, ty + h)]

def play(P, cx, cy, h, rr=3.0):
    return _rounded(P, tri(cx, cy, h), rr)

def rrect(P, l, t, r, b, rr):
    return (f"M{P(l+rr, t)} L{P(r-rr, t)} Q{P(r, t)} {P(r, t+rr)} L{P(r, b-rr)} Q{P(r, b)} {P(r-rr, b)} "
            f"L{P(l+rr, b)} Q{P(l, b)} {P(l, b-rr)} L{P(l, t+rr)} Q{P(l, t)} {P(l+rr, t)} Z")

# Piste B « Coin » : l'équerre du coin supérieur droit (la lucarne du but, l'angle d'un cadre d'écran)
# et le triangle de lecture logé dessous. Épaisseur 12, rayons concentriques 20 / 8 (8 + 12),
# comme l'anneau de focus (20) autour d'une carte (12) : mêmes coins que l'interface.
COIN = {"s": 12, "R": 20, "end": 3, "play": (41, 57, 46)}

def parts_b(x, y, size):
    """Les formes de la piste B, séparées pour l'animation de démarrage."""
    u = size / 100.0
    P = lambda px, py: f"{x + px*u:.2f},{y + py*u:.2f}"
    s, R, e = COIN["s"], COIN["R"], COIN["end"]
    r = R - s
    corner = (f"M{P(8+e, 8)} L{P(92-R, 8)} A{R*u:.2f},{R*u:.2f} 0 0 1 {P(92, 8+R)} L{P(92, 92-e)} "
              f"Q{P(92, 92)} {P(92-e, 92)} L{P(92-s+e, 92)} Q{P(92-s, 92)} {P(92-s, 92-e)} L{P(92-s, 8+R)} "
              f"A{r*u:.2f},{r*u:.2f} 0 0 0 {P(92-R, 8+s)} L{P(8+e, 8+s)} Q{P(8, 8+s)} {P(8, 8+s-e)} "
              f"L{P(8, 8+e)} Q{P(8, 8)} {P(8+e, 8)} Z")
    # axes de l'équerre, partant du coin : la lumière y court vers le bout de la barre et du montant
    # (les deux traits partent chacun 5° au-delà du milieu de l'arc : ils se recouvrent, sans liseré)
    import math
    m = s / 2; rc = R - m
    on_arc = lambda deg: (92 - R + rc * math.cos(math.radians(deg)), 8 + R - rc * math.sin(math.radians(deg)))
    bar = f"M{P(*on_arc(40))} A{rc*u:.2f},{rc*u:.2f} 0 0 0 {P(92-R, 8+m)} L{P(8, 8+m)}"
    post = f"M{P(*on_arc(50))} A{rc*u:.2f},{rc*u:.2f} 0 0 1 {P(92-m, 8+R)} L{P(92-m, 92)}"
    arc = rc * math.radians(50)
    return {"corner": corner, "play": play(P, *COIN["play"], rr=4), "bar": bar, "post": post,
            "barLen": (arc + 92 - R - 8) * u, "postLen": (arc + 92 - 8 - R) * u, "stroke": s * u}

def _iris(x, y, size, fill, mid):
    """Piste A : disque à trois lames, l'ouverture triangulaire est le triangle de lecture."""
    import math
    u = size / 100.0
    P = lambda px, py: f"{x + px*u:.2f},{y + py*u:.2f}"
    t = tri(51, 50, 36)
    slits = ""
    for i in range(3):
        a, b = t[i], t[(i + 1) % 3]
        L = math.dist(a, b); dx, dy = (b[0]-a[0])/L, (b[1]-a[1])/L
        slits += f'<path d="M{P(*a)} L{P(b[0]+dx*60, b[1]+dy*60)}" stroke="#000" stroke-width="{4.5*u:.2f}"/>'
    return (f'<mask id="{mid}" maskUnits="userSpaceOnUse"><circle cx="{x+50*u:.2f}" cy="{y+50*u:.2f}" r="{42*u:.2f}" '
            f'fill="#fff"/><path d="{_rounded(P, t, 2.5)}" fill="#000"/>{slits}</mask>'
            f'<circle cx="{x+50*u:.2f}" cy="{y+50*u:.2f}" r="{42*u:.2f}" fill="{fill}" mask="url(#{mid})"/>')

_n = [0]
def mark(x, y, size, glow_id="glow", light=False, piste=None):
    """Marque dans le carré (x, y, size). light = variante pour fond clair (silhouette nuit pleine)."""
    piste = piste or RECO
    u = size / 100.0
    P = lambda px, py: f"{x + px*u:.2f},{y + py*u:.2f}"
    glow = C["bg"] if light else f"url(#{glow_id})"
    if piste == "A":
        _n[0] += 1
        return _iris(x, y, size, glow, f"iris{_n[0]}")
    if piste == "B":
        b = parts_b(x, y, size)
        return f'<path d="{b["corner"]} {b["play"]}" fill="{glow}"/>'
    if piste == "C":
        # fenêtre de toit à quatre carreaux, en pixels arrondis ; le carreau du coin est allumé
        dim = blend(C["bg"], 0.2, C["text"]) if light else blend(C["accent"], 0.22, C["bg"])
        out, cs = "", 39
        for i, (px, py) in enumerate([(8, 8), (53, 8), (8, 53), (53, 53)]):
            pane = rrect(P, px, py, px + cs, py + cs, 10)
            if i == 1:
                out += f'<path d="{pane} {play(P, px + cs/2 + 1, py + cs/2, 18, 1.5)}" fill-rule="evenodd" fill="{glow}"/>'
            else:
                out += f'<path d="{pane}" fill="{dim}"/>'
        return out
    raise ValueError(piste)

def glow_def(gid, x, y, size, piste=None):
    u = size / 100.0
    return (f'<linearGradient id="{gid}" gradientUnits="userSpaceOnUse" x1="{x+50*u:.1f}" y1="{y+8*u:.1f}" '
            f'x2="{x+50*u:.1f}" y2="{y+92*u:.1f}">'
            f'<stop offset="0" stop-color="{C["accentLight"]}"/><stop offset="1" stop-color="{C["accent"]}"/></linearGradient>')

def svg(w, h, body, defs=""):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">'
            f'<defs>{defs}</defs>{body}</svg>\n')

def write(rel, content, png=None):
    p = ROOT / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(content)
    if png:
        for out, (w, h) in png.items():
            subprocess.run(["rsvg-convert", "-w", str(w), "-h", str(h), "-o", str(ROOT / out), str(p)], check=True)

def wordmark(x, baseline, size, fill):
    d, w = text_path("lucarne", "InterDisplay-SemiBold.otf", size, x, baseline, tracking=-0.02)
    return f'<path d="{d}" fill="{fill}"/>', w

def text_bounds(text, font_file, size, tracking=0.0):
    """(xmin, ymin, xmax, ymax) du texte, ligne de base en y = 0, axe y vers le bas."""
    from fontTools.pens.boundsPen import BoundsPen
    f = _fonts.get(font_file) or TTFont(FONT_DIR / font_file); _fonts[font_file] = f
    gs, cmap = f.getGlyphSet(), f.getBestCmap()
    s = size / f["head"].unitsPerEm
    pen = BoundsPen(gs); cx = 0.0
    for ch in text:
        g = cmap[ord(ch)]
        gs[g].draw(TransformPen(pen, (s, 0, 0, -s, cx, 0)))
        cx += gs[g].width * s + tracking * size
    return pen.bounds

LOCKUP_GAP = 0.48  # écart marque → mot, en hauteur de « l » (assez pour que le montant ne se lise pas « ll »)

def lockup(x, baseline, cap, piste=None, glow_id="glow", ink=False):
    """Logotype horizontal : marque posée sur la ligne de base, haute de 1,2 × la hauteur du « l ».
    x = bord gauche visible. Retourne (corps, defs, bord droit)."""
    g = PISTES[piste or RECO]
    size = cap / 0.727            # hauteur du « l » d'Inter Display ≈ 0,727 em
    m = cap * 1.2 / 0.84          # la marque occupe 84 % de son carré (y 8 → 92)
    mx, my = x - g["left"] * m / 100, baseline - 92 * m / 100
    wx = x + (g["right"] - g["left"]) * m / 100 + cap * LOCKUP_GAP
    wm, ww = wordmark(wx, baseline, size, C["bg"] if ink else C["text"])
    if ink:
        return mark(mx, my, m, light=True, piste=piste) + wm, "", wx + ww
    return mark(mx, my, m, glow_id, piste=piste) + wm, glow_def(glow_id, mx, my, m, piste), wx + ww

def build_logo():
    # marque seule, fond transparent
    write("logo/lucarne-marque.svg", svg(512, 512, mark(0, 0, 512), glow_def("glow", 0, 0, 512)),
          {"logo/lucarne-marque-512.png": (512, 512)})
    # variante pour fond clair : silhouette nuit
    write("logo/lucarne-marque-fond-clair.svg", svg(512, 512, mark(0, 0, 512, light=True)),
          {"logo/lucarne-marque-fond-clair-512.png": (512, 512)})
    # logotype horizontal pour fond sombre, recadré au plus juste : aucune marge transparente,
    # le bord gauche de l'image est le bord gauche de la marque (décision Jarvis, 2026-10-20).
    cap = 100
    size = cap / 0.727
    top = cap * 1.2                          # haut de la marque au-dessus de la ligne de base
    _, _, right = lockup(0, 0, cap)
    wx = right - text_path("lucarne", "InterDisplay-SemiBold.otf", size, tracking=-0.02)[1]
    xmin, ymin, xmax, ymax = text_bounds("lucarne", "InterDisplay-SemiBold.otf", size, tracking=-0.02)
    W, bottom = wx + xmax, max(0.0, ymax)    # ymax : dépassement des lettres rondes sous la ligne de base
    W, H = round(W), round(top + bottom)
    body, defs, _ = lockup(0, top, cap)
    write("logo/lucarne-logo.svg", svg(W, H, body, defs), {"logo/lucarne-logo.png": (W * 2, H * 2)})
    return W, H

def build_pistes():
    """Les trois pistes v3 : une marque 512 sur fond nuit par piste, et une planche 1920×1080."""
    from xml.sax.saxutils import escape
    intents = {
        "A": ("Un diaphragme à trois lames : l'ouverture",
              "est le triangle. Lit « photo » plus que film."),
        "B": ("Le coin du but et l'angle de l'écran,",
              "le triangle s'y loge. Deux formes, nette à 24 px."),
        "C": ("La fenêtre de toit en pixels, un carreau",
              "allumé. Icône d'appli, mais tout petit à 24 px."),
    }
    for k in PISTES:
        o = 56
        write(f"logo/pistes-v3/piste-{k}.svg",
              svg(512, 512, f'<rect width="512" height="512" fill="{C["bg"]}"/>' + mark(o, o, 400, f"g{k}", piste=k),
                  glow_def(f"g{k}", o, o, 400, k)),
              {f"logo/pistes-v3/piste-{k}-512.png": (512, 512)})
    W, H = 1920, 1080
    body, defs = [f'<rect width="{W}" height="{H}" fill="{C["bg"]}"/>'], []
    def txt(x, y, s, size, fill, weight=500, family="Inter"):
        return (f'<text x="{x}" y="{y}" font-family="{family}" font-size="{size}" font-weight="{weight}" '
                f'fill="{fill}">{escape(s)}</text>')
    body.append(txt(120, 112, "lucarne · logo v3 : trois pistes, plus tech", 40, C["text"], 600, "Inter Display"))
    body.append(txt(120, 156, f"Recommandée : {RECO} · {PISTES[RECO]['nom']}", 28, C["accent"], 500))
    for i, k in enumerate(PISTES):
        x0 = 120 + i * 576
        card = 552
        body.append(f'<rect x="{x0}" y="200" width="{card}" height="800" rx="20" fill="{C["surface"]}"'
                    + (f' stroke="{C["accent"]}" stroke-width="3"' if k == RECO else "") + '/>')
        body.append(txt(x0 + 32, 256, f"{k} · {PISTES[k]['nom']}", 32, C["text"], 600, "Inter Display"))
        ms = 280; mx = x0 + (card - ms) / 2
        body.append(mark(mx, 280, ms, f"b{k}", piste=k)); defs.append(glow_def(f"b{k}", mx, 280, ms, k))
        _, _, lw = lockup(0, 0, 40, k, f"l{k}")
        lk, ld, _ = lockup(x0 + (card - lw) / 2, 660, 40, k, f"l{k}")
        body.append(lk); defs.append(ld)
        # tailles réelles : 96, 48 et 24 px sur une tuile, comme sur le lanceur
        for j, s in enumerate((96, 48, 24)):
            tx = x0 + 32 + j * 128
            body.append(f'<rect x="{tx}" y="712" width="112" height="112" rx="12" fill="{C["bg"]}"/>')
            body.append(mark(tx + (112 - s) / 2, 712 + (112 - s) / 2, s, f"s{k}{j}", piste=k))
            defs.append(glow_def(f"s{k}{j}", tx + (112 - s) / 2, 712 + (112 - s) / 2, s, k))
            body.append(txt(tx + 4, 852, f"{s} px", 24, C["textSubtle"]))
        # fond clair
        body.append(f'<rect x="{x0 + 416}" y="712" width="112" height="112" rx="12" fill="{C["text"]}"/>')
        body.append(mark(x0 + 416 + 20, 712 + 20, 72, piste=k, light=True))
        body.append(txt(x0 + 420, 852, "clair", 24, C["textSubtle"]))
        for j, line in enumerate(intents[k]):
            body.append(txt(x0 + 32, 916 + j * 34, line, 22, C["textMuted"], 400))
    write("logo/pistes-v3/planche-pistes.svg", svg(W, H, "".join(body), "".join(defs)),
          {"logo/pistes-v3/planche-pistes.png": (W, H)})


SPLASH = {"cap": 112, "width": 1920, "height": 1080}

def build_splash():
    """Image finale de l'animation de démarrage (logotype centré sur bg) et géométrie pour tools/splash."""
    W, H, cap = SPLASH["width"], SPLASH["height"], SPLASH["cap"]
    g = PISTES["B"]
    _, _, width = lockup(0, 0, cap, "B")
    x0 = (W - width) / 2
    base = H / 2 + cap * 1.2 / 2          # boîte marque (1,2 × cap) centrée verticalement
    m = cap * 1.2 / 0.84
    mx, my = x0 - g["left"] * m / 100, base - 92 * m / 100
    u = m / 100
    b = parts_b(mx, my, m)
    wx = x0 + (g["right"] - g["left"]) * u + cap * LOCKUP_GAP
    wd, ww = text_path("lucarne", "InterDisplay-SemiBold.otf", cap / 0.727, wx, base, tracking=-0.02)
    pc = COIN["play"]
    geo = {
        "$description": "Généré par docs/identite/src/build.py (cible splash). Ne pas modifier à la main.",
        "width": W, "height": H, "colors": {k: C[k] for k in ("bg", "surfaceRaised", "accent", "accentLight", "text")},
        "corner": b["corner"], "play": b["play"], "word": wd,
        "bar": b["bar"], "post": b["post"], "barLen": round(b["barLen"], 2), "postLen": round(b["postLen"], 2),
        "stroke": round(b["stroke"], 2),
        "cornerPoint": {"x": mx + 92 * u, "y": my + 8 * u},
        "markBox": {"x": mx + 8 * u, "y": my + 8 * u, "width": 84 * u, "height": 84 * u},
        "playCenter": {"x": mx + pc[0] * u, "y": my + pc[1] * u},
        "wordBox": {"x": wx, "width": ww},
        "glow": {"x": mx + 50 * u, "y1": my + 8 * u, "y2": my + 92 * u},
    }
    (ROOT / "splash").mkdir(exist_ok=True)
    (ROOT / "splash/geometrie.json").write_text(json.dumps(geo, ensure_ascii=False, indent=2) + "\n")
    body = (f'<rect width="{W}" height="{H}" fill="{C["bg"]}"/>' + mark(mx, my, m, piste="B")
            + f'<path d="{wd}" fill="{C["text"]}"/>')
    write("splash/lucarne-splash-final.svg", svg(W, H, body, glow_def("glow", mx, my, m, "B")))
    return geo["markBox"], geo["wordBox"]

# ---------- contrastes WCAG ----------
def _lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
def _rgb(h):
    h = h.lstrip("#"); return [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
def lum(h):
    r, g, b = map(_lin, _rgb(h)); return 0.2126 * r + 0.7152 * g + 0.0722 * b
def ratio(a, b):
    la, lb = sorted([lum(a), lum(b)], reverse=True); return (la + 0.05) / (lb + 0.05)
def blend(top, alpha, under):
    t, u = _rgb(top), _rgb(under)
    return "#" + "".join(f"{round((alpha*x + (1-alpha)*y)*255):02X}" for x, y in zip(t, u))

def build_contrast():
    scrim_worst = blend(C["bg"], T["color"]["scrim"]["alpha"], "#FFFFFF")  # voile sur une image toute blanche
    pairs = [
        ("text", "bg", 4.5), ("text", "surface", 4.5), ("text", "surfaceRaised", 4.5),
        ("textMuted", "bg", 4.5), ("textMuted", "surface", 4.5), ("textMuted", "surfaceRaised", 4.5),
        ("textSubtle", "bg", 4.5), ("textSubtle", "surface", 4.5), ("textSubtle", "surfaceRaised", 4.5),
        ("accent", "bg", 4.5), ("accent", "surfaceRaised", 4.5), ("onAccent", "accent", 4.5),
        ("onFocusFill", "focusFill", 4.5), ("danger", "bg", 4.5), ("danger", "surfaceRaised", 4.5),
        ("focusRing", "bg", 3.0), ("focusRing", "surface", 3.0),
    ]
    out = []
    for fg, bg, need in pairs:
        r = ratio(C[fg], C[bg])
        out.append({"fg": fg, "bg": bg, "ratio": round(r, 2), "min": need, "ok": r >= need})
    for fg in ("text", "textMuted"):
        r = ratio(C[fg], scrim_worst)
        out.append({"fg": fg, "bg": f"scrim 80 % sur image blanche ({scrim_worst})", "ratio": round(r, 2), "min": 4.5, "ok": r >= 4.5})
    if "material" in C:
        mat = blend(C["material"], T["color"]["material"]["alpha"], "#FFFFFF")
        solid = blend(C["materialSolid"], T["color"]["materialSolid"]["alpha"], "#FFFFFF")
        ctrl_mat = blend(C["control"], T["color"]["control"]["alpha"], mat)
        ctrl_scrim = blend(C["control"], T["color"]["control"]["alpha"], scrim_worst)
        for fg, hexbg, name, need in [
            ("text", mat, f"material 80 % sur image floutée blanche ({mat})", 4.5),
            ("textMuted", mat, f"material 80 % sur image floutée blanche ({mat})", 4.5),
            ("accent", mat, f"material 80 % sur image floutée blanche ({mat})", 3.0),
            ("text", solid, f"materialSolid sur image blanche ({solid})", 4.5),
            ("text", ctrl_mat, f"control sur material, pire cas ({ctrl_mat})", 4.5),
            ("text", ctrl_scrim, f"control sur voile 0,8 d'image blanche ({ctrl_scrim})", 4.5),
        ]:
            r = ratio(C[fg], hexbg)
            out.append({"fg": fg, "bg": name, "ratio": round(r, 2), "min": need, "ok": r >= need})
    T["contrast"]["pairs"] = out
    (ROOT / "tokens.json").write_text(json.dumps(T, ensure_ascii=False, indent=2) + "\n")
    bad = [x for x in out if not x["ok"]]
    for x in out:
        print(f'{x["fg"]:>12} / {x["bg"]:<40} {x["ratio"]:6.2f}:1  {"OK" if x["ok"] else "ÉCHEC"}')
    assert not bad, bad

# ---------- icônes ----------
def flatten(png):
    subprocess.run(["convert", str(ROOT / png), "-background", C["bg"], "-alpha", "remove", "-alpha", "off",
                    "PNG24:" + str(ROOT / png)], check=True)

TILE_SAFE = (882 / 1280, 448 / 720)
ICONES = {
    "lueur": "Lueur : aplat de la lueur, logotype en nuit",
    "nuit": "Nuit : fond nuit et halo, logotype lumineux",
    "coin": "Coin : aplat de la lueur, marque seule en nuit",
}
ICONE = "lueur"
VEGA_ICON = ROOT.parent.parent / "apps/vega/assets/image/app_icon.png"

def tile_safe(W, H):
    bh = min(H, W * 9 / 16)
    sw, sh = W * TILE_SAFE[0], bh * TILE_SAFE[1]
    return (W - sw) / 2, (H - sh) / 2, sw, sh

def tile_art(W, H, direction, uid="t"):
    bx, by, bw, bh = tile_safe(W, H)
    cx, cy = W / 2, H / 2
    defs = ""
    if direction in ("lueur", "coin"):
        defs += (f'<linearGradient id="{uid}bg" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="{H}">'
                 f'<stop offset="0" stop-color="{C["accentLight"]}"/><stop offset="1" stop-color="{C["accent"]}"/>'
                 f'</linearGradient>')
        body = f'<rect width="{W}" height="{H}" fill="url(#{uid}bg)"/>'
    elif direction == "nuit":
        defs += (f'<radialGradient id="{uid}bg" gradientUnits="userSpaceOnUse" cx="{cx}" cy="{cy}" r="{W*0.6}">'
                 f'<stop offset="0" stop-color="{C["surfaceRaised"]}"/><stop offset="1" stop-color="{C["bg"]}"/>'
                 f'</radialGradient>')
        body = f'<rect width="{W}" height="{H}" fill="url(#{uid}bg)"/>'
    else:
        raise ValueError(direction)
    if direction == "coin":
        m = bh * 0.92 / 0.84
        return body + mark(cx - m / 2, cy - m / 2, m, light=True), defs
    cap = min(bw * 0.96 / lockup(0, 0, 1)[2], bh * 0.5 / 1.2)
    _, _, width = lockup(0, 0, cap)
    lk, ld, _ = lockup(cx - width / 2, cy + cap * 1.2 / 2, cap, glow_id=f"{uid}glow", ink=direction == "lueur")
    return body + lk, defs + ld

def tile_guide(W, H):
    bx, by, bw, bh = tile_safe(W, H)
    band = min(H, W * 9 / 16)
    return (f'<rect x="0" y="{(H - band) / 2}" width="{W}" height="{band}" fill="none" stroke="#38E1FF" '
            f'stroke-width="{W/400:.1f}"/><rect x="{bx}" y="{by}" width="{bw}" height="{bh}" fill="none" '
            f'stroke="#38E1FF" stroke-width="{W/640:.1f}" stroke-dasharray="{W/160:.0f} {W/210:.0f}"/>')

def build_icons(direction=ICONE):
    import shutil
    S = 512
    body, defs = tile_art(S, S, direction)
    write("icones/app_icon_512.svg", svg(S, S, body, defs), {"icones/app_icon_512.png": (S, S)})
    flatten("icones/app_icon_512.png")
    shutil.copyfile(ROOT / "icones/app_icon_512.png", VEGA_ICON)
    write("icones/controle/app_icon_zone_sure.svg", svg(S, S, body + tile_guide(S, S), defs),
          {"icones/controle/app_icon_zone_sure.png": (S, S)})
    sb, sd = tile_art(S, S, "coin", "s")
    write("icones/store_icon.svg", svg(S, S, sb, sd))
    for n in (512, 114):
        subprocess.run(["rsvg-convert", "-w", str(n), "-h", str(n), "-o", str(ROOT / f"icones/store_icon_{n}.png"),
                        str(ROOT / "icones/store_icon.svg")], check=True)
        flatten(f"icones/store_icon_{n}.png")
    W, H = 1280, 720
    body, defs = tile_art(W, H, direction)
    write("icones/firetv_app_icon_1280x720.svg", svg(W, H, body, defs),
          {"icones/firetv_app_icon_1280x720.png": (W, H)})
    flatten("icones/firetv_app_icon_1280x720.png")
    write("icones/controle/firetv_zone_sure.svg", svg(W, H, body + tile_guide(W, H), defs),
          {"icones/controle/firetv_zone_sure.png": (W, H)})
    return direction, tile_safe(S, S), tile_safe(W, H)

if __name__ == "__main__":
    import sys
    targets = sys.argv[1:] or ["contrast", "logo", "pistes", "icons", "splash", "mockup", "lanceur"]
    if "contrast" in targets: build_contrast()
    if "logo" in targets: print("logo", build_logo())
    if "pistes" in targets: build_pistes()
    if "icons" in targets: print("icons", build_icons())
    if "splash" in targets: print("splash", build_splash())
    if "mockup" in targets:
        import mockup; mockup.build()
    if "lanceur" in targets:
        import lanceur; lanceur.build()
