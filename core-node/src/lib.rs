//! swoopdive-core for Node. Nothing here knows a module: what `core` exports is turned into what JavaScript expects, by one set of rules.
//!   plain data           copied; an object or array that Rust keeps on holding moves to JavaScript, and Rust points to it from then on, so both see the same
//!   objects from outside stay where they are: Rust reads and calls them in place (`HostObj`)
//!   functions, promises  both ways; errors keep their name, their words and their `code`
use napi_sys as n;
use std::any::Any;
use std::cell::{Cell, OnceCell, RefCell};
use std::ffi::c_void;
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::ptr::{null, null_mut};
use std::rc::Rc;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use swoopdive_core::js::{Args, Arr, Func, Host, HostKind, HostObj, Obj, Promise, R, Value, far, set_host};
use swoopdive_core::wire;

type V = n::napi_value;
thread_local! {
    static ENV: Cell<n::napi_env> = const { Cell::new(null_mut()) };
    static HELP: OnceCell<Rc<Held>> = const { OnceCell::new() };
}
fn env() -> n::napi_env {
    ENV.with(Cell::get)
}

/// A value of JavaScript that Rust holds on to
struct Held {
    r: n::napi_ref,
    kind: OnceCell<HostKind>,
}
impl Drop for Held {
    fn drop(&mut self) {
        // after the end of the environment there is nothing left to let go of
        if let Ok(e) = ENV.try_with(Cell::get)
            && !e.is_null()
        {
            unsafe { n::napi_delete_reference(e, self.r) };
        }
    }
}
impl Held {
    fn new(v: V, strong: bool) -> Held {
        let mut r = null_mut();
        unsafe { n::napi_create_reference(env(), v, u32::from(strong), &mut r) };
        Held { r, kind: OnceCell::new() }
    }
    fn v(&self) -> V {
        let mut v = null_mut();
        unsafe { n::napi_get_reference_value(env(), self.r, &mut v) };
        v
    }
}

/// What was thrown, when something was
fn thrown() -> Value {
    let (mut is, mut v) = (false, null_mut());
    unsafe {
        n::napi_is_exception_pending(env(), &mut is);
        if !is {
            return Value::error("Error", "a call into Node failed");
        }
        n::napi_get_and_clear_last_exception(env(), &mut v);
    }
    from_js(v)
}
fn ok(s: n::napi_status) -> R<()> {
    if s == n::Status::napi_ok { Ok(()) } else { Err(thrown()) }
}
fn text(t: &str) -> V {
    let mut v = null_mut();
    unsafe { n::napi_create_string_utf8(env(), t.as_ptr().cast(), t.len() as isize, &mut v) };
    v
}
fn get(o: V, k: &str) -> R<V> {
    let mut v = null_mut();
    ok(unsafe { n::napi_get_property(env(), o, text(k), &mut v) })?;
    Ok(v)
}
fn put(o: V, k: &str, v: V) -> R<()> {
    ok(unsafe { n::napi_set_property(env(), o, text(k), v) })
}
fn call_js(f: V, this: V, args: &[V]) -> R<V> {
    let mut v = null_mut();
    ok(unsafe { n::napi_call_function(env(), this, f, args.len(), args.as_ptr(), &mut v) })?;
    Ok(v)
}
fn undefined() -> V {
    let mut v = null_mut();
    unsafe { n::napi_get_undefined(env(), &mut v) };
    v
}
/// One of the small functions of help.js
fn help(name: &str, args: &[V]) -> R<V> {
    let h = HELP.with(|h| h.get().cloned()).expect("not started");
    let h = h.v();
    call_js(get(h, name)?, h, args)
}
fn array_len(v: V) -> usize {
    let mut l = 0;
    unsafe { n::napi_get_array_length(env(), v, &mut l) };
    l as usize
}
fn array_at(v: V, i: usize) -> V {
    let mut x = null_mut();
    if unsafe { n::napi_get_element(env(), v, i as u32, &mut x) } != n::Status::napi_ok {
        thrown();
        return undefined();
    }
    x
}
fn string_of(v: V) -> Rc<str> {
    let mut small = [0u8; 256];
    let mut l = 0;
    unsafe { n::napi_get_value_string_utf8(env(), v, small.as_mut_ptr().cast(), small.len(), &mut l) };
    if l < small.len() - 4 {
        return String::from_utf8_lossy(&small[..l]).into();
    }
    unsafe { n::napi_get_value_string_utf8(env(), v, null_mut(), 0, &mut l) };
    let mut b = vec![0u8; l + 1];
    unsafe { n::napi_get_value_string_utf8(env(), v, b.as_mut_ptr().cast(), b.len(), &mut l) };
    b.truncate(l);
    match String::from_utf8(b) {
        Ok(t) => t.into(),
        Err(e) => String::from_utf8_lossy(e.as_bytes()).into(),
    }
}

fn from_js(v: V) -> Value {
    let mut t = 0;
    unsafe { n::napi_typeof(env(), v, &mut t) };
    match t {
        n::ValueType::napi_null => Value::Null,
        n::ValueType::napi_boolean => {
            let mut b = false;
            unsafe { n::napi_get_value_bool(env(), v, &mut b) };
            Value::Bool(b)
        }
        n::ValueType::napi_number => {
            let mut x = 0.0;
            unsafe { n::napi_get_value_double(env(), v, &mut x) };
            Value::Num(x)
        }
        n::ValueType::napi_string => Value::Str(string_of(v)),
        n::ValueType::napi_object => Value::Host(Rc::new(Held::new(v, true))),
        n::ValueType::napi_function => {
            let h = Held::new(v, true);
            let _ = h.kind.set(HostKind::Function);
            Value::Host(Rc::new(h))
        }
        n::ValueType::napi_bigint | n::ValueType::napi_symbol => help("string", &[v]).map_or(Value::Undefined, |s| Value::Str(string_of(s))),
        _ => Value::Undefined,
    }
}

fn to_js(v: &Value) -> V {
    let mut out = null_mut();
    unsafe {
        match v {
            Value::Undefined => return undefined(),
            Value::Null => n::napi_get_null(env(), &mut out),
            Value::Bool(b) => n::napi_get_boolean(env(), *b, &mut out),
            Value::Num(x) => n::napi_create_double(env(), *x, &mut out),
            Value::Str(t) => return text(t),
            Value::Bytes(b) => n::napi_create_buffer_copy(env(), b.len(), b.as_ptr().cast(), null_mut(), &mut out),
            Value::Regex(r) => return help("regex", &[text(&r.source), text(&r.flags)]).unwrap_or_else(|_| undefined()),
            Value::Host(h) => return h.any().downcast_ref::<Held>().map_or_else(undefined, Held::v),
            Value::Func(f) => return func(f),
            Value::Promise(p) => return promise(p),
            Value::Arr(a) => return array(a),
            Value::Obj(o) => return object(o),
        }
    };
    out
}
fn twin(t: Option<&Rc<dyn HostObj>>) -> Option<V> {
    t?.any().downcast_ref::<Held>().map(Held::v)
}
fn array(a: &Arr) -> V {
    let d = a.data();
    if let Some(v) = twin(d.twin.get()) {
        return v;
    }
    let items = a.to_vec();
    let mut v = null_mut();
    unsafe { n::napi_create_array_with_length(env(), items.len(), &mut v) };
    if Rc::strong_count(d) > 1 {
        let h = Held::new(v, true);
        let _ = h.kind.set(HostKind::Array);
        let _ = d.twin.set(Rc::new(h));
        a.moved();
    }
    for (i, x) in items.iter().enumerate() {
        unsafe { n::napi_set_element(env(), v, i as u32, to_js(x)) };
    }
    v
}
fn object(o: &Obj) -> V {
    let d = o.data();
    if let Some(v) = twin(d.twin.get()) {
        return v;
    }
    use swoopdive_core::js::Prop;
    let class = o.class();
    let props = o.props();
    let frozen = o.is_frozen();
    let mut v = null_mut();
    if class.is_empty() {
        unsafe { n::napi_create_object(env(), &mut v) };
    } else {
        let m = o.get("message").un("").string();
        v = help("error", &[text(&class), text(&m)]).unwrap_or_else(|_| undefined());
    }
    if Rc::strong_count(d) > 1 {
        let _ = d.twin.set(Rc::new(Held::new(v, true)));
        o.moved();
    }
    for (k, p) in props {
        if !class.is_empty() && &*k == "message" {
            continue;
        }
        let _ = match p {
            Prop::Val(x) => put(v, &k, to_js(&x)),
            Prop::Get(f) => help("getter", &[v, text(&k), func(&f)]).map(|_| ()),
        };
    }
    if frozen {
        let _ = help("freeze", &[v]);
    }
    v
}
fn func(f: &Func) -> V {
    let twin = f.twin().borrow().clone();
    if let Some(v) = twin.and_then(|t| t.downcast::<Held>().ok()).map(|h| h.v()).filter(|v| !v.is_null()) {
        return v;
    }
    let data = Box::into_raw(Box::new(f.clone()));
    let mut v = null_mut();
    unsafe {
        n::napi_create_function(env(), null(), 0, Some(enter), data.cast(), &mut v);
        n::napi_add_finalizer(env(), v, data.cast(), Some(let_go), null_mut(), null_mut());
    }
    *f.twin().borrow_mut() = Some(Rc::new(Held::new(v, false)));
    v
}
unsafe extern "C" fn let_go(_: n::napi_env, data: *mut c_void, _: *mut c_void) {
    drop(unsafe { Box::from_raw(data.cast::<Func>()) });
}
/// JavaScript calls a function of Rust
unsafe extern "C" fn enter(e: n::napi_env, info: n::napi_callback_info) -> V {
    let mut args = [null_mut(); 12];
    let (mut l, mut this, mut data) = (args.len(), null_mut(), null_mut());
    let f = unsafe {
        n::napi_get_cb_info(e, info, &mut l, args.as_mut_ptr(), &mut this, &mut data);
        (*data.cast::<Func>()).clone()
    };
    let given: Vec<Value> = args[..l.min(args.len())].iter().map(|v| from_js(*v)).collect();
    let a = Args::new(from_js(this), &given);
    give(|| f.call(&a))
}
fn give(f: impl FnOnce() -> R) -> V {
    let r = catch_unwind(AssertUnwindSafe(f)).unwrap_or_else(|p| {
        let m = p.downcast_ref::<String>().cloned().or_else(|| p.downcast_ref::<&str>().map(|s| s.to_string())).unwrap_or_default();
        Err(Value::error("Error", format!("the Rust core stumbled: {m}")))
    });
    match r {
        Ok(v) => to_js(&v),
        Err(e) => {
            let e = to_js(&e);
            unsafe { n::napi_throw(env(), e) };
            null_mut()
        }
    }
}
fn promise(p: &Promise) -> V {
    if let Some(h) = p.twin().get().and_then(|t| t.downcast_ref::<Held>()) {
        return h.v();
    }
    let (mut d, mut v) = (null_mut(), null_mut());
    unsafe { n::napi_create_promise(env(), &mut d, &mut v) };
    let held: Rc<dyn Any> = Rc::new(Held::new(v, true));
    let _ = p.twin().set(held);
    p.on_settled(Box::new(move |r| unsafe {
        match r {
            Ok(x) => n::napi_resolve_deferred(env(), d, to_js(x)),
            Err(e) => n::napi_reject_deferred(env(), d, to_js(e)),
        };
    }));
    v
}

impl HostObj for Held {
    fn kind(&self) -> HostKind {
        *self.kind.get_or_init(|| {
            let mut k = 0.0;
            if let Ok(v) = help("kind", &[self.v()]) {
                unsafe { n::napi_get_value_double(env(), v, &mut k) };
            }
            [HostKind::Object, HostKind::Array, HostKind::Function, HostKind::Promise, HostKind::Error, HostKind::Buffer, HostKind::Date, HostKind::Regex, HostKind::Other][k as usize]
        })
    }
    fn get(&self, k: &str) -> R {
        get(self.v(), k).map(from_js)
    }
    fn set(&self, k: &str, v: Value) -> R<()> {
        put(self.v(), k, to_js(&v))
    }
    fn has(&self, k: &str) -> bool {
        help("has", &[self.v(), text(k)]).map(from_js).is_ok_and(|v| v.truthy())
    }
    fn delete(&self, k: &str) {
        let _ = help("drop", &[self.v(), text(k)]);
    }
    fn keys(&self) -> Vec<Rc<str>> {
        let Ok(a) = help("keys", &[self.v()]) else { return vec![] };
        (0..array_len(a)).map(|i| string_of(array_at(a, i))).collect()
    }
    fn len(&self) -> usize {
        if self.kind() == HostKind::Array { array_len(self.v()) } else { self.get("length").map_or(0, |v| v.as_num().unwrap_or(0.0) as usize) }
    }
    fn at(&self, i: usize) -> Value {
        from_js(array_at(self.v(), i))
    }
    fn iter(&self) -> Vec<Value> {
        let a = if self.kind() == HostKind::Array { self.v() } else { help("iter", &[self.v()]).unwrap_or_else(|_| undefined()) };
        (0..array_len(a)).map(|i| from_js(array_at(a, i))).collect()
    }
    fn call(&self, this: Value, args: &[Value]) -> R {
        let a: Vec<V> = args.iter().map(to_js).collect();
        call_js(self.v(), to_js(&this), &a).map(from_js)
    }
    fn construct(&self, args: &[Value]) -> R {
        help("make", &[self.v(), to_js(&args.to_vec().into())]).map(from_js)
    }
    fn string(&self) -> Rc<str> {
        help("string", &[self.v()]).map_or_else(|_| "".into(), string_of)
    }
    fn num(&self) -> f64 {
        help("num", &[self.v()]).map(from_js).map_or(f64::NAN, |v| v.as_num().unwrap_or(f64::NAN))
    }
    fn bytes(&self) -> Option<Rc<[u8]>> {
        let mut is = false;
        unsafe { n::napi_is_buffer(env(), self.v(), &mut is) };
        let (mut p, mut l) = (null_mut(), 0);
        if !is || unsafe { n::napi_get_buffer_info(env(), self.v(), &mut p, &mut l) } != n::Status::napi_ok {
            return None;
        }
        Some(if l == 0 { [].into() } else { unsafe { std::slice::from_raw_parts(p.cast::<u8>(), l) }.into() })
    }
    fn same(&self, o: &dyn HostObj) -> bool {
        let mut is = false;
        if let Some(o) = o.any().downcast_ref::<Held>() {
            unsafe { n::napi_strict_equals(env(), self.v(), o.v(), &mut is) };
        }
        is
    }
    fn any(&self) -> &dyn Any {
        self
    }
}

struct Node;
impl Node {
    fn ask(&self, name: &str, args: &[V]) -> Value {
        help(name, args).map_or(Value::Undefined, from_js)
    }
}
/// How another thread wakes Node's loop. The address is only used through N-API, which allows it from every thread.
struct Bell(n::napi_threadsafe_function);
unsafe impl Send for Bell {}
unsafe impl Sync for Bell {}
impl Bell {
    fn ring(&self) {
        if !CLOSED.load(Ordering::Acquire) {
            unsafe { n::napi_call_threadsafe_function(self.0, null_mut(), n::ThreadsafeFunctionCallMode::nonblocking) };
        }
    }
}
static CLOSED: AtomicBool = AtomicBool::new(false);
thread_local! { static BELL: Cell<n::napi_threadsafe_function> = const { Cell::new(null_mut()) }; }
unsafe extern "C" fn rung(e: n::napi_env, _: V, _: *mut c_void, _: *mut c_void) {
    if !e.is_null() {
        give(|| {
            far::take();
            Ok(Value::Undefined)
        });
    }
}
impl Host for Node {
    fn waker(&self) -> Arc<dyn Fn() + Send + Sync> {
        let mut f = null_mut();
        let made = unsafe { n::napi_create_threadsafe_function(env(), null_mut(), null_mut(), text("swoopdive-core"), 0, 1, null_mut(), None, null_mut(), Some(rung), &mut f) };
        if ok(made).is_err() {
            return Arc::new(|| {});
        }
        BELL.with(|b| b.set(f));
        self.hold(false);
        let bell = Bell(f);
        Arc::new(move || bell.ring())
    }
    fn hold(&self, on: bool) {
        let f = BELL.with(|b| b.get());
        if !f.is_null() {
            unsafe { if on { n::napi_ref_threadsafe_function(env(), f) } else { n::napi_unref_threadsafe_function(env(), f) } };
        }
    }
    /// As when a listener throws in Node: 'uncaughtException'
    fn uncaught(&self, e: Value) {
        unsafe { n::napi_fatal_exception(env(), to_js(&e)) };
    }
    fn now(&self) -> f64 {
        self.ask("now", &[]).num()
    }
    fn random(&self) -> f64 {
        self.ask("random", &[]).num()
    }
    fn microtask(&self, f: Box<dyn FnOnce()>) {
        let f = RefCell::new(Some(f));
        self.ask(
            "micro",
            &[func(&Func::new(move |_| {
                if let Some(f) = f.borrow_mut().take() {
                    f()
                }
                Ok(Value::Undefined)
            }))],
        );
    }
    fn timer(&self, ms: f64, repeat: bool, f: Rc<dyn Fn()>) -> Value {
        let g = func(&Func::new(move |_| {
            f();
            Ok(Value::Undefined)
        }));
        self.ask("timer", &[g, to_js(&ms.into()), to_js(&repeat.into())])
    }
    fn clear(&self, t: &Value) {
        self.ask("clear", &[to_js(t)]);
    }
    fn offset(&self, utc: f64) -> f64 {
        self.ask("offset", &[to_js(&utc.into())]).num()
    }
    fn global(&self, name: &str) -> Value {
        self.ask("global", &[text(name)])
    }
    fn builtin(&self, name: &str) -> Value {
        self.ask("builtin", &[text(name)])
    }
    fn module(&self, name: &str) -> Option<Value> {
        match help("module", &[text(name)]) {
            Ok(v) => Some(from_js(v)),
            Err(e) => panic!("{}", e.get("message").string()),
        }
    }
}

unsafe extern "C" fn ended(_: *mut c_void) {
    CLOSED.store(true, Ordering::Release);
    ENV.with(|e| e.set(null_mut()));
}
#[unsafe(no_mangle)]
pub unsafe extern "C" fn napi_register_module_v1(e: n::napi_env, exports: V) -> V {
    static LIB: std::sync::Once = std::sync::Once::new();
    LIB.call_once(|| std::mem::forget(unsafe { n::setup() }));
    ENV.with(|x| x.set(e));
    unsafe { n::napi_add_env_cleanup_hook(e, Some(ended), null_mut()) };
    let mut h = null_mut();
    if ok(unsafe { n::napi_run_script(e, text(include_str!("help.js")), &mut h) }).is_err() {
        return exports;
    }
    HELP.with(|x| {
        let _ = x.set(Rc::new(Held::new(h, true)));
    });
    set_host(Rc::new(Node));
    let add = |k: &str, f: Func| {
        let _ = put(exports, k, func(&f));
    };
    // start(require, module): how Node's own modules and the JavaScript ones of SwoopDive are reached
    add("start", Func::new(|a| help("start", &[to_js(&a[0]), to_js(&a[1])]).map(from_js)));
    add("load", Func::new(|a| Ok(swoopdive_core::load(&a[0].string()).into())));
    // the Rust `child_process`, for whoever wants it in the place of Node's (test/helpers/rust-core.js)
    add("programs", Func::new(|_| Ok(swoopdive_core::js::programs::all())));
    add("ported", Func::new(|_| Ok(swoopdive_core::PORTED.to_vec().into())));
    // call(op, json, body) -> [json, body]: the way of the app
    add(
        "call",
        Func::new(|a| {
            let args: serde_json::Value = serde_json::from_str(&a[1].string()).map_err(|e| Value::error("SyntaxError", e.to_string()))?;
            match wire::call(&a[0].string(), &args, &a[2].bytes().unwrap_or_default()) {
                Ok((v, b)) => Ok(vec![Value::from(v.to_string()), Value::Bytes(b.into())].into()),
                Err(f) => {
                    let e = Value::error("Error", f.message);
                    e.set("code", f.code);
                    Err(e)
                }
            }
        }),
    );
    exports
}
