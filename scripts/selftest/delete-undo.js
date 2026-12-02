// Deleting the open note and undoing never shows one note's title over another's text.
const path = await tempNote("Selftest Delete", "Body of the selftest note.\n");
s().openNote("Second Brain.md"); await wait(600);
s().openNote(path); await wait(900);
const frames = [];
let run = true;
const sample = () => {
  if (!run) return;
  const title = document.querySelector(".inline-title")?.value ?? document.querySelector(".cm-h1")?.textContent?.replace(/^#\s*/, "");
  const body = document.querySelector(".cm-content")?.textContent ?? "";
  frames.push({ title, selftestBody: body.includes("selftest note") });
  requestAnimationFrame(sample);
};
requestAnimationFrame(sample);
const del = s().remove(path);
for (let i = 0; i < 50 && !s().confirm; i++) await wait(20);
s().confirm?.resolve(true);
await del; await wait(700);
check("note moved to the Ledge Trash", !s().notes.some((n) => n.path === path));
const toast = [...s().toasts].reverse().find((t) => t.action && t.message.includes("Selftest Delete"));
check("toast offers Undo", !!toast);
toast?.action.run(); await wait(900);
run = false;
check("Undo restores the note", s().notes.some((n) => n.path === path));
const mismatched = frames.filter((f) => f.title && ((f.title === "Selftest Delete") !== f.selftestBody));
check("title and body always belong to the same note", mismatched.length === 0, mismatched.slice(0, 3));
await purge(path);
return report();
