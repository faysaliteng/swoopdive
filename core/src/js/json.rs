//! JSON.parse and JSON.stringify, with JavaScript's order of keys, numbers and words of its errors.
use super::{Arr, HostKind, Obj, R, Value, num, s};

/// `JSON.stringify(v)`, or with `indent` spaces. None where JavaScript gives undefined.
pub fn stringify(v: &Value, indent: usize) -> Option<String> {
    let mut out = String::new();
    write(v, indent, 0, &mut out).then_some(out)
}
/// The same where it is known to be data
pub fn text(v: &Value) -> String {
    stringify(v, 0).unwrap_or_else(|| "undefined".into())
}
pub fn quote(t: &str, out: &mut String) {
    out.push('"');
    for c in t.chars() {
        match c {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            '\u{8}' => out.push_str("\\b"),
            '\u{c}' => out.push_str("\\f"),
            c if (c as u32) < 32 => out.push_str(&format!("\\u{:04x}", c as u32)),
            c => out.push(c),
        }
    }
    out.push('"');
}
fn write(v: &Value, indent: usize, deep: usize, out: &mut String) -> bool {
    let line = |out: &mut String, d: usize| {
        if indent > 0 {
            out.push('\n');
            out.push_str(&" ".repeat(indent * d));
        }
    };
    match v {
        Value::Undefined | Value::Func(_) => return false,
        Value::Null => out.push_str("null"),
        Value::Bool(b) => out.push_str(if *b { "true" } else { "false" }),
        Value::Num(n) => out.push_str(&if n.is_finite() { num::to_str(*n) } else { "null".into() }),
        Value::Str(t) => quote(t, out),
        Value::Promise(_) | Value::Regex(_) => out.push_str("{}"),
        Value::Bytes(b) => return write(&crate::obj! { "type" => "Buffer", "data" => b.iter().map(|x| *x as f64).collect::<Vec<_>>() }, indent, deep, out),
        v if v.is_func() => return false,
        v if v.is_array() => {
            let items = v.iter();
            out.push('[');
            for (i, x) in items.iter().enumerate() {
                if i > 0 {
                    out.push(',');
                }
                line(out, deep + 1);
                if !write(x, indent, deep + 1, out) {
                    out.push_str("null");
                }
            }
            if !items.is_empty() {
                line(out, deep);
            }
            out.push(']');
        }
        v => {
            if v.get("toJSON").is_func() {
                return write(&v.call("toJSON", &[]).unwrap_or_default(), indent, deep, out);
            }
            if let Value::Host(h) = v
                && !matches!(h.kind(), HostKind::Object | HostKind::Error)
            {
                out.push_str("{}");
                return true;
            }
            out.push('{');
            let mut any = false;
            for (k, x) in v.entries() {
                let mark = out.len();
                if any {
                    out.push(',');
                }
                line(out, deep + 1);
                quote(&k, out);
                out.push(':');
                if indent > 0 {
                    out.push(' ');
                }
                if write(&x, indent, deep + 1, out) { any = true } else { out.truncate(mark) }
            }
            if any {
                line(out, deep);
            }
            out.push('}');
        }
    }
    true
}

/// `JSON.parse(t)`; the error is a SyntaxError
pub fn parse(t: &str) -> R {
    let mut p = Parser { t, b: t.as_bytes(), i: 0 };
    p.space();
    let v = p.value()?;
    p.space();
    if p.i < p.b.len() { Err(p.wrong_after()) } else { Ok(v) }
}
struct Parser<'t> {
    t: &'t str,
    b: &'t [u8],
    i: usize,
}
impl Parser<'_> {
    fn space(&mut self) {
        while matches!(self.b.get(self.i), Some(b' ' | b'\n' | b'\r' | b'\t')) {
            self.i += 1;
        }
    }
    fn place(&self) -> String {
        let before = &self.t[..self.i];
        let line = before.matches('\n').count() + 1;
        let col = s::len(before.rsplit('\n').next().unwrap_or("")) + 1;
        format!("at position {} (line {line} column {col})", s::len(before))
    }
    fn wrong_after(&self) -> Value {
        Value::error("SyntaxError", format!("Unexpected non-whitespace character after JSON {}", self.place()))
    }
    fn wrong(&self) -> Value {
        let Some(c) = self.t[self.i..].chars().next() else { return Value::error("SyntaxError", "Unexpected end of JSON input") };
        match c {
            '-' | '0'..='9' => return self.said("Unexpected number in JSON"),
            '"' => return self.said("Unexpected string in JSON"),
            _ => {}
        }
        let n = s::len(self.t);
        let u = s::len(&self.t[..self.i]);
        let around = if n <= 20 { format!("\"{}\"", self.t) } else { format!("{}\"{}\"{}", if u >= 10 { "..." } else { "" }, s::slice(self.t, u.saturating_sub(10) as i64, (u + 10) as i64), if u + 10 < n { "... " } else { " " }).trim_end().to_string() };
        Value::error("SyntaxError", format!("Unexpected token '{c}', {around} is not valid JSON"))
    }
    fn said(&self, what: &str) -> Value {
        Value::error("SyntaxError", format!("{what} {}", self.place()))
    }
    fn value(&mut self) -> R {
        match self.b.get(self.i) {
            Some(b'{') => {
                self.i += 1;
                let o = Obj::new();
                self.space();
                if self.b.get(self.i) == Some(&b'}') {
                    self.i += 1;
                    return Ok(o.into());
                }
                let mut first = true;
                loop {
                    self.space();
                    if self.b.get(self.i) != Some(&b'"') {
                        return Err(self.said(if first { "Expected property name or '}' in JSON" } else { "Expected double-quoted property name in JSON" }));
                    }
                    first = false;
                    let k = self.text()?;
                    self.space();
                    if self.b.get(self.i) != Some(&b':') {
                        return Err(self.said("Expected ':' after property name in JSON"));
                    }
                    self.i += 1;
                    self.space();
                    let v = self.value()?;
                    o.set(&k, v);
                    self.space();
                    match self.b.get(self.i) {
                        Some(b',') => self.i += 1,
                        Some(b'}') => {
                            self.i += 1;
                            return Ok(o.into());
                        }
                        _ => return Err(self.said("Expected ',' or '}' after property value in JSON")),
                    }
                }
            }
            Some(b'[') => {
                self.i += 1;
                let mut a = vec![];
                self.space();
                if self.b.get(self.i) == Some(&b']') {
                    self.i += 1;
                    return Ok(Arr::from_vec(a).into());
                }
                loop {
                    self.space();
                    a.push(self.value()?);
                    self.space();
                    match self.b.get(self.i) {
                        Some(b',') => self.i += 1,
                        Some(b']') => {
                            self.i += 1;
                            return Ok(Arr::from_vec(a).into());
                        }
                        _ => return Err(self.said("Expected ',' or ']' after array element in JSON")),
                    }
                }
            }
            Some(b'"') => Ok(self.text()?.into()),
            Some(b'-' | b'0'..=b'9') => {
                let from = self.i;
                let digits = |p: &mut Self| {
                    let a = p.i;
                    while p.b.get(p.i).is_some_and(u8::is_ascii_digit) {
                        p.i += 1;
                    }
                    p.i > a
                };
                if self.b[self.i] == b'-' {
                    self.i += 1;
                    if !self.b.get(self.i).is_some_and(u8::is_ascii_digit) {
                        return Err(self.said("No number after minus sign in JSON"));
                    }
                }
                if self.b[self.i] == b'0' {
                    self.i += 1;
                    if self.b.get(self.i).is_some_and(u8::is_ascii_digit) {
                        return Err(self.said("Unexpected number in JSON"));
                    }
                } else {
                    digits(self);
                }
                if self.b.get(self.i) == Some(&b'.') {
                    self.i += 1;
                    if !digits(self) {
                        return Err(self.said("Unterminated fractional number in JSON"));
                    }
                }
                if matches!(self.b.get(self.i), Some(b'e' | b'E')) {
                    self.i += 1;
                    if matches!(self.b.get(self.i), Some(b'+' | b'-')) {
                        self.i += 1;
                    }
                    if !digits(self) {
                        return Err(self.said("Exponent part is missing a number in JSON"));
                    }
                }
                Ok(Value::Num(self.t[from..self.i].parse().unwrap()))
            }
            Some(_) => {
                for (w, v) in [("true", Value::Bool(true)), ("false", Value::Bool(false)), ("null", Value::Null)] {
                    if self.t[self.i..].starts_with(w) {
                        self.i += w.len();
                        return Ok(v);
                    }
                }
                for w in ["true", "false", "null"] {
                    let same = self.t[self.i..].bytes().zip(w.bytes()).take_while(|(a, b)| a == b).count();
                    if same > 0 {
                        self.i += same;
                        break;
                    }
                }
                Err(self.wrong())
            }
            None => Err(self.wrong()),
        }
    }
    fn text(&mut self) -> R<String> {
        self.i += 1;
        let mut out = String::new();
        loop {
            let from = self.i;
            while self.b.get(self.i).is_some_and(|b| *b != b'"' && *b != b'\\' && *b >= 32) {
                self.i += 1;
            }
            out.push_str(&self.t[from..self.i]);
            match self.b.get(self.i) {
                Some(b'"') => {
                    self.i += 1;
                    return Ok(out);
                }
                Some(b'\\') => {
                    self.i += 1;
                    match self.b.get(self.i) {
                        Some(b'n') => out.push('\n'),
                        Some(b'r') => out.push('\r'),
                        Some(b't') => out.push('\t'),
                        Some(b'b') => out.push('\u{8}'),
                        Some(b'f') => out.push('\u{c}'),
                        Some(c @ (b'"' | b'\\' | b'/')) => out.push(*c as char),
                        Some(b'u') => {
                            let hex = |p: &Self, i: usize| p.t.get(i..i + 4).filter(|h| h.bytes().all(|c| c.is_ascii_hexdigit())).and_then(|h| u32::from_str_radix(h, 16).ok());
                            let Some(a) = hex(self, self.i + 1) else {
                                self.i += 1;
                                while self.b.get(self.i).is_some_and(u8::is_ascii_hexdigit) {
                                    self.i += 1;
                                }
                                return Err(self.said("Bad Unicode escape in JSON"));
                            };
                            self.i += 4;
                            let mut c = a;
                            if (0xd800..0xdc00).contains(&a)
                                && self.t.get(self.i + 1..self.i + 3) == Some("\\u")
                                && let Some(b) = hex(self, self.i + 3).filter(|b| (0xdc00..0xe000).contains(b))
                            {
                                c = 0x10000 + ((a - 0xd800) << 10) + (b - 0xdc00);
                                self.i += 6;
                            }
                            out.push(char::from_u32(c).unwrap_or('\u{fffd}'));
                        }
                        Some(_) if self.t[self.i..].starts_with(|c| c <= '\u{ff}') => return Err(self.said("Bad escaped character in JSON")),
                        Some(_) => return Err(self.wrong()),
                        None => return Err(self.wrong()),
                    }
                    self.i += 1;
                }
                Some(_) => return Err(self.said("Bad control character in string literal in JSON")),
                None => return Err(self.said("Unterminated string in JSON")),
            }
        }
    }
}
