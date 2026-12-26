//! What the engine sees: the calls and messages of tiny/src/sound.rs, with a made-up computer. It is built with the file of the app as it is, without Tauri.
#[allow(dead_code)]
#[path = "../../../src/wire.rs"]
mod wire;
#[path = "../../../src/sound.rs"]
mod sound;
use serde_json::{json, Value};
use std::sync::{atomic::{AtomicBool, Ordering::SeqCst}, Arc, Mutex};
use std::time::{Duration, Instant};
use swoopdive_sound::{awake::{Awake, Keeper, Kind}, Fail, Feed, Hear, Open, System, NO};

#[derive(Default)]
struct Made { denied: AtomicBool, feed: Mutex<Option<Feed>>, awake: Arc<Mutex<i32>> }
struct Up(Arc<Mutex<i32>>);
impl Drop for Up { fn drop(&mut self) { *self.0.lock().unwrap() -= 1; } }
struct Both(Arc<Made>);
impl System for Both { fn allowed(&self) -> bool { !self.0.denied.load(SeqCst) } fn open(&self, f: Feed) -> Result<Open, Fail> { *self.0.feed.lock().unwrap() = Some(f); Ok(Open { way: "made up", own_out: true, hold: Box::new(()) }) } }
impl Keeper for Both { fn hold(&self, _: Kind, _: &str) -> Result<Box<dyn std::any::Any + Send>, String> { *self.0.awake.lock().unwrap() += 1; Ok(Box::new(Up(self.0.awake.clone()))) } }
fn say(op: &str, a: Value) -> Value { sound::call(op, &a, &[]).unwrap().0 }
fn until(what: &str, f: impl Fn() -> bool) { let t = Instant::now(); while !f() { assert!(t.elapsed() < Duration::from_secs(10), "never: {what}"); std::thread::sleep(Duration::from_millis(5)); } }

#[test]
fn the_engine_and_the_sound() {
    let m = Arc::new(Made::default()); sound::made_up(Hear::new(Arc::new(Both(m.clone()))), Awake::new(Arc::new(Both(m.clone())))); assert!(sound::call("start", &json!({}), &[]).is_err(), "nobody takes it yet");
    let got: Arc<Mutex<Vec<(Value, Vec<u8>)>>> = Arc::default(); let g = got.clone(); sound::start(Arc::new(move |v, b| g.lock().unwrap().push((v, b)))); let feed = || m.feed.lock().unwrap().clone().unwrap(); let of = |kind: &str| got.lock().unwrap().iter().filter(|(v, _)| v["kind"] == kind).cloned().collect::<Vec<_>>();
    assert_eq!(say("start", json!({ "n": 1 })), json!({ "ok": true })); assert_eq!(say("start", json!({ "n": 1 })), json!({ "ok": true })); feed().sound(16000, vec![0.5; 1600]); until("a block", || !of("sound").is_empty()); let (v, b) = of("sound")[0].clone(); assert_eq!(v, json!({ "part": "sound", "kind": "sound" })); assert_eq!(b.len(), 6400); assert_eq!(b[..4], 0.5f32.to_le_bytes());
    let packed = wire::pack(&v, &b); let (v2, b2) = wire::unpack(&packed).unwrap(); assert_eq!((v2, b2), (v, &b[..])); let s = say("state", json!({})); assert_eq!((&s["on"], &s["way"], &s["ownOut"], &s["allowed"]), (&json!(true), &json!("made up"), &json!(true), &json!(true)));
    feed().ended("the screen is gone"); until("over", || !of("over").is_empty()); assert_eq!(of("over"), [(json!({ "part": "sound", "kind": "over", "why": "the sound of the computer ended", "detail": "the screen is gone" }), vec![])]); assert_eq!(say("state", json!({}))["on"], false);
    assert_eq!(say("stop", json!({ "n": 4 })), json!({ "ok": true })); assert_eq!(say("start", json!({ "n": 3 }))["ok"], false, "overtaken by the stop behind it"); assert_eq!(say("state", json!({}))["on"], false); assert_eq!(say("start", json!({ "n": 5 }))["ok"], true); say("stop", json!({ "n": 6 })); let n = got.lock().unwrap().len(); std::thread::sleep(Duration::from_millis(700)); assert_eq!(got.lock().unwrap().len(), n, "not even silence");
    m.denied.store(true, SeqCst); assert_eq!(say("start", json!({ "n": 7 })), json!({ "ok": false, "needsAccess": true, "error": NO })); m.denied.store(false, SeqCst);
    let awake = || *m.awake.lock().unwrap(); assert_eq!(say("awake", json!({ "id": 1, "kind": "prevent-display-sleep" })), json!({ "ok": true })); say("awake", json!({ "id": 1, "kind": "prevent-display-sleep" })); say("awake", json!({ "id": 2, "kind": "prevent-app-suspension" })); assert_eq!(awake(), 2); assert_eq!((say("rest", json!({ "id": 1 })), say("rest", json!({ "id": 1 }))), (json!({ "ok": true }), json!({ "ok": false }))); assert_eq!(awake(), 1);
    assert!(sound::call("awake", &json!({ "id": 3, "kind": "always" }), &[]).is_err()); assert!(sound::call("sing", &json!({}), &[]).is_err()); say("start", json!({ "n": 8 })); say("reset", json!({})); assert_eq!((awake(), &say("state", json!({}))["on"]), (0, &json!(false))); assert_eq!(say("start", json!({ "n": 1 }))["ok"], true, "a new engine counts from the beginning"); say("stop", json!({ "n": 2 }));
}
