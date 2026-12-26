//! A computer that does not fall asleep, or whose screen stays on too. When that is wanted is decided where it always was (app/lib/awake.js, app/lib/absent-host.js); this takes the
//! place of Electron's powerSaveBlocker: every wish has a number of its own, and only what was begun is ended.
use crate::lock;
use std::any::Any;
use std::collections::HashMap;
use std::sync::{Arc, Mutex};

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Kind { /// The screen stays on, and with it the computer.
    Screen, /// The computer does not fall asleep by itself; the screen may go dark.
    Computer }
impl Kind { /// Electron's own names.
    pub fn of(name: &str) -> Option<Kind> { match name { "prevent-display-sleep" => Some(Kind::Screen), "prevent-app-suspension" => Some(Kind::Computer), _ => None } } }

/// It holds until what `hold` gives back is dropped. When the program ends in any way, the system lets go by itself.
pub trait Keeper: Send + Sync + 'static { fn hold(&self, kind: Kind, why: &str) -> Result<Box<dyn Any + Send>, String>; }
pub fn here() -> Arc<dyn Keeper> { Arc::new(Here) }
struct Here;
impl Keeper for Here { fn hold(&self, kind: Kind, why: &str) -> Result<Box<dyn Any + Send>, String> { system::hold(kind, why) } }

pub struct Awake { keeper: Arc<dyn Keeper>, held: Mutex<HashMap<u64, Box<dyn Any + Send>>> }
impl Awake {
    pub fn new(keeper: Arc<dyn Keeper>) -> Self { Awake { keeper, held: Mutex::default() } }
    /// `id`: the number the engine gave it. The same number twice is one wish.
    pub fn start(&self, id: u64, kind: Kind, why: &str) -> Result<(), String> { let mut h = lock(&self.held); if let std::collections::hash_map::Entry::Vacant(e) = h.entry(id) { e.insert(self.keeper.hold(kind, why)?); } Ok(()) }
    /// Was there one?
    pub fn stop(&self, id: u64) -> bool { lock(&self.held).remove(&id).is_some() }
    pub fn count(&self) -> usize { lock(&self.held).len() }
    /// Nothing is held any more: the engine has begun anew and knows nothing of what it wished before.
    pub fn close(&self) { lock(&self.held).clear(); }
}

#[cfg(target_os = "macos")]
mod system {
    use super::{Any, Kind};
    use objc2_foundation::NSString;
    use std::ffi::c_void;
    #[link(name = "IOKit", kind = "framework")]
    extern "C" { fn IOPMAssertionCreateWithName(kind: *const c_void, level: u32, name: *const c_void, id: *mut u32) -> i32; fn IOPMAssertionRelease(id: u32) -> i32; }
    struct Held(u32);
    impl Drop for Held { fn drop(&mut self) { unsafe { IOPMAssertionRelease(self.0); } } }
    pub fn hold(kind: Kind, why: &str) -> Result<Box<dyn Any + Send>, String> {
        let kind = NSString::from_str(match kind { Kind::Screen => "PreventUserIdleDisplaySleep", Kind::Computer => "PreventUserIdleSystemSleep" }); let why = NSString::from_str(why); let mut id = 0;
        let r = unsafe { IOPMAssertionCreateWithName((&*kind as *const NSString).cast(), 255, (&*why as *const NSString).cast(), &mut id) }; // an NSString is a CFString; 255: on
        if r == 0 { Ok(Box::new(Held(id))) } else { Err(format!("macOS did not take the wish to stay awake ({r:#x})")) }
    }
}

#[cfg(windows)]
mod system {
    //! Windows ties the wish to the thread that said it, and forgets it when that thread ends. So one thread that stays says it for all.
    use super::{lock, Any, Kind};
    use std::sync::{mpsc, Mutex, OnceLock};
    use windows::Win32::System::Power::{SetThreadExecutionState, ES_CONTINUOUS, ES_DISPLAY_REQUIRED, ES_SYSTEM_REQUIRED};
    type Ask = ((i32, i32), mpsc::Sender<bool>);
    fn ask(screen: i32, computer: i32) -> bool {
        static TO: OnceLock<Mutex<mpsc::Sender<Ask>>> = OnceLock::new();
        let to = TO.get_or_init(|| { let (to, asks) = mpsc::channel::<Ask>(); let _ = std::thread::Builder::new().name("swoopdive-awake".into()).spawn(move || { let mut now = (0, 0); while let Ok((by, tell)) = asks.recv() { now.0 += by.0; now.1 += by.1; let ok = say(now); if !ok { now.0 -= by.0; now.1 -= by.1; } let _ = tell.send(ok); } }); Mutex::new(to) });
        let (tell, told) = mpsc::channel(); lock(to).send(((screen, computer), tell)).is_ok() && told.recv().unwrap_or(false)
    }
    fn say((screen, computer): (i32, i32)) -> bool { let mut f = ES_CONTINUOUS; if screen + computer > 0 { f |= ES_SYSTEM_REQUIRED; } if screen > 0 { f |= ES_DISPLAY_REQUIRED; } unsafe { SetThreadExecutionState(f) }.0 != 0 }
    struct Held(Kind);
    impl Drop for Held { fn drop(&mut self) { ask(-((self.0 == Kind::Screen) as i32), -((self.0 == Kind::Computer) as i32)); } }
    pub fn hold(kind: Kind, _why: &str) -> Result<Box<dyn Any + Send>, String> { if ask((kind == Kind::Screen) as i32, (kind == Kind::Computer) as i32) { Ok(Box::new(Held(kind))) } else { Err("Windows did not take the wish to stay awake".into()) } }
}

#[cfg(target_os = "linux")]
use bus as system;
#[cfg(any(target_os = "linux", all(unix, test)))]
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
#[path = "awake_linux.rs"]
mod bus;
#[cfg(not(any(target_os = "macos", windows, target_os = "linux")))]
mod system { use super::{Any, Kind}; pub fn hold(_: Kind, _: &str) -> Result<Box<dyn Any + Send>, String> { Err("this system knows no such wish".into()) } }
