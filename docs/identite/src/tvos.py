import copy, json, subprocess
from xml.sax.saxutils import escape
from build import C as C0, T, ROOT, lockup, svg, write, text_path, ratio, blend
from mockup import scene, uid

PROP = ROOT / "propositions" / "tokens-tvos.json"
DIFF = ROOT / "propositions" / "tokens-tvos.diff"
OUT = "maquette/tvos"
W, H = 1920, 1080


def reorder(d, order):
    return {k: d[k] for k in order if k in d} | {k: v for k, v in d.items() if k not in order}


def propose():
    P = copy.deepcopy(T)
    c = P["color"]
    c["surfaceRaised"]["usage"] = "boutons au repos sur fond uni, puces, menus"
    c["focusRing"]["usage"] = "anneau du mode Contraste renforcé seulement (réglage de lucarne, ou AccessibilityInfo.isHighTextContrastEnabled) : par défaut, le focus se lit sans anneau"
    c["focusEdge"] = {"value": "#FFFFFF", "alpha": 0.6,
                      "usage": "filet clair de focus.edge.height au bord haut de la carte qui a le focus, comme la lumière rasante de tvOS"}
    c["focusSheen"] = {"value": "#FFFFFF", "alpha": 0.28,
                       "usage": "reflet du haut de la carte qui a le focus, en dégradé vers 0 sur focus.sheen.height"}
    c["material"] = {"value": "#141925", "alpha": 0.8,
                     "usage": "matériau translucide posé sur l'image floutée (panneaux, saisons, lecteur). Texte : text et textMuted seulement"}
    c["materialSolid"] = {"value": "#171C26", "alpha": 0.96,
                          "usage": "repli du matériau quand aucune image floutée n'est chargée"}
    c["materialEdge"] = {"value": "#F4F1EC", "alpha": 0.12,
                         "usage": "filet du haut d'un panneau de matériau, décoratif"}
    c["control"] = {"value": "#F4F1EC", "alpha": 0.14,
                    "usage": "bouton ou puce au repos posé sur une image voilée ou sur le matériau"}

    P["gradient"] = {
        "$description": "Voiles posés sur l'image de fond (hero, fiches). Couleur bg ; offset de 0 à 1 le long de l'axe, alpha de 0 à 1. Rendu par experimental_backgroundImage (linear-gradient, pris en charge par Vega en RN 0.83) ; en repli, une image PNG de 16 × 256 étirée.",
        "heroSide": {"axis": "x", "stops": [{"offset": 0, "alpha": 0.92}, {"offset": 0.58, "alpha": 0.8}, {"offset": 0.86, "alpha": 0}],
                     "usage": "voile de gauche : le texte reste dans les 7 premières colonnes, où il vaut au moins 0,8"},
        "heroBottom": {"axis": "y", "stops": [{"offset": 0.4, "alpha": 0}, {"offset": 0.72, "alpha": 0.86}, {"offset": 1, "alpha": 1}],
                       "usage": "voile du bas : les rangées se posent sur bg"},
    }

    ty = P["type"]
    ty["$description"] = "Tailles en ux (1080p), relevées pour la lecture à 3 m. Amazon : texte courant ≥ 28 px en 1080p. Libellés courts d'une ligne : 24 au minimum. Rien en dessous de 24."
    ty["hero"] = {"size": 76, "lineHeight": 84, "weight": 700, "family": "Inter Display", "letterSpacing": -0.01,
                  "usage": "titre du hero de l'accueil et des fiches film et série"}
    ty["display"]["usage"] = "titre d'une fiche épisode, titre de saison"
    ty["title"].update(size=48, lineHeight=56)
    ty["rowTitle"].update(size=36, lineHeight=44)
    ty["body"].update(size=30, lineHeight=44)
    ty["body"]["usage"] = "phrases, résumés"
    ty["label"].update(size=30, lineHeight=38)
    P["type"] = reorder(ty, ["$description", "code", "hero", "display", "title", "rowTitle", "body", "label", "meta"])

    P["layout"]["focusInset"]["usage"] = "réserve entre la zone sûre et le contenu : tout débordement d'une carte focalisée tient dans 24 ux : affiche à 1,15 sans anneau (20 ux en hauteur), avec l'anneau du Contraste renforcé l'échelle est plafonnée pour que l'anneau et la légende restent dans la réserve"
    P["layout"]["hero"] = {"height": 600, "textColumns": 7, "summaryLines": 2,
                           "usage": "accueil : le hero montre la carte qui a le focus dans Reprendre ou À suivre ; la première rangée commence sous lui"}
    P["layout"]["detail"] = {"textColumns": 7, "summaryLines": 3,
                             "usage": "fiches : titre, métadonnées, résumé et boutons sur les 7 premières colonnes, l'image de fond derrière"}
    P["layout"]["buttonHeight"] = {"value": 68, "usage": "label 38 + 2 × 15"}

    P["image"] = {
        "$description": "Tailles demandées à /photo/:/transcode (1 Go de RAM : 4 octets par pixel décodé).",
        "backdrop": {"width": 1280, "height": 720, "usage": "fond net du hero et des fiches, agrandi à 1920 × 1080 ; 3,7 Mo décodé"},
        "backdropBlur": {"width": 320, "height": 180, "blur": 12,
                         "usage": "fond du matériau, flouté par le serveur Plex, agrandi à l'écran ; 0,23 Mo décodé"},
    }

    f = P["focus"]
    f["scale"] = 1.1
    f["scaleLandscape"] = 1.12
    f["scalePoster"] = 1.15
    f["scaleButton"] = 1.05
    f["pressedScale"] = 0.97
    f["ringWidth"] = 4
    f["ringRadius"]["usage"] = "mode Contraste renforcé : rayon de la carte + offset + épaisseur (12 + 4 + 4), coins concentriques"
    f["shadow"] = {"color": "#000000", "alpha": 0.7, "offsetY": 28, "blur": 56}
    f["shadowFallback"] = {"value": "live",
                           "usage": "technique de l'ombre de la carte qui a le focus, du plus coûteux au plus sûr : live (shadow* en direct), image (PNG pré-calculé par variante de carte, posé sous la carte et agrandi avec elle) ou none (échelle seule). live par défaut : choisi après la mesure du ticket 07.1 sur la clé (ombre vue sous la carte, 0 image saccadée) ; image reste le repli si l'ombre disparaît"}
    f["sheen"] = {"height": 0.5, "usage": "part de la hauteur de la carte couverte par le reflet focusSheen"}
    f["parallax"] = {"shift": 8, "overscan": 1.04, "durationMs": 600, "enabled": False,
                     "usage": "palier 2 : l'image glisse de 8 ux dans le sens du dernier appui, dans une image agrandie à 1,04. Coupée par défaut, et toujours avec le mouvement réduit"}
    f["durationMs"] = 200
    f["edge"] = {"height": 3, "usage": "épaisseur du filet focusEdge au bord haut de la carte qui a le focus"}
    f["dim"] = {"opacity": 0.55, "usage": "opacité des cartes qui n'ont pas le focus tant qu'une carte du groupe (grille ou rangée) l'a : la carte qui a le focus ressort à 3 m. Opacité seulement, jamais de changement de mise en page"}
    f["unfocused"] = "le focus se lit par l'échelle (1,10 reprendre, 1,12 à suivre, 1,15 affiche), l'ombre, le reflet, le filet clair, les cartes voisines atténuées (dim) et le titre qui passe en text"
    P["focus"] = reorder(f, ["scale", "scaleLandscape", "scalePoster", "scaleButton", "pressedScale", "ringWidth", "ringOffset", "ringRadius", "shadow",
                             "shadowFallback", "sheen", "edge", "dim", "parallax", "durationMs", "easing", "unfocused"])

    P["elevation"] = {"panel": {"color": "#000000", "alpha": 0.45, "offsetY": 16, "blur": 48,
                                "usage": "panneau de matériau posé sur la fiche ou le lecteur"}}

    P["radius"] = {"$description": "sm puces, md cartes, lg boutons (presque une pilule à 68 de haut), xl panneaux de matériau",
                   "sm": 8, "md": 12, "lg": 20, "xl": 32, "pill": 999}

    P["motion"] = {
        "easing": {"douce": "cubic-bezier(0.2, 0, 0, 1)", "montee": "cubic-bezier(0.4, 0, 0.2, 1)"},
        "focus": {"durationMs": 200, "easing": "douce", "usage": "prise du focus : échelle, ombre, reflet"},
        "focusOut": {"durationMs": 150, "easing": "douce", "usage": "perte du focus"},
        "press": {"durationMs": 100, "easing": "montee", "usage": "appui sur OK"},
        "screen": {"durationMs": 200, "usage": "fondu entre écrans ; aucune animation par-dessus la lecture"},
        "hero": {"delayMs": 400, "durationMs": 400, "easing": "montee",
                 "usage": "le hero suit la carte qui a le focus après 400 ms d'arrêt, en fondu enchaîné. Jamais de défilement automatique"},
        "panel": {"durationMs": 250, "slide": 24, "easing": "douce", "usage": "apparition d'un panneau de matériau : fondu et glissement de 24 ux"},
        "skip": {"fadeMs": 250, "idleMs": 5000, "countdownS": 10, "easing": "douce",
                 "usage": "bouton Passer le générique et Épisode suivant du lecteur : fondu d'apparition et de disparition, disparition après 5 s sans appui, compte à rebours de 10 s avant l'épisode suivant"},
        "reduced": {"focusDurationMs": 0, "crossfadeMs": 120, "slide": 0, "parallax": False,
                    "usage": "réglage « Réduire les animations » de lucarne, ou AccessibilityInfo.isReduceMotionEnabled() s'il répond sur la clé : l'échelle change sans animation, fondus de 120 ms, ni glissement ni parallaxe"},
    }

    C = {k: v["value"] for k, v in P["color"].items()}
    mat_worst = blend(C["material"], c["material"]["alpha"], "#FFFFFF")
    solid_worst = blend(C["materialSolid"], c["materialSolid"]["alpha"], "#FFFFFF")
    scrim_worst = blend(C["bg"], 0.8, "#FFFFFF")
    ctrl_mat = blend(C["control"], c["control"]["alpha"], mat_worst)
    ctrl_scrim = blend(C["control"], c["control"]["alpha"], scrim_worst)
    extra = [
        ("text", mat_worst, f"material 80 % sur image floutée blanche ({mat_worst})", 4.5),
        ("textMuted", mat_worst, f"material 80 % sur image floutée blanche ({mat_worst})", 4.5),
        ("accent", mat_worst, f"material 80 % sur image floutée blanche ({mat_worst})", 3.0),
        ("text", solid_worst, f"materialSolid sur image blanche ({solid_worst})", 4.5),
        ("text", ctrl_mat, f"control sur material, pire cas ({ctrl_mat})", 4.5),
        ("text", ctrl_scrim, f"control sur voile 0,8 d'image blanche ({ctrl_scrim})", 4.5),
    ]
    pairs = [p for p in P["contrast"]["pairs"]]
    known = {(p["fg"], p["bg"]) for p in pairs}
    extra = [e for e in extra if (e[0], e[2]) not in known]
    for fg, hexbg, name, need in extra:
        r = ratio(C[fg], hexbg)
        pairs.append({"fg": fg, "bg": name, "ratio": round(r, 2), "min": need, "ok": r >= need})
    P["contrast"]["pairs"] = pairs
    P["contrast"]["$description"] = T["contrast"]["$description"] + " Les paires du matériau supposent l'image floutée toute blanche, le pire cas."
    bad = [p for p in pairs if not p["ok"]]
    assert not bad, bad
    PROP.parent.mkdir(parents=True, exist_ok=True)
    PROP.write_text(json.dumps(P, ensure_ascii=False, indent=2) + "\n")
    d = subprocess.run(["diff", "-u", "--label", "a/docs/identite/tokens.json", "--label", "b/docs/identite/tokens.json",
                        str(ROOT / "tokens.json"), str(PROP)], capture_output=True, text=True).stdout
    DIFF.write_text(d)
    for p in pairs[len(pairs) - len(extra):]:
        print(f'{p["fg"]:>10} / {p["bg"]:<60} {p["ratio"]:6.2f}')
    return P


P = propose()
C = {k: v["value"] for k, v in P["color"].items()}
A = {k: v.get("alpha", 1) for k, v in P["color"].items()}
TY = P["type"]; L = P["layout"]; CARD = P["card"]; F = P["focus"]
SX, SY = L["safeArea"]["x"], L["safeArea"]["y"]
X0 = L["content"]["x"]
COL, GUT = L["grid"]["column"], L["grid"]["gutter"]
BH = L["buttonHeight"]["value"]
FILES = {400: "Regular", 500: "Medium", 600: "SemiBold", 700: "Bold"}


def cols(n):
    return n * COL + (n - 1) * GUT


def tw(s, style, weight=None):
    t = TY[style]
    fam = t["family"].replace(" ", "")
    return text_path(s, f'{fam}-{FILES[weight or t["weight"]]}.otf', t["size"], tracking=t.get("letterSpacing", 0))[1]


def text(x, y, s, style, fill, weight=None, anchor="start", opacity=1):
    t = TY[style]
    ls = f' letter-spacing="{t["letterSpacing"] * t["size"]:.2f}"' if "letterSpacing" in t else ""
    op = f' fill-opacity="{opacity}"' if opacity != 1 else ""
    return (f'<text x="{x:.1f}" y="{y:.1f}" font-family="{t["family"]}" font-size="{t["size"]}" '
            f'font-weight="{weight or t["weight"]}" fill="{fill}"{op} text-anchor="{anchor}"{ls}>{escape(s)}</text>')


def lines(x, y, rows, style, fill):
    lh = TY[style]["lineHeight"]
    return [text(x, y + i * lh, r, style, fill) for i, r in enumerate(rows)]


def split(parts):
    return [p for p in parts if p.startswith("<linearGradient")], [p for p in parts if not p.startswith("<linearGradient")]


def gradient(gid, spec, color):
    ax = spec["axis"]
    x2, y2 = ("1", "0") if ax == "x" else ("0", "1")
    stops = "".join(f'<stop offset="{s["offset"]}" stop-color="{color}" stop-opacity="{s["alpha"]}"/>' for s in spec["stops"])
    return f'<linearGradient id="{gid}" x1="0" y1="0" x2="{x2}" y2="{y2}">{stops}</linearGradient>'


def backdrop(k, kind, side=True, bottom=True):
    defs, body = [], []
    g, s = split(scene(0, 0, W, H, k, kind))
    defs += g
    flip = f' transform="translate({W},0) scale(-1,1)"' if k % 2 == 0 else ""
    body.append(f'<g id="art"{flip}>' + "".join(s) + "</g>")
    if side:
        defs.append(gradient("vside", P["gradient"]["heroSide"], C["bg"]))
        body.append(f'<rect width="{W}" height="{H}" fill="url(#vside)"/>')
    if bottom:
        defs.append(gradient("vbottom", P["gradient"]["heroBottom"], C["bg"]))
        body.append(f'<rect width="{W}" height="{H}" fill="url(#vbottom)"/>')
    return defs, body


def material(x, y, w, h, rad, top_only=False):
    defs, body = [], []
    clip, blur = uid("mc"), uid("mb")
    if top_only:
        shape = f'<path d="M{x},{y + h} L{x},{y + rad} Q{x},{y} {x + rad},{y} L{x + w - rad},{y} Q{x + w},{y} {x + w},{y + rad} L{x + w},{y + h} Z"/>'
    else:
        shape = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rad}"/>'
    defs.append(f'<clipPath id="{clip}">{shape}</clipPath>')
    defs.append(f'<filter id="{blur}" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="36"/></filter>')
    e = P["elevation"]["panel"]
    if not top_only:
        sh = uid("ps")
        defs.append(f'<filter id="{sh}" x="-30%" y="-30%" width="160%" height="180%"><feGaussianBlur stdDeviation="{e["blur"] / 2}"/></filter>')
        body.append(f'<rect x="{x}" y="{y + e["offsetY"]}" width="{w}" height="{h}" rx="{rad}" fill="#000" opacity="{e["alpha"]}" filter="url(#{sh})"/>')
    body.append(f'<g clip-path="url(#{clip})"><use href="#art" filter="url(#{blur})"/>'
                f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{C["material"]}" fill-opacity="{A["material"]}"/>'
                f'<rect x="{x}" y="{y}" width="{w}" height="2" fill="{C["materialEdge"]}" fill-opacity="{A["materialEdge"]}"/></g>')
    return defs, body


def focus_scale(w):
    if w == CARD["poster"]["width"]:
        return F["scalePoster"]
    if w == CARD["landscape"]["width"]:
        return F["scaleLandscape"]
    return F["scale"]


OLD_LOOK = {"scale": 1.1, "shadow": {"color": "#000000", "alpha": 0.6, "offsetY": 20, "blur": 40}, "sheen": 0.45, "sheenAlpha": 0.16, "edge": 0}


def card(x, y, w, h, k, kind, state="rest", progress=None, poster_title=None, shift=0, look=None):
    rad = CARD["radius"]
    defs, body = [], []
    focused = state in ("focus", "parallax", "pressed", "scaleonly", "ring")
    sd = look["shadow"] if look else F["shadow"]
    sheen_h = look["sheen"] if look else F["sheen"]["height"]
    sheen_a = look["sheenAlpha"] if look else A["focusSheen"]
    edge_h = look["edge"] if look else F["edge"]["height"]
    if focused:
        s = (look["scale"] if look else focus_scale(w)) * (F["pressedScale"] if state == "pressed" else 1)
        x, y, w, h = x - w * (s - 1) / 2, y - h * (s - 1) / 2, w * s, h * s
        if state not in ("scaleonly", "ring"):
            sh = uid("sh")
            k2 = 0.6 if state == "pressed" else 1
            defs.append(f'<filter id="{sh}" x="-30%" y="-30%" width="160%" height="180%"><feGaussianBlur stdDeviation="{sd["blur"] / 2 * k2}"/></filter>')
            body.append(f'<rect x="{x:.1f}" y="{y + sd["offsetY"] * k2:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{rad}" '
                        f'fill="{sd["color"]}" opacity="{sd["alpha"]}" filter="url(#{sh})"/>')
    clip = uid("c")
    defs.append(f'<clipPath id="{clip}"><rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{rad}"/></clipPath>')
    if state == "parallax":
        o = F["parallax"]["overscan"]
        iw, ih = w * o, h * o
        g, inner = split(scene(x - (iw - w) / 2 + shift, y - (ih - h) / 2, iw, ih, k, kind))
    else:
        g, inner = split(scene(x, y, w, h, k, kind))
    defs += g
    if poster_title:
        inner.append(f'<text x="{x + 16:.1f}" y="{y + 44:.1f}" font-family="Inter Display" font-weight="700" font-size="26" '
                     f'fill="#FFFFFF" fill-opacity="0.92">{escape(poster_title)}</text>')
    if progress is not None:
        sg = uid("s")
        defs.append(f'<linearGradient id="{sg}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{C["bg"]}" stop-opacity="0"/>'
                    f'<stop offset="1" stop-color="{C["bg"]}" stop-opacity="0.75"/></linearGradient>')
        inner.append(f'<rect x="{x:.1f}" y="{y + h * 0.55:.1f}" width="{w:.1f}" height="{h * 0.45:.1f}" fill="url(#{sg})"/>')
        bx, bw, by, bh = x + 16, w - 32, y + h - 22, CARD["progressHeight"]
        inner.append(f'<rect x="{bx:.1f}" y="{by:.1f}" width="{bw:.1f}" height="{bh}" rx="3" fill="{C["progressTrack"]}" fill-opacity="{A["progressTrack"]}"/>')
        inner.append(f'<rect x="{bx:.1f}" y="{by:.1f}" width="{bw * progress:.1f}" height="{bh}" rx="3" fill="{C["accent"]}"/>')
    if focused and state != "ring":
        sg = uid("sheen")
        defs.append(f'<linearGradient id="{sg}" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="{C["focusSheen"]}" stop-opacity="{sheen_a}"/>'
                    f'<stop offset="1" stop-color="{C["focusSheen"]}" stop-opacity="0"/></linearGradient>')
        inner.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h * sheen_h:.1f}" fill="url(#{sg})"/>')
        if edge_h:
            inner.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{edge_h}" fill="{C["focusEdge"]}" fill-opacity="{A["focusEdge"]}"/>')
    body.append(f'<g clip-path="url(#{clip})">' + "".join(inner) + "</g>")
    if state == "ring":
        o = F["ringOffset"] + F["ringWidth"] / 2
        body.append(f'<rect x="{x - o:.1f}" y="{y - o:.1f}" width="{w + 2 * o:.1f}" height="{h + 2 * o:.1f}" rx="{rad + o:.1f}" '
                    f'fill="none" stroke="{C["focusRing"]}" stroke-width="{F["ringWidth"]}"/>')
    return defs, body, (x, y, w, h)


def button(x, y, label, state="rest", on_image=True):
    w = tw(label, "label", 600) + 2 * 40
    h = BH
    defs, body = [], []
    rad = P["radius"]["lg"]
    if state in ("focus", "pressed"):
        s = F["scaleButton"] * (F["pressedScale"] if state == "pressed" else 1)
        cx, cy = x + w / 2, y + h / 2
        bw, bh = w * s, h * s
        sh = uid("bs")
        sd = F["shadow"]
        defs.append(f'<filter id="{sh}" x="-30%" y="-60%" width="160%" height="260%"><feGaussianBlur stdDeviation="{sd["blur"] / 4}"/></filter>')
        body.append(f'<rect x="{cx - bw / 2:.1f}" y="{cy - bh / 2 + 10:.1f}" width="{bw:.1f}" height="{bh:.1f}" rx="{rad * s:.1f}" fill="#000" opacity="0.45" filter="url(#{sh})"/>')
        body.append(f'<rect x="{cx - bw / 2:.1f}" y="{cy - bh / 2:.1f}" width="{bw:.1f}" height="{bh:.1f}" rx="{rad * s:.1f}" fill="{C["focusFill"]}"/>')
        t = TY["label"]
        body.append(f'<text x="{cx:.1f}" y="{cy + 11 * s:.1f}" font-family="Inter" font-size="{t["size"] * s:.1f}" font-weight="600" '
                    f'fill="{C["onFocusFill"]}" text-anchor="middle">{escape(label)}</text>')
    else:
        fill = (f'fill="{C["control"]}" fill-opacity="{A["control"]}"' if on_image else f'fill="{C["surfaceRaised"]}"')
        body.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h}" rx="{rad}" {fill}/>')
        body.append(text(x + w / 2, y + h / 2 + 11, label, "label", C["text"], weight=600, anchor="middle"))
    return defs, body, w


def chip(x, base, label):
    w = tw(label, "meta", 600) + 24
    if label == "VF":
        return [f'<rect x="{x:.1f}" y="{base - 26}" width="{w:.1f}" height="34" rx="{P["radius"]["sm"]}" fill="{C["accent"]}"/>',
                text(x + w / 2, base, label, "meta", C["onAccent"], weight=600, anchor="middle")], w
    return [f'<rect x="{x:.1f}" y="{base - 26}" width="{w:.1f}" height="34" rx="{P["radius"]["sm"]}" fill="none" stroke="{C["textMuted"]}" stroke-width="2"/>',
            text(x + w / 2, base, label, "meta", C["textMuted"], weight=600, anchor="middle")], w


def meta_line(x, base, parts, chips, style="label", fill=None):
    out = [text(x, base, " · ".join(parts), style, fill or C["textMuted"])]
    cx = x + tw(" · ".join(parts), style) + 20
    for c in chips:
        b, w = chip(cx, base - 2, c)
        out += b
        cx += w + 12
    return out


def magnifier(x, cy, size, color, width=3):
    r = size * 0.32
    cx, cyy = x + size * 0.4, cy - size * 0.08
    d = r * 0.7071
    return (f'<circle cx="{cx:.1f}" cy="{cyy:.1f}" r="{r:.1f}" fill="none" stroke="{color}" stroke-width="{width}"/>'
            f'<path d="M{cx + d:.1f},{cyy + d:.1f} L{x + size * 0.92:.1f},{cyy + size * 0.52 + d - r * 0.7071 + 0:.1f}" '
            f'stroke="{color}" stroke-width="{width}" stroke-linecap="round"/>')


def topbar(active=0, search=False):
    body, defs = [], []
    base = 98
    lk, ld, right = lockup(X0, base, 32)
    body.append(lk); defs.append(ld)
    tx = right + 88
    labels = ["Accueil", "Films", "Séries"] + (["Recherche"] if search else [])
    for i, label in enumerate(labels):
        w = tw(label, "label", 600 if i == active else 500)
        col = C["text"] if i == active else C["textMuted"]
        lead = 0
        if label == "Recherche":
            body.append(magnifier(tx, base - 10, 30, col))
            lead = 42
        body.append(text(tx + lead, base, label, "label", col, weight=600 if i == active else 500))
        if i == active:
            body.append(f'<rect x="{tx:.1f}" y="{base + 16}" width="{w + lead:.1f}" height="4" rx="2" fill="{C["accent"]}"/>')
        tx += w + lead + 48
    body.append(text(W - X0, base, "Maison", "meta", C["textMuted"], anchor="end"))
    return defs, body


def guides():
    g = [f'<rect x="{SX}" y="{SY}" width="{W - 2 * SX}" height="{H - 2 * SY}" fill="none" stroke="#38E1FF" stroke-width="2" stroke-dasharray="10 6"/>']
    for c in range(12):
        g.append(f'<rect x="{X0 + c * (COL + GUT)}" y="{SY}" width="{COL}" height="{H - 2 * SY}" fill="#38E1FF" opacity="0.06"/>')
    return g


def emit(name, defs, body):
    write(f"{OUT}/{name}.svg", svg(W, H, "\n".join(body), "\n".join(defs)), {f"{OUT}/{name}_1920x1080.png": (W, H)})
    write(f"{OUT}/controle/{name}_grille.svg", svg(W, H, "\n".join(body + guides()), "\n".join(defs)),
          {f"{OUT}/controle/{name}_grille.png": (W, H)})


def home():
    defs, body = [f'<rect width="{W}" height="{H}" fill="{C["bg"]}"/>'], []
    d, b = backdrop(0, "hills")
    defs += d; body = [f'<rect width="{W}" height="{H}" fill="{C["bg"]}"/>'] + b
    d, b = topbar(0); defs += d; body += b
    body.append(text(X0, 270, "Reprendre · Série", "meta", C["textMuted"], weight=600))
    body.append(text(X0, 352, "Les Tilleuls", "hero", C["text"]))
    body += meta_line(X0, 408, ["S2 · É4 · La fête du village", "encore 32 min"], ["4K HDR", "VF"])
    body += lines(X0, 470, ["Le village prépare sa fête d'été et Jeanne doit choisir entre", "la boulangerie de sa mère et le poste qu'on lui offre en ville."],
                  "body", C["textMuted"])
    r1 = CARD["resume"]
    t1 = 636
    body.append(text(X0, t1, "Reprendre", "rowTitle", C["text"]))
    top1 = t1 + L["rowTitleGap"]["value"]
    items = [("Les Tilleuls", 0.58, "hills"), ("Vent d'ouest", 0.35, "sea"), ("Le Grand Bassin", 0.82, "city"),
             ("Minuit passé", 0.22, "rings"), ("Atlas des marées", 0.5, "forest")]
    later = []
    for i, (title, prog, kind) in enumerate(items):
        x = X0 + i * (r1["width"] + r1["gap"])
        d, b, box = card(x, top1, r1["width"], r1["height"], i, kind, state="focus" if i == 0 else "rest", progress=prog)
        defs += d
        if i == 0:
            later = b
            fbox = box
        else:
            body += b
            body.append(text(x, top1 + r1["height"] + 46, title, "meta", C["textMuted"]))
    body += later
    cy = fbox[1] + fbox[3] + 42
    body.append(text(X0, cy, items[0][0], "label", C["text"], weight=600))
    body.append(text(X0, cy + 34, "S2 · É4 · encore 32 min", "meta", C["textMuted"]))
    t2 = top1 + r1["height"] + 46 + 34 + 64
    body.append(text(X0, t2, "À suivre", "rowTitle", C["text"]))
    r2 = CARD["landscape"]
    top2 = t2 + L["rowTitleGap"]["value"]
    for i, kind in enumerate(["sea", "forest", "rings", "city", "sea", "hills"]):
        x = X0 + i * (r2["width"] + r2["gap"])
        d, b, _ = card(x, top2, r2["width"], r2["height"], i + 3, kind)
        defs += d; body += b
    emit("accueil", defs, body)


def detail_film():
    d, b = backdrop(5, "sea")
    defs, body = list(d), [f'<rect width="{W}" height="{H}" fill="{C["bg"]}"/>'] + b
    body.append(text(X0, 150, "Films", "meta", C["textMuted"], weight=600))
    body.append(text(X0, 330, "Vent d'ouest", "hero", C["text"]))
    body += meta_line(X0, 390, ["2024", "1 h 52", "Drame", "Tous publics"], ["4K HDR", "VF", "VOSTFR"])
    body += lines(X0, 456, ["Une gardienne de phare reçoit la visite d'un frère qu'elle", "n'a pas vu depuis vingt ans. Une tempête les enferme trois",
                            "jours sur l'île, avec ce qu'ils ne se sont jamais dit."], "body", C["textMuted"])
    py = 610
    body.append(text(X0, py, "encore 1 h 05", "meta", C["textMuted"]))
    bw = cols(3)
    bx = X0 + tw("encore 1 h 05", "meta") + 24
    body.append(f'<rect x="{bx:.1f}" y="{py - 12}" width="{bw}" height="6" rx="3" fill="{C["progressTrack"]}" fill-opacity="{A["progressTrack"]}"/>')
    body.append(f'<rect x="{bx:.1f}" y="{py - 12}" width="{bw * 0.42:.1f}" height="6" rx="3" fill="{C["accent"]}"/>')
    x = X0
    by = 660
    for i, label in enumerate(["Reprendre à 41:12", "Depuis le début", "Audio et sous-titres"]):
        d, b, w = button(x, by, label, "focus" if i == 0 else "rest")
        defs += d; body += b
        x += w + 24
    px, pw, ph = X0, W - 2 * X0, 168
    pyy = H - SY - ph
    d, b = material(px, pyy, pw, ph, P["radius"]["xl"])
    defs += d; body += b
    rows = [("Fichier", "2160p · HEVC · HDR10 · lu tel quel, sans conversion"),
            ("Audio", "Français 5.1 · Anglais 5.1"),
            ("Sous-titres", "Français · Français pour sourds et malentendants")]
    for i, (k, v) in enumerate(rows):
        yy = pyy + 54 + i * 44
        body.append(text(px + 40, yy, k, "meta", C["textMuted"], weight=600))
        body.append(text(px + 40 + 200, yy, v, "meta", C["text"]))
    emit("fiche_film", defs, body)


def detail_serie():
    d, b = backdrop(6, "forest")
    defs, body = list(d), [f'<rect width="{W}" height="{H}" fill="{C["bg"]}"/>'] + b
    body.append(text(X0, 150, "Séries", "meta", C["textMuted"], weight=600))
    body.append(text(X0, 238, "Les Tilleuls", "hero", C["text"]))
    body += meta_line(X0, 296, ["3 saisons", "2022", "Comédie dramatique"], ["4K HDR", "VF"])
    body += lines(X0, 358, ["Dans un village de la Drôme, une famille tient la dernière", "boulangerie du canton et refuse de la vendre."], "body", C["textMuted"])
    x = X0
    for i, label in enumerate(["Reprendre S2 · É4", "Depuis le début", "Audio et sous-titres"]):
        d, b, w = button(x, 430, label)
        defs += d; body += b
        x += w + 24
    ptop = 552
    d, b = material(0, ptop, W, H - ptop, P["radius"]["xl"], top_only=True)
    defs += d; body += b
    sx = X0
    sb = ptop + 64
    for i, label in enumerate(["Saison 1", "Saison 2", "Saison 3"]):
        w = tw(label, "label", 600) + 48
        if i == 1:
            body.append(f'<rect x="{sx:.1f}" y="{sb - 34}" width="{w:.1f}" height="48" rx="24" fill="{C["control"]}" fill-opacity="{A["control"] * 1.6:.2f}"/>')
            body.append(text(sx + w / 2, sb, label, "label", C["text"], weight=600, anchor="middle"))
        else:
            body.append(text(sx + w / 2, sb, label, "label", C["textMuted"], weight=500, anchor="middle"))
        sx += w + 16
    body.append(text(W - X0, sb, "8 épisodes", "meta", C["textMuted"], anchor="end"))
    r = CARD["resume"]
    top = sb + 48
    eps = [("4", "La fête du village", "42 min", 0.58), ("5", "Le four à bois", "45 min", None), ("6", "Retour de Lyon", "41 min", None),
           ("7", "L'inventaire", "44 min", None), ("8", "Les vendanges", "52 min", None)]
    later, fbox = [], None
    for i, (n, title, dur, prog) in enumerate(eps):
        x = X0 + i * (r["width"] + r["gap"])
        dd, bb, box = card(x, top, r["width"], r["height"], i + 2, ["hills", "forest", "city", "rings", "sea"][i],
                           state="focus" if i == 0 else "rest", progress=prog)
        defs += dd
        if i == 0:
            later, fbox = bb, box
        else:
            body += bb
            body.append(text(x, top + r["height"] + 44, f"{n} · {title}", "meta", C["textMuted"]))
    body += later
    cy = fbox[1] + fbox[3] + 40
    body.append(text(X0, cy, "4 · La fête du village", "label", C["text"], weight=600))
    body.append(text(X0, cy + 36, "42 min · encore 32 min", "meta", C["textMuted"]))
    body.append(text(X0, cy + 76, "Jeanne prend la tête du comité des fêtes, et le four tombe en panne la veille.", "meta", C["textMuted"]))
    emit("fiche_serie", defs, body)


def etats():
    defs = []
    body = [f'<rect width="{W}" height="{H}" fill="{C["bg"]}"/>']
    body.append(text(X0, 120, "États du focus", "title", C["text"]))
    body.append(text(X0 + tw("États du focus", "title") + 24, 120, "sans anneau : échelle, ombre, reflet, titre en text", "meta", C["textMuted"]))
    r = CARD["landscape"]
    top = 232
    states = [("Repos", "rest"), ("Focus · 1,10, ombre, reflet", "focus"), ("Focus + parallaxe (palier 2)", "parallax"),
              ("Contraste renforcé : anneau", "ring")]
    step = (W - 2 * X0 - r["width"]) / 3
    for i, (lab, st) in enumerate(states):
        x = X0 + i * step
        body.append(text(x, top - 44, lab, "meta", C["textMuted"], weight=600))
        d, b, box = card(x, top, r["width"], r["height"], 0, "hills", state=st, progress=0.58, shift=F["parallax"]["shift"])
        defs += d; body += b
        if st == "rest":
            body.append(text(x, top + r["height"] + 44, "Les Tilleuls", "meta", C["textMuted"]))
        else:
            cy = box[1] + box[3] + 40
            body.append(text(x, cy, "Les Tilleuls", "label", C["text"], weight=600))
            body.append(text(x, cy + 34, "S2 · É4 · encore 32 min", "meta", C["textMuted"]))
        if st == "parallax":
            ax, ay = box[0] + box[2] - 64, box[1] + 32
            body.append(f'<path d="M{ax},{ay} h36 m-11,-9 l11,9 l-11,9" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>')
            body.append(text(ax - 12, ay + 8, "dernier appui", "meta", "#FFFFFF", weight=600, anchor="end"))
    p = CARD["poster"]
    ptop = 590
    pstates = [("Repos", "rest"), ("Focus", "focus"), ("Appui · 0,97", "pressed"), ("Repli : échelle seule", "scaleonly")]
    pstep = 236
    for i, (lab, st) in enumerate(pstates):
        x = X0 + i * pstep
        body.append(text(x, ptop - 44, lab, "meta", C["textMuted"], weight=600))
        d, b, box = card(x, ptop, p["width"], p["height"], 2, "rings", state=st, poster_title="Sept lunes")
        defs += d; body += b
    by = 958
    body.append(text(X0, by - 28, "Boutons : repos sur fond uni, repos sur image, focus, appui", "meta", C["textMuted"], weight=600))
    x = X0
    for lab, st, img in [("Réessayer", "rest", False), ("Depuis le début", "rest", True), ("Reprendre à 41:12", "focus", True), ("Reprendre à 41:12", "pressed", True)]:
        d, b, w = button(x, by, lab, st, on_image=img)
        defs += d; body += b
        x += w + 40
    mx, my, mw, mh = 1140, 590, 660, 300
    g, s = split(scene(mx, my, mw, mh, 5, "sea"))
    defs += g
    clip = uid("art")
    defs.append(f'<clipPath id="{clip}"><rect x="{mx}" y="{my}" width="{mw}" height="{mh}" rx="{CARD["radius"]}"/></clipPath>')
    body.append(f'<g clip-path="url(#{clip})"><g id="art">' + "".join(s) + "</g></g>")
    body.append(text(mx, my - 44, "Panneau de matériau sur image floutée", "meta", C["textMuted"], weight=600))
    px, py, pw, ph = mx + 150, my + 24, mw - 174, mh - 48
    d, b = material(px, py, pw, ph, P["radius"]["xl"])
    defs += d; body += b
    body.append(text(px + 32, py + 58, "Audio et sous-titres", "label", C["text"], weight=600))
    opts = ["Français 5.1", "Anglais 5.1", "Sous-titres : aucun"]
    for i, o in enumerate(opts):
        yy = py + 116 + i * 52
        if i == 0:
            body.append(f'<rect x="{px + 16}" y="{yy - 34}" width="{pw - 32}" height="48" rx="{P["radius"]["md"]}" fill="{C["focusFill"]}"/>')
            body.append(text(px + 32, yy, o, "label", C["onFocusFill"], weight=600))
        else:
            body.append(text(px + 32, yy, o, "label", C["text"]))
    emit("etats_focus", defs, body)


def player_frame(variant):
    d, b = backdrop(3 if variant == "intro" else 1, "hills" if variant == "intro" else "sea", side=False)
    defs, body = list(d), [f'<rect width="{W}" height="{H}" fill="{C["bg"]}"/>'] + b
    right = W - X0
    bar_y = H - SY - 40
    elapsed, total = (72, 2520) if variant == "intro" else (2452, 2520)
    body.append(text(X0, bar_y - 20, "Les Tilleuls · S2 · É4", "meta", C["text"], weight=600))
    left = "encore 41 min" if variant == "intro" else "encore 1 min"
    body.append(text(right, bar_y - 20, left, "meta", C["textMuted"], anchor="end"))
    bw = right - X0
    body.append(f'<rect x="{X0}" y="{bar_y}" width="{bw}" height="6" rx="3" fill="{C["progressTrack"]}" fill-opacity="{A["progressTrack"]}"/>')
    body.append(f'<rect x="{X0}" y="{bar_y}" width="{bw * elapsed / total:.1f}" height="6" rx="3" fill="{C["accent"]}"/>')
    pad = 24
    bottom = bar_y - 80
    if variant == "intro":
        label = "Passer le générique"
        w = tw(label, "label", 600) + 80
        pw, ph = w + 2 * pad, pad + 32 + 16 + BH + pad
        px, py = right - pw, bottom - ph
        dd, bb = material(px, py, pw, ph, P["radius"]["xl"])
        defs += dd; body += bb
        body.append(text(px + pad, py + pad + 24, "Générique · encore 46 s", "meta", C["textMuted"], weight=600))
        dd, bb, _ = button(px + pad, py + pad + 32 + 16, label, "focus")
        defs += dd; body += bb
    else:
        cw, ch = CARD["landscape"]["width"], CARD["landscape"]["height"]
        pw, ph = 760, pad + ch + pad
        px, py = right - pw, bottom - ph
        dd, bb = material(px, py, pw, ph, P["radius"]["xl"])
        defs += dd; body += bb
        dd, bb, _ = card(px + pad, py + pad, cw, ch, 2, "forest")
        defs += dd; body += bb
        tx = px + pad + cw + 32
        body.append(text(tx, py + pad + 24, "Épisode suivant · dans 8 s", "meta", C["textMuted"], weight=600))
        body.append(text(tx, py + pad + 66, "5 · Le four à bois", "label", C["text"], weight=600))
        dd, bb, _ = button(tx, py + pad + ch - BH, "Épisode suivant", "focus")
        defs += dd; body += bb
        clip = uid("cd")
        defs.append(f'<clipPath id="{clip}"><rect x="{px}" y="{py}" width="{pw}" height="{ph}" rx="{P["radius"]["xl"]}"/></clipPath>')
        body.append(f'<g clip-path="url(#{clip})"><rect x="{px}" y="{py + ph - 6}" width="{pw}" height="6" fill="{C["progressTrack"]}" fill-opacity="{A["progressTrack"]}"/>'
                    f'<rect x="{px}" y="{py + ph - 6}" width="{pw * 0.2:.1f}" height="6" fill="{C["accent"]}"/></g>')
    return defs, body


def lecteur():
    frames = {}
    for v in ("intro", "suivant"):
        d, b = player_frame(v)
        emit(f"lecteur_{v}", d, b)
        frames[v] = (d, b)
    defs, body = [], [f'<rect width="{W}" height="{H}" fill="{C["bg"]}"/>']
    fx, fs = 840, 0.5
    notes = {
        "intro": ("Générique de début", ["Marqueur Plex intro : le bouton apparaît", "dans la fenêtre et prend le focus.", "OK saute à la fin du générique.",
                                         "Sans appui pendant 5 s, il s'efface ;", "une touche le fait revenir."]),
        "suivant": ("Générique de fin", ["Marqueur Plex credits : l'épisode suivant", "démarre au bout de 10 s.", "OK le lance tout de suite.",
                                         "Toute autre touche arrête le décompte."]),
    }
    body.append(text(X0, 120, "Lecteur", "title", C["text"]))
    for i, v in enumerate(("intro", "suivant")):
        d, b = frames[v]
        tag = f"_{v}"
        blob = "\n".join(d + ["\x1f"] + b)
        for name in ("art", "vside", "vbottom"):
            blob = blob.replace(f'id="{name}"', f'id="{name}{tag}"').replace(f'#{name})', f'#{name}{tag})').replace(f'href="#{name}"', f'href="#{name}{tag}"')
        dpart, bpart = blob.split("\x1f")
        defs.append(dpart)
        y = i * 540
        clip = uid("fr")
        defs.append(f'<clipPath id="{clip}"><rect width="{W}" height="{H}"/></clipPath>')
        body.append(f'<g transform="translate({fx},{y}) scale({fs})"><g clip-path="url(#{clip})">{bpart}</g></g>')
        title, rows = notes[v]
        ty = y + (220 if i == 0 else 200)
        body.append(text(X0, ty, title, "rowTitle", C["text"]))
        body += lines(X0, ty + 52, rows, "meta", C["textMuted"])
    body.append(f'<rect x="{fx}" y="539" width="{W - fx}" height="2" fill="{C["bg"]}"/>')
    write(f"{OUT}/lecteur.svg", svg(W, H, "\n".join(body), "\n".join(defs)), {f"{OUT}/lecteur_1920x1080.png": (W, H)})


SEARCH = L["search"]
SK_W, SK_H, SK_GAP = SEARCH["key"]["width"], SEARCH["key"]["height"], SEARCH["key"]["gap"]
SK_ROWS = ["ABCDEF", "GHIJKL", "MNOPQR", "STUVWX", "YZ0123", "456789"]
SK_WIDE = [("Espace", 2), ("Supprimer", 2), ("Tout effacer", 2)]
SK_COLS = SEARCH["columns"]["value"]
SK_WIDTH = SK_COLS * SK_W + (SK_COLS - 1) * SK_GAP
SK_TOP = 264
FIELD_Y, FIELD_H = 164, SEARCH["fieldHeight"]["value"]
RX = X0 + SK_WIDTH + SEARCH["gap"]["value"]
POSTER = CARD["poster"]


def key(x, y, w, h, label, state="rest", size="label"):
    rad = P["radius"]["lg"]
    defs, body = [], []
    if state in ("focus", "pressed"):
        s = F["scaleButton"] * (F["pressedScale"] if state == "pressed" else 1)
        cx, cy = x + w / 2, y + h / 2
        bw, bh = w * s, h * s
        sh = uid("ks")
        sd = F["shadow"]
        defs.append(f'<filter id="{sh}" x="-40%" y="-60%" width="180%" height="260%"><feGaussianBlur stdDeviation="{sd["blur"] / 4}"/></filter>')
        body.append(f'<rect x="{cx - bw / 2:.1f}" y="{cy - bh / 2 + 10:.1f}" width="{bw:.1f}" height="{bh:.1f}" rx="{rad * s:.1f}" fill="#000" opacity="0.45" filter="url(#{sh})"/>')
        body.append(f'<rect x="{cx - bw / 2:.1f}" y="{cy - bh / 2:.1f}" width="{bw:.1f}" height="{bh:.1f}" rx="{rad * s:.1f}" fill="{C["focusFill"]}"/>')
        t = TY["label"]
        body.append(f'<text x="{cx:.1f}" y="{cy + 11 * s:.1f}" font-family="Inter" font-size="{t["size"] * s:.1f}" font-weight="600" '
                    f'fill="{C["onFocusFill"]}" text-anchor="middle">{escape(label)}</text>')
    elif state == "disabled":
        body.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h}" rx="{rad}" fill="{C["surfaceRaised"]}" fill-opacity="0.5"/>')
        body.append(text(x + w / 2, y + h / 2 + 11, label, "label", C["textSubtle"], weight=500, anchor="middle"))
    else:
        body.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h}" rx="{rad}" fill="{C["surfaceRaised"]}"/>')
        body.append(text(x + w / 2, y + h / 2 + 11, label, "label", C["text"], weight=600 if size == "label" else 500, anchor="middle"))
    return defs, body


def keyboard(x0, y0, focus=None, disabled=(), pressed=None):
    defs, body, later = [], [], []
    cells = []
    for r, row in enumerate(SK_ROWS):
        for c, ch in enumerate(row):
            cells.append((ch, x0 + c * (SK_W + SK_GAP), y0 + r * (SK_H + SK_GAP), SK_W, SK_H))
    r = len(SK_ROWS)
    c = 0
    for label, span in SK_WIDE:
        w = span * SK_W + (span - 1) * SK_GAP
        cells.append((label, x0 + c * (SK_W + SK_GAP), y0 + r * (SK_H + SK_GAP), w, SK_H))
        c += span
    for label, kx, ky, kw, kh in cells:
        st = "rest"
        if label == focus:
            st = "pressed" if pressed == label else "focus"
        elif label in disabled:
            st = "disabled"
        d, b = key(kx, ky, kw, kh, label, st)
        defs += d
        (later if st in ("focus", "pressed") else body).extend(b)
    return defs, body + later


def search_field(query, placeholder="Films et séries", hint=None):
    body = []
    body.append(f'<rect x="{X0}" y="{FIELD_Y}" width="{SK_WIDTH}" height="{FIELD_H}" rx="{P["radius"]["lg"]}" fill="{C["surface"]}" stroke="{C["border"]}" stroke-width="2"/>')
    body.append(magnifier(X0 + 28, FIELD_Y + FIELD_H / 2 + 2, 32, C["textMuted"]))
    tx = X0 + 28 + 32 + 24
    if query:
        body.append(text(tx, FIELD_Y + FIELD_H / 2 + 11, query, "label", C["text"], weight=500))
        cx = tx + tw(query, "label", 500) + 4
        body.append(f'<rect x="{cx:.1f}" y="{FIELD_Y + 16}" width="3" height="{FIELD_H - 32}" rx="1.5" fill="{C["accent"]}"/>')
    else:
        body.append(f'<rect x="{tx - 4:.1f}" y="{FIELD_Y + 16}" width="3" height="{FIELD_H - 32}" rx="1.5" fill="{C["accent"]}"/>')
        body.append(text(tx + 10, FIELD_Y + FIELD_H / 2 + 11, placeholder, "label", C["textMuted"], weight=400))
    return body


def shelf_heading(x, base, title, extra=None):
    out = [text(x, base, title, "rowTitle", C["text"])]
    if extra:
        out.append(text(x + tw(title, "rowTitle") + 20, base, extra, "meta", C["textMuted"]))
    return out


def poster_shelf(x, base, items, count_label=None, title="", start_kind=0):
    defs, body = [], []
    body += shelf_heading(x, base, title, count_label)
    top = base + L["rowTitleGap"]["value"]
    for i, (label, kind) in enumerate(items):
        cx = x + i * (POSTER["width"] + POSTER["gap"])
        d, b, box = card(cx, top, POSTER["width"], POSTER["height"], start_kind + i, kind)
        defs += d; body += b
        words = label.split(" ")
        lines_, cur = [], ""
        for wd in words:
            trial = (cur + " " + wd).strip()
            if tw(trial, "meta", 600) <= POSTER["width"] - 28 or not cur:
                cur = trial
            else:
                lines_.append(cur); cur = wd
        lines_.append(cur)
        for j, ln in enumerate(lines_[:3]):
            body.append(f'<text x="{cx + 14:.1f}" y="{top + POSTER["height"] - 20 - (len(lines_[:3]) - 1 - j) * 28:.1f}" font-family="Inter Display" '
                        f'font-weight="700" font-size="24" fill="#FFFFFF" fill-opacity="0.94">{escape(ln)}</text>')
    return defs, body, top + POSTER["height"]


def caption(x, y, text_, maxw=POSTER["width"]):
    s = text_
    if tw(s, "meta") > maxw:
        while tw(s + "…", "meta") > maxw and len(s) > 1:
            s = s[:-1]
        s = s.rstrip() + "…"
    return text(x, y, s, "meta", C["textMuted"])


def captions(x, bottom, labels):
    return [caption(x + i * (POSTER["width"] + POSTER["gap"]), bottom + 46, lab) for i, lab in enumerate(labels)]


def recent_row(x, y, w, label, focus=False):
    rad = P["radius"]["lg"]
    body = [f'<rect x="{x}" y="{y}" width="{w}" height="64" rx="{rad}" fill="{C["control"]}" fill-opacity="{A["control"]}"/>']
    body.append(f'<circle cx="{x + 36}" cy="{y + 32}" r="11" fill="none" stroke="{C["textMuted"]}" stroke-width="3"/>'
                f'<path d="M{x + 36},{y + 25} V{y + 32} H{x + 42}" fill="none" stroke="{C["textMuted"]}" stroke-width="3" stroke-linecap="round"/>')
    body.append(text(x + 70, y + 43, label, "label", C["text"], weight=500))
    return body


def grille(name, after):
    look = None if after else OLD_LOOK
    defs = []
    body = [f'<rect width="{W}" height="{H}" fill="{C["bg"]}"/>']
    d, b = topbar(1); defs += d; body += b
    body.append(text(X0, 196, "Films", "title", C["text"]))
    titles = ["A.I. Intelligence artificielle", "Les Tilleuls", "Vent d’ouest", "Le Grand Bassin", "Minuit passé", "Atlas des marées",
              "Été indien", "La fête du village", "Un été sans fin", "Étés en Drôme", "Les Étés verts", "Le dernier phare",
              "Marée haute", "Nuit blanche", "Les Cerfs-volants", "Hors saison"]
    kinds = ["sea", "hills", "forest", "city", "rings"]
    cols = 8
    top0 = 232
    cap_h = 3 * TY["meta"]["lineHeight"] + P["space"]["xs"]
    row_step = POSTER["height"] + cap_h + L["focusInset"]["value"]
    focus_idx = 2
    later = []
    for idx, title in enumerate(titles):
        r, c = divmod(idx, cols)
        cx = X0 + c * (POSTER["width"] + POSTER["gap"])
        cy = top0 + r * row_step
        is_focus = idx == focus_idx
        d, b, box = card(cx, cy, POSTER["width"], POSTER["height"], idx, kinds[idx % len(kinds)], state="focus" if is_focus else "rest", look=look)
        shift = 0
        if is_focus:
            shift = ((look["scale"] if look else focus_scale(POSTER["width"])) - 1) / 2 * POSTER["height"]
        cap = []
        words, lines_, cur = title.split(" "), [], ""
        for wd in words:
            trial = (cur + " " + wd).strip()
            if tw(trial, "meta", 600) <= POSTER["width"] or not cur:
                cur = trial
            else:
                lines_.append(cur); cur = wd
        lines_.append(cur)
        for j, ln in enumerate(lines_[:2]):
            cap.append(text(cx, cy + POSTER["height"] + 8 + 30 + j * 32 + shift, ln, "meta", C["text"] if is_focus else C["textMuted"], weight=600 if is_focus else None))
        if is_focus:
            cap.append(text(cx, cy + POSTER["height"] + 8 + 30 + 64 + shift, "2001 · 2 h 26", "meta", C["textSubtle"] if not after else C["textMuted"]))
        group = d, b + cap
        if after and not is_focus:
            body.append(f'<g opacity="{F["dim"]["opacity"]}">' + "".join(b + cap) + "</g>")
            defs += d
        elif is_focus:
            later.append(group)
        else:
            body += b + cap; defs += d
    for d, b in later:
        defs += d; body += b
    label = "Après : 1,15, ombre 0,7, reflet 0,28, filet clair, voisines à 0,55" if after else "Avant : 1,10, ombre 0,6, reflet 0,16, voisines pleines"
    body.append(text(X0, 1040, label, "meta", C["textMuted"], weight=600))
    emit(name, defs, body)


def recherche_vide():
    defs = []
    body = [f'<rect width="{W}" height="{H}" fill="{C["bg"]}"/>']
    d, b = topbar(3, search=True); defs += d; body += b
    body += search_field("")
    d, b = keyboard(X0, SK_TOP, focus="A", disabled=("Supprimer", "Tout effacer")); defs += d; body += b
    body += shelf_heading(RX, 214, "Recherches récentes")
    y = 244
    for lab in ["été indien", "vent", "minuit passé"][:SEARCH["recentMax"]["value"]]:
        body += recent_row(RX, y, 560, lab)
        y += 72
    body.append(f'<rect x="{RX}" y="{y}" width="{tw("Effacer l’historique", "label", 500) + 64}" height="64" rx="{P["radius"]["lg"]}" fill="none" stroke="{C["border"]}" stroke-width="2"/>')
    body.append(text(RX + 32, y + 43, "Effacer l’historique", "label", C["textMuted"], weight=500))
    d, b, bottom = poster_shelf(RX, 604, [("Les Tilleuls", "hills"), ("Vent d’ouest", "sea"), ("Le Grand Bassin", "city"), ("Minuit passé", "rings"), ("Atlas des marées", "forest")],
                                title="Ajoutés récemment", start_kind=0)
    defs += d; body += b
    body += captions(RX, bottom, ["Les Tilleuls", "Vent d’ouest", "Le Grand Bassin", "Minuit passé", "Atlas des marées"])
    emit("recherche_vide", defs, body)


def recherche_resultats():
    defs = []
    body = [f'<rect width="{W}" height="{H}" fill="{C["bg"]}"/>']
    d, b = topbar(3, search=True); defs += d; body += b
    body += search_field("ete")
    d, b = keyboard(X0, SK_TOP, focus="E"); defs += d; body += b
    films = [("Été indien", "sea"), ("L’été de Clara", "hills"), ("Étés en Drôme", "forest"), ("Un été sans fin", "city"), ("Les Étés verts", "rings")]
    d, b, bottom = poster_shelf(RX, 214, films, "7 résultats", "Films", start_kind=1)
    defs += d; body += b
    body += captions(RX, bottom, ["Été indien", "L’été de Clara", "Étés en Drôme", "Un été sans fin", "Les Étés verts"])
    series = [("Les étés d’Anouk", "forest"), ("Été indien", "sea"), ("Été 84 à Vichy", "city")]
    d, b, bottom2 = poster_shelf(RX, 640, series, "3 résultats", "Séries", start_kind=4)
    defs += d; body += b
    body += captions(RX, bottom2, ["Les étés d’Anouk", "Été indien", "Été 84 à Vichy"])
    emit("recherche_resultats", defs, body)


def recherche_aucun():
    defs = []
    body = [f'<rect width="{W}" height="{H}" fill="{C["bg"]}"/>']
    d, b = topbar(3, search=True); defs += d; body += b
    body += search_field("zqxw")
    d, b = keyboard(X0, SK_TOP, focus="W"); defs += d; body += b
    body.append(text(RX, 236, "Aucun résultat pour « zqxw »", "title", C["text"]))
    body += lines(RX, 296, ["Vérifie l’orthographe ou essaie un titre plus court.", "La recherche porte sur les films et les séries du serveur Maison."], "body", C["textMuted"])
    d, b, bottom = poster_shelf(RX, 440, [("Les Tilleuls", "hills"), ("Vent d’ouest", "sea"), ("Le Grand Bassin", "city"), ("Minuit passé", "rings"), ("Atlas des marées", "forest")],
                                title="Ajoutés récemment", start_kind=0)
    defs += d; body += b
    body += captions(RX, bottom, ["Les Tilleuls", "Vent d’ouest", "Le Grand Bassin", "Minuit passé", "Atlas des marées"])
    emit("recherche_aucun", defs, body)


def recherche_touches():
    defs = []
    body = [f'<rect width="{W}" height="{H}" fill="{C["bg"]}"/>']
    body.append(text(X0, 120, "Clavier de recherche", "title", C["text"]))
    body.append(text(X0 + tw("Clavier de recherche", "title") + 24, 120, "touches de 104 × 76, écart de 10, rayon lg, focus comme un bouton", "meta", C["textMuted"]))
    zoom = 2.0
    ox, oy = X0, 220
    inner_d, inner_b = [], []
    rows = ["GHI", "MNO", "STU"]
    later = []
    for r, row in enumerate(rows):
        for c, ch in enumerate(row):
            kx, ky = c * (SK_W + SK_GAP), r * (SK_H + SK_GAP)
            st = "focus" if ch == "N" else "rest"
            d, b = key(kx, ky, SK_W, SK_H, ch, st)
            inner_d += d
            (later if st == "focus" else inner_b).extend(b)
    defs += inner_d
    body.append(f'<g transform="translate({ox},{oy}) scale({zoom})">' + "".join(inner_b + later) + "</g>")
    sx = ox + 3 * (SK_W + SK_GAP) * zoom + 100
    body.append(text(sx, 250, "États d’une touche", "rowTitle", C["text"]))
    states = [("Repos", "rest", "N"), ("Focus · 1,05, ombre", "focus", "N"), ("Appui · 0,97", "pressed", "N"), ("Hors service", "disabled", "Supprimer")]
    y = 314
    for lab, st, ch in states:
        w = SK_W if ch == "N" else 2 * SK_W + SK_GAP
        d, b = key(sx, y, w, SK_H, ch, st)
        defs += d; body += b
        body.append(text(sx + 2 * SK_W + SK_GAP + 56, y + SK_H / 2 + 9, lab, "meta", C["textMuted"], weight=600))
        y += 112
    ty = y + 52
    body.append(text(sx, ty, "Règles", "rowTitle", C["text"]))
    rules = ["Focus : fond focusFill, libellé onFocusFill en 600, comme un bouton.",
             "Supprimer et Tout effacer sont éteints tant que le champ est vide.",
             "Majuscules sur les touches, minuscules dans le champ.",
             "Sans accents : e trouve aussi é, è et ê."]
    body += lines(sx, ty + 48, rules, "meta", C["textMuted"])
    emit("recherche_touches", defs, body)


def contrast_keys():
    pairs = [("onFocusFill", "focusFill", C["onFocusFill"], C["focusFill"], 4.5), ("text", "surfaceRaised", C["text"], C["surfaceRaised"], 4.5),
             ("textMuted", "surface", C["textMuted"], C["surface"], 4.5), ("text", "surface", C["text"], C["surface"], 4.5)]
    for name, bgname, fg, bg, need in pairs:
        r = ratio(fg, bg)
        print(f"{name:>12} / {bgname:<14} {r:6.2f}")
        assert r >= need, (name, bgname, r)


ALL = {"focus_visible": lambda: (grille("grille_focus_avant", False), grille("grille_focus_apres", True)), "accueil": home, "fiche_film": detail_film, "fiche_serie": detail_serie, "etats": etats, "lecteur": lecteur,
       "recherche": lambda: (recherche_vide(), recherche_resultats(), recherche_aucun(), recherche_touches(), contrast_keys())}

if __name__ == "__main__":
    import sys
    for name in (sys.argv[1:] or list(ALL)):
        ALL[name]()
