//! What SwoopDive keeps sealed on the disk (keys, jobs, memory, skills, plans, the voice, the journal and the log), without Electron.
//!
//! `Seal` does what Electron's `safeStorage` did, with the same key and in the same format: what the Electron version has sealed is opened here, and the other way
//! round, so nobody loses anything by an update and everybody can go back. `take` carries over the folder of the Electron version. The passwords and the wallet are
//! not here: the engine keeps them itself (src/vault.js), with programs of the system, and that does not change.
//!
//! No key and no text ever stands in an error, and nothing here writes a log.
pub mod format;
pub mod take;
#[cfg_attr(target_os = "macos", path = "mac.rs")]
#[cfg_attr(windows, path = "windows.rs")]
#[cfg_attr(not(any(windows, target_os = "macos")), path = "linux.rs")]
mod system;

use format::{Broken, Key, Secret};
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, OnceLock, TryLockError};

/// A mistake with a code for the program and words for a person.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Fault { pub code: &'static str, pub message: String }
impl Fault { pub(crate) fn new(code: &'static str, message: impl Into<String>) -> Self { Fault { code, message: message.into() } } }

/// How far one may go to get at the key.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum How {
    /// Nobody is asked for anything, and nothing is made.
    Quiet,
    /// The system may ask the user. Nothing is made: there is something to open, and a new key would not open it.
    Read,
    /// The system may ask the user, and where there is no key yet, one is made.
    Make,
}
/// Why there is no key.
#[derive(Debug, Clone, PartialEq, Eq)]
#[cfg_attr(windows, allow(dead_code))] // Windows never asks
pub(crate) enum Why {
    /// Only with `Quiet`: the system would ask the user now.
    Asks,
    /// There is none yet. `true`: to make one, the system asks for a password for a new keyring (Linux).
    New(bool),
    /// This system has nothing that could keep one (a Linux desktop without a keyring).
    NoStore,
    /// The user said no.
    Refused,
    /// The system gave another answer; its number or name, never more.
    Failed(String),
}
impl Why {
    fn state(&self) -> &'static str { match self { Why::Asks => "asks", Why::New(false) => "new", Why::New(true) => "new_keyring", Why::NoStore => "none", Why::Refused => "refused", Why::Failed(_) => "failed" } }
    fn fault(&self) -> Fault {
        match self {
            Why::Asks => Fault::new("asks", "the system has to ask the user first"), Why::New(_) => Fault::new("no_key", "nothing was sealed on this computer yet"), Why::NoStore => Fault::new("no_store", "this computer has no keyring that answers"),
            Why::Refused => Fault::new("refused", "the user did not allow it"), Why::Failed(e) => Fault::new("failed", format!("the secret store of this computer gave no key ({e})")),
        }
    }
}

/// The name up to version 0.7 stands in this file when the Mac's Keychain holds the key under it (app/lib/moved.js).
const NOTE: &str = "sealed-as.txt";
pub(crate) const NAME: &str = "SwoopDive";

/// The key of one data folder. The system is asked at most once while the program runs, as in Electron, and a no holds until the next start: otherwise somebody who
/// said no to the reading and yes to the writing would have their old keys replaced by empty ones.
pub struct Seal { name: String, dir: PathBuf, key: Mutex<Option<Result<Key, Why>>> }

impl Seal {
    /// `name`: under which the system keeps the key (Electron: `app.getName()`). `dir`: the data folder; on Windows the key lies in it, in `Local State`.
    pub fn new(name: impl Into<String>, dir: impl Into<PathBuf>) -> Seal { Seal { name: name.into(), dir: dir.into(), key: Mutex::new(None) } }
    /// With a key that is there already; the system is not asked. For tests.
    pub fn with(key: Key, dir: impl Into<PathBuf>) -> Seal { Seal { name: String::new(), dir: dir.into(), key: Mutex::new(Some(Ok(key))) } }
    /// For a data folder of SwoopDive, with the name it was sealed under.
    pub fn of(dir: impl Into<PathBuf>) -> Seal {
        let dir = dir.into(); let note = std::fs::read_to_string(dir.join(NOTE)).unwrap_or_default(); let n = note.trim();
        Seal::new(if n.is_empty() || n.len() > 60 || n.contains(char::is_control) { NAME } else { n }, dir)
    }

    fn key(&self, how: How) -> Result<Key, Why> {
        let mut kept = self.key.lock().unwrap_or_else(|e| e.into_inner()); if let Some(k) = &*kept { return k.clone(); }
        let k = system::key(&self.name, &self.dir, how); if !matches!(k, Err(Why::Asks | Why::New(_))) { *kept = Some(k.clone()); } k
    }
    /// Is the key there, and what would happen now? Asks nobody and makes nothing.
    /// `open`: it is there. `new`: the first sealing makes one, without a question. `new_keyring`: the same, and the system asks for a password for a new keyring. `asks`: the
    /// system will ask the user. `asking`: it does so just now. `none`: this computer cannot keep one, so nothing may be written. `refused`: the user said no. `failed`.
    pub fn state(&self) -> &'static str {
        if let Err(TryLockError::WouldBlock) = self.key.try_lock() { return "asking"; }
        match self.key(How::Quiet) { Ok(Key::Linux(None)) => "none", Ok(_) => "open", Err(w) => w.state() }
    }
    /// Can something be sealed? As Electron's `isEncryptionAvailable`, but it asks nobody: where the system will have to ask first, this is still a yes.
    pub fn available(&self) -> bool { !matches!(self.state(), "none" | "refused" | "failed") }
    /// Gets the key now, at the moment the app chooses, and has the system ask for it if need be. Waits for the answer: never on the thread of the windows.
    pub fn unlock(&self) -> Result<(), Fault> { match self.key(How::Read) { Ok(_) | Err(Why::New(_)) => Ok(()), Err(w) => Err(w.fault()) } }

    pub fn seal(&self, plain: &[u8]) -> Result<Vec<u8>, Fault> { self.key(How::Make).map_err(|w| w.fault())?.seal(plain).map_err(broken) }
    pub fn open(&self, sealed: &[u8]) -> Result<Secret, Fault> {
        if sealed.is_empty() { return Ok(Secret::default()); } if !matches!(sealed.get(..3), Some(b"v10" | b"v11")) { return Err(broken(Broken::NotSealed)); } // no question for something that is not sealed at all
        self.key(How::Read).map_err(|w| w.fault())?.open(sealed).map_err(broken)
    }
    /// Which store it is, in the words of Electron's `getSelectedStorageBackend` where that has one.
    pub fn store(&self) -> &'static str { system::store() }
}
fn broken(b: Broken) -> Fault { match b { Broken::NotSealed => Fault::new("not_sealed", "this is no sealed text"), Broken::Damaged => Fault::new("broken", "this sealed text is damaged, or it was sealed with another key"), Broken::NoKey => Why::NoStore.fault() } }

/// The one of this folder and name, for as long as the program runs.
fn of(dir: &Path, name: Option<&str>) -> Arc<Seal> {
    static ALL: OnceLock<Mutex<Vec<Arc<Seal>>>> = OnceLock::new(); let new = match name { Some(n) if !n.is_empty() => Seal::new(n, dir), _ => Seal::of(dir) };
    let mut all = ALL.get_or_init(Default::default).lock().unwrap_or_else(|e| e.into_inner()); if let Some(s) = all.iter().find(|s| s.dir == dir && s.name == new.name) { return s.clone(); } let s = Arc::new(new); all.push(s.clone()); s
}

/// For the engine. `a.dir` is the data folder of the app, `a.name` the name it seals under (without it: what the folder says). Texts and sealed texts are bytes, in `body` and in the answer.
///
/// * `there` → true or false, `kind` → the store: as Electron's `isEncryptionAvailable` and `getSelectedStorageBackend`. Without `dir`, `there` only says whether this computer has a store.
/// * `state` → `{ state, store }`, see `Seal::state`. `unlock`: gets the key now.
/// * `close`, `open`: seals and opens.
/// * `take_over` `{ dir, from?, again? }`, `go_back` `{ dir, to? }` → what was done, see `take::Report`; without `from` and `to` it is the folder of the Electron version. `settle` → `{ paths }`.
///
/// `close`, `open`, `unlock`, `settle` and `go_back` may wait for the user, `take_over` and `go_back` for the disk: never on the thread of the windows.
pub fn call(op: &str, a: &Value, body: &[u8]) -> Result<(Value, Vec<u8>), Fault> {
    let path = |k: &str| a.get(k).and_then(Value::as_str).map(PathBuf::from).filter(|p| p.is_absolute()); let need = |k: &str| path(k).ok_or_else(|| Fault::new("EINVAL", format!("{k} is no whole path"))); let electron = |k: &str| path(k).or_else(take::electron_folder).ok_or_else(|| Fault::new("EINVAL", format!("{k} is no whole path")));
    let seal = || need("dir").map(|d| of(&d, a.get("name").and_then(Value::as_str))); let said = |r: std::io::Result<take::Report>| r.map(|r| (r.json(), vec![])).map_err(|e| Fault::new(if e.kind() == std::io::ErrorKind::StorageFull { "ENOSPC" } else { "EIO" }, e.to_string()));
    match op {
        "kind" => Ok((json!(system::store()), vec![])), "there" if path("dir").is_none() => Ok((json!(system::store() != "basic_text"), vec![])), "there" => Ok((json!(seal()?.available()), vec![])),
        "state" => Ok((json!({ "state": seal()?.state(), "store": system::store() }), vec![])), "unlock" => seal()?.unlock().map(|()| (json!({}), vec![])),
        "close" => seal()?.seal(body).map(|b| (json!({}), b)), "open" => seal()?.open(body).map(|b| (json!({}), b.to_vec())),
        "take_over" => { let (from, to) = (electron("from")?, need("dir")?); said(if a.get("again") == Some(&Value::Bool(true)) { take::take_over_again(&from, &to) } else { take::take_over(&from, &to) }) }
        "settle" => take::settle(&need("dir")?, &*seal()?).map(|n| (json!({ "paths": n }), vec![])), "go_back" => said(take::go_back(&need("dir")?, &electron("to")?, &*seal()?)),
        _ => Err(Fault::new("ENOSYS", format!("seal.{op}"))),
    }
}
