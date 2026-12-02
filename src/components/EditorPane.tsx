import { Compartment, EditorState, Transaction } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { listen } from "@tauri-apps/api/event";
import { openUrl } from "@tauri-apps/plugin-opener";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { api, titleOf } from "../api";
import { refreshDecorations } from "../editor/livePreview";
import { bodyStart } from "../editor/properties";
import { createExtensions, remoteChange } from "../editor/setup";
import { editorBridge, useStore } from "../store";

const SAVE_DELAY = 400;
const spellcheck = new Compartment();

type SaveState = "saved" | "pending" | "error";

/** Every mounted editor, so edits can be mirrored into other panes showing the same note. */
const openViews = new Map<string, { path: () => string | null; view: EditorView }>();
if (import.meta.env.DEV) (window as unknown as { __ledgeViews: typeof openViews }).__ledgeViews = openViews;
/** Saves in flight, so a note opened elsewhere waits for them instead of reading stale text. */
const pendingWrites = new Map<string, Promise<unknown>>();

/** Hosts one CodeMirror view per pane and swaps documents as that pane's note changes. */
export function EditorPane({ paneId, path }: { paneId: string; path: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const pathRef = useRef<string | null>(null);
  /** The path whose text is fully loaded into the view (null while loading). */
  const loadedRef = useRef<string | null>(null);
  const loading = useRef(false);
  const lastSaved = useRef(new Map<string, string>());
  const states = useRef(new Map<string, EditorState>());
  /** Set when the open note was renamed/moved, so the next path change keeps the document. */
  const renamedTo = useRef<string | null>(null);
  const pending = useRef<{ path: string; doc: string; timer: number } | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  /** The note whose text is on screen (lags `path` until the new note has loaded). */
  const [shownPath, setShownPath] = useState<string | null>(null);
  const [stats, setStats] = useState({ words: 0, chars: 0 });
  const notes = useStore((s) => s.notes);
  const settings = useStore((s) => s.settings);
  const notesRef = useRef(notes);
  notesRef.current = notes;

  const lookup = useMemo(() => {
    const keys = new Set<string>();
    for (const n of notes) {
      keys.add(n.title.toLowerCase());
      keys.add(n.path.replace(/\.md$/i, "").toLowerCase());
    }
    return keys;
  }, [notes]);
  const lookupRef = useRef(lookup);
  lookupRef.current = lookup;

  const [h1Title, setH1Title] = useState<string | null>(null);
  const updateStats = (doc: string) => {
    const words = doc.match(/[\p{L}\p{N}'’-]+/gu)?.length ?? 0;
    setStats({ words, chars: doc.length });
    // First line of the body (after any frontmatter), if it is a "# Heading".
    const body = doc.replace(/^---[ \t]*\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)[ \t]*(\r?\n|$)/, "");
    const first = body.split("\n").find((l) => l.trim() !== "") ?? "";
    const m = /^#\s+(.+?)\s*#*\s*$/.exec(first);
    setH1Title(m ? m[1].trim() : null);
  };

  const flush = async () => {
    const p = pending.current;
    if (!p) return;
    clearTimeout(p.timer);
    pending.current = null;
    lastSaved.current.set(p.path, p.doc);
    try {
      const write = api.writeNote(p.path, p.doc);
      pendingWrites.set(p.path, write.catch(() => {}));
      await write;
      if (!pending.current) setSaveState("saved");
    } catch (e) {
      setSaveState("error");
      useStore.getState().toast(`Could not save: ${e}`);
    }
  };

  const extensions = useMemo(
    () => [
      createExtensions({
        getNotes: () => notesRef.current,
        isResolved: (target) => {
          const t = target.toLowerCase().replace(/\.md$/, "");
          if (lookupRef.current.has(t)) return true;
          return t.includes("/") && [...lookupRef.current].some((k) => k.endsWith("/" + t));
        },
        openLink: (target, where) => {
          flush();
          useStore.getState().openLink(target, pathRef.current, where);
        },
        openUrl: (url) => openUrl(url).catch((e) => useStore.getState().toast(String(e))),
        onChange: (doc, remote) => {
          updateStats(doc);
          if (loading.current || !pathRef.current) return;
          if (remote) {
            // Another pane typed into this note and will save it; this copy is clean.
            lastSaved.current.set(pathRef.current, doc);
            return;
          }
          const p = pathRef.current;
          if (pending.current && pending.current.path !== p) flush();
          if (pending.current) clearTimeout(pending.current.timer);
          pending.current = { path: p, doc, timer: window.setTimeout(flush, SAVE_DELAY) };
          setSaveState("pending");
        },
      }),
      spellcheck.of(EditorView.contentAttributes.of({ spellcheck: "false" })),
      // Mirror local edits into other panes that show the same note.
      EditorView.updateListener.of((u) => {
        if (!u.docChanged || loading.current) return;
        if (u.transactions.some((t) => t.annotation(remoteChange))) return;
        const p = pathRef.current;
        for (const [id, other] of openViews) {
          if (id === paneId || other.path() !== p) continue;
          const sameStart = other.view.state.doc.eq(u.startState.doc);
          other.view.dispatch({
            changes: sameStart ? u.changes : { from: 0, to: other.view.state.doc.length, insert: u.state.doc },
            annotations: [remoteChange.of(true), Transaction.addToHistory.of(false)],
          });
        }
      }),
      // Dropping a note from the file tree inserts a link to it.
      EditorView.domEventHandlers({
        dragover(e) {
          if (e.dataTransfer?.types.includes("text/ledge-path")) {
            e.preventDefault();
            e.dataTransfer.dropEffect = "link";
          }
          return false;
        },
        drop(e, view) {
          const dragged = e.dataTransfer?.getData("text/ledge-path");
          if (!dragged) return false;
          e.preventDefault();
          const pos = view.posAtCoords({ x: e.clientX, y: e.clientY }) ?? view.state.selection.main.head;
          const link = /\.md$/i.test(dragged) ? `[[${titleOf(dragged)}]]` : dragged;
          view.dispatch({ changes: { from: pos, insert: link }, selection: { anchor: pos + link.length } });
          view.focus();
          return true;
        },
      }),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // Create the view once and register with the store.
  useEffect(() => {
    const view = new EditorView({ parent: hostRef.current!, state: EditorState.create({ doc: "", extensions }) });
    viewRef.current = view;
    openViews.set(paneId, { path: () => loadedRef.current, view });
    editorBridge.editors.set(paneId, {
      path: () => pathRef.current,
      flush,
      renamed: (from, to) => {
        if (pathRef.current !== from) return;
        renamedTo.current = to;
        pathRef.current = to;
        if (pending.current?.path === from) pending.current.path = to;
        if (loadedRef.current === from) {
          loadedRef.current = to;
          setShownPath(to);
        }
        const saved = lastSaved.current.get(from);
        if (saved !== undefined) lastSaved.current.set(to, saved);
      },
    });
    const onUnload = () => void flush();
    window.addEventListener("beforeunload", onUnload);
    return () => {
      void flush();
      openViews.delete(paneId);
      editorBridge.editors.delete(paneId);
      window.removeEventListener("beforeunload", onUnload);
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: spellcheck.reconfigure(EditorView.contentAttributes.of({ spellcheck: String(settings.spellcheck) })),
    });
  }, [settings.spellcheck]);

  // Load the note whenever the path changes.
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    // A rename/move of the open note: keep the document, cursor and undo history.
    if (renamedTo.current === path) {
      renamedTo.current = null;
      return;
    }
    void flush();
    // Only remember a note's editor state once it has fully loaded.
    if (pathRef.current && loadedRef.current === pathRef.current) {
      states.current.set(pathRef.current, view.state);
      if (states.current.size > 30) states.current.delete(states.current.keys().next().value!);
    }
    pathRef.current = path;
    loadedRef.current = null;
    let cancelled = false;
    Promise.resolve(pendingWrites.get(path))
      .then(() => api.readNote(path))
      .then((disk) => {
        if (cancelled) return;
        // If another pane already has this note open, start from its live text (it may have unsaved edits).
        const live = [...openViews].find(([id, o]) => id !== paneId && o.path() === path)?.[1];
        const text = live ? live.view.state.doc.toString() : disk;
        lastSaved.current.set(path, text);
        const cachedState = states.current.get(path);
        const cached = cachedState && cachedState.doc.toString() === text ? cachedState : undefined;
        const state = cached ?? EditorState.create({ doc: text, extensions });
        // Title and body must change in the same frame. React would otherwise commit the title a
        // moment after CodeMirror swaps the text, and a paint in between showed one note's title over
        // another's body (caught by the delete-undo self-test). flushSync commits the title now.
        flushSync(() => {
          setShownPath(path);
          updateStats(text);
          setSaveState("saved");
        });
        loading.current = true;
        view.setState(state);
        loading.current = false;
        loadedRef.current = path;
        scrollRef.current?.scrollTo({ top: 0 });
        const titleEl = scrollRef.current?.querySelector<HTMLTextAreaElement>(".inline-title");
        // Brand-new empty notes start in the title so you can name them; others in the body.
        if (!cached && text.trim() === "" && titleEl && useStore.getState().settings.showInlineTitle) {
          titleEl.focus();
          titleEl.select();
        } else {
          view.focus();
          // Start below the properties so they show as a table, not raw YAML.
          if (!cached) view.dispatch({ selection: { anchor: text.trim() === "" ? text.length : bodyStart(view.state) } });
        }
      })
      .catch((e) => useStore.getState().toast(`Could not open note: ${e}`));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path]);

  // Re-style links when notes are added or removed.
  useEffect(() => {
    viewRef.current?.dispatch({ effects: refreshDecorations.of(null) });
  }, [lookup]);

  // Pick up edits made outside Ledge (another editor, git, sync).
  useEffect(() => {
    const unlisten = listen<{ paths: string[] }>("vault-changed", async (e) => {
      const p = pathRef.current;
      const view = viewRef.current;
      if (!p || !view || !e.payload.paths.includes(p)) return;
      if (pending.current?.path === p) return; // unsaved edits win
      let disk: string;
      try {
        disk = await api.readNote(p);
      } catch {
        return; // deleted; the store will close it
      }
      const saved = lastSaved.current.get(p);
      if (disk === saved || pathRef.current !== p) return;
      if (view.state.doc.toString() !== saved) return;
      lastSaved.current.set(p, disk);
      const head = Math.min(view.state.selection.main.head, disk.length);
      // Each pane reloads itself, so this change is not mirrored to other panes.
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: disk },
        selection: { anchor: head },
        annotations: remoteChange.of(true),
      });
      updateStats(disk);
    });
    return () => {
      unlisten.then((f) => f());
    };
  }, []);

  return (
    <>
      <div className="editor-scroll" ref={scrollRef}>
        {settings.showInlineTitle && shownPath && h1Title?.toLowerCase() !== titleOf(shownPath).toLowerCase() && (
          <InlineTitle
            path={shownPath}
            onDone={() => {
              const view = viewRef.current;
              if (!view) return;
              view.focus();
              view.dispatch({ selection: { anchor: bodyStart(view.state) } });
            }}
          />
        )}
        <div className="editor-host" ref={hostRef} />
      </div>
      <div className="statusbar">
        <span className={"save-state " + saveState}>
          {saveState === "pending" ? "Saving…" : saveState === "error" ? "Not saved" : "Saved"}
        </span>
        <span>
          {stats.words.toLocaleString()} {stats.words === 1 ? "word" : "words"}
        </span>
        <span>{stats.chars.toLocaleString()} characters</span>
      </div>
    </>
  );
}

/** The note's file name, editable in place. Renaming it renames the file. */
function InlineTitle({ path, onDone }: { path: string; onDone: () => void }) {
  const title = titleOf(path);
  const [value, setValue] = useState(title);
  const ref = useRef<HTMLTextAreaElement>(null);
  const [invalid, setInvalid] = useState(false);

  useEffect(() => setValue(title), [title]);

  // Grow with the text (titles can wrap).
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = el.scrollHeight + "px";
  }, [value]);

  const commit = async () => {
    const next = value.trim();
    setInvalid(false);
    if (!next || next === title) {
      setValue(title);
      return;
    }
    const renamed = await useStore.getState().rename(path, next);
    if (!renamed) setValue(title);
  };

  return (
    <div className="inline-title-wrap">
      <textarea
        ref={ref}
        className={"inline-title" + (invalid ? " invalid" : "")}
        rows={1}
        spellCheck={false}
        value={value}
        placeholder="Untitled"
        onChange={(e) => {
          const v = e.target.value.replace(/\n/g, "");
          setInvalid(/[\\/:*?"<>|]/.test(v));
          setValue(v.replace(/[\\/:*?"<>|]/g, ""));
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === "ArrowDown") {
            e.preventDefault();
            commit().then(onDone);
          } else if (e.key === "Escape") {
            setValue(title);
            onDone();
          }
        }}
      />
      {invalid && <div className="title-hint">File names can’t contain \ / : * ? " &lt; &gt; |</div>}
    </div>
  );
}
