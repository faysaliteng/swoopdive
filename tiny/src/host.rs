//! Everything the engine wants of the desktop: its windows, the tray, menus, shortcuts, dialogs, screens, permissions.
use crate::hub;
use crate::sys;
use crate::wire::{int, num, text, yes, Answer, Fault};
use serde_json::{json, Value};
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use tauri::{AppHandle, LogicalSize, Manager, Theme, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

static APP: OnceLock<AppHandle> = OnceLock::new();
/// Screens and a mouse that a test makes up: `{ all, mouse }`.
#[cfg(feature = "trial")] pub static MADE_UP: std::sync::Mutex<Value> = std::sync::Mutex::new(Value::Null);
pub fn set(app: &AppHandle) { let _ = APP.set(app.clone()); }
pub fn app() -> &'static AppHandle { APP.get().expect("the app runs") }
fn ok(v: Value) -> Answer { Ok((v, vec![])) }
fn none() -> Answer { ok(Value::Null) }
pub fn bad(e: impl std::fmt::Display) -> Fault { Fault::new("EIO", e.to_string()) }
/// The system wants its windows touched from the main thread only.
pub fn on_main<T: Send + 'static>(f: impl FnOnce(&AppHandle) -> T + Send + 'static) -> Result<T, Fault> {
    let (tx, rx) = std::sync::mpsc::channel(); let a = app().clone(); app().run_on_main_thread(move || { let _ = tx.send(f(&a)); }).map_err(bad)?; rx.recv_timeout(std::time::Duration::from_secs(20)).map_err(|_| Fault::new("ETIMEDOUT", "the window system did not answer"))
}
pub fn window(a: &Value) -> Result<WebviewWindow, Fault> { app().get_webview_window(text(a, "w")).ok_or_else(|| Fault::new("ENOENT", "Object has been destroyed")) }
fn colour(c: &str) -> Option<tauri::window::Color> { let h = c.trim_start_matches('#'); let v = |i: usize| u8::from_str_radix(h.get(i..i + 2)?, 16).ok(); match h.len() { 6 => Some(tauri::window::Color(v(0)?, v(2)?, v(4)?, 255)), 8 => Some(tauri::window::Color(v(2)?, v(4)?, v(6)?, v(0)?)), _ => None } }

/// How WebView2 is started, the same for every window: wry's own switches, sound without a click before it, and pages that nobody sees go on as fast as the others (the engine is one).
#[cfg(windows)] const BROWSER: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --autoplay-policy=no-user-gesture-required --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows";
/// Trial builds also take switches from outside: the tests open the door for the tools of Chromium with it, to hear what the pages complain about.
#[cfg(windows)] pub fn browser() -> String { let more = if cfg!(feature = "trial") { std::env::var("SWOOPDIVE_BROWSER").unwrap_or_default() } else { String::new() }; format!("{BROWSER} {more}").trim().into() }
/// Only our own pages are shown, and all they need is the microphone and, for a picture that the user asks for, the camera. Whether the user lets this app have them is asked elsewhere.
fn allows(k: tauri::webview::PermissionKind) -> tauri::webview::PermissionResponse { use tauri::webview::{PermissionKind::{Camera, Microphone}, PermissionResponse::{Allow, Deny}}; #[cfg(all(feature = "trial", target_os = "macos"))] if crate::unseen() && std::env::var_os("SWOOPDIVE_MOCK_MIC").is_none() { return Deny; } /* a run that nobody sees does not listen to the room */ if matches!(k, Microphone | Camera) { Allow } else { Deny } }
const PAGE: &str = include_str!("../js/page.js");
#[cfg(target_os = "macos")] const MIC: &str = include_str!("../js/mic.js"); #[cfg(target_os = "linux")] const MIC: &str = include_str!("../js/mic-linux.js");
#[cfg(target_os = "macos")] pub fn asks_mic(label: &str, on: bool) { use tauri::Manager; if let Some(w) = app().get_webview_window(label) { let _ = on_main(move |_| sys::asks(&w, on)); } }
/// How the windows are addressed: each system's web view has its own way to write an address of ours.
pub fn address(rest: &str) -> String { if cfg!(windows) { format!("http://ui.localhost/{rest}") } else { format!("ui://localhost/{rest}") } }

fn make(a: Value) -> Answer {
    let label = text(&a, "w").to_string(); let url = address("blank").parse().map_err(bad)?; let app = app(); let clear = yes(&a, "transparent") || !text(&a, "vibrancy").is_empty() || text(&a, "backgroundColor") == "#00000000"; let float = yes(&a, "transparent") || text(&a, "type") == "panel" || text(&a, "type") == "toolbar";
    let mut b = WebviewWindowBuilder::new(app, &label, WebviewUrl::CustomProtocol(url)).title(text(&a, "title")).inner_size(num(&a, "width").unwrap_or(800.0), num(&a, "height").unwrap_or(600.0)).visible(false).focused(false).decorations(a["frame"] != json!(false)).transparent(clear).resizable(a["resizable"] != json!(false)).minimizable(a["minimizable"] != json!(false)).maximizable(a["maximizable"] != json!(false)).skip_taskbar(yes(&a, "skipTaskbar")).always_on_top(yes(&a, "alwaysOnTop")).shadow(a["hasShadow"] != json!(false)).accept_first_mouse(yes(&a, "acceptFirstMouse")).zoom_hotkeys_enabled(false).devtools(cfg!(debug_assertions)).on_permission_request(|_, k| allows(k)); #[cfg(windows)] { b = b.additional_browser_args(&browser()); }
    if !yes(&a, "throttled") || float { b = b.background_throttling(tauri::utils::config::BackgroundThrottlingPolicy::Disabled); }
    if a["focusable"] == json!(false) && !cfg!(target_os = "macos") { b = b.focusable(false); }
    if let (Some(w), Some(h)) = (num(&a, "minWidth"), num(&a, "minHeight")) { b = b.min_inner_size(w, h); }
    if !clear { if let Some(c) = colour(text(&a, "backgroundColor")) { b = b.background_color(c); } }
    b = if text(&a, "preload").ends_with("app/preload.js") { b.initialization_script(PAGE) } else { b.initialization_script(format!("window.__alone = true;{PAGE}")) };
    #[cfg(target_os = "linux")] { b = b.initialization_script(MIC); }
    #[cfg(target_os = "macos")] { b = b.initialization_script(MIC); if text(&a, "titleBarStyle").starts_with("hidden") { b = b.title_bar_style(tauri::TitleBarStyle::Overlay).hidden_title(true); } if text(&a, "vibrancy") == "under-window" { use tauri::window::{Effect, EffectState, EffectsBuilder}; b = b.effects(EffectsBuilder::new().effect(Effect::UnderWindowBackground).state(EffectState::Active).build()); } }
    #[cfg(not(target_os = "macos"))] if text(&a, "titleBarStyle") == "hidden" { b = b.decorations(false); }
    #[cfg(windows)] if !float { b = b.center().prevent_overflow(); } // the app's window: in the middle and never larger than the room above the taskbar. Windows itself puts each new window a little lower, until its buttons lie under the taskbar. What floats says its place itself
    #[cfg(windows)] { if text(&a, "backgroundMaterial") == "acrylic" { use tauri::window::{Effect, EffectsBuilder}; b = b.effects(EffectsBuilder::new().effect(Effect::Acrylic).build()); } }
    let (l1, l2) = (label.clone(), label.clone()); b = b.on_navigation(|u| u.scheme() == "ui" || u.scheme() == "about" || u.host_str() == Some("ui.localhost")).on_new_window(move |u, _| { hub::engine(json!({ "k": "win", "w": l1, "e": "opens", "url": u.as_str() })); tauri::webview::NewWindowResponse::Deny }).on_page_load(move |_, p| { if p.event() == tauri::webview::PageLoadEvent::Finished && p.url().path() != "/blank" { hub::engine(json!({ "k": "win", "w": l2, "e": "loaded" })); } });
    let w = b.build().map_err(bad)?; if float { let w2 = w.clone(); on_main(move |_| sys::float(&w2))?; } sys::made(&w, &a); none()
}
fn state(w: &WebviewWindow) -> Answer {
    #[cfg(target_os = "macos")] { let w = w.clone(); let v = on_main(move |_| sys::state(&w))?; return ok(v); }
    #[cfg(target_os = "linux")] { let w = w.clone(); let v = on_main(move |_| sys::state(&w))??; return ok(v); }
    #[cfg(windows)] { ok(sys::state(w)?) }
}
fn act(a: &Value) -> Answer {
    let w = window(a)?; let on = yes(a, "on"); let what = text(a, "do");
    match what {
        "state" => return state(&w),
        "minimize" | "maximize" | "restore" | "zoom" if cfg!(windows) => { let (w, a, what) = (w.clone(), a.clone(), what.to_string()); return on_main(move |_| sys::act(&w, &what, &a))?.map(|v| (v, vec![])); } // windows.rs tells why
        "load" => { let u = text(a, "url"); let u = if u.contains("://") { u.to_string() } else { address(u) }; w.navigate(u.parse().map_err(bad)?).map_err(bad)? }
        "reload" => w.reload().map_err(bad)?, "minimize" => w.minimize().map_err(bad)?, "maximize" => w.maximize().map_err(bad)?, "restore" => { w.unminimize().map_err(bad)?; w.show().map_err(bad)? } "title" => w.set_title(text(a, "t")).map_err(bad)?,
        "destroy" => { let w2 = w.clone(); on_main(move |_| sys::gone(&w2))?; w.destroy().map_err(bad)?; hub::forget(text(a, "w")); } "protect" => w.set_content_protected(on).map_err(bad)?, "taskbar" => w.set_skip_taskbar(!on).map_err(bad)?, "ground" => w.set_background_color(colour(text(a, "c"))).map_err(bad)?, "blur" | "corner" if cfg!(target_os = "macos") => {}
        "least" => w.set_min_size(Some(LogicalSize::new(num(a, "width").unwrap_or(1.0), num(a, "height").unwrap_or(1.0)))).map_err(bad)?, "content" => w.set_size(LogicalSize::new(num(a, "width").unwrap_or(800.0), num(a, "height").unwrap_or(600.0))).map_err(bad)?, "zoom-to" => w.set_zoom(num(a, "n").unwrap_or(1.0)).map_err(bad)?, "devtools" => { #[cfg(debug_assertions)] w.open_devtools(); } "drag" => w.start_dragging().map_err(bad)?, "zoom" => { if w.is_maximized().unwrap_or(false) { w.unmaximize().map_err(bad)? } else { w.maximize().map_err(bad)? } }
        _ => { let (w, a, what) = (w.clone(), a.clone(), what.to_string()); return on_main(move |_| sys::act(&w, &what, &a))?.map(|v| (v, vec![])); }
    }
    none()
}
/// A script for a page of ours; what comes of it is sent back through the page's own line.
fn run(a: &Value) -> Answer { window(a)?.eval(format!("(async()=>{{let v=null,e=null;try{{v=await ({}\n)}}catch(x){{e=String(x&&x.message||x)}}window.__swoop.ran({},v,e)}})()", text(a, "code"), int(a, "id"))).map_err(bad)?; none() }

#[cfg(not(target_os = "macos"))] pub fn displays() -> Value { sys::displays() }
#[cfg(target_os = "macos")] pub fn displays() -> Value {
    use tauri::LogicalPosition; let app = app(); let first = app.primary_monitor().ok().flatten().map(|m| *m.position()); Value::Array(app.available_monitors().unwrap_or_default().iter().enumerate().map(|(i, m)| { let k = m.scale_factor(); let r = |p: LogicalPosition<f64>, s: LogicalSize<f64>| json!({ "x": p.x.round(), "y": p.y.round(), "width": s.width.round(), "height": s.height.round() }); let (p, s) = (m.position().to_logical(k), m.size().to_logical::<f64>(k)); let wa = m.work_area(); json!({ "id": i + 1, "label": m.name(), "primary": Some(*m.position()) == first, "scaleFactor": k, "internal": sys::built_in(p.x, p.y), "bounds": r(p, s), "workArea": r(wa.position.to_logical(k), wa.size.to_logical(k)), "size": { "width": s.width.round(), "height": s.height.round() } }) }).collect())
}

// Menus.
type Item = Box<dyn tauri::menu::IsMenuItem<tauri::Wry>>;
fn keys_of(x: &Value) -> Option<String> { let k = text(x, "accelerator"); if k.is_empty() || k.parse::<tauri_plugin_global_shortcut::Shortcut>().is_err() { None } else { Some(k.into()) } }
fn build(items: &Value) -> tauri::Result<Vec<Item>> {
    use tauri::menu::{CheckMenuItem, MenuItem, PredefinedMenuItem as P, Submenu}; let a = app(); let mut out: Vec<Item> = vec![];
    for x in items.as_array().into_iter().flatten() {
        let label = text(x, "label"); let own = Some(label).filter(|l| !l.is_empty()); let on = yes(x, "enabled"); let id = text(x, "id");
        let role = |r: &str| -> tauri::Result<Option<Item>> { Ok(Some(match r { "about" => Box::new(P::about(a, own, Some(tauri::menu::AboutMetadata { name: Some("SwoopDive".into()), version: Some(env!("CARGO_PKG_VERSION").into()), ..Default::default() }))?), "hide" => Box::new(P::hide(a, own)?), "hideOthers" => Box::new(P::hide_others(a, own)?), "unhide" => Box::new(P::show_all(a, own)?), "minimize" => Box::new(P::minimize(a, own)?), "close" => Box::new(P::close_window(a, own)?), "undo" => Box::new(P::undo(a, own)?), "redo" => Box::new(P::redo(a, own)?), "cut" => Box::new(P::cut(a, own)?), "copy" => Box::new(P::copy(a, own)?), "paste" => Box::new(P::paste(a, own)?), "selectAll" => Box::new(P::select_all(a, own)?), "separator" => Box::new(P::separator(a)?), _ => return Ok(None) })) };
        match text(x, "type") {
            "separator" => out.push(Box::new(P::separator(a)?)), "checkbox" | "radio" => out.push(Box::new(CheckMenuItem::with_id(a, id, label, on, yes(x, "checked"), keys_of(x))?)),
            "submenu" => { let m = Submenu::new(a, label, on)?; for i in build(&x["items"])? { m.append(&*i)?; } out.push(Box::new(m)); }
            "role" if text(x, "role") == "editMenu" => { let m = Submenu::new(a, "Edit", true)?; for r in ["undo", "redo", "separator", "cut", "copy", "paste", "selectAll"] { if let Some(i) = role(r)? { m.append(&*i)?; } } out.push(Box::new(m)); }
            "role" => { if let Some(i) = role(text(x, "role"))? { out.push(i); } } _ => out.push(Box::new(MenuItem::with_id(a, id, label, on, keys_of(x))?)),
        }
    } Ok(out)
}
thread_local! { /** The menu that was open last: what was chosen in it may be told after it is closed. */ static POPPED: std::cell::RefCell<Option<tauri::menu::Menu<tauri::Wry>>> = const { std::cell::RefCell::new(None) }; }
fn menu(items: &Value) -> tauri::Result<tauri::menu::Menu<tauri::Wry>> { let m = tauri::menu::Menu::new(app())?; for i in build(items)? { m.append(&*i)?; } Ok(m) }

/// What the sign beside the clock shows. It is remembered, because the system may not take it yet: Windows says no while its taskbar is not there (right after signing in, or where there is none).
#[derive(Default, Clone)] struct Sign { picture: Option<(Vec<u8>, u32, u32, bool)>, tip: String, title: String, menu: Value }
static SIGN: Mutex<Option<Sign>> = Mutex::new(None);
/// Without this library there is no sign on Linux, and the part that draws it would take the whole app down.
#[cfg(target_os = "linux")] fn can_sign() -> bool { [c"libayatana-appindicator3.so.1", c"libappindicator3.so.1", c"libayatana-appindicator3.so", c"libappindicator3.so"].iter().any(|n| !unsafe { libc::dlopen(n.as_ptr(), libc::RTLD_LAZY) }.is_null()) }
#[cfg(not(target_os = "linux"))] fn can_sign() -> bool { true }
fn put_sign(s: &Sign) -> Result<(), String> {
    use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent}; let mut b = TrayIconBuilder::with_id("swoopdive").show_menu_on_left_click(cfg!(target_os = "macos"));
    if let Some((px, w, h, shape)) = &s.picture { let i = tauri::image::Image::new_owned(px.clone(), *w, *h); b = if *shape { b.icon_templated(i) } else { b.icon(i) }; } if !s.tip.is_empty() { b = b.tooltip(&s.tip); } if !s.title.is_empty() { b = b.title(&s.title); }
    b.on_tray_icon_event(|_, e| if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = e { hub::engine(json!({ "k": "tray", "e": "click" })); }).build(app()).map_err(|e| e.to_string())?; if s.menu.is_array() { put_menu(s.menu.clone())?; } Ok(())
}
fn put_menu(items: Value) -> Result<(), String> { on_main(move |a| -> tauri::Result<()> { let m = menu(&items)?; if let Some(t) = a.tray_by_id("swoopdive") { t.set_menu(Some(m))?; } Ok(()) }).map_err(|e| e.message)?.map_err(|e| e.to_string()) }

/// The app never fails for its sign: it works without one, and a second start brings its window back.
fn tray(op: &str, a: &Value, body: &[u8]) -> Answer {
    if crate::unseen() { return none(); } // no sign in the menu bar either
    let picture = || (!body.is_empty()).then(|| (body.to_vec(), int(a, "width") as u32, int(a, "height") as u32, yes(a, "template"))); let there = app().tray_by_id("swoopdive");
    let s = { let mut l = SIGN.lock().unwrap(); if op == "gone" { *l = None; drop(l); let _ = app().remove_tray_by_id("swoopdive"); return none(); } let s = l.get_or_insert_with(Sign::default); match op { "new" => *s = Sign { picture: picture(), ..Sign::default() }, "image" => s.picture = picture(), "tip" => s.tip = text(a, "t").into(), "title" => s.title = text(a, "t").into(), "menu" => s.menu = a["items"].clone(), _ => return Err(Fault::new("ENOSYS", format!("tray.{op}"))) } s.clone() };
    let done = match (op, there) {
        ("new", _) if !can_sign() => Err("the library for it is not on this computer".into()), ("new", _) => put_sign(&s), (_, None) => Ok(()), // it comes with all of this as soon as it can
        ("image", Some(t)) => match &s.picture { Some((px, w, h, shape)) => { let i = Some(tauri::image::Image::new_owned(px.clone(), *w, *h)); if *shape { t.set_icon_templated(i) } else { t.set_icon(i) }.map_err(|e| e.to_string()) } None => Ok(()) },
        ("tip", Some(t)) => t.set_tooltip(Some(&s.tip)).map_err(|e| e.to_string()), ("title", Some(t)) => t.set_title(Some(&s.title)).map_err(|e| e.to_string()), _ => put_menu(s.menu),
    };
    if let Err(why) = done { eprintln!("the sign beside the clock ({op}): {why}"); if op == "new" && cfg!(windows) { std::thread::spawn(|| for n in 0u64..60 { // a quarter of an hour, more and more rarely
        std::thread::sleep(Duration::from_secs((2 + n / 2).min(20))); let Some(s) = SIGN.lock().unwrap().clone() else { return }; if app().tray_by_id("swoopdive").is_some() { return; } if put_sign(&s).is_ok() { eprintln!("the sign beside the clock is there now"); return; }
    }); } }
    none()
}
fn keys(op: &str, a: &Value) -> Answer {
    if crate::unseen() { return ok(json!(true)); } // whoever sits there keeps his keys
    use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState}; let k = text(a, "k").to_string(); let g = app().global_shortcut();
    match op { "on" => { let named = k.clone(); ok(json!(g.on_shortcut(k.as_str(), move |_, _, e| if e.state == ShortcutState::Pressed { hub::engine(json!({ "k": "key", "key": named })); }).is_ok())) } "off" => { let _ = g.unregister(k.as_str()); none() } _ => Err(Fault::new("ENOSYS", format!("keys.{op}"))) }
}
fn dialog(op: &str, a: &Value) -> Answer {
    use tauri_plugin_dialog::{DialogExt, FilePath, MessageDialogButtons, MessageDialogKind, MessageDialogResult}; let has = |k: &str| a["properties"].as_array().into_iter().flatten().any(|p| p == k); let path = |f: FilePath| f.into_path().ok().map(|p| p.to_string_lossy().into_owned()); let parent = app().get_webview_window(text(a, "w")).filter(|w| w.is_visible().unwrap_or(false));
    if crate::unseen() { eprintln!("asked in a run nobody sees: {op} {a}"); return ok(match op { "open" => json!([]), "save" => Value::Null, _ => json!(int(a, "cancelId")) }); } // nobody is there to answer
    match op {
        "open" | "save" => {
            let mut d = app().dialog().file().set_title(text(a, "title")).set_can_create_directories(true); if let Some(p) = &parent { d = d.set_parent(p); } let at = PathBuf::from(text(a, "defaultPath")); if at.is_dir() { d = d.set_directory(&at); } else { if let Some(p) = at.parent().filter(|p| p.is_dir()) { d = d.set_directory(p); } if let Some(n) = at.file_name() { d = d.set_file_name(n.to_string_lossy()); } }
            for f in a["filters"].as_array().into_iter().flatten() { let e: Vec<&str> = f["extensions"].as_array().into_iter().flatten().filter_map(Value::as_str).filter(|x| *x != "*").collect(); if !e.is_empty() { d = d.add_filter(text(f, "name"), &e); } }
            if op == "save" { return ok(json!(d.blocking_save_file().and_then(path))); } let many = has("multiSelections"); let l: Vec<String> = match (has("openDirectory") && !has("openFile"), many) { (true, true) => d.blocking_pick_folders().unwrap_or_default(), (true, false) => d.blocking_pick_folder().into_iter().collect(), (false, true) => d.blocking_pick_files().unwrap_or_default(), (false, false) => d.blocking_pick_file().into_iter().collect() }.into_iter().filter_map(path).collect(); ok(json!(l))
        }
        "ask" => { let l: Vec<String> = a["buttons"].as_array().into_iter().flatten().filter_map(|x| x.as_str().map(Into::into)).collect(); let mut t = text(a, "message").to_string(); if !text(a, "detail").is_empty() { t = format!("{t}\n\n{}", text(a, "detail")); } let m = app().dialog().message(t).title("SwoopDive").kind(if text(a, "type") == "error" { MessageDialogKind::Error } else { MessageDialogKind::Info }).buttons(match l.len() { 0 => MessageDialogButtons::Ok, 1 => MessageDialogButtons::OkCustom(l[0].clone()), 2 => MessageDialogButtons::OkCancelCustom(l[0].clone(), l[1].clone()), _ => MessageDialogButtons::YesNoCancelCustom(l[0].clone(), l[1].clone(), l[2].clone()) }); let no = num(a, "cancelId").unwrap_or(l.len().saturating_sub(1) as f64) as i64; ok(json!(match m.blocking_show_with_result() { MessageDialogResult::Custom(s) => l.iter().position(|x| *x == s).map(|i| i as i64).unwrap_or(no), MessageDialogResult::Ok | MessageDialogResult::Yes => 0, MessageDialogResult::No => 1, MessageDialogResult::Cancel => no })) }
        "error" => { eprintln!("{}: {}", text(a, "title"), text(a, "text")); if crate::unseen() { return none(); } app().dialog().message(text(a, "text")).title(text(a, "title")).kind(MessageDialogKind::Error).blocking_show(); none() }
        _ => Err(Fault::new("ENOSYS", format!("dialog.{op}"))),
    }
}
pub fn image(op: &str, a: &Value, body: &[u8]) -> Answer { let _ = body; sys::image(op, a, body) }

/// The mouse near a place on the screen. The app asked for it twenty times a second, each time a request through three processes: 22 % of a core on Windows while nothing happened.
/// So it is looked at here, and the app hears of it only when it has moved near that place, and once when it has left. A new place ends the look at the one before.
static NEAR: std::sync::Mutex<u64> = std::sync::Mutex::new(0);
const BESIDE: f64 = 16.0;
fn mouse_in(r: [f64; 4]) -> Option<(f64, f64)> { let (v, _) = call("screen.mouse", &Value::Null, &[]).ok()?; let (x, y) = (num(&v, "x")?, num(&v, "y")?); (x >= r[0] - BESIDE && y >= r[1] - BESIDE && x <= r[0] + r[2] + BESIDE && y <= r[1] + r[3] + BESIDE).then_some((x, y)) }
fn near(a: &Value) -> Answer {
    let mine = { let mut n = NEAR.lock().unwrap(); *n += 1; *n }; let at = &a["at"]; if at.is_null() { return none(); }
    let r = ["x", "y", "width", "height"].map(|k| num(at, k).unwrap_or(0.0)); let said = |p: Option<(f64, f64)>| match p { Some((x, y)) => json!({ "x": x, "y": y }), None => Value::Null };
    let first = mouse_in(r); let _ = std::thread::Builder::new().name("swoopdive-near".into()).spawn(move || { let mut last = first; #[cfg(windows)] let mut mouse = sys::Pointer::new(); loop {
        #[cfg(not(windows))] std::thread::sleep(std::time::Duration::from_millis(40)); #[cfg(windows)] std::thread::sleep(mouse.pause()); if *NEAR.lock().unwrap() != mine { return; }
        #[cfg(windows)] { let rests = mouse.rests(); #[cfg(feature = "trial")] let rests = rests && MADE_UP.lock().unwrap()["mouse"].is_null(); if rests { continue; } } // on Windows the place in points is worked out from all screens; not while the mouse rests
        let now = mouse_in(r); if now != last { last = now; hub::engine(json!({ "k": "near", "n": mine, "p": said(now) })); }
    } });
    ok(json!({ "n": mine, "p": said(first) }))
}

pub fn call(op: &str, a: &Value, body: &[u8]) -> Answer {
    let (part, name) = op.split_once('.').unwrap_or((op, ""));
    match (part, name) {
        ("win", "new") => make(a.clone()), ("win", "do") => act(a), ("win", "run") => run(a), ("win", "picture") => sys::picture(&window(a)?),
        ("win", "send") => { let v = json!({ "ch": text(a, "channel"), "args": a["args"] }); hub::emit(text(a, "w"), &v, body); none() }
        #[cfg(feature = "trial")] ("screen", "all" | "mouse") if !MADE_UP.lock().unwrap()[name].is_null() => ok(MADE_UP.lock().unwrap()[name].clone()),
        ("screen", "words") => { let n = |k: &str| num(a, k).unwrap_or(0.0).round() as i32; sys::words(n("x"), n("y"), n("w"), n("h")) } ("screen", "all") => ok(displays()), ("screen", "mouse") => sys::mouse(), ("screen", "near") => near(a), ("tray", n) => tray(n, a, body), ("keys", n) => keys(n, a), ("dialog", n) => dialog(n, a),
        // The menu under the mouse. The call that shows it comes back when it is closed, so nobody waits for it here; what was chosen comes the way of every menu.
        ("menu", "pop") => { let (w, items, id) = (window(a)?, a["items"].clone(), a["id"].clone()); let over = move || hub::engine(json!({ "k": "popped", "id": id })); if crate::unseen() { eprintln!("a menu in a run nobody sees: {items}"); over(); return none(); } app().run_on_main_thread(move || { if let Ok(m) = menu(&items) { let _ = w.as_ref().window().popup_menu(&m); POPPED.with(|p| *p.borrow_mut() = Some(m)); } over(); }).map_err(bad)?; none() }
        ("menu", "app") => { let items = a["items"].clone(); on_main(move |a| -> tauri::Result<()> { if items.is_null() { a.remove_menu()?; } else { a.set_menu(menu(&items)?)?; } Ok(()) })?.map_err(bad)?; none() }
        ("app", "theme") => { let t = match text(a, "t") { "light" => Some(Theme::Light), "dark" => Some(Theme::Dark), _ => None }; on_main(move |a| a.set_theme(t))?; none() }
        ("app", "open") => { let u = text(a, "url"); if !u.is_empty() { if !["https://", "http://", "mailto:", "x-apple.systempreferences:", "ms-settings:"].iter().any(|s| u.starts_with(s)) { return Err(Fault::new("EACCES", "this kind of address is not opened")); } sys::open(u) } else { sys::open(text(a, "path")) } } ("app", "reveal") => sys::reveal(text(a, "p")), ("app", "trash") => { let p = text(a, "p"); if !std::path::Path::new(p).is_absolute() || std::fs::symlink_metadata(p).is_err() { return Err(Fault::new("ENOENT", "there is no such file")); } sys::trash(p) }
        ("allow", "ask") => sys::ask(text(a, "k")),
        
        _ => { let (op, a, b) = (op.to_string(), a.clone(), body.to_vec()); on_main(move |app| sys::call(app, &op, &a, &b))? }
    }
}
