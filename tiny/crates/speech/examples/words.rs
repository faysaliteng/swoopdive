//! `<file> <line of JavaScript> <file of f32 samples>` gives what the line makes of the file's exports and the samples, and on the other pipe how long it took. Without arguments: reads lines of `file<TAB>function<TAB>arguments as JSON` and answers each with what the function gives in the engine of the worker. test/words.test.js compares that with Node.
use std::io::{BufRead, Write};
fn main() {
    std::thread::Builder::new().stack_size(16 << 20).spawn(|| {
        let r = swoopdive_speech::worker::Rules::new().unwrap();
        let a: Vec<String> = std::env::args().skip(1).collect(); if let [file, line, f] = &a[..] { let b = std::fs::read(f).unwrap(); let t = std::time::Instant::now(); println!("{}", r.run(file, line, swoopdive_speech::pipe::floats(&b)).unwrap()); eprintln!("{} ms", t.elapsed().as_millis()); return; }
        let mut out = std::io::BufWriter::new(std::io::stdout().lock());
        for l in std::io::stdin().lock().lines() { let l = l.unwrap(); let mut p = l.splitn(3, '\t'); let (f, n, a) = (p.next().unwrap(), p.next().unwrap(), p.next().unwrap()); writeln!(out, "{}", r.ask(f, n, a).unwrap_or_else(|e| format!("error: {}", e.replace('\n', " ")))).unwrap(); }
    }).unwrap().join().unwrap();
}
