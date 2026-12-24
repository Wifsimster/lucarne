"""Tuile de lucarne sur le lanceur Fire TV : directions, aperçus avant / après dans une rangée simulée.

Voisines génériques (aplats et formes), aucune marque tierce.
"""
import subprocess
from xml.sax.saxutils import escape
from build import C, ROOT, ICONES, ICONE, mark, glow_def, svg, write, tile_art, tile_guide

OUT = "icones/lanceur"
TW, TH, GAP = 300, 169, 30
FOCUS = 1.1
LAUNCHER = ("#0A0F16", "#141C27")
NEIGHBOURS = [
    ("#7A1520", "#F4F1EC", 0),
    ("#EDEDED", "#20242C", 1),
    ("#16337A", "#F4F1EC", 2),
    ("#050608", "#E8E8E8", 3),
    ("#0F5E63", "#F4F1EC", 1),
]

_n = [0]
def uid(p):
    _n[0] += 1
    return f"{p}{_n[0]}"

def txt(x, y, s, size, fill, weight=500, anchor="start"):
    return (f'<text x="{x}" y="{y}" font-family="Inter" font-size="{size}" font-weight="{weight}" '
            f'fill="{fill}" text-anchor="{anchor}">{escape(s)}</text>')

def old_art(S, u):
    o = (S - 400) / 2
    return f'<rect width="{S}" height="{S}" fill="{C["bg"]}"/>' + mark(o, o + 4, 400, f"{u}g"), glow_def(f"{u}g", o, o + 4, 400)

def placeholder(w, h, k):
    fill, ink, shape = NEIGHBOURS[k % len(NEIGHBOURS)]
    cx, cy = w / 2, h / 2
    g = [f'<rect width="{w}" height="{h}" fill="{fill}"/>']
    if shape == 0:
        g.append(f'<rect x="{cx - w*0.28}" y="{cy - h*0.09}" width="{w*0.56}" height="{h*0.18}" rx="{h*0.03}" fill="{ink}"/>')
    elif shape == 1:
        g.append(f'<circle cx="{cx - w*0.22}" cy="{cy}" r="{h*0.12}" fill="{ink}"/>')
        g.append(f'<rect x="{cx - w*0.12}" y="{cy - h*0.06}" width="{w*0.36}" height="{h*0.12}" rx="{h*0.06}" fill="{ink}"/>')
    elif shape == 2:
        g.append(f'<rect x="{cx - w*0.2}" y="{cy - h*0.13}" width="{w*0.4}" height="{h*0.1}" rx="{h*0.05}" fill="{ink}"/>')
        g.append(f'<rect x="{cx - w*0.13}" y="{cy + h*0.03}" width="{w*0.26}" height="{h*0.1}" rx="{h*0.05}" fill="{ink}" opacity="0.7"/>')
    else:
        g.append(f'<path d="M{cx - w*0.25},{cy + h*0.1} Q{cx},{cy - h*0.25} {cx + w*0.25},{cy + h*0.1}" fill="none" '
                 f'stroke="{ink}" stroke-width="{h*0.08}" stroke-linecap="round"/>')
    return "".join(g), ""

def embed(art_fn, aw, ah, x, y, w, h, fit="slice", under=None):
    body, defs = art_fn()
    bg = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{under}"/>' if under else ""
    return (bg + f'<svg x="{x}" y="{y}" width="{w}" height="{h}" viewBox="0 0 {aw} {ah}" '
            f'preserveAspectRatio="xMidYMid {fit}" overflow="hidden"><defs>{defs}</defs>{body}</svg>')

def tile(art, x, y, focused=False, fit="slice", w=TW, h=TH):
    u = uid("c")
    if focused:
        dx, dy = w * (FOCUS - 1) / 2, h * (FOCUS - 1) / 2
        x, y, w, h = x - dx, y - dy, w * FOCUS, h * FOCUS
    r = 8 * w / TW
    inner = embed(*art, x, y, w, h, fit=fit, under=LAUNCHER[1] if fit == "meet" else None)
    out = f'<clipPath id="{u}"><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}"/></clipPath>'
    if focused:
        out += (f'<rect x="{x}" y="{y + 10}" width="{w}" height="{h}" rx="{r}" fill="#000" opacity="0.55" '
                f'filter="url(#shadow)"/>')
    out += f'<g clip-path="url(#{u})">{inner}</g>'
    if focused:
        out += (f'<rect x="{x - 3}" y="{y - 3}" width="{w + 6}" height="{h + 6}" rx="{r + 3}" fill="none" '
                f'stroke="#FFFFFF" stroke-width="5"/>')
    return out

def lucarne(kind):
    if kind == "avant":
        return (lambda: old_art(512, uid("o")), 512, 512)
    return (lambda: tile_art(512, 512, kind, uid("n")), 512, 512)

def neighbour(k):
    return (lambda: placeholder(TW, TH, k), TW, TH)

def row(y, focus_index, kind, slot=3, n=6, x0=96):
    out = []
    order = []
    k = 0
    for i in range(n):
        if i == slot:
            order.append(lucarne(kind))
        else:
            order.append(neighbour(k)); k += 1
    for i, art in enumerate(order):
        if i != focus_index:
            out.append(tile(art, x0 + i * (TW + GAP), y))
    out.append(tile(order[focus_index], x0 + focus_index * (TW + GAP), y, focused=True))
    return "".join(out)

def backdrop(W, H):
    d = (f'<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#26364A"/>'
         f'<stop offset="1" stop-color="{LAUNCHER[0]}"/></linearGradient>'
         f'<filter id="shadow" x="-20%" y="-20%" width="140%" height="160%"><feGaussianBlur stdDeviation="10"/></filter>')
    b = (f'<rect width="{W}" height="{H}" fill="{LAUNCHER[0]}"/>'
         f'<rect width="{W}" height="{H * 0.42}" fill="url(#sky)"/>'
         f'<rect x="96" y="150" width="520" height="34" rx="8" fill="#FFFFFF" opacity="0.16"/>'
         f'<rect x="96" y="204" width="360" height="22" rx="8" fill="#FFFFFF" opacity="0.10"/>')
    return b, d

def composite(kind, title, note):
    W, H = 1920, 1080
    b, d = backdrop(W, H)
    parts = [b, txt(96, 92, title, 40, "#FFFFFF", 600), txt(96, 130, note, 24, "#B4BAC6", 400)]
    parts.append(txt(96, 470, "Focus sur une autre appli", 26, "#B4BAC6", 500))
    parts.append(row(500, 1, kind))
    parts.append(txt(96, 800, "Focus sur lucarne", 26, "#B4BAC6", 500))
    parts.append(row(830, 3, kind))
    name = f"{OUT}/{kind if kind == 'avant' else 'apres'}"
    write(f"{name}.svg", svg(W, H, "".join(parts), d), {f"{name}.png": (W, H)})
    subprocess.run(["convert", str(ROOT / f"{name}.png"), "-resize", "50%", str(ROOT / f"{name}-3m.png")], check=True)

def planche():
    W, H = 1920, 1080
    b, d = backdrop(W, H)
    parts = [f'<rect width="{W}" height="{H}" fill="{C["bg"]}"/>',
             txt(120, 92, "lucarne · tuile du lanceur Fire TV : trois directions", 40, C["text"], 600),
             txt(120, 134, "Retenue : " + ICONES[ICONE].replace(" : ", ", "), 26, C["accent"], 500)]
    for i, k in enumerate(ICONES):
        x0 = 120 + i * 576
        cw = 552
        parts.append(f'<rect x="{x0}" y="170" width="{cw}" height="860" rx="20" fill="{C["surface"]}"'
                     + (f' stroke="{C["accent"]}" stroke-width="3"' if k == ICONE else "") + '/>')
        parts.append(txt(x0 + 32, 222, ICONES[k].split(" : ")[0], 32, C["text"], 600))
        parts.append(txt(x0 + 32, 256, ICONES[k].split(" : ")[1], 22, C["textMuted"], 400))
        sq = 224
        parts.append(embed(lambda k=k: tile_art(512, 512, k, uid("p")), 512, 512, x0 + 32, 284, sq, sq, fit="meet"))
        parts.append(f'<svg x="{x0 + 32}" y="284" width="{sq}" height="{sq}" viewBox="0 0 512 512">{tile_guide(512, 512)}</svg>')
        parts.append(txt(x0 + 32 + sq + 20, 310, "512 × 512, manifeste", 20, C["textSubtle"], 400))
        parts.append(txt(x0 + 32 + sq + 20, 338, "bleu : bande 16:9", 20, C["textSubtle"], 400))
        parts.append(txt(x0 + 32 + sq + 20, 366, "pointillé : zone sûre", 20, C["textSubtle"], 400))
        parts.append(f'<rect x="{x0 + 16}" y="540" width="{cw - 32}" height="300" rx="12" fill="{LAUNCHER[0]}"/>')
        parts.append(txt(x0 + 32, 574, "Lanceur : repos, puis focus", 20, C["textSubtle"], 400))
        parts.append(tile(lucarne(k), x0 + 32, 600, w=232, h=130))
        parts.append(tile(lucarne(k), x0 + 290, 600, focused=True, w=232, h=130))
        parts.append(txt(x0 + 32, 776, "Vu de loin (96 px)", 20, C["textSubtle"], 400))
        parts.append(tile(lucarne(k), x0 + 32, 788, w=96, h=54))
        parts.append(txt(x0 + 290, 776, "Si le lanceur ajuste", 20, C["textSubtle"], 400))
        parts.append(tile(lucarne(k), x0 + 290, 788, fit="meet", w=96, h=54))
    verdicts = {
        "lueur": ("Se détache du lanceur sombre, nom lisible", "à 3 m, rien hors de la zone sûre."),
        "nuit": ("Fidèle à l'écran de démarrage, mais se fond", "dans le lanceur sombre : la tuile disparaît."),
        "coin": ("Forte et nette, mais sans nom : à côté des", "voisines, on ne sait pas quelle appli c'est."),
    }
    for i, k in enumerate(ICONES):
        x0 = 120 + i * 576
        for j, line in enumerate(verdicts[k]):
            parts.append(txt(x0 + 32, 900 + j * 32, line, 22, C["textMuted"], 400))
    write(f"{OUT}/planche-directions.svg", svg(W, H, "".join(parts), d), {f"{OUT}/planche-directions.png": (W, H)})

def build():
    planche()
    composite("avant", "Avant : icône carrée du manifeste, recadrée en 16:9",
              "Fond nuit sur un lanceur sombre, équerre coupée en haut, aucun nom")
    composite(ICONE, "Après : " + ICONES[ICONE].replace(" : ", ", "),
              "Même recadrage 16:9 simulé : logotype entier dans la zone sûre, aplat de la marque")

if __name__ == "__main__":
    build()
