import { describe, expect, it } from "vitest";
import {
  allPanes,
  closeTab,
  makePane,
  makeTab,
  moveTab,
  moveTabToEdge,
  pruneLayout,
  remapLayout,
  Split,
  splitPane,
} from "./layout";

const note = (p: string) => makeTab("note", p);

describe("layout", () => {
  it("splits right twice into three equal-ish columns (flattened)", () => {
    const a = makePane([note("a.md")]);
    let root = splitPane(a, a.id, "right", makePane([note("b.md")]));
    const b = allPanes(root)[1];
    root = splitPane(root, b.id, "right", makePane([note("c.md")]));
    expect(root.type).toBe("split");
    const s = root as Split;
    expect(s.dir).toBe("row");
    expect(s.children).toHaveLength(3);
    expect(s.sizes.reduce((x, y) => x + y)).toBeCloseTo(1);
  });

  it("split down inside a row creates a nested column", () => {
    const a = makePane([note("a.md")]);
    let root = splitPane(a, a.id, "right", makePane([note("b.md")]));
    const b = allPanes(root)[1];
    root = splitPane(root, b.id, "bottom", makePane([note("c.md")]));
    const s = root as Split;
    expect(s.children[1].type).toBe("split");
    expect((s.children[1] as Split).dir).toBe("column");
  });

  it("closing the last tab of a pane removes the pane and collapses the split", () => {
    const a = makePane([note("a.md")]);
    const bTab = note("b.md");
    const root = splitPane(a, a.id, "right", makePane([bTab]));
    const next = closeTab(root, bTab.id);
    expect(next.type).toBe("pane");
    expect(allPanes(next)).toHaveLength(1);
  });

  it("closing the only tab of the only pane leaves an empty tab", () => {
    const t = note("a.md");
    const root = closeTab(makePane([t]), t.id);
    expect(allPanes(root)[0].tabs[0].kind).toBe("empty");
  });

  it("moves a tab between panes and removes an emptied pane", () => {
    const t1 = note("a.md");
    const t2 = note("b.md");
    const a = makePane([t1]);
    const root = splitPane(a, a.id, "right", makePane([t2]));
    const next = moveTab(root, t2.id, a.id);
    expect(next.type).toBe("pane");
    expect(allPanes(next)[0].tabs.map((t) => t.path)).toEqual(["a.md", "b.md"]);
  });

  it("reorders tabs within a pane", () => {
    const [x, y, z] = [note("x.md"), note("y.md"), note("z.md")];
    const p = makePane([x, y, z]);
    const next = moveTab(p, x.id, p.id, 3);
    expect(allPanes(next)[0].tabs.map((t) => t.path)).toEqual(["y.md", "z.md", "x.md"]);
  });

  it("dragging a tab to an edge splits", () => {
    const [x, y] = [note("x.md"), note("y.md")];
    const p = makePane([x, y]);
    const next = moveTabToEdge(p, y.id, p.id, "left") as Split;
    expect(next.dir).toBe("row");
    expect((next.children[0] as ReturnType<typeof makePane>).tabs[0].path).toBe("y.md");
    // A pane's only tab dropped on its own edge does nothing.
    const single = makePane([note("q.md")]);
    expect(moveTabToEdge(single, single.tabs[0].id, single.id, "right")).toBe(single);
  });

  it("remaps paths and prunes deleted notes", () => {
    const t = note("old/a.md");
    t.history = ["b.md", "old/a.md"];
    t.historyIndex = 1;
    let root = remapLayout(makePane([t]), (p) => p.replace(/^old\//, "new/"));
    expect(allPanes(root)[0].tabs[0].path).toBe("new/a.md");
    root = pruneLayout(root, (p) => p !== "new/a.md");
    expect(allPanes(root)[0].tabs[0].path).toBe("b.md");
  });
});
