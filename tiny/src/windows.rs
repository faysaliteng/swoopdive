//! Windows' own part of other.rs.
use super::{quiet, screen_at, screen_of_pixel};
use crate::host::bad;
use crate::hub;
use crate::wire::{num, yes, Answer, Fault};
use serde_json::{json, Value};
use std::os::windows::process::CommandExt;
use std::process::Command;
use std::ptr::{null, null_mut};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, WebviewWindow};
use windows_sys::core::{w as wide, PCWSTR};
use windows_sys::Win32::Foundation::{GlobalFree, ERROR_SUCCESS, HWND, LPARAM, LRESULT, POINT, RECT, WPARAM};
use windows_sys::Win32::System::DataExchange::{CloseClipboard, EmptyClipboard, GetClipboardData, OpenClipboard, SetClipboardData};
use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
use windows_sys::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE};
use windows_sys::Win32::System::Registry::{RegDeleteKeyValueW, RegGetValueW, RegSetKeyValueW, HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, REG_SZ, RRF_RT_REG_DWORD, RRF_RT_REG_SZ};
use windows_sys::Win32::System::RemoteDesktop::{WTSRegisterSessionNotification, NOTIFY_FOR_THIS_SESSION};
use windows_sys::Win32::System::SystemInformation::GetTickCount;
use windows_sys::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED};
use windows_sys::Win32::System::Threading::{AttachThreadInput, GetCurrentThreadId};
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, IsWindowEnabled, SetFocus, LASTINPUTINFO};
use windows_sys::Win32::UI::Shell::{DragQueryFileW, SHFileOperationW, ShellExecuteW, FOF_ALLOWUNDO, FOF_NOCONFIRMATION, FOF_NOERRORUI, FOF_SILENT, FOF_WANTNUKEWARNING, FO_DELETE, SHFILEOPSTRUCTW};
use windows_sys::Win32::UI::WindowsAndMessaging::*;

fn to_wide(s: &str) -> Vec<u16> { s.encode_utf16().chain([0]).collect() }
fn hwnd(w: &WebviewWindow) -> Result<HWND, Fault> { Ok(w.hwnd().map_err(bad)?.0 as HWND) }
pub fn early() {}
/// The clock of the engine is Rust's, and every window is made with the switches that keep hidden pages awake (host::browser), so there is nothing to do here.
pub fn never_rests(_: &WebviewWindow) {}
/// A floating window is a tool of its app: not in the list of windows that Alt and Tab go through, and a click in it does not bring it to the front. It can be see-through from the beginning, so nothing flickers when it becomes so.
pub fn float(w: &WebviewWindow) { if let Ok(h) = hwnd(w) { ways(h, WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_LAYERED, WS_EX_APPWINDOW); fade(h, 255); } }
pub fn made(_: &WebviewWindow) {}
pub fn gone(w: &WebviewWindow) { if let Ok(h) = hwnd(w) { ASKED.lock().unwrap().retain(|x| x.0 != h as usize); } FEELS.lock().unwrap().retain(|x| x != w.label()); }

// Tauri keeps a list of its own of how a window is, and with every change it lays all of it on the window again. It does not know of a window that is shown without taking the keyboard, and would hide it at the
// next change. So on Windows everything that changes while the app runs is said to the system directly, never to Tauri: showing, hiding, the keyboard, the mouse, large and small.
fn ways(h: HWND, on: WINDOW_EX_STYLE, off: WINDOW_EX_STYLE) { unsafe { let was = GetWindowLongPtrW(h, GWL_EXSTYLE); let now = (was | on as isize) & !(off as isize); if now != was { SetWindowLongPtrW(h, GWL_EXSTYLE, now); } } }
fn fade(h: HWND, n: u8) { ways(h, WS_EX_LAYERED, 0); unsafe { SetLayeredWindowAttributes(h, 0, n, LWA_ALPHA); } }
pub fn show(w: &WebviewWindow, front: bool) -> Result<(), Fault> { let h = hwnd(w)?; unsafe { if front { ShowWindow(h, if IsIconic(h) != 0 { SW_RESTORE } else { SW_SHOW }); to_front(h); } else { ShowWindow(h, SW_SHOWNA); } } Ok(()) }
pub fn hide(w: &WebviewWindow) -> Result<(), Fault> { unsafe { ShowWindow(hwnd(w)?, SW_HIDE); } Ok(()) }
pub fn focus(w: &WebviewWindow) -> Result<(), Fault> { to_front(hwnd(w)?); Ok(()) }
/// In front, with the keyboard. Windows lets a program come to the front only when the user has just used it; otherwise it is asked in the name of the program that is in front.
fn to_front(h: HWND) {
    unsafe {
        if IsWindowVisible(h) == 0 { return; } let now = GetForegroundWindow(); if now != h && SetForegroundWindow(h) == 0 { let (theirs, ours) = (GetWindowThreadProcessId(now, null_mut()), GetCurrentThreadId()); if theirs != 0 && theirs != ours && AttachThreadInput(ours, theirs, 1) != 0 { BringWindowToTop(h); SetForegroundWindow(h); AttachThreadInput(ours, theirs, 0); } }
        SetFocus(null_mut()); SetFocus(h); // the web view takes the keyboard when its window gets it, also when that was in front already
    }
}
/// The keyboard goes back to the window below that a person can type in. `any`: also when another window of ours has it, and to none of ours (before a job); otherwise only this window gives it away, so that nobody who has just gone from the bar to our own window is sent out of it.
fn give_back(h: HWND, any: bool) {
    unsafe {
        let ours = |n: HWND| { let mut p = 0u32; GetWindowThreadProcessId(n, &mut p); p == std::process::id() }; let now = GetForegroundWindow(); if now != h && !(any && !now.is_null() && ours(now)) { return; } let mut n = now;
        for _ in 0..500 { n = GetWindow(n, GW_HWNDNEXT); if n.is_null() { SetForegroundWindow(GetShellWindow()); return; } /* nothing is open: the desktop, as Windows does it */ if IsWindowVisible(n) != 0 && IsWindowEnabled(n) != 0 && IsIconic(n) == 0 && !cloaked(n) && GetWindowLongPtrW(n, GWL_EXSTYLE) & (WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW) as isize == 0 && !(any && ours(n)) { SetForegroundWindow(n); return; } }
    }
}
/// Windows keeps windows that nobody sees among the others: those of sleeping apps, and those of another desktop.
fn cloaked(h: HWND) -> bool { let mut on = 0u32; unsafe { DwmGetWindowAttribute(h, DWMWA_CLOAKED as u32, (&mut on as *mut u32).cast(), 4) == 0 && on != 0 } }
pub fn act(w: &WebviewWindow, what: &str, a: &Value) -> Result<Value, Fault> {
    let h = hwnd(w)?; let on = yes(a, "on");
    match what {
        "front" => unsafe { SetWindowPos(h, HWND_TOP, 0, 0, 0, 0, STAY); }, "blur" => give_back(h, true), "everywhere" => {}
        "minimize" => unsafe { ShowWindow(h, SW_MINIMIZE); }, "maximize" => unsafe { ShowWindow(h, SW_MAXIMIZE); }, "restore" => unsafe { ShowWindow(h, SW_RESTORE); to_front(h); }, "zoom" => unsafe { ShowWindow(h, if IsZoomed(h) != 0 { SW_RESTORE } else { SW_MAXIMIZE }); },
        // Said again and again by the app: now and then Windows lays another window over one that is on top of everything.
        "top" => unsafe { SetWindowPos(h, if on { HWND_TOPMOST } else { HWND_NOTOPMOST }, 0, 0, 0, 0, STAY); },
        "keep-top" => keep_top(h, on),
        "bounds" => bounds(w, h, a), "opacity" => fade(h, (num(a, "n").unwrap_or(1.0).clamp(0.0, 1.0) * 255.0).round() as u8),
        "focusable" => { if on { ways(h, 0, WS_EX_NOACTIVATE); } else { ways(h, WS_EX_NOACTIVATE, 0); give_back(h, false); } }
        "through" => { if on { ways(h, WS_EX_TRANSPARENT | WS_EX_LAYERED, 0); } else { ways(h, 0, WS_EX_TRANSPARENT); } feel(w, on && yes(a, "forward")); }
        "handle" => return Ok(json!(h as usize as u32)), _ => return Err(Fault::new("ENOSYS", format!("window.{what}"))),
    } Ok(Value::Null)
}
/// The size the app last asked of a floating window, in points, and the pixels that came of it. When the scaling of the screen changes, such a window is sometimes left as many pixels large as it was (seen on x64 and ARM; why is not known). Its size in points then came out wrong, and the bar, which only sets its height anew, stayed 770 or 352 pixels wide at 100 % instead of 440.
type Asked = (usize, (f64, f64), (i32, i32));
static ASKED: Mutex<Vec<Asked>> = Mutex::new(vec![]);
fn asked(h: HWND) -> Option<Asked> { ASKED.lock().unwrap().iter().find(|x| x.0 == h as usize).copied() }
/// The scaling of a window has changed: a floating one gets the size in points again that was asked of it. Not at once, because the window is still being told; and once more a little later, when all screens have settled.
pub fn scaled(w: &WebviewWindow) {
    let Ok(h) = hwnd(w) else { return }; if asked(h).is_none() { return; } let w = w.clone();
    let _ = std::thread::Builder::new().name("swoopdive-scale".into()).spawn(move || for ms in [60, 500] { std::thread::sleep(std::time::Duration::from_millis(ms)); let w2 = w.clone(); let _ = crate::host::app().run_on_main_thread(move || { if let Ok(h) = hwnd(&w2) { if let Some((_, (wide, tall), _)) = asked(h) { bounds(&w2, h, &json!({ "width": wide, "height": tall })); } } }); });
}
/// Where a window is: its place in the points of the screen on which its middle lies (screens.rs), its size in its own points.
fn at(w: &WebviewWindow, h: HWND) -> (f64, f64, f64, f64) {
    let mut r = RECT { left: 0, top: 0, right: 0, bottom: 0 }; unsafe { GetWindowRect(h, &mut r); } let k = w.scale_factor().unwrap_or(1.0); let (l, t, wide, tall) = (r.left as f64, r.top as f64, (r.right - r.left) as f64, (r.bottom - r.top) as f64);
    let size = asked(h).filter(|a| a.2 == (r.right - r.left, r.bottom - r.top)).map(|a| a.1).unwrap_or((wide / k, tall / k)); // as many pixels as the app made it: then it is as large as the app said, whatever the scaling is by now
    let (x, y) = screen_of_pixel(l + wide / 2.0, t + tall / 2.0).map(|s| s.points(l, t)).unwrap_or((l / k, t / k)); (x, y, size.0, size.1)
}
/// `focused` is said by Windows: Tauri says no as soon as the web view in the window has the keyboard, because the frame has lost it then.
pub fn state(w: &WebviewWindow) -> Result<Value, Fault> { let (x, y, wide, tall) = at(w, hwnd(w)?); Ok(json!({ "x": x.round(), "y": y.round(), "width": wide.round(), "height": tall.round(), "visible": w.is_visible().unwrap_or(false), "minimized": w.is_minimized().unwrap_or(false), "focused": unsafe { GetForegroundWindow() } == hwnd(w)? })) }
/// Points of the screen on which the middle of the window will be. When it goes to a screen with other points, Windows changes its size on the way, so it is said once more.
fn bounds(w: &WebviewWindow, h: HWND, a: &Value) {
    let now = at(w, h); let n = |k: &str, was: f64| num(a, k).unwrap_or(was); let (x, y, wide, tall) = (n("x", now.0), n("y", now.1), n("width", now.2), n("height", now.3)); let mut r = RECT { left: 0, top: 0, right: 0, bottom: 0 }; let points = (wide, tall);
    let (k, (l, t)) = screen_at(x + wide / 2.0, y + tall / 2.0).map(|s| (s.k, s.pixels(x, y))).unwrap_or((1.0, (x, y))); let (l, t, wide, tall) = (l.round() as i32, t.round() as i32, (wide * k).round() as i32, (tall * k).round() as i32);
    for _ in 0..2 { unsafe { SetWindowPos(h, null_mut(), l, t, wide, tall, SWP_NOZORDER | SWP_NOACTIVATE); GetWindowRect(h, &mut r); } if (r.left, r.top, r.right - r.left, r.bottom - r.top) == (l, t, wide, tall) { break; } }
    let mut all = ASKED.lock().unwrap(); all.retain(|x| x.0 != h as usize); if (r.right - r.left, r.bottom - r.top) == (wide, tall) && unsafe { GetWindowLongPtrW(h, GWL_EXSTYLE) } & WS_EX_TOOLWINDOW as isize != 0 { all.push((h as usize, points, (wide, tall))); }
}
/// The picture that Windows has of a file, or makes of it: only a real one, never the sign of the program. Sizes in pixels, the picture as red, green, blue, see-through.
pub fn thumb(p: &str, most: f64) -> Answer {
    use windows::core::HSTRING; use windows::Win32::Foundation::SIZE; use windows::Win32::Graphics::Gdi::*; use windows::Win32::System::Com::*; use windows::Win32::UI::Shell::*;
    let none = |e: windows::core::Error| Fault::new("ENOENT", format!("no preview: {e}")); let most = most.clamp(16.0, 2048.0) as i32;
    unsafe {
        let mine = CoInitializeEx(None, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE).is_ok(); let made = (|| -> windows::core::Result<_> { let f: IShellItemImageFactory = SHCreateItemFromParsingName(&HSTRING::from(p.replace('/', "\\")), None)?; f.GetImage(SIZE { cx: most, cy: most }, SIIGBF_THUMBNAILONLY | SIIGBF_BIGGERSIZEOK) })(); let end = || if mine { CoUninitialize(); };
        let map = match made { Ok(m) => m, Err(e) => { end(); return Err(none(e)); } }; let mut b = BITMAP::default(); GetObjectW(map.into(), std::mem::size_of::<BITMAP>() as i32, Some((&mut b as *mut BITMAP).cast())); let (wide, tall) = (b.bmWidth.max(0) as usize, b.bmHeight.unsigned_abs() as usize); let mut px = vec![0u8; wide * tall * 4];
        let mut i = BITMAPINFO { bmiHeader: BITMAPINFOHEADER { biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32, biWidth: wide as i32, biHeight: -(tall as i32), biPlanes: 1, biBitCount: 32, ..Default::default() }, ..Default::default() }; let dc = GetDC(None); let rows = GetDIBits(dc, map, 0, tall as u32, Some(px.as_mut_ptr().cast()), &mut i, DIB_RGB_COLORS); ReleaseDC(None, dc); let _ = DeleteObject(map.into()); end();
        if rows == 0 || px.is_empty() { return Err(Fault::new("EIO", "the preview could not be read")); } let clear = px.chunks_exact(4).any(|p| p[3] != 0); for p in px.chunks_exact_mut(4) { p.swap(0, 2); if !clear { p[3] = 255; } } Ok((json!({ "width": wide, "height": tall }), px))
    }
}
const STAY: u32 = SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE;
/// The window has the keyboard although it takes none. Looked at once more in the thread in which the app also says that somebody writes: otherwise the front could be taken from a bar in which they have just begun to.
fn stuck(h: HWND) -> bool { unsafe { GetForegroundWindow() == h && GetWindowLongPtrW(h, GWL_EXSTYLE) & WS_EX_NOACTIVATE as isize != 0 } }
/// A window of another program lies over one of ours that is to be on top of everything, or ours is no longer one of those that are. Only looked at: laying it on top anew wakes the thread of the window and its web view each time.
fn covered(h: HWND) -> bool {
    unsafe {
        let none = RECT { left: 0, top: 0, right: 0, bottom: 0 }; let (mut r, mut o) = (none, none); if GetWindowLongPtrW(h, GWL_EXSTYLE) & WS_EX_TOPMOST as isize == 0 || GetWindowRect(h, &mut r) == 0 { return true; } let mut n = h;
        for _ in 0..500 { n = GetWindow(n, GW_HWNDPREV); if n.is_null() { return false; } if IsWindowVisible(n) == 0 || IsIconic(n) != 0 || GetWindowRect(n, &mut o) == 0 || o.left >= r.right || o.right <= r.left || o.top >= r.bottom || o.bottom <= r.top { continue; } let mut p = 0u32; GetWindowThreadProcessId(n, &mut p); if p != std::process::id() && !cloaked(n) { return true; } }
    } true // the order changed while it was looked at: then as if something lay over it
}
/// Now and then Windows lays another window over one that is on top of everything. The app said it anew three times a second, each time a request through three processes; now it is seen to here.
static TOPS: Mutex<Vec<usize>> = Mutex::new(vec![]);
fn keep_top(h: HWND, on: bool) {
    let me = h as usize; { let mut t = TOPS.lock().unwrap(); t.retain(|x| *x != me); if on { t.push(me); } }
    static RUNS: std::sync::Once = std::sync::Once::new(); RUNS.call_once(|| { let _ = std::thread::Builder::new().name("swoopdive-top".into()).spawn(|| loop {
        std::thread::sleep(std::time::Duration::from_millis(300)); let all = { let mut t = TOPS.lock().unwrap(); t.retain(|x| unsafe { IsWindow(*x as HWND) } != 0); t.clone() }; // not held meanwhile: the window's own thread may be waiting for it
        // And when the program in front ends, Windows gives the keyboard to the bar, although nobody writes there: every key would be lost. So it goes on to the window below.
        for x in all { let h = x as HWND; unsafe { if IsWindowVisible(h) != 0 { if covered(h) { SetWindowPos(h, HWND_TOPMOST, 0, 0, 0, 0, STAY); } if stuck(h) { let _ = crate::host::app().run_on_main_thread(move || { let h = x as HWND; if stuck(h) { give_back(h, false); } }); } } } }
    }); });
}
/// The mouse by its raw place alone, which costs next to nothing to ask. A look every 40 ms; when it has rested for two seconds every 100 ms, until it moves.
pub struct Pointer { at: Option<(i32, i32)>, moved: Instant, whole: Instant }
impl Pointer {
    pub fn new() -> Self { let t = Instant::now(); Pointer { at: None, moved: t, whole: t } }
    pub fn pause(&self) -> Duration { Duration::from_millis(if self.moved.elapsed().as_secs() >= 2 { 100 } else { 40 }) }
    /// It lies where it lay at the last look, so nothing else has to be asked. Once a second the answer is no all the same: the screens may have changed under it.
    pub fn rests(&mut self) -> bool { let mut p = POINT { x: 0, y: 0 }; let now = (unsafe { GetCursorPos(&mut p) } != 0).then_some((p.x, p.y)); if now != self.at { self.at = now; self.moved = Instant::now(); } else if now.is_some() && self.whole.elapsed().as_secs() < 1 { return true; } self.whole = Instant::now(); false }
}
/// A window that lets clicks through gets no mouse either. The page still wants to know when the mouse is over it (the voice button wakes up by that), so it is told.
static FEELS: Mutex<Vec<String>> = Mutex::new(vec![]);
fn feel(w: &WebviewWindow, on: bool) {
    let mut f = FEELS.lock().unwrap(); let was = f.iter().any(|x| x == w.label()); if on == was { return; } if !on { f.retain(|x| x != w.label()); return; } f.push(w.label().into()); drop(f); let w = w.clone(); let h = match hwnd(&w) { Ok(h) => h as usize, Err(_) => return };
    let _ = std::thread::Builder::new().name("swoopdive-mouse".into()).spawn(move || { let mut last = (i32::MIN, i32::MIN, false); let mut mouse = Pointer::new(); while FEELS.lock().unwrap().iter().any(|x| x == w.label()) {
        std::thread::sleep(mouse.pause()); mouse.rests(); /* only for the pause: the window can also move under a mouse that rests, and then the page is told */ let mut p = POINT { x: 0, y: 0 }; let mut r = RECT { left: 0, top: 0, right: 0, bottom: 0 }; unsafe { if IsWindow(h as HWND) == 0 { break; } if IsWindowVisible(h as HWND) == 0 || GetCursorPos(&mut p) == 0 || GetWindowRect(h as HWND, &mut r) == 0 { continue; } }
        let over = p.x >= r.left && p.x < r.right && p.y >= r.top && p.y < r.bottom; let now = (p.x, p.y, over); if now == last || (!over && !last.2) { last = now; continue; } last = now; let k = w.scale_factor().unwrap_or(1.0); hub::emit(w.label(), &json!({ "$mouse": over, "x": (p.x - r.left) as f64 / k, "y": (p.y - r.top) as f64 / k }), &[]);
    } FEELS.lock().unwrap().retain(|x| x != w.label()); });
}

/// The words in one piece of the screen, read by Windows itself, with the languages of the person or the first one that has a reader. Small letters are read better twice as large.
pub fn words(x: i32, y: i32, w: i32, h: i32) -> Result<Value, Fault> {
    use windows::Graphics::Imaging::{BitmapPixelFormat, SoftwareBitmap}; use windows::Media::Ocr::OcrEngine; use windows::Storage::Streams::DataWriter;
    if w < 4 || h < 4 || w > 20_000 || h > 20_000 { return Err(bad("this is no part of the screen")); }
    let most = OcrEngine::MaxImageDimension().map_err(bad)? as i32; let k = if h < 40 { 3 } else { 2 }; let k = if w.max(h) * k <= most.min(4000) { k } else { 1 }; let (bw, bh) = ((w * k).min(most), (h * k).min(most));
    let own = OcrEngine::TryCreateFromUserProfileLanguages(); let reader = match own { Ok(r) => r, Err(_) => { let l = OcrEngine::AvailableRecognizerLanguages().map_err(bad)?; if l.Size().map_err(bad)? == 0 { return Err(bad("Windows has no reader for text in pictures")); } OcrEngine::TryCreateFromLanguage(&l.GetAt(0).map_err(bad)?).map_err(bad)? } };
    let dots = grab(x, y, w, h, bw, bh).ok_or_else(|| bad("the screen cannot be seen"))?;
    let ink = DataWriter::new().map_err(bad)?; ink.WriteBytes(&dots).map_err(bad)?; let picture = SoftwareBitmap::CreateCopyFromBuffer(&ink.DetachBuffer().map_err(bad)?, BitmapPixelFormat::Bgra8, bw, bh).map_err(bad)?;
    let got = reader.RecognizeAsync(&picture).map_err(bad)?.join().map_err(bad)?; let (fx, fy) = (w as f64 / bw as f64, h as f64 / bh as f64); let mut lines = vec![];
    for l in got.Lines().map_err(bad)? {
        let mut words = vec![]; for o in l.Words().map_err(bad)? { let (t, r) = (o.Text().map_err(bad)?.to_string_lossy(), o.BoundingRect().map_err(bad)?); words.push(json!({ "t": t, "x": x as f64 + r.X as f64 * fx, "y": y as f64 + r.Y as f64 * fy, "w": r.Width as f64 * fx, "h": r.Height as f64 * fy })); } lines.push(json!({ "words": words }));
    }
    Ok(json!({ "lines": lines }))
}
/// That piece as it stands on the screen, stretched to bw × bh; four bytes for each point: blue, green, red, and 255.
fn grab(x: i32, y: i32, w: i32, h: i32, bw: i32, bh: i32) -> Option<Vec<u8>> {
    use windows_sys::Win32::Graphics::Gdi::{CreateCompatibleBitmap, CreateCompatibleDC, DeleteDC, DeleteObject, GetDC, GetDIBits, ReleaseDC, SelectObject, SetStretchBltMode, StretchBlt, BITMAPINFO, DIB_RGB_COLORS, HALFTONE, SRCCOPY};
    unsafe {
        let screen = GetDC(null_mut()); if screen.is_null() { return None; } let paper = CreateCompatibleDC(screen); let map = CreateCompatibleBitmap(screen, bw, bh); let before = SelectObject(paper, map); SetStretchBltMode(paper, HALFTONE);
        let done = StretchBlt(paper, 0, 0, bw, bh, screen, x, y, w, h, SRCCOPY) != 0; SelectObject(paper, before);
        let mut i: BITMAPINFO = std::mem::zeroed(); i.bmiHeader.biSize = std::mem::size_of_val(&i.bmiHeader) as u32; i.bmiHeader.biWidth = bw; i.bmiHeader.biHeight = -bh; i.bmiHeader.biPlanes = 1; i.bmiHeader.biBitCount = 32;
        let mut dots = vec![0u8; bw as usize * bh as usize * 4]; let rows = if done { GetDIBits(paper, map, 0, bh as u32, dots.as_mut_ptr().cast(), &mut i, DIB_RGB_COLORS) } else { 0 };
        DeleteObject(map); DeleteDC(paper); ReleaseDC(null_mut(), screen); if rows < bh { return None; } for p in dots.chunks_exact_mut(4) { p[3] = 255; } Some(dots)
    }
}
/// Windows asks by itself when something is too large for the bin and would be gone for good.
pub fn trash(p: &str) -> Result<(), Fault> {
    let from: Vec<u16> = p.replace('/', "\\").encode_utf16().chain([0, 0]).collect(); let mut o: SHFILEOPSTRUCTW = unsafe { std::mem::zeroed() }; o.wFunc = FO_DELETE; o.pFrom = from.as_ptr(); o.fFlags = (FOF_ALLOWUNDO | FOF_NOCONFIRMATION | FOF_SILENT | FOF_NOERRORUI | FOF_WANTNUKEWARNING) as u16;
    let r = unsafe { SHFileOperationW(&mut o) }; if r == 0 && o.fAnyOperationsAborted == 0 && std::fs::symlink_metadata(p).is_err() { Ok(()) } else { Err(bad(format!("it could not be put into the bin ({r})"))) }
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
/// The switches for the microphone and the camera in Windows' settings; SwoopDive hears and sees the screen without asking.
pub fn allowed(k: &str) -> &'static str {
    let AT = &*format!("Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\{}", match k { "microphone" => "microphone", "camera" => "webcam", _ => return "granted" }); let no = |root, key: &str| reg_text(root, key, Some("Value")).is_some_and(|v| v.eq_ignore_ascii_case("deny")); if no(HKEY_LOCAL_MACHINE, AT) || no(HKEY_CURRENT_USER, AT) || no(HKEY_CURRENT_USER, &format!("{AT}\\NonPackaged")) { "denied" } else { "granted" }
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
