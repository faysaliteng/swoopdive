//! The app's own file src/seal.rs, as it stands there, on the wire of the app. Only what asks no keyring and touches no real folder.
#[allow(dead_code)]
#[path = "../../../src/wire.rs"]
mod wire;
#[path = "../../../src/seal.rs"]
mod seal;
use serde_json::json;

#[test]
fn the_app_reaches_it() {
    let store = seal::call("kind", &json!({}), &[]).unwrap().0; if cfg!(target_os = "macos") { assert_eq!(store, "keychain"); assert_eq!(seal::call("there", &json!({}), &[]).unwrap().0, true); }
    assert_eq!(seal::call("nothing", &json!({}), &[]).unwrap_err().code, "ENOSYS"); assert_eq!(seal::call("close", &json!({ "dir": "here" }), b"x").unwrap_err().code, "EINVAL"); let d = std::path::PathBuf::from(env!("CARGO_TARGET_TMPDIR")).join(format!("glue-{}", std::process::id())); std::fs::create_dir_all(d.join("old")).unwrap(); std::fs::write(d.join("old/settings.json"), "{}").unwrap();
    let r = seal::call("take_over", &json!({ "from": d.join("old"), "dir": d.join("new") }), &[]).unwrap().0; assert_eq!((r["how"].as_str(), r["taken"][0].as_str(), r["oldUsedSince"].as_bool()), (Some("taken"), Some("settings.json"), Some(false))); assert!(d.join("new/settings.json").exists());
    assert_eq!(seal::call("settle", &json!({ "dir": d.join("new") }), &[]).unwrap().0["paths"], 0); std::fs::remove_dir_all(&d).unwrap();
}
