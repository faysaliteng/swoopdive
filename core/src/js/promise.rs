//! Promises and `async`. All logic lives on one thread, as in JavaScript; what waits is a future that is polled there.
//! The order is JavaScript's too: an `await` gives way for one turn of the queue, whatever is awaited. So: `aw(x).await`, never a shortcut, where the order matters.
use super::{Args, Func, R, Value, host};
use std::any::Any;
use std::cell::{Cell, OnceCell, RefCell};
use std::collections::HashMap;
use std::future::Future;
use std::pin::Pin;
use std::rc::Rc;
use std::sync::Arc;
use std::task::{Context, Poll, Wake, Waker};

type Then = Box<dyn FnOnce(&R)>;
#[derive(Clone, Default)]
pub struct Promise(Rc<State>);
#[derive(Default)]
struct State {
    done: RefCell<Option<R>>,
    /// a promise was handed to `resolve`: nothing else can settle this one any more
    taken: Cell<bool>,
    then: RefCell<Vec<Then>>,
    twin: OnceCell<Rc<dyn Any>>,
}
impl Promise {
    /// `new Promise(…)`: settle it with `resolve` or `reject`; only the first time counts
    pub fn new() -> Self {
        Self::default()
    }
    pub fn resolve(&self, v: impl Into<Value>) {
        if self.0.taken.replace(true) {
            return;
        }
        let v = v.into();
        if is_thenable(&v) {
            let me = self.clone();
            on_settled(&v, Box::new(move |r| me.settle(r.clone())));
        } else {
            self.settle(Ok(v));
        }
    }
    pub fn reject(&self, e: Value) {
        if !self.0.taken.replace(true) {
            self.settle(Err(e));
        }
    }
    fn settle(&self, r: R) {
        *self.0.done.borrow_mut() = Some(r.clone());
        let then = std::mem::take(&mut *self.0.then.borrow_mut());
        for t in then {
            t(&r);
        }
    }
    pub fn done(&self) -> Option<R> {
        self.0.done.borrow().clone()
    }
    /// Calls it when this is settled; at once when it is already. It is the bare tool: `aw` is what a port uses.
    pub fn on_settled(&self, f: Then) {
        match self.done() {
            Some(r) => f(&r),
            None => self.0.then.borrow_mut().push(f),
        }
    }
    pub fn same(&self, o: &Promise) -> bool {
        Rc::ptr_eq(&self.0, &o.0)
    }
    pub fn twin(&self) -> &OnceCell<Rc<dyn Any>> {
        &self.0.twin
    }
    /// The `resolve` of `new Promise((resolve) => …)` as a function to hand on
    pub fn resolver(&self) -> Func {
        let me = self.clone();
        Func::new(move |a: &Args| {
            me.resolve(a[0].clone());
            Ok(Value::Undefined)
        })
    }
}
pub fn is_thenable(v: &Value) -> bool {
    match v {
        Value::Promise(_) => true,
        Value::Host(_) | Value::Obj(_) => v.get("then").is_func(),
        _ => false,
    }
}
fn on_settled(v: &Value, f: Then) {
    match v {
        Value::Promise(p) => p.on_settled(f),
        v => {
            let f = Rc::new(RefCell::new(Some(f)));
            let (a, b) = (f.clone(), f.clone());
            let ok = Func::new(move |x: &Args| {
                if let Some(f) = a.borrow_mut().take() {
                    f(&Ok(x[0].clone()))
                }
                Ok(Value::Undefined)
            });
            let bad = Func::new(move |x: &Args| {
                if let Some(f) = b.borrow_mut().take() {
                    f(&Err(x[0].clone()))
                }
                Ok(Value::Undefined)
            });
            if let Err(e) = v.call("then", &[ok.into(), bad.into()])
                && let Some(f) = f.borrow_mut().take()
            {
                f(&Err(e))
            }
        }
    }
}

/// `await v`: of a promise its value or what it was rejected with, of anything else the value itself; always one turn later
pub async fn aw(v: impl Into<Value>) -> R {
    let v = v.into();
    if !is_thenable(&v) {
        tick().await;
        return Ok(v);
    }
    let direct = matches!(v, Value::Host(_)); // the host calls back in a turn of its own already
    Waiting { v: Some(v), got: Rc::new(RefCell::new(None)), direct }.await
}
/// `await null`
pub async fn tick() {
    let mut first = true;
    std::future::poll_fn(move |cx| {
        if std::mem::take(&mut first) {
            cx.waker().wake_by_ref();
            Poll::Pending
        } else {
            Poll::Ready(())
        }
    })
    .await
}
struct Waiting {
    v: Option<Value>,
    got: Rc<RefCell<Option<R>>>,
    direct: bool,
}
impl Future for Waiting {
    type Output = R;
    fn poll(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<R> {
        if let Some(v) = self.v.take() {
            let (got, waker, direct) = (self.got.clone(), cx.waker().clone(), self.direct);
            on_settled(
                &v,
                Box::new(move |r| {
                    *got.borrow_mut() = Some(r.clone());
                    if direct { now(|| waker.wake()) } else { waker.wake() }
                }),
            );
            return Poll::Pending;
        }
        self.got.borrow_mut().take().map_or(Poll::Pending, Poll::Ready)
    }
}

type Task = Pin<Box<dyn Future<Output = ()>>>;
thread_local! {
    static TASKS: RefCell<HashMap<u64, Task>> = RefCell::new(HashMap::new());
    static NEXT: Cell<u64> = const { Cell::new(1) };
    static NOW: RefCell<Option<Vec<u64>>> = const { RefCell::new(None) };
}
struct Id(u64, std::thread::ThreadId);
impl Wake for Id {
    fn wake(self: Arc<Self>) {
        if std::thread::current().id() != self.1 {
            panic!("a promise of the logic was woken by another thread: js::far brings work of other threads back");
        }
        let id = self.0;
        if NOW.with(|n| n.borrow_mut().as_mut().map(|v| v.push(id)).is_none()) {
            host().microtask(Box::new(move || run(id)));
        }
    }
}
/// Runs what this wakes at once, in the turn we are in
fn now(f: impl FnOnce()) {
    let before = NOW.with(|n| n.replace(Some(vec![])));
    f();
    for id in NOW.with(|n| n.replace(before)).unwrap_or_default() {
        run(id);
    }
}
pub fn run(id: u64) {
    let Some(mut t) = TASKS.with(|x| x.borrow_mut().remove(&id)) else { return };
    let waker = Waker::from(Arc::new(Id(id, std::thread::current().id())));
    let before = NOW.with(|n| n.replace(None)); // what is woken while it runs waits for its turn
    let r = t.as_mut().poll(&mut Context::from_waker(&waker));
    NOW.with(|n| n.replace(before));
    if r.is_pending() {
        TASKS.with(|x| x.borrow_mut().insert(id, t));
    }
}
/// Calls an async function: it runs at once up to its first `await`, and this is its promise
pub fn spawn(f: impl Future<Output = R> + 'static) -> Value {
    let p = Promise::new();
    let q = p.clone();
    let id = NEXT.with(|n| n.replace(n.get() + 1));
    TASKS.with(|x| {
        x.borrow_mut().insert(
            id,
            Box::pin(async move {
                match f.await {
                    Ok(v) => q.resolve(v),
                    Err(e) => q.reject(e),
                }
            }),
        )
    });
    run(id);
    Value::Promise(p)
}
/// `Promise.race([…])`
pub fn race(v: Vec<Value>) -> Value {
    let p = Promise::new();
    for x in v {
        let q = p.clone();
        spawn(async move {
            match aw(x).await {
                Ok(v) => q.resolve(v),
                Err(e) => q.reject(e),
            }
            Ok(Value::Undefined)
        });
    }
    p.into()
}
/// `Promise.all([…])`
pub fn all(v: Vec<Value>) -> Value {
    let p = Promise::new();
    let out = super::Arr::from_vec(vec![Value::Undefined; v.len()]);
    let left = Rc::new(Cell::new(v.len()));
    if v.is_empty() {
        p.resolve(out.clone());
    }
    for (i, x) in v.into_iter().enumerate() {
        let (q, out, left) = (p.clone(), out.clone(), left.clone());
        spawn(async move {
            match aw(x).await {
                Ok(v) => {
                    out.set(i, v);
                    left.set(left.get() - 1);
                    if left.get() == 0 {
                        q.resolve(out);
                    }
                }
                Err(e) => q.reject(e),
            }
            Ok(Value::Undefined)
        });
    }
    p.into()
}
/// `new Promise((r) => setTimeout(r, ms))`
pub fn sleep(ms: f64) -> Value {
    let p = Promise::new();
    let q = p.clone();
    host().timer(ms, false, Rc::new(move || q.resolve(Value::Undefined)));
    p.into()
}
