import { open } from "@tauri-apps/plugin-dialog";
import { useEffect, useState } from "react";
import { api } from "../api";
import { useStore } from "../store";
import { Icon } from "./Icons";

export function Welcome() {
  const openVault = useStore((s) => s.openVault);
  const [recent, setRecent] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.recentVaults().then(setRecent).catch(() => {});
  }, []);

  const tryOpen = async (path: string) => {
    setError(null);
    try {
      await openVault(path);
    } catch (e) {
      setError(String(e));
    }
  };

  const pick = async () => {
    const dir = await open({ directory: true, multiple: false, title: "Open a folder as a vault" });
    if (typeof dir === "string") await tryOpen(dir);
  };

  return (
    <div className="welcome" data-tauri-drag-region>
      <div className="welcome-card">
        <Icon.Logo className="welcome-logo" />
        <h1>Ledge</h1>
        <p>Your notes, as plain Markdown files, in a folder you own.</p>
        <div className="welcome-actions">
          <button className="btn btn-primary" onClick={pick}>
            Open folder as vault
          </button>
        </div>
        {error && <div className="welcome-error">{error}</div>}
        {recent.length > 0 && (
          <div className="recent">
            <h2>Recent</h2>
            {recent.map((p) => (
              <button key={p} className="recent-item" onClick={() => tryOpen(p)}>
                <div className="name">{p.split(/[\\/]/).pop()}</div>
                <div className="path">{p}</div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
