// Shared helpers, prepended by scripts/selftest/run.sh.
const I = window.__TAURI_INTERNALS__.invoke;
const s = () => window.__ledge.getState();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: !!ok, detail });
const report = () => {
  const failed = checks.filter((c) => !c.ok);
  return (failed.length ? "FAIL" : "PASS") + "\n" + checks.map((c) => `${c.ok ? "ok  " : "FAIL"} ${c.name}${c.detail !== undefined ? "  (" + JSON.stringify(c.detail) + ")" : ""}`).join("\n");
};
/** Wait until `fn()` is truthy (or the time runs out), keeping the window in front so it can paint. */
const until = async (fn, ms = 4000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (fn()) return true;
    await I("dev_focus");
    await wait(120);
  }
  return !!fn();
};
const painted = (sel) => {
  const c = document.querySelector(sel); if (!c) return -1;
  const px = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0;
  for (let i = 3; i < px.length; i += 4) if (px[i] > 0) n++; return n;
};
const tempNote = async (name, content) => {
  const path = await I("create_note", { dir: "", name, content });
  await s().refresh();
  return path;
};
const purge = async (path) => {
  // Save pending edits first (as the app's own delete does), or an autosave right after the
  // delete writes the note back to disk.
  await window.__ledgeFlush?.();
  await wait(100);
  await s().refresh();
  if (!s().notes.some((n) => n.path === path)) return;
  const it = await I("delete_path", { path });
  if (it) await I("purge_trash", { id: it.id });
  await s().refresh();
};
// Safety: self-tests create and delete notes, so they only ever run in the sample shelf.
if (!s().vault || !s().vault.root.endsWith("/sample-vault")) {
  await s().openVault(window.__ledgeSampleVault);
  await wait(800);
}
if (!s().vault?.root.endsWith("/sample-vault")) return "FAIL\nnot running: the sample shelf is not open (self-tests never touch other shelves)";
// Start every test from a single pane (tests run one after another in the same window).
for (let i = 0; i < 20 && document.querySelectorAll(".pane").length > 1; i++) {
  const extra = [...document.querySelectorAll(".pane")].slice(1);
  for (const p of extra) for (const t of p.querySelectorAll(".tab")) t.querySelector(".tab-close")?.click();
  await wait(100);
}
// No leftover toasts (an earlier run's "Undo" must never be clicked by this one).
s().set({ toasts: [] });
// Animation (graphs, transitions) only runs while the window is visible.
await I("dev_focus"); await wait(300);
