//! Linux' own part of other.rs: GTK on X11 (on Wayland through the X11 layer every desktop has, as the version with Electron does it: only there a program may say where its window lies).
use super::quiet;
use crate::host::bad;
use crate::hub;
use crate::wire::{num, yes, Fault};
use gtk::gio::{self, prelude::*};
use gtk::glib::{self, variant::ToVariant};
use gtk::prelude::*;
use serde_json::{json, Value};
use std::process::Command;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use tauri::{AppHandle, Manager, WebviewWindow};

fn gw(w: &WebviewWindow) -> Result<gtk::ApplicationWindow, Fault> { w.gtk_window().map_err(bad) }
const OWN: [&str; 4] = ["PATH", "LD_LIBRARY_PATH", "XDG_DATA_DIRS", "GSETTINGS_SCHEMA_DIR"];
pub fn early() {
    // Said before GTK begins, and before there is a second thread.
    if std::env::var_os("DISPLAY").is_some() && std::env::var_os("GDK_BACKEND").is_none() { std::env::set_var("GDK_BACKEND", "x11"); }
    // An AppImage puts its own folders into the search paths; the programs that SwoopDive opens would look there for their libraries.
    if let Ok(own) = std::env::var("APPDIR") { let inside = format!("{own}/"); for k in OWN { if let Ok(v) = std::env::var(k) { let v: Vec<&str> = v.split(':').filter(|d| !d.is_empty() && *d != own && !d.starts_with(&inside)).collect(); if v.is_empty() { std::env::remove_var(k) } else { std::env::set_var(k, v.join(":")) } } } }
}
/// WebKitGTK does not slow the process of a page that nobody sees, and the clock of the engine is Rust's.
pub fn never_rests(_: &WebviewWindow) {}
/// A floating window is a tool of its app: no entry in the window list, and the desktop does not give it the keyboard because it appears.
pub fn float(w: &WebviewWindow) { if let Ok(g) = gw(w) { g.set_type_hint(gtk::gdk::WindowTypeHint::Toolbar); g.set_focus_on_map(false); g.set_skip_pager_hint(true); } }

/// The microphone is a switch of the web view, and it is off until somebody turns it on. Whether a page may use it is answered in host.rs.
pub fn made(w: &WebviewWindow) { let _ = w.with_webview(|v| { use webkit2gtk::{SettingsExt, WebViewExt}; if let Some(s) = WebViewExt::settings(&v.inner()) { s.set_enable_media_stream(true); s.set_enable_mediasource(true); } }); }
pub fn gone(_: &WebviewWindow) {}
pub fn show(w: &WebviewWindow, front: bool) -> Result<(), Fault> { let g = gw(w)?; if front { g.set_focus_on_map(true); } else { g.set_focus_on_map(false); } w.show().map_err(bad)?; if front { w.set_focus().map_err(bad)?; } Ok(()) }
pub fn hide(w: &WebviewWindow) -> Result<(), Fault> { w.hide().map_err(bad) }
pub fn act(w: &WebviewWindow, what: &str, a: &Value) -> Result<Value, Fault> {
    let g = gw(w)?; let on = yes(a, "on");
    match what {
        "front" => { if let Some(x) = g.window() { x.raise(); } } "blur" => {} "top" => g.set_keep_above(on), "everywhere" => if on { g.stick() } else { g.unstick() }, "opacity" => g.set_opacity(num(a, "n").unwrap_or(1.0).clamp(0.0, 1.0)),
        // GTK gives a window that the user may not resize the size its content asks for, so the size is asked for.
        "bounds" => { if num(a, "width").is_some() || num(a, "height").is_some() { let (w0, h0) = g.size(); let (wide, tall) = (num(a, "width").map_or(w0, |n| n.round() as i32), num(a, "height").map_or(h0, |n| n.round() as i32)); if !g.is_resizable() { g.set_size_request(wide, tall); } g.resize(wide.max(1), tall.max(1)); } if num(a, "x").is_some() || num(a, "y").is_some() { let (x0, y0) = g.position(); g.move_(num(a, "x").map_or(x0, |n| n.round() as i32), num(a, "y").map_or(y0, |n| n.round() as i32)); } }
        "focusable" => g.set_accept_focus(on), "through" => w.set_ignore_cursor_events(on).map_err(bad)?,
        "handle" => { g.realize(); return Ok(json!(g.window().and_then(|x| x.downcast::<gdkx11::X11Window>().ok()).map_or(0, |x| x.xid() as u32))); } _ => return Err(Fault::new("ENOSYS", format!("window.{what}"))),
    } Ok(Value::Null)
}

pub fn open(what: &str) -> Result<(), Fault> { let s = quiet(Command::new("xdg-open").arg(what)).status().map_err(|_| bad("xdg-open is missing (package xdg-utils)"))?; if s.success() { Ok(()) } else { Err(bad("it could not be opened")) } }
pub fn reveal(p: &str) -> Result<(), Fault> {
    let file = gio::File::for_path(p); let uri = file.uri().to_string(); let bus = gio::bus_get_sync(gio::BusType::Session, gio::Cancellable::NONE).ok();
    let shown = bus.is_some_and(|b| b.call_sync(Some("org.freedesktop.FileManager1"), "/org/freedesktop/FileManager1", "org.freedesktop.FileManager1", "ShowItems", Some(&(vec![uri], String::new()).to_variant()), None, gio::DBusCallFlags::NONE, 3000, gio::Cancellable::NONE).is_ok()); if shown { return Ok(()); }
    open(&std::path::Path::new(p).parent().unwrap_or(std::path::Path::new("/")).to_string_lossy())
}

pub fn dark(app: &AppHandle) -> bool { app.webview_windows().values().next().and_then(|w| w.theme().ok()) == Some(tauri::Theme::Dark) }
pub fn calm() -> bool { gtk::Settings::default().is_some_and(|s| !s.is_gtk_enable_animations()) }
pub fn beep() { if let Some(d) = gtk::gdk::Display::default() { d.beep(); } }
/// No desktop keeps a switch for these that an installed program could ask.
pub fn allowed(_: &str) -> &'static str { "granted" }
/// The app writes the file in ~/.config/autostart itself (app/lib/linux.js).
pub fn at_login(_: bool, _: &[&str]) -> Result<bool, Fault> { Ok(false) }
pub fn is_at_login() -> bool { false }

fn board() -> gtk::Clipboard { gtk::Clipboard::get(&gtk::gdk::SELECTION_CLIPBOARD) }
pub fn clip_read() -> Result<String, Fault> { Ok(board().wait_for_text().map(|s| s.to_string()).unwrap_or_default()) }
pub fn clip_write(t: Option<&str>) -> Result<(), Fault> { let b = board(); match t { Some(t) => { b.set_text(t); b.store(); } None => { b.set_text(""); b.clear(); } } Ok(()) }
pub fn clip_files() -> Result<Vec<String>, Fault> { Ok(board().wait_for_uris().iter().filter_map(|u| gio::File::for_uri(u).path()).map(|p| p.to_string_lossy().into_owned()).collect()) }

static LOCKED: AtomicBool = AtomicBool::new(false); static ASKS: AtomicUsize = AtomicUsize::new(0);
/// How long nobody touched anything: GNOME and KDE tell it each in their own way. The one that answers is asked first the next time; where none does, the user counts as being there.
pub fn idle() -> (f64, bool) {
    let locked = LOCKED.load(Ordering::SeqCst); let Ok(bus) = gio::bus_get_sync(gio::BusType::Session, gio::Cancellable::NONE) else { return (0.0, locked) };
    let ways: [&dyn Fn() -> Option<f64>; 2] = [
        &|| bus.call_sync(Some("org.gnome.Mutter.IdleMonitor"), "/org/gnome/Mutter/IdleMonitor/Core", "org.gnome.Mutter.IdleMonitor", "GetIdletime", None, None, gio::DBusCallFlags::NO_AUTO_START, 400, gio::Cancellable::NONE).ok()?.child_value(0).get::<u64>().map(|n| n as f64 / 1000.0),
        &|| bus.call_sync(Some("org.freedesktop.ScreenSaver"), "/org/freedesktop/ScreenSaver", "org.freedesktop.ScreenSaver", "GetSessionIdleTime", None, None, gio::DBusCallFlags::NO_AUTO_START, 400, gio::Cancellable::NONE).ok()?.child_value(0).get::<u32>().map(|n| n as f64 / 1000.0), // milliseconds in KDE, whatever its name says
    ];
    let first = ASKS.load(Ordering::SeqCst); if first >= 2 + 20 { ASKS.store(0, Ordering::SeqCst); } if first >= 2 { ASKS.fetch_add(1, Ordering::SeqCst); return (0.0, locked); } // nobody answered: asked again after a while
    for i in [first, 1 - first] { if let Some(s) = ways[i]() { ASKS.store(i, Ordering::SeqCst); return (s, locked); } } ASKS.store(2, Ordering::SeqCst); (0.0, locked)
}
#[allow(deprecated)] // the newer way ends the subscription when its value is dropped; these last as long as the app
pub fn begin(_: &AppHandle) {
    let power = |e: &str| hub::engine(json!({ "k": "power", "e": e })); let lock = move |on: bool| { if LOCKED.swap(on, Ordering::SeqCst) != on { power(if on { "lock-screen" } else { "unlock-screen" }); } };
    if let Ok(bus) = gio::bus_get_sync(gio::BusType::System, gio::Cancellable::NONE) {
        let id = bus.signal_subscribe(Some("org.freedesktop.login1"), Some("org.freedesktop.login1.Manager"), Some("PrepareForSleep"), None, None, gio::DBusSignalFlags::NONE, move |_, _, _, _, _, v| power(if v.child_value(0).get::<bool>() == Some(true) { "suspend" } else { "resume" })); std::mem::forget(id);
        // of this session only: another user may lock theirs
        let mine = std::env::var("XDG_SESSION_ID").ok().and_then(|id| bus.call_sync(Some("org.freedesktop.login1"), "/org/freedesktop/login1", "org.freedesktop.login1.Manager", "GetSession", Some(&(id,).to_variant()), None, gio::DBusCallFlags::NONE, 1000, gio::Cancellable::NONE).ok()).and_then(|v| v.child_value(0).str().map(String::from));
        if let Some(p) = mine { for (n, on) in [("Lock", true), ("Unlock", false)] { let id = bus.signal_subscribe(Some("org.freedesktop.login1"), Some("org.freedesktop.login1.Session"), Some(n), Some(&p), None, gio::DBusSignalFlags::NONE, move |_, _, _, _, _, _| lock(on)); std::mem::forget(id); } } std::mem::forget(bus);
    }
    if let Ok(bus) = gio::bus_get_sync(gio::BusType::Session, gio::Cancellable::NONE) { for name in ["org.gnome.ScreenSaver", "org.freedesktop.ScreenSaver", "org.cinnamon.ScreenSaver", "org.mate.ScreenSaver", "org.xfce.ScreenSaver"] { let id = bus.signal_subscribe(None, Some(name), Some("ActiveChanged"), None, None, gio::DBusSignalFlags::NONE, move |_, _, _, _, _, v| lock(v.child_value(0).get::<bool>() == Some(true))); std::mem::forget(id); } std::mem::forget(bus); }
    if let Some(s) = gtk::gdk::Screen::default() { let say = |_: &gtk::gdk::Screen| hub::engine(json!({ "k": "screen", "e": ["display-metrics-changed"] })); s.connect_monitors_changed(say); s.connect_size_changed(say); }
}
/// Version of the system, languages.
pub fn about() -> Value {
    let kernel = std::fs::read_to_string("/proc/sys/kernel/osrelease").unwrap_or_default(); let langs: Vec<String> = glib::language_names().iter().filter(|l| !l.contains('.') && !l.contains('@') && l.as_str() != "C" && l.as_str() != "POSIX").map(|l| l.replace('_', "-")).collect();
    let mut v = json!({ "system": kernel.trim(), "languages": if langs.is_empty() { vec!["en-US".to_string()] } else { langs } });
    // On Wayland app/lib/linux.js starts the app once more with this word, so that it goes through the X11 layer. `early` has seen to that already, so the word is there from the start.
    let wayland = std::env::var_os("WAYLAND_DISPLAY").is_some() || std::env::var("XDG_SESSION_TYPE").is_ok_and(|t| t == "wayland"); if wayland && crate::script().is_none() { v["argv"] = json!(std::env::args_os().map(|a| a.to_string_lossy().into_owned()).filter(|a| !a.starts_with("--ozone-platform")).chain(["--ozone-platform=x11".into()]).collect::<Vec<_>>()); } v
}
