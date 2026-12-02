// Browser-only mock of the Rust backend, used when the UI runs outside Tauri
// (`pnpm dev` in a normal browser). It serves sample-vault/ from memory so the UI
// can be developed and tested without the desktop shell. Never bundled into the app's runtime path.

const files = import.meta.glob("../../sample-vault/**/*.md", { query: "?raw", import: "default", eager: true }) as Record<
  string,
  string
>;

const notes = new Map<string, { content: string; mtime: number }>();
for (const [k, v] of Object.entries(files)) notes.set(k.replace("../../sample-vault/", ""), { content: v, mtime: Date.now() });
const folders = new Set<string>();

const title = (p: string) => p.split("/").pop()!.replace(/\.md$/, "");
const WIKI = /!?\[\[([^\[\]\|#\^\n]+)[^\]\n]*\]\]/g;

function resolve(target: string): string | null {
  const t = target.toLowerCase().replace(/\.md$/, "");
  const all = [...notes.keys()].sort((a, b) => a.length - b.length);
  return (
    all.find((p) => p.toLowerCase().replace(/\.md$/, "") === t) ??
    all.find((p) => title(p).toLowerCase() === t) ??
    all.find((p) => p.toLowerCase().replace(/\.md$/, "").endsWith("/" + t)) ??
    null
  );
}

function stripCode(s: string) {
  return s.replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "");
}

function linksOf(content: string) {
  return [...stripCode(content).matchAll(WIKI)].map((m) => m[1].trim());
}

function tree() {
  type Node = { name: string; path: string; isDir: boolean; modified: number; created: number; children?: Node[] };
  const root: Node[] = [];
  const dirs = new Map<string, Node[]>([["", root]]);
  const ensure = (dir: string): Node[] => {
    if (dirs.has(dir)) return dirs.get(dir)!;
    const parent = dir.includes("/") ? dir.slice(0, dir.lastIndexOf("/")) : "";
    const node: Node = { name: dir.split("/").pop()!, path: dir, isDir: true, modified: 0, created: 0, children: [] };
    ensure(parent).push(node);
    dirs.set(dir, node.children!);
    return node.children!;
  };
  for (const f of folders) ensure(f);
  for (const p of notes.keys()) {
    const dir = p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "";
    const n = notes.get(p)!;
    ensure(dir).push({ name: p.split("/").pop()!, path: p, isDir: false, modified: n.mtime, created: n.mtime });
  }
  const sort = (ns: Node[]) => {
    ns.sort((a, b) => Number(b.isDir) - Number(a.isDir) || a.name.localeCompare(b.name));
    ns.forEach((n) => n.children && sort(n.children));
  };
  sort(root);
  return root;
}

const listeners = new Map<number, (e: unknown) => void>();
let callbackId = 0;
function emit(event: string, payload: unknown) {
  for (const cb of listeners.values()) cb({ event, payload, id: 0 });
}

const trash: { item: Record<string, unknown> & { id: string; originalPath: string; isDir: boolean }; moved: [string, { content: string; mtime: number }][] }[] = [];
let settings: Record<string, unknown> = JSON.parse(localStorage.getItem("mock:settings") ?? "{}");

const handlers: Record<string, (a: any) => unknown> = {
  get_settings: () => settings,
  save_settings: ({ settings: next }) => {
    settings = next;
    localStorage.setItem("mock:settings", JSON.stringify(next));
  },
  create_shelf: ({ parent, name }) => `${parent}/${name}`,
  forget_recent: () => null,
  import_files: ({ dir, files }) =>
    (files as [string, string][]).map(([name, content]) => {
      const p = `${dir ? dir + "/" : ""}${name.replace(/\.[^.]+$/, "")}.md`;
      notes.set(p, { content, mtime: Date.now() });
      return p;
    }),
  restore_note: ({ path, content }) => {
    notes.set(path, { content, mtime: Date.now() });
  },
  "plugin:path|resolve_directory": () => "/Users/me/Documents",
  recent_vaults: () => ["/mock/sample-vault"],
  open_vault: () => ({ root: "/mock/sample-vault", name: "sample-vault" }),
  close_vault: () => null,
  list_tree: tree,
  read_note: ({ path }) => {
    const n = notes.get(path);
    if (!n) throw new Error("Not found");
    return n.content;
  },
  write_note: ({ path, content }) => {
    notes.set(path, { content, mtime: Date.now() });
    setTimeout(() => emit("vault-changed", { paths: [path] }));
  },
  create_note: ({ dir, name, content }) => {
    let i = 0;
    let p = "";
    do p = `${dir ? dir + "/" : ""}${name}${i ? " " + i : ""}.md`;
    while (notes.has(p) && ++i);
    notes.set(p, { content: content ?? "", mtime: Date.now() });
    return p;
  },
  create_folder: ({ dir, name }) => {
    const p = `${dir ? dir + "/" : ""}${name}`;
    folders.add(p);
    return p;
  },
  rename_path: ({ path, newName }) => {
    const dir = path.includes("/") ? path.slice(0, path.lastIndexOf("/") + 1) : "";
    const isNote = notes.has(path);
    const next = dir + newName + (isNote && !newName.endsWith(".md") ? ".md" : "");
    for (const [k, v] of [...notes]) {
      if (k === path || k.startsWith(path + "/")) {
        notes.delete(k);
        notes.set(next + k.slice(path.length), v);
      }
    }
    if (folders.delete(path)) folders.add(next);
    return next;
  },
  move_path: ({ path, toDir }) => {
    const next = (toDir ? toDir + "/" : "") + path.split("/").pop();
    if (folders.has(path)) {
      folders.delete(path);
      folders.add(next);
    }
    for (const [k, v] of [...notes]) {
      if (k === path || k.startsWith(path + "/")) {
        notes.delete(k);
        notes.set(next + k.slice(path.length), v);
      }
    }
    return next;
  },
  delete_path: ({ path }) => {
    const moved: [string, { content: string; mtime: number }][] = [];
    for (const [k, v] of [...notes]) if (k === path || k.startsWith(path + "/")) {
      moved.push([k, v]);
      notes.delete(k);
    }
    const isDir = folders.delete(path) || moved.some(([k]) => k !== path);
    const item = { id: `${Date.now()}-${trash.length}`, name: path.split("/").pop()!, originalPath: path, deletedAt: Date.now(), isDir, noteCount: isDir ? moved.length : 0 };
    trash.unshift({ item, moved });
    return item;
  },
  list_trash: () => trash.map((t) => t.item),
  restore_trash: ({ id }) => {
    const t = trash.find((x) => x.item.id === id)!;
    trash.splice(trash.indexOf(t), 1);
    for (const [k, v] of t.moved) notes.set(k, v);
    if (t.item.isDir) folders.add(t.item.originalPath);
    return t.item.originalPath;
  },
  purge_trash: ({ id }) => {
    const before = trash.length;
    if (id) trash.splice(trash.findIndex((x) => x.item.id === id), 1);
    else trash.length = 0;
    return before - trash.length;
  },
  note_list: () => [...notes].map(([path, n]) => ({ path, title: title(path), mtime: n.mtime })),
  search: ({ query }) => {
    const q = String(query).toLowerCase().trim();
    if (!q) return [];
    return [...notes]
      .filter(([p, n]) => (p + n.content).toLowerCase().includes(q))
      .map(([path, n]) => {
        const i = n.content.toLowerCase().indexOf(q);
        const snippet =
          i < 0 ? "" : "…" + n.content.slice(Math.max(0, i - 40), i) + "\u0002" + n.content.slice(i, i + q.length) + "\u0003" + n.content.slice(i + q.length, i + 60) + "…";
        return { path, title: title(path), snippet };
      });
  },
  backlinks: ({ path }) =>
    [...notes]
      .filter(([p, n]) => p !== path && linksOf(n.content).some((l) => resolve(l) === path))
      .map(([p, n]) => ({
        path: p,
        title: title(p),
        contexts: n.content.split("\n").filter((line) => [...line.matchAll(WIKI)].some((m) => resolve(m[1]) === path)),
      })),
  unlinked_mentions: ({ path }) => {
    const t = title(path);
    const re = new RegExp(`(^|[^\\p{L}\\p{N}_])(${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})(?=$|[^\\p{L}\\p{N}_])`, "iu");
    const out: { path: string; title: string; context: string; text: string }[] = [];
    for (const [p, n] of notes) {
      if (p === path || linksOf(n.content).some((l) => resolve(l) === path)) continue;
      for (const line of stripCode(n.content).replace(/\[\[[^\]]*\]\]/g, " ").split("\n")) {
        const m = re.exec(line);
        if (m) out.push({ path: p, title: title(p), context: line.trim(), text: m[2] });
      }
    }
    return out;
  },
  graph: () => {
    const nodes = new Map<string, { id: string; title: string; ghost: boolean; degree: number }>();
    for (const p of notes.keys()) nodes.set(p, { id: p, title: title(p), ghost: false, degree: 0 });
    const links: { source: string; target: string }[] = [];
    const seen = new Set<string>();
    for (const [src, n] of notes) {
      for (const l of linksOf(n.content)) {
        let target = resolve(l);
        if (!target) {
          target = "ghost:" + l.toLowerCase();
          if (!nodes.has(target)) nodes.set(target, { id: target, title: l, ghost: true, degree: 0 });
        }
        if (target === src || seen.has(src + "→" + target)) continue;
        seen.add(src + "→" + target);
        nodes.get(src)!.degree++;
        nodes.get(target)!.degree++;
        links.push({ source: src, target });
      }
    }
    return { nodes: [...nodes.values()], links };
  },
  tags: () => [],
  resolve_link: ({ target }) => resolve(target),
  "plugin:event|listen": ({ handler }) => handler,
  "plugin:event|unlisten": ({ eventId }) => listeners.delete(eventId),
  "plugin:dialog|open": () => "/mock/sample-vault",
  "plugin:opener|open_url": ({ url }) => window.open(url, "_blank"),
};

export function installMockBackend() {
  (window as any).__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: "main" }, currentWebview: { label: "main", windowLabel: "main" } },
    transformCallback: (cb: (e: unknown) => void) => {
      const id = ++callbackId;
      listeners.set(id, cb);
      return id;
    },
    unregisterCallback: (id: number) => listeners.delete(id),
    invoke: async (cmd: string, args: any) => {
      const h = handlers[cmd];
      if (!h) throw new Error(`mock: unknown command ${cmd}`);
      return h(args ?? {});
    },
  };
  (window as any).__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener: () => {} };
  console.info("[ledge] running with the in-browser mock backend");
}
