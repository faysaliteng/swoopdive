//! What goes between us and the sound server of Linux: PulseAudio, or PipeWire, which speaks the same words. We take the monitor of the loudspeakers, so everything that is played, our own voice with it; or the microphone.
//! It stands by itself, without a system, so that it is tried with a made-up server on any computer.
use crate::pipe::{mono, Form};
use crate::{Fail, Feed};
use pulseaudio::protocol::{self as p, Command, CommandReply, CommandTag, Prop, SubscriptionEventFacility, SubscriptionMask, TagStructReader};
use std::ffi::{CStr, CString};
use std::io::{BufReader, Read, Write};
use std::net::Shutdown;
use std::os::unix::net::UnixStream;
use std::thread::{self, JoinHandle};
use std::time::Duration;

const RATE: u32 = 48000;
const LOOK: u32 = 1000; // the number of the question which loudspeakers are the usual ones now
const MOST: u32 = 8 * 1024 * 1024; // no message is longer; one that says so is broken

/// What is heard: what the computer plays, or what is said into its microphone.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum What { Played, Said }
/// The words when there is none: the one who asks tells them apart from a server that does not answer.
pub const NO_MIC: &str = "no microphone";

pub struct Held { line: UnixStream, thread: Option<JoinHandle<()>> }
impl Drop for Held { fn drop(&mut self) { let _ = self.line.shutdown(Shutdown::Both); if let Some(t) = self.thread.take() { let _ = t.join(); } } }

enum Came { Sound(Vec<u8>), Said(Vec<u8>) }
struct Line { from: BufReader<UnixStream>, to: UnixStream, version: u16 }
impl Line {
    /// One whole message; so the next one always begins where it should.
    fn next(&mut self) -> Result<Came, String> {
        let d = p::read_descriptor(&mut self.from).map_err(words)?; if d.length > MOST { return Err("the sound server sent something unreadable".into()); }
        let mut b = vec![0; d.length as usize]; self.from.read_exact(&mut b).map_err(|e| e.to_string())?; Ok(if d.channel == u32::MAX { Came::Said(b) } else { Came::Sound(b) })
    }
    fn say(&mut self, n: u32, c: &Command) -> Result<(), String> { let mut b = vec![]; p::write_command_message(&mut b, n, c, self.version).map_err(words)?; self.to.write_all(&b).map_err(|e| e.to_string()) }
    fn reply<T>(&self, b: &[u8], n: u32, read: impl FnOnce(&mut TagStructReader<'_>) -> Result<T, p::ProtocolError>) -> Option<Result<T, String>> {
        let mut r = b; let mut t = TagStructReader::new(&mut r, self.version); let (tag, of) = (t.read_enum::<CommandTag>().ok()?, t.read_u32().ok()?); if of != n { return None; }
        match tag { CommandTag::Reply => Some(read(&mut t).map_err(words)), CommandTag::Error => Some(Err(t.read_enum::<p::PulseError>().map_or("the sound server said no".into(), |e| format!("the sound server said no: {e:?}")))), _ => None }
    }
    /// Asks, and waits for the answer to it; what comes between is nothing we need yet.
    fn ask<T>(&mut self, n: u32, c: &Command, read: impl Fn(&mut TagStructReader<'_>) -> Result<T, p::ProtocolError>) -> Result<T, String> {
        self.say(n, c)?; for _ in 0..10000 { if let Came::Said(b) = self.next()? { if let Some(r) = self.reply(&b, n, &read) { return r; } } } Err("the sound server did not answer".into())
    }
    fn get<T: CommandReply>(&mut self, n: u32, c: &Command) -> Result<T, String> { let v = self.version; self.ask(n, c, move |t| T::read(t, v)) }
}
fn words(e: p::ProtocolError) -> String { match e { p::ProtocolError::Io(e) if matches!(e.kind(), std::io::ErrorKind::WouldBlock | std::io::ErrorKind::TimedOut) => "the sound server did not answer".into(), e => e.to_string() } }

/// `line`: the open connection; `cookie`: what the server knows its user by.
pub fn open(line: UnixStream, cookie: Vec<u8>, what: What, feed: Feed) -> Result<Held, Fail> { begin(line, cookie, what, feed).map_err(Fail::Other) }
fn begin(line: UnixStream, cookie: Vec<u8>, what: What, feed: Feed) -> Result<Held, String> {
    let io = |e: std::io::Error| e.to_string(); let wait = Some(Duration::from_secs(5)); line.set_read_timeout(wait).map_err(io)?; line.set_write_timeout(wait).map_err(io)?; // only for the beginning
    let mut l = Line { from: BufReader::with_capacity(65536, line.try_clone().map_err(io)?), to: line.try_clone().map_err(io)?, version: p::MAX_VERSION };
    let hello: p::AuthReply = l.get(0, &Command::Auth(p::AuthParams { version: p::MAX_VERSION, supports_shm: false, supports_memfd: false, cookie }))?; l.version = hello.version.min(p::MAX_VERSION);
    let mut me = p::Props::new(); me.set(Prop::ApplicationName, c"SwoopDive"); me.set(Prop::ApplicationProcessId, CString::new(std::process::id().to_string()).unwrap_or_default()); let _: p::SetClientNameReply = l.get(1, &Command::SetClientName(me))?;
    l.ask(2, &Command::Subscribe(SubscriptionMask::SERVER), |_| Ok(()))?; let from = usual(what, &l.get::<p::ServerInfo>(3, &Command::GetServerInfo)?).ok_or(if what == What::Said { NO_MIC } else { "no loudspeakers" })?;
    let mut props = p::Props::new(); props.set(Prop::MediaName, if what == What::Said { c"Microphone" } else { c"What this computer plays" }); let form = p::SampleSpec { format: p::SampleFormat::Float32Le, channels: 2, sample_rate: RATE };
    let got: p::CreateRecordStreamReply = l.get(4, &Command::CreateRecordStream(p::RecordStreamParams { sample_spec: form, channel_map: p::ChannelMap::stereo(), source_name: Some(from.clone()), props, buffer_attr: p::stream::BufferAttr { fragment_size: RATE / 50 * 8, ..Default::default() }, flags: p::stream::StreamFlags { adjust_latency: true, ..Default::default() }, ..Default::default() }))?; // a fiftieth of a second at a time
    if got.sample_spec.format != p::SampleFormat::Float32Le || got.sample_spec.channels == 0 || got.sample_spec.sample_rate == 0 { return Err("the sound server gives another form of sound".into()); }
    line.set_read_timeout(None).map_err(io)?; let (rate, channels) = (got.sample_spec.sample_rate, got.sample_spec.channels as usize);
    let thread = thread::Builder::new().name("swoopdive-pulse".into()).spawn(move || { if let Err(e) = hear(&mut l, what, &from, rate, channels, &feed) { feed.ended(e); } }).map_err(io)?; Ok(Held { line, thread: Some(thread) })
}
/// The name of the source. A computer without a microphone names the monitor of its loudspeakers as the usual one: that is none.
fn usual(what: What, i: &p::ServerInfo) -> Option<CString> {
    let n = if what == What::Said { &i.default_source_name } else { &i.default_sink_name }.clone().filter(|n| !n.is_empty() && !n.to_bytes().starts_with(b"@"))?;
    if what == What::Said { return Some(n).filter(|n| !n.to_bytes().ends_with(b".monitor")); } CString::new([n.to_bytes(), b".monitor"].concat()).ok()
}

/// Until the line is closed, by us or by the server; the first counts no more, the second is told.
fn hear(l: &mut Line, what: What, from: &CStr, rate: u32, channels: usize, feed: &Feed) -> Result<(), String> {
    let mut held: Vec<u8> = vec![]; let one = Form::F32.size() * channels;
    loop {
        match l.next()? {
            Came::Sound(b) => { held.extend_from_slice(&b); let n = held.len() / one; if n > 0 { feed.sound(rate, mono(channels, n, |f, c| Form::F32.at(&held, f * channels + c))); held.drain(..n * one); } }
            Came::Said(b) => {
                if let Some(r) = l.reply(&b, LOOK, |t| t.read::<p::ServerInfo>()) { if r.is_ok_and(|i| usual(what, &i).map_or(what == What::Said, |now| now.as_c_str() != from)) { feed.changed(); return Ok(()); } continue; } // headphones were plugged in, the user chose others, or the only microphone is gone
                match Command::read_tag_prefixed(&mut &b[..], l.version) { Ok((_, Command::SubscribeEvent(e))) if e.event_facility == SubscriptionEventFacility::Server => l.say(LOOK, &Command::GetServerInfo)?, Ok((_, Command::RecordStreamKilled(_))) => { feed.changed(); return Ok(()); } _ => {} } // its loudspeakers or its microphone are gone
            }
        }
    }
}
