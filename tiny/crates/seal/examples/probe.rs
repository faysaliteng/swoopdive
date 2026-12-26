//! For the tests, as a program of its own: `probe <name> <folder> state|seal|open`, the text on the standard input, one line of JSON as the answer.
//! Only for names of the tests, and on the Mac it goes no further than to where macOS would ask the user.
use base64::{engine::general_purpose::STANDARD, Engine};
use serde_json::json;
use std::io::Read;
use swoopdive_seal::Seal;

fn main() {
    // `probe take <from> <to>`: only the taking over, for the test that kills it in the middle.
    let t: Vec<String> = std::env::args().skip(1).collect(); if t.len() == 3 && t[0] == "take" { let r = swoopdive_seal::take::take_over(t[1].as_ref(), t[2].as_ref()); println!("{}", r.map(|r| r.json().to_string()).unwrap_or_else(|e| e.to_string())); return; }
    let a: Vec<String> = std::env::args().filter(|a| !a.starts_with("--")).collect(); assert!(a.len() == 4 && a[1].starts_with("Seal Probe"), "probe \"Seal Probe …\" <folder> state|seal|open");
    let s = Seal::new(&a[1], &a[2]); let state = s.state(); let mut b = vec![]; if a[3] != "state" { std::io::stdin().read_to_end(&mut b).unwrap(); }
    let r = if cfg!(target_os = "macos") && state == "asks" { Err("asks".to_string()) } else { match a[3].as_str() { "seal" => s.seal(&b).map_err(|f| f.code.into()), "open" => STANDARD.decode(b.trim_ascii()).map_err(|_| "base64".to_string()).and_then(|b| s.open(&b).map(|p| p.to_vec()).map_err(|f| f.code.into())), _ => Ok(vec![]) } };
    println!("{}", match r { Ok(b) => json!({ "ok": true, "state": state, "store": s.store(), "b": STANDARD.encode(b) }), Err(code) => json!({ "ok": false, "state": state, "store": s.store(), "code": code }) });
}
