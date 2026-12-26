//! `os` and `process`: what this code asks of them.
use std::env;

/// `os.tmpdir()`
pub fn tmpdir() -> String {
    let names: &[&str] = if cfg!(windows) { &["TEMP", "TMP"] } else { &["TMPDIR", "TMP", "TEMP"] };
    let t = names.iter().find_map(|n| env::var(n).ok().filter(|v| !v.is_empty())).unwrap_or_else(|| if cfg!(windows) { format!("{}\\temp", env::var("SystemRoot").unwrap_or_else(|_| "C:\\Windows".into())) } else { "/tmp".into() });
    if t.len() > 1 && !t.ends_with(":\\") { t.trim_end_matches(['/', '\\']).to_string() } else { t }
}
/// `os.homedir()`
pub fn homedir() -> String {
    env::var(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).unwrap_or_default()
}
/// `process.env[name] || ''`
pub fn var(name: &str) -> String {
    env::var(name).unwrap_or_default()
}
/// `process.platform`: darwin, win32, linux. Under Node it is Node's, so that a test can say it is another one.
pub fn platform() -> &'static str {
    match &*super::global("process").get("platform").text() {
        "darwin" => return "darwin",
        "win32" => return "win32",
        "linux" => return "linux",
        _ => {}
    }
    match env::consts::OS {
        "macos" => "darwin",
        "windows" => "win32",
        o => o,
    }
}
pub fn pid() -> u32 {
    std::process::id()
}
#[cfg(unix)]
unsafe extern "C" {
    fn getuid() -> u32;
}
/// `process.getuid()`, None on Windows
pub fn uid() -> Option<u32> {
    #[cfg(unix)]
    // SAFETY: it takes nothing and cannot fail
    return Some(unsafe { getuid() });
    #[cfg(not(unix))]
    None
}
/// Whether a process of this number is there (`process.kill(pid, 0)`, where EPERM is a yes)
pub fn alive(pid: f64) -> bool {
    let not_ours = Some(if cfg!(windows) { 5 } else { 1 });
    pid >= 1.0 && pid <= i32::MAX as f64 && crate::proc::signal(pid as u32, 0).map_or_else(|e| e.raw_os_error() == not_ours, |_| true)
}
/// `os.uptime()`, in seconds
pub fn uptime() -> f64 {
    #[cfg(target_os = "macos")]
    {
        unsafe extern "C" {
            fn sysctlbyname(name: *const std::ffi::c_char, old: *mut std::ffi::c_void, len: *mut usize, new: *const std::ffi::c_void, n: usize) -> i32;
        }
        let mut tv = [0i64; 2];
        let mut len = 16;
        // SAFETY: the buffer is as long as `len` says
        if unsafe { sysctlbyname(c"kern.boottime".as_ptr(), tv.as_mut_ptr().cast(), &mut len, std::ptr::null(), 0) } != 0 {
            return 0.0;
        }
        let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0.0, |d| d.as_secs_f64());
        (now - tv[0] as f64).floor()
    }
    #[cfg(target_os = "linux")]
    {
        std::fs::read_to_string("/proc/uptime").ok().and_then(|t| t.split(' ').next()?.parse().ok()).unwrap_or(0.0)
    }
    #[cfg(windows)]
    {
        #[link(name = "kernel32")]
        unsafe extern "system" {
            fn GetTickCount64() -> u64;
        }
        // SAFETY: it takes nothing and cannot fail
        unsafe { GetTickCount64() as f64 / 1000.0 }
    }
    #[cfg(not(any(target_os = "macos", target_os = "linux", windows)))]
    0.0
}
