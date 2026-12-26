//! Windows and Linux: what is the same on both, through Tauri. What each does in its own way is in windows.rs and linux.rs.
//! Written against the systems' own descriptions and compiled for them; what was tried is in docs/PARITY.md, and what is not there says "not yet".
use crate::host::{app, bad};
use crate::wire::{num, text, yes, Answer, Fault};
use serde_json::{json, Value};
use std::process::{Command, Stdio};
use tauri::{AppHandle, Manager, WebviewWindow};

#[cfg(windows)] #[path = "windows.rs"] mod os;
#[cfg(not(windows))] #[path = "linux.rs"] mod os;

fn ok(v: Value) -> Answer { Ok((v, vec![])) }
fn not_yet(what: &str) -> Fault { Fault::new("ENOSYS", format!("{what}: not yet in the version without Electron on this system")) }
/// Before anything of Tauri.
pub fn early() { os::early() }
pub fn begin(app: &AppHandle) { os::begin(app) }
pub fn never_rests(w: &WebviewWindow) { os::never_rests(w) }
pub fn float(w: &WebviewWindow) { os::float(w) }
/// Windows tells its web view itself that see-through is not wanted; Linux has no such setting that all desktops know.
pub fn solid() -> bool { false }
pub fn built_in(_: f64, _: f64) -> bool { false }
/// A window goes: what was noted about it by its number goes with it.
pub fn gone(w: &WebviewWindow) { os::gone(w) }
/// The buttons at the upper right corner are drawn by the page (js/page.js): the window has no frame, and Electron's strip with the system's buttons is Electron's own.
pub fn made(w: &WebviewWindow, a: &Value) { os::made(w); if a["titleBarOverlay"].is_object() { crate::hub::emit(w.label(), &json!({ "$corner": a["titleBarOverlay"] }), &[]); } }

/// Where a screen lies in points, as `host::displays` tells it, and how many pixels a point has there: (x, y, width, height, pixels). `x`, `y` in points.
pub fn scale_at(x: f64, y: f64) -> f64 {
    let all: Vec<_> = app().available_monitors().unwrap_or_default().iter().map(|m| { let k = m.scale_factor(); (m.position().x as f64 / k, m.position().y as f64 / k, m.size().width as f64 / k, m.size().height as f64 / k, k) }).collect(); nearest(&all, x, y)
}
/// The same for a place in pixels.
pub fn scale_of_pixel(x: f64, y: f64) -> f64 { let all: Vec<_> = app().available_monitors().unwrap_or_default().iter().map(|m| (m.position().x as f64, m.position().y as f64, m.size().width as f64, m.size().height as f64, m.scale_factor())).collect(); nearest(&all, x, y) }
fn nearest(all: &[(f64, f64, f64, f64, f64)], x: f64, y: f64) -> f64 { let far = |s: &(f64, f64, f64, f64, f64)| { let dx = (s.0 - x).max(x - (s.0 + s.2 - 1.0)).max(0.0); let dy = (s.1 - y).max(y - (s.1 + s.3 - 1.0)).max(0.0); dx * dx + dy * dy }; all.iter().min_by(|a, b| far(a).total_cmp(&far(b))).map(|s| s.4).unwrap_or(1.0) }

pub fn act(w: &WebviewWindow, what: &str, a: &Value) -> Result<Value, Fault> {
    let shown = !crate::unseen(); // in a run that is not to be seen nothing comes to the screen
    match what {
        "show" | "showInactive" | "focus" | "front" if !shown => {} "corner" => crate::hub::emit(w.label(), &json!({ "$corner": a }), &[]),
        "show" => { os::show(w, true)?; } "showInactive" => { os::show(w, false)?; } "hide" => { os::hide(w)?; } "focus" => { #[cfg(windows)] w.set_focus().map_err(bad)?; #[cfg(not(windows))] os::focus(w)?; } _ => return os::act(w, what, a),
    } Ok(Value::Null)
}
/// Only the tests ask for a picture of a window.
#[cfg(windows)] pub fn picture(_: &WebviewWindow) -> Answer { Err(not_yet("a picture of a window")) }
#[cfg(not(windows))] pub fn picture(w: &WebviewWindow) -> Answer { let (wide, tall, px) = os::picture(w)?; Ok((json!({ "width": wide, "height": tall }), px)) }
/// Where it lies, how large it is, and how it stands. On the thread of the windows.
#[cfg(not(windows))] pub fn state(w: &WebviewWindow) -> Result<Value, Fault> { os::state(w) }
pub fn mouse() -> Answer { let p = app().cursor_position().map_err(bad)?; let k = scale_of_pixel(p.x, p.y); ok(json!({ "x": p.x / k, "y": p.y / k })) }
/// The page shows the sign of the file's kind instead (app/lib/peek.js).
pub fn image(op: &str, _a: &Value, _body: &[u8]) -> Answer { Err(not_yet(&format!("image.{op}"))) }
pub fn open(what: &str) -> Answer { os::open(what)?; ok(json!(true)) }
pub fn reveal(p: &str) -> Answer { os::reveal(p)?; ok(Value::Null) }
/// Neither system asks: what is allowed there is a switch in its settings.
pub fn ask(k: &str) -> Answer { ok(json!(os::allowed(k) == "granted")) }
fn active(app: &AppHandle) -> bool { app.webview_windows().values().any(|w| w.is_focused().unwrap_or(false)) }
pub fn call(app: &AppHandle, op: &str, a: &Value, _body: &[u8]) -> Answer {
    match op {
        "app.state" => ok(json!({ "hidden": false, "active": active(app), "calm": os::calm(), "dark": os::dark(app) })), "app.hide" | "app.show" | "app.focus" | "app.dock" => ok(Value::Null), // a Dock, and an app that is hidden as a whole, has only the Mac
        "app.beep" => { os::beep(); ok(Value::Null) } "app.login" => ok(json!(os::at_login(yes(a, "on"), &a["args"].as_array().into_iter().flatten().filter_map(Value::as_str).collect::<Vec<_>>())?)), "app.loginIs" => ok(json!(os::is_at_login())),
        "allow.is" => ok(json!(os::allowed(text(a, "k")))), "allow.control" => ok(json!(true)), "power.idle" => { let (seconds, locked) = os::idle(); ok(json!({ "seconds": seconds, "locked": locked })) }
        "clip.read" => ok(json!(os::clip_read()?)), "clip.write" => { os::clip_write(Some(text(a, "t")))?; ok(Value::Null) } "clip.clear" => { os::clip_write(None)?; ok(Value::Null) } "clip.files" => ok(json!(os::clip_files()?)),
        "screen.toDip" | "screen.toPixel" => { let (x, y) = (num(a, "x").unwrap_or(0.0), num(a, "y").unwrap_or(0.0)); ok(if op == "screen.toDip" { let k = scale_of_pixel(x, y); json!({ "x": (x / k).round(), "y": (y / k).round() }) } else { let k = scale_at(x, y); json!({ "x": (x * k).round(), "y": (y * k).round() }) }) }
        _ => Err(Fault::new("ENOSYS", op)),
    }
}
pub fn about() -> Value { os::about() }
fn quiet(c: &mut Command) -> &mut Command { c.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()) }

#[cfg(test)]
mod tests {
    use super::nearest;
    #[test] fn a_place_beside_every_screen_belongs_to_the_nearest() { let two = [(0.0, 0.0, 1920.0, 1080.0, 1.0), (1920.0, 0.0, 1280.0, 720.0, 2.0)]; assert_eq!(nearest(&two, 10.0, 10.0), 1.0); assert_eq!(nearest(&two, 1920.0, 5.0), 2.0); assert_eq!(nearest(&two, 1919.0, 5.0), 1.0); assert_eq!(nearest(&two, 9000.0, 9000.0), 2.0); assert_eq!(nearest(&[], 1.0, 1.0), 1.0); }
}
