// Workspace layout: a tree of splits whose leaves are panes, each holding tabs.
// Everything here is pure (no React, no store) so it is easy to test.

export type TabKind = "note" | "graph" | "trash" | "empty";

export interface Tab {
  id: string;
  kind: TabKind;
  /** Note path for kind "note". */
  path: string | null;
  /** Navigation history of this tab (note paths). */
  history: string[];
  historyIndex: number;
  pinned?: boolean;
}

export interface Pane {
  type: "pane";
  id: string;
  tabs: Tab[];
  activeTab: string;
}

export interface Split {
  type: "split";
  id: string;
  /** "row" = side by side (split right), "column" = stacked (split down). */
  dir: "row" | "column";
  children: LayoutNode[];
  /** Fractions that add up to 1, one per child. */
  sizes: number[];
}

export type LayoutNode = Pane | Split;
export type Edge = "left" | "right" | "top" | "bottom";

let counter = 0;
export const uid = (prefix: string) => `${prefix}${Date.now().toString(36)}${(counter++).toString(36)}`;

export function makeTab(kind: TabKind, path: string | null = null): Tab {
  return { id: uid("t"), kind, path, history: path ? [path] : [], historyIndex: path ? 0 : -1 };
}

export function makePane(tabs: Tab[] = [makeTab("empty")]): Pane {
  return { type: "pane", id: uid("p"), tabs, activeTab: tabs[0].id };
}

export function allPanes(node: LayoutNode): Pane[] {
  return node.type === "pane" ? [node] : node.children.flatMap(allPanes);
}

export function findPane(node: LayoutNode, id: string): Pane | null {
  return allPanes(node).find((p) => p.id === id) ?? null;
}

export function activeTabOf(pane: Pane): Tab {
  return pane.tabs.find((t) => t.id === pane.activeTab) ?? pane.tabs[0];
}

/** Find the pane containing a tab. */
export function paneOfTab(node: LayoutNode, tabId: string): Pane | null {
  return allPanes(node).find((p) => p.tabs.some((t) => t.id === tabId)) ?? null;
}

function mapNode(node: LayoutNode, fn: (p: Pane) => LayoutNode | null): LayoutNode | null {
  if (node.type === "pane") return fn(node);
  const kept: LayoutNode[] = [];
  const sizes: number[] = [];
  node.children.forEach((c, i) => {
    const next = mapNode(c, fn);
    if (next) {
      kept.push(next);
      sizes.push(node.sizes[i]);
    }
  });
  if (!kept.length) return null;
  if (kept.length === 1) return kept[0];
  return normalize({ ...node, children: kept, sizes: rescale(sizes) });
}

function rescale(sizes: number[]): number[] {
  const total = sizes.reduce((a, b) => a + b, 0) || 1;
  return sizes.map((s) => s / total);
}

/** Merge nested splits that go the same direction, so splitting right twice gives three columns. */
function normalize(split: Split): Split {
  const children: LayoutNode[] = [];
  const sizes: number[] = [];
  split.children.forEach((c, i) => {
    if (c.type === "split" && c.dir === split.dir) {
      c.children.forEach((cc, j) => {
        children.push(cc);
        sizes.push(split.sizes[i] * c.sizes[j]);
      });
    } else {
      children.push(c);
      sizes.push(split.sizes[i]);
    }
  });
  return { ...split, children, sizes };
}

/** Replace a pane using `fn`. Returning null removes the pane (and collapses its split). */
export function updatePane(root: LayoutNode, paneId: string, fn: (p: Pane) => Pane | null): LayoutNode | null {
  return mapNode(root, (p) => (p.id === paneId ? fn(p) : p));
}

export function updateTab(root: LayoutNode, tabId: string, fn: (t: Tab) => Tab): LayoutNode {
  return mapNode(root, (p) =>
    p.tabs.some((t) => t.id === tabId) ? { ...p, tabs: p.tabs.map((t) => (t.id === tabId ? fn(t) : t)) } : p,
  )!;
}

/** Put `newPane` next to `paneId` on the given edge. */
export function splitPane(root: LayoutNode, paneId: string, edge: Edge, newPane: Pane): LayoutNode {
  const dir = edge === "left" || edge === "right" ? "row" : "column";
  const before = edge === "left" || edge === "top";
  return mapNode(root, (p) => {
    if (p.id !== paneId) return p;
    const children = before ? [newPane, p] : [p, newPane];
    return { type: "split", id: uid("s"), dir, children, sizes: [0.5, 0.5] };
  })!;
}

/** Remove a tab. Its pane disappears if it becomes empty, unless it is the last pane. */
export function closeTab(root: LayoutNode, tabId: string): LayoutNode {
  const pane = paneOfTab(root, tabId);
  if (!pane) return root;
  const idx = pane.tabs.findIndex((t) => t.id === tabId);
  const tabs = pane.tabs.filter((t) => t.id !== tabId);
  if (!tabs.length) {
    if (allPanes(root).length > 1) return updatePane(root, pane.id, () => null)!;
    const empty = makeTab("empty");
    return updatePane(root, pane.id, (p) => ({ ...p, tabs: [empty], activeTab: empty.id }))!;
  }
  const activeTab = pane.activeTab === tabId ? tabs[Math.min(idx, tabs.length - 1)].id : pane.activeTab;
  return updatePane(root, pane.id, (p) => ({ ...p, tabs, activeTab }))!;
}

/** Move a tab into another pane at `index` (or to the end). */
export function moveTab(root: LayoutNode, tabId: string, toPaneId: string, index?: number): LayoutNode {
  const from = paneOfTab(root, tabId);
  if (!from) return root;
  const tab = from.tabs.find((t) => t.id === tabId)!;
  if (from.id === toPaneId) {
    const tabs = from.tabs.filter((t) => t.id !== tabId);
    const oldIdx = from.tabs.findIndex((t) => t.id === tabId);
    let i = index ?? tabs.length;
    if (index !== undefined && index > oldIdx) i -= 1;
    tabs.splice(Math.max(0, Math.min(i, tabs.length)), 0, tab);
    return updatePane(root, from.id, (p) => ({ ...p, tabs, activeTab: tabId }))!;
  }
  // Insert first, then close in the source (which may remove the source pane).
  let next = updatePane(root, toPaneId, (p) => {
    const tabs = [...p.tabs];
    tabs.splice(index ?? tabs.length, 0, tab);
    return { ...p, tabs, activeTab: tab.id };
  })!;
  const src = findPane(next, from.id)!;
  const remaining = src.tabs.filter((t) => t.id !== tabId);
  if (!remaining.length) return updatePane(next, from.id, () => null)!;
  const activeTab = src.activeTab === tabId ? remaining[Math.max(0, from.tabs.indexOf(tab) - 1)].id : src.activeTab;
  next = updatePane(next, from.id, (p) => ({ ...p, tabs: remaining, activeTab }))!;
  return next;
}

/** Drag a tab onto a pane's edge: it moves into a new pane on that side. */
export function moveTabToEdge(root: LayoutNode, tabId: string, targetPaneId: string, edge: Edge): LayoutNode {
  const from = paneOfTab(root, tabId);
  if (!from) return root;
  // Dropping a pane's only tab on its own edge would do nothing useful.
  if (from.id === targetPaneId && from.tabs.length === 1) return root;
  const tab = from.tabs.find((t) => t.id === tabId)!;
  const pane = makePane([tab]);
  let next = splitPane(root, targetPaneId, edge, pane);
  const src = findPane(next, from.id)!;
  const remaining = src.tabs.filter((t) => t.id !== tabId);
  if (!remaining.length) return updatePane(next, from.id, () => null)!;
  const activeTab = src.activeTab === tabId ? remaining[Math.max(0, from.tabs.indexOf(tab) - 1)].id : src.activeTab;
  next = updatePane(next, from.id, (p) => ({ ...p, tabs: remaining, activeTab }))!;
  return next;
}

export function setSizes(root: LayoutNode, splitId: string, sizes: number[]): LayoutNode {
  if (root.type === "pane") return root;
  if (root.id === splitId) return { ...root, sizes };
  return { ...root, children: root.children.map((c) => setSizes(c, splitId, sizes)) };
}

/** Rewrite note paths after a rename or move. */
export function remapLayout(root: LayoutNode, map: (p: string) => string): LayoutNode {
  return mapNode(root, (p) => ({
    ...p,
    tabs: p.tabs.map((t) => ({ ...t, path: t.path ? map(t.path) : null, history: t.history.map(map) })),
  }))!;
}

/**
 * Drop references to notes that no longer exist. Tabs showing a missing note go back in their
 * history if possible, otherwise they close.
 */
export function pruneLayout(root: LayoutNode, exists: (path: string) => boolean): LayoutNode {
  let next = root;
  for (const pane of allPanes(root)) {
    for (const tab of pane.tabs) {
      if (tab.kind !== "note") continue;
      const history = tab.history.filter(exists);
      if (tab.path && exists(tab.path)) {
        if (history.length !== tab.history.length) {
          next = updateTab(next, tab.id, (t) => ({ ...t, history, historyIndex: history.indexOf(t.path!) }));
        }
        continue;
      }
      if (history.length) {
        const path = history[history.length - 1];
        next = updateTab(next, tab.id, (t) => ({ ...t, path, history, historyIndex: history.length - 1 }));
      } else {
        next = closeTab(next, tab.id);
      }
    }
  }
  return next;
}

/** Make sure a layout loaded from storage has the shape we expect. */
export function isValidLayout(n: unknown): n is LayoutNode {
  if (!n || typeof n !== "object") return false;
  const node = n as LayoutNode;
  if (node.type === "pane") return Array.isArray(node.tabs) && node.tabs.length > 0 && typeof node.activeTab === "string";
  if (node.type === "split")
    return (
      Array.isArray(node.children) &&
      node.children.length > 1 &&
      Array.isArray(node.sizes) &&
      node.sizes.length === node.children.length &&
      node.children.every(isValidLayout)
    );
  return false;
}
