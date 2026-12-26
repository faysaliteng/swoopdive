//! What the Windows installer (tiny/pack/windows/installer.nsi) has done outside of its own script, through the small program `swoopdive-setup`: the old version is closed and laid aside,
//! the new one is started and watched, and when it does not say that it runs, the old one is put back. The moves are the same on every system, so they are tested on all three.
#[cfg(any(windows, test))]
use crate::system;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

/// Where the old version waits: beside the folder of the app.
pub fn aside_of(dir: &Path) -> PathBuf { let mut n = dir.file_name().unwrap_or_default().to_os_string(); n.push(".old"); dir.with_file_name(n) }
/// Does this look like a folder with SwoopDive in it? Nothing else is ever moved or deleted.
pub fn ours(dir: &Path, program: &str) -> bool { dir.is_absolute() && dir.parent().is_some_and(|p| p.parent().is_some()) && dir.join(program).is_file() }

/// A few tries, because a virus scanner or the search of the system may hold a file for a moment.
fn patient(most: Duration, mut f: impl FnMut() -> std::io::Result<()>) -> std::io::Result<()> { let end = Instant::now() + most; loop { match f() { Ok(()) => return Ok(()), Err(e) if Instant::now() >= end => return Err(e), Err(_) => std::thread::sleep(Duration::from_millis(250)) } } }

/// The old version out of the way, in one step. True when there is none, too.
pub fn aside(dir: &Path, program: &str, most: Duration) -> std::io::Result<()> {
    let old = aside_of(dir); if !ours(dir, program) { return Ok(()); } if old.exists() { if !ours(&old, program) { return Err(std::io::Error::other("a folder that is not ours lies where the old version is to wait")); } patient(most, || fs::remove_dir_all(&old))?; } patient(most, || fs::rename(dir, &old))
}
/// The old version back in its place; what is there of the new one goes. True when there was an old one.
pub fn back(dir: &Path, program: &str, most: Duration) -> std::io::Result<bool> {
    let old = aside_of(dir); if !ours(&old, program) { return Ok(false); } if dir.exists() { patient(most, || fs::remove_dir_all(dir))?; } patient(most, || fs::rename(&old, dir)).map(|_| true)
}
/// The new version runs: the old one is not needed any more. What cannot be deleted now goes at the next update.
pub fn done(dir: &Path, program: &str) { let old = aside_of(dir); if ours(&old, program) { let _ = patient(Duration::from_secs(5), || fs::remove_dir_all(&old)); } }

/// Where the updates of this user are noted: in the folder of the version without Electron, and in the one of the version with it, which began the first update to this one.
pub const HOMES: [&str; 2] = ["SwoopDive App", "SwoopDive"];
/// The notes of an update that SwoopDive itself has begun, to this version (or to any). Only then the new one says that it runs, and only then somebody can wait for it.
pub fn begun(roaming: &Path, version: Option<&str>) -> Vec<PathBuf> {
    let to = |d: &Path| fs::read(d.join("swap.json")).ok().and_then(|b| serde_json::from_slice::<serde_json::Value>(&b).ok()).filter(|r| r["step"] == "swap").map(|r| r["to"].as_str().unwrap_or("").to_string());
    HOMES.iter().map(|h| roaming.join(h).join("update")).filter(|d| to(d).is_some_and(|t| version.is_none_or(|v| v == t))).collect()
}
/// Waits until the new version says that it runs, in one of these folders. `lives`: does its process still run? True also when it only takes long.
pub fn watch(at: &[PathBuf], most: Duration, mut lives: impl FnMut() -> bool) -> bool { let end = Instant::now() + most; let there = || at.iter().any(|d| d.join("started").exists()); loop { if there() { return true; } if !lives() { return there(); } if Instant::now() >= end { return true; } std::thread::sleep(Duration::from_millis(100)); } }
/// For the old version, which reads it at its next start (`Swap::settle`).
pub fn tell(at: &[PathBuf], word: &str) { for d in at { let _ = fs::write(d.join("result"), format!("{word}\n")); } }

/// The processes whose program lies in this folder. The program for Claude is one of them, and it holds the files as much as the window does.
#[cfg(windows)]
pub fn inside(dir: &Path) -> Vec<u32> {
    use windows_sys::Win32::Foundation::{CloseHandle, INVALID_HANDLE_VALUE}; use windows_sys::Win32::System::Diagnostics::ToolHelp::*; use windows_sys::Win32::System::Threading::*;
    let want = format!("{}\\", dir.to_string_lossy().trim_end_matches('\\')).to_lowercase(); let me = std::process::id(); let mut out = vec![];
    unsafe {
        let all = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0); if all == INVALID_HANDLE_VALUE { return out; } let mut e: PROCESSENTRY32W = std::mem::zeroed(); e.dwSize = std::mem::size_of::<PROCESSENTRY32W>() as u32; let mut more = Process32FirstW(all, &mut e) != 0;
        while more {
            let p = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, e.th32ProcessID);
            if !p.is_null() { let mut b = vec![0u16; 32768]; let mut n = b.len() as u32; if QueryFullProcessImageNameW(p, PROCESS_NAME_WIN32, b.as_mut_ptr(), &mut n) != 0 && e.th32ProcessID != me && String::from_utf16_lossy(&b[..n as usize]).to_lowercase().starts_with(&want) { out.push(e.th32ProcessID); } CloseHandle(p); }
            more = Process32NextW(all, &mut e) != 0;
        }
        CloseHandle(all);
    }
    out
}
#[cfg(windows)]
fn end(pid: u32) { use windows_sys::Win32::Foundation::CloseHandle; use windows_sys::Win32::System::Threading::*; unsafe { let p = OpenProcess(PROCESS_TERMINATE | PROCESS_SYNCHRONIZE, 0, pid); if !p.is_null() { TerminateProcess(p, 0); WaitForSingleObject(p, 5000); CloseHandle(p); } } }
/// Gives the programs in this folder time to end by themselves, and then ends them. False when one is still there: it may belong to somebody with more rights.
#[cfg(windows)]
pub fn close(dir: &Path, patience: Duration) -> bool { let t = Instant::now(); while t.elapsed() < patience { if inside(dir).is_empty() { return true; } std::thread::sleep(Duration::from_millis(200)); } for _ in 0..5 { let all = inside(dir); if all.is_empty() { return true; } all.into_iter().for_each(end); std::thread::sleep(Duration::from_millis(300)); } inside(dir).is_empty() }

/// Microsoft's WebView2, in which the windows are drawn: the version that is there. Windows 11 has it, Windows 10 nearly always (it comes with Edge). `WEBVIEW2_BROWSER_EXECUTABLE_FOLDER` is Microsoft's own way to name one.
#[cfg(windows)]
pub fn webview() -> Option<String> {
    use windows_sys::Win32::System::Registry::*; const ID: &str = "{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"; if std::env::var_os("WEBVIEW2_BROWSER_EXECUTABLE_FOLDER").is_some_and(|d| Path::new(&d).join("msedgewebview2.exe").exists()) { return Some("fixed".into()); }
    for (root, key) in [(HKEY_LOCAL_MACHINE, "SOFTWARE\\WOW6432Node\\Microsoft\\EdgeUpdate\\Clients\\"), (HKEY_LOCAL_MACHINE, "SOFTWARE\\Microsoft\\EdgeUpdate\\Clients\\"), (HKEY_CURRENT_USER, "Software\\Microsoft\\EdgeUpdate\\Clients\\")] {
        let mut b = [0u16; 64]; let mut n = std::mem::size_of_val(&b) as u32; let got = unsafe { RegGetValueW(root, system::wide(format!("{key}{ID}")).as_ptr(), system::wide("pv").as_ptr(), RRF_RT_REG_SZ, std::ptr::null_mut(), b.as_mut_ptr().cast(), &mut n) } == 0;
        if got { let v = String::from_utf16_lossy(&b[..(n as usize / 2).saturating_sub(1)]); if !v.is_empty() && v != "0.0.0.0" { return Some(v); } }
    }
    // the place where Microsoft's own loader looks, which is what counts in the end
    for (root, key) in [(HKEY_LOCAL_MACHINE, "SOFTWARE\\WOW6432Node\\Microsoft\\EdgeUpdate\\ClientState\\"), (HKEY_LOCAL_MACHINE, "SOFTWARE\\Microsoft\\EdgeUpdate\\ClientState\\"), (HKEY_CURRENT_USER, "Software\\Microsoft\\EdgeUpdate\\ClientState\\")] {
        let mut b = [0u16; 1024]; let mut n = std::mem::size_of_val(&b) as u32; let got = unsafe { RegGetValueW(root, system::wide(format!("{key}{ID}")).as_ptr(), system::wide("EBWebView").as_ptr(), RRF_RT_REG_SZ, std::ptr::null_mut(), b.as_mut_ptr().cast(), &mut n) } == 0;
        if got { let d = PathBuf::from(String::from_utf16_lossy(&b[..(n as usize / 2).saturating_sub(1)])); if d.join("msedgewebview2.exe").is_file() { return Some(d.file_name().unwrap_or_default().to_string_lossy().into_owned()); } }
    }
    None
}
#[cfg(not(windows))]
pub fn webview() -> Option<String> { None }
/// Fetches WebView2 with Microsoft's own small installer, for this user, without administrator rights. The file is only started when Microsoft has signed it.
#[cfg(windows)]
pub fn get_webview(dir: &Path, silent: bool) -> Result<(), String> {
    const FROM: &str = "https://go.microsoft.com/fwlink/p/?LinkId=2124703"; let file = dir.join("MicrosoftEdgeWebview2Setup.exe");
    let r = unsafe { windows_sys::Win32::System::Com::Urlmon::URLDownloadToFileW(std::ptr::null_mut(), system::wide(FROM).as_ptr(), system::wide(&file).as_ptr(), 0, std::ptr::null_mut()) }; if r != 0 { return Err(format!("the download failed ({r:#x})")); }
    let who = signer(&file); if !who.contains("O=Microsoft Corporation,") { let _ = fs::remove_file(&file); return Err(format!("it is not signed by Microsoft ({who})")); }
    use std::process::Stdio; let mut c = std::process::Command::new(&file); if silent { c.arg("/silent"); } let mut p = c.arg("/install").stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).spawn().map_err(|e| e.to_string())?;
    let end = Instant::now() + Duration::from_secs(300); let how = loop { match p.try_wait() { Ok(Some(s)) => break s.to_string(), Ok(None) if Instant::now() < end => std::thread::sleep(Duration::from_millis(200)), _ => { let _ = p.kill(); break "nothing after 5 minutes".into(); } } }; // it must not hold up an update for ever
    let _ = fs::remove_file(&file); if webview().is_some() { Ok(()) } else { Err(format!("its installer ended with {how}")) }
}
/// Who signed a program, as Windows says it, when it accepts the signature; empty when not.
#[cfg(windows)]
pub fn signer(file: &Path) -> String {
    let shell = std::env::var("SystemRoot").unwrap_or_else(|_| "C:\\Windows".into()) + "\\System32\\WindowsPowerShell\\v1.0\\powershell.exe"; let name = file.to_string_lossy().replace('\'', "''");
    let r = system::run(&shell, &["-NoProfile", "-NonInteractive", "-Command", &format!("$s = Get-AuthenticodeSignature -LiteralPath '{name}'; if ($s.Status -eq 'Valid') {{ $s.SignerCertificate.Subject }}")], Duration::from_secs(60)); if r.ok { r.out.trim().to_string() } else { String::new() }
}

/// First of all in the app's `main`, before any window: is there something to draw the windows with? The installer sees to it, but the Store lays the app without asking, and WebView2 can be
/// removed. Where it is missing the user is asked, and with a yes it is fetched from Microsoft (out of the Store's package its page is opened: what a packaged program writes about programs into the
/// registry stays inside the package). False: the app cannot run, and the user knows why. `quiet`: started by a program or at the login, so it only says it on its error output.
#[cfg(windows)]
pub fn before_start(quiet: bool) -> bool {
    use windows_sys::Win32::UI::WindowsAndMessaging::*; if webview().is_some() { return true; } const PAGE: &str = "https://developer.microsoft.com/microsoft-edge/webview2/consumer/";
    let say = |text: &str, kind| unsafe { MessageBoxW(std::ptr::null_mut(), system::wide(text).as_ptr(), system::wide("SwoopDive").as_ptr(), kind | MB_SETFOREGROUND) }; const LACKS: &str = "SwoopDive draws its windows with Microsoft's WebView2, which this computer does not have.";
    if quiet { eprintln!("{LACKS} It is at {PAGE}"); return false; } if say(&format!("{LACKS}\n\nGet it from Microsoft now? It is free."), MB_YESNO | MB_ICONINFORMATION) != IDYES { return false; }
    let page = || { let _ = std::process::Command::new(std::env::var("SystemRoot").unwrap_or_else(|_| "C:\\Windows".into()) + "\\explorer.exe").arg(PAGE).spawn(); }; if from_store() { page(); return false; }
    match get_webview(&std::env::temp_dir(), false) { Ok(()) => true, Err(e) => { say(&format!("WebView2 could not be installed: {e}.\n\nMicrosoft's page for it opens now. Install it there and start SwoopDive again."), MB_OK | MB_ICONEXCLAMATION); page(); false } }
}
#[cfg(not(windows))]
pub fn before_start(_quiet: bool) -> bool { true }

/// Did this copy come from the Microsoft Store (or out of another package of Windows)? Then the Store brings its updates, and there is no switch for robot checks in it.
#[cfg(windows)]
pub fn from_store() -> bool { let mut n = 0; unsafe { windows_sys::Win32::Storage::Packaging::Appx::GetCurrentPackageFullName(&mut n, std::ptr::null_mut()) != 15700 } } // APPMODEL_ERROR_NO_PACKAGE
#[cfg(not(windows))]
pub fn from_store() -> bool { false }

#[cfg(test)]
mod tests {
    use super::*;
    const P: &str = "SwoopDive.exe"; const MOST: Duration = Duration::from_millis(600);
    fn place() -> PathBuf { let d = std::env::temp_dir().join(format!("swoopdive setup {}", system::mark())); fs::create_dir_all(&d).unwrap(); d }
    fn app(d: &Path, v: &str) { fs::create_dir_all(d.join("resources")).unwrap(); fs::write(d.join(P), v).unwrap(); }
    fn says(d: &Path) -> String { fs::read_to_string(d.join(P)).unwrap_or_default() }
    #[test]
    fn the_old_version_waits_beside_the_new_one_and_comes_back() {
        let t = place(); let d = t.join("SwoopDive"); app(&d, "1"); aside(&d, P, MOST).unwrap(); assert!(!d.exists()); assert_eq!(says(&aside_of(&d)), "1"); app(&d, "2"); assert!(back(&d, P, MOST).unwrap()); assert_eq!(says(&d), "1"); assert!(!aside_of(&d).exists()); assert!(!back(&d, P, MOST).unwrap(), "there is nothing to put back"); assert_eq!(says(&d), "1");
        aside(&d, P, MOST).unwrap(); app(&d, "2"); aside(&d, P, MOST).unwrap(); assert_eq!(says(&aside_of(&d)), "2", "an older one that was left there goes"); app(&d, "3"); done(&d, P); assert!(!aside_of(&d).exists()); assert_eq!(says(&d), "3"); fs::remove_dir_all(&t).unwrap();
    }
    #[test]
    fn a_folder_that_is_not_ours_is_never_touched() {
        let t = place(); let d = t.join("SwoopDive"); fs::create_dir_all(d.join("photos")).unwrap(); aside(&d, P, MOST).unwrap(); assert!(d.join("photos").exists()); done(&d, P); app(&d, "1"); fs::create_dir_all(aside_of(&d).join("photos")).unwrap(); assert!(aside(&d, P, MOST).is_err()); assert!(!back(&d, P, MOST).unwrap()); done(&d, P); assert!(aside_of(&d).join("photos").exists()); assert_eq!(says(&d), "1"); assert!(!ours(Path::new("/"), P) && !ours(Path::new("SwoopDive"), P)); fs::remove_dir_all(&t).unwrap();
    }
    #[test]
    fn the_new_version_has_to_say_that_it_runs() {
        let t = place(); let old = t.join("SwoopDive/update"); let own = t.join("SwoopDive App/update"); let d = [old.clone()]; assert!(begun(&t, None).is_empty(), "there is no folder yet"); fs::create_dir_all(&old).unwrap(); fs::create_dir_all(&own).unwrap();
        assert!(!watch(&d, MOST, || false), "it ended without a word"); assert!(watch(&d, MOST, || true), "it runs and only takes long"); let mut n = 0; assert!(watch(&d, Duration::from_secs(9), || { n += 1; if n == 2 { fs::write(old.join("started"), "2.0.0").unwrap(); } true })); assert_eq!(n, 2);
        assert!(watch(&d, MOST, || false), "it said so and handed over to one that ran already"); assert!(begun(&t, Some("2.0.0")).is_empty()); let note = |d: &Path, step: &str, to: &str| fs::write(d.join("swap.json"), format!(r#"{{"step":"{step}","from":"1.0.0","to":"{to}"}}"#)).unwrap();
        note(&old, "swap", "2.0.0"); assert_eq!(begun(&t, Some("2.0.0")), [old.clone()], "the version with Electron began it"); assert!(begun(&t, Some("2.0.1")).is_empty()); note(&own, "swap", "2.0.1"); assert_eq!(begun(&t, Some("2.0.1")), [own.clone()], "and the next one this version: the old note does not count"); assert_eq!(begun(&t, None).len(), 2); note(&own, "copy", "2.0.1"); assert_eq!(begun(&t, None), [old.clone()]);
        tell(&begun(&t, None), "start"); assert_eq!(fs::read_to_string(old.join("result")).unwrap(), "start\n"); assert!(!own.join("result").exists()); fs::remove_dir_all(&t).unwrap();
    }
    #[cfg(windows)]
    #[test]
    fn windows_is_asked() {
        assert!(!from_store()); assert_eq!(before_start(true), webview().is_some()); let me = std::env::current_exe().unwrap(); let dir = me.parent().unwrap(); assert!(!inside(dir).contains(&std::process::id())); let t = place(); let exe = t.join("ping me.exe"); fs::copy("C:\\Windows\\System32\\ping.exe", &exe).unwrap();
        let mut p = std::process::Command::new(&exe).args(["-n", "60", "127.0.0.1"]).stdout(std::process::Stdio::null()).spawn().unwrap(); std::thread::sleep(Duration::from_millis(500)); assert_eq!(inside(&t), [p.id()]); assert!(inside(&t.join("ping")).is_empty(), "a folder whose name only begins the same"); assert!(close(&t, Duration::from_millis(300))); assert!(!p.wait().unwrap().success() || inside(&t).is_empty()); fs::remove_dir_all(&t).unwrap();
        assert!(signer(Path::new("C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe")).contains("O=Microsoft Corporation,")); assert_eq!(signer(&me), "");
    }
}
