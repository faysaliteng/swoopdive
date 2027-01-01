//! What goes between us and the sound server of Linux: PulseAudio, or PipeWire, which speaks the same words. We take the monitor of the loudspeakers, so everything that is played, our own voice with it; or the microphone.
//! It stands by itself, without a system, so that it is tried with a made-up server on any computer.
use crate::pipe::{mono, Form};
use crate::{lock, Fail, Feed};
use pulseaudio::protocol::{self as p, Command, CommandReply, CommandTag, Prop, SubscriptionEventFacility, SubscriptionEventType, SubscriptionMask, TagStructReader};
use std::ffi::{CStr, CString};
use std::io::{BufReader, Read, Write};
use std::net::Shutdown;
use std::os::unix::net::UnixStream;
use std::sync::{Arc, Mutex};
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
/// The microphone that SwoopDive itself makes for its voice in a call (src/linux-line.js): it never listens to that.
const OWN: &str = "swoopdive_mic";

/// A microphone: what the sound server calls it, and what a person reads.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct One { pub id: String, pub name: String }
/// `want`: the name of the one that the user has chosen. `now`: the one that is open; `other`: why it is not the chosen one ("chosen") or the usual one ("usual"). `all`: those that are there. `turn` counts up when something of it is new.
#[derive(Debug, Default)]
pub struct Mics { pub want: String, pub now: One, pub other: &'static str, pub all: Vec<One>, pub turn: u64 }
pub type Desk = Arc<Mutex<Mics>>;
fn ones(l: p::SourceInfoList) -> Vec<One> { let s = |c: &CStr| c.to_string_lossy().trim().to_string(); l.into_iter().filter(|i| i.monitor_of_sink_index.is_none() && !i.name.to_bytes().ends_with(b".monitor") && i.name.to_bytes() != OWN.as_bytes()).map(|i| { let id = s(&i.name); One { name: i.description.as_deref().map(s).filter(|n| !n.is_empty()).unwrap_or_else(|| id.clone()), id } }).collect() }
/// The chosen one; the usual one; and when that is none, or our own voice in a call, the one from before or the first that is there.
fn pick(all: &[One], i: &p::ServerInfo, want: &str, last: &str) -> Option<(One, &'static str)> {
    if let Some(o) = all.iter().find(|o| !want.is_empty() && o.name == want) { return Some((o.clone(), "")); } let other = |or| if want.is_empty() { or } else { "chosen" }; let u = usual(What::Said, i).map(|n| n.to_string_lossy().into_owned());
    if let Some(u) = u.as_ref().filter(|u| *u != OWN) { return Some((all.iter().find(|o| o.id == *u).cloned().unwrap_or_else(|| One { id: u.clone(), name: u.clone() }), other(""))); }
    all.iter().find(|o| o.id == last).or(all.first()).map(|o| (o.clone(), other(if u.is_some() { "" } else { "usual" })))
}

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
#[cfg(test)]
pub fn open(line: UnixStream, cookie: Vec<u8>, what: What, feed: Feed) -> Result<Held, Fail> { open_for(line, cookie, what, &Desk::default(), feed) }
/// `desk`: which microphone is wished for, and what has come of it.
pub fn open_for(line: UnixStream, cookie: Vec<u8>, what: What, desk: &Desk, feed: Feed) -> Result<Held, Fail> { begin(line, cookie, what, desk, feed).map_err(Fail::Other) }
/// All that are there, and what the usual one is called by the server. Nothing is opened.
pub fn list(line: UnixStream, cookie: Vec<u8>) -> Result<(Vec<One>, String), String> { let mut l = greet(&line, cookie)?; let i = l.get::<p::ServerInfo>(3, &Command::GetServerInfo)?; let all = ones(l.get(5, &Command::GetSourceInfoList)?); let u = pick(&all, &i, "", "").map(|(o, _)| o.id).unwrap_or_default(); Ok((all, u)) }
fn greet(line: &UnixStream, cookie: Vec<u8>) -> Result<Line, String> {
    let io = |e: std::io::Error| e.to_string(); let wait = Some(Duration::from_secs(5)); line.set_read_timeout(wait).map_err(io)?; line.set_write_timeout(wait).map_err(io)?; // only for the beginning
    let mut l = Line { from: BufReader::with_capacity(65536, line.try_clone().map_err(io)?), to: line.try_clone().map_err(io)?, version: p::MAX_VERSION };
    let hello: p::AuthReply = l.get(0, &Command::Auth(p::AuthParams { version: p::MAX_VERSION, supports_shm: false, supports_memfd: false, cookie }))?; l.version = hello.version.min(p::MAX_VERSION);
    let mut me = p::Props::new(); me.set(Prop::ApplicationName, c"SwoopDive"); me.set(Prop::ApplicationProcessId, CString::new(std::process::id().to_string()).unwrap_or_default()); let _: p::SetClientNameReply = l.get(1, &Command::SetClientName(me))?; Ok(l)
}
fn begin(line: UnixStream, cookie: Vec<u8>, what: What, desk: &Desk, feed: Feed) -> Result<Held, String> {
    let io = |e: std::io::Error| e.to_string(); let mut l = greet(&line, cookie)?; let said = what == What::Said;
    l.ask(2, &Command::Subscribe(if said { SubscriptionMask::SERVER | SubscriptionMask::SOURCE } else { SubscriptionMask::SERVER }), |_| Ok(()))?; let info = l.get::<p::ServerInfo>(3, &Command::GetServerInfo)?;
    let mut found = None; let from = if said { let all = l.get(5, &Command::GetSourceInfoList).map(ones).unwrap_or_default(); let (o, other) = { let d = lock(desk); pick(&all, &info, &d.want, &d.now.id) }.ok_or(NO_MIC)?; let id = CString::new(o.id.as_str()).map_err(|e| e.to_string())?; found = Some((o, other, all)); id } else { usual(what, &info).ok_or("no loudspeakers")? };
    let mut props = p::Props::new(); props.set(Prop::MediaName, if what == What::Said { c"Microphone" } else { c"What this computer plays" }); let form = p::SampleSpec { format: p::SampleFormat::Float32Le, channels: 2, sample_rate: RATE };
    let got: p::CreateRecordStreamReply = l.get(4, &Command::CreateRecordStream(p::RecordStreamParams { sample_spec: form, channel_map: p::ChannelMap::stereo(), source_name: Some(from.clone()), props, buffer_attr: p::stream::BufferAttr { fragment_size: RATE / 50 * 8, ..Default::default() }, flags: p::stream::StreamFlags { adjust_latency: true, ..Default::default() }, ..Default::default() }))?; // a fiftieth of a second at a time
    if got.sample_spec.format != p::SampleFormat::Float32Le || got.sample_spec.channels == 0 || got.sample_spec.sample_rate == 0 { return Err("the sound server gives another form of sound".into()); }
    if let Some((o, other, all)) = found { let mut d = lock(desk); d.now = o; d.other = other; d.all = all; d.turn += 1; } let desk = desk.clone();
    line.set_read_timeout(None).map_err(io)?; let (rate, channels) = (got.sample_spec.sample_rate, got.sample_spec.channels as usize);
    let thread = thread::Builder::new().name("swoopdive-pulse".into()).spawn(move || { if let Err(e) = hear(&mut l, what, &from, rate, channels, &desk, &feed) { feed.ended(e); } }).map_err(io)?; Ok(Held { line, thread: Some(thread) })
}
/// The name of the source. A computer without a microphone names the monitor of its loudspeakers as the usual one: that is none.
fn usual(what: What, i: &p::ServerInfo) -> Option<CString> {
    let n = if what == What::Said { &i.default_source_name } else { &i.default_sink_name }.clone().filter(|n| !n.is_empty() && !n.to_bytes().starts_with(b"@"))?;
    if what == What::Said { return Some(n).filter(|n| !n.to_bytes().ends_with(b".monitor")); } CString::new([n.to_bytes(), b".monitor"].concat()).ok()
}

/// Until the line is closed, by us or by the server; the first counts no more, the second is told.
fn hear(l: &mut Line, what: What, from: &CStr, rate: u32, channels: usize, desk: &Desk, feed: &Feed) -> Result<(), String> {
    let mut info = None; let mut held: Vec<u8> = vec![]; let one = Form::F32.size() * channels;
    loop {
        match l.next()? {
            Came::Sound(b) => { held.extend_from_slice(&b); let n = held.len() / one; if n > 0 { feed.sound(rate, mono(channels, n, |f, c| Form::F32.at(&held, f * channels + c))); held.drain(..n * one); } }
            Came::Said(b) => {
                if what == What::Said { // which one is the usual one, then which ones are there, and then it is known whether the open one is still the right one
                    if let Some(r) = l.reply(&b, LOOK, |t| t.read::<p::ServerInfo>()) { info = r.ok(); l.say(LOOK + 1, &Command::GetSourceInfoList)?; continue; }
                    if let Some(r) = l.reply(&b, LOOK + 1, |t| t.read::<p::SourceInfoList>()) { if let (Some(i), Ok(all)) = (info.take(), r.map(ones)) { let mut d = lock(desk); if pick(&all, &i, &d.want, &d.now.id).is_none_or(|(o, _)| o.id.as_bytes() != from.to_bytes()) { feed.changed(); return Ok(()); } if d.all != all { d.all = all; d.turn += 1; } } continue; }
                }
                if let Some(r) = l.reply(&b, LOOK, |t| t.read::<p::ServerInfo>()) { if r.is_ok_and(|i| usual(what, &i).is_some_and(|now| now.as_c_str() != from)) { feed.changed(); return Ok(()); } continue; } // headphones were plugged in, or the user chose others
                match Command::read_tag_prefixed(&mut &b[..], l.version) { Ok((_, Command::SubscribeEvent(e))) if e.event_facility == SubscriptionEventFacility::Server || (e.event_facility == SubscriptionEventFacility::Source && e.event_type != SubscriptionEventType::Changed) => l.say(LOOK, &Command::GetServerInfo)?, Ok((_, Command::RecordStreamKilled(_))) => { feed.changed(); return Ok(()); } _ => {} } // its loudspeakers or its microphone are gone
            }
        }
    }
}
