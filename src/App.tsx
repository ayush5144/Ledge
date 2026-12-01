import { listen } from "@tauri-apps/api/event";
import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import { EditorPane } from "./components/EditorPane";
import { FileTree } from "./components/FileTree";
import { GraphView } from "./components/GraphView";
import { Icon } from "./components/Icons";
import { QuickSwitcher } from "./components/QuickSwitcher";
import { RightPanel } from "./components/RightPanel";
import { SearchPanel } from "./components/SearchPanel";
import { Welcome } from "./components/Welcome";
import { useStore } from "./store";

export default function App() {
  const vault = useStore((s) => s.vault);
  const [booting, setBooting] = useState(true);

  // Reopen the last vault on launch.
  useEffect(() => {
    api
      .recentVaults()
      .then(async (recent) => {
        if (recent[0]) await useStore.getState().openVault(recent[0]).catch(() => {});
      })
      .finally(() => setBooting(false));
  }, []);

  if (booting) return null;
  return (
    <>
      {vault ? <Workspace /> : <Welcome />}
      <Toasts />
    </>
  );
}

function Toasts() {
  const toasts = useStore((s) => s.toasts);
  return (
    <div className="toasts">
      {toasts.map((t) => (
        <div key={t.id} className="toast">
          {t.message}
        </div>
      ))}
    </div>
  );
}

function useResizable(key: string, initial: number, min: number, max: number, side: "left" | "right") {
  const [width, setWidth] = useState(() => Number(localStorage.getItem(key)) || initial);
  const [dragging, setDragging] = useState(false);
  useEffect(() => localStorage.setItem(key, String(width)), [key, width]);
  const onMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = width;
    setDragging(true);
    const move = (ev: MouseEvent) => {
      const dx = side === "left" ? ev.clientX - startX : startX - ev.clientX;
      setWidth(Math.min(max, Math.max(min, startW + dx)));
    };
    const up = () => {
      setDragging(false);
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  };
  return { width, dragging, onMouseDown };
}

function Workspace() {
  const s = useStore();
  const left = useResizable("ledge:left-width", 260, 180, 480, "left");
  const right = useResizable("ledge:right-width", 300, 220, 520, "right");
  useShortcuts();
  useVaultEvents();

  const crumbs = s.view === "graph" ? null : s.activePath?.replace(/\.md$/i, "").split("/");

  return (
    <div className="app">
      {s.leftOpen && (
        <aside className="sidebar left" style={{ width: left.width }}>
          <div className="sidebar-top" data-tauri-drag-region>
            <button
              className={"icon-btn" + (s.sidebarTab === "files" ? " active" : "")}
              title="Files"
              onClick={() => s.set({ sidebarTab: "files" })}
            >
              <Icon.Files />
            </button>
            <button
              className={"icon-btn" + (s.sidebarTab === "search" ? " active" : "")}
              title="Search (⌘⇧F)"
              onClick={() => s.set({ sidebarTab: "search" })}
            >
              <Icon.Search />
            </button>
            <button
              className={"icon-btn" + (s.view === "graph" ? " active" : "")}
              title="Graph view (⌘G)"
              onClick={() => s.setView(s.view === "graph" ? "note" : "graph")}
            >
              <Icon.Graph />
            </button>
            <div className="spacer" data-tauri-drag-region />
            <button className="icon-btn" title="New note (⌘N)" onClick={() => s.newNote()}>
              <Icon.NewNote />
            </button>
            <button className="icon-btn" title="New folder" onClick={() => s.newFolder("")}>
              <Icon.NewFolder />
            </button>
          </div>
          <button className="vault-name" title="Switch vault" onClick={() => s.closeVault()}>
            <span>{s.vault!.name}</span>
            <Icon.ChevronDown />
          </button>
          <div className="sidebar-body">{s.sidebarTab === "files" ? <FileTree /> : <SearchPanel />}</div>
          <div className={"resizer" + (left.dragging ? " dragging" : "")} onMouseDown={left.onMouseDown} />
        </aside>
      )}

      <main className="main">
        <div className={"topbar" + (s.leftOpen ? "" : " no-left")} data-tauri-drag-region>
          <button className="icon-btn" title="Toggle sidebar (⌘\)" onClick={() => s.set({ leftOpen: !s.leftOpen })}>
            <Icon.SidebarLeft />
          </button>
          <button className="icon-btn" title="Back (⌘⌥←)" disabled={s.historyIndex <= 0} onClick={s.back}>
            <Icon.Back />
          </button>
          <button
            className="icon-btn"
            title="Forward (⌘⌥→)"
            disabled={s.historyIndex >= s.history.length - 1}
            onClick={s.forward}
          >
            <Icon.Forward />
          </button>
          <div className="crumbs" data-tauri-drag-region>
            {s.view === "graph" ? (
              <b>Graph view</b>
            ) : crumbs ? (
              <span data-tauri-drag-region>
                {crumbs.slice(0, -1).map((c) => c + " / ")}
                <b>{crumbs[crumbs.length - 1]}</b>
              </span>
            ) : null}
          </div>
          <button
            className="icon-btn"
            title="Toggle right panel (⌘⇧\)"
            onClick={() => s.set({ rightOpen: !s.rightOpen })}
          >
            <Icon.SidebarRight />
          </button>
        </div>
        {s.view === "graph" ? (
          <GraphView />
        ) : s.activePath ? (
          <EditorPane path={s.activePath} />
        ) : (
          <EmptyState />
        )}
      </main>

      {s.rightOpen && s.view === "note" && (
        <aside className="sidebar right" style={{ width: right.width }}>
          <div className={"resizer" + (right.dragging ? " dragging" : "")} onMouseDown={right.onMouseDown} />
          <RightPanel />
        </aside>
      )}

      {s.switcherOpen && <QuickSwitcher />}
    </div>
  );
}

function EmptyState() {
  return (
    <div className="empty-state">
      <div className="shortcuts">
        <span>New note</span>
        <span><kbd>⌘N</kbd></span>
        <span>Open note</span>
        <span><kbd>⌘O</kbd></span>
        <span>Search</span>
        <span><kbd>⌘⇧F</kbd></span>
        <span>Graph view</span>
        <span><kbd>⌘G</kbd></span>
      </div>
    </div>
  );
}

function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const s = useStore.getState();
      const key = e.key.toLowerCase();
      let handled = true;
      if (key === "n" && !e.shiftKey) s.newNote();
      else if (key === "o" || (key === "p" && !e.shiftKey)) s.set({ switcherOpen: !s.switcherOpen });
      else if (key === "f" && e.shiftKey) s.set({ sidebarTab: "search", leftOpen: true });
      else if (key === "g" && !e.shiftKey) s.setView(s.view === "graph" ? "note" : "graph");
      else if (e.key === "\\" && !e.shiftKey) s.set({ leftOpen: !s.leftOpen });
      else if ((e.key === "|" || e.key === "\\") && e.shiftKey) s.set({ rightOpen: !s.rightOpen });
      else if (e.altKey && e.key === "ArrowLeft") s.back();
      else if (e.altKey && e.key === "ArrowRight") s.forward();
      else handled = false;
      if (handled) {
        e.preventDefault();
        e.stopPropagation();
        if (key === "f" && e.shiftKey) setTimeout(() => document.getElementById("search-input")?.focus(), 0);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);
}

/** Refresh the tree and note list when files change on disk. */
function useVaultEvents() {
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    const unlisten = listen("vault-changed", () => {
      clearTimeout(timer.current);
      timer.current = window.setTimeout(() => useStore.getState().refresh(), 100);
    });
    return () => {
      unlisten.then((f) => f());
    };
  }, []);
}
