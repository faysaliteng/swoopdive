//! Hears what this computer plays for some seconds and shows how loud it is. Nothing is kept, nothing is played, and no permission is asked for: when it is missing, it says so and ends.
//!   cargo run --example hear -- 10
use std::sync::{atomic::{AtomicU64, Ordering::SeqCst}, Arc};
use std::time::Duration;
use swoopdive_sound::{here, Hear, Options, Told};

fn main() {
    let secs = std::env::args().nth(1).and_then(|s| s.parse().ok()).unwrap_or(10u64).clamp(1, 600); let hear = Hear::new(here()); let n = Arc::new(AtomicU64::new(0)); let count = n.clone();
    let r = hear.start(Options::default(), Box::new(move |t| match t {
        Told::Sound(x) => { let i = count.fetch_add(1, SeqCst); let l = (x.iter().map(|v| v * v).sum::<f32>() / x.len() as f32).sqrt(); let db = 20.0 * l.max(1e-5).log10(); if i % 5 == 4 { println!("{:5.1} s  {} samples  {db:6.1} dB  {}", (i + 1) as f32 / 10.0, x.len(), "#".repeat(((db + 60.0).max(0.0) / 2.0) as usize)); } }
        Told::Over { why, detail } => println!("over: {why} ({detail})"),
    }));
    if let Err(e) = r { println!("{e}"); std::process::exit(1); }
    std::thread::sleep(Duration::from_secs(secs)); let s = hear.state(); hear.stop(); println!("{} blocks in {secs} s; {s:?}", n.load(SeqCst));
}
