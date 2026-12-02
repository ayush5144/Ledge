"""Ledge icon concepts. Run: python3 mockups/icons/concepts.py  -> writes mockups/icons/*.svg and index.html"""
import os
OUT = os.path.dirname(os.path.abspath(__file__))

def tile(defs, body, bg=("#2e2752", "#120f1f"), glow="#8b78ff"):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{bg[0]}"/><stop offset="1" stop-color="{bg[1]}"/></linearGradient>
  <radialGradient id="glow" cx="0.5" cy="0.38" r="0.55"><stop offset="0" stop-color="{glow}" stop-opacity="0.35"/><stop offset="1" stop-color="{glow}" stop-opacity="0"/></radialGradient>
  <filter id="tileShadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="12" stdDeviation="14" flood-color="#000" flood-opacity="0.35"/></filter>
  <filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="14" stdDeviation="16" flood-color="#06040e" flood-opacity="0.55"/></filter>
  <filter id="blur"><feGaussianBlur stdDeviation="18"/></filter>
  {defs}
</defs>
<g filter="url(#tileShadow)"><rect x="100" y="100" width="824" height="824" rx="186" fill="url(#bg)"/></g>
<rect x="100" y="100" width="824" height="824" rx="186" fill="url(#glow)"/>
<rect x="101.5" y="101.5" width="821" height="821" rx="184.5" fill="none" stroke="#fff" stroke-opacity="0.08" stroke-width="3"/>
<g clip-path="url(#tileClip)">{body}</g>
<clipPath id="tileClip"><rect x="100" y="100" width="824" height="824" rx="186"/></clipPath>
</svg>'''

ledge_defs = '''
  <linearGradient id="ledgeTop" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cdbfff"/><stop offset="1" stop-color="#a593ff"/></linearGradient>
  <linearGradient id="ledgeFront" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6c58e0"/><stop offset="1" stop-color="#3c2b9c"/></linearGradient>
  <linearGradient id="paper" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e9e3ff"/></linearGradient>
  <linearGradient id="paperL" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#d9d0ff"/><stop offset="0.25" stop-color="#f6f3ff"/><stop offset="1" stop-color="#ffffff"/></linearGradient>
  <linearGradient id="paperR" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#d9d0ff"/><stop offset="0.25" stop-color="#f6f3ff"/><stop offset="1" stop-color="#ffffff"/></linearGradient>
  <linearGradient id="turn" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#cbbfff"/></linearGradient>
  <linearGradient id="cover" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a76f5"/><stop offset="1" stop-color="#4b39b8"/></linearGradient>
'''

def ledge(y=690, x0=150, x1=874, depth=46, front=58):
    # a shelf slab running across the tile: top face + front face
    return (f'<path d="M{x0},{y} L{x1},{y} L{x1-30},{y-depth} L{x0+30},{y-depth} Z" fill="url(#ledgeTop)"/>'
            f'<rect x="{x0}" y="{y}" width="{x1-x0}" height="{front}" fill="url(#ledgeFront)"/>'
            f'<path d="M{x0},{y} L{x1},{y}" stroke="#fff" stroke-opacity="0.6" stroke-width="3"/>')

# ---------- A: open book on a ledge, one page mid-turn ----------
def concept_a():
    cx = 512
    book = f'''
    <ellipse cx="{cx}" cy="652" rx="250" ry="22" fill="#1a1238" opacity="0.6" filter="url(#blur)"/>
    <!-- cover -->
    <path d="M{cx},{640} C{cx-60},{624} {cx-170},{622} {cx-262},{640} L{cx-262},{652} C{cx-170},{636} {cx-60},{638} {cx},{656} C{cx+60},{638} {cx+170},{636} {cx+262},{652} L{cx+262},{640} C{cx+170},{622} {cx+60},{624} {cx},{640} Z" fill="url(#cover)"/>
    <!-- page stacks -->
    <path d="M{cx},{632} C{cx-70},{612} {cx-170},{610} {cx-250},{626} L{cx-250},{640} C{cx-170},{624} {cx-70},{626} {cx},{646} Z" fill="#cfc4ff"/>
    <path d="M{cx},{632} C{cx+70},{612} {cx+170},{610} {cx+250},{626} L{cx+250},{640} C{cx+170},{624} {cx+70},{626} {cx},{646} Z" fill="#cfc4ff"/>
    <!-- left page -->
    <path d="M{cx},{630} C{cx-70},{606} {cx-170},{604} {cx-246},{620} L{cx-246},{420} C{cx-170},{404} {cx-70},{406} {cx},{432} Z" fill="url(#paperL)"/>
    <!-- right page -->
    <path d="M{cx},{630} C{cx+70},{606} {cx+170},{604} {cx+246},{620} L{cx+246},{420} C{cx+170},{404} {cx+70},{406} {cx},{432} Z" fill="url(#paperR)"/>
    <!-- text lines -->
    {''.join(f'<path d="M{cx-210},{460+i*34} C{cx-150},{450+i*34} {cx-80},{452+i*34} {cx-36},{466+i*34}" stroke="#b9acf5" stroke-width="9" stroke-linecap="round" fill="none" opacity="{0.9 if i!=2 else 0.5}"/>' for i in range(4))}
    <!-- page mid-turn (half folded), lifting from the right -->
    <path d="M{cx},{432} C{cx+40},{360} {cx+130},{300} {cx+205},{290} L{cx+218},{486} C{cx+150},{492} {cx+60},{560} {cx},{630} Z" fill="url(#turn)" opacity="0.97"/>
    <path d="M{cx+205},{290} L{cx+218},{486}" stroke="#a593ff" stroke-width="4" stroke-linecap="round"/>
    <!-- spine -->
    <path d="M{cx},{432} L{cx},{632}" stroke="#a89af0" stroke-width="5"/>
    '''
    return tile(ledge_defs, ledge(y=668, depth=40, front=56) + book)

# ---------- B: books on a ledge ----------
def concept_b():
    defs = ledge_defs + '''
    <linearGradient id="b1" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5a46cf"/><stop offset="1" stop-color="#7d69f0"/></linearGradient>
    <linearGradient id="b2" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8e7cff"/><stop offset="1" stop-color="#b3a5ff"/></linearGradient>
    <linearGradient id="b3" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e9e4ff"/><stop offset="1" stop-color="#ffffff"/></linearGradient>
    '''
    def book(x, w, h, fill, band, rot=0, pivot=None):
        y = 660 - h
        g = f'<g transform="rotate({rot} {pivot[0]} {pivot[1]})">' if rot else '<g>'
        return (g + f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="14" fill="url(#{fill})"/>'
                f'<rect x="{x}" y="{y+48}" width="{w}" height="16" fill="{band}" opacity="0.8"/>'
                f'<rect x="{x}" y="{y+h-70}" width="{w}" height="10" fill="{band}" opacity="0.6"/>'
                f'<rect x="{x+6}" y="{y}" width="6" height="{h}" fill="#fff" opacity="0.18"/></g>')
    body = ledge(y=660, depth=34, front=60)
    body += book(260, 96, 330, "b1", "#c9beff")
    body += book(368, 110, 390, "b2", "#ffffff")
    # pulled-out book with ribbon (sticks slightly forward/up)
    body += book(492, 104, 360, "b3", "#8e7cff")
    body += '<path d="M572,300 L572,236 L590,252 L608,236 L608,300" fill="#ff8a7a" transform="translate(-30,0)"/>'
    # leaning book
    body += book(620, 92, 320, "b1", "#c9beff", rot=14, pivot=(620, 660))
    return tile(defs, body)

# ---------- C: a page that folds into a ledge ----------
def concept_c():
    defs = ledge_defs + '''
    <linearGradient id="fold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cbbfff"/><stop offset="1" stop-color="#8a76f5"/></linearGradient>
    <radialGradient id="orb" cx="0.38" cy="0.32" r="0.75"><stop offset="0" stop-color="#ffffff"/><stop offset="0.5" stop-color="#e2d9ff"/><stop offset="1" stop-color="#9884ff"/></radialGradient>
    '''
    body = f'''
    <ellipse cx="512" cy="790" rx="250" ry="26" fill="#0a0716" opacity="0.6" filter="url(#blur)"/>
    <!-- the page -->
    <path d="M330,250 Q330,220 360,220 L664,220 Q694,220 694,250 L694,600 L330,600 Z" fill="url(#paper)"/>
    {''.join(f'<rect x="384" y="{288+i*56}" width="{[256,216,240,170][i]}" height="16" rx="8" fill="#c4b8f6"/>' for i in range(4))}
    <!-- the fold: bottom of the page bends forward into a ledge -->
    <path d="M330,600 L694,600 L790,720 L234,720 Z" fill="url(#fold)"/>
    <path d="M234,720 L790,720 L790,750 Q790,770 770,770 L254,770 Q234,770 234,750 Z" fill="#3f2fa3"/>
    <path d="M330,600 L694,600" stroke="#fff" stroke-opacity="0.85" stroke-width="4"/>
    <!-- a small light resting on the ledge -->
    <circle cx="610" cy="640" r="96" fill="#d9cfff" opacity="0.25" filter="url(#blur)"/>
    <circle cx="610" cy="640" r="40" fill="url(#orb)"/>
    '''
    return tile(defs, body)

# ---------- D: a book opening, light spilling out ----------
def concept_d():
    defs = ledge_defs + '''
    <linearGradient id="light" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#e4dcff" stop-opacity="0.85"/><stop offset="1" stop-color="#e4dcff" stop-opacity="0"/></linearGradient>
    '''
    body = f'''
    <ellipse cx="512" cy="700" rx="230" ry="24" fill="#0a0716" opacity="0.6" filter="url(#blur)"/>
    <!-- light rising from the pages -->
    <path d="M330,560 L694,560 L800,190 L224,190 Z" fill="url(#light)" opacity="0.55"/>
    <!-- back cover lying flat -->
    <path d="M300,600 L724,600 L700,690 L276,690 Z" fill="url(#cover)"/>
    <!-- page block -->
    <path d="M318,575 L706,575 L690,668 L294,668 Z" fill="#efeaff"/>
    {''.join(f'<path d="M{300+i*0},{596+i*14} L{700},{596+i*14}" stroke="#cbbfff" stroke-width="3"/>' for i in range(5))}
    <!-- front cover swinging open (hinged at the left edge) -->
    <path d="M300,600 L276,690 L180,520 L236,420 Z" fill="url(#cover)"/>
    <path d="M236,420 L300,600" stroke="#c9beff" stroke-width="4" opacity="0.7"/>
    <!-- a page lifting with the cover -->
    <path d="M318,578 C300,520 280,470 262,440 L250,470 C272,510 292,548 300,600 Z" fill="#ffffff" opacity="0.9"/>
    '''
    return tile(defs, body)

concepts = {
    "a-open-book-on-ledge": ("Open book on a ledge", "A book lying open on a shelf edge; one page mid-turn, half-folded.", concept_a()),
    "b-books-on-ledge": ("Books on a ledge", "Spines on a bracket shelf: one leaning, one pulled out with a ribbon.", concept_b()),
    "c-page-ledge": ("Page that folds into a ledge", "A single page whose bottom folds forward into a little shelf, holding a light.", concept_c()),
    "d-book-opening": ("Book opening", "A book with its cover swinging open and light spilling from the pages.", concept_d()),
}
cards = []
for key, (title, desc, svg) in concepts.items():
    open(os.path.join(OUT, f"{key}.svg"), "w").write(svg)
    sizes = "".join(f'<img src="{key}.svg" width="{s}" height="{s}">' for s in (128, 64, 32))
    cards.append(f'<section><img class="big" src="{key}.svg"><div class="sizes">{sizes}</div><h2>{title}</h2><p>{desc}</p></section>')
html = f'''<!doctype html><html><head><meta charset="utf-8"><title>Ledge icon concepts</title>
<style>
body{{margin:0;padding:32px;background:#1b1b1f;color:#eee;font:15px -apple-system,system-ui,sans-serif}}
h1{{font-weight:600;margin:0 0 20px}} main{{display:grid;grid-template-columns:repeat(4,1fr);gap:24px}}
section{{background:#26262b;border-radius:16px;padding:18px}} .big{{width:100%;height:auto;display:block}}
.sizes{{display:flex;align-items:flex-end;gap:14px;margin:10px 0;padding:12px;border-radius:10px;background:#ececf1}}
h2{{font-size:16px;margin:8px 0 4px}} p{{margin:0;color:#aaa;line-height:1.45}}
</style></head><body><h1>Ledge icon concepts</h1><main>{"".join(cards)}</main></body></html>'''
open(os.path.join(OUT, "index.html"), "w").write(html)
print("ok")
