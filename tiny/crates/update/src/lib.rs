//! New versions of SwoopDive: looks for one on GitHub, fetches it, checks it, and puts it in the place of the one that runs. The logic, the words, the files
//! and what the window is told are those of `app/lib/updates.js` and `app/lib/swap.js`, so that a version with Electron can bring this one, and this one the next.
//! It knows nothing of Tauri. The app gives it a few functions (see `Options` and `swap::Setup`) and calls `call`.
pub mod mac;
#[cfg(feature = "net")]
pub mod net;
pub mod release;
pub mod setup;
pub mod swap;
pub mod system;
pub mod updates;

pub use release::{file_for, newer};
pub use swap::{Came, Swap};
pub use updates::{Options, Updates};

use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::sync::Arc;

/// The name every system knows SwoopDive by: the bundle on a Mac, the taskbar and the start at login on Windows.
pub const OWN: &str = "com.akronlogic.swoopdive";
pub const NAME: &str = "SwoopDive";

/// What went wrong. `said`: a sentence for the user; anything else is put into one.
#[derive(Debug, Clone, PartialEq)]
pub struct Fault { pub text: String, pub said: bool, pub again: bool }
impl Fault {
    pub fn said(text: impl Into<String>) -> Self { Fault { text: text.into(), said: true, again: false } }
    pub fn again(text: impl Into<String>) -> Self { Fault { text: text.into(), said: true, again: true } }
}
impl From<std::io::Error> for Fault { fn from(e: std::io::Error) -> Self { Fault { text: e.to_string(), said: false, again: false } } }

/// What the window asks for: `updates` with `{ action: "look" | "install" | "stop" | "", version }`, as before. It answers at once for "" and "stop"; the other two take their time.
pub fn call(updates: &Arc<Updates>, a: &Value) -> Value {
    match a.get("action").and_then(Value::as_str).unwrap_or("") {
        "look" => { let _ = updates.look(true); updates.state() }
        "install" => match updates.install(a.get("version").and_then(Value::as_str).unwrap_or("")) { Ok(v) => v, Err(e) => json!({ "ok": false, "error": e }) },
        "stop" => { updates.stop(); json!({ "ok": true }) }
        _ => updates.state(),
    }
}

/// The folder of the parts that lie beside the program, as Electron's `process.resourcesPath`: `Contents/Resources` in a Mac app, `resources` beside the program elsewhere.
pub fn resources(exe: &Path) -> PathBuf {
    let dir = exe.parent().unwrap_or(Path::new("")); if dir.ends_with("Contents/MacOS") { dir.with_file_name("Resources") } else { dir.join("resources") }
}

/// What SwoopDive was started for. The old names stay: Claude's settings, the start at login and the old updater all hold them.
#[derive(Debug, Clone, PartialEq)]
pub enum Start {
    /// The app with its window. `hidden`: at the start of the computer, without showing itself.
    App { hidden: bool },
    /// The program for Claude, on its input and output; what follows are its own switches.
    Mcp(Vec<String>),
}
/// Reads the command line, without the program's own name. What it does not know it passes over: `--updated` from the installer, `--ozone-platform=x11` and `--no-sandbox` from a Linux
/// version with Electron, which hands its own command line on to the new one.
pub fn started_for(args: &[String]) -> Start {
    if let Some(i) = args.iter().position(|a| a == "--mcp") { return Start::Mcp(args[i + 1..].to_vec()); }
    let script = |a: &str| a.replace('\\', "/").ends_with("/bin/swoopdive.js");
    if args.len() > 1 && script(&args[0]) && args[1] == "mcp" { return Start::Mcp(args[2..].to_vec()); }
    Start::App { hidden: args.iter().any(|a| a == "--hidden") }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn s(a: &[&str]) -> Start { started_for(&a.iter().map(|x| x.to_string()).collect::<Vec<_>>()) }
    #[test]
    fn what_older_versions_left_behind_still_starts_the_right_thing() {
        assert_eq!(s(&[]), Start::App { hidden: false }); assert_eq!(s(&["--hidden"]), Start::App { hidden: true }); assert_eq!(s(&["--updated"]), Start::App { hidden: false });
        assert_eq!(s(&["--ozone-platform=x11", "--no-sandbox", "--hidden"]), Start::App { hidden: true });
        assert_eq!(s(&["/Applications/SwoopDive.app/Contents/Resources/app/core/bin/swoopdive.js", "mcp"]), Start::Mcp(vec![]));
        assert_eq!(s(&[r"C:\Users\a b\AppData\Local\Programs\SwoopDive\resources\app\core\bin\swoopdive.js", "mcp", "--allow-captcha"]), Start::Mcp(vec!["--allow-captcha".into()]));
        assert_eq!(s(&["--mcp", "--x"]), Start::Mcp(vec!["--x".into()])); assert_eq!(s(&["mcp"]), Start::App { hidden: false });
    }
    #[test]
    fn the_parts_lie_where_electron_had_them() {
        assert_eq!(resources(Path::new("/Applications/SwoopDive.app/Contents/MacOS/SwoopDive")), Path::new("/Applications/SwoopDive.app/Contents/Resources")); assert_eq!(resources(Path::new("/opt/SwoopDive/swoopdive")), Path::new("/opt/SwoopDive/resources"));
    }
}
