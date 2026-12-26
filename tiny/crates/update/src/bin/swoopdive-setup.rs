//! Called by the Windows installer. It has no window, says nothing, and answers with its exit code; what it does is in setup.rs.
//!   webview <folder> [--silent]            0: Microsoft's WebView2 is there, or has been fetched; 1: it is not
//!   close   <app> <seconds>                0: no program out of this folder runs any more
//!   aside   <app>                          0: the old version is out of the way
//!   start   <app> <version> <seconds>      starts the new version after an update; 0: it runs, and the old one is deleted; 1: it does not, and the old one is back
//!   back    <app> <word>                   the old version is put back; the word says why
//!   done    <app>                          the old version is not needed any more
//!   tell    <app> <word>                   nothing was changed; the version that is there reads the word at its next start
//! Every step is written down with its time in %TEMP%\swoopdive-setup.log: what went wrong on somebody's computer can be read there.
#![cfg_attr(windows, windows_subsystem = "windows")]

#[cfg(windows)]
fn main() {
    use std::path::{Path, PathBuf}; use std::process::Command; use std::time::Duration; use swoopdive_update::{setup, system};
    const PROGRAM: &str = "SwoopDive.exe"; let args: Vec<String> = std::env::args().skip(1).collect(); let arg = |i: usize| args.get(i).map(String::as_str).unwrap_or(""); let dir = PathBuf::from(arg(1)); let most = Duration::from_secs(20); let secs = |i: usize| Duration::from_secs(arg(i).parse().unwrap_or(0));
    let roaming = PathBuf::from(std::env::var_os("APPDATA").unwrap_or_default()); let open = |args: &[&str]| { let mut c = Command::new(dir.join(PROGRAM)); c.args(args).current_dir(&dir); system::apart(&mut c); c.spawn() };
    let undo = |at: &[PathBuf], word: &str| { setup::tell(at, word); setup::close(&dir, Duration::ZERO); let was = setup::back(&dir, PROGRAM, most).unwrap_or(false); if was { let _ = open(&[]); } };
    let began = std::time::Instant::now(); let log = |what: String| { use std::io::Write; let f = std::env::temp_dir().join("swoopdive-setup.log"); if std::fs::metadata(&f).is_ok_and(|m| m.len() > 200_000) { let _ = std::fs::remove_file(&f); } let at = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0); if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(f) { let _ = writeln!(f, "{at} +{} ms  {what}", began.elapsed().as_millis()); } };
    log(format!("{args:?}"));
    let ok = match arg(0) {
        "webview" => match setup::webview() { Some(v) => { log(format!("WebView2 {v}")); true } None => { log("no WebView2, so it is fetched".into()); let r = setup::get_webview(Path::new(arg(1)), args.iter().any(|a| a == "--silent")); if let Err(e) = &r { log(format!("WebView2: {e}")); } r.is_ok() } },
        "close" => setup::close(&dir, secs(2)), "aside" => setup::aside(&dir, PROGRAM, most).map_err(|e| log(format!("aside: {e}; still in the folder: {:?}", setup::inside(&dir)))).is_ok(), "tell" => { setup::tell(&setup::begun(&roaming, None), arg(2)); true } "done" => { setup::done(&dir, PROGRAM); true } "back" => { undo(&setup::begun(&roaming, None), arg(2)); true }
        "start" => { let at = setup::begun(&roaming, Some(arg(2))); for d in &at { let _ = std::fs::remove_file(d.join("started")); } let good = match open(&["--updated"]) { Ok(mut p) => at.is_empty() || setup::watch(&at, secs(3), || matches!(p.try_wait(), Ok(None))), Err(_) => false }; if good { setup::done(&dir, PROGRAM); } else { undo(&at, "start"); } good }
        _ => false,
    };
    log(format!("{} -> {ok}", arg(0)));
    std::process::exit(if ok { 0 } else { 1 });
}
#[cfg(not(windows))]
fn main() { eprintln!("This belongs to the installer for Windows."); std::process::exit(2); }
