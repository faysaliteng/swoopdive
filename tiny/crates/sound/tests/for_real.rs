//! With the sound of the computer that runs it: for a cloud machine, and only when it is asked for by name. It plays nothing and never opens a question; without the permission of a Mac it says so and is over.
//!   SOUND=1 cargo test --test for_real -- --ignored --nocapture
//! On a Linux without loudspeakers first: pulseaudio --start --exit-idle-time=-1 && pactl load-module module-null-sink
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use swoopdive_sound::{awake::{self, Awake, Kind}, here, Fail, Hear, Options, Told};

#[test]
#[ignore]
fn it_hears_this_computer() {
    if std::env::var("SOUND").is_err() { return; } let hear = Hear::new(here());
    for round in 1..=3 {
        let got: Arc<Mutex<Vec<Told>>> = Arc::default(); let g = got.clone(); let t = Instant::now();
        match hear.start(Options::default(), Box::new(move |x| g.lock().unwrap().push(x))) { Ok(()) => {} Err(Fail::Access) => { println!("{}", Fail::Access); return; } Err(e) => panic!("{e}") }
        println!("round {round}: it began in {:?}, {:?}", t.elapsed(), hear.state()); std::thread::sleep(Duration::from_secs(3)); let t = Instant::now(); hear.stop(); println!("it ended in {:?}", t.elapsed()); let n = got.lock().unwrap().len();
        assert!((25..=33).contains(&n), "{n} blocks in three seconds, sound or silence"); assert!(got.lock().unwrap().iter().all(|x| matches!(x, Told::Sound(b) if b.len() == 1600 && b.iter().all(|v| v.is_finite())))); std::thread::sleep(Duration::from_millis(500)); assert_eq!(got.lock().unwrap().len(), n);
    }
}
/// Not only blocks but the sound itself: SOUND_PLAYS is a sound file, which this computer plays (it is heard in the room, so only on a machine of the cloud). Before it is played there is silence.
#[test]
#[ignore]
fn it_hears_what_is_played() {
    let (Ok(_), Ok(file)) = (std::env::var("SOUND"), std::env::var("SOUND_PLAYS")) else { println!("not shown: SOUND and SOUND_PLAYS say what is to be played"); return }; assert_eq!(std::env::var("GITHUB_ACTIONS").as_deref(), Ok("true"), "it plays aloud: only on the machines of GitHub");
    let hear = Hear::new(here()); let got: Arc<Mutex<Vec<f32>>> = Arc::default(); let g = got.clone();
    match hear.start(Options::default(), Box::new(move |x| if let Told::Sound(b) = x { g.lock().unwrap().extend(b); })) { Ok(()) => {} Err(e) => panic!("it may not hear, so nothing is shown: {e}") }
    std::thread::sleep(Duration::from_secs(2)); let before = got.lock().unwrap().len(); let mut play = if cfg!(target_os = "macos") { std::process::Command::new("/usr/bin/afplay") } else { std::process::Command::new("paplay") }; assert!(play.arg(&file).status().expect("the player").success()); std::thread::sleep(Duration::from_millis(700)); hear.stop();
    let all = got.lock().unwrap(); let loud = |x: &[f32]| x.iter().fold(0.0f32, |m, v| m.max(v.abs())); let (still, played) = (loud(&all[..before]), loud(&all[before..])); println!("loudest before: {still:.4}, while it was played: {played:.4}, {} samples", all.len()); assert!(played > 0.02 && played > still * 4.0, "{still} {played}");
}
#[test]
#[ignore]
fn it_stays_awake() { if std::env::var("SOUND").is_err() { return; } let a = Awake::new(awake::here()); for (id, kind) in [(1, Kind::Screen), (2, Kind::Computer)] { a.start(id, kind, "a test of SwoopDive").unwrap(); println!("{kind:?}: held"); std::thread::sleep(Duration::from_secs(1)); assert!(a.stop(id)); } }
