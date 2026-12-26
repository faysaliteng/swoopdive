//! The new version takes the place of the old one, for real, with small made-up programs in a folder of its own. The cases of test/app-swap.test.js.
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering::SeqCst};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use swoopdive_update::swap::{Made, Prepared, Put, Setup, Swap, Want};
use swoopdive_update::system;

fn place() -> PathBuf { let d = std::env::temp_dir().canonicalize().unwrap().join(format!("swoopdive's \"swap\" $(x) {}", system::mark())); #[cfg(windows)] let d = PathBuf::from(d.to_string_lossy().replace('"', "").trim_start_matches(r"\\?\")); fs::create_dir_all(&d).unwrap(); d }
#[allow(dead_code)]
fn until(most: u64, mut f: impl FnMut() -> bool) -> bool { let end = Instant::now() + Duration::from_secs(most); while Instant::now() < end { if f() { return true; } std::thread::sleep(Duration::from_millis(50)); } f() }
fn read(p: &Path) -> String { fs::read_to_string(p).unwrap_or_default() }
#[allow(dead_code)]
fn names(d: &Path) -> Vec<String> { let mut v: Vec<String> = fs::read_dir(d).into_iter().flatten().flatten().map(|e| e.file_name().to_string_lossy().into_owned()).filter(|n| n != ".DS_Store").collect(); v.sort(); v }
struct Seen { quits: Arc<AtomicU32>, shown: Arc<Mutex<Vec<PathBuf>>> }
fn setup(dir: &Path, version: &str) -> (Setup, Seen) {
    let seen = Seen { quits: Default::default(), shown: Default::default() }; let (q, s, d) = (seen.quits.clone(), seen.shown.clone(), dir.join("Downloads")); let mut o = Setup::new(&dir.join("data"), version, move || { q.fetch_add(1, SeqCst); }, move || d.clone(), move |f| s.lock().unwrap().push(f.into())); o.image = None; o.args = vec![]; o.pid = 999_999; o.wait = 3; (o, seen)
}
fn want(version: &str, name: &str, file: &Path) -> Want { Want { version: version.into(), name: name.into(), sha256: system::sha256(file).unwrap() } }
fn made(p: Prepared) -> Made { match p { Prepared::Made(m) => m, Prepared::Hand(h) => panic!("{h:?}") } }

#[test]
fn a_deb_is_shown_with_the_line_that_installs_it() {
    let d = place(); let f = d.join("x.deb"); fs::write(&f, "deb").unwrap(); let (mut o, seen) = setup(&d, "1.0.0"); o.platform = "linux".into(); let s = Swap::new(o); assert!(!s.image()); let w = want("2.0.0", "SwoopDive-2.0.0-linux-amd64.deb", &f);
    for n in ["SwoopDive-2.0.0-linux-amd64.deb", "SwoopDive-2.0.0-linux-amd64 (2).deb"] { let Prepared::Hand(h) = s.prepare(&f, &w).unwrap() else { panic!() }; let to = d.join("Downloads").join(n); assert_eq!(h.file, to, "a file that is there is not written over"); assert_eq!(h.line.unwrap(), format!("sudo apt install '{}'", to.to_string_lossy().replace('\'', "'\\''"))); assert_eq!(read(&to), "deb"); } assert_eq!(seen.shown.lock().unwrap().len(), 2); assert_eq!(seen.quits.load(SeqCst), 0); fs::remove_dir_all(&d).unwrap();
}
#[test]
fn on_windows_the_checked_installer_is_started_and_only_then_the_app_ends() {
    let d = place(); let f = d.join("setup.exe"); fs::write(&f, "setup").unwrap(); let ran: Arc<Mutex<Vec<String>>> = Default::default(); let go = |fails: bool| { let (mut o, seen) = setup(&d, "1.0.0"); o.platform = "win32".into(); let r = ran.clone(); o.launch = Box::new(move |c| { if fails { return Err(std::io::Error::other("no")); } r.lock().unwrap().push(format!("{:?} {:?}", c.get_program(), c.get_args().collect::<Vec<_>>())); Ok(()) }); (Swap::new(o), seen) };
    let (s, seen) = go(false); let m = made(s.prepare(&f, &want("2.0.0", "setup.exe", &f)).unwrap()); assert_eq!(m.file, f); s.go(&m).unwrap(); assert_eq!(*ran.lock().unwrap(), [format!("{:?} [\"--updated\"]", f.as_os_str())]); assert_eq!(seen.quits.load(SeqCst), 1); let r: serde_json::Value = serde_json::from_str(&read(&d.join("data/update/swap.json"))).unwrap(); assert_eq!(r, serde_json::json!({ "step": "swap", "from": "1.0.0", "to": "2.0.0" }));
    let (s, seen) = go(true); assert!(s.go(&m).is_err()); assert_eq!((seen.quits.load(SeqCst), d.join("data/update/swap.json").exists()), (0, false)); fs::write(&f, "another").unwrap(); let (s, seen) = go(false); assert!(s.go(&m).unwrap_err().text.contains("has changed since it was checked")); assert_eq!((seen.quits.load(SeqCst), ran.lock().unwrap().len()), (0, 1)); fs::remove_dir_all(&d).unwrap();
}
#[test]
fn at_the_start_it_says_that_it_runs_and_clears_only_its_own_away() {
    let d = place(); let up = d.join("data/update"); let app = d.join("apps/SwoopDive.app/Contents/MacOS"); fs::create_dir_all(&app).unwrap(); fs::create_dir_all(&up).unwrap(); let mine = d.join("apps/.SwoopDive-1.0.0-0a0a0a0a.old"); let photos = d.join("photos"); fs::create_dir_all(&photos).unwrap(); fs::write(&mine, "").unwrap(); fs::create_dir_all(up.join("disk-0a0a")).unwrap();
    for f in ["SwoopDive-2.0.0-mac-arm64.dmg", "SwoopDive-2.0.0-win-x64.exe.part", "SwoopDive-notes.txt", "state.json"] { fs::write(up.join(f), "").unwrap(); } let go = |version: &str| { let (mut o, _) = setup(&d, version); o.platform = "darwin".into(); o.exec = app.join("SwoopDive"); let mut jobs = vec![]; let c = Swap::new(o).settle(|f| jobs.push(f)); (c, jobs) };
    let record = |step: &str, fresh: &Path| fs::write(up.join("swap.json"), serde_json::json!({ "step": step, "from": "1.0.0", "to": "2.0.0", "fresh": fresh.to_string_lossy(), "old": mine.to_string_lossy() }).to_string()).unwrap();
    record("swap", &photos); let (c, jobs) = go("2.0.0"); let c = c.unwrap(); assert_eq!((c.good, c.text.as_str()), (true, "This is the new version, 2.0.0.")); assert_eq!(read(&up.join("started")), "2.0.0\n", "said at once"); assert!(mine.exists()); for f in jobs { f(); } assert!(!mine.exists() && photos.exists(), "whatever the record says"); assert_eq!(names(&up), ["SwoopDive-notes.txt", "state.json"]); assert!(go("2.0.0").0.is_none(), "it is told once");
    record("swap", &photos); fs::write(up.join("result"), "start\n").unwrap(); let (c, jobs) = go("1.0.0"); let c = c.unwrap(); assert_eq!((c.good, c.text.as_str()), (false, "The update to 2.0.0 did not work, and you still have 1.0.0. The new version did not start.")); for f in jobs { f(); } assert_eq!(names(&up), ["SwoopDive-notes.txt", "state.json"]); record("copy", &photos); assert!(go("1.0.0").0.is_none(), "it ended while it was copied: nothing was changed"); fs::write(up.join("swap.json"), "not a record").unwrap(); assert!(go("1.0.0").0.is_none()); fs::remove_dir_all(&d).unwrap();
}

/// An AppImage is one file; here it is a small script that says its version.
#[cfg(unix)]
mod image {
    use super::*;
    use std::os::unix::fs::PermissionsExt;
    fn program(at: &Path, version: &str, more: &str) { fs::write(at, format!("#!/bin/sh\n# {version}\necho \"{version} $*\" >> \"{}\"\n{more}\n", at.parent().unwrap().join("opened").to_string_lossy().replace('"', "\\\"").replace('$', "\\$"))).unwrap(); fs::set_permissions(at, fs::Permissions::from_mode(0o755)).unwrap(); }
    fn version(at: &Path) -> String { read(at).lines().nth(1).unwrap_or("").replace("# ", "") }
    fn world(more: &str) -> (PathBuf, PathBuf, Swap, Made, Seen) {
        let d = place(); let apps = d.join("apps"); fs::create_dir_all(&apps).unwrap(); let image = apps.join("SwoopDive.AppImage"); program(&image, "1.0.0", ""); let new = d.join("data/update/new"); fs::create_dir_all(new.parent().unwrap()).unwrap(); program(&image, "2.0.0", more); fs::rename(&image, &new).unwrap(); program(&image, "1.0.0", "");
        let (mut o, seen) = setup(&d, "1.0.0"); o.platform = "linux".into(); o.exec = "/tmp/.mount_x/usr/lib/swoopdive/swoopdive".into(); o.image = Some(image.clone()); o.args = vec!["--hidden".into(), "a b".into()]; let s = Swap::new(o); assert!(s.image()); let m = made(s.prepare(&new, &want("2.0.0", "SwoopDive-2.0.0-linux-x86_64.AppImage", &new)).unwrap()); assert_eq!(version(&image), "1.0.0", "nothing has changed yet"); (d, image, s, m, seen)
    }
    fn started(d: &Path) -> String { format!("echo 2.0.0 > \"{}\"; sleep 3", d.join("data/update/started").to_string_lossy().replace('"', "\\\"").replace('$', "\\$")) }
    #[test]
    fn an_image_is_replaced_and_started_again_with_the_same_words() {
        let (d, image, s, m, seen) = world(""); program(&m.fresh, "2.0.0", &started(&d)); s.go(&m).unwrap(); assert_eq!(seen.quits.load(SeqCst), 1); assert!(until(10, || version(&image) == "2.0.0" && names(&d.join("apps")) == ["SwoopDive.AppImage", "opened"]), "{:?}", names(&d.join("apps"))); assert_eq!(read(&d.join("apps/opened")), "2.0.0 --hidden a b\n"); assert_eq!(fs::metadata(&image).unwrap().permissions().mode() & 0o777, 0o755); fs::remove_dir_all(&d).unwrap();
    }
    #[test]
    fn an_image_that_does_not_start_goes_and_the_old_one_is_back() {
        for (more, gone) in [("exit 127", false), ("", true)] { let (d, image, s, m, _) = world(more); if gone { fs::remove_file(&m.fresh).unwrap(); } s.go(&m).unwrap(); assert!(until(10, || read(&d.join("apps/opened")).ends_with("1.0.0 --hidden a b\n"))); assert_eq!(version(&image), "1.0.0"); assert_eq!(read(&d.join("data/update/result")).trim(), if gone { "gone" } else { "start" }); assert!(until(3, || names(&d.join("apps")) == ["SwoopDive.AppImage", "opened"])); fs::remove_dir_all(&d).unwrap(); }
    }
    #[test]
    fn an_image_where_nothing_may_be_written_goes_to_the_downloads() {
        let (d, image, s, m, seen) = world(""); s.leave(&m); assert!(!m.fresh.exists()); let f = d.join("data/update/new"); fs::set_permissions(d.join("apps"), fs::Permissions::from_mode(0o555)).unwrap(); if !system::writable(&d.join("apps")) { let Prepared::Hand(h) = s.prepare(&f, &want("2.0.0", "S.AppImage", &f)).unwrap() else { panic!() }; assert!(h.text.contains("make it executable") && h.line.is_none()); assert_eq!(*seen.shown.lock().unwrap(), [d.join("Downloads/S.AppImage")]); } fs::set_permissions(d.join("apps"), fs::Permissions::from_mode(0o755)).unwrap(); assert_eq!(version(&image), "1.0.0"); fs::remove_dir_all(&d).unwrap();
    }
    #[test]
    fn a_copy_that_went_wrong_is_not_put_in() { let (d, image, s, m, _) = world(""); s.leave(&m); let f = d.join("data/update/new"); let w = Want { sha256: "0".repeat(64), ..want("2.0.0", "x", &f) }; assert!(s.prepare(&f, &w).unwrap_err().text.contains("could not be copied")); assert_eq!((version(&image).as_str(), names(&d.join("apps"))), ("1.0.0", vec!["SwoopDive.AppImage".to_string()])); fs::remove_dir_all(&d).unwrap(); }
}

/// The disk image of a Mac, with made-up apps in it. `open` is a small script here, so nothing is really opened.
#[cfg(target_os = "macos")]
mod disk {
    use super::*;
    use std::os::unix::fs::PermissionsExt;
    use std::process::Command;
    const ID: &str = "com.swoopdive.swaptest";
    fn run(c: &str, a: &[&str]) { let r = Command::new(c).args(a).output().unwrap(); assert!(r.status.success(), "{c} {a:?}: {}", String::from_utf8_lossy(&r.stderr)); }
    fn app(at: &Path, version: &str, id: &str, needs: &str) {
        let c = at.join("Contents"); fs::create_dir_all(c.join("MacOS")).unwrap(); fs::write(c.join("MacOS/SwoopDive"), format!("#!/bin/sh\necho {version}\n")).unwrap(); fs::set_permissions(c.join("MacOS/SwoopDive"), fs::Permissions::from_mode(0o755)).unwrap();
        fs::write(c.join("Info.plist"), format!("<?xml version=\"1.0\" encoding=\"UTF-8\"?><!DOCTYPE plist PUBLIC \"-//Apple//DTD PLIST 1.0//EN\" \"http://www.apple.com/DTDs/PropertyList-1.0.dtd\"><plist version=\"1.0\"><dict><key>CFBundleIdentifier</key><string>{id}</string><key>CFBundleExecutable</key><string>SwoopDive</string><key>CFBundlePackageType</key><string>APPL</string><key>CFBundleShortVersionString</key><string>{version}</string><key>LSMinimumSystemVersion</key><string>{needs}</string></dict></plist>")).unwrap(); run("/usr/bin/codesign", &["--force", "--sign", "-", &at.to_string_lossy()]);
    }
    fn says(at: &Path) -> String { read(&at.join("Contents/MacOS/SwoopDive")).lines().last().unwrap_or("").replace("echo ", "") }
    /// `hdiutil create` makes one at a time.
    static TURN: Mutex<()> = Mutex::new(());
    fn world(fill: impl Fn(&Path)) -> (PathBuf, PathBuf, PathBuf) { let d = place(); let old = d.join("Applications/SwoopDive.app"); app(&old, "1.0.0", ID, "12.0"); let b = d.join("box"); fs::create_dir(&b).unwrap(); fill(&b); let f = d.join("new.dmg"); let _t = TURN.lock().unwrap_or_else(|e| e.into_inner()); run("/usr/bin/hdiutil", &["create", "-quiet", "-srcfolder", &b.to_string_lossy(), "-volname", "SwoopDive", "-fs", "HFS+", "-format", "ULMO", &f.to_string_lossy()]); (d, old, f) }
    fn swap(d: &Path, old: &Path, version: &str) -> (Swap, Seen) {
        let (mut o, seen) = setup(d, version); o.exec = old.join("Contents/MacOS/SwoopDive"); o.id = ID.into(); o.system = "27.2.1".into(); let open = d.join("open.sh"); o.opener = open.to_string_lossy().into_owned(); let q = |p: PathBuf| p.to_string_lossy().replace('\'', "'\\''");
        fs::write(&open, format!("#!/bin/sh\nv=$(tail -1 \"$2/Contents/MacOS/SwoopDive\" | cut -c6-) || exit 1\necho \"$v\" >> '{}'\n[ \"$v\" = 2.0.0 ] && [ ! -e '{}' ] && echo \"$v\" > '{}'\nexit 0\n", q(d.join("opened")), q(d.join("mute")), q(d.join("data/update/started")))).unwrap(); fs::set_permissions(&open, fs::Permissions::from_mode(0o755)).unwrap(); (Swap::new(o), seen)
    }
    fn good(b: &Path) { app(&b.join("SwoopDive.app"), "2.0.0", ID, "12.0"); std::os::unix::fs::symlink("/Applications", b.join("Applications")).unwrap(); }
    #[test]
    fn the_new_app_takes_the_place_of_the_old_one_or_the_old_one_comes_back() {
        let (d, old, f) = world(good); let w = want("2.0.0", "SwoopDive-2.0.0-mac-arm64.dmg", &f); let (s, seen) = swap(&d, &old, "1.0.0"); let apps = d.join("Applications");
        fs::write(d.join("mute"), "").unwrap(); let m = made(s.prepare(&f, &w).unwrap()); assert_eq!((says(&m.fresh).as_str(), says(&old).as_str()), ("2.0.0", "1.0.0")); assert_eq!(names(&d.join("data/update")), ["swap.json"], "the disk image is closed again"); s.go(&m).unwrap(); assert!(until(20, || read(&d.join("opened")) == "2.0.0\n1.0.0\n"), "{}", read(&d.join("opened"))); assert_eq!(says(&old), "1.0.0"); assert!(until(3, || names(&apps) == ["SwoopDive.app"])); let c = s.settle(|f| f()).unwrap(); assert!(!c.good && c.text.ends_with("The new version did not start."));
        fs::remove_file(d.join("mute")).unwrap(); fs::remove_file(d.join("opened")).unwrap(); let m = made(s.prepare(&f, &w).unwrap()); s.go(&m).unwrap(); assert!(until(20, || says(&old) == "2.0.0" && names(&apps) == ["SwoopDive.app"])); assert_eq!((read(&d.join("opened")).as_str(), seen.quits.load(SeqCst)), ("2.0.0\n", 2)); assert!(swap(&d, &old, "2.0.0").0.settle(|f| f()).unwrap().good); assert!(names(&d.join("data/update")).is_empty()); fs::remove_dir_all(&d).unwrap();
    }
    #[test]
    fn only_swoopdive_itself_whole_and_in_that_version() {
        type Fill = fn(&Path); let all: [(Fill, &str); 5] = [(|b| app(&b.join("SwoopDive.app"), "2.0.0", "com.example.other", "12.0"), "is not SwoopDive 2.0.0"), (|b| app(&b.join("SwoopDive.app"), "1.9.0", ID, "12.0"), "is not SwoopDive 2.0.0"), (|b| app(&b.join("SwoopDive.app"), "2.0.0", ID, "99.0"), "needs macOS 99.0"), (|b| { good(b); app(&b.join("Second.app"), "2.0.0", ID, "12.0"); }, "is not SwoopDive"), (|b| { good(b); fs::write(b.join("SwoopDive.app/Contents/MacOS/SwoopDive"), "#!/bin/sh\n").unwrap(); }, "damaged")];
        for (fill, words) in all { let (d, old, f) = world(fill); let (s, seen) = swap(&d, &old, "1.0.0"); let e = s.prepare(&f, &want("2.0.0", "x.dmg", &f)).unwrap_err(); assert!(e.said && e.text.contains(words) && e.text.ends_with("Your SwoopDive is as it was."), "{}", e.text); assert_eq!((says(&old), names(&d.join("Applications")), names(&d.join("data/update")), seen.quits.load(SeqCst)), ("1.0.0".into(), vec!["SwoopDive.app".to_string()], vec![], 0)); fs::remove_dir_all(&d).unwrap(); }
        let (d, old, f) = world(good); let w = want("2.0.0", "S.dmg", &f); fs::write(&f, "no disk image").unwrap(); let (s, _) = swap(&d, &old, "1.0.0"); assert!(s.prepare(&f, &w).unwrap_err().text.contains("disk image could not be opened")); fs::set_permissions(d.join("Applications"), fs::Permissions::from_mode(0o555)).unwrap(); let Prepared::Hand(h) = s.prepare(&f, &w).unwrap() else { panic!() }; assert!(h.text.contains("drag SwoopDive into Applications")); fs::set_permissions(d.join("Applications"), fs::Permissions::from_mode(0o755)).unwrap(); fs::remove_dir_all(&d).unwrap();
    }
    #[test]
    fn once_signed_by_a_team_never_by_somebody_else() {
        // the answer of codesign is made up: no certificate is needed for it
        let (d, old, f) = world(good); let (mut o, _) = setup(&d, "1.0.0"); o.exec = old.join("Contents/MacOS/SwoopDive"); o.id = ID.into(); o.run = Box::new(|c, a, t| { let mut r = system::run(c, a, t); if a.first() == Some(&"-dv") { r.err = "TeamIdentifier=ABCDE12345\n".into(); } r }); let e = Swap::new(o).prepare(&f, &want("2.0.0", "x.dmg", &f)).unwrap_err(); assert!(e.text.contains("not signed by the maker of your SwoopDive"), "{}", e.text); assert_eq!(says(&old), "1.0.0"); fs::remove_dir_all(&d).unwrap();
    }
}
/// The scripts are the ones that are out, word for word, as far as the Mac goes: two versions of SwoopDive have to understand each other.
#[test]
fn the_script_is_the_one_of_the_version_with_electron() {
    let js = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../app/lib/swap.js"); if !js.exists() { return; } let t = read(&js).replace("\r\n", "\n"); let a = t.find("const SCRIPT = `\n").unwrap() + 17; let b = t[a..].find("`;").unwrap() + a; assert_eq!(t[a..b].replace("\\\\", "\\").replace("\\$", "$").replace("\\`", "`").trim(), swoopdive_update::swap::SCRIPT.replace("\r\n", "\n").trim());
}
