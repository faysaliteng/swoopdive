//! Is there a newer SwoopDive? GitHub is asked once a day while the switch in the window is on, and when the user presses "Check now". The question says nothing about the user or the
//! computer. Nothing is downloaded or installed before the user presses "Install"; then the file for this computer comes from the page of that release, is held against its size and its
//! SHA-256, and swap.rs puts it in. A file that is not the right one is deleted. The copy from the Microsoft Store does none of this: there the Store does it.
use crate::release::{self, https, newer, Item, Release, LATEST, PAGE, STORES, SUMS};
use crate::swap::{Came, Hand, Made, Prepared, Put, Want};
use crate::{system, Fault};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::fs;
use std::io::{Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Condvar, Mutex, MutexGuard};
use std::time::Duration;

const HOUR: i64 = 3_600_000;
const DAY: i64 = 24 * HOUR;

pub mod says {
    pub const STORE: &str = "This copy comes from the Microsoft Store, and the Store keeps it up to date.";
    pub const SOURCE: &str = "This copy runs from its source code, so there is nothing to install. “git pull” brings the newest state.";
    pub const OFF: &str = "GitHub could not be reached. Is this computer online?";
    pub const MANY: &str = "GitHub gets too many questions from this connection just now. Try again in an hour.";
    pub const ODD: &str = "GitHub gave an answer that SwoopDive does not understand. Try again later.";
    pub const STRANGE: &str = "The way to the file leads to a place that is not GitHub’s, so nothing was downloaded.";
    pub const NONE: &str = "This version has no file for this computer.";
    pub const WINDOWS: &str = "On Windows new versions come only from the Microsoft Store: apps.microsoft.com/detail/9PF7ZT6XZHSL. Install SwoopDive from there once, and the Store keeps it up to date.";
    pub const SUMS: &str = "The file cannot be checked, because its SHA-256 is not beside it or does not agree. So it was not downloaded.";
    pub const WRONG: &str = "What was downloaded is not the file it should be, so it was deleted. Your SwoopDive is as it was.";
    pub const BROKE: &str = "The download broke off. Try again.";
    pub const NEWEST: &str = "You have the newest version.";
    pub const BUSY: &str = "That is under way already.";
}

// ---- the connection ----

/// Why nothing more comes: nothing came for too long, the connection broke, or the user stopped it.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Cut { Late, Gone, Stopped }
pub struct Wait<'a> { pub silent: Duration, pub stopped: &'a dyn Fn() -> bool }
/// The body of an answer, piece by piece; None at its end.
pub trait Body: Send { fn next(&mut self, w: &Wait) -> Result<Option<Vec<u8>>, Cut>; }
pub struct Reply { pub status: u16, pub headers: Vec<(String, String)>, pub body: Box<dyn Body> }
impl Reply { pub fn header(&self, k: &str) -> &str { self.headers.iter().find(|(n, _)| n.eq_ignore_ascii_case(k)).map_or("", |(_, v)| v) } }
/// One question. It follows no redirect by itself and sends no cookie.
pub trait Ask: Send + Sync { fn ask(&self, url: &str, headers: &[(&str, String)], w: &Wait) -> Result<Reply, Cut>; }

// ---- what the app gives ----

type Yes = Box<dyn Fn() -> bool + Send + Sync>;
type Tell = Box<dyn Fn(Value) + Send + Sync>;
pub struct Options {
    /// The app's data folder; `update` in it is ours.
    pub dir: PathBuf,
    /// The version that runs.
    pub version: String,
    pub platform: String,
    pub arch: String,
    /// Is this a built app, and is it the one from the Microsoft Store?
    pub packed: bool,
    pub shop: bool,
    pub ask: Arc<dyn Ask>,
    pub swap: Arc<dyn Put>,
    /// What became of the last update, from `Swap::settle`.
    pub came: Option<Came>,
    /// Is the daily look switched on (the setting `updates`)? Does a job run? Is the computer online, as far as the system knows?
    pub on: Yes,
    pub busy: Yes,
    pub online: Yes,
    /// Why the app must not be closed now, in a sentence, or empty; may take a moment.
    pub holds: Box<dyn Fn() -> String + Send + Sync>,
    /// `{ kind: "updates", … }` for the window, and a line for the app's log: `{ text, ok?, why? }`.
    pub emit: Tell,
    pub note: Tell,
    /// The time in milliseconds since 1970.
    pub now: Box<dyn Fn() -> i64 + Send + Sync>,
    /// How long it waits before each new try, how long a connection may be silent, and how long the window may say that it closes.
    pub waits: Vec<Duration>,
    pub silent: Duration,
    pub pause: Duration,
    /// Free bytes at a folder.
    pub room: Box<dyn Fn(&Path) -> Option<u64> + Send + Sync>,
}
impl Options {
    pub fn new(dir: &Path, version: &str, ask: Arc<dyn Ask>, swap: Arc<dyn Put>) -> Self {
        Options {
            dir: dir.join("update"), version: version.into(), platform: system::platform().into(), arch: system::arch().into(), packed: true, shop: false, ask, swap, came: None, on: Box::new(|| true), busy: Box::new(|| false), online: Box::new(|| true), holds: Box::new(String::new),
            emit: Box::new(|_| {}), note: Box::new(|_| {}), now: Box::new(|| std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0, |d| d.as_millis() as i64)), waits: [1, 4, 10].map(Duration::from_secs).to_vec(), silent: Duration::from_secs(45), pause: Duration::from_millis(1200), room: Box::new(system::room),
        }
    }
}

// ---- the state ----

#[derive(Debug, Clone, PartialEq)]
struct Newest { version: String, at: i64, notes: Vec<String>, more: bool }
#[derive(Default)]
struct State { at: i64, newest: Option<Newest>, found: Option<Release>, phase: &'static str, part: f64, error: String, hand: Option<Hand>, ready: Option<Made>, pressed: bool, looking: bool, last: Option<Result<bool, String>>, stop: Option<Arc<AtomicBool>>, closed: bool }

pub struct Updates { o: Options, s: Mutex<State>, turn: Condvar }

fn wrong() -> Fault { Fault::said(says::WRONG) }

impl Updates {
    pub fn new(o: Options) -> Arc<Self> {
        let mut s = State::default(); if !o.shop { if let Some((at, newest)) = fs::read(o.dir.join("state.json")).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()).and_then(|k| kept(&k)) { s.at = at; s.newest = newest; } }
        Arc::new(Updates { o, s: Mutex::new(s), turn: Condvar::new() })
    }
    fn s(&self) -> MutexGuard<'_, State> { self.s.lock().unwrap_or_else(|e| e.into_inner()) }

    /// What the window shows; the same names as ever.
    pub fn state(&self) -> Value { let s = self.s(); self.show(&s) }
    fn show(&self, s: &State) -> Value {
        let o = &self.o; if o.shop { return json!({ "ok": true, "store": true, "version": o.version }); }
        let n = s.newest.as_ref().filter(|n| newer(&n.version, &o.version)).map(|n| json!({ "version": n.version, "at": n.at, "notes": n.notes, "more": n.more, "page": format!("{PAGE}v{}", n.version) }));
        let hand = s.hand.as_ref().map(|h| { let mut v = json!({ "text": h.text, "file": h.file.to_string_lossy() }); if let Some(l) = &h.line { v["line"] = json!(l); } v });
        json!({ "ok": true, "store": false, "version": o.version, "on": (o.on)(), "at": s.at, "newest": n, "phase": s.phase, "part": s.part, "error": s.error, "hand": hand, "came": o.came.as_ref().map(Came::json), "system": o.platform, "source": !o.packed })
    }
    fn tell(&self) { let mut v = self.state(); v["kind"] = json!("updates"); (self.o.emit)(v); }
    fn step(&self, phase: &'static str, part: Option<f64>) { { let mut s = self.s(); s.phase = phase; if let Some(p) = part { s.part = p; } } self.tell(); }
    fn keep(&self, s: &State) {
        let newest = s.newest.as_ref().map(|n| json!({ "version": n.version, "at": n.at, "notes": n.notes, "more": n.more })); let new = self.o.dir.join("state.json.new");
        let _ = folder(&self.o.dir).and_then(|_| crate::swap::private(&new, &json!({ "at": s.at, "newest": newest }).to_string())).and_then(|_| fs::rename(&new, self.o.dir.join("state.json")));
    }

    // ---- asking ----

    /// One answer. Every address on the way there has to pass `may`: a redirect to any other place ends it.
    fn open(&self, url: &str, may: &dyn Fn(&str) -> bool, headers: &[(&str, String)], w: &Wait) -> Result<Reply, Fault> {
        let mut to = url.to_string();
        for _ in 0..4 {
            if !may(&to) { return Err(Fault::said(says::STRANGE)); }
            let r = self.o.ask.ask(&to, headers, w).map_err(|c| match c { Cut::Late => Fault::again(says::BROKE), _ => Fault::again(says::OFF) })?; if !(300..400).contains(&r.status) { return Ok(r); }
            to = Some(r.header("location")).filter(|l| !l.is_empty()).and_then(|l| release::onward(&to, l)).ok_or_else(|| Fault::said(says::STRANGE))?;
        }
        Err(Fault::said(says::STRANGE))
    }
    /// A small answer as text.
    fn text(&self, url: &str, may: &dyn Fn(&str) -> bool, most: usize, headers: &[(&str, String)], w: &Wait) -> Result<String, Fault> {
        let mut r = self.open(url, may, headers, w)?; if r.status != 200 { return Err(Fault::said(match r.status { 403 | 429 => says::MANY, 500.. => says::OFF, _ => says::ODD })); } let mut all = vec![];
        loop { match r.body.next(w) { Ok(Some(b)) => { all.extend(b); if all.len() > most { return Err(Fault::said(says::ODD)); } } Ok(None) => return Ok(String::from_utf8_lossy(&all).into_owned()), Err(Cut::Late) => return Err(Fault::again(says::BROKE)), Err(_) => return Err(Fault::said(says::OFF)) } }
    }

    /// Asks for the newest version, and waits for the answer: is there a newer one? `asked`: the user pressed the button, so they also hear when it did not work.
    pub fn look(&self, asked: bool) -> Result<bool, String> {
        if self.o.shop { return Err(says::STORE.into()); }
        let quiet = { let mut s = self.s(); if s.looking { while s.looking { s = self.turn.wait(s).unwrap_or_else(|e| e.into_inner()); } return s.last.clone().unwrap_or(Ok(false)); } s.looking = true; if asked && s.phase.is_empty() { s.error.clear(); } s.phase.is_empty() };
        if quiet { self.step("looks", None); }
        let no = || self.s().closed; let w = Wait { silent: self.o.silent, stopped: &no };
        let got = self.text(LATEST, &|u| https(u, &["api.github.com"]), 4_000_000, &[("accept", "application/vnd.github+json".into())], &w).and_then(|t| serde_json::from_str::<Value>(&t).map_err(|_| Fault::said(says::ODD)));
        let mut said = None; let mut s = self.s();
        let r = match got {
            Ok(j) => {
                let r = release::release(&j); let version = r.as_ref().map(|r| r.version.clone()); let new = version.as_ref().is_some_and(|v| newer(v, &self.o.version)); if new && s.newest.as_ref().map(|n| &n.version) != version.as_ref() { said = version.clone(); }
                s.at = (self.o.now)(); s.newest = r.as_ref().map(|r| Newest { version: r.version.clone(), at: r.at, notes: r.notes.clone(), more: r.more }); s.found = r; s.error.clear(); self.keep(&s);
                if s.phase == "ready" && s.ready.as_ref().is_some_and(|m| Some(&m.to) != version.as_ref()) { if let Some(m) = s.ready.take() { self.o.swap.leave(&m); } s.phase = ""; } Ok(new)
            }
            Err(e) => { let why = if e.said { e.text } else { says::ODD.to_string() }; if asked { s.error = why.clone(); } Err(why) }
        };
        s.looking = false; s.last = Some(r.clone()); if quiet { s.phase = ""; } drop(s); self.turn.notify_all(); if let Some(v) = said { (self.o.note)(json!({ "text": format!("There is a newer version: {v}") })); } self.tell(); r
    }
    /// Once an hour: is it time for the daily look? Not while a job runs, not without a connection. When it does not work, nobody hears of it, and the next hour tries again. True when it looked.
    pub fn tick(&self) -> bool {
        let o = &self.o; if o.shop || !o.packed || !(o.on)() || (o.busy)() || !(o.online)() { return false; } let ago = { let s = self.s(); if !s.phase.is_empty() || s.looking || s.closed { return false; } (o.now)() - s.at }; if (0..DAY).contains(&ago) { return false; } let _ = self.look(false); true
    }

    // ---- fetching ----

    /// The file, checked while it is written. It gets its name only when it is the right one; a connection that breaks goes on where it stopped, a few times.
    fn bring(&self, item: &Item, to: &Path, stop: &AtomicBool) -> Result<(), Fault> {
        let half = PathBuf::from(format!("{}.part", to.display())); let stopped = || stop.load(Ordering::Relaxed); let w = Wait { silent: self.o.silent, stopped: &stopped }; let may = |u: &str| u == item.url || https(u, &STORES);
        let go = || -> Result<(), Fault> {
            folder(&self.o.dir)?; let mut out = fs::OpenOptions::new().write(true).create(true).truncate(true).open(&half)?; let mut n: u64 = 0; let mut sum = Sha256::new(); let mut shown = u64::MAX;
            let mut once = || -> Result<(), Fault> {
                let ask = if n > 0 { vec![("range", format!("bytes={n}-"))] } else { vec![] }; let mut r = self.open(&item.url, &may, &ask, &w)?;
                if r.status == 416 || r.status == 429 || r.status >= 500 { if r.status == 416 { n = 0; } return Err(Fault::again(says::BROKE)); } if r.status != 200 && r.status != 206 { return Err(Fault::said(format!("The download page answered {}. Try again later.", r.status))); }
                if !(n > 0 && r.status == 206 && r.header("content-range").starts_with(&format!("bytes {n}-"))) { n = 0; } // it sends all of it once more
                let whole: u64 = r.header("content-length").parse().unwrap_or(0); if whole > 0 && r.header("content-encoding").is_empty() && whole + n != item.size { return Err(wrong()); } if n == 0 { sum = Sha256::new(); out.set_len(0)?; } out.seek(SeekFrom::Start(n))?;
                while let Ok(Some(b)) = r.body.next(&w) {
                    if stopped() { break; } if n + b.len() as u64 > item.size { return Err(wrong()); } out.write_all(&b)?; sum.update(&b); n += b.len() as u64; let p = n * 100 / item.size; if p != shown { shown = p; self.step("loads", Some(n as f64 / item.size as f64)); }
                }
                if n < item.size || stopped() { return Err(Fault::again(says::BROKE)); } Ok(()) // stopped by the user: also when all of it has just come
            };
            for tries in 0.. { match once() { Ok(()) => break, Err(e) => { if !e.again || stopped() || tries >= self.o.waits.len() { return Err(e); } self.rest(self.o.waits[tries], &stopped); if stopped() { return Err(e); } } } }
            out.sync_all()?; drop(out); if system::hex(sum.finalize()) != item.digest { return Err(wrong()); } Ok(fs::rename(&half, to)?)
        };
        let r = go(); let _ = fs::remove_file(&half); r
    }
    fn rest(&self, all: Duration, stopped: &dyn Fn() -> bool) { let end = std::time::Instant::now() + all; while !stopped() { let left = end.saturating_duration_since(std::time::Instant::now()); if left.is_zero() { break; } std::thread::sleep(left.min(Duration::from_millis(100))); } }

    /// Which file, and what it has to be: named in SHA256SUMS.txt of that release, and by GitHub's own number for it where there is one. The number is in `digest` afterwards.
    fn wanted(&self, r: &Release, w: &Wait) -> Result<Item, Fault> {
        let names = release::file_for(&self.o.platform, &self.o.arch, &r.version, self.o.swap.image()); let item = names.iter().find_map(|n| r.files.iter().find(|f| &f.name == n)).ok_or_else(|| Fault::said(if self.o.platform == "win32" { says::WINDOWS } else { says::NONE }))?; let list = r.files.iter().find(|f| f.name == SUMS).ok_or_else(|| Fault::said(says::SUMS))?;
        let sum = release::sum_of(&self.text(&list.url, &|u| u == list.url || https(u, &STORES), 100_000, &[], w)?, &item.name); if sum.is_empty() || (!item.digest.is_empty() && item.digest != sum) { return Err(Fault::said(says::SUMS)); } Ok(Item { digest: sum, ..item.clone() })
    }

    /// The user pressed "Install", with that version before their eyes. It comes back when the app is about to end, when the last step is the user's, or with a sentence that says why not.
    pub fn install(&self, seen: &str) -> Result<Value, String> {
        let o = &self.o; if o.shop { return Err(says::STORE.into()); } if !o.packed { return Err(says::SOURCE.into()); }
        let stop = Arc::new(AtomicBool::new(false)); { let mut s = self.s(); if s.pressed || (!s.phase.is_empty() && s.phase != "ready") { return Err(says::BUSY.to_string()); } s.pressed = true; s.stop = Some(stop.clone()); }
        let mut to = PathBuf::new(); let r = self.put_in(seen, &stop, &mut to);
        let r = r.or_else(|e| {
            let stopped = stop.load(Ordering::Relaxed); if !to.as_os_str().is_empty() { let _ = fs::remove_file(&to); }
            let error = { let mut s = self.s(); if s.phase == "goes" { if let Some(m) = s.ready.take() { o.swap.leave(&m); } } s.phase = if s.ready.is_some() { "ready" } else { "" }; s.error = if stopped { String::new() } else if e.said { e.text } else { format!("It did not work: {}. Your SwoopDive is as it was.", e.text.chars().take(160).collect::<String>()) }; s.error.clone() };
            if !stopped { (o.note)(json!({ "text": "The new version was not put in", "ok": false, "why": error })); } self.tell(); if stopped { Ok(json!({ "ok": true, "stopped": true })) } else { Err(error) }
        });
        let mut s = self.s(); s.pressed = false; s.stop = None; r
    }
    fn put_in(&self, seen: &str, stop: &Arc<AtomicBool>, to: &mut PathBuf) -> Result<Value, Fault> {
        let o = &self.o; let stopped = || stop.load(Ordering::Relaxed); let w = Wait { silent: o.silent, stopped: &stopped }; let refuse = |why: String| json!({ "ok": false, "error": why });
        let no = (o.holds)(); if !no.is_empty() { return Ok(refuse(no)); } let made = { let mut s = self.s(); s.error.clear(); s.hand = None; s.ready.clone() };
        if made.as_ref().is_none_or(|m| m.to != seen) {
            if let Some(m) = made { self.s().ready = None; o.swap.leave(&m); } self.step("looks", None);
            let old = { let s = self.s(); let now = (o.now)(); s.found.is_none() || now - s.at > HOUR || now < s.at }; if old { self.look(true).map_err(Fault::said)?; }
            let found = self.s().found.clone().filter(|f| newer(&f.version, &o.version)).ok_or_else(|| Fault::said(says::NEWEST))?; if found.version != seen { return Err(Fault::said(format!("By now there is an even newer version, {}. Look at what is new in it, and press Install again.", found.version))); }
            let item = self.wanted(&found, &w)?; if stopped() { return Err(Fault::said("")); } self.step("loads", Some(0.0));
            let need = item.size * 5 + 200_000_000; if (o.room)(if o.dir.exists() { &o.dir } else { o.dir.parent().unwrap_or(&o.dir) }).is_some_and(|free| free < need) { return Err(Fault::said(format!("There is not enough free space: it needs {:.1} GB while it is put in.", need as f64 / 1e9))); }
            *to = o.dir.join(&item.name); self.bring(&item, to, stop)?; self.step("checks", None); if system::sha256(to)? != item.digest || fs::metadata(&*to)?.len() != item.size { return Err(wrong()); }
            let x = o.swap.prepare(to, &Want { version: found.version.clone(), name: item.name.clone(), sha256: item.digest.clone() })?; if !matches!(&x, Prepared::Made(m) if &m.file == to) { let _ = fs::remove_file(&*to); }
            match x {
                Prepared::Hand(h) => { { let mut s = self.s(); s.hand = Some(h); s.phase = ""; } (o.note)(json!({ "text": format!("Version {} is downloaded and checked; the user puts it in", found.version) })); self.tell(); return Ok(json!({ "ok": true, "hand": true })); }
                Prepared::Made(m) => self.s().ready = Some(m),
            }
        }
        let held = || { let why = (o.holds)(); (!why.is_empty()).then(|| { self.step("ready", None); refuse(format!("The new version is here and checked. {why}")) }) };
        if let Some(no) = held() { return Ok(no); } self.step("goes", None); std::thread::sleep(o.pause); if let Some(no) = held() { return Ok(no); } // a job may have begun while the window said that it closes
        let ready = self.s().ready.clone().ok_or_else(|| Fault::said(says::BROKE))?; (o.note)(json!({ "text": format!("Version {} is put in now, because the user pressed Install", ready.to) })); o.swap.go(&ready)?; Ok(json!({ "ok": true, "goes": true }))
    }
    /// The user presses "Stop" while it loads.
    pub fn stop(&self) { let s = self.s(); if s.phase == "loads" { if let Some(f) = &s.stop { f.store(true, Ordering::Relaxed); } } }

    /// Looks at the clock once an hour, in a thread of its own. `first`: how long after the start of the app for the first time; 90 seconds in the app.
    pub fn begin(self: &Arc<Self>, first: Duration) {
        if self.o.shop || !self.o.packed { return; } let me = Arc::downgrade(self);
        let _ = std::thread::Builder::new().name("updates".into()).spawn(move || { let mut wait = first; loop { std::thread::sleep(wait); let Some(u) = me.upgrade() else { return }; if u.s().closed { return; } u.tick(); wait = Duration::from_millis(HOUR as u64); } });
    }
    pub fn close(&self) { let mut s = self.s(); s.closed = true; if let Some(f) = &s.stop { f.store(true, Ordering::Relaxed); } }
}

fn folder(d: &Path) -> std::io::Result<()> { let mut b = fs::DirBuilder::new(); b.recursive(true); #[cfg(unix)] { use std::os::unix::fs::DirBuilderExt; b.mode(0o700); } b.create(d) }
fn kept(k: &Value) -> Option<(i64, Option<Newest>)> {
    let at = k.get("at")?.as_f64()? as i64; let n = k.get("newest").filter(|n| n.get("version").and_then(Value::as_str).is_some_and(|v| release::parts(v).is_some())).map(|n| Newest { version: n["version"].as_str().unwrap_or("").into(), at: n["at"].as_f64().unwrap_or(0.0) as i64, notes: n["notes"].as_array().into_iter().flatten().filter_map(Value::as_str).take(12).map(String::from).collect(), more: n["more"].as_bool().unwrap_or(false) }); Some((at, n))
}
