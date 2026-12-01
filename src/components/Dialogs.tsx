import { documentDir } from "@tauri-apps/api/path";
import { open } from "@tauri-apps/plugin-dialog";
import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { useStore } from "../store";

function Modal({ onClose, children, width = 420 }: { onClose: () => void; children: React.ReactNode; width?: number }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="overlay center" onMouseDown={onClose}>
      <div className="dialog" style={{ width }} onMouseDown={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

export function ConfirmDialog() {
  const req = useStore((s) => s.confirm);
  const [skip, setSkip] = useState(false);
  const okRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    setSkip(false);
    okRef.current?.focus();
  }, [req]);
  if (!req) return null;
  const answer = (ok: boolean) => {
    if (ok && skip) useStore.getState().updateSettings({ confirmDelete: false });
    req.resolve(ok);
  };
  return (
    <Modal onClose={() => answer(false)}>
      <h2>{req.title}</h2>
      <p>{req.message}</p>
      {req.canSkip && (
        <label className="checkbox-row">
          <input type="checkbox" checked={skip} onChange={(e) => setSkip(e.target.checked)} />
          Don’t ask again for notes
        </label>
      )}
      <div className="dialog-actions">
        <button className="btn" onClick={() => answer(false)}>
          Cancel
        </button>
        <button ref={okRef} className={"btn " + (req.danger ? "btn-danger" : "btn-primary")} onClick={() => answer(true)}>
          {req.confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function NewShelfDialog({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState("My Notes");
  const [parent, setParent] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    documentDir()
      .then((d) => setParent((p) => p || d.replace(/\/$/, "")))
      .catch(() => {});
  }, []);

  const choose = async () => {
    const dir = await open({ directory: true, multiple: false, title: "Choose where to create the shelf" });
    if (typeof dir === "string") setParent(dir);
  };

  const create = async () => {
    setError(null);
    setBusy(true);
    try {
      const path = await api.createShelf(parent, name);
      await useStore.getState().openVault(path);
      onClose();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal onClose={onClose} width={460}>
      <h2>Create a new shelf</h2>
      <p>A shelf is a folder of Markdown notes. You can open it with any other app, too.</p>
      <label className="field">
        <span>Name</span>
        <input autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && create()} />
      </label>
      <label className="field">
        <span>Location</span>
        <div className="field-row">
          <input value={parent.replace(/^\/Users\/[^/]+/, "~")} readOnly title={parent} />
          <button className="btn" onClick={choose}>
            Choose…
          </button>
        </div>
      </label>
      {error && <div className="dialog-error">{error}</div>}
      <div className="dialog-actions">
        <button className="btn" onClick={onClose}>
          Cancel
        </button>
        <button className="btn btn-primary" disabled={!name.trim() || !parent || busy} onClick={create}>
          Create shelf
        </button>
      </div>
    </Modal>
  );
}

/** Listens for "new shelf" requests (menu bar, shelf menu, welcome screen). */
export function NewShelfHost() {
  const request = useStore((s) => s.newShelfRequest);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (request > 0) setOpen(true);
  }, [request]);
  return open ? <NewShelfDialog onClose={() => setOpen(false)} /> : null;
}
