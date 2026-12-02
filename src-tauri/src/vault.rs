//! Vault: a folder of Markdown files. File operations, scanning, watching and the Tauri commands.

use crate::index::{self, Backlink, Graph, Index, Mention, NoteMeta, SearchHit, TagCount};
use anyhow::{anyhow, bail, Context, Result};
use notify_debouncer_mini::{new_debouncer, notify::RecursiveMode, DebounceEventResult, Debouncer};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::path::{Component, Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::{Duration, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager, State};
use walkdir::WalkDir;

pub const LEDGE_DIR: &str = ".ledge";
const TMP_SUFFIX: &str = ".ledge-tmp";

struct OpenVault {
    root: PathBuf,
    index: Arc<Mutex<Index>>,
    _watcher: Debouncer<notify_debouncer_mini::notify::RecommendedWatcher>,
}

#[derive(Default)]
pub struct AppState {
    vault: Mutex<Option<OpenVault>>,
}

type CmdResult<T> = Result<T, String>;

fn err(e: anyhow::Error) -> String {
    format!("{e:#}")
}

#[derive(Serialize)]
pub struct VaultInfo {
    pub root: String,
    pub name: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TreeNode {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    /// Milliseconds since the epoch.
    pub modified: i64,
    pub created: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub children: Option<Vec<TreeNode>>,
}

#[derive(Serialize, Clone)]
pub struct ChangeEvent {
    pub paths: Vec<String>,
}

// ---------- helpers ----------

fn vault(state: &State<AppState>) -> Result<(PathBuf, Arc<Mutex<Index>>)> {
    let guard = state.vault.lock().unwrap();
    let v = guard.as_ref().ok_or_else(|| anyhow!("No vault is open"))?;
    Ok((v.root.clone(), v.index.clone()))
}

/// Turn a vault-relative path into an absolute one, refusing anything that escapes the vault.
pub fn resolve_in(root: &Path, rel: &str) -> Result<PathBuf> {
    let rel_path = Path::new(rel);
    for c in rel_path.components() {
        match c {
            Component::Normal(_) | Component::CurDir => {}
            _ => bail!("Invalid path: {rel}"),
        }
    }
    Ok(root.join(rel_path))
}

pub fn rel_of(root: &Path, abs: &Path) -> Option<String> {
    let rel = abs.strip_prefix(root).ok()?;
    let parts: Vec<String> = rel.components().map(|c| c.as_os_str().to_string_lossy().into_owned()).collect();
    Some(parts.join("/"))
}

fn is_hidden(name: &str) -> bool {
    name.starts_with('.') || name == "node_modules"
}

fn is_note(path: &Path) -> bool {
    path.extension().is_some_and(|e| e.eq_ignore_ascii_case("md"))
}

fn mtime_ms(path: &Path) -> i64 {
    std::fs::metadata(path)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn times(path: &Path) -> (i64, i64) {
    let ms = |t: std::io::Result<std::time::SystemTime>| {
        t.ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_millis() as i64).unwrap_or(0)
    };
    match std::fs::metadata(path) {
        Ok(m) => (ms(m.modified()), ms(m.created())),
        Err(_) => (0, 0),
    }
}

fn walk(root: &Path) -> impl Iterator<Item = walkdir::DirEntry> {
    WalkDir::new(root)
        .follow_links(false)
        .into_iter()
        .filter_entry(|e| e.depth() == 0 || !is_hidden(&e.file_name().to_string_lossy()))
        .filter_map(|e| e.ok())
}

/// Bring the index in line with the disk. Returns the paths that changed.
pub fn rescan(root: &Path, index: &Mutex<Index>) -> Result<Vec<String>> {
    let mut idx = index.lock().unwrap();
    let stored = idx.stored_mtimes()?;
    let mut seen = HashSet::new();
    let mut changed = Vec::new();
    for entry in walk(root) {
        if !entry.file_type().is_file() || !is_note(entry.path()) {
            continue;
        }
        let Some(rel) = rel_of(root, entry.path()) else { continue };
        let mtime = mtime_ms(entry.path());
        if stored.get(&rel) != Some(&mtime) {
            if let Ok(content) = std::fs::read_to_string(entry.path()) {
                idx.upsert(&rel, mtime, &content)?;
                changed.push(rel.clone());
            }
        }
        seen.insert(rel);
    }
    for path in stored.keys() {
        if !seen.contains(path) {
            idx.remove(path)?;
            changed.push(path.clone());
        }
    }
    Ok(changed)
}

fn reindex_file(root: &Path, index: &Mutex<Index>, rel: &str) -> Result<()> {
    let abs = resolve_in(root, rel)?;
    let content = std::fs::read_to_string(&abs)?;
    index.lock().unwrap().upsert(rel, mtime_ms(&abs), &content)
}

fn build_tree(dir: &Path, root: &Path) -> Vec<TreeNode> {
    let mut nodes = Vec::new();
    let Ok(entries) = std::fs::read_dir(dir) else { return nodes };
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().into_owned();
        if is_hidden(&name) {
            continue;
        }
        let path = entry.path();
        let Some(rel) = rel_of(root, &path) else { continue };
        let Ok(ft) = entry.file_type() else { continue };
        let (modified, created) = times(&path);
        if ft.is_dir() {
            let children = Some(build_tree(&path, root));
            nodes.push(TreeNode { name, path: rel, is_dir: true, modified, created, children });
        } else if is_note(&path) {
            nodes.push(TreeNode { name, path: rel, is_dir: false, modified, created, children: None });
        }
    }
    nodes.sort_by(|a, b| b.is_dir.cmp(&a.is_dir).then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase())));
    nodes
}

fn unique_path(root: &Path, dir: &str, stem: &str, ext: &str) -> Result<String> {
    let clean = sanitize(stem);
    let base = if clean.is_empty() { "Untitled".to_string() } else { clean };
    for i in 0..10_000 {
        let name = if i == 0 { format!("{base}{ext}") } else { format!("{base} {i}{ext}") };
        let rel = if dir.is_empty() { name } else { format!("{dir}/{name}") };
        if !resolve_in(root, &rel)?.exists() {
            return Ok(rel);
        }
    }
    bail!("Could not find a free name for {base}")
}

/// Remove characters that are invalid in file names on common platforms.
fn sanitize(name: &str) -> String {
    name.chars()
        .filter(|c| !matches!(c, '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|' | '\0'))
        .collect::<String>()
        .trim()
        .trim_start_matches('.')
        .to_string()
}

// ---------- config (recent vaults) ----------

#[derive(Serialize, Deserialize, Default)]
#[serde(default)]
struct Config {
    recent: Vec<String>,
    settings: Settings,
}

/// User preferences. Unknown or missing fields fall back to defaults, so old config files keep working.
#[derive(Serialize, Deserialize, Clone)]
#[serde(default, rename_all = "camelCase")]
pub struct Settings {
    /// "last" | "default" | "picker"
    pub launch: String,
    pub default_shelf: Option<String>,
    /// "current" (next to the open note) | "root" | "folder"
    pub new_note_location: String,
    pub new_note_folder: String,
    /// "system" | "light" | "dark"
    pub theme: String,
    /// "sans" | "serif" | "mono"
    pub font_family: String,
    pub font_size: u32,
    pub line_width: u32,
    /// "name" | "modified" | "created"
    pub sort_order: String,
    pub confirm_delete: bool,
    pub spellcheck: bool,
    pub show_inline_title: bool,
    /// "ledge" (the shelf's own trash) | "system" (macOS Trash / Recycle Bin)
    pub delete_to: String,
    /// Days to keep items in the Ledge Trash; 0 = forever.
    pub trash_days: u32,
    /// Blockquote bar colour: "accent", a preset name, or a "#rrggbb" colour.
    pub quote_color: String,
}

impl Default for Settings {
    fn default() -> Self {
        Settings {
            launch: "last".into(),
            default_shelf: None,
            new_note_location: "current".into(),
            new_note_folder: String::new(),
            theme: "system".into(),
            font_family: "sans".into(),
            font_size: 16,
            line_width: 760,
            sort_order: "name".into(),
            confirm_delete: true,
            spellcheck: false,
            show_inline_title: true,
            delete_to: "ledge".into(),
            trash_days: 30,
            quote_color: "accent".into(),
        }
    }
}

/// Development builds keep their own settings and recent shelves, so running or self-testing
/// them never touches the installed app's (which may point at someone's real notes).
fn config_path(app: &AppHandle) -> Result<PathBuf> {
    let name = if cfg!(debug_assertions) { "config-dev.json" } else { "config.json" };
    Ok(app.path().app_config_dir()?.join(name))
}

fn load_config(app: &AppHandle) -> Config {
    config_path(app)
        .ok()
        .and_then(|p| std::fs::read_to_string(p).ok())
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

fn save_config(app: &AppHandle, cfg: &Config) -> Result<()> {
    let p = config_path(app)?;
    if let Some(d) = p.parent() {
        std::fs::create_dir_all(d)?;
    }
    std::fs::write(p, serde_json::to_string_pretty(cfg)?)?;
    Ok(())
}

// ---------- commands ----------

#[tauri::command]
pub fn get_settings(app: AppHandle) -> Settings {
    load_config(&app).settings
}

#[tauri::command]
pub fn save_settings(app: AppHandle, settings: Settings) -> CmdResult<()> {
    let mut cfg = load_config(&app);
    cfg.settings = settings;
    save_config(&app, &cfg).map_err(err)
}

/// Create a new, empty shelf folder at `parent/name` with a starter note, and return its path.
#[tauri::command]
pub fn create_shelf(parent: String, name: String) -> CmdResult<String> {
    (|| {
        let clean = sanitize(&name);
        if clean.is_empty() {
            bail!("Please give the shelf a name");
        }
        let dir = Path::new(&parent).join(&clean);
        if dir.exists() && std::fs::read_dir(&dir)?.next().is_some() {
            bail!("\"{clean}\" already exists and is not empty");
        }
        std::fs::create_dir_all(&dir)?;
        std::fs::write(
            dir.join("Welcome.md"),
            "# Welcome\n\nThis is your new shelf. Every note is a Markdown file in this folder.\n\n\
             - Press `⌘N` to create a note\n- Type `[[` to link notes together\n- Press `⌘G` to see the graph\n",
        )?;
        Ok(dir.to_string_lossy().into_owned())
    })()
    .map_err(err)
}

#[tauri::command]
pub fn forget_recent(app: AppHandle, path: String) -> CmdResult<()> {
    let mut cfg = load_config(&app);
    cfg.recent.retain(|p| p != &path);
    save_config(&app, &cfg).map_err(err)
}

#[tauri::command]
pub fn recent_vaults(app: AppHandle) -> Vec<String> {
    load_config(&app).recent.into_iter().filter(|p| Path::new(p).is_dir()).collect()
}

#[tauri::command]
pub fn open_vault(app: AppHandle, state: State<AppState>, path: String) -> CmdResult<VaultInfo> {
    open_vault_inner(&app, &state, &path).map_err(err)
}

fn open_vault_inner(app: &AppHandle, state: &State<AppState>, path: &str) -> Result<VaultInfo> {
    let root = std::fs::canonicalize(path).with_context(|| format!("Cannot open {path}"))?;
    if !root.is_dir() {
        bail!("{path} is not a folder");
    }
    let ledge = root.join(LEDGE_DIR);
    std::fs::create_dir_all(&ledge)?;
    // Keep the cache and trash out of git.
    let gi = ledge.join(".gitignore");
    let current = std::fs::read_to_string(&gi).unwrap_or_default();
    let missing: Vec<&str> = ["cache/", "trash/"].into_iter().filter(|l| !current.lines().any(|x| x == *l)).collect();
    if !missing.is_empty() {
        std::fs::write(&gi, format!("{current}{}\n", missing.join("\n")))?;
    }
    let _ = crate::trash::purge_older_than(&root, load_config(app).settings.trash_days);
    let index = Arc::new(Mutex::new(Index::open(&ledge.join("cache").join("index.db"))?));
    rescan(&root, &index)?;

    let (w_root, w_index, w_app) = (root.clone(), index.clone(), app.clone());
    let mut debouncer = new_debouncer(Duration::from_millis(300), move |res: DebounceEventResult| {
        let Ok(batch) = res else { return };
        // Ignore our own cache folder, hidden files and atomic-save temp files.
        let structure_changed = match &batch {
            notify_debouncer_mini::DebouncedEventBatch::Events(events) => {
                let relevant: Vec<_> = events
                    .iter()
                    .filter(|e| {
                        rel_of(&w_root, &e.path).is_some_and(|r| {
                            !r.is_empty() && !r.split('/').any(is_hidden) && !r.ends_with(TMP_SUFFIX)
                        })
                    })
                    .collect();
                if relevant.is_empty() {
                    return;
                }
                // Folder created/removed/renamed: the tree must refresh even if no note changed.
                relevant.iter().any(|e| !is_note(&e.path))
            }
            _ => true,
        };
        match rescan(&w_root, &w_index) {
            Ok(paths) if !paths.is_empty() || structure_changed => {
                let _ = w_app.emit("vault-changed", ChangeEvent { paths });
            }
            Ok(_) => {}
            Err(e) => eprintln!("rescan failed: {e:#}"),
        }
    })?;
    debouncer.watcher().watch(&root, RecursiveMode::Recursive)?;

    let root_str = root.to_string_lossy().into_owned();
    let name = root.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_else(|| root_str.clone());
    *state.vault.lock().unwrap() = Some(OpenVault { root, index, _watcher: debouncer });

    let mut cfg = load_config(app);
    cfg.recent.retain(|p| p != &root_str);
    cfg.recent.insert(0, root_str.clone());
    cfg.recent.truncate(10);
    save_config(app, &cfg)?;

    Ok(VaultInfo { root: root_str, name })
}

#[tauri::command]
pub fn close_vault(state: State<AppState>) {
    *state.vault.lock().unwrap() = None;
}

#[tauri::command]
pub fn list_tree(state: State<AppState>) -> CmdResult<Vec<TreeNode>> {
    let (root, _) = vault(&state).map_err(err)?;
    Ok(build_tree(&root, &root))
}

#[tauri::command]
pub fn read_note(state: State<AppState>, path: String) -> CmdResult<String> {
    (|| {
        let (root, _) = vault(&state)?;
        Ok(std::fs::read_to_string(resolve_in(&root, &path)?)?)
    })()
    .map_err(err)
}

#[tauri::command]
pub fn write_note(app: AppHandle, state: State<AppState>, path: String, content: String) -> CmdResult<()> {
    (|| {
        let (root, index) = vault(&state)?;
        let abs = resolve_in(&root, &path)?;
        if let Some(parent) = abs.parent() {
            std::fs::create_dir_all(parent)?;
        }
        // Write to a temp file then rename, so a crash never leaves a half-written note.
        let tmp = PathBuf::from(format!("{}{TMP_SUFFIX}", abs.display()));
        std::fs::write(&tmp, &content)?;
        std::fs::rename(&tmp, &abs)?;
        index.lock().unwrap().upsert(&path, mtime_ms(&abs), &content)?;
        // Links or tags may have changed: let the UI refresh backlinks and the graph.
        let _ = app.emit("vault-changed", ChangeEvent { paths: vec![path.clone()] });
        Ok(())
    })()
    .map_err(err)
}

/// Create a new note in `dir` (vault-relative, "" for root). Returns its path.
#[tauri::command]
pub fn create_note(state: State<AppState>, dir: String, name: String, content: Option<String>) -> CmdResult<String> {
    (|| {
        let (root, index) = vault(&state)?;
        let rel = unique_path(&root, &dir, &name, ".md")?;
        let abs = resolve_in(&root, &rel)?;
        if let Some(parent) = abs.parent() {
            std::fs::create_dir_all(parent)?;
        }
        std::fs::write(&abs, content.unwrap_or_default())?;
        reindex_file(&root, &index, &rel)?;
        Ok(rel)
    })()
    .map_err(err)
}

#[tauri::command]
pub fn create_folder(state: State<AppState>, dir: String, name: String) -> CmdResult<String> {
    (|| {
        let (root, _) = vault(&state)?;
        let rel = unique_path(&root, &dir, &name, "")?;
        std::fs::create_dir_all(resolve_in(&root, &rel)?)?;
        Ok(rel)
    })()
    .map_err(err)
}

/// Rename or move a file or folder. `new_name` is just the new file/folder name.
#[tauri::command]
pub fn rename_path(state: State<AppState>, path: String, new_name: String) -> CmdResult<String> {
    (|| {
        let (root, index) = vault(&state)?;
        let from = resolve_in(&root, &path)?;
        let mut name = sanitize(&new_name);
        if name.is_empty() {
            bail!("Name cannot be empty");
        }
        if from.is_file() && is_note(&from) && !name.to_lowercase().ends_with(".md") {
            name.push_str(".md");
        }
        let dir = path.rsplit_once('/').map(|(d, _)| d).unwrap_or("");
        let rel = if dir.is_empty() { name } else { format!("{dir}/{name}") };
        let to = resolve_in(&root, &rel)?;
        // Allow case-only renames on case-insensitive file systems.
        if to.exists() && rel.to_lowercase() != path.to_lowercase() {
            bail!("\"{}\" already exists", index::title_of(&rel));
        }
        std::fs::rename(&from, &to)?;
        rescan(&root, &index)?;
        Ok(rel)
    })()
    .map_err(err)
}

/// Move a file or folder into another folder ("" = vault root). Returns the new path.
#[tauri::command]
pub fn move_path(state: State<AppState>, path: String, to_dir: String) -> CmdResult<String> {
    (|| {
        let (root, index) = vault(&state)?;
        let from = resolve_in(&root, &path)?;
        let name = path.rsplit('/').next().unwrap_or(&path);
        let rel = if to_dir.is_empty() { name.to_string() } else { format!("{to_dir}/{name}") };
        if rel == path {
            return Ok(rel);
        }
        if format!("{rel}/").starts_with(&format!("{path}/")) {
            bail!("Cannot move a folder into itself");
        }
        let to = resolve_in(&root, &rel)?;
        if to.exists() {
            bail!("\"{name}\" already exists there");
        }
        std::fs::rename(&from, &to)?;
        rescan(&root, &index)?;
        Ok(rel)
    })()
    .map_err(err)
}

/// Delete a note or folder: into the Ledge Trash (returns the trash item) or the system trash.
#[tauri::command]
pub fn delete_path(app: AppHandle, state: State<AppState>, path: String) -> CmdResult<Option<crate::trash::TrashItem>> {
    (|| {
        let (root, index) = vault(&state)?;
        if path.is_empty() {
            bail!("Refusing to delete the vault root");
        }
        let item = if load_config(&app).settings.delete_to == "system" {
            trash::delete(resolve_in(&root, &path)?)?;
            None
        } else {
            Some(crate::trash::move_to_trash(&root, &path)?)
        };
        rescan(&root, &index)?;
        Ok(item)
    })()
    .map_err(err)
}

#[tauri::command]
pub fn list_trash(state: State<AppState>) -> CmdResult<Vec<crate::trash::TrashItem>> {
    Ok(crate::trash::list(&vault(&state).map_err(err)?.0))
}

#[tauri::command]
pub fn restore_trash(state: State<AppState>, id: String) -> CmdResult<String> {
    (|| {
        let (root, index) = vault(&state)?;
        let rel = crate::trash::restore(&root, &id)?;
        rescan(&root, &index)?;
        Ok(rel)
    })()
    .map_err(err)
}

/// Permanently delete one trash item, or everything when `id` is None.
#[tauri::command]
pub fn purge_trash(state: State<AppState>, id: Option<String>) -> CmdResult<usize> {
    (|| {
        let (root, _) = vault(&state)?;
        match id {
            Some(id) => crate::trash::purge(&root, &id).map(|_| 1),
            None => crate::trash::empty(&root),
        }
    })()
    .map_err(err)
}

/// Import files dropped from outside Ledge (e.g. Finder) into `dir`. Returns the new paths.
#[tauri::command]
pub fn import_files(state: State<AppState>, dir: String, files: Vec<(String, String)>) -> CmdResult<Vec<String>> {
    (|| {
        let (root, index) = vault(&state)?;
        let mut out = Vec::new();
        for (name, content) in files {
            let stem = name.rsplit_once('.').map(|(s, _)| s).unwrap_or(&name);
            let rel = unique_path(&root, &dir, stem, ".md")?;
            let abs = resolve_in(&root, &rel)?;
            if let Some(parent) = abs.parent() {
                std::fs::create_dir_all(parent)?;
            }
            std::fs::write(&abs, content)?;
            out.push(rel);
        }
        rescan(&root, &index)?;
        Ok(out)
    })()
    .map_err(err)
}

/// Recreate a note that was just deleted (used by "Undo"). Fails if the path is taken again.
#[tauri::command]
pub fn restore_note(state: State<AppState>, path: String, content: String) -> CmdResult<()> {
    (|| {
        let (root, index) = vault(&state)?;
        let abs = resolve_in(&root, &path)?;
        if abs.exists() {
            bail!("\"{}\" already exists", index::title_of(&path));
        }
        if let Some(parent) = abs.parent() {
            std::fs::create_dir_all(parent)?;
        }
        std::fs::write(&abs, content)?;
        reindex_file(&root, &index, &path)
    })()
    .map_err(err)
}

#[tauri::command]
pub fn note_list(state: State<AppState>) -> CmdResult<Vec<NoteMeta>> {
    (|| vault(&state)?.1.lock().unwrap().notes())().map_err(err)
}

#[tauri::command]
pub fn search(state: State<AppState>, query: String, limit: Option<u32>) -> CmdResult<Vec<SearchHit>> {
    (|| vault(&state)?.1.lock().unwrap().search(&query, limit.unwrap_or(50)))().map_err(err)
}

#[tauri::command]
pub fn backlinks(state: State<AppState>, path: String) -> CmdResult<Vec<Backlink>> {
    (|| vault(&state)?.1.lock().unwrap().backlinks(&path))().map_err(err)
}

#[tauri::command]
pub fn unlinked_mentions(state: State<AppState>, path: String) -> CmdResult<Vec<Mention>> {
    (|| vault(&state)?.1.lock().unwrap().unlinked_mentions(&path))().map_err(err)
}

#[tauri::command]
pub fn graph(state: State<AppState>) -> CmdResult<Graph> {
    (|| vault(&state)?.1.lock().unwrap().graph())().map_err(err)
}

#[tauri::command]
pub fn tags(state: State<AppState>) -> CmdResult<Vec<TagCount>> {
    (|| vault(&state)?.1.lock().unwrap().tags())().map_err(err)
}

/// Resolve a link target (as written inside [[...]]) to a note path.
#[tauri::command]
pub fn resolve_link(state: State<AppState>, target: String) -> CmdResult<Option<String>> {
    (|| vault(&state)?.1.lock().unwrap().resolve(&target))().map_err(err)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn paths_cannot_escape_vault() {
        let root = Path::new("/vault");
        assert!(resolve_in(root, "a/b.md").is_ok());
        assert!(resolve_in(root, "../etc/passwd").is_err());
        assert!(resolve_in(root, "/etc/passwd").is_err());
        assert!(resolve_in(root, "a/../../x").is_err());
    }

    #[test]
    fn rescan_picks_up_changes() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        std::fs::write(root.join("A.md"), "[[B]]").unwrap();
        std::fs::create_dir(root.join("sub")).unwrap();
        std::fs::write(root.join("sub/B.md"), "hello").unwrap();
        std::fs::create_dir(root.join(".hidden")).unwrap();
        std::fs::write(root.join(".hidden/C.md"), "x").unwrap();
        let index = Mutex::new(Index::open(&root.join(".ledge/cache/i.db")).unwrap());
        let mut first = rescan(root, &index).unwrap();
        first.sort();
        assert_eq!(first, vec!["A.md", "sub/B.md"]);
        assert!(rescan(root, &index).unwrap().is_empty());
        std::fs::remove_file(root.join("A.md")).unwrap();
        assert_eq!(rescan(root, &index).unwrap(), vec!["A.md"]);
    }

    #[test]
    fn sanitize_names() {
        assert_eq!(sanitize("  a/b:c? "), "abc");
        assert_eq!(sanitize(".hidden"), "hidden");
    }
}
