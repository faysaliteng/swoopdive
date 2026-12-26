//! A made-up SwoopDive for the tests of the updates and the packages: it does at its start what the real one does for an update, writes down what it was started for, and shows nothing.
//! `SWOOPDIVE_STAND_IN` is its data folder; without it, it takes the one of the real app, which is only right on a computer that is there for tests.
//! In that folder: `mute`: it runs and never says that it runs. `hangs`: the same, but it notices and ends itself, as the real one does. `broken`, `broken-<version>`: it ends at once. `life-<version>`, `life`: how many seconds it lives (20). `log.txt`: what it did.
use std::io::Write;
use std::path::PathBuf;
use swoopdive_update::{started_for, swap, Start, Swap};

fn data() -> PathBuf {
    if let Some(d) = std::env::var_os("SWOOPDIVE_STAND_IN") { return d.into(); } let v = |k: &str| PathBuf::from(std::env::var_os(k).unwrap_or_default());
    if cfg!(windows) { v("APPDATA").join("SwoopDive") } else if cfg!(target_os = "macos") { v("HOME").join("Library/Application Support/SwoopDive") } else { std::env::var_os("XDG_CONFIG_HOME").map(PathBuf::from).unwrap_or_else(|| v("HOME").join(".config")).join("SwoopDive") }
}
/// As the real one does it: out of the package.json that lies in its resources, so one program can be packed as any version.
fn version() -> String {
    let at = swoopdive_update::resources(&std::env::current_exe().unwrap_or_default()); /* the second place is that of the versions with Electron */ let there = ["app/app/package.json", "app/package.json"].iter().find_map(|f| std::fs::read_to_string(at.join(f)).ok()).and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok()); there.and_then(|v| v["version"].as_str().map(String::from)).unwrap_or_else(|| env!("CARGO_PKG_VERSION").into())
}
fn main() {
    let version = version(); let args: Vec<String> = std::env::args().skip(1).collect(); if args == ["--version"] { println!("{version}"); return; }
    if let Start::Mcp(_) = started_for(&args) { let mut l = String::new(); while std::io::stdin().read_line(&mut l).is_ok_and(|n| n > 0) { if l.contains("\"initialize\"") { println!("{{\"jsonrpc\":\"2.0\",\"id\":1,\"result\":{{\"serverInfo\":{{\"name\":\"swoopdive\",\"version\":\"{version}\"}}}}}}"); } l.clear(); } return; }
    let dir = data(); let _ = std::fs::create_dir_all(&dir); let log = |t: String| { if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(dir.join("log.txt")) { let _ = writeln!(f, "{version} {t}"); } };
    log(format!("starts as {:?} with {args:?} from {}", started_for(&args), std::env::current_exe().unwrap_or_default().display())); if dir.join("broken").exists() || dir.join(format!("broken-{version}")).exists() { log("ends at once".into()); std::process::exit(3); }
    if dir.join("hangs").exists() { swap::end_unless(|| false, std::time::Duration::from_secs(3)); }
    if !dir.join("mute").exists() && !dir.join("hangs").exists() { let s = Swap::new(swap::Setup::new(&dir, &version, || {}, PathBuf::new, |_| {})); let came = s.settle(|f| { std::thread::spawn(move || { std::thread::sleep(std::time::Duration::from_secs(4)); f(); }); }); log(format!("came: {}", came.map_or("no update before this".into(), |c| c.text))); }
    let life = [format!("life-{version}"), "life".into()].iter().find_map(|f| std::fs::read_to_string(dir.join(f)).ok()?.trim().parse().ok()).unwrap_or(20); std::thread::sleep(std::time::Duration::from_secs(life)); log("ends".into());
}
