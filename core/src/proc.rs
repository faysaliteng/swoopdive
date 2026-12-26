//! Other programs, for any thread and without a word of JavaScript: started, written to, read from, ended. What they say is told as it comes.
//! Two stand on it: `js::programs` (what `require('child_process')` is where there is no Node) and the app's bridge for the engine that still runs in a web view.
//! What libuv does for Node is done here too: one mistake for a folder and a program that are not there, the PATH of the child, no window on Windows, the children of Windows end with us.
use std::collections::HashMap;
use std::io::{self, Read, Write};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering::SeqCst};
use std::sync::{Arc, LazyLock, Mutex, Weak, mpsc};
use std::time::{Duration, Instant};

#[derive(Clone, Copy, Default, PartialEq, Eq, Debug)]
pub enum How {
    #[default]
    Pipe,
    Ignore,
    Inherit,
}
/// What is to be started
#[derive(Clone, Default, Debug)]
pub struct Order {
    pub file: String,
    pub args: Vec<String>,
    /// "": the folder we are in ourselves
    pub cwd: String,
    /// None: ours
    pub env: Option<Vec<(String, String)>>,
    /// Some(""): the shell of the system; then `file` and `args` are one line for it
    pub shell: Option<String>,
    /// stdin, stdout, stderr
    pub how: [How; 3],
    pub detached: bool,
    /// Windows: no window of its own
    pub hide: bool,
    /// Windows: the arguments as they are, nothing is put in quotes
    pub verbatim: bool,
}
/// What is told, in this order for each pipe; `Exit` may come before the last `Out`, `Closed` is always the last word.
pub enum Said<'a> {
    /// 1 stdout, 2 stderr
    Out(u8, &'a [u8]),
    Over(u8),
    /// So many bytes were written, or could not be
    Wrote(usize, io::Result<()>),
    /// The code, or the signal that ended it
    Exit(Option<i32>, Option<i32>),
    Closed,
}
type Tell = Arc<dyn Fn(Said) + Send + Sync>;

/// A program that was started. A clone is the same one.
#[derive(Clone)]
pub struct Kid(Arc<Inner>);
struct Inner {
    pid: u32,
    detached: bool,
    /// Whether it has ended; whoever sends a signal holds this, so the number cannot belong to somebody else meanwhile
    over: Mutex<bool>,
    input: Mutex<Option<mpsc::Sender<Vec<u8>>>>,
    /// Nobody listens to stdout, to stderr any more
    deaf: [AtomicBool; 2],
    #[cfg(windows)]
    handle: std::os::windows::io::OwnedHandle,
    #[cfg(windows)]
    signal: std::sync::atomic::AtomicI32,
}
static KIDS: LazyLock<Mutex<HashMap<u64, Weak<Inner>>>> = LazyLock::new(Default::default);

impl Order {
    /// What is really started, with the shell: Node names this one in its errors
    pub fn line(&self) -> (String, Vec<String>, bool) {
        let Some(shell) = &self.shell else { return (self.file.clone(), self.args.clone(), self.verbatim) };
        let line = std::iter::once(&self.file).chain(&self.args).map(String::as_str).collect::<Vec<_>>().join(" ");
        if cfg!(not(windows)) {
            return (if shell.is_empty() { "/bin/sh".into() } else { shell.clone() }, vec!["-c".into(), line], self.verbatim);
        }
        let shell = if shell.is_empty() { std::env::var("comspec").ok().filter(|s| !s.is_empty()).unwrap_or_else(|| "cmd.exe".into()) } else { shell.clone() };
        let name = shell.rsplit('\\').next().unwrap_or("").to_ascii_lowercase();
        // cmd takes the line between the first and the last quote as it is; quotes of our own would break the ones in it
        if name == "cmd" || name == "cmd.exe" { (shell, vec!["/d".into(), "/s".into(), "/c".into(), format!("\"{line}\"")], true) } else { (shell, vec!["-c".into(), line], self.verbatim) }
    }
    fn command(&self) -> Command {
        #[allow(unused_variables)]
        let (file, args, verbatim) = self.line();
        let mut c = Command::new(file);
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            if verbatim {
                c.raw_arg(args.join(" "));
            } else {
                c.args(&args);
            }
            // CREATE_NO_WINDOW, as libuv only when nothing is inherited; DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP
            let hide = self.hide && !self.how.contains(&How::Inherit);
            c.creation_flags(if hide { 0x0800_0000 } else { 0 } | if self.detached { 0x0000_0208 } else { 0 });
        }
        #[cfg(not(windows))]
        c.args(&args);
        if let Some(env) = &self.env {
            c.env_clear().envs(env.iter().map(|(k, v)| (k, v)));
        }
        if !self.cwd.is_empty() {
            c.current_dir(&self.cwd);
        }
        #[cfg(unix)]
        if self.detached {
            // SAFETY: setsid is one of the calls that are allowed between fork and exec; it touches nothing of ours
            unsafe {
                std::os::unix::process::CommandExt::pre_exec(&mut c, || {
                    unix::setsid();
                    Ok(())
                });
            }
        }
        let to = |h: How| match h {
            How::Pipe => Stdio::piped(),
            How::Ignore => Stdio::null(),
            How::Inherit => Stdio::inherit(),
        };
        c.stdin(to(self.how[0])).stdout(to(self.how[1])).stderr(to(self.how[2]));
        c
    }
}

/// Starts it. `tell` is called from threads of our own, one word after the other for each pipe.
pub fn spawn(o: &Order, tell: impl Fn(Said) + Send + Sync + 'static) -> io::Result<Kid> {
    let mut child = o.command().spawn()?;
    let tell: Tell = Arc::new(tell);
    let input = child.stdin.take().map(|mut to| {
        let (tx, rx) = mpsc::channel::<Vec<u8>>();
        let tell = tell.clone();
        std::thread::spawn(move || {
            // after a mistake the pipe is shut, but every text that still comes gets its answer
            let mut bad: Option<io::ErrorKind> = None;
            for b in rx {
                let r = bad.map_or_else(|| to.write_all(&b), |k| Err(k.into()));
                bad = r.as_ref().err().map(io::Error::kind);
                tell(Said::Wrote(b.len(), r));
            }
        });
        tx
    });
    let kid = Kid(Arc::new(Inner {
        pid: child.id(),
        detached: o.detached,
        over: Mutex::new(false),
        input: Mutex::new(input),
        deaf: Default::default(),
        #[cfg(windows)]
        handle: windows::adopt(&child, o.detached)?,
        #[cfg(windows)]
        signal: Default::default(),
    }));
    static NEXT: AtomicU64 = AtomicU64::new(1);
    let id = NEXT.fetch_add(1, SeqCst);
    KIDS.lock().unwrap().insert(id, Arc::downgrade(&kid.0));
    // `Closed` comes when the program is over and everything it wrote has been told
    let left = Arc::new(AtomicUsize::new(1));
    let mut pipes: Vec<(u8, Box<dyn Read + Send>)> = vec![];
    pipes.extend(child.stdout.take().map(|p| (1, Box::new(p) as _)));
    pipes.extend(child.stderr.take().map(|p| (2, Box::new(p) as _)));
    left.fetch_add(pipes.len(), SeqCst);
    let done = {
        let tell = tell.clone();
        move || {
            if left.fetch_sub(1, SeqCst) == 1 {
                tell(Said::Closed);
            }
        }
    };
    for (which, mut from) in pipes {
        let (tell, done, kid) = (tell.clone(), done.clone(), kid.clone());
        std::thread::spawn(move || {
            let mut b = vec![0; 65536];
            loop {
                match from.read(&mut b) {
                    Ok(_) if kid.0.deaf[which as usize - 1].load(SeqCst) => break,
                    Ok(n) if n > 0 => tell(Said::Out(which, &b[..n])),
                    Err(e) if e.kind() == io::ErrorKind::Interrupted => {}
                    _ => break,
                }
            }
            drop(from);
            tell(Said::Over(which));
            done();
        });
    }
    let me = kid.clone();
    std::thread::spawn(move || {
        let (code, signal) = me.wait(&mut child);
        KIDS.lock().unwrap().remove(&id);
        tell(Said::Exit(code, signal));
        done();
    });
    Ok(kid)
}

impl Kid {
    pub fn pid(&self) -> u32 {
        self.0.pid
    }
    /// Hands the bytes over; `Wrote` tells when they are through. False when its input is shut.
    pub fn write(&self, b: Vec<u8>) -> bool {
        self.0.input.lock().unwrap().as_ref().is_some_and(|tx| tx.send(b).is_ok())
    }
    /// Shuts its input, behind everything that was written
    pub fn end(&self) {
        *self.0.input.lock().unwrap() = None;
    }
    /// Nobody wants to hear any more what comes from there: it is shut when the next thing comes, and the program is told that its pipe is broken
    pub fn hush(&self, which: u8) {
        self.0.deaf[which as usize - 1].store(true, SeqCst);
    }
    pub fn is_over(&self) -> bool {
        *self.0.over.lock().unwrap()
    }
    #[cfg(unix)]
    fn wait(&self, child: &mut Child) -> (Option<i32>, Option<i32>) {
        use std::os::unix::process::ExitStatusExt;
        unix::wait_for_end(self.0.pid); // it has ended, but its number is still taken
        let mut over = self.0.over.lock().unwrap();
        let s = child.wait();
        *over = true;
        s.map_or((Some(-1), None), |s| (s.code(), s.signal()))
    }
    #[cfg(windows)]
    fn wait(&self, child: &mut Child) -> (Option<i32>, Option<i32>) {
        let s = child.wait();
        *self.0.over.lock().unwrap() = true;
        match self.0.signal.load(SeqCst) {
            0 => (s.ok().and_then(|s| s.code()).or(Some(-1)), None),
            n => (None, Some(n)),
        }
    }
    /// Sends it a signal; 0 only asks whether it is there. ESRCH when it has ended.
    pub fn kill(&self, signal: i32) -> io::Result<()> {
        let over = self.0.over.lock().unwrap();
        if *over {
            return Err(gone());
        }
        #[cfg(unix)]
        return self::signal(self.0.pid, signal);
        #[cfg(windows)]
        return windows::end(&self.0.handle, signal).inspect(|_| {
            if signal != 0 {
                self.0.signal.store(signal, SeqCst);
            }
        });
    }
}
/// "no such process", as the system says it
fn gone() -> io::Error {
    io::Error::from_raw_os_error(if cfg!(windows) { 87 } else { 3 })
}
pub fn is_gone(e: &io::Error) -> bool {
    e.raw_os_error() == gone().raw_os_error()
}
/// `process.kill(pid, signal)`
#[cfg(unix)]
pub fn signal(pid: u32, signal: i32) -> io::Result<()> {
    // SAFETY: two numbers; what does not fit is refused by the system
    if pid > i32::MAX as u32 || unsafe { unix::kill(pid as i32, signal) } != 0 { Err(if pid > i32::MAX as u32 { gone() } else { io::Error::last_os_error() }) } else { Ok(()) }
}
#[cfg(windows)]
pub fn signal(pid: u32, signal: i32) -> io::Result<()> {
    windows::end(&windows::open(pid, signal)?, signal)
}
/// At the end nothing of ours stays: every program that still runs is told, only what was started to live on without us is not.
pub fn close() {
    let all: Vec<Kid> = KIDS.lock().unwrap().values().filter_map(Weak::upgrade).map(Kid).collect();
    for k in all.iter().filter(|k| !k.0.detached) {
        let _ = k.kill(15);
    }
}

/// How a program ended that was waited for
#[derive(Default, Debug)]
pub struct Done {
    pub pid: u32,
    pub code: Option<i32>,
    pub signal: Option<i32>,
    pub out: Vec<u8>,
    pub err: Vec<u8>,
    /// It was ended because it took too long …
    pub late: bool,
    /// … or because it wrote too much
    pub full: bool,
}
/// Starts it, gives it `input`, waits until it is through. This one blocks: for a thread that may wait.
pub fn run(o: &Order, input: &[u8], timeout: Option<Duration>, kill: i32, most: usize) -> io::Result<Done> {
    enum Note {
        Bytes(u8, Vec<u8>),
        Exit(Option<i32>, Option<i32>),
        Closed,
    }
    let (tx, rx) = mpsc::channel();
    let kid = spawn(o, move |s| {
        let _ = tx.send(match s {
            Said::Out(w, b) => Note::Bytes(w, b.to_vec()),
            Said::Exit(c, s) => Note::Exit(c, s),
            Said::Closed => Note::Closed,
            _ => return,
        });
    })?;
    if !input.is_empty() {
        kid.write(input.to_vec());
    }
    kid.end();
    let end = timeout.map(|t| Instant::now() + t);
    let mut d = Done { pid: kid.pid(), ..Default::default() };
    let mut over = false;
    loop {
        let left = end.filter(|_| !d.late).map_or(Duration::from_secs(3600), |e| e.saturating_duration_since(Instant::now()));
        match rx.recv_timeout(left) {
            Ok(Note::Bytes(w, b)) if !d.late && !d.full => {
                let to = if w == 1 { &mut d.out } else { &mut d.err };
                to.extend_from_slice(&b);
                if to.len() > most {
                    d.full = true;
                    let _ = kid.kill(kill);
                }
            }
            Ok(Note::Exit(c, s)) => (d.code, d.signal, over) = (c, s, true),
            Ok(Note::Closed) => break,
            Err(mpsc::RecvTimeoutError::Timeout) if end.is_some_and(|e| e <= Instant::now()) => {
                d.late = true;
                let _ = kid.kill(kill);
            }
            Err(mpsc::RecvTimeoutError::Disconnected) => break,
            _ => {}
        }
        if over && (d.late || d.full) {
            break; // what it started itself may hold the pipes for ever
        }
    }
    Ok(d)
}

/// The names of `os.constants.signals`
pub const SIGNALS: &[(&str, i32)] = if cfg!(target_os = "linux") {
    &[
        ("SIGHUP", 1),
        ("SIGINT", 2),
        ("SIGQUIT", 3),
        ("SIGILL", 4),
        ("SIGTRAP", 5),
        ("SIGABRT", 6),
        ("SIGIOT", 6),
        ("SIGBUS", 7),
        ("SIGFPE", 8),
        ("SIGKILL", 9),
        ("SIGUSR1", 10),
        ("SIGSEGV", 11),
        ("SIGUSR2", 12),
        ("SIGPIPE", 13),
        ("SIGALRM", 14),
        ("SIGTERM", 15),
        ("SIGCHLD", 17),
        ("SIGSTKFLT", 16),
        ("SIGCONT", 18),
        ("SIGSTOP", 19),
        ("SIGTSTP", 20),
        ("SIGTTIN", 21),
        ("SIGTTOU", 22),
        ("SIGURG", 23),
        ("SIGXCPU", 24),
        ("SIGXFSZ", 25),
        ("SIGVTALRM", 26),
        ("SIGPROF", 27),
        ("SIGWINCH", 28),
        ("SIGIO", 29),
        ("SIGPOLL", 29),
        ("SIGPWR", 30),
        ("SIGSYS", 31),
    ]
} else if cfg!(windows) {
    &[("SIGHUP", 1), ("SIGINT", 2), ("SIGQUIT", 3), ("SIGILL", 4), ("SIGFPE", 8), ("SIGKILL", 9), ("SIGSEGV", 11), ("SIGTERM", 15), ("SIGBREAK", 21), ("SIGABRT", 22), ("SIGWINCH", 28)]
} else {
    &[
        ("SIGHUP", 1),
        ("SIGINT", 2),
        ("SIGQUIT", 3),
        ("SIGILL", 4),
        ("SIGTRAP", 5),
        ("SIGABRT", 6),
        ("SIGIOT", 6),
        ("SIGBUS", 10),
        ("SIGFPE", 8),
        ("SIGKILL", 9),
        ("SIGUSR1", 30),
        ("SIGSEGV", 11),
        ("SIGUSR2", 31),
        ("SIGPIPE", 13),
        ("SIGALRM", 14),
        ("SIGTERM", 15),
        ("SIGCHLD", 20),
        ("SIGCONT", 19),
        ("SIGSTOP", 17),
        ("SIGTSTP", 18),
        ("SIGTTIN", 21),
        ("SIGTTOU", 22),
        ("SIGURG", 16),
        ("SIGXCPU", 24),
        ("SIGXFSZ", 25),
        ("SIGVTALRM", 26),
        ("SIGPROF", 27),
        ("SIGWINCH", 28),
        ("SIGIO", 23),
        ("SIGINFO", 29),
        ("SIGSYS", 12),
    ]
};
pub fn signal_number(name: &str) -> Option<i32> {
    SIGNALS.iter().find(|x| x.0.eq_ignore_ascii_case(name)).map(|x| x.1)
}
pub fn signal_name(n: i32) -> Option<&'static str> {
    SIGNALS.iter().find(|x| x.1 == n).map(|x| x.0)
}

#[cfg(unix)]
mod unix {
    unsafe extern "C" {
        pub safe fn setsid() -> i32;
        pub fn kill(pid: i32, sig: i32) -> i32;
        fn waitid(what: i32, pid: u32, info: *mut u64, how: i32) -> i32;
    }
    /// Waits until it has ended and leaves it as it is, so that its number is not given to another one yet
    pub fn wait_for_end(pid: u32) {
        let mut info = [0u64; 32]; // siginfo_t is 128 bytes at most
        let how = 4 | if cfg!(target_os = "linux") { 0x0100_0000 } else { 0x20 }; // WEXITED | WNOWAIT
        // SAFETY: the buffer is larger than what is written; 1 is P_PID
        while unsafe { waitid(1, pid, info.as_mut_ptr(), how) } != 0 && std::io::Error::last_os_error().kind() == std::io::ErrorKind::Interrupted {}
    }
}
#[cfg(windows)]
mod windows {
    use std::io;
    use std::os::windows::io::{AsHandle, AsRawHandle, FromRawHandle, OwnedHandle};
    use std::sync::OnceLock;
    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn OpenProcess(access: u32, inherit: i32, pid: u32) -> isize;
        fn TerminateProcess(h: isize, code: u32) -> i32;
        fn GetExitCodeProcess(h: isize, code: *mut u32) -> i32;
        fn CreateJobObjectW(security: *const u8, name: *const u16) -> isize;
        fn SetInformationJobObject(job: isize, class: i32, info: *const u64, len: u32) -> i32;
        fn AssignProcessToJobObject(job: isize, process: isize) -> i32;
    }
    /// A handle of our own, and, as libuv does it, a place in the job that ends when we end, however that happens
    pub fn adopt(child: &std::process::Child, detached: bool) -> io::Result<OwnedHandle> {
        static JOB: OnceLock<isize> = OnceLock::new();
        let h = child.as_handle().try_clone_to_owned()?;
        if !detached {
            let job = *JOB.get_or_init(|| {
                // JOBOBJECT_EXTENDED_LIMIT_INFORMATION: 144 bytes, LimitFlags at 16; BREAKAWAY_OK | SILENT_BREAKAWAY_OK | DIE_ON_UNHANDLED_EXCEPTION | KILL_ON_JOB_CLOSE
                let mut info = [0u64; 18];
                info[2] = 0x3c00;
                // SAFETY: the structure is as long as is said; the job is never closed by us
                unsafe {
                    let job = CreateJobObjectW(std::ptr::null(), std::ptr::null());
                    if job != 0 {
                        SetInformationJobObject(job, 9, info.as_ptr(), 144);
                    }
                    job
                }
            });
            // SAFETY: both handles are alive. That it cannot be put there (it is in another job already) is no mistake
            unsafe { AssignProcessToJobObject(job, h.as_raw_handle() as isize) };
        }
        Ok(h)
    }
    pub fn open(pid: u32, signal: i32) -> io::Result<OwnedHandle> {
        // SAFETY: a number goes in, what comes out is ours; PROCESS_QUERY_LIMITED_INFORMATION, and PROCESS_TERMINATE when it is to end
        let h = unsafe { OpenProcess(if signal == 0 { 0x1000 } else { 0x1001 }, 0, pid) };
        // SAFETY: it was just opened for us
        if h == 0 { Err(io::Error::last_os_error()) } else { Ok(unsafe { OwnedHandle::from_raw_handle(h as _) }) }
    }
    fn runs(h: &OwnedHandle) -> bool {
        let mut code = 0;
        // SAFETY: the handle is alive, `code` is ours; 259 is STILL_ACTIVE
        unsafe { GetExitCodeProcess(h.as_raw_handle() as isize, &mut code) == 0 || code == 259 }
    }
    /// What libuv makes of the signals: INT, QUIT, KILL and TERM end it, 0 asks, others there are not
    pub fn end(h: &OwnedHandle, signal: i32) -> io::Result<()> {
        match signal {
            0 if runs(h) => Ok(()),
            0 => Err(super::gone()),
            // SAFETY: the handle is alive
            2 | 3 | 9 | 15 if unsafe { TerminateProcess(h.as_raw_handle() as isize, 1) } != 0 => Ok(()),
            2 | 3 | 9 | 15 => {
                let e = io::Error::last_os_error();
                Err(if runs(h) { e } else { super::gone() })
            }
            _ => Err(io::ErrorKind::Unsupported.into()),
        }
    }
}
