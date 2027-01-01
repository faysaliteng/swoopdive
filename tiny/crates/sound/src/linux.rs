//! Linux: finds the sound server of the user; everything else is in pulse.rs. No permission is needed.
use crate::{lock, pulse::{self, Desk, What}, Fail, Feed, Open, System};
use std::os::unix::net::UnixStream;
use std::sync::OnceLock;

pub struct Linux(pub What);
impl System for Linux {
    fn open(&self, feed: Feed) -> Result<Open, Fail> {
        let (line, cookie) = reach().map_err(Fail::Other)?; Ok(Open { way: "PulseAudio", own_out: false, hold: Box::new(pulse::open_for(line, cookie, self.0, desk(), feed)?) })
    }
}
fn reach() -> Result<(UnixStream, Vec<u8>), String> { let place = pulseaudio::socket_path_from_env().ok_or("neither PipeWire nor PulseAudio is running")?; let line = UnixStream::connect(&place).map_err(|e| e.to_string())?; Ok((line, pulseaudio::cookie_path_from_env().and_then(|f| std::fs::read(f).ok()).unwrap_or_default())) }
fn desk() -> &'static Desk { static DESK: OnceLock<Desk> = OnceLock::new(); DESK.get_or_init(Desk::default) }
/// The microphone that the user has chosen, by the name that they read; "": the usual one. It counts from the next opening on.
pub fn want(name: &str) { lock(desk()).want = name.trim().to_string(); }
/// What is open and what there is, when it is something else than at `turn`: (turn, name, id, why another one, the names of all).
pub fn news(turn: u64) -> Option<(u64, String, String, &'static str, Vec<String>)> { let d = lock(desk()); (d.turn != turn).then(|| (d.turn, d.now.name.clone(), d.now.id.clone(), d.other, d.all.iter().map(|o| o.name.clone()).collect())) }
/// All that are there, without opening one: (id, name, is it the usual one).
pub fn all() -> Result<Vec<(String, String, bool)>, String> { let (line, cookie) = reach()?; let (l, u) = pulse::list(line, cookie)?; Ok(l.into_iter().map(|o| { let usual = o.id == u; (o.id, o.name, usual) }).collect()) }
