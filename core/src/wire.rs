//! The door for a page: `call(op, args, body)`, plain JSON in, plain JSON out. The app links this crate and calls it; the tests can take the same way (SWOOPDIVE_CORE=wire).
//!   op  "sending.goesOut", "app/voice.wake": an export of a module; "sending" alone is not one. "#7.append": a function of a handle. "#7": the handle itself, when it is a function.
//!       "batch": args is a list of [op, args], and the answer a list of { "ok": … } or { "!": { code, message } }. "map": args is [op, [args, args, …]], the same op many times.
//!       "free": args is [7, 8]: these handles are not needed any more. "modules": what is ported.
//!   args  the list of arguments. What JSON does not have: { "$": "undefined" | "NaN" | "Infinity" | "-Infinity" | "-0" }, { "$": "body" } for the bytes that came along.
//!   answer  the same way; a function or an object with functions in it is a handle: { "$": "fn", "id": 7 }, { "$": "obj", "id": 7, "data": {…}, "fns": ["append"] }. Bytes come behind the answer.
//! It may be called from any thread: all logic lives on one of its own, one call after the other. A promise is waited for, and others get their turn meanwhile only if they come through `start`.
use crate::js::{Alone, Args, Date, HostKind, Obj, R, Value as J, set_host};
use serde_json::{Map, Value, json};
use std::cell::RefCell;
use std::collections::HashMap;
use std::rc::Rc;
use std::sync::mpsc::{Receiver, Sender, channel};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;

pub type Answer = Result<(Value, Vec<u8>), Fault>;
#[derive(Debug, Clone)]
pub struct Fault {
    pub code: String,
    pub message: String,
}
type Job = Box<dyn FnOnce(&Rc<Alone>) + Send>;

/// The thread on which all logic lives
fn logic() -> Sender<Job> {
    static T: OnceLock<Mutex<Sender<Job>>> = OnceLock::new();
    T.get_or_init(|| {
        let (tx, rx): (Sender<Job>, Receiver<Job>) = channel();
        let wake = tx.clone();
        std::thread::Builder::new()
            .name("swoopdive-core".into())
            .stack_size(16 << 20)
            .spawn(move || {
                let host = Rc::new(Alone::default());
                *host.wake.borrow_mut() = Some(Arc::new(move || drop(wake.send(Box::new(|_| {})))));
                set_host(host.clone());
                loop {
                    while host.turn() {}
                    // timers go on while nobody calls
                    match rx.recv_timeout(host.idle().unwrap_or(Duration::from_secs(3600))) {
                        Ok(j) => j(&host),
                        Err(std::sync::mpsc::RecvTimeoutError::Timeout) => {}
                        Err(_) => return,
                    }
                }
            })
            .expect("no thread for the core");
        Mutex::new(tx)
    })
    .lock()
    .unwrap()
    .clone()
}
pub fn call(op: &str, a: &Value, body: &[u8]) -> Answer {
    let (tx, rx) = channel();
    start(op, a, body, move |r| {
        let _ = tx.send(r);
    });
    rx.recv().unwrap_or_else(|_| Err(Fault { code: "EPANIC".into(), message: "the core stumbled".into() }))
}
/// The same without waiting: `then` is called on the thread of the logic when the answer is there. A promise does not hold up the calls behind it.
pub fn start(op: &str, a: &Value, body: &[u8], then: impl FnOnce(Answer) + Send + 'static) {
    let (op, a, body) = (op.to_string(), a.clone(), body.to_vec());
    let _ = logic().send(Box::new(move |_| {
        let r = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| one(&op, &a, &body)));
        match r {
            Ok(Ok(J::Promise(p))) => p.on_settled(Box::new(move |r| then(answer(r.clone())))),
            Ok(r) => then(answer(r)),
            Err(p) => then(Err(Fault { code: "EPANIC".into(), message: p.downcast_ref::<String>().cloned().or_else(|| p.downcast_ref::<&str>().map(|s| s.to_string())).unwrap_or_default() })),
        }
    }));
}
fn answer(r: R) -> Answer {
    match r {
        Ok(v) => {
            let mut bytes = vec![];
            Ok((out(&v, &mut bytes), bytes))
        }
        Err(e) => Err(fault(&e)),
    }
}
fn fault(e: &J) -> Fault {
    let m = e.get("message");
    Fault { code: e.get("code").text().to_string(), message: if m.is_nullish() { e.string().to_string() } else { m.string().to_string() } }
}
thread_local! {
    static HANDLES: RefCell<(u64, HashMap<u64, J>)> = RefCell::new((0, HashMap::new()));
}
fn keep(v: &J) -> u64 {
    HANDLES.with(|h| {
        let mut h = h.borrow_mut();
        h.0 += 1;
        let id = h.0;
        h.1.insert(id, v.clone());
        id
    })
}
fn wrong(m: String) -> J {
    let e = J::error("Error", m);
    e.set("code", "ENOOP");
    e
}
fn one(op: &str, a: &Value, body: &[u8]) -> R {
    let list = |v: &Value| -> Vec<J> { v.as_array().map(|a| a.iter().map(|x| into(x, body)).collect()).unwrap_or_default() };
    let boxed = |r: R| -> J {
        match r {
            Ok(v) => crate::obj! { "ok" => v },
            Err(e) => {
                let f = fault(&e);
                crate::obj! { "!" => crate::obj! { "code" => f.code, "message" => f.message } }
            }
        }
    };
    match op {
        "modules" => return Ok(crate::PORTED.to_vec().into()),
        "free" => {
            HANDLES.with(|h| a.as_array().into_iter().flatten().filter_map(Value::as_u64).for_each(|id| drop(h.borrow_mut().1.remove(&id))));
            return Ok(J::Undefined);
        }
        "batch" => return Ok(a.as_array().into_iter().flatten().map(|x| boxed(one(x[0].as_str().unwrap_or(""), &x[1], body))).collect::<Vec<_>>().into()),
        "map" => {
            let (on, f) = target(a[0].as_str().unwrap_or(""))?;
            return Ok(a[1].as_array().into_iter().flatten().map(|x| boxed(f.apply(on.clone(), &list(x)))).collect::<Vec<_>>().into());
        }
        _ => {}
    }
    let (on, f) = target(op)?;
    f.apply(on, &list(a))
}
fn target(op: &str) -> R<(J, J)> {
    if let Some(h) = op.strip_prefix('#') {
        let (id, k) = h.split_once('.').map_or((h, None), |(a, b)| (a, Some(b)));
        let v = id.parse().ok().and_then(|id: u64| HANDLES.with(|h| h.borrow().1.get(&id).cloned())).ok_or_else(|| wrong(format!("no handle {op}")))?;
        return Ok(match k {
            Some(k) => (v.clone(), v.get(k)),
            None => (J::Undefined, v),
        });
    }
    let (m, k) = op.rsplit_once('.').ok_or_else(|| wrong(format!("no such call: {op}")))?;
    let m = crate::load(m).ok_or_else(|| wrong(format!("not ported: {op}")))?;
    let f = m.get(k);
    if f.is_undefined() {
        return Err(wrong(format!("not ported: {op}")));
    }
    if f.is_func() { Ok((m, f)) } else { Ok((J::Undefined, J::Func(crate::js::Func::new(move |_: &Args| Ok(f.clone()))))) } // a constant
}
fn into(v: &Value, body: &[u8]) -> J {
    match v {
        Value::Null => J::Null,
        Value::Bool(b) => J::Bool(*b),
        Value::Number(n) => J::Num(n.as_f64().unwrap_or(f64::NAN)),
        Value::String(s) => J::str(s),
        Value::Array(a) => a.iter().map(|x| into(x, body)).collect::<Vec<_>>().into(),
        Value::Object(o) => {
            match o.get("$").and_then(Value::as_str) {
                Some("undefined") => return J::Undefined,
                Some("NaN") => return J::Num(f64::NAN),
                Some("Infinity") => return J::Num(f64::INFINITY),
                Some("-Infinity") => return J::Num(f64::NEG_INFINITY),
                Some("-0") => return J::Num(-0.0),
                Some("body") => return J::Bytes(body.into()),
                Some("fn" | "obj") => return o.get("id").and_then(Value::as_u64).and_then(|id| HANDLES.with(|h| h.borrow().1.get(&id).cloned())).unwrap_or_default(),
                _ => {}
            }
            let r = Obj::new();
            for (k, x) in o {
                r.set(k, into(x, body));
            }
            r.into()
        }
    }
}
fn out(v: &J, bytes: &mut Vec<u8>) -> Value {
    let mark = |s: &str| json!({ "$": s });
    match v {
        J::Undefined => mark("undefined"),
        J::Null => Value::Null,
        J::Bool(b) => json!(b),
        J::Num(n) if n.is_nan() => mark("NaN"),
        J::Num(n) if n.is_infinite() => mark(if *n > 0.0 { "Infinity" } else { "-Infinity" }),
        J::Num(n) if *n == 0.0 && n.is_sign_negative() => mark("-0"),
        J::Num(n) if n.fract() == 0.0 && n.abs() < 9e15 => json!(*n as i64),
        J::Num(n) => json!(n),
        J::Str(t) => json!(&**t),
        J::Bytes(b) => {
            let at = bytes.len();
            bytes.extend_from_slice(b);
            json!({ "$": "body", "from": at, "to": bytes.len() })
        }
        J::Regex(r) => json!({ "$": "regex", "source": &*r.source, "flags": &*r.flags }),
        J::Func(_) => json!({ "$": "fn", "id": keep(v) }),
        J::Promise(p) => match p.done() {
            Some(Ok(v)) => out(&v, bytes),
            _ => json!({ "$": "promise" }),
        },
        J::Arr(a) => Value::Array(a.to_vec().iter().map(|x| out(x, bytes)).collect()),
        J::Obj(o) => {
            let mut m = Map::new();
            let mut fns = vec![];
            for (k, x) in v.entries() {
                if x.is_func() {
                    fns.push(k.to_string());
                } else if !x.is_undefined() {
                    m.insert(k.to_string(), out(&x, bytes));
                }
            }
            if !o.class().is_empty() {
                m.insert("message".into(), json!(&*o.get("message").string()));
            }
            if fns.is_empty() { Value::Object(m) } else { json!({ "$": "obj", "id": keep(v), "data": m, "fns": fns }) }
        }
        J::Host(h) => match h.kind() {
            HostKind::Date => json!(Date(h.num()).iso()),
            _ => out(&v.plain(), bytes),
        },
    }
}
