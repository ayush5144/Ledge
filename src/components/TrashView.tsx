import { useEffect, useState } from "react";
import { api, TrashItem } from "../api";
import { useStore } from "../store";
import { Icon } from "./Icons";

function ago(ms: number) {
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? "yesterday" : `${d} days ago`;
}

function daysLeft(item: TrashItem, keep: number) {
  if (!keep) return null;
  const left = Math.ceil((item.deletedAt + keep * 86_400_000 - Date.now()) / 86_400_000);
  return Math.max(0, left);
}

/** Lists deleted notes and folders, with restore and permanent delete. */
export function TrashView() {
  const revision = useStore((s) => s.revision);
  const settings = useStore((s) => s.settings);
  const [items, setItems] = useState<TrashItem[] | null>(null);
  const [tick, setTick] = useState(0);
  const reload = () => setTick((t) => t + 1);

  useEffect(() => {
    api.listTrash().then(setItems).catch(() => setItems([]));
  }, [revision, tick]);

  const s = useStore.getState();

  const restore = async (item: TrashItem) => {
    try {
      const path = await api.restoreTrash(item.id);
      await s.refresh();
      reload();
      s.toast(`Restored “${item.name.replace(/\.md$/i, "")}”`, {
        label: "Show",
        run: () => (/\.md$/i.test(path) ? s.openNote(path) : s.reveal(path)),
      });
    } catch (e) {
      s.toast(String(e));
    }
  };

  const purge = async (item?: TrashItem) => {
    const ok = await s.ask(
      item
        ? {
            title: `Delete “${item.name.replace(/\.md$/i, "")}” permanently?`,
            message: "This can’t be undone.",
            confirmLabel: "Delete permanently",
            danger: true,
          }
        : {
            title: "Empty the trash?",
            message: `${items?.length ?? 0} item${items?.length === 1 ? "" : "s"} will be deleted permanently. This can’t be undone.`,
            confirmLabel: "Empty trash",
            danger: true,
          },
    );
    if (!ok) return;
    try {
      await api.purgeTrash(item?.id);
      reload();
    } catch (e) {
      s.toast(String(e));
    }
  };

  const systemMode = settings.deleteTo === "system";

  return (
    <div className="trash-view">
      <div className="trash-head">
        <div>
          <h2>Trash</h2>
          <p>
            {systemMode
              ? "New deletions go to the system Trash (change this in Settings → Files & links). Items deleted earlier are listed here."
              : settings.trashDays
                ? `Deleted notes and folders are kept here for ${settings.trashDays} days, then removed for good.`
                : "Deleted notes and folders are kept here until you empty the trash."}
          </p>
        </div>
        {!!items?.length && (
          <button className="btn btn-small" onClick={() => purge()}>
            Empty trash
          </button>
        )}
      </div>
      {items && items.length === 0 && (
        <div className="trash-empty">
          <Icon.Trash />
          <div>The trash is empty.</div>
        </div>
      )}
      <div className="trash-list">
        {items?.map((item) => {
          const left = daysLeft(item, settings.trashDays);
          const from = item.originalPath.includes("/") ? item.originalPath.slice(0, item.originalPath.lastIndexOf("/")) : "";
          return (
            <div key={item.id} className="trash-item">
              {item.isDir ? <Icon.Files className="trash-kind" /> : <Icon.File className="trash-kind" />}
              <div className="trash-text">
                <div className="trash-name">{item.isDir ? item.name : item.name.replace(/\.md$/i, "")}</div>
                <div className="trash-meta">
                  {from ? `from ${from} · ` : ""}deleted {ago(item.deletedAt)}
                  {item.isDir ? ` · ${item.noteCount} note${item.noteCount === 1 ? "" : "s"}` : ""}
                  {left !== null && !systemMode ? ` · ${left === 0 ? "removed today" : `${left} day${left === 1 ? "" : "s"} left`}` : ""}
                </div>
              </div>
              <button className="btn btn-small" onClick={() => restore(item)}>
                <Icon.Restore /> Restore
              </button>
              <button className="icon-btn danger" title="Delete permanently" onClick={() => purge(item)}>
                <Icon.Close />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
