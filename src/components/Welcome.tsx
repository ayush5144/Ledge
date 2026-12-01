import { useEffect, useState } from "react";
import { api } from "../api";
import { useStore } from "../store";
import { ContextMenu } from "./ContextMenu";
import { Icon } from "./Icons";
import { pickAndOpenShelf } from "./ShelfMenu";

const shortPath = (p: string) => p.replace(/^\/Users\/[^/]+/, "~");

export function Welcome() {
  const [recent, setRecent] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; path: string } | null>(null);

  const load = () => api.recentVaults().then(setRecent).catch(() => {});
  useEffect(() => {
    load();
  }, []);

  const tryOpen = async (path: string) => {
    setError(null);
    try {
      await useStore.getState().openVault(path);
    } catch (e) {
      setError(String(e));
    }
  };

  const newShelf = () => {
    const s = useStore.getState();
    s.set({ newShelfRequest: s.newShelfRequest + 1 });
  };

  return (
    <div className="welcome" data-tauri-drag-region>
      <div className="welcome-card">
        <img src="/icon.png" alt="" className="welcome-logo" />
        <h1>Ledge</h1>
        <p>Your notes as plain Markdown files, in a folder you own.</p>
        <div className="welcome-actions">
          <button className="welcome-action" onClick={newShelf}>
            <Icon.NewFolder />
            <div>
              <b>Create a new shelf</b>
              <span>Start fresh in a new folder</span>
            </div>
          </button>
          <button className="welcome-action" onClick={pickAndOpenShelf}>
            <Icon.Files />
            <div>
              <b>Open a folder as a shelf</b>
              <span>Use notes you already have, including an Obsidian vault</span>
            </div>
          </button>
        </div>
        {error && <div className="welcome-error">{error}</div>}
        {recent.length > 0 && (
          <div className="recent">
            <h2>Recent shelves</h2>
            {recent.map((p) => (
              <button
                key={p}
                className="recent-item"
                onClick={() => tryOpen(p)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setMenu({ x: e.clientX, y: e.clientY, path: p });
                }}
              >
                <div className="name">{p.split(/[\\/]/).pop()}</div>
                <div className="path">{shortPath(p)}</div>
              </button>
            ))}
          </div>
        )}
      </div>
      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          onClose={() => setMenu(null)}
          items={[
            { label: "Open", action: () => tryOpen(menu.path) },
            { label: "Remove from list", action: () => api.forgetRecent(menu.path).then(load) },
          ]}
        />
      )}
    </div>
  );
}
