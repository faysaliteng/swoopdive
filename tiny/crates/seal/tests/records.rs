//! What a user's SwoopDive with Electron has sealed (keys, history, memory) opens in this one. No Electron is started for it: the records below were made up and sealed once and for all, by the rules of
//! Chromium 150 and with another program than ours (Node's crypto), and the entry of the key is laid with the tools of each system, under the names that the version with Electron gives it.
//! While Electron could still be started this was tried against it too, both ways, on all three systems.
//!
//! On the Mac everything happens in a keychain file of its own under a HOME of its own; the user's Keychain is neither read nor written, and no question can appear.
use base64::{engine::general_purpose::STANDARD, Engine};
use serde_json::Value;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use swoopdive_seal::format::Key;

const TEXT: &str = "{\"openai\":\"made-up, no key\",\"note\":\"grün ✓ 漢字\"}";
/// The made-up password in the Keychain or the keyring. On Windows the key is 32 times the byte 7.
const PASSWORD: &str = "bWFkZS11cC1wYXNzd29yZA==";
const MAC: &str = "djEw1XcjZWx/OVZe0ZgeuvNiet/SF/wfQ8l5HuwtxxU0rZHwRJ1ZfyD0pT7uSPivcRr3oPhxSOlX84kiFRpDP51Z5Q==";
const LINUX: &str = "djExPJbYAKq1q/yPmTovhKOW6g/j25NyWvM5nnC8/kEH7nAsJ6ZVs6rSLbJze9JNDe9mLEk36AiExhMPVlqoDKLL6g==";
const WINDOWS: &str = "djEwAAECAwQFBgcICQoLY6OGAHhnuCBViMfxgzwJ15RMmq52DVdac7dBlqy5AnG7TXzA8L3yQZrFISrP11OPVtXx7vaoqiLf9TmzcMAQWQ1jUoGpvg==";

/// Not beside this test: since Cargo has a folder for each test program, nothing else lies there.
fn example(name: &str) -> PathBuf { Path::new(env!("CARGO_TARGET_TMPDIR")).with_file_name(if cfg!(debug_assertions) { "debug" } else { "release" }).join("examples").join(name) }
fn temp(name: &str) -> PathBuf { let d = PathBuf::from(env!("CARGO_TARGET_TMPDIR")).join(format!("{name}-{}", std::process::id())); let _ = std::fs::remove_dir_all(&d); std::fs::create_dir_all(&d).unwrap(); d }
/// A program that needs no words may be over before they are written: then its answer counts.
fn feed(c: &mut Command, text: &[u8]) -> String { let mut p = c.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().unwrap(); if let Err(e) = p.stdin.take().unwrap().write_all(text) { assert_eq!(e.kind(), std::io::ErrorKind::BrokenPipe, "{e}"); } String::from_utf8(p.wait_with_output().unwrap().stdout).unwrap() }
fn b64(b: &[u8]) -> String { STANDARD.encode(b) }

struct Bench { home: PathBuf, name: String }
impl Bench {
    fn new(name: &str) -> Bench { let b = Bench { home: temp(&name.replace(' ', "-")), name: format!("Seal Probe {name}") }; std::fs::create_dir_all(b.home.join("data")).unwrap(); #[cfg(target_os = "macos")] b.keychain(); b }
    /// A keychain file of its own, the default one only for programs with this HOME.
    #[cfg(target_os = "macos")]
    fn keychain(&self) {
        std::fs::create_dir_all(self.home.join("Library/Keychains")).unwrap(); std::fs::create_dir_all(self.home.join("Library/Preferences")).unwrap(); let file = self.home.join("Library/Keychains/probe.keychain-db"); let f = file.display();
        for line in [format!("create-keychain -p made-up \"{f}\""), format!("default-keychain -s \"{f}\""), format!("list-keychains -s \"{f}\""), format!("set-keychain-settings \"{f}\"")] { self.security(&line); }
        let now = feed(Command::new("/usr/bin/security").arg("default-keychain").env("HOME", &self.home), b""); assert!(now.contains(&*file.to_string_lossy()), "not in a keychain of its own: nothing is tried");
    }
    #[cfg(target_os = "macos")]
    fn security(&self, line: &str) { feed(Command::new("/usr/bin/security").arg("-i").env("HOME", &self.home), format!("{line}\n").as_bytes()); }
    /// Our side, as a program of its own.
    fn rust(&self, op: &str, text: &[u8]) -> Value {
        let mut c = Command::new(example(if cfg!(windows) { "probe.exe" } else { "probe" })); if cfg!(target_os = "macos") { c.env("HOME", &self.home); }
        serde_json::from_str(&feed(c.args([&self.name, &*self.home.join("data").to_string_lossy(), op]), text)).unwrap()
    }
}
impl Drop for Bench { fn drop(&mut self) { let _ = std::fs::remove_dir_all(&self.home); } }

/// The records of all three systems, whatever this one is.
#[test]
fn what_was_sealed_earlier_opens() {
    for (key, record) in [(Key::mac(PASSWORD.as_bytes()), MAC), (Key::linux(Some(PASSWORD.as_bytes())), LINUX), (Key::windows(&[7; 32]).unwrap(), WINDOWS)] { let b = STANDARD.decode(record).unwrap(); assert_eq!(*key.open(&b).unwrap(), TEXT.as_bytes()); if !record.starts_with(&WINDOWS[..12]) { assert_eq!(key.seal(TEXT.as_bytes()).unwrap(), b, "sealed again it is the same, so the way back is right too"); } }
}

/// `Local State` of a version with Electron: its key, sealed by Windows itself, beside what else Chromium keeps there.
#[cfg(windows)]
#[test]
fn the_key_in_local_state_is_found() {
    let b = Bench::new("Local State"); let ps = "Add-Type -AssemblyName System.Security; $k = [byte[]](,7 * 32); $s = [Security.Cryptography.ProtectedData]::Protect($k, $null, 'CurrentUser'); [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes('DPAPI') + $s)";
    let key = feed(Command::new("powershell").args(["-NoProfile", "-Command", ps]), b"").trim().to_string(); assert!(key.starts_with("RFBBUEk"), "{key}"); let file = b.home.join("data").join("Local State"); let state = serde_json::json!({ "browser": { "shortcut_migration_version": "150.0.0.0" }, "os_crypt": { "audit_enabled": true, "encrypted_key": key } }).to_string(); std::fs::write(&file, &state).unwrap();
    assert_eq!(b.rust("state", b"")["state"], "open"); let o = b.rust("open", WINDOWS.as_bytes()); assert_eq!(o["b"], b64(TEXT.as_bytes()), "{o}"); let s = b.rust("seal", TEXT.as_bytes()); assert_eq!(b.rust("open", s["b"].as_str().unwrap().as_bytes())["b"], b64(TEXT.as_bytes())); assert_eq!(std::fs::read_to_string(&file).unwrap(), state, "the file stays as it was");
}

/// The entry in the keyring as Chromium's libsecret writes it.
#[cfg(target_os = "linux")]
#[test]
fn the_password_in_the_keyring_is_found() {
    let b = Bench::new("keyring"); let state = b.rust("state", b""); if state["state"] == "none" { eprintln!("left out: this session has no keyring (scripts/linux-desk.sh has one)"); assert!(std::env::var_os("CI").is_none(), "{state}"); return; }
    let laid = Command::new("secret-tool").args(["store", "--label=Chromium Safe Storage", "application", &b.name, "xdg:schema", "chrome_libsecret_os_crypt_password_v2"]).stdin(Stdio::piped()).spawn().and_then(|mut p| { p.stdin.take().unwrap().write_all(PASSWORD.as_bytes())?; p.wait() }).expect("secret-tool is needed: sudo apt install libsecret-tools"); assert!(laid.success());
    assert_eq!(b.rust("state", b"")["state"], "open"); let o = b.rust("open", LINUX.as_bytes()); assert_eq!(o["b"], b64(TEXT.as_bytes()), "{o}"); let s = b.rust("seal", TEXT.as_bytes()); assert_eq!(s["b"], LINUX, "{s}"); let _ = Command::new("secret-tool").args(["clear", "application", &b.name]).status();
}

#[cfg(target_os = "macos")]
fn cdhash(p: &Path) -> String { let o = Command::new("/usr/bin/codesign").args(["-dvvv"]).arg(p).output().unwrap(); String::from_utf8_lossy(&o.stderr).lines().find_map(|l| l.strip_prefix("CDHash=").map(String::from)).expect("a program of this Mac has a signature") }
/// The entry in the Keychain as the version with Electron named it. That one belongs to a program with the same signature, which macOS lets in; here every program may read it.
/// An entry that only another program may read is known as such, without a window being opened.
#[cfg(target_os = "macos")]
#[test]
fn the_password_in_the_keychain_is_found() {
    for (name, who, state) in [("Everybody", "-A", "open"), ("Somebody else", "-T /usr/bin/true", "asks")] {
        let b = Bench::new(name); let file = b.home.join("Library/Keychains/probe.keychain-db"); let f = file.display(); let n = &b.name; b.security(&format!("add-generic-password -a \"{n} Key\" -s \"{n} Safe Storage\" -w {PASSWORD} {who} \"{f}\""));
        // what `security` makes is for Apple's own tools only, -A or not: which programs may come at all is said by a second list, in which a program with a signature of this Mac stands with its hash
        if state == "open" { b.security(&format!("set-generic-password-partition-list -S \"apple-tool:,apple:,cdhash:{}\" -a \"{n} Key\" -s \"{n} Safe Storage\" -k made-up \"{f}\"", cdhash(&example("probe")))); }
        assert_eq!(b.rust("state", b"")["state"], state, "{name}"); let o = b.rust("open", MAC.as_bytes()); if state == "asks" { assert_eq!(o["code"], "asks", "{o}"); continue; }
        assert_eq!(o["b"], b64(TEXT.as_bytes()), "{o}"); assert_eq!(b.rust("seal", TEXT.as_bytes())["b"], MAC);
    }
}

/// Without a keyring nothing is sealed, as in the app: Chromium would do it with a password that everybody knows.
#[cfg(target_os = "linux")]
#[test]
fn never_without_a_keyring() {
    let b = Bench::new("basic"); let run = |op: &str| -> Value { serde_json::from_str(&feed(Command::new(example("probe")).args(["--password-store=basic", &b.name, "/nonexistent", op]), b"x")).unwrap() };
    assert_eq!((run("state")["state"].as_str(), run("state")["store"].as_str(), run("seal")["code"].as_str()), (Some("none"), Some("basic_text"), Some("no_store")));
}

/// A program that makes its own entry finds it again at its next start.
#[cfg(target_os = "macos")]
#[test]
fn alone_on_the_mac() {
    let b = Bench::new("Alone"); assert_eq!(b.rust("state", b"")["state"], "new"); let s = b.rust("seal", TEXT.as_bytes()); assert_eq!(s["ok"], true, "{s}"); assert_eq!(b.rust("state", b"")["state"], "open");
    assert_eq!(b.rust("open", s["b"].as_str().unwrap().as_bytes())["b"], b64(TEXT.as_bytes())); assert_eq!(b.rust("open", b64(b"v10 damaged").as_bytes())["code"], "broken"); assert_eq!(b.rust("open", b64(b"plain").as_bytes())["code"], "not_sealed");
    let about = feed(Command::new("/usr/bin/security").args(["find-generic-password", "-s", "Seal Probe Alone Safe Storage"]).env("HOME", &b.home), b""); assert!(about.contains("\"acct\"<blob>=\"Seal Probe Alone Key\""), "the name Electron looks for: {about}");
}
