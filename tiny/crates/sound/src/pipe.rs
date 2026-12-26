//! From what a system gives to what the engine hears: one channel, 16 000 samples a second, blocks of 1600, and silence where nothing plays. No system, no clock and no thread in here.
use crate::Options;
use std::f64::consts::PI;
use std::time::Duration;

/// How one sample lies in memory.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Form { F32, I16, I32 }
impl Form {
    pub fn size(self) -> usize { if self == Form::I16 { 2 } else { 4 } }
    /// The sample number `i` of these bytes; what is not there is silence.
    pub fn at(self, b: &[u8], i: usize) -> f32 {
        let n = self.size(); let Some(x) = i.checked_mul(n).and_then(|a| b.get(a..a + n)) else { return 0.0 };
        match self { Form::F32 => f32::from_le_bytes([x[0], x[1], x[2], x[3]]), Form::I16 => i16::from_le_bytes([x[0], x[1]]) as f32 / 32768.0, Form::I32 => (i32::from_le_bytes([x[0], x[1], x[2], x[3]]) as f64 / 2147483648.0) as f32 }
    }
}

/// How much of each channel goes into the one that is heard: as a web page mixes it ("speakers"), so as it was until now. A page knows no rule for 7.1 and other forms: 7.1 is taken as 5.1 with two more at the back, everything else is the middle of all.
fn weights(channels: usize) -> Vec<f32> {
    const H: f32 = std::f32::consts::FRAC_1_SQRT_2;
    match channels { 1 => vec![1.0], 2 => vec![0.5; 2], 4 => vec![0.25; 4], 6 => vec![H, H, 1.0, 0.0, 0.5, 0.5], 8 => vec![H, H, 1.0, 0.0, 0.5, 0.5, 0.5, 0.5], n => vec![1.0 / n.max(1) as f32; n] }
}
/// `at(frame, channel)` gives a sample. A number that is none (NaN, endless) would stay in every filter after it, so it is silence.
pub fn mono(channels: usize, frames: usize, at: impl Fn(usize, usize) -> f32) -> Vec<f32> {
    let w = weights(channels); (0..frames).map(|f| { let s: f32 = w.iter().enumerate().map(|(c, k)| at(f, c) * k).sum(); if s.is_finite() { s } else { 0.0 } }).collect()
}

// Measured at the page of the Electron app (tests/today) and the same to the fourth decimal place from 48 000 to 16 000; the speech models were tried with what comes out of it.
const EDGE: f64 = 0.92; // where the filter is half closed, as part of what the lower rate can hold: 7360 Hz of 8000
const CROSSINGS: f64 = 32.0 * EDGE / 3.0; // of the filter to each side: 32 samples when there are 48 000 in a second, more when there are more
const STEPS: u64 = 2048; // places between two samples for which the filter is made ready; the usual rates need 640 at most and are exact

/// From one rate to another, piece by piece, as if it were one. The place of every sample is counted in whole numbers, so nothing drifts however long it goes on.
pub struct Resampler { num: u64, den: u64, half: usize, taps: Vec<Vec<f32>>, held: Vec<f32>, at: usize, part: u64 }
impl Resampler {
    pub fn new(from: u32, to: u32) -> Self {
        let (from, to) = (from.max(1) as u64, to.max(1) as u64); let g = gcd(from, to); let (num, den) = (from / g, to / g);
        if num == den { return Resampler { num, den, half: 0, taps: vec![], held: vec![], at: 0, part: 0 }; }
        let cut = EDGE * (to as f64 / from as f64).min(1.0); let reach = CROSSINGS / cut; let half = reach.ceil() as usize; let steps = den.min(STEPS);
        let taps = (0..steps).map(|p| {
            let frac = p as f64 / steps as f64; let mut row: Vec<f64> = (0..2 * half + 1).map(|i| { let t = i as f64 - half as f64 - frac; let x = t / reach; if x.abs() >= 1.0 { return 0.0; } let w = 0.42 + 0.5 * (PI * x).cos() + 0.08 * (2.0 * PI * x).cos(); let a = PI * cut * t; w * if a.abs() < 1e-9 { 1.0 } else { a.sin() / a } }).collect();
            let sum: f64 = row.iter().sum(); row.iter_mut().for_each(|v| *v /= sum); row.iter().map(|v| *v as f32).collect()
        }).collect();
        Resampler { num, den, half, taps, held: vec![0.0; half], at: half, part: 0 } // before the beginning there was silence
    }
    pub fn feed(&mut self, x: &[f32], out: &mut Vec<f32>) {
        if self.taps.is_empty() { out.extend_from_slice(x); return; }
        self.held.extend_from_slice(x);
        while self.at + self.half < self.held.len() {
            let row = &self.taps[(if self.den <= STEPS { self.part } else { self.part * STEPS / self.den }) as usize]; let here = &self.held[self.at - self.half..=self.at + self.half];
            out.push(here.iter().zip(row).map(|(a, b)| a * b).sum()); self.part += self.num; self.at += (self.part / self.den) as usize; self.part %= self.den;
        }
        let gone = (self.at - self.half).min(self.held.len()); self.held.drain(..gone); self.at -= gone;
    }
}
fn gcd(a: u64, b: u64) -> u64 { if b == 0 { a } else { gcd(b, a % b) } }

const QUIET: Duration = Duration::from_millis(400); // so long nothing may come before it counts as silence: a busy computer brings its sound late, and a hole in a word is worse than a late pause
const BEHIND: Duration = Duration::from_millis(100); // silence is made up to here before now, so that sound that comes after all is not pushed back
const ASLEEP: Duration = Duration::from_secs(3); // nobody looked for so long: the computer slept, and that time is not silence that was heard

/// The engine counts time in samples: a pause ends a sentence, and when something was said is told by how much came before it. A page got silence from the system while nothing played; Windows and Linux
/// give nothing at all then, so it is made here. Sound that flows is never touched, also when the clock of the sound card and that of the computer do not agree.
pub struct Pipe { o: Options, change: Option<(u32, Resampler)>, block: Vec<f32>, from: Duration, looked: Duration, real: Duration, made: u64, silence: u64 }
impl Pipe {
    pub fn new(o: Options, now: Duration) -> Self { Pipe { o, change: None, block: vec![], from: now, looked: now, real: now, made: 0, silence: 0 } }
    /// Sound of one channel, at any rate, which may change on the way.
    pub fn sound(&mut self, now: Duration, rate: u32, x: &[f32], out: &mut dyn FnMut(Vec<f32>)) {
        if rate == 0 || x.is_empty() { return; } if self.change.as_ref().is_none_or(|(r, _)| *r != rate) { self.change = Some((rate, Resampler::new(rate, self.o.rate))); }
        self.look(now); if now.saturating_sub(self.real) >= QUIET { self.silent(now.saturating_sub(Duration::from_secs_f64(x.len() as f64 / rate as f64)), out); } self.real = now; self.put(x, out); // after a pause it begins where it belongs
    }
    /// To be called every few hundredths of a second: silence for what did not come.
    pub fn tick(&mut self, now: Duration, out: &mut dyn FnMut(Vec<f32>)) {
        self.look(now); if now.saturating_sub(self.real) >= QUIET { self.silent(now.saturating_sub(BEHIND), out); }
    }
    fn silent(&mut self, until: Duration, out: &mut dyn FnMut(Vec<f32>)) {
        let due = (until.saturating_sub(self.from).as_secs_f64() * self.o.rate as f64) as u64; let need = due.saturating_sub(self.made); if need == 0 { return; }
        let rate = self.change.as_ref().map_or(self.o.rate, |(r, _)| *r); let n = (need * rate as u64).div_ceil(self.o.rate as u64) as usize; self.silence += need; self.put(&vec![0.0; n], out);
    }
    fn look(&mut self, now: Duration) { let gone = now.saturating_sub(self.looked); if gone > ASLEEP { self.from += gone; self.real += gone; } self.looked = now; }
    fn put(&mut self, x: &[f32], out: &mut dyn FnMut(Vec<f32>)) {
        let had = self.block.len(); match &mut self.change { Some((_, r)) => r.feed(x, &mut self.block), None => self.block.extend_from_slice(x) } self.made += (self.block.len() - had) as u64;
        while self.block.len() >= self.o.block { let rest = self.block.split_off(self.o.block); out(std::mem::replace(&mut self.block, rest)); }
    }
    /// How many of the samples were made silence, because nothing came.
    pub fn silence(&self) -> u64 { self.silence }
}
