// Teach the Markdown parser about YAML frontmatter at the very top of a note,
// so `---` fences are not read as horizontal rules or setext headings.
import type { MarkdownConfig } from "@lezer/markdown";

export const Frontmatter: MarkdownConfig = {
  defineNodes: [{ name: "Frontmatter", block: true }, { name: "FrontmatterMark" }],
  parseBlock: [
    {
      name: "Frontmatter",
      before: "HorizontalRule",
      parse(cx, line) {
        if (cx.lineStart !== 0 || line.text.trimEnd() !== "---") return false;
        const start = cx.lineStart;
        const marks = [cx.elt("FrontmatterMark", start, start + 3)];
        while (cx.nextLine()) {
          const t = line.text.trimEnd();
          if (t === "---" || t === "...") {
            const end = cx.lineStart + line.text.length;
            marks.push(cx.elt("FrontmatterMark", cx.lineStart, end));
            cx.nextLine();
            cx.addElement(cx.elt("Frontmatter", start, end, marks));
            return true;
          }
        }
        // Unclosed: treat the rest as frontmatter (matches what is on screen while typing it).
        cx.addElement(cx.elt("Frontmatter", start, cx.prevLineEnd(), marks));
        return true;
      },
    },
  ],
};
