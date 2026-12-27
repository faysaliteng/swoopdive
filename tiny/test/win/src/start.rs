//! How long a program takes until a person sees its window and can use it, measured from outside: nothing in the program knows of it. WINTRY_LOG: a file for what the program says.
use crate::look;
use serde_json::{json, Value};
use std::time::{Duration, Instant};
use windows::Win32::Foundation::{HWND, LPARAM, RECT};
use windows::Win32::Graphics::Gdi::*;
use windows::Win32::UI::WindowsAndMessaging::*;
use windows::core::BOOL;

/// The largest window of this program that a person can see; `dialog`: only its messages (class #32770), which are never the program's own window.
fn window(pid: u32, dialog: bool) -> Option<(HWND, RECT)> {
    extern "system" fn one(h: HWND, l: LPARAM) -> BOOL { unsafe { (*(l.0 as *mut Vec<HWND>)).push(h); } BOOL(1) }
    let mut all: Vec<HWND> = vec![]; let _ = unsafe { EnumWindows(Some(one), LPARAM(&mut all as *mut _ as isize)) };
    all.into_iter().filter_map(|h| unsafe { let mut p = 0u32; GetWindowThreadProcessId(h, Some(&mut p)); if p != pid || !IsWindowVisible(h).as_bool() { return None; } let w = look::about(h); if w["cloaked"] != 0 || (w["class"] == "#32770") != dialog { return None; } let mut r = RECT::default(); GetWindowRect(h, &mut r).ok()?; ((r.right - r.left) >= 300 && (r.bottom - r.top) >= 100).then_some((h, r)) }).max_by_key(|(_, r)| (r.right - r.left) as i64 * (r.bottom - r.top) as i64)
}
/// The window's place on the screen in a coarse picture of 96 x 64 dots, as single pixels, so that letters count.
fn dots(r: RECT) -> Vec<u32> {
    unsafe { let (w, h) = (r.right - r.left, r.bottom - r.top); let screen = GetDC(None); let mem = CreateCompatibleDC(Some(screen)); let bmp = CreateCompatibleBitmap(screen, w, h); let old = SelectObject(mem, bmp.into()); let _ = BitBlt(mem, 0, 0, w, h, Some(screen), r.left, r.top, SRCCOPY);
        let mut i = BITMAPINFO { bmiHeader: BITMAPINFOHEADER { biSize: 40, biWidth: w, biHeight: -h, biPlanes: 1, biBitCount: 32, ..Default::default() }, ..Default::default() }; let mut px = vec![0u32; (w * h) as usize]; GetDIBits(mem, bmp, 0, h as u32, Some(px.as_mut_ptr().cast()), &mut i, DIB_RGB_COLORS); SelectObject(mem, old); let _ = DeleteObject(bmp.into()); let _ = DeleteDC(mem); ReleaseDC(None, screen);
        (0..64).flat_map(|y| (0..96).map(move |x| (x, y))).map(|(x, y)| px[((y * h / 64 + h / 128) * w + x * w / 96 + w / 192) as usize] & 0xffffff).collect() }
}
/// Bright dots are letters and signs: SwoopDive's ground is dark.
fn letters(d: &[u32]) -> usize { d.iter().filter(|c| ((*c >> 16) & 255) + ((*c >> 8) & 255) + (*c & 255) > 520).count() }
/// Starts it and looks every few milliseconds. `window`: it is there; `letters`: its page has something to read; `still`: from here on nothing changes for a second any more; `message`: it shows only a message, whose words are in `says`. The program goes on.
pub fn time(exe: &str, args: &[String]) -> Value {
    let log = || std::env::var_os("WINTRY_LOG").and_then(|f| std::fs::File::create(f).ok()).map(std::process::Stdio::from).unwrap_or_else(std::process::Stdio::null); let err = log(); let at = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0);
    // The program must not get our own ends of the line: whoever asked us waits until the last of them is closed.
    unsafe { use windows::Win32::Foundation::{SetHandleInformation, HANDLE_FLAG_INHERIT, HANDLE_FLAGS}; use windows::Win32::System::Console::*; for n in [STD_INPUT_HANDLE, STD_OUTPUT_HANDLE, STD_ERROR_HANDLE] { if let Ok(h) = GetStdHandle(n) { let _ = SetHandleInformation(h, HANDLE_FLAG_INHERIT.0, HANDLE_FLAGS(0)); } } }
    let t0 = Instant::now(); let ms = || (t0.elapsed().as_secs_f64() * 1000.0).round() as u64; let mut child = match std::process::Command::new(exe).args(args).stdin(std::process::Stdio::null()).stdout(std::process::Stdio::null()).stderr(err).spawn() { Ok(c) => c, Err(e) => return json!({ "failed": e.to_string() }) }; let begun = ms();
    let (mut seen, mut read, mut changed) = (None, None, 0u64); let mut last: Vec<u32> = vec![]; let mut most = 0; let mut what = Value::Null; let mut message: Option<u64> = None;
    while t0.elapsed() < Duration::from_secs(40) {
        if let Ok(Some(c)) = child.try_wait() { return json!({ "pid": child.id(), "ended": c.code(), "after": ms() }); }
        if let Some((h, r)) = window(child.id(), false) { if what.is_null() || read.is_none() { what = look::about(h); } if seen.is_none() { seen = Some(ms()); } let d = dots(r); let n = letters(&d); most = most.max(n); if read.is_none() && n >= if r.right - r.left < 600 { 10 } else { 25 } { /* the bar is small, and has few words */ read = Some(ms()); } if d != last { changed = ms(); last = d; } if read.is_some() && ms() - changed > 1000 { break; } }
        else if window(child.id(), true).is_some() { let since = *message.get_or_insert(ms()); if ms() - since > 1500 { return json!({ "at": at, "pid": child.id(), "message": since, "says": crate::words::of(child.id()) }); } }
        std::thread::sleep(Duration::from_millis(if seen.is_some() { 8 } else { 3 }));
    }
    json!({ "at": at, "pid": child.id(), "begun": begun, "window": seen, "letters": read, "still": changed, "bright dots": most, "title": what["title"], "class": what["class"] })
}

/// When a program began, in the clock of Windows. None: it is gone, or Windows does not say.
fn began(pid: u32) -> Option<u64> {
    use windows::Win32::Foundation::{CloseHandle, FILETIME}; use windows::Win32::System::Threading::*;
    unsafe { let h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?; let mut t = [FILETIME::default(); 4]; let [a, b, c, d] = &mut t; let ok = GetProcessTimes(h, a, b, c, d).is_ok(); let _ = CloseHandle(h); ok.then_some((t[0].dwHighDateTime as u64) << 32 | t[0].dwLowDateTime as u64) }
}

/// What a program and everything it has started use: seconds of the processor since their start, and the memory that is theirs alone, as the Task Manager counts it (that number shrinks when Windows is short of memory and puts some of it out to the disk; `with the disk` counts that too). A child is younger than its parent: Windows gives the number of a program that is gone to a new one, and once all services of Windows were counted here because their starter had had the number of one of ours.
pub fn used(pid: u32) -> Value {
    use windows::Win32::Foundation::{CloseHandle, FILETIME}; use windows::Win32::System::Diagnostics::ToolHelp::*; use windows::Win32::System::ProcessStatus::*; use windows::Win32::System::Threading::*;
    let mut all = vec![]; unsafe { let Ok(s) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else { return Value::Null }; let mut e = PROCESSENTRY32W { dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32, ..Default::default() }; let mut ok = Process32FirstW(s, &mut e).is_ok(); while ok { let n = e.szExeFile.iter().position(|c| *c == 0).unwrap_or(0); all.push((e.th32ProcessID, e.th32ParentProcessID, String::from_utf16_lossy(&e.szExeFile[..n]))); ok = Process32NextW(s, &mut e).is_ok(); } let _ = CloseHandle(s); }
    let mut mine = vec![pid]; let mut i = 0; while i < mine.len() { let of = began(mine[i]); for p in &all { if p.1 == mine[i] && !mine.contains(&p.0) && of.zip(began(p.0)).is_some_and(|(a, b)| b >= a) { mine.push(p.0); } } i += 1; }
    let (mut secs, mut mem, mut own, mut parts) = (0.0, 0usize, 0usize, vec![]);
    for p in mine { let Some(name) = all.iter().find(|x| x.0 == p).map(|x| x.2.clone()) else { continue }; unsafe { let Ok(h) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, p) else { continue }; let mut t = [FILETIME::default(); 4]; let [a, b, c, d] = &mut t; let _ = GetProcessTimes(h, a, b, c, d); let s = |f: FILETIME| ((f.dwHighDateTime as u64) << 32 | f.dwLowDateTime as u64) as f64 / 1e7; let cpu = s(t[2]) + s(t[3]); let mut m = PROCESS_MEMORY_COUNTERS_EX2 { cb: std::mem::size_of::<PROCESS_MEMORY_COUNTERS_EX2>() as u32, ..Default::default() }; let _ = K32GetProcessMemoryInfo(h, (&mut m as *mut PROCESS_MEMORY_COUNTERS_EX2).cast(), m.cb); let _ = CloseHandle(h); secs += cpu; mem += m.PrivateWorkingSetSize; own += m.PrivateUsage; parts.push(json!([name, p, (cpu * 100.0).round() / 100.0, m.PrivateWorkingSetSize / 1048576, m.PrivateUsage / 1048576])); } }
    json!({ "seconds": secs, "MB": mem / 1048576, "with the disk": own / 1048576, "parts": parts })
}
