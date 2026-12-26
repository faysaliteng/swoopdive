//! Sums, packing and pictures.
use crate::wire::{int, num, text, yes, Answer, Fault};
use serde_json::{json, Value};
use sha1::Sha1;
use sha2::{Digest, Sha256, Sha512};
use std::collections::HashMap;
use std::io::{Read, Write};
use std::sync::{Mutex, OnceLock};

#[derive(Clone)] enum Sum { A(Sha1), B(Sha256), C(Sha512) }
impl Sum {
    fn new(k: &str) -> Result<Self, Fault> { Ok(match k { "sha1" => Sum::A(Sha1::new()), "sha256" => Sum::B(Sha256::new()), "sha512" => Sum::C(Sha512::new()), _ => return Err(Fault::new("ENOSYS", k)) }) }
    fn add(&mut self, b: &[u8]) { match self { Sum::A(h) => h.update(b), Sum::B(h) => h.update(b), Sum::C(h) => h.update(b) } }
    fn end(self) -> Vec<u8> { match self { Sum::A(h) => h.finalize().to_vec(), Sum::B(h) => h.finalize().to_vec(), Sum::C(h) => h.finalize().to_vec() } }
}
fn sums() -> &'static Mutex<HashMap<u64, Sum>> { static S: OnceLock<Mutex<HashMap<u64, Sum>>> = OnceLock::new(); S.get_or_init(Default::default) }
pub fn crypto(op: &str, a: &Value, body: &[u8]) -> Answer {
    let id = int(a, "id"); let mut all = sums().lock().unwrap(); let mut s = match all.remove(&id) { Some(s) => s, None => Sum::new(text(a, "kind"))? }; if op == "hash" { drop(all); s.add(body); return Ok((json!({}), s.end())); }
    let id = if id == 0 { all.keys().max().unwrap_or(&0) + 1 } else { id }; s.add(body); all.insert(id, s); Ok((json!(id), vec![]))
}
/// `most`: longer than that is refused, before it is all in memory. `partly`: what can be read of a piece that is cut off is enough.
fn open(mut from: impl Read, most: u64, partly: bool) -> Answer {
    let mut out = vec![]; let mut b = vec![0; 65536]; loop { match from.read(&mut b) { Ok(0) => break, Ok(n) => { out.extend_from_slice(&b[..n]); if most > 0 && out.len() as u64 > most { return Err(Fault::new("ERR_BUFFER_TOO_LARGE", format!("Cannot create a Buffer larger than {most} bytes"))); } } Err(e) if partly && e.kind() == std::io::ErrorKind::UnexpectedEof => break, Err(e) => return Err(Fault::new(if e.kind() == std::io::ErrorKind::UnexpectedEof { "Z_BUF_ERROR" } else { "Z_DATA_ERROR" }, e.to_string())) } }
    Ok((json!({}), out))
}
pub fn zlib(op: &str, a: &Value, body: &[u8]) -> Answer {
    use flate2::{read, write, Compression}; let (most, partly) = (int(a, "most"), yes(a, "partly")); let level = match num(a, "level") { Some(n) if n >= 0.0 => Compression::new(n as u32), _ => Compression::default() }; let done = |r: std::io::Result<Vec<u8>>| Ok((json!({}), r?));
    match op {
        "inflateRaw" => open(read::DeflateDecoder::new(body), most, partly), "inflate" => open(read::ZlibDecoder::new(body), most, partly), "gunzip" => open(read::GzDecoder::new(body), most, partly),
        "deflate" => { let mut e = write::ZlibEncoder::new(vec![], level); e.write_all(body)?; done(e.finish()) } "deflateRaw" => { let mut e = write::DeflateEncoder::new(vec![], level); e.write_all(body)?; done(e.finish()) } "gzip" => { let mut e = write::GzEncoder::new(vec![], level); e.write_all(body)?; done(e.finish()) }
        _ => Err(Fault::new("ENOSYS", format!("zlib.{op}"))),
    }
}
fn bad(e: impl std::fmt::Display) -> Fault { Fault::new("EINVAL", e.to_string()) }
/// A PNG as red, green, blue and see-through, eight bits each.
pub fn read_png(b: &[u8]) -> Result<(u32, u32, Vec<u8>), Fault> {
    let mut d = png::Decoder::new(std::io::Cursor::new(b)); d.set_transformations(png::Transformations::normalize_to_color8() | png::Transformations::ALPHA); let mut r = d.read_info().map_err(bad)?; let mut px = vec![0; r.output_buffer_size().ok_or_else(|| bad("too large"))?]; let i = r.next_frame(&mut px).map_err(bad)?; px.truncate(i.buffer_size());
    let rgba = match i.color_type { png::ColorType::Rgba => px, png::ColorType::GrayscaleAlpha => px.chunks_exact(2).flat_map(|p| [p[0], p[0], p[0], p[1]]).collect(), png::ColorType::Rgb => px.chunks_exact(3).flat_map(|p| [p[0], p[1], p[2], 255]).collect(), png::ColorType::Grayscale => px.iter().flat_map(|p| [*p, *p, *p, 255]).collect(), _ => return Err(bad("a palette")) }; Ok((i.width, i.height, rgba))
}
pub fn write_png(w: u32, h: u32, rgba: &[u8]) -> Result<Vec<u8>, Fault> { if rgba.len() != (w as usize) * (h as usize) * 4 { return Err(bad("the size is not right")); } let mut out = vec![]; { let mut e = png::Encoder::new(&mut out, w, h); e.set_color(png::ColorType::Rgba); e.set_depth(png::BitDepth::Eight); e.set_compression(png::Compression::Fast); let mut w = e.write_header().map_err(bad)?; w.write_image_data(rgba).map_err(bad)?; } Ok(out) }
pub fn image(op: &str, a: &Value, body: &[u8]) -> Answer {
    let (w, h) = (int(a, "width") as u32, int(a, "height") as u32); let size = |w: u32, h: u32| json!({ "width": w, "height": h });
    match op {
        "read" => { let (w, h, px) = read_png(body)?; Ok((size(w, h), px)) } "load" => { let (w, h, px) = read_png(&std::fs::read(text(a, "p"))?)?; Ok((size(w, h), px)) } "png" => Ok((json!({}), write_png(w, h, body)?)),
        "resize" => { let t = &a["to"]; let (tw, th) = match (num(t, "width"), num(t, "height")) { (Some(x), Some(y)) => (x, y), (Some(x), None) => (x, x * h as f64 / w.max(1) as f64), (None, Some(y)) => (y * w as f64 / h.max(1) as f64, y), _ => (w as f64, h as f64) }; let (tw, th) = ((tw.round() as u32).max(1), (th.round() as u32).max(1)); Ok((size(tw, th), shrink(body, w, h, tw, th))) }
        _ => crate::host::image(op, a, body),
    }
}
/// Every new point is the middle of the old points under it.
fn shrink(px: &[u8], w: u32, h: u32, tw: u32, th: u32) -> Vec<u8> {
    let mut out = Vec::with_capacity((tw * th * 4) as usize); for y in 0..th { for x in 0..tw { let (x0, x1) = ((x as u64 * w as u64 / tw as u64) as u32, (((x + 1) as u64 * w as u64).div_ceil(tw as u64) as u32).min(w)); let (y0, y1) = ((y as u64 * h as u64 / th as u64) as u32, (((y + 1) as u64 * h as u64).div_ceil(th as u64) as u32).min(h)); let mut s = [0u64; 4]; let mut n = 0u64; for j in y0..y1.max(y0 + 1) { for i in x0..x1.max(x0 + 1) { let k = ((j * w + i) * 4) as usize; if let Some(p) = px.get(k..k + 4) { for c in 0..4 { s[c] += p[c] as u64; } n += 1; } } } for c in s { out.push((c / n.max(1)) as u8); } } } out
}
#[cfg(test)] mod tests {
    use super::*;
    #[test] fn sums_and_packing() { let (_, b) = crypto("hash", &json!({ "kind": "sha256" }), b"abc").unwrap(); assert_eq!(b[..4], [0xba, 0x78, 0x16, 0xbf]); let (_, z) = zlib("deflate", &json!({}), &[7; 1000]).unwrap(); assert_eq!(zlib("inflate", &json!({}), &z).unwrap().1, vec![7; 1000]); assert_eq!(zlib("inflate", &json!({ "most": 10 }), &z).unwrap_err().code, "ERR_BUFFER_TOO_LARGE"); assert_eq!(zlib("inflate", &json!({}), &z[..z.len() - 6]).unwrap_err().code, "Z_BUF_ERROR"); }
    #[test] fn pictures() { let px: Vec<u8> = (0..64).collect(); let p = write_png(4, 4, &px).unwrap(); assert_eq!(read_png(&p).unwrap(), (4, 4, px)); }
}
