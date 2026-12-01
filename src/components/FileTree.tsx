import { useEffect, useMemo, useRef, useState } from "react";
import { api, dirOf, Settings, TreeNode } from "../api";
import { useStore } from "../store";
import { ContextMenu, MenuItem } from "./ContextMenu";
import { Icon } from "./Icons";

const ROOT = ""; // drop target meaning "top level of the shelf"
const IMPORTABLE = /\.(md|markdown|txt)$/i;
const EXPAND_DELAY = 650;

function sortNodes(nodes: TreeNode[], order: Settings["sortOrder"]): TreeNode[] {
  const by =
    order === "modified"
      ? (a: TreeNode, b: TreeNode) => b.modified - a.modified
      : order === "created"
        ? (a: TreeNode, b: TreeNode) => b.created - a.created
        : (a: TreeNode, b: TreeNode) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
  return [...nodes]
    .sort((a, b) => Number(b.isDir) - Number(a.isDir) || by(a, b))
    .map((n) => (n.children ? { ...n, children: sortNodes(n.children, order) } : n));
}

/** Can `dragged` be dropped into folder `dir`? (Not into itself or its own subfolders.) */
function canDrop(dragged: string | null, dir: string) {
  if (!dragged) return true; // files from outside
  return dir !== dragged && !dir.startsWith(dragged + "/");
}

function allFolders(nodes: TreeNode[], out: string[] = []): string[] {
  for (const n of nodes) {
    if (n.isDir) {
      out.push(n.path);
      if (n.children) allFolders(n.children, out);
    }
  }
  return out;
}

/** Toolbar above the tree: new note, new folder, sort, reveal, collapse/expand all. */
function FilesToolbar() {
  const tree = useStore((s) => s.tree);
  const expanded = useStore((s) => s.expanded);
  const sortOrder = useStore((s) => s.settings.sortOrder);
  const activePath = useStore((s) => s.activePath);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const s = useStore.getState();
  const anyOpen = expanded.size > 0;
  const targetDir = () => {
    const sel = s.selected;
    if (sel && !/\.md$/i.test(sel)) return sel; // a selected folder
    return undefined; // default location from settings
  };

  const toggleAll = () => {
    const root = s.vault?.root;
    const next = anyOpen ? new Set<string>() : new Set(allFolders(tree));
    useStore.setState({ expanded: next });
    if (root) localStorage.setItem(`ledge:expanded:${root}`, JSON.stringify([...next]));
  };

  const sortItems: MenuItem[] = (
    [
      ["name", "File name (A to Z)"],
      ["modified", "Modified time (new to old)"],
      ["created", "Created time (new to old)"],
    ] as const
  ).map(([v, label]) => ({
    label,
    checked: sortOrder === v,
    action: () => useStore.getState().updateSettings({ sortOrder: v }),
  }));

  return (
    <div className="files-toolbar">
      <button className="icon-btn" title="New note (⌘N)" onClick={() => s.newNote(targetDir())}>
        <Icon.NewNote />
      </button>
      <button className="icon-btn" title="New folder (⌘⇧N)" onClick={() => s.newFolder(targetDir() ?? "")}>
        <Icon.NewFolder />
      </button>
      <button
        className={"icon-btn" + (menu ? " active" : "")}
        title="Change sort order"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setMenu({ x: r.left, y: r.bottom + 4 });
        }}
      >
        <Icon.Sort />
      </button>
      <button
        className="icon-btn"
        title="Show current note in the tree"
        disabled={!activePath}
        onClick={() => activePath && s.reveal(activePath)}
      >
        <Icon.Reveal />
      </button>
      <button className="icon-btn" title={anyOpen ? "Collapse all" : "Expand all"} onClick={toggleAll}>
        {anyOpen ? <Icon.Collapse /> : <Icon.Expand />}
      </button>
      {menu && <ContextMenu x={menu.x} y={menu.y} items={sortItems} onClose={() => setMenu(null)} minWidth={240} />}
    </div>
  );
}

export function FilesPanel() {
  return (
    <>
      <FilesToolbar />
      <FileTree />
    </>
  );
}

export function FileTree() {
  const rawTree = useStore((s) => s.tree);
  const sortOrder = useStore((s) => s.settings.sortOrder);
  const expanded = useStore((s) => s.expanded);
  const selected = useStore((s) => s.selected);
  const tree = useMemo(() => sortNodes(rawTree, sortOrder), [rawTree, sortOrder]);
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null);
  const [dropDir, setDropDir] = useState<string | null>(null);
  const dragged = useRef<string | null>(null);
  const hoverTimer = useRef<{ path: string; timer: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Visible rows in display order, for keyboard navigation.
  const visible = useMemo(() => {
    const out: TreeNode[] = [];
    const walk = (nodes: TreeNode[]) => {
      for (const n of nodes) {
        out.push(n);
        if (n.isDir && expanded.has(n.path) && n.children) walk(n.children);
      }
    };
    walk(tree);
    return out;
  }, [tree, expanded]);

  useEffect(() => {
    if (!selected) return;
    containerRef.current
      ?.querySelector(`[data-path="${CSS.escape(selected)}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  const clearDrag = () => {
    setDropDir(null);
    if (hoverTimer.current) clearTimeout(hoverTimer.current.timer);
    hoverTimer.current = null;
  };

  const showMenu = (e: React.MouseEvent, node: TreeNode | null) => {
    e.preventDefault();
    e.stopPropagation();
    const s = useStore.getState();
    if (node) s.set({ selected: node.path });
    const dir = node ? (node.isDir ? node.path : dirOf(node.path)) : ROOT;
    const items: MenuItem[] = [
      { label: "New note", action: () => s.newNote(dir) },
      { label: "New folder", action: () => s.newFolder(dir) },
    ];
    if (node && !node.isDir) {
      items.unshift(
        { label: "Open in new tab", hint: "⌘-click", action: () => s.openNote(node.path, "tab") },
        { label: "Open to the right", hint: "⌘⌥-click", action: () => s.openNote(node.path, "right") },
        "separator",
      );
    }
    if (node) {
      items.push(
        "separator",
        { label: "Rename", hint: "F2", action: () => s.set({ renaming: node.path }) },
        { label: "Move to Trash", hint: "⌘⌫", danger: true, action: () => s.remove(node.path) },
      );
    }
    setMenu({ x: e.clientX, y: e.clientY, items });
  };

  // ----- drag and drop -----

  /** The folder a drop at this event would land in, or null if it is not allowed. */
  const targetOf = (e: React.DragEvent): { dir: string; row: HTMLElement | null } | null => {
    const row = (e.target as HTMLElement).closest<HTMLElement>("[data-path]");
    const dir = !row ? ROOT : row.dataset.dir === "true" ? row.dataset.path! : dirOf(row.dataset.path!);
    return canDrop(dragged.current, dir) ? { dir, row } : null;
  };

  const onDragOver = (e: React.DragEvent) => {
    const types = e.dataTransfer.types;
    if (!types.includes("text/ledge-path") && !types.includes("Files")) return;
    const t = targetOf(e);
    if (!t) {
      e.dataTransfer.dropEffect = "none";
      if (dropDir !== null) setDropDir(null);
      return;
    }
    e.preventDefault();
    e.dataTransfer.dropEffect = dragged.current ? "move" : "copy";
    if (dropDir !== t.dir) setDropDir(t.dir);

    // Hovering a collapsed folder opens it after a moment, like Finder and Obsidian.
    const rowPath = t.row?.dataset.dir === "true" ? t.row.dataset.path! : null;
    if (hoverTimer.current?.path !== rowPath) {
      if (hoverTimer.current) clearTimeout(hoverTimer.current.timer);
      hoverTimer.current = null;
      if (rowPath && !useStore.getState().expanded.has(rowPath)) {
        hoverTimer.current = {
          path: rowPath,
          timer: window.setTimeout(() => useStore.getState().setExpanded(rowPath, true), EXPAND_DELAY),
        };
      }
    }
  };

  const onDragLeave = (e: React.DragEvent) => {
    // Only clear when the pointer actually leaves the tree, not when it crosses child elements.
    if (!containerRef.current?.contains(e.relatedTarget as Node)) clearDrag();
  };

  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    const t = targetOf(e);
    clearDrag();
    const path = e.dataTransfer.getData("text/ledge-path");
    dragged.current = null;
    if (!t) return;
    const s = useStore.getState();
    if (path) {
      s.move(path, t.dir);
      return;
    }
    // Files dragged in from Finder.
    const files = [...e.dataTransfer.files];
    const ok = files.filter((f) => IMPORTABLE.test(f.name));
    if (ok.length < files.length) s.toast("Only Markdown and text files can be imported for now.");
    if (!ok.length) return;
    try {
      const contents = await Promise.all(ok.map(async (f) => [f.name, await f.text()] as [string, string]));
      const created = await api.importFiles(t.dir, contents);
      if (t.dir) s.setExpanded(t.dir, true);
      await s.refresh();
      if (created[0]) s.openNote(created[0]);
      s.toast(`Imported ${created.length} note${created.length === 1 ? "" : "s"}`);
    } catch (err) {
      s.toast(String(err));
    }
  };

  const onDragStart = (e: React.DragEvent, node: TreeNode) => {
    dragged.current = node.path;
    e.dataTransfer.setData("text/ledge-path", node.path);
    e.dataTransfer.setData("text/plain", node.name);
    e.dataTransfer.effectAllowed = "copyMove";
    // A small, clean drag preview instead of a screenshot of the row.
    const ghost = document.createElement("div");
    ghost.className = "drag-ghost";
    ghost.textContent = node.isDir ? node.name : node.name.replace(/\.md$/i, "");
    document.body.appendChild(ghost);
    e.dataTransfer.setDragImage(ghost, 12, 14);
    setTimeout(() => ghost.remove(), 0);
  };

  // ----- keyboard -----

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (useStore.getState().renaming) return;
    const s = useStore.getState();
    const i = visible.findIndex((n) => n.path === s.selected);
    const cur = i >= 0 ? visible[i] : null;
    const select = (n: TreeNode | undefined) => n && s.set({ selected: n.path });
    switch (e.key) {
      case "ArrowDown":
        select(visible[Math.min(i + 1, visible.length - 1)] ?? visible[0]);
        break;
      case "ArrowUp":
        select(visible[Math.max(i - 1, 0)]);
        break;
      case "ArrowRight":
        if (cur?.isDir) {
          if (!expanded.has(cur.path)) s.setExpanded(cur.path, true);
          else select(cur.children?.[0]);
        }
        break;
      case "ArrowLeft":
        if (cur?.isDir && expanded.has(cur.path)) s.setExpanded(cur.path, false);
        else if (cur && dirOf(cur.path)) s.set({ selected: dirOf(cur.path) });
        break;
      case "Enter":
        if (!cur) return;
        if (cur.isDir) s.setExpanded(cur.path, !expanded.has(cur.path));
        else s.openNote(cur.path);
        break;
      case "F2":
        if (cur) s.set({ renaming: cur.path });
        break;
      case "Backspace":
      case "Delete":
        if (cur && (e.key === "Delete" || e.metaKey)) s.remove(cur.path);
        else return;
        break;
      default:
        return;
    }
    e.preventDefault();
  };

  return (
    <div
      ref={containerRef}
      className={"tree" + (dropDir === ROOT ? " drop-root" : "")}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => showMenu(e, null)}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onDragEnd={() => {
        dragged.current = null;
        clearDrag();
      }}
    >
      {tree.length === 0 && (
        <div className="tree-empty">
          This shelf is empty. Press <kbd>⌘N</kbd> to create a note, or drag Markdown files here.
        </div>
      )}
      {tree.map((n) => (
        <Row key={n.path} node={n} depth={0} dropDir={dropDir} onMenu={showMenu} onDragStart={onDragStart} />
      ))}
      {menu && <ContextMenu {...menu} onClose={() => setMenu(null)} />}
    </div>
  );
}

interface RowProps {
  node: TreeNode;
  depth: number;
  dropDir: string | null;
  onMenu: (e: React.MouseEvent, n: TreeNode) => void;
  onDragStart: (e: React.DragEvent, n: TreeNode) => void;
}

function Row({ node, depth, dropDir, onMenu, onDragStart }: RowProps) {
  const activePath = useStore((s) => s.activePath);
  const selected = useStore((s) => s.selected);
  const renaming = useStore((s) => s.renaming);
  const isOpen = useStore((s) => s.expanded.has(node.path));
  const isRenaming = renaming === node.path;
  const label = node.isDir ? node.name : node.name.replace(/\.md$/i, "");

  const row = (
    <div
      className={
        "tree-row" +
        (activePath === node.path ? " active" : "") +
        (selected === node.path ? " selected" : "")
      }
      data-path={node.path}
      data-dir={node.isDir}
      style={{ paddingLeft: 8 + depth * 16 }}
      draggable={!isRenaming}
      onDragStart={(e) => onDragStart(e, node)}
      onClick={(e) => {
        const s = useStore.getState();
        s.set({ selected: node.path });
        if (node.isDir) s.setExpanded(node.path, !isOpen);
        else s.openNote(node.path, e.metaKey && e.altKey ? "right" : e.metaKey || e.ctrlKey ? "tab" : "current");
      }}
      onContextMenu={(e) => onMenu(e, node)}
    >
      {node.isDir ? <Icon.Chevron className={"chev" + (isOpen ? " open" : "")} /> : <span className="chev-space" />}
      {isRenaming ? <RenameInput node={node} initial={label} /> : <span className="label">{label}</span>}
    </div>
  );

  if (!node.isDir) return row;
  return (
    <div className={"tree-folder" + (dropDir === node.path ? " drop-target" : "")}>
      {row}
      {isOpen && node.children && node.children.length > 0 && (
        <div className="tree-children" style={{ "--guide-left": `${15 + depth * 16}px` } as React.CSSProperties}>
          {node.children.map((c) => (
            <Row key={c.path} node={c} depth={depth + 1} dropDir={dropDir} onMenu={onMenu} onDragStart={onDragStart} />
          ))}
        </div>
      )}
    </div>
  );
}

function RenameInput({ node, initial }: { node: TreeNode; initial: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  const finish = (commit: boolean) => {
    if (done.current) return;
    done.current = true;
    const value = ref.current?.value.trim() ?? "";
    const s = useStore.getState();
    s.set({ renaming: null });
    if (commit && value && value !== initial) s.rename(node.path, value);
    // Give keyboard focus back to the tree.
    setTimeout(() => document.querySelector<HTMLElement>(".tree")?.focus(), 0);
  };
  return (
    <input
      ref={ref}
      defaultValue={initial}
      onClick={(e) => e.stopPropagation()}
      onBlur={() => finish(true)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") finish(true);
        if (e.key === "Escape") finish(false);
      }}
    />
  );
}
