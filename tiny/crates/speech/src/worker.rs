//! The process that hears (`voice`) or speaks (`talk`). It runs app/lib/voice-worker.js or app/lib/talk-worker.js as they are, in a small JavaScript engine (QuickJS),
//! so that when a sentence is over, what is a call and what is a stop word is decided by the same lines as ever; the speech library behind them is reached from Rust.
//! Two threads: this one hears and decides, the other writes down, so that sound is listened to while a sentence is written. It ends with the pipe, that is, with the app.
use crate::{c_api, engines::*, pipe, sounds::{tone_of, Spectrum}};
use rquickjs::{function::Opt, CatchResultExt, Context, Ctx, Exception, Function, Object, Result as Js, Runtime, TypedArray};
use serde_json::{json, Value};
use std::{cell::{Cell, OnceCell, RefCell}, collections::HashMap, io::Write, path::PathBuf, rc::Rc, sync::mpsc, thread};

/// The lines that are the same in Electron. The ones that depend on each other find each other by these names; tests/files.rs sees to it that none is missing when one of them asks for a new one.
pub const FILES: &[(&str, &str)] = &[
    ("/app/lib/voice-worker.js", include_str!("../../../../app/lib/voice-worker.js")), ("/app/lib/talk-worker.js", include_str!("../../../../app/lib/talk-worker.js")),
    ("/app/lib/ears.js", include_str!("../../../../app/lib/ears.js")), ("/app/lib/near.js", include_str!("../../../../app/lib/near.js")), ("/app/lib/own-voice.js", include_str!("../../../../app/lib/own-voice.js")), ("/app/lib/words.js", include_str!("../../../../app/lib/words.js")), ("/app/lib/letters.js", include_str!("../../../../app/lib/letters.js")),
    ("/app/lib/names.js", include_str!("../../../../app/lib/names.js")), ("/app/lib/quick.js", include_str!("../../../../app/lib/quick.js")), ("/app/lib/wording.js", include_str!("../../../../app/lib/wording.js")),
    ("/app/lib/hear.js", include_str!("../../../../app/lib/hear.js")), ("/app/lib/one-ear.js", include_str!("../../../../app/lib/one-ear.js")), ("/app/lib/sounds.js", include_str!("../../../../app/lib/sounds.js")),
    ("/app/lib/spotter.js", include_str!("../../../../app/lib/spotter.js")), ("/app/lib/one-script.js", include_str!("../../../../app/lib/one-script.js")), ("/app/lib/accent.js", include_str!("../../../../app/lib/accent.js")), ("/src/language.js", include_str!("../../../../src/language.js")),
];

/// What a file gets behind its last line: the arithmetic of sounds.js is Rust here (src/sounds.rs). A name that is gone there would be told at once, when the file is loaded.
const MORE: &[(&str, &str)] = &[("/app/lib/sounds.js", "createSpectrum = (n = SIZE) => require('rust').spectrum(n); toneOf = (x) => require('rust').toneOf(x) ?? null; Object.assign(module.exports, { createSpectrum, toneOf });")];

/// JavaScript that is run before everything else. Only examples/steady.rs has any; in the app it is empty.
pub static BEFORE: std::sync::OnceLock<&'static str> = std::sync::OnceLock::new();

enum Job { Recogniser(Value), Decode(Value, Vec<f32>), Tts(Value), Say(Value) }
/// What a job leaves: words, or sound and its rate.
#[derive(Default)]
struct Done { text: String, samples: Option<Vec<f32>>, rate: i32 }
enum News { In(String, Vec<u8>), Done(u32, Result<Done, String>) }

fn work(jobs: mpsc::Receiver<(u32, &'static c_api::Sherpa, Job)>, news: mpsc::Sender<News>) {
    let mut ears: Option<Recogniser> = None; let mut mouth: Option<Mouth> = None;
    for (id, s, job) in jobs {
        let r = match job {
            Job::Recogniser(v) => { ears = None; Recogniser::new(s, &v).map(|r| { ears = Some(r); Done::default() }) }
            Job::Decode(v, x) => ears.as_ref().ok_or_else(|| "The speech model is not there.".to_string()).and_then(|r| r.write(&v, &x)).map(|text| Done { text, ..Done::default() }),
            Job::Tts(v) => { mouth = None; Mouth::new(s, &v).map(|m| { mouth = Some(m); Done::default() }) }
            Job::Say(v) => mouth.as_ref().ok_or_else(|| "The natural voice is not there.".to_string()).and_then(|m| m.say(&v)).map(|(x, rate)| Done { samples: Some(x), rate, ..Done::default() }),
        };
        if news.send(News::Done(id, r)).is_err() { return; }
    }
}

fn fail<'js, T>(ctx: &Ctx<'js>, r: Result<T, String>) -> Js<T> { r.map_err(|e| Exception::throw_message(ctx, &e)) }
fn parse(s: &str) -> Value { serde_json::from_str(s).unwrap_or(Value::Null) }
/// The samples of an array of the script. Copied, so that nothing the script does can touch them.
fn samples(x: &TypedArray<'_, f32>) -> Vec<f32> { unsafe { x.as_bytes() }.map(|b| b.chunks_exact(4).map(|x| f32::from_ne_bytes([x[0], x[1], x[2], x[3]])).collect()).unwrap_or_default() }

#[derive(Default)]
struct Room { sherpa: OnceCell<&'static c_api::Sherpa>, vad: RefCell<Option<Vad>>, spotters: RefCell<HashMap<String, Spotter>>, voices: RefCell<Option<Voices>>, n: Cell<u32> }

/// What the script may ask of Rust.
fn native<'js>(ctx: &Ctx<'js>, lib: PathBuf, jobs: mpsc::Sender<(u32, &'static c_api::Sherpa, Job)>, out: Rc<dyn Fn(&str, &[u8])>) -> Js<Object<'js>> {
    let o = Object::new(ctx.clone())?; let room = Rc::new(Room::default());
    macro_rules! give { ($room:ident, $name:literal, $body:expr) => {{ let $room = $room.clone(); o.set($name, Function::new(ctx.clone(), $body)?)?; }}; }
    let r = room.clone(); o.set("library", Function::new(ctx.clone(), move |ctx: Ctx<'js>| -> Js<()> { if r.sherpa.get().is_none() { let s = fail(&ctx, c_api::load(&lib))?; let _ = r.sherpa.set(Box::leak(Box::new(s))); } Ok(()) })?)?;
    let r = room.clone(); let sherpa = move |ctx: &Ctx<'js>| -> Js<&'static c_api::Sherpa> { r.sherpa.get().copied().ok_or_else(|| Exception::throw_message(ctx, "The speech library is not there.")) };
    let lib = sherpa.clone(); let r = room.clone(); o.set("job", Function::new(ctx.clone(), move |ctx: Ctx<'js>, kind: String, what: String, x: Opt<Option<TypedArray<'js, f32>>>| -> Js<u32> {
        let v = parse(&what); let id = r.n.get().wrapping_add(1); r.n.set(id);
        let job = match kind.as_str() { "recogniser" => Job::Recogniser(v), "decode" => Job::Decode(v, x.0.flatten().as_ref().map(samples).unwrap_or_default()), "tts" => Job::Tts(v), _ => Job::Say(v) };
        fail(&ctx, jobs.send((id, lib(&ctx)?, job)).map_err(|_| "The part that writes down has ended.".into()))?; Ok(id)
    })?)?;
    o.set("post", Function::new(ctx.clone(), move |json: String, x: Opt<Option<TypedArray<'js, f32>>>| out(&json, &x.0.flatten().map(|x| unsafe { x.as_bytes() }.unwrap_or_default().to_vec()).unwrap_or_default()))?)?;
    let lib = sherpa.clone(); give!(room, "vad", move |ctx: Ctx<'js>, c: String, seconds: f64| -> Js<()> { let v = fail(&ctx, Vad::new(lib(&ctx)?, &parse(&c), seconds as f32))?; *room.vad.borrow_mut() = Some(v); Ok(()) });
    give!(room, "vadAccept", move |x: TypedArray<'js, f32>| if let Some(v) = &*room.vad.borrow() { v.accept(&samples(&x)) });
    give!(room, "vadEmpty", move || room.vad.borrow().as_ref().is_none_or(Vad::empty));
    give!(room, "vadDetected", move || room.vad.borrow().as_ref().is_some_and(Vad::detected));
    give!(room, "vadPop", move || if let Some(v) = &*room.vad.borrow() { v.pop() });
    give!(room, "vadReset", move || if let Some(v) = &*room.vad.borrow() { v.reset() });
    // Two listen side by side, one for the name and one for "stop". A new one takes the place of the old one of its kind only.
    let lib = sherpa.clone(); give!(room, "spotter", move |ctx: Ctx<'js>, of: String, c: String, names: String| -> Js<()> { room.spotters.borrow_mut().remove(&of); let s = fail(&ctx, Spotter::new(lib(&ctx)?, &parse(&c), &names))?; room.spotters.borrow_mut().insert(of, s); Ok(()) });
    give!(room, "spotterDrop", move |of: String| { room.spotters.borrow_mut().remove(&of); });
    // "name" is its stream, "name+" the one beside it (js/host.js).
    fn which(of: &str) -> (&str, usize) { of.strip_suffix('+').map_or((of, 0), |of| (of, 1)) }
    give!(room, "spotterStream", move |ctx: Ctx<'js>, of: String| -> Js<()> { let (of, n) = which(&of); if let Some(s) = room.spotters.borrow_mut().get_mut(of) { fail(&ctx, s.begin(n))?; } Ok(()) });
    give!(room, "spotterAccept", move |of: String, x: TypedArray<'js, f32>| { let (of, n) = which(&of); if let Some(s) = room.spotters.borrow().get(of) { s.accept(n, &samples(&x)) } });
    give!(room, "spotterReady", move |of: String| { let (of, n) = which(&of); room.spotters.borrow().get(of).is_some_and(|s| s.ready(n)) });
    give!(room, "spotterDecode", move |of: String| { let (of, n) = which(&of); if let Some(s) = room.spotters.borrow().get(of) { s.decode(n) } });
    give!(room, "spotterResult", move |of: String| { let (of, n) = which(&of); room.spotters.borrow().get(of).map_or_else(|| "{}".to_string(), |s| s.result(n)) });
    let lib = sherpa; give!(room, "voices", move |ctx: Ctx<'js>, c: String| -> Js<()> { let v = fail(&ctx, Voices::new(lib(&ctx)?, &parse(&c)))?; *room.voices.borrow_mut() = Some(v); Ok(()) });
    give!(room, "voicesCompute", move |ctx: Ctx<'js>, x: TypedArray<'js, f32>| -> Js<TypedArray<'js, f32>> { let b = room.voices.borrow(); let v = fail(&ctx, b.as_ref().ok_or_else(|| "The part that tells voices apart is not there.".to_string()).and_then(|v| v.compute(&samples(&x))))?; TypedArray::new(ctx.clone(), v) });
    o.set("read", Function::new(ctx.clone(), |ctx: Ctx<'js>, f: String| fail(&ctx, std::fs::read(&f).map(|b| String::from_utf8_lossy(&b).into_owned()).map_err(|e| format!("{f}: {e}"))))?)?;
    o.set("spectrum", Function::new(ctx.clone(), |ctx: Ctx<'js>, n: usize| -> Js<Function<'js>> { let s = RefCell::new(Spectrum::new(n)); Function::new(ctx, move |ctx: Ctx<'js>, x: TypedArray<'js, f32>| TypedArray::new(ctx, s.borrow_mut().of(&samples(&x)))) })?)?;
    o.set("toneOf", Function::new(ctx.clone(), |x: TypedArray<'js, f32>| tone_of(&samples(&x)))?)?;
    o.set("platform", if cfg!(windows) { "win32" } else if cfg!(target_os = "macos") { "darwin" } else { "linux" })?;
    o.set("pid", std::process::id())?; o.set("cpus", thread::available_parallelism().map_or(1, |n| n.get()) as u32)?; Ok(o)
}

/// The script in its room, ready to be told something.
pub struct Script { host: rquickjs::Persistent<Object<'static>>, ctx: Context }
impl Script {
    fn new(lib: PathBuf, jobs: mpsc::Sender<(u32, &'static c_api::Sherpa, Job)>, out: Rc<dyn Fn(&str, &[u8])>) -> Result<Script, String> {
        let rt = Runtime::new().map_err(|e| e.to_string())?; rt.set_max_stack_size(4 << 20); rt.set_gc_threshold(8 << 20);
        // A promise that breaks and nobody looks: a line for whoever looks into it. Should the script hang by that, the app notices (voice.js asks every few seconds).
        rt.set_host_promise_rejection_tracker(Some(Box::new(|_, _, why, looked| if !looked { note(&format!("nobody looked at this mistake: {}", why.as_exception().map_or_else(|| format!("{why:?}"), |e| e.to_string()))) })));
        let ctx = Context::full(&rt).map_err(|e| e.to_string())?;
        let host = ctx.with(|c| -> Result<_, String> {
            (|| -> Js<_> {
                let files = Object::new(c.clone())?; for (n, _) in FILES { files.set(*n, true)?; }
                let compile = Function::new(c.clone(), |c: Ctx<'_>, name: String| -> Js<rquickjs::Persistent<Function<'static>>> {
                    let src = FILES.iter().find(|(n, _)| *n == name).map_or("", |(_, s)| s); let more = MORE.iter().find(|(n, _)| *n == name).map_or("", |(_, s)| s); let mut o = rquickjs::context::EvalOptions::default(); o.strict = false; o.filename = Some(name);
                    let f: Function = c.eval_with_options(format!("(function(exports,require,module,__filename,__dirname,process){{{src}\n{more}}})"), o)?; Ok(rquickjs::Persistent::save(&c, f))
                })?;
                if let Some(line) = BEFORE.get() { c.eval::<(), _>(*line)?; } let make: Function = c.eval(include_str!("../js/host.js"))?; let host: Object = make.call((native(&c, lib, jobs, out)?, files, compile))?; Ok(rquickjs::Persistent::save(&c, host))
            })().catch(&c).map_err(|e| e.to_string())
        })?;
        Ok(Script { host, ctx })
    }
    /// Calls one of the three doors of js/host.js, and then lets everything run that has become possible.
    fn call(&self, name: &str, a: impl for<'js> FnOnce(&Ctx<'js>, Function<'js>) -> Js<()>) -> Result<(), String> {
        self.ctx.with(|c| { let h = self.host.clone().restore(&c).map_err(|e| e.to_string())?; let f: Function = h.get(name).map_err(|e| e.to_string())?; a(&c, f).catch(&c).map_err(|e| e.to_string())?; while let Err(e) = c.drain_jobs() { note(&e.to_string()); } Ok(()) })
    }
    fn load(&self, file: &str) -> Result<(), String> { self.call("load", |_, f| f.call::<_, rquickjs::Value>((file,)).map(|_| ())) }
    fn message(&self, json: String, b: &[u8]) -> Result<(), String> { self.call("message", |c, f| if b.is_empty() { f.call((json,)) } else { f.call((json, TypedArray::<f32>::new(c.clone(), pipe::floats(b))?)) }) }
    fn done(&self, id: u32, r: Result<Done, String>) -> Result<(), String> {
        self.call("done", |c, f| match r { Err(e) => f.call((id, if e.is_empty() { "It did not work." } else { &e })), Ok(d) => { let v = json!({ "text": d.text, "rate": d.rate }).to_string(); match d.samples { Some(x) => f.call((id, "", v, TypedArray::<f32>::new(c.clone(), x)?)), None => f.call((id, "", v)) } } })
    }
}

/// For the test that compares the word rules here with the same in Node (examples/words.rs): one function of one file, with its arguments.
#[doc(hidden)]
pub struct Rules(Script);
impl Rules {
    pub fn new() -> Result<Rules, String> { let (jobs, _) = mpsc::channel(); Script::new(PathBuf::new(), jobs, Rc::new(|_, _| ())).map(Rules) }
    /// What a line of a test, `(module, samples) => …`, makes of one of the files and a piece of sound.
    pub fn run(&self, file: &str, line: &str, x: Vec<f32>) -> Result<String, String> {
        self.0.ctx.with(|c| (|| -> Js<String> {
            let h = self.0.host.clone().restore(&c)?; let load: Function = h.get("load")?; let m: Object = load.call((file,))?;
            let ask: Function = c.eval(format!("(m, x) => JSON.stringify(({line})(m, x))"))?; ask.call((m, TypedArray::<f32>::new(c.clone(), x)?))
        })().catch(&c).map_err(|e| e.to_string()))
    }
    pub fn ask(&self, file: &str, name: &str, args: &str) -> Result<String, String> {
        self.0.ctx.with(|c| (|| -> Js<String> {
            let h = self.0.host.clone().restore(&c)?; let load: Function = h.get("load")?; let m: Object = load.call((file,))?;
            m.get::<_, rquickjs::Value>(name)?; let ask: Function = c.eval("(m, n, a) => JSON.stringify(m[n](...JSON.parse(a))) ?? 'undefined'")?; ask.call((m, name, args))
        })().catch(&c).map_err(|e| e.to_string()))
    }
}

/// Standard output belongs to the messages alone: whatever the library prints there goes to the errors.
#[cfg(unix)]
fn take_out() -> std::fs::File { use std::os::fd::FromRawFd; unsafe { let out = libc::fcntl(1, libc::F_DUPFD_CLOEXEC, 3); libc::dup2(2, 1); std::fs::File::from_raw_fd(out) } }
#[cfg(windows)]
fn take_out() -> std::fs::File {
    use std::os::windows::io::FromRawHandle; extern "system" { fn GetStdHandle(n: u32) -> *mut std::ffi::c_void; fn SetStdHandle(n: u32, h: *mut std::ffi::c_void) -> i32; } const OUT: u32 = -11i32 as u32; const ERR: u32 = -12i32 as u32;
    unsafe { let out = GetStdHandle(OUT); SetStdHandle(OUT, GetStdHandle(ERR)); std::fs::File::from_raw_handle(out) }
}
/// The end, at once: no destructor of the library may hold it up, and none of its threads.
fn end(code: i32) -> ! {
    #[cfg(unix)] unsafe { libc::_exit(code) }
    #[cfg(windows)] { #[link(name = "kernel32")] extern "system" { fn GetCurrentProcess() -> *mut std::ffi::c_void; fn TerminateProcess(p: *mut std::ffi::c_void, code: u32) -> i32; } unsafe { TerminateProcess(GetCurrentProcess(), code as u32) }; std::process::exit(code) }
}
/// A line for whoever looks into it; that nobody does is no fault.
fn note(e: &str) { let _ = writeln!(std::io::stderr(), "speech: {e}"); }
/// Ends the process when the thread that has it ends in a way it should not: better no process than one that no longer writes anything down, the app starts another.
struct Guard; impl Drop for Guard { fn drop(&mut self) { end(1) } }

/// Runs until the app closes the pipe. `which`: voice or talk; `lib`: the folder of the speech library.
pub fn run(which: &str, lib: PathBuf) -> i32 {
    let file = match which { "voice" => "/app/lib/voice-worker.js", "talk" => "/app/lib/talk-worker.js", _ => { note("voice or talk"); return 2; } };
    let mut pipe_out = take_out(); let (news, all) = mpsc::channel(); let (jobs, todo) = mpsc::channel();
    let n = news.clone(); if thread::Builder::new().name("writes".into()).stack_size(8 << 20).spawn(move || { let _guard = Guard; work(todo, n) }).is_err() { return 1; }
    // The end of the pipe is the end of everything, also in the middle of a sentence that is being written down.
    if thread::Builder::new().name("pipe".into()).spawn(move || { let mut i = std::io::stdin().lock(); loop { match pipe::read(&mut i) { Ok(Some((m, b))) => if news.send(News::In(m, b)).is_err() { return; }, Ok(None) => end(0), Err(e) => { note(&e.to_string()); end(1) } } } }).is_err() { return 1; }
    // The same once more in case somebody else has got hold of the pipe's other end: a process whose app is gone belongs to another.
    #[cfg(unix)] { let app = unsafe { libc::getppid() }; let _ = thread::Builder::new().name("app".into()).spawn(move || loop { thread::sleep(std::time::Duration::from_secs(3)); if unsafe { libc::getppid() } != app { end(0) } }); }
    let main = thread::Builder::new().name("hears".into()).stack_size(16 << 20).spawn(move || -> i32 {
        let out = Rc::new(RefCell::new(move |m: &str, b: &[u8]| if pipe::write(&mut pipe_out, m, b).is_err() { end(0) }));
        let r = (|| -> Result<(), String> {
            let s = Script::new(lib, jobs, Rc::new(move |m, b| (out.borrow_mut())(m, b)))?; s.load(file)?;
            for n in all { match n { News::In(m, b) => s.message(m, &b)?, News::Done(id, r) => s.done(id, r)? } } Ok(())
        })();
        if let Err(e) = r { note(&e); 1 } else { 0 }
    });
    main.ok().and_then(|t| t.join().ok()).unwrap_or(1)
}
/// The same, started from the arguments `<voice|talk> <folder of the library>`.
pub fn main(args: impl Iterator<Item = std::ffi::OsString>) -> ! { let a: Vec<_> = args.collect(); if a.len() < 2 { note("<voice|talk> <folder of the speech library>"); end(2) } end(run(&a[0].to_string_lossy(), PathBuf::from(&a[1]))) }
