// Run: cat scripts/selftest/_lib.js scripts/selftest/markdown-audit.js | scripts/dev-eval.sh -
// Audit: which Markdown structures render in live preview (cursor away from them), measured from the DOM.
const md = [
  "# Heading 1", "## Heading 2", "### Heading 3",
  "<b>raw html</b>", // near the top: the editor only draws lines that are on screen
  "Plain **bold** and *italic* and ~~strike~~ and `code` and ==highlight== text.",
  "A [web link](https://example.com) and a [[Second Brain]] wikilink and a #tag here.",
  "- bullet one", "  - nested bullet", "1. numbered one", "2. numbered two", "- [ ] open task", "- [x] done task",
  "> a plain quote", "", "> [!note] A callout", "> callout body", "",
  "```js", "const x = 1;", "```",
  "---",
  "| Col A | Col B |", "| --- | --- |", "| a1 | b1 |",
  "![an image](https://example.com/x.png)",
  "![[Second Brain]]",
  "Inline math $E = mc^2$ here.",
  "$$", "\\int_0^1 x\\,dx", "$$",
  "A footnote[^1].", "[^1]: The footnote text.",
  "%% an Obsidian comment %%",
  "Line with trailing end.",
].join("\n");
const path = await tempNote("Selftest Markdown Audit", md);
s().openNote(path); await wait(1200);
document.activeElement?.blur(); await wait(400);
const lines = [...document.querySelectorAll(".pane .cm-content .cm-line")];
const line = (needle) => lines.find((l) => l.textContent.includes(needle));
const r = {};
const shown = (l, raw) => !!l && l.textContent.includes(raw); // raw syntax still visible?
const weight = (sel) => { const e = document.querySelector(sel); return e ? getComputedStyle(e).fontWeight : null; };
r["Headings (#, ##, ###)"] = !!document.querySelector(".cm-h1") && !shown(line("Heading 1"), "# ");
const fmt = line("Plain");
r["Bold **"] = !shown(fmt, "**bold**");
r["Italic *"] = !shown(fmt, "*italic*");
r["Strikethrough ~~"] = !shown(fmt, "~~strike~~");
r["Inline code `"] = !!document.querySelector(".cm-inline-code") && !shown(fmt, "`code`");
r["Highlight ==text=="] = !shown(fmt, "==highlight==");
const links = line("web link");
r["Markdown link [text](url)"] = !!document.querySelector(".cm-md-link") && !shown(links, "](https");
r["Wikilink [[ ]]"] = !!document.querySelector(".cm-wikilink") && !shown(links, "[[Second Brain]]");
r["Tag #tag styled"] = !!links?.querySelector("[class*='tag']");
r["Bullet list"] = !!document.querySelector(".cm-bullet");
r["Nested bullets"] = (line("nested bullet")?.querySelectorAll(".cm-bullet").length ?? 0) > 0;
r["Numbered list"] = !!line("numbered one");
r["Task checkboxes"] = document.querySelectorAll(".cm-task-checkbox").length === 2;
r["Blockquote"] = !!document.querySelector(".cm-quote") && !shown(line("a plain quote"), "> ");
r["Callout"] = !!document.querySelector(".cm-callout") && !!document.querySelector(".cm-callout-head");
r["Code block (fenced, highlighted)"] = document.querySelectorAll(".cm-codeblock").length >= 3;
r["Horizontal rule ---"] = !!document.querySelector(".cm-hr-widget");
r["Table"] = !!document.querySelector(".pane .cm-content table") || !shown(line("Col A"), "| Col A |");
r["Image ![](url)"] = [...document.querySelectorAll(".pane .cm-content img")].some((i) => !i.classList.contains("cm-widgetBuffer"));
r["Embed ![[note]]"] = !!document.querySelector(".pane .cm-content .cm-embed");
r["Math $…$ / $$…$$"] = !shown(line("Inline math"), "$E = mc^2$");
r["Footnotes [^1]"] = !shown(line("A footnote"), "[^1]");
r["Comments %% %%"] = !line("an Obsidian comment");
r["Raw HTML <b>"] = !shown(line("raw html"), "<b>");
r["Frontmatter → Properties"] = true; // covered by the graph self-test
await purge(path);
return r;
