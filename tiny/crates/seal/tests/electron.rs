//! Against real Electron: what the one has sealed the other opens, whichever of them made the key. Run it with
//! `cargo build --examples && SEAL_ELECTRON=<the program> cargo test --test electron -- --nocapture --test-threads=1`; without SEAL_ELECTRON it is left out. On Linux inside a session with a keyring: see tests/linux.sh.
//!
//! On the Mac everything happens in a keychain file of its own under a HOME of its own; the user's Keychain is neither read nor written, and no question can appear.
use base64::{engine::general_purpose::STANDARD, Engine};
use serde_json::Value;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

const TEXT: &str = "{\"openai\":\"made-up, no key\",\"note\":\"grün ✓ 漢字\"}";
/// Not beside this test: since Cargo has a folder for each test program, nothing else lies there.
fn example(name: &str) -> PathBuf { Path::new(env!("CARGO_TARGET_TMPDIR")).with_file_name(if cfg!(debug_assertions) { "debug" } else { "release" }).join("examples").join(name) }
fn temp(name: &str) -> PathBuf { let d = PathBuf::from(env!("CARGO_TARGET_TMPDIR")).join(format!("{name}-{}", std::process::id())); let _ = std::fs::remove_dir_all(&d); std::fs::create_dir_all(&d).unwrap(); d }
fn feed(c: &mut Command, text: &[u8]) -> String { let mut p = c.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().unwrap(); p.stdin.take().unwrap().write_all(text).unwrap(); String::from_utf8(p.wait_with_output().unwrap().stdout).unwrap() }
fn b64(b: &[u8]) -> String { STANDARD.encode(b) }

struct Bench { electron: String, home: PathBuf, name: String }
impl Bench {
    fn new(name: &str) -> Option<Bench> {
        let Ok(electron) = std::env::var("SEAL_ELECTRON") else { eprintln!("left out: SEAL_ELECTRON is not set"); return None; };
        let home = temp(&name.replace(' ', "-")); let b = Bench { electron, home, name: format!("Seal Probe {name}") }; if cfg!(target_os = "macos") { b.keychain(); } Some(b)
    }
    /// A keychain file of its own, the default one only for programs with this HOME.
    fn keychain(&self) {
        std::fs::create_dir_all(self.home.join("Library/Keychains")).unwrap(); std::fs::create_dir_all(self.home.join("Library/Preferences")).unwrap(); let file = self.home.join("Library/Keychains/probe.keychain-db"); let f = file.display();
        for line in [format!("create-keychain -p made-up \"{f}\""), format!("default-keychain -s \"{f}\""), format!("list-keychains -s \"{f}\""), format!("set-keychain-settings \"{f}\"")] { feed(Command::new("/usr/bin/security").arg("-i").env("HOME", &self.home), format!("{line}\n").as_bytes()); }
        let now = feed(Command::new("/usr/bin/security").arg("default-keychain").env("HOME", &self.home), b""); assert!(now.contains(&*file.to_string_lossy()), "not in a keychain of its own: nothing is tried");
    }
    fn electron(&self, more: &[(&str, &Path)], theirs: &[String]) -> Value {
        let list = self.home.join("theirs.txt"); std::fs::write(&list, theirs.join("\n")).unwrap();
        let mut c = Command::new(&self.electron); if cfg!(target_os = "linux") { c.args(["--no-sandbox", "--ozone-platform=x11"]); if let Ok(s) = std::env::var("SEAL_STORE") { c.arg(format!("--password-store={s}")); } }
        c.arg(Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/electron.js")).env("SEAL_DATA", self.home.join("data")).env("SEAL_NAME", &self.name).env("SEAL_TEXT", TEXT).env("SEAL_THEIRS", &list); if cfg!(target_os = "macos") { c.env("HOME", &self.home); } for (k, v) in more { c.env(k, v); }
        let said = feed(&mut c, b""); serde_json::from_str(said.lines().last().unwrap_or("{}")).unwrap_or(Value::Null)
    }
    fn rust(&self, op: &str, text: &[u8]) -> Value {
        let mut c = Command::new(example(if cfg!(windows) { "probe.exe" } else { "probe" })); if let Ok(s) = std::env::var("SEAL_STORE") { c.arg(format!("--password-store={s}")); } if cfg!(target_os = "macos") { c.env("HOME", &self.home); }
        serde_json::from_str(&feed(c.args([&self.name, &*self.home.join("data").to_string_lossy(), op]), text)).unwrap()
    }
}
impl Drop for Bench { fn drop(&mut self) { let _ = std::fs::remove_dir_all(&self.home); } }
fn texts() -> [String; 3] { [TEXT.into(), "x".repeat(4096), "0123456789abcdef".into()] }

/// Two programs: Electron and `probe`.
#[cfg(not(target_os = "macos"))]
#[test]
fn both_ways() {
    let Some(b) = Bench::new("Electron first") else { return }; let e = b.electron(&[], &[]); assert_eq!(e["ok"], true, "{e}"); assert_eq!(b.rust("state", b"")["state"], "open");
    for (s, t) in e["sealed"].as_array().unwrap().iter().zip(texts()) { assert_eq!(b.rust("open", s.as_str().unwrap().as_bytes())["b"], b64(t.as_bytes())); }
    let mine = b.rust("seal", TEXT.as_bytes())["b"].as_str().unwrap().to_string(); assert_eq!(b.electron(&[], &[mine])["theirs"][0], TEXT);
    let b = Bench::new("Rust first").unwrap(); assert_eq!(b.rust("state", b"")["state"], "new"); let mine = b.rust("seal", TEXT.as_bytes())["b"].as_str().unwrap().to_string();
    let e = b.electron(&[], &[mine]); assert_eq!(e["theirs"][0], TEXT, "{e}"); assert_eq!(b.rust("open", e["sealed"][0].as_str().unwrap().as_bytes())["b"], b64(TEXT.as_bytes()));
}

/// Without a keyring nothing is sealed, as in the app: Chromium would do it with a password that everybody knows.
#[cfg(target_os = "linux")]
#[test]
fn never_without_a_keyring() {
    let b = Bench { electron: String::new(), home: temp("basic"), name: "Seal Probe basic".into() }; let run = |op: &str| -> Value { serde_json::from_str(&feed(Command::new(example("probe")).args(["--password-store=basic", &b.name, "/nonexistent", op]), b"x")).unwrap() };
    assert_eq!((run("state")["state"].as_str(), run("state")["store"].as_str(), run("seal")["code"].as_str()), (Some("none"), Some("basic_text"), Some("no_store")));
}

/// Rust inside Electron, so that macOS has nothing to ask; and then as a program of its own, up to the question.
#[cfg(target_os = "macos")]
#[test]
fn both_ways() {
    for (name, rust_first) in [("Electron first", false), ("Rust first", true)] {
        let Some(b) = Bench::new(name) else { return }; let (i, o) = (b.home.join("in.txt"), b.home.join("out.txt")); std::fs::write(&i, "").unwrap(); let lib = example("libinside.dylib"); assert!(lib.exists());
        let mut more = vec![("SEAL_INSIDE", &*lib), ("SEAL_IN", &*i), ("SEAL_OUT", &*o)]; if rust_first { more.push(("SEAL_RUST_FIRST", Path::new("1"))); }
        let e = b.electron(&more, &[]); assert_eq!(e["ok"], true, "{name}: {e}"); assert_eq!(e["theirs"][0], TEXT, "{name}: Electron opens what Rust has sealed: {e}");
        if !rust_first { let got: Vec<&str> = e["inside"].as_array().unwrap().iter().map(|v| v.as_str().unwrap()).collect(); for (g, t) in got.iter().zip(texts()) { assert_eq!(*g, b64(t.as_bytes()), "{name}: Rust opens what Electron has sealed"); } assert_eq!(got.len(), 4); }
        // Once more, both with the key that is there now.
        let again = b.electron(&more[..3], &[e["sealed"][0].as_str().unwrap().into()]); assert_eq!(again["theirs"][0], TEXT); assert_eq!(again["theirs"][1], TEXT); assert_eq!(again["inside"][0], b64(TEXT.as_bytes()));
        // Another program: macOS would ask, and Rust knows that without a window being opened.
        let p = b.rust("open", e["sealed"][0].as_str().unwrap().as_bytes()); assert_eq!((p["state"].as_str(), p["code"].as_str()), (Some("asks"), Some("asks")), "{p}");
    }
}

/// Without Electron: a program that makes its own entry finds it again at its next start.
#[cfg(target_os = "macos")]
#[test]
fn alone_on_the_mac() {
    let Some(b) = Bench::new("Alone") else { return }; assert_eq!(b.rust("state", b"")["state"], "new"); let s = b.rust("seal", TEXT.as_bytes()); assert_eq!(s["ok"], true, "{s}"); assert_eq!(b.rust("state", b"")["state"], "open");
    assert_eq!(b.rust("open", s["b"].as_str().unwrap().as_bytes())["b"], b64(TEXT.as_bytes())); assert_eq!(b.rust("open", b64(b"v10 damaged").as_bytes())["code"], "broken"); assert_eq!(b.rust("open", b64(b"plain").as_bytes())["code"], "not_sealed");
    let about = feed(Command::new("/usr/bin/security").args(["find-generic-password", "-s", "Seal Probe Alone Safe Storage"]).env("HOME", &b.home), b""); assert!(about.contains("\"acct\"<blob>=\"Seal Probe Alone Key\""), "the name Electron looks for: {about}");
}
