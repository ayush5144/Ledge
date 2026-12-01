import { useEffect, useLayoutEffect, useRef, useState } from "react";

export type MenuItem =
  | "separator"
  | { label: string; action: () => void; danger?: boolean; hint?: string; checked?: boolean; heading?: false }
  | { heading: true; label: string };

interface Props {
  x: number;
  y: number;
  items: MenuItem[];
  onClose: () => void;
  /** Open upwards from (x, y), e.g. for menus anchored at the bottom of the window. */
  above?: boolean;
  minWidth?: number;
}

export function ContextMenu({ x, y, items, onClose, above, minWidth }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x, y, ready: false });

  // Keep the menu on screen.
  useLayoutEffect(() => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const top = above ? y - r.height : y;
    setPos({
      x: Math.max(8, Math.min(x, window.innerWidth - r.width - 8)),
      y: Math.max(8, Math.min(top, window.innerHeight - r.height - 8)),
      ready: true,
    });
  }, [x, y, above]);

  useEffect(() => {
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== "Escape") return;
      if (e instanceof MouseEvent && ref.current?.contains(e.target as Node)) return;
      onClose();
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", close);
    window.addEventListener("blur", onClose);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", close);
      window.removeEventListener("blur", onClose);
    };
  }, [onClose]);

  return (
    <div
      ref={ref}
      className="menu"
      style={{ left: pos.x, top: pos.y, minWidth, visibility: pos.ready ? "visible" : "hidden" }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {items.map((item, i) => {
        if (item === "separator") return <hr key={i} />;
        if (item.heading) return <div key={i} className="menu-heading">{item.label}</div>;
        return (
          <button
            key={i}
            className={item.danger ? "danger" : ""}
            onClick={() => {
              onClose();
              item.action();
            }}
          >
            <span className="menu-check">{item.checked ? "✓" : ""}</span>
            <span className="menu-label">{item.label}</span>
            {item.hint && <span className="menu-hint">{item.hint}</span>}
          </button>
        );
      })}
    </div>
  );
}
