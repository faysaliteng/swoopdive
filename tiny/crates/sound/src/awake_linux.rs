//! Every desktop has its own door, tried one after the other as Chromium does. The wish belongs to the connection: when it is closed, or the program ends, the desktop forgets it.
use super::{Any, Kind};
use std::{sync::mpsc, thread, time::Duration};
use zbus::{blocking::{connection::Builder, Connection}, zvariant::OwnedFd};
const ME: &str = "SwoopDive";
struct Held { _bus: Connection, _fd: Option<OwnedFd> }
fn desktop(kind: Kind, why: &str) -> zbus::Result<Held> {
    let bus = Builder::session()?.method_timeout(Duration::from_secs(3)).build()?; let screen = kind == Kind::Screen; let r = {
        let say = |to: &str, path: &str, face: &str| bus.call_method(Some(to), path, Some(face), "Inhibit", &(ME, why)).map(|_| ());
        bus.call_method(Some("org.gnome.SessionManager"), "/org/gnome/SessionManager", Some("org.gnome.SessionManager"), "Inhibit", &(ME, 0u32, why, if screen { 12u32 } else { 4u32 })).map(|_| ()) // 4: no sleep, 8: the desktop does not count as idle
            .or_else(|e| if screen { say("org.freedesktop.ScreenSaver", "/org/freedesktop/ScreenSaver", "org.freedesktop.ScreenSaver").or_else(|_| say("org.freedesktop.ScreenSaver", "/ScreenSaver", "org.freedesktop.ScreenSaver")) } else { say("org.freedesktop.PowerManagement", "/org/freedesktop/PowerManagement/Inhibit", "org.freedesktop.PowerManagement.Inhibit") }.map_err(|_| e))
    }; r.map(|_| Held { _bus: bus, _fd: None })
}
/// Without a desktop that knows the wish: the system itself does not count as idle.
fn login(why: &str) -> zbus::Result<Held> { let bus = Builder::system()?.method_timeout(Duration::from_secs(3)).build()?; let fd = bus.call_method(Some("org.freedesktop.login1"), "/org/freedesktop/login1", Some("org.freedesktop.login1.Manager"), "Inhibit", &("idle", ME, why, "block"))?.body().deserialize::<OwnedFd>()?; Ok(Held { _bus: bus, _fd: Some(fd) }) }
pub fn hold(kind: Kind, why: &str) -> Result<Box<dyn Any + Send>, String> {
    let why = why.to_owned(); let (tell, told) = mpsc::channel(); // on a thread of its own: a blocking call must not be made from inside an async one, and a bus that hangs holds nobody up
    thread::spawn(move || { let _ = tell.send(desktop(kind, &why).or_else(|e| login(&why).map_err(|_| e)).map(|h| Box::new(h) as Box<dyn Any + Send>).map_err(|e| format!("this desktop did not take the wish to stay awake: {e}"))); });
    told.recv_timeout(Duration::from_secs(15)).unwrap_or_else(|_| Err("the desktop did not answer".into()))
}
