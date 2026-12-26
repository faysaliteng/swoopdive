//! tiny/src/speech.rs, the few lines by which the app reaches this crate, with the app's own tiny/src/wire.rs.
#![cfg(all(feature = "app", feature = "worker"))]
#![allow(dead_code, unexpected_cfgs)]
#[path = "../../../src/speech.rs"]
mod speech;
#[path = "../../../src/wire.rs"]
mod wire;
/// tiny/src/main.rs has this one.
pub fn packaged() -> bool { false }
use serde_json::json;
use std::sync::{mpsc, Arc, Mutex};
/// tiny/src/main.rs has it: is this a built app? No.
fn packaged() -> bool { false }

#[test]
fn the_app_reaches_it() {
    speech::begins(); // this program was not started to hear
    let (send, got) = mpsc::channel(); let send = Mutex::new(send); speech::start(Arc::new(move |v, b| { let _ = send.lock().unwrap().send((v, b)); }));
    let dir = std::env::temp_dir().join(format!("swoopdive-glue-{}", std::process::id())); let (v, b) = speech::call("library", &json!({ "dir": dir }), &[]).unwrap(); assert_eq!((v["has"].as_bool(), b.len()), (Some(false), 0)); assert!(v["bytes"].as_u64().unwrap() > 8_000_000);
    assert_eq!(speech::call("start", &json!({ "id": 1, "what": "ears", "root": "/" }), &[]).unwrap_err().code, "ENOENT"); assert_eq!(speech::call("what", &json!({}), &[]).unwrap_err().code, "ENOSYS");
    speech::call("get", &json!({ "id": 7, "url": "http://example.invalid/x", "bytes": 1, "sha256": "", "to": dir.join("x") }), &[]).unwrap(); let (v, _) = got.recv_timeout(std::time::Duration::from_secs(10)).unwrap(); assert_eq!((v["k"].as_str(), v["id"].as_u64(), v["ok"].as_bool()), (Some("speech-get"), Some(7), Some(false)));
    speech::close(); let _ = std::fs::remove_dir(&dir);
}
