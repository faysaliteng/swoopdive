use super::*;
use pipe::{mono, Form, Resampler};
use std::collections::VecDeque;
use std::sync::atomic::AtomicUsize;

const MS: fn(u64) -> Duration = Duration::from_millis;
fn tone(rate: u32, hz: f64, n: usize) -> Vec<f32> { (0..n).map(|i| (0.5 * (2.0 * std::f64::consts::PI * hz * i as f64 / rate as f64).sin()) as f32).collect() }
fn loud(x: &[f32]) -> f32 { (x.iter().map(|v| v * v).sum::<f32>() / x.len().max(1) as f32).sqrt() }

// ---- the converting parts

#[test]
fn channels_become_one_as_a_page_mixes_them() {
    let m = |x: &[f32]| mono(x.len(), 1, |_, c| x[c])[0]; assert_eq!(m(&[0.7]), 0.7); assert_eq!(m(&[1.0, 0.0]), 0.5); assert_eq!(m(&[0.5, -0.5]), 0.0); assert_eq!(m(&[1.0, 1.0, 1.0, 1.0]), 1.0); assert_eq!(m(&[0.0, 0.0, 1.0, 0.0, 0.0, 0.0]), 1.0, "a voice in the middle of 5.1"); assert_eq!(m(&[0.0, 0.0, 0.0, 9.0, 0.0, 0.0]), 0.0, "the deep one is left out");
    assert_eq!(m(&[0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0]), 1.0); assert!((m(&[0.3, 0.3, 0.3]) - 0.3).abs() < 1e-6); assert!(mono(0, 3, |_, _| 1.0).iter().all(|v| *v == 0.0)); assert_eq!(mono(2, 2, |f, _| if f == 0 { f32::NAN } else { 1.0 }), [0.0, 1.0], "no number is silence");
}
#[test]
fn samples_are_read_in_every_form() {
    assert_eq!(Form::I16.at(&[0, 0x80, 0xff, 0x7f], 0), -1.0); assert!(Form::I16.at(&[0, 0x80, 0xff, 0x7f], 1) > 0.999); assert_eq!(Form::I32.at(&i32::MIN.to_le_bytes(), 0), -1.0); assert_eq!(Form::F32.at(&0.25f32.to_le_bytes(), 0), 0.25); assert_eq!(Form::F32.at(&[1, 2, 3], 0), 0.0, "past the end"); assert_eq!(Form::I32.at(&[0; 4], usize::MAX), 0.0);
}
#[test]
fn every_rate_becomes_the_same_tone_however_it_is_cut() {
    for rate in [8000, 11025, 16000, 22050, 32000, 44100, 48000, 88200, 96000, 192000, 47999] {
        let x = tone(rate, 1000.0, rate as usize); let mut whole = vec![]; Resampler::new(rate, 16000).feed(&x, &mut whole); let (mut cut, mut r, mut i, mut n) = (vec![], Resampler::new(rate, 16000), 0, 1); while i < x.len() { let e = (i + n).min(x.len()); r.feed(&x[i..e], &mut cut); i = e; n = n * 7 % 1013 + 1; }
        assert_eq!(whole, cut, "{rate}: in one or in many pieces"); assert!((15900..=16000).contains(&whole.len()), "{rate}: {}", whole.len()); let want = tone(16000, 1000.0, 16000);
        let far = whole[1000..15000].iter().zip(&want[1000..]).map(|(a, b)| (a - b).abs()).fold(0.0, f32::max); assert!(far < 0.002, "{rate}: {far} away, and no shift in time");
    }
}
#[test]
fn nothing_drifts_in_a_minute() { let (mut r, mut n, mut out) = (Resampler::new(44100, 16000), 0, vec![]); let x = vec![0.1; 441]; for _ in 0..6000 { r.feed(&x, &mut out); n += out.len(); out.clear(); } assert!((960_000 - 100..=960_000).contains(&n), "{n}"); }
#[test]
fn sound_that_flows_is_never_touched() {
    let mut p = Pipe::new(Options::default(), MS(0)); let mut all = vec![]; let mut now = MS(0); // a sound card that is a hundredth too slow, and pieces that come late
    for i in 0..6000u64 { now = MS(i * 10) + if i % 50 > 30 { MS(150) } else { MS(0) }; p.sound(now, 48000, &[0.5; 475], &mut |b| all.extend(b)); p.tick(now, &mut |b| all.extend(b)); }
    assert_eq!(p.silence(), 0); assert!(all[200..].iter().all(|v| (*v - 0.5).abs() < 1e-3), "no hole in it"); p.tick(now + MS(1000), &mut |b| all.extend(b)); assert!(p.silence() > 0);
}
#[test]
fn silence_takes_the_place_of_what_does_not_come() {
    let mut p = Pipe::new(Options::default(), MS(0)); let mut all = vec![]; for i in 0..100 { p.sound(MS(i * 10), 48000, &[0.5; 480], &mut |b| all.extend(b)); } // one second, then nothing for two, then sound again
    for i in 20..60 { p.tick(MS(i * 50), &mut |b| all.extend(b)); } for i in 0..100 { p.sound(MS(3000 + i * 10), 48000, &[0.5; 480], &mut |b| all.extend(b)); }
    assert_eq!(all.len(), 62400, "four seconds without the last begun block"); assert!(all[17000..45000].iter().all(|v| v.abs() < 1e-4)); assert!(all[50000..].iter().all(|v| (*v - 0.5).abs() < 1e-3)); assert!(all.iter().all(|v| *v < 0.56));
}
#[test]
fn many_pauses_do_not_put_the_clock_behind() {
    let mut p = Pipe::new(Options::default(), MS(0)); let mut n = 0; for s in 0..200u64 { for i in 1..=50 { p.sound(MS(s * 1000 + i * 10), 48000, &[0.5; 480], &mut |b| n += b.len()); } for i in 11..20 { p.tick(MS(s * 1000 + i * 50), &mut |b| n += b.len()); } } assert!((198 * 16000..=200 * 16000).contains(&n), "200 seconds, every second one pause: {n}");
}
#[test]
fn a_computer_that_slept_did_not_hear_silence() {
    let mut p = Pipe::new(Options::default(), MS(0)); let mut n = 0; for i in 0..100 { p.sound(MS(i * 10), 16000, &[0.5; 160], &mut |b| n += b.len()); } p.tick(MS(8 * 3600 * 1000), &mut |b| n += b.len()); assert!(n <= 16000, "{n}"); for i in 1..=20 { p.tick(MS(8 * 3600 * 1000 + i * 50), &mut |b| n += b.len()); } assert!((24000..=33600).contains(&n), "from then on it goes on: {n}");
}
#[test]
fn other_loudspeakers_may_have_another_rate() { let mut p = Pipe::new(Options::default(), MS(0)); let mut all = vec![]; for (k, rate) in [48000u32, 44100, 96000, 0, 16000].into_iter().enumerate() { for i in 0..50 { p.sound(MS(k as u64 * 500 + i * 10), rate, &vec![0.5; rate as usize / 100], &mut |b| all.extend(b)); } } assert_eq!(all.len(), 38400, "five halves of a second, the one without sound is silent; without the last begun block"); assert!(all.iter().all(|v| v.is_finite() && *v < 0.6)); }

// ---- the whole, with a made-up computer

#[derive(Default)]
struct Made { denied: AtomicBool, answers: Mutex<VecDeque<Fail>>, feeds: Mutex<Vec<Feed>>, closed: Arc<AtomicUsize>, slow: AtomicU64 }
struct Hold(Arc<AtomicUsize>);
impl Drop for Hold { fn drop(&mut self) { self.0.fetch_add(1, SeqCst); } }
impl System for Made {
    fn allowed(&self) -> bool { !self.denied.load(SeqCst) }
    fn open(&self, feed: Feed) -> Result<Open, Fail> { thread::sleep(MS(self.slow.load(SeqCst))); if let Some(f) = lock(&self.answers).pop_front() { return Err(f); } lock(&self.feeds).push(feed); Ok(Open { way: "made up", own_out: true, hold: Box::new(Hold(self.closed.clone())) }) }
}
impl Made { fn feed(&self, i: usize) -> Feed { lock(&self.feeds)[i].clone() } fn opened(&self) -> usize { lock(&self.feeds).len() } fn closed(&self) -> usize { self.closed.load(SeqCst) } }
type Heard = Arc<Mutex<Vec<Told>>>;
fn desk() -> (Arc<Made>, Arc<Hear>, Heard, impl Fn() -> Sink) { let m = Arc::new(Made::default()); let told: Heard = Arc::default(); let t = told.clone(); (m.clone(), Arc::new(Hear::new(m)), told, move || { let t = t.clone(); Box::new(move |x| lock(&t).push(x)) }) }
fn until(what: &str, f: impl Fn() -> bool) { let t = Instant::now(); while !f() { assert!(t.elapsed() < Duration::from_secs(10), "never: {what}"); thread::sleep(MS(5)); } }
fn heard(t: &Heard) -> Vec<f32> { lock(t).iter().filter_map(|x| if let Told::Sound(b) = x { Some(b.clone()) } else { None }).flatten().collect() }
fn overs(t: &Heard) -> Vec<(String, String)> { lock(t).iter().filter_map(|x| if let Told::Over { why, detail } = x { Some((why.clone(), detail.clone())) } else { None }).collect() }

#[test]
fn it_hears_in_blocks_and_after_the_stop_nothing_comes() {
    let (m, h, told, sink) = desk(); assert!(h.start(Options::default(), sink()).is_ok()); assert!(h.start(Options::default(), sink()).is_ok(), "it is on already"); assert_eq!(m.opened(), 1); let s = h.state(); assert!(s.on && s.own_out && s.way == "made up"); let x = tone(48000, 440.0, 48000); for c in x.chunks(960) { m.feed(0).sound(48000, c.to_vec()); }
    until("a second of it", || heard(&told).len() >= 14400); assert!((loud(&heard(&told)[1600..14400]) - 0.3535).abs() < 0.01); assert!(lock(&told).iter().all(|t| matches!(t, Told::Sound(b) if b.len() == 1600)));
    h.stop(); assert_eq!(m.closed(), 1, "it is let go of when stop comes back"); assert!(!h.state().on); let n = lock(&told).len(); m.feed(0).sound(48000, x); m.feed(0).ended("late"); thread::sleep(MS(150)); assert_eq!(lock(&told).len(), n); h.stop();
}
#[test]
fn nothing_plays_and_silence_is_heard() { let (_m, h, told, sink) = desk(); h.start(Options::default(), sink()).unwrap(); until("silence", || heard(&told).len() >= 8000); assert!(heard(&told).iter().all(|v| *v == 0.0)); until("it is counted", || h.state().silence >= 8000); h.stop(); assert!(overs(&told).is_empty()); }
#[test]
fn without_the_permission_it_says_todays_words_and_opens_nothing() {
    let (m, h, told, sink) = desk(); m.denied.store(true, SeqCst); let e = h.start(Options::default(), sink()).unwrap_err(); assert_eq!(e, Fail::Access); assert_eq!(e.to_string(), NO); assert_eq!(m.opened(), 0); assert!(lock(&told).is_empty() && !h.state().on);
    let js = include_str!("../../../../app/lib/hear-window.js"); assert!(js.contains(&format!("'{NO}'")), "the sentence of the app"); assert!(js.contains("`The sound of this computer cannot be heard: ${")); assert!(include_str!("../../../../app/call/ear.js").contains(&format!("'{ENDED}'")));
    m.denied.store(false, SeqCst); assert!(h.start(Options::default(), sink()).is_ok(), "as soon as it is given"); h.stop();
}
#[test]
fn what_does_not_open_says_why() { let (m, h, told, sink) = desk(); lock(&m.answers).push_back(Fail::Other("ä".repeat(300))); let e = h.start(Options::default(), sink()).unwrap_err().to_string(); assert_eq!(e, format!("The sound of this computer cannot be heard: {}", "ä".repeat(120))); assert!(!h.state().on && lock(&told).is_empty()); h.start(Options::default(), sink()).unwrap(); h.stop(); assert_eq!((m.opened(), m.closed()), (1, 1)); }
#[test]
fn other_loudspeakers_it_goes_on_without_a_word() {
    let (m, h, told, sink) = desk(); h.start(Options::default(), sink()).unwrap(); m.feed(0).sound(16000, vec![0.5; 1600]); until("the first", || heard(&told).len() >= 1600); m.feed(0).changed(); until("opened anew", || m.opened() == 2); assert_eq!(m.closed(), 1, "the old one first"); until("it is told in the state", || h.state().again == 1);
    m.feed(0).sound(16000, vec![0.9; 1600]); m.feed(0).ended("the old one"); m.feed(1).sound(16000, vec![0.25; 1600]); until("the new one", || heard(&told).contains(&0.25)); assert!(heard(&told).iter().all(|v| *v != 0.9), "what the old one still says counts no more"); assert!(overs(&told).is_empty() && h.state().on); h.stop(); assert_eq!(m.closed(), 2);
}
#[test]
fn it_ends_once_and_can_begin_again() {
    let (m, h, told, sink) = desk(); h.start(Options::default(), sink()).unwrap(); m.feed(0).ended("screen gone (SCStreamErrorDomain -3815)"); m.feed(0).ended("twice"); m.feed(0).changed(); until("over", || !overs(&told).is_empty()); assert_eq!(overs(&told), [(ENDED.to_string(), "screen gone (SCStreamErrorDomain -3815)".to_string())]); assert!(!h.state().on); assert_eq!(m.closed(), 1);
    h.start(Options::default(), sink()).unwrap(); assert_eq!(m.opened(), 2); m.feed(1).sound(16000, vec![0.5; 1600]); until("it hears again", || heard(&told).contains(&0.5)); h.stop(); assert_eq!(overs(&told).len(), 1);
}
#[test]
fn what_cannot_be_opened_anew_ends_it() { let (m, h, told, sink) = desk(); h.start(Options::default(), sink()).unwrap(); lock(&m.answers).push_back(Fail::Access); m.feed(0).changed(); until("over", || !overs(&told).is_empty()); assert_eq!(overs(&told)[0], (ENDED.to_string(), NO.to_string())); assert_eq!(m.closed(), 1); }
#[test]
fn loudspeakers_that_change_all_the_time_end_it() { let (m, h, told, sink) = desk(); h.start(Options::default(), sink()).unwrap(); for i in 0..6 { until("the next", || m.opened() > i || !overs(&told).is_empty()); if m.opened() > i { m.feed(i).changed(); } } until("over", || !overs(&told).is_empty()); assert_eq!((m.opened(), m.closed()), (6, 6)); assert!(overs(&told)[0].1.contains("all the time")); }
#[test]
fn nobody_takes_it_and_the_end_is_still_told() {
    let (m, h, _, _) = desk(); let (go, wait) = mpsc::channel::<()>(); let told: Heard = Arc::default(); let t = told.clone(); h.start(Options::default(), Box::new(move |x| { if lock(&t).is_empty() { lock(&t).push(x); let _ = wait.recv_timeout(Duration::from_secs(5)); } else { lock(&t).push(x); } })).unwrap();
    m.feed(0).sound(16000, vec![0.5; 1600]); until("it hangs", || !lock(&told).is_empty()); let t0 = Instant::now(); for _ in 0..2000 { m.feed(0).sound(16000, vec![0.5; 160]); } m.feed(0).ended("gone"); assert!(t0.elapsed() < Duration::from_secs(1), "the system is never held up"); go.send(()).unwrap(); until("over", || !overs(&told).is_empty()); assert!(heard(&told).len() < 160 * 2000);
}
#[test]
fn one_that_hangs_is_given_up_and_does_not_disturb_the_next() {
    let m = Arc::new(Made::default()); let mut h = Hear::new(m.clone()); h.waits = MS(100); m.slow.store(400, SeqCst); let e = h.start(Options::default(), Box::new(|_| panic!("nobody waits for it"))).unwrap_err(); assert!(e.to_string().contains("did not answer")); m.slow.store(0, SeqCst);
    let told: Heard = Arc::default(); let t = told.clone(); h.start(Options::default(), Box::new(move |x| lock(&t).push(x))).unwrap(); assert_eq!(m.opened(), 1); until("the old one comes after all", || m.opened() == 2); until("and is closed", || m.closed() == 1); assert!(h.state().on, "the one that works is on"); m.feed(0).sound(16000, vec![0.5; 1600]); until("and hears", || heard(&told).contains(&0.5)); h.stop(); assert_eq!(m.closed(), 2);
}
#[test]
fn it_may_be_stopped_and_started_from_everywhere_at_once() {
    let (m, h, _, sink) = desk(); m.slow.store(3, SeqCst); let all: Vec<_> = (0..4).map(|k| { let (h, s, m) = (h.clone(), sink(), m.clone()); let mut s = Some(s); thread::spawn(move || for i in 0..25 { if (i + k) % 2 == 0 { let _ = h.start(Options::default(), s.take().unwrap_or_else(|| Box::new(|_| {}))); let n = m.opened(); if n > 0 { m.feed(n - 1).changed(); } } else { h.stop(); } }) }).collect(); for t in all { t.join().unwrap(); } h.stop(); assert!(!h.state().on); assert_eq!(m.opened(), m.closed(), "whatever was opened is closed");
    let (m, h, _, _) = desk(); let (h2, n) = (h.clone(), Arc::new(AtomicUsize::new(0))); let n2 = n.clone(); h.start(Options::default(), Box::new(move |_| { h2.stop(); n2.fetch_add(1, SeqCst); })).unwrap(); m.feed(0).sound(16000, vec![0.5; 1600]); until("stopped from inside", || n.load(SeqCst) == 1 && m.closed() == 1 && !h.state().on); // the sound is let go of first, then it says so
    let (m, h, _, _) = desk(); let (h2, told) = (h.clone(), Arc::new(AtomicUsize::new(0))); let t2 = told.clone(); h.start(Options::default(), Box::new(move |t| if matches!(t, Told::Over { .. }) { t2.fetch_add(1, SeqCst); assert!(h2.start(Options::default(), Box::new(|_| {})).is_ok()); })).unwrap(); m.feed(0).ended("gone"); until("begun again from inside", || m.opened() == 2 && told.load(SeqCst) == 1); assert!(h.state().on); h.stop(); assert_eq!(m.closed(), 2);
}

// ---- staying awake

#[derive(Default)]
struct Bed { now: Arc<Mutex<Vec<awake::Kind>>>, no: AtomicBool }
struct Up(Arc<Mutex<Vec<awake::Kind>>>, awake::Kind);
impl Drop for Up { fn drop(&mut self) { let mut n = lock(&self.0); let i = n.iter().position(|k| *k == self.1).unwrap(); n.remove(i); } }
impl awake::Keeper for Bed { fn hold(&self, kind: awake::Kind, _: &str) -> Result<Box<dyn std::any::Any + Send>, String> { if self.no.load(SeqCst) { return Err("no".into()); } lock(&self.now).push(kind); Ok(Box::new(Up(self.now.clone(), kind))) } }
#[test]
fn awake_as_long_as_somebody_wants_it() {
    use awake::{Awake, Kind}; let b = Arc::new(Bed::default()); let a = Awake::new(b.clone()); let (screen, computer) = (Kind::of("prevent-display-sleep").unwrap(), Kind::of("prevent-app-suspension").unwrap()); assert!(Kind::of("always").is_none());
    a.start(1, screen, "a job").unwrap(); a.start(1, screen, "a job").unwrap(); assert_eq!(lock(&b.now).len(), 1, "the same number is one wish"); a.start(2, computer, "a plan").unwrap(); assert!(a.stop(1) && !a.stop(1) && !a.stop(9), "only what it started"); assert_eq!(*lock(&b.now), [Kind::Computer]); b.no.store(true, SeqCst); assert!(a.start(3, screen, "").is_err()); assert_eq!(a.count(), 1); a.close(); assert!(lock(&b.now).is_empty(), "nothing is left");
}
/// For a moment, on the computer that runs the tests: nothing of it is seen or heard. On a Linux without a desktop there is nobody to ask.
#[test]
#[cfg(any(target_os = "macos", windows))]
fn awake_for_real() {
    use awake::{Awake, Kind}; let a = Awake::new(awake::here()); let why = format!("SwoopDive test {}", std::process::id()); a.start(1, Kind::Screen, &why).unwrap(); a.start(2, Kind::Computer, &why).unwrap();
    #[cfg(target_os = "macos")] { let held = || { let o = std::process::Command::new("/usr/bin/pmset").args(["-g", "assertions"]).output().unwrap(); let t = String::from_utf8_lossy(&o.stdout).to_string(); t.lines().filter(|l| l.contains(&why)).map(|l| l.contains("PreventUserIdleDisplaySleep") as i32 + 10 * l.contains("PreventUserIdleSystemSleep") as i32).sum::<i32>() }; assert_eq!(held(), 11); a.stop(1); assert_eq!(held(), 10); a.close(); assert_eq!(held(), 0); }
    a.close(); assert_eq!(a.count(), 0);
}

// ---- Linux, with a made-up sound server

#[cfg(unix)]
mod server {
    use super::*;
    use pulse::What;
    use pulseaudio::protocol::{self as p, Command, SubscriptionEvent, SubscriptionEventFacility::Server, SubscriptionEventType};
    use std::io::{BufReader, Write};
    use std::os::unix::net::UnixStream;
    pub fn feed() -> (Feed, mpsc::Receiver<super::super::Piece>, impl Fn() -> Option<String>) { let (to, from) = mpsc::sync_channel(512); let word: Arc<Mutex<Option<(u64, Word)>>> = Arc::default(); (Feed { to, word: word.clone(), turn: 1, lost: Arc::default() }, from, move || lock(&word).as_ref().map(|(_, w)| match w { Word::Changed => "changed".into(), Word::Ended(e) => e.clone() })) }
    fn names(sink: &str) -> p::ServerInfo { p::ServerInfo { default_sink_name: std::ffi::CString::new(sink).ok(), default_source_name: std::ffi::CString::new(if sink == "speakers" { "microphone" } else if sink == "headphones" { "headset" } else if sink == "in a call" { "swoopdive_mic" } else { "speakers.monitor" }).ok(), ..Default::default() } }
    /// Its sources: the name that the server uses, the one that a person reads, and whether it is the sound of loudspeakers.
    fn sources(l: &[(&str, &str, bool)]) -> p::SourceInfoList { l.iter().enumerate().map(|(i, (n, d, m))| p::SourceInfo { index: i as u32, name: std::ffi::CString::new(*n).unwrap(), description: std::ffi::CString::new(*d).ok(), monitor_of_sink_index: m.then_some(3), sample_spec: p::SampleSpec { format: p::SampleFormat::S16Le, channels: 1, sample_rate: 48000 }, channel_map: p::ChannelMap::mono(), cvolume: p::ChannelVolume::norm(1), ..Default::default() }).collect() }
    const THREE: [(&str, &str, bool); 4] = [("speakers.monitor", "Monitor of Speakers", true), ("microphone", "Built-in Audio", false), ("headset", "Headset Mono", false), ("swoopdive_mic", "SwoopDive Voice", false)];
    /// Answers until the recording is there; `sink`: the usual loudspeakers.
    fn serve(line: UnixStream, sink: &str) -> (UnixStream, BufReader<UnixStream>, p::RecordStreamParams) {
        let (mut to, mut from) = (line.try_clone().unwrap(), BufReader::new(line)); let v = 32;
        let (n, c) = p::read_command_message(&mut from, p::MAX_VERSION).unwrap(); assert!(matches!(&c, Command::Auth(a) if a.cookie == b"cookie" && !a.supports_shm)); p::write_reply_message(&mut to, n, &p::AuthReply { version: v, use_memfd: false, use_shm: false }, p::MAX_VERSION).unwrap();
        loop {
            let (n, c) = p::read_command_message(&mut from, v).unwrap();
            match c {
                Command::SetClientName(_) => p::write_reply_message(&mut to, n, &p::SetClientNameReply { client_id: 7 }, v).unwrap(), Command::Subscribe(_) => { p::write_command_message(&mut to, u32::MAX, &event(), v).unwrap(); p::write_ack_message(&mut to, n).unwrap(); } Command::GetServerInfo => p::write_reply_message(&mut to, n, &names(sink), v).unwrap(), Command::GetSourceInfoList => p::write_reply_message(&mut to, n, &sources(&THREE), v).unwrap(),
                Command::CreateRecordStream(r) => { if r.source_name.as_deref() == Some(c"no.monitor") { p::write_error(&mut to, n, &p::PulseError::NoEntity).unwrap(); } else { p::write_reply_message(&mut to, n, &p::CreateRecordStreamReply { sample_spec: r.sample_spec, channel_map: r.channel_map, ..Default::default() }, v).unwrap(); } return (to, from, r); } c => panic!("{c:?}"),
            }
        }
    }
    fn event() -> Command { Command::SubscribeEvent(SubscriptionEvent { event_facility: Server, event_type: SubscriptionEventType::Changed, index: None }) }
    fn both(sink: &'static str) -> (Result<pulse::Held, Fail>, (UnixStream, BufReader<UnixStream>, p::RecordStreamParams), mpsc::Receiver<super::super::Piece>, impl Fn() -> Option<String>) { all(sink, What::Played) }
    fn all(sink: &'static str, what: What) -> (Result<pulse::Held, Fail>, (UnixStream, BufReader<UnixStream>, p::RecordStreamParams), mpsc::Receiver<super::super::Piece>, impl Fn() -> Option<String>) { let (a, b) = UnixStream::pair().unwrap(); let t = thread::spawn(move || serve(b, sink)); let (f, got, word) = feed(); let r = pulse::open(a, b"cookie".to_vec(), what, f); (r, t.join().unwrap(), got, word) }
    fn sound(to: &mut UnixStream, b: &[u8]) { p::write_descriptor(to, &p::Descriptor { length: b.len() as u32, channel: 0, offset: 0, flags: p::DescriptorFlags::empty() }).unwrap(); to.write_all(b).unwrap(); }

    #[test]
    fn it_takes_the_monitor_of_the_usual_loudspeakers() {
        let (r, (mut to, mut from, asked), got, word) = both("speakers"); let held = r.unwrap(); assert_eq!(asked.source_name.as_deref(), Some(c"speakers.monitor")); assert_eq!((asked.sample_spec.sample_rate, asked.sample_spec.channels), (48000, 2));
        let b: Vec<u8> = [0.5f32, 0.25, 1.0, 0.0].iter().flat_map(|v| v.to_le_bytes()).collect(); sound(&mut to, &b[..11]); sound(&mut to, &b[11..]); let mut x = vec![]; while x.len() < 2 { let (_, rate, y) = got.recv_timeout(Duration::from_secs(5)).unwrap(); assert_eq!(rate, 48000); x.extend(y); } assert_eq!(x, [0.375, 0.5], "torn in the middle of a sample");
        p::write_command_message(&mut to, u32::MAX, &event(), 32).unwrap(); let (n, c) = p::read_command_message(&mut from, 32).unwrap(); assert!(matches!(c, Command::GetServerInfo)); p::write_reply_message(&mut to, n, &names("speakers"), 32).unwrap(); sound(&mut to, &b); assert_eq!(got.recv_timeout(Duration::from_secs(5)).unwrap().2, [0.375, 0.5]); assert!(word().is_none(), "the same ones");
        p::write_command_message(&mut to, u32::MAX, &event(), 32).unwrap(); let (n, _) = p::read_command_message(&mut from, 32).unwrap(); p::write_reply_message(&mut to, n, &names("headphones"), 32).unwrap(); until("headphones", || word().as_deref() == Some("changed")); drop(held);
    }
    fn says(e: p::SubscriptionEventFacility, t: SubscriptionEventType) -> Command { Command::SubscribeEvent(SubscriptionEvent { event_facility: e, event_type: t, index: Some(1) }) }
    /// Something is told, and it looks again: which one is the usual one now, and which ones are there.
    fn looks(to: &mut UnixStream, from: &mut BufReader<UnixStream>, e: &Command, sink: &str, l: &[(&str, &str, bool)]) {
        p::write_command_message(to, u32::MAX, e, 32).unwrap(); let (n, c) = p::read_command_message(from, 32).unwrap(); assert!(matches!(c, Command::GetServerInfo), "{c:?}"); p::write_reply_message(to, n, &names(sink), 32).unwrap(); let (n, c) = p::read_command_message(from, 32).unwrap(); assert!(matches!(c, Command::GetSourceInfoList), "{c:?}"); p::write_reply_message(to, n, &sources(l), 32).unwrap();
    }
    type Opened = (Result<pulse::Held, Fail>, (UnixStream, BufReader<UnixStream>, p::RecordStreamParams), mpsc::Receiver<super::super::Piece>, Box<dyn Fn() -> Option<String>>, pulse::Desk);
    fn wished(sink: &'static str, want: &str, last: &str) -> Opened { let (a, b) = UnixStream::pair().unwrap(); let t = thread::spawn(move || serve(b, sink)); let (f, got, word) = feed(); let desk = pulse::Desk::default(); { let mut d = lock(&desk); d.want = want.into(); d.now.id = last.into(); } let r = pulse::open_for(a, b"cookie".to_vec(), What::Said, &desk, f); (r, t.join().unwrap(), got, Box::new(word), desk) }
    #[test]
    fn it_takes_the_usual_microphone() {
        let (r, (mut to, mut from, asked), got, word) = all("speakers", What::Said); let held = r.unwrap(); assert_eq!(asked.source_name.as_deref(), Some(c"microphone")); assert_eq!(asked.props.get(p::Prop::MediaName), Some(&b"Microphone\0"[..]));
        let b: Vec<u8> = [0.5f32, 0.25].iter().flat_map(|v| v.to_le_bytes()).collect(); sound(&mut to, &b); assert_eq!(got.recv_timeout(Duration::from_secs(5)).unwrap().2, [0.375]);
        looks(&mut to, &mut from, &event(), "speakers", &THREE); sound(&mut to, &b); assert_eq!(got.recv_timeout(Duration::from_secs(5)).unwrap().2, [0.375]); assert!(word().is_none(), "the same one");
        looks(&mut to, &mut from, &event(), "headphones", &THREE); until("a headset", || word().as_deref() == Some("changed")); drop(held);
        let (r, (mut to, mut from, _), _got, word) = all("speakers", What::Said); let _held = r.unwrap(); looks(&mut to, &mut from, &event(), "only a monitor", &THREE[..1]); until("it was unplugged", || word().as_deref() == Some("changed"));
    }
    #[test]
    fn it_takes_the_microphone_that_the_user_has_chosen() {
        let name = |d: &pulse::Desk| { let d = lock(d); (d.now.name.clone(), d.other) };
        let (r, (mut to, mut from, asked), got, word, desk) = wished("speakers", "Headset Mono", ""); let _held = r.unwrap(); assert_eq!(asked.source_name.as_deref(), Some(c"headset")); assert_eq!(name(&desk), ("Headset Mono".into(), "")); assert_eq!(lock(&desk).all.iter().map(|o| o.name.as_str()).collect::<Vec<_>>(), ["Built-in Audio", "Headset Mono"], "no loudspeakers, and not its own voice for calls"); assert_eq!(lock(&desk).turn, 1);
        let b: Vec<u8> = [0.5f32, 0.25].iter().flat_map(|v| v.to_le_bytes()).collect(); looks(&mut to, &mut from, &event(), "headphones", &THREE); looks(&mut to, &mut from, &event(), "speakers", &THREE); sound(&mut to, &b); got.recv_timeout(Duration::from_secs(5)).unwrap(); assert!(word().is_none(), "whichever is the usual one"); assert_eq!(lock(&desk).turn, 1, "nothing new to tell");
        let more = [THREE[1], THREE[2], ("webcam", "Webcam Mono", false)]; looks(&mut to, &mut from, &says(p::SubscriptionEventFacility::Source, SubscriptionEventType::New), "speakers", &more); until("another one is there", || lock(&desk).turn == 2); assert_eq!(lock(&desk).all.len(), 3); assert!(word().is_none());
        looks(&mut to, &mut from, &says(p::SubscriptionEventFacility::Source, SubscriptionEventType::Removed), "speakers", &THREE[..2]); until("it was unplugged", || word().as_deref() == Some("changed"));
        // not here, and here again
        let (r, (mut to, mut from, asked), _got, word, desk) = wished("speakers", "Webcam Mono", ""); let _held = r.unwrap(); assert_eq!(asked.source_name.as_deref(), Some(c"microphone")); assert_eq!(name(&desk), ("Built-in Audio".into(), "chosen")); looks(&mut to, &mut from, &says(p::SubscriptionEventFacility::Source, SubscriptionEventType::New), "speakers", &more); until("the webcam is back", || word().as_deref() == Some("changed"));
    }
    #[test]
    fn a_volume_that_changes_is_no_reason_to_look() { let (r, (mut to, mut from, _), _got, word, _) = wished("speakers", "", ""); let _held = r.unwrap(); p::write_command_message(&mut to, u32::MAX, &says(p::SubscriptionEventFacility::Source, SubscriptionEventType::Changed), 32).unwrap(); looks(&mut to, &mut from, &event(), "speakers", &THREE); assert!(word().is_none()); }
    #[test]
    fn a_computer_whose_usual_one_is_none_has_another() {
        let (r, (_to, _from, asked), _got, _, desk) = wished("only a monitor", "", ""); let _held = r.unwrap(); assert_eq!(asked.source_name.as_deref(), Some(c"microphone")); assert_eq!(lock(&desk).now.name, "Built-in Audio"); assert_eq!(lock(&desk).other, "usual"); let (r, (_to, _from, asked), ..) = wished("only a monitor", "", "headset"); let _held = r.unwrap(); assert_eq!(asked.source_name.as_deref(), Some(c"headset"), "the one from before");
        // while it talks in a call its own voice is the usual microphone: it goes on hearing the user
        let (r, (_to, _from, asked), _got, _, desk) = wished("in a call", "", "headset"); let _held = r.unwrap(); assert_eq!(asked.source_name.as_deref(), Some(c"headset")); assert_eq!(lock(&desk).other, "");
    }
    #[test]
    fn they_are_listed_without_opening_one() { let (a, b) = UnixStream::pair().unwrap(); let t = thread::spawn(move || { let (mut to, mut from) = (b.try_clone().unwrap(), BufReader::new(b)); let (n, _) = p::read_command_message(&mut from, p::MAX_VERSION).unwrap(); p::write_reply_message(&mut to, n, &p::AuthReply { version: 32, use_memfd: false, use_shm: false }, p::MAX_VERSION).unwrap(); while let Ok((n, c)) = p::read_command_message(&mut from, 32) { match c { Command::SetClientName(_) => p::write_reply_message(&mut to, n, &p::SetClientNameReply { client_id: 7 }, 32).unwrap(), Command::GetServerInfo => p::write_reply_message(&mut to, n, &names("headphones"), 32).unwrap(), Command::GetSourceInfoList => p::write_reply_message(&mut to, n, &sources(&THREE), 32).unwrap(), c => panic!("{c:?}") } } }); let (l, usual) = pulse::list(a, b"cookie".to_vec()).unwrap(); assert_eq!(l.iter().map(|o| o.id.as_str()).collect::<Vec<_>>(), ["microphone", "headset"]); assert_eq!(usual, "headset"); t.join().unwrap(); }
    #[test]
    fn its_loudspeakers_or_the_server_go_away() {
        let (r, (mut to, _from, _), _got, word) = both("speakers"); let _held = r.unwrap(); p::write_command_message(&mut to, u32::MAX, &Command::RecordStreamKilled(0), 32).unwrap(); until("they are gone", || word().as_deref() == Some("changed"));
        let (r, (to, from, _), _got, word) = both("speakers"); let _held = r.unwrap(); drop((to, from)); until("the server is gone", || word().is_some_and(|w| w != "changed"));
        let (r, (mut to, _from, _), _got, word) = both("speakers"); let _held = r.unwrap(); to.write_all(&[0xff; 20]).unwrap(); until("nonsense", || word().is_some_and(|w| w.contains("unreadable")));
    }
    #[test]
    fn it_says_why_it_does_not_begin_and_ends_at_once() {
        let (r, ..) = both("no"); assert!(matches!(r, Err(Fail::Other(w)) if w.contains("NoEntity"))); let (a, b) = UnixStream::pair().unwrap(); drop(b); assert!(pulse::open(a, vec![], What::Played, feed().0).is_err()); let (r, _keep, _got, _) = both("speakers"); let t = Instant::now(); drop(r.unwrap()); assert!(t.elapsed() < Duration::from_secs(1), "a line on which nothing comes does not hold it up");
    }
    #[test]
    fn without_loudspeakers_or_an_answer() {
        let (a, b) = UnixStream::pair().unwrap(); let t = thread::spawn(move || { let mut from = BufReader::new(b.try_clone().unwrap()); let mut to = b; for i in 0..4 { let (n, _) = p::read_command_message(&mut from, if i == 0 { p::MAX_VERSION } else { 32 }).unwrap(); match i { 0 => p::write_reply_message(&mut to, n, &p::AuthReply { version: 32, use_memfd: false, use_shm: false }, 32).unwrap(), 1 => p::write_reply_message(&mut to, n, &p::SetClientNameReply { client_id: 7 }, 32).unwrap(), 2 => p::write_ack_message(&mut to, n).unwrap(), _ => p::write_reply_message(&mut to, n, &p::ServerInfo::default(), 32).unwrap() } } });
        assert!(matches!(pulse::open(a, vec![], What::Played, feed().0), Err(Fail::Other(w)) if w == "no loudspeakers")); t.join().unwrap(); let (a, _b) = UnixStream::pair().unwrap(); let t = Instant::now(); assert!(matches!(pulse::open(a, vec![], What::Played, feed().0), Err(Fail::Other(w)) if w.contains("did not answer"))); assert!(t.elapsed() < Duration::from_secs(8));
    }
}

// ---- the Mac, without its sound: made-up buffers of ScreenCaptureKit, and what it is asked for. Nothing here needs a permission or asks for one.

#[cfg(target_os = "macos")]
mod on_a_mac {
    use super::*;
    use objc2_core_audio_types::*;
    use objc2_core_media::*;
    use std::ptr::{null, null_mut, NonNull};
    #[repr(C)] struct Two { n: u32, b: [AudioBuffer; 2] }
    /// `all`: one row of bytes for each buffer.
    fn buffer(rate: f64, flags: u32, bits: u32, channels: u32, frames: isize, all: &mut [Vec<u8>]) -> objc2_core_foundation::CFRetained<CMSampleBuffer> {
        unsafe {
            let apart = flags & kAudioFormatFlagIsNonInterleaved != 0; let one = bits / 8 * if apart { 1 } else { channels }; let mut a = AudioStreamBasicDescription { mSampleRate: rate, mFormatID: kAudioFormatLinearPCM, mFormatFlags: flags, mBytesPerPacket: one, mFramesPerPacket: 1, mBytesPerFrame: one, mChannelsPerFrame: channels, mBitsPerChannel: bits, mReserved: 0 };
            let mut about = null::<CMFormatDescription>(); assert_eq!(CMAudioFormatDescriptionCreate(None, NonNull::from(&mut a), 0, null(), 0, null(), None, NonNull::from(&mut about).cast()), 0); let about = NonNull::new(about.cast_mut()).unwrap(); let mut b = null_mut(); let t = CMSampleTimingInfo { duration: CMTime { value: 1, timescale: rate as i32, flags: CMTimeFlags::Valid, epoch: 0 }, presentationTimeStamp: CMTime { value: 0, timescale: rate as i32, flags: CMTimeFlags::Valid, epoch: 0 }, decodeTimeStamp: kCMTimeInvalid }; let size = one as usize;
            assert_eq!(CMSampleBuffer::create(None, None, false, None, null_mut(), Some(about.as_ref()), frames, 1, &t, 1, &size, NonNull::from(&mut b)), 0); let b = objc2_core_foundation::CFRetained::from_raw(NonNull::new(b).unwrap());
            let row = |v: Option<&mut Vec<u8>>| v.map_or(AudioBuffer { mNumberChannels: 0, mDataByteSize: 0, mData: null_mut() }, |v| AudioBuffer { mNumberChannels: if apart { 1 } else { channels }, mDataByteSize: v.len() as u32, mData: v.as_mut_ptr().cast() }); let mut i = all.iter_mut(); let mut list = Two { n: 0, b: [row(i.next()), row(i.next())] }; list.n = all.len() as u32;
            assert_eq!(b.set_data_buffer_from_audio_buffer_list(None, None, 0, NonNull::from(&mut list).cast()), 0); b
        }
    }
    fn f(x: &[f32]) -> Vec<u8> { x.iter().flat_map(|v| v.to_le_bytes()).collect() }
    #[test]
    fn its_buffers_are_read() {
        let float = kAudioFormatFlagIsFloat | kAudioFormatFlagIsPacked; let b = buffer(48000.0, float | kAudioFormatFlagIsNonInterleaved, 32, 2, 3, &mut [f(&[0.5, 1.0, 0.0]), f(&[0.5, 0.0, -1.0])]); assert_eq!(mac::samples(&b), Some((48000, vec![0.5, 0.5, -0.5])), "each channel by itself, as macOS gives them");
        let b = buffer(44100.0, float, 32, 2, 2, &mut [f(&[1.0, 0.0, 0.25, 0.25])]); assert_eq!(mac::samples(&b), Some((44100, vec![0.5, 0.25]))); let b = buffer(16000.0, kAudioFormatFlagIsSignedInteger | kAudioFormatFlagIsPacked, 16, 1, 2, &mut [vec![0, 0x40, 0, 0xc0]]); assert_eq!(mac::samples(&b), Some((16000, vec![0.5, -0.5])));
        let b = buffer(48000.0, float | kAudioFormatFlagIsBigEndian, 32, 1, 1, &mut [f(&[1.0])]); assert_eq!(mac::samples(&b), None, "a form it does not know is no sound");
    }
    #[test]
    fn it_wishes_for_all_sound_but_its_own() { let c = mac::wish().unwrap(); unsafe { assert!(c.capturesAudio() && c.excludesCurrentProcessAudio() && !c.showsCursor()); assert_eq!((c.sampleRate(), c.channelCount(), c.width(), c.height()), (48000, 2, 2, 2)); let every = c.minimumFrameInterval(); let v = every.value; assert_eq!(v, 10); } }
    #[test]
    fn it_knows_its_own() { let mut c = std::process::Command::new("/bin/sleep").arg("5").spawn().unwrap(); assert!(mac::ours(std::process::id() as i32) && mac::ours(c.id() as i32)); assert!(!mac::ours(1) && !mac::ours(0) && !mac::ours(-1) && !mac::ours(i32::MAX) && !mac::ours(unsafe { libc::getppid() })); let _ = c.kill(); let _ = c.wait(); }
    #[test]
    fn an_ear_can_be_made() { let (f, _got, word) = server::feed(); let e = mac::Ear::new(f); drop(e); assert!(word().is_none()); let _ = here().allowed(); }
}
