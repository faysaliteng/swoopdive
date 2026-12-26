//! What the logic stands on: the clock, timers, chance, and what is not written in Rust yet. Under Node (core-node) all of it is Node's own, so that the clocks and fakes of the
//! tests hold here too; in an app of its own it is `Alone`.
use super::{Args, Func, Obj, R, Value, far};
use std::any::Any;
use std::cell::{Cell, RefCell};
use std::collections::VecDeque;
use std::rc::Rc;
use std::sync::Arc;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum HostKind {
    Object,
    Array,
    Function,
    Promise,
    Error,
    Buffer,
    Date,
    Regex,
    /// Map, Set, a class …
    Other,
}
impl HostKind {
    pub fn type_of(self) -> &'static str {
        if self == HostKind::Function { "function" } else { "object" }
    }
}
/// An object that lives in the host
pub trait HostObj {
    fn kind(&self) -> HostKind;
    fn get(&self, k: &str) -> R;
    fn set(&self, k: &str, v: Value) -> R<()>;
    fn has(&self, k: &str) -> bool;
    fn delete(&self, k: &str);
    fn keys(&self) -> Vec<Rc<str>>;
    fn len(&self) -> usize;
    fn is_empty(&self) -> bool {
        self.len() == 0
    }
    fn at(&self, i: usize) -> Value;
    fn iter(&self) -> Vec<Value>;
    fn call(&self, this: Value, args: &[Value]) -> R;
    /// `new X(…)`
    fn construct(&self, args: &[Value]) -> R;
    fn string(&self) -> Rc<str>;
    fn num(&self) -> f64;
    fn bytes(&self) -> Option<Rc<[u8]>>;
    fn same(&self, o: &dyn HostObj) -> bool;
    fn any(&self) -> &dyn Any;
}
pub trait Host {
    /// Date.now()
    fn now(&self) -> f64;
    /// Math.random()
    fn random(&self) -> f64;
    /// Runs it when what runs now is through, in the order in which they came
    fn microtask(&self, f: Box<dyn FnOnce()>);
    /// setTimeout, setInterval; what comes back goes to `clear`
    fn timer(&self, ms: f64, repeat: bool, f: Rc<dyn Fn()>) -> Value;
    fn clear(&self, t: &Value);
    /// What another thread calls so that this one calls `far::take`, once for each time
    fn waker(&self) -> Arc<dyn Fn() + Send + Sync> {
        Arc::new(|| {})
    }
    /// Whether something of another thread is still to come: the process does not end until then
    fn hold(&self, _on: bool) {}
    /// `new Date(utc).getTimezoneOffset()`, in minutes
    fn offset(&self, utc: f64) -> f64;
    /// A name of the global object: "Intl", "AbortController", "fetch"
    fn global(&self, name: &str) -> Value;
    /// `require('child_process')`
    fn builtin(&self, name: &str) -> Value;
    /// A module of SwoopDive that is not ported yet
    fn module(&self, name: &str) -> Option<Value>;
    /// Something was thrown where nobody can catch it: a listener of an event
    fn uncaught(&self, e: Value) {
        eprintln!("swoopdive-core: nobody caught {e:?}");
    }
}
thread_local! { static HOST: RefCell<Option<Rc<dyn Host>>> = const { RefCell::new(None) }; }
pub fn set_host(h: Rc<dyn Host>) {
    HOST.with(|x| *x.borrow_mut() = Some(h));
}
pub fn host() -> Rc<dyn Host> {
    HOST.with(|x| x.borrow_mut().get_or_insert_with(|| Rc::new(Alone::default())).clone())
}
/// `Date.now()`
pub fn now() -> f64 {
    host().now()
}
pub fn random() -> f64 {
    host().random()
}
pub fn global(name: &str) -> Value {
    host().global(name)
}
pub fn builtin(name: &str) -> Value {
    host().builtin(name)
}
/// `require('./<name>')` of a module of src/ (or "app/<name>"): the Rust one when it is ported, the JavaScript one of the host until then. So nobody has to wait for anybody.
/// Call it where it is used, not once at the start: `module("words").call("count", &[x])?`
pub fn module(name: &str) -> Value {
    crate::load(name).or_else(|| host().module(name)).unwrap_or_else(|| panic!("the module {name} is not there: neither ported nor in the host"))
}
/// setTimeout(f, ms)
pub fn set_timeout(ms: f64, f: impl Fn() + 'static) -> Value {
    host().timer(ms, false, Rc::new(f))
}
/// setInterval(f, ms)
pub fn set_interval(ms: f64, f: impl Fn() + 'static) -> Value {
    host().timer(ms, true, Rc::new(f))
}
/// clearTimeout, clearInterval
pub fn clear(t: &Value) {
    if !t.is_nullish() {
        host().clear(t);
    }
}

/// Without Node: a loop of our own. `run_until` turns it until a promise is settled.
#[derive(Default)]
pub struct Alone {
    /// How another thread ends the wait of the loop; without it the loop looks by itself every few milliseconds
    pub wake: RefCell<Option<Arc<dyn Fn() + Send + Sync>>>,
    queue: RefCell<VecDeque<Box<dyn FnOnce()>>>,
    timers: RefCell<Vec<Timer>>,
    next: Cell<u64>,
    seed: Cell<u64>,
}
struct Timer {
    id: u64,
    at: Instant,
    every: Option<Duration>,
    f: Rc<dyn Fn()>,
}
impl Alone {
    /// One turn: what is due. False when nothing was.
    pub fn turn(&self) -> bool {
        let mut any = false;
        while let Some(f) = { self.queue.borrow_mut().pop_front() } {
            f();
            any = true;
        }
        if any {
            return true;
        }
        if far::take() {
            return true;
        }
        let due = {
            let mut t = self.timers.borrow_mut();
            let i = t.iter().enumerate().filter(|(_, t)| t.at <= Instant::now()).min_by_key(|(_, t)| (t.at, t.id)).map(|x| x.0);
            i.map(|i| match t[i].every {
                Some(e) => {
                    t[i].at = Instant::now() + e;
                    t[i].f.clone()
                }
                None => t.remove(i).f,
            })
        };
        if let Some(f) = due {
            f();
            any = true;
        }
        any
    }
    /// How long nothing is due; None when nothing will ever be
    pub fn idle(&self) -> Option<Duration> {
        if !self.queue.borrow().is_empty() {
            return Some(Duration::ZERO);
        }
        self.timers.borrow().iter().map(|t| t.at.saturating_duration_since(Instant::now())).min()
    }
    pub fn run_until(&self, p: &Value) -> R {
        let Value::Promise(p) = p else { return Ok(p.clone()) };
        while p.done().is_none() {
            if !self.turn() {
                std::thread::sleep(self.idle().unwrap_or(Duration::from_millis(5)).min(Duration::from_millis(5)));
            }
        }
        p.done().unwrap()
    }
}
impl Host for Alone {
    fn waker(&self) -> Arc<dyn Fn() + Send + Sync> {
        self.wake.borrow().clone().unwrap_or_else(|| Arc::new(|| {}))
    }
    fn now(&self) -> f64 {
        SystemTime::now().duration_since(UNIX_EPOCH).map_or(0.0, |d| d.as_millis() as f64)
    }
    fn random(&self) -> f64 {
        let mut x = self.seed.get();
        if x == 0 {
            use std::hash::{BuildHasher, Hasher};
            x = std::collections::hash_map::RandomState::new().build_hasher().finish() | 1;
        }
        x ^= x << 13;
        x ^= x >> 7;
        x ^= x << 17;
        self.seed.set(x);
        (x >> 11) as f64 / (1u64 << 53) as f64
    }
    fn microtask(&self, f: Box<dyn FnOnce()>) {
        self.queue.borrow_mut().push_back(f);
    }
    fn timer(&self, ms: f64, repeat: bool, f: Rc<dyn Fn()>) -> Value {
        let id = self.next.replace(self.next.get() + 1) + 1;
        let d = Duration::from_secs_f64((if ms >= 1.0 { ms.min(2147483647.0) } else { 1.0 }) / 1000.0);
        self.timers.borrow_mut().push(Timer { id, at: Instant::now() + d, every: repeat.then_some(d), f });
        let o = Obj::new();
        o.set("id", id);
        o.set("unref", Func::new(|a: &Args| Ok(a.this.clone())));
        o.into()
    }
    fn clear(&self, t: &Value) {
        let id = t.get("id").num() as u64;
        self.timers.borrow_mut().retain(|x| x.id != id);
    }
    fn offset(&self, utc: f64) -> f64 {
        super::date::system_offset(utc)
    }
    fn global(&self, _: &str) -> Value {
        Value::Undefined
    }
    fn builtin(&self, name: &str) -> Value {
        if name.trim_start_matches("node:") == "child_process" { super::programs::all() } else { Value::Undefined }
    }
    fn module(&self, _: &str) -> Option<Value> {
        None
    }
}
