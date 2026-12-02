"""Ledge logo marks: one flat colour, hand-cut edges, the name made literal.

A capital L is a ledge: a wall with a shelf at its foot. The mark is a hand-cut L whose foot
juts out like a rock shelf, with strata cut out as negative space and round specs resting on it.

Run: python3 assets/make_logo.py            -> assets/logo.svg (+ assets/logo-wordmark.svg)
     python3 assets/make_logo.py --variants -> mockups/logo/*.svg and index.html
"""
import math
import os
import random
import sys

VIOLET = "#9d8cff"
VIOLET_DEEP = "#6d5bd0"
INK = "#14121a"


def roughen(points, amount, seed, steps=6):
    """Hand-cut edges: subdivide each side and nudge the points a little, deterministically."""
    rnd = random.Random(seed)
    out = []
    n = len(points)
    for i in range(n):
        (x0, y0), (x1, y1) = points[i], points[(i + 1) % n]
        for k in range(steps):
            t = k / steps
            x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
            if k:
                # nudge perpendicular to the edge
                dx, dy = x1 - x0, y1 - y0
                length = math.hypot(dx, dy) or 1
                off = rnd.uniform(-amount, amount)
                x += -dy / length * off
                y += dx / length * off
            out.append((x, y))
    return out


def path(points):
    return "M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in points) + " Z"


def specs(cx, cy, r, stroke, color, tilt=-8):
    """Round specs drawn as outlines (so they read in one colour)."""
    gap = r * 0.45
    lx, rx = cx - gap - r, cx + gap + r
    return (f'<g transform="rotate({tilt} {cx} {cy})" fill="none" stroke="{color}" stroke-width="{stroke}" stroke-linecap="round">'
            f'<circle cx="{lx}" cy="{cy}" r="{r}"/><circle cx="{rx}" cy="{cy}" r="{r}"/>'
            f'<path d="M{lx + r},{cy - r * 0.15} Q{cx},{cy - r * 0.75} {rx - r},{cy - r * 0.15}"/>'
            f'<path d="M{rx + r},{cy - r * 0.3} L{rx + r * 1.9},{cy - r * 0.85}"/></g>')


def l_ledge(color=VIOLET, cut="#00000000", with_specs=True):
    """The L-ledge mark on a 600x600 canvas (transparent background)."""
    # The stem is the cliff wall; the foot is a shelf that juts out and tapers to a thin tip,
    # with its underside sloping back to the wall like a real rock ledge.
    outline = [(150, 70), (288, 60), (298, 356), (552, 368), (560, 402), (312, 470), (140, 484)]
    shape = path(roughen(outline, 7, seed=7))
    # strata: two thin cut-out bands in the wall, one along the shelf (negative space)
    strata = [
        roughen([(172, 180), (280, 172), (281, 183), (173, 192)], 2.5, 11, 4),
        roughen([(170, 290), (284, 282), (285, 293), (171, 302)], 2.5, 12, 4),
        roughen([(316, 398), (500, 392), (488, 402), (318, 410)], 2.0, 13, 4),
    ]
    mask = "".join(f'<path d="{path(p)}" fill="black"/>' for p in strata)
    body = (f'<mask id="m"><rect width="600" height="600" fill="white"/>{mask}</mask>'
            f'<path d="{shape}" fill="{color}" mask="url(#m)"/>')
    if with_specs:
        # resting on the shelf, near the wall
        body += specs(384, 322, 28, 13, color, tilt=-6)
    return body


def outcrop(color=VIOLET):
    """A rock cliff with a shelf jutting out, specs on the shelf."""
    outline = [(110, 520), (120, 330), (160, 210), (230, 120), (320, 90), (340, 300), (500, 300),
               (530, 350), (360, 370), (380, 520)]
    shape = path(roughen(outline, 9, seed=3))
    holes = [
        roughen([(200, 230), (260, 220), (270, 250), (210, 262)], 4, 21, 3),
        roughen([(170, 400), (290, 392), (296, 410), (176, 418)], 3, 22, 4),
        roughen([(240, 160), (290, 140), (300, 170), (250, 182)], 4, 23, 3),
    ]
    mask = "".join(f'<path d="{path(p)}" fill="black"/>' for p in holes)
    return (f'<mask id="m2"><rect width="600" height="600" fill="white"/>{mask}</mask>'
            f'<path d="{shape}" fill="{color}" mask="url(#m2)"/>' + specs(440, 262, 30, 13, color))


def svg(body, w=600, h=600, title="Ledge"):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="{title}" width="{w}" height="{h}" '
            f'viewBox="0 0 {w} {h}"><title>{title}</title>{body}</svg>')


def wordmark(color=VIOLET, text_color="#f2f2f0"):
    """Mark + 'edge' set so the mark reads as the capital L."""
    mark = l_ledge(color)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Ledge" width="1500" height="600" viewBox="0 0 1500 600">'
            f'<title>Ledge</title>{mark}'
            f'<text x="600" y="484" font-family="-apple-system, BlinkMacSystemFont, Inter, Helvetica, Arial, sans-serif" '
            f'font-size="330" font-weight="700" letter-spacing="-12" fill="{text_color}">edge</text></svg>')


if __name__ == "__main__":
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    if "--variants" in sys.argv:
        out = os.path.join(root, "mockups", "logo")
        os.makedirs(out, exist_ok=True)
        files = {
            "l-ledge.svg": svg(l_ledge()),
            "l-ledge-deep.svg": svg(l_ledge(VIOLET_DEEP)),
            "outcrop.svg": svg(outcrop()),
            "wordmark.svg": wordmark(),
        }
        for name, content in files.items():
            open(os.path.join(out, name), "w").write(content)
        cards = "".join(
            f'<section style="background:{bg}"><img src="{f}" style="height:240px"></section>'
            for f, bg in [("l-ledge.svg", "#1e1c24"), ("l-ledge-deep.svg", "#f4f2ff"), ("outcrop.svg", "#1e1c24"), ("wordmark.svg", "#1e1c24")]
        )
        open(os.path.join(out, "index.html"), "w").write(
            '<!doctype html><meta charset="utf-8"><title>Ledge logo</title>'
            '<body style="margin:0;padding:24px;background:#111;display:flex;flex-wrap:wrap;gap:18px">'
            f'<style>section{{border-radius:16px;padding:24px;display:flex;align-items:center}}</style>{cards}</body>')
        print(out)
    else:
        open(os.path.join(root, "assets", "logo.svg"), "w").write(svg(l_ledge()))
        open(os.path.join(root, "assets", "logo-wordmark.svg"), "w").write(wordmark())
        print("assets/logo.svg, assets/logo-wordmark.svg")
