"""Ledge app icon: an open book resting on a ledge, one page mid-turn.

Run:  python3 assets/make_icon.py   -> writes assets/icon.svg
Then render to assets/icon.png (1024x1024, see CLAUDE.md) and run `pnpm tauri icon assets/icon.png`.
"""
import os

CX = 512          # spine x
TOP = 418         # page top at the spine
BASE = 640        # page bottom at the spine
HALF = 286        # half width of the open book
DIP = 26          # how much the page edges sag toward the spine

def page(side):
    """One page of the open book. side = -1 (left) or 1 (right)."""
    x = CX + side * HALF
    return (f"M{CX},{BASE} C{CX + side * 80},{BASE - DIP} {CX + side * 190},{BASE - DIP - 6} {x},{BASE - 14} "
            f"L{x},{TOP - 12} C{CX + side * 190},{TOP - DIP - 4} {CX + side * 80},{TOP - DIP + 6} {CX},{TOP} Z")

def stack(side, dy):
    x = CX + side * (HALF + 6)
    return (f"M{CX},{BASE + dy} C{CX + side * 80},{BASE - DIP + dy} {CX + side * 190},{BASE - DIP - 6 + dy} {x},{BASE - 14 + dy}")

def lines(side):
    out = []
    for i in range(5):
        y = TOP + 44 + i * 34
        x0, x1 = CX + side * 40, CX + side * (HALF - 44)
        width = [1, 0.9, 1, 0.75, 0.55][i]
        x1 = CX + side * (40 + (HALF - 84) * width)
        out.append(f'<path d="M{x0},{y + 4} C{CX + side * 120},{y - 10} {CX + side * 190},{y - 12} {x1},{y - 6}" '
                   f'stroke="#b6a8f4" stroke-width="10" stroke-linecap="round" fill="none"/>')
    return "".join(out)

def svg():
    turn_tip = (CX + 214, 268)
    turn = (f"M{CX},{TOP} C{CX + 26},{350} {CX + 120},{292} {turn_tip[0]},{turn_tip[1]} "
            f"L{CX + 236},{474} C{CX + 150},{486} {CX + 54},{548} {CX},{BASE} Z")
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f2856"/><stop offset="1" stop-color="#110e1d"/></linearGradient>
  <radialGradient id="glow" cx="0.5" cy="0.36" r="0.5"><stop offset="0" stop-color="#9a88ff" stop-opacity="0.45"/><stop offset="1" stop-color="#9a88ff" stop-opacity="0"/></radialGradient>
  <radialGradient id="pageLight" cx="0.5" cy="0.6" r="0.5"><stop offset="0" stop-color="#efe9ff" stop-opacity="0.55"/><stop offset="1" stop-color="#efe9ff" stop-opacity="0"/></radialGradient>
  <linearGradient id="pageL" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#cfc4ff"/><stop offset="0.18" stop-color="#f3efff"/><stop offset="1" stop-color="#ffffff"/></linearGradient>
  <linearGradient id="pageR" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#c3b6ff"/><stop offset="0.22" stop-color="#ece6ff"/><stop offset="1" stop-color="#fbfaff"/></linearGradient>
  <linearGradient id="turn" x1="0" y1="0.2" x2="1" y2="0.8"><stop offset="0" stop-color="#ffffff"/><stop offset="0.6" stop-color="#f1ecff"/><stop offset="1" stop-color="#c9bcff"/></linearGradient>
  <linearGradient id="turnShade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3a2a9c" stop-opacity="0.32"/><stop offset="1" stop-color="#3a2a9c" stop-opacity="0"/></linearGradient>
  <linearGradient id="cover" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8f7cff"/><stop offset="1" stop-color="#4a37bd"/></linearGradient>
  <linearGradient id="ledgeTop" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfb0ff"/><stop offset="1" stop-color="#9483f7"/></linearGradient>
  <linearGradient id="ledgeFront" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6450df"/><stop offset="1" stop-color="#36268f"/></linearGradient>
  <filter id="tileShadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="12" stdDeviation="14" flood-color="#000" flood-opacity="0.35"/></filter>
  <filter id="blur18"><feGaussianBlur stdDeviation="18"/></filter>
  <filter id="blur8"><feGaussianBlur stdDeviation="8"/></filter>
  <clipPath id="tile"><rect x="100" y="100" width="824" height="824" rx="186"/></clipPath>
</defs>
<g filter="url(#tileShadow)"><rect x="100" y="100" width="824" height="824" rx="186" fill="url(#bg)"/></g>
<g clip-path="url(#tile)">
  <rect x="100" y="100" width="824" height="824" fill="url(#glow)"/>
  <!-- light rising from the open pages -->
  <ellipse cx="{CX}" cy="470" rx="330" ry="190" fill="url(#pageLight)" filter="url(#blur18)"/>

  <!-- the ledge -->
  <ellipse cx="{CX}" cy="760" rx="330" ry="26" fill="#05030b" opacity="0.55" filter="url(#blur18)"/>
  <path d="M190,682 L834,682 L806,650 L218,650 Z" fill="url(#ledgeTop)"/>
  <rect x="190" y="682" width="644" height="52" rx="6" fill="url(#ledgeFront)"/>
  <path d="M190,682 L834,682" stroke="#ffffff" stroke-opacity="0.65" stroke-width="3"/>

  <!-- shadow of the book on the ledge -->
  <ellipse cx="{CX}" cy="664" rx="290" ry="14" fill="#2a1d7a" opacity="0.55" filter="url(#blur8)"/>

  <!-- cover, then the page stacks (thickness) -->
  <path d="M{CX},{BASE + 22} C{CX - 80},{BASE - DIP + 22} {CX - 190},{BASE - DIP + 16} {CX - HALF - 14},{BASE + 6} L{CX - HALF - 14},{BASE - 6}
           C{CX - 190},{BASE - DIP + 2} {CX - 80},{BASE - DIP + 8} {CX},{BASE + 8}
           C{CX + 80},{BASE - DIP + 8} {CX + 190},{BASE - DIP + 2} {CX + HALF + 14},{BASE - 6} L{CX + HALF + 14},{BASE + 6}
           C{CX + 190},{BASE - DIP + 16} {CX + 80},{BASE - DIP + 22} {CX},{BASE + 22} Z" fill="url(#cover)"/>
  {''.join(f'<path d="{stack(s, dy)}" stroke="#d8cfff" stroke-width="4" fill="none" opacity="{0.9 - dy * 0.05}"/>' for s in (-1, 1) for dy in (4, 9, 14))}

  <!-- pages -->
  <path d="{page(-1)}" fill="url(#pageL)"/>
  <path d="{page(1)}" fill="url(#pageR)"/>
  {lines(-1)}
  {lines(1)}

  <!-- the page being turned: its shadow on the right page, then the page itself -->
  <path d="M{CX},{TOP} C{CX + 60},{420} {CX + 170},{430} {CX + 262},{470} L{CX + 266},{606} C{CX + 170},{596} {CX + 60},{600} {CX},{BASE} Z" fill="url(#turnShade)"/>
  <path d="{turn}" fill="url(#turn)"/>
  <path d="M{turn_tip[0]},{turn_tip[1]} L{CX + 236},474" stroke="#a796ff" stroke-width="4" stroke-linecap="round"/>
  <path d="M{CX},{TOP} C{CX + 26},350 {CX + 120},292 {turn_tip[0]},{turn_tip[1]}" stroke="#ffffff" stroke-width="3" fill="none" opacity="0.9"/>

  <!-- spine -->
  <path d="M{CX},{TOP + 2} L{CX},{BASE}" stroke="#9e8ef2" stroke-width="5" stroke-linecap="round"/>
</g>
<rect x="101.5" y="101.5" width="821" height="821" rx="184.5" fill="none" stroke="#ffffff" stroke-opacity="0.09" stroke-width="3"/>
</svg>'''

if __name__ == "__main__":
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "icon.svg")
    open(out, "w").write(svg())
    print(out)
