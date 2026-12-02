"""Ledge app icon, drawn in code. Flat colours only (the app's own palette), no gradients.

Concept: an open book on a ledge wearing round specs (the spine is the nose), with a small
accent speck. Mockup variants: B rests folded specs on the ledge; "smile" adds a smile
(not used: too close to Dork's happy nerd).

Run:  python3 assets/make_icon.py            -> assets/icon.svg (variant A)
      python3 assets/make_icon.py --variants -> mockups/icons/flat-a.svg, flat-b.svg
Render to assets/icon.png at 1024x1024, then `pnpm tauri icon assets/icon.png` (see CLAUDE.md).
"""
import os
import sys

# The app's palette (styles.css, dark theme)
TILE = "#1e1c24"        # dark surface with a hint of violet
TILE_EDGE = "#2c2935"
ACCENT = "#9d8cff"      # --accent (dark)
ACCENT_DEEP = "#6d5bd0" # --accent (light)
INK = "#14121a"         # frames, outlines
PAPER = "#f2f2f0"       # --text-strong (dark)
PAPER_SHADE = "#dcd8e8"
LINE = "#bfb8d6"
LENS = "#b9adff"        # flat light violet
PAGE_SHADOW = "#cdc7df" # flat shadow of the specs on the paper
SHADOW = "#16141c"

CX = 512

def tile(body):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
<defs><clipPath id="tile"><rect x="100" y="100" width="824" height="824" rx="186"/></clipPath></defs>
<rect x="100" y="112" width="824" height="824" rx="186" fill="#000" opacity="0.28"/>
<rect x="100" y="100" width="824" height="824" rx="186" fill="{TILE}"/>
<g clip-path="url(#tile)">{body}</g>
<rect x="103" y="103" width="818" height="818" rx="183" fill="none" stroke="{TILE_EDGE}" stroke-width="6"/>
</svg>'''

def ledge(y=700):
    # flat shelf: top face (accent), front face (deep accent), flat shadow below
    return (f'<rect x="196" y="{y + 70}" width="632" height="26" rx="13" fill="{SHADOW}"/>'
            f'<path d="M206,{y} L818,{y} L800,{y - 26} L224,{y - 26} Z" fill="{ACCENT}"/>'
            f'<rect x="206" y="{y}" width="612" height="54" rx="10" fill="{ACCENT_DEEP}"/>')

def book(top=400, base=650, half=270, dip=24, lines_right=True):
    """Flat open book: deep cover rim, two flat page tones, a few text lines."""
    def page(side, inset=0):
        x = CX + side * (half - inset)
        return (f"M{CX},{base} C{CX + side * 80},{base - dip} {CX + side * 180},{base - dip - 4} {x},{base - 12} "
                f"L{x},{top - 10} C{CX + side * 180},{top - dip - 2} {CX + side * 80},{top - dip + 6} {CX},{top} Z")
    out = []
    # cover rim peeking below the pages
    out.append(f'<path d="M{CX},{base + 22} C{CX - 80},{base - dip + 20} {CX - 180},{base - dip + 14} {CX - half - 14},{base + 4} '
               f'L{CX - half - 14},{base - 14} L{CX + half + 14},{base - 14} L{CX + half + 14},{base + 4} '
               f'C{CX + 180},{base - dip + 14} {CX + 80},{base - dip + 20} {CX},{base + 22} Z" fill="{ACCENT_DEEP}"/>')
    out.append(f'<path d="{page(-1)}" fill="{PAPER}"/>')
    out.append(f'<path d="{page(1)}" fill="{PAPER_SHADE}"/>')
    for side in (-1, 1):
        if side == 1 and not lines_right:
            continue
        for i, w in enumerate([1, 0.7, 0.88]):
            y = top + 168 + i * 34
            x0 = CX + side * 44
            x1 = CX + side * (44 + (half - 96) * w)
            out.append(f'<path d="M{x0},{y + 2} C{CX + side * 110},{y - 8} {CX + side * 170},{y - 10} {x1},{y - 6}" '
                       f'stroke="{LINE}" stroke-width="10" stroke-linecap="round" fill="none"/>')
    # spine
    out.append(f'<path d="M{CX},{top + 4} L{CX},{base - 2}" stroke="{LINE}" stroke-width="6" stroke-linecap="round"/>')
    return "".join(out)

def specs(cx, cy, r=78, gap=34, tilt=-7, folded_arm=True):
    """Round specs: thick ink frames, flat accent lenses with a white glint, bridge over the nose."""
    lx, rx = cx - gap - r, cx + gap + r
    g = [f'<g transform="rotate({tilt} {cx} {cy})">']
    # flat drop shadow on the pages
    g.append(f'<g transform="translate(12,16)">'
             f'<circle cx="{lx}" cy="{cy}" r="{r + 11}" fill="{PAGE_SHADOW}"/><circle cx="{rx}" cy="{cy}" r="{r + 11}" fill="{PAGE_SHADOW}"/></g>')
    for x in (lx, rx):
        g.append(f'<circle cx="{x}" cy="{cy}" r="{r}" fill="{LENS}" stroke="{INK}" stroke-width="22"/>')
        # glint: a small white crescent, flat
        g.append(f'<path d="M{x - r * 0.52},{cy - r * 0.12} A{r * 0.55},{r * 0.55} 0 0 1 {x - r * 0.1},{cy - r * 0.55}" '
                 f'stroke="#ffffff" stroke-width="12" stroke-linecap="round" fill="none"/>')
    # bridge
    g.append(f'<path d="M{lx + r - 4},{cy - 8} Q{cx},{cy - 44} {rx - r + 4},{cy - 8}" stroke="{INK}" stroke-width="20" fill="none" stroke-linecap="round"/>')
    if folded_arm:
        # one temple arm folded back across the lens, the other sticking out (quirky)
        # one temple arm sticking out at a jaunty angle
        g.append(f'<path d="M{rx + r - 4},{cy - 20} L{rx + r + 74},{cy - 46}" stroke="{INK}" stroke-width="16" stroke-linecap="round"/>')
    g.append('</g>')
    return "".join(g)

def speck(x, y, r=22):
    # the speck: a small accent dot with a tiny companion
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{ACCENT}"/><circle cx="{x + 46}" cy="{y + 34}" r="{r * 0.42}" fill="{ACCENT}" opacity="0.7"/>'

def variant_a():
    """The book wears the specs: the spine is the nose. (No smile: that would be too close to Dork's nerd.)"""
    body = ledge(704) + book(top=392, base=656, half=274) + specs(CX, 474, r=80, gap=30, tilt=-6) + speck(770, 250)
    return tile(body)

def variant_a_smile():
    smile = f'<path d="M{CX - 26},592 Q{CX},614 {CX + 26},592" stroke="{INK}" stroke-width="10" stroke-linecap="round" fill="none"/>'
    body = ledge(704) + book(top=392, base=656, half=274) + specs(CX, 474, r=80, gap=30, tilt=-6) + smile + speck(770, 250)
    return tile(body)

def variant_b():
    """Folded specs resting on the ledge beside a smaller open book."""
    body = ledge(704)
    body += f'<g transform="translate(-70,40) scale(0.86)" transform-origin="{CX} 650">' + book(top=380, base=650, half=250) + '</g>'
    # folded specs lying on the ledge at the right
    body += (f'<g transform="translate(640,640)">'
             f'<circle cx="0" cy="0" r="52" fill="{ACCENT}" fill-opacity="0.55" stroke="{INK}" stroke-width="16"/>'
             f'<circle cx="96" cy="6" r="52" fill="{ACCENT}" fill-opacity="0.55" stroke="{INK}" stroke-width="16"/>'
             f'<path d="M44,-10 Q48,-30 52,-6" stroke="{INK}" stroke-width="14" fill="none" stroke-linecap="round"/>'
             f'<path d="M-46,-14 L120,-34" stroke="{INK}" stroke-width="12" stroke-linecap="round"/>'
             f'<path d="M-30,-30 A40,40 0 0 1 4,-44" stroke="#fff" stroke-width="9" stroke-linecap="round" fill="none"/></g>')
    body += speck(250, 250)
    return tile(body)

if __name__ == "__main__":
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    if "--variants" in sys.argv:
        out = os.path.join(root, "mockups", "icons")
        os.makedirs(out, exist_ok=True)
        open(os.path.join(out, "flat-a.svg"), "w").write(variant_a())
        open(os.path.join(out, "flat-b.svg"), "w").write(variant_b())
        open(os.path.join(out, "flat-a-smile.svg"), "w").write(variant_a_smile())
        print(out)
    else:
        path = os.path.join(root, "assets", "icon.svg")
        open(path, "w").write(variant_a())
        print(path)
