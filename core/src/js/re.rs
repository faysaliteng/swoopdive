//! Regular expressions. The engine is `regress`, written for the grammar of ECMAScript: what stands between the slashes in the source is copied as it is, with its flags.
//! No `lastIndex`: `/x/g.exec` in a loop is `iter`, and `exec_at` begins at a place (a sticky one must match right there).
use super::{R, Value};
use std::borrow::Cow;
use std::ops::Range;
use std::sync::OnceLock;

pub struct Re {
    pub source: Box<str>,
    pub flags: Box<str>,
    pub global: bool,
    pub sticky: bool,
    unicode: bool,
    made: OnceLock<regress::Regex>,
}

/// One match. `c.get(1)` is the first group, None when it took no part.
#[derive(Clone)]
pub struct Caps<'t> {
    text: &'t str,
    groups: Vec<Option<Range<usize>>>,
    names: Vec<(Box<str>, usize)>,
}
impl<'t> Caps<'t> {
    pub fn get(&self, i: usize) -> Option<&'t str> {
        self.groups.get(i)?.clone().map(|r| &self.text[r])
    }
    /// The group, and "" when it took no part (`m[1] || ''`)
    pub fn s(&self, i: usize) -> &'t str {
        self.get(i).unwrap_or("")
    }
    pub fn name(&self, n: &str) -> Option<&'t str> {
        self.names.iter().filter(|x| &*x.0 == n).find_map(|x| self.get(x.1))
    }
    /// `m.index`, in bytes: for cutting. For a number that goes out, `index16`.
    pub fn start(&self) -> usize {
        self.groups[0].as_ref().unwrap().start
    }
    pub fn end(&self) -> usize {
        self.groups[0].as_ref().unwrap().end
    }
    pub fn range(&self, i: usize) -> Option<Range<usize>> {
        self.groups.get(i)?.clone()
    }
    pub fn index16(&self) -> usize {
        super::s::units_before(self.text, self.start())
    }
    pub fn len(&self) -> usize {
        self.groups.len()
    }
    pub fn is_empty(&self) -> bool {
        false
    }
    /// The array that `exec` gives in JavaScript, with `index`, `input` and `groups` left out
    pub fn value(&self) -> Value {
        Value::from((0..self.groups.len()).map(|i| Value::from(self.get(i))).collect::<Vec<_>>())
    }
}
enum Text<'t> {
    Ascii(&'t str),
    Utf8(&'t str),
    /// Characters beyond U+FFFF and no flag `u`: JavaScript sees two units there. With the place in bytes of each unit.
    Units(&'t str, Vec<u16>, Vec<usize>),
}
impl Re {
    pub fn new(source: impl AsRef<str>, flags: &str) -> Self {
        let has = |c| flags.contains(c);
        Re { source: source.as_ref().into(), flags: flags.into(), global: has('g'), sticky: has('y'), unicode: has('u') || has('v'), made: OnceLock::new() }
    }
    /// `new RegExp(source, flags)` with something that comes from outside: the error is JavaScript's SyntaxError
    pub fn try_new(source: impl AsRef<str>, flags: &str) -> R<Self> {
        let r = Self::new(source, flags);
        match regress::Regex::with_flags(&r.source, flags) {
            Ok(m) => {
                let _ = r.made.set(m);
                Ok(r)
            }
            Err(e) => Err(Value::error("SyntaxError", format!("Invalid regular expression: /{}/{}: {e}", r.source, r.flags))),
        }
    }
    fn made(&self) -> &regress::Regex {
        self.made.get_or_init(|| regress::Regex::with_flags(&self.source, &*self.flags).unwrap_or_else(|e| panic!("/{}/{}: {e}", self.source, self.flags)))
    }
    fn text<'t>(&self, t: &'t str) -> Text<'t> {
        if t.is_ascii() {
            Text::Ascii(t)
        } else if self.unicode || !t.bytes().any(|b| b >= 0xf0) {
            Text::Utf8(t)
        } else {
            let mut at = Vec::with_capacity(t.len());
            for (i, c) in t.char_indices() {
                at.push(i);
                if c.len_utf16() == 2 {
                    at.push(i);
                }
            }
            at.push(t.len());
            Text::Units(t, t.encode_utf16().collect(), at)
        }
    }
    fn next<'t>(&self, t: &Text<'t>, from: usize) -> Option<Caps<'t>> {
        let r = self.made();
        let (text, m, at): (&'t str, _, Option<&Vec<usize>>) = match t {
            Text::Ascii(s) => (s, r.find_from_ascii(s, from).next()?, None),
            Text::Utf8(s) => (s, r.find_from(s, from).next()?, None),
            Text::Units(s, u, at) => (s, r.find_from_ucs2(u, at.partition_point(|b| *b < from)).next()?, Some(at)),
        };
        let place = |x: Range<usize>| at.map_or(x.clone(), |a| a[x.start]..a[x.end]);
        let names = m.named_groups().map(|(n, _)| Box::from(n)).collect::<Vec<Box<str>>>();
        let mut named = vec![];
        for n in names {
            if let Some(x) = m.named_group(&n) {
                if let Some(i) = (1..=m.captures.len()).find(|i| m.group(*i) == Some(x.clone())) {
                    named.push((n, i));
                }
            }
        }
        Some(Caps { text, groups: std::iter::once(Some(place(m.range()))).chain(m.captures.iter().map(|c| c.clone().map(place))).collect(), names: named })
    }
    /// `re.test(t)`, always from the beginning (in JavaScript one with `g` goes on where it was: that is a mistake there, not a feature)
    pub fn test(&self, t: &str) -> bool {
        match self.text(t) {
            x if self.sticky => self.next(&x, 0).is_some_and(|m| m.start() == 0),
            Text::Ascii(s) => self.made().find_from_ascii(s, 0).next().is_some(),
            Text::Utf8(s) => self.made().find_from(s, 0).next().is_some(),
            Text::Units(_, u, _) => self.made().find_from_ucs2(&u, 0).next().is_some(),
        }
    }
    /// `re.exec(t)`, `t.match(re)` without `g`
    pub fn exec<'t>(&self, t: &'t str) -> Option<Caps<'t>> {
        self.exec_at(t, 0)
    }
    /// From this place on (in bytes); a sticky one has to match right there
    pub fn exec_at<'t>(&self, t: &'t str, from: usize) -> Option<Caps<'t>> {
        self.next(&self.text(t), from).filter(|m| !self.sticky || m.start() == from)
    }
    /// `t.matchAll(re)`, and the loop with `exec`
    pub fn iter<'t>(&self, t: &'t str) -> Vec<Caps<'t>> {
        let x = self.text(t);
        let (mut out, mut from) = (vec![], 0);
        while from <= t.len() {
            let Some(m) = self.next(&x, from) else { break };
            if self.sticky && m.start() != from {
                break;
            }
            // an empty match: one character on
            from = if m.end() > m.start() { m.end() } else { m.end() + t[m.end()..].chars().next().map_or(1, char::len_utf8) };
            out.push(m);
        }
        out
    }
    /// `t.match(re)` with `g`: all of them, as texts; empty where JavaScript gives null
    pub fn all<'t>(&self, t: &'t str) -> Vec<&'t str> {
        self.iter(t).iter().map(|m| m.s(0)).collect()
    }
    /// `t.search(re)`, in units; -1 when there is none
    pub fn search(&self, t: &str) -> i64 {
        self.exec(t).map_or(-1, |m| m.index16() as i64)
    }
    /// `t.replace(re, (m) => …)`: the first one, all of them with `g`
    pub fn replace_with<'t, S: AsRef<str>>(&self, t: &'t str, mut f: impl FnMut(&Caps<'t>) -> S) -> String {
        let all = if self.global { self.iter(t) } else { self.exec(t).into_iter().collect() };
        if all.is_empty() {
            return t.to_string();
        }
        let (mut out, mut done) = (String::with_capacity(t.len()), 0);
        for m in &all {
            out.push_str(&t[done..m.start()]);
            out.push_str(f(m).as_ref());
            done = m.end();
        }
        out.push_str(&t[done..]);
        out
    }
    /// `t.replace(re, "$1 …")`, with `$1`, `$&`, `$<name>`, `$$` as in JavaScript
    pub fn replace(&self, t: &str, with: &str) -> String {
        if with.contains('$') { self.replace_with(t, |m| expand(with, m)) } else { self.replace_with(t, |_| with) }
    }
    /// `t.split(re)`
    pub fn split<'t>(&self, t: &'t str) -> Vec<Cow<'t, str>> {
        if t.is_empty() {
            return if self.exec(t).is_some_and(|m| m.end() == 0) { vec![] } else { vec![t.into()] };
        }
        let x = self.text(t);
        let (mut out, mut p, mut q) = (vec![], 0, 0);
        while q < t.len() {
            let Some(m) = self.next(&x, q) else { break };
            let step = |i: usize| i + t[i..].chars().next().map_or(1, char::len_utf8);
            if m.start() >= t.len() {
                break;
            }
            if m.end() == p || (m.end() == m.start() && m.start() == p) {
                q = step(q.max(m.start()));
                continue;
            }
            out.push(t[p..m.start()].into());
            out.extend((1..m.len()).map(|i| m.s(i).into()));
            p = m.end();
            q = if m.end() == m.start() { step(p) } else { p };
        }
        out.push(t[p..].into());
        out
    }
}
fn expand(w: &str, m: &Caps) -> String {
    let (mut out, b, mut i) = (String::new(), w.as_bytes(), 0);
    while let Some(d) = w[i..].find('$').map(|d| d + i) {
        out.push_str(&w[i..d]);
        i = d + 2;
        match b.get(d + 1) {
            Some(b'$') => out.push('$'),
            Some(b'&') => out.push_str(m.s(0)),
            Some(b'`') => out.push_str(&m.text[..m.start()]),
            Some(b'\'') => out.push_str(&m.text[m.end()..]),
            Some(c) if c.is_ascii_digit() => {
                let one = (c - b'0') as usize;
                let two = b.get(d + 2).filter(|c| c.is_ascii_digit()).map(|c| one * 10 + (c - b'0') as usize);
                match two.filter(|n| *n > 0 && *n < m.len()) {
                    Some(n) => {
                        out.push_str(m.s(n));
                        i = d + 3;
                    }
                    None if one > 0 && one < m.len() => out.push_str(m.s(one)),
                    None => out.push_str(&w[d..d + 2]),
                }
            }
            Some(b'<') if !m.names.is_empty() => match w[d..].find('>') {
                Some(e) => {
                    out.push_str(m.name(&w[d + 2..d + e]).unwrap_or(""));
                    i = d + e + 1;
                }
                None => out.push_str("$<"),
            },
            _ => {
                out.push('$');
                i = d + 1;
            }
        }
    }
    out.push_str(&w[i..]);
    out
}
/// `w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')`, which stands in many files as `esc`
pub fn escape(w: &str) -> String {
    let mut out = String::with_capacity(w.len() + 4);
    for c in w.chars() {
        if ".*+?^${}()|[]\\".contains(c) {
            out.push('\\');
        }
        out.push(c);
    }
    out
}
impl From<Re> for Value {
    fn from(r: Re) -> Value {
        Value::Regex(r.into())
    }
}
/// A regular expression that the caller hands in, or a text to look for
pub fn matches(v: &Value, t: &str) -> bool {
    match v {
        Value::Regex(r) => r.test(t),
        Value::Host(_) => v.call("test", &[t.into()]).is_ok_and(|x| x.truthy()),
        _ => t.contains(&*v.string()),
    }
}
