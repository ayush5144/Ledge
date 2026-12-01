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

export const api = {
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
  deletePath: (path: string) => invoke<void>("delete_path", { path }),
  noteList: () => invoke<NoteMeta[]>("note_list"),
  search: (query: string, limit?: number) => invoke<SearchHit[]>("search", { query, limit }),
  backlinks: (path: string) => invoke<Backlink[]>("backlinks", { path }),
  graph: () => invoke<GraphData>("graph"),
  tags: () => invoke<TagCount[]>("tags"),
  resolveLink: (target: string) => invoke<string | null>("resolve_link", { target }),
};

export const dirOf = (path: string) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");
export const titleOf = (path: string) => path.split("/").pop()!.replace(/\.md$/i, "");
