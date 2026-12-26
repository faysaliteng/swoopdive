//! Mouse and keyboard as a person has them: what comes from here carries no mark, so SwoopDive takes it for the user's.
use serde_json::{json, Value};
use std::{thread::sleep, time::Duration};
use windows::Win32::UI::Input::KeyboardAndMouse::*;
use windows::Win32::UI::WindowsAndMessaging::*;

fn wait(ms: u64) { sleep(Duration::from_millis(ms)) }
fn send(i: INPUT) -> bool { unsafe { SendInput(&[i], std::mem::size_of::<INPUT>() as i32) == 1 } }
fn mouse(f: MOUSE_EVENT_FLAGS, dx: i32, dy: i32, data: i32) -> bool { send(INPUT { r#type: INPUT_MOUSE, Anonymous: INPUT_0 { mi: MOUSEINPUT { dx, dy, mouseData: data as u32, dwFlags: f, time: 0, dwExtraInfo: 0 } } }) }
fn place(x: i32, y: i32) -> bool { unsafe { let m = |i| GetSystemMetrics(i); let (l, t, w, h) = (m(SM_XVIRTUALSCREEN), m(SM_YVIRTUALSCREEN), m(SM_CXVIRTUALSCREEN), m(SM_CYVIRTUALSCREEN)); let k = |v: i32, from: i32, all: i32| (((v - from) as f64 + 0.5) * 65536.0 / all as f64) as i32; mouse(MOUSEEVENTF_MOVE | MOUSEEVENTF_ABSOLUTE | MOUSEEVENTF_VIRTUALDESK, k(x, l, w), k(y, t, h), 0) } }
fn where_is() -> Value { let mut p = Default::default(); let _ = unsafe { GetCursorPos(&mut p) }; json!([p.x, p.y]) }
fn way(x: i32, y: i32, ms: i32) { let mut p = Default::default(); let _ = unsafe { GetCursorPos(&mut p) }; let n = (ms / 10).max(1); for i in 1..=n { place(p.x + (x - p.x) * i / n, p.y + (y - p.y) * i / n); wait(10); } }
pub fn go(x: i32, y: i32) -> Value { way(x, y, 120); json!({ "ok": true, "mouse": where_is() }) }
pub fn click(x: i32, y: i32, how: &str) -> Value { way(x, y, 120); wait(60); let (d, u) = if how == "right" { (MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP) } else { (MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP) }; for _ in 0..if how == "double" { 2 } else { 1 } { mouse(d, 0, 0, 0); wait(40); mouse(u, 0, 0, 0); wait(60); } json!({ "ok": true, "mouse": where_is() }) }
pub fn drag(x: i32, y: i32, x2: i32, y2: i32, ms: i32) -> Value { way(x, y, 120); wait(80); mouse(MOUSEEVENTF_LEFTDOWN, 0, 0, 0); wait(120); way(x + (x2 - x).signum() * 12, y + (y2 - y).signum() * 12, 60); way(x2, y2, ms); wait(250); mouse(MOUSEEVENTF_LEFTUP, 0, 0, 0); json!({ "ok": true, "mouse": where_is() }) }
pub fn wheel(n: i32) -> Value { json!({ "ok": mouse(MOUSEEVENTF_WHEEL, 0, 0, n * 120) }) }

fn press(k: VIRTUAL_KEY, up: bool) -> bool { let scan = unsafe { MapVirtualKeyW(k.0 as u32, MAPVK_VK_TO_VSC) } as u16; let far = [VK_LEFT, VK_RIGHT, VK_UP, VK_DOWN, VK_HOME, VK_END, VK_DELETE, VK_INSERT, VK_LWIN].contains(&k); send(INPUT { r#type: INPUT_KEYBOARD, Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: k, wScan: scan, dwFlags: KEYBD_EVENT_FLAGS(if up { KEYEVENTF_KEYUP.0 } else { 0 } | if far { KEYEVENTF_EXTENDEDKEY.0 } else { 0 }), time: 0, dwExtraInfo: 0 } } }) }
fn named(k: &str) -> Option<VIRTUAL_KEY> {
    Some(match k.to_lowercase().as_str() { "ctrl" => VK_CONTROL, "shift" => VK_SHIFT, "alt" => VK_MENU, "win" => VK_LWIN, "esc" | "escape" => VK_ESCAPE, "enter" => VK_RETURN, "tab" => VK_TAB, "space" => VK_SPACE, "back" => VK_BACK, "delete" => VK_DELETE, "left" => VK_LEFT, "right" => VK_RIGHT, "up" => VK_UP, "down" => VK_DOWN, "home" => VK_HOME, "end" => VK_END,
        "volup" => VK_VOLUME_UP, "voldown" => VK_VOLUME_DOWN, "mute" => VK_VOLUME_MUTE, x if x.len() == 1 && x.as_bytes()[0].is_ascii_alphanumeric() => VIRTUAL_KEY(x.to_uppercase().as_bytes()[0] as u16), x if x.starts_with('f') => VIRTUAL_KEY(VK_F1.0 + x[1..].parse::<u16>().ok()? - 1), _ => return None })
}
pub fn key(combo: &str) -> Value { let Some(all) = combo.split('+').map(named).collect::<Option<Vec<_>>>() else { return json!({ "ok": false, "why": "no such key" }) }; for k in &all { press(*k, false); wait(20); } wait(40); for k in all.iter().rev() { press(*k, true); wait(15); } json!({ "ok": true }) }
pub fn letters(t: &str) -> Value { for u in t.encode_utf16() { for up in [false, true] { send(INPUT { r#type: INPUT_KEYBOARD, Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: VIRTUAL_KEY(0), wScan: u, dwFlags: KEYBD_EVENT_FLAGS(KEYEVENTF_UNICODE.0 | if up { KEYEVENTF_KEYUP.0 } else { 0 }), time: 0, dwExtraInfo: 0 } } }); } wait(12); } json!({ "ok": true }) }
