//! What is on the desktop.
use serde_json::{json, Value};
use windows::Win32::Foundation::{COLORREF, HWND, LPARAM, POINT, RECT};
use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS};
use windows::Win32::Graphics::Gdi::*;
use windows::Win32::System::Threading::{OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION};
use windows::Win32::UI::HiDpi::GetDpiForWindow;
use windows::Win32::UI::WindowsAndMessaging::*;
use windows::core::{BOOL, PWSTR};

fn said(f: impl FnOnce(&mut [u16]) -> i32) -> String { let mut b = [0u16; 512]; let n = f(&mut b).clamp(0, 512) as usize; String::from_utf16_lossy(&b[..n]) }
fn program(pid: u32) -> String { unsafe { let Ok(h) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else { return String::new() }; let mut b = [0u16; 1024]; let mut n = 1024u32; let r = QueryFullProcessImageNameW(h, PROCESS_NAME_WIN32, PWSTR(b.as_mut_ptr()), &mut n); let _ = windows::Win32::Foundation::CloseHandle(h); if r.is_err() { return String::new(); } String::from_utf16_lossy(&b[..n as usize]).rsplit('\\').next().unwrap_or("").into() } }
pub fn number(h: HWND) -> usize { h.0 as usize }
fn rect(r: RECT) -> Value { json!([r.left, r.top, r.right - r.left, r.bottom - r.top]) }
pub fn about(h: HWND) -> Value {
    unsafe {
        let mut pid = 0u32; GetWindowThreadProcessId(h, Some(&mut pid)); let mut r = RECT::default(); let _ = GetWindowRect(h, &mut r); let mut seen = RECT::default(); let _ = DwmGetWindowAttribute(h, DWMWA_EXTENDED_FRAME_BOUNDS, (&mut seen as *mut RECT).cast(), 16); let mut cloaked = 0u32; let _ = DwmGetWindowAttribute(h, DWMWA_CLOAKED, (&mut cloaked as *mut u32).cast(), 4);
        let ex = GetWindowLongPtrW(h, GWL_EXSTYLE) as u32; let mut alpha = 255u8; let mut how = LAYERED_WINDOW_ATTRIBUTES_FLAGS(0); let mut key = COLORREF(0); let layered = GetLayeredWindowAttributes(h, Some(&mut key), Some(&mut alpha), Some(&mut how)).is_ok(); let mut aff = 0u32; let _ = GetWindowDisplayAffinity(h, &mut aff);
        let ways: Vec<&str> = [(WS_EX_TOPMOST, "top"), (WS_EX_NOACTIVATE, "nokeys"), (WS_EX_TRANSPARENT, "through"), (WS_EX_LAYERED, "layered"), (WS_EX_TOOLWINDOW, "tool"), (WS_EX_APPWINDOW, "app"), (WS_EX_NOREDIRECTIONBITMAP, "noredirect")].iter().filter(|x| ex & x.0 .0 != 0).map(|x| x.1).collect();
        json!({ "h": number(h), "title": said(|b| GetWindowTextW(h, b)), "class": said(|b| GetClassNameW(h, b)), "pid": pid, "program": program(pid), "visible": IsWindowVisible(h).as_bool(), "small": IsIconic(h).as_bool(), "cloaked": cloaked, "at": rect(r), "seen": rect(seen), "ways": ways, "alpha": if layered && how.0 & LWA_ALPHA.0 != 0 { json!(alpha) } else { Value::Null }, "hidden from pictures": aff, "dpi": GetDpiForWindow(h), "style": format!("{:x}", GetWindowLongPtrW(h, GWL_STYLE) as u32) })
    }
}
pub fn windows(of: &[u32]) -> Value {
    extern "system" fn one(h: HWND, l: LPARAM) -> BOOL { unsafe { (*(l.0 as *mut Vec<HWND>)).push(h); } BOOL(1) }
    let mut all: Vec<HWND> = vec![]; let _ = unsafe { EnumWindows(Some(one), LPARAM(&mut all as *mut _ as isize)) };
    Value::Array(all.into_iter().map(about).filter(|w| if of.is_empty() { w["visible"] == true && w["cloaked"] == 0 } else { of.contains(&(w["pid"].as_u64().unwrap_or(0) as u32)) }).collect())
}
pub fn front() -> Value {
    unsafe { let h = GetForegroundWindow(); if h.is_invalid() { return Value::Null; } let mut g = GUITHREADINFO { cbSize: std::mem::size_of::<GUITHREADINFO>() as u32, ..Default::default() }; let t = GetWindowThreadProcessId(h, None); let ok = GetGUIThreadInfo(t, &mut g).is_ok(); let mut v = about(h); if ok && !g.hwndFocus.is_invalid() { v["keys"] = json!({ "class": said(|b| GetClassNameW(g.hwndFocus, b)), "of": number(GetAncestor(g.hwndFocus, GA_ROOT)) }); } v }
}
pub fn at(x: i32, y: i32) -> Value { unsafe { let h = WindowFromPoint(POINT { x, y }); if h.is_invalid() { return Value::Null; } let mut v = about(GetAncestor(h, GA_ROOT)); v["child"] = json!(said(|b| GetClassNameW(h, b))); v } }

/// The whole desktop, or a part of it, as a person sees it. What an app keeps out of pictures is black or missing here as well.
pub fn shot(file: &str, part: Option<(i32, i32, i32, i32)>) -> Value {
    unsafe {
        let m = |i| GetSystemMetrics(i); let (x, y, w, h) = part.unwrap_or((m(SM_XVIRTUALSCREEN), m(SM_YVIRTUALSCREEN), m(SM_CXVIRTUALSCREEN), m(SM_CYVIRTUALSCREEN))); let screen = GetDC(None); let mem = CreateCompatibleDC(Some(screen)); let bmp = CreateCompatibleBitmap(screen, w, h); let old = SelectObject(mem, bmp.into());
        let done = BitBlt(mem, 0, 0, w, h, Some(screen), x, y, SRCCOPY | CAPTUREBLT).is_ok(); let mut c = CURSORINFO { cbSize: std::mem::size_of::<CURSORINFO>() as u32, ..Default::default() }; if GetCursorInfo(&mut c).is_ok() && c.flags == CURSOR_SHOWING { let _ = DrawIconEx(mem, c.ptScreenPos.x - x, c.ptScreenPos.y - y, HICON(c.hCursor.0), 0, 0, 0, None, DI_NORMAL); }
        let mut i = BITMAPINFO { bmiHeader: BITMAPINFOHEADER { biSize: 40, biWidth: w, biHeight: -h, biPlanes: 1, biBitCount: 32, ..Default::default() }, ..Default::default() }; let mut px = vec![0u8; (w * h * 4) as usize]; let lines = GetDIBits(mem, bmp, 0, h as u32, Some(px.as_mut_ptr().cast()), &mut i, DIB_RGB_COLORS);
        SelectObject(mem, old); let _ = DeleteObject(bmp.into()); let _ = DeleteDC(mem); ReleaseDC(None, screen); let rgb: Vec<u8> = px.chunks_exact(4).flat_map(|p| [p[2], p[1], p[0]]).collect();
        let saved = (|| -> Result<(), Box<dyn std::error::Error>> { let mut e = png::Encoder::new(std::io::BufWriter::new(std::fs::File::create(file)?), w as u32, h as u32); e.set_color(png::ColorType::Rgb); e.set_depth(png::BitDepth::Eight); e.write_header()?.write_image_data(&rgb)?; Ok(()) })();
        json!({ "ok": done && lines == h && saved.is_ok(), "size": [w, h], "why": saved.err().map(|e| e.to_string()) })
    }
}
