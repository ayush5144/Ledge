import { useRef, useState } from "react";
import { titleOf } from "../api";
import { activeTabOf, Edge, LayoutNode, Pane, Split, Tab } from "../layout";
import { useStore } from "../store";
import { ContextMenu, MenuItem } from "./ContextMenu";
import { EditorPane } from "./EditorPane";
import { GraphView } from "./GraphView";
import { setDragAction, startDragLabel } from "./DragLabel";
import { Icon } from "./Icons";
import { TrashView } from "./TrashView";

const TAB_MIME = "text/ledge-tab";
const PATH_MIME = "text/ledge-path";

interface Position {
  top: boolean;
  left: boolean;
  right: boolean;
}

/** Renders the layout tree: splits with draggable dividers, and panes. */
export function LayoutView({ node, pos = { top: true, left: true, right: true } }: { node: LayoutNode; pos?: Position }) {
  if (node.type === "pane") return <PaneView pane={node} pos={pos} />;
  return <SplitView split={node} pos={pos} />;
}

function SplitView({ split, pos }: { split: Split; pos: Position }) {
  const ref = useRef<HTMLDivElement>(null);
  const row = split.dir === "row";
  const last = split.children.length - 1;

  const startResize = (i: number) => (e: React.MouseEvent) => {
    e.preventDefault();
    const rect = ref.current!.getBoundingClientRect();
    const total = row ? rect.width : rect.height;
    const start = row ? e.clientX : e.clientY;
    const initial = [...split.sizes];
    const min = 160 / total;
    document.body.classList.add(row ? "resizing-col" : "resizing-row");
    const move = (ev: MouseEvent) => {
      const delta = ((row ? ev.clientX : ev.clientY) - start) / total;
      const pair = initial[i] + initial[i + 1];
      const a = Math.min(pair - min, Math.max(min, initial[i] + delta));
      const sizes = [...initial];
      sizes[i] = a;
      sizes[i + 1] = pair - a;
      useStore.getState().setSizes(split.id, sizes);
    };
    const up = () => {
      document.body.classList.remove("resizing-col", "resizing-row");
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  };

  return (
    <div ref={ref} className={"split " + split.dir}>
      {split.children.map((child, i) => (
        <div key={child.id} className="split-cell" style={{ flexGrow: split.sizes[i], flexBasis: 0 }}>
          <LayoutView
            node={child}
            pos={{
              top: pos.top && (row || i === 0),
              left: pos.left && (!row || i === 0),
              right: pos.right && (!row || i === last),
            }}
          />
          {i < last && <div className={"divider " + split.dir} onMouseDown={startResize(i)} />}
        </div>
      ))}
    </div>
  );
}

function tabTitle(tab: Tab) {
  if (tab.kind === "graph") return "Graph view";
  if (tab.kind === "trash") return "Trash";
  if (tab.kind === "empty" || !tab.path) return "New tab";
  return titleOf(tab.path);
}

function PaneView({ pane, pos }: { pane: Pane; pos: Position }) {
  const isActive = useStore((s) => s.activePaneId === pane.id);
  const multiple = useStore((s) => s.layout.type === "split");
  const tab = activeTabOf(pane);
  const [zone, setZone] = useState<Edge | "center" | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  const zoneOf = (e: React.DragEvent): Edge | "center" => {
    const r = contentRef.current!.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    const d = { left: x, right: 1 - x, top: y, bottom: 1 - y };
    const [edge, dist] = (Object.entries(d) as [Edge, number][]).sort((a, b) => a[1] - b[1])[0];
    return dist < 0.22 ? edge : "center";
  };

  // Capture phase, so edge drops are handled here before the editor inserts a link.
  const onDragOverCapture = (e: React.DragEvent) => {
    const types = e.dataTransfer.types;
    const isTab = types.includes(TAB_MIME);
    const isNote = types.includes(PATH_MIME);
    if (!isTab && !isNote) return;
    const z = zoneOf(e);
    if (isNote && z === "center") {
      // Let the editor handle it (inserts a [[link]]).
      if (zone) setZone(null);
      setDragAction(tab.kind === "note" ? "Insert a link here" : null);
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
    if (z !== zone) setZone(z);
    setDragAction(
      z === "center" ? "Move to this pane" : z === "left" ? "Split left" : z === "right" ? "Split right" : z === "top" ? "Split up" : "Split down",
    );
  };

  const onDropCapture = (e: React.DragEvent) => {
    const z = zone;
    setZone(null);
    if (!z) return;
    const s = useStore.getState();
    const tabId = e.dataTransfer.getData(TAB_MIME);
    const path = e.dataTransfer.getData(PATH_MIME);
    e.preventDefault();
    e.stopPropagation();
    if (tabId) {
      if (z === "center") s.moveTab(tabId, pane.id);
      else s.dropTabOnEdge(tabId, pane.id, z);
    } else if (path && /\.md$/i.test(path) && z !== "center") {
      s.dropNoteOnEdge(path, pane.id, z);
    }
  };

  return (
    <div
      className={"pane" + (isActive && multiple ? " active" : "")}
      onMouseDownCapture={() => useStore.getState().focusPane(pane.id)}
    >
      <TabBar pane={pane} pos={pos} />
      <PaneHeader pane={pane} tab={tab} />
      <div
        ref={contentRef}
        className="pane-content"
        onDragOverCapture={onDragOverCapture}
        onDragLeave={(e) => {
          if (!contentRef.current?.contains(e.relatedTarget as Node)) setZone(null);
        }}
        onDropCapture={onDropCapture}
      >
        {tab.kind === "note" && tab.path ? (
          <EditorPane paneId={pane.id} path={tab.path} />
        ) : tab.kind === "graph" ? (
          <GraphView />
        ) : tab.kind === "trash" ? (
          <TrashView />
        ) : (
          <EmptyTab />
        )}
        {zone && <div className={"drop-zone " + zone} />}
      </div>
    </div>
  );
}

function TabBar({ pane, pos }: { pane: Pane; pos: Position }) {
  const leftOpen = useStore((s) => s.leftOpen);
  const rightOpen = useStore((s) => s.rightOpen);
  const [indicator, setIndicator] = useState<number | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const showLeftToggle = pos.top && pos.left && !leftOpen;
  const showRightToggle = pos.top && pos.right && !rightOpen;

  /** Index a dropped tab would be inserted at, from the pointer position. */
  const indexAt = (clientX: number) => {
    const tabs = [...(stripRef.current?.querySelectorAll<HTMLElement>(".tab") ?? [])];
    const i = tabs.findIndex((t) => {
      const r = t.getBoundingClientRect();
      return clientX < r.left + r.width / 2;
    });
    return i < 0 ? tabs.length : i;
  };

  const tabMenu = (e: React.MouseEvent, t: Tab) => {
    e.preventDefault();
    const s = useStore.getState();
    const items: MenuItem[] = [
      { label: "Split right", hint: "⌘\\", action: () => s.split("right", t.id) },
      { label: "Split down", hint: "⌘⇧\\", action: () => s.split("bottom", t.id) },
      "separator",
      { label: t.pinned ? "Unpin" : "Pin", action: () => s.togglePin(t.id) },
      { label: "Close", hint: "⌘W", action: () => s.closeTab(t.id) },
      { label: "Close others", action: () => s.closeOtherTabs(t.id) },
    ];
    if (t.kind === "note" && t.path) items.push("separator", { label: "Reveal in file tree", action: () => s.reveal(t.path!) });
    setMenu({ x: e.clientX, y: e.clientY, items });
  };

  return (
    <div
      className={"tabbar" + (showLeftToggle ? " traffic-pad" : "")}
      data-tauri-drag-region={pos.top ? true : undefined}
      onDragOver={(e) => {
        const types = e.dataTransfer.types;
        if (!types.includes(TAB_MIME) && !types.includes(PATH_MIME)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = types.includes(TAB_MIME) ? "move" : "copy";
        setIndicator(indexAt(e.clientX));
        setDragAction(types.includes(TAB_MIME) ? "Move tab here" : "Open in a new tab");
      }}
      onDragLeave={(e) => {
        if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setIndicator(null);
      }}
      onDrop={(e) => {
        e.preventDefault();
        const index = indexAt(e.clientX);
        setIndicator(null);
        const s = useStore.getState();
        const tabId = e.dataTransfer.getData(TAB_MIME);
        const path = e.dataTransfer.getData(PATH_MIME);
        if (tabId) s.moveTab(tabId, pane.id, index);
        else if (path && /\.md$/i.test(path)) {
          s.focusPane(pane.id);
          s.openNote(path, "tab");
        }
      }}
    >
      {showLeftToggle && (
        <button className="icon-btn" title="Show sidebar (⌘⌥[)" onClick={() => useStore.getState().set({ leftOpen: true })}>
          <Icon.SidebarLeft />
        </button>
      )}
      <div className="tabs" ref={stripRef} data-tauri-drag-region={pos.top ? true : undefined}>
        {pane.tabs.map((t, i) => (
          <div
            key={t.id}
            className={
              "tab" +
              (t.id === pane.activeTab ? " on" : "") +
              (t.pinned ? " pinned" : "") +
              (indicator === i ? " insert-before" : "") +
              (indicator === pane.tabs.length && i === pane.tabs.length - 1 ? " insert-after" : "")
            }
            draggable
            title={t.path ?? tabTitle(t)}
            onDragStart={(e) => {
              startDragLabel(e, tabTitle(t), "tab");
              e.dataTransfer.setData(TAB_MIME, t.id);
              if (t.path) e.dataTransfer.setData(PATH_MIME, t.path);
              e.dataTransfer.effectAllowed = "move";
            }}
            onDragEnd={() => setIndicator(null)}
            onMouseDown={(e) => {
              if (e.button === 1) {
                e.preventDefault();
                useStore.getState().closeTab(t.id);
              }
            }}
            onClick={() => useStore.getState().activateTab(t.id)}
            onContextMenu={(e) => tabMenu(e, t)}
          >
            {t.kind === "graph" && <Icon.Graph className="tab-icon" />}
            {t.kind === "trash" && <Icon.Trash className="tab-icon" />}
            <span className="tab-title">{tabTitle(t)}</span>
            {t.pinned ? (
              <Icon.Pin className="tab-pin" />
            ) : (
              <button
                className="tab-close"
                title="Close (⌘W)"
                onClick={(e) => {
                  e.stopPropagation();
                  useStore.getState().closeTab(t.id);
                }}
              >
                <Icon.Close />
              </button>
            )}
          </div>
        ))}
        <button className="icon-btn tab-new" title="New tab (⌘T)" onClick={() => useStore.getState().newTab(pane.id)}>
          <Icon.Plus />
        </button>
        <div className="tabbar-fill" data-tauri-drag-region={pos.top ? true : undefined} />
      </div>
      {showRightToggle && (
        <button className="icon-btn" title="Show right panel (⌘⌥])" onClick={() => useStore.getState().set({ rightOpen: true })}>
          <Icon.SidebarRight />
        </button>
      )}
      {menu && <ContextMenu {...menu} onClose={() => setMenu(null)} />}
    </div>
  );
}

function PaneHeader({ pane, tab }: { pane: Pane; tab: Tab }) {
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null);
  const s = useStore.getState();
  const parts = tab.kind === "note" && tab.path ? tab.path.replace(/\.md$/i, "").split("/") : null;

  const openMore = (e: React.MouseEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const items: MenuItem[] = [
      { label: "Split right", hint: "⌘\\", action: () => s.split("right", tab.id) },
      { label: "Split down", hint: "⌘⇧\\", action: () => s.split("bottom", tab.id) },
      "separator",
      { label: "New tab", hint: "⌘T", action: () => s.newTab(pane.id) },
      { label: "Close tab", hint: "⌘W", action: () => s.closeTab(tab.id) },
    ];
    if (tab.kind === "note" && tab.path) {
      const path = tab.path;
      items.push(
        "separator",
        { label: "Reveal in file tree", action: () => s.reveal(path) },
        { label: "Move to Trash", danger: true, action: () => s.remove(path) },
      );
    }
    setMenu({ x: r.right - 220, y: r.bottom + 4, items });
  };

  return (
    <div className="pane-header">
      <button
        className="icon-btn"
        title="Back (⌘⌥←)"
        disabled={tab.historyIndex <= 0}
        onClick={() => {
          s.focusPane(pane.id);
          s.back();
        }}
      >
        <Icon.Back />
      </button>
      <button
        className="icon-btn"
        title="Forward (⌘⌥→)"
        disabled={tab.historyIndex >= tab.history.length - 1}
        onClick={() => {
          s.focusPane(pane.id);
          s.forward();
        }}
      >
        <Icon.Forward />
      </button>
      <div className="crumbs">
        {tab.kind === "graph" || tab.kind === "trash" ? (
          <b>{tab.kind === "graph" ? "Graph view" : "Trash"}</b>
        ) : parts ? (
          <>
            {parts.slice(0, -1).map((p, i) => (
              <span key={i}>
                <button className="crumb" title="Show in file tree" onClick={() => s.reveal(parts.slice(0, i + 1).join("/"))}>
                  {p}
                </button>
                <span className="crumb-sep">/</span>
              </span>
            ))}
            <b>{parts[parts.length - 1]}</b>
          </>
        ) : null}
      </div>
      <button className={"icon-btn" + (menu ? " active" : "")} title="More options" onClick={openMore}>
        <Icon.More />
      </button>
      {menu && <ContextMenu {...menu} onClose={() => setMenu(null)} minWidth={220} />}
    </div>
  );
}

function EmptyTab() {
  const recent = useStore((s) => s.recent);
  const notes = useStore((s) => s.notes);
  const existing = recent.filter((p) => notes.some((n) => n.path === p)).slice(0, 6);
  const s = useStore.getState();
  return (
    <div className="empty-state">
      <div className="empty-actions">
        <button onClick={() => s.newNote()}>
          Create a note <kbd>⌘N</kbd>
        </button>
        <button onClick={() => s.set({ switcherOpen: true })}>
          Open a note <kbd>⌘O</kbd>
        </button>
        <button onClick={() => s.toggleGraph()}>
          Open graph view <kbd>⌘G</kbd>
        </button>
        <button onClick={() => s.closeTab()}>
          Close tab <kbd>⌘W</kbd>
        </button>
      </div>
      {existing.length > 0 && (
        <div className="empty-recent">
          <div className="panel-heading">Recent</div>
          {existing.map((p) => (
            <button key={p} onClick={() => s.openNote(p)}>
              {titleOf(p)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
