fn main() {
    // the sound of the computer needs macOS 13; on 12 the app starts without it
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") { println!("cargo:rustc-link-arg=-Wl,-weak_framework,ScreenCaptureKit"); }
    tauri_build::build()
}
