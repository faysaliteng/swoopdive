//! Is the first sound after silence heard? Plays a row of tones that rise by 110 Hz every quarter of a second and says with which one hearing begins.
//!   cargo run --example first -- <tones.wav> [a file of silence that plays from the start]
use std::process::Command;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use swoopdive_sound::{here, Hear, Options, Told};

fn main() {
    let tones = std::env::args().nth(1).expect("a file with the tones"); let still = std::env::args().nth(2); let hear = Hear::new(here()); let all: Arc<Mutex<Vec<(Instant, Vec<f32>)>>> = Arc::default(); let to = all.clone();
    if let Err(e) = hear.start(Options::default(), Box::new(move |t| if let Told::Sound(x) = t { to.lock().unwrap().push((Instant::now(), x.to_vec())); })) { println!("{e}"); std::process::exit(1); }
    let mut quiet = still.map(|f| Command::new("afplay").arg(f).spawn().unwrap());
    std::thread::sleep(Duration::from_secs(4)); let t0 = Instant::now(); Command::new("afplay").args(["-v", "0.3", &tones]).status().unwrap(); std::thread::sleep(Duration::from_millis(600)); hear.stop(); if let Some(q) = quiet.as_mut() { let _ = q.kill(); let _ = q.wait(); }
    let all = all.lock().unwrap(); let x: Vec<f32> = all.iter().flat_map(|b| b.1.clone()).collect(); let blocks = all.len(); let before = all.iter().filter(|b| b.0 < t0).count();
    let pitch = |s: &[f32]| s.windows(2).filter(|w| w[0] <= 0.0 && w[1] > 0.0).count() as f32 / (s.len() as f32 / 16000.0); // how often it goes up through zero in a second
    let heard: Vec<u32> = x.chunks(1600).filter(|c| (c.iter().map(|v| v * v).sum::<f32>() / c.len() as f32).sqrt() > 0.003).map(|c| (pitch(c) / 110.0).round() as u32 * 110).collect();
    let mut row: Vec<u32> = heard.clone(); row.dedup(); println!("{blocks} blocks, {before} of them before the tones; first loud block {:?} ms after the player was started; tones heard: {row:?}", all.iter().find(|b| (b.1.iter().map(|v| v * v).sum::<f32>() / b.1.len() as f32).sqrt() > 0.003).map(|b| b.0.duration_since(t0).as_millis()));
}
