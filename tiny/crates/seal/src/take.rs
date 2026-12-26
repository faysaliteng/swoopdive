//! The folder of the Electron version, carried over to the Rust version, and back.
//!
//! The Rust version needs a folder of its own: only then does the old one stay as it was. Both are in one place (`…/SwoopDive` and a neighbour of it). Nothing here ever
//! changes or deletes something of the old folder, but for `go_back`, and that puts aside what it replaces.
//!
//! * Taken as it is: settings, keys, jobs with the history, memory, skills, voice, schedule, standby, watches, sounds, wallet, what was allowed, the journal, the log, pasted
//!   pictures, the voice models, on Windows the key in `Local State`, on the Mac the name the data is sealed under. Files with a name nobody here knows are taken too: they are of a
//!   newer version, or of the user. Folders with such a name stay, and stand in the report.
//! * Changed: only the places of pasted pictures in jobs.bin (`settle`), for which the key is needed.
//! * Left: what Chromium keeps for itself, the parts of an update of the Electron version, and half-written files (`*.new`); the whole one stands beside them.
//! * Broken: is taken as it is. The store of the app opens what it can, puts the rest aside as `*.unread` and says so (app/lib/store.js).
//! * Cut off (power, disk full, quit): everything is first copied into `<to>.taking` and compared with the old. Before that is whole, `to` has nothing, and the next start begins
//!   again; from then on the next start goes on with putting it in place.
//! * Not in either folder, so nothing happens to it: `~/.autobot` of the engine, with the passwords and the marks; both versions use the same.
use crate::{format::Secret, Fault, Seal};
use base64::{engine::general_purpose::STANDARD, Engine};
use serde_json::{json, Value};
use std::fs::{self, File};
use std::io::{self, ErrorKind, Read, Write};
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

const NOTE: &str = "taken-over.json";
const SEALED_AS: &str = "sealed-as.txt";
const JOBS: &str = "jobs.bin";
const LOCAL_STATE: &str = "Local State";
const PASTED: &str = "pasted";
const VOICE: &str = "voice"; // the models: large, and to be had again
/// One of these says that somebody has used the app with this folder.
const STATE: [&str; 11] = ["settings.json", "keys.bin", JOBS, "memory.bin", "skills.bin", "voice.bin", "schedule.bin", "standby.bin", "watch.bin", "sounds.bin", "wallet.json"];
/// What else is ours. Together with STATE this is what `go_back` replaces, or takes away where the new version has none any more.
const MORE: [&str; 6] = ["grants.json", "permissions.json", SEALED_AS, "journal", "log", PASTED];
/// Chromium's and Electron's own, in the folder of the app. Everything of them is made again.
const THEIRS: [&str; 44] = [
    "Cache", "Code Cache", "GPUCache", "DawnCache", "DawnGraphiteCache", "DawnWebGPUCache", "GrShaderCache", "ShaderCache", "GraphiteDawnCache", "Cookies", "Cookies-journal", "Local Storage", "Session Storage", "IndexedDB", "WebStorage", "Service Worker", "blob_storage",
    "databases", "File System", "Network", "Network Persistent State", "Partitions", "Preferences", "Secure Preferences", "TransportSecurity", "Trust Tokens", "Trust Tokens-journal", "Reporting and NEL", "Reporting and NEL-journal", "SharedStorage", "SharedStorage-wal", "Shared Dictionary", "Crashpad", "Crash Reports", "DIPS", "DIPS-wal", "DIPS-shm",
    "Dictionaries", "VideoDecodeStats", "SingletonLock", "SingletonCookie", "SingletonSocket", "lockfile", "update",
];

/// What was done. `how`: `fresh` (nothing there to take), `taken`, `already` (at an earlier start), `own` (this folder has a state of its own and was not touched),
/// `running` (the old version is running; nothing was done, ask for it to be quit), `back`.
#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub struct Report {
    pub how: &'static str,
    pub taken: Vec<String>,
    /// There, and not taken, because nobody here knows what it is.
    pub left: Vec<String>,
    /// Not to be read, with the reason. It is still in the old folder; the user should hear of it.
    pub problems: Vec<String>,
    /// The old version was used again after the taking over: ask the user, and `take_over_again` takes its state.
    pub old_used_since: bool,
    /// Where the state that was replaced is now.
    pub aside: Option<PathBuf>,
}
impl Report { pub fn json(&self) -> Value { json!({ "how": self.how, "taken": self.taken, "left": self.left, "problems": self.problems, "oldUsedSince": self.old_used_since, "aside": self.aside.as_ref().map(|p| p.to_string_lossy()) }) } }

/// The folder of the Electron version of this user (`app.getPath('userData')`).
pub fn electron_folder() -> Option<PathBuf> {
    let home = || std::env::var_os("HOME").map(PathBuf::from); let set = |k: &str| std::env::var_os(k).map(PathBuf::from).filter(|p| p.is_absolute());
    let base = if cfg!(target_os = "macos") { home()?.join("Library/Application Support") } else if cfg!(windows) { set("APPDATA")? } else { match set("XDG_CONFIG_HOME") { Some(p) => p, None => home()?.join(".config") } }; Some(base.join(crate::NAME)).filter(|p| p.is_absolute())
}

// ---- files ----

fn beside(p: &Path, end: &str) -> PathBuf { let mut n = p.file_name().unwrap_or_default().to_os_string(); n.push(end); p.with_file_name(n) }
/// On Windows a virus scanner or an indexer may hold a file for a moment.
fn patiently<T>(mut f: impl FnMut() -> io::Result<T>) -> io::Result<T> { let mut n = 0; loop { match f() { Err(e) if cfg!(windows) && n < 20 && matches!(e.raw_os_error(), Some(5 | 32 | 33)) => { n += 1; std::thread::sleep(Duration::from_millis(100)); } r => return r } } }
fn rename(a: &Path, b: &Path) -> io::Result<()> { patiently(|| fs::rename(a, b)) }
fn there(p: &Path) -> bool { fs::symlink_metadata(p).is_ok() }
fn folder(p: &Path) -> io::Result<()> { if p.is_dir() { return Ok(()); } fs::create_dir_all(p)?; #[cfg(unix)] { use std::os::unix::fs::PermissionsExt; fs::set_permissions(p, fs::Permissions::from_mode(0o700))?; } Ok(()) }
fn told(p: &Path, e: io::Error) -> io::Error { io::Error::new(e.kind(), format!("{}: {e}", p.file_name().unwrap_or_default().to_string_lossy())) }
fn now() -> u64 { SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0) }
/// Whole or not at all, and only for this user.
pub(crate) fn write(p: &Path, b: &[u8]) -> io::Result<()> {
    let new = beside(p, ".new"); let _ = fs::remove_file(&new); let mut o = fs::OpenOptions::new(); o.write(true).create_new(true); #[cfg(unix)] { use std::os::unix::fs::OpenOptionsExt; o.mode(0o600); }
    let done = o.open(&new).and_then(|mut f| f.write_all(b).and_then(|()| f.sync_all())).and_then(|()| rename(&new, p)); if done.is_err() { let _ = fs::remove_file(&new); } done
}
/// Puts it aside as `<name>.unread`, `<name>.unread.2` and so on: never over another one.
pub(crate) fn aside(p: &Path) -> io::Result<PathBuf> { let mut to = beside(p, ".unread"); let mut n = 1; while there(&to) { n += 1; to = beside(p, &format!(".unread.{n}")); } rename(p, &to)?; Ok(to) }
/// A free name for a whole folder that is put aside.
fn free(p: &Path, end: &str) -> PathBuf { let stamp = now() / 1000; let mut to = beside(p, &format!("{end}{stamp}")); let mut n = 1; while there(&to) { n += 1; to = beside(p, &format!("{end}{stamp}-{n}")); } to }

/// Which side was it?
enum Not { Read(io::Error), Written(io::Error) }
/// One file, compared with the old one after that. The system shares the content between the two where it can (APFS, btrfs), so this takes no room there.
fn copy_file(from: &Path, to: &Path) -> Result<(), Not> {
    let was = patiently(|| File::open(from)).and_then(|f| f.metadata()).map_err(Not::Read)?;
    if let Err(e) = patiently(|| fs::copy(from, to)) { let _ = fs::remove_file(to); return Err(match File::open(from).and_then(|mut f| io::copy(&mut f, &mut io::sink())) { Err(e) => Not::Read(e), Ok(_) => Not::Written(e) }); }
    let finish = || -> io::Result<bool> {
        #[cfg(unix)] { use std::os::unix::fs::PermissionsExt; fs::set_permissions(to, fs::Permissions::from_mode(was.permissions().mode() & 0o700 | 0o600))?; }
        let f = fs::OpenOptions::new().read(true).write(true).open(to)?; if let Ok(t) = was.modified() { let _ = f.set_modified(t); } f.sync_all()?; same(from, to)
    };
    match finish() { Ok(true) => Ok(()), Ok(false) => Err(Not::Written(io::Error::other("the copy is not like the original"))), Err(e) => Err(Not::Written(e)) }
}
fn same(a: &Path, b: &Path) -> io::Result<bool> {
    let (mut a, mut b) = (File::open(a)?, File::open(b)?); if a.metadata()?.len() != b.metadata()?.len() { return Ok(false); }
    let (mut x, mut y) = (vec![0u8; 1 << 18], vec![0u8; 1 << 18]); loop { let n = a.read(&mut x)?; if n == 0 { return Ok(true); } b.read_exact(&mut y[..n])?; if x[..n] != y[..n] { return Ok(false); } }
}
/// A file or a folder with everything in it. What cannot be read is told and left out; what cannot be written ends it.
fn copy(from: &Path, to: &Path, name: &str, problems: &mut Vec<String>, deep: u8) -> io::Result<()> {
    let mut unread = |n: &str, e: io::Error| problems.push(format!("{n}: {e}"));
    let m = match fs::metadata(from) { Ok(m) => m, Err(e) => { unread(name, e); return Ok(()); } };
    if m.is_dir() {
        if deep == 0 { unread(name, io::Error::other("too many folders in one another")); return Ok(()); } let all = match fs::read_dir(from) { Ok(r) => r, Err(e) => { unread(name, e); return Ok(()); } }; folder(to)?;
        for e in all { match e { Ok(e) => { let n = e.file_name(); let n = n.to_string_lossy(); if !n.ends_with(".new") { copy(&e.path(), &to.join(e.file_name()), &format!("{name}/{n}"), problems, deep - 1)?; } } Err(e) => problems.push(format!("{name}: {e}")) } } return Ok(());
    }
    if !m.is_file() { return Ok(()); } // a socket or a pipe
    match copy_file(from, to) { Ok(()) => Ok(()), Err(Not::Read(e)) => { unread(name, e); Ok(()) } Err(Not::Written(e)) => Err(told(from, e)) }
}
/// The models once more, without room for them: the same files under a second name. They are only ever replaced as a whole, so neither version can spoil them for the other.
fn link(from: &Path, to: &Path, deep: u8) -> io::Result<()> { if !from.is_dir() { return fs::hard_link(from, to); } if deep == 0 { return Err(io::Error::other("too deep")); } folder(to)?; for e in fs::read_dir(from)? { let e = e?; link(&e.path(), &to.join(e.file_name()), deep - 1)?; } Ok(()) }

// ---- what is there ----

fn names(dir: &Path) -> io::Result<Vec<String>> { let mut v: Vec<String> = fs::read_dir(dir)?.filter_map(|e| e.ok()?.file_name().into_string().ok()).collect(); v.sort(); Ok(v) }
fn used(dir: &Path) -> bool { STATE.iter().any(|n| there(&dir.join(n))) }
enum Kind { Take, Leave, Unknown }
fn kind(dir: &Path, n: &str) -> Kind {
    if STATE.contains(&n) || MORE.contains(&n) || n == VOICE || n == LOCAL_STATE && cfg!(windows) { return Kind::Take; }
    if n == NOTE || n == LOCAL_STATE || THEIRS.contains(&n) || n.starts_with('.') || n.ends_with(".new") || n.ends_with(".going") || n.starts_with("before-going-back-") { return Kind::Leave; } if dir.join(n).is_file() { Kind::Take } else { Kind::Unknown }
}
/// The youngest change of the state, to see later whether the old version was used again.
fn stand(dir: &Path) -> u64 { STATE.iter().filter_map(|n| fs::metadata(dir.join(n)).ok()?.modified().ok()?.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_millis() as u64).max().unwrap_or(0) }
fn note(dir: &Path) -> Option<Value> { serde_json::from_slice(&fs::read(dir.join(NOTE)).ok()?).ok().filter(Value::is_object) }
/// Is the Electron version running with this folder? By the sign Chromium itself goes by (chrome/browser/process_singleton_{posix,win}.cc).
#[cfg(unix)]
fn running(dir: &Path) -> bool { let s = dir.join("SingletonSocket"); std::os::unix::net::UnixStream::connect(&s).is_ok() || fs::read_link(&s).is_ok_and(|t| std::os::unix::net::UnixStream::connect(t).is_ok()) }
#[cfg(windows)]
fn running(dir: &Path) -> bool { matches!(fs::OpenOptions::new().write(true).open(dir.join("lockfile")), Err(e) if e.raw_os_error() == Some(32)) }

/// The real place, as Node's `realpath` writes it.
fn real(p: &Path) -> PathBuf { let r = fs::canonicalize(p).unwrap_or_else(|_| p.to_path_buf()); match r.to_str().and_then(|s| s.strip_prefix(r"\\?\")) { Some(s) if !s.starts_with("UNC") => PathBuf::from(s), _ => r } }

// ---- over ----

/// At every start of the Rust version, before anything else opens `to` (its web view, its log). `from`: the folder of the Electron version, which stays as it is.
/// After an error nothing of the state is in `to`, or not all of it, and the next start goes on: until then the app must not write its own state there.
pub fn take_over(from: &Path, to: &Path) -> io::Result<Report> {
    if real(from) == real(to) { return Ok(Report { how: if used(to) { "own" } else { "fresh" }, ..Default::default() }); }
    let to = &if there(to) { real(to) } else { to.to_path_buf() }; let stage = beside(to, ".taking");
    if stage.is_dir() { if let Some(n) = note(&stage) { return place(&stage, to, &n); } fs::remove_dir_all(&stage)?; } // not whole: only copies
    let back = note(to).is_some_and(|n| n["goneBack"].is_u64()); let mut r = Report::default();
    if (used(to) || note(to).is_some()) && !back { let n = note(to); r.how = if n.is_some() { "already" } else { "own" }; r.old_used_since = n.is_some_and(|n| n["stand"].as_u64().is_some_and(|s| stand(from) > s)); return Ok(r); }
    // Up to version 0.7 the app had another name. Whoever comes from there directly is not left out.
    let older = from.with_file_name("Deepdive"); let from = if used(from) || !used(&older) { from } else { &older }; if !used(from) { r.how = "fresh"; return Ok(r); }
    if running(from) { r.how = "running"; return Ok(r); }
    if back { let a = free(to, ".before-"); rename(to, &a)?; r.aside = Some(a); }
    let done = collect(from, &stage, &mut r).and_then(|()| {
        if !used(&stage) { return Err(io::Error::other(format!("nothing in the old folder can be read ({})", r.problems.join("; ")))); }
        if from == older && cfg!(target_os = "macos") && !there(&stage.join(SEALED_AS)) { write(&stage.join(SEALED_AS), b"Deepdive")?; }
        let n = json!({ "from": real(from).to_string_lossy(), "named": from.to_string_lossy(), "at": now(), "stand": stand(from), "pasted": there(&stage.join(PASTED)) && there(&stage.join(JOBS)), "taken": r.taken, "left": r.left, "problems": r.problems, "aside": r.aside.as_ref().map(|p| p.to_string_lossy()) });
        write(&stage.join(NOTE), n.to_string().as_bytes()).map(|()| n)
    });
    match done { Ok(n) => place(&stage, to, &n), Err(e) => { let _ = fs::remove_dir_all(&stage); if let Some(a) = r.aside { if !there(to) { rename(&a, to)?; } } Err(e) } }
}
fn collect(from: &Path, stage: &Path, r: &mut Report) -> io::Result<()> {
    folder(stage)?; let mut voice = false;
    for n in names(from)? { match kind(from, &n) { Kind::Leave => {} Kind::Unknown => r.left.push(n), Kind::Take if n == VOICE => voice = true, Kind::Take => { copy(&from.join(&n), &stage.join(&n), &n, &mut r.problems, 8)?; if there(&stage.join(&n)) { r.taken.push(n); } } } }
    if voice { // last: when there is no room for it, everything else is there already
        let (a, b) = (from.join(VOICE), stage.join(VOICE)); let mut p = vec![]; let mut done = copy(&a, &b, VOICE, &mut p, 8); if done.is_err() { let _ = fs::remove_dir_all(&b); p.clear(); done = link(&a, &b, 8); }
        r.problems.append(&mut p); match done { Ok(()) => r.taken.push(VOICE.into()), Err(e) => { let _ = fs::remove_dir_all(&b); r.problems.push(format!("{VOICE}: {e}")); } }
    }
    Ok(())
}
/// Everything is in `stage`, whole. Piece by piece it goes to its place, the note at last; where that was cut off, the next start goes on.
fn place(stage: &Path, to: &Path, n: &Value) -> io::Result<Report> {
    folder(to)?; for f in names(stage)?.iter().filter(|f| *f != NOTE) { settle_in(&stage.join(f), &to.join(f))?; }
    let _ = fs::remove_file(to.join(NOTE)); rename(&stage.join(NOTE), &to.join(NOTE))?; let _ = fs::remove_dir_all(stage);
    let list = |k: &str| n[k].as_array().into_iter().flatten().filter_map(|v| v.as_str().map(String::from)).collect(); Ok(Report { how: "taken", taken: list("taken"), left: list("left"), problems: list("problems"), old_used_since: false, aside: n["aside"].as_str().map(PathBuf::from) })
}
fn settle_in(a: &Path, b: &Path) -> io::Result<()> { if a.is_dir() && b.is_dir() { for n in names(a)? { settle_in(&a.join(&n), &b.join(&n))?; } return Ok(()); } if there(b) { aside(b)?; } rename(a, b) }

/// The user wants the state of the old version once more, instead of the one here. That one is put aside as a whole.
pub fn take_over_again(from: &Path, to: &Path) -> io::Result<Report> {
    if real(from) == real(to) || !used(from) { return take_over(from, to); } if running(from) { return Ok(Report { how: "running", ..Default::default() }); } let to = &real(to); if !there(to) { return take_over(from, to); }
    let a = free(to, ".before-"); rename(to, &a)?; match take_over(from, to) { Ok(mut r) => { r.aside = Some(a); Ok(r) } Err(e) => { if !there(to) { rename(&a, to)?; } Err(e) } }
}

// ---- the pasted pictures ----

/// The jobs name pasted pictures by their whole place. `text` is the opened jobs.bin; the places in `old` become places in `new`.
fn repoint(text: &str, old: &[PathBuf], new: &Path) -> (String, usize) {
    let mark = |d: &Path| { let mut s = d.join(PASTED).to_string_lossy().into_owned(); s.push(std::path::MAIN_SEPARATOR); let q = Value::String(s).to_string(); format!("\"path\":{}", &q[..q.len() - 1]) }; let to = mark(new); let (mut t, mut n) = (text.to_owned(), 0);
    let mut seen = vec![]; for o in old { let m = mark(o); if m != to && !seen.contains(&m) { n += t.matches(&m).count(); t = t.replace(&m, &to); seen.push(m); } } (t, n)
}
/// jobs.bin in `file`, pointed elsewhere and sealed again; nothing when there is nothing to change.
fn repointed(file: &Path, old: &[PathBuf], new: &Path, seal: &Seal) -> Result<Option<(Vec<u8>, usize)>, Fault> {
    let bad = || Fault::new("broken", "the saved jobs cannot be read"); let b = fs::read(file).map_err(|_| bad())?; let sealed = STANDARD.decode(b.trim_ascii()).map_err(|_| bad())?; let open: Secret = seal.open(&sealed)?;
    let (t, n) = repoint(std::str::from_utf8(&open).map_err(|_| bad())?, old, new); let t = Secret::new(t.into_bytes()); if n == 0 { return Ok(None); } Ok(Some((STANDARD.encode(seal.seal(&t)?).into_bytes(), n)))
}
/// After `take_over` and before the app reads its jobs: the pasted pictures are now found here. Needs the key, so the system may ask the user. Says how many places it changed.
/// Without the key it stays open and is done the next time; the pictures in the old folder are there until then.
pub fn settle(to: &Path, seal: &Seal) -> Result<usize, Fault> {
    // The old version wrote the places as the system named the folder, which may lead over a link.
    let Some(mut n) = note(to).filter(|n| n["pasted"] == true) else { return Ok(0) }; let place = |k: &str| n[k].as_str().filter(|s| !s.is_empty()).map(PathBuf::from); let mut olds: Vec<PathBuf> = ["from", "named"].into_iter().filter_map(place).collect(); olds.extend(place("from").map(|p| real(&p))); let to = &real(to); let file = to.join(JOBS);
    let io = |e: io::Error| Fault::new(if e.kind() == ErrorKind::StorageFull { "ENOSPC" } else { "EIO" }, e.to_string());
    let done = match repointed(&file, &olds, to, seal) { Ok(Some((b, n))) => { write(&file, &b).map_err(io)?; n } Ok(None) => 0, Err(f) if matches!(f.code, "broken" | "not_sealed") => 0, Err(f) => return Err(f) }; // broken: the app puts it aside and says so
    n["pasted"] = json!(false); write(&to.join(NOTE), n.to_string().as_bytes()).map_err(io)?; Ok(done)
}

// ---- and back ----

/// Gives the state of `new` (the Rust version) to `old` (the Electron version), which goes on with it. What stood there is afterwards in `old/before-going-back-…`. Cut off, it can
/// be done again. The app must have stopped writing, and it quits after this; `new` stays as it is, and a later `take_over` puts it aside and takes the old one's state again.
pub fn go_back(new: &Path, old: &Path, seal: &Seal) -> io::Result<Report> {
    let (new, mut r) = (&real(new), Report { how: "back", ..Default::default() }); if *new == real(old) || !used(new) { r.how = "own"; return Ok(r); } if running(old) { r.how = "running"; return Ok(r); }
    folder(old)?; let old = &real(old); let keep = free(&old.join("before-going-back"), "-"); let mut all: Vec<String> = names(new)?.into_iter().filter(|n| !matches!(n.as_str(), VOICE | LOCAL_STATE) && matches!(kind(new, n), Kind::Take)).collect();
    // First everything beside its place, so that a full disk changes nothing.
    let result = (|| { for n in &all {
        let to = old.join(format!("{n}.going")); wipe(&to)?; let mut p = vec![]; copy(&new.join(n), &to, n, &mut p, 8)?; if !p.is_empty() { return Err(io::Error::other(p.join("; "))); } // here nothing may be missing
        if n == JOBS { match repointed(&new.join(n), std::slice::from_ref(new), old, seal) { Ok(Some((b, _))) => write(&to, &b)?, Ok(None) => {} Err(f) => r.problems.push(format!("{n}: {}", f.message)) } }
    } key_back(new, old, &keep) })();
    if let Err(e) = result { for n in &all { let _ = wipe(&old.join(format!("{n}.going"))); } return Err(e); }
    folder(&keep)?; r.taken = all.clone(); for n in STATE.iter().chain(&MORE) { if there(&old.join(n)) && !all.iter().any(|a| a == n) { all.push(n.to_string()); } } // what the user has deleted in the new version does not come back
    for n in &all { let (at, going) = (old.join(n), old.join(format!("{n}.going"))); if there(&at) { rename(&at, &keep.join(n))?; } if there(&going) { rename(&going, &at)?; } }
    if new.join(VOICE).is_dir() { if let Err(e) = missing(&new.join(VOICE), &old.join(VOICE), 8) { r.problems.push(format!("{VOICE}: {e}")); } }
    let mut n = note(new).unwrap_or_else(|| json!({})); n["goneBack"] = json!(now()); write(&new.join(NOTE), n.to_string().as_bytes())?; r.aside = Some(keep); Ok(r)
}
fn wipe(p: &Path) -> io::Result<()> { match fs::symlink_metadata(p) { Err(_) => Ok(()), Ok(m) if m.is_dir() => fs::remove_dir_all(p), Ok(_) => fs::remove_file(p) } }
/// Models the old version does not have yet.
fn missing(a: &Path, b: &Path, deep: u8) -> io::Result<()> { if !a.is_dir() { if there(b) { return Ok(()); } return copy_file(a, b).or_else(|_| fs::hard_link(a, b)); } if deep == 0 { return Ok(()); } folder(b)?; for n in names(a)?.iter().filter(|n| !n.ends_with(".new")) { missing(&a.join(n), &b.join(n), deep - 1)?; } Ok(()) }
/// On Windows the key is in the folder. When the new version has made another one, the old one gets it; the rest of its file stays.
fn key_back(new: &Path, old: &Path, keep: &Path) -> io::Result<()> {
    let read = |d: &Path| fs::read(d.join(LOCAL_STATE)).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()).filter(Value::is_object); let Some(n) = read(new) else { return Ok(()) }; let mut o = read(old).unwrap_or_else(|| json!({}));
    if !cfg!(windows) || n["os_crypt"]["encrypted_key"].is_null() || n["os_crypt"]["encrypted_key"] == o["os_crypt"]["encrypted_key"] { return Ok(()); } folder(keep)?; if there(&old.join(LOCAL_STATE)) { fs::copy(old.join(LOCAL_STATE), keep.join(LOCAL_STATE))?; } o["os_crypt"] = n["os_crypt"].clone(); write(&old.join(LOCAL_STATE), o.to_string().as_bytes())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_pasted_places_change() {
        let s = std::path::MAIN_SEPARATOR; let old = PathBuf::from(format!("{s}a \"q\"{s}SwoopDive")); let new = PathBuf::from(format!("{s}b{s}Neu ü")); let p = |d: &Path, r: &str| Value::String(format!("{}{s}{r}", d.display())).to_string();
        let t = format!("{{\"past\":[{{\"text\":{0},\"files\":[{{\"path\":{0},\"n\":1.50}},{{\"path\":{1}}}]}}]}}", p(&old, &format!("pasted{s}1{s}x.png")), p(&old, "pastedelse"));
        let (r, n) = repoint(&t, &[old.clone(), old.clone()], &new); assert_eq!(n, 1); assert_eq!(r, format!("{{\"past\":[{{\"text\":{0},\"files\":[{{\"path\":{2},\"n\":1.50}},{{\"path\":{1}}}]}}]}}", p(&old, &format!("pasted{s}1{s}x.png")), p(&old, "pastedelse"), p(&new, &format!("pasted{s}1{s}x.png")))); assert_eq!(repoint(&r, &[old], &new).1, 0);
    }
}
