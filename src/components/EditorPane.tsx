import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { listen } from "@tauri-apps/api/event";
import { openUrl } from "@tauri-apps/plugin-opener";
import { useEffect, useMemo, useRef } from "react";
import { api } from "../api";
import { refreshDecorations } from "../editor/livePreview";
import { createExtensions } from "../editor/setup";
import { useStore } from "../store";

const SAVE_DELAY = 400;

/** Hosts one CodeMirror view and swaps documents as the active note changes. */
export function EditorPane({ path }: { path: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const pathRef = useRef<string | null>(null);
  const loading = useRef(false);
  const lastSaved = useRef(new Map<string, string>());
  const states = useRef(new Map<string, EditorState>());
  const pending = useRef<{ path: string; doc: string; timer: number } | null>(null);
  const notes = useStore((s) => s.notes);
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

  const flush = () => {
    const p = pending.current;
    if (!p) return;
    clearTimeout(p.timer);
    pending.current = null;
    lastSaved.current.set(p.path, p.doc);
    api.writeNote(p.path, p.doc).catch((e) => useStore.getState().toast(`Could not save: ${e}`));
  };

  const extensions = useMemo(
    () =>
      createExtensions({
        getNotes: () => notesRef.current,
        isResolved: (target) => {
          const t = target.toLowerCase().replace(/\.md$/, "");
          if (lookupRef.current.has(t)) return true;
          // [[folder/Name]] may be a suffix of a longer path
          return t.includes("/") && [...lookupRef.current].some((k) => k.endsWith("/" + t));
        },
        openLink: (target) => {
          flush();
          useStore.getState().openLink(target, pathRef.current);
        },
        openUrl: (url) => openUrl(url).catch((e) => useStore.getState().toast(String(e))),
        onChange: (doc) => {
          if (loading.current || !pathRef.current) return;
          const p = pathRef.current;
          if (pending.current && pending.current.path !== p) flush();
          if (pending.current) clearTimeout(pending.current.timer);
          pending.current = { path: p, doc, timer: window.setTimeout(flush, SAVE_DELAY) };
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // Create the view once.
  useEffect(() => {
    const view = new EditorView({ parent: hostRef.current!, state: EditorState.create({ doc: "", extensions }) });
    viewRef.current = view;
    const onUnload = () => flush();
    window.addEventListener("beforeunload", onUnload);
    return () => {
      flush();
      window.removeEventListener("beforeunload", onUnload);
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setDoc = (view: EditorView, state: EditorState) => {
    loading.current = true;
    view.setState(state);
    loading.current = false;
  };

  // Load the note whenever the path changes.
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    flush();
    if (pathRef.current) {
      states.current.set(pathRef.current, view.state);
      if (states.current.size > 30) states.current.delete(states.current.keys().next().value!);
    }
    pathRef.current = path;
    let cancelled = false;
    api
      .readNote(path)
      .then((text) => {
        if (cancelled) return;
        lastSaved.current.set(path, text);
        const cached = states.current.get(path);
        const state =
          cached && cached.doc.toString() === text ? cached : EditorState.create({ doc: text, extensions });
        setDoc(view, state);
        view.focus();
        if (!cached) {
          // New notes start with the cursor at the end; existing ones at the top.
          const pos = text.trim() === "" ? text.length : 0;
          view.dispatch({ selection: { anchor: pos }, scrollIntoView: true });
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
      loading.current = true;
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: disk }, selection: { anchor: head } });
      loading.current = false;
    });
    return () => {
      unlisten.then((f) => f());
    };
  }, []);

  return <div className="editor-host" ref={hostRef} />;
}
