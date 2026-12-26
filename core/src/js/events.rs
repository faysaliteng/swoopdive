//! Node's EventEmitter, as far as this code uses it: `let e = Emitter::new(); e.give(&o);` gives an object `on`, `once`, `off` and the others.
use super::{Args, Func, Obj, R, Rc, RefCell, Value};

#[derive(Default)]
pub struct Emitter {
    all: RefCell<Vec<Listener>>,
    /// Called after a listener was added, with its event
    added: RefCell<Option<Rc<dyn Fn(&str)>>>,
}
#[derive(Clone)]
struct Listener {
    event: Rc<str>,
    f: Value,
    once: bool,
}
impl Emitter {
    pub fn new() -> Rc<Self> {
        Default::default()
    }
    pub fn on_added(&self, f: impl Fn(&str) + 'static) {
        *self.added.borrow_mut() = Some(Rc::new(f));
    }
    pub fn count(&self, event: &str) -> usize {
        self.all.borrow().iter().filter(|l| &*l.event == event).count()
    }
    pub fn on(&self, event: &str, f: Value, once: bool, first: bool) {
        let l = Listener { event: event.into(), f, once };
        let at = if first { 0 } else { self.all.borrow().len() };
        self.all.borrow_mut().insert(at, l);
        let added = self.added.borrow().clone();
        if let Some(added) = added {
            added(event);
        }
    }
    /// Takes away the one that was added last, as Node does
    pub fn off(&self, event: &str, f: &Value) {
        let i = self.all.borrow().iter().rposition(|l| &*l.event == event && l.f == *f);
        if let Some(i) = i {
            let l = self.all.borrow_mut().remove(i);
            drop(l);
        }
    }
    /// Calls those that listen now, in their order. Whether there were any; what one of them throws comes back at once, and so does an 'error' that nobody listens to.
    pub fn emit(&self, this: &Value, event: &str, args: &[Value]) -> R<bool> {
        let now: Vec<Listener> = self.all.borrow().iter().filter(|l| &*l.event == event).cloned().collect();
        if now.is_empty() && event == "error" {
            return Err(args.first().cloned().unwrap_or_default());
        }
        for l in &now {
            if l.once {
                self.off(event, &l.f);
            }
            l.f.apply(this.clone(), args)?;
        }
        Ok(!now.is_empty())
    }
    pub fn clear(&self) {
        let all = std::mem::take(&mut *self.all.borrow_mut());
        drop(all);
    }
    /// Puts the functions of an EventEmitter on an object
    pub fn give(self: &Rc<Self>, o: &Obj) {
        let add = |names: &[&str], once: bool, first: bool| {
            let me = self.clone();
            let f = Func::new(move |a: &Args| {
                if !a[1].is_func() {
                    let e = super::type_error(format!("The \"listener\" argument must be of type function. Received {}", a[1].string()));
                    e.set("code", "ERR_INVALID_ARG_TYPE");
                    return Err(e);
                }
                me.on(&a[0].string(), a[1].clone(), once, first);
                Ok(a.this.clone())
            });
            for n in names {
                o.set(n, f.clone());
            }
        };
        add(&["on", "addListener"], false, false);
        add(&["once"], true, false);
        add(&["prependListener"], false, true);
        add(&["prependOnceListener"], true, true);
        let me = self.clone();
        let off = Func::new(move |a: &Args| {
            me.off(&a[0].string(), &a[1]);
            Ok(a.this.clone())
        });
        o.set("off", off.clone());
        o.set("removeListener", off);
        let me = self.clone();
        o.set(
            "removeAllListeners",
            Func::new(move |a: &Args| {
                if a[0].is_undefined() {
                    me.clear();
                } else {
                    let event = a[0].string();
                    let (gone, kept) = std::mem::take(&mut *me.all.borrow_mut()).into_iter().partition::<Vec<_>, _>(|l| l.event == event);
                    *me.all.borrow_mut() = kept;
                    drop(gone);
                }
                Ok(a.this.clone())
            }),
        );
        let me = self.clone();
        o.set("emit", Func::new(move |a: &Args| me.emit(&a.this, &a[0].string(), &a.rest(1)).map(Value::Bool)));
        let me = self.clone();
        o.set("listenerCount", Func::new(move |a: &Args| Ok(me.count(&a[0].string()).into())));
        let me = self.clone();
        o.set("listeners", Func::new(move |a: &Args| Ok(me.all.borrow().iter().filter(|l| *l.event == *a[0].string()).map(|l| l.f.clone()).collect::<Vec<_>>().into())));
        o.set("setMaxListeners", Func::new(|a: &Args| Ok(a.this.clone())));
    }
}
