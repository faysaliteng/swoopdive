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
#[test]
#[ignore]
fn it_stays_awake() { if std::env::var("SOUND").is_err() { return; } let a = Awake::new(awake::here()); for (id, kind) in [(1, Kind::Screen), (2, Kind::Computer)] { a.start(id, kind, "a test of SwoopDive").unwrap(); println!("{kind:?}: held"); std::thread::sleep(Duration::from_secs(1)); assert!(a.stop(id)); } }
