//! Where the screens lie in points when each has its own scaling (Windows): the system only knows pixels, and dividing each place by its own screen's scaling lays the screens over each other.
//! So the main screen keeps its corner, and every other one is laid at the edge at which it touches one that is laid already. No two overlap, and a place in points belongs to one screen only.

/// Pixels `x y w h`, pixels per point `k`; `px py wide tall` are its place in points, in whole numbers.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Screen { pub x: f64, pub y: f64, pub w: f64, pub h: f64, pub k: f64, pub px: f64, pub py: f64, pub wide: f64, pub tall: f64 }
impl Screen {
    fn new(s: &(f64, f64, f64, f64, f64)) -> Self { let k = if s.4 > 0.0 { s.4 } else { 1.0 }; Screen { x: s.0, y: s.1, w: s.2, h: s.3, k, px: (s.0 / k).round(), py: (s.1 / k).round(), wide: (s.2 / k).round(), tall: (s.3 / k).round() } }
    pub fn points(&self, x: f64, y: f64) -> (f64, f64) { (self.px + (x - self.x) / self.k, self.py + (y - self.y) / self.k) }
    pub fn pixels(&self, x: f64, y: f64) -> (f64, f64) { (self.x + (x - self.px) * self.k, self.y + (y - self.py) * self.k) }
    /// The same in whole points, and a place on this screen stays on it when the last point is not a full one.
    pub fn whole(&self, x: f64, y: f64) -> (f64, f64) { let (a, b) = self.points(x, y); let (a, b) = (a.round(), b.round()); (if x < self.x + self.w { a.min(self.px + self.wide - 1.0) } else { a }, if y < self.y + self.h { b.min(self.py + self.tall - 1.0) } else { b }) }
}
/// Every screen where its own scaling puts it: for a system that already counts in points of its own.
pub fn plain(all: &[(f64, f64, f64, f64, f64)]) -> Vec<Screen> { all.iter().map(Screen::new).collect() }

pub fn lay(all: &[(f64, f64, f64, f64, f64)]) -> Vec<Screen> {
    let mut out = plain(all); if out.is_empty() { return out; } let main = out.iter().position(|s| s.x <= 0.0 && s.y <= 0.0 && s.x + s.w > 0.0 && s.y + s.h > 0.0).unwrap_or(0);
    let mut laid = vec![main]; while laid.len() < out.len() {
        // the pair that lies closest together, and of those the one with the longest common edge
        let mut best: Option<(f64, usize, usize)> = None; for i in 0..out.len() { if laid.contains(&i) { continue; } for &j in &laid { let (s, p) = (&out[i], &out[j]); let gx = (s.x - (p.x + p.w)).max(p.x - (s.x + s.w)); let gy = (s.y - (p.y + p.h)).max(p.y - (s.y + s.h)); let gap = gx.max(0.0).powi(2) + gy.max(0.0).powi(2); let cost = gap * 1e6 + gx.max(gy).min(0.0).max(-1.0) + gx.min(gy).clamp(-1e5, 0.0); if best.is_none_or(|b| cost < b.0) { best = Some((cost, i, j)); } } }
        let Some((_, i, j)) = best else { break }; let p = out[j]; let mut s = out[i];
        // beside it: where the edge is, with a gap between them in its own points; along the edge: as far down (or right) as it is there
        let one = |s0: f64, len: f64, size: f64, p0: f64, plen: f64, at: f64, psize: f64, sk: f64| -> (f64, i32) { if s0 >= p0 + plen { (at + psize + ((s0 - p0 - plen) / p.k).round(), 1) } else if s0 + len <= p0 { (at - size - ((p0 - s0 - len) / p.k).round(), -1) } else if s0 >= p0 { (at + ((s0 - p0) / p.k).round().min(psize - 1.0), 0) } else { (at - ((p0 - s0) / sk).round().min(size - 1.0), 0) } };
        let (x, dx) = one(s.x, s.w, s.wide, p.x, p.w, p.px, p.wide, s.k); let (y, dy) = one(s.y, s.h, s.tall, p.y, p.h, p.py, p.tall, s.k); (s.px, s.py) = (x, y);
        if dx != 0 || dy != 0 { // a third screen can be in the way, because this one is larger in points than it looks from there: it goes on in its direction
            for _ in 0..=laid.len() { let Some(q) = laid.iter().map(|&n| out[n]).find(|q| over(&s, q)) else { break }; if dx > 0 { s.px = q.px + q.wide; } else if dx < 0 { s.px = q.px - s.wide; } else if dy > 0 { s.py = q.py + q.tall; } else { s.py = q.py - s.tall; } }
        }
        out[i] = s; laid.push(i);
    }
    out
}
fn over(a: &Screen, b: &Screen) -> bool { a.px < b.px + b.wide && b.px < a.px + a.wide && a.py < b.py + b.tall && b.py < a.py + a.tall }
fn far(x: f64, y: f64, r: (f64, f64, f64, f64)) -> f64 { let dx = (r.0 - x).max(x - (r.0 + r.2 - 1.0)).max(0.0); let dy = (r.1 - y).max(y - (r.1 + r.3 - 1.0)).max(0.0); dx * dx + dy * dy }
/// The screen of a place in pixels, or the nearest one.
pub fn of_pixel(all: &[Screen], x: f64, y: f64) -> Option<Screen> { all.iter().min_by(|a, b| far(x, y, (a.x, a.y, a.w, a.h)).total_cmp(&far(x, y, (b.x, b.y, b.w, b.h)))).copied() }
/// The screen of a place in points, or the nearest one.
pub fn of_point(all: &[Screen], x: f64, y: f64) -> Option<Screen> { all.iter().min_by(|a, b| far(x, y, (a.px, a.py, a.wide, a.tall)).total_cmp(&far(x, y, (b.px, b.py, b.wide, b.tall)))).copied() }

#[cfg(test)]
mod tests {
    use super::*;
    type L = Vec<(f64, f64, f64, f64, f64)>;
    /// Every place on every screen goes to points and back to the same screen, and lands at most one point beside where it was.
    fn holds(name: &str, l: &L) -> Vec<Screen> {
        let all = lay(l); for (i, a) in all.iter().enumerate() { for b in &all[i + 1..] { assert!(!over(a, b), "{name}: {a:?} lies over {b:?}"); } }
        for s in &all { for fx in [0.0, 0.01, 0.25, 0.5, 0.75, 0.99, 1.0] { for fy in [0.0, 0.01, 0.25, 0.5, 0.75, 0.99, 1.0] { let (x, y) = ((s.x + fx * (s.w - 1.0)).round(), (s.y + fy * (s.h - 1.0)).round()); assert_eq!(of_pixel(&all, x, y), Some(*s), "{name}"); let (a, b) = s.whole(x, y); let to = of_point(&all, a, b).unwrap(); assert_eq!(to, *s, "{name}: pixel {x},{y} is point {a},{b}"); let (u, v) = to.pixels(a, b); assert!((u - x).abs() <= s.k && (v - y).abs() <= s.k, "{name}: pixel {x},{y} comes back as {u},{v}"); } } }
        all
    }
    #[test] fn one_screen_is_as_before() { let a = holds("one", &vec![(0.0, 0.0, 2560.0, 1440.0, 1.5)]); assert_eq!((a[0].px, a[0].py, a[0].wide, a[0].tall), (0.0, 0.0, 1707.0, 960.0)); }
    #[test] fn two_screens_with_the_same_scaling_are_as_before() { let l = vec![(0.0, 0.0, 1920.0, 1080.0, 1.25), (1920.0, -200.0, 1920.0, 1080.0, 1.25)]; assert_eq!(holds("same", &l), plain(&l)); }
    #[test] fn side_by_side() { let a = holds("150 % on the right", &vec![(0.0, 0.0, 1920.0, 1080.0, 1.0), (1920.0, 0.0, 2560.0, 1440.0, 1.5)]); assert_eq!((a[1].px, a[1].py), (1920.0, 0.0)); let a = holds("150 % is the main one", &vec![(0.0, 0.0, 2560.0, 1440.0, 1.5), (2560.0, 300.0, 1920.0, 1080.0, 1.0)]); assert_eq!((a[1].px, a[1].py), (1707.0, 200.0)); }
    #[test] fn the_main_one_on_the_right() { let a = holds("right", &vec![(-2560.0, -100.0, 2560.0, 1440.0, 1.5), (0.0, 0.0, 1920.0, 1080.0, 1.0)]); assert_eq!((a[0].px, a[0].py), (-1707.0, -67.0)); }
    #[test] fn one_above_the_other() { let a = holds("above", &vec![(0.0, 0.0, 1920.0, 1080.0, 1.0), (-320.0, -1440.0, 2560.0, 1440.0, 2.0)]); assert_eq!((a[1].px, a[1].py), (-160.0, -720.0)); let a = holds("below", &vec![(0.0, 0.0, 2880.0, 1800.0, 2.0), (0.0, 1800.0, 1920.0, 1080.0, 1.0)]); assert_eq!((a[1].px, a[1].py), (0.0, 900.0)); }
    #[test] fn three_and_four() {
        holds("three in a row", &vec![(0.0, 0.0, 1920.0, 1080.0, 1.0), (1920.0, 0.0, 3840.0, 2160.0, 2.0), (-1366.0, 200.0, 1366.0, 768.0, 1.25)]);
        holds("a small one under two", &vec![(0.0, 0.0, 3840.0, 2160.0, 2.0), (3840.0, 0.0, 1920.0, 1080.0, 1.0), (3000.0, 2160.0, 1920.0, 1080.0, 1.0)]);
        holds("a corner filled", &vec![(0.0, 0.0, 1920.0, 1080.0, 1.5), (1920.0, 0.0, 1920.0, 1080.0, 1.0), (0.0, 1080.0, 1920.0, 1080.0, 1.0), (1920.0, 1080.0, 1920.0, 1080.0, 1.25)]);
        holds("only the corners touch", &vec![(0.0, 0.0, 1920.0, 1080.0, 1.0), (1920.0, 1080.0, 1920.0, 1080.0, 1.75), (-1024.0, -768.0, 1024.0, 768.0, 1.25)]);
    }
    #[test] fn any_place_and_any_scaling() { // made up again and again, always the same ones: screens laid at an edge of one that is there, without overlap in pixels
        let mut n = 7u64; let mut dice = |m: u64| { n = n.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407); (n >> 33) % m };
        for round in 0..4000 { let mut l: L = vec![]; for i in 0..2 + dice(3) { let (w, h) = [(1920.0, 1080.0), (2560.0, 1440.0), (3840.0, 2160.0), (1366.0, 768.0), (1080.0, 1920.0)][dice(5) as usize]; let k = [1.0, 1.25, 1.5, 1.75, 2.0, 2.25][dice(6) as usize]; if i == 0 { l.push((0.0, 0.0, w, h, k)); continue; } let p = l[dice(l.len() as u64) as usize]; let along = |a: f64, b: f64, r: u64| (r as f64 / 1000.0 * (a + b - 2.0)).round() - b + 1.0; let r = dice(1001); let (x, y) = match dice(4) { 0 => (p.0 + p.2, p.1 + along(p.3, h, r)), 1 => (p.0 - w, p.1 + along(p.3, h, r)), 2 => (p.0 + along(p.2, w, r), p.1 + p.3), _ => (p.0 + along(p.2, w, r), p.1 - h) }; if l.iter().all(|q| x >= q.0 + q.2 || q.0 >= x + w || y >= q.1 + q.3 || q.1 >= y + h) { l.push((x, y, w, h, k)); } } holds(&format!("round {round} {l:?}"), &l); }
    }
    #[test] fn a_place_beside_every_screen_belongs_to_the_nearest() { let a = lay(&[(0.0, 0.0, 1920.0, 1080.0, 1.0), (1920.0, 0.0, 2560.0, 1440.0, 2.0)]); let k = |x, y| of_point(&a, x, y).unwrap().k; assert_eq!((k(10.0, 10.0), k(1920.0, 5.0), k(1919.0, 5.0), k(9000.0, 9000.0)), (1.0, 2.0, 1.0, 2.0)); assert!(of_point(&[], 1.0, 1.0).is_none()); }
}
