//! The logic of SwoopDive, without Node. `js` holds what makes Rust behave like JavaScript where that matters; `modules` holds one file for each
//! file of `src/`, `app` one for each of `app/lib/`. How to add one: docs/RUST-CORE.md.
#[macro_use]
pub mod js;
pub mod proc;
pub mod traps;
pub mod wire;

include!(concat!(env!("OUT_DIR"), "/registry.rs"));

/// What `require('../src/<name>')` (or `app/<name>` for app/lib) gives, when it is ported. The same object each time.
pub fn load(name: &str) -> Option<js::Value> {
    thread_local! { static LOADED: std::cell::RefCell<std::collections::HashMap<String, js::Value>> = Default::default(); }
    if let Some(v) = LOADED.with(|l| l.borrow().get(name).cloned()) {
        return Some(v);
    }
    let v = make(name)?;
    LOADED.with(|l| l.borrow_mut().insert(name.to_string(), v.clone()));
    Some(v)
}
