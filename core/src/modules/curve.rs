//! A stroke as a hand draws it: a smooth line through a few points (centripetal Catmull-Rom, which makes no loops and no corners), told as many
//! points at equal distances. A line through two points stays a straight one.
use crate::js::*;
use num::{hypot, max, min, round};

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Point {
    pub x: f64,
    pub y: f64,
}
fn far(a: Point, b: Point) -> f64 {
    hypot(&[a.x - b.x, a.y - b.y])
}
fn mix(a: Point, b: Point, ta: f64, tb: f64, t: f64) -> Point {
    Point { x: (a.x * (tb - t) + b.x * (t - ta)) / (tb - ta), y: (a.y * (tb - t) + b.y * (t - ta)) / (tb - ta) }
}
pub fn curve(points: &[Point], most: f64) -> Vec<Point> {
    let p: Vec<Point> = points.iter().enumerate().filter(|(i, a)| *i == 0 || far(**a, points[i - 1]) > 0.5).map(|(_, a)| *a).collect();
    if p.len() < 2 {
        return points.iter().take(2).copied().collect();
    }
    let (n, last) = (p.len(), p[p.len() - 1]);
    let mirror = |a: Point, b: Point| Point { x: 2.0 * a.x - b.x, y: 2.0 * a.y - b.y };
    let mut all = vec![mirror(p[0], p[1])];
    all.extend(&p);
    all.push(mirror(last, p[n - 2]));
    if n > 3 && far(p[0], last) < 3.0 {
        // a ring: its end goes on into its beginning
        all[0] = p[n - 2];
        *all.last_mut().unwrap() = p[1];
    }
    let mut fine = vec![p[0]];
    let gap = |u: Point, v: Point| max(&[1e-3, far(v, u).sqrt()]);
    for w in all.windows(4) {
        let [a, b, c, d] = [w[0], w[1], w[2], w[3]];
        let t1 = gap(a, b);
        let t2 = t1 + gap(b, c);
        let t3 = t2 + gap(c, d);
        for k in 1..=40 {
            let t = t1 + ((t2 - t1) * k as f64) / 40.0;
            let (x, y, z) = (mix(a, b, 0.0, t1, t), mix(b, c, t1, t2, t), mix(c, d, t2, t3, t));
            fine.push(mix(mix(x, y, 0.0, t2, t), mix(y, z, t1, t3, t), t1, t2, t));
        }
    }
    let mut way = vec![0.0];
    for i in 1..fine.len() {
        way.push(way[i - 1] + far(fine[i], fine[i - 1]));
    }
    let long = way[way.len() - 1];
    let n = max(&[2.0, min(&[most, round(long / 6.0)])]);
    let (mut out, mut j, mut k) = (vec![p[0]], 1, 1.0);
    while k < n {
        let want = (long * k) / n;
        while j < way.len() && way[j] < want {
            j += 1;
        }
        let step = way[j] - way[j - 1];
        let q = (want - way[j - 1]) / if step == 0.0 || step.is_nan() { 1.0 } else { step };
        out.push(Point { x: fine[j - 1].x + (fine[j].x - fine[j - 1].x) * q, y: fine[j - 1].y + (fine[j].y - fine[j - 1].y) * q });
        k += 1.0;
    }
    out.push(last);
    out
}

pub fn exports() -> Value {
    obj! {
        "curve" => func!(|a| {
            let points = a[0].iter();
            let p: Vec<Point> = points.iter().map(|p| Point { x: p.get("x").num(), y: p.get("y").num() }).collect();
            let own: Vec<usize> = (0..p.len()).filter(|i| *i == 0 || far(p[*i], p[i - 1]) > 0.5).collect();
            if own.len() < 2 {
                return Ok(points.into_iter().take(2).collect::<Vec<_>>().into());
            }
            let mut out: Vec<Value> = curve(&p, a[1].un(80).num()).into_iter().map(|p| obj! { "x" => p.x, "y" => p.y }).collect();
            let last = out.len() - 1;
            (out[0], out[last]) = (points[own[0]].clone(), points[own[own.len() - 1]].clone()); // the very points that were given, with whatever else they hold
            Ok(out.into())
        }),
    }
}
