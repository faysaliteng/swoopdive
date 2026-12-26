//! What happens on its own is told through a request that the page leaves open. One line for the engine, one for every window.
use crate::wire::pack;
use serde_json::Value;
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use tauri::http::Response;
use tauri::UriSchemeResponder;

#[derive(Default)]
struct Line { waits: Vec<u8>, asks: Option<UriSchemeResponder> }
fn lines() -> &'static Mutex<HashMap<String, Line>> { static L: OnceLock<Mutex<HashMap<String, Line>>> = OnceLock::new(); L.get_or_init(Default::default) }
pub fn bytes(b: Vec<u8>) -> Response<Vec<u8>> { Response::builder().header("content-type", "application/octet-stream").header("cache-control", "no-store").body(b).unwrap() }

/// Tells `to` ("engine" or a window) something. Nothing is lost while nobody asks.
pub fn emit(to: &str, v: &Value, body: &[u8]) {
    if crate::traces() { crate::trace(format!("         to {to}: {} +{}", v.to_string().chars().take(160).collect::<String>(), body.len())); }
    let m = pack(v, body); let mut l = lines().lock().unwrap(); let line = l.entry(to.into()).or_default(); line.waits.extend_from_slice(&(m.len() as u32).to_le_bytes()); line.waits.extend_from_slice(&m);
    if let Some(r) = line.asks.take() { let b = std::mem::take(&mut line.waits); drop(l); r.respond(bytes(b)); }
}
pub fn engine(v: Value) { emit("engine", &v, &[]); }
pub fn ask(who: &str, r: UriSchemeResponder) {
    if crate::traces() { crate::trace(format!("         {who} listens")); }
    let mut l = lines().lock().unwrap(); let line = l.entry(who.into()).or_default(); let old = line.asks.take(); let now = if line.waits.is_empty() { line.asks = Some(r); None } else { Some((r, std::mem::take(&mut line.waits))) }; drop(l);
    if let Some(o) = old { o.respond(bytes(vec![])); } if let Some((r, b)) = now { r.respond(bytes(b)); }
}
pub fn forget(who: &str) { let gone = lines().lock().unwrap().remove(who); if let Some(o) = gone.and_then(|l| l.asks) { o.respond(bytes(vec![])); } }
