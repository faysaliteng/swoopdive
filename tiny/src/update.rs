//! New versions of the app: joins tiny/crates/update to the engine (tiny/js/updates.js stands there for app/lib/updates.js and swap.js, with the same functions).
//! The engine says when; everything that takes its time (asking GitHub, the download, the check, laying the new version beside the old one) is done here and goes on without it.
use crate::hub;
use crate::wire::{int, text, yes, Answer, Fault};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{mpsc, Arc, Mutex, OnceLock};
use std::time::Duration;
use swoopdive_update::{net::Net, setup, swap, updates::Ask, Came, Options, Swap, Updates};

struct Parts { dir: PathBuf, version: String, swap: Arc<Swap>, came: Option<Came>, updates: Option<Arc<Updates>> }
static PARTS: Mutex<Option<Parts>> = Mutex::new(None);
/// The setting for the daily look, as the engine said it last.
static ON: AtomicBool = AtomicBool::new(true);

fn tell(e: &str, v: Value) { hub::engine(json!({ "k": "update", "e": e, "v": v })); }
type Waits = Mutex<HashMap<u64, mpsc::Sender<String>>>;
fn waits() -> &'static Waits { static W: OnceLock<Waits> = OnceLock::new(); W.get_or_init(Default::default) }
/// May the app be closed now? Only the engine knows. Never asked in a call that the engine itself waits for.
fn holds() -> String {
    static N: AtomicU64 = AtomicU64::new(1); let id = N.fetch_add(1, Ordering::Relaxed); let (say, hear) = mpsc::channel(); waits().lock().unwrap().insert(id, say); tell("holds", json!(id));
    let v = hear.recv_timeout(Duration::from_secs(20)); waits().lock().unwrap().remove(&id); v.unwrap_or_else(|_| "SwoopDive is working. Press Install when it is done.".into())
}
fn parts() -> Result<(Arc<Swap>, Option<Arc<Updates>>), Fault> { PARTS.lock().unwrap().as_ref().map(|p| (p.swap.clone(), p.updates.clone())).ok_or_else(|| Fault::new("EINVAL", "the updates are not set up yet")) }

pub fn call(op: &str, a: &Value, _body: &[u8]) -> Answer {
    if a.get("on").is_some() { ON.store(yes(a, "on"), Ordering::Relaxed); } let fine = |v: Value| Ok((v, vec![]));
    match op {
        // the first of all: tells whoever put this version in that it runs. `packed` false, or a copy from the Store: nothing was put in, and nothing is looked at
        "settle" => {
            let (dir, version, downloads) = (PathBuf::from(text(a, "dir")), text(a, "version").to_string(), PathBuf::from(text(a, "downloads")));
            let mut o = swap::Setup::new(&dir, &version, || tell("quit", Value::Null), move || downloads.clone(), |f: &Path| tell("show", json!(f.to_string_lossy()))); if crate::stage::on() { o.id.push_str(".trial"); } let s = Arc::new(Swap::new(o));
            let came = if yes(a, "packed") && !setup::from_store() { s.settle(|f| { std::thread::spawn(move || { std::thread::sleep(Duration::from_secs(60)); f(); }); }) } else { None }; let v = came.as_ref().map(Came::json).unwrap_or(Value::Null);
            // the version with Electron, when it was that one that put this in, looks in its own folder. Said only now: the web view, the engine and the app in it have come up
            if yes(a, "packed") { if let Some(old) = swoopdive_seal::take::electron_folder() { swap::say(&old.join("update"), &version); } }
            *PARTS.lock().unwrap() = Some(Parts { dir, version, swap: s, came, updates: None }); fine(v)
        }
        "make" => {
            let mut g = PARTS.lock().unwrap(); let p = g.as_mut().ok_or_else(|| Fault::new("EINVAL", "settle comes first"))?; let net: Arc<dyn Ask> = match crate::stage::releases() { Some(f) => f, None => Arc::new(Net::new().map_err(|e| Fault::new("EIO", e))?) }; let mut o = Options::new(&p.dir, &p.version, net, p.swap.clone());
            o.packed = yes(a, "packed"); o.shop = setup::from_store(); o.came = p.came.clone(); o.on = Box::new(|| ON.load(Ordering::Relaxed)); o.holds = Box::new(holds); o.emit = Box::new(|v| tell("state", v)); o.note = Box::new(|v| tell("note", v)); let u = Updates::new(o); let v = u.state(); p.updates = Some(u); fine(v)
        }
        "holds" => { if let Some(s) = waits().lock().unwrap().remove(&int(a, "id")) { let _ = s.send(text(a, "why").to_string()); } fine(Value::Null) }
        "op" | "tick" | "close" => { let u = parts()?.1.ok_or_else(|| Fault::new("EINVAL", "make comes first"))?; fine(match op { "op" => swoopdive_update::call(&u, a), "tick" => json!(u.tick()), _ => { u.close(); Value::Null } }) }
        _ => Err(Fault::new("ENOSYS", op)),
    }
}
