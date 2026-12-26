//! Linux: finds the sound server of the user; everything else is in pulse.rs. No permission is needed.
use crate::{pulse::{self, What}, Fail, Feed, Open, System};
use std::os::unix::net::UnixStream;

pub struct Linux(pub What);
impl System for Linux {
    fn open(&self, feed: Feed) -> Result<Open, Fail> {
        let place = pulseaudio::socket_path_from_env().ok_or_else(|| Fail::Other("neither PipeWire nor PulseAudio is running".into()))?; let line = UnixStream::connect(&place).map_err(|e| Fail::Other(e.to_string()))?;
        let cookie = pulseaudio::cookie_path_from_env().and_then(|f| std::fs::read(f).ok()).unwrap_or_default(); Ok(Open { way: "PulseAudio", own_out: false, hold: Box::new(pulse::open(line, cookie, self.0, feed)?) })
    }
}
