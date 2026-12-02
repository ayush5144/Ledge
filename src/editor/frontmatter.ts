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
        // Only a *closed* block is frontmatter (the same rule as the Rust indexer, parse.rs).
        // An unclosed `---` on the first line is an ordinary horizontal rule, so typing `---`
        // at the top of a note no longer turns the whole note into properties.
        const input = (cx as unknown as { input: { read(from: number, to: number): string; length: number } }).input;
        const head = input.read(0, Math.min(input.length, 20000));
        if (!/^---[ \t]*\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/.test(head)) return false;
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
        cx.addElement(cx.elt("Frontmatter", start, cx.prevLineEnd(), marks));
        return true;
      },
    },
  ],
};
