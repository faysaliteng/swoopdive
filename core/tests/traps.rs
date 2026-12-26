//! JavaScript's ways, without Node. What JavaScript says to these inputs was written down by Node 26 itself; many thousand more are compared by `node core/compare.js traps`.
use swoopdive_core::{arr, js::*, obj, re};

#[rustfmt::skip]
mod said {
pub const TEXTS: &[(f64, &str)] = &[(0.0, "0"), (-0.0, "0"), (1.0, "1"), (-1.5, "-1.5"), (0.30000000000000004, "0.30000000000000004"), (1e21, "1e+21"), (123456789012345680000.0, "123456789012345680000"), (1e-7, "1e-7"), (0.000001, "0.000001"), (5e-324, "5e-324"), (1.7976931348623157e308, "1.7976931348623157e+308"), (f64::NAN, "NaN"), (f64::INFINITY, "Infinity"), (100.0, "100"), (1.005, "1.005"), (4294967296.5, "4294967296.5")];
pub const ROUND: &[(f64, f64)] = &[(2.5, 3.0), (-2.5, -2.0), (-0.4, -0.0), (0.49999999999999994, 0.0), (1.5, 2.0), (9007199254740991.0, 9007199254740991.0), (f64::NAN, f64::NAN), (-0.0, -0.0)];
pub const NUMBER: &[(&str, f64)] = &[("12", 12.0), (" 12 ", 12.0), ("", 0.0), ("0x1F", 31.0), ("1e3", 1000.0), ("1.", 1.0), (".5", 0.5), (".", f64::NAN), ("12px", f64::NAN), ("-0", -0.0), ("Infinity", f64::INFINITY), ("1_000", f64::NAN), (" 7﻿", 7.0), ("0b101", 5.0), ("１２", f64::NAN)];
pub const LOWER: &[(&str, &str)] = &[("İstanbul", "i̇stanbul"), ("STRASSE", "strasse"), ("ΟΔΟΣ", "οδος"), ("ΣΑΣ", "σας"), ("ǅ", "ǆ"), ("K", "k")];
pub const UPPER: &[(&str, &str)] = &[("straße", "STRASSE"), ("ŉ", "ʼN"), ("ﬁ", "FI"), ("ı", "I"), ("ΐ", "Ϊ́")];
pub const FIXED: &[(f64, usize, &str)] = &[(1.005, 2, "1.00"), (2.5, 0, "3"), (-2.5, 0, "-3"), (0.5, 0, "1"), (1.45, 1, "1.4"), (1e21, 2, "1e+21"), (-0.0001, 2, "-0.00")];
pub const EXPRESSIONS: &[(&str, &str, &str, Option<&str>)] = &[(r"\bcafé\b", "", "un café noir", None), (r"\bcafé", "", "un café", Some("café")), (r"^\w+$", "", "über", None), (r"s", "i", "ſ", None), (r"s", "iu", "ſ", Some("ſ")), (r"(?<!\p{L})go(?!\p{L})", "iu", "let it GO now", Some("GO")), (r"(?<!\p{L})go(?!\p{L})", "iu", "gö Gone", None), (r"^.$", "", "😀", None), (r"^.$", "u", "😀", Some("😀")), (r"^a.b$", "", "a b", None), (r"(a)|(b)", "", "b", Some("b")), (r"(?<n>\d+)-\k<n>", "", "12-12", Some("12-12")), (r"[^\p{L}]", "u", "ab1", Some("1")), (r"k", "iu", "K", Some("K")), (r"\s", "", "﻿", Some("﻿"))];
}
fn same(a: f64, b: f64) -> bool {
    (a.is_nan() && b.is_nan()) || (a == b && a.is_sign_negative() == b.is_sign_negative())
}
#[test]
fn numbers() {
    for (n, t) in said::TEXTS {
        assert_eq!(num::to_str(*n), *t);
    }
    // exactly between two spellings of the same length
    for (n, t) in [(758733350317925.25, "758733350317925.2"), (758733350317925.75, "758733350317925.8"), (-2251799813685248.5, "-2251799813685248.5")] {
        assert_eq!(num::to_str(n), t);
    }
    for (n, r) in said::ROUND {
        assert!(same(num::round(*n), *r), "Math.round({n}) is {r}, not {}", num::round(*n));
    }
    for (t, n) in said::NUMBER {
        assert!(same(num::parse(t), *n), "Number({t:?}) is {n}, not {}", num::parse(t));
    }
    for (n, d, t) in said::FIXED {
        assert_eq!(num::to_fixed(*n, *d), *t);
    }
}
#[test]
fn texts() {
    for (t, l) in said::LOWER {
        assert_eq!(s::lower(t), *l);
    }
    for (t, u) in said::UPPER {
        assert_eq!(s::upper(t), *u);
    }
    assert_eq!((s::len("a😀"), s::slice("a😀b", 3, 9), s::slice("abc", -2, 99), s::index_of("ü😀x", "x")), (3, "b", "bc", 3));
}
#[test]
fn expressions() {
    for (source, flags, t, m) in said::EXPRESSIONS {
        assert_eq!(Re::new(source, flags).exec(t).map(|m| m.s(0).to_string()).as_deref(), *m, "/{source}/{flags} on {t:?}");
    }
    assert_eq!(re!("(b)|x", "g").replace("abxb", "[$1|$&|$$]"), "a[b|b|$][|x|$][b|b|$]");
    // a letter above U+00FF that need not be there, on a text without any
    for (source, t) in [(r"^\uFEFF?a$", "a"), ("中*a", "a"), ("a中??$", "a"), ("x(?:ł{0,2})y", "xy")] {
        assert!(Re::new(source, "").test(t), "/{source}/ on {t:?}");
    }
    assert!(!Re::new("中+a", "").test("a"));
    assert!(Re::try_new("(", "").is_err_and(|e| e.string().starts_with("SyntaxError")));
}
#[test]
fn a_sort_takes_a_comparison_that_is_none() {
    let mut v: Vec<f64> = (0..200).map(|i| if i % 7 == 0 { f64::NAN } else { (i * 37 % 100) as f64 }).collect();
    num::sort(&mut v, |a, b| a - b);
    assert_eq!(v.len(), 200);
    let mut v: Vec<(i32, i32)> = (0..500).map(|i| (i * 7919 % 13, i)).collect();
    num::sort(&mut v, |a, b| (a.0 - b.0) as f64);
    assert!(v.windows(2).all(|w| w[0] < w[1]), "in order, and what is equal stays as it stood");
}
#[test]
fn objects_and_json() {
    let o = obj! { "b" => 1, "10" => "x", "a" => Undefined, "2" => arr![Undefined, f64::NAN, -0.0] };
    assert_eq!(json::text(&o), r#"{"2":[null,null,0],"10":"x","b":1}"#);
    let same_one = o.clone();
    same_one.set("b", 2);
    assert_eq!(o.get("b"), 2.0);
    assert_eq!((o.get("nix").or("d").string(), Null.un("d").is_null(), Null.nn("d").string(), Value::from(0).nn("d").string()), ("d".into(), true, "d".into(), "0".into()));
    let said = |t| json::parse(t).unwrap_err().get("message").string().to_string();
    assert_eq!(said("n0ll"), "Unexpected number in JSON at position 1 (line 1 column 2)");
    assert_eq!(said("[\"пов\\орюю.\"]"), "Unexpected token 'о', \"[\"пов\\орюю.\"]\" is not valid JSON");
    assert!(json::parse("{\"a\":}").is_err_and(|e| e.string().starts_with("SyntaxError: Unexpected token '}'")));
}
