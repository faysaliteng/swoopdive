//! The key on Linux: a password in the keyring of the desktop, by the rules of Electron 43.8.11 (components/os_crypt/sync/key_storage_{util_linux,linux,libsecret,kwallet}.cc
//! and kwallet_dbus.cc, base/nix/xdg_util.cc), so that the entry of the Electron version is found:
//!
//! * Secret Service (GNOME Keyring, KeePassXC and others): the entry with the attribute `application` = the app's name; a new one also bears
//!   `xdg:schema` = `chrome_libsecret_os_crypt_password_v2` and the label "Chromium Safe Storage", as libsecret writes it.
//! * KWallet: folder "Chromium Keys", key "Chromium Safe Storage". These two are fixed in Chromium: the app's name is only told to KWallet as the one who asks, so every Electron app
//!   of a KDE desktop has the same password.
//!
//! Which of the two it is goes by the desktop, as in Chromium, with SwoopDive's own rule on top (app/lib/linux.js): on a desktop that Chromium does not know it is the Secret
//! Service when one answers. Without any, Chromium would seal with a password that everybody knows. SwoopDive never did that and does not here: `Key::Linux(None)`.
use super::{How, Why};
use crate::format::{new_password, Key};
use secret_service::blocking::{Collection, SecretService};
use secret_service::{EncryptionType, Error};
use std::collections::HashMap;
use std::path::Path;
use std::time::Duration;
use zbus::blocking::{connection::Builder, Connection, Proxy};
use zeroize::Zeroizing;

const LABEL: &str = "Chromium Safe Storage";
const FOLDER: &str = "Chromium Keys";
const SCHEMA: &str = "chrome_libsecret_os_crypt_password_v2";
const PATIENCE: Duration = Duration::from_secs(12); // for one answer of the keyring; what the user is asked comes in a message of its own and may take as long as it likes

#[derive(Debug, PartialEq, Eq, Clone, Copy)]
enum Store { Libsecret, KWallet(u8), Basic }

/// `--password-store`, or else the desktop. `Basic`: Chromium knows no keyring for it.
fn store_for(chosen: Option<&str>, env: &dyn Fn(&str) -> Option<String>) -> Store {
    match chosen { Some("kwallet") => return Store::KWallet(4), Some("kwallet5") => return Store::KWallet(5), Some("kwallet6") => return Store::KWallet(6), Some("gnome-libsecret") => return Store::Libsecret, Some("basic") => return Store::Basic, _ => {} }
    let kde = env("KDE_SESSION_VERSION");
    for d in env("XDG_CURRENT_DESKTOP").unwrap_or_default().split(':').map(str::trim) {
        match d { "Unity" | "Deepin" | "GNOME" | "X-Cinnamon" | "Pantheon" | "XFCE" | "UKUI" | "COSMIC" => return Store::Libsecret, "KDE" => return Store::KWallet(match kde.as_deref() { Some("5") => 5, Some("6") => 6, _ => 4 }), "LXQt" => return Store::Basic, _ => {} }
    }
    match env("DESKTOP_SESSION").unwrap_or_default().as_str() { "deepin" | "gnome" | "mate" | "xubuntu" | "ukui" => return Store::Libsecret, "kde4" | "kde-plasma" => return Store::KWallet(4), "kde" => return if kde.is_some() { Store::KWallet(4) } else { Store::Basic }, s if s.contains("xfce") => return Store::Libsecret, _ => {} }
    if env("GNOME_DESKTOP_SESSION_ID").is_some() { return Store::Libsecret; }
    if env("KDE_FULL_SESSION").is_some() && kde.is_some() { return Store::KWallet(4); } Store::Basic
}
fn chosen() -> Option<String> { std::env::args().find_map(|a| a.strip_prefix("--password-store=").map(str::to_owned)) }
fn mine() -> Store { store_for(chosen().as_deref(), &|k| std::env::var(k).ok()) }

pub fn store() -> &'static str { match mine() { Store::Libsecret => "gnome_libsecret", Store::KWallet(5) => "kwallet5", Store::KWallet(6) => "kwallet6", Store::KWallet(_) => "kwallet", Store::Basic if chosen().is_none() && Vault::there() => "gnome_libsecret", Store::Basic => "basic_text" } }

pub(crate) fn key(name: &str, _dir: &Path, how: How) -> Result<Key, Why> {
    let got = match mine() { Store::KWallet(n) => kwallet(n, name, how), Store::Basic if chosen().is_some() => Err(Why::NoStore), _ => libsecret(name, how) };
    match got { Ok(p) => Ok(Key::linux(Some(p.as_bytes()))), Err(Why::NoStore) => Ok(Key::linux(None)), Err(w) => Err(w) }
}
fn bus(patience: Option<Duration>) -> Result<Connection, Why> { let b = Builder::session().map_err(|_| Why::NoStore)?; match patience { Some(t) => b.method_timeout(t), None => b }.build().map_err(|_| Why::NoStore) }

struct Vault;
impl Vault {
    /// Sealed on the way when the keyring can do that; every one that libsecret speaks with can be spoken to without, too.
    fn open() -> Result<SecretService<'static>, Why> { let c = bus(Some(PATIENCE))?; SecretService::connect_with_existing(EncryptionType::Dh, c.clone()).or_else(|_| SecretService::connect_with_existing(EncryptionType::Plain, c)).map_err(|_| Why::NoStore) }
    fn there() -> bool { Vault::open().is_ok() }
}
fn why(e: Error) -> Why { match e { Error::Prompt | Error::Locked => Why::Refused, Error::Unavailable => Why::NoStore, Error::Crypto(_) => Why::Failed("the keyring: not readable".into()), Error::NoResult => Why::Failed("the keyring: no result".into()), Error::PromptDisconnected => Why::Failed("the keyring closed".into()), _ => Why::Failed("the keyring: no answer".into()) } }
fn text(b: Vec<u8>) -> Result<Zeroizing<String>, Why> { String::from_utf8(b).map(Zeroizing::new).map_err(|_| Why::Failed("the keyring: no text".into())) }

fn libsecret(name: &str, how: How) -> Result<Zeroizing<String>, Why> {
    let s = Vault::open()?; let found = s.search_items(HashMap::from([("application", name)])).map_err(why)?;
    if let Some(i) = found.unlocked.first() { return text(i.get_secret().map_err(why)?); }
    if let Some(i) = found.locked.first() { if how == How::Quiet { return Err(Why::Asks); } i.unlock().map_err(why)?; if i.is_locked().map_err(why)? { return Err(Why::Refused); } return text(i.get_secret().map_err(why)?); }
    // Some keyrings tell nothing of what they hold while they are locked: then "there is none" is no answer yet.
    let home: Option<Collection> = match s.get_default_collection() { Ok(c) => Some(c), Err(Error::NoResult) => None, Err(e) => return Err(why(e)) };
    if let Some(c) = &home {
        if c.is_locked().map_err(why)? {
            if how == How::Quiet { return Err(Why::Asks); } c.unlock().map_err(why)?; if c.is_locked().map_err(why)? { return Err(Why::Refused); }
            if let Some(i) = s.search_items(HashMap::from([("application", name)])).map_err(why)?.unlocked.first() { return text(i.get_secret().map_err(why)?); }
        }
    }
    if how != How::Make { return Err(Why::New(home.is_none())); }
    let c = match home { Some(c) => c, None => s.create_collection("Default keyring", "default").map_err(why)? }; if c.is_locked().map_err(why)? { c.unlock().map_err(why)?; }
    let p = new_password().map_err(|_| Why::Failed("no random numbers".into()))?;
    let i = c.create_item(LABEL, HashMap::from([("application", name), ("xdg:schema", SCHEMA)]), p.as_bytes(), true, "text/plain").map_err(why)?;
    let back = text(i.get_secret().map_err(why)?)?; if *back == *p { Ok(back) } else { Err(Why::Failed("the keyring did not keep it".into())) }
}

fn kwallet(n: u8, name: &str, how: How) -> Result<Zeroizing<String>, Why> {
    let end = if n == 4 { String::new() } else { n.to_string() }; let (service, path) = (format!("org.kde.kwalletd{end}"), format!("/modules/kwalletd{end}"));
    let c = bus(Some(PATIENCE))?; let at = |c: &Connection| Proxy::new(c, service.clone(), path.clone(), "org.kde.KWallet").map_err(|_| Why::NoStore); let w = at(&c)?;
    let dead = |_| Why::NoStore; let mute = |_| Why::Failed("KWallet: no answer".into());
    let on: bool = match w.call("isEnabled", &()) { Ok(b) => b, Err(_) => { // not started yet
        if let Ok(k) = Proxy::new(&c, "org.kde.klauncher", "/KLauncher", "org.kde.KLauncher") { let none: Vec<String> = vec![]; let _ = k.call_method("start_service_by_desktop_name", &(format!("kwalletd{end}"), &none, &none, "", false)); } w.call("isEnabled", &()).map_err(dead)? } };
    if !on { return Err(Why::NoStore); } let wallet: String = w.call("networkWallet", &()).map_err(dead)?;
    if how == How::Quiet && !w.call::<_, _, bool>("isOpen", &(&wallet,)).map_err(mute)? { return Err(Why::Asks); }
    let slow = bus(None)?; let handle: i32 = at(&slow)?.call("open", &(&wallet, 0i64, name)).map_err(mute)?; if handle < 0 { return Err(Why::Refused); } // this answer comes when the user has given theirs
    let got = in_wallet(&w, handle, name, how); let _ = w.call::<_, _, i32>("close", &(handle, false, name)); got
}
fn in_wallet(w: &Proxy, h: i32, name: &str, how: How) -> Result<Zeroizing<String>, Why> {
    let mute = |_| Why::Failed("KWallet: no answer".into()); let folder: bool = w.call("hasFolder", &(h, FOLDER, name)).map_err(mute)?;
    let read = || w.call::<_, _, String>("readPassword", &(h, FOLDER, LABEL, name)).map(Zeroizing::new).map_err(mute);
    if folder && w.call::<_, _, bool>("hasEntry", &(h, FOLDER, LABEL, name)).map_err(mute)? {
        if w.call::<_, _, i32>("entryType", &(h, FOLDER, LABEL, name)).map_err(mute)? != 1 { return Err(Why::Failed("KWallet: the entry is no password".into())); } // Chromium deletes it; that is not ours to do
        let p = read()?; if !p.is_empty() { return Ok(p); }
    }
    if how != How::Make { return Err(Why::New(false)); }
    if !folder && !w.call::<_, _, bool>("createFolder", &(h, FOLDER, name)).map_err(mute)? { return Err(Why::Failed("KWallet: no folder".into())); }
    let p = new_password().map_err(|_| Why::Failed("no random numbers".into()))?; if w.call::<_, _, i32>("writePassword", &(h, FOLDER, LABEL, p.as_str(), name)).map_err(mute)? != 0 { return Err(Why::Failed("KWallet: not written".into())); }
    let back = read()?; if *back == *p { Ok(back) } else { Err(Why::Failed("KWallet did not keep it".into())) }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn on(vars: &[(&str, &str)]) -> Store { store_for(None, &|k| vars.iter().find(|(n, _)| *n == k).map(|(_, v)| v.to_string())) }
    #[test]
    fn the_desktop_decides_as_in_chromium() {
        use Store::*;
        for (d, s) in [("GNOME", Libsecret), ("ubuntu:GNOME", Libsecret), ("Unity:Unity7:ubuntu", Libsecret), ("XFCE", Libsecret), ("X-Cinnamon", Libsecret), ("COSMIC", Libsecret), ("LXQt", Basic), ("sway", Basic), ("", Basic)] { assert_eq!(on(&[("XDG_CURRENT_DESKTOP", d)]), s, "{d}"); }
        for (v, n) in [("5", 5), ("6", 6), ("4", 4), ("", 4)] { assert_eq!(on(&[("XDG_CURRENT_DESKTOP", "KDE"), ("KDE_SESSION_VERSION", v)]), KWallet(n)); }
        assert_eq!(on(&[("DESKTOP_SESSION", "mate")]), Libsecret); assert_eq!(on(&[("DESKTOP_SESSION", "kde")]), Basic); assert_eq!(on(&[("DESKTOP_SESSION", "kde"), ("KDE_SESSION_VERSION", "5")]), KWallet(4)); assert_eq!(on(&[("GNOME_DESKTOP_SESSION_ID", "x")]), Libsecret);
        assert_eq!(store_for(Some("kwallet6"), &|_| None), KWallet(6)); assert_eq!(store_for(Some("basic"), &|_| Some("GNOME".into())), Basic);
    }
}
