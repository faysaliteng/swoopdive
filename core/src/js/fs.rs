//! Files, with Node's errors: `code` is ENOENT and so on, the words are Node's too.
use super::{R, Value};
use std::fs;
use std::io::{ErrorKind::*, Write};
use std::path::Path;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

pub fn code_of(e: &std::io::Error) -> &'static str {
    match e.kind() {
        NotFound => "ENOENT",
        PermissionDenied => {
            if e.raw_os_error() == Some(1) {
                "EPERM"
            } else {
                "EACCES"
            }
        }
        AlreadyExists => "EEXIST",
        InvalidInput => "EINVAL",
        TimedOut => "ETIMEDOUT",
        BrokenPipe => "EPIPE",
        NotADirectory => "ENOTDIR",
        IsADirectory => "EISDIR",
        DirectoryNotEmpty => "ENOTEMPTY",
        ReadOnlyFilesystem => "EROFS",
        StorageFull => "ENOSPC",
        QuotaExceeded => "EDQUOT",
        CrossesDevices => "EXDEV",
        ResourceBusy => "EBUSY",
        ExecutableFileBusy => "ETXTBSY",
        _ => "EIO",
    }
}
/// The error that Node throws: "ENOENT: no such file or directory, open '/x'"
pub fn error(e: &std::io::Error, call: &str, path: &str) -> Value {
    let code = code_of(e);
    let words = match code {
        "ENOENT" => "no such file or directory",
        "EACCES" => "permission denied",
        "EPERM" => "operation not permitted",
        "EEXIST" => "file already exists",
        "EINVAL" => "invalid argument",
        "ENOTDIR" => "not a directory",
        "EISDIR" => "illegal operation on a directory",
        "ENOTEMPTY" => "directory not empty",
        "EROFS" => "read-only file system",
        "ENOSPC" => "no space left on device",
        "EXDEV" => "cross-device link not permitted",
        "EBUSY" => "resource busy or locked",
        "EPIPE" => "broken pipe",
        _ => "i/o error",
    };
    let v = Value::error("Error", if path.is_empty() { format!("{code}: {words}, {call}") } else { format!("{code}: {words}, {call} '{path}'") });
    if let Some(n) = e.raw_os_error() {
        v.set("errno", -n);
    }
    v.set("code", code);
    v.set("syscall", call);
    if !path.is_empty() {
        v.set("path", path);
    }
    v
}
fn or<T>(r: std::io::Result<T>, call: &str, path: &str) -> R<T> {
    r.map_err(|e| error(&e, call, path))
}
/// `readFileSync(p, 'utf8')`
pub fn read(p: &str) -> R<String> {
    let b = read_bytes(p)?;
    Ok(String::from_utf8(b).unwrap_or_else(|e| String::from_utf8_lossy(e.as_bytes()).into_owned()))
}
pub fn read_bytes(p: &str) -> R<Vec<u8>> {
    fs::read(p).map_err(|e| if e.kind() == IsADirectory { error(&e, "read", "") } else { error(&e, "open", p) })
}
/// How a file is opened for writing: `mode` counts only for a new one, as in Node
#[derive(Clone, Copy)]
pub enum Flag {
    /// 'w'
    New,
    /// 'wx': only when it is not there yet
    Only,
    /// 'a'
    Append,
}
/// `writeFileSync(p, data, { mode, flag })`, `appendFileSync`
pub fn write(p: &str, data: impl AsRef<[u8]>, mode: u32, flag: Flag) -> R<()> {
    let mut o = fs::OpenOptions::new();
    match flag {
        Flag::New => o.write(true).create(true).truncate(true),
        Flag::Only => o.write(true).create_new(true),
        Flag::Append => o.append(true).create(true),
    };
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut o, mode);
    #[cfg(not(unix))]
    let _ = mode;
    let mut f = or(o.open(p), "open", p)?;
    or(f.write_all(data.as_ref()), "write", "")
}
/// `mkdirSync(p, { recursive: true, mode })`
pub fn mkdir(p: &str, mode: u32) -> R<()> {
    let mut b = fs::DirBuilder::new();
    b.recursive(true);
    #[cfg(unix)]
    std::os::unix::fs::DirBuilderExt::mode(&mut b, mode);
    #[cfg(not(unix))]
    let _ = mode;
    or(b.create(p), "mkdir", p)
}
/// Of `statSync`: size, mtimeMs, isDirectory(), isFile(), mode
#[derive(Clone, Copy, Debug)]
pub struct Stat {
    pub size: f64,
    pub mtime: f64,
    pub is_dir: bool,
    pub is_file: bool,
    pub is_link: bool,
    pub mode: u32,
}
fn stat_of(m: fs::Metadata) -> Stat {
    let mtime = m.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map_or(0.0, |d| d.as_secs() as f64 * 1000.0 + d.subsec_nanos() as f64 / 1e6);
    #[cfg(unix)]
    let mode = std::os::unix::fs::MetadataExt::mode(&m);
    #[cfg(not(unix))]
    let mode = if m.permissions().readonly() { 0o444 } else { 0o666 };
    Stat { size: m.len() as f64, mtime, is_dir: m.is_dir(), is_file: m.is_file(), is_link: m.file_type().is_symlink(), mode }
}
pub fn stat(p: &str) -> R<Stat> {
    or(fs::metadata(p), "stat", p).map(stat_of)
}
pub fn lstat(p: &str) -> R<Stat> {
    or(fs::symlink_metadata(p), "lstat", p).map(stat_of)
}
pub fn exists(p: &str) -> bool {
    Path::new(p).exists()
}
pub fn rename(a: &str, b: &str) -> R<()> {
    or(fs::rename(a, b), "rename", a).inspect_err(|e| {
        let m = e.get("message").string();
        e.set("message", format!("{m} -> '{b}'"));
        e.set("dest", b);
    })
}
pub fn unlink(p: &str) -> R<()> {
    or(fs::remove_file(p), "unlink", p)
}
/// `rmSync(p, { force: true })`: one file; that there is none is no error. For a folder there is `rm_dir`, on purpose apart from this.
pub fn rm(p: &str) -> R<()> {
    match fs::remove_file(p) {
        Err(e) if e.kind() != NotFound => Err(error(&e, "rm", p)),
        _ => Ok(()),
    }
}
/// `rmSync(p, { recursive: true, force: true })`
pub fn rm_dir(p: &str) -> R<()> {
    match fs::symlink_metadata(p) {
        Ok(m) if m.is_dir() => or(fs::remove_dir_all(p), "rm", p),
        Ok(_) => rm(p),
        Err(_) => Ok(()),
    }
}
/// `readdirSync(p)`, the names in order
pub fn readdir(p: &str) -> R<Vec<String>> {
    let mut v: Vec<String> = or(fs::read_dir(p), "scandir", p)?.flatten().map(|f| f.file_name().to_string_lossy().into_owned()).collect();
    v.sort();
    Ok(v)
}
/// `utimesSync(p, t, t)`, in milliseconds
pub fn touch(p: &str, t: f64) -> R<()> {
    let t: SystemTime = UNIX_EPOCH + Duration::from_secs_f64(t.max(0.0) / 1000.0);
    let f = or(fs::OpenOptions::new().append(true).open(p), "utime", p)?;
    or(f.set_times(fs::FileTimes::new().set_accessed(t).set_modified(t)), "utime", p)
}
#[cfg(unix)]
pub fn chmod(p: &str, mode: u32) -> R<()> {
    or(fs::set_permissions(p, std::os::unix::fs::PermissionsExt::from_mode(mode)), "chmod", p)
}
#[cfg(not(unix))]
pub fn chmod(_: &str, _: u32) -> R<()> {
    Ok(())
}
/// `path.join(a, b)`: with `.` and `..` resolved, as Node does it
pub fn join(a: &str, b: &str) -> String {
    let sep = std::path::MAIN_SEPARATOR;
    let is = |c: char| c == '/' || (cfg!(windows) && c == '\\');
    let whole = match (a.is_empty(), b.is_empty()) {
        (true, _) => b.to_string(),
        (_, true) => a.to_string(),
        _ => format!("{a}{sep}{b}"),
    };
    let root: String = if cfg!(windows) && whole.len() > 1 && whole.as_bytes()[1] == b':' { whole[..2].into() } else { String::new() };
    let rest = &whole[root.len()..];
    let abs = rest.starts_with(is);
    let mut out: Vec<&str> = vec![];
    for p in rest.split(is).filter(|p| !p.is_empty() && *p != ".") {
        if p == ".." && out.last().is_some_and(|l| *l != "..") {
            out.pop();
        } else if p != ".." || !abs {
            out.push(p);
        }
    }
    let mut t = format!("{root}{}{}", if abs { sep.to_string() } else { String::new() }, out.join(&sep.to_string()));
    if t.is_empty() {
        t = ".".into();
    }
    if whole.ends_with(is) && !t.ends_with(is) && t != "." {
        t.push(sep);
    }
    t
}
/// `path.basename(p)`
pub fn basename(p: &str) -> &str {
    let is = |c: char| c == '/' || (cfg!(windows) && c == '\\');
    p.trim_end_matches(is).rsplit(is).next().unwrap_or("")
}
/// `path.dirname(p)`
pub fn dirname(p: &str) -> &str {
    let is = |c: char| c == '/' || (cfg!(windows) && c == '\\');
    let t = p.trim_end_matches(is);
    match t.rfind(is) {
        Some(0) => &t[..1],
        Some(i) => t[..i].trim_end_matches(is),
        None if t.is_empty() && !p.is_empty() => &p[..1],
        None => ".",
    }
}
