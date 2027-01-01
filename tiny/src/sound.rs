//! The sound of the computer and a computer that stays awake, for the engine. It takes the place of the hidden page app/call and of Electron's powerSaveBlocker; the work is done in crates/sound.
//!
//! ops (some take seconds, so never on the thread of the windows):
//!   start { n? }        → { ok: true } | { ok: false, error, needsAccess? }: what `open(true)` of app/lib/hear-window.js gave back, in the same words
//!   stop  { n? }        → { ok: true }; when it comes back nothing is sent any more
//!   state               → { on, way, ownOut, allowed, blocks, silence, again, lost, awake }
//!   awake { id, kind }  → { ok, error? }; kind: 'prevent-display-sleep' | 'prevent-app-suspension'; id: a number of the engine's own, since `powerSaveBlocker.start` gives one back at once
//!   rest  { id }        → { ok: was there one? }
//!   mic, mic-stop { n?, want? } → the same as start and stop, for the microphone, only on Linux: { ok: false, none } says that there is none, every other error that the page has to open it as on the other systems; `want`: the name of the one that the user has chosen
//!   mics                → { ok: true, mics: [{ id, name, usual }] }, only on Linux: those that are there, without opening one
//!   reset               → everything is let go of (`start(emit)` does it too: an engine that begins anew knows nothing of before)
//! `n` counts up with every start and stop. The calls may overtake each other on their way; a start that is older than the last stop is not done.
//!
//! what is sent by itself:
//!   { part: 'sound', kind: 'sound' } and 1600 samples as f32, little end first: `hears.hear(new Float32Array(Uint8Array.prototype.slice.call(bytes).buffer))` (copied, since a Float32Array has to begin at a multiple of 4; the slice of a Buffer would be no copy)
//!   { part: 'sound', kind: 'over', why, detail }: `hears.lost(why)`; nothing comes any more until the next start
//!   { part: 'mic', … }: the same two for the microphone, 512 samples at a time as the page gives them; before the first sound, and when there are others, { part: 'mic', kind: 'open', name, id, other, names }
use crate::wire::{int, text, Answer, Fault};
use serde_json::{json, Value};
use std::sync::{Arc, Mutex, MutexGuard, OnceLock};
use swoopdive_sound::{awake::{self, Awake, Kind}, Fail, Hear, Options, Told};

type Emit = Arc<dyn Fn(Value, Vec<u8>) + Send + Sync>;
struct All { hear: Hear, awake: Awake, emit: Mutex<Option<Emit>>, stopped: Mutex<u64>, #[cfg(target_os = "linux")] mic: (Hear, Mutex<u64>) }
static ALL: OnceLock<All> = OnceLock::new();
fn all() -> &'static All { ALL.get_or_init(|| made(Hear::new(swoopdive_sound::here()), Awake::new(awake::here()))) }
fn made(hear: Hear, awake: Awake) -> All { All { hear, awake, emit: Mutex::default(), stopped: Mutex::default(), #[cfg(target_os = "linux")] mic: (Hear::new(swoopdive_sound::mic()), Mutex::default()) } }
fn lock<T>(m: &Mutex<T>) -> MutexGuard<'_, T> { m.lock().unwrap_or_else(|e| e.into_inner()) }
#[cfg(test)]
pub fn made_up(hear: Hear, awake: Awake) { let _ = ALL.set(made(hear, awake)); }

pub fn start(emit: Emit) { reset(); *lock(&all().emit) = Some(emit); }
fn reset() { let a = all(); let mut s = lock(&a.stopped); a.hear.stop(); a.awake.close(); *s = 0; #[cfg(target_os = "linux")] { let mut s = lock(&a.mic.1); a.mic.0.stop(); *s = 0; } }
fn tell(emit: Emit, part: &'static str) -> swoopdive_sound::Sink { Box::new(move |t| match t { Told::Sound(x) => emit(json!({ "part": part, "kind": "sound" }), x.iter().flat_map(|v| v.to_le_bytes()).collect()), Told::Over { why, detail } => emit(json!({ "part": part, "kind": "over", "why": why, "detail": detail }), vec![]) }) }

#[cfg(target_os = "linux")]
fn tell_mic(emit: Emit) -> swoopdive_sound::Sink { let mut turn = 0; let mut on = tell(emit.clone(), "mic"); Box::new(move |t| { if let Told::Sound(_) = t { if let Some((n, name, id, other, names)) = swoopdive_sound::mic_news(turn) { turn = n; emit(json!({ "part": "mic", "kind": "open", "name": name, "id": id, "other": other, "names": names }), vec![]); } } on(t) }) }

pub fn call(op: &str, a: &Value, _body: &[u8]) -> Answer {
    let all = all(); let ok = |v: Value| Ok((v, vec![]));
    match op {
        "start" => {
            let stopped = lock(&all.stopped); let n = int(a, "n"); if n > 0 && n < *stopped { return ok(json!({ "ok": false, "error": "stopped before it began" })); }
            let Some(emit) = lock(&all.emit).clone() else { return Err(Fault::new("EINVAL", "nobody takes the sound")) };
            let r = all.hear.start(Options::default(), tell(emit, "sound"));
            ok(match r { Ok(()) => json!({ "ok": true }), Err(e) => { let mut v = json!({ "ok": false, "error": e.to_string() }); if e == Fail::Access { v["needsAccess"] = json!(true); } v } })
        }
        "stop" => { let mut stopped = lock(&all.stopped); *stopped = (*stopped).max(int(a, "n")); all.hear.stop(); ok(json!({ "ok": true })) }
        #[cfg(target_os = "linux")]
        "mic" => {
            let (mic, stopped) = &all.mic; let stopped = lock(stopped); let n = int(a, "n"); if n > 0 && n < *stopped { return ok(json!({ "ok": false, "error": "stopped before it began" })); }
            let Some(emit) = lock(&all.emit).clone() else { return Err(Fault::new("EINVAL", "nobody takes the sound")) };
            swoopdive_sound::want_mic(text(a, "want")); ok(match mic.start(Options { block: 512, ..Options::default() }, tell_mic(emit)) { Ok(()) => json!({ "ok": true }), Err(Fail::Other(why)) => json!({ "ok": false, "none": why == swoopdive_sound::NO_MIC, "error": why }), Err(e) => json!({ "ok": false, "error": e.to_string() }) })
        }
        #[cfg(target_os = "linux")]
        "mic-stop" => { let (mic, stopped) = &all.mic; let mut stopped = lock(stopped); *stopped = (*stopped).max(int(a, "n")); mic.stop(); ok(json!({ "ok": true })) }
        #[cfg(target_os = "linux")]
        "mics" => ok(match swoopdive_sound::mics() { Ok(l) => json!({ "ok": true, "mics": l.into_iter().map(|(id, name, usual)| json!({ "id": id, "name": name, "usual": usual })).collect::<Vec<_>>() }), Err(e) => json!({ "ok": false, "error": e }) }),
        "state" => { let s = all.hear.state(); ok(json!({ "on": s.on, "way": s.way, "ownOut": s.own_out, "allowed": all.hear.allowed(), "blocks": s.blocks, "silence": s.silence, "again": s.again, "lost": s.lost, "awake": all.awake.count() })) }
        "awake" => { let Some(kind) = Kind::of(text(a, "kind")) else { return Err(Fault::new("EINVAL", "no such kind of staying awake")) }; ok(match all.awake.start(int(a, "id"), kind, "SwoopDive is working") { Ok(()) => json!({ "ok": true }), Err(e) => json!({ "ok": false, "error": e }) }) }
        "rest" => ok(json!({ "ok": all.awake.stop(int(a, "id")) })),
        "reset" => { reset(); ok(json!({ "ok": true })) }
        _ => Err(Fault::new("ENOSYS", format!("sound: no such call: {op}"))),
    }
}
