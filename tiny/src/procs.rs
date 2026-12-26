//! Other programs, for the engine: `swoopdive_core::proc` starts them, here is only the way over the bridge. What they say is told to the engine as it comes.
use crate::hub;
use crate::wire::{int, num, text, yes, Answer, Fault};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use swoopdive_core::proc::{self, How, Kid, Order, Said};

pub use swoopdive_core::proc::close;
fn kids() -> &'static Mutex<HashMap<u64, Kid>> { static K: OnceLock<Mutex<HashMap<u64, Kid>>> = OnceLock::new(); K.get_or_init(Default::default) }
fn ok(v: Value) -> Answer { Ok((v, vec![])) }
fn order(a: &Value) -> Order {
    let list = |v: &Value| v.as_array().map(|l| l.iter().filter_map(Value::as_str).map(String::from).collect()).unwrap_or_default(); let how = |i: usize| match a["how"][i].as_str() { Some("ignore") => How::Ignore, Some("inherit") => How::Inherit, _ => How::Pipe };
    Order { file: text(a, "file").into(), args: list(&a["args"]), cwd: text(a, "cwd").into(), env: a["env"].as_object().map(|e| e.iter().filter_map(|(k, v)| Some((k.clone(), v.as_str()?.into()))).collect()), shell: a["shell"].as_str().map(String::from).or((a["shell"] == true).then(String::new)), how: [how(0), how(1), how(2)], detached: yes(a, "detached"), hide: yes(a, "hide"), verbatim: yes(a, "verbatim") }
}
fn bad(e: std::io::Error) -> Fault { if proc::is_gone(&e) { Fault::new("ESRCH", "it is over") } else { e.into() } }

pub fn call(op: &str, a: &Value, body: &[u8]) -> Answer {
    match op {
        "spawn" => {
            static N: AtomicU64 = AtomicU64::new(1); let id = N.fetch_add(1, Ordering::Relaxed); let mut all = kids().lock().unwrap(); // held until it stands in there: it may be over at once
            let kid = proc::spawn(&order(a), move |s| match s {
                Said::Out(w, b) => hub::emit_from("engine", &json!({ "k": "proc", "id": id, "out": w }), b, id),
                Said::Over(w) => hub::engine(json!({ "k": "proc", "id": id, "out": w, "over": true })),
                Said::Exit(code, signal) => hub::engine(json!({ "k": "proc", "id": id, "exit": true, "code": code, "signal": signal })),
                Said::Closed => { kids().lock().unwrap().remove(&id); hub::engine(json!({ "k": "proc", "id": id, "closed": true })); }
                Said::Wrote(..) => {}
            })?;
            let pid = kid.pid(); all.insert(id, kid); ok(json!({ "id": id, "pid": pid }))
        }
        "write" if num(a, "wait").is_some_and(|w| w > 0.0) => { let id = int(a, "id") as u64; let kid = kids().lock().unwrap().get(&int(a, "id")).cloned(); match hub::during(id, Duration::from_secs_f64(num(a, "wait").unwrap_or(0.0).min(20.0) / 1000.0), || kid.is_some_and(|k| k.write(body.to_vec()))) { Some((late, b)) => Ok((json!({ "late": late }), b)), None => Err(Fault::new("EPIPE", "write EPIPE")) } }
        "write" => if kids().lock().unwrap().get(&int(a, "id")).is_some_and(|k| k.write(body.to_vec())) { ok(json!({})) } else { Err(Fault::new("EPIPE", "write EPIPE")) },
        "end" => { if let Some(k) = kids().lock().unwrap().get(&int(a, "id")) { k.end(); } ok(json!({})) }
        "kill" => { let k = kids().lock().unwrap().get(&int(a, "id")).cloned().ok_or_else(|| Fault::new("ESRCH", "it is over"))?; k.kill(int(a, "signal") as i32).map_err(bad)?; ok(json!({})) }
        "signal" => { proc::signal(int(a, "pid") as u32, int(a, "signal") as i32).map_err(bad)?; ok(json!({})) }
        "run" => { let d = proc::run(&order(a), body, num(a, "timeout").filter(|t| *t > 0.0).map(|t| Duration::from_secs_f64(t / 1000.0)), 15, usize::MAX)?; let n = d.out.len(); let mut o = d.out; o.extend(d.err); Ok((json!({ "pid": d.pid, "code": d.code, "signal": d.signal, "out": n, "late": d.late }), o)) }
        _ => Err(Fault::new("ENOSYS", format!("proc.{op}"))),
    }
}
