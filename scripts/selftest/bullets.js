// List markers turn into bullets/checkboxes as soon as the space is typed (like Obsidian),
// and the raw marker shows only while the cursor is inside it.
const path = await tempNote("Selftest Bullets", "");
s().openNote(path); await wait(1000);
const pane = [...document.querySelectorAll(".pane")].find((p) => p.querySelector(".tab.on")?.textContent.includes("Selftest Bullets"));
const content = pane.querySelector(".cm-content");
const view = [...window.__ledgeViews.values()].map((x) => x.view).find((v) => v.contentDOM === content);
const type = async (t) => { content.focus(); document.execCommand("insertText", false, t); await wait(150); };
const last = () => [...content.querySelectorAll(".cm-line")].pop();
const bullet = () => !!last().querySelector(".cm-bullet");
content.focus(); view.dispatch({ selection: { anchor: 0 } });
await type("-"); check("'-' alone stays a dash", !bullet());
await type(" "); check("'- ' becomes a bullet as soon as the space is typed", bullet());
await type("a"); check("the bullet stays while typing on that line", bullet());
view.dispatch({ selection: { anchor: 1 } });
check("cursor inside the marker shows the raw '- '", await until(() => !bullet(), 1500));
view.dispatch({ selection: { anchor: view.state.doc.length } }); await wait(100);
content.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })); await wait(150);
check("Enter continues the list with a bullet", view.state.doc.toString() === "- a\n- " && bullet());
await type("[ ] "); check("'- [ ] ' becomes a checkbox right away", !!last().querySelector(".cm-task-checkbox"));
view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: "" } }); await wait(100);
await type("---"); check("'---' is not a bullet", !bullet());
await purge(path);
return report();
