import { create } from "zustand";
import { api, dirOf, NoteMeta, TreeNode, VaultInfo } from "./api";

export type MainView = "note" | "graph";
export type SidebarTab = "files" | "search";

interface Toast {
  id: number;
  message: string;
}

interface State {
  vault: VaultInfo | null;
  tree: TreeNode[];
  notes: NoteMeta[];
  /** Bumped every time the vault changes on disk or through Ledge. */
  revision: number;

  activePath: string | null;
  view: MainView;
  history: string[];
  historyIndex: number;

  sidebarTab: SidebarTab;
  leftOpen: boolean;
  rightOpen: boolean;
  switcherOpen: boolean;
  searchQuery: string;
  renaming: string | null;
  toasts: Toast[];

  openVault: (path: string) => Promise<void>;
  closeVault: () => Promise<void>;
  refresh: () => Promise<void>;
  openNote: (path: string, opts?: { replace?: boolean }) => void;
  openLink: (target: string, fromPath?: string | null) => Promise<void>;
  newNote: (dir?: string, name?: string) => Promise<string | null>;
  newFolder: (dir?: string) => Promise<void>;
  rename: (path: string, newName: string) => Promise<void>;
  move: (path: string, toDir: string) => Promise<void>;
  remove: (path: string) => Promise<void>;
  back: () => void;
  forward: () => void;
  setView: (v: MainView) => void;
  set: (partial: Partial<State>) => void;
  toast: (message: string) => void;
}

let toastId = 0;

const LAST_NOTE_KEY = (root: string) => `ledge:last-note:${root}`;

export const useStore = create<State>((set, get) => ({
  vault: null,
  tree: [],
  notes: [],
  revision: 0,
  activePath: null,
  view: "note",
  history: [],
  historyIndex: -1,
  sidebarTab: "files",
  leftOpen: true,
  rightOpen: true,
  switcherOpen: false,
  searchQuery: "",
  renaming: null,
  toasts: [],

  set: (partial) => set(partial),

  toast: (message) => {
    const id = ++toastId;
    set((s) => ({ toasts: [...s.toasts, { id, message }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 4000);
  },

  openVault: async (path) => {
    const vault = await api.openVault(path);
    set({ vault, activePath: null, history: [], historyIndex: -1, view: "note" });
    await get().refresh();
    const last = localStorage.getItem(LAST_NOTE_KEY(vault.root));
    const notes = get().notes;
    const start = notes.find((n) => n.path === last) ?? notes[0];
    if (start) get().openNote(start.path);
  },

  closeVault: async () => {
    await api.closeVault();
    set({ vault: null, tree: [], notes: [], activePath: null, history: [], historyIndex: -1 });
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
    // plain names go next to the note that linked to them.
    const parts = clean.split("/");
    const name = parts.pop()!;
    const dir = parts.length ? parts.join("/") : fromPath ? dirOf(fromPath) : "";
    const path = await api.createNote(dir, name);
    await get().refresh();
    get().openNote(path);
  },

  newNote: async (dir, name) => {
    const target = dir ?? (get().activePath ? dirOf(get().activePath!) : "");
    try {
      const path = await api.createNote(target, name ?? "Untitled");
      await get().refresh();
      get().openNote(path);
      set({ renaming: name ? null : path, sidebarTab: "files" });
      return path;
    } catch (e) {
      get().toast(String(e));
      return null;
    }
  },

  newFolder: async (dir) => {
    try {
      const path = await api.createFolder(dir ?? "", "New folder");
      await get().refresh();
      set({ renaming: path, sidebarTab: "files" });
    } catch (e) {
      get().toast(String(e));
    }
  },

  rename: async (path, newName) => {
    try {
      const next = await api.renamePath(path, newName);
      remapPaths(path, next, set, get);
      await get().refresh();
    } catch (e) {
      get().toast(String(e));
    }
  },

  move: async (path, toDir) => {
    try {
      const next = await api.movePath(path, toDir);
      remapPaths(path, next, set, get);
      await get().refresh();
    } catch (e) {
      get().toast(String(e));
    }
  },

  remove: async (path) => {
    try {
      await api.deletePath(path);
      const { history } = get();
      const h = history.filter((p) => p !== path && !p.startsWith(path + "/"));
      set({ history: h, historyIndex: h.length - 1 });
      await get().refresh();
      if (!get().activePath && h.length) set({ activePath: h[h.length - 1] });
      get().toast("Moved to trash");
    } catch (e) {
      get().toast(String(e));
    }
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

/** After a rename/move, point history and the active note at the new paths. */
function remapPaths(from: string, to: string, set: (p: Partial<State>) => void, get: () => State) {
  const map = (p: string) => (p === from ? to : p.startsWith(from + "/") ? to + p.slice(from.length) : p);
  const { history, activePath } = get();
  set({ history: history.map(map), activePath: activePath ? map(activePath) : null });
}
