import { listen } from "@tauri-apps/api/event";
import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import { ConfirmDialog, NewShelfHost } from "./components/Dialogs";
import { EditorPane } from "./components/EditorPane";
import { FilesPanel } from "./components/FileTree";
import { GraphView } from "./components/GraphView";
import { Icon } from "./components/Icons";
import { QuickSwitcher } from "./components/QuickSwitcher";
import { RightPanel } from "./components/RightPanel";
import { SearchPanel } from "./components/SearchPanel";
import { SettingsModal } from "./components/SettingsModal";
import { pickAndOpenShelf, ShelfBar } from "./components/ShelfMenu";
import { Welcome } from "./components/Welcome";
import { useStore } from "./store";

/** Commands shared by the menu bar and keyboard shortcuts. */
export function runCommand(id: string) {
  const s = useStore.getState();
  const hasShelf = !!s.vault;
  switch (id) {
    case "settings":
      return s.set({ settingsOpen: true });
    case "open-shelf":
      return pickAndOpenShelf();
    case "new-shelf":
      return s.set({ newShelfRequest: s.newShelfRequest + 1 });
    case "close-shelf":
      return hasShelf && s.closeVault();
  }
  if (!hasShelf) return;
  switch (id) {
    case "new-note":
      return s.newNote();
    case "new-folder":
      return s.newFolder(s.activePath?.includes("/") ? s.activePath.slice(0, s.activePath.lastIndexOf("/")) : "");
    case "quick-switcher":
      return s.set({ switcherOpen: !s.switcherOpen });
    case "search":
      s.set({ sidebarTab: "search", leftOpen: true });
      return setTimeout(() => document.getElementById("search-input")?.focus(), 0);
    case "graph":
      return s.setView(s.view === "graph" ? "note" : "graph");
    case "toggle-left":
      return s.set({ leftOpen: !s.leftOpen });
    case "toggle-right":
      return s.set({ rightOpen: !s.rightOpen });
    case "back":
      return s.back();
    case "forward":
      return s.forward();
  }
}

export default function App() {
  const vault = useStore((s) => s.vault);
  const settingsOpen = useStore((s) => s.settingsOpen);
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    (async () => {
      const s = useStore.getState();
      await s.loadSettings();
      const { launch, defaultShelf } = useStore.getState().settings;
      const recent = await api.recentVaults().catch(() => [] as string[]);
      const target = launch === "default" ? defaultShelf : launch === "last" ? recent[0] : null;
      if (target) {
        await s.openVault(target).catch(() => s.toast(`Couldn’t open ${target}`));
      }
      setBooting(false);
    })();
  }, []);

  useAppearance();
  useMenuEvents();
  useShortcuts();

  if (booting) return null;
  return (
    <>
      {vault ? <Workspace /> : <Welcome />}
      {settingsOpen && <SettingsModal />}
      <NewShelfHost />
      <ConfirmDialog />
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
          <span>{t.message}</span>
          {t.action && (
            <button
              onClick={() => {
                useStore.setState((s) => ({ toasts: s.toasts.filter((x) => x.id !== t.id) }));
                t.action!.run();
              }}
            >
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

/** Apply theme, fonts and widths from settings as CSS variables. */
function useAppearance() {
  const settings = useStore((s) => s.settings);
  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = settings.theme === "dark" || (settings.theme === "system" && mq.matches);
      root.classList.toggle("dark", dark);
      window.dispatchEvent(new Event("ledge-theme"));
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [settings.theme]);
  useEffect(() => {
    const root = document.documentElement.style;
    const fonts = {
      sans: "var(--font-ui)",
      serif: '"Iowan Old Style", "Charter", Georgia, "Times New Roman", serif',
      mono: "var(--font-mono)",
    };
    root.setProperty("--font-text", fonts[settings.fontFamily]);
    root.setProperty("--editor-font-size", settings.fontSize + "px");
    root.setProperty("--line-width", settings.lineWidth + "px");
  }, [settings.fontFamily, settings.fontSize, settings.lineWidth]);
}

function useMenuEvents() {
  useEffect(() => {
    const unlisten = listen<string>("menu", (e) => runCommand(e.payload));
    return () => {
      unlisten.then((f) => f());
    };
  }, []);
}

function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      let id: string | null = null;
      if (key === "n" && e.shiftKey) id = "new-folder";
      else if (key === "n") id = "new-note";
      else if (key === "o" && e.shiftKey) id = "open-shelf";
      else if (key === "o" || (key === "p" && !e.shiftKey)) id = "quick-switcher";
      else if (key === "f" && e.shiftKey) id = "search";
      else if (key === "g" && !e.shiftKey) id = "graph";
      else if (key === ",") id = "settings";
      else if (e.key === "\\" && !e.shiftKey) id = "toggle-left";
      else if ((e.key === "|" || e.key === "\\") && e.shiftKey) id = "toggle-right";
      else if (e.altKey && e.key === "ArrowLeft") id = "back";
      else if (e.altKey && e.key === "ArrowRight") id = "forward";
      if (!id) return;
      e.preventDefault();
      e.stopPropagation();
      runCommand(id);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);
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
  const left = useResizable("ledge:left-width", 260, 200, 480, "left");
  const right = useResizable("ledge:right-width", 300, 220, 520, "right");
  useVaultEvents();

  return (
    <div className="app">
      {s.leftOpen && (
        <aside className="sidebar left" style={{ width: left.width }}>
          <div className="sidebar-top" data-tauri-drag-region>
            <div className="spacer" data-tauri-drag-region />
          </div>
          <div className="sidebar-tabs">
            <button className={s.sidebarTab === "files" ? "on" : ""} onClick={() => s.set({ sidebarTab: "files" })}>
              <Icon.Files /> Files
            </button>
            <button className={s.sidebarTab === "search" ? "on" : ""} onClick={() => runCommand("search")}>
              <Icon.Search /> Search
            </button>
            <button className={s.view === "graph" ? "on" : ""} onClick={() => runCommand("graph")} title="⌘G">
              <Icon.Graph /> Graph
            </button>
          </div>
          <div className="sidebar-body">{s.sidebarTab === "files" ? <FilesPanel /> : <SearchPanel />}</div>
          <ShelfBar />
          <div className={"resizer" + (left.dragging ? " dragging" : "")} onMouseDown={left.onMouseDown} />
        </aside>
      )}

      <main className="main">
        <div className={"topbar" + (s.leftOpen ? "" : " no-left")} data-tauri-drag-region>
          <button className="icon-btn" title="Toggle sidebar (⌘\)" onClick={() => runCommand("toggle-left")}>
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
          <Breadcrumbs />
          {s.view === "note" && (
            <button className="icon-btn" title="Toggle right panel (⌘⇧\)" onClick={() => runCommand("toggle-right")}>
              <Icon.SidebarRight />
            </button>
          )}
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

function Breadcrumbs() {
  const view = useStore((s) => s.view);
  const activePath = useStore((s) => s.activePath);
  if (view === "graph")
    return (
      <div className="crumbs" data-tauri-drag-region>
        <b>Graph view</b>
      </div>
    );
  if (!activePath) return <div className="crumbs" data-tauri-drag-region />;
  const parts = activePath.replace(/\.md$/i, "").split("/");
  return (
    <div className="crumbs" data-tauri-drag-region>
      {parts.slice(0, -1).map((p, i) => (
        <span key={i}>
          <button
            className="crumb"
            title="Show in file tree"
            onClick={() => useStore.getState().reveal(parts.slice(0, i + 1).join("/"))}
          >
            {p}
          </button>
          <span className="crumb-sep">/</span>
        </span>
      ))}
      <b>{parts[parts.length - 1]}</b>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="empty-state" data-tauri-drag-region>
      <div className="shortcuts">
        <span>New note</span>
        <span><kbd>⌘N</kbd></span>
        <span>Open note</span>
        <span><kbd>⌘O</kbd></span>
        <span>Search</span>
        <span><kbd>⌘⇧F</kbd></span>
        <span>Graph view</span>
        <span><kbd>⌘G</kbd></span>
        <span>Settings</span>
        <span><kbd>⌘,</kbd></span>
      </div>
    </div>
  );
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
