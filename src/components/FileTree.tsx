import { useEffect, useRef, useState } from "react";
import { dirOf, TreeNode } from "../api";
import { useStore } from "../store";
import { ContextMenu, MenuItem } from "./ContextMenu";
import { Icon } from "./Icons";

const EXPANDED_KEY = (root: string) => `ledge:expanded:${root}`;

export function FileTree() {
  const tree = useStore((s) => s.tree);
  const vault = useStore((s) => s.vault)!;
  const activePath = useStore((s) => s.activePath);
  const { newNote, newFolder, move } = useStore.getState();
  const [expanded, setExpanded] = useState<Set<string>>(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem(EXPANDED_KEY(vault.root)) ?? "[]"));
    } catch {
      return new Set();
    }
  });
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);

  useEffect(() => {
    localStorage.setItem(EXPANDED_KEY(vault.root), JSON.stringify([...expanded]));
  }, [expanded, vault.root]);

  // Reveal the active note's folders.
  useEffect(() => {
    if (!activePath) return;
    const parts = activePath.split("/");
    if (parts.length < 2) return;
    setExpanded((prev) => {
      const next = new Set(prev);
      let changed = false;
      for (let i = 1; i < parts.length; i++) {
        const p = parts.slice(0, i).join("/");
        if (!next.has(p)) {
          next.add(p);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [activePath]);

  const toggle = (path: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });

  const expand = (path: string) => setExpanded((prev) => new Set(prev).add(path));

  const showMenu = (e: React.MouseEvent, node: TreeNode | null) => {
    e.preventDefault();
    e.stopPropagation();
    const s = useStore.getState();
    const dir = node ? (node.isDir ? node.path : dirOf(node.path)) : "";
    const items: MenuItem[] = [
      { label: "New note", action: () => { if (node?.isDir) expand(node.path); newNote(dir); } },
      { label: "New folder", action: () => { if (node?.isDir) expand(node.path); newFolder(dir); } },
    ];
    if (node) {
      items.push(
        "separator",
        { label: "Rename", action: () => s.set({ renaming: node.path }) },
        { label: "Delete", danger: true, action: () => s.remove(node.path) },
      );
    }
    setMenu({ x: e.clientX, y: e.clientY, items });
  };

  const onDrop = (e: React.DragEvent, dir: string) => {
    e.preventDefault();
    setDropTarget(null);
    const path = e.dataTransfer.getData("text/ledge-path");
    if (path && dirOf(path) !== dir) {
      if (dir) expand(dir);
      move(path, dir);
    }
  };

  return (
    <div
      className="tree"
      style={{ minHeight: "100%" }}
      onContextMenu={(e) => showMenu(e, null)}
      onDragOver={(e) => {
        e.preventDefault();
        setDropTarget("");
      }}
      onDragLeave={() => setDropTarget(null)}
      onDrop={(e) => onDrop(e, "")}
    >
      {tree.length === 0 && (
        <div className="tree-empty">
          This vault is empty. Press <kbd>⌘N</kbd> to create your first note.
        </div>
      )}
      {tree.map((n) => (
        <Row
          key={n.path}
          node={n}
          depth={0}
          expanded={expanded}
          toggle={toggle}
          onMenu={showMenu}
          dropTarget={dropTarget}
          setDropTarget={setDropTarget}
          onDrop={onDrop}
        />
      ))}
      {menu && <ContextMenu {...menu} onClose={() => setMenu(null)} />}
    </div>
  );
}

interface RowProps {
  node: TreeNode;
  depth: number;
  expanded: Set<string>;
  toggle: (p: string) => void;
  onMenu: (e: React.MouseEvent, n: TreeNode) => void;
  dropTarget: string | null;
  setDropTarget: (p: string | null) => void;
  onDrop: (e: React.DragEvent, dir: string) => void;
}

function Row({ node, depth, expanded, toggle, onMenu, dropTarget, setDropTarget, onDrop }: RowProps) {
  const activePath = useStore((s) => s.activePath);
  const renaming = useStore((s) => s.renaming);
  const isOpen = expanded.has(node.path);
  const isRenaming = renaming === node.path;
  const label = node.isDir ? node.name : node.name.replace(/\.md$/i, "");

  return (
    <>
      <div
        className={
          "tree-row" +
          (activePath === node.path ? " active" : "") +
          (node.isDir && dropTarget === node.path ? " drop-target" : "")
        }
        style={{ paddingLeft: 6 + depth * 14 }}
        draggable={!isRenaming}
        onDragStart={(e) => {
          e.dataTransfer.setData("text/ledge-path", node.path);
          e.dataTransfer.effectAllowed = "move";
        }}
        onDragOver={(e) => {
          if (!node.isDir) return;
          e.preventDefault();
          e.stopPropagation();
          setDropTarget(node.path);
        }}
        onDrop={(e) => {
          if (!node.isDir) return;
          e.stopPropagation();
          onDrop(e, node.path);
        }}
        onClick={() => (node.isDir ? toggle(node.path) : useStore.getState().openNote(node.path))}
        onContextMenu={(e) => onMenu(e, node)}
      >
        {node.isDir ? <Icon.Chevron className={"chev" + (isOpen ? " open" : "")} /> : <span style={{ width: 16 }} />}
        {isRenaming ? <RenameInput node={node} initial={label} /> : <span className="label">{label}</span>}
      </div>
      {node.isDir &&
        isOpen &&
        node.children?.map((c) => (
          <Row
            key={c.path}
            node={c}
            depth={depth + 1}
            expanded={expanded}
            toggle={toggle}
            onMenu={onMenu}
            dropTarget={dropTarget}
            setDropTarget={setDropTarget}
            onDrop={onDrop}
          />
        ))}
    </>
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
  };
  return (
    <input
      ref={ref}
      defaultValue={initial}
      onClick={(e) => e.stopPropagation()}
      onBlur={() => finish(true)}
      onKeyDown={(e) => {
        if (e.key === "Enter") finish(true);
        if (e.key === "Escape") finish(false);
      }}
    />
  );
}
