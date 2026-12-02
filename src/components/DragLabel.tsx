import { useEffect } from "react";
import { create } from "zustand";
import { Icon } from "./Icons";

/**
 * A label that follows the cursor while dragging notes, folders or tabs, saying what a drop will do
 * (like Obsidian's "Move into …"). The browser's own drag image can't change mid-drag, so it is
 * hidden (see `hideNativeDragImage`) and this label is drawn instead.
 */
interface DragState {
  active: boolean;
  name: string;
  kind: "note" | "folder" | "tab";
  action: string | null;
  x: number;
  y: number;
}

export const useDrag = create<DragState>(() => ({ active: false, name: "", kind: "note", action: null, x: 0, y: 0 }));

export function startDragLabel(e: React.DragEvent, name: string, kind: DragState["kind"]) {
  hideNativeDragImage(e);
  useDrag.setState({ active: true, name, kind, action: null, x: e.clientX, y: e.clientY });
}

/** Set what dropping here would do; null hides the second line. */
export function setDragAction(action: string | null) {
  if (useDrag.getState().action !== action) useDrag.setState({ action });
}

export function endDragLabel() {
  useDrag.setState({ active: false, action: null });
}

let blank: HTMLElement | null = null;
function hideNativeDragImage(e: React.DragEvent) {
  if (!blank) {
    blank = document.createElement("div");
    blank.style.cssText = "position:fixed;top:-10px;left:-10px;width:1px;height:1px;opacity:0;";
    document.body.appendChild(blank);
  }
  e.dataTransfer.setDragImage(blank, 0, 0);
}

export function DragLabel() {
  const { active, name, kind, action, x, y } = useDrag();

  useEffect(() => {
    if (!active) return;
    let frame = 0;
    const move = (e: DragEvent) => {
      if (frame) return;
      const { clientX, clientY } = e;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (clientX || clientY) useDrag.setState({ x: clientX, y: clientY });
      });
    };
    const end = () => endDragLabel();
    document.addEventListener("dragover", move, true);
    document.addEventListener("dragend", end, true);
    document.addEventListener("drop", end, true);
    return () => {
      document.removeEventListener("dragover", move, true);
      document.removeEventListener("dragend", end, true);
      document.removeEventListener("drop", end, true);
      cancelAnimationFrame(frame);
    };
  }, [active]);

  if (!active) return null;
  const KindIcon = kind === "folder" ? Icon.Files : Icon.File;
  return (
    <div className="drag-label" style={{ transform: `translate(${x + 14}px, ${y + 16}px)` }}>
      <div className="drag-label-name">
        <KindIcon />
        <span>{name}</span>
      </div>
      {action && <div className="drag-label-action">{action}</div>}
    </div>
  );
}
