//! A Mac app is a folder: where ours lies, what its Info.plist says, and who signed it. Nothing here changes anything.
use crate::system::Ran;
use std::path::{Path, PathBuf};
use std::time::Duration;

pub type Run = dyn Fn(&str, &[&str], Duration) -> Ran + Send + Sync;

/// The app a program belongs to: /Applications/SwoopDive.app for the SwoopDive inside it; None for anything that is not started out of an app.
pub fn app_of(exec: &Path) -> Option<PathBuf> { let macos = exec.parent()?; let contents = macos.parent()?; let app = contents.parent()?; (exec.is_absolute() && macos.file_name()? == "MacOS" && contents.file_name()? == "Contents" && app.extension()? == "app").then(|| app.to_path_buf()) }

#[derive(Debug, Default, PartialEq)]
pub struct About { pub id: String, pub version: String, pub needs: String }
/// Its name for macOS, its version, and the oldest macOS it runs on. What is not there is empty.
pub fn about(app: &Path, run: &Run) -> About {
    let file = app.join("Contents").join("Info.plist"); let value = |key: &str| { let r = run("/usr/bin/plutil", &["-extract", key, "raw", "-o", "-", &file.to_string_lossy()], Duration::from_secs(10)); if r.ok { r.out.trim().to_string() } else { String::new() } };
    About { id: value("CFBundleIdentifier"), version: value("CFBundleShortVersionString"), needs: value("LSMinimumSystemVersion") }
}

/// Is the app whole, as its maker signed it?
pub fn whole(app: &Path, run: &Run) -> bool { run("/usr/bin/codesign", &["--verify", "--deep", "--strict", &app.to_string_lossy()], Duration::from_secs(120)).ok }
/// The ten letters of the Apple Developer team that signed an app; empty for one that is signed without a certificate.
pub fn team(app: &Path, run: &Run) -> String { let r = run("/usr/bin/codesign", &["-dv", &app.to_string_lossy()], Duration::from_secs(30)); r.err.lines().find_map(|l| l.strip_prefix("TeamIdentifier=")).filter(|t| t.len() == 10 && t.bytes().all(|b| b.is_ascii_alphanumeric())).unwrap_or("").to_string() }
/// Was it signed by this team, with a certificate from Apple?
pub fn by(app: &Path, team: &str, run: &Run) -> bool { run("/usr/bin/codesign", &["--verify", "--deep", "--strict", "-R", &format!("=anchor apple generic and certificate leaf[subject.OU] = \"{team}\""), &app.to_string_lossy()], Duration::from_secs(120)).ok }

/// Is `have` at least `need`? Versions of macOS, "14.2" and "12.0".
pub fn enough(have: &str, need: &str) -> bool { let n = |s: &str| s.split('.').map(|p| p.parse::<u32>().unwrap_or(0)).collect::<Vec<_>>(); let (a, b) = (n(have), n(need)); for (i, y) in b.iter().enumerate() { let x = a.get(i).copied().unwrap_or(0); if x != *y { return x > *y; } } true }
/// "27.2.1", the macOS that runs; empty elsewhere.
pub fn system() -> String { if cfg!(target_os = "macos") { let r = crate::system::run("/usr/bin/sw_vers", &["-productVersion"], Duration::from_secs(10)); if r.ok { return r.out.trim().to_string(); } } String::new() }

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn where_the_app_lies_and_which_macos_it_needs() {
        #[cfg(unix)] // on Windows no such place is a whole one
        assert_eq!(app_of(Path::new("/Applications/SwoopDive.app/Contents/MacOS/SwoopDive")).unwrap(), Path::new("/Applications/SwoopDive.app"));
        for p in ["/usr/local/bin/node", "/a/B.app/Contents/Resources/x", "B.app/Contents/MacOS/x", "/a/B/Contents/MacOS/x"] { assert!(app_of(Path::new(p)).is_none(), "{p}"); }
        for (a, b, ok) in [("14.2", "12.0", true), ("12", "12.0", true), ("12.0", "12", true), ("11.7.10", "12.0", false), ("27.2.1", "27.3", false), ("27.2.1", "", true)] { assert_eq!(enough(a, b), ok, "{a} {b}"); }
    }
}
