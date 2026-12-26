//! Looking for a new version and fetching it: what is asked, when, and everything that must not get through. The cases of test/app-updates.test.js. No test goes on the internet.
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicI64, Ordering::SeqCst};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use swoopdive_update::release::{FILES, LATEST};
use swoopdive_update::swap::{Hand, Made, Prepared, Put, Want};
use swoopdive_update::updates::{says, Ask, Body, Cut, Options, Reply, Updates, Wait};
use swoopdive_update::{system, Fault};

const AT: i64 = 1_798_448_400_000; const DAY: i64 = 86_400_000; const STORE: &str = "https://release-assets.githubusercontent.com/x/1?sig=2"; const NAME: &str = "SwoopDive-0.13.0-mac-arm64.dmg";
fn dmg() -> Vec<u8> { let mut n = 7u32; (0..300_000).map(|_| { n = n.wrapping_mul(1_103_515_245).wrapping_add(12345); (n >> 16) as u8 }).collect() }
fn hex(b: &[u8]) -> String { use sha2::Digest; system::hex(sha2::Sha256::digest(b)) }

/// One answer of the made-up web: pieces of a body, and what comes after the last one.
#[derive(Clone)]
struct Said { status: u16, headers: Vec<(&'static str, String)>, parts: Vec<Vec<u8>>, end: Option<Cut> }
fn say(status: u16, b: impl Into<Vec<u8>>) -> Said { let b: Vec<u8> = b.into(); Said { status, headers: vec![], parts: b.chunks(70_000).map(<[u8]>::to_vec).collect(), end: None } }
fn onto(to: &str) -> Said { Said { headers: vec![("location", to.into())], ..say(302, "") } }
struct Bits(Said);
impl Body for Bits { fn next(&mut self, w: &Wait) -> Result<Option<Vec<u8>>, Cut> { if (w.stopped)() { return Err(Cut::Stopped); } if self.0.parts.is_empty() { self.0.end.map_or(Ok(None), Err) } else { Ok(Some(self.0.parts.remove(0))) } } }
type Page = Box<dyn FnMut(&str) -> Said + Send>;
#[derive(Default)]
struct Web { pages: Mutex<HashMap<String, Page>>, asked: Mutex<Vec<(String, String)>> }
impl Ask for Web {
    fn ask(&self, url: &str, headers: &[(&str, String)], _w: &Wait) -> Result<Reply, Cut> {
        let range = headers.iter().find(|(k, _)| *k == "range").map(|(_, v)| v.clone()).unwrap_or_default(); self.asked.lock().unwrap().push((url.into(), range.clone())); let r = self.pages.lock().unwrap().get_mut(url).ok_or(Cut::Gone)?(&range);
        Ok(Reply { status: r.status, headers: r.headers.iter().map(|(k, v)| (k.to_string(), v.clone())).collect(), body: Box::new(Bits(r)) })
    }
}
#[derive(Default)]
struct Place { put: Mutex<Vec<(Want, Vec<u8>)>>, went: Mutex<Vec<Made>>, left: Mutex<Vec<Made>>, hand: AtomicBool, no: Mutex<Option<Fault>> }
impl Put for Place {
    fn image(&self) -> bool { false }
    fn prepare(&self, file: &Path, x: &Want) -> Result<Prepared, Fault> { self.put.lock().unwrap().push((x.clone(), std::fs::read(file).unwrap())); if self.hand.load(SeqCst) { return Ok(Prepared::Hand(Hand { text: "drag it".into(), file: "/there".into(), line: None })); } Ok(Prepared::Made(Made { to: x.version.clone(), fresh: "/new".into(), ..Default::default() })) }
    fn go(&self, m: &Made) -> Result<(), Fault> { if let Some(e) = self.no.lock().unwrap().take() { return Err(e); } self.went.lock().unwrap().push(m.clone()); Ok(()) }
    fn leave(&self, m: &Made) { self.left.lock().unwrap().push(m.clone()); }
}
struct World { dir: PathBuf, web: Arc<Web>, place: Arc<Place>, t: Arc<AtomicI64>, on: Arc<AtomicBool>, busy: Arc<AtomicBool>, online: Arc<AtomicBool>, holds: Arc<Mutex<Vec<&'static str>>>, sent: Arc<Mutex<Vec<Value>>>, notes: Arc<Mutex<Vec<Value>>>, up: Arc<Updates> }
impl Drop for World { fn drop(&mut self) { self.up.close(); let _ = std::fs::remove_dir_all(&self.dir); } }
/// A release page as GitHub answers it. `change` may make anything of it, `more` anything of the options.
fn world_with(tag: &str, file: Vec<u8>, sums: Option<String>, change: impl Fn(&mut Value), more: impl Fn(&mut Options)) -> World {
    let v = tag.trim_start_matches('v'); let name = NAME.replace("0.13.0", v); let base = format!("{FILES}{tag}/"); let real = dmg(); let sums = sums.unwrap_or_else(|| format!("{}  {name}\n{}  SwoopDive-{v}-win-x64.exe\n", hex(&real), "a".repeat(64)));
    let mut j = json!({ "tag_name": tag, "draft": false, "prerelease": false, "published_at": "2026-12-27T10:00:00Z", "body": "**New.** It can be brought up to date.\n\n- One\n- Two", "assets": [{ "name": "SHA256SUMS.txt", "size": sums.len(), "browser_download_url": format!("{base}SHA256SUMS.txt"), "digest": null }, { "name": name, "size": real.len(), "browser_download_url": format!("{base}{name}"), "digest": format!("sha256:{}", hex(&real)) }] }); change(&mut j);
    let web = Arc::new(Web::default()); let put = |u: String, r: Said| { web.pages.lock().unwrap().insert(u, Box::new(move |_| r.clone())); }; put(LATEST.into(), say(200, j.to_string())); put(format!("{base}SHA256SUMS.txt"), onto("https://release-assets.githubusercontent.com/sums")); put("https://release-assets.githubusercontent.com/sums".into(), say(200, sums)); put(format!("{base}{name}"), onto(STORE)); put(STORE.into(), Said { headers: vec![("content-length", file.len().to_string())], ..say(200, file) });
    let dir = std::env::temp_dir().join(format!("swoopdive up {}", system::mark())); std::fs::create_dir_all(&dir).unwrap(); let place = Arc::new(Place::default()); let (t, on, busy, online) = (Arc::new(AtomicI64::new(AT)), Arc::new(AtomicBool::new(true)), Arc::new(AtomicBool::new(false)), Arc::new(AtomicBool::new(true))); let (holds, sent, notes) = (Arc::new(Mutex::new(vec![])), Arc::new(Mutex::new(vec![])), Arc::new(Mutex::new(vec![])));
    let mut o = Options::new(&dir, "0.12.3", web.clone(), place.clone()); o.platform = "darwin".into(); o.arch = "arm64".into(); o.waits = vec![Duration::from_millis(1); 2]; o.pause = Duration::ZERO; o.silent = Duration::from_millis(400);
    o.now = { let t = t.clone(); Box::new(move || t.load(SeqCst)) }; for (f, v) in [(&mut o.on, &on), (&mut o.busy, &busy), (&mut o.online, &online)] { let v = v.clone(); *f = Box::new(move || v.load(SeqCst)); } o.emit = { let s = sent.clone(); Box::new(move |v| s.lock().unwrap().push(v)) }; o.note = { let s = notes.clone(); Box::new(move |v| s.lock().unwrap().push(v)) };
    o.holds = { let h: Arc<Mutex<Vec<&'static str>>> = holds.clone(); Box::new(move || { let mut h = h.lock().unwrap(); if h.len() > 1 { h.remove(0) } else { h.first().copied().unwrap_or("") }.to_string() }) }; more(&mut o); World { up: Updates::new(o), dir, web, place, t, on, busy, online, holds, sent, notes }
}
fn world() -> World { world_with("v0.13.0", dmg(), None, |_| {}, |_| {}) }
impl World {
    fn page(&self, url: &str, f: impl FnMut(&str) -> Said + Send + 'static) { self.web.pages.lock().unwrap().insert(url.into(), Box::new(f)); }
    fn asked(&self, u: &str) -> bool { self.web.asked.lock().unwrap().iter().any(|(a, _)| a == u) }
    /// The user has looked and presses Install.
    fn press(&self) -> Result<Value, String> { let _ = self.up.look(true); self.up.install("0.13.0") }
    fn left(&self) -> Vec<String> { std::fs::read_dir(self.dir.join("update")).into_iter().flatten().flatten().map(|e| e.file_name().to_string_lossy().into_owned()).filter(|n| n != "state.json").collect() }
    /// It went wrong: said to the user, nothing put in, nothing left on the disk.
    fn kept(&self, r: Result<Value, String>, words: &str) { let e = r.unwrap_err(); assert!(e.contains(words), "{e}"); let s = self.up.state(); assert_eq!(s["error"], e); assert_eq!(s["phase"], ""); assert_eq!((self.place.put.lock().unwrap().len(), self.place.went.lock().unwrap().len(), self.left()), (0, 0, vec![])); }
}

#[test]
fn a_look_finds_the_new_version_and_keeps_it() {
    let x = world(); assert_eq!(x.up.look(true), Ok(true)); let s = x.up.state(); assert_eq!((&s["version"], &s["newest"]["version"], &s["at"], &s["phase"], &s["error"]), (&json!("0.12.3"), &json!("0.13.0"), &json!(AT), &json!(""), &json!(""))); assert_eq!(s["newest"]["notes"], json!(["New. It can be brought up to date.", "• One", "• Two"])); assert_eq!(s["newest"]["page"], "https://github.com/faysaliteng/swoopdive/releases/tag/v0.13.0");
    assert_eq!(*x.web.asked.lock().unwrap(), [(LATEST.to_string(), String::new())]); let again = Updates::new(Options::new(&x.dir, "0.12.3", x.web.clone(), x.place.clone())); assert_eq!((&again.state()["newest"]["version"], &again.state()["at"]), (&json!("0.13.0"), &json!(AT)), "after a new start it still stands there");
    let newer = Updates::new(Options::new(&x.dir, "0.13.0", x.web.clone(), x.place.clone())); assert_eq!(newer.state()["newest"], Value::Null, "and not any more in the version itself");
}
#[test]
fn an_install_fetches_the_file_checks_it_and_only_then_gives_it_on() {
    let x = world(); assert_eq!(x.press().unwrap(), json!({ "ok": true, "goes": true })); { let put = x.place.put.lock().unwrap(); assert_eq!(put.len(), 1); assert!(put[0].1 == dmg()); assert_eq!((put[0].0.version.as_str(), put[0].0.name.as_str(), put[0].0.sha256.clone()), ("0.13.0", NAME, hex(&dmg()))); } assert_eq!(x.place.went.lock().unwrap()[0].to, "0.13.0");
    let sent = x.sent.lock().unwrap(); let loads: Vec<f64> = sent.iter().filter(|e| e["phase"] == "loads").map(|e| e["part"].as_f64().unwrap()).collect(); assert!(loads.len() > 3 && loads.last() == Some(&1.0) && loads.windows(2).all(|w| w[0] <= w[1]), "{loads:?}"); let mut phases: Vec<&str> = sent.iter().filter_map(|e| e["phase"].as_str()).filter(|p| !p.is_empty()).collect(); phases.dedup(); assert_eq!(phases, ["looks", "loads", "checks", "goes"]); assert!(sent.iter().all(|e| e["kind"] == "updates")); assert!(x.left().is_empty(), "the download is cleared away");
}
#[test]
fn a_file_that_is_not_the_right_one_is_deleted() {
    let mut bad = dmg(); bad[1234] ^= 1; let x = world_with("v0.13.0", bad, None, |_| {}, |_| {}); x.kept(x.press(), "not the file it should be, so it was deleted"); let mut long = dmg(); long.push(1); let x = world_with("v0.13.0", long.clone(), None, |_| {}, |_| {}); x.kept(x.press(), "not the file it should be");
    let x = world(); x.page(STORE, move |_| say(200, long.clone())); x.kept(x.press(), "not the file it should be"); let x = world(); x.page(STORE, |_| say(200, dmg()[..1000].to_vec())); x.kept(x.press(), "broke off");
}
#[test]
fn without_its_number_nothing_is_downloaded() {
    let h = hex(&dmg()); for s in [String::new(), format!("{h}  SwoopDive-0.13.0-mac-x64.dmg\n"), format!("{h}  {NAME}\n{}  {NAME}\n", "b".repeat(64)), format!("{}  {NAME}\n", "c".repeat(64))] { let x = world_with("v0.13.0", dmg(), Some(s), |_| {}, |_| {}); let r = x.press(); assert!(!x.asked(STORE)); x.kept(r, "cannot be checked"); }
    let x = world_with("v0.13.0", dmg(), None, |j| j["assets"][1]["digest"] = json!(format!("sha256:{}", "d".repeat(64))), |_| {}); let r = x.press(); assert!(!x.asked(STORE)); x.kept(r, "cannot be checked"); let x = world_with("v0.13.0", dmg(), None, |j| j["assets"][1]["digest"] = Value::Null, |_| {}); assert_eq!(x.press().unwrap()["goes"], true, "SHA256SUMS.txt alone is enough");
}
#[test]
fn never_the_same_version_and_never_an_older_one() {
    for tag in ["v0.12.3", "v0.12.2", "v0.9.9"] { let x = world_with(tag, dmg(), None, |_| {}, |_| {}); assert_eq!(x.up.look(true), Ok(false)); assert_eq!(x.up.state()["newest"], Value::Null); x.kept(x.up.install(&tag[1..]), "newest version"); }
    for (k, v) in [("tag_name", json!("speech-models-1")), ("draft", json!(true)), ("prerelease", json!(true)), ("tag_name", json!("v0.13.0/../../evil"))] { let x = world_with("v0.13.0", dmg(), None, |j| j[k] = v.clone(), |_| {}); assert_eq!(x.up.look(true), Ok(false)); x.kept(x.up.install("0.13.0"), "newest version"); }
}
#[test]
fn only_the_addresses_of_this_release_and_of_github() {
    for u in [format!("https://evil.example/{NAME}"), format!("http://github.com/faysaliteng/swoopdive/releases/download/v0.13.0/{NAME}"), format!("https://github.com/someone/swoopdive/releases/download/v0.13.0/{NAME}"), format!("https://github.com@evil.example/{NAME}"), format!("{FILES}v0.12.0/{NAME}")] { let x = world_with("v0.13.0", dmg(), None, |j| j["assets"][1]["browser_download_url"] = json!(u), |_| {}); let r = x.press(); assert!(!x.asked(&u)); x.kept(r, "no file for this computer"); }
    let (file, sums) = (format!("{FILES}v0.13.0/{NAME}"), format!("{FILES}v0.13.0/SHA256SUMS.txt")); for u in ["https://evil.example/f", "http://release-assets.githubusercontent.com/f", "https://release-assets.githubusercontent.com.evil.example/f", "https://release-assets.githubusercontent.com:8443/f", "https://a:b@release-assets.githubusercontent.com/f", "https://raw.githubusercontent.com/f", "file:///etc/hosts"] { for from in [&file, &sums, &STORE.to_string()] { let x = world(); x.page(u, |_| say(200, dmg())); x.page(from, move |_| onto(u)); let r = x.press(); assert!(!x.asked(u), "{u}"); x.kept(r, "not GitHub’s"); } }
    let x = world(); x.page(STORE, |_| onto(STORE)); x.kept(x.press(), "not GitHub’s"); let x = world(); x.page(LATEST, |_| onto("https://evil.example/f")); assert!(x.up.look(true).unwrap_err().contains("not GitHub’s")); assert_eq!(x.web.asked.lock().unwrap().len(), 1);
}
#[test]
fn a_connection_that_breaks_goes_on_where_it_stopped() {
    let x = world(); let mut n = 0; x.page(STORE, move |range| { let from: usize = range.strip_prefix("bytes=").and_then(|r| r.trim_end_matches('-').parse().ok()).unwrap_or(0); n += 1; let all = dmg(); let head = vec![("content-range", if from > 0 { format!("bytes {from}-{}/{}", all.len() - 1, all.len()) } else { String::new() })]; let status = if from > 0 { 206 } else { 200 }; if n > 2 { Said { headers: head, ..say(status, all[from..].to_vec()) } } else { Said { status, headers: head, parts: vec![all[from..from + 90_000].to_vec()], end: Some(Cut::Gone) } } });
    assert_eq!(x.press().unwrap()["goes"], true); assert!(x.place.put.lock().unwrap()[0].1 == dmg()); assert_eq!(x.web.asked.lock().unwrap().iter().filter(|(u, _)| u == STORE).map(|(_, r)| r.as_str()).collect::<Vec<_>>(), ["", "bytes=90000-", "bytes=180000-"]);
    let x = world(); x.page(STORE, |_| Said { end: Some(Cut::Late), ..say(200, "0123456789") }); x.kept(x.press(), "broke off"); assert_eq!(x.web.asked.lock().unwrap().iter().filter(|(u, _)| u == STORE).count(), 3, "a few tries, and no more");
    let x = world(); let mut first = true; x.page(STORE, move |_| { if std::mem::take(&mut first) { Said { status: 200, headers: vec![], parts: vec![dmg()[..50_000].to_vec()], end: Some(Cut::Gone) } } else { say(200, dmg()) } }); assert_eq!(x.press().unwrap()["goes"], true, "a server that sends all of it again"); assert!(x.place.put.lock().unwrap()[0].1 == dmg());
}
#[test]
fn without_a_connection_the_daily_look_is_silent_and_the_button_says_it() {
    let x = world(); x.web.pages.lock().unwrap().remove(LATEST); assert!(x.up.tick()); assert_eq!((&x.up.state()["error"], &x.up.state()["at"], x.notes.lock().unwrap().len()), (&json!(""), &json!(0), 0)); assert_eq!(x.up.look(true), Err(says::OFF.into())); assert_eq!(x.up.state()["error"], says::OFF);
    for (r, w) in [(say(403, "{}"), says::MANY), (say(429, "{}"), says::MANY), (say(502, ""), says::OFF), (say(200, "<html>sign in to this network</html>"), says::ODD)] { let x = world(); x.page(LATEST, move |_| r.clone()); assert_eq!(x.up.look(true), Err(w.into())); assert_eq!(x.up.state()["at"], 0); }
}
#[test]
fn once_a_day_and_not_while_something_runs() {
    let x = world(); for f in [&x.busy, &x.on, &x.online] { let was = f.fetch_xor(true, SeqCst); assert!(!x.up.tick()); f.store(was, SeqCst); } assert!(x.web.asked.lock().unwrap().is_empty()); assert!(x.up.tick()); assert_eq!(x.notes.lock().unwrap().len(), 1); x.t.store(AT + DAY - 1, SeqCst); assert!(!x.up.tick()); x.t.store(AT + DAY, SeqCst); assert!(x.up.tick()); assert_eq!(x.notes.lock().unwrap().len(), 1, "the same version is told once"); x.t.store(AT - 5, SeqCst); assert!(x.up.tick(), "the clock was set back");
}
#[test]
fn the_app_is_not_closed_while_it_works() {
    let x = world(); x.holds.lock().unwrap().push("SwoopDive is working."); assert_eq!(x.press().unwrap(), json!({ "ok": false, "error": "SwoopDive is working." })); assert!(!x.asked(STORE)); *x.holds.lock().unwrap() = vec!["", "A job began.", "A job began.", ""]; let r = x.up.install("0.13.0").unwrap(); assert_eq!(r["error"], "The new version is here and checked. A job began."); assert_eq!((&x.up.state()["phase"], x.place.went.lock().unwrap().len()), (&json!("ready"), 0));
    *x.holds.lock().unwrap() = vec![""]; assert_eq!(x.up.install("0.13.0").unwrap()["goes"], true); assert_eq!((x.place.put.lock().unwrap().len(), x.place.went.lock().unwrap().len()), (1, 1), "it is not fetched twice");
}
#[test]
fn stop_ends_the_download_and_leaves_nothing() {
    let x = world(); let up = x.up.clone(); x.page(STORE, move |_| { let u = up.clone(); std::thread::spawn(move || u.stop()); Said { parts: (0..1000).map(|_| { vec![0u8; 100] }).collect(), end: Some(Cut::Gone), ..say(200, "") } }); let t = Instant::now(); let r = x.press(); assert!(t.elapsed() < Duration::from_secs(5)); if let Ok(v) = &r { assert_eq!(v["stopped"], true); } assert!(x.place.put.lock().unwrap().is_empty() && x.left().is_empty()); assert_eq!(x.up.state()["phase"], "");
}
#[test]
fn what_cannot_be_put_in() {
    let x = world_with("v0.13.0", dmg(), None, |_| {}, |o| o.room = Box::new(|_| Some(1000))); x.kept(x.press(), "not enough free space: it needs 0.2 GB"); let x = world_with("v0.13.0", dmg(), None, |_| {}, |o| o.shop = true); assert_eq!(x.up.look(true), Err(says::STORE.into())); assert_eq!(x.up.install("0.13.0"), Err(says::STORE.into())); assert_eq!(x.up.state(), json!({ "ok": true, "store": true, "version": "0.12.3" })); assert!(!x.up.tick() && x.web.asked.lock().unwrap().is_empty());
    let x = world_with("v0.13.0", dmg(), None, |_| {}, |o| o.packed = false); assert_eq!(x.up.install("0.13.0"), Err(says::SOURCE.into())); let x = world(); x.up.look(true).unwrap(); assert!(x.up.install("0.12.9").unwrap_err().contains("even newer version, 0.13.0")); let x = world_with("v0.13.0", dmg(), None, |_| {}, |o| o.arch = "x64".into()); assert_eq!(x.press(), Err(says::NONE.into()));
    let x = world(); x.place.hand.store(true, SeqCst); assert_eq!(x.press().unwrap(), json!({ "ok": true, "hand": true })); let s = x.up.state(); assert_eq!((&s["hand"], &s["phase"]), (&json!({ "text": "drag it", "file": "/there" }), &json!(""))); assert!(x.left().is_empty());
    let x = world(); *x.place.no.lock().unwrap() = Some(Fault::said("The installer has changed.")); assert_eq!(x.press(), Err("The installer has changed.".into())); assert_eq!((x.up.state()["phase"].clone(), x.place.left.lock().unwrap().len()), (json!(""), 1), "what lay ready is cleared away");
}
#[test]
fn a_newer_one_in_the_meantime_takes_the_place_of_the_one_that_lies_ready() {
    let x = world(); x.up.look(true).unwrap(); *x.holds.lock().unwrap() = vec!["", "no", "no"]; let _ = x.up.install("0.13.0"); assert_eq!(x.up.state()["phase"], "ready"); x.page(LATEST, |_| say(200, json!({ "tag_name": "v0.13.1", "assets": [] }).to_string())); x.up.look(true).unwrap(); assert_eq!((x.up.state()["phase"].clone(), x.place.left.lock().unwrap().len()), (json!(""), 1));
}
#[test]
fn the_window_asks_in_the_same_words_as_ever() {
    let x = world(); let ask = |a: Value| swoopdive_update::call(&x.up, &a); assert_eq!(ask(json!({}))["newest"], Value::Null); assert_eq!(ask(json!({ "action": "look" }))["newest"]["version"], "0.13.0"); assert_eq!(ask(json!({ "action": "stop" })), json!({ "ok": true })); assert_eq!(ask(json!({ "action": "install", "version": "0.12.1" }))["ok"], false); assert_eq!(ask(json!({ "action": "install", "version": "0.13.0" })), json!({ "ok": true, "goes": true }));
}
