//! What GitHub says about a release. Everything in it is text from outside, so it is read with care: a version is three numbers, a file has exactly the address it must have,
//! and of the notes only plain words are left.
use serde_json::Value;

pub const LATEST: &str = "https://api.github.com/repos/faysaliteng/swoopdive/releases/latest";
pub const FILES: &str = "https://github.com/faysaliteng/swoopdive/releases/download/";
pub const PAGE: &str = "https://github.com/faysaliteng/swoopdive/releases/tag/";
/// Where github.com sends a download on to.
pub const STORES: [&str; 2] = ["release-assets.githubusercontent.com", "objects.githubusercontent.com"];
pub const SUMS: &str = "SHA256SUMS.txt";
const LARGEST: u64 = 1_500_000_000;

pub fn parts(v: &str) -> Option<[u32; 3]> {
    let v = v.strip_prefix('v').unwrap_or(v); let mut out = [0; 3]; let mut n = 0;
    for p in v.split('.') { if n == 3 || p.is_empty() || p.len() > 6 || !p.bytes().all(|b| b.is_ascii_digit()) { return None; } out[n] = p.parse().ok()?; n += 1; }
    (n == 3).then_some(out)
}
/// Is `a` a later version than `b`? The same one is not, and neither is anything that is no version.
pub fn newer(a: &str, b: &str) -> bool { matches!((parts(a), parts(b)), (Some(x), Some(y)) if x > y) }

/// The files of a release that fit this computer, the best one first; empty for one there is no SwoopDive for. The names are those that every version so far looks for, and must stay.
/// `image`: SwoopDive runs as an AppImage. Windows on ARM takes the Intel one when there is no other: Windows runs it all the same.
pub fn file_for(platform: &str, arch: &str, version: &str, image: bool) -> Vec<String> {
    let arm = arch == "arm64"; if !arm && arch != "x64" { return vec![]; }
    let ends: &[&str] = match (platform, arm, image) {
        ("darwin", true, _) => &["mac-arm64.dmg"], ("darwin", false, _) => &["mac-x64.dmg"], ("win32", true, _) => &["win-arm64.exe", "win-x64.exe"], ("win32", false, _) => &["win-x64.exe"],
        ("linux", true, true) => &["linux-arm64.AppImage"], ("linux", false, true) => &["linux-x86_64.AppImage"], ("linux", true, false) => &["linux-arm64.deb"], ("linux", false, false) => &["linux-amd64.deb"], _ => &[],
    };
    ends.iter().map(|e| format!("{}-{version}-{e}", crate::NAME)).collect()
}

#[derive(Debug, Clone, PartialEq)]
pub struct Item { pub name: String, pub size: u64, pub url: String, pub digest: String }
#[derive(Debug, Clone, PartialEq)]
pub struct Release { pub version: String, pub tag: String, pub at: i64, pub notes: Vec<String>, pub more: bool, pub files: Vec<Item> }

fn hex64(s: &str) -> Option<String> { (s.len() == 64 && s.bytes().all(|b| b.is_ascii_hexdigit())).then(|| s.to_ascii_lowercase()) }

/// What GitHub says about the newest release, or None when that is no version of the app. A file whose address is not the one it has to have is left out.
pub fn release(j: &Value) -> Option<Release> {
    let yes = |k: &str| j.get(k).and_then(Value::as_bool).unwrap_or(false); if yes("draft") || yes("prerelease") { return None; }
    let tag = j.get("tag_name")?.as_str()?.to_string(); let [a, b, c] = parts(&tag)?; let text = |k: &str| j.get(k).and_then(Value::as_str).unwrap_or("");
    let mut files = vec![];
    for f in j.get("assets").and_then(Value::as_array).into_iter().flatten() {
        let (Some(name), Some(size), Some(url)) = (f.get("name").and_then(Value::as_str), f.get("size").and_then(Value::as_u64), f.get("browser_download_url").and_then(Value::as_str)) else { continue };
        if name.is_empty() || name.len() > 120 || !name.bytes().all(|b| b.is_ascii_alphanumeric() || b"_.-".contains(&b)) || size == 0 || size >= LARGEST || url != format!("{FILES}{tag}/{name}") { continue; }
        let digest = f.get("digest").and_then(Value::as_str).and_then(|d| d.get(..7).filter(|p| p.eq_ignore_ascii_case("sha256:")).and_then(|_| hex64(&d[7..]))).unwrap_or_default();
        files.push(Item { name: name.into(), size, url: url.into(), digest });
    }
    let (notes, more) = plain(text("body")); Some(Release { version: format!("{a}.{b}.{c}"), tag, at: time_of(text("published_at")), notes, more, files })
}

/// "2026-12-27T10:00:00Z" in milliseconds since 1970; 0 for anything else.
pub fn time_of(s: &str) -> i64 {
    let b = s.as_bytes(); if b.len() < 20 || b[4] != b'-' || b[7] != b'-' || b[10] != b'T' || b[13] != b':' || b[16] != b':' || !s.ends_with('Z') || !s.is_ascii() { return 0; }
    let n = |r: std::ops::Range<usize>| s[r].parse::<i64>().ok(); let (Some(y), Some(m), Some(d), Some(h), Some(i), Some(e)) = (n(0..4), n(5..7), n(8..10), n(11..13), n(14..16), n(17..19)) else { return 0 };
    if !(1..=12).contains(&m) || !(1..=31).contains(&d) || h > 23 || i > 59 || e > 60 { return 0; }
    let y2 = if m <= 2 { y - 1 } else { y }; let era = y2.div_euclid(400); let yoe = y2 - era * 400; let doy = (153 * (if m > 2 { m - 3 } else { m + 9 }) + 2) / 5 + d - 1; let days = era * 146097 + yoe * 365 + yoe / 4 - yoe / 100 + doy - 719468;
    (days * 86400 + h * 3600 + i * 60 + e) * 1000
}

/// The SHA-256 of one file out of SHA256SUMS.txt; empty when it is not there or stands there twice with different numbers.
pub fn sum_of(text: &str, name: &str) -> String {
    let mut found: Vec<String> = vec![];
    for l in text.split('\n') { let (Some(h), Some(rest)) = (l.get(..64).and_then(hex64), l.get(64..)) else { continue }; let Some(n) = rest.strip_prefix("  ").or_else(|| rest.strip_prefix(" *")) else { continue }; if n.trim_end() == name && !found.contains(&h) { found.push(h); } }
    if found.len() == 1 { found.remove(0) } else { String::new() }
}

// ---- the notes in plain words ----

fn at(c: &[char], i: usize, what: &str) -> bool { what.chars().enumerate().all(|(k, w)| c.get(i + k).is_some_and(|x| x.eq_ignore_ascii_case(&w))) }
fn from(c: &[char], i: usize, what: &str) -> Option<usize> { (i..c.len()).find(|&k| at(c, k, what)) }
/// Takes out every piece that `end_of` finds the end of; `put` is what stands there instead.
fn without(c: &[char], end_of: impl Fn(&[char], usize) -> Option<(usize, Vec<char>)>) -> Vec<char> { let mut out = Vec::with_capacity(c.len()); let mut i = 0; while i < c.len() { match end_of(c, i) { Some((e, put)) if e > i => { out.extend(put); i = e; } _ => { out.push(c[i]); i += 1; } } } out }
fn word(c: Option<&char>) -> bool { c.is_some_and(|c| c.is_ascii_alphanumeric() || *c == '_') }

fn comment(c: &[char], i: usize) -> Option<(usize, Vec<char>)> { at(c, i, "<!--").then(|| (from(c, i + 4, "-->").map_or(c.len(), |e| e + 3), vec![])) }
fn script(c: &[char], i: usize) -> Option<(usize, Vec<char>)> {
    let tag = ["script", "style"].into_iter().find(|t| at(c, i, "<") && at(c, i + 1, t) && !word(c.get(i + 1 + t.len())))?; let mut k = i + 1 + tag.len();
    loop { let Some(e) = from(c, k, "</") else { return Some((c.len(), vec![])) }; if at(c, e + 2, tag) { let mut j = e + 2 + tag.len(); while c.get(j).is_some_and(|x| x.is_whitespace()) { j += 1; } if c.get(j) == Some(&'>') { return Some((j + 1, vec![])); } } k = e + 1; }
}
fn html(c: &[char], i: usize) -> Option<(usize, Vec<char>)> {
    if c[i] != '<' { return None; } let k = i + 1 + usize::from(c.get(i + 1) == Some(&'/')); if !c.get(k)?.is_ascii_alphabetic() { return None; }
    let e = (k..c.len()).find(|&j| c[j] == '<' || c[j] == '>')?; (c[e] == '>').then(|| (e + 1, vec![]))
}
/// `[words](address)`, where the address may hold round brackets one deep. `i` is the square bracket. Gives the end and the words.
fn link(c: &[char], i: usize) -> Option<(usize, Vec<char>)> {
    if c.get(i) != Some(&'[') { return None; } let close = (i + 1..c.len()).find(|&j| c[j] == ']')?; if c.get(close + 1) != Some(&'(') { return None; } let mut j = close + 2;
    loop { match c.get(j)? { ')' => return Some((j + 1, c[i + 1..close].to_vec())), '(' => { j = (j + 1..c.len()).find(|&k| c[k] == '(' || c[k] == ')')?; if c[j] == '(' { return None; } j += 1; } _ => j += 1 } }
}
fn picture(c: &[char], i: usize) -> Option<(usize, Vec<char>)> { if c[i] != '!' { return None; } link(c, i + 1).map(|(e, _)| (e, vec![])) }
fn hidden(c: char) -> bool { matches!(c, '\u{0}'..='\u{9}' | '\u{b}'..='\u{1f}' | '\u{7f}'..='\u{9f}' | '\u{200b}' | '\u{200e}' | '\u{200f}' | '\u{202a}'..='\u{202e}' | '\u{2066}'..='\u{2069}' | '\u{feff}') }

const LINES: usize = 9; const LETTERS: usize = 900;
/// The first lines of the release notes in plain words: the signs of Markdown and everything that is HTML are taken out. The page shows them as text besides, so nothing in them can do anything.
/// The second value: is there more than that?
pub fn plain(notes: &str) -> (Vec<String>, bool) {
    let mut c: Vec<char> = notes.chars().take(40000).filter(|c| *c != '\r').collect(); c = without(&c, comment); c = without(&c, script); c = without(&c, html); c = without(&c, picture); c = without(&c, link);
    let text: String = c.into_iter().collect::<String>().replace("**", "").replace('`', "").chars().map(|c| if hidden(c) { ' ' } else { c }).collect(); let mut all = vec![];
    for l in text.split('\n') {
        let mut l = l.to_string(); let t = l.trim_start(); let n = t.bytes().take_while(|b| *b == b'#').count(); if (1..=6).contains(&n) && t[n..].starts_with(char::is_whitespace) { l = t[n..].trim_start().to_string(); }
        let t = l.trim_start(); if t.starts_with(['-', '*', '+']) && t[1..].starts_with(char::is_whitespace) { l = format!("• {}", t[1..].trim_start()); }
        let l = l.split_whitespace().collect::<Vec<_>>().join(" "); if l.is_empty() || l.starts_with('|') || l.chars().all(|c| "|:-".contains(c) || c.is_whitespace()) { continue; } all.push(l);
    }
    let mut out: Vec<String> = vec![]; let mut n = 0;
    for l in &all { if out.len() == LINES || n >= LETTERS { break; } let left = LETTERS - n; let len = l.chars().count(); if len <= left { out.push(l.clone()); } else { let cut: String = l.chars().take(left).collect(); out.push(format!("{}…", cut.rfind(' ').map_or(cut.as_str(), |i| cut[..i].trim_end()))); } n += len; }
    let more = out.len() < all.len() || n > LETTERS; (out, more)
}

/// Is this an https address at one of these hosts, with no other port and no name in front of the host?
pub fn https(address: &str, hosts: &[&str]) -> bool { url::Url::parse(address).is_ok_and(|u| u.scheme() == "https" && u.port().is_none() && u.username().is_empty() && u.password().is_none() && u.host_str().is_some_and(|h| hosts.contains(&h))) }
/// Where a redirect leads to.
pub fn onward(from: &str, to: &str) -> Option<String> { url::Url::parse(from).ok()?.join(to).ok().map(String::from) }

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn only_a_later_version_is_a_new_one() {
        for (a, b) in [("0.12.4", "0.12.3"), ("0.13.0", "0.12.9"), ("1.0.0", "0.99.99"), ("0.12.10", "0.12.9"), ("v0.12.4", "0.12.3")] { assert!(newer(a, b), "{a} after {b}"); assert!(!newer(b, a), "{b} after {a}"); }
        for x in ["0.12.3", "speech-models-1", "", "0.13", "0.13.0-beta", "9.9.9.9", "1e9.0.0", "../../9.9.9", "9999999.0.0", "+1.0.0", " 1.0.0", "vv1.0.0", "1.0.0\n"] { assert!(!newer(x, "0.12.3"), "{x}"); }
    }
    #[test]
    fn the_files_have_the_names_that_every_version_looks_for() {
        let f = |p, a, i| file_for(p, a, "0.13.0", i).join(" ").replace("SwoopDive-0.13.0-", "");
        assert_eq!([f("darwin", "arm64", false), f("darwin", "x64", false), f("win32", "x64", false), f("win32", "arm64", false)], ["mac-arm64.dmg", "mac-x64.dmg", "win-x64.exe", "win-arm64.exe win-x64.exe"]);
        assert_eq!([f("linux", "x64", false), f("linux", "arm64", false), f("linux", "x64", true), f("linux", "arm64", true)], ["linux-amd64.deb", "linux-arm64.deb", "linux-x86_64.AppImage", "linux-arm64.AppImage"]); assert_eq!([f("freebsd", "x64", false), f("linux", "ia32", false)], ["", ""]);
    }
    #[test]
    fn a_file_with_another_address_is_not_there() {
        let j = |tag: &str, name: &str, size: Value, url: &str| json!({ "tag_name": tag, "body": "x", "published_at": "2026-12-27T10:00:00Z", "assets": [{ "name": name, "size": size, "browser_download_url": url, "digest": format!("sha256:{}", "A".repeat(64)) }, null, 7] });
        let good = release(&j("v1.0.0", "a.dmg", json!(5), &format!("{FILES}v1.0.0/a.dmg"))).unwrap(); assert_eq!((good.version.as_str(), good.at, good.files.len(), good.files[0].digest.as_str()), ("1.0.0", 1_798_365_600_000, 1, "a".repeat(64).as_str()));
        for (n, s, u) in [("a.dmg", json!(5), "https://evil.example/a.dmg".to_string()), ("a.dmg", json!(5), format!("{FILES}v0.9.0/a.dmg")), ("../a.dmg", json!(5), format!("{FILES}v1.0.0/../a.dmg")), ("a.dmg", json!(0), format!("{FILES}v1.0.0/a.dmg")), ("a.dmg", json!(5.5), format!("{FILES}v1.0.0/a.dmg")), ("a.dmg", json!(1_500_000_000u64), format!("{FILES}v1.0.0/a.dmg")), ("a.dmg", json!(5), "http://github.com/faysaliteng/swoopdive/releases/download/v1.0.0/a.dmg".into())] { assert!(release(&j("v1.0.0", n, s, &u)).unwrap().files.is_empty(), "{n} {u}"); }
        for bad in [json!({}), json!(null), json!({ "tag_name": "speech-models-1" }), json!({ "tag_name": "v1.0.0", "draft": true }), json!({ "tag_name": "v1.0.0", "prerelease": true }), json!({ "tag_name": "v1.0.0/../../evil" })] { assert!(release(&bad).is_none()); }
        assert_eq!([time_of("1970-01-01T00:00:00Z"), time_of("2024-02-29T23:59:59Z"), time_of("yesterday"), time_of("2026-13-01T00:00:00Z")], [0, 1_709_251_199_000, 0, 0]);
    }
    #[test]
    fn a_checksum_is_the_one_of_exactly_this_file() {
        let a = "A".repeat(64); let b = "b".repeat(64); assert_eq!(sum_of(&format!("{a} *x.dmg\r\n"), "x.dmg"), "a".repeat(64)); assert_eq!(sum_of(&format!("{b}  evil-x.dmg\n{b} x.dmg\n"), "x.dmg"), "");
        assert_eq!(sum_of(&format!("{a}  x.dmg\n{b}  x.dmg"), "x.dmg"), ""); assert_eq!(sum_of(&format!("{a}  x.dmg\n{a}  x.dmg"), "x.dmg"), "a".repeat(64)); assert_eq!(sum_of(&format!("ü{b}  x.dmg"), "x.dmg"), "");
    }
    #[test]
    fn a_redirect_may_only_lead_to_githubs_own_store() {
        assert!(https("https://release-assets.githubusercontent.com/f?x=1", &STORES)); assert!(https("https://release-assets.githubusercontent.com:443/f", &STORES));
        for u in ["https://evil.example/f", "http://release-assets.githubusercontent.com/f", "https://release-assets.githubusercontent.com.evil.example/f", "https://release-assets.githubusercontent.com:8443/f", "https://a:b@release-assets.githubusercontent.com/f", "https://raw.githubusercontent.com/f", "file:///etc/hosts", ""] { assert!(!https(u, &STORES), "{u}"); }
        assert_eq!(onward("https://github.com/a/b", "/c").unwrap(), "https://github.com/c");
    }
    #[test]
    fn the_notes_come_as_plain_words() {
        let p = |t: &str| plain(t).0;
        assert_eq!(p("<script>alert(1)</script><img src=x onerror=\"alert(2)\">Hello <b>you</b><!-- secret -->"), ["Hello you"]); assert_eq!(p("<style>*{display:none}</style># **A** [link](javascript:alert(1)) and `code`"), ["A link and code"]);
        assert_eq!(p("## Head\r\n\r\n* one\n- two\n| a | b |\n|---|---|\n---\nlinux-x86_64.AppImage, 3 < 4 and 5 > 4"), ["Head", "• one", "• two", "linux-x86_64.AppImage, 3 < 4 and 5 > 4"]); assert_eq!(p("safe\u{202e}evil\u{7} <iframe"), ["safe evil <iframe"]); assert!(p("<script>never closed").is_empty()); assert!(p("").is_empty());
        let (long, more) = plain(&(0..40).map(|i| format!("line {i} {}", "word ".repeat(30))).collect::<Vec<_>>().join("\n")); assert!(more && long.len() <= 9 && long.concat().chars().count() < 1000); assert!(!plain("a").1);
    }
    /// The same notes through the old code and through this one: `tests/notes.json` holds what `plain` of app/lib/updates.js made of each.
    #[test]
    fn the_notes_come_as_the_old_version_shows_them() {
        let all: Vec<Value> = serde_json::from_str(include_str!("../tests/notes.json")).unwrap(); assert!(all.len() > 100);
        for x in all { let (notes, more) = plain(x["in"].as_str().unwrap()); assert_eq!((json!(notes), json!(more)), (x["notes"].clone(), x["more"].clone()), "{}", x["in"]); }
    }
}
