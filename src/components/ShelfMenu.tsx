import { open } from "@tauri-apps/plugin-dialog";
import { useState } from "react";
import { api } from "../api";
import { useStore } from "../store";
import { ContextMenu, MenuItem } from "./ContextMenu";
import { Icon } from "./Icons";

export async function pickAndOpenShelf() {
  const dir = await open({ directory: true, multiple: false, title: "Open a folder as a shelf" });
  if (typeof dir !== "string") return;
  try {
    await useStore.getState().openVault(dir);
  } catch (e) {
    useStore.getState().toast(String(e));
  }
}

const shortPath = (p: string) => p.replace(/^\/Users\/[^/]+/, "~");

/** Bottom-left of the sidebar: current shelf (click to switch) and the settings button. */
export function ShelfBar() {
  const vault = useStore((s) => s.vault)!;
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null);

  const openMenu = async (e: React.MouseEvent) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const recent = (await api.recentVaults().catch(() => [] as string[])).filter((p) => p !== vault.root);
    const s = useStore.getState();
    const items: MenuItem[] = [{ heading: true, label: "Shelves" }];
    items.push({ label: vault.name, checked: true, hint: shortPath(vault.root), action: () => {} });
    for (const p of recent.slice(0, 6)) {
      items.push({
        label: p.split(/[\\/]/).pop()!,
        hint: shortPath(p),
        action: () => s.openVault(p).catch((err) => s.toast(String(err))),
      });
    }
    items.push(
      "separator",
      { label: "Open folder as shelf…", hint: "⌘⇧O", action: pickAndOpenShelf },
      { label: "Create new shelf…", action: () => s.set({ newShelfRequest: s.newShelfRequest + 1 }) },
      "separator",
      { label: "Close shelf", action: () => s.closeVault() },
    );
    setMenu({ x: rect.left, y: rect.top - 6, items });
  };

  return (
    <div className="shelf-bar">
      <button className="shelf-button" onClick={openMenu} title={vault.root}>
        <Icon.Shelf />
        <span>{vault.name}</span>
        <Icon.ChevronUpDown className="updown" />
      </button>
      <button className="icon-btn" title="Trash" onClick={() => useStore.getState().openTrash()}>
        <Icon.Trash />
      </button>
      <button
        className="icon-btn"
        title="Settings (⌘,)"
        onClick={() => useStore.getState().set({ settingsOpen: true })}
      >
        <Icon.Settings />
      </button>
      {menu && <ContextMenu {...menu} above minWidth={260} onClose={() => setMenu(null)} />}
    </div>
  );
}
