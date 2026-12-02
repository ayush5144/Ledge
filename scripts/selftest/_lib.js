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
  if (!s().notes.some((n) => n.path === path)) return;
  const it = await I("delete_path", { path });
  if (it) await I("purge_trash", { id: it.id });
  await s().refresh();
};
// Animation (graphs, transitions) only runs while the window is visible.
await I("dev_focus"); await wait(300);
