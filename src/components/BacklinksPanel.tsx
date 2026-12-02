import { useEffect, useMemo, useState } from "react";
import { api, Backlink, Mention, titleOf } from "../api";
import { useStore } from "../store";
import { Icon } from "./Icons";

/** Show [[Target|alias]] as styled link text and `code` as code, instead of raw syntax. */
export function LinkedText({ text, highlight }: { text: string; highlight?: string }) {
  const clean = text.replace(/^#+\s|^[-*+]\s(\[.\]\s)?|^>\s?(\[![^\]]*\]\s?)?/, "");
  const chunks = clean.split(/(`[^`]*`)/);
  const mark = (s: string, key: string) => {
    if (!highlight) return <span key={key}>{s}</span>;
    const re = new RegExp(`(${highlight.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi");
    return (
      <span key={key}>
        {s.split(re).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part))}
      </span>
    );
  };
  return (
    <>
      {chunks.map((chunk, ci) => {
        if (chunk.startsWith("`") && chunk.endsWith("`") && chunk.length > 1)
          return <code key={ci} className="ctx-code">{chunk.slice(1, -1)}</code>;
        return chunk.split(/(!?\[\[[^\]]+\]\])/).map((p, i) => {
          const m = /^!?\[\[([^\]|]+)(?:\|([^\]]+))?\]\]$/.exec(p);
          return m ? (
            <span key={`${ci}-${i}`} className="ctx-link">
              {m[2] ?? m[1].split(/[#^]/)[0]}
            </span>
          ) : (
            mark(p.replace(/\*\*|__/g, ""), `${ci}-${i}`)
          );
        });
      })}
    </>
  );
}

/** Turn the first plain-text mention on `context` line into a [[link]] to `title`. */
async function linkMention(m: Mention, title: string) {
  const content = await api.readNote(m.path);
  const lines = content.split("\n");
  const idx = lines.findIndex((l) => l.trim() === m.context);
  if (idx < 0) throw new Error("That line changed; refresh and try again.");
  const line = lines[idx];
  const re = new RegExp(`(^|[^\\p{L}\\p{N}_\\[|])(${m.text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})(?=$|[^\\p{L}\\p{N}_\\]])`, "iu");
  const hit = re.exec(line);
  if (!hit) throw new Error("That mention is gone; refresh and try again.");
  const start = hit.index + hit[1].length;
  const replacement = hit[2] === title ? `[[${title}]]` : `[[${title}|${hit[2]}]]`;
  lines[idx] = line.slice(0, start) + replacement + line.slice(start + hit[2].length);
  await api.writeNote(m.path, lines.join("\n"));
}

function Group({
  title,
  path,
  lines,
  query,
  action,
}: {
  title: string;
  path: string;
  lines: { text: string; mention?: Mention }[];
  query: string;
  action?: (m: Mention) => void;
}) {
  const [open, setOpen] = useState(true);
  return (
    <div className="bl-group">
      <div className="bl-group-head" onClick={() => setOpen(!open)}>
        <Icon.Chevron className={"chev" + (open ? " open" : "")} />
        <span
          className="bl-title"
          onClick={(e) => {
            e.stopPropagation();
            useStore.getState().openNote(path, e.metaKey ? "tab" : "current");
          }}
        >
          {title}
        </span>
        <span className="bl-count">{lines.length}</span>
      </div>
      {open &&
        lines.map((l, i) => (
          <div key={i} className="bl-line" onClick={() => useStore.getState().openNote(path)}>
            <div className="ctx">
              <LinkedText text={l.text} highlight={query || l.mention?.text} />
            </div>
            {action && l.mention && (
              <button
                className="btn btn-small bl-link"
                onClick={(e) => {
                  e.stopPropagation();
                  action(l.mention!);
                }}
              >
                Link
              </button>
            )}
          </div>
        ))}
    </div>
  );
}

export function BacklinksPanel() {
  const activePath = useStore((s) => s.activePath);
  const revision = useStore((s) => s.revision);
  const [backlinks, setBacklinks] = useState<Backlink[]>([]);
  const [mentions, setMentions] = useState<Mention[] | null>(null);
  const [query, setQuery] = useState("");
  const [showUnlinked, setShowUnlinked] = useState(false);

  useEffect(() => {
    if (!activePath) return setBacklinks([]);
    api.backlinks(activePath).then(setBacklinks).catch(() => setBacklinks([]));
  }, [activePath, revision]);

  useEffect(() => {
    if (!activePath || !showUnlinked) return setMentions(null);
    api.unlinkedMentions(activePath).then(setMentions).catch(() => setMentions([]));
  }, [activePath, revision, showUnlinked]);

  useEffect(() => setQuery(""), [activePath]);

  const q = query.trim().toLowerCase();
  const linked = useMemo(
    () =>
      backlinks
        .map((b) => ({ ...b, contexts: b.contexts.filter((c) => !q || c.toLowerCase().includes(q) || b.title.toLowerCase().includes(q)) }))
        .filter((b) => b.contexts.length),
    [backlinks, q],
  );
  const unlinked = useMemo(() => {
    const groups = new Map<string, Mention[]>();
    for (const m of mentions ?? []) {
      if (q && !m.context.toLowerCase().includes(q) && !m.title.toLowerCase().includes(q)) continue;
      groups.set(m.path, [...(groups.get(m.path) ?? []), m]);
    }
    return [...groups.entries()];
  }, [mentions, q]);

  if (!activePath) return <div className="panel-note">Open a note to see what links to it.</div>;
  const title = titleOf(activePath);
  const linkedCount = linked.reduce((n, b) => n + b.contexts.length, 0);

  const doLink = async (m: Mention) => {
    try {
      await linkMention(m, title);
      await useStore.getState().refresh();
      useStore.getState().toast(`Linked “${m.text}” in ${m.title}`);
    } catch (e) {
      useStore.getState().toast(String(e));
    }
  };

  return (
    <div className="backlinks">
      <div className="search-box bl-search">
        <Icon.Search />
        <input placeholder="Filter backlinks…" value={query} onChange={(e) => setQuery(e.target.value)} />
        {query && (
          <button className="icon-btn" onClick={() => setQuery("")} title="Clear">
            <Icon.Close />
          </button>
        )}
      </div>

      <div className="bl-section-head">
        Linked mentions <span>{linkedCount || ""}</span>
      </div>
      {backlinks.length === 0 && <div className="panel-note">No notes link here yet.</div>}
      {backlinks.length > 0 && linked.length === 0 && <div className="panel-note">No linked mentions match.</div>}
      {linked.map((b) => (
        <Group key={b.path} title={b.title} path={b.path} lines={b.contexts.map((text) => ({ text }))} query={q} />
      ))}

      <div className="bl-section-head clickable" onClick={() => setShowUnlinked(!showUnlinked)}>
        <Icon.Chevron className={"chev" + (showUnlinked ? " open" : "")} />
        Unlinked mentions <span>{mentions && showUnlinked ? mentions.length || "" : ""}</span>
      </div>
      {showUnlinked && mentions === null && <div className="panel-note">Looking…</div>}
      {showUnlinked && mentions?.length === 0 && (
        <div className="panel-note">No other note mentions “{title}” without linking it.</div>
      )}
      {showUnlinked &&
        unlinked.map(([path, ms]) => (
          <Group
            key={path}
            title={ms[0].title}
            path={path}
            lines={ms.map((m) => ({ text: m.context, mention: m }))}
            query={q}
            action={doLink}
          />
        ))}
    </div>
  );
}
