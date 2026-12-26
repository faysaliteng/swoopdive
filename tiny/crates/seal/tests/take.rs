//! The taking over and the way back, with made-up folders only.
use base64::{engine::general_purpose::STANDARD, Engine};
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};
use swoopdive_seal::{format::Key, take::*, Seal};

/// Written as Electron and Node write it: Rust puts `\\?\` before the whole places of Windows, and no version of the app has ever noted one like that.
fn temp(name: &str) -> PathBuf { let t = fs::canonicalize(env!("CARGO_TARGET_TMPDIR")).unwrap(); let t = PathBuf::from(t.to_str().unwrap().trim_start_matches(r"\\?\")); let d = t.join(format!("take {name} ü-{}", std::process::id())); let _ = fs::remove_dir_all(&d); fs::create_dir_all(&d).unwrap(); d }
fn key() -> Key { if cfg!(windows) { Key::windows(&[7; 32]).unwrap() } else if cfg!(target_os = "macos") { Key::mac(b"made up") } else { Key::linux(Some(b"made up")) } }
fn put(d: &Path, n: &str, b: impl AsRef<[u8]>) { let p = d.join(n); fs::create_dir_all(p.parent().unwrap()).unwrap(); fs::write(p, b).unwrap(); }
fn sealed(d: &Path, v: &Value) -> String { STANDARD.encode(Seal::with(key(), d).seal(v.to_string().as_bytes()).unwrap()) }
fn opened(d: &Path, n: &str) -> Value { serde_json::from_slice(&Seal::with(key(), d).open(&STANDARD.decode(fs::read(d.join(n)).unwrap()).unwrap()).unwrap()).unwrap() }
/// Every file with its content and the time of its last change.
fn all(d: &Path) -> BTreeMap<String, (Vec<u8>, SystemTime)> {
    fn go(d: &Path, at: &str, m: &mut BTreeMap<String, (Vec<u8>, SystemTime)>) { let Ok(r) = fs::read_dir(d) else { return }; for e in r.flatten() { let n = format!("{at}{}", e.file_name().to_string_lossy()); let p = e.path(); if p.is_dir() { go(&p, &format!("{n}/"), m); } else { m.insert(n, (fs::read(&p).unwrap_or_default(), fs::metadata(&p).map(|m| m.modified().unwrap()).unwrap_or(SystemTime::UNIX_EPOCH))); } } }
    let mut m = BTreeMap::new(); go(d, "", &mut m); m
}
fn without(m: BTreeMap<String, (Vec<u8>, SystemTime)>, not: &[&str]) -> BTreeMap<String, Vec<u8>> { m.into_iter().filter(|(k, _)| !not.iter().any(|n| k == n || k.starts_with(&format!("{n}/")))).map(|(k, v)| (k, v.0)).collect() }
const NOTE: &str = "taken-over.json";
fn read(d: &Path, n: &str) -> String { fs::read_to_string(d.join(n)).unwrap_or_default() }

/// What somebody has who has used SwoopDive for a while.
fn old(d: &Path) -> PathBuf {
    let o = d.join("SwoopDive"); let picture = o.join("pasted").join("1b").join("Grün.png");
    put(&o, "settings.json", "{ \"backend\": \"openai\" }"); put(&o, "keys.bin", sealed(&o, &json!({ "openai": "made up" }))); put(&o, "jobs.bin", sealed(&o, &json!({ "saved": [], "past": [{ "task": "x", "files": [{ "path": picture.to_string_lossy(), "pasted": true }] }] })));
    for n in ["memory", "skills", "voice", "schedule", "standby", "watch", "sounds"] { put(&o, &format!("{n}.bin"), sealed(&o, &json!({ "n": n }))); } for n in ["wallet.json", "grants.json", "permissions.json"] { put(&o, n, "{}"); }
    put(&o, "pasted/1b/Grün.png", [1, 2, 3]); put(&o, "journal/journal.jsonl", "enc:AAAA\n"); put(&o, "log/2026-12-26.log", "AAAA\n"); put(&o, "voice/kws/model.onnx", vec![9u8; 700_000]); put(&o, "voice/tts.json", "{}"); put(&o, "memory.bin.unread", "damaged"); put(&o, "from-tomorrow.bin", "?");
    put(&o, "settings.json.new", "{ \"back"); put(&o, "voice/half.new/x", "x"); put(&o, "Something new/x", "x"); for n in ["Cache/a", "Local Storage/leveldb/1", "GPUCache/b", "Preferences", "Cookies", "update/state.json", ".DS_Store"] { put(&o, n, "x"); } put(&o, "Local State", "{\"os_crypt\":{\"encrypted_key\":\"AAAA\"}}"); o
}
const NOT: [&str; 11] = ["settings.json.new", "voice/half.new", "Something new", "Cache", "Local Storage", "GPUCache", "Preferences", "Cookies", "update", ".DS_Store", if cfg!(windows) { "-" } else { "Local State" }];

#[test]
fn everything_comes_along_and_the_old_folder_stays() {
    let d = temp("all"); let (o, n) = (old(&d), d.join("SwoopDive neu")); let was = all(&o); let r = take_over(&o, &n).unwrap(); assert_eq!(r.how, "taken"); assert_eq!(r.left, ["Something new"]); assert_eq!(r.problems, [""; 0]); assert!(r.taken.contains(&"from-tomorrow.bin".into()) && r.taken.contains(&"voice".into()));
    assert!(all(&o) == was, "the old folder has changed"); assert_eq!(without(all(&n), &[NOTE]), without(was.clone(), &NOT)); assert_eq!(all(&n)["log/2026-12-26.log"].1, was["log/2026-12-26.log"].1); assert!(!d.join("SwoopDive neu.taking").exists());
    #[cfg(unix)] { use std::os::unix::fs::PermissionsExt; assert_eq!(fs::metadata(&n).unwrap().permissions().mode() & 0o777, 0o700); assert_eq!(fs::metadata(n.join("keys.bin")).unwrap().permissions().mode() & 0o777, 0o600); }
    // The next starts: nothing more happens, and what the user has changed here stays.
    put(&n, "settings.json", "{ \"backend\": \"gemini\" }"); let r = take_over(&o, &n).unwrap(); assert_eq!((r.how, r.old_used_since), ("already", false)); assert!(read(&n, "settings.json").contains("gemini"));
    // The old version was used once more, and the user wants that state.
    let f = fs::File::options().write(true).open(o.join("keys.bin")).unwrap(); f.set_modified(SystemTime::now() + Duration::from_secs(9)).unwrap(); drop(f); assert!(take_over(&o, &n).unwrap().old_used_since);
    let r = take_over_again(&o, &n).unwrap(); assert_eq!(r.how, "taken"); assert!(read(&n, "settings.json").contains("openai")); assert!(read(&r.aside.unwrap(), "settings.json").contains("gemini")); assert!(!take_over(&o, &n).unwrap().old_used_since); fs::remove_dir_all(&d).unwrap();
}

#[test]
fn who_has_a_state_keeps_it() {
    let d = temp("own"); let o = old(&d); let n = d.join("n"); put(&n, "keys.bin", "mine"); let was = all(&n); assert_eq!(take_over(&o, &n).unwrap().how, "own"); assert!(all(&n) == was); assert_eq!(take_over(&o, &o).unwrap().how, "own");
    assert_eq!(take_over(&d.join("nothing"), &d.join("m")).unwrap().how, "fresh"); assert!(!d.join("m").exists()); put(&d.join("empty"), "Cache/x", "x"); assert_eq!(take_over(&d.join("empty"), &d.join("m")).unwrap().how, "fresh");
    // Something is in the new folder, but no state: it stays, and gives way where it is in the way.
    let n = d.join("begun"); put(&n, "WebKit/x", "x"); put(&n, "log/2026-12-26.log", "other"); assert_eq!(take_over(&o, &n).unwrap().how, "taken"); assert_eq!((read(&n, "WebKit/x"), read(&n, "log/2026-12-26.log"), read(&n, "log/2026-12-26.log.unread")), ("x".into(), "AAAA\n".into(), "other".into())); fs::remove_dir_all(&d).unwrap();
}

#[test]
fn deepdive_comes_along_too() {
    let d = temp("deepdive"); let o = old(&d); fs::rename(&o, d.join("Deepdive")).unwrap(); assert_eq!(take_over(&o, &d.join("n")).unwrap().how, "taken"); assert_eq!(read(&d.join("n"), "sealed-as.txt"), if cfg!(target_os = "macos") { "Deepdive" } else { "" }); assert!(!read(&d.join("n"), "keys.bin").is_empty()); fs::remove_dir_all(&d).unwrap();
}

#[test]
fn cut_off_anywhere_it_goes_on() {
    let d = temp("cut"); let o = old(&d); let want = without(all(&o), &NOT); let n = d.join("n"); let stage = d.join("n.taking");
    // While it was copying: begins again, and does not take the half file.
    put(&stage, "keys.bin", "hal"); assert_eq!(take_over(&o, &n).unwrap().how, "taken"); assert_eq!(without(all(&n), &[NOTE]), want);
    // While it was putting in place, after each piece.
    let pieces: Vec<_> = fs::read_dir(&n).unwrap().flatten().map(|e| e.file_name()).filter(|f| f != NOTE).collect();
    for k in 0..=pieces.len() { fs::create_dir_all(&stage).unwrap(); for p in &pieces[..k] { fs::rename(n.join(p), stage.join(p)).unwrap(); } fs::rename(n.join(NOTE), stage.join(NOTE)).unwrap(); let r = take_over(&o, &n).unwrap(); assert_eq!(r.how, "taken", "{k}"); assert!(r.taken.len() > 10); assert_eq!(without(all(&n), &[NOTE]), want, "{k}"); assert!(!stage.exists()); }
    fs::remove_dir_all(&d).unwrap();
}

/// A program that is killed in the middle, again and again: after each time there is nothing in the new folder, or everything after the next start.
#[test]
fn killed_at_any_moment() {
    let probe = Path::new(env!("CARGO_TARGET_TMPDIR")).with_file_name(if cfg!(debug_assertions) { "debug" } else { "release" }).join("examples").join(if cfg!(windows) { "probe.exe" } else { "probe" }); if !probe.exists() { eprintln!("left out: cargo build --examples"); return; }
    let d = temp("killed"); let o = old(&d); for i in 0..60 { put(&o, &format!("log/x{i}.log"), vec![i; 30_000]); } let was = all(&o); let want = without(was.clone(), &NOT); let mut cut = 0;
    let run = |to: &Path| std::process::Command::new(&probe).arg("take").arg(&o).arg(to).stdout(std::process::Stdio::null()).spawn().unwrap(); /* the first time is slower than all that follow: the shortest of four counts, or most of the forty would be over before they are killed */ let whole = (0..4).map(|k| { let t = std::time::Instant::now(); run(&d.join(format!("whole{k}"))).wait().unwrap(); t.elapsed() }).min().unwrap();
    for i in 0..40u32 { let n = d.join(format!("n{i}")); let mut p = run(&n); std::thread::sleep(whole * i / 40); if p.try_wait().unwrap().is_none() { cut += 1; } let _ = p.kill(); p.wait().unwrap(); let r = take_over(&o, &n).unwrap(); assert!(matches!(r.how, "taken" | "already"), "{i}: {r:?}"); assert_eq!(without(all(&n), &[NOTE]), want, "{i}"); fs::remove_dir_all(&n).unwrap(); }
    assert!(all(&o) == was); eprintln!("cut off {cut} of 40 times, the whole takes {whole:?}"); assert!(cut > 5); fs::remove_dir_all(&d).unwrap();
}

#[cfg(unix)]
#[test]
fn what_cannot_be_read_is_told_and_what_cannot_be_written_changes_nothing() {
    use std::os::unix::fs::PermissionsExt; let mode = |p: &Path, m| fs::set_permissions(p, fs::Permissions::from_mode(m)).unwrap(); let d = temp("rights"); let o = old(&d); mode(&o.join("skills.bin"), 0); if fs::read(o.join("skills.bin")).is_ok() { eprintln!("left out: this user may read everything"); return; }
    let r = take_over(&o, &d.join("n")).unwrap(); assert_eq!(r.problems.len(), 1); assert!(r.problems[0].starts_with("skills.bin: ") && !r.taken.contains(&"skills.bin".into()) && d.join("n/keys.bin").exists()); mode(&o.join("skills.bin"), 0o600);
    let shut = d.join("shut"); fs::create_dir(&shut).unwrap(); mode(&shut, 0o500); assert!(take_over(&o, &shut.join("n")).is_err()); assert_eq!(fs::read_dir(&shut).unwrap().count(), 0); mode(&shut, 0o700); assert_eq!(take_over(&o, &shut.join("n")).unwrap().how, "taken"); fs::remove_dir_all(&d).unwrap();
}

#[cfg(unix)]
#[test]
fn not_while_the_old_one_runs() {
    let d = temp("runs"); let o = old(&d); let far = PathBuf::from(format!("/tmp/seal-probe-{}", std::process::id())); let _ = fs::remove_file(&far); let l = std::os::unix::net::UnixListener::bind(&far).unwrap(); std::os::unix::fs::symlink(&far, o.join("SingletonSocket")).unwrap();
    assert_eq!(take_over(&o, &d.join("n")).unwrap().how, "running"); assert!(!d.join("n").exists()); drop(l); assert_eq!(take_over(&o, &d.join("n")).unwrap().how, "taken"); let l = { let _ = fs::remove_file(&far); std::os::unix::net::UnixListener::bind(&far).unwrap() }; assert_eq!(go_back(&d.join("n"), &o, &Seal::with(key(), "")).unwrap().how, "running"); drop(l); fs::remove_file(&far).unwrap(); fs::remove_dir_all(&d).unwrap();
}
#[cfg(windows)]
#[test]
fn not_while_the_old_one_runs() {
    use std::os::windows::fs::OpenOptionsExt; let d = temp("runs"); let o = old(&d); let l = fs::OpenOptions::new().write(true).create(true).share_mode(0).open(o.join("lockfile")).unwrap(); // as Chromium opens it
    assert_eq!(take_over(&o, &d.join("n")).unwrap().how, "running"); assert!(!d.join("n").exists()); drop(l); assert_eq!(take_over(&o, &d.join("n")).unwrap().how, "taken"); fs::remove_dir_all(&d).unwrap();
}

/// Somebody whose settings lie elsewhere, behind a link: the old version noted the place with the link in it.
#[cfg(unix)]
#[test]
fn pasted_pictures_behind_a_link() {
    let d = temp("link"); std::os::unix::fs::symlink(d.join("far"), d.join("near")).unwrap(); fs::create_dir(d.join("far")).unwrap(); let o = old(&d.join("near")); let n = d.join("n"); let seal = Seal::with(key(), &n);
    take_over(&o, &n).unwrap(); assert_eq!(settle(&n, &seal).unwrap(), 1); assert_eq!(opened(&n, "jobs.bin")["past"][0]["files"][0]["path"], json!(n.join("pasted").join("1b").join("Grün.png").to_string_lossy())); fs::remove_dir_all(&d).unwrap();
}

#[test]
fn pasted_pictures_there_and_back() {
    let d = temp("back"); let (o, n) = (old(&d), d.join("n")); let first = all(&o); let at = |d: &Path| opened(d, "jobs.bin")["past"][0]["files"][0]["path"].as_str().map(PathBuf::from).unwrap(); let seal = Seal::with(key(), &n);
    take_over(&o, &n).unwrap(); assert!(at(&n).starts_with(&o)); assert_eq!(settle(&n, &seal).unwrap(), 1); assert_eq!(at(&n), n.join("pasted").join("1b").join("Grün.png")); assert!(at(&n).exists() && at(&o).starts_with(&o)); assert_eq!(settle(&n, &seal).unwrap(), 0);
    // A while with the new version: other keys, no wallet any more, one model more.
    put(&n, "keys.bin", sealed(&n, &json!({ "openai": "another" }))); fs::remove_file(n.join("wallet.json")).unwrap(); put(&n, "voice/new/model.onnx", "m"); let here = all(&n); let r = go_back(&n, &o, &seal).unwrap(); assert_eq!((r.how, r.problems.len()), ("back", 0));
    assert_eq!(opened(&o, "keys.bin")["openai"], "another"); assert!(!o.join("wallet.json").exists() && o.join("voice/new/model.onnx").exists() && !o.join(NOTE).exists()); assert_eq!(at(&o), o.join("pasted").join("1b").join("Grün.png")); assert!(at(&o).exists());
    let kept = all(&r.aside.unwrap()); for (k, v) in &kept { assert!(first.get(k) == Some(v), "{k}"); } assert!(kept.contains_key("wallet.json") && kept.contains_key("keys.bin") && kept.contains_key("pasted/1b/Grün.png")); assert_eq!(without(all(&n), &[NOTE]), without(here, &[NOTE])); assert!(!all(&o).keys().any(|k| k.contains(".going")));
    // And later the new version once more: it takes what the old one has now, and what it had itself is put aside.
    put(&o, "keys.bin", sealed(&o, &json!({ "openai": "third" }))); let r = take_over(&o, &n).unwrap(); assert_eq!(r.how, "taken"); assert_eq!(opened(&n, "keys.bin")["openai"], "third"); assert_eq!(opened(&r.aside.unwrap(), "keys.bin")["openai"], "another"); assert!(!n.join("wallet.json").exists()); assert_eq!(settle(&n, &seal).unwrap(), 1); assert_eq!(take_over(&o, &n).unwrap().how, "already"); fs::remove_dir_all(&d).unwrap();
}

/// A disk that is too small for the models, and one that is too small for anything. `cargo test --test take -- --ignored`: it makes and mounts a small disk image.
#[cfg(target_os = "macos")]
#[test]
#[ignore]
fn a_full_disk() {
    let d = temp("full"); let run = |a: &[&str]| assert!(std::process::Command::new("/usr/bin/hdiutil").args(a).stdout(std::process::Stdio::null()).status().unwrap().success()); let (i, m) = (d.join("disk.dmg"), d.join("disk")); fs::create_dir(&m).unwrap();
    run(&["create", "-size", "8m", "-fs", "HFS+", "-volname", "Seal Probe", i.to_str().unwrap()]); run(&["attach", "-nobrowse", "-noautoopen", "-mountpoint", m.to_str().unwrap(), i.to_str().unwrap()]);
    let r = std::panic::catch_unwind(|| {
        let o = old(&m); put(&o, "voice/large.onnx", vec![5u8; 3_600_000]); let r = take_over(&o, &m.join("n")).unwrap(); assert_eq!((r.how, r.problems.len()), ("taken", 0), "{r:?}"); use std::os::unix::fs::MetadataExt; assert_eq!(fs::metadata(o.join("voice/large.onnx")).unwrap().ino(), fs::metadata(m.join("n/voice/large.onnx")).unwrap().ino(), "a second name for the same file");
        let mut fill = fs::File::create(m.join("fill")).unwrap(); let b = vec![1u8; 4096]; while std::io::Write::write_all(&mut fill, &b).is_ok() {} put(&d.join("SwoopDive"), "keys.bin", vec![1u8; 200_000]); let e = take_over(&d.join("SwoopDive"), &m.join("k")).unwrap_err(); assert_eq!(e.kind(), std::io::ErrorKind::StorageFull); assert!(!m.join("k").exists() && !m.join("k.taking").exists());
    });
    run(&["detach", "-force", m.to_str().unwrap()]); r.unwrap(); fs::remove_dir_all(&d).unwrap();
}
