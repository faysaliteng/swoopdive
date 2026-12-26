//! Work of another thread. `Value` never leaves the thread of the logic; what a thread of its own has read or worked out comes back as plain Rust data, each piece in a turn of its own and in the order in which it was sent.
use super::{Promise, R, Value, host};
use std::any::Any;
use std::cell::{Cell, OnceCell, RefCell};
use std::collections::{HashMap, VecDeque};
use std::marker::PhantomData;
use std::rc::Rc;
use std::sync::{Arc, Mutex, atomic::AtomicU64, atomic::Ordering};

type Mail = Option<Box<dyn Any + Send>>;
struct Post {
    mail: Mutex<VecDeque<(u64, Mail)>>,
    wake: Arc<dyn Fn() + Send + Sync>,
}
impl Post {
    fn put(&self, id: u64, what: Mail) {
        self.mail.lock().unwrap_or_else(|e| e.into_inner()).push_back((id, what));
        (self.wake)();
    }
}
type Taker = Rc<dyn Fn(Box<dyn Any + Send>)>;
thread_local! {
    static HERE: OnceCell<Arc<Post>> = const { OnceCell::new() };
    static TAKERS: RefCell<HashMap<u64, (Taker, bool)>> = RefCell::new(HashMap::new());
}
struct End {
    id: u64,
    to: Arc<Post>,
}
/// So many more, or fewer, things for which the process does not end. A port counts by itself; one of `loose` does not, whoever has it says it here.
pub fn keep(more: i32) {
    thread_local! { static KEPT: Cell<i32> = const { Cell::new(0) }; }
    let (was, is) = KEPT.with(|k| (k.get(), k.replace(k.get() + more) + more));
    if (was > 0) != (is > 0) {
        host().hold(is > 0);
    }
}
impl Drop for End {
    fn drop(&mut self) {
        self.to.put(self.id, None);
    }
}
/// The end that goes to the thread. It may be cloned; when the last one is gone, nothing more comes and the process may end.
pub struct Port<T>(Arc<End>, PhantomData<fn(T)>);
impl<T> Clone for Port<T> {
    fn clone(&self) -> Self {
        Port(self.0.clone(), PhantomData)
    }
}
impl<T: Send + 'static> Port<T> {
    pub fn send(&self, t: T) {
        self.0.to.put(self.0.id, Some(Box::new(t)));
    }
}
/// `let port = far::port(move |line: String| { … });`, then `std::thread::spawn(move || port.send(line))`: the function runs here, on the thread of the logic
pub fn port<T: Send + 'static>(f: impl Fn(T) + 'static) -> Port<T> {
    keep(1);
    open(f, true)
}
/// The same, but the process may end while it is there: for what can be let go with `unref`, as the pipes of a program
pub fn loose<T: Send + 'static>(f: impl Fn(T) + 'static) -> Port<T> {
    open(f, false)
}
fn open<T: Send + 'static>(f: impl Fn(T) + 'static, keeps: bool) -> Port<T> {
    static NEXT: AtomicU64 = AtomicU64::new(1);
    let id = NEXT.fetch_add(1, Ordering::Relaxed);
    let to = HERE.with(|h| h.get_or_init(|| Arc::new(Post { mail: Mutex::default(), wake: host().waker() })).clone());
    let take: Taker = Rc::new(move |x| {
        if let Ok(x) = x.downcast::<T>() {
            f(*x)
        }
    });
    TAKERS.with(|t| t.borrow_mut().insert(id, (take, keeps)));
    Port(Arc::new(End { id, to }), PhantomData)
}
/// `far::work(move || slow(&path), |bytes| Ok(bytes.into()))`: the first runs on a thread of its own, the second here with what it gave; what comes back is a promise
pub fn work<T: Send + 'static>(f: impl FnOnce() -> T + Send + 'static, then: impl FnOnce(T) -> R + 'static) -> Value {
    let (p, then) = (Promise::new(), RefCell::new(Some(then)));
    let q = p.clone();
    let port = port(move |x: Result<T, String>| {
        if let Some(then) = then.borrow_mut().take() {
            match x.map_err(|m| Value::error("Error", m)).and_then(then) {
                Ok(v) => q.resolve(v),
                Err(e) => q.reject(e),
            }
        }
    });
    let made = std::thread::Builder::new().name("swoopdive-work".into()).spawn({
        let port = port.clone();
        move || port.send(std::panic::catch_unwind(std::panic::AssertUnwindSafe(f)).map_err(|_| "a thread of the core stumbled".to_string()))
    });
    if let Err(e) = made {
        port.send(Err(e.to_string()));
    }
    p.into()
}
/// For the host: takes one piece. False when there is none.
pub fn take() -> bool {
    let Some((id, what)) = HERE.with(|h| h.get().and_then(|p| p.mail.lock().unwrap_or_else(|e| e.into_inner()).pop_front())) else { return false };
    match what {
        Some(x) => {
            if let Some((f, _)) = TAKERS.with(|t| t.borrow().get(&id).cloned()) {
                f(x)
            }
        }
        None => {
            let gone = TAKERS.with(|t| t.borrow_mut().remove(&id));
            if gone.is_some_and(|g| g.1) {
                keep(-1);
            }
        }
    }
    true
}
