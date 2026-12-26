//! Puts a new version in the place of the one that runs. The file has been checked already (updates.rs); here the app inside it is looked at, and then, by system:
//! - Mac: the new app is copied out of the disk image and laid beside the old one, still while SwoopDive runs, so that whatever fails there is told in its window. Then SwoopDive ends, and
//!   a small shell script (swap.sh) changes the two and opens the new one. When a step fails, or the new one does not start, the old one is put back and opened.
//! - Linux: an AppImage is one file; swap-image.sh changes it in the same way. A .deb is laid into the Downloads, with the line that installs it.
//! - Windows: the installer is started. It lays the old version aside, watches the new one start, and puts the old one back when it does not (setup.rs).
//! - Where SwoopDive may not write, the file is laid into the Downloads and shown, with a sentence that says what to do.
//!
//! `settle()` belongs to the start of the app: it tells whoever watches that the new version runs, clears away what is left, and says what became of the update.
//! The files in the folder `update`, and what is in them, are the same as with Electron: `swap.json`, `started`, `result`.
use crate::mac::{self, Run};
use crate::system::{self, writable};
use crate::Fault;
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Duration;

pub const SCRIPT: &str = include_str!("swap.sh");
pub const IMAGE_SCRIPT: &str = include_str!("swap-image.sh");
const RECORD: &str = "swap.json";
const UNTOUCHED: &str = "Your SwoopDive is as it was.";

/// What the user reads when the old version is there again.
pub fn why(word: &str) -> &'static str {
    match word {
        "running" => "SwoopDive did not close in time.", "gone" => "The new version had been taken away.", "aside" => if cfg!(windows) { "A program still held the files of the old version." } else { "macOS did not let SwoopDive change its own app. Look in System Settings, Privacy & Security, App Management, whether SwoopDive is turned on there." },
        "place" => "The new version could not be put in its place.", "open" => "macOS did not open the new version.", "start" => "The new version did not start.", "webview" => "Windows is missing a part that the new version needs, Microsoft’s WebView2, and it could not be fetched.", _ => "The installation was not finished.",
    }
}

/// What `go` needs.
#[derive(Debug, Clone, PartialEq, Default)]
pub struct Made { pub to: String, pub fresh: PathBuf, pub old: PathBuf, pub file: PathBuf, pub sha256: String }
/// The last step is the user's: a sentence, the file, and on Linux the line that installs it.
#[derive(Debug, Clone, PartialEq)]
pub struct Hand { pub text: String, pub file: PathBuf, pub line: Option<String> }
#[derive(Debug, Clone, PartialEq)]
pub enum Prepared { Made(Made), Hand(Hand) }
/// What became of the update before this start.
#[derive(Debug, Clone, PartialEq)]
pub struct Came { pub good: bool, pub from: String, pub to: String, pub text: String }
impl Came { pub fn json(&self) -> Value { json!({ "good": self.good, "from": self.from, "to": self.to, "text": self.text }) } }
#[derive(Debug, Clone, PartialEq)]
pub struct Want { pub version: String, pub name: String, pub sha256: String }

/// What the looking and fetching (updates.rs) needs of this part.
pub trait Put: Send + Sync {
    fn image(&self) -> bool;
    fn prepare(&self, file: &Path, x: &Want) -> Result<Prepared, Fault>;
    fn go(&self, made: &Made) -> Result<(), Fault>;
    fn leave(&self, made: &Made);
}

/// Is there an update to this version, and somebody who waits in this folder (`update` in the app's data) for its word?
pub fn awaited(dir: &Path, version: &str) -> bool { fs::read(dir.join(RECORD)).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()).is_some_and(|r| r["step"] == "swap" && r["to"] == version) }
/// The word for the version that put this one in, where that one has its data in another folder (the one with Electron). Its note is done with then: a user who goes back to it one day is not to read that the update failed.
pub fn say(dir: &Path, version: &str) { if awaited(dir, version) { let _ = private(&dir.join("started"), &format!("{version}\n")); let _ = fs::remove_file(dir.join(RECORD)); } }
/// For a version whose word is awaited. Whoever put it in waits 40 seconds, and then puts the old one back only when this one does not run any more: one that hangs stays, and the versions that are out do it
/// like that too. So it ends itself when it is not `up` after `most`, which has to be less than those 40 seconds, and the old one is back.
pub fn end_unless(up: impl Fn() -> bool + Send + 'static, most: Duration) { std::thread::spawn(move || { std::thread::sleep(most); if !up() { eprintln!("this version did not come up in {} s, and ends for the one before it", most.as_secs()); std::process::exit(1); } }); }

type Launch = dyn Fn(&mut Command) -> std::io::Result<()> + Send + Sync;
pub struct Setup {
    /// The folder of the updates in the app's data, `update`; only files with the names below are touched in it.
    pub dir: PathBuf,
    /// The version that runs.
    pub version: String,
    pub platform: String,
    pub exec: PathBuf,
    /// The command line, without the program's own name: an AppImage is started again with it.
    pub args: Vec<String>,
    /// The file of the AppImage (APPIMAGE), or None.
    pub image: Option<PathBuf>,
    /// The version of macOS.
    pub system: String,
    pub id: String,
    pub opener: String,
    /// How many seconds the new version has to say that it runs.
    pub wait: u32,
    pub pid: u32,
    /// Ends the app. It must come back at once; the app ends after that.
    pub quit: Box<dyn Fn() + Send + Sync>,
    /// The user's folder for downloads, and showing a file there.
    pub downloads: Box<dyn Fn() -> PathBuf + Send + Sync>,
    pub show: Box<dyn Fn(&Path) + Send + Sync>,
    pub run: Box<Run>,
    pub launch: Box<Launch>,
}
impl Setup {
    /// For the program that runs. `dir` is the app's data folder; `update` in it is ours.
    pub fn new(dir: &Path, version: &str, quit: impl Fn() + Send + Sync + 'static, downloads: impl Fn() -> PathBuf + Send + Sync + 'static, show: impl Fn(&Path) + Send + Sync + 'static) -> Self {
        Setup {
            dir: dir.join("update"), version: version.into(), platform: system::platform().into(), exec: std::env::current_exe().unwrap_or_default(), args: std::env::args().skip(1).collect(),
            image: if cfg!(target_os = "linux") { std::env::var_os("APPIMAGE").filter(|v| !v.is_empty()).map(PathBuf::from) } else { None }, system: mac::system(), id: crate::OWN.into(), opener: "/usr/bin/open".into(), wait: 40, pid: std::process::id(),
            quit: Box::new(quit), downloads: Box::new(downloads), show: Box::new(show), run: Box::new(system::run), launch: Box::new(|c| c.spawn().map(|_| ())),
        }
    }
}

pub struct Swap { s: Setup, app: Option<PathBuf>, home: Option<PathBuf> }

fn said(text: impl Into<String>) -> Fault { Fault::said(text) }
/// `.SwoopDive-<version>-<8 letters>.new` or `.old`: a name that only this file gives.
fn own_name(n: &str) -> bool {
    let Some(r) = n.strip_prefix(".SwoopDive-") else { return false }; let Some(r) = r.strip_suffix(".new").or_else(|| r.strip_suffix(".old")) else { return false };
    let Some((v, m)) = r.rsplit_once('-') else { return false }; let p: Vec<_> = v.split('.').collect(); p.len() == 3 && p.iter().all(|x| !x.is_empty() && x.bytes().all(|b| b.is_ascii_digit())) && m.len() == 8 && m.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}
fn remove(p: &Path) -> std::io::Result<()> { match fs::symlink_metadata(p) { Ok(m) if m.is_dir() => fs::remove_dir_all(p), Ok(_) => fs::remove_file(p), Err(e) => Err(e) } }
fn quoted(p: &Path) -> String { format!("'{}'", p.to_string_lossy().replace('\'', "'\\''")) }

impl Swap {
    pub fn new(s: Setup) -> Self {
        let app = if s.platform == "darwin" { mac::app_of(&s.exec) } else { None }; let home = app.as_ref().or(s.image.as_ref()).and_then(|t| t.parent()).map(Path::to_path_buf); Swap { s, app, home }
    }
    fn at(&self, f: &str) -> PathBuf { self.s.dir.join(f) }
    /// Beside the app, and with a name of ours: nothing else is ever deleted there.
    fn ours(&self, p: &Path) -> bool { self.home.as_deref().is_some_and(|h| p.parent().is_some_and(|d| d.as_os_str() == h.as_os_str())) && p.file_name().is_some_and(|n| own_name(&n.to_string_lossy())) }
    fn clear(&self, p: &Path) { if self.ours(p) { let _ = remove(p); } }
    fn folder(&self) -> std::io::Result<()> { let mut b = fs::DirBuilder::new(); b.recursive(true); #[cfg(unix)] { use std::os::unix::fs::DirBuilderExt; b.mode(0o700); } b.create(&self.s.dir) }
    fn write(&self, step: &str, m: &Made) -> std::io::Result<()> {
        self.folder()?; let mut r = json!({ "step": step, "from": self.s.version, "to": m.to }); if !m.fresh.as_os_str().is_empty() { r["fresh"] = json!(m.fresh.to_string_lossy()); r["old"] = json!(m.old.to_string_lossy()); } private(&self.at(RECORD), &r.to_string())
    }
    fn forget(&self) { for f in [RECORD, "result"] { let _ = fs::remove_file(self.at(f)); } }
    fn names(&self, to: &str) -> (PathBuf, PathBuf) { let mark = format!(".SwoopDive-{to}-{}", system::mark()); let h = self.home.clone().unwrap_or_default(); (h.join(format!("{mark}.new")), h.join(format!("{mark}.old"))) }

    /// SwoopDive cannot do it by itself: the file goes to the user's downloads and is shown there.
    fn by_hand(&self, file: &Path, name: &str, text: &str, line: bool) -> Result<Prepared, Fault> {
        let folder = (self.s.downloads)(); fs::create_dir_all(&folder)?; let (stem, ext) = name.rsplit_once('.').unwrap_or((name, ""));
        for i in 1..100 {
            let to = folder.join(if i == 1 { name.to_string() } else { format!("{stem} ({i}).{ext}") });
            let mut out = match fs::OpenOptions::new().write(true).create_new(true).open(&to) { Ok(f) => f, Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue, Err(e) => return Err(e.into()) };
            if let Err(e) = fs::File::open(file).and_then(|mut f| std::io::copy(&mut f, &mut out)) { drop(out); let _ = fs::remove_file(&to); return Err(e.into()); }
            (self.s.show)(&to); return Ok(Prepared::Hand(Hand { text: text.into(), line: line.then(|| format!("sudo apt install {}", quoted(&to))), file: to }));
        }
        Err(said(format!("There are too many files named {name} in your Downloads. {UNTOUCHED}")))
    }

    /// Is this SwoopDive, in that version, whole, from the same maker, and does it run on this macOS?
    fn right(&self, folder: &Path, to: &str, team: &str) -> Result<(), Fault> {
        let a = mac::about(folder, &self.s.run); if a.id != self.s.id || a.version != to { return Err(said(format!("What is in the download is not SwoopDive {to}, so it was not used. {UNTOUCHED}"))); }
        if !a.needs.is_empty() && !self.s.system.is_empty() && !mac::enough(&self.s.system, &a.needs) { return Err(said(format!("SwoopDive {to} needs macOS {} or later. {UNTOUCHED}", a.needs))); }
        if !mac::whole(folder, &self.s.run) { return Err(said(format!("The app in the download is damaged, so it was not used. {UNTOUCHED}"))); }
        if !team.is_empty() && !mac::by(folder, team, &self.s.run) { return Err(said(format!("The app in the download is not signed by the maker of your SwoopDive, so it was not used. {UNTOUCHED}"))); } Ok(())
    }
    fn from_disk(&self, file: &Path, x: &Want) -> Result<Prepared, Fault> {
        let to = &x.version; let ready = self.app.as_ref().zip(self.home.as_ref()).filter(|(a, h)| !a.to_string_lossy().contains("/AppTranslocation/") && writable(h) && writable(a));
        let Some((app, _)) = ready else { return self.by_hand(file, &x.name, "SwoopDive may not write in the folder it is in, so the last step is yours. The new version is in your Downloads: quit SwoopDive, open that file, and drag SwoopDive into Applications.", false) };
        let team = mac::team(app, &self.s.run); let (fresh, old) = self.names(to); self.folder()?; let disk = self.at(&format!("disk-{}", system::mark())); fs::create_dir(&disk)?; let made = Made { to: to.clone(), fresh, old, ..Default::default() }; let mut open = false;
        let mut go = || -> Result<(), Fault> {
            if !self.attach(file, &disk) { return Err(said(format!("The disk image could not be opened. {UNTOUCHED}"))); } open = true;
            let apps: Vec<PathBuf> = fs::read_dir(&disk)?.filter_map(|e| e.ok()).map(|e| e.path()).filter(|p| p.extension().is_some_and(|e| e == "app")).collect();
            if apps.len() != 1 || !fs::symlink_metadata(&apps[0])?.is_dir() { return Err(said(format!("What is in the download is not SwoopDive {to}, so it was not used. {UNTOUCHED}"))); } self.right(&apps[0], to, &team)?;
            self.write("copy", &made)?; let c = (self.s.run)("/usr/bin/ditto", &[&apps[0].to_string_lossy(), &made.fresh.to_string_lossy()], Duration::from_secs(600));
            if !c.ok { let why: String = c.err.trim().lines().last().unwrap_or("").chars().take(160).collect(); return Err(said(format!("The new version could not be copied: {}. {UNTOUCHED}", if why.is_empty() { "macOS did not say why" } else { &why }))); } self.right(&made.fresh, to, &team)
        };
        let r = go(); if r.is_err() { self.clear(&made.fresh); self.forget(); } if open { self.detach(&disk); } let _ = fs::remove_dir(&disk); r.map(|_| Prepared::Made(made))
    }
    /// macOS 27 says of `hdiutil attach` that it will go, and names `diskutil image`; older ones have only the first.
    fn attach(&self, file: &Path, disk: &Path) -> bool {
        let (f, d) = (file.to_string_lossy(), disk.to_string_lossy()); let most = Duration::from_secs(180); (self.s.run)("/usr/bin/hdiutil", &["attach", &f, "-readonly", "-nobrowse", "-noautoopen", "-mountpoint", &d], most).ok
            || (!Path::new("/usr/bin/hdiutil").exists() && (self.s.run)("/usr/sbin/diskutil", &["image", "attach", "--readOnly", "--mountOptions", "nobrowse", "--mountPoint", &d, &f], most).ok)
    }
    fn detach(&self, disk: &Path) { let d = disk.to_string_lossy(); let most = Duration::from_secs(60); let go = |c: &str, a: &[&str]| (self.s.run)(c, a, most).ok; if !go("/usr/bin/hdiutil", &["detach", &d]) && !go("/usr/bin/hdiutil", &["detach", &d, "-force"]) { go("/usr/sbin/diskutil", &["eject", &d]); } }

    fn from_image(&self, image: &Path, file: &Path, x: &Want) -> Result<Prepared, Fault> {
        if !image.is_absolute() || !self.home.as_deref().is_some_and(writable) || !writable(image) { return self.by_hand(file, &x.name, "SwoopDive may not write in the folder it is in, so the last step is yours. The new version is in your Downloads: make it executable and start it instead of the old one.", false); }
        let (fresh, old) = self.names(&x.version); let made = Made { to: x.version.clone(), fresh, old, ..Default::default() }; self.write("copy", &made)?;
        let go = || -> Result<(), Fault> {
            let mut out = fs::OpenOptions::new().write(true).create_new(true).open(&made.fresh)?; std::io::copy(&mut fs::File::open(file)?, &mut out)?; out.sync_all()?; drop(out);
            #[cfg(unix)] { use std::os::unix::fs::PermissionsExt; fs::set_permissions(&made.fresh, fs::Permissions::from_mode((fs::metadata(image)?.permissions().mode() & 0o777) | 0o100))?; }
            if system::sha256(&made.fresh)? != x.sha256 { return Err(said(format!("The new version could not be copied. {UNTOUCHED}"))); } Ok(())
        };
        match go() { Ok(()) => Ok(Prepared::Made(made)), Err(e) => { self.clear(&made.fresh); self.forget(); Err(e) } }
    }

    /// At the start of the app, before anything that may wait for the user: the old version is only given up when this has been called. None when no update went before.
    /// `later`: when there is time to clear up; see `later()`.
    pub fn settle(&self, later: impl FnOnce(Box<dyn FnOnce() + Send>)) -> Option<Came> {
        let r: Option<Value> = fs::read(self.at(RECORD)).ok().and_then(|b| serde_json::from_slice(&b).ok()).filter(Value::is_object); let word = fs::read_to_string(self.at("result")).unwrap_or_default().trim().to_string();
        let text = |r: &Value, k: &str| r.get(k).and_then(Value::as_str).unwrap_or("").to_string(); let me = Swap { s: self.bare(), app: self.app.clone(), home: self.home.clone() };
        let Some(r) = r else { later(Box::new(move || me.sweep())); return None };
        let (fresh, old) = (PathBuf::from(text(&r, "fresh")), PathBuf::from(text(&r, "old"))); let (from, to, step) = (text(&r, "from"), text(&r, "to"), text(&r, "step")); let version = self.s.version.clone();
        let both = move |me: &Swap| { me.clear(&fresh); me.clear(&old); me.sweep(); };
        if step == "swap" && to == version { let _ = private(&self.at("started"), &format!("{version}\n")); later(Box::new(move || { both(&me); me.forget(); let _ = fs::remove_file(me.at("started")); })); return Some(Came { good: true, from, to, text: format!("This is the new version, {version}.") }); }
        self.forget(); later(Box::new(move || both(&me))); if step != "swap" { return None; }
        Some(Came { good: false, text: format!("The update to {to} did not work, and you still have {version}. {}", why(&word)), from, to })
    }
    /// Downloads and folders that an update left in our own folder.
    fn sweep(&self) {
        for e in fs::read_dir(&self.s.dir).into_iter().flatten().flatten() { let n = e.file_name().to_string_lossy().into_owned(); let b = n.strip_suffix(".part").unwrap_or(&n);
            if b.starts_with("SwoopDive-") && [".dmg", ".exe", ".deb", ".AppImage"].iter().any(|x| b.ends_with(x)) { let _ = fs::remove_file(e.path()); } else if n.strip_prefix("disk-").is_some_and(|m| !m.is_empty() && m.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'_')) { let _ = fs::remove_dir(e.path()); } }
    }
    /// The same place without the functions of the app, for clearing up later.
    fn bare(&self) -> Setup { let s = &self.s; Setup { dir: s.dir.clone(), version: s.version.clone(), platform: s.platform.clone(), exec: s.exec.clone(), args: vec![], image: s.image.clone(), system: String::new(), id: s.id.clone(), opener: String::new(), wait: 0, pid: 0, quit: Box::new(|| {}), downloads: Box::new(PathBuf::new), show: Box::new(|_| {}), run: Box::new(system::run), launch: Box::new(|_| Ok(())) } }
}

/// The usual `later` of `settle`: in a minute, when the app has long been there.
pub fn later(f: Box<dyn FnOnce() + Send>) { let _ = std::thread::Builder::new().name("update-sweep".into()).spawn(move || { std::thread::sleep(Duration::from_secs(60)); f(); }); }

/// Writes a file that only the user may read.
pub(crate) fn private(p: &Path, text: &str) -> std::io::Result<()> { use std::io::Write; let mut o = fs::OpenOptions::new(); o.write(true).create(true).truncate(true); #[cfg(unix)] { use std::os::unix::fs::OpenOptionsExt; o.mode(0o600); } o.open(p)?.write_all(text.as_bytes()) }

impl Put for Swap {
    fn image(&self) -> bool { self.s.image.is_some() }
    /// Everything that can be done while SwoopDive runs.
    fn prepare(&self, file: &Path, x: &Want) -> Result<Prepared, Fault> {
        match (self.s.platform.as_str(), &self.s.image) {
            ("darwin", _) => self.from_disk(file, x), ("win32", _) => Ok(Prepared::Made(Made { to: x.version.clone(), file: file.into(), sha256: x.sha256.clone(), ..Default::default() })), (_, Some(i)) => self.from_image(i, file, x),
            _ => self.by_hand(file, &x.name, "The new version is in your Downloads. This line installs it; your system asks for your password. Then quit SwoopDive and start it again.", true),
        }
    }
    /// SwoopDive ends now, and the new version takes its place.
    fn go(&self, made: &Made) -> Result<(), Fault> {
        self.write("swap", made)?; let s = &self.s;
        let begin = || -> Result<(), Fault> {
            let mut c = if s.platform == "win32" {
                if system::sha256(&made.file)? != made.sha256 { return Err(said(format!("The installer has changed since it was checked, so it was not started. {UNTOUCHED}"))); } let mut c = Command::new(&made.file); c.arg("--updated"); c
            } else {
                let mut c = Command::new("/bin/sh"); c.arg("-c").arg(if self.app.is_some() { SCRIPT } else { IMAGE_SCRIPT }).arg("swoopdive-update").arg(s.pid.to_string()); c.current_dir("/");
                if let Some(app) = &self.app { c.args([app, &made.fresh, &made.old, &s.dir]).arg(&s.opener).arg(s.wait.to_string()); c.env_clear().env("PATH", "/usr/bin:/bin:/usr/sbin:/sbin"); for k in ["HOME", "TMPDIR"] { if let Some(v) = std::env::var_os(k) { c.env(k, v); } } }
                else { c.arg(s.image.clone().unwrap_or_default()).args([&made.fresh, &made.old, &s.dir]).arg(s.wait.to_string()).args(&s.args); for k in ["APPDIR", "APPIMAGE", "ARGV0", "OWD"] { c.env_remove(k); } } c
            };
            system::apart(&mut c); Ok((s.launch)(&mut c)?)
        };
        if let Err(e) = begin() { self.forget(); return Err(e); } (s.quit)(); Ok(())
    }
    /// The new version is not wanted any more.
    fn leave(&self, made: &Made) { self.clear(&made.fresh); if made.file.parent() == Some(&self.s.dir) { let _ = fs::remove_file(&made.file); } self.forget(); }
}
