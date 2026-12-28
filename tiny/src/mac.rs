//! macOS: what Tauri does not do, or not the way this app needs it. The floating bar is a panel that takes the keyboard without bringing the app to the front, as in Electron.
use crate::hub;
use crate::host::{bad, on_main};
use crate::wire::{num, text, yes, Answer, Fault};
use block2::RcBlock;
use objc2::rc::Retained;
use objc2::runtime::{AnyObject, Bool};
use objc2::{class, define_class, msg_send, ClassType, MainThreadMarker, MainThreadOnly};
use objc2_app_kit::{NSApplication, NSApplicationActivationPolicy, NSEvent, NSPanel, NSPasteboard, NSPasteboardTypeString, NSScreen, NSWindow, NSWindowButton, NSWindowCollectionBehavior, NSWindowStyleMask, NSWorkspace};
use objc2_foundation::{ns_string, NSObjectProtocol, NSArray, NSDistributedNotificationCenter, NSLocale, NSNotification, NSNotificationCenter, NSPoint, NSRect, NSSize, NSString, NSURL};
use serde_json::{json, Value};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{AppHandle, Manager, WebviewWindow};

static PLAYS: std::sync::Mutex<Vec<usize>> = std::sync::Mutex::new(vec![]); // sounds played by this process itself, so that they are not in what it hears of the computer
static KEYS: std::sync::Mutex<Vec<usize>> = std::sync::Mutex::new(vec![]); // the floating windows that may have the keyboard at the moment
define_class!(
    #[unsafe(super(NSPanel))]
    #[thread_kind = MainThreadOnly]
    #[name = "SwoopDivePanel"]
    struct Panel;
    impl Panel {
        #[unsafe(method(canBecomeKeyWindow))] fn key(&self) -> bool { KEYS.lock().unwrap().contains(&(self as *const Self as usize)) }
        #[unsafe(method(canBecomeMainWindow))] fn main(&self) -> bool { false }
    }
);
fn ns(w: &WebviewWindow) -> Result<Retained<NSWindow>, Fault> { let p = w.ns_window().map_err(bad)? as *mut NSWindow; unsafe { Retained::retain(p) }.ok_or_else(|| bad("the window is gone")) }
fn mark() -> MainThreadMarker { MainThreadMarker::new().expect("main thread") }
/// Electron counts from the upper edge of the first screen, macOS from its lower one.
fn high() -> f64 { NSScreen::screens(mark()).firstObject().map(|s| s.frame().size.height).unwrap_or(0.0) }

pub fn float(w: &WebviewWindow) {
    let Ok(n) = ns(w) else { return }; unsafe { let o = Retained::as_ptr(&n) as *mut AnyObject; BORN.lock().unwrap().push((o as usize, objc2::ffi::object_getClass(o) as usize)); objc2::ffi::object_setClass(o, Panel::class()); } // smaller than the class it was made as, so nothing of it lies outside
    n.setStyleMask(n.styleMask() | NSWindowStyleMask::NonactivatingPanel); n.setHidesOnDeactivate(false); n.setMovableByWindowBackground(false); let _: () = unsafe { msg_send![&*n, setFloatingPanel: true] }; let _: () = unsafe { msg_send![&*n, setBecomesKeyOnlyIfNeeded: false] }; n.setLevel(101); n.setAcceptsMouseMovedEvents(true);
    // The page learns of the mouse also while another app has the keyboard, and while clicks go through the window: the voice button wakes up by that.
    if let Some(web) = n.contentView().and_then(|v| v.subviews().firstObject()) { let none: *mut AnyObject = std::ptr::null_mut(); unsafe { let area: *mut AnyObject = msg_send![class!(NSTrackingArea), alloc]; let zero = NSRect::new(NSPoint::new(0.0, 0.0), NSSize::new(0.0, 0.0)); let area: *mut AnyObject = msg_send![area, initWithRect: zero, options: 0x283usize, owner: &*web, userInfo: none]; let _: () = msg_send![&*web, addTrackingArea: area]; } }
}
/// The settings window opens the microphone, and after a normal start nobody has seen it yet. WebKit lets the page of such a window wait for its microphone until the window is opened, without a word (MediaDevices.cpp, whenVisible),
/// and neither the button nor "Hey" does anything. The switch for that is there since macOS 13.0. Whether the microphone may be used is asked by the app and by macOS as before.
fn may_hear_unseen(w: &WebviewWindow) {
    let _ = w.with_webview(|v| unsafe {
        let web = v.inner() as *mut AnyObject; let c: *mut AnyObject = msg_send![web, configuration]; let p: *mut AnyObject = msg_send![c, preferences];
        #[cfg(feature = "trial")] if std::env::var_os("SWOOPDIVE_MOCK_MIC").is_some() { // WebKit's own made-up microphone: the real one stays closed, or the run ends here
            let _: () = msg_send![p, _setMockCaptureDevicesEnabled: true]; let _: () = msg_send![p, _setMockCaptureDevicesPromptEnabled: false]; let (on, asks): (bool, bool) = (msg_send![p, _mockCaptureDevicesEnabled], msg_send![p, _mockCaptureDevicesPromptEnabled]); if !on || asks { eprintln!("WebKit has no made-up microphone here"); std::process::exit(87); }
            if std::env::var_os("SWOOPDIVE_MIC_WAITS").is_some() { return; }
        }
        let there: bool = msg_send![p, respondsToSelector: objc2::sel!(_setGetUserMediaRequiresFocus:)]; if there { let _: () = msg_send![p, _setGetUserMediaRequiresFocus: false]; } else { eprintln!("the microphone waits here until the window is opened"); }
    });
}
pub fn made(w: &WebviewWindow, a: &Value) { may_hear_unseen(w); if text(a, "titleBarStyle").starts_with("hidden") { let w = w.clone(); let _ = on_main(move |_| if let Ok(n) = ns(&w) { LIGHTS.lock().unwrap().push(Retained::as_ptr(&n) as usize); lights(&n); }); } }
static LIGHTS: std::sync::Mutex<Vec<usize>> = std::sync::Mutex::new(vec![]); // windows whose three buttons lie where the pages leave room for them
/// The three buttons of the window, 12 points from the left and 11 from the top as with Electron's `hiddenInset`. macOS lays them out anew whenever it likes, so this is looked at again after each of its updates (see `begin`).
fn lights(n: &NSWindow) {
    if n.styleMask().contains(NSWindowStyleMask::FullScreen) { return; } let b: Vec<_> = [NSWindowButton::CloseButton, NSWindowButton::MiniaturizeButton, NSWindowButton::ZoomButton].into_iter().filter_map(|k| n.standardWindowButton(k)).collect(); if b.len() < 3 { return; }
    let Some(bar) = (unsafe { b[0].superview().and_then(|v| v.superview()) }) else { return }; let (one, two) = (b[0].frame(), b[1].frame()); let step = two.origin.x - one.origin.x; let tall = one.size.height + 22.0; let mut f = bar.frame(); let y = n.frame().size.height - tall;
    if f.size.height != tall || f.origin.y != y { f.size.height = tall; f.origin.y = y; bar.setFrame(f); } for (i, x) in b.iter().enumerate() { let to = NSPoint::new(12.0 + i as f64 * step, 11.0); let at = x.frame().origin; if at.x != to.x || at.y != to.y { x.setFrameOrigin(to); } }
}
pub fn early() {}
static BORN: std::sync::Mutex<Vec<(usize, usize)>> = std::sync::Mutex::new(vec![]); // a panel, and the class it was born with
/// A window goes: what was noted about it by its address goes with it, since the next window may get the same one.
pub fn gone(w: &WebviewWindow) { let Ok(n) = ns(w) else { return }; let me = Retained::as_ptr(&n) as usize; KEYS.lock().unwrap().retain(|x| *x != me); LIGHTS.lock().unwrap().retain(|x| *x != me); SEEN.lock().unwrap().retain(|x| x.0 != me); ASKS.lock().unwrap().retain(|x| x.0 != me);
    // A panel goes as the class it was born with: WebKit and AppKit watch the window since then, and look for their own observers under that class when they let go. Under the other one they do not find them, and that ends the
    // app. It happens when a card's page has died. The empty window itself is kept, closed: nothing can go wrong with it any more.
    let born = { let mut b = BORN.lock().unwrap(); b.iter().position(|x| x.0 == me).map(|i| b.swap_remove(i).1) }; if let Some(c) = born { unsafe { objc2::ffi::object_setClass(me as *mut AnyObject, c as *const _); } std::mem::forget(n); }
}
/// The engine's page is never on the screen. The system gives the process of such a page the lowest priority there is, and beside a busy program it hardly gets on: a question to Rust takes 5 ms instead of 0.2, or
/// seconds. So the page is told that it can be seen; nothing is drawn, and no window comes up.
pub fn never_rests(w: &WebviewWindow) { if std::env::var_os("SWOOPDIVE_RESTS").is_some() { return; } if let Ok(n) = ns(w) { pretend(&n, true, false); } }
/// In a run that is not to be seen no window comes to the screen and none takes the keyboard. The page in it is told otherwise, so that it draws, moves and has a cursor as in front of a person.
static SEEN: std::sync::Mutex<Vec<(usize, bool, bool)>> = std::sync::Mutex::new(vec![]); // window, shown, has the keyboard
static ASKS: std::sync::Mutex<Vec<(usize, Option<(bool, bool)>)>> = std::sync::Mutex::new(vec![]); // the windows whose page asks for the microphone at the moment, and what they were told before
fn told_before(me: usize) -> Option<Option<(bool, bool)>> { ASKS.lock().unwrap().iter().find(|x| x.0 == me).map(|x| x.1) }
/// Whether the window stands there, whatever its page is told while it asks for the microphone.
fn stands(n: &NSWindow) -> bool { match told_before(n as *const NSWindow as usize) { Some(Some(x)) => x.0, Some(None) => unsafe { msg_send![super(n, NSWindow::class()), isVisible] }, None => n.isVisible() } }
/// Once the microphone was allowed, WebKit answers the next request only when the page can be seen (UserMediaPermissionRequestManagerProxy, viewIsBecomingVisible), and there is no switch for that. Talking a second time, or after a sleep, would then
/// wait until somebody opens the window, or uncovers it. So from the question to the answer the page is told that it can be seen. No window comes up by that, and the sound goes on afterwards.
pub fn asks(w: &WebviewWindow, on: bool) {
    #[cfg(feature = "trial")] if std::env::var_os("SWOOPDIVE_MIC_WAITS").is_some() { return; }
    let Ok(n) = ns(w) else { return }; let me = Retained::as_ptr(&n) as usize; let told = || SEEN.lock().unwrap().iter().find(|x| x.0 == me).map(|x| (x.1, x.2));
    if on { if told_before(me).is_some() || (n.isVisible() && n.occlusionState().0 & 2 != 0) { return; } let was = told(); ASKS.lock().unwrap().push((me, was)); pretend(&n, true, false); return; }
    let Some(was) = told_before(me) else { return }; ASKS.lock().unwrap().retain(|x| x.0 != me); if told() != Some((true, false)) { return; } // told something else in between
    match was { Some(x) => pretend(&n, x.0, x.1), None => { SEEN.lock().unwrap().retain(|x| x.0 != me); let o: &AnyObject = &n; unsafe { NSNotificationCenter::defaultCenter().postNotificationName_object(ns_string!("NSWindowDidChangeOcclusionStateNotification"), Some(o)); } } }
}
fn pretend(n: &NSWindow, shown: bool, key: bool) {
    use objc2::runtime::{AnyClass, Imp, Sel}; use objc2::sel; let me = n as *const NSWindow as usize;
    fn told(w: &AnyObject) -> Option<(bool, bool)> { let p = w as *const AnyObject as usize; SEEN.lock().unwrap().iter().find(|x| x.0 == p).map(|x| (x.1, x.2)) } fn of(w: &AnyObject) -> (bool, bool) { told(w).unwrap_or_default() }
    // The answers are added to the class the window has already; a class of its own does not do: macOS knows the properties of a title bar by the class, and ends the program when it has none for it.
    extern "C-unwind" fn is_key(w: &AnyObject, _: Sel) -> Bool { match told(w) { Some(x) => Bool::new(x.1), None => unsafe { msg_send![super(w, NSWindow::class()), isKeyWindow] } } }
    extern "C-unwind" fn is_shown(w: &AnyObject, _: Sel) -> Bool { match told(w) { Some(x) => Bool::new(x.0), None => unsafe { msg_send![super(w, NSWindow::class()), isVisible] } } }
    extern "C-unwind" fn covers(w: &AnyObject, _: Sel) -> usize { match told(w) { Some(x) => if x.0 { 2 } else { 0 }, None => unsafe { msg_send![super(w, NSWindow::class()), occlusionState] } } }
    let o: &AnyObject = n; { static DONE: std::sync::Mutex<Vec<usize>> = std::sync::Mutex::new(vec![]); let c = o.class() as *const AnyClass; let mut done = DONE.lock().unwrap(); if !done.contains(&(c as usize)) { done.push(c as usize); type F<T> = extern "C-unwind" fn(&AnyObject, Sel) -> T; unsafe {
        for (s, f) in [(sel!(isKeyWindow), std::mem::transmute::<F<Bool>, Imp>(is_key as F<Bool>)), (sel!(isVisible), std::mem::transmute::<F<Bool>, Imp>(is_shown as F<Bool>))] { objc2::ffi::class_addMethod(c as *mut AnyClass, s, f, c"B@:".as_ptr()); } objc2::ffi::class_addMethod(c as *mut AnyClass, sel!(occlusionState), std::mem::transmute::<F<usize>, Imp>(covers as F<usize>), c"Q@:".as_ptr());
    } } }
    let before = of(o); { let mut s = SEEN.lock().unwrap(); s.retain(|x| x.0 != me); s.push((me, shown, key)); } let center = NSNotificationCenter::defaultCenter(); let say = |what: &str| unsafe { center.postNotificationName_object(&NSString::from_str(what), Some(o)) };
    if before.0 != shown { say("NSWindowDidChangeOcclusionStateNotification"); } if before.1 != key { if key { if let Some(web) = n.contentView().and_then(|v| v.subviews().firstObject()) { n.makeFirstResponder(Some(&web)); } } say(if key { "NSWindowDidBecomeKeyNotification" } else { "NSWindowDidResignKeyNotification" }); }
}
pub fn state(w: &WebviewWindow) -> Value { let Ok(n) = ns(w) else { return json!({}) }; let f = n.frame(); json!({ "x": f.origin.x.round(), "y": (high() - f.origin.y - f.size.height).round(), "width": f.size.width.round(), "height": f.size.height.round(), "visible": stands(&n), "minimized": n.isMiniaturized(), "focused": n.isKeyWindow() }) }
pub fn act(w: &WebviewWindow, what: &str, a: &Value) -> Result<Value, Fault> {
    let n = ns(w)?; let on = yes(a, "on"); let app = NSApplication::sharedApplication(mark());
    if crate::unseen() { let is = (stands(&n), n.isKeyWindow()); let to = match what { "show" | "focus" => Some((true, what == "show" || is.0)), "showInactive" => Some((true, is.1)), "hide" => Some((false, false)), "focusable" if !on => Some((is.0, false)), _ => None }; if let Some((shown, key)) = to { pretend(&n, shown, key && (!n.isKindOfClass(NSPanel::class()) || KEYS.lock().unwrap().contains(&(Retained::as_ptr(&n) as usize)))); if what != "focusable" { return Ok(Value::Null); } } }
    match what {
        "show" => n.makeKeyAndOrderFront(None), "showInactive" => n.orderFrontRegardless(), "hide" => n.orderOut(None), "front" => { if !crate::unseen() && stands(&n) { n.orderFrontRegardless(); } }
        "focus" => { if !n.isKindOfClass(NSPanel::class()) { #[allow(deprecated)] app.activateIgnoringOtherApps(true); } n.makeKeyAndOrderFront(None); if let Some(v) = n.contentView() { if let Some(web) = v.subviews().firstObject() { n.makeFirstResponder(Some(&web)); } } }
        "bounds" => { let f = n.frame(); let (x, y) = (num(a, "x").unwrap_or(f.origin.x), num(a, "y").unwrap_or(high() - f.origin.y - f.size.height)); let (wide, tall) = (num(a, "width").unwrap_or(f.size.width), num(a, "height").unwrap_or(f.size.height)); n.setFrame_display(NSRect::new(NSPoint::new(x, high() - y - tall), NSSize::new(wide, tall)), true); }
        "opacity" => n.setAlphaValue(num(a, "n").unwrap_or(1.0)), "focusable" => { let me = Retained::as_ptr(&n) as usize; { let mut k = KEYS.lock().unwrap(); k.retain(|x| *x != me); if on { k.push(me); } } if !on && n.isKeyWindow() { n.resignKeyWindow(); } } "through" => n.setIgnoresMouseEvents(on),
        "top" => n.setLevel(if !on { 0 } else { match text(a, "level") { "pop-up-menu" => 101, "screen-saver" => 1000, "status" => 25, "modal-panel" => 8, _ => 3 } }),
        "everywhere" => { let all = NSWindowCollectionBehavior::CanJoinAllSpaces; let full = NSWindowCollectionBehavior::FullScreenAuxiliary; let mut b = n.collectionBehavior(); if on { b |= all; if yes(a, "full") { b |= full; } } else { b &= !(all | full); } n.setCollectionBehavior(b); }
        "handle" => return Ok(json!(n.windowNumber())), _ => return Err(Fault::new("ENOSYS", format!("window.{what}"))),
    } Ok(Value::Null)
}
/// What the page looks like, also while its window is not on the screen.
pub fn picture(w: &WebviewWindow) -> Answer {
    let (tx, rx) = std::sync::mpsc::channel::<Vec<u8>>();
    w.with_webview(move |v| unsafe { let web = v.inner() as *mut AnyObject; let done = RcBlock::new(move |image: *mut AnyObject, _e: *mut AnyObject| { let mut out = vec![]; if !image.is_null() { let t: *mut AnyObject = msg_send![image, TIFFRepresentation]; let rep: *mut AnyObject = msg_send![class!(NSBitmapImageRep), imageRepWithData: t]; let empty: *mut AnyObject = msg_send![class!(NSDictionary), dictionary]; let png: *mut AnyObject = msg_send![rep, representationUsingType: 4usize, properties: empty]; if !png.is_null() { let n: usize = msg_send![png, length]; let p: *const u8 = msg_send![png, bytes]; out = std::slice::from_raw_parts(p, n).to_vec(); } } let _ = tx.send(out); }); /* as it is now: a page whose window is not on the screen may never be drawn a next time */ let how: *mut AnyObject = msg_send![class!(WKSnapshotConfiguration), new]; let _: () = msg_send![how, setAfterScreenUpdates: false]; let _: () = msg_send![web, takeSnapshotWithConfiguration: how, completionHandler: &*done]; let _: () = msg_send![how, release]; }).map_err(bad)?;
    let b = rx.recv_timeout(std::time::Duration::from_secs(10)).map_err(|_| Fault::new("ETIMEDOUT", "no picture"))?; let (w, h, px) = crate::data::read_png(&b)?; Ok((json!({ "width": w, "height": h }), px))
}
/// A notice of the workspace (sleep, wake), given to this program alone, only for a test.
#[cfg(feature = "trial")] pub fn notice(name: &str) -> Result<(), Fault> { let n = name.to_string(); on_main(move |_| unsafe { NSWorkspace::sharedWorkspace().notificationCenter().postNotificationName_object(&NSString::from_str(&n), None) }).map(|_| ()) }
/// Ends the process that draws this page of ours, only for a test.
#[cfg(feature = "trial")] pub fn breaks(w: &WebviewWindow) -> Result<(), Fault> { w.with_webview(|v| unsafe { let web = v.inner() as *mut AnyObject; let pid: i32 = msg_send![web, _webProcessIdentifier]; if pid > 1 { libc::kill(pid, libc::SIGKILL); } }).map_err(|e| Fault::new("EIO", e.to_string())) }
pub fn mouse() -> Answer { let p = NSEvent::mouseLocation(); static H: std::sync::Mutex<(f64, Option<std::time::Instant>)> = std::sync::Mutex::new((0.0, None)); let mut h = H.lock().unwrap(); if h.1.is_none_or(|t| t.elapsed().as_secs() >= 2) { *h = (on_main(|_| high())?, Some(std::time::Instant::now())); } Ok((json!({ "x": p.x, "y": h.0 - p.y }), vec![])) }
pub fn image(op: &str, a: &Value, _body: &[u8]) -> Answer {
    match op {
        "thumb" => { let dir = std::env::temp_dir().join(format!("swoopdive-look-{}", crate::random(10))); std::fs::create_dir(&dir)?; let most = num(a, "width").unwrap_or(512.0).max(num(a, "height").unwrap_or(0.0)); let mut c = Command::new("/usr/bin/qlmanage").args(["-t", "-s", &format!("{most:.0}"), "-o"]).arg(&dir).arg(text(a, "p")).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).spawn()?; for _ in 0..600 { if c.try_wait()?.is_some() { break; } std::thread::sleep(std::time::Duration::from_millis(25)); } let _ = c.kill(); let _ = c.wait(); let made = std::fs::read_dir(&dir)?.flatten().find(|e| e.path().extension().is_some_and(|x| x == "png")).map(|e| std::fs::read(e.path())); let _ = std::fs::remove_dir_all(&dir); let (w, h, px) = crate::data::read_png(&made.ok_or_else(|| Fault::new("ENOENT", "no preview"))??)?; Ok((json!({ "width": w, "height": h }), px)) }
        _ => Err(Fault::new("ENOSYS", format!("image.{op}"))),
    }
}
/// Into the bin, from which it can be put back: never away for good.
/// Here the helper reads the words of the screen.
pub fn words(_: i32, _: i32, _: i32, _: i32) -> Answer { Err(crate::wire::Fault::new("ENOSYS", "the helper reads the screen on the Mac")) }
pub fn trash(p: &str) -> Answer { let u = NSURL::fileURLWithPath(&NSString::from_str(p)); objc2_foundation::NSFileManager::defaultManager().trashItemAtURL_resultingItemURL_error(&u, None).map_err(|e| bad(e.localizedDescription()))?; Ok((json!(true), vec![])) }
pub fn open(what: &str) -> Answer { let s = Command::new("/usr/bin/open").arg(what).stderr(Stdio::null()).status()?; if s.success() { Ok((json!(true), vec![])) } else { Err(bad("it could not be opened")) } }
pub fn reveal(p: &str) -> Answer { Command::new("/usr/bin/open").args(["-R", p]).spawn()?; Ok((Value::Null, vec![])) }

#[link(name = "ApplicationServices", kind = "framework")] extern "C" { fn AXIsProcessTrustedWithOptions(o: *const AnyObject) -> Bool; fn CGPreflightScreenCaptureAccess() -> bool; fn CGRequestScreenCaptureAccess() -> bool; fn CGEventSourceSecondsSinceLastEventType(state: i32, kind: u32) -> f64; }
#[link(name = "AVFoundation", kind = "framework")] extern "C" {}
#[link(name = "ServiceManagement", kind = "framework")] extern "C" {}
fn media(k: &str) -> &'static NSString { if k == "camera" { ns_string!("vide") } else { ns_string!("soun") } }
fn hears(k: &str) -> &'static str { let s: isize = unsafe { msg_send![class!(AVCaptureDevice), authorizationStatusForMediaType: media(k)] }; ["not-determined", "restricted", "denied", "granted"][s.clamp(0, 3) as usize] }
/// The system asks the user; this waits for the answer, away from the main thread.
pub fn ask(k: &str) -> Answer {
    if k == "screen" { return Ok((json!(unsafe { CGRequestScreenCaptureAccess() }), vec![])); } let (tx, rx) = std::sync::mpsc::channel(); let done = RcBlock::new(move |yes: Bool| { let _ = tx.send(yes.as_bool()); }); let _: () = unsafe { msg_send![class!(AVCaptureDevice), requestAccessForMediaType: media(k), completionHandler: &*done] }; Ok((json!(rx.recv().unwrap_or(false)), vec![]))
}
/// The start at login belongs to the app that turned it on. When another version has taken its place, with another signature, macOS may have forgotten it, though the setting still says yes: then it is
/// turned on again, once, at the first start of the new version and when that has come up. What the user has switched off in System Settings (status 2) stays off.
pub fn login_again(data: std::path::PathBuf, up: &'static AtomicBool) {
    if crate::stage::on() && std::env::var_os("SWOOPDIVE_STAGE_LOGIN").is_none() { return; }
    std::thread::spawn(move || { for _ in 0..120 { if up.load(Ordering::Relaxed) { break; } std::thread::sleep(std::time::Duration::from_millis(500)); } if !up.load(Ordering::Relaxed) { return; }
        let wants = std::fs::read(data.join("settings.json")).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()).is_some_and(|s| s["openAtLogin"] == true); if !wants { return; }
        let s: *mut AnyObject = unsafe { msg_send![class!(SMAppService), mainAppService] }; let is: isize = unsafe { msg_send![s, status] }; if is == 1 || is == 2 { return; }
        let none: *mut *mut AnyObject = std::ptr::null_mut(); let good: bool = unsafe { msg_send![s, registerAndReturnError: none] }; eprintln!("start at login: macOS had forgotten it, {}", if good { "it is on again" } else { "and does not take it" }); });
}
static LOCKED: AtomicBool = AtomicBool::new(false);
/// Is the screen locked at this moment? The notices only tell of a change, and the app can be started while it is locked. Read from the session; asks for nothing.
fn is_locked() -> bool {
    #[link(name = "CoreGraphics", kind = "framework")] extern "C" { fn CGSessionCopyCurrentDictionary() -> *mut AnyObject; }
    unsafe { let d = CGSessionCopyCurrentDictionary(); if d.is_null() { return false; } let v: *mut AnyObject = msg_send![d, objectForKey: ns_string!("CGSSessionScreenIsLocked")]; let on: bool = !v.is_null() && msg_send![v, boolValue]; let _: () = msg_send![d, release]; on }
}
pub fn call(app: &AppHandle, op: &str, a: &Value, _body: &[u8]) -> Answer {
    let ok = |v: Value| Ok((v, vec![])); let ns_app = NSApplication::sharedApplication(mark()); let space = NSWorkspace::sharedWorkspace(); let board = if crate::real() { NSPasteboard::generalPasteboard() } else { NSPasteboard::pasteboardWithName(ns_string!("SwoopDive trial")) }; // from source: what the user has copied stays his
    match op {
        "app.state" => { let dark = ns_app.effectiveAppearance().name().to_string().contains("Dark"); ok(json!({ "hidden": ns_app.isHidden(), "active": ns_app.isActive(), "calm": space.accessibilityDisplayShouldReduceMotion(), "dark": dark })) }
        "app.hide" => { ns_app.hide(None); ok(Value::Null) } "app.show" => { ns_app.unhide(None); ok(Value::Null) } "app.focus" => { if !crate::unseen() { #[allow(deprecated)] ns_app.activateIgnoringOtherApps(yes(a, "steal")); } ok(Value::Null) }
        "app.dock" if crate::unseen() => ok(Value::Null), "app.dock" => { ns_app.setActivationPolicy(if yes(a, "on") { NSApplicationActivationPolicy::Regular } else { NSApplicationActivationPolicy::Accessory }); ok(Value::Null) }
        "app.play" => { let p = NSString::from_str(text(a, "path")); let v = num(a, "volume").unwrap_or(1.0) as f32; let mut row = PLAYS.lock().unwrap_or_else(|e| e.into_inner()); row.retain(|s| { let s = *s as *mut AnyObject; let on: bool = unsafe { msg_send![s, isPlaying] }; if !on { let _: () = unsafe { msg_send![s, release] }; } on });
            let s: *mut AnyObject = unsafe { msg_send![class!(NSSound), alloc] }; let s: *mut AnyObject = unsafe { msg_send![s, initWithContentsOfFile: &*p, byReference: false] }; if s.is_null() { return ok(json!(false)); } let _: () = unsafe { msg_send![s, setVolume: v] }; let on: bool = unsafe { msg_send![s, play] }; row.push(s as usize); ok(json!(on)) }
        "app.playStop" => { for s in PLAYS.lock().unwrap_or_else(|e| e.into_inner()).drain(..) { let s = s as *mut AnyObject; let _: bool = unsafe { msg_send![s, stop] }; let _: () = unsafe { msg_send![s, release] }; } ok(Value::Null) }
        "app.beep" => { #[link(name = "AppKit", kind = "framework")] extern "C" { fn NSBeep(); } unsafe { NSBeep() }; ok(Value::Null) }
        "app.login" | "app.loginIs" => { let s: *mut AnyObject = unsafe { msg_send![class!(SMAppService), mainAppService] }; if op == "app.loginIs" { let v: isize = unsafe { msg_send![s, status] }; return ok(json!(v == 1)); } let none: *mut *mut AnyObject = std::ptr::null_mut(); let good: bool = if yes(a, "on") { unsafe { msg_send![s, registerAndReturnError: none] } } else { unsafe { msg_send![s, unregisterAndReturnError: none] } }; ok(json!(good)) }
        "allow.is" => ok(json!(match text(a, "k") { k @ ("microphone" | "camera") => hears(k), "screen" => if unsafe { CGPreflightScreenCaptureAccess() } { "granted" } else { "denied" }, _ => "granted" })),
        "allow.control" => { let o: *const AnyObject = if yes(a, "ask") { let yes: *mut AnyObject = unsafe { msg_send![class!(NSNumber), numberWithBool: true] }; unsafe { msg_send![class!(NSDictionary), dictionaryWithObject: yes, forKey: ns_string!("AXTrustedCheckOptionPrompt")] } } else { std::ptr::null() }; ok(json!(unsafe { AXIsProcessTrustedWithOptions(o) }.as_bool())) }
        "clip.read" => ok(json!(board.stringForType(unsafe { NSPasteboardTypeString }).map(|s| s.to_string()).unwrap_or_default())), "clip.clear" => { board.clearContents(); ok(Value::Null) }
        "clip.write" => { board.clearContents(); board.setString_forType(&NSString::from_str(text(a, "t")), unsafe { NSPasteboardTypeString }); ok(Value::Null) }
        "power.idle" => ok(json!({ "seconds": unsafe { CGEventSourceSecondsSinceLastEventType(0, u32::MAX) }, "locked": LOCKED.load(Ordering::SeqCst) })),
        "clip.files" => { let l: Vec<String> = board.pasteboardItems().map(|items| items.iter().filter_map(|i| i.stringForType(ns_string!("public.file-url"))).filter_map(|u| NSURL::URLWithString(&u)).filter_map(|u| u.path()).map(|p| p.to_string()).collect()).unwrap_or_default(); ok(json!(l)) }
        _ => { let _ = app; Err(Fault::new("ENOSYS", op)) }
    }
}
fn watch(center: &NSNotificationCenter, name: &str, f: impl Fn() + 'static) { let b = RcBlock::new(move |_: std::ptr::NonNull<NSNotification>| f()); let kept = unsafe { center.addObserverForName_object_queue_usingBlock(Some(&NSString::from_str(name)), None, None, &b) }; std::mem::forget(kept); }
/// Sleep, waking up, the lock and the screens; and the system is told that this program may not be put to rest in the background.
/// "Reduce transparency" in the settings of the Mac. WebKit does not tell its pages; main.rs writes it into the style sheet instead.
pub fn solid() -> bool { SOLID.load(Ordering::SeqCst) }
static SOLID: AtomicBool = AtomicBool::new(false);
fn is_solid() -> bool { unsafe { msg_send![&*NSWorkspace::sharedWorkspace(), accessibilityDisplayShouldReduceTransparency] } }
/// Is the screen at this place the one built into the Mac? It may have a camera in its upper edge.
pub fn built_in(x: f64, y: f64) -> bool {
    #[link(name = "CoreGraphics", kind = "framework")] extern "C" { fn CGDisplayIsBuiltin(d: u32) -> u32; } bounds().iter().any(|(d, b)| (b.origin.x - x).abs() < 1.0 && (b.origin.y - y).abs() < 1.0 && unsafe { CGDisplayIsBuiltin(*d) != 0 })
}
/// A run that nobody is to see ends at once when anything of it, or of a program it has started, can be seen on a screen. macOS says what is there: not what we think we have hidden.
fn guard() {
    #[link(name = "CoreGraphics", kind = "framework")] extern "C" { fn CGWindowListCopyWindowInfo(o: u32, w: u32) -> *mut NSArray<AnyObject>; }
    fn parent(p: i32) -> i32 { let mut i: libc::proc_bsdinfo = unsafe { std::mem::zeroed() }; let n = std::mem::size_of::<libc::proc_bsdinfo>() as i32; if unsafe { libc::proc_pidinfo(p, libc::PROC_PIDTBSDINFO, 0, (&mut i as *mut libc::proc_bsdinfo).cast(), n) } == n { i.pbi_ppid as i32 } else { 0 } }
    fn seen() -> Option<String> { objc2::rc::autoreleasepool(|_| { let me = std::process::id() as i32; let all = unsafe { Retained::from_raw(CGWindowListCopyWindowInfo(1, 0)) }?; for w in all.iter() { let num = |o: &AnyObject, k: &str| -> f64 { unsafe { let v: *mut AnyObject = msg_send![o, objectForKey: &*NSString::from_str(k)]; if v.is_null() { 0.0 } else { msg_send![v, doubleValue] } } }; let owner = num(&w, "kCGWindowOwnerPID") as i32; if owner != me && parent(owner) != me { continue; } let (alpha, layer) = (num(&w, "kCGWindowAlpha"), num(&w, "kCGWindowLayer")); let b: *mut AnyObject = unsafe { msg_send![&*w, objectForKey: ns_string!("kCGWindowBounds")] }; if b.is_null() { continue; } let b = unsafe { &*b }; let (x, y, wide, high) = (num(b, "X"), num(b, "Y"), num(b, "Width"), num(b, "Height")); if alpha > 0.0 && wide > 1.0 && high > 1.0 && on_a_screen(x, y, wide, high) { return Some(format!("{} window {wide}x{high} at {x},{y}, layer {layer}, {alpha} opaque", if owner == me { "its own" } else { "a helper's" })); } } None }) }
    std::thread::spawn(|| loop { if let Some(what) = seen() { eprintln!("WRONG: this run was not to be seen, and {what} is on the screen; ended"); std::process::exit(86); } std::thread::sleep(std::time::Duration::from_millis(100)); });
}
fn on_a_screen(x: f64, y: f64, w: f64, h: f64) -> bool { bounds().iter().any(|(_, b)| x < b.origin.x + b.size.width && x + w > b.origin.x && y < b.origin.y + b.size.height && y + h > b.origin.y) }
/// The screens that are on, each with its place as macOS counts from the upper left.
fn bounds() -> Vec<(u32, NSRect)> {
    #[link(name = "CoreGraphics", kind = "framework")] extern "C" { fn CGGetActiveDisplayList(max: u32, all: *mut u32, n: *mut u32) -> i32; fn CGDisplayBounds(d: u32) -> NSRect; }
    let mut all = [0u32; 16]; let mut n = 0; unsafe { if CGGetActiveDisplayList(16, all.as_mut_ptr(), &mut n) != 0 { return vec![]; } all[..(n as usize).min(16)].iter().map(|d| (*d, CGDisplayBounds(*d))).collect() }
}
pub fn begin(app: &AppHandle) {
    if crate::unseen() { guard(); }
    SOLID.store(is_solid(), Ordering::SeqCst);
    LOCKED.store(is_locked(), Ordering::SeqCst);
    let space = NSWorkspace::sharedWorkspace().notificationCenter(); for (n, e) in [("NSWorkspaceWillSleepNotification", "suspend"), ("NSWorkspaceDidWakeNotification", "resume"), ("NSWorkspaceSessionDidResignActiveNotification", "user-did-resign-active"), ("NSWorkspaceSessionDidBecomeActiveNotification", "user-did-become-active")] { watch(&space, n, move || hub::engine(json!({ "k": "power", "e": e }))); }
    { let a = app.clone(); watch(&space, "NSWorkspaceAccessibilityDisplayOptionsDidChangeNotification", move || { let is = is_solid(); if SOLID.swap(is, Ordering::SeqCst) != is { for w in a.webview_windows().keys().filter(|w| *w != "engine") { hub::emit(w, &json!({ "$solid": is }), &[]); } } }); }
    let all = NSDistributedNotificationCenter::defaultCenter(); let told = [("com.apple.screenIsLocked", "lock-screen", true), ("com.apple.screenIsUnlocked", "unlock-screen", false)];
    #[cfg(feature = "trial")] let told = told.into_iter().chain([("com.swoopdive.trial.screenIsLocked", "lock-screen", true), ("com.swoopdive.trial.screenIsUnlocked", "unlock-screen", false)]); // a test must not tell every program of this Mac that the screen is locked
    for (n, e, on) in told { watch(&all, n, move || { LOCKED.store(on, Ordering::SeqCst); hub::engine(json!({ "k": "power", "e": e })); }); }
    watch(&NSNotificationCenter::defaultCenter(), "NSApplicationDidChangeScreenParametersNotification", || hub::engine(json!({ "k": "screen", "e": ["display-metrics-changed"] })));
    for (n, e) in [("NSWindowDidBecomeKeyNotification", "focus"), ("NSWindowDidResignKeyNotification", "blur"), ("NSWindowDidMoveNotification", "moved")] { let a = app.clone(); let b = RcBlock::new(move |x: std::ptr::NonNull<NSNotification>| { let Some(o) = (unsafe { x.as_ref() }).object() else { return }; let p = Retained::as_ptr(&o) as *const NSWindow; for (label, w) in a.webview_windows() { if label != "engine" && w.ns_window().is_ok_and(|q| q as *const NSWindow == p) { hub::engine(json!({ "k": "win", "w": label, "e": e })); } } }); let kept = unsafe { NSNotificationCenter::defaultCenter().addObserverForName_object_queue_usingBlock(Some(&NSString::from_str(n)), None, None, &b) }; std::mem::forget(kept); }
    for n in ["NSWindowDidUpdateNotification", "NSWindowDidResizeNotification", "NSWindowDidExitFullScreenNotification"] { let b = RcBlock::new(move |x: std::ptr::NonNull<NSNotification>| { let Some(o) = (unsafe { x.as_ref() }).object() else { return }; let p = Retained::as_ptr(&o) as usize; if LIGHTS.lock().unwrap().contains(&p) { lights(unsafe { &*(p as *const NSWindow) }); } }); let kept = unsafe { NSNotificationCenter::defaultCenter().addObserverForName_object_queue_usingBlock(Some(&NSString::from_str(n)), None, None, &b) }; std::mem::forget(kept); }
    let info: *mut AnyObject = unsafe { msg_send![class!(NSProcessInfo), processInfo] }; let kept: Option<Retained<AnyObject>> = unsafe { msg_send![info, beginActivityWithOptions: 0x00FF_FFFF_u64 & !(1u64 << 20), reason: ns_string!("SwoopDive waits for its user and keeps time for its jobs")] }; std::mem::forget(kept);
}
/// Version of the system, languages, folders.
pub fn about() -> Value {
    let info: Retained<AnyObject> = unsafe { msg_send![class!(NSProcessInfo), processInfo] }; let v: objc2_foundation::NSOperatingSystemVersion = unsafe { msg_send![&*info, operatingSystemVersion] }; let langs: Vec<String> = { let l: Retained<NSArray<NSString>> = NSLocale::preferredLanguages(); l.iter().map(|s| s.to_string()).collect() };
    json!({ "system": if v.patchVersion > 0 { format!("{}.{}.{}", v.majorVersion, v.minorVersion, v.patchVersion) } else { format!("{}.{}", v.majorVersion, v.minorVersion) }, "languages": langs })
}
