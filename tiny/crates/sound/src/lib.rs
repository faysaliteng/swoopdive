//! What the computer plays (a video, the other side of a call, a game), for SwoopDive to hear, and a computer that stays awake.
//!
//! The engine gets it as the hidden page of the Electron app gave it (app/call/ear.js and worklet.js, measured in tests/today):
//!   one channel (left and right by half), 16 000 samples a second, f32; blocks of 1600, ten a second; silence goes on as zeros while nothing plays;
//!   it begins when `start` comes back, and nothing comes after `stop`; when it ends by itself, "the sound of the computer ended" is told once, and app/lib/hear.js opens it anew, four times at most.
//!
//! What happens when
//!   other loudspeakers, headphones   Mac: nothing, the sound is taken before them. Windows and Linux: it goes on with the new ones, without a word; the time between is silence
//!   nothing plays                    silence, made here where the system gives none (Windows, Linux)
//!   the permission is missing        `Fail::Access` with the sentence of the app; no question of macOS is opened. Taken away meanwhile: `Over`, and the next start says the sentence
//!   the computer sleeps              the time is not counted; afterwards the sound is opened anew, and when that fails `Over` is told
//!   the user ends it in macOS        `Over` (its detail ends in -3817); hear.js opens it again, as it did until now
//!   SwoopDive itself speaks          left out by the system on the Mac and from Windows 10 2004 on (`own_out`); on Linux and older Windows it is heard, there hear.js puts silence in its place (`own`), as it does everywhere
//!
//! `Hear` is the one interface: `start(options, sink)`, `stop()`, `state()`. The systems stand behind `System`, so all of it is tried with a made-up one.
pub mod awake;
pub mod pipe;
#[cfg(any(target_os = "linux", all(unix, test)))] // tried on a Mac too: it needs no more than a line to a server
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
mod linux;
#[cfg(target_os = "macos")]
mod mac;
#[cfg(any(target_os = "linux", all(unix, test)))]
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
mod pulse;
#[cfg(windows)]
mod windows;

use pipe::Pipe;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering::SeqCst};
use std::sync::mpsc::{self, RecvTimeoutError, SyncSender, TrySendError};
use std::sync::{Arc, Mutex, MutexGuard};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant, SystemTime};

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Options { pub rate: u32, pub block: usize }
impl Default for Options { fn default() -> Self { Options { rate: 16000, block: 1600 } } }

/// What the one who listens is told. After `Over` nothing comes any more, until it is started again.
#[derive(Clone, Debug, PartialEq)]
pub enum Told { Sound(Vec<f32>), Over { why: String, detail: String } }
pub type Sink = Box<dyn FnMut(Told) + Send>;

/// The words are those of the Electron app (app/lib/hear-window.js); the user reads them.
#[derive(Clone, Debug, PartialEq)]
pub enum Fail { Access, Other(String) }
pub const NO: &str = "macOS does not let SwoopDive hear what this computer plays. Turn SwoopDive on in System Settings, Privacy & Security, Screen & System Audio Recording.";
pub const ENDED: &str = "the sound of the computer ended";
impl std::fmt::Display for Fail {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result { match self { Fail::Access => f.write_str(NO), Fail::Other(why) => write!(f, "The sound of this computer cannot be heard: {}", why.chars().take(120).collect::<String>()) } }
}

/// A computer whose sound can be heard. `open` is called on a thread of its own and may take some seconds; what it gives back ends the sound when it is dropped.
pub trait System: Send + Sync + 'static {
    /// Has the user allowed it? This never opens a question.
    fn allowed(&self) -> bool { true }
    fn open(&self, feed: Feed) -> Result<Open, Fail>;
}
/// `way`: how it is heard. `own_out`: SwoopDive's own voice is left out by the system.
pub struct Open { pub way: &'static str, pub own_out: bool, pub hold: Box<dyn std::any::Any> }

/// The system this was built for.
pub fn here() -> Arc<dyn System> {
    #[cfg(target_os = "macos")] return Arc::new(mac::Mac);
    #[cfg(windows)] return Arc::new(windows::Windows);
    #[cfg(target_os = "linux")] return Arc::new(linux::Linux(pulse::What::Played));
    #[cfg(not(any(target_os = "macos", windows, target_os = "linux")))] { struct None; impl System for None { fn open(&self, _: Feed) -> Result<Open, Fail> { Err(Fail::Other("no sound".into())) } } Arc::new(None) }
}

/// The microphone, only for Linux: the web view of the older systems hears nothing any more after some openings, and the one that hears is mostly hidden. On the Mac and on Windows the page opens it.
#[cfg(target_os = "linux")]
pub fn mic() -> Arc<dyn System> { Arc::new(linux::Linux(pulse::What::Said)) }
#[cfg(target_os = "linux")]
pub use {linux::{all as mics, news as mic_news, want as want_mic}, pulse::NO_MIC};

type Piece = (u64, u32, Vec<f32>);
enum Word { Changed, Ended(String) }
/// Where a system puts what it hears, from any thread. What still comes from a sound that was closed counts no more.
#[derive(Clone)]
pub struct Feed { to: SyncSender<Piece>, word: Arc<Mutex<Option<(u64, Word)>>>, turn: u64, lost: Arc<AtomicU64> }
impl Feed {
    /// Samples of one channel. This never waits: when nobody takes them for seconds, they are lost, and silence takes their place.
    pub fn sound(&self, rate: u32, x: Vec<f32>) { let n = x.len() as u64; if let Err(TrySendError::Full(_)) = self.to.try_send((self.turn, rate, x)) { self.lost.fetch_add(n, SeqCst); } }
    /// Other loudspeakers, headphones plugged in: it is opened anew, without a word to anybody.
    pub fn changed(&self) { self.say(Word::Changed); }
    pub fn ended(&self, why: impl Into<String>) { self.say(Word::Ended(why.into())); }
    fn say(&self, w: Word) { let mut s = lock(&self.word); if !matches!(&*s, Some((t, Word::Ended(_))) if *t >= self.turn) && s.as_ref().is_none_or(|(t, _)| *t <= self.turn) { *s = Some((self.turn, w)); } }
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct State { pub on: bool, pub way: &'static str, pub own_out: bool, pub blocks: u64, pub silence: u64, pub again: u64, pub lost: u64 }

const TICK: Duration = Duration::from_millis(50);
const SLEPT: Duration = Duration::from_secs(5); // the clock on the wall went on for so long between two looks
const WAITS: Duration = Duration::from_secs(25); // the systems give up by themselves before that
const HELD: usize = 512; // pieces of 10 to 20 ms that wait at most

struct Worker { stop: Arc<AtomicBool>, over: Arc<AtomicBool>, thread: JoinHandle<()> }
pub struct Hear { system: Arc<dyn System>, worker: Mutex<Option<Worker>>, state: Mutex<Arc<Mutex<State>>>, waits: Duration }
impl Hear {
    pub fn new(system: Arc<dyn System>) -> Self { Hear { system, worker: Mutex::new(None), state: Mutex::default(), waits: WAITS } }
    /// Gives back when it hears, or why it does not. When it is on already it stays as it is. `sink` is called on a thread of its own, one thing after the other.
    pub fn start(&self, options: Options, sink: Sink) -> Result<(), Fail> {
        let mut held = lock(&self.worker); if let Some(w) = held.take_if(|w| w.over.load(SeqCst)) { end(w); }
        if held.is_some() { return Ok(()); }
        if !self.system.allowed() { return Err(Fail::Access); }
        if options.rate == 0 || options.block == 0 { return Err(Fail::Other("no such form of sound".into())); }
        let (stop, over) = (Arc::new(AtomicBool::new(false)), Arc::new(AtomicBool::new(false))); let (tell, told) = mpsc::channel(); let state: Arc<Mutex<State>> = Arc::default(); *lock(&self.state) = state.clone(); // each has its own: one that was given up says nothing about the next
        let mut run = Run { system: self.system.clone(), options, sink, state, stop: stop.clone(), over: over.clone() };
        let thread = thread::Builder::new().name("swoopdive-hears".into()).spawn(move || run.go(tell)).map_err(|e| Fail::Other(e.to_string()))?;
        let r = told.recv_timeout(self.waits).unwrap_or_else(|_| Err(Fail::Other("the system did not answer".into())));
        match &r { Ok(()) => *held = Some(Worker { stop, over, thread }), Err(_) => { stop.store(true, SeqCst); } } r
    }
    /// The sound is let go of; when this comes back nothing is heard any more. Also fine when nothing was on.
    pub fn stop(&self) { if let Some(w) = lock(&self.worker).take() { end(w); } }
    pub fn state(&self) -> State { let s = lock(&self.state).clone(); let s = lock(&s).clone(); s }
    pub fn allowed(&self) -> bool { self.system.allowed() }
}
impl Drop for Hear { fn drop(&mut self) { self.stop(); } }
fn end(w: Worker) { w.stop.store(true, SeqCst); if w.thread.thread().id() != thread::current().id() { let _ = w.thread.join(); } } // the one who listens may stop it from inside its own call
pub(crate) fn lock<T>(m: &Mutex<T>) -> MutexGuard<'_, T> { m.lock().unwrap_or_else(|e| e.into_inner()) }

struct Run { system: Arc<dyn System>, options: Options, sink: Sink, state: Arc<Mutex<State>>, stop: Arc<AtomicBool>, over: Arc<AtomicBool> }
impl Run {
    fn go(&mut self, tell: mpsc::Sender<Result<(), Fail>>) {
        let (to, notes) = mpsc::sync_channel(HELD); let lost = Arc::new(AtomicU64::new(0)); let word: Arc<Mutex<Option<(u64, Word)>>> = Arc::default(); let mut turn = 1; let feed = |turn| Feed { to: to.clone(), word: word.clone(), turn, lost: lost.clone() };
        let mut open = match self.system.open(feed(turn)) { Ok(o) => Some(o), Err(e) => { let _ = tell.send(Err(e)); return; } };
        let about = |s: &mut State, o: &Option<Open>| if let Some(o) = o { s.on = true; s.way = o.way; s.own_out = o.own_out; }; about(&mut lock(&self.state), &open);
        if tell.send(Ok(())).is_err() || self.stop.load(SeqCst) { drop(open); self.off(); return; } // nobody waited for it any more
        let t0 = Instant::now(); let mut pipe = Pipe::new(self.options, Duration::ZERO); let mut looked = t0; let mut wall = SystemTime::now(); let mut opened: Vec<Instant> = vec![];
        let why = loop {
            let note = notes.recv_timeout(TICK); if self.stop.load(SeqCst) { break None; } let mut anew = false;
            let (sink, state) = (&mut self.sink, &self.state); let mut out = |b: Vec<f32>| { lock(state).blocks += 1; sink(Told::Sound(b)); };
            match note { Ok((t, rate, x)) if t == turn => pipe.sound(t0.elapsed(), rate, &x, &mut out), Ok(_) | Err(RecvTimeoutError::Timeout) => {} Err(RecvTimeoutError::Disconnected) => break None }
            if let Some((_, w)) = lock(&word).take_if(|(t, _)| *t == turn) { match w { Word::Changed => anew = true, Word::Ended(why) => break Some(why) } }
            if looked.elapsed() >= TICK { looked = Instant::now(); pipe.tick(t0.elapsed(), &mut out); let w = SystemTime::now(); if w.duration_since(wall).is_ok_and(|d| d > SLEPT) { anew = true; } wall = w; let mut s = lock(&self.state); s.silence = pipe.silence(); s.lost = lost.load(SeqCst); }
            if anew { // the computer slept, or other loudspeakers: the old one goes first
                opened.retain(|t| t.elapsed() < Duration::from_secs(10)); if opened.len() >= 5 { break Some("the sound of the computer changes all the time".into()); } opened.push(Instant::now());
                drop(open.take()); turn += 1; match self.system.open(feed(turn)) { Ok(o) => open = Some(o), Err(e) => break Some(e.to_string()) } let mut s = lock(&self.state); s.again += 1; about(&mut s, &open); wall = SystemTime::now();
            }
        };
        drop(open); self.off(); if let Some(detail) = why { if !self.stop.load(SeqCst) { (self.sink)(Told::Over { why: ENDED.into(), detail }); } }
    }
    fn off(&self) { lock(&self.state).on = false; self.over.store(true, SeqCst); }
}
#[cfg(test)]
mod tests;
