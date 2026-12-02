//! Markdown parsing for the index: frontmatter, wikilinks, markdown links, tags.

use regex::Regex;
use serde_json::Value;
use std::sync::LazyLock;

#[derive(Debug, Clone, PartialEq)]
pub struct Link {
    /// Normalised lookup key: lowercase, forward slashes, no `.md`.
    /// Contains a `/` when the link names a path rather than just a note name.
    pub key: String,
    /// The text as written (without alias/heading), used for ghost node labels.
    pub raw: String,
    /// The full line the link appears on, for backlink context.
    pub context: String,
}

#[derive(Debug, Default)]
pub struct Parsed {
    pub frontmatter: Option<Value>,
    pub body_start: usize,
    pub links: Vec<Link>,
    pub tags: Vec<String>,
}

static WIKILINK: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"!?\[\[([^\[\]\|#\^\n]+)(?:[#\^][^\[\]\|\n]*)?(?:\|[^\[\]\n]*)?\]\]").unwrap());
static MDLINK: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"\[[^\]\n]*\]\(<?([^)\s>]+\.md)(?:#[^)\s>]*)?>?\)").unwrap());
static TAG: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?:^|[\s(,])#([\p{L}\p{N}_][\p{L}\p{N}_/\-]*)").unwrap());

/// Split leading YAML frontmatter. Returns (parsed value, byte offset where the body starts).
pub fn split_frontmatter(src: &str) -> (Option<Value>, usize) {
    let first_nl = match src.find('\n') {
        Some(i) => i,
        None => return (None, 0),
    };
    if src[..first_nl].trim_end() != "---" {
        return (None, 0);
    }
    let mut offset = first_nl + 1;
    for line in src[first_nl + 1..].split_inclusive('\n') {
        let t = line.trim_end();
        if t == "---" || t == "..." {
            let yaml = &src[first_nl + 1..offset];
            let end = offset + line.len();
            let value = serde_yaml::from_str::<Value>(yaml).ok().filter(|v| !v.is_null());
            return (value, end);
        }
        offset += line.len();
    }
    (None, 0)
}

/// Replace fenced code blocks and inline code with spaces so links/tags inside them are ignored.
/// Byte length and line structure are preserved.
pub fn mask_code(src: &str) -> String {
    let mut out = String::with_capacity(src.len());
    let mut fence: Option<String> = None;
    for line in src.split_inclusive('\n') {
        let trimmed = line.trim_start();
        let marker: String = trimmed.chars().take_while(|c| *c == '`' || *c == '~').collect();
        if let Some(open) = &fence {
            if marker.len() >= open.len() && marker.starts_with(&open[..1]) {
                fence = None;
            }
            out.push_str(&blank(line));
            continue;
        }
        if marker.len() >= 3 && (marker.chars().all(|c| c == '`') || marker.chars().all(|c| c == '~')) {
            fence = Some(marker);
            out.push_str(&blank(line));
            continue;
        }
        out.push_str(&mask_inline_code(line));
    }
    out
}

/// Replace every character with spaces of the same byte length, keeping newlines.
fn blank(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for c in s.chars() {
        if c == '\n' {
            out.push('\n');
        } else {
            out.extend(std::iter::repeat_n(' ', c.len_utf8()));
        }
    }
    out
}

fn mask_inline_code(line: &str) -> String {
    let mut out = String::with_capacity(line.len());
    let mut in_code = false;
    for c in line.chars() {
        if c == '`' {
            in_code = !in_code;
            out.push(' ');
        } else if in_code && c != '\n' {
            out.extend(std::iter::repeat_n(' ', c.len_utf8()));
        } else {
            out.push(c);
        }
    }
    out
}

/// Replace `[[wikilinks]]` and `[text](links)` with spaces of the same byte length.
pub fn mask_links(src: &str) -> String {
    static LINKS: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"!?\[\[[^\]\n]*\]\]|\[[^\]\n]*\]\([^)\n]*\)").unwrap());
    LINKS.replace_all(src, |c: &regex::Captures| blank(&c[0])).into_owned()
}

pub fn normalize_key(target: &str) -> String {
    let t = target.trim().replace('\\', "/");
    let t = t.trim_start_matches("./").trim_start_matches('/');
    let t = t.strip_suffix(".md").unwrap_or(t);
    t.to_lowercase()
}

/// Parse a note. `note_dir` is the vault-relative folder of the note (e.g. "projects/x"),
/// used to resolve relative markdown links.
pub fn parse(src: &str, note_dir: &str) -> Parsed {
    let (frontmatter, body_start) = split_frontmatter(src);
    let body = &src[body_start..];
    let masked = mask_code(body);

    let mut links = Vec::new();
    let mut tags = Vec::new();

    let original_lines: Vec<&str> = body.lines().collect();
    for (i, line) in masked.lines().enumerate() {
        let context = original_lines.get(i).copied().unwrap_or("").trim().to_string();
        for cap in WIKILINK.captures_iter(line) {
            let raw = cap[1].trim().to_string();
            if raw.is_empty() {
                continue;
            }
            links.push(Link { key: normalize_key(&raw), raw, context: context.clone() });
        }
        for cap in MDLINK.captures_iter(line) {
            let url = &cap[1];
            if url.contains("://") {
                continue;
            }
            let decoded = percent_decode(url);
            let joined = join_relative(note_dir, &decoded);
            let raw = joined.strip_suffix(".md").unwrap_or(&joined).to_string();
            links.push(Link { key: format!("/{}", normalize_key(&joined)), raw, context: context.clone() });
        }
        for cap in TAG.captures_iter(line) {
            let tag = cap[1].trim_end_matches('/').to_string();
            if tag.chars().all(|c| c.is_ascii_digit()) {
                continue;
            }
            tags.push(tag.to_lowercase());
        }
    }

    if let Some(fm) = &frontmatter {
        if let Some(t) = fm.get("tags").or_else(|| fm.get("tag")) {
            match t {
                Value::String(s) => tags.extend(
                    s.split(|c: char| c == ',' || c.is_whitespace())
                        .filter(|s| !s.is_empty())
                        .map(|s| s.trim_start_matches('#').to_lowercase()),
                ),
                Value::Array(a) => tags.extend(
                    a.iter().filter_map(|v| v.as_str()).map(|s| s.trim_start_matches('#').to_lowercase()),
                ),
                _ => {}
            }
        }
    }
    tags.sort();
    tags.dedup();

    Parsed { frontmatter, body_start, links, tags }
}

fn percent_decode(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let Ok(b) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                out.push(b);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// Join a relative link onto a vault-relative folder, resolving `.` and `..`.
fn join_relative(dir: &str, rel: &str) -> String {
    let mut parts: Vec<&str> = if rel.starts_with('/') {
        Vec::new()
    } else {
        dir.split('/').filter(|p| !p.is_empty()).collect()
    };
    for seg in rel.split('/') {
        match seg {
            "" | "." => {}
            ".." => {
                parts.pop();
            }
            s => parts.push(s),
        }
    }
    parts.join("/")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn frontmatter_is_split() {
        let src = "---\ntitle: Hi\ntags: [a, b]\n---\n# Body\n";
        let (fm, start) = split_frontmatter(src);
        assert_eq!(fm.unwrap()["title"], "Hi");
        assert_eq!(&src[start..], "# Body\n");
    }

    #[test]
    fn no_frontmatter() {
        let (fm, start) = split_frontmatter("# Just a note\n---\n");
        assert!(fm.is_none());
        assert_eq!(start, 0);
    }

    #[test]
    fn wikilinks_with_alias_and_heading() {
        let p = parse("See [[Deep Work|the book]] and [[Folder/Other#Intro]] and ![[img.png]]", "");
        let keys: Vec<_> = p.links.iter().map(|l| l.key.as_str()).collect();
        assert_eq!(keys, vec!["deep work", "folder/other", "img.png"]);
        assert_eq!(p.links[0].raw, "Deep Work");
    }

    #[test]
    fn links_in_code_are_ignored() {
        let src = "```\n[[Nope]] #nope\n```\n`[[Nope2]]` real [[Yes]] #yes";
        let p = parse(src, "");
        assert_eq!(p.links.len(), 1);
        assert_eq!(p.links[0].key, "yes");
        assert_eq!(p.tags, vec!["yes"]);
    }

    #[test]
    fn markdown_links_resolve_relative() {
        let p = parse("[x](../Other%20Note.md) [web](https://a.com/x.md)", "a/b");
        assert_eq!(p.links.len(), 1);
        assert_eq!(p.links[0].key, "/a/other note");
    }

    #[test]
    fn tags_from_body_and_frontmatter() {
        let p = parse("---\ntags: [Reading, \"#books\"]\n---\nText #idea/sub and #123 and a#notag", "");
        assert_eq!(p.tags, vec!["books", "idea/sub", "reading"]);
    }

    #[test]
    fn headings_are_not_tags() {
        let p = parse("# Heading\n## Another", "");
        assert!(p.tags.is_empty());
    }
}
