"""Maquette 1920×1080 de l'écran d'accueil : Reprendre, À suivre (hub On Deck), Ajoutés récemment.

Vignettes génériques (dégradés et formes). Titres inventés : aucune vraie affiche ni marque tierce.
"""
from build import C, T, ROOT, lockup, svg, write, text_path
from xml.sax.saxutils import escape

TY = T["type"]; L = T["layout"]; CARD = T["card"]; F = T["focus"]
SAFE_X, SAFE_Y = L["safeArea"]["x"], L["safeArea"]["y"]
INSET = L["focusInset"]["value"]  # réserve pour l'échelle et l'anneau du focus
X0 = SAFE_X + INSET            # bord gauche du contenu = 120

# palettes de vignettes : (ciel haut, ciel bas, forme 1, forme 2, astre)
PALETTES = [
    ("#2B3A55", "#C98A6B", "#1B2436", "#27324A", "#F3C9A6"),
    ("#1E3B43", "#6FA3A0", "#14282E", "#1D3940", "#E7F0E8"),
    ("#3A2E4F", "#B07A8E", "#211A2E", "#2E2442", "#F1D3C8"),
    ("#22303F", "#7F96AE", "#151E29", "#1F2B39", "#DCE6F2"),
    ("#3D3326", "#C2A272", "#231D15", "#352C20", "#F5E2BC"),
    ("#2A2440", "#5D6FA8", "#191628", "#252038", "#C9D3F5"),
    ("#2F3B2A", "#93A673", "#1A2217", "#283322", "#EEF2D8"),
    ("#402A2A", "#B5776A", "#251818", "#382323", "#F2CDBE"),
]

_uid = [0]
def uid(p):
    _uid[0] += 1; return f"{p}{_uid[0]}"

def scene(x, y, w, h, k, kind):
    """Image générique : ciel en dégradé, astre, collines / mer / ville / forêt."""
    top, bottom, s1, s2, sun = PALETTES[k % len(PALETTES)]
    g = uid("g")
    out = [f'<linearGradient id="{g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{top}"/>'
           f'<stop offset="1" stop-color="{bottom}"/></linearGradient>',
           f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="url(#{g})"/>']
    r = min(w, h) * 0.13
    out.append(f'<circle cx="{x + w*(0.68 if k % 2 else 0.3):.1f}" cy="{y + h*0.42:.1f}" r="{r:.1f}" fill="{sun}" opacity="0.9"/>')
    if kind == "hills":
        out.append(f'<path d="M{x},{y+h*0.70} C{x+w*0.25},{y+h*0.52} {x+w*0.45},{y+h*0.62} {x+w*0.62},{y+h*0.58} '
                   f'S{x+w*0.9},{y+h*0.5} {x+w},{y+h*0.6} L{x+w},{y+h} L{x},{y+h} Z" fill="{s2}"/>')
        out.append(f'<path d="M{x},{y+h*0.82} C{x+w*0.3},{y+h*0.7} {x+w*0.55},{y+h*0.86} {x+w},{y+h*0.74} '
                   f'L{x+w},{y+h} L{x},{y+h} Z" fill="{s1}"/>')
    elif kind == "sea":
        out.append(f'<rect x="{x}" y="{y+h*0.62}" width="{w}" height="{h*0.38}" fill="{s2}"/>')
        for i in range(4):
            yy = y + h * (0.68 + i * 0.075)
            out.append(f'<rect x="{x + w*(0.12 + 0.09*i)}" y="{yy:.1f}" width="{w*(0.5 - 0.08*i):.1f}" height="{max(2, h*0.012):.1f}" fill="{sun}" opacity="{0.35 - i*0.07:.2f}"/>')
    elif kind == "city":
        bx = x; i = 0
        while bx < x + w:
            bw = w * (0.08 + 0.05 * ((i * 7) % 3)); bh = h * (0.25 + 0.12 * ((i * 5) % 4))
            out.append(f'<rect x="{bx:.1f}" y="{y+h-bh:.1f}" width="{bw:.1f}" height="{bh:.1f}" fill="{s1 if i % 2 else s2}"/>')
            if i % 3 == 1:
                out.append(f'<rect x="{bx+bw*0.3:.1f}" y="{y+h-bh*0.7:.1f}" width="{bw*0.18:.1f}" height="{bw*0.18:.1f}" fill="{sun}" opacity="0.7"/>')
            bx += bw + w * 0.01; i += 1
    elif kind == "forest":
        for i in range(9):
            cx = x + w * (i / 8); th = h * (0.35 + 0.15 * ((i * 3) % 4) / 3)
            out.append(f'<path d="M{cx - w*0.07:.1f},{y+h} L{cx:.1f},{y+h-th:.1f} L{cx + w*0.07:.1f},{y+h} Z" fill="{s1 if i % 2 else s2}"/>')
    else:  # "rings" : formes abstraites
        out.append(f'<circle cx="{x+w*0.3:.1f}" cy="{y+h*0.75:.1f}" r="{h*0.45:.1f}" fill="{s2}" opacity="0.9"/>')
        out.append(f'<circle cx="{x+w*0.75:.1f}" cy="{y+h*0.9:.1f}" r="{h*0.38:.1f}" fill="{s1}" opacity="0.95"/>')
    return out

def card(x, y, w, h, k, kind, progress=None, focused=False, poster_title=None):
    """Carte arrondie avec image ; option barre de progression ; option focus (échelle + anneau)."""
    rad = CARD["radius"]
    defs, body = [], []
    if focused:
        s = F["scale"]
        x, y, w, h = x - w * (s - 1) / 2, y - h * (s - 1) / 2, w * s, h * s
        sh = uid("sh")
        defs.append(f'<filter id="{sh}" x="-20%" y="-20%" width="140%" height="160%"><feGaussianBlur stdDeviation="16"/></filter>')
        body.append(f'<rect x="{x:.1f}" y="{y + F["shadow"]["offsetY"]:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{rad}" '
                    f'fill="#000" opacity="{F["shadow"]["alpha"]}" filter="url(#{sh})"/>')
    clip = uid("c")
    defs.append(f'<clipPath id="{clip}"><rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{rad}"/></clipPath>')
    parts = scene(x, y, w, h, k, kind)
    defs += [p for p in parts if p.startswith("<linearGradient")]
    inner = [p for p in parts if not p.startswith("<linearGradient")]
    if poster_title:
        inner.append(f'<text x="{x + 16:.1f}" y="{y + 44:.1f}" font-family="Inter Display" font-weight="700" font-size="26" '
                     f'fill="#FFFFFF" opacity="0.92">{escape(poster_title)}</text>')
    if progress is not None:
        sg = uid("s")
        defs.append(f'<linearGradient id="{sg}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{C["bg"]}" stop-opacity="0"/>'
                    f'<stop offset="1" stop-color="{C["bg"]}" stop-opacity="0.75"/></linearGradient>')
        inner.append(f'<rect x="{x:.1f}" y="{y + h*0.55:.1f}" width="{w:.1f}" height="{h*0.45:.1f}" fill="url(#{sg})"/>')
        bx, bw, by, bh = x + 16, w - 32, y + h - 22, CARD["progressHeight"]
        inner.append(f'<rect x="{bx:.1f}" y="{by:.1f}" width="{bw:.1f}" height="{bh}" rx="3" fill="{C["text"]}" fill-opacity="0.28"/>')
        inner.append(f'<rect x="{bx:.1f}" y="{by:.1f}" width="{bw*progress:.1f}" height="{bh}" rx="3" fill="{C["accent"]}"/>')
    body.append(f'<g clip-path="url(#{clip})">' + "".join(inner) + "</g>")
    if focused:
        o = F["ringOffset"] + F["ringWidth"] / 2
        body.append(f'<rect x="{x - o:.1f}" y="{y - o:.1f}" width="{w + 2*o:.1f}" height="{h + 2*o:.1f}" rx="{rad + o:.1f}" '
                    f'fill="none" stroke="{C["focusRing"]}" stroke-width="{F["ringWidth"]}"/>')
    return defs, body

def text(x, y, s, style, fill, weight=None, anchor="start", extra=""):
    t = TY[style]
    fam = t["family"]
    return (f'<text x="{x:.1f}" y="{y:.1f}" font-family="{fam}" font-size="{t["size"]}" font-weight="{weight or t["weight"]}" '
            f'fill="{fill}" text-anchor="{anchor}" {extra}>{escape(s)}</text>')

def build():
    W, H = 1920, 1080
    defs, body = [], []
    # fond nuit + halo froid très léger en haut à gauche
    defs.append(f'<radialGradient id="halo" gradientUnits="userSpaceOnUse" cx="320" cy="-80" r="1100">'
                f'<stop offset="0" stop-color="{C["surfaceRaised"]}"/><stop offset="1" stop-color="{C["bg"]}" stop-opacity="0"/></radialGradient>')
    body += [f'<rect width="{W}" height="{H}" fill="{C["bg"]}"/>', f'<rect width="{W}" height="{H}" fill="url(#halo)"/>']

    # en-tête : logotype + onglets
    base = 98
    cap = 32
    lk, ld, right = lockup(X0, base, cap)
    body.append(lk); defs.append(ld)
    tx = right + 88
    for i, (label, w) in enumerate([("Accueil", 108), ("Films", 76), ("Séries", 88), ("Rechercher", 150)]):
        active = i == 0
        body.append(text(tx, base, label, "label", C["text"] if active else C["textSubtle"], weight=600 if active else 500))
        if active:
            body.append(f'<rect x="{tx:.1f}" y="{base + 16}" width="{w}" height="4" rx="2" fill="{C["accent"]}"/>')
        tx += w + 48

    # rangée 1 : Reprendre
    r1 = CARD["resume"]
    body.append(text(X0, 182, "Reprendre", "rowTitle", C["text"]))
    top1 = 220
    resume = [("Les Tilleuls", "S2 · É4", "encore 32 min", 0.58, "hills"),
              ("Vent d'ouest", "Film", "encore 1 h 05", 0.35, "sea"),
              ("Le Grand Bassin", "S1 · É7", "encore 12 min", 0.82, "city"),
              ("Minuit passé", "Film", "encore 48 min", 0.22, "rings"),
              ("Atlas des marées", "S1 · É2", "encore 20 min", 0.5, "forest")]
    for i, (title, ep, left, prog, kind) in enumerate(resume):
        x = X0 + i * (r1["width"] + r1["gap"])
        d, b = card(x, top1, r1["width"], r1["height"], i, kind, progress=prog, focused=(i == 0))
        defs += d
        if i == 0:
            later = b
        else:
            body += b
            body.append(text(x, top1 + r1["height"] + 50, title, "meta", C["textMuted"]))
    body += later  # la carte qui a le focus passe au-dessus de ses voisines
    fx = X0
    fy = top1 + r1["height"] + 50
    body.append(text(fx, fy, resume[0][0], "label", C["text"], weight=600))
    meta = f"{resume[0][1]} · {resume[0][2]}"
    body.append(text(fx, fy + 36, meta, "meta", C["textMuted"]))
    # puce qualité native
    _, mw = text_path(meta, "Inter-Medium.otf", TY["meta"]["size"])
    chip_x = fx + mw + 16
    body.append(f'<rect x="{chip_x}" y="{fy + 10}" width="106" height="34" rx="8" fill="none" stroke="{C["textSubtle"]}" stroke-width="2"/>')
    body.append(text(chip_x + 53, fy + 36, "4K HDR", "meta", C["textMuted"], weight=600, anchor="middle"))

    # rangée 2 : À suivre (hub On Deck de Plex)
    r2 = CARD["landscape"]
    t2 = fy + 36 + 56 + 32
    body.append(text(X0, t2, "À suivre", "rowTitle", C["text"]))
    top2 = t2 + 24
    deck = [("Les Tilleuls · S2 É5", "hills"), ("Cap Fréhel · S3 É1", "sea"), ("La Ruche · S1 É2", "forest"),
            ("Brume · S1 É9", "rings"), ("Ateliers · S4 É3", "city"), ("Pôle Nord · S1 É1", "sea")]
    for i, (title, kind) in enumerate(deck):
        x = X0 + i * (r2["width"] + r2["gap"])
        d, b = card(x, top2, r2["width"], r2["height"], i + 3, kind)
        defs += d; body += b
        body.append(text(x, top2 + r2["height"] + 40, title, "meta", C["textMuted"]))

    # rangée 3 : Ajoutés récemment (affiches 2:3, coupées par le bas pour annoncer le défilement)
    r3 = CARD["poster"]
    t3 = top2 + r2["height"] + 40 + 56 + 32
    body.append(text(X0, t3, "Ajoutés récemment", "rowTitle", C["text"]))
    top3 = t3 + 24
    posters = ["Haute mer", "Le Verger", "Sept lunes", "Kilomètre 0", "Opale", "Lisière", "Canopée", "Fausse note", "Orage"]
    kinds = ["sea", "hills", "rings", "city", "sea", "forest", "forest", "rings", "hills"]
    for i, title in enumerate(posters):
        x = X0 + i * (r3["width"] + r3["gap"])
        d, b = card(x, top3, r3["width"], r3["height"], i + 1, kinds[i], poster_title=title)
        defs += d; body += b
    # fondu bas
    defs.append(f'<linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{C["bg"]}" stop-opacity="0"/>'
                f'<stop offset="1" stop-color="{C["bg"]}" stop-opacity="1"/></linearGradient>')
    body.append(f'<rect x="0" y="{H - 120}" width="{W}" height="120" fill="url(#fade)"/>')

    write("maquette/accueil.svg", svg(W, H, "\n".join(body), "\n".join(defs)),
          {"maquette/accueil_1920x1080.png": (W, H)})

    # contrôle : zone sûre 5 % et grille de 12 colonnes (non destinée à l'app)
    guide = [f'<rect x="{SAFE_X}" y="{SAFE_Y}" width="{W - 2*SAFE_X}" height="{H - 2*SAFE_Y}" fill="none" stroke="#38E1FF" stroke-width="2" stroke-dasharray="10 6"/>']
    col, gut = L["grid"]["column"], L["grid"]["gutter"]
    for c in range(12):
        guide.append(f'<rect x="{X0 + c*(col+gut)}" y="{SAFE_Y}" width="{col}" height="{H - 2*SAFE_Y}" fill="#38E1FF" opacity="0.06"/>')
    write("maquette/controle/accueil_grille.svg", svg(W, H, "\n".join(body + guide), "\n".join(defs)),
          {"maquette/controle/accueil_grille.png": (W, H)})
