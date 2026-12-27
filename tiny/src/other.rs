//! Windows and Linux: what is the same on both, through Tauri. What each does in its own way is in windows.rs and linux.rs.
//! Written against the systems' own descriptions and compiled for them; what was tried is in docs/PARITY.md, and what is not there says "not yet".
use crate::host::{app, bad};
use crate::wire::{num, text, yes, Answer, Fault};
use crate::screens::{self, Screen};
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

/// All screens, in the order of the system. Linux counts in points of its own; Windows only in pixels, so there the places in points are worked out (screens.rs).
fn monitors() -> Vec<(tauri::Monitor, Screen)> { let m = app().available_monitors().unwrap_or_default(); let l: Vec<_> = m.iter().map(|m| (m.position().x as f64, m.position().y as f64, m.size().width as f64, m.size().height as f64, m.scale_factor())).collect(); let at = if cfg!(windows) { screens::lay(&l) } else { screens::plain(&l) }; m.into_iter().zip(at).collect() }
/// The screen of a place in points, or in pixels; the nearest one, when the place is beside all of them.
pub fn screen_at(x: f64, y: f64) -> Option<Screen> { screens::of_point(&monitors().into_iter().map(|m| m.1).collect::<Vec<_>>(), x, y) }
pub fn screen_of_pixel(x: f64, y: f64) -> Option<Screen> { screens::of_pixel(&monitors().into_iter().map(|m| m.1).collect::<Vec<_>>(), x, y) }
pub fn displays() -> Value {
    let first = app().primary_monitor().ok().flatten().map(|m| *m.position()); Value::Array(monitors().iter().enumerate().map(|(i, (m, s))| { let wa = m.work_area(); let (x, y) = s.points(wa.position.x as f64, wa.position.y as f64); let (x, y) = (x.round(), y.round());
        json!({ "id": i + 1, "label": m.name(), "primary": Some(*m.position()) == first, "scaleFactor": s.k, "internal": built_in(s.px, s.py), "bounds": { "x": s.px, "y": s.py, "width": s.wide, "height": s.tall }, "workArea": { "x": x, "y": y, "width": (wa.size.width as f64 / s.k).round().min(s.px + s.wide - x), "height": (wa.size.height as f64 / s.k).round().min(s.py + s.tall - y) }, "size": { "width": s.wide, "height": s.tall } }) }).collect())
}

pub fn act(w: &WebviewWindow, what: &str, a: &Value) -> Result<Value, Fault> {
    let shown = !crate::unseen(); // in a run that is not to be seen nothing comes to the screen
    match what {
        "show" | "showInactive" | "focus" | "front" if !shown => {} "corner" => crate::hub::emit(w.label(), &json!({ "$corner": a }), &[]),
        "show" => { os::show(w, true)?; } "showInactive" => { os::show(w, false)?; } "hide" => { os::hide(w)?; } "focus" => { os::focus(w)?; } _ => return os::act(w, what, a),
    } Ok(Value::Null)
}
/// Only the tests ask for a picture of a window.
#[cfg(windows)] pub fn picture(_: &WebviewWindow) -> Answer { Err(not_yet("a picture of a window")) }
#[cfg(not(windows))] pub fn picture(w: &WebviewWindow) -> Answer { let (wide, tall, px) = os::picture(w)?; Ok((json!({ "width": wide, "height": tall }), px)) }
/// Where it lies, how large it is, and how it stands. On the thread of the windows.
pub fn state(w: &WebviewWindow) -> Result<Value, Fault> { os::state(w) }
#[cfg(windows)] pub use os::Pointer;
#[cfg(windows)] pub fn scaled(w: &WebviewWindow) { os::scaled(w); }
pub fn mouse() -> Answer { let p = app().cursor_position().map_err(bad)?; let (x, y) = screen_of_pixel(p.x, p.y).map(|s| s.points(p.x, p.y)).unwrap_or((p.x, p.y)); ok(json!({ "x": x, "y": y })) }
/// Where the system has no picture of a file, the page shows the sign of its kind (app/lib/peek.js).
pub fn image(op: &str, a: &Value, _body: &[u8]) -> Answer { if op == "thumb" { os::thumb(text(a, "p"), num(a, "width").unwrap_or(512.0).max(num(a, "height").unwrap_or(0.0))) } else { Err(not_yet(&format!("image.{op}"))) } }
pub fn open(what: &str) -> Answer { os::open(what)?; ok(json!(true)) }
/// The words in one part of the screen. Only Windows has a reader of its own for it; on the Mac the helper reads, on Linux nobody does yet.
#[cfg(windows)] pub fn words(x: i32, y: i32, w: i32, h: i32) -> Answer { ok(os::words(x, y, w, h)?) }
#[cfg(not(windows))] pub fn words(_: i32, _: i32, _: i32, _: i32) -> Answer { Err(not_yet("screen.words")) }
/// Into the bin, from which it can be put back: never away for good.
pub fn trash(p: &str) -> Answer { os::trash(p)?; ok(json!(true)) }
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
        "screen.toDip" | "screen.toPixel" => { let (x, y) = (num(a, "x").unwrap_or(0.0), num(a, "y").unwrap_or(0.0)); let (x, y) = if op == "screen.toDip" { screen_of_pixel(x, y).map(|s| s.whole(x, y)) } else { screen_at(x, y).map(|s| s.pixels(x, y)) }.unwrap_or((x, y)); ok(json!({ "x": x.round(), "y": y.round() })) }
        _ => Err(Fault::new("ENOSYS", op)),
    }
}
pub fn about() -> Value { os::about() }
fn quiet(c: &mut Command) -> &mut Command { c.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()) }
