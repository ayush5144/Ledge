// Typed wrappers around the Rust commands in src-tauri/src/vault.rs.
import { invoke } from "@tauri-apps/api/core";

export interface VaultInfo {
  root: string;
  name: string;
}

export interface TreeNode {
  name: string;
  path: string;
  isDir: boolean;
  modified: number;
  created: number;
  children?: TreeNode[];
}

export interface NoteMeta {
  path: string;
  title: string;
  mtime: number;
}

export interface SearchHit {
  path: string;
  title: string;
  /** Matches are wrapped in \u0002 ... \u0003 */
  snippet: string;
}

export interface Backlink {
  path: string;
  title: string;
  contexts: string[];
}

export interface Mention {
  path: string;
  title: string;
  context: string;
  text: string;
}

export interface GraphNode {
  id: string;
  title: string;
  ghost: boolean;
  degree: number;
}

export interface GraphLink {
  source: string;
  target: string;
}

export interface GraphData {
  nodes: GraphNode[];
  links: GraphLink[];
}

export interface TagCount {
  tag: string;
  count: number;
}

export interface Settings {
  launch: "last" | "default" | "picker";
  defaultShelf: string | null;
  newNoteLocation: "current" | "root" | "folder";
  newNoteFolder: string;
  theme: "system" | "light" | "dark";
  fontFamily: "sans" | "serif" | "mono";
  fontSize: number;
  lineWidth: number;
  sortOrder: "name" | "modified" | "created";
  confirmDelete: boolean;
  spellcheck: boolean;
  showInlineTitle: boolean;
  deleteTo: "ledge" | "system";
  trashDays: number;
  /** Blockquote bar colour: "accent", a preset name (see QUOTE_COLORS), or "#rrggbb". */
  quoteColor: string;
}

/** Preset blockquote colours (the bar on the left of `>` quotes). */
export const QUOTE_COLORS: Record<string, string> = {
  accent: "var(--accent)",
  grey: "#8e8e93",
  blue: "#448aff",
  green: "#08b94e",
  orange: "#ec7500",
  red: "#e93147",
  pink: "#e65aa0",
};

export interface TrashItem {
  id: string;
  name: string;
  originalPath: string;
  deletedAt: number;
  isDir: boolean;
  noteCount: number;
}

export const DEFAULT_SETTINGS: Settings = {
  launch: "last",
  defaultShelf: null,
  newNoteLocation: "current",
  newNoteFolder: "",
  theme: "system",
  fontFamily: "sans",
  fontSize: 16,
  lineWidth: 760,
  sortOrder: "name",
  confirmDelete: true,
  spellcheck: false,
  showInlineTitle: true,
  deleteTo: "ledge",
  trashDays: 30,
  quoteColor: "accent",
};

export const api = {
  getSettings: () => invoke<Settings>("get_settings"),
  saveSettings: (settings: Settings) => invoke<void>("save_settings", { settings }),
  createShelf: (parent: string, name: string) => invoke<string>("create_shelf", { parent, name }),
  forgetRecent: (path: string) => invoke<void>("forget_recent", { path }),
  importFiles: (dir: string, files: [string, string][]) => invoke<string[]>("import_files", { dir, files }),
  restoreNote: (path: string, content: string) => invoke<void>("restore_note", { path, content }),
  recentVaults: () => invoke<string[]>("recent_vaults"),
  openVault: (path: string) => invoke<VaultInfo>("open_vault", { path }),
  closeVault: () => invoke<void>("close_vault"),
  listTree: () => invoke<TreeNode[]>("list_tree"),
  readNote: (path: string) => invoke<string>("read_note", { path }),
  writeNote: (path: string, content: string) => invoke<void>("write_note", { path, content }),
  createNote: (dir: string, name: string, content?: string) =>
    invoke<string>("create_note", { dir, name, content }),
  createFolder: (dir: string, name: string) => invoke<string>("create_folder", { dir, name }),
  renamePath: (path: string, newName: string) => invoke<string>("rename_path", { path, newName }),
  movePath: (path: string, toDir: string) => invoke<string>("move_path", { path, toDir }),
  deletePath: (path: string) => invoke<TrashItem | null>("delete_path", { path }),
  listTrash: () => invoke<TrashItem[]>("list_trash"),
  restoreTrash: (id: string) => invoke<string>("restore_trash", { id }),
  purgeTrash: (id?: string) => invoke<number>("purge_trash", { id: id ?? null }),
  noteList: () => invoke<NoteMeta[]>("note_list"),
  search: (query: string, limit?: number) => invoke<SearchHit[]>("search", { query, limit }),
  backlinks: (path: string) => invoke<Backlink[]>("backlinks", { path }),
  unlinkedMentions: (path: string) => invoke<Mention[]>("unlinked_mentions", { path }),
  graph: () => invoke<GraphData>("graph"),
  tags: () => invoke<TagCount[]>("tags"),
  resolveLink: (target: string) => invoke<string | null>("resolve_link", { target }),
};

export const dirOf = (path: string) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");
export const titleOf = (path: string) => path.split("/").pop()!.replace(/\.md$/i, "");
