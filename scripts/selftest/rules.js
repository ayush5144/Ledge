// What `---` turns into, by position (CommonMark, as in Obsidian): a rule, a heading underline,
// or (only when closed) a properties block. An unclosed `---` on line 1 must not swallow the note.
const cases = [
  ["after a blank line → rule", "Some text\n\n---\n\nMore text\n", (c) => !!c.querySelector(".cm-hr-widget")],
  ["under a text line → that text is a heading", "Some text\n---\nMore text\n", (c) => !!c.querySelector(".cm-h2") && !c.querySelector(".cm-hr-widget")],
  ["unclosed on line 1 → rule, not properties", "---\nSome text\nMore text\n", (c) => !!c.querySelector(".cm-hr-widget") && !c.querySelector(".cm-frontmatter, .cm-properties")],
  ["closed on line 1 → Properties", "---\ntags: [a]\n---\nBody text\n", (c) => !!c.querySelector(".cm-properties")],
];
for (const [name, md, ok] of cases) {
  const path = await tempNote("Selftest Rules", md);
  s().openNote(path); await wait(900);
  const pane = [...document.querySelectorAll(".pane")].find((p) => p.querySelector(".tab.on")?.textContent.includes("Selftest Rules"));
  document.activeElement?.blur(); await wait(300);
  check(name, ok(pane.querySelector(".cm-content")));
  await purge(path);
}
return report();
