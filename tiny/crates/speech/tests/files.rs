//! Every file that the JavaScript in this program asks for is in this program: a new one that is forgotten in worker.rs is found here, not when somebody first speaks.
#![cfg(feature = "worker")]
use swoopdive_speech::worker::{Rules, FILES};
/// What js/host.js stands in for.
const NODE: [&str; 5] = ["fs", "path", "os", "sherpa-onnx-node", "rust"];
fn asks(text: &str) -> Vec<String> { ["require('", "require(\""].iter().flat_map(|w| text.split(w).skip(1).map(|r| r.split(['\'', '"']).next().unwrap().to_string()).collect::<Vec<_>>()).collect() }
/// A file can also be asked for by a path that is put together: `require([path.join(__dirname, '..', '..', 'src', 'language.js'), …].find(…))`. Which of them is there is found out when it is loaded.
fn joined(text: &str) -> Vec<String> { text.split("path.join(__dirname,").skip(1).filter_map(|r| r.split(')').next()).map(|r| r.split('\'').skip(1).step_by(2).collect::<Vec<_>>().join("/")).filter(|r| r.ends_with(".js")).collect() }
fn place(from: &str, name: &str) -> String {
    let mut p: Vec<&str> = from.split('/').collect(); p.pop();
    for x in name.split('/') { match x { "." => {} ".." => { p.pop(); } x => p.push(x) } }
    let p = p.join("/"); if p.ends_with(".js") { p } else { p + ".js" }
}
#[test]
fn none_is_missing_and_none_is_carried_for_nothing() {
    let mut asked = vec!["/app/lib/voice-worker.js".to_string(), "/app/lib/talk-worker.js".to_string()];
    for (name, text) in FILES { for a in asks(text) { if !a.starts_with('.') { assert!(NODE.contains(&a.trim_start_matches("node:")), "{name} asks for {a}, and js/host.js has no such thing"); continue; } let p = place(name, &a); assert!(FILES.iter().any(|(n, _)| *n == p), "{name} asks for {a}, and {p} is not in worker.rs"); asked.push(p); } asked.extend(joined(text).iter().map(|a| place(name, a))); }
    for (name, _) in FILES { assert!(asked.iter().any(|a| a == name), "nobody asks for {name}"); }
}
/// On 26 December 2026 a file was taken out that seemed to be asked for by nobody, and the part that listens broke off at its start. So each of them is really loaded here, with all that it asks for.
#[test]
fn each_of_them_can_be_loaded() {
    for (name, _) in FILES { let r = Rules::new().unwrap(); if let Err(e) = r.run(name, "() => 1", vec![]) { panic!("{name}: {e}"); } }
}
