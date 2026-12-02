import { open } from "@tauri-apps/plugin-dialog";
import { useEffect, useState } from "react";
import { DEFAULT_SETTINGS, QUOTE_COLORS, Settings } from "../api";
import { useStore } from "../store";
import { Icon } from "./Icons";

type Section = "general" | "editor" | "appearance" | "files";

const SECTIONS: { id: Section; label: string }[] = [
  { id: "general", label: "General" },
  { id: "editor", label: "Editor" },
  { id: "appearance", label: "Appearance" },
  { id: "files", label: "Files & links" },
];

function Row({ title, desc, children }: { title: string; desc?: string; children: React.ReactNode }) {
  return (
    <div className="setting">
      <div className="setting-text">
        <div className="setting-title">{title}</div>
        {desc && <div className="setting-desc">{desc}</div>}
      </div>
      <div className="setting-control">{children}</div>
    </div>
  );
}

function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button className={"switch" + (value ? " on" : "")} role="switch" aria-checked={value} onClick={() => onChange(!value)}>
      <span />
    </button>
  );
}

function Select<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <select className="select" value={value} onChange={(e) => onChange(e.target.value as T)}>
      {options.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  );
}

export function SettingsModal() {
  const settings = useStore((s) => s.settings);
  const vault = useStore((s) => s.vault);
  const [section, setSection] = useState<Section>("general");
  const set = (patch: Partial<Settings>) => useStore.getState().updateSettings(patch);
  const close = () => useStore.getState().set({ settingsOpen: false });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const chooseDefault = async () => {
    const dir = await open({ directory: true, multiple: false, title: "Choose the shelf to open on launch" });
    if (typeof dir === "string") set({ defaultShelf: dir, launch: "default" });
  };

  return (
    <div className="overlay center" onMouseDown={close}>
      <div className="settings" onMouseDown={(e) => e.stopPropagation()}>
        <nav className="settings-nav">
          <div className="settings-nav-title">Settings</div>
          {SECTIONS.map((s) => (
            <button key={s.id} className={section === s.id ? "on" : ""} onClick={() => setSection(s.id)}>
              {s.label}
            </button>
          ))}
        </nav>
        <div className="settings-body">
          <button className="icon-btn settings-close" onClick={close} title="Close (Esc)">
            <Icon.Close />
          </button>

          {section === "general" && (
            <>
              <h2>General</h2>
              <Row title="On launch" desc="What Ledge opens when it starts.">
                <Select
                  value={settings.launch}
                  options={[
                    ["last", "Last opened shelf"],
                    ["default", "A specific shelf"],
                    ["picker", "The shelf picker"],
                  ]}
                  onChange={(launch) => set({ launch })}
                />
              </Row>
              {settings.launch === "default" && (
                <Row title="Default shelf" desc={settings.defaultShelf ?? "No shelf chosen yet."}>
                  <div className="control-group">
                    {vault && (
                      <button className="btn btn-small" onClick={() => set({ defaultShelf: vault.root })}>
                        Use current
                      </button>
                    )}
                    <button className="btn btn-small" onClick={chooseDefault}>
                      Choose…
                    </button>
                  </div>
                </Row>
              )}
              <Row title="Confirm before deleting notes" desc="Folders always ask.">
                <Toggle value={settings.confirmDelete} onChange={(confirmDelete) => set({ confirmDelete })} />
              </Row>
            </>
          )}

          {section === "editor" && (
            <>
              <h2>Editor</h2>
              <Row title="Show note title" desc="Show the file name above the note. Edit it to rename the file.">
                <Toggle value={settings.showInlineTitle} onChange={(showInlineTitle) => set({ showInlineTitle })} />
              </Row>
              <Row title="Spell check">
                <Toggle value={settings.spellcheck} onChange={(spellcheck) => set({ spellcheck })} />
              </Row>
              <Row title="Readable line width" desc={`Maximum width of text: ${settings.lineWidth}px.`}>
                <input
                  type="range"
                  min={560}
                  max={1200}
                  step={20}
                  value={settings.lineWidth}
                  onChange={(e) => set({ lineWidth: +e.target.value })}
                />
              </Row>
            </>
          )}

          {section === "appearance" && (
            <>
              <h2>Appearance</h2>
              <Row title="Theme">
                <div className="segmented">
                  {(["system", "light", "dark"] as const).map((t) => (
                    <button key={t} className={settings.theme === t ? "on" : ""} onClick={() => set({ theme: t })}>
                      {t[0].toUpperCase() + t.slice(1)}
                    </button>
                  ))}
                </div>
              </Row>
              <Row title="Font">
                <div className="segmented">
                  {(
                    [
                      ["sans", "Sans"],
                      ["serif", "Serif"],
                      ["mono", "Mono"],
                    ] as const
                  ).map(([v, l]) => (
                    <button key={v} className={settings.fontFamily === v ? "on" : ""} onClick={() => set({ fontFamily: v })}>
                      {l}
                    </button>
                  ))}
                </div>
              </Row>
              <Row title="Quote colour" desc="The bar beside > quotes.">
                <div className="swatches">
                  {Object.entries(QUOTE_COLORS).map(([name, color]) => (
                    <button
                      key={name}
                      className={"swatch" + (settings.quoteColor === name ? " on" : "")}
                      style={{ background: color }}
                      title={name[0].toUpperCase() + name.slice(1)}
                      aria-label={name}
                      onClick={() => set({ quoteColor: name })}
                    />
                  ))}
                  <label className={"swatch custom" + (settings.quoteColor.startsWith("#") ? " on" : "")} title="Custom colour">
                    <input
                      type="color"
                      value={settings.quoteColor.startsWith("#") ? settings.quoteColor : "#9d8cff"}
                      onChange={(e) => set({ quoteColor: e.target.value })}
                    />
                  </label>
                </div>
              </Row>
              <Row title="Font size" desc={`${settings.fontSize}px`}>
                <input
                  type="range"
                  min={12}
                  max={24}
                  step={1}
                  value={settings.fontSize}
                  onChange={(e) => set({ fontSize: +e.target.value })}
                />
              </Row>
            </>
          )}

          {section === "files" && (
            <>
              <h2>Files &amp; links</h2>
              <Row title="Sort files by">
                <Select
                  value={settings.sortOrder}
                  options={[
                    ["name", "Name (A to Z)"],
                    ["modified", "Last modified"],
                    ["created", "Date created"],
                  ]}
                  onChange={(sortOrder) => set({ sortOrder })}
                />
              </Row>
              <Row title="Where new notes go" desc="Also used when clicking a link to a note that doesn’t exist yet.">
                <Select
                  value={settings.newNoteLocation}
                  options={[
                    ["current", "Same folder as current note"],
                    ["root", "Top of the shelf"],
                    ["folder", "A specific folder"],
                  ]}
                  onChange={(newNoteLocation) => set({ newNoteLocation })}
                />
              </Row>
              <Row title="Deleted files go to" desc="Ledge Trash keeps them inside the shelf (in .ledge/trash) so you can restore them.">
                <Select
                  value={settings.deleteTo}
                  options={[
                    ["ledge", "Ledge Trash"],
                    ["system", "System Trash"],
                  ]}
                  onChange={(deleteTo) => set({ deleteTo })}
                />
              </Row>
              {settings.deleteTo === "ledge" && (
                <Row title="Empty Ledge Trash after" desc="Older items are removed when the shelf is opened.">
                  <Select
                    value={String(settings.trashDays)}
                    options={[
                      ["7", "7 days"],
                      ["30", "30 days"],
                      ["90", "90 days"],
                      ["0", "Never"],
                    ]}
                    onChange={(v) => set({ trashDays: Number(v) })}
                  />
                </Row>
              )}
              {settings.newNoteLocation === "folder" && (
                <Row title="Folder for new notes" desc="Path inside the shelf, e.g. Inbox">
                  <input
                    className="text-input"
                    value={settings.newNoteFolder}
                    placeholder="Inbox"
                    onChange={(e) => set({ newNoteFolder: e.target.value })}
                  />
                </Row>
              )}
            </>
          )}

          <div className="settings-footer">
            <button className="link-btn" onClick={() => useStore.getState().updateSettings({ ...DEFAULT_SETTINGS })}>
              Reset all settings
            </button>
            <span>Ledge {__APP_VERSION__}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
