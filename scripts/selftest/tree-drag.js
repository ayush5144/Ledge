// Dragging a note onto a folder highlights the whole folder and moves the note.
const row = (p) => document.querySelector(`[data-path="${CSS.escape(p)}"]`);
s().set({ sidebarTab: "files", leftOpen: true }); await wait(200);
const path = await tempNote("Selftest Drag", "drag me");
await wait(300);
const dt = new DataTransfer();
row(path).dispatchEvent(new DragEvent("dragstart", { bubbles: true, cancelable: true, dataTransfer: dt }));
const folder = row("Ideas"); const r = folder.getBoundingClientRect();
const ev = (type) => new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.x + 20, clientY: r.y + 8 });
folder.dispatchEvent(ev("dragover")); await wait(120);
check("whole folder highlighted", folder.parentElement.classList.contains("drop-target"));
// The row under the pointer is a solid bar with readable white text (it once rendered as an empty bar).
check("hovered row's name is white on the bar", getComputedStyle(folder.querySelector(".label")).color === "rgb(255, 255, 255)" && folder.classList.contains("drop-hover"), getComputedStyle(folder.querySelector(".label")).color);
folder.dispatchEvent(ev("drop")); folder.dispatchEvent(new DragEvent("dragend", { bubbles: true })); await wait(600);
check("note moved into the folder", s().notes.some((n) => n.path === "Ideas/" + path));
check("highlight cleared", !document.querySelector(".drop-target"));
await purge("Ideas/" + path);
return report();
