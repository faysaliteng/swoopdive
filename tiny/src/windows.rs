//! Windows' own part of other.rs.
use super::{quiet, scale_at};
use crate::host::bad;
use crate::hub;
use crate::wire::{num, yes, Fault};
use serde_json::{json, Value};
use std::os::windows::process::CommandExt;
use std::process::Command;
use std::ptr::{null, null_mut};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use tauri::{AppHandle, WebviewWindow};
use windows_sys::core::{w as wide, PCWSTR};
use windows_sys::Win32::Foundation::{GlobalFree, ERROR_SUCCESS, HWND, LPARAM, LRESULT, POINT, RECT, WPARAM};
use windows_sys::Win32::System::DataExchange::{CloseClipboard, EmptyClipboard, GetClipboardData, OpenClipboard, SetClipboardData};
use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
use windows_sys::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE};
use windows_sys::Win32::System::Registry::{RegDeleteKeyValueW, RegGetValueW, RegSetKeyValueW, HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, REG_SZ, RRF_RT_REG_DWORD, RRF_RT_REG_SZ};
use windows_sys::Win32::System::RemoteDesktop::{WTSRegisterSessionNotification, NOTIFY_FOR_THIS_SESSION};
use windows_sys::Win32::System::SystemInformation::GetTickCount;
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, IsWindowEnabled, LASTINPUTINFO};
use windows_sys::Win32::UI::Shell::{DragQueryFileW, ShellExecuteW};
use windows_sys::Win32::UI::WindowsAndMessaging::*;

fn to_wide(s: &str) -> Vec<u16> { s.encode_utf16().chain([0]).collect() }
fn hwnd(w: &WebviewWindow) -> Result<HWND, Fault> { Ok(w.hwnd().map_err(bad)?.0 as HWND) }
pub fn early() {}
/// The clock of the engine is Rust's, and every window is made with the switches that keep hidden pages awake (host::BROWSER), so there is nothing to do here.
pub fn never_rests(_: &WebviewWindow) {}
pub fn float(_: &WebviewWindow) {}
pub fn made(_: &WebviewWindow) {}
pub fn focus(w: &WebviewWindow) -> Result<(), Fault> { w.set_focus().map_err(bad) }
pub fn picture(_: &WebviewWindow) -> Result<(u32, u32, Vec<u8>), Fault> { Err(super::not_yet("a picture of a window")) }
pub fn gone(w: &WebviewWindow) { FEELS.lock().unwrap().retain(|x| x != w.label()); if let Ok(h) = hwnd(w) { FADED.lock().unwrap().retain(|x| x.0 != h as usize); } }

pub fn show(w: &WebviewWindow, front: bool) -> Result<(), Fault> { if front { w.show().map_err(bad)?; w.set_focus().map_err(bad) } else { unsafe { ShowWindow(hwnd(w)?, SW_SHOWNA); } Ok(()) } }
/// Tauri does not know of a window that `show` brought up without the keyboard, so Windows is told as well.
pub fn hide(w: &WebviewWindow) -> Result<(), Fault> { w.hide().map_err(bad)?; unsafe { ShowWindow(hwnd(w)?, SW_HIDE); } Ok(()) }

static FADED: Mutex<Vec<(usize, u8)>> = Mutex::new(vec![]);
fn fade(h: HWND) { let Some(n) = FADED.lock().unwrap().iter().find(|x| x.0 == h as usize).map(|x| x.1) else { return }; unsafe { let s = GetWindowLongPtrW(h, GWL_EXSTYLE); if s & WS_EX_LAYERED as isize == 0 { SetWindowLongPtrW(h, GWL_EXSTYLE, s | WS_EX_LAYERED as isize); } SetLayeredWindowAttributes(h, 0, n, LWA_ALPHA); } }
/// The keyboard goes back to the window below that a person can type in.
fn give_back(h: HWND) { unsafe { if GetForegroundWindow() != h { return; } let mut n = h; for _ in 0..500 { n = GetWindow(n, GW_HWNDNEXT); if n.is_null() { return; } if IsWindowVisible(n) != 0 && IsWindowEnabled(n) != 0 && IsIconic(n) == 0 && GetWindowLongPtrW(n, GWL_EXSTYLE) & (WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW) as isize == 0 { SetForegroundWindow(n); return; } } } }
pub fn act(w: &WebviewWindow, what: &str, a: &Value) -> Result<Value, Fault> {
    let h = hwnd(w)?; let on = yes(a, "on"); const STAY: u32 = SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE;
    match what {
        "front" => unsafe { SetWindowPos(h, HWND_TOP, 0, 0, 0, 0, STAY); }, "blur" => give_back(h), "everywhere" => {}
        // Said again and again by the app: now and then Windows lays another window over one that is on top of everything.
        "top" => unsafe { SetWindowPos(h, if on { HWND_TOPMOST } else { HWND_NOTOPMOST }, 0, 0, 0, 0, STAY); },
        "bounds" => { let mut r = RECT { left: 0, top: 0, right: 0, bottom: 0 }; unsafe { GetWindowRect(h, &mut r); } let k0 = w.scale_factor().unwrap_or(1.0); let (x, y) = (num(a, "x").unwrap_or(r.left as f64 / k0), num(a, "y").unwrap_or(r.top as f64 / k0)); let (wide, tall) = (num(a, "width").unwrap_or((r.right - r.left) as f64 / k0), num(a, "height").unwrap_or((r.bottom - r.top) as f64 / k0)); let k = scale_at(x + wide / 2.0, y + tall / 2.0); let px = |n: f64| (n * k).round() as i32; unsafe { SetWindowPos(h, null_mut(), px(x), px(y), px(wide), px(tall), SWP_NOZORDER | SWP_NOACTIVATE); } }
        "opacity" => { let n = (num(a, "n").unwrap_or(1.0).clamp(0.0, 1.0) * 255.0).round() as u8; { let mut f = FADED.lock().unwrap(); f.retain(|x| x.0 != h as usize); f.push((h as usize, n)); } fade(h); }
        "focusable" => { w.set_focusable(on).map_err(bad)?; if !on { give_back(h); } fade(h); }
        "through" => { w.set_ignore_cursor_events(on).map_err(bad)?; fade(h); feel(w, on && yes(a, "forward")); }
        "handle" => return Ok(json!(h as usize as u32)), _ => return Err(Fault::new("ENOSYS", format!("window.{what}"))),
    } Ok(Value::Null)
}
/// A window that lets clicks through gets no mouse either. The page still wants to know when the mouse is over it (the voice button wakes up by that), so it is told.
static FEELS: Mutex<Vec<String>> = Mutex::new(vec![]);
fn feel(w: &WebviewWindow, on: bool) {
    let mut f = FEELS.lock().unwrap(); let was = f.iter().any(|x| x == w.label()); if on == was { return; } if !on { f.retain(|x| x != w.label()); return; } f.push(w.label().into()); drop(f); let w = w.clone(); let h = match hwnd(&w) { Ok(h) => h as usize, Err(_) => return };
    let _ = std::thread::Builder::new().name("swoopdive-mouse".into()).spawn(move || { let mut last = (i32::MIN, i32::MIN, false); while FEELS.lock().unwrap().iter().any(|x| x == w.label()) {
        std::thread::sleep(std::time::Duration::from_millis(40)); let mut p = POINT { x: 0, y: 0 }; let mut r = RECT { left: 0, top: 0, right: 0, bottom: 0 }; unsafe { if IsWindow(h as HWND) == 0 { break; } if IsWindowVisible(h as HWND) == 0 || GetCursorPos(&mut p) == 0 || GetWindowRect(h as HWND, &mut r) == 0 { continue; } }
        let over = p.x >= r.left && p.x < r.right && p.y >= r.top && p.y < r.bottom; let now = (p.x, p.y, over); if now == last || (!over && !last.2) { last = now; continue; } last = now; let k = w.scale_factor().unwrap_or(1.0); hub::emit(w.label(), &json!({ "$mouse": over, "x": (p.x - r.left) as f64 / k, "y": (p.y - r.top) as f64 / k }), &[]);
    } FEELS.lock().unwrap().retain(|x| x != w.label()); });
}

pub fn open(what: &str) -> Result<(), Fault> { let r = unsafe { ShellExecuteW(null_mut(), wide!("open"), to_wide(what).as_ptr(), null(), null(), SW_SHOWNORMAL) } as isize; if r > 32 { Ok(()) } else { Err(bad("it could not be opened")) } }
pub fn reveal(p: &str) -> Result<(), Fault> { if p.contains('"') { return Err(bad("this is no path")); } let root = std::env::var("SystemRoot").unwrap_or_else(|_| "C:\\Windows".into()); quiet(Command::new(format!("{root}\\explorer.exe")).raw_arg(format!("/select,\"{}\"", p.replace('/', "\\")))).spawn()?; Ok(()) }

fn reg_text(root: windows_sys::Win32::System::Registry::HKEY, key: &str, name: Option<&str>) -> Option<String> {
    let (k, n) = (to_wide(key), name.map(to_wide)); let mut b = vec![0u16; 4096]; let mut size = (b.len() * 2) as u32; let r = unsafe { RegGetValueW(root, k.as_ptr(), n.as_ref().map_or(null(), |x| x.as_ptr()), RRF_RT_REG_SZ, null_mut(), b.as_mut_ptr().cast(), &mut size) }; if r != ERROR_SUCCESS { return None; } let n = b.iter().position(|c| *c == 0).unwrap_or(0); Some(String::from_utf16_lossy(&b[..n]))
}
fn reg_number(key: &str, name: &str) -> Option<u32> { let (k, n) = (to_wide(key), to_wide(name)); let mut v = 0u32; let mut size = 4u32; let r = unsafe { RegGetValueW(HKEY_CURRENT_USER, k.as_ptr(), n.as_ptr(), RRF_RT_REG_DWORD, null_mut(), (&mut v as *mut u32).cast(), &mut size) }; (r == ERROR_SUCCESS).then_some(v) }

pub fn dark(_: &AppHandle) -> bool { reg_number("Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize", "AppsUseLightTheme") == Some(0) }
pub fn calm() -> bool { let mut on = 1i32; unsafe { SystemParametersInfoW(SPI_GETCLIENTAREAANIMATION, 0, (&mut on as *mut i32).cast(), 0) != 0 && on == 0 } }
pub fn beep() { unsafe { windows_sys::Win32::System::Diagnostics::Debug::MessageBeep(MB_OK); } }
/// The switch for the microphone in Windows' settings; SwoopDive hears and sees the screen without asking.
pub fn allowed(k: &str) -> &'static str {
    if k != "microphone" { return "granted"; } const AT: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\microphone"; let no = |root, key: &str| reg_text(root, key, Some("Value")).is_some_and(|v| v.eq_ignore_ascii_case("deny")); if no(HKEY_LOCAL_MACHINE, AT) || no(HKEY_CURRENT_USER, AT) || no(HKEY_CURRENT_USER, &format!("{AT}\\NonPackaged")) { "denied" } else { "granted" }
}

const RUN: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Run"; const NAME: &str = "com.akronlogic.swoopdive"; // the name that Electron wrote it under, so the entry of the older version is replaced and not doubled
fn me() -> String { std::env::current_exe().map(|p| p.to_string_lossy().into_owned()).unwrap_or_default() }
pub fn at_login(on: bool, args: &[&str]) -> Result<bool, Fault> { let (k, n) = (to_wide(RUN), to_wide(NAME)); let r = if on { let line = to_wide(&[vec![format!("\"{}\"", me())], args.iter().map(|x| x.to_string()).collect()].concat().join(" ")); unsafe { RegSetKeyValueW(HKEY_CURRENT_USER, k.as_ptr(), n.as_ptr(), REG_SZ, line.as_ptr().cast(), (line.len() * 2) as u32) } } else { unsafe { RegDeleteKeyValueW(HKEY_CURRENT_USER, k.as_ptr(), n.as_ptr()) } }; Ok(r == ERROR_SUCCESS || (!on && r == 2)) }
pub fn is_at_login() -> bool { reg_text(HKEY_CURRENT_USER, RUN, Some(NAME)).is_some_and(|v| v.trim_start_matches('"').to_lowercase().starts_with(&me().to_lowercase())) }

struct Board; impl Drop for Board { fn drop(&mut self) { unsafe { CloseClipboard(); } } }
/// Another program may hold the clipboard for a moment.
fn board() -> Result<Board, Fault> { for _ in 0..10 { if unsafe { OpenClipboard(null_mut()) } != 0 { return Ok(Board); } std::thread::sleep(std::time::Duration::from_millis(15)); } Err(Fault::new("EBUSY", "another program holds the clipboard")) }
const TEXT: u32 = 13; const FILES: u32 = 15; // CF_UNICODETEXT, CF_HDROP
pub fn clip_read() -> Result<String, Fault> { let _b = board()?; unsafe { let h = GetClipboardData(TEXT); if h.is_null() { return Ok(String::new()); } let p = GlobalLock(h) as *const u16; if p.is_null() { return Ok(String::new()); } let most = windows_sys::Win32::System::Memory::GlobalSize(h) / 2; let all = std::slice::from_raw_parts(p, most); let n = all.iter().position(|c| *c == 0).unwrap_or(most); let s = String::from_utf16_lossy(&all[..n]); GlobalUnlock(h); Ok(s) } }
pub fn clip_write(t: Option<&str>) -> Result<(), Fault> { let _b = board()?; unsafe { EmptyClipboard(); let Some(t) = t else { return Ok(()) }; let all = to_wide(t); let h = GlobalAlloc(GMEM_MOVEABLE, all.len() * 2); if h.is_null() { return Err(bad("no memory")); } let p = GlobalLock(h) as *mut u16; std::ptr::copy_nonoverlapping(all.as_ptr(), p, all.len()); GlobalUnlock(h); if SetClipboardData(TEXT, h).is_null() { GlobalFree(h); return Err(bad("the clipboard did not take it")); } } Ok(()) }
pub fn clip_files() -> Result<Vec<String>, Fault> { let _b = board()?; unsafe { let h = GetClipboardData(FILES); if h.is_null() { return Ok(vec![]); } let n = DragQueryFileW(h, u32::MAX, null_mut(), 0); Ok((0..n).map(|i| { let len = DragQueryFileW(h, i, null_mut(), 0) as usize; let mut b = vec![0u16; len + 1]; DragQueryFileW(h, i, b.as_mut_ptr(), b.len() as u32); String::from_utf16_lossy(&b[..len]) }).collect()) } }

static LOCKED: AtomicBool = AtomicBool::new(false);
pub fn idle() -> (f64, bool) { let mut i = LASTINPUTINFO { cbSize: std::mem::size_of::<LASTINPUTINFO>() as u32, dwTime: 0 }; let s = unsafe { if GetLastInputInfo(&mut i) == 0 { 0.0 } else { GetTickCount().wrapping_sub(i.dwTime) as f64 / 1000.0 } }; (s, LOCKED.load(Ordering::SeqCst)) }
unsafe extern "system" fn hears(h: HWND, m: u32, a: WPARAM, b: LPARAM) -> LRESULT {
    let power = |e: &str| hub::engine(json!({ "k": "power", "e": e }));
    match m { WM_POWERBROADCAST => match a as u32 { PBT_APMSUSPEND => power("suspend"), PBT_APMRESUMEAUTOMATIC => power("resume"), _ => {} }, WM_WTSSESSION_CHANGE => match a as u32 { 7 => { LOCKED.store(true, Ordering::SeqCst); power("lock-screen") } 8 => { LOCKED.store(false, Ordering::SeqCst); power("unlock-screen") } _ => {} }, WM_DISPLAYCHANGE => hub::engine(json!({ "k": "screen", "e": ["display-metrics-changed"] })), _ => {} }
    unsafe { DefWindowProcW(h, m, a, b) }
}
/// Sleep, waking up, the lock and the screens are told to windows, so there is one that nobody sees, on a thread of its own.
pub fn begin(_: &AppHandle) {
    let _ = std::thread::Builder::new().name("swoopdive-power".into()).spawn(|| unsafe {
        const CLASS: PCWSTR = wide!("SwoopDiveHears"); let me = GetModuleHandleW(null()); let c = WNDCLASSW { lpfnWndProc: Some(hears), hInstance: me, lpszClassName: CLASS, ..std::mem::zeroed() }; if RegisterClassW(&c) == 0 { return; }
        let h = CreateWindowExW(WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE, CLASS, wide!(""), WS_POPUP, 0, 0, 0, 0, null_mut(), null_mut(), me, null()); if h.is_null() { return; } WTSRegisterSessionNotification(h, NOTIFY_FOR_THIS_SESSION); let mut m: MSG = std::mem::zeroed(); while GetMessageW(&mut m, null_mut(), 0, 0) > 0 { DispatchMessageW(&m); }
    });
}
pub fn about() -> Value {
    #[link(name = "ntdll")] extern "system" { fn RtlGetVersion(v: *mut windows_sys::Win32::System::SystemInformation::OSVERSIONINFOW) -> i32; } #[link(name = "kernel32")] extern "system" { fn GetUserPreferredUILanguages(flags: u32, n: *mut u32, b: *mut u16, size: *mut u32) -> i32; }
    let mut v: windows_sys::Win32::System::SystemInformation::OSVERSIONINFOW = unsafe { std::mem::zeroed() }; v.dwOSVersionInfoSize = std::mem::size_of_val(&v) as u32; unsafe { RtlGetVersion(&mut v); }
    let mut n = 0u32; let mut b = vec![0u16; 1024]; let mut size = b.len() as u32; let langs: Vec<String> = if unsafe { GetUserPreferredUILanguages(8, &mut n, b.as_mut_ptr(), &mut size) } != 0 { b[..size as usize].split(|c| *c == 0).filter(|x| !x.is_empty()).map(String::from_utf16_lossy).collect() } else { vec!["en-US".into()] };
    json!({ "system": format!("{}.{}.{}", v.dwMajorVersion, v.dwMinorVersion, v.dwBuildNumber), "languages": langs })
}
