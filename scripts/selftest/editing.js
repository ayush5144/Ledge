// Auto-pairs, [[ ]], wrap selection, formatting keys, task toggle; callouts render; unlinked mentions + Link.
const path = await tempNote("Selftest Editing", "");
s().openNote(path); await wait(900);
const content = () => document.querySelector(".pane .cm-content");
const docText = () => content().cmView?.view?.state?.doc?.toString?.() ?? null;
const view = () => window.__ledgeEditorView?.();
const type = (t) => { content().focus(); document.execCommand("insertText", false, t); };
const key = (k, opts = {}) => content().dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...opts }));
const text = () => content().innerText.replace(/​/g, "");
const setDoc = async (t) => { content().focus(); document.execCommand("selectAll"); document.execCommand("insertText", false, t); await wait(80); };
// The real document text (the screen hides Markdown syntax in live preview).
const lastLineText = () => {
  const v = [...window.__ledgeViews.values()].map((x) => x.view).find((v) => v.contentDOM === content());
  return v.state.doc.line(v.state.doc.lines).text;
};

await setDoc(""); type("("); await wait(50);
check("( auto-pairs to ()", lastLineText() === "()", lastLineText());
await setDoc(""); type("["); await wait(60); type("["); await wait(80);
check("[[ gives [[]]", lastLineText().startsWith("[[]]"), lastLineText());
document.querySelector(".cm-tooltip-autocomplete") && key("Escape");
await setDoc(""); type("don't"); await wait(50);
check("apostrophes don't pair", lastLineText() === "don't", lastLineText());

await setDoc("hello");
document.execCommand("selectAll"); await wait(60); type("*"); await wait(60); type("*"); await wait(60);
check("typing * twice on a selection makes it bold", lastLineText() === "**hello**", lastLineText());

await setDoc("word"); document.execCommand("selectAll"); await wait(60);
key("b", { metaKey: true }); await wait(60);
check("⌘B wraps in **", lastLineText() === "**word**", lastLineText());

await setDoc("- buy milk");
key("Enter", { metaKey: true }); await wait(60);
check("⌘Enter makes a task", lastLineText() === "- [ ] buy milk", lastLineText());
key("Enter", { metaKey: true }); await wait(60);
check("⌘Enter ticks it", lastLineText() === "- [x] buy milk", lastLineText());

// callout renders as a box with an icon once the cursor leaves it
await setDoc("> [!tip] A tip\n> Body text\n\nafter");
await wait(150);
check("callout box", document.querySelectorAll(".cm-callout").length === 2);
check("callout icon", !!document.querySelector(".cm-callout-head svg"));

// unlinked mentions: a note that mentions "Deep Work" in plain text, then Link it
await setDoc("Reading deep work today.");
await wait(900);
s().openNote("Books/Deep Work.md"); await wait(1200);
const head = [...document.querySelectorAll(".bl-section-head.clickable")][0];
head?.click(); await wait(900);
const btn = [...document.querySelectorAll(".bl-link")].find((b) => b.closest(".bl-group")?.textContent.includes("Selftest Editing"));
check("unlinked mention listed with a Link button", !!btn);
btn?.click(); await wait(900);
const saved = await I("read_note", { path });
check("Link button turns it into a link", saved.includes("[[Deep Work|deep work]]"), saved);
const filter = document.querySelector(".bl-search input");
const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
setter.call(filter, "zzzz-no-match"); filter.dispatchEvent(new Event("input", { bubbles: true })); await wait(200);
check("filter hides non-matching backlinks", !document.querySelector(".bl-group"));
setter.call(filter, ""); filter.dispatchEvent(new Event("input", { bubbles: true }));
document.querySelector(".bl-section-head.clickable")?.click();
await purge(path);
return report();
