//! The converting part beside what the Electron app's own page hands on (tests/today/levels.json, measured with tests/today/main.js and the same made-up sound).
use serde_json::Value;
use std::time::Duration;
use swoopdive_sound::{pipe::{mono, Pipe}, Options};

fn today() -> Value { serde_json::from_str(include_str!("today/levels.json")).unwrap() }
/// What comes out for a tone in the left and one in the right channel, 48 000 samples a second, in pieces as ScreenCaptureKit gives them.
fn out(hz: f64, left: f32, right: f32) -> Vec<f32> {
    let (mut all, mut p) = (vec![], Pipe::new(Options::default(), Duration::ZERO)); let s: Vec<[f32; 2]> = (0..48000).map(|i| { let v = (2.0 * std::f64::consts::PI * hz * i as f64 / 48000.0).sin() as f32; [v * left, v * right] }).collect();
    for (i, c) in s.chunks(960).enumerate() { p.sound(Duration::from_millis(20 * i as u64), 48000, &mono(2, c.len(), |f, k| c[f][k]), &mut |b| { assert_eq!(b.len(), 1600); all.extend(b); }); } all
}
fn level(x: &[f32], hz: f64) -> f64 { let (mut c, mut s) = (0.0, 0.0); for (i, v) in x.iter().enumerate() { let a = 2.0 * std::f64::consts::PI * hz * i as f64 / 16000.0; c += *v as f64 * a.cos(); s += *v as f64 * a.sin(); } 2.0 * (c * c + s * s).sqrt() / x.len() as f64 }

#[test]
fn every_tone_is_as_loud_as_it_was() {
    let t = today(); assert_eq!((t["rate"].as_u64(), t["sizes"].as_array().unwrap().len(), t["sizes"][0].as_u64()), (Some(16000), 1, Some(1600)));
    for t in t["tones"].as_array().unwrap() {
        let (hz, was) = (t["hz"].as_f64().unwrap(), t["out"].as_f64().unwrap()); let o = out(hz, t["left"].as_f64().unwrap() as f32, t["right"].as_f64().unwrap() as f32); let now = level(&o[3200..6400], if hz <= 8000.0 { hz } else { 16000.0 - hz });
        if was < 0.001 { assert!(now < 0.0005, "{hz} Hz: {now} was {was}"); } else { let db = 20.0 * (now / was).log10(); println!("{hz} Hz: {was} was, {now:.5} is, {db:.2} dB"); assert!(db.abs() < 0.02, "{hz} Hz: {now} was {was}, {db} dB"); } // above 8000: what is folded back
    }
}
#[test]
fn silence_goes_on_as_it_did() {
    let t = today(); assert_eq!((t["silence"]["blocks"].as_u64(), t["silence"]["loudest"].as_f64()), (Some(10), Some(0.0))); // ten blocks a second, also when nothing plays
    let (mut n, mut p) = (0, Pipe::new(Options::default(), Duration::ZERO)); for ms in (0..10050).step_by(50) { p.tick(Duration::from_millis(ms), &mut |b| { n += 1; assert!(b.len() == 1600 && b.iter().all(|v| *v == 0.0)); }); } assert_eq!(n, 99);
}
