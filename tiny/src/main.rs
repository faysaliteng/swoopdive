#![cfg_attr(all(windows, not(debug_assertions)), windows_subsystem = "windows")]
//! SwoopDive without Electron. The windows are the app's own pages in the system's web view; the engine is the app's own JavaScript in a hidden page of the same kind; files, programs, network,
//! windows and permissions are done here. The engine reaches this side through addresses that only its page may use, so no port is open.
mod data;
mod files;
mod host;
mod hub;
mod net;
mod procs;
#[cfg(not(target_os = "macos"))] mod screens;
mod seal;
mod sound;
mod speech;
#[cfg(feature = "trial")]
mod stage;
/// Only a build for tests can be on a stage.
#[cfg(not(feature = "trial"))]
mod stage { pub fn on() -> bool { false } pub fn hand() -> Option<String> { None } pub fn begin(_: impl Fn() -> std::path::PathBuf) {} pub fn faults(_: &str) {} pub fn login(_: &str, _: &serde_json::Value) -> Option<crate::wire::Answer> { None } pub fn releases() -> Option<std::sync::Arc<dyn swoopdive_update::updates::Ask>> { None } }
mod update;
mod wire;
#[cfg(target_os = "macos")] #[path = "mac.rs"] mod sys;
#[cfg(not(target_os = "macos"))] #[path = "other.rs"] mod sys;

use serde_json::{json, Value};
use std::cmp::Reverse;
use std::collections::{BinaryHeap, HashMap};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Condvar, Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::http::{Request, Response};
use tauri::{Manager, RunEvent, UriSchemeResponder, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use wire::{int, num, text, Answer, Fault};

pub fn random(n: usize) -> String { let mut b = vec![0u8; n]; #[cfg(unix)] { use std::io::Read; let _ = std::fs::File::open("/dev/urandom").and_then(|mut f| f.read_exact(&mut b)); } #[cfg(windows)] { #[link(name = "bcrypt")] extern "system" { fn BCryptGenRandom(h: isize, p: *mut u8, n: u32, f: u32) -> i32; } unsafe { BCryptGenRandom(0, b.as_mut_ptr(), n as u32, 2); } } const A: &[u8] = b"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"; b.iter().map(|x| A[*x as usize % A.len()] as char).collect() }

/// Where the app's own files are: beside the program in a built app, the repository when it runs from its source.
struct Place { root: PathBuf, resources: PathBuf, packaged: bool, engine: PathBuf }
/// Where the source is, for runs from source. A program that goes out does not hold a folder of the computer that built it (tiny/pack/build.sh).
const SOURCE: &str = if option_env!("SWOOPDIVE_PACKED").is_some() { "." } else { env!("CARGO_MANIFEST_DIR") };
fn place() -> &'static Place {
    static P: OnceLock<Place> = OnceLock::new(); P.get_or_init(|| {
        let exe = std::env::current_exe().and_then(|p| p.canonicalize()).map(usual).unwrap_or_default(); let dir = exe.parent().map(Path::to_path_buf).unwrap_or_default();
        for r in [dir.join("../Resources"), dir.join("resources"), dir.join("../lib/swoopdive")] { if r.join("app/engine.js").is_file() { let r = r.canonicalize().map(usual).unwrap_or(r); return Place { root: r.join("app"), engine: r.join("app/engine.js"), packaged: !cfg!(feature = "trial") || stage::on(), resources: r }; } }
        let root = Path::new(SOURCE).join("..").canonicalize().map(usual).unwrap_or_default(); Place { engine: root.join("tiny/dist/engine.js"), resources: root.join("tiny/dist"), root, packaged: SOURCE == "." && !cfg!(feature = "trial") }
    })
}
pub fn packaged() -> bool { place().packaged }
/// In the hands of its user, and not on a stage of the tests: only then it may touch what he has copied.
#[cfg(target_os = "macos")] pub fn real() -> bool { place().packaged && !stage::on() }
/// Rust names a place on Windows as `\\?\C:\…`; the engine knows its files by their usual names.
fn usual(p: PathBuf) -> PathBuf { let s = p.to_string_lossy(); match s.strip_prefix(r"\\?\") { Some(r) if r.as_bytes().get(1) == Some(&b':') => r.into(), _ => p } }
/// A test run: nothing is shown on the screen. Only when it is not a built app.
/// In a test the helper program leaves the user's clipboard alone.
fn keeps_the_clipboard() { if cfg!(feature = "trial") || std::env::var_os("SWOOPDIVE_UNSEEN").is_some() { std::env::set_var("SWOOPDIVE_LEAVES_CLIPBOARD", "1"); } }
pub fn unseen() -> bool { static U: OnceLock<bool> = OnceLock::new(); *U.get_or_init(|| (!place().packaged || stage::on()) && std::env::var_os("SWOOPDIVE_UNSEEN").is_some()) }
/// One line of the trace, with the milliseconds since the start.
/// Seconds since the first question.
fn uptime() -> u64 { static T: OnceLock<Instant> = OnceLock::new(); T.get_or_init(Instant::now).elapsed().as_secs() }
pub fn trace(s: String) { static T: OnceLock<Instant> = OnceLock::new(); eprintln!("{:>9.1} {s}", T.get_or_init(Instant::now).elapsed().as_secs_f64() * 1000.0); }
pub fn traces() -> bool { static T: OnceLock<bool> = OnceLock::new(); *T.get_or_init(|| (!place().packaged || stage::on()) && std::env::var_os("SWOOPDIVE_TRACE").is_some()) }
/// As a program for others (Claude's settings start it as `… app/core/bin/swoopdive.js mcp`, as every version since 0.8 did, or with `--mcp`): the script of the engine to run and what follows it. No window, no Dock.
fn script() -> Option<&'static (String, Vec<String>)> {
    static S: OnceLock<Option<(String, Vec<String>)>> = OnceLock::new(); S.get_or_init(|| {
        let args: Vec<String> = std::env::args().skip(1).collect(); if let swoopdive_update::Start::Mcp(more) = swoopdive_update::started_for(&args) { return Some((place().root.join("bin/swoopdive.js").to_string_lossy().into_owned(), [vec!["mcp".into()], more].concat())); }
        let a = args.first()?; if !a.ends_with(".js") || std::env::var_os("ELECTRON_RUN_AS_NODE").is_none() { return None; } Some((a.replace('\\', "/").replace("/app/core/", "/app/"), args[1..].to_vec()))
    }).as_ref()
}
/// The folder of this version. The one of the version with Electron stays as it was, beside it, so that everybody can go back (crates/seal).
fn data() -> PathBuf {
    if !place().packaged { if let Some(d) = std::env::args().find_map(|a| a.strip_prefix("--user-data-dir=").map(PathBuf::from)).or_else(|| std::env::var_os("SWOOPDIVE_APP_DATA").map(PathBuf::from)) { return d; } }
    if cfg!(feature = "trial") && !stage::on() { return std::env::temp_dir().join("SwoopDive Trial"); } swoopdive_seal::take::electron_folder().map(|d| d.with_file_name("SwoopDive App")).unwrap_or_else(|| std::env::temp_dir().join("SwoopDive App"))
}
static TOOK: OnceLock<Value> = OnceLock::new();
/// Has the engine come up, so far that it asks who it is?
static UP: AtomicBool = AtomicBool::new(false);
/// An update has just put this version in, and somebody waits for its word, which `update::call("settle")` gives.
static AWAITED: AtomicBool = AtomicBool::new(false);
/// Before anything else opens the folder: what the user has had in the version with Electron comes along, once, and with it the note of the update that put this version in.
fn take_over() {
    if !place().packaged { return; } let Some(old) = swoopdive_seal::take::electron_folder() else { return }; let (t, new, v) = (Instant::now(), data(), version()); let r = seal::call("take_over", &json!({ "dir": new }), &[]); let took = match r { Ok((v, _)) => v, Err(f) => json!({ "how": "failed", "problems": [f.message] }) };
    let (then, now) = (old.join("update"), new.join("update")); let by_old = swoopdive_update::swap::awaited(&then, &v); if by_old && took["how"] == "taken" { let _ = std::fs::create_dir_all(&now).and_then(|()| std::fs::copy(then.join("swap.json"), now.join("swap.json"))); }
    // a version whose engine never comes up must not stay (swap::end_unless): the 40 seconds count from its start, and what the taking over needed is a part of them
    if by_old || swoopdive_update::swap::awaited(&now, &v) { AWAITED.store(true, Ordering::Relaxed); if let Some(rest) = Duration::from_secs(28).checked_sub(t.elapsed()).filter(|d| d.as_secs() >= 12) { swoopdive_update::swap::end_unless(|| UP.load(Ordering::Relaxed), rest); } }
    #[cfg(target_os = "macos")] if by_old || took["how"] == "taken" || swoopdive_update::swap::awaited(&now, &v) { sys::login_again(new, &UP); }
    let _ = TOOK.set(took);
}

/// From source, as `electron <file.js>` does it: the pages that measure for the tests (test/…-page.js) are programs of their own. Never in a built app.
fn page_of_a_test() -> Option<String> { let a = std::env::args().nth(1)?; (!place().packaged && script().is_none() && a.ends_with(".js")).then_some(a) }

fn hello() -> Value {
    let argv: Vec<String> = match script() { Some((f, more)) => [vec![std::env::args().next().unwrap_or_default(), f.clone()], more.clone()].concat(), None => std::env::args_os().map(|a| a.to_string_lossy().into_owned()).collect() };
    let p = place(); let env: HashMap<String, String> = std::env::vars_os().map(|(k, v)| (k.to_string_lossy().into_owned(), v.to_string_lossy().into_owned())).collect(); let at = |r: tauri::Result<PathBuf>| r.map(|p| p.to_string_lossy().into_owned()).unwrap_or_default(); let paths = host::app().path(); let s = |p: &Path| p.to_string_lossy().trim_end_matches(['/', '\\']).trim_start_matches(r"\\?\").to_string();
    let data = data(); let mut v = json!({
        "platform": if cfg!(target_os = "macos") { "darwin" } else if cfg!(windows) { "win32" } else { "linux" }, "arch": if cfg!(target_arch = "aarch64") { "arm64" } else { "x64" }, "pid": std::process::id(), "argv": argv, "exe": std::env::current_exe().map(|e| s(&e)).unwrap_or_default(), "script": script().map(|s| &s.0), "took": TOOK.get(), "awaited": AWAITED.load(Ordering::Relaxed), "main": page_of_a_test(), "hand": stage::hand(),
        "resources": s(&p.resources), "root": s(&p.root), "packaged": p.packaged, "store": swoopdive_update::setup::from_store(), "version": version(), "env": env, "cwd": std::env::current_dir().map(|d| s(&d)).unwrap_or_else(|_| "/".into()), "home": at(paths.home_dir()), "tmp": s(&std::env::temp_dir()), "appData": at(paths.data_dir()), "userData": s(&data), "documents": at(paths.document_dir()), "downloads": at(paths.download_dir()), "desktop": at(paths.desktop_dir()), "logs": s(&data.join("logs")),
        "cores": std::thread::available_parallelism().map(|n| n.get()).unwrap_or(1), "cpu": "", "memory": 0, "host": "", "user": std::env::var(if cfg!(windows) { "USERNAME" } else { "USER" }).unwrap_or_default(), "tty": std::io::IsTerminal::is_terminal(&std::io::stdin()), "locale": "en-US", "languages": ["en-US"], "system": "", "release": "",
    });
    #[cfg(unix)] { let mut u: libc::utsname = unsafe { std::mem::zeroed() }; unsafe { libc::uname(&mut u) }; let c = |x: &[libc::c_char]| unsafe { std::ffi::CStr::from_ptr(x.as_ptr()) }.to_string_lossy().into_owned(); v["release"] = json!(c(&u.release)); v["host"] = json!(c(&u.nodename)); v["uid"] = json!(unsafe { libc::getuid() }); v["ppid"] = json!(unsafe { libc::getppid() }); }
    if let Some(more) = sys::about().as_object() { for (k, x) in more { v[k] = x.clone(); } } if let Some(l) = v["languages"][0].as_str().map(String::from) { v["locale"] = json!(l); } v
}
fn version() -> String { std::fs::read_to_string(place().root.join("app/package.json")).ok().and_then(|t| serde_json::from_str::<Value>(&t).ok()).and_then(|v| v["version"].as_str().map(String::from)).unwrap_or_else(|| env!("CARGO_PKG_VERSION").into()) }

/// The clock of the engine: hidden pages get their timers late, so one thread here wakes it exactly.
struct Clock { due: Mutex<BinaryHeap<Reverse<Instant>>>, ring: Condvar }
fn clock() -> &'static Clock {
    static C: OnceLock<Clock> = OnceLock::new(); static ON: std::sync::Once = std::sync::Once::new(); let c = C.get_or_init(|| Clock { due: Mutex::new(BinaryHeap::new()), ring: Condvar::new() });
    ON.call_once(|| { std::thread::spawn(move || { sys_priority(); let mut g = c.due.lock().unwrap(); loop { let now = Instant::now(); let mut rings = false; while g.peek().is_some_and(|t| t.0 <= now) { g.pop(); rings = true; } if rings { drop(g); hub::engine(json!({ "k": "timer" })); g = c.due.lock().unwrap(); continue; } g = match g.peek().map(|t| t.0) { Some(t) => c.ring.wait_timeout(g, t - now).unwrap().0, None => c.ring.wait(g).unwrap() }; } }); }); c
}
#[cfg(target_os = "macos")] fn sys_priority() { extern "C" { fn pthread_set_qos_class_self_np(q: u32, r: i32) -> i32; } unsafe { pthread_set_qos_class_self_np(0x21, 0); } }
#[cfg(not(target_os = "macos"))] fn sys_priority() {}

/// Questions of the windows that wait for the engine.
fn open_questions() -> &'static Mutex<HashMap<u64, UriSchemeResponder>> { static Q: OnceLock<Mutex<HashMap<u64, UriSchemeResponder>>> = OnceLock::new(); Q.get_or_init(Default::default) }
fn later(r: UriSchemeResponder) -> u64 { static N: AtomicU64 = AtomicU64::new(1); let id = N.fetch_add(1, Ordering::Relaxed); open_questions().lock().unwrap().insert(id, r); id }
fn answer(a: &Value, body: &[u8]) -> Answer {
    let Some(r) = open_questions().lock().unwrap().remove(&int(a, "id")) else { return Ok((Value::Null, vec![])) };
    if let Some(s) = num(a, "status") { let mut b = Response::builder().status(s as u16); for h in a["headers"].as_array().into_iter().flatten() { b = b.header(h[0].as_str().unwrap_or(""), h[1].as_str().unwrap_or("")); } r.respond(b.body(body.to_vec()).unwrap_or_else(|_| hub::bytes(vec![]))); }
    else if let Some(e) = a["error"].as_str() { r.respond(hub::bytes(wire::answer(Err(Fault::new("ERR", e))))); } else { r.respond(hub::bytes(wire::pack(&a["v"], body))); } Ok((Value::Null, vec![]))
}

/// How often the app has asked for what: a test looks whether it leaves the system in peace while nothing happens.
#[cfg(feature = "trial")] static ASKED: std::sync::Mutex<std::collections::BTreeMap<String, u64>> = std::sync::Mutex::new(std::collections::BTreeMap::new());
fn call(op: &str, a: &Value, body: &[u8]) -> Answer {
    let (part, name) = op.split_once('.').unwrap_or((op, ""));
    match (part, name) {
        ("fs", n) => files::call(n, a, body), ("proc", n) => procs::call(n, a, body), ("net", n) => net::call(n, a, body), ("crypto", n) => data::crypto(n, a, body), ("zlib", n) => data::zlib(n, a, body), ("image", n) => data::image(n, a, body), ("ipc", "answer") => answer(a, body),
        ("app", "hello") => { UP.store(true, Ordering::Relaxed); Ok((hello(), vec![])) } ("app", "timer") => { let c = clock(); c.due.lock().unwrap().push(Reverse(Instant::now() + Duration::from_secs_f64(num(a, "ms").unwrap_or(0.0).max(0.0) / 1000.0))); c.ring.notify_one(); Ok((Value::Null, vec![])) }
        ("app", "out") => { use std::io::Write; if int(a, "to") == 2 { std::io::stderr().write_all(body)?; } else { let mut o = std::io::stdout(); o.write_all(body)?; o.flush()?; } Ok((Value::Null, vec![])) } ("app", "log") => { eprintln!("{}", text(a, "text")); Ok((Value::Null, vec![])) }
        ("app", "stdin") => { std::thread::spawn(|| { use std::io::Read; let mut i = std::io::stdin(); let mut b = vec![0; 65536]; loop { match i.read(&mut b) { Ok(0) | Err(_) => break, Ok(n) => hub::emit("engine", &json!({ "k": "stdin" }), &b[..n]) } } hub::engine(json!({ "k": "stdin", "over": true })); }); Ok((Value::Null, vec![])) }
        // a test ends the process of one page, as macOS does when memory is short
        #[cfg(feature = "trial")] ("app", "asked") => Ok((json!(*ASKED.lock().unwrap()), vec![])),
        #[cfg(feature = "trial")] ("app", "screens") => { *host::MADE_UP.lock().unwrap() = a.clone(); Ok((Value::Null, vec![])) }
        #[cfg(all(feature = "trial", target_os = "macos"))] ("app", "notice") => { sys::notice(text(a, "name"))?; Ok((Value::Null, vec![])) }
        #[cfg(all(feature = "trial", target_os = "macos"))] ("app", "breaks") => { sys::breaks(&host::window(a)?)?; Ok((Value::Null, vec![])) }
        // a test cannot carry a file over the window with the hand: what the system tells then, told by the test
        #[cfg(feature = "trial")] ("app", "drops") => { let paths: Vec<PathBuf> = a["paths"].as_array().into_iter().flatten().filter_map(Value::as_str).map(PathBuf::from).collect(); *DROPPED.lock().unwrap() = paths.clone(); for (what, p) in [("dragover", Value::Null), ("drop", json!(paths))] { hub::emit(text(a, "w"), &json!({ "$drop": what, "x": a["x"], "y": a["y"], "paths": p }), &[]); } Ok((Value::Null, vec![])) }
        ("app", "uptime") => Ok((json!(sys_uptime()), vec![])), ("app", "freemem") => Ok((json!(0), vec![])), ("app", "online") => Ok((json!(online()), vec![])),
        ("app", "exit") => { speech::close(); procs::close(); let code = int(a, "code") as i32; if script().is_some() { std::process::exit(code); } host::app().exit(code); Ok((Value::Null, vec![])) }
        ("app", "wait") => { std::thread::sleep(Duration::from_secs_f64(num(a, "ms").unwrap_or(0.0).max(0.0) / 1000.0)); Ok((json!(true), vec![])) } ("app", "again") => { let args: Vec<String> = a["args"].as_array().into_iter().flatten().filter_map(|x| x.as_str().map(Into::into)).collect(); *AGAIN.lock().unwrap() = Some(args); Ok((Value::Null, vec![])) }
        ("seal", n) if place().packaged => seal::call(n, a, body), ("seal", n) => trial_seal(n, body), ("speech", n) => speech::call(n, a, body), ("sound", n) => sound::call(n, a, body), ("update", n) => update::call(n, a, body),
        ("app", n) if stage::on() && matches!(n, "login" | "loginIs") => stage::login(n, a).unwrap_or_else(|| host::call(op, a, body)),
        _ => host::call(op, a, body),
    }
}
static AGAIN: Mutex<Option<Vec<String>>> = Mutex::new(None);
/// From source the keys of the user are out of reach: nothing is asked of the Keychain, and what a test seals is only marked, never a real key.
fn trial_seal(op: &str, body: &[u8]) -> Answer {
    match op { "there" => Ok((json!(true), vec![])), "kind" => Ok((json!("trial"), vec![])), "close" => Ok((json!({}), [b"trial:", body].concat())), "open" => body.strip_prefix(b"trial:").map(|b| (json!({}), b.to_vec())).ok_or_else(|| Fault::new("EINVAL", "sealed by something else")), "settle" => Ok((json!({ "paths": 0 }), vec![])), _ => Err(Fault::new("ENOSYS", op)) }
}
#[cfg(unix)] fn sys_uptime() -> f64 { let mut t: libc::timespec = unsafe { std::mem::zeroed() }; unsafe { libc::clock_gettime(libc::CLOCK_MONOTONIC, &mut t) }; t.tv_sec as f64 }
#[cfg(windows)] fn sys_uptime() -> f64 { #[link(name = "kernel32")] extern "system" { fn GetTickCount64() -> u64; } unsafe { GetTickCount64() as f64 / 1000.0 } }

/// Is there any way out of this computer? Nothing is sent for it. When it cannot be told, the answer is yes, and whoever asks the net hears what is wrong.
#[cfg(target_os = "macos")] fn online() -> bool {
    use std::ffi::c_void; #[link(name = "SystemConfiguration", kind = "framework")] extern "C" { fn SCNetworkReachabilityCreateWithAddress(a: *const c_void, to: *const libc::sockaddr_in) -> *const c_void; fn SCNetworkReachabilityGetFlags(r: *const c_void, f: *mut u32) -> u8; } #[link(name = "CoreFoundation", kind = "framework")] extern "C" { fn CFRelease(x: *const c_void); }
    unsafe { let mut to: libc::sockaddr_in = std::mem::zeroed(); to.sin_len = std::mem::size_of::<libc::sockaddr_in>() as u8; to.sin_family = libc::AF_INET as u8; let r = SCNetworkReachabilityCreateWithAddress(std::ptr::null(), &to); if r.is_null() { return true; } let mut f = 0u32; let ok = SCNetworkReachabilityGetFlags(r, &mut f) != 0; CFRelease(r); !ok || (f & 2 != 0 && f & 4 == 0) } // reachable, and without a connection that would have to be made first
}
#[cfg(windows)] fn online() -> bool { #[link(name = "wininet")] extern "system" { fn InternetGetConnectedState(f: *mut u32, zero: u32) -> i32; } let mut f = 0; unsafe { InternetGetConnectedState(&mut f, 0) != 0 } }
#[cfg(target_os = "linux")] fn online() -> bool { let four = std::fs::read_to_string("/proc/net/route"); let six = std::fs::read_to_string("/proc/net/ipv6_route"); if four.is_err() && six.is_err() { return true; } four.is_ok_and(|t| t.lines().skip(1).any(|l| l.split_whitespace().nth(1) == Some("00000000"))) || six.is_ok_and(|t| t.lines().any(|l| l.starts_with("00000000000000000000000000000000 00 ") && !l.trim_end().ends_with(" lo"))) }

fn plain(s: u16, kind: &str, b: Vec<u8>) -> Response<Vec<u8>> { Response::builder().status(s).header("content-type", kind).header("cache-control", "no-store").body(b).unwrap() }
fn engine_side(label: &str, q: Request<Vec<u8>>, r: UriSchemeResponder) {
    if label != "engine" { return r.respond(plain(403, "text/plain", vec![])); } let path = q.uri().path().to_string(); if traces() { static N: AtomicU64 = AtomicU64::new(0); let n = N.fetch_add(1, Ordering::Relaxed); if n % 500 == 0 { trace(format!("         {n} requests of the engine, now {path}")); } }
    if path == "/events" { return hub::ask("engine", r); } if let Some(op) = path.strip_prefix("/call/") { let op = op.to_string(); #[cfg(feature = "trial")] { *ASKED.lock().unwrap().entry(op.clone()).or_insert(0) += 1; } tauri::async_runtime::spawn_blocking(move || { let a = match wire::unpack(q.body()) { Some((a, b)) => { let t0 = Instant::now(); let x = call(&op, &a, b); if traces() { let s = a.to_string(); trace(format!("{:>8.1} ms {op} {} -> {}", t0.elapsed().as_secs_f64() * 1000.0, s.chars().take(160).collect::<String>(), match &x { Ok((v, b)) => format!("{} +{}", v.to_string().chars().take(100).collect::<String>(), b.len()), Err(f) => format!("{} {}", f.code, f.message) })); } x } None => { eprintln!("engine: {op} came with a message of {} bytes that cannot be read", q.body().len()); Err(Fault::new("EINVAL", "not a message")) } }; r.respond(hub::bytes(wire::answer(a))); }); return; }
    match path.as_str() { "/log" => { eprintln!("{}", String::from_utf8_lossy(q.body())); r.respond(plain(200, "text/plain", vec![])) } "/" => r.respond(plain(200, "text/html; charset=utf-8", b"<!doctype html><meta charset=\"utf-8\"><title>SwoopDive engine</title><script>new Worker('/engine.js').onerror=(e)=>fetch('/log',{method:'POST',body:'the engine broke off: '+e.message+' '+e.filename+':'+e.lineno+':'+e.colno})</script>".to_vec())), "/engine.js" => r.respond(match std::fs::read(&place().engine) { Ok(b) => plain(200, "text/javascript; charset=utf-8", b), Err(e) => plain(500, "text/plain", e.to_string().into_bytes()) }), _ => r.respond(plain(404, "text/plain", vec![])) }
}
/// Files that were dropped or copied lately, so a page can be told where one of them lies.
static DROPPED: Mutex<Vec<PathBuf>> = Mutex::new(vec![]);
fn page_side(label: &str, q: Request<Vec<u8>>, r: UriSchemeResponder) {
    let path = percent(q.uri().path().trim_start_matches('/')); if traces() && path != "~events" { trace(format!("         {label} asks for {path}")); } if label == "engine" { return r.respond(plain(403, "text/plain", vec![])); }
    if let Some(what) = path.strip_prefix('~') {
        let done = || hub::bytes(wire::pack(&Value::Null, &[]));
        match what {
            "events" => return hub::ask(label, r), "opens" => { hub::engine(json!({ "k": "win", "w": label, "e": "opens", "url": String::from_utf8_lossy(q.body()) })); return r.respond(done()); } "close" => { hub::engine(json!({ "k": "win", "w": label, "e": "close" })); return r.respond(done()); } "drag" | "zoom" | "minimize" => { let _ = host::call("win.do", &json!({ "w": label, "do": what }), &[]); return r.respond(done()); }
            #[cfg(target_os = "macos")] "mic" => { host::asks_mic(label, q.body().as_slice() == b"1"); return r.respond(done()); }
            "files" => { tauri::async_runtime::spawn_blocking(move || { let l = host::call("clip.files", &json!({}), &[]).map(|(v, _)| v).unwrap_or_else(|_| json!([])); r.respond(plain(200, "application/json; charset=utf-8", l.to_string().into_bytes())); }); return; }
            "path" => { let name = String::from_utf8_lossy(q.body()).into_owned(); tauri::async_runtime::spawn_blocking(move || { let mut all = DROPPED.lock().unwrap().clone(); if let Ok((v, _)) = host::call("clip.files", &json!({}), &[]) { all.extend(v.as_array().into_iter().flatten().filter_map(|x| x.as_str().map(PathBuf::from))); } let hit = all.into_iter().find(|p| p.file_name().is_some_and(|n| n.to_string_lossy() == name)).map(|p| p.to_string_lossy().into_owned()).unwrap_or_default(); r.respond(plain(200, "text/plain; charset=utf-8", hit.into_bytes())); }); return; }
            _ => {}
        }
        let Some((a, b)) = wire::unpack(q.body()) else { return r.respond(plain(400, "text/plain", vec![])) };
        match what { "ran" => { let mut v = a; v["k"] = json!("ran"); hub::emit("engine", &v, b); r.respond(done()) } "ipc" => { let mut v = a; let waits = v["way"] == "invoke"; v["k"] = json!("ipc"); v["w"] = json!(label); if waits { v["id"] = json!(later(r)); } else { r.respond(done()); } hub::emit("engine", &v, b) } _ => r.respond(plain(404, "text/plain", vec![])) } return;
    }
    // A file that the app itself hands out to one of its windows (lib/peek.js): the name is one that nobody else knows, and the app answers.
    if path.len() == 36 && path.bytes().all(|c| c.is_ascii_hexdigit() || c == b'-') { let h: Vec<Value> = q.headers().iter().filter_map(|(k, v)| Some(json!([k.as_str(), v.to_str().ok()?]))).collect(); let id = later(r); return hub::engine(json!({ "k": "serve", "id": id, "path": path, "headers": h })); }
    if path == "blank" { return r.respond(plain(200, "text/html", b"<!doctype html><title></title>".to_vec())); }
    if !(path.starts_with("app/ui/") || path.starts_with("app/call/")) || Path::new(&path).components().any(|c| !matches!(c, std::path::Component::Normal(_))) { return r.respond(plain(404, "text/plain", vec![])); }
    let kind = match path.rsplit('.').next().unwrap_or("") { "html" => "text/html; charset=utf-8", "js" => "text/javascript; charset=utf-8", "css" => "text/css; charset=utf-8", "png" => "image/png", "svg" => "image/svg+xml", "json" => "application/json", _ => "application/octet-stream" };
    r.respond(match std::fs::read(place().root.join(&path)) { Ok(b) if kind.starts_with("text/html") => plain(200, kind, String::from_utf8_lossy(&b).replacen("default-src 'none';", "default-src 'none'; connect-src 'self';", 1).into_bytes()), Ok(b) if kind.starts_with("text/css") && !cfg!(windows) => plain(200, kind, see_through(&String::from_utf8_lossy(&b), sys::solid()).into_bytes()), Ok(b) => plain(200, kind, b), Err(_) => plain(404, "text/plain", vec![]) });
}
/// WebKit does not know the question whether see-through is wanted, and drops everything that is asked with it, the glass look too. So the answer is written in here: a question that is always true, or never.
fn see_through(css: &str, solid: bool) -> String { let is = |on: bool| if on { "(min-width: 0)" } else { "(max-width: 0)" }; css.replace("(prefers-reduced-transparency: reduce)", is(solid)).replace("(prefers-reduced-transparency: no-preference)", is(!solid)) }
fn percent(s: &str) -> String { let b = s.as_bytes(); let mut o = vec![]; let mut i = 0; while i < b.len() { if b[i] == b'%' { if let Some(v) = b.get(i + 1..i + 3).and_then(|h| std::str::from_utf8(h).ok()).and_then(|h| u8::from_str_radix(h, 16).ok()) { o.push(v); i += 3; continue; } } o.push(b[i]); i += 1; } String::from_utf8_lossy(&o).into_owned() }

fn main() {
    uptime(); #[cfg(all(feature = "trial", target_os = "macos"))] if !unseen() && !stage::on() && script().is_none() && ["SWOOPDIVE_SEEN", "CI"].iter().all(|k| std::env::var_os(k).is_none()) {
        // somebody works at this Mac: a build for tests comes to the screen only when that is meant
        eprintln!("This is a build for tests. SWOOPDIVE_UNSEEN=1 starts it so that nobody sees it, SWOOPDIVE_SEEN=1 on the screen."); std::process::exit(64);
    }
    stage::begin(data); keeps_the_clipboard(); if traces() { trace(format!("begins at {}", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0))); } speech::begins(); sys::early(); let hidden = std::env::args().any(|a| a == "--hidden"); if !swoopdive_update::setup::before_start(hidden || script().is_some()) { return; } if script().is_none() { take_over(); stage::faults(&version()); }
    // a build for tests on its stage is another app than the user's: with the same name the second one started would hand over to the first
    let mut context = tauri::generate_context!(); if stage::on() { context.config_mut().identifier.push_str(".trial"); }
    let tools = script().is_some(); let mut b = tauri::Builder::default();
    if !tools && (place().packaged || std::env::var_os("SWOOPDIVE_APP_DATA").is_none()) { b = b.plugin(tauri_plugin_single_instance::init(|_, args, _| { if !args.iter().any(|a| a == "--hidden") { hub::engine(json!({ "k": "app", "e": "second-instance" })); } })); }
    // the app comes to the front when it wants to show something, not because it was started: at the start of the computer, for Claude and in a test nobody is to lose the keyboard
    #[cfg(target_os = "macos")] { b = b.activate_ignoring_other_apps(false); }
    let app = b.plugin(tauri_plugin_dialog::init()).plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .register_asynchronous_uri_scheme_protocol("engine", |c, q, r| engine_side(c.webview_label(), q, r)).register_asynchronous_uri_scheme_protocol("ui", |c, q, r| page_side(c.webview_label(), q, r))
        .on_menu_event(|_, e| hub::engine(json!({ "k": "menu", "id": e.id().0 })))
        ;
    // The process of a page can break off. A window's page is loaded again by the app (render-process-gone); without the engine's page there is no app: it starts anew, but not again and again.
    #[cfg(target_os = "macos")] let app = app.on_web_content_process_terminate(|w| { let l = w.label().to_string(); if l != "engine" { hub::engine(json!({ "k": "win", "w": l, "e": "broke" })); return; }
        eprintln!("the engine's page broke off"); speech::close(); procs::close(); let again = cfg!(feature = "trial") && std::env::var_os("SWOOPDIVE_TRIES_AGAIN").is_some(); if !again && (script().is_some() || unseen() || uptime() < 60) { std::process::exit(70); } w.app_handle().restart(); });
    let app = app
        .on_window_event(|w, e| { let l = w.label().to_string(); match e {
            WindowEvent::CloseRequested { api, .. } if l != "engine" => { api.prevent_close(); hub::engine(json!({ "k": "win", "w": l, "e": "close" })); }
            #[cfg(not(target_os = "macos"))] WindowEvent::Focused(on) => hub::engine(json!({ "k": "win", "w": l, "e": if *on { "focus" } else { "blur" } })), #[cfg(not(target_os = "macos"))] WindowEvent::Moved(_) => hub::engine(json!({ "k": "win", "w": l, "e": "moved" })),
            #[cfg(windows)] WindowEvent::ScaleFactorChanged { .. } => if let Some(w) = w.app_handle().get_webview_window(&l) { sys::scaled(&w); },
            WindowEvent::DragDrop(d) => { use tauri::DragDropEvent::*; let k = w.scale_factor().unwrap_or(1.0); let say = |what: &str, p: Option<&tauri::PhysicalPosition<f64>>, paths: Vec<PathBuf>| { let p = p.map(|p| p.to_logical::<f64>(k)).unwrap_or(tauri::LogicalPosition::new(0.0, 0.0)); hub::emit(&l, &json!({ "$drop": what, "x": p.x, "y": p.y, "paths": if paths.is_empty() { Value::Null } else { json!(paths) } }), &[]); }; match d { Enter { position, .. } | Over { position } => say("dragover", Some(position), vec![]), Leave => say("dragleave", None, vec![]), Drop { paths, position } => { *DROPPED.lock().unwrap() = paths.clone(); say("drop", Some(position), paths.clone()) } _ => {} } }
            _ => {}
        } })
        .setup(move |app| {
            host::set(app.handle()); #[cfg(target_os = "macos")] if tools || unseen() { app.set_activation_policy(tauri::ActivationPolicy::Accessory); } sys::begin(app.handle()); let say = || std::sync::Arc::new(|v: Value, b: Vec<u8>| hub::emit("engine", &v, &b)); speech::start(say()); sound::start(std::sync::Arc::new(|mut v: Value, b: Vec<u8>| { v["k"] = v["part"].clone(); hub::emit("engine", &v, &b) }));
            // Right after an end, above all a hard one, the web view of the last start can still be going away on Windows. Who meets it there gets a mistake instead of a page, and a moment later all is well: so it is asked again, and not the whole app ended.
            let u = if cfg!(windows) { "http://engine.localhost/" } else { "engine://localhost/" }; let page = |app: &tauri::App| -> Result<tauri::WebviewWindow, Box<dyn std::error::Error>> { let b = WebviewWindowBuilder::new(app, "engine", WebviewUrl::CustomProtocol(u.parse()?)).title("SwoopDive engine").decorations(false).visible(false).focused(false).skip_taskbar(true).background_throttling(tauri::utils::config::BackgroundThrottlingPolicy::Disabled).devtools(cfg!(debug_assertions)); #[cfg(windows)] let b = b.additional_browser_args(&host::browser()); Ok(b.build()?) };
            let t = Instant::now(); let w = loop { match page(app) { Ok(w) => break w, Err(e) if cfg!(windows) && t.elapsed() < Duration::from_secs(12) => { eprintln!("the web view does not come up yet, after {} ms: {e}", t.elapsed().as_millis()); std::thread::sleep(Duration::from_millis(300)); } Err(e) => return Err(e) } }; sys::never_rests(&w); Ok(())
        }).build(context).expect("SwoopDive could not start: the system's web view is missing");
    app.run(|app, e| match e {
        RunEvent::ExitRequested { api, code, .. } if code.is_none() => { api.prevent_exit(); hub::engine(json!({ "k": "app", "e": "quit" })); }
        RunEvent::Exit => { speech::close(); procs::close(); if let Some(args) = AGAIN.lock().unwrap().take() { // an AppImage unpacks itself to another place at every start, and this one goes away: so its file is started, without what the old start has set
            let image = if cfg!(target_os = "linux") { std::env::var_os("APPIMAGE").filter(|v| !v.is_empty()).map(PathBuf::from) } else { None }; if let Some(exe) = image.or_else(|| std::env::current_exe().ok()) { let mut c = std::process::Command::new(exe); if cfg!(target_os = "linux") { for k in ["APPDIR", "APPIMAGE", "ARGV0", "OWD"] { c.env_remove(k); } } let _ = c.args(args).spawn(); } } }
        #[cfg(target_os = "macos")] RunEvent::Reopen { .. } => hub::engine(json!({ "k": "app", "e": "activate" })),
        _ => { let _ = app; }
    });
}
