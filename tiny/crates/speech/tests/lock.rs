//! What the app fetches is what app/package-lock.json names: the same packages, the same checksums.
#![cfg(feature = "app")]
use swoopdive_speech::library::{ADDRESS, ARCHIVES, VERSION};
#[test]
fn as_in_the_lock_file() {
    assert!(swoopdive_speech::library::archive().is_some(), "no speech library for the computer this runs on");
    let lock: serde_json::Value = serde_json::from_str(include_str!("../../../../app/package-lock.json")).unwrap();
    for a in ARCHIVES {
        let (name, _) = a.file.split_once("/-/").unwrap(); let p = &lock["packages"][format!("node_modules/{name}")];
        assert_eq!(p["resolved"].as_str(), Some(format!("{ADDRESS}{}", a.file).as_str())); assert_eq!(p["integrity"].as_str(), Some(a.sum), "{name}"); assert_eq!(p["version"].as_str(), Some(VERSION));
    }
}
