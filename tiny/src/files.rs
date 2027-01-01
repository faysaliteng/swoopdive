//! Node's `fs`, as far as the engine uses it. Every call is done at once and answered; what may take long the engine calls without waiting.
use crate::wire::{int, num, text, yes, Answer, Fault};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::fs::{self, File, Metadata, OpenOptions};
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::sync::{atomic::{AtomicU64, Ordering}, Arc, Mutex, OnceLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

#[cfg(unix)]
use std::os::unix::fs::{DirBuilderExt, MetadataExt, OpenOptionsExt, PermissionsExt};

type Open = Mutex<HashMap<u64, Arc<Mutex<File>>>>;
fn open() -> &'static Open { static O: OnceLock<Open> = OnceLock::new(); O.get_or_init(Default::default) }
fn file(id: u64) -> Result<Arc<Mutex<File>>, Fault> { open().lock().unwrap().get(&id).cloned().ok_or_else(|| Fault::new("EBADF", "bad file descriptor")) }

fn ms(t: std::io::Result<SystemTime>) -> f64 { t.ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_secs_f64() * 1000.0).unwrap_or(0.0) }
fn about(m: &Metadata) -> Value {
    #[cfg(unix)] let (mode, uid, ino, dev, ctime) = (m.mode(), m.uid(), m.ino(), m.dev(), m.ctime() as f64 * 1000.0);
    #[cfg(not(unix))] let (mode, uid, ino, dev, ctime) = (if m.is_dir() { 0o40777u32 } else { 0o100666 }, 0u32, 0u64, 0u64, ms(m.modified()));
    let t = m.file_type(); json!({ "size": m.len(), "mode": mode, "uid": uid, "ino": ino, "dev": dev, "mtimeMs": ms(m.modified()), "atimeMs": ms(m.accessed()), "ctimeMs": ctime, "birthtimeMs": ms(m.created()), "k": if t.is_symlink() { "l" } else if t.is_dir() { "d" } else if t.is_file() { "f" } else { "o" } })
}
/// 'r', 'w', 'wx', 'a', 'r+' and so on.
fn how(flag: &str, mode: Option<u32>) -> OpenOptions {
    let mut o = OpenOptions::new(); let plus = flag.contains('+');
    match flag.chars().next() { Some('w') => { o.write(true).read(plus); if flag.contains('x') { o.create_new(true); } else { o.create(true).truncate(true); } } Some('a') => { o.append(true).read(plus); if flag.contains('x') { o.create_new(true); } else { o.create(true); } } _ => { o.read(true).write(plus); } }
    #[cfg(unix)] if let Some(m) = mode { o.mode(m); }
    let _ = mode; o
}
fn mkdirs(p: &Path, deep: bool, mode: u32) -> std::io::Result<()> { let mut b = fs::DirBuilder::new(); b.recursive(deep); #[cfg(unix)] b.mode(mode); let _ = mode; b.create(p) }
fn copy_all(a: &Path, b: &Path) -> std::io::Result<()> { if fs::symlink_metadata(a)?.is_dir() { fs::create_dir_all(b)?; for e in fs::read_dir(a)? { let e = e?; copy_all(&e.path(), &b.join(e.file_name()))?; } } else { fs::copy(a, b)?; } Ok(()) }
fn none() -> Answer { Ok((json!({}), vec![])) }

pub fn call(op: &str, a: &Value, body: &[u8]) -> Answer {
    let p = PathBuf::from(text(a, "p")); let mode = num(a, "mode").map(|m| m as u32);
    match op {
        "exists" => Ok((json!(p.exists()), vec![])),
        "sizes" => Ok((Value::Array(a["all"].as_array().into_iter().flatten().map(|f| f.as_str().and_then(|f| std::fs::metadata(f).ok()).filter(|m| m.is_file()).map_or(json!(-1), |m| json!(m.len()))).collect()), vec![])),
        "first" => Ok((a["all"].as_array().into_iter().flatten().find(|f| f.as_str().is_some_and(|f| Path::new(f).is_file())).cloned().unwrap_or(json!("")), vec![])),
        "stat" => Ok((about(&fs::metadata(&p)?), vec![])),
        "lstat" => Ok((about(&fs::symlink_metadata(&p)?), vec![])),
        "read" => { if fs::metadata(&p)?.is_dir() { return Err(Fault::new("EISDIR", "illegal operation on a directory")); } Ok((json!({}), fs::read(&p)?)) }
        "write" => { let flag = text(a, "flag"); let mut f = how(if flag.is_empty() { "w" } else { flag }, mode).open(&p)?; f.write_all(body)?; if yes(a, "flush") { f.sync_all()?; } none() }
        "mkdir" => { mkdirs(&p, yes(a, "deep"), mode.unwrap_or(0o777))?; none() }
        "mkdtemp" => { for _ in 0..50 { let name = format!("{}{}", text(a, "p"), crate::random(6)); match mkdirs(Path::new(&name), false, 0o700) { Ok(()) => return Ok((json!(name), vec![])), Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {} Err(e) => return Err(e.into()) } } Err(Fault::new("EEXIST", "no free name")) }
        "rm" => { let force = yes(a, "force"); let m = match fs::symlink_metadata(&p) { Ok(m) => m, Err(e) if force && e.kind() == std::io::ErrorKind::NotFound => return none(), Err(e) => return Err(e.into()) };
            if m.is_dir() { if !yes(a, "deep") { return Err(Fault::new("ERR_FS_EISDIR", "Path is a directory")); } fs::remove_dir_all(&p)?; } else { fs::remove_file(&p)?; } none() }
        "rmdir" => { fs::remove_dir(&p)?; none() }
        "unlink" => { fs::remove_file(&p)?; none() }
        "rename" => { fs::rename(&p, text(a, "to"))?; none() }
        "copy" => { let to = Path::new(text(a, "to")); if yes(a, "excl") && to.exists() { return Err(Fault::new("EEXIST", "file already exists")); } fs::copy(&p, to)?; none() }
        "cp" => { copy_all(&p, Path::new(text(a, "to")))?; none() }
        "readdir" => { let mut all = vec![]; for e in fs::read_dir(&p)? { let e = e?; let t = e.file_type()?; all.push(json!([e.file_name().to_string_lossy(), if t.is_symlink() { "l" } else if t.is_dir() { "d" } else if t.is_file() { "f" } else { "o" }])); } all.sort_by(|a, b| a[0].as_str().cmp(&b[0].as_str())); Ok((json!(all), vec![])) }
        "realpath" => { let r = fs::canonicalize(&p)?; let r = r.to_string_lossy().into_owned(); Ok((json!(r.strip_prefix(r"\\?\").unwrap_or(&r)), vec![])) }
        "access" => { let m = fs::metadata(&p)?; #[cfg(unix)] { let c = std::ffi::CString::new(text(a, "p")).map_err(|_| Fault::new("EINVAL", "a zero in the path"))?; if unsafe { libc::access(c.as_ptr(), mode.unwrap_or(0) as i32) } != 0 { return Err(std::io::Error::last_os_error().into()); } } if mode.unwrap_or(0) & 2 != 0 && m.is_file() && m.permissions().readonly() { return Err(Fault::new("EACCES", "permission denied")); } none() }
        "chmod" => { #[cfg(unix)] fs::set_permissions(&p, fs::Permissions::from_mode(mode.unwrap_or(0o644)))?; none() }
        "utimes" => { let t = |k| UNIX_EPOCH + Duration::from_secs_f64(num(a, k).unwrap_or(0.0).max(0.0)); File::options().write(true).open(&p)?.set_times(fs::FileTimes::new().set_accessed(t("atime")).set_modified(t("mtime")))?; none() }
        "statfs" => space(&p),
        "symlink" => { #[cfg(unix)] std::os::unix::fs::symlink(&p, text(a, "to"))?; none() }
        "readlink" => Ok((json!(fs::read_link(&p)?.to_string_lossy()), vec![])),
        "open" => { static N: AtomicU64 = AtomicU64::new(10); let f = how(text(a, "flag"), mode).open(&p)?; let id = N.fetch_add(1, Ordering::Relaxed); open().lock().unwrap().insert(id, Arc::new(Mutex::new(f))); Ok((json!(id), vec![])) }
        "close" => { open().lock().unwrap().remove(&int(a, "fd")).ok_or_else(|| Fault::new("EBADF", "bad file descriptor"))?; none() }
        "fstat" => Ok((about(&file(int(a, "fd"))?.lock().unwrap().metadata()?), vec![])),
        "sync" => { file(int(a, "fd"))?.lock().unwrap().sync_all()?; none() }
        "cut" => { File::options().write(true).open(&p)?.set_len(int(a, "len"))?; none() }
        "truncate" => { file(int(a, "fd"))?.lock().unwrap().set_len(int(a, "len"))?; none() }
        "pread" => { let f = file(int(a, "fd"))?; let mut f = f.lock().unwrap(); if let Some(at) = num(a, "at") { f.seek(SeekFrom::Start(at as u64))?; } let mut b = vec![0; (int(a, "len") as usize).min(64 << 20)]; let mut n = 0; while n < b.len() { let k = f.read(&mut b[n..])?; if k == 0 { break; } n += k; } b.truncate(n); Ok((json!(n), b)) }
        "pwrite" => { let f = file(int(a, "fd"))?; let mut f = f.lock().unwrap(); if let Some(at) = num(a, "at") { f.seek(SeekFrom::Start(at as u64))?; } f.write_all(body)?; Ok((json!(body.len()), vec![])) }
        _ => Err(Fault::new("ENOSYS", format!("fs.{op}"))),
    }
}
#[cfg(unix)]
fn space(p: &Path) -> Answer { let c = std::ffi::CString::new(p.to_string_lossy().as_bytes()).map_err(|_| Fault::new("EINVAL", "a zero in the path"))?; let mut s: libc::statvfs = unsafe { std::mem::zeroed() }; if unsafe { libc::statvfs(c.as_ptr(), &mut s) } != 0 { return Err(std::io::Error::last_os_error().into()); } Ok((json!({ "bsize": s.f_frsize as u64, "blocks": s.f_blocks as u64, "bfree": s.f_bfree as u64, "bavail": s.f_bavail as u64 }), vec![])) }
#[cfg(not(unix))]
fn space(p: &Path) -> Answer {
    #[link(name = "kernel32")] extern "system" { fn GetDiskFreeSpaceExW(p: *const u16, free: *mut u64, all: *mut u64, left: *mut u64) -> i32; }
    use std::os::windows::ffi::OsStrExt; let w: Vec<u16> = p.as_os_str().encode_wide().chain([0]).collect(); let (mut free, mut all, mut left) = (0, 0, 0); if unsafe { GetDiskFreeSpaceExW(w.as_ptr(), &mut free, &mut all, &mut left) } == 0 { return Err(std::io::Error::last_os_error().into()); } Ok((json!({ "bsize": 1, "blocks": all, "bfree": left, "bavail": free }), vec![]))
}
