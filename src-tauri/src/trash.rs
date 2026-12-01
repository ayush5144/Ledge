//! Ledge Trash: deleted notes and folders move to `<shelf>/.ledge/trash/<id>/<name>`,
//! with a small `<id>.json` describing where they came from. They can be restored,
//! deleted permanently, or cleaned up automatically after a number of days.

use crate::vault::{resolve_in, LEDGE_DIR};
use anyhow::{bail, Context, Result};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct TrashItem {
    pub id: String,
    pub name: String,
    /// Vault-relative path it was deleted from.
    pub original_path: String,
    /// Milliseconds since the epoch.
    pub deleted_at: i64,
    pub is_dir: bool,
    /// Number of notes inside (folders only).
    pub note_count: u32,
}

static COUNTER: AtomicU32 = AtomicU32::new(0);

fn now_ms() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as i64).unwrap_or(0)
}

pub fn trash_dir(root: &Path) -> PathBuf {
    root.join(LEDGE_DIR).join("trash")
}

fn valid_id(id: &str) -> Result<()> {
    if id.is_empty() || !id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
        bail!("Invalid trash item");
    }
    Ok(())
}

fn count_notes(dir: &Path) -> u32 {
    walkdir::WalkDir::new(dir)
        .into_iter()
        .filter_map(|e| e.ok())
        .filter(|e| e.file_type().is_file() && e.path().extension().is_some_and(|x| x.eq_ignore_ascii_case("md")))
        .count() as u32
}

/// Move a vault-relative file or folder into the Ledge Trash.
pub fn move_to_trash(root: &Path, rel: &str) -> Result<TrashItem> {
    let src = resolve_in(root, rel)?;
    if !src.exists() {
        bail!("\"{rel}\" no longer exists");
    }
    let name = src.file_name().context("Nothing to delete")?.to_string_lossy().into_owned();
    let id = format!("{}-{}", now_ms(), COUNTER.fetch_add(1, Ordering::Relaxed));
    let dir = trash_dir(root).join(&id);
    std::fs::create_dir_all(&dir)?;
    let dest = dir.join(&name);
    std::fs::rename(&src, &dest).with_context(|| format!("Could not move \"{name}\" to the trash"))?;
    let is_dir = dest.is_dir();
    let item = TrashItem {
        id: id.clone(),
        name,
        original_path: rel.to_string(),
        deleted_at: now_ms(),
        is_dir,
        note_count: if is_dir { count_notes(&dest) } else { 0 },
    };
    std::fs::write(trash_dir(root).join(format!("{id}.json")), serde_json::to_string_pretty(&item)?)?;
    Ok(item)
}

pub fn list(root: &Path) -> Vec<TrashItem> {
    let Ok(entries) = std::fs::read_dir(trash_dir(root)) else { return vec![] };
    let mut items: Vec<TrashItem> = entries
        .flatten()
        .filter(|e| e.path().extension().is_some_and(|x| x == "json"))
        .filter_map(|e| std::fs::read_to_string(e.path()).ok())
        .filter_map(|s| serde_json::from_str::<TrashItem>(&s).ok())
        .filter(|item| trash_dir(root).join(&item.id).exists())
        .collect();
    items.sort_by(|a, b| b.deleted_at.cmp(&a.deleted_at));
    items
}

fn read_item(root: &Path, id: &str) -> Result<TrashItem> {
    valid_id(id)?;
    let s = std::fs::read_to_string(trash_dir(root).join(format!("{id}.json"))).context("That item is no longer in the trash")?;
    Ok(serde_json::from_str(&s)?)
}

/// Put an item back where it came from (or next to it, if that name is taken). Returns its new path.
pub fn restore(root: &Path, id: &str) -> Result<String> {
    let item = read_item(root, id)?;
    let stored = trash_dir(root).join(id).join(&item.name);
    if !stored.exists() {
        bail!("That item is no longer in the trash");
    }
    let (dir, file) = match item.original_path.rsplit_once('/') {
        Some((d, f)) => (d.to_string(), f.to_string()),
        None => (String::new(), item.original_path.clone()),
    };
    let (stem, ext) = match (item.is_dir, file.rsplit_once('.')) {
        (false, Some((s, e))) => (s.to_string(), format!(".{e}")),
        _ => (file.clone(), String::new()),
    };
    let mut rel = item.original_path.clone();
    let mut n = 1;
    while resolve_in(root, &rel)?.exists() {
        let name = if n == 1 { format!("{stem} (restored){ext}") } else { format!("{stem} (restored {n}){ext}") };
        rel = if dir.is_empty() { name } else { format!("{dir}/{name}") };
        n += 1;
    }
    let dest = resolve_in(root, &rel)?;
    if let Some(parent) = dest.parent() {
        std::fs::create_dir_all(parent)?;
    }
    std::fs::rename(&stored, &dest)?;
    purge(root, id)?;
    Ok(rel)
}

/// Permanently delete one item.
pub fn purge(root: &Path, id: &str) -> Result<()> {
    valid_id(id)?;
    let dir = trash_dir(root).join(id);
    if dir.exists() {
        std::fs::remove_dir_all(&dir)?;
    }
    let meta = trash_dir(root).join(format!("{id}.json"));
    if meta.exists() {
        std::fs::remove_file(meta)?;
    }
    Ok(())
}

/// Permanently delete everything in the trash. Returns how many items were removed.
pub fn empty(root: &Path) -> Result<usize> {
    let items = list(root);
    for item in &items {
        purge(root, &item.id)?;
    }
    Ok(items.len())
}

/// Remove items older than `days` (0 = keep forever).
pub fn purge_older_than(root: &Path, days: u32) -> Result<usize> {
    if days == 0 {
        return Ok(0);
    }
    let cutoff = now_ms() - days as i64 * 24 * 60 * 60 * 1000;
    let old: Vec<_> = list(root).into_iter().filter(|i| i.deleted_at < cutoff).collect();
    for item in &old {
        purge(root, &item.id)?;
    }
    Ok(old.len())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn trash_restore_and_purge() {
        let d = tempfile::tempdir().unwrap();
        let root = d.path();
        std::fs::create_dir_all(root.join("Ideas")).unwrap();
        std::fs::write(root.join("Ideas/A.md"), "hello").unwrap();
        std::fs::write(root.join("Ideas/B.md"), "b").unwrap();

        let a = move_to_trash(root, "Ideas/A.md").unwrap();
        assert!(!root.join("Ideas/A.md").exists());
        let folder = move_to_trash(root, "Ideas").unwrap();
        assert_eq!(folder.note_count, 1);
        assert_eq!(list(root).len(), 2);

        // Restoring a note whose folder is gone recreates the folder.
        assert_eq!(restore(root, &a.id).unwrap(), "Ideas/A.md");
        assert_eq!(std::fs::read_to_string(root.join("Ideas/A.md")).unwrap(), "hello");
        // Restoring the folder now collides with the recreated one.
        assert_eq!(restore(root, &folder.id).unwrap(), "Ideas (restored)");
        assert!(root.join("Ideas (restored)/B.md").exists());
        assert!(list(root).is_empty());

        let b = move_to_trash(root, "Ideas/A.md").unwrap();
        assert_eq!(purge_older_than(root, 30).unwrap(), 0);
        purge(root, &b.id).unwrap();
        assert!(list(root).is_empty());
        assert!(purge(root, "../escape").is_err());
    }
}
