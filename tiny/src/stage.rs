//! What only a build for tests has (feature `trial`): it can lie in a package like the real app (tiny/pack/build.sh apart), and however it is started, it must not reach what belongs to the user.
//! - With SWOOPDIVE_APP_DATA, or without any word, it is a run from source: its folder is that one, or one for tests, and it seals nothing.
//! - With a `stage.json` beside the app, {"home": <folder>, "env": {…}, "releases": <folder>, "hand": <file>}, it takes itself for the real one, installed by a user who has that home: it takes over the folder of the
//!   version with Electron, opens the Keychain of that home, updates itself from the packages in `releases`. A file and not the environment, because the updater and macOS start it again without one.
use crate::wire::{text, yes, Answer, Fault};
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::sync::{Arc, OnceLock};
use sha2::{Digest, Sha256};
use swoopdive_update::{release, system, updates::{Ask, Body, Cut, Reply, Wait}};

/// By these words tiny/pack knows such a program, and never makes a package of it that goes out.
#[used] static MARK: [u8; 41] = *b"swoopdive: a build for tests, not to ship";

pub fn at() -> Option<&'static Value> {
    static S: OnceLock<Option<Value>> = OnceLock::new(); S.get_or_init(|| { let exe = std::env::current_exe().ok()?.canonicalize().ok()?; let dir = exe.parent()?; let beside = if dir.ends_with("Contents/MacOS") { dir.ancestors().nth(3)? } else { dir.parent()? }; let v: Value = serde_json::from_str(&std::fs::read_to_string(beside.join("stage.json")).ok()?).ok()?; Path::new(text(&v, "home")).is_dir().then_some(v) }).as_ref()
}
pub fn on() -> bool { at().is_some() }
/// A file of the test that runs inside the engine, after the app.
pub fn hand() -> Option<String> { let h = text(at()?, "hand"); (!h.is_empty()).then(|| h.to_string()) }

/// The first of all, while there is only one thread.
pub fn begin(data: impl Fn() -> PathBuf) {
    let Some(s) = at() else { let d = data(); for (k, v) in [("SWOOPDIVE_APP_DATA", d.clone()), ("AUTOBOT_HOME", d.join("autobot")), ("SWOOPDIVE_CLAUDE_CONFIG", d.join("claude.json"))] { if std::env::var_os(k).is_none() { std::env::set_var(k, v); } } return };
    let home = text(s, "home"); for k in ["SWOOPDIVE_APP_DATA", "AUTOBOT_HOME", "SWOOPDIVE_CLAUDE_CONFIG", "XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_CACHE_HOME"] { std::env::remove_var(k); } for k in ["HOME", "CFFIXED_USER_HOME"] { std::env::set_var(k, home); } if cfg!(windows) { std::env::set_var("APPDATA", Path::new(home).join("AppData").join("Roaming")); }
    for (k, v) in s["env"].as_object().into_iter().flatten() { std::env::set_var(k, v.as_str().unwrap_or_default()); }
    #[cfg(target_os = "macos")] if let Err(why) = keychain(Path::new(home)) { eprintln!("stage: {why}"); std::process::exit(9); }
}
/// Only the Keychain of that home, and never a question to whoever sits there.
#[cfg(target_os = "macos")]
fn keychain(home: &Path) -> Result<(), String> {
    use std::ffi::{c_char, c_void}; #[link(name = "Security", kind = "framework")] extern "C" { fn SecKeychainSetUserInteractionAllowed(on: u8) -> i32; fn SecKeychainCopyDefault(k: *mut *const c_void) -> i32; fn SecKeychainGetPath(k: *const c_void, n: *mut u32, p: *mut c_char) -> i32; }
    let mut k = std::ptr::null(); let mut b = vec![0u8; 4096]; let mut n = b.len() as u32;
    // SAFETY: plain calls with places of our own; the keychain is kept until the end of the program.
    let r = unsafe { let r = SecKeychainSetUserInteractionAllowed(0); if r != 0 { return Err(format!("macOS does not keep its questions back ({r})")); } let r = SecKeychainCopyDefault(&mut k); if r == 0 { SecKeychainGetPath(k, &mut n, b.as_mut_ptr().cast()) } else { r } };
    let is = PathBuf::from(String::from_utf8_lossy(&b[..n as usize]).into_owned()); let real = |p: &Path| p.canonicalize().unwrap_or_else(|_| p.into()); if r != 0 || !real(&is).starts_with(real(home)) { return Err(format!("the Keychain is not that of the made-up home ({r}, {})", is.display())); } Ok(())
}
/// Versions that fail in a certain way, to see that the one before them comes back: `SWOOPDIVE_STAGE_ENDS`, `SWOOPDIVE_STAGE_HANGS` name the version.
pub fn faults(version: &str) { let is = |k: &str| on() && std::env::var(k).is_ok_and(|v| v == version); if is("SWOOPDIVE_STAGE_ENDS") { std::process::exit(3); } if is("SWOOPDIVE_STAGE_HANGS") { loop { std::thread::sleep(std::time::Duration::from_secs(60)); } } }
/// The start at login is written down and not told to the system, except where SWOOPDIVE_STAGE_LOGIN says so (a machine that is thrown away).
pub fn login(op: &str, a: &Value) -> Option<Answer> {
    let f = Path::new(text(at()?, "home")).join("login.json"); if std::env::var_os("SWOOPDIVE_STAGE_LOGIN").is_some() || !matches!(op, "login" | "loginIs") { return None; } if op == "login" { return Some(std::fs::write(&f, a.to_string()).map(|()| (json!(true), vec![])).map_err(|e| Fault::new("EIO", e.to_string()))); }
    Some(Ok((json!(std::fs::read_to_string(&f).ok().and_then(|t| serde_json::from_str::<Value>(&t).ok()).is_some_and(|v| yes(&v, "on"))), vec![])))
}

fn sum(b: &[u8]) -> String { system::hex(Sha256::digest(b)) }
/// GitHub, played by a folder with packages in it: the newest version there is the newest release.
struct Folder(PathBuf);
pub fn releases() -> Option<Arc<dyn Ask>> { let d = text(at()?, "releases"); (!d.is_empty()).then(|| Arc::new(Folder(d.into())) as Arc<dyn Ask>) }
struct Whole(Option<Vec<u8>>);
impl Body for Whole { fn next(&mut self, w: &Wait) -> Result<Option<Vec<u8>>, Cut> { if (w.stopped)() { return Err(Cut::Stopped); } Ok(self.0.take()) } }
impl Ask for Folder {
    fn ask(&self, url: &str, _: &[(&str, String)], _: &Wait) -> Result<Reply, Cut> {
        let number = |v: &str| v.split('.').filter_map(|n| n.parse::<u64>().ok()).collect::<Vec<_>>(); let names: Vec<String> = std::fs::read_dir(&self.0).map_err(|_| Cut::Gone)?.flatten().map(|e| e.file_name().to_string_lossy().into_owned()).filter(|n| n.starts_with("SwoopDive-")).collect();
        let v = names.iter().filter_map(|n| n.split('-').nth(1)).max_by_key(|v| number(v)).unwrap_or("0.0.0").to_string(); let mine: Vec<(String, Vec<u8>)> = names.into_iter().filter(|n| n.split('-').nth(1) == Some(&v)).filter_map(|n| { let b = std::fs::read(self.0.join(&n)).ok()?; Some((n, b)) }).collect();
        let sums = mine.iter().map(|(n, b)| format!("{}  {n}\n", sum(b))).collect::<String>(); let base = format!("{}v{v}/", release::FILES); let say = |status, b: Vec<u8>| Ok(Reply { status, headers: vec![("content-length".into(), b.len().to_string())], body: Box::new(Whole(Some(b))) });
        if url == release::LATEST { let one = |n: &str, b: &[u8]| json!({ "name": n, "size": b.len(), "browser_download_url": format!("{base}{n}"), "digest": format!("sha256:{}", sum(b)) }); let all: Vec<Value> = mine.iter().map(|(n, b)| one(n, b)).chain([one("SHA256SUMS.txt", sums.as_bytes())]).collect(); return say(200, json!({ "tag_name": format!("v{v}"), "draft": false, "prerelease": false, "published_at": "2027-01-02T10:00:00Z", "body": "- From a folder", "assets": all }).to_string().into_bytes()); }
        match url.strip_prefix(&base) { Some("SHA256SUMS.txt") => say(200, sums.into_bytes()), Some(n) => match mine.into_iter().find(|x| x.0 == n) { Some((_, b)) => say(200, b), None => say(404, vec![]) }, None => say(404, vec![]) }
    }
}
