//! Hearing and speaking: the crate in crates/speech does it, this hands its questions and answers on.
use crate::wire::{Answer, Fault};
use serde_json::Value;
use std::sync::Arc;

pub fn call(op: &str, a: &Value, body: &[u8]) -> Answer { swoopdive_speech::app::call(op, a, body).map_err(|(code, message)| Fault::new(&code, message)) }
/// What happens on its own: `{ k: "speech" | "speech-get", id, … }`, for the engine's page. The process that hears or speaks is this program once more, see `begins`.
pub fn start(emit: Arc<dyn Fn(Value, Vec<u8>) + Send + Sync>) {
    // In a built app it is the program `swoopdive-speech` beside this one: the speech library is fetched and signed by nobody we know, and it has no business in the program that may see and use the screen.
    let me = std::env::current_exe().ok().filter(|_| cfg!(feature = "trial") && !crate::packaged()).map(|file| swoopdive_speech::app::Program { file, args: vec![AS.into()] }); swoopdive_speech::app::start(emit, me);
}
/// The app ends.
pub fn close() { swoopdive_speech::app::close() }
const AS: &str = "--speech";
/// From source only, the first line of `main`, before anything of Tauri: was this program started to hear or to speak? Then it does only that and never comes back.
#[cfg(feature = "trial")]
pub fn begins() { if crate::packaged() { return; } let mut a = std::env::args_os().skip(1); if a.next().is_some_and(|x| x == AS) { swoopdive_speech::worker::main(a) } }
#[cfg(not(feature = "trial"))]
pub fn begins() {}
