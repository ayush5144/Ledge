//! SQLite index over the vault. It is a cache: delete it and it gets rebuilt from the files.

use crate::parse;
use anyhow::Result;
use rusqlite::{params, Connection};
use serde::Serialize;
use std::collections::{HashMap, HashSet};
use std::path::Path;

const SCHEMA_VERSION: i64 = 1;

pub struct Index {
    conn: Connection,
}

#[derive(Serialize, Clone)]
pub struct NoteMeta {
    pub path: String,
    pub title: String,
    pub mtime: i64,
}

#[derive(Serialize)]
pub struct SearchHit {
    pub path: String,
    pub title: String,
    /// Snippet with matches wrapped in \u{2} ... \u{3}.
    pub snippet: String,
}

#[derive(Serialize)]
pub struct Backlink {
    pub path: String,
    pub title: String,
    pub contexts: Vec<String>,
}

/// A plain-text mention of a note's title in another note (not linked yet).
#[derive(Serialize)]
pub struct Mention {
    pub path: String,
    pub title: String,
    /// The full line, as written, containing the mention.
    pub context: String,
    /// The text that matched (may differ in case from the title).
    pub text: String,
}

#[derive(Serialize)]
pub struct GraphNode {
    pub id: String,
    pub title: String,
    pub ghost: bool,
    pub degree: u32,
}

#[derive(Serialize)]
pub struct GraphLink {
    pub source: String,
    pub target: String,
}

#[derive(Serialize)]
pub struct Graph {
    pub nodes: Vec<GraphNode>,
    pub links: Vec<GraphLink>,
}

#[derive(Serialize)]
pub struct TagCount {
    pub tag: String,
    pub count: u32,
}

pub fn title_of(path: &str) -> String {
    let name = path.rsplit('/').next().unwrap_or(path);
    name.strip_suffix(".md").unwrap_or(name).to_string()
}

fn noext_lower(path: &str) -> String {
    path.strip_suffix(".md").unwrap_or(path).to_lowercase()
}

fn dir_of(path: &str) -> &str {
    path.rsplit_once('/').map(|(d, _)| d).unwrap_or("")
}

/// Maps link keys to note paths.
pub struct Resolver {
    by_stem: HashMap<String, Vec<String>>,
    by_path: HashMap<String, String>,
}

impl Resolver {
    pub fn new(paths: impl IntoIterator<Item = String>) -> Self {
        let mut by_stem: HashMap<String, Vec<String>> = HashMap::new();
        let mut by_path = HashMap::new();
        for p in paths {
            by_stem.entry(title_of(&p).to_lowercase()).or_default().push(p.clone());
            by_path.insert(noext_lower(&p), p);
        }
        for v in by_stem.values_mut() {
            v.sort_by_key(|p| (p.len(), p.clone()));
        }
        Resolver { by_stem, by_path }
    }

    pub fn resolve(&self, key: &str) -> Option<String> {
        if let Some(exact) = key.strip_prefix('/') {
            return self.by_path.get(exact).cloned();
        }
        if let Some(p) = self.by_path.get(key) {
            return Some(p.clone());
        }
        if key.contains('/') {
            let suffix = format!("/{key}");
            return self
                .by_path
                .iter()
                .filter(|(k, _)| k.ends_with(&suffix))
                .map(|(_, v)| v.clone())
                .min_by_key(|p| p.len());
        }
        self.by_stem.get(key).and_then(|v| v.first().cloned())
    }
}

impl Index {
    pub fn open(db_path: &Path) -> Result<Self> {
        if let Some(dir) = db_path.parent() {
            std::fs::create_dir_all(dir)?;
        }
        let conn = Connection::open(db_path)?;
        conn.execute_batch("PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;")?;
        let version: i64 = conn.query_row("PRAGMA user_version", [], |r| r.get(0))?;
        if version != SCHEMA_VERSION {
            conn.execute_batch(
                "DROP TABLE IF EXISTS notes; DROP TABLE IF EXISTS links; DROP TABLE IF EXISTS tags;
                 DROP TABLE IF EXISTS notes_fts;",
            )?;
        }
        conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS notes (
                path TEXT PRIMARY KEY,
                mtime INTEGER NOT NULL,
                frontmatter TEXT
             );
             CREATE TABLE IF NOT EXISTS links (
                src TEXT NOT NULL,
                key TEXT NOT NULL,
                raw TEXT NOT NULL,
                context TEXT NOT NULL
             );
             CREATE INDEX IF NOT EXISTS links_src ON links(src);
             CREATE INDEX IF NOT EXISTS links_key ON links(key);
             CREATE TABLE IF NOT EXISTS tags (path TEXT NOT NULL, tag TEXT NOT NULL);
             CREATE INDEX IF NOT EXISTS tags_path ON tags(path);
             CREATE VIRTUAL TABLE IF NOT EXISTS notes_fts USING fts5(
                path UNINDEXED, title, body, tokenize = 'unicode61 remove_diacritics 2'
             );",
        )?;
        conn.execute_batch(&format!("PRAGMA user_version = {SCHEMA_VERSION}"))?;
        Ok(Index { conn })
    }

    pub fn stored_mtimes(&self) -> Result<HashMap<String, i64>> {
        let mut stmt = self.conn.prepare("SELECT path, mtime FROM notes")?;
        let rows = stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

    pub fn upsert(&mut self, path: &str, mtime: i64, content: &str) -> Result<()> {
        let parsed = parse::parse(content, dir_of(path));
        let tx = self.conn.transaction()?;
        remove_in(&tx, path)?;
        tx.execute(
            "INSERT INTO notes (path, mtime, frontmatter) VALUES (?1, ?2, ?3)",
            params![path, mtime, parsed.frontmatter.as_ref().map(|v| v.to_string())],
        )?;
        {
            let mut ins = tx.prepare_cached("INSERT INTO links (src, key, raw, context) VALUES (?1, ?2, ?3, ?4)")?;
            for l in &parsed.links {
                ins.execute(params![path, l.key, l.raw, l.context])?;
            }
            let mut ins = tx.prepare_cached("INSERT INTO tags (path, tag) VALUES (?1, ?2)")?;
            for t in &parsed.tags {
                ins.execute(params![path, t])?;
            }
        }
        tx.execute(
            "INSERT INTO notes_fts (path, title, body) VALUES (?1, ?2, ?3)",
            params![path, title_of(path), &content[parsed.body_start..]],
        )?;
        tx.commit()?;
        Ok(())
    }

    pub fn remove(&mut self, path: &str) -> Result<()> {
        let tx = self.conn.transaction()?;
        remove_in(&tx, path)?;
        tx.commit()?;
        Ok(())
    }

    pub fn notes(&self) -> Result<Vec<NoteMeta>> {
        let mut stmt = self.conn.prepare("SELECT path, mtime FROM notes ORDER BY path")?;
        let rows = stmt.query_map([], |r| {
            let path: String = r.get(0)?;
            Ok(NoteMeta { title: title_of(&path), path, mtime: r.get(1)? })
        })?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

    fn resolver(&self) -> Result<Resolver> {
        let mut stmt = self.conn.prepare("SELECT path FROM notes")?;
        let paths = stmt.query_map([], |r| r.get::<_, String>(0))?.collect::<Result<Vec<_>, _>>()?;
        Ok(Resolver::new(paths))
    }

    pub fn resolve(&self, target: &str) -> Result<Option<String>> {
        Ok(self.resolver()?.resolve(&parse::normalize_key(target)))
    }

    pub fn search(&self, query: &str, limit: u32) -> Result<Vec<SearchHit>> {
        let terms: Vec<String> = query
            .split_whitespace()
            .map(|t| t.replace('"', ""))
            .filter(|t| !t.is_empty())
            .map(|t| format!("\"{t}\"*"))
            .collect();
        if terms.is_empty() {
            return Ok(vec![]);
        }
        let fts = terms.join(" ");
        let mut stmt = self.conn.prepare(
            "SELECT path, snippet(notes_fts, 2, char(2), char(3), '…', 16)
             FROM notes_fts WHERE notes_fts MATCH ?1
             ORDER BY bm25(notes_fts, 0.0, 10.0, 1.0) LIMIT ?2",
        )?;
        let rows = stmt.query_map(params![fts, limit], |r| {
            let path: String = r.get(0)?;
            Ok(SearchHit { title: title_of(&path), path, snippet: r.get(1)? })
        })?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

    pub fn backlinks(&self, path: &str) -> Result<Vec<Backlink>> {
        let resolver = self.resolver()?;
        let mut stmt = self.conn.prepare("SELECT src, key, context FROM links WHERE src != ?1")?;
        let rows = stmt.query_map([path], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, String>(2)?)))?;
        let mut grouped: Vec<Backlink> = Vec::new();
        let mut pos: HashMap<String, usize> = HashMap::new();
        let mut cache: HashMap<String, Option<String>> = HashMap::new();
        for row in rows {
            let (src, key, context) = row?;
            let target = cache.entry(key.clone()).or_insert_with(|| resolver.resolve(&key));
            if target.as_deref() != Some(path) {
                continue;
            }
            let i = *pos.entry(src.clone()).or_insert_with(|| {
                grouped.push(Backlink { title: title_of(&src), path: src.clone(), contexts: vec![] });
                grouped.len() - 1
            });
            if !grouped[i].contexts.contains(&context) {
                grouped[i].contexts.push(context);
            }
        }
        grouped.sort_by(|a, b| a.title.to_lowercase().cmp(&b.title.to_lowercase()));
        Ok(grouped)
    }

    /// Notes that mention `path`'s title in plain text without linking to it.
    pub fn unlinked_mentions(&self, path: &str) -> Result<Vec<Mention>> {
        let title = title_of(path);
        if title.chars().count() < 2 {
            return Ok(vec![]);
        }
        let linked: HashSet<String> = self.backlinks(path)?.into_iter().map(|b| b.path).collect();
        let phrase = format!("\"{}\"", title.replace('"', ""));
        let mut stmt = self.conn.prepare("SELECT path, body FROM notes_fts WHERE notes_fts MATCH ?1 LIMIT 200")?;
        let rows = stmt.query_map([&phrase], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))?;
        let pattern = regex::Regex::new(&format!(r"(?i)(^|[^\p{{L}}\p{{N}}_]){}($|[^\p{{L}}\p{{N}}_])", regex::escape(&title)))?;
        let mut out = Vec::new();
        for row in rows {
            let (src, body) = row?;
            if src == path || linked.contains(&src) {
                continue;
            }
            let masked = crate::parse::mask_links(&crate::parse::mask_code(&body));
            for (line, original) in masked.lines().zip(body.lines()) {
                if let Some(m) = pattern.captures(line) {
                    let whole = m.get(0).unwrap();
                    let start = whole.start() + m.get(1).map_or(0, |g| g.len());
                    let end = start + title.len();
                    if let Some(text) = original.get(start..end) {
                        out.push(Mention { title: title_of(&src), path: src.clone(), context: original.trim().to_string(), text: text.to_string() });
                    }
                }
            }
        }
        out.sort_by(|a, b| a.title.to_lowercase().cmp(&b.title.to_lowercase()));
        Ok(out)
    }

    pub fn graph(&self) -> Result<Graph> {
        let notes = self.notes()?;
        let resolver = Resolver::new(notes.iter().map(|n| n.path.clone()));
        let mut nodes: Vec<GraphNode> = notes
            .iter()
            .map(|n| GraphNode { id: n.path.clone(), title: n.title.clone(), ghost: false, degree: 0 })
            .collect();
        let mut index_of: HashMap<String, usize> = nodes.iter().enumerate().map(|(i, n)| (n.id.clone(), i)).collect();

        let mut stmt = self.conn.prepare("SELECT src, key, raw FROM links")?;
        let rows = stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, String>(2)?)))?;
        let mut seen = HashSet::new();
        let mut links = Vec::new();
        for row in rows {
            let (src, key, raw) = row?;
            let target = match resolver.resolve(&key) {
                Some(p) => p,
                None => {
                    // Links to non-markdown files (images etc.) are not graph nodes.
                    let last = raw.rsplit('/').next().unwrap_or(&raw);
                    if last.contains('.') && !last.ends_with(".md") {
                        continue;
                    }
                    let id = format!("ghost:{}", key.trim_start_matches('/'));
                    if !index_of.contains_key(&id) {
                        index_of.insert(id.clone(), nodes.len());
                        nodes.push(GraphNode { id: id.clone(), title: title_of(&raw), ghost: true, degree: 0 });
                    }
                    id
                }
            };
            if target == src || !seen.insert((src.clone(), target.clone())) {
                continue;
            }
            nodes[index_of[&src]].degree += 1;
            nodes[index_of[&target]].degree += 1;
            links.push(GraphLink { source: src, target });
        }
        Ok(Graph { nodes, links })
    }

    pub fn tags(&self) -> Result<Vec<TagCount>> {
        let mut stmt = self.conn.prepare("SELECT tag, COUNT(DISTINCT path) FROM tags GROUP BY tag ORDER BY tag")?;
        let rows = stmt.query_map([], |r| Ok(TagCount { tag: r.get(0)?, count: r.get(1)? }))?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

}

fn remove_in(conn: &Connection, path: &str) -> Result<()> {
    conn.execute("DELETE FROM notes WHERE path = ?1", [path])?;
    conn.execute("DELETE FROM links WHERE src = ?1", [path])?;
    conn.execute("DELETE FROM tags WHERE path = ?1", [path])?;
    conn.execute("DELETE FROM notes_fts WHERE path = ?1", [path])?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn index() -> (tempfile::TempDir, Index) {
        let dir = tempfile::tempdir().unwrap();
        let idx = Index::open(&dir.path().join("i.db")).unwrap();
        (dir, idx)
    }

    #[test]
    fn resolver_prefers_shortest_path() {
        let r = Resolver::new(vec!["a/b/Note.md".into(), "Note.md".into(), "x/Other.md".into()]);
        assert_eq!(r.resolve("note").as_deref(), Some("Note.md"));
        assert_eq!(r.resolve("b/note").as_deref(), Some("a/b/Note.md"));
        assert_eq!(r.resolve("/x/other").as_deref(), Some("x/Other.md"));
        assert_eq!(r.resolve("missing"), None);
    }

    #[test]
    fn backlinks_graph_and_search() {
        let (_d, mut idx) = index();
        idx.upsert("A.md", 1, "Links to [[B]] and [[Ghost]]").unwrap();
        idx.upsert("folder/B.md", 1, "---\ntags: [x]\n---\nBack to [[A]] about rust programming").unwrap();

        let bl = idx.backlinks("folder/B.md").unwrap();
        assert_eq!(bl.len(), 1);
        assert_eq!(bl[0].path, "A.md");

        let g = idx.graph().unwrap();
        assert_eq!(g.nodes.len(), 3);
        assert_eq!(g.links.len(), 3);
        assert!(g.nodes.iter().any(|n| n.ghost && n.title == "Ghost"));

        let hits = idx.search("progr", 10).unwrap();
        assert_eq!(hits[0].path, "folder/B.md");

        assert_eq!(idx.tags().unwrap()[0].tag, "x");

        idx.upsert("Deep Work.md", 1, "a note").unwrap();
        idx.upsert("C.md", 1, "Talks about deep work, plus `Deep Work` in code and [[Deep Work]] linked").unwrap();
        idx.upsert("D.md", 1, "Mentions deep work here\nand [[Deep Work|this]] but Deep Work again\nand deep workflow (no match)").unwrap();
        idx.upsert("E.md", 1, "Plain DEEP WORK mention").unwrap();
        let m = idx.unlinked_mentions("Deep Work.md").unwrap();
        // C and D link to it already, so only E counts.
        assert_eq!(m.iter().map(|x| x.path.as_str()).collect::<Vec<_>>(), vec!["E.md"]);
        assert_eq!(m[0].text, "DEEP WORK");

        idx.remove("A.md").unwrap();
        assert!(idx.backlinks("folder/B.md").unwrap().is_empty());
    }
}
