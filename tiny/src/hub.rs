//! What happens on its own is told through a request that the page leaves open. One line for the engine, one for every window.
use crate::wire::pack;
use serde_json::Value;
use std::collections::HashMap;
use std::sync::{Condvar, Mutex, OnceLock};
use std::time::Duration;
use tauri::http::Response;
use tauri::UriSchemeResponder;

#[derive(Default)]
struct Line { waits: Vec<u8>, asks: Option<UriSchemeResponder>, from: Vec<u64>, held: usize, n: u32 }
impl Line {
    /// What waits. For the engine with a number before it: there it comes on two ways (`during`), and is taken in this order.
    fn take(&mut self, to: &str) -> Vec<u8> { self.from.clear(); let w = std::mem::take(&mut self.waits); if to != "engine" { return w; } let mut b = self.n.to_le_bytes().to_vec(); self.n = self.n.wrapping_add(1); b.extend(w); b }
}
static BELL: Condvar = Condvar::new();
fn lines() -> &'static Mutex<HashMap<String, Line>> { static L: OnceLock<Mutex<HashMap<String, Line>>> = OnceLock::new(); L.get_or_init(Default::default) }
pub fn bytes(b: Vec<u8>) -> Response<Vec<u8>> { Response::builder().header("content-type", "application/octet-stream").header("cache-control", "no-store").body(b).unwrap() }

/// Tells `to` ("engine" or a window) something. Nothing is lost while nobody asks.
pub fn emit(to: &str, v: &Value, body: &[u8]) { emit_from(to, v, body, 0) }
/// `kid`: the program that has said it, if one has.
pub fn emit_from(to: &str, v: &Value, body: &[u8], kid: u64) {
    if crate::traces() { crate::trace(format!("         to {to}: {} +{}", v.to_string().chars().take(160).collect::<String>(), body.len())); }
    let m = pack(v, body); let mut l = lines().lock().unwrap(); let line = l.entry(to.into()).or_default(); line.waits.extend_from_slice(&(m.len() as u32).to_le_bytes()); line.waits.extend_from_slice(&m); if kid != 0 { line.from.push(kid); }
    if line.held > 0 { BELL.notify_all(); return; } if let Some(r) = line.asks.take() { let b = line.take(to); drop(l); r.respond(bytes(b)); }
}
pub fn engine(v: Value) { emit("engine", &v, &[]); }
pub fn ask(who: &str, r: UriSchemeResponder) {
    if crate::traces() { crate::trace(format!("         {who} listens")); }
    let mut l = lines().lock().unwrap(); let line = l.entry(who.into()).or_default(); let old = line.asks.take(); let now = if line.waits.is_empty() { line.asks = Some(r); None } else if line.held > 0 { line.asks = Some(r); None } else { Some((r, line.take(who))) }; drop(l);
    if let Some(o) = old { o.respond(bytes(vec![])); } if let Some((r, b)) = now { r.respond(bytes(b)); }
}
pub fn forget(who: &str) { let gone = lines().lock().unwrap().remove(who); if let Some(o) = gone.and_then(|l| l.asks) { o.respond(bytes(vec![])); } }
/// Does `f`, which gives something to the program `kid`, and stays for its answer for a moment: most questions to the helper are answered in less time than the way back to the engine takes. True: it did not come in that time.
/// What has come for the engine until then goes back with the answer.
pub fn during(kid: u64, most: Duration, f: impl FnOnce() -> bool) -> Option<(bool, Vec<u8>)> {
    lines().lock().unwrap().entry("engine".into()).or_default().held += 1; let went = f(); let mut l = lines().lock().unwrap(); let mut late = false;
    if went { let (g, w) = BELL.wait_timeout_while(l, most, |l| !l.get("engine").is_some_and(|e| e.from.contains(&kid))).unwrap(); l = g; late = w.timed_out(); }
    let line = l.entry("engine".into()).or_default(); line.held -= 1; let b = if line.waits.is_empty() { vec![] } else { line.take("engine") }; if went { return Some((late, b)); }
    if let (Some(r), false) = (if b.is_empty() { None } else { line.asks.take() }, b.is_empty()) { drop(l); r.respond(bytes(b)); } None
}
