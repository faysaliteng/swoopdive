//! Texts. JavaScript counts and cuts in UTF-16 units, Rust in bytes. The rule here: a place that was *found* (`find`, a match) is a place in bytes and
//! is used with Rust's own slices; a *number* that stands in the source (`t.length > 40`, `t.slice(0, 200)`) counts units and goes through `len` and `slice`.
//! Where JavaScript would cut an emoji in two, the half is left away here (a half can be neither written nor sent).
use unicode_normalization::UnicodeNormalization;

/// `t.length`
pub fn len(t: &str) -> usize {
    if t.is_ascii() { t.len() } else { t.chars().map(char::len_utf16).sum() }
}
/// The place in bytes of the n-th unit
pub fn byte_of(t: &str, units: usize) -> usize {
    if t.is_ascii() {
        return units.min(t.len());
    }
    let mut u = 0;
    for (i, c) in t.char_indices() {
        if u >= units {
            return i;
        }
        u += c.len_utf16();
        if u > units {
            return i;
        }
    }
    t.len()
}
/// How many units stand before this place in bytes
pub fn units_before(t: &str, byte: usize) -> usize {
    len(&t[..byte])
}
fn clamp(i: i64, n: i64) -> usize {
    (if i < 0 { (n + i).max(0) } else { i.min(n) }) as usize
}
/// `t.slice(a, b)`; a negative one counts from the end. Without an end: `slice_from`.
pub fn slice(t: &str, a: i64, b: i64) -> &str {
    let n = len(t) as i64;
    let (a, b) = (clamp(a, n), clamp(b, n));
    if a >= b {
        return "";
    }
    let (mut x, y) = (byte_of(t, a), byte_of(t, b));
    if units_before(t, x) < a {
        x += t[x..].chars().next().map_or(0, char::len_utf8); // it would begin with the second half of a pair
    }
    if x >= y { "" } else { &t[x..y] }
}
/// `t.slice(a)`
pub fn slice_from(t: &str, a: i64) -> &str {
    slice(t, a, i64::MAX)
}
/// `t[i]`, `t.at(i)` for a character that is one unit; a half of a pair gives none
pub fn at(t: &str, i: i64) -> Option<String> {
    let n = len(t) as i64;
    let i = if i < 0 { n + i } else { i };
    if i < 0 || i >= n {
        return None;
    }
    let b = byte_of(t, i as usize);
    t[b..].chars().next().map(String::from)
}
/// `t.indexOf(x)`, in units (-1 when it is not there). When the place is only used to cut, `t.find(x)` is quicker and simpler.
pub fn index_of(t: &str, x: &str) -> i64 {
    t.find(x).map_or(-1, |b| units_before(t, b) as i64)
}
pub fn last_index_of(t: &str, x: &str) -> i64 {
    t.rfind(x).map_or(-1, |b| units_before(t, b) as i64)
}
/// What `\s` and `trim` take for a space in JavaScript: with U+FEFF, without U+0085
pub fn is_space(c: char) -> bool {
    matches!(c, '\u{9}'..='\u{d}' | ' ' | '\u{a0}' | '\u{1680}' | '\u{2000}'..='\u{200a}' | '\u{2028}' | '\u{2029}' | '\u{202f}' | '\u{205f}' | '\u{3000}' | '\u{feff}')
}
pub fn trim(t: &str) -> &str {
    t.trim_matches(is_space)
}
pub fn trim_start(t: &str) -> &str {
    t.trim_start_matches(is_space)
}
pub fn trim_end(t: &str) -> &str {
    t.trim_end_matches(is_space)
}
/// `t.toLowerCase()`
pub fn lower(t: &str) -> String {
    t.to_lowercase()
}
/// `t.toUpperCase()`
pub fn upper(t: &str) -> String {
    t.to_uppercase()
}
/// `t.normalize('NFKC')` and the others
pub fn nfc(t: &str) -> String {
    if t.is_ascii() { t.into() } else { t.nfc().collect() }
}
pub fn nfd(t: &str) -> String {
    if t.is_ascii() { t.into() } else { t.nfd().collect() }
}
pub fn nfkc(t: &str) -> String {
    if t.is_ascii() { t.into() } else { t.nfkc().collect() }
}
pub fn nfkd(t: &str) -> String {
    if t.is_ascii() { t.into() } else { t.nfkd().collect() }
}
/// `t.padStart(n, fill)`
pub fn pad_start(t: &str, n: usize, fill: &str) -> String {
    format!("{}{t}", filling(t, n, fill))
}
pub fn pad_end(t: &str, n: usize, fill: &str) -> String {
    format!("{t}{}", filling(t, n, fill))
}
fn filling(t: &str, n: usize, fill: &str) -> String {
    let miss = n.saturating_sub(len(t));
    if miss == 0 || fill.is_empty() { String::new() } else { slice(&fill.repeat(miss / len(fill) + 1), 0, miss as i64).to_string() }
}
/// `a < b` and `sort()` of texts: by UTF-16 units. It differs from Rust's order only between U+E000…U+FFFF and what lies above.
pub fn cmp(a: &str, b: &str) -> std::cmp::Ordering {
    a.encode_utf16().cmp(b.encode_utf16())
}
/// `[...t].slice(0, n).join('')`: the first n characters, a pair counted as one
pub fn chars(t: &str, n: usize) -> &str {
    t.char_indices().nth(n).map_or(t, |(i, _)| &t[..i])
}
/// `encodeURIComponent(t)`
pub fn encode_uri_component(t: &str) -> String {
    escape(t, b"-_.!~*'()")
}
/// `encodeURI(t)`
pub fn encode_uri(t: &str) -> String {
    escape(t, b"-_.!~*'();/?:@&=+$,#")
}
fn escape(t: &str, keep: &[u8]) -> String {
    let mut out = String::with_capacity(t.len());
    for b in t.bytes() {
        if b.is_ascii_alphanumeric() || keep.contains(&b) { out.push(b as char) } else { out.push_str(&format!("%{b:02X}")) }
    }
    out
}
/// `decodeURIComponent(t)`; None where JavaScript throws "URI malformed"
pub fn decode_uri_component(t: &str) -> Option<String> {
    let b = t.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' {
            out.push(u8::from_str_radix(t.get(i + 1..i + 3).filter(|h| h.bytes().all(|c| c.is_ascii_hexdigit()))?, 16).ok()?);
            i += 3;
        } else {
            out.push(b[i]);
            i += 1;
        }
    }
    String::from_utf8(out).ok()
}
