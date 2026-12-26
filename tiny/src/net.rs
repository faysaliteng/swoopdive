//! The network for the engine: requests with every header it wants, answers piece by piece, and lines that stay open (WebSocket). The proxy is the system's.
use crate::hub;
use crate::wire::{int, text, yes, Answer, Fault};
use futures_util::{SinkExt as _, StreamExt as _};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::error::Error;
use std::sync::{Mutex, OnceLock};
use tokio::sync::mpsc::{unbounded_channel, UnboundedSender};
use tokio_tungstenite::tungstenite::{client::IntoClientRequest, http::{HeaderName, HeaderValue}, protocol::{frame::coding::CloseCode, CloseFrame}, Message};

type Task = tauri::async_runtime::JoinHandle<()>;
fn tasks() -> &'static Mutex<HashMap<u64, Task>> { static T: OnceLock<Mutex<HashMap<u64, Task>>> = OnceLock::new(); T.get_or_init(Default::default) }
fn wires() -> &'static Mutex<HashMap<u64, UnboundedSender<Message>>> { static W: OnceLock<Mutex<HashMap<u64, UnboundedSender<Message>>>> = OnceLock::new(); W.get_or_init(Default::default) }
fn client(follow: bool) -> &'static reqwest::Client {
    static A: OnceLock<reqwest::Client> = OnceLock::new(); static B: OnceLock<reqwest::Client> = OnceLock::new();
    let make = || reqwest::Client::builder().user_agent(concat!("SwoopDive/", env!("CARGO_PKG_VERSION"))).connect_timeout(std::time::Duration::from_secs(30)).tcp_nodelay(true); if follow { A.get_or_init(|| make().redirect(reqwest::redirect::Policy::limited(20)).build().expect("network")) } else { B.get_or_init(|| make().redirect(reqwest::redirect::Policy::none()).build().expect("network")) }
}
/// The innermost reason, and the name Node gives it.
fn why(e: &(dyn Error + 'static)) -> (String, &'static str) {
    let mut all = vec![e.to_string()]; let mut at = e.source(); let mut code = ""; while let Some(x) = at { all.push(x.to_string()); if let Some(i) = x.downcast_ref::<std::io::Error>() { code = match i.kind() { std::io::ErrorKind::ConnectionRefused => "ECONNREFUSED", std::io::ErrorKind::ConnectionReset => "ECONNRESET", std::io::ErrorKind::TimedOut => "ETIMEDOUT", std::io::ErrorKind::BrokenPipe => "EPIPE", _ => code }; } at = x.source(); }
    let words = all.last().cloned().unwrap_or_default(); let low = all.join(" ").to_lowercase(); if code.is_empty() { code = if low.contains("dns") || low.contains("lookup") || low.contains("nodename") { "ENOTFOUND" } else if low.contains("certificate") { "CERT_HAS_EXPIRED" } else if low.contains("timed out") { "ETIMEDOUT" } else if low.contains("refused") { "ECONNREFUSED" } else { "ECONNRESET" }; }
    (words, code)
}
fn none() -> Answer { Ok((json!({}), vec![])) }

pub fn call(op: &str, a: &Value, body: &[u8]) -> Answer {
    let id = int(a, "id");
    match op {
        "start" => {
            let method = reqwest::Method::from_bytes(text(a, "method").as_bytes()).map_err(|e| Fault::new("EINVAL", e.to_string()))?; let mut r = client(yes(a, "follow")).request(method, text(a, "url"));
            for h in a["headers"].as_array().into_iter().flatten() { let (k, v) = (h[0].as_str().unwrap_or(""), h[1].as_str().unwrap_or("")); if ["content-length", "host", "connection"].contains(&k) { continue; } r = r.header(HeaderName::from_bytes(k.as_bytes()).map_err(|_| Fault::new("ERR_INVALID_HTTP_TOKEN", k))?.as_str(), HeaderValue::from_str(v).or_else(|_| HeaderValue::from_bytes(v.as_bytes())).map_err(|_| Fault::new("ERR_INVALID_CHAR", k))?.as_bytes()); }
            if !body.is_empty() { r = r.body(body.to_vec()); }
            let t = tauri::async_runtime::spawn(async move {
                let end = |e: Option<(String, &str)>| { tasks().lock().unwrap().remove(&id); hub::engine(match e { Some((w, c)) => json!({ "k": "net", "id": id, "error": w, "code": c }), None => json!({ "k": "net", "id": id }) }); };
                let answer = match r.send().await { Ok(x) => x, Err(e) => return end(Some(why(&e))) }; let headers: Vec<Value> = answer.headers().iter().map(|(k, v)| json!([k.as_str(), String::from_utf8_lossy(v.as_bytes())])).collect();
                hub::engine(json!({ "k": "net", "id": id, "head": true, "status": answer.status().as_u16(), "text": answer.status().canonical_reason().unwrap_or(""), "headers": headers, "url": answer.url().as_str() }));
                let mut s = answer.bytes_stream(); while let Some(x) = s.next().await { match x { Ok(b) => hub::emit("engine", &json!({ "k": "net", "id": id, "data": true }), &b), Err(e) => return end(Some(why(&e))) } } end(None)
            }); tasks().lock().unwrap().insert(id, t); none()
        }
        "stop" => { if let Some(t) = tasks().lock().unwrap().remove(&id) { t.abort(); } none() }
        "socket" => {
            let mut q = text(a, "url").into_client_request().map_err(|e| Fault::new("ERR_INVALID_URL", e.to_string()))?; for h in a["headers"].as_array().into_iter().flatten() { if let (Ok(k), Ok(v)) = (HeaderName::from_bytes(h[0].as_str().unwrap_or("").as_bytes()), HeaderValue::from_str(h[1].as_str().unwrap_or(""))) { q.headers_mut().insert(k, v); } }
            let kinds: Vec<&str> = a["protocols"].as_array().into_iter().flatten().filter_map(Value::as_str).collect(); if !kinds.is_empty() { if let Ok(v) = HeaderValue::from_str(&kinds.join(", ")) { q.headers_mut().insert("sec-websocket-protocol", v); } }
            let (tx, mut rx) = unbounded_channel(); wires().lock().unwrap().insert(id, tx);
            tauri::async_runtime::spawn(async move {
                let over = |code: u16, why: String| { wires().lock().unwrap().remove(&id); hub::engine(json!({ "k": "net", "id": id, "closed": true, "code": code, "reason": why })); };
                let line = match tokio_tungstenite::connect_async(q).await { Ok((l, _)) => l, Err(e) => { let words = match &e { tokio_tungstenite::tungstenite::Error::Http(r) => format!("Unexpected server response: {}", r.status().as_u16()), _ => why(&e).0 }; hub::engine(json!({ "k": "net", "id": id, "error": words })); return over(1006, String::new()); } };
                hub::engine(json!({ "k": "net", "id": id, "open": true })); let (mut to, mut from) = line.split();
                loop { tokio::select! {
                    m = rx.recv() => { let Some(m) = m else { let _ = to.close().await; return over(1000, String::new()); }; if to.send(m).await.is_err() { return over(1006, String::new()); } }
                    m = from.next() => match m {
                        Some(Ok(Message::Text(t))) => hub::emit("engine", &json!({ "k": "net", "id": id, "data": true }), t.as_bytes()), Some(Ok(Message::Binary(b))) => hub::emit("engine", &json!({ "k": "net", "id": id, "data": true, "binary": true }), &b),
                        Some(Ok(Message::Close(f))) => { let (c, w) = f.map(|f| (u16::from(f.code), f.reason.to_string())).unwrap_or((1005, String::new())); return over(c, w); }
                        Some(Ok(_)) => {} Some(Err(e)) => { hub::engine(json!({ "k": "net", "id": id, "error": why(&e).0 })); return over(1006, String::new()); } None => return over(1006, String::new()),
                    }
                } }
            }); none()
        }
        "send" => { let m = if yes(a, "binary") { Message::binary(body.to_vec()) } else { Message::text(String::from_utf8_lossy(body).into_owned()) }; match wires().lock().unwrap().get(&id) { Some(t) if t.send(m).is_ok() => none(), _ => Err(Fault::new("EPIPE", "the line is closed")) } }
        "close" => { if let Some(t) = wires().lock().unwrap().get(&id) { let _ = t.send(Message::Close(Some(CloseFrame { code: CloseCode::from(int(a, "code") as u16), reason: text(a, "reason").to_string().into() }))); } none() }
        _ => Err(Fault::new("ENOSYS", format!("net.{op}"))),
    }
}
