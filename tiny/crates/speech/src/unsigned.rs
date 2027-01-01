//! One speech model has its weights with a sign (-128 to 127). Processors without VNNI (Intel before 2020 or so, AMD before Zen 4, Intel Macs) add pairs of such products in 16 bits, and there the sums run over:
//! the model writes nonsense on them, in every language (measured on 31 December 2026: 6 of 6 sentences lost, none after this). Counted from 0 to 255 instead, with the middle moved along, the model is the same number
//! for number, w - m = (w + 128) - (m + 128), and those processors add it right. The file keeps its size. It is done once, on such a processor only, before the model is read for the first time; every other processor reads the file as well.
use std::fs::File;
use std::io::{BufReader, BufWriter, Read, Seek, Write};
use std::path::Path;

/// Whether this processor adds signed weights wrongly.
#[cfg(target_arch = "x86_64")]
pub fn needed() -> bool { !(is_x86_feature_detected!("avx512vnni") || is_x86_feature_detected!("avxvnni")) }
#[cfg(not(target_arch = "x86_64"))]
pub fn needed() -> bool { false }

/// What changes in the file: single bytes that get another value, and stretches in which every byte moves by 128.
#[derive(Default, Debug, PartialEq)]
pub struct Change { bytes: Vec<(u64, u8)>, moved: Vec<(u64, u64)> }
struct Walk<R> { r: BufReader<R>, at: u64 }
impl<R: Read + Seek> Walk<R> {
    fn number(&mut self) -> Result<u64, String> { let mut n = 0u64; for i in 0..10 { let mut b = [0u8]; self.r.read_exact(&mut b).map_err(|e| e.to_string())?; self.at += 1; n |= u64::from(b[0] & 127) << (7 * i); if b[0] < 128 { return Ok(n); } } Err("a number in it has no end".into()) }
    fn go(&mut self, to: u64) -> Result<(), String> { let by = i64::try_from(to).unwrap_or(i64::MAX) - self.at as i64; self.r.seek_relative(by).map_err(|e| e.to_string())?; self.at = to; Ok(()) }
    /// The fields of one message until `end`: number, kind, where the field begins, where its content begins and ends (for a plain number: the number itself as the content's beginning).
    fn field(&mut self, end: u64) -> Result<Option<(u64, u64, u64, u64, u64)>, String> {
        if self.at >= end { return Ok(None); } let from = self.at; let tag = self.number()?; let (n, kind) = (tag >> 3, tag & 7);
        let (a, b) = match kind { 0 => { let v = self.number()?; return Ok(Some((n, kind, from, v, self.at))); } 1 => (self.at, self.at + 8), 2 => { let l = self.number()?; (self.at, self.at.checked_add(l).ok_or("a length in it is wrong")?) } 5 => (self.at, self.at + 4), _ => return Err("it is not a model of this kind".into()) };
        if b > end { return Err("a length in it is wrong".into()); } Ok(Some((n, kind, from, a, b)))
    }
}

/// Every table with a sign in the model: ModelProto.graph (7), GraphProto.initializer (5), TensorProto: dims (1), data_type (2: 3 = with a sign, 2 = without), int32_data (5), raw_data (9).
pub fn plan<R: Read + Seek>(r: R, size: u64) -> Result<Change, String> {
    let mut w = Walk { r: BufReader::with_capacity(1 << 16, r), at: 0 }; let mut c = Change::default();
    while let Some((n, kind, _, a, b)) = w.field(size)? { if kind == 0 { continue; } if n != 7 || kind != 2 { w.go(b)?; continue; } w.go(a)?;
        while let Some((n, kind, _, a, b)) = w.field(b)? { if kind == 0 { continue; } if n != 5 || kind != 2 { w.go(b)?; continue; } w.go(a)?;
            let (mut many, mut signed, mut found) = (1u64, None, None); let end = b;
            while let Some((n, kind, from, a, b)) = w.field(end)? { match (n, kind) {
                (1, 0) => many = many.saturating_mul(a), (1, 2) => while w.at < b { many = many.saturating_mul(w.number()?); },
                (2, 0) if a == 3 => signed = Some(b - 1),
                (5, 2) => found = Some((Some(from), a, b)), (9, 2) => found = Some((None, a, b)), _ => {} } if kind != 0 { w.go(b)?; } }
            let Some(kind_at) = signed else { continue }; let Some((tag, a, b)) = found else { return Err("a table in it has no numbers".into()) };
            if b - a != many { return Err("a table in it has another length".into()); } // small numbers written one by one have one byte each only from 0 to 127, and then they can be read as they stand
            c.bytes.push((kind_at, 2)); if let Some(t) = tag { c.bytes.push((t, (9 << 3) | 2)); } if a < b { c.moved.push((a, b)); }
        }
    }
    c.bytes.sort_unstable(); c.moved.sort_unstable(); Ok(c)
}
/// What a process left behind that was ended in the middle: such a piece is as large as the model.
fn tidy(file: &Path, older: std::time::Duration) {
    let Some((dir, name)) = file.parent().zip(file.file_stem().and_then(|n| n.to_str())) else { return }; let start = format!("{name}.");
    for f in std::fs::read_dir(dir).into_iter().flatten().flatten() { let n = f.file_name(); let Some(n) = n.to_str() else { continue }; let Some(pid) = n.strip_prefix(&start).and_then(|n| n.strip_suffix(".part")) else { continue };
        if !pid.is_empty() && pid.bytes().all(|b| b.is_ascii_digit()) && f.metadata().and_then(|m| m.modified()).is_ok_and(|t| t.elapsed().is_ok_and(|t| t >= older)) { let _ = std::fs::remove_file(f.path()); } }
}
/// The file with the change made, written beside it and put in its place when it is whole.
fn make(file: &Path, c: &Change) -> Result<(), String> {
    let e = |x: std::io::Error| x.to_string(); let new = file.with_extension(format!("{}.part", std::process::id()));
    let done = (|| {
        let mut r = File::open(file).map_err(e)?; let mut w = BufWriter::with_capacity(1 << 20, File::create(&new).map_err(e)?); let mut buf = vec![0u8; 1 << 22]; let mut at = 0u64; let (mut i, mut j) = (0, 0);
        loop {
            let n = r.read(&mut buf).map_err(e)?; if n == 0 { break; } let end = at + n as u64;
            while i < c.bytes.len() && c.bytes[i].0 < end { buf[(c.bytes[i].0 - at) as usize] = c.bytes[i].1; i += 1; }
            while j < c.moved.len() && c.moved[j].0 < end { let (a, b) = c.moved[j]; for x in &mut buf[(a.max(at) - at) as usize..(b.min(end) - at) as usize] { *x ^= 0x80; } if b > end { break; } j += 1; }
            w.write_all(&buf[..n]).map_err(e)?; at = end;
        }
        w.into_inner().map_err(|x| x.to_string())?.sync_all().map_err(e)?; std::fs::rename(&new, file).map_err(e)
    })(); if done.is_err() { let _ = std::fs::remove_file(&new); } done
}
fn look(file: &Path) -> Result<Change, String> { let f = File::open(file).map_err(|x| x.to_string())?; let size = f.metadata().map_err(|x| x.to_string())?.len(); plan(f, size) }
/// Makes the file right for this processor, once. Another process may do the same at the same time: whoever is second finds it done.
pub fn ready(file: &str) -> Result<(), String> {
    let file = Path::new(file); tidy(file, std::time::Duration::from_secs(300)); let c = look(file)?; if c.bytes.is_empty() { return Ok(()); } // a piece of a minute ago is still too young for the next start, so every start looks for one
    make(file, &c).or_else(|why| if look(file).is_ok_and(|c| c.bytes.is_empty()) { Ok(()) } else { Err(why) })
}

#[cfg(test)]
mod tests {
    use super::*;
    fn field(n: u8, content: &[u8]) -> Vec<u8> { let mut v = vec![(n << 3) | 2]; let mut l = content.len(); while l > 127 { v.push((l & 127) as u8 | 128); l >>= 7; } v.push(l as u8); v.extend_from_slice(content); v }
    fn table(kind: u8, dims: &[u8], raw: bool, numbers: &[u8]) -> Vec<u8> { let mut t = Vec::new(); for d in dims { t.extend([8, *d]); } t.extend([16, kind]); if raw { t.extend(field(8, b"name")); } t.extend(field(if raw { 9 } else { 5 }, numbers)); if !raw { t.extend(field(8, b"middle")); } field(5, &t) }
    fn model(tables: &[Vec<u8>]) -> Vec<u8> { let mut g = field(1, b"a step of the model, with \x05\x03 in it"); g.extend(field(2, b"graph")); for t in tables { g.extend(t); } let mut m = vec![8, 8]; m.extend(field(2, b"maker")); m.extend(field(7, &g)); m.extend(field(8, &[16, 17])); m }
    fn there(name: &str, bytes: &[u8]) -> std::path::PathBuf { let p = std::env::temp_dir().join(format!("swoopdive-unsigned-{}-{name}.onnx", std::process::id())); std::fs::write(&p, bytes).unwrap(); p }

    #[test]
    fn a_model_with_a_sign_becomes_the_same_one_without_and_only_once() {
        let weights: Vec<u8> = (0..200u8).map(|i| i.wrapping_mul(37)).collect(); let less: Vec<u8> = weights.iter().map(|w| ((*w as i8) as i16 + 128) as u8).collect();
        let before = model(&[table(3, &[2, 100], true, &weights), table(3, &[3], false, &[0, 0, 5]), table(1, &[1], true, &[1, 2, 3, 4]), table(2, &[2], true, &[7, 200])]);
        let after = model(&[table(2, &[2, 100], true, &less), { let mut t = table(2, &[3], false, &[128, 128, 133]); let at = t.iter().position(|b| *b == (5 << 3) | 2).unwrap(); let next = at + 1 + t[at + 1..].iter().position(|b| *b == (5 << 3) | 2).unwrap(); t[next] = (9 << 3) | 2; t }, table(1, &[1], true, &[1, 2, 3, 4]), table(2, &[2], true, &[7, 200])]);
        let p = there("once", &before); ready(p.to_str().unwrap()).unwrap(); assert_eq!(std::fs::read(&p).unwrap(), after); assert_eq!(before.len(), after.len());
        ready(p.to_str().unwrap()).unwrap(); assert_eq!(std::fs::read(&p).unwrap(), after); std::fs::remove_file(p).unwrap();
    }
    /// A model that is really there: UNSIGNED=<a copy of the file> cargo test -- --ignored the_real_model
    #[test]
    #[ignore]
    fn the_real_model() { let f = std::env::var("UNSIGNED").unwrap(); let t = std::time::Instant::now(); ready(&f).unwrap(); println!("made in {} ms", t.elapsed().as_millis()); let t = std::time::Instant::now(); ready(&f).unwrap(); println!("looked at again in {} ms", t.elapsed().as_millis()); }
    #[test]
    fn what_is_not_such_a_model_stays_as_it_is_and_is_said() {
        for (name, bytes) in [("text", b"this is no model at all".to_vec()), ("cut", { let mut m = model(&[table(3, &[2, 100], true, &[1; 200])]); m.truncate(120); m }), ("long", model(&[table(3, &[4], false, &[0x80, 1, 0, 0, 0])]))] {
            let p = there(name, &bytes); assert!(ready(p.to_str().unwrap()).is_err(), "{name}"); assert_eq!(std::fs::read(&p).unwrap(), bytes); std::fs::remove_file(p).unwrap();
        }
    }
    #[test]
    fn a_piece_that_was_left_behind_goes_and_nothing_else_does() {
        let d = std::env::temp_dir().join(format!("swoopdive-unsigned-{}", std::process::id())); std::fs::create_dir_all(&d).unwrap(); let all = ["decoder.int8.onnx", "decoder.int8.4711.part", "decoder.int8.mine.part", "decoder.int8.part", "encoder.int8.4711.part", "tokens.txt"]; for f in all { std::fs::write(d.join(f), f).unwrap(); }
        let file = d.join(all[0]); tidy(&file, std::time::Duration::from_secs(300)); assert_eq!(std::fs::read_dir(&d).unwrap().count(), 6, "one that is being written now stays"); tidy(&file, std::time::Duration::ZERO);
        let mut left: Vec<String> = std::fs::read_dir(&d).unwrap().map(|f| f.unwrap().file_name().into_string().unwrap()).collect(); left.sort(); std::fs::remove_dir_all(&d).unwrap(); assert_eq!(left, ["decoder.int8.mine.part", "decoder.int8.onnx", "decoder.int8.part", "encoder.int8.4711.part", "tokens.txt"]);
    }
    /// Closed in the middle and started again a minute later: then the piece is too young to go, and the model is made right. From then on there was nothing to do, and the piece stayed for good.
    #[test]
    fn a_piece_that_was_too_young_at_the_next_start_goes_at_a_later_one() {
        let d = std::env::temp_dir().join(format!("swoopdive-unsigned-late-{}", std::process::id())); std::fs::create_dir_all(&d).unwrap(); let file = d.join("decoder.int8.onnx"); let piece = d.join("decoder.int8.4711.part"); let f = file.to_str().unwrap();
        std::fs::write(&file, model(&[table(3, &[2, 100], true, &[1; 200])])).unwrap(); std::fs::write(&piece, b"half of it").unwrap(); let old = |secs| File::options().write(true).open(&piece).unwrap().set_modified(std::time::SystemTime::now() - std::time::Duration::from_secs(secs)).unwrap();
        old(60); ready(f).unwrap(); assert!(piece.exists(), "another process may be writing it"); let made = std::fs::read(&file).unwrap(); ready(f).unwrap(); assert!(piece.exists()); old(3600); ready(f).unwrap(); let gone = !piece.exists(); let same = std::fs::read(&file).unwrap() == made; std::fs::remove_dir_all(&d).unwrap(); assert!(gone, "an hour old, and nobody needs it"); assert!(same);
    }
    #[test]
    fn a_change_across_the_pieces_it_is_read_in_is_whole() {
        let n = (1usize << 22) + 1000; let c = Change { bytes: vec![(3, 9), ((1 << 22) + 5, 1)], moved: vec![(10, (1 << 22) - 1), ((1 << 22) + 10, n as u64)] }; let p = there("big", &vec![1u8; n]); make(&p, &c).unwrap(); let r = std::fs::read(&p).unwrap(); std::fs::remove_file(p).unwrap();
        for (i, b) in r.iter().enumerate() { let want = if i == 3 { 9 } else if i == (1 << 22) + 5 { 1 } else if (10..(1 << 22) - 1).contains(&i) || i >= (1 << 22) + 10 { 129 } else { 1 }; assert_eq!(*b, want, "{i}"); } assert_eq!(r.len(), n);
    }
}
