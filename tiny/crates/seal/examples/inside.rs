//! For the tests on the Mac: the Rust side inside the process of Electron. To macOS that is the same program, so neither has to ask for what the other has made.
//! `SEAL_IN`: a file with lines of base64, sealed by Electron. `SEAL_OUT`: gets one line for each, what Rust has opened, and at last a text sealed by Rust.
use base64::{engine::general_purpose::STANDARD, Engine};
use std::ffi::c_void;
use swoopdive_seal::Seal;

fn work() -> Option<()> {
    let of = |k: &str| std::env::var(k).ok(); let name = of("SEAL_NAME").filter(|n| n.starts_with("Seal Probe"))?; let s = Seal::new(name, "/nonexistent");
    let mut out = vec![]; let quiet = s.state() != "asks";
    for l in std::fs::read_to_string(of("SEAL_IN")?).ok()?.lines() { out.push(if !quiet { "asks".into() } else { match s.open(&STANDARD.decode(l).ok()?) { Ok(p) => STANDARD.encode(&*p), Err(f) => f.code.into() } }); }
    out.push(if !quiet { "asks".into() } else { match s.seal(of("SEAL_TEXT")?.as_bytes()) { Ok(b) => STANDARD.encode(b), Err(f) => f.code.into() } }); std::fs::write(of("SEAL_OUT")?, out.join("\n")).ok()
}
/// What Node calls when it loads an addon.
#[no_mangle]
pub extern "C" fn napi_register_module_v1(_env: *mut c_void, exports: *mut c_void) -> *mut c_void { let _ = std::panic::catch_unwind(work); exports }
