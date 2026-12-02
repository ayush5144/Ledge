// Wrapped list text lines up under the item's first word (hanging indent), like Obsidian.
const long = "The brain is the physical source of our mental life, and physical changes to it affect our thoughts, feelings, memories and identity in parallel, again and again.";
const md = `# Lists\n\n- ${long}\n  ${long}\n  - nested: ${long}\n- [ ] task: ${long}\n1. numbered: ${long}\n`;
const path = await tempNote("Selftest Lists", md);
s().openNote(path); await wait(1200);
document.activeElement?.blur(); await wait(400);
const lines = [...document.querySelectorAll(".pane .cm-content .cm-line")].filter((l) => l.textContent.length > 100);
/** Left edge of each visual row of the line's text, and of the item's first word. */
const measure = (line, needle) => {
  const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
  let node = null, at = -1;
  const lastNodes = [];
  while (walker.nextNode()) {
    const n = walker.currentNode;
    if (n.parentElement.closest(".cm-bullet")) continue; // the bullet glyph is not text
    if (at < 0 && n.textContent.includes(needle)) { node = n; at = n.textContent.indexOf(needle); }
    if (node) lastNodes.push(n);
  }
  const first = document.createRange();
  first.setStart(node, at); first.setEnd(node, at + 1);
  const textStart = first.getBoundingClientRect().left;
  const all = document.createRange();
  const last = lastNodes[lastNodes.length - 1];
  all.setStart(node, at); all.setEnd(last, last.textContent.length);
  const byRow = new Map();
  for (const r of all.getClientRects()) if (r.width > 2) { const k = Math.round(r.top); byRow.set(k, Math.min(byRow.get(k) ?? 1e9, r.left)); }
  return { textStart, rows: [...byRow.values()] };
};
const cases = [["bullet", "The brain"], ["continuation", "The brain"], ["nested bullet", "nested:"], ["task", "task:"], ["numbered", "numbered:"]];
lines.forEach((line, i) => {
  const [name, needle] = cases[i];
  const { textStart, rows } = measure(line, needle);
  const off = rows.slice(1).map((x) => Math.round(x - textStart));
  check(`${name}: ${rows.length} rows, wrapped rows line up with its first word`, rows.length > 1 && off.every((d) => Math.abs(d) <= 2), off);
});
// The bullet dot itself (not just its box) sits where its level starts: 0, 2.25em, 4.5em...
const dot = (line) => {
  const b = line.querySelector(".cm-bullet");
  if (!b) return null;
  const r = document.createRange(); r.selectNodeContents(b);
  return Math.round(r.getBoundingClientRect().left - line.getBoundingClientRect().left);
};
const em = parseFloat(getComputedStyle(document.querySelector(".pane .cm-content")).fontSize);
const top = lines[0], nested = lines[2];
check("top-level bullet dot at the left edge", Math.abs(dot(top)) <= 2, dot(top));
check("nested bullet dot one level (2.25em) in", Math.abs(dot(nested) - 2.25 * em) <= 3, { dot: dot(nested), expected: Math.round(2.25 * em) });
await I("dev_snapshot", { name: "lists" });
await purge(path);
return report();
