// Obsidian-style callouts: a blockquote whose first line is `> [!type] Optional title`.
import { WidgetType } from "@codemirror/view";

export const CALLOUT_RE = /^(\s*>\s?)\[!([A-Za-z-]+)\]([+-]?)[ \t]*(.*)$/;

interface CalloutStyle {
  /** "r, g, b" so CSS can use it with different alphas. */
  rgb: string;
  icon: string; // SVG path data (24x24, stroked)
}

const ICONS = {
  pencil: "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z",
  info: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-4M12 8h.01",
  clipboard: "M9 2h6v4H9zM16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2",
  check: "M20 6 9 17l-5-5",
  todo: "M22 11.1V12a10 10 0 1 1-5.9-9.1M22 4 12 14l-3-3",
  flame: "M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4.1 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3a2.5 2.5 0 0 0 2.5 2.5z",
  help: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01",
  warning: "M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01",
  x: "M18 6 6 18M6 6l12 12",
  zap: "M13 2 3 14h9l-1 8 10-12h-9l1-8z",
  bug: "M9 7.1V6a3 3 0 1 1 6 0v1.1M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6zM12 20v-9M6 13H2M22 13h-4",
  list: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
  quote: "M3 21c3 0 7-1 7-8V5H3v7h4c0 3-1 4-4 4zM14 21c3 0 7-1 7-8V5h-7v7h4c0 3-1 4-4 4z",
};

const BLUE = "68, 138, 255";
const TEAL = "0, 191, 188";
const GREEN = "8, 185, 78";
const ORANGE = "236, 117, 0";
const RED = "233, 49, 71";
const PURPLE = "120, 82, 238";
const GREY = "158, 158, 158";

// Same types and aliases as Obsidian.
const TYPES: Record<string, CalloutStyle> = {
  note: { rgb: BLUE, icon: ICONS.pencil },
  abstract: { rgb: TEAL, icon: ICONS.clipboard },
  summary: { rgb: TEAL, icon: ICONS.clipboard },
  tldr: { rgb: TEAL, icon: ICONS.clipboard },
  info: { rgb: BLUE, icon: ICONS.info },
  todo: { rgb: BLUE, icon: ICONS.todo },
  tip: { rgb: TEAL, icon: ICONS.flame },
  hint: { rgb: TEAL, icon: ICONS.flame },
  important: { rgb: TEAL, icon: ICONS.flame },
  success: { rgb: GREEN, icon: ICONS.check },
  check: { rgb: GREEN, icon: ICONS.check },
  done: { rgb: GREEN, icon: ICONS.check },
  question: { rgb: ORANGE, icon: ICONS.help },
  help: { rgb: ORANGE, icon: ICONS.help },
  faq: { rgb: ORANGE, icon: ICONS.help },
  warning: { rgb: ORANGE, icon: ICONS.warning },
  caution: { rgb: ORANGE, icon: ICONS.warning },
  attention: { rgb: ORANGE, icon: ICONS.warning },
  failure: { rgb: RED, icon: ICONS.x },
  fail: { rgb: RED, icon: ICONS.x },
  missing: { rgb: RED, icon: ICONS.x },
  danger: { rgb: RED, icon: ICONS.zap },
  error: { rgb: RED, icon: ICONS.zap },
  bug: { rgb: RED, icon: ICONS.bug },
  example: { rgb: PURPLE, icon: ICONS.list },
  quote: { rgb: GREY, icon: ICONS.quote },
  cite: { rgb: GREY, icon: ICONS.quote },
};

/** Unknown types look like `note`, as in Obsidian. */
export function calloutStyle(type: string): CalloutStyle {
  return TYPES[type.toLowerCase()] ?? TYPES.note;
}

/** Icon (and the type name when there is no title) shown in place of `[!type]`. */
export class CalloutHeadWidget extends WidgetType {
  constructor(readonly type: string, readonly label: string | null) {
    super();
  }
  eq(other: CalloutHeadWidget) {
    return other.type === this.type && other.label === this.label;
  }
  toDOM() {
    const span = document.createElement("span");
    span.className = "cm-callout-head";
    const style = calloutStyle(this.type);
    span.innerHTML =
      `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" ` +
      `stroke-linecap="round" stroke-linejoin="round"><path d="${style.icon}"/></svg>`;
    if (this.label) {
      const text = document.createElement("span");
      text.className = "cm-callout-default-title";
      text.textContent = this.label;
      span.appendChild(text);
    }
    return span;
  }
  ignoreEvent() {
    return false;
  }
}
