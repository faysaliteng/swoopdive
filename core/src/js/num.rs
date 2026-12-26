//! Numbers as JavaScript reads and writes them.

/// `String(n)`
pub fn to_str(n: f64) -> String {
    if n.is_nan() {
        return "NaN".into();
    }
    if n.is_infinite() {
        return if n > 0.0 { "Infinity" } else { "-Infinity" }.into();
    }
    if n == 0.0 {
        return "0".into();
    }
    if n.fract() == 0.0 && n.abs() < 1e15 {
        return (n as i64).to_string();
    }
    let mut e = format!("{:e}", n.abs()); // the shortest digits that read back as the same number, as in JavaScript
    if e.len() > 14 {
        // where two of that length do, Rust may take the upper one of two that are equally near, JavaScript the even one
        let near = format!("{:.*e}", e.find('e').unwrap_or(2).saturating_sub(2), n.abs());
        if near != e && near.parse() == Ok(n.abs()) {
            e = near;
        }
    }
    let (m, x) = e.split_once('e').unwrap();
    let digits: String = m.chars().filter(|c| *c != '.').collect();
    let (k, n10) = (digits.len() as i32, x.parse::<i32>().unwrap() + 1);
    let body = if (k..=21).contains(&n10) {
        format!("{digits}{}", "0".repeat((n10 - k) as usize))
    } else if n10 > 0 && n10 <= 21 {
        format!("{}.{}", &digits[..n10 as usize], &digits[n10 as usize..])
    } else if n10 > -6 && n10 <= 0 {
        format!("0.{}{digits}", "0".repeat(-n10 as usize))
    } else {
        let sign = if n10 > 0 { '+' } else { '-' };
        let dot = if k == 1 { digits } else { format!("{}.{}", &digits[..1], &digits[1..]) };
        format!("{dot}e{sign}{}", (n10 - 1).abs())
    };
    if n < 0.0 { format!("-{body}") } else { body }
}

/// `Number(text)`
pub fn parse(t: &str) -> f64 {
    let t = super::s::trim(t);
    if t.is_empty() {
        return 0.0;
    }
    if let Some((r, d)) = t
        .get(..2)
        .and_then(|p| match p {
            "0x" | "0X" => Some(16),
            "0o" | "0O" => Some(8),
            "0b" | "0B" => Some(2),
            _ => None,
        })
        .map(|r| (r, &t[2..]))
    {
        return if !d.is_empty() && d.chars().all(|c| c.is_digit(r)) { d.chars().fold(0.0, |n, c| n * r as f64 + c.to_digit(r).unwrap() as f64) } else { f64::NAN };
    }
    let (n, rest) = decimal(t);
    if rest.is_empty() { n } else { f64::NAN }
}
/// The longest beginning that is a decimal number, and what stands behind it
fn decimal(t: &str) -> (f64, &str) {
    let b = t.as_bytes();
    let mut i = usize::from(matches!(b.first(), Some(b'+' | b'-')));
    if t[i..].starts_with("Infinity") {
        return (if b[0] == b'-' { f64::NEG_INFINITY } else { f64::INFINITY }, &t[i + 8..]);
    }
    let from = i;
    while i < b.len() && b[i].is_ascii_digit() {
        i += 1;
    }
    let mut digits = i - from;
    if i < b.len() && b[i] == b'.' {
        let mut j = i + 1;
        while j < b.len() && b[j].is_ascii_digit() {
            j += 1;
        }
        if digits + (j - i - 1) > 0 {
            digits += j - i - 1;
            i = j;
        }
    }
    if digits == 0 {
        return (f64::NAN, t);
    }
    if i < b.len() && (b[i] | 32) == b'e' {
        let mut j = i + 1 + usize::from(matches!(b.get(i + 1), Some(b'+' | b'-')));
        if b.get(j).is_some_and(u8::is_ascii_digit) {
            while j < b.len() && b[j].is_ascii_digit() {
                j += 1;
            }
            i = j;
        }
    }
    (t[..i].parse().unwrap_or(f64::NAN), &t[i..])
}
/// `parseFloat(text)`
pub fn parse_float(t: &str) -> f64 {
    decimal(super::s::trim_start(t)).0
}
/// `parseInt(text, radix)`; radix 0 is none
pub fn parse_int(t: &str, radix: u32) -> f64 {
    let t = super::s::trim_start(t);
    let (neg, t) = match t.as_bytes().first() {
        Some(b'-') => (true, &t[1..]),
        Some(b'+') => (false, &t[1..]),
        _ => (false, t),
    };
    let hex = matches!(t.get(..2), Some("0x" | "0X"));
    let (radix, t) = if hex && (radix == 0 || radix == 16) { (16, &t[2..]) } else { (if radix == 0 { 10 } else { radix }, t) };
    if !(2..=36).contains(&radix) {
        return f64::NAN;
    }
    let end = t.find(|c: char| !c.is_digit(radix)).unwrap_or(t.len());
    if end == 0 {
        return f64::NAN;
    }
    let n = if radix == 10 { t[..end].parse().unwrap_or(f64::NAN) } else { t[..end].chars().fold(0.0, |n, c| n * radix as f64 + c.to_digit(radix).unwrap() as f64) };
    if neg { -n } else { n }
}
/// `Math.round`: halves go up, also the negative ones
pub fn round(n: f64) -> f64 {
    if !n.is_finite() || n.fract() == 0.0 {
        return n;
    }
    let f = n.floor();
    let r = if n - f >= 0.5 { f + 1.0 } else { f };
    if r == 0.0 && n < 0.0 { -0.0 } else { r }
}
/// `n.toFixed(d)`: a half goes away from zero, and only a true half is one
pub fn to_fixed(n: f64, d: usize) -> String {
    if !n.is_finite() || n.abs() >= 1e21 {
        return to_str(n);
    }
    let a = n.abs();
    let exact = format!("{:.*}", d + 1, a);
    let mut out = format!("{a:.d$}");
    if exact.ends_with('5') {
        let long = format!("{:.*}", 1100, a);
        let point = long.find('.').unwrap();
        if long[point + 1 + d + 1..].bytes().all(|b| b == b'0') {
            // a true half: Rust goes to the even one, JavaScript up
            let mut b: Vec<u8> = long[..if d == 0 { point } else { point + 1 + d }].bytes().collect();
            let mut i = b.len();
            loop {
                if i == 0 {
                    b.insert(0, b'1');
                    break;
                }
                i -= 1;
                match b[i] {
                    b'.' => {}
                    b'9' => b[i] = b'0',
                    _ => {
                        b[i] += 1;
                        break;
                    }
                }
            }
            out = String::from_utf8(b).unwrap();
        }
    }
    if n < 0.0 { format!("-{out}") } else { out } // also "-0.00", as in JavaScript
}
/// `n | 0`
pub fn int32(n: f64) -> i32 {
    if !n.is_finite() { 0 } else { n.trunc().rem_euclid(4294967296.0) as u64 as u32 as i32 }
}
/// `n >>> 0`
pub fn uint32(n: f64) -> u32 {
    int32(n) as u32
}
/// `n.toString(36)` for whole numbers
pub fn radix(n: f64, r: u32) -> String {
    let mut n = n.abs().trunc() as u128;
    let mut out = vec![];
    loop {
        out.push(char::from_digit((n % r as u128) as u32, r).unwrap());
        n /= r as u128;
        if n == 0 {
            break;
        }
    }
    out.iter().rev().collect()
}
/// `Math.min(...)`, `Math.max(...)`: NaN when one of them is
pub fn min(v: &[f64]) -> f64 {
    v.iter().fold(f64::INFINITY, |a, b| if a.is_nan() || b.is_nan() { f64::NAN } else { a.min(*b) })
}
pub fn max(v: &[f64]) -> f64 {
    v.iter().fold(f64::NEG_INFINITY, |a, b| if a.is_nan() || b.is_nan() { f64::NAN } else { a.max(*b) })
}
/// `Math.hypot(x, y)` to the last digit as V8 counts it (Kahan's sum over the scaled squares); Rust's own `hypot` differs in the last digit now and then
pub fn hypot(v: &[f64]) -> f64 {
    if v.iter().any(|x| x.is_infinite()) {
        return f64::INFINITY;
    }
    let m = v.iter().fold(0.0f64, |a, x| if x.is_nan() || a.is_nan() { f64::NAN } else { a.max(x.abs()) });
    if m == 0.0 || m.is_nan() {
        return m;
    }
    let (mut sum, mut c) = (0.0, 0.0);
    for x in v {
        let n = x.abs() / m;
        let y = n * n - c;
        let t = sum + y;
        c = (t - sum) - y;
        sum = t;
    }
    f64::sqrt(sum) * m
}
/// `list.sort((a, b) => …)`: takes a comparison that is no proper order (NaN, or one that contradicts itself) as JavaScript does, where Rust's own `sort_by` may panic. Stable.
/// Up to 63 entries it goes the very way of V8, so that such a list comes out the same too.
pub fn sort<T>(v: &mut Vec<T>, f: impl Fn(&T, &T) -> f64) {
    fn go<T>(v: &[T], at: &mut [usize], f: &dyn Fn(&T, &T) -> f64) {
        let n = at.len();
        if n < 2 {
            return;
        }
        if n > 63 {
            let mid = n / 2;
            go(v, &mut at[..mid], f);
            go(v, &mut at[mid..], f);
            let (a, b) = (at[..mid].to_vec(), at[mid..].to_vec());
            let (mut i, mut j) = (0, 0);
            for x in at.iter_mut() {
                let right = i == a.len() || (j < b.len() && f(&v[b[j]], &v[a[i]]) < 0.0);
                *x = if right { b[j] } else { a[i] };
                if right { j += 1 } else { i += 1 }
            }
            return;
        }
        let falls = f(&v[at[1]], &v[at[0]]) < 0.0;
        let mut run = 2;
        while run < n && (f(&v[at[run]], &v[at[run - 1]]) < 0.0) == falls {
            run += 1;
        }
        if falls {
            at[..run].reverse();
        }
        for i in run..n {
            let (mut l, mut r) = (0, i);
            while l < r {
                let m = l + (r - l) / 2;
                if f(&v[at[i]], &v[at[m]]) < 0.0 { r = m } else { l = m + 1 }
            }
            at[l..=i].rotate_right(1);
        }
    }
    let mut at: Vec<usize> = (0..v.len()).collect();
    go(v, &mut at, &f);
    let mut old: Vec<Option<T>> = std::mem::take(v).into_iter().map(Some).collect();
    v.extend(at.into_iter().filter_map(|i| old[i].take()));
}
