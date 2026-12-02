import { listen } from "@tauri-apps/api/event";
import { useEffect, useRef, useState } from "react";
import { api, QUOTE_COLORS } from "./api";
import { ConfirmDialog, NewShelfHost } from "./components/Dialogs";
import { DragLabel } from "./components/DragLabel";
import { FilesPanel } from "./components/FileTree";
import { Icon } from "./components/Icons";
import { QuickSwitcher } from "./components/QuickSwitcher";
import { RightPanel } from "./components/RightPanel";
import { SearchPanel } from "./components/SearchPanel";
import { SettingsModal } from "./components/SettingsModal";
import { pickAndOpenShelf, ShelfBar } from "./components/ShelfMenu";
import { Welcome } from "./components/Welcome";
import { LayoutView } from "./components/Workspace";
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
    case "close-window":
      return import("@tauri-apps/api/window").then(({ getCurrentWindow }) => getCurrentWindow().close());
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
      return s.toggleGraph();
    case "new-tab":
      return s.newTab();
    case "close-tab":
      return s.closeTab();
    case "split-right":
      return s.split("right");
    case "split-down":
      return s.split("bottom");
    case "next-tab":
      return s.cycleTab(1);
    case "prev-tab":
      return s.cycleTab(-1);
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
      <DragLabel />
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
    root.setProperty("--quote-color", QUOTE_COLORS[settings.quoteColor] ?? settings.quoteColor);
  }, [settings.fontFamily, settings.fontSize, settings.lineWidth, settings.quoteColor]);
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
      if (/^[1-9]$/.test(e.key) && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        const n = Number(e.key);
        useStore.getState().goToTab(n === 9 ? -1 : n - 1);
        return;
      }
      if (key === "n" && e.shiftKey) id = "new-folder";
      else if (key === "n") id = "new-note";
      else if (key === "o" && e.shiftKey) id = "open-shelf";
      else if (key === "o" || (key === "p" && !e.shiftKey)) id = "quick-switcher";
      else if (key === "f" && e.shiftKey) id = "search";
      else if (key === "g" && !e.shiftKey) id = "graph";
      else if (key === ",") id = "settings";
      else if (key === "t" && !e.shiftKey) id = "new-tab";
      else if (key === "w" && e.shiftKey) id = "close-window";
      else if (key === "w") id = "close-tab";
      else if (e.key === "\\" && !e.shiftKey) id = "split-right";
      else if ((e.key === "|" || e.key === "\\") && e.shiftKey) id = "split-down";
      else if (e.altKey && (e.code === "BracketLeft")) id = "toggle-left";
      else if (e.altKey && (e.code === "BracketRight")) id = "toggle-right";
      else if (e.ctrlKey && e.key === "Tab") id = e.shiftKey ? "prev-tab" : "next-tab";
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
            <button className="icon-btn" title="Hide sidebar (⌘⌥[)" onClick={() => runCommand("toggle-left")}>
              <Icon.SidebarLeft />
            </button>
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
        <LayoutView node={s.layout} />
      </main>

      {s.rightOpen && (
        <aside className="sidebar right" style={{ width: right.width }}>
          <div className={"resizer" + (right.dragging ? " dragging" : "")} onMouseDown={right.onMouseDown} />
          <div className="sidebar-top right" data-tauri-drag-region>
            <div className="spacer" data-tauri-drag-region />
            <button className="icon-btn" title="Hide right panel (⌘⌥])" onClick={() => runCommand("toggle-right")}>
              <Icon.SidebarRight />
            </button>
          </div>
          <RightPanel />
        </aside>
      )}

      {s.switcherOpen && <QuickSwitcher />}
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
