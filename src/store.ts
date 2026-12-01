import { create } from "zustand";
import { api, DEFAULT_SETTINGS, dirOf, NoteMeta, Settings, titleOf, TreeNode, VaultInfo } from "./api";

export type MainView = "note" | "graph";
export type SidebarTab = "files" | "search";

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

/**
 * The editor registers itself here so file operations can save pending edits first
 * and tell it about renames (so it keeps the open document instead of reloading).
 */
export const editorBridge = {
  flush: async () => {},
  renamed: (_from: string, _to: string) => {},
};

interface State {
  vault: VaultInfo | null;
  tree: TreeNode[];
  notes: NoteMeta[];
  /** Bumped every time the vault changes on disk or through Ledge. */
  revision: number;
  settings: Settings;

  activePath: string | null;
  view: MainView;
  history: string[];
  historyIndex: number;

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
  openNote: (path: string, opts?: { replace?: boolean }) => void;
  openLink: (target: string, fromPath?: string | null) => Promise<void>;
  newNote: (dir?: string, name?: string) => Promise<string | null>;
  newFolder: (dir?: string) => Promise<void>;
  rename: (path: string, newName: string) => Promise<string | null>;
  move: (path: string, toDir: string) => Promise<void>;
  remove: (path: string) => Promise<void>;
  setExpanded: (path: string, open: boolean) => void;
  reveal: (path: string) => void;
  back: () => void;
  forward: () => void;
  setView: (v: MainView) => void;
  set: (partial: Partial<State>) => void;
  toast: (message: string, action?: Toast["action"]) => void;
  ask: (req: Omit<ConfirmRequest, "resolve">) => Promise<boolean>;
}

let toastId = 0;

const LAST_NOTE_KEY = (root: string) => `ledge:last-note:${root}`;
const EXPANDED_KEY = (root: string) => `ledge:expanded:${root}`;

function loadExpanded(root: string): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(EXPANDED_KEY(root)) ?? "[]"));
  } catch {
    return new Set();
  }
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
  let next = strip(tree);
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
  next = insert(next);
  return next;
}

export const useStore = create<State>((set, get) => ({
  vault: null,
  tree: [],
  notes: [],
  revision: 0,
  settings: DEFAULT_SETTINGS,
  activePath: null,
  view: "note",
  history: [],
  historyIndex: -1,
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

  openVault: async (path) => {
    await editorBridge.flush();
    const vault = await api.openVault(path);
    set({
      vault,
      activePath: null,
      history: [],
      historyIndex: -1,
      view: "note",
      selected: null,
      expanded: loadExpanded(vault.root),
    });
    await get().refresh();
    const last = localStorage.getItem(LAST_NOTE_KEY(vault.root));
    const notes = get().notes;
    const start = notes.find((n) => n.path === last) ?? notes[0];
    if (start) get().openNote(start.path);
  },

  closeVault: async () => {
    await editorBridge.flush();
    await api.closeVault();
    set({ vault: null, tree: [], notes: [], activePath: null, history: [], historyIndex: -1, selected: null });
  },

  refresh: async () => {
    if (!get().vault) return;
    const [tree, notes] = await Promise.all([api.listTree(), api.noteList()]);
    set((s) => ({ tree, notes, revision: s.revision + 1 }));
    const active = get().activePath;
    if (active && !notes.some((n) => n.path === active)) set({ activePath: null });
  },

  openNote: (path, opts) => {
    const { history, historyIndex, activePath, vault } = get();
    if (vault) localStorage.setItem(LAST_NOTE_KEY(vault.root), path);
    set({ selected: path });
    if (path === activePath) {
      set({ view: "note" });
      return;
    }
    let h = history.slice(0, historyIndex + 1);
    if (opts?.replace && h.length) h[h.length - 1] = path;
    else h.push(path);
    h = h.slice(-100);
    set({ activePath: path, view: "note", history: h, historyIndex: h.length - 1 });
  },

  openLink: async (target, fromPath) => {
    const clean = target.split(/[#^|]/)[0].trim();
    if (!clean) return;
    const resolved = await api.resolveLink(clean);
    if (resolved) {
      get().openNote(resolved);
      return;
    }
    // Missing note: create it. Paths like [[folder/Name]] create the folder;
    // plain names go where new notes go.
    const parts = clean.split("/");
    const name = parts.pop()!;
    const dir = parts.length ? parts.join("/") : newNoteDir(get(), fromPath ?? null);
    const path = await api.createNote(dir, name);
    await get().refresh();
    get().openNote(path);
  },

  newNote: async (dir, name) => {
    const target = dir ?? newNoteDir(get(), get().activePath);
    try {
      const path = await api.createNote(target, name ?? "Untitled");
      if (target) get().setExpanded(target, true);
      await get().refresh();
      get().openNote(path);
      // With the inline title on, the cursor goes to the title; otherwise rename in the tree.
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
      remap(path, next, set, get);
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
      remap(path, next, set, get);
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
    // Folders always ask; notes ask unless turned off (they can be undone).
    if (!isNote || s.settings.confirmDelete) {
      const ok = await s.ask({
        title: isNote ? `Delete “${name}”?` : `Delete folder “${name}”?`,
        message: isNote
          ? "The note will be moved to the Trash."
          : childCount
            ? `The folder and its ${childCount} note${childCount === 1 ? "" : "s"} will be moved to the Trash.`
            : "The folder will be moved to the Trash.",
        confirmLabel: "Move to Trash",
        danger: true,
        canSkip: isNote,
      });
      if (!ok) return;
    }
    try {
      await editorBridge.flush();
      const content = isNote ? await api.readNote(path).catch(() => null) : null;
      await api.deletePath(path);
      const h = get().history.filter((p) => p !== path && !p.startsWith(path + "/"));
      set({ history: h, historyIndex: h.length - 1, selected: null });
      await get().refresh();
      if (!get().activePath && h.length) set({ activePath: h[h.length - 1] });
      get().toast(
        `Moved “${name}” to the Trash`,
        content !== null
          ? {
              label: "Undo",
              run: async () => {
                try {
                  await api.restoreNote(path, content);
                  await get().refresh();
                  get().openNote(path);
                } catch (e) {
                  get().toast(String(e));
                }
              },
            }
          : undefined,
      );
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

  back: () => {
    const { history, historyIndex } = get();
    if (historyIndex > 0) set({ historyIndex: historyIndex - 1, activePath: history[historyIndex - 1], view: "note" });
  },

  forward: () => {
    const { history, historyIndex } = get();
    if (historyIndex < history.length - 1)
      set({ historyIndex: historyIndex + 1, activePath: history[historyIndex + 1], view: "note" });
  },

  setView: (view) => set({ view }),
}));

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

/** After a rename/move, point history, selection, expanded folders and the editor at the new paths. */
function remap(from: string, to: string, set: (p: Partial<State>) => void, get: () => State) {
  if (from === to) return;
  const map = (p: string) => (p === from ? to : p.startsWith(from + "/") ? to + p.slice(from.length) : p);
  const { history, activePath, selected, expanded, vault } = get();
  if (activePath && map(activePath) !== activePath) editorBridge.renamed(activePath, map(activePath));
  const nextExpanded = new Set([...expanded].map(map));
  set({
    history: history.map(map),
    activePath: activePath ? map(activePath) : null,
    selected: selected ? map(selected) : null,
    expanded: nextExpanded,
  });
  if (vault) {
    localStorage.setItem(EXPANDED_KEY(vault.root), JSON.stringify([...nextExpanded]));
    const last = localStorage.getItem(LAST_NOTE_KEY(vault.root));
    if (last) localStorage.setItem(LAST_NOTE_KEY(vault.root), map(last));
  }
}
