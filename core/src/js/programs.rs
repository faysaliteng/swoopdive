//! `require('child_process')` without Node: `spawn`, `execFile`, `spawnSync`, `execFileSync`, with the events, streams and errors that Node has for them. `builtin("child_process")` is this in an app
//! of its own, and under Node with SWOOPDIVE_PROCESSES=rust (`node core/processes.js`, `node core/test.js <module> --processes`), so that both can be held side by side.
//! The programs themselves are in `crate::proc`. What is not here, because nobody uses it: `pipe`, `read()`, `for await` of a stream, other encodings than UTF-8, `signal`, `uid`, more than three pipes, `fork`, `exec`.
use super::{Cell, Emitter, Obj, R, Rc, RefCell, Value, clear, far, fs, host, num, set_timeout};
use crate::proc::{self, How, Kid, Order, Said};
use std::collections::VecDeque;
use std::time::Duration;

/// Something that keeps the loop of Node going: while it is alive and nobody said `unref`
#[derive(Default)]
struct Keeps {
    alive: Cell<bool>,
    loose: Cell<bool>,
}
impl Keeps {
    fn set(&self, on: &Cell<bool>, to: bool) {
        let was = self.alive.get() && !self.loose.get();
        on.set(to);
        let is = self.alive.get() && !self.loose.get();
        if was != is {
            far::keep(if is { 1 } else { -1 });
        }
    }
    fn alive(&self, to: bool) {
        self.set(&self.alive, to);
    }
}
fn give_ref(k: &Rc<dyn Fn(bool)>, o: &Obj) {
    let (a, b) = (k.clone(), k.clone());
    o.set(
        "ref",
        func!(|x| {
            a(false);
            Ok(x.this.clone())
        }),
    );
    o.set(
        "unref",
        func!(|x| {
            b(true);
            Ok(x.this.clone())
        }),
    );
}
/// Later in this turn, as `process.nextTick`
fn soon(f: impl FnOnce() + 'static) {
    host().microtask(Box::new(f));
}
fn coded(kind: &str, code: &str, message: impl AsRef<str>) -> Value {
    let e = Value::error(kind, message);
    e.set("code", code);
    e
}
/// `new ErrnoException(…)`: "spawn nothing ENOENT"
fn failed(e: &std::io::Error, call: &str) -> Value {
    let code = fs::code_of(e);
    let v = Value::error("Error", format!("{call} {code}"));
    v.set("errno", e.raw_os_error().map_or(-1, |n| -n));
    v.set("code", code);
    v.set("syscall", call);
    v
}

/// What both kinds of streams have
#[derive(Default)]
struct Stream {
    events: Rc<Emitter>,
    /// The object itself, as long as something can still happen to it
    me: RefCell<Option<Obj>>,
    keeps: Rc<Keeps>,
    destroyed: Cell<bool>,
    closed: RefCell<Option<Box<dyn FnOnce()>>>,
}
impl Stream {
    fn say(&self, event: &str, args: &[Value]) {
        let me = self.me.borrow().clone();
        if let Some(me) = me
            && let Err(e) = self.events.emit(&me.into(), event, args)
        {
            host().uncaught(e);
        }
    }
    fn mark(&self, k: &str, v: impl Into<Value>) {
        let me = self.me.borrow().clone();
        if let Some(me) = me {
            me.set(k, v);
        }
    }
    fn born(&self, o: &Obj) {
        self.events.give(o);
        let k = self.keeps.clone();
        give_ref(&(Rc::new(move |to| k.set(&k.loose, to)) as _), o);
        o.set("destroyed", false);
        *self.me.borrow_mut() = Some(o.clone());
    }
    /// Shut for good: 'error' when there is one, then 'close', each in a moment
    fn destroy(self: &Rc<Self>, error: Option<Value>) {
        if self.destroyed.replace(true) {
            return;
        }
        self.mark("destroyed", true);
        self.keeps.alive(false);
        let s = self.clone();
        soon(move || {
            if let Some(e) = error {
                s.say("error", &[e]);
            }
            let closed = s.closed.borrow_mut().take();
            if let Some(f) = closed {
                f(); // the program hears of it first, and may say its own 'close' before this one: so it is in Node
            }
            s.say("close", &[Value::Bool(false)]);
            *s.me.borrow_mut() = None;
        });
    }
}

/// stdout and stderr of a program
#[derive(Default)]
struct Readable {
    s: Rc<Stream>,
    text: Cell<bool>,
    /// Bytes of a letter that is not complete yet
    half: RefCell<Vec<u8>>,
    waits: RefCell<VecDeque<Vec<u8>>>,
    /// None until somebody listens or says `resume` or `pause`
    flows: Cell<Option<bool>>,
    over: Cell<bool>,
    ended: Cell<bool>,
    /// The program, and which of its pipes this is
    from: Option<(Kid, u8)>,
}
impl Readable {
    fn new(from: Option<(Kid, u8)>) -> Rc<Self> {
        let r = Rc::new(Self { from, ..Default::default() });
        let o = Obj::new();
        r.s.born(&o);
        r.s.keeps.alive(true);
        o.set("readable", true);
        o.set("readableEncoding", Value::Null);
        let me = Rc::downgrade(&r);
        r.s.events.on_added(move |event| {
            if event == "data"
                && let Some(me) = me.upgrade()
                && me.flows.get().is_none()
            {
                me.resume();
            }
        });
        let me = r.clone();
        o.set(
            "setEncoding",
            func!(|a| {
                me.text.set(true);
                a.this.set("readableEncoding", "utf8");
                Ok(a.this.clone())
            }),
        );
        let me = r.clone();
        o.set(
            "resume",
            func!(|a| {
                me.resume();
                Ok(a.this.clone())
            }),
        );
        let me = r.clone();
        o.set(
            "pause",
            func!(|a| {
                me.flows.set(Some(false));
                Ok(a.this.clone())
            }),
        );
        let me = r.clone();
        o.set(
            "destroy",
            func!(|a| {
                me.destroy(a[0].truthy().then(|| a[0].clone()));
                Ok(a.this.clone())
            }),
        );
        r
    }
    fn object(&self) -> Value {
        self.s.me.borrow().clone().into()
    }
    fn destroy(&self, e: Option<Value>) {
        self.waits.borrow_mut().clear();
        if let Some((kid, which)) = &self.from {
            kid.hush(*which);
        }
        self.s.mark("readable", false);
        self.s.destroy(e);
    }
    fn resume(self: &Rc<Self>) {
        self.flows.set(Some(true));
        let me = self.clone();
        soon(move || me.flow());
    }
    fn came(self: &Rc<Self>, b: Vec<u8>) {
        if !self.s.destroyed.get() {
            self.waits.borrow_mut().push_back(b);
            self.flow();
        }
    }
    fn is_over(self: &Rc<Self>) {
        self.over.set(true);
        self.flow();
    }
    fn flow(self: &Rc<Self>) {
        while self.flows.get() == Some(true) && !self.s.destroyed.get() {
            let next = self.waits.borrow_mut().pop_front();
            let Some(b) = next else { break };
            let v = if self.text.get() { self.letters(b).into() } else { Value::Bytes(b.into()) };
            if !v.is_empty() {
                self.s.say("data", &[v]);
            }
        }
        if self.over.get() && self.waits.borrow().is_empty() && self.flows.get() == Some(true) && !self.s.destroyed.get() && !self.ended.replace(true) {
            let rest = std::mem::take(&mut *self.half.borrow_mut());
            if !rest.is_empty() {
                self.s.say("data", &["\u{fffd}".into()]);
            }
            let me = self.clone();
            soon(move || {
                if !me.s.destroyed.get() {
                    me.s.mark("readable", false);
                    me.s.say("end", &[]);
                    me.s.destroy(None);
                }
            });
        }
    }
    /// The whole letters so far; a half one waits for its rest
    fn letters(&self, b: Vec<u8>) -> String {
        let mut half = self.half.borrow_mut();
        half.extend_from_slice(&b);
        let mut from = 0;
        let cut = loop {
            match std::str::from_utf8(&half[from..]) {
                Ok(_) => break half.len(),
                Err(e) => match e.error_len() {
                    Some(n) => from += e.valid_up_to() + n,
                    None => break from + e.valid_up_to(),
                },
            }
        };
        let rest = half.split_off(cut);
        let whole = std::mem::replace(&mut *half, rest);
        String::from_utf8(whole).unwrap_or_else(|e| String::from_utf8_lossy(e.as_bytes()).into_owned())
    }
}

/// stdin of a program
#[derive(Default)]
struct Writable {
    s: Rc<Stream>,
    kid: RefCell<Option<Kid>>,
    waits: Cell<usize>,
    /// What is called when a text is through, in the order of the texts
    then: RefCell<VecDeque<Value>>,
    thirsty: Cell<bool>,
    ended: Cell<bool>,
}
const HIGH_WATER: usize = 65536;
impl Writable {
    fn new(kid: Option<Kid>) -> Rc<Self> {
        let w = Rc::new(Self { kid: RefCell::new(kid), ..Default::default() });
        let o = Obj::new();
        w.s.born(&o);
        o.set("writable", true);
        o.set("writableEnded", false);
        let me = w.clone();
        o.set(
            "write",
            func!(|a| {
                let then = if a[1].is_func() { &a[1] } else { &a[2] };
                me.write(&a[0], then)
            }),
        );
        let me = w.clone();
        o.set(
            "end",
            func!(|a| {
                let then = (0..3).map(|i| &a[i]).find(|x| x.is_func()).cloned().unwrap_or_default();
                if !a[0].is_nullish() && !a[0].is_func() {
                    me.write(&a[0], &Value::Undefined)?;
                }
                me.end(then);
                Ok(a.this.clone())
            }),
        );
        let me = w.clone();
        o.set(
            "destroy",
            func!(|a| {
                me.destroy(a[0].truthy().then(|| a[0].clone()));
                Ok(a.this.clone())
            }),
        );
        w
    }
    fn object(&self) -> Value {
        self.s.me.borrow().clone().into()
    }
    fn destroy(&self, e: Option<Value>) {
        if let Some(k) = self.kid.borrow_mut().take() {
            k.end();
        }
        self.s.mark("writable", false);
        self.s.destroy(e);
    }
    fn write(self: &Rc<Self>, data: &Value, then: &Value) -> R {
        let b = match data {
            Value::Str(t) => t.as_bytes().to_vec(),
            v => match v.bytes() {
                Some(b) => b.to_vec(),
                None if v.is_null() => return Err(coded("TypeError", "ERR_STREAM_NULL_VALUES", "May not write null values to stream")),
                None => return Err(coded("TypeError", "ERR_INVALID_ARG_TYPE", format!("The \"chunk\" argument must be of type string or an instance of Buffer, TypedArray, or DataView. Received {}", received(v)))),
            },
        };
        let bad = if self.ended.get() {
            Some(coded("Error", "ERR_STREAM_WRITE_AFTER_END", "write after end"))
        } else if self.s.destroyed.get() {
            Some(coded("Error", "ERR_STREAM_DESTROYED", "Cannot call write after a stream was destroyed"))
        } else {
            None
        };
        if let Some(e) = bad {
            let then = then.clone();
            let x = e.clone();
            soon(move || told(&then, &[x]));
            self.destroy(Some(e)); // does nothing when it is destroyed already
            return Ok(false.into());
        }
        if b.is_empty() {
            let then = then.clone();
            soon(move || told(&then, &[Value::Null]));
            return Ok(true.into());
        }
        let n = b.len();
        self.waits.set(self.waits.get() + n);
        self.s.keeps.alive(true);
        self.then.borrow_mut().push_back(then.clone());
        match &*self.kid.borrow() {
            Some(k) => drop(k.write(b)),
            None => {
                let me = self.clone();
                soon(move || me.wrote(n, Err(std::io::ErrorKind::BrokenPipe.into())));
            }
        }
        let room = self.waits.get() < HIGH_WATER && self.kid.borrow().is_some();
        self.thirsty.set(self.thirsty.get() || !room);
        Ok(room.into())
    }
    fn end(self: &Rc<Self>, then: Value) {
        if self.ended.replace(true) || self.s.destroyed.get() {
            return;
        }
        self.s.mark("writable", false);
        self.s.mark("writableEnded", true);
        if then.is_func() {
            self.s.events.on("finish", then, true, false);
        }
        if let Some(k) = &*self.kid.borrow() {
            k.end();
        }
        if self.waits.get() == 0 {
            self.finish();
        }
    }
    fn finish(self: &Rc<Self>) {
        let me = self.clone();
        soon(move || {
            if !me.s.destroyed.get() {
                me.s.say("finish", &[]);
            }
        });
    }
    fn wrote(self: &Rc<Self>, n: usize, r: std::io::Result<()>) {
        let then = self.then.borrow_mut().pop_front().unwrap_or_default();
        self.waits.set(self.waits.get().saturating_sub(n));
        match r {
            Ok(()) => {
                told(&then, &[Value::Null]);
                if self.waits.get() == 0 && !self.s.destroyed.get() {
                    self.s.keeps.alive(false);
                    if self.thirsty.replace(false) && !self.ended.get() {
                        self.s.say("drain", &[]);
                    }
                    if self.ended.get() {
                        self.finish();
                    }
                }
            }
            Err(e) => {
                let e = failed(&e, "write");
                told(&then, std::slice::from_ref(&e));
                self.destroy(Some(e));
            }
        }
    }
}
fn told(f: &Value, args: &[Value]) {
    if f.is_func()
        && let Err(e) = f.invoke(args)
    {
        host().uncaught(e);
    }
}

struct Program {
    events: Rc<Emitter>,
    me: RefCell<Option<Obj>>,
    keeps: Rc<Keeps>,
    kid: RefCell<Option<Kid>>,
    file: String,
    args: Value,
    stdin: Option<Rc<Writable>>,
    out: [Option<Rc<Readable>>; 2],
    /// 'close' comes when all of them are shut and it has ended
    open: Cell<usize>,
}
impl Program {
    fn say(&self, event: &str, args: &[Value]) {
        let me = self.me.borrow().clone();
        if let Some(me) = me
            && let Err(e) = self.events.emit(&me.into(), event, args)
        {
            host().uncaught(e);
        }
    }
    fn get(&self, k: &str) -> Value {
        self.me.borrow().as_ref().map_or(Value::Undefined, |o| o.get(k))
    }
    fn set(&self, k: &str, v: Value) {
        let me = self.me.borrow().clone();
        if let Some(me) = me {
            me.set(k, v);
        }
    }
    fn one_shut(&self) {
        self.open.set(self.open.get() - 1);
        if self.open.get() == 0 {
            self.say("close", &[self.get("exitCode"), self.get("signalCode")]);
            *self.me.borrow_mut() = None;
        }
    }
    /// `bad`: it could not even be started
    fn ended(self: &Rc<Self>, code: Value, signal: Value, bad: Option<Value>) {
        self.keeps.alive(false);
        if signal.is_null() {
            self.set("exitCode", code.clone())
        } else {
            self.set("signalCode", signal.clone())
        }
        if let Some(i) = &self.stdin {
            i.destroy(None);
        }
        match bad {
            Some(e) => self.say("error", &[e]),
            None => self.say("exit", &[self.get("exitCode"), self.get("signalCode")]),
        }
        // whoever has not listened to a pipe gets its end all the same
        let me = self.clone();
        soon(move || {
            for s in me.out.iter().flatten().filter(|s| !s.ended.get() && !s.s.destroyed.get()) {
                s.resume();
            }
        });
        self.one_shut();
    }
    fn heard(self: &Rc<Self>, s: Note) {
        match s {
            Note::Out(w, b) => self.out[w as usize - 1].iter().for_each(|s| s.came(b.clone())),
            Note::Over(w) => self.out[w as usize - 1].iter().for_each(|s| s.is_over()),
            Note::Wrote(n, r) => {
                if let Some(i) = &self.stdin {
                    i.wrote(n, r)
                }
            }
            Note::Exit(c, s) => {
                *self.kid.borrow_mut() = None;
                self.ended(c.map_or(Value::Null, Value::from), s.map_or(Value::Null, |s| proc::signal_name(s).map_or_else(|| Value::Null, Value::from)), None)
            }
        }
    }
}
/// What `Said` says, to go to the thread of the logic
enum Note {
    Out(u8, Vec<u8>),
    Over(u8),
    Wrote(usize, std::io::Result<()>),
    Exit(Option<i32>, Option<i32>),
}

/// How a value is named in the errors of Node, in the usual cases
fn received(v: &Value) -> String {
    match v {
        Value::Undefined | Value::Null => v.string().to_string(),
        Value::Func(_) => "function ".into(),
        Value::Str(_) => format!("type string ('{v}')"),
        Value::Num(_) | Value::Bool(_) => format!("type {} ({v})", v.type_of()),
        Value::Arr(_) => "an instance of Array".into(),
        _ => "an instance of Object".into(),
    }
}
fn no_zero(name: &str, t: &str) -> R<()> {
    if t.contains('\0') {
        return Err(coded("TypeError", "ERR_INVALID_ARG_VALUE", format!("The {} '{name}' must be a string without null bytes. Received '{}'", if name.contains('.') { "property" } else { "argument" }, t.replace('\0', "\\x00"))));
    }
    Ok(())
}
/// `(file, args?, options?)` as an order for `proc`
fn order(file: &Value, args: &Value, o: &Value) -> R<Order> {
    let Some(name) = file.as_str() else { return Err(coded("TypeError", "ERR_INVALID_ARG_TYPE", format!("The \"file\" argument must be of type string. Received {}", received(file)))) };
    no_zero("file", &name)?;
    if name.is_empty() {
        return Err(coded("TypeError", "ERR_INVALID_ARG_VALUE", "The argument 'file' cannot be empty. Received ''"));
    }
    let args: Vec<String> = args.iter().iter().map(|a| a.string().to_string()).collect();
    for (i, a) in args.iter().enumerate() {
        no_zero(&format!("args[{i}]"), a)?;
    }
    let mut env = None;
    if o.get("env").truthy() {
        let mut all: Vec<(String, String)> = o.get("env").entries().into_iter().filter(|x| !x.1.is_undefined()).map(|(k, v)| (k.to_string(), v.string().to_string())).collect();
        if cfg!(windows) {
            // the names are the same in capitals: the first one in their order counts
            all.sort_by(|a, b| super::s::cmp(&a.0, &b.0));
            let mut seen = std::collections::HashSet::new();
            all.retain(|x| seen.insert(x.0.to_uppercase()));
        }
        for (k, v) in &all {
            no_zero(&format!("options.env['{k}']"), &format!("{k}={v}"))?;
        }
        env = Some(all);
    }
    let cwd = o.get("cwd").text();
    no_zero("options.cwd", &cwd)?;
    let shell = o.get("shell");
    let io = o.get("stdio");
    let mut how = [How::Pipe; 3];
    for (i, h) in how.iter_mut().enumerate() {
        let x = if io.is_array() { io.at(i) } else { io.clone() };
        *h = match &*x.nn("pipe").string() {
            "pipe" | "overlapped" => How::Pipe,
            "ignore" => How::Ignore,
            "inherit" => How::Inherit,
            t if num::parse(t) == i as f64 => How::Inherit, // 1 for stdout is our own stdout
            _ => return Err(coded("TypeError", "ERR_INVALID_ARG_VALUE", format!("The argument 'stdio' is invalid. Received {}", x.as_str().map_or_else(|| format!("{x:?}"), |t| format!("'{t}'"))))),
        };
    }
    Ok(Order { file: name.to_string(), args, cwd: cwd.to_string(), env, shell: shell.truthy().then(|| if shell == true { String::new() } else { shell.string().to_string() }), how, detached: o.get("detached").truthy(), hide: o.get("windowsHide").truthy(), verbatim: o.get("windowsVerbatimArguments").truthy() })
}
/// The number of a signal; none for one that does not exist
fn signal_of(v: &Value) -> R<i32> {
    match v {
        Value::Undefined | Value::Null => Ok(15),
        Value::Num(n) if *n == 0.0 || proc::signal_name(*n as i32).is_some() => Ok(*n as i32),
        v => proc::signal_number(&v.string()).ok_or_else(|| coded("TypeError", "ERR_UNKNOWN_SIGNAL", format!("Unknown signal: {v}"))),
    }
}
/// `(file, args, options)` or `(file, options)`
fn list_first(a: &[Value]) -> (Value, Value) {
    let at = |i: usize| a.get(i).cloned().unwrap_or_default();
    if at(1).is_array() || at(1).is_nullish() { (at(1), at(2)) } else { (arr![], at(1)) }
}

pub fn spawn(file: &Value, args: &Value, o: &Value) -> R {
    let order = order(file, args, o)?;
    let limit = o.get("timeout");
    let kill_with = o.get("killSignal");
    signal_of(&kill_with)?;
    let (real, list, _) = order.line();
    // stays here until its last thread has gone
    let program: Rc<RefCell<Option<Rc<Program>>>> = Default::default();
    let back = far::loose({
        let program = program.clone();
        move |n: Note| {
            let p = program.borrow().clone();
            if let Some(p) = p {
                p.heard(n);
            }
        }
    });
    let started = proc::spawn(&order, move |s| {
        back.send(match s {
            Said::Out(w, b) => Note::Out(w, b.to_vec()),
            Said::Over(w) => Note::Over(w),
            Said::Wrote(n, r) => Note::Wrote(n, r),
            Said::Exit(c, s) => Note::Exit(c, s),
            Said::Closed => return,
        })
    });
    let (kid, bad) = match started {
        Ok(k) => (Some(k), None),
        Err(e) if matches!(fs::code_of(&e), "ENOENT" | "EACCES") || matches!(e.raw_os_error(), Some(23 | 24 | 35 | 11)) => (None, Some(e)),
        Err(e) => return Err(failed(&e, "spawn")),
    };
    let how = |i: usize| order.how[i] == How::Pipe;
    let out = |i: usize| how(i).then(|| Readable::new(kid.clone().map(|k| (k, i as u8))));
    let mut spawnargs = vec![Value::from(real.as_str())];
    spawnargs.extend(list.into_iter().map(Value::from));
    let p = Rc::new(Program { events: Emitter::new(), me: RefCell::new(None), keeps: Default::default(), kid: RefCell::new(kid.clone()), file: real.clone(), args: spawnargs[1..].to_vec().into(), stdin: how(0).then(|| Writable::new(kid.clone())), out: [out(1), out(2)], open: Cell::new(1) });
    let streams = [p.stdin.as_ref().map_or(Value::Null, |s| s.object()), p.out[0].as_ref().map_or(Value::Null, |s| s.object()), p.out[1].as_ref().map_or(Value::Null, |s| s.object())];
    let me = Obj::new();
    p.events.give(&me);
    me.set("pid", kid.as_ref().map(Kid::pid));
    me.set("exitCode", Value::Null);
    me.set("signalCode", Value::Null);
    me.set("killed", false);
    me.set("connected", false);
    me.set("spawnfile", real.as_str());
    me.set("spawnargs", spawnargs);
    for (k, s) in ["stdin", "stdout", "stderr"].into_iter().zip(&streams) {
        me.set(k, s.clone());
    }
    me.set("stdio", streams.to_vec());
    let k = p.keeps.clone();
    give_ref(&(Rc::new(move |to| k.set(&k.loose, to)) as _), &me);
    let q = p.clone();
    me.set("kill", func!(|a| kill(&q, &a.this, &a[0])));
    *p.me.borrow_mut() = Some(me.clone());
    p.open.set(1 + p.out.iter().flatten().count());
    for s in p.out.iter().flatten() {
        let q = Rc::downgrade(&p);
        *s.s.closed.borrow_mut() = Some(Box::new(move || {
            if let Some(q) = q.upgrade() {
                q.one_shut();
            }
        }));
    }
    if let Some(e) = bad {
        for s in p.out.iter().flatten() {
            s.is_over();
        }
        let q = p.clone();
        soon(move || {
            let e2 = failed(&e, &format!("spawn {}", q.file));
            e2.set("path", q.file.as_str());
            e2.set("spawnargs", q.args.clone());
            q.ended(Value::Num(e.raw_os_error().map_or(-1.0, |n| -n as f64)), Value::Null, Some(e2));
        });
        return Ok(me.into());
    }
    p.keeps.alive(true);
    *program.borrow_mut() = Some(p.clone());
    let q = p.clone();
    soon(move || q.say("spawn", &[]));
    if limit.num() > 0.0 {
        let me2: Value = me.clone().into();
        let t = set_timeout(limit.num(), move || {
            if let Err(e) = me2.call("kill", &[kill_with.clone()]) {
                me2.call("emit", &["error".into(), e]).err().into_iter().for_each(|e| host().uncaught(e));
            }
        });
        p.events.on(
            "exit",
            func!(
                [t] | _a | {
                    clear(&t);
                    Ok(Value::Undefined)
                }
            )
            .into(),
            true,
            false,
        );
    }
    Ok(me.into())
}
fn kill(p: &Program, this: &Value, signal: &Value) -> R {
    let n = signal_of(signal)?;
    let kid = p.kid.borrow().clone();
    let Some(k) = kid else { return Ok(false.into()) };
    match k.kill(n) {
        Ok(()) => {
            if n != 0 || cfg!(not(windows)) {
                this.set("killed", true);
            }
            Ok(true.into())
        }
        Err(e) if proc::is_gone(&e) => Ok(false.into()),
        Err(e) if e.kind() == std::io::ErrorKind::Unsupported => {
            let v = Value::error("Error", "kill ENOSYS");
            v.set("code", "ENOSYS");
            v.set("syscall", "kill");
            Err(v)
        }
        Err(e) => {
            this.call("emit", &["error".into(), failed(&e, "kill")])?;
            Ok(false.into())
        }
    }
}

/// `execFile(file, args?, options?, (e, stdout, stderr) => …)`
pub fn exec_file(a: &[Value]) -> R {
    let then = a.iter().skip(1).find(|x| x.is_func()).cloned().unwrap_or_default();
    let plain: Vec<Value> = a.iter().take_while(|x| !x.is_func()).cloned().collect();
    let (args, o) = list_first(&plain);
    let encoding = o.get("encoding");
    let text = encoding.is_undefined() || (encoding.truthy() && encoding != "buffer");
    let most = o.get("maxBuffer").un(1024.0 * 1024.0).num();
    let kill_with = o.get("killSignal");
    let given = obj! {};
    for k in ["cwd", "env", "shell", "windowsHide", "windowsVerbatimArguments"] {
        given.set(k, o.get(k));
    }
    let c = spawn(&a.first().cloned().unwrap_or_default(), &args, &given)?;
    struct Run {
        got: [RefCell<Vec<u8>>; 2],
        why: RefCell<Option<Value>>,
        killed: Cell<bool>,
        done: Cell<bool>,
        timer: RefCell<Value>,
    }
    let r = Rc::new(Run { got: Default::default(), why: Default::default(), killed: Default::default(), done: Default::default(), timer: Default::default() });
    let mut cmd = a[0].string().to_string();
    if !args.is_empty() {
        cmd = format!("{cmd} {}", args.iter().iter().map(|x| x.string().to_string()).collect::<Vec<_>>().join(" "));
    }
    let finish: Rc<dyn Fn(&Value, Value, Value) -> R<()>> = Rc::new({
        let r = r.clone();
        move |c, code, signal| {
            if r.done.replace(true) {
                return Ok(());
            }
            clear(&r.timer.replace(Value::Undefined));
            if !then.is_func() {
                return Ok(());
            }
            let [out, err] = [0, 1].map(|i| {
                let b = r.got[i].take();
                if text { Value::from(String::from_utf8(b).unwrap_or_else(|e| String::from_utf8_lossy(e.as_bytes()).into_owned())) } else { Value::Bytes(b.into()) }
            });
            let why = r.why.take();
            if why.is_none() && code == 0.0 && signal.is_nullish() {
                return then.invoke(&[Value::Null, out, err]).map(drop);
            }
            let e = why.unwrap_or_else(|| {
                let e = Value::error("Error", format!("Command failed: {cmd}\n{err}"));
                e.set("code", if code.num() < 0.0 { fs::code_of(&std::io::Error::from_raw_os_error(-code.num() as i32)).into() } else { code });
                e.set("killed", c.get("killed").truthy() || r.killed.get());
                e.set("signal", signal);
                e
            });
            e.set("cmd", cmd.as_str());
            then.invoke(&[e, out, err]).map(drop)
        }
    });
    let stop: Rc<dyn Fn(&Value) -> R<()>> = Rc::new({
        let (r, finish) = (r.clone(), finish.clone());
        move |c| {
            for k in ["stdout", "stderr"] {
                c.get(k).call_if("destroy", &[])?;
            }
            r.killed.set(true);
            if let Err(e) = c.call("kill", std::slice::from_ref(&kill_with))
                && r.why.borrow().is_none()
            {
                *r.why.borrow_mut() = Some(e);
                finish(c, Value::Undefined, Value::Undefined)?;
            }
            Ok(())
        }
    });
    if o.get("timeout").num() > 0.0 {
        let (c, stop) = (c.clone(), stop.clone());
        *r.timer.borrow_mut() = set_timeout(o.get("timeout").num(), move || {
            if let Err(e) = stop(&c) {
                host().uncaught(e);
            }
        });
    }
    for (i, k) in ["stdout", "stderr"].into_iter().enumerate() {
        let (r, stop, p) = (r.clone(), stop.clone(), c.clone());
        let s = c.get(k);
        s.call(
            "on",
            &[
                "data".into(),
                func!(|a| {
                    // the callers may have said setEncoding: then it is text that comes
                    let b = a[0].bytes().unwrap_or_else(|| a[0].string().as_bytes().into());
                    let have = r.got[i].borrow().len();
                    if (have + b.len()) as f64 > most && r.why.borrow().is_none() {
                        r.got[i].borrow_mut().extend_from_slice(&b[..(most as usize).saturating_sub(have)]);
                        *r.why.borrow_mut() = Some(coded("RangeError", "ERR_CHILD_PROCESS_STDIO_MAXBUFFER", format!("{k} maxBuffer length exceeded")));
                        stop(&p)?;
                    } else {
                        r.got[i].borrow_mut().extend_from_slice(&b);
                    }
                    Ok(Value::Undefined)
                })
                .into(),
            ],
        )?;
    }
    c.call(
        "on",
        &[
            "close".into(),
            func!(
                [finish] | a | {
                    finish(&a.this, a[0].clone(), a[1].clone())?;
                    Ok(Value::Undefined)
                }
            )
            .into(),
        ],
    )?;
    c.call(
        "on",
        &[
            "error".into(),
            func!(
                [r, finish] | a | {
                    *r.why.borrow_mut() = Some(a[0].clone());
                    for k in ["stdout", "stderr"] {
                        a.this.get(k).call_if("destroy", &[])?;
                    }
                    finish(&a.this, Value::Undefined, Value::Undefined)?;
                    Ok(Value::Undefined)
                }
            )
            .into(),
        ],
    )?;
    Ok(c)
}

/// `spawnSync(file, args?, options?)`: it blocks, as there
pub fn spawn_sync(a: &[Value]) -> R {
    let (args, o) = list_first(a);
    let file = a.first().cloned().unwrap_or_default();
    let order = order(&file, &args, &o)?;
    let (real, list, _) = order.line();
    let kill = signal_of(&o.get("killSignal"))?;
    let input = o.get("input");
    let input = input.bytes().map(|b| b.to_vec()).unwrap_or_else(|| input.text().as_bytes().to_vec());
    let time = o.get("timeout").num();
    let encoding = o.get("encoding");
    let text = encoding.truthy() && encoding != "buffer";
    let give = |b: Vec<u8>, i: usize| {
        if order.how[i] != How::Pipe {
            Value::Null
        } else if text {
            String::from_utf8_lossy(&b).into_owned().into()
        } else {
            Value::Bytes(b.into())
        }
    };
    let bad = |code: &str, errno: i32| {
        let e = Value::error("Error", format!("spawnSync {real} {code}"));
        e.set("errno", errno);
        e.set("code", code);
        e.set("syscall", format!("spawnSync {real}"));
        e.set("path", real.as_str());
        e.set("spawnargs", list.clone());
        e
    };
    match proc::run(&order, &input, (time > 0.0).then(|| Duration::from_secs_f64(time / 1000.0)), kill, o.get("maxBuffer").un(1024.0 * 1024.0).num().min(1e15) as usize) {
        Err(e) => Ok(obj! { "error" => bad(fs::code_of(&e), e.raw_os_error().map_or(-1, |n| -n)), "status" => Value::Null, "signal" => Value::Null, "output" => Value::Null, "pid" => 0, "stdout" => Value::Undefined, "stderr" => Value::Undefined }),
        Ok(d) => {
            let (out, err) = (give(d.out, 1), give(d.err, 2));
            let r = Obj::new();
            if d.late {
                r.set("error", bad("ETIMEDOUT", if cfg!(target_os = "linux") { -110 } else { -60 }));
            } else if d.full {
                r.set("error", bad("ENOBUFS", if cfg!(target_os = "linux") { -105 } else { -55 }));
            }
            r.set("status", d.code.map_or(Value::Null, Value::from));
            r.set("signal", d.signal.and_then(proc::signal_name).map_or(Value::Null, Value::from));
            r.set("output", arr![Value::Null, out.clone(), err.clone()]);
            r.set("pid", d.pid);
            r.set("stdout", out);
            r.set("stderr", err);
            Ok(r.into())
        }
    }
}
/// `execFileSync(file, args?, options?)`: what it printed, or an error with all that is known
pub fn exec_file_sync(a: &[Value]) -> R {
    let (args, o) = list_first(a);
    let r = spawn_sync(a)?;
    let err = r.get("stderr").bytes().map_or_else(|| r.get("stderr").text().to_string(), |b| String::from_utf8_lossy(&b).into_owned());
    if o.get("stdio").is_nullish() && !err.is_empty() {
        eprint!("{err}"); // without a word about stdio its complaints go on to ours
    }
    let e = r.get("error");
    let e = if e.truthy() {
        e
    } else if r.get("status") != 0.0 {
        let cmd = std::iter::once(a[0].clone()).chain(args.iter()).map(|x| x.string().to_string()).collect::<Vec<_>>().join(" ");
        Value::error("Error", format!("Command failed: {cmd}{}", if err.is_empty() { String::new() } else { format!("\n{err}") }))
    } else {
        return Ok(r.get("stdout"));
    };
    for (k, v) in r.entries() {
        e.set(&k, v);
    }
    Err(e)
}

/// `on('line')` of `readline`, for a stream of anybody: `f` gets each line without its end, the last one also when no end came. In text, whatever the stream gives.
pub fn lines(stream: &Value, f: impl Fn(&str) -> R<()> + 'static) -> R<()> {
    let f = Rc::new(f);
    let rest: Rc<RefCell<String>> = Default::default();
    stream.call_if("setEncoding", &["utf8".into()])?;
    let (g, r) = (f.clone(), rest.clone());
    let on = func!(|a| {
        let mut t = r.take();
        t.push_str(&a[0].string());
        let mut from = 0;
        while let Some(i) = t[from..].find('\n') {
            let line = &t[from..from + i];
            g(line.strip_suffix('\r').unwrap_or(line))?;
            from += i + 1;
        }
        r.borrow_mut().insert_str(0, &t[from..]);
        Ok(Value::Undefined)
    });
    stream.call("on", &["data".into(), on.into()])?;
    let end = func!(|_a| {
        let t = rest.take();
        if !t.is_empty() {
            f(t.strip_suffix('\r').unwrap_or(&t))?;
        }
        Ok(Value::Undefined)
    });
    stream.call("on", &["end".into(), end.into()])?;
    Ok(())
}

/// The module as JavaScript has it
pub fn all() -> Value {
    thread_local! { static ALL: Value = obj! {
        "spawn" => func!(|a| { let (args, o) = list_first(&a.args); spawn(&a[0], &args, &o) }),
        "execFile" => func!(|a| exec_file(&a.args)),
        "spawnSync" => func!(|a| spawn_sync(&a.args)),
        "execFileSync" => func!(|a| exec_file_sync(&a.args)),
    }; }
    ALL.with(Clone::clone)
}

/// Without Node, on the loop of our own; what Node says to the same is compared by core/processes.js
#[cfg(all(test, unix))]
mod tests {
    use crate::js::*;
    fn go(f: impl Future<Output = R> + 'static) -> Value {
        let alone = Rc::new(Alone::default());
        set_host(alone.clone());
        alone.run_until(&spawn(f)).unwrap()
    }
    fn closed(c: &Value) -> R {
        let p = Promise::new();
        let q = p.clone();
        c.call(
            "on",
            &[
                "close".into(),
                func!(|a| {
                    q.resolve(a.rest(0));
                    Ok(Undefined)
                })
                .into(),
            ],
        )?;
        Ok(p.into())
    }
    #[test]
    fn talks_in_lines() {
        let said = go(async {
            let c = builtin("child_process").call("spawn", &["sh".into(), arr!["-c", "while read l; do echo \"<$l>\"; done; printf end; exit 3"]])?;
            let said = arr![];
            let to = said.clone();
            let input = c.get("stdin");
            programs::lines(&c.get("stdout"), move |l| {
                to.push(l);
                if l == "<one>" { input.call("end", &["two ü\n".into()]).map(drop) } else { Ok(()) }
            })?;
            let over = closed(&c)?;
            c.get("stdin").call("write", &["one\n".into()])?;
            said.push(aw(over).await?);
            Ok(said)
        });
        assert_eq!(json::text(&said), r#"["<one>","<two ü>","end",[3,null]]"#);
    }
    #[test]
    fn asks_and_ends() {
        let r = go(async {
            let p = Promise::new();
            let q = p.clone();
            let then = func!(|a| {
                q.resolve(arr![a[0].get("killed"), a[0].get("signal"), a[1].clone()]);
                Ok(Undefined)
            });
            builtin("child_process").call("execFile", &["sh".into(), arr!["-c", "echo so far; sleep 9 & wait"], obj! { "timeout" => 300 }, then.into()])?;
            aw(p).await
        });
        assert_eq!(json::text(&r), r#"[true,"SIGTERM","so far\n"]"#);
        let r = go(async { builtin("child_process").call("execFileSync", &["cat".into(), arr![], obj! { "input" => "in", "encoding" => "utf8" }]) });
        assert_eq!(&*r.string(), "in");
    }
}
