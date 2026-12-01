import { create } from "zustand";
import { api, DEFAULT_SETTINGS, dirOf, NoteMeta, Settings, titleOf, TreeNode, VaultInfo } from "./api";
import {
  activeTabOf,
  allPanes,
  closeTab as closeTabIn,
  Edge,
  findPane,
  isValidLayout,
  LayoutNode,
  makePane,
  makeTab,
  moveTab as moveTabIn,
  moveTabToEdge,
  paneOfTab,
  pruneLayout,
  remapLayout,
  setSizes as setSizesIn,
  splitPane,
  Tab,
  updatePane,
  updateTab,
} from "./layout";

export type SidebarTab = "files" | "search";
/** Where to open a note: the current tab, a new tab, or a new pane to the right / below. */
export type OpenTarget = "current" | "tab" | "right" | "down";

export interface Toast {
  id: number;
  message: string;
  action?: { label: string; run: () => void };
}

export interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  /** Offer a "Don't ask again" checkbox that turns off confirmDelete. */
  canSkip?: boolean;
  resolve: (ok: boolean) => void;
}

interface EditorHandle {
  path: () => string | null;
  flush: () => Promise<void>;
  renamed: (from: string, to: string) => void;
}

/**
 * Open editors register here so file operations can save pending edits first
 * and tell them about renames (so they keep the open document instead of reloading).
 */
export const editorBridge = {
  editors: new Map<string, EditorHandle>(),
  flush: async () => {
    await Promise.all([...editorBridge.editors.values()].map((e) => e.flush()));
  },
  renamed: (from: string, to: string) => {
    for (const e of editorBridge.editors.values()) e.renamed(from, to);
  },
};

interface State {
  vault: VaultInfo | null;
  tree: TreeNode[];
  notes: NoteMeta[];
  /** Bumped every time the vault changes on disk or through Ledge. */
  revision: number;
  settings: Settings;

  layout: LayoutNode;
  activePaneId: string;
  /** Derived from the active pane's active tab. */
  activePath: string | null;
  view: Tab["kind"];
  /** The last note shown in any tab (used to highlight it in the graph). */
  lastNotePath: string | null;
  /** Recently opened notes, most recent first (for the quick switcher). */
  recent: string[];

  sidebarTab: SidebarTab;
  leftOpen: boolean;
  rightOpen: boolean;
  switcherOpen: boolean;
  settingsOpen: boolean;
  searchQuery: string;
  renaming: string | null;
  /** Tree item selected for keyboard actions (may be a folder). */
  selected: string | null;
  expanded: Set<string>;
  toasts: Toast[];
  confirm: ConfirmRequest | null;
  /** Bumped to ask the welcome screen / shelf menu to start "new shelf". */
  newShelfRequest: number;

  loadSettings: () => Promise<void>;
  updateSettings: (patch: Partial<Settings>) => void;
  openVault: (path: string) => Promise<void>;
  closeVault: () => Promise<void>;
  refresh: () => Promise<void>;

  openNote: (path: string, target?: OpenTarget) => void;
  openLink: (target: string, fromPath?: string | null, where?: OpenTarget) => Promise<void>;
  toggleGraph: () => void;
  openTrash: () => void;
  newTab: (paneId?: string) => void;
  closeTab: (tabId?: string) => void;
  closeOtherTabs: (tabId: string) => void;
  activateTab: (tabId: string) => void;
  cycleTab: (delta: number) => void;
  goToTab: (index: number) => void;
  togglePin: (tabId: string) => void;
  split: (edge: Edge, tabId?: string) => void;
  moveTab: (tabId: string, toPaneId: string, index?: number) => void;
  dropTabOnEdge: (tabId: string, paneId: string, edge: Edge) => void;
  dropNoteOnEdge: (path: string, paneId: string, edge: Edge) => void;
  focusPane: (paneId: string) => void;
  setSizes: (splitId: string, sizes: number[]) => void;
  back: () => void;
  forward: () => void;

  newNote: (dir?: string, name?: string) => Promise<string | null>;
  newFolder: (dir?: string) => Promise<void>;
  rename: (path: string, newName: string) => Promise<string | null>;
  move: (path: string, toDir: string) => Promise<void>;
  remove: (path: string) => Promise<void>;
  setExpanded: (path: string, open: boolean) => void;
  reveal: (path: string) => void;
  set: (partial: Partial<State>) => void;
  toast: (message: string, action?: Toast["action"]) => void;
  ask: (req: Omit<ConfirmRequest, "resolve">) => Promise<boolean>;
}

let toastId = 0;

const EXPANDED_KEY = (root: string) => `ledge:expanded:${root}`;
const LAYOUT_KEY = (root: string) => `ledge:layout:${root}`;

function loadExpanded(root: string): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(EXPANDED_KEY(root)) ?? "[]"));
  } catch {
    return new Set();
  }
}

function loadLayout(root: string): { layout: LayoutNode; activePaneId: string } | null {
  try {
    const saved = JSON.parse(localStorage.getItem(LAYOUT_KEY(root)) ?? "null");
    if (saved && isValidLayout(saved.layout)) return saved;
  } catch {
    /* ignore */
  }
  return null;
}

let saveTimer: number | undefined;
function saveLayout(root: string, layout: LayoutNode, activePaneId: string) {
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    localStorage.setItem(LAYOUT_KEY(root), JSON.stringify({ layout, activePaneId }));
  }, 300);
}

/** Remove `path` from the tree and insert it into `toDir`, returning a new tree (optimistic move). */
function moveInTree(tree: TreeNode[], path: string, toDir: string, newPath: string): TreeNode[] {
  let moved: TreeNode | null = null;
  const strip = (nodes: TreeNode[]): TreeNode[] =>
    nodes
      .filter((n) => {
        if (n.path === path) {
          moved = n;
          return false;
        }
        return true;
      })
      .map((n) => (n.children ? { ...n, children: strip(n.children) } : n));
  const next = strip(tree);
  if (!moved) return tree;
  const repath = (n: TreeNode, p: string): TreeNode => ({
    ...n,
    path: p,
    children: n.children?.map((c) => repath(c, p + c.path.slice(n.path.length))),
  });
  const node = repath(moved, newPath);
  if (!toDir) return [...next, node];
  const insert = (nodes: TreeNode[]): TreeNode[] =>
    nodes.map((n) =>
      n.path === toDir ? { ...n, children: [...(n.children ?? []), node] } : n.children ? { ...n, children: insert(n.children) } : n,
    );
  return insert(next);
}

const initialPane = makePane();

export const useStore = create<State>((set, get) => {
  /** Apply a new layout: keep the active pane valid, update derived fields, persist. */
  const commit = (layout: LayoutNode, activePaneId = get().activePaneId) => {
    const panes = allPanes(layout);
    const pane = panes.find((p) => p.id === activePaneId) ?? panes[0];
    const tab = activeTabOf(pane);
    const activePath = tab.kind === "note" ? tab.path : null;
    const patch: Partial<State> = { layout, activePaneId: pane.id, activePath, view: tab.kind };
    if (activePath) {
      patch.lastNotePath = activePath;
      if (get().recent[0] !== activePath) patch.recent = [activePath, ...get().recent.filter((p) => p !== activePath)].slice(0, 50);
    }
    set(patch);
    const root = get().vault?.root;
    if (root) saveLayout(root, layout, pane.id);
  };

  const activePane = () => findPane(get().layout, get().activePaneId) ?? allPanes(get().layout)[0];

  /** Show `path` in a tab, pushing it onto the tab's history. */
  const navigateTab = (tab: Tab, path: string): Tab => {
    const history = [...tab.history.slice(0, tab.historyIndex + 1), path].slice(-100);
    return { ...tab, kind: "note", path, history, historyIndex: history.length - 1 };
  };

  return {
    vault: null,
    tree: [],
    notes: [],
    revision: 0,
    settings: DEFAULT_SETTINGS,
    layout: initialPane,
    activePaneId: initialPane.id,
    activePath: null,
    view: "empty",
    lastNotePath: null,
    recent: [],
    sidebarTab: "files",
    leftOpen: true,
    rightOpen: true,
    switcherOpen: false,
    settingsOpen: false,
    searchQuery: "",
    renaming: null,
    selected: null,
    expanded: new Set(),
    toasts: [],
    confirm: null,
    newShelfRequest: 0,

    set: (partial) => set(partial),

    toast: (message, action) => {
      const id = ++toastId;
      set((s) => ({ toasts: [...s.toasts, { id, message, action }] }));
      setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), action ? 6000 : 3500);
    },

    ask: (req) =>
      new Promise((resolve) => {
        set({
          confirm: {
            ...req,
            resolve: (ok) => {
              set({ confirm: null });
              resolve(ok);
            },
          },
        });
      }),

    loadSettings: async () => {
      try {
        const s = await api.getSettings();
        set({ settings: { ...DEFAULT_SETTINGS, ...s } });
      } catch {
        /* keep defaults */
      }
    },

    updateSettings: (patch) => {
      const settings = { ...get().settings, ...patch };
      set({ settings });
      api.saveSettings(settings).catch((e) => get().toast(`Could not save settings: ${e}`));
    },

    // ---------- shelves ----------

    openVault: async (path) => {
      await editorBridge.flush();
      const vault = await api.openVault(path);
      set({ vault, selected: null, recent: [], lastNotePath: null, expanded: loadExpanded(vault.root) });
      await get().refresh();
      const notes = get().notes;
      const exists = (p: string) => notes.some((n) => n.path === p);
      const saved = loadLayout(vault.root);
      if (saved) {
        commit(pruneLayout(saved.layout, exists), saved.activePaneId);
      } else {
        const first = notes.find((n) => /welcome/i.test(n.title)) ?? notes[0];
        commit(makePane([first ? makeTab("note", first.path) : makeTab("empty")]));
      }
    },

    closeVault: async () => {
      await editorBridge.flush();
      await api.closeVault();
      const pane = makePane();
      set({ vault: null, tree: [], notes: [], selected: null, layout: pane, activePaneId: pane.id, activePath: null, view: "empty" });
    },

    refresh: async () => {
      if (!get().vault) return;
      const [tree, notes] = await Promise.all([api.listTree(), api.noteList()]);
      set((s) => ({ tree, notes, revision: s.revision + 1 }));
      const paths = new Set(notes.map((n) => n.path));
      const pruned = pruneLayout(get().layout, (p) => paths.has(p));
      if (pruned !== get().layout) commit(pruned);
    },

    // ---------- tabs and panes ----------

    openNote: (path, target = "current") => {
      set({ selected: path });
      const pane = activePane();
      const tab = activeTabOf(pane);
      if (target === "right" || target === "down") {
        const p = makePane([makeTab("note", path)]);
        commit(splitPane(get().layout, pane.id, target === "right" ? "right" : "bottom", p), p.id);
        return;
      }
      // Pinned and graph tabs are kept; the note opens in a new tab instead.
      if (target === "tab" || tab.pinned || tab.kind === "graph") {
        const existing = target !== "tab" ? pane.tabs.find((t) => t.kind === "note" && t.path === path && !t.pinned) : undefined;
        if (existing) {
          commit(updatePane(get().layout, pane.id, (p) => ({ ...p, activeTab: existing.id }))!);
          return;
        }
        const t = makeTab("note", path);
        const idx = pane.tabs.indexOf(tab) + 1;
        commit(
          updatePane(get().layout, pane.id, (p) => {
            const tabs = [...p.tabs];
            tabs.splice(idx, 0, t);
            return { ...p, tabs, activeTab: t.id };
          })!,
        );
        return;
      }
      if (tab.kind === "note" && tab.path === path) return commit(get().layout);
      commit(updateTab(get().layout, tab.id, (t) => navigateTab(t, path)));
    },

    openLink: async (target, fromPath, where = "current") => {
      const clean = target.split(/[#^|]/)[0].trim();
      if (!clean) return;
      const resolved = await api.resolveLink(clean);
      if (resolved) {
        get().openNote(resolved, where);
        return;
      }
      // Missing note: create it. Paths like [[folder/Name]] create the folder;
      // plain names go where new notes go.
      const parts = clean.split("/");
      const name = parts.pop()!;
      const dir = parts.length ? parts.join("/") : newNoteDir(get(), fromPath ?? null);
      const path = await api.createNote(dir, name);
      await get().refresh();
      get().openNote(path, where);
    },

    toggleGraph: () => {
      const pane = activePane();
      const tab = activeTabOf(pane);
      if (tab.kind === "graph") return get().closeTab(tab.id);
      const existing = pane.tabs.find((t) => t.kind === "graph");
      if (existing) return get().activateTab(existing.id);
      const t = makeTab("graph");
      commit(updatePane(get().layout, pane.id, (p) => ({ ...p, tabs: [...p.tabs, t], activeTab: t.id }))!);
    },

    openTrash: () => {
      const pane = activePane();
      const existing = pane.tabs.find((t) => t.kind === "trash");
      if (existing) return get().activateTab(existing.id);
      const t = makeTab("trash");
      commit(updatePane(get().layout, pane.id, (p) => ({ ...p, tabs: [...p.tabs, t], activeTab: t.id }))!);
    },

    newTab: (paneId) => {
      const id = paneId ?? activePane().id;
      const t = makeTab("empty");
      commit(updatePane(get().layout, id, (p) => ({ ...p, tabs: [...p.tabs, t], activeTab: t.id }))!, id);
    },

    closeTab: (tabId) => {
      const id = tabId ?? activeTabOf(activePane()).id;
      const pane = paneOfTab(get().layout, id);
      if (!pane) return;
      void editorBridge.flush();
      const next = closeTabIn(get().layout, id);
      commit(next, findPane(next, pane.id) ? pane.id : get().activePaneId);
    },

    closeOtherTabs: (tabId) => {
      const pane = paneOfTab(get().layout, tabId);
      if (!pane) return;
      commit(updatePane(get().layout, pane.id, (p) => ({ ...p, tabs: p.tabs.filter((t) => t.id === tabId || t.pinned), activeTab: tabId }))!, pane.id);
    },

    activateTab: (tabId) => {
      const pane = paneOfTab(get().layout, tabId);
      if (!pane) return;
      commit(updatePane(get().layout, pane.id, (p) => ({ ...p, activeTab: tabId }))!, pane.id);
    },

    cycleTab: (delta) => {
      const pane = activePane();
      const i = pane.tabs.findIndex((t) => t.id === pane.activeTab);
      const next = pane.tabs[(i + delta + pane.tabs.length) % pane.tabs.length];
      get().activateTab(next.id);
    },

    goToTab: (index) => {
      const pane = activePane();
      const t = index < 0 ? pane.tabs[pane.tabs.length - 1] : pane.tabs[index];
      if (t) get().activateTab(t.id);
    },

    togglePin: (tabId) => commit(updateTab(get().layout, tabId, (t) => ({ ...t, pinned: !t.pinned }))),

    split: (edge, tabId) => {
      const pane = tabId ? paneOfTab(get().layout, tabId)! : activePane();
      const tab = tabId ? pane.tabs.find((t) => t.id === tabId)! : activeTabOf(pane);
      // The new pane shows the same note (like Obsidian), with its own history.
      const copy = tab.kind === "note" && tab.path ? makeTab("note", tab.path) : makeTab(tab.kind === "graph" ? "graph" : "empty");
      const p = makePane([copy]);
      commit(splitPane(get().layout, pane.id, edge, p), p.id);
    },

    moveTab: (tabId, toPaneId, index) => commit(moveTabIn(get().layout, tabId, toPaneId, index), toPaneId),

    dropTabOnEdge: (tabId, paneId, edge) => {
      const next = moveTabToEdge(get().layout, tabId, paneId, edge);
      if (next === get().layout) return;
      commit(next, paneOfTab(next, tabId)?.id);
    },

    dropNoteOnEdge: (path, paneId, edge) => {
      const p = makePane([makeTab("note", path)]);
      commit(splitPane(get().layout, paneId, edge, p), p.id);
    },

    focusPane: (paneId) => {
      if (paneId !== get().activePaneId) commit(get().layout, paneId);
    },

    setSizes: (splitId, sizes) => commit(setSizesIn(get().layout, splitId, sizes)),

    back: () => {
      const tab = activeTabOf(activePane());
      if (tab.historyIndex <= 0) return;
      commit(updateTab(get().layout, tab.id, (t) => ({ ...t, kind: "note", historyIndex: t.historyIndex - 1, path: t.history[t.historyIndex - 1] })));
    },

    forward: () => {
      const tab = activeTabOf(activePane());
      if (tab.historyIndex >= tab.history.length - 1) return;
      commit(updateTab(get().layout, tab.id, (t) => ({ ...t, kind: "note", historyIndex: t.historyIndex + 1, path: t.history[t.historyIndex + 1] })));
    },

    // ---------- files ----------

    newNote: async (dir, name) => {
      const target = dir ?? newNoteDir(get(), get().activePath);
      try {
        const path = await api.createNote(target, name ?? "Untitled");
        if (target) get().setExpanded(target, true);
        await get().refresh();
        // New notes open in the current tab unless it already shows a note with content.
        get().openNote(path, get().view === "empty" ? "current" : "tab");
        set({ renaming: name || get().settings.showInlineTitle ? null : path, sidebarTab: "files" });
        return path;
      } catch (e) {
        get().toast(String(e));
        return null;
      }
    },

    newFolder: async (dir) => {
      const target = dir ?? "";
      try {
        const path = await api.createFolder(target, "New folder");
        if (target) get().setExpanded(target, true);
        await get().refresh();
        set({ renaming: path, selected: path, sidebarTab: "files", leftOpen: true });
      } catch (e) {
        get().toast(String(e));
      }
    },

    rename: async (path, newName) => {
      try {
        await editorBridge.flush();
        const next = await api.renamePath(path, newName);
        remap(path, next);
        await get().refresh();
        return next;
      } catch (e) {
        get().toast(String(e));
        return null;
      }
    },

    move: async (path, toDir) => {
      if (dirOf(path) === toDir) return;
      const newPath = (toDir ? toDir + "/" : "") + path.split("/").pop();
      const before = get().tree;
      // Update the tree immediately; the disk catches up a moment later.
      set({ tree: moveInTree(before, path, toDir, newPath) });
      if (toDir) get().setExpanded(toDir, true);
      try {
        await editorBridge.flush();
        const next = await api.movePath(path, toDir);
        remap(path, next);
        await get().refresh();
      } catch (e) {
        set({ tree: before });
        get().toast(String(e));
      }
    },

    remove: async (path) => {
      const s = get();
      const isNote = /\.md$/i.test(path);
      const name = isNote ? titleOf(path) : path.split("/").pop()!;
      const childCount = isNote ? 0 : s.notes.filter((n) => n.path.startsWith(path + "/")).length;
      const toLedge = s.settings.deleteTo === "ledge";
      const where = toLedge ? "Ledge Trash" : "system Trash";
      const kept = toLedge && s.settings.trashDays > 0 ? ` It’s kept there for ${s.settings.trashDays} days.` : "";
      // Folders always ask; notes ask unless turned off (they can be undone).
      if (!isNote || s.settings.confirmDelete) {
        const ok = await s.ask({
          title: isNote ? `Delete “${name}”?` : `Delete folder “${name}”?`,
          message: isNote
            ? `The note will be moved to the ${where}.${kept}`
            : childCount
              ? `The folder and its ${childCount} note${childCount === 1 ? "" : "s"} will be moved to the ${where}.${kept}`
              : `The folder will be moved to the ${where}.${kept}`,
          confirmLabel: "Move to Trash",
          danger: true,
          canSkip: isNote,
        });
        if (!ok) return;
      }
      try {
        await editorBridge.flush();
        // For the system trash we can only undo notes, by keeping their text.
        const content = !toLedge && isNote ? await api.readNote(path).catch(() => null) : null;
        const item = await api.deletePath(path);
        set({ selected: null });
        await get().refresh(); // closes tabs that showed the deleted notes
        const undo = async () => {
          try {
            const restored = item ? await api.restoreTrash(item.id) : (await api.restoreNote(path, content!), path);
            await get().refresh();
            if (/\.md$/i.test(restored)) get().openNote(restored);
            else get().reveal(restored);
          } catch (e) {
            get().toast(String(e));
          }
        };
        get().toast(`Moved “${name}” to the ${where}`, item || content !== null ? { label: "Undo", run: undo } : undefined);
      } catch (e) {
        get().toast(String(e));
      }
    },

    setExpanded: (path, open) => {
      const cur = get().expanded;
      if (cur.has(path) === open) return;
      const next = new Set(cur);
      if (open) next.add(path);
      else next.delete(path);
      set({ expanded: next });
      const root = get().vault?.root;
      if (root) localStorage.setItem(EXPANDED_KEY(root), JSON.stringify([...next]));
    },

    /** Expand every folder above `path` and show the file tree. */
    reveal: (path) => {
      const parts = path.split("/");
      for (let i = 1; i <= parts.length; i++) {
        const p = parts.slice(0, i).join("/");
        if (i < parts.length || !/\.md$/i.test(p)) get().setExpanded(p, true);
      }
      set({ sidebarTab: "files", leftOpen: true, selected: path });
    },
  };

  /** After a rename/move, point tabs, selection, expanded folders and editors at the new paths. */
  function remap(from: string, to: string) {
    if (from === to) return;
    const map = (p: string) => (p === from ? to : p.startsWith(from + "/") ? to + p.slice(from.length) : p);
    const { selected, expanded, vault, recent, lastNotePath } = get();
    for (const pane of allPanes(get().layout)) {
      const t = activeTabOf(pane);
      if (t.path && map(t.path) !== t.path) editorBridge.renamed(t.path, map(t.path));
    }
    const nextExpanded = new Set([...expanded].map(map));
    set({
      selected: selected ? map(selected) : null,
      expanded: nextExpanded,
      recent: recent.map(map),
      lastNotePath: lastNotePath ? map(lastNotePath) : null,
    });
    commit(remapLayout(get().layout, map));
    if (vault) localStorage.setItem(EXPANDED_KEY(vault.root), JSON.stringify([...nextExpanded]));
  }
});

function newNoteDir(s: State, fromPath: string | null): string {
  switch (s.settings.newNoteLocation) {
    case "root":
      return "";
    case "folder":
      return s.settings.newNoteFolder.replace(/^\/+|\/+$/g, "");
    default:
      return fromPath ? dirOf(fromPath) : "";
  }
}
