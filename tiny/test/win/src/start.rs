//! How long a program takes until a person sees its window and can use it, measured from outside: nothing in the program knows of it.
use crate::look;
use serde_json::{json, Value};
use std::time::{Duration, Instant};
use windows::Win32::Foundation::{HWND, LPARAM, RECT};
use windows::Win32::Graphics::Gdi::*;
use windows::Win32::UI::WindowsAndMessaging::*;
use windows::core::BOOL;

/// The largest window of this program that a person can see.
fn window(pid: u32) -> Option<(HWND, RECT)> {
    extern "system" fn one(h: HWND, l: LPARAM) -> BOOL { unsafe { (*(l.0 as *mut Vec<HWND>)).push(h); } BOOL(1) }
    let mut all: Vec<HWND> = vec![]; let _ = unsafe { EnumWindows(Some(one), LPARAM(&mut all as *mut _ as isize)) };
    all.into_iter().filter_map(|h| unsafe { let mut p = 0u32; GetWindowThreadProcessId(h, Some(&mut p)); if p != pid || !IsWindowVisible(h).as_bool() || look::about(h)["cloaked"] != 0 { return None; } let mut r = RECT::default(); GetWindowRect(h, &mut r).ok()?; ((r.right - r.left) >= 300 && (r.bottom - r.top) >= 100).then_some((h, r)) }).max_by_key(|(_, r)| (r.right - r.left) as i64 * (r.bottom - r.top) as i64)
}
/// The window's place on the screen in a coarse picture of 96 x 64 dots, as single pixels, so that letters count.
fn dots(r: RECT) -> Vec<u32> {
    unsafe { let (w, h) = (r.right - r.left, r.bottom - r.top); let screen = GetDC(None); let mem = CreateCompatibleDC(Some(screen)); let bmp = CreateCompatibleBitmap(screen, w, h); let old = SelectObject(mem, bmp.into()); let _ = BitBlt(mem, 0, 0, w, h, Some(screen), r.left, r.top, SRCCOPY);
        let mut i = BITMAPINFO { bmiHeader: BITMAPINFOHEADER { biSize: 40, biWidth: w, biHeight: -h, biPlanes: 1, biBitCount: 32, ..Default::default() }, ..Default::default() }; let mut px = vec![0u32; (w * h) as usize]; GetDIBits(mem, bmp, 0, h as u32, Some(px.as_mut_ptr().cast()), &mut i, DIB_RGB_COLORS); SelectObject(mem, old); let _ = DeleteObject(bmp.into()); let _ = DeleteDC(mem); ReleaseDC(None, screen);
        (0..64).flat_map(|y| (0..96).map(move |x| (x, y))).map(|(x, y)| px[((y * h / 64 + h / 128) * w + x * w / 96 + w / 192) as usize] & 0xffffff).collect() }
}
/// Bright dots are letters and signs: SwoopDive's ground is dark.
fn letters(d: &[u32]) -> usize { d.iter().filter(|c| ((*c >> 16) & 255) + ((*c >> 8) & 255) + (*c & 255) > 520).count() }
/// Starts it and looks every few milliseconds. `window`: it is there; `letters`: its page has something to read; `still`: from here on nothing changes for a second any more. The program goes on.
pub fn time(exe: &str, args: &[String]) -> Value {
    let t0 = Instant::now(); let ms = || (t0.elapsed().as_secs_f64() * 1000.0).round() as u64; let mut child = match std::process::Command::new(exe).args(args).stdin(std::process::Stdio::null()).stdout(std::process::Stdio::null()).stderr(std::process::Stdio::null()).spawn() { Ok(c) => c, Err(e) => return json!({ "failed": e.to_string() }) }; let begun = ms();
    let (mut seen, mut read, mut changed) = (None, None, 0u64); let mut last: Vec<u32> = vec![]; let mut most = 0;
    while t0.elapsed() < Duration::from_secs(40) {
        if let Ok(Some(c)) = child.try_wait() { return json!({ "pid": child.id(), "ended": c.code(), "after": ms() }); }
        if let Some((_, r)) = window(child.id()) { if seen.is_none() { seen = Some(ms()); } let d = dots(r); let n = letters(&d); most = most.max(n); if read.is_none() && n >= 25 { read = Some(ms()); } if d != last { changed = ms(); last = d; } if read.is_some() && ms() - changed > 1000 { break; } }
        std::thread::sleep(Duration::from_millis(if seen.is_some() { 8 } else { 3 }));
    }
    json!({ "pid": child.id(), "begun": begun, "window": seen, "letters": read, "still": changed, "bright dots": most })
}
