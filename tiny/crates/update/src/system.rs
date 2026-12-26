//! The few things asked of the system: starting its programs, checksums, free space, names by chance.
use crate::Fault;
use sha2::{Digest, Sha256};
use std::fs::File;
use std::io::Read;
use std::path::Path;
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Default)]
pub struct Ran { pub ok: bool, pub out: String, pub err: String }

/// Starts a program of the system with a list of arguments, never through a shell, and waits for it. It gets nothing to read, and of the environment only what it needs.
pub fn run(file: &str, args: &[&str], most: Duration) -> Ran {
    let mut c = Command::new(file); c.args(args).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped()); quiet(&mut c);
    #[cfg(unix)] { c.env_clear().env("PATH", "/usr/bin:/bin:/usr/sbin:/sbin").env("LANG", "en_US.UTF-8"); if let Some(h) = std::env::var_os("HOME") { c.env("HOME", h); } }
    let mut p = match c.spawn() { Ok(p) => p, Err(e) => return Ran { ok: false, out: String::new(), err: e.to_string() } };
    fn all(r: Option<impl Read + Send + 'static>) -> std::thread::JoinHandle<String> { std::thread::spawn(move || { let mut b = vec![]; if let Some(r) = r { let _ = r.take(4_000_000).read_to_end(&mut b); } String::from_utf8_lossy(&b).into_owned() }) }
    let (out, err) = (all(p.stdout.take()), all(p.stderr.take())); let end = Instant::now() + most;
    let ok = loop { match p.try_wait() { Ok(Some(s)) => break s.success(), Ok(None) if Instant::now() < end => std::thread::sleep(Duration::from_millis(15)), _ => { let _ = p.kill(); let _ = p.wait(); break false; } } };
    Ran { ok, out: out.join().unwrap_or_default(), err: err.join().unwrap_or_default() }
}
/// No black window for a program without one (Windows).
pub fn quiet(c: &mut Command) { #[cfg(windows)] { use std::os::windows::process::CommandExt; c.creation_flags(0x0800_0000); } let _ = c; }
/// The program goes on when this one has ended.
pub fn apart(c: &mut Command) {
    c.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
    #[cfg(unix)] { use std::os::unix::process::CommandExt; c.process_group(0); }
    #[cfg(windows)] { use std::os::windows::process::CommandExt; c.creation_flags(0x0000_0008 | 0x0000_0200); }
}

pub fn hex(b: impl AsRef<[u8]>) -> String { b.as_ref().iter().map(|x| format!("{x:02x}")).collect() }
pub fn sha256(file: &Path) -> Result<String, Fault> { let mut f = File::open(file)?; let mut h = Sha256::new(); let mut b = vec![0; 1 << 20]; loop { let n = f.read(&mut b)?; if n == 0 { break; } h.update(&b[..n]); } Ok(hex(h.finalize())) }

/// Eight letters by chance, for names that must not meet.
pub fn mark() -> String { use std::hash::{BuildHasher, Hasher}; format!("{:08x}", std::collections::hash_map::RandomState::new().build_hasher().finish() as u32) }

/// How many bytes are free where this folder lies.
#[cfg(unix)]
pub fn room(p: &Path) -> Option<u64> {
    use std::os::unix::ffi::OsStrExt; let c = std::ffi::CString::new(p.as_os_str().as_bytes()).ok()?; let mut s: libc::statvfs = unsafe { std::mem::zeroed() };
    #[allow(clippy::unnecessary_cast)] (unsafe { libc::statvfs(c.as_ptr(), &mut s) } == 0).then_some(s.f_bavail as u64 * s.f_frsize as u64)
}
#[cfg(windows)]
pub fn room(p: &Path) -> Option<u64> { let mut free = 0; (unsafe { windows_sys::Win32::Storage::FileSystem::GetDiskFreeSpaceExW(wide(p).as_ptr(), &mut free, std::ptr::null_mut(), std::ptr::null_mut()) } != 0).then_some(free) }
#[cfg(windows)]
pub fn wide(p: impl AsRef<std::ffi::OsStr>) -> Vec<u16> { use std::os::windows::ffi::OsStrExt; p.as_ref().encode_wide().chain([0]).collect() }

/// Does a process with this number still run?
#[cfg(unix)]
pub fn alive(pid: u32) -> bool { unsafe { libc::kill(pid as i32, 0) == 0 || std::io::Error::last_os_error().raw_os_error() == Some(libc::EPERM) } }

/// May files be made here?
pub fn writable(p: &Path) -> bool {
    #[cfg(unix)] { use std::os::unix::ffi::OsStrExt; std::ffi::CString::new(p.as_os_str().as_bytes()).is_ok_and(|c| unsafe { libc::access(c.as_ptr(), libc::W_OK) == 0 }) }
    #[cfg(not(unix))] { std::fs::metadata(p).is_ok_and(|m| !m.permissions().readonly()) }
}

/// The processor of this computer in Node's words, also when the program itself was made for the other one and is translated.
pub fn arch() -> &'static str {
    #[cfg(target_os = "macos")] { let mut v: i32 = 0; let mut n = 4; if unsafe { libc::sysctlbyname(c"sysctl.proc_translated".as_ptr(), (&mut v as *mut i32).cast(), &mut n, std::ptr::null_mut(), 0) } == 0 && v == 1 { return "arm64"; } }
    #[cfg(windows)] unsafe { use windows_sys::Win32::System::Threading::{GetCurrentProcess, IsWow64Process2}; let (mut p, mut n) = (0, 0); if IsWow64Process2(GetCurrentProcess(), &mut p, &mut n) != 0 && n == 0xaa64 { return "arm64"; } }
    match std::env::consts::ARCH { "aarch64" => "arm64", "x86_64" => "x64", other => other }
}
pub fn platform() -> &'static str { match std::env::consts::OS { "macos" => "darwin", "windows" => "win32", other => other } }

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn the_system_is_asked() {
        let d = std::env::temp_dir(); assert!(room(&d).unwrap() > 1000); assert!(writable(&d)); assert_ne!(mark(), mark()); assert_eq!(mark().len(), 8); assert!(["x64", "arm64"].contains(&arch())); assert!(["darwin", "win32", "linux"].contains(&platform()));
        let f = d.join(format!("swoopdive-sum-{}", mark())); std::fs::write(&f, "abc").unwrap(); assert_eq!(sha256(&f).unwrap(), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"); std::fs::remove_file(&f).unwrap();
        assert!(!run("/no/such/program", &[], Duration::from_secs(1)).ok);
        #[cfg(unix)] { let r = run("/bin/sh", &["-c", "echo a; echo b >&2; exit 0"], Duration::from_secs(9)); assert_eq!((r.ok, r.out.as_str(), r.err.as_str()), (true, "a\n", "b\n")); let t = Instant::now(); assert!(!run("/bin/sleep", &["9"], Duration::from_millis(200)).ok); assert!(t.elapsed() < Duration::from_secs(5)); assert!(alive(std::process::id())); }
    }
}
