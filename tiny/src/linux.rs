//! Linux' own part of other.rs: GTK on X11 (on Wayland through the X11 layer every desktop has, as the version with Electron does it: only there a program may say where its window lies).
use super::quiet;
use crate::host::{bad, on_main};
use crate::hub;
use crate::wire::{num, yes, Fault};
use gtk::gio::{self, prelude::*};
use gtk::glib::{self, variant::ToVariant};
use gtk::prelude::*;
use serde_json::{json, Value};
use std::cell::RefCell;
use std::collections::HashMap;
use std::process::Command;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager, WebviewWindow};

fn gw(w: &WebviewWindow) -> Result<gtk::ApplicationWindow, Fault> { w.gtk_window().map_err(bad) }
const OWN: [&str; 4] = ["PATH", "LD_LIBRARY_PATH", "XDG_DATA_DIRS", "GSETTINGS_SCHEMA_DIR"];
pub fn early() {
    // Said before GTK begins, and before there is a second thread.
    if std::env::var_os("DISPLAY").is_some() && std::env::var_os("GDK_BACKEND").is_none() { std::env::set_var("GDK_BACKEND", "x11"); }
    // Without a graphics card, or with NVIDIA's own driver, WebKit's newer way of handing over a picture is slower or shows nothing at all: measured on a computer without a card with a third of the processor's work for the older one, and half the memory.
    // From 2.53 on the older one draws a page that is partly see-through wrongly (it empties the whole picture and paints only what has changed: on Kali the bar was gone but for its cursor), so there only the card is left out of it.
    // The page is then painted by the processor itself and not by a card that is only made up: seen on Kali, a click was in the picture after 97 ms at most instead of 553, with 571 MB instead of 725.
    if std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none() && !card() {
        if !newer() { std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1"); } else { std::env::set_var("WEBKIT_DMABUF_RENDERER_FORCE_SHM", "1"); if std::env::var_os("WEBKIT_SKIA_ENABLE_CPU_RENDERING").is_none() { std::env::set_var("WEBKIT_SKIA_ENABLE_CPU_RENDERING", "1"); } }
    }
    // An AppImage puts its own folders into the search paths; the programs that SwoopDive opens would look there for their libraries.
    if let Ok(own) = std::env::var("APPDIR") { let inside = format!("{own}/"); for k in OWN { if let Ok(v) = std::env::var(k) { let v: Vec<&str> = v.split(':').filter(|d| !d.is_empty() && *d != own && !d.starts_with(&inside)).collect(); if v.is_empty() { std::env::remove_var(k) } else { std::env::set_var(k, v.join(":")) } } } }
}
/// WebKitGTK 2.53 or later: it draws only what has changed.
fn newer() -> bool { unsafe { webkit2gtk::ffi::webkit_get_minor_version() >= 53 } }
/// Is there a graphics card that Mesa draws with? The nodes of cards that only show a picture (most virtual machines) have no "renderD".
fn card() -> bool { !std::path::Path::new("/proc/driver/nvidia/version").exists() && std::fs::read_dir("/dev/dri").is_ok_and(|d| d.flatten().any(|e| e.file_name().to_string_lossy().starts_with("renderD"))) }
/// WebKitGTK does not slow the process of a page that nobody sees, and the clock of the engine is Rust's.
pub fn never_rests(_: &WebviewWindow) {}
/// What was asked of a window last. GTK asks the window manager, and until that has answered it still tells the old place; the engine reckons with the new one at once, as with Electron.
#[derive(Default, Clone)]
struct Asked { at: Option<(i32, i32)>, size: Option<(i32, i32)>, when: Option<Instant>, floats: bool, keys: bool, turn: u32 }
thread_local! { static ASKED: RefCell<HashMap<String, Asked>> = RefCell::default(); }
fn asked<T>(label: &str, f: impl FnOnce(&mut Asked) -> T) -> T { ASKED.with(|a| f(a.borrow_mut().entry(label.to_string()).or_default())) }
/// A floating window is a tool of its app: no entry in the window list, and the desktop does not give it the keyboard, neither because it appears nor because it is clicked.
pub fn float(w: &WebviewWindow) {
    let Ok(g) = gw(w) else { return }; let label = w.label().to_string(); asked(&label, |a| a.floats = true);
    g.set_type_hint(gtk::gdk::WindowTypeHint::Toolbar); g.set_focus_on_map(false); g.set_skip_pager_hint(true); g.set_accept_focus(false);
    // The window library turns it on again when the window is drawn for the first time, and whoever asks for the keyboard after a click then gets it: so whatever was not asked for is taken back.
    g.connect_accept_focus_notify(move |g| { let want = asked(&label, |a| a.keys); if g.accepts_focus() != want { g.set_accept_focus(want); } });
    // One that nobody may resize has the size its content asks for, and a page asks for none.
    let (wide, tall) = g.default_size(); if wide > 0 && tall > 0 { g.set_size_request(wide, tall); }
}

/// The microphone is a switch of the web view, and it is off until somebody turns it on. Whether a page may use it is answered in host.rs.
pub fn made(w: &WebviewWindow) {
    // Electron puts a new window into the middle of the screen; without a word some desktops lay it into a corner. A place that is asked for goes before this.
    let own = w.clone(); let _ = on_main(move |_| if let Ok(g) = gw(&own) { if !asked(own.label(), |a| a.floats) { g.set_position(gtk::WindowPosition::Center); } });
    let label = w.label().to_string(); let _ = w.with_webview(move |v| { use webkit2gtk::{SettingsExt, WebViewExt}; v.inner().connect_web_process_terminated(move |_, _| hub::engine(json!({ "k": "win", "w": label, "e": "broke" }))); /* the app loads its page again */ if let Some(s) = WebViewExt::settings(&v.inner()) { s.set_enable_media_stream(true); s.set_enable_mediasource(true); without(&s); if crate::traces() { s.set_enable_write_console_messages_to_stdout(true); eprintln!("web view {}.{}, draws {:?}", unsafe { webkit2gtk::ffi::webkit_get_major_version() }, unsafe { webkit2gtk::ffi::webkit_get_minor_version() }, s.hardware_acceleration_policy()); } } });
}
/// Rules of WebKit that do not suit an app which lives in a small bar. A page that nobody sees waits with its microphone until it is seen: the one that hears is the window of the settings, and mostly that is closed.
/// And since 2.54 only what has changed is drawn anew: a window that lets the desktop shine through then lacks everything that has no layer of its own, seen on Kali. Older versions do not have the calls for it, and draw everything.
const WITHOUT: [&[u8]; 4] = [b"GetUserMediaRequiresFocus", b"PropagateDamagingInformation", b"UseDamagingInformationForCompositing", b"UnifyDamagedRegions"];
fn without(s: &webkit2gtk::Settings) {
    if tried("SWOOPDIVE_KEEP") { return; }
    use glib::translate::ToGlibPtr; use std::ffi::{c_char, c_int, c_void, CStr}; type P = *mut c_void; let own: *mut webkit2gtk::ffi::WebKitSettings = s.to_glib_none().0;
    unsafe {
        let call = |n: &CStr| Some(libc::dlsym(libc::RTLD_DEFAULT, n.as_ptr())).filter(|p| !p.is_null());
        let (Some(all), Some(count), Some(get), Some(name), Some(set), Some(done)) = (call(c"webkit_settings_get_all_features"), call(c"webkit_feature_list_get_length"), call(c"webkit_feature_list_get"), call(c"webkit_feature_get_identifier"), call(c"webkit_settings_set_feature_enabled"), call(c"webkit_feature_list_unref")) else { return };
        let all: extern "C" fn() -> P = std::mem::transmute(all); let count: extern "C" fn(P) -> usize = std::mem::transmute(count); let get: extern "C" fn(P, usize) -> P = std::mem::transmute(get); let name: extern "C" fn(P) -> *const c_char = std::mem::transmute(name); let set: extern "C" fn(P, P, c_int) = std::mem::transmute(set); let done: extern "C" fn(P) = std::mem::transmute(done);
        let list = all(); if list.is_null() { return; } for i in 0..count(list) { let f = get(list, i); let n = name(f); if !n.is_null() && WITHOUT.contains(&CStr::from_ptr(n).to_bytes()) { set(own.cast(), f, 0); if crate::traces() { eprintln!("web view without {}", CStr::from_ptr(n).to_string_lossy()); } } } done(list);
    }
}
/// A switch for the tests, in a build for them only.
fn tried(name: &str) -> bool { cfg!(feature = "trial") && std::env::var_os(name).is_some() }
/// The page is painted once more when its window has come to rest: WebKit makes no further picture until the last one was painted.
fn settle(w: &WebviewWindow) {
    if !tried("SWOOPDIVE_KICK") { return; } let me = asked(w.label(), |a| { a.turn += 1; a.turn }); let own = w.clone();
    glib::timeout_add_local_once(Duration::from_millis(60), move || if asked(own.label(), |a| a.turn) == me { let _ = own.with_webview(|v| v.inner().queue_draw()); });
}
pub fn gone(w: &WebviewWindow) { ASKED.with(|a| a.borrow_mut().remove(w.label())); }
/// Done here and not by the window library: that one shows a window later, and until then it takes no wish for the keyboard.
/// GTK forgets where a window lay when it is hidden, and the desktop would choose a new place for it, mostly a corner or the middle: so it is told again.
pub fn show(w: &WebviewWindow, front: bool) -> Result<(), Fault> { let g = gw(w)?; if !g.is_mapped() { if let Some((x, y)) = asked(w.label(), |a| a.at) { g.move_(x, y); } } g.set_focus_on_map(front); g.show_all(); if front { focus(w)?; } Ok(()) }
/// With the time of the X server: a window that asks for the keyboard without one is only announced on many desktops ("SwoopDive is ready").
pub fn focus(w: &WebviewWindow) -> Result<(), Fault> { let g = gw(w)?; g.realize(); if asked(w.label(), |a| a.floats) && !g.is_active() { let was = front(); BEFORE.with(|b| *b.borrow_mut() = was); } g.present_with_time(time(&g)); Ok(()) }
fn time(g: &gtk::ApplicationWindow) -> u32 { g.window().and_then(|x| x.downcast::<gdkx11::X11Window>().ok()).map_or(0, |x| unsafe { use glib::translate::ToGlibPtr; gdkx11::ffi::gdk_x11_get_server_time(x.to_glib_none().0) }) }
thread_local! { /** The window that had the keyboard before a floating one took it. */ static BEFORE: RefCell<Option<gtk::gdk::Window>> = const { RefCell::new(None) }; }
/// The window in front, of whatever program.
fn front() -> Option<gtk::gdk::Window> { let s = gtk::gdk::Screen::default()?; unsafe { use glib::translate::{from_glib_full, ToGlibPtr}; from_glib_full(gtk::gdk::ffi::gdk_screen_get_active_window(s.to_glib_none().0)) } }
/// A floating window that is not written in any more gives the keyboard back to the program that had it. The desktop does so only for a window that goes away, and the bar stays, as a small button.
fn give_back(w: &WebviewWindow, g: &gtk::ApplicationWindow) { if asked(w.label(), |a| a.floats) && g.is_active() { if let Some(x) = BEFORE.with(|b| b.borrow_mut().take()).filter(|x| !x.is_destroyed()) { x.focus(time(g)); } } }
pub fn hide(w: &WebviewWindow) -> Result<(), Fault> { let g = gw(w)?; give_back(w, &g); if g.is_mapped() { let lies = state(w)?; asked(w.label(), |a| a.at = Some((lies["x"].as_i64().unwrap_or(0) as i32, lies["y"].as_i64().unwrap_or(0) as i32))); } g.hide(); Ok(()) }
/// Place and size as the engine has them: what was asked for just now, or else what the window has. A window that is not shown yet has no place of its own.
pub fn state(w: &WebviewWindow) -> Result<Value, Fault> {
    let g = gw(w)?; let a = asked(w.label(), |a| a.clone()); let fresh = a.when.is_some_and(|t| t.elapsed() < Duration::from_millis(500)) || !g.is_mapped(); let (at, size) = (if fresh { a.at } else { None }.unwrap_or_else(|| g.position()), if fresh { a.size } else { None }.unwrap_or_else(|| g.size()));
    let iconic = g.window().is_some_and(|x| x.state().contains(gtk::gdk::WindowState::ICONIFIED)); Ok(json!({ "x": at.0, "y": at.1, "width": size.0, "height": size.1, "visible": g.is_visible(), "minimized": iconic, "focused": g.is_active() }))
}
/// The page as it is drawn, for the tests: red, green, blue and see-through.
pub fn picture(w: &WebviewWindow) -> Result<(u32, u32, Vec<u8>), Fault> {
    let (say, hear) = std::sync::mpsc::channel(); w.with_webview(move |v| { use webkit2gtk::{SnapshotOptions, SnapshotRegion, WebViewExt}; v.inner().snapshot(SnapshotRegion::Visible, SnapshotOptions::TRANSPARENT_BACKGROUND, gio::Cancellable::NONE, move |r| { let _ = say.send(r.map_err(|e| e.to_string()).and_then(|s| pixels(&s))); }); }).map_err(bad)?;
    hear.recv_timeout(Duration::from_secs(10)).map_err(|_| bad("the page gave no picture"))?.map_err(bad)
}
fn pixels(s: &gtk::cairo::Surface) -> Result<(u32, u32, Vec<u8>), String> {
    use gtk::cairo::{Context, Format, ImageSurface}; let from = ImageSurface::try_from(s.clone()).map_err(|_| "no picture in memory".to_string())?; let (w, h) = (from.width(), from.height()); let mut to = ImageSurface::create(Format::ARgb32, w, h).map_err(|e| e.to_string())?; { let c = Context::new(&to).map_err(|e| e.to_string())?; c.set_source_surface(&from, 0.0, 0.0).map_err(|e| e.to_string())?; c.paint().map_err(|e| e.to_string())?; }
    let row = to.stride() as usize; let d = to.data().map_err(|e| e.to_string())?; let mut out = Vec::with_capacity((w * h * 4) as usize); for y in 0..h as usize { for p in d[y * row..y * row + w as usize * 4].chunks_exact(4) { let v = u32::from_ne_bytes([p[0], p[1], p[2], p[3]]); let a = v >> 24; let c = |n: u32| if a == 0 { 0 } else { (((v >> n) & 255) * 255 / a).min(255) as u8 }; out.extend([c(16), c(8), c(0), a as u8]); } } Ok((w as u32, h as u32, out))
}
pub fn act(w: &WebviewWindow, what: &str, a: &Value) -> Result<Value, Fault> {
    let g = gw(w)?; let on = yes(a, "on");
    match what {
        "front" => { if let Some(x) = g.window() { x.raise(); } } "blur" => {} "top" => g.set_keep_above(on), "everywhere" => if on { g.stick() } else { g.unstick() }, "opacity" => g.set_opacity(num(a, "n").unwrap_or(1.0).clamp(0.0, 1.0)),
        // GTK gives a window that the user may not resize the size its content asks for, so the size is asked for.
        "bounds" => {
            let now = state(w)?; let old = |k: &str| now[k].as_f64().unwrap_or(0.0); let get = |k: &str| num(a, k).unwrap_or_else(|| old(k)).round() as i32; let moves = num(a, "x").is_some() || num(a, "y").is_some(); let sizes = num(a, "width").is_some() || num(a, "height").is_some(); let floats = asked(w.label(), |x| { if moves { x.at = Some((get("x"), get("y"))); } if sizes { x.size = Some((get("width").max(1), get("height").max(1))); } x.when = Some(Instant::now()); x.floats });
            if sizes { let (wide, tall) = (get("width").max(1), get("height").max(1)); if floats || !g.is_resizable() { g.set_size_request(wide, tall); } g.resize(wide, tall); } if moves { g.move_(get("x"), get("y")); } settle(w);
        }
        "focusable" => { asked(w.label(), |x| x.keys = on); g.set_accept_focus(on); }
        // One point in the corner is left to it, since a window without any is one that takes everything on some X servers.
        "through" => { if on { give_back(w, &g); } g.realize(); if let Some(x) = g.window() { if on { x.input_shape_combine_region(&gtk::cairo::Region::create_rectangle(&gtk::cairo::RectangleInt::new(0, 0, 1, 1)), 0, 0); } else { g.input_shape_combine_region(None); } } }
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
/// A folder of the user's by the names of the desktop (user-dirs.dirs). Many have no such file, on a small desktop or a server; then it is the usual one in the home folder, as in Chromium.
fn folder(d: glib::UserDirectory, usual: &str) -> String { glib::user_special_dir(d).unwrap_or_else(|| glib::home_dir().join(usual)).to_string_lossy().into_owned() }
/// Version of the system, languages, folders.
pub fn about() -> Value {
    let kernel = std::fs::read_to_string("/proc/sys/kernel/osrelease").unwrap_or_default(); let langs: Vec<String> = glib::language_names().iter().filter(|l| !l.contains('.') && !l.contains('@') && l.as_str() != "C" && l.as_str() != "POSIX").map(|l| l.replace('_', "-")).collect();
    let mut v = json!({ "appData": glib::user_config_dir(), "documents": folder(glib::UserDirectory::Documents, "Documents"), "downloads": folder(glib::UserDirectory::Downloads, "Downloads"), "desktop": folder(glib::UserDirectory::Desktop, "Desktop"), "system": kernel.trim(), "languages": if langs.is_empty() { vec!["en-US".to_string()] } else { langs } });
    // On Wayland app/lib/linux.js starts the app once more with this word, so that it goes through the X11 layer. `early` has seen to that already, so the word is there from the start.
    let wayland = std::env::var_os("WAYLAND_DISPLAY").is_some() || std::env::var("XDG_SESSION_TYPE").is_ok_and(|t| t == "wayland"); if wayland && crate::script().is_none() { v["argv"] = json!(std::env::args_os().map(|a| a.to_string_lossy().into_owned()).filter(|a| !a.starts_with("--ozone-platform")).chain(["--ozone-platform=x11".into()]).collect::<Vec<_>>()); } v
}
/// As in 0.12.4: Electron has no pictures of files on Linux either.
pub fn thumb(_: &str, _: f64) -> crate::wire::Answer { Err(super::not_yet("image.thumb")) }
