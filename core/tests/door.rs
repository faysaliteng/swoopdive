//! The door of the app, without Node: the logic alone on its thread.
use serde_json::json;
use std::sync::mpsc::channel;
use std::time::{Duration, Instant};
use swoopdive_core::wire::{call, start};

#[test]
fn a_call_and_its_answer() {
    let (v, _) = call("sending.lets", &json!(["Send it"]), &[]).unwrap();
    assert_eq!(v, json!(true));
    let (v, _) = call("hand-lines.readLine", &json!(["fill Seats = 5"]), &[]).unwrap();
    assert_eq!((v["steps"].as_array().unwrap().len(), &v["steps"][0]["name"], &v["steps"][2]["text"]), (3, &json!("Seats"), &json!("5")));
    assert_eq!(call("nix.nix", &json!([]), &[]).unwrap_err().code, "ENOOP");
}
#[test]
fn many_at_once() {
    let (v, _) = call("batch", &json!([["traps.round", [-2.5]], ["traps.nix", []], ["traps.len", ["a😀"]]]), &[]).unwrap();
    assert_eq!((&v[0]["ok"], &v[1]["!"]["code"], &v[2]["ok"]), (&json!(-2), &json!("ENOOP"), &json!(3)));
    let (v, _) = call("map", &json!(["traps.upper", [["a"], ["ß"]]]), &[]).unwrap();
    assert_eq!(v, json!([{ "ok": "A" }, { "ok": "SS" }]));
}
#[test]
fn a_handle_keeps_its_state_until_it_is_let_go() {
    let (h, _) = call("hand-lines.createLineReader", &json!([]), &[]).unwrap();
    let (id, feed) = (h["id"].as_u64().unwrap(), format!("#{}.feed", h["id"]));
    call(&feed, &json!(["click Next\nclick 5"]), &[]).unwrap();
    let (r, _) = call(&feed, &json!(["click Next\nclick 511 413\ndone A | B", true]), &[]).unwrap();
    assert_eq!((r["data"]["steps"].as_array().unwrap().len(), &r["data"]["end"]["say"]), (2, &json!("B")));
    call("free", &json!([id, r["id"]]), &[]).unwrap();
    assert!(call(&feed, &json!([""]), &[]).is_err());
}
#[test]
fn a_mistake_is_an_error_and_not_the_end() {
    assert_eq!(call("traps.panics", &json!([]), &[]).unwrap_err().code, "EPANIC");
    assert_eq!(call("traps.len", &json!(["ab"]), &[]).unwrap().0, json!(2));
}
#[test]
fn nobody_waits_for_somebody_elses_promise() {
    let file = std::env::temp_dir().join(format!("swoopdive-door-{}.turn", std::process::id()));
    let args = json!([{ "file": file, "waitMs": 400 }]);
    let (mine, _) = call("one-at-a-time.takeTurn", &args, &[]).unwrap();
    assert_eq!(mine["$"], "fn");
    let (tx, rx) = channel();
    let t0 = Instant::now();
    start("one-at-a-time.takeTurn", &args, &[], move |r| drop(tx.send(r)));
    assert_eq!(call("traps.len", &json!(["abc"]), &[]).unwrap().0, json!(3));
    assert!(t0.elapsed() < Duration::from_millis(200), "a call behind a promise is answered at once");
    assert_eq!(rx.recv_timeout(Duration::from_secs(5)).unwrap().unwrap().0, json!(null));
    assert!(t0.elapsed() >= Duration::from_millis(400));
    call(&format!("#{}", mine["id"]), &json!([]), &[]).unwrap();
    assert!(!file.exists());
}
