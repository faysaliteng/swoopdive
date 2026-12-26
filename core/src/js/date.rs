//! `Date`. The time zone is the host's: under Node Node's own, so that a test with another zone holds here too.
use super::{Value, host, num};

/// Milliseconds since 1970, NaN when it is no date
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Date(pub f64);
/// Of a date: year, month (0 to 11, as in JavaScript), day of the month, hours, minutes, seconds, milliseconds, day of the week (0 is Sunday)
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Parts {
    pub year: i64,
    pub month: i64,
    pub day: i64,
    pub hours: i64,
    pub minutes: i64,
    pub seconds: i64,
    pub ms: i64,
    pub weekday: i64,
}
const DAY: f64 = 86400000.0;
fn days(y: i64, m: i64, d: i64) -> i64 {
    let (y, m) = (y + m.div_euclid(12), m.rem_euclid(12) + 1);
    let y = if m <= 2 { y - 1 } else { y };
    let era = y.div_euclid(400);
    let yoe = y.rem_euclid(400);
    let doy = (153 * (if m > 2 { m - 3 } else { m + 9 }) + 2) / 5;
    era * 146097 + yoe * 365 + yoe / 4 - yoe / 100 + doy - 719468 + d - 1
}
impl Date {
    pub fn now() -> Date {
        Date(host().now())
    }
    /// `Date.UTC(y, m, d, h, mi, s, ms)`, `month` from 0; what is too much runs over into the next, as in JavaScript
    pub fn utc(y: i64, month: i64, d: i64, h: i64, mi: i64, s: i64, ms: i64) -> Date {
        Date(days(y, month, d) as f64 * DAY + (h * 3600000 + mi * 60000 + s * 1000 + ms) as f64)
    }
    /// `new Date(y, m, d, h, mi, s, ms)`: in the zone of the computer
    pub fn local(y: i64, month: i64, d: i64, h: i64, mi: i64, s: i64, ms: i64) -> Date {
        Self::from_wall(Self::utc(y, month, d, h, mi, s, ms).0)
    }
    /// The hour that a clock on the wall shows. One that does not exist (spring) is read with the offset from before, one that comes twice (autumn) is the first.
    fn from_wall(wall: f64) -> Date {
        let h = host();
        let before = h.offset(wall - DAY) * 60000.0;
        let after = h.offset(wall + DAY) * 60000.0;
        for o in [before, after] {
            if h.offset(wall + o) * 60000.0 == o {
                return Date(wall + o);
            }
        }
        Date(wall + before)
    }
    fn split(t: f64) -> Parts {
        let d = (t / DAY).floor();
        let r = (t - d * DAY) as i64;
        let z = d as i64 + 719468;
        let era = z.div_euclid(146097);
        let doe = z.rem_euclid(146097);
        let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
        let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
        let mp = (5 * doy + 2) / 153;
        let m = if mp < 10 { mp + 3 } else { mp - 9 };
        Parts { year: yoe + era * 400 + i64::from(m <= 2), month: m - 1, day: doy - (153 * mp + 2) / 5 + 1, hours: r / 3600000, minutes: r / 60000 % 60, seconds: r / 1000 % 60, ms: r % 1000, weekday: (d as i64 + 4).rem_euclid(7) }
    }
    /// getFullYear, getMonth, getDate, getHours … at once. Not for a date that is none.
    pub fn parts(self) -> Parts {
        Self::split(self.0 - host().offset(self.0) * 60000.0)
    }
    /// getUTCFullYear …
    pub fn utc_parts(self) -> Parts {
        Self::split(self.0)
    }
    pub fn is_valid(self) -> bool {
        self.0.is_finite() && self.0.abs() <= 8.64e15
    }
    /// `toISOString()`
    pub fn iso(self) -> String {
        let p = self.utc_parts();
        let y = if (0..=9999).contains(&p.year) { format!("{:04}", p.year) } else { format!("{}{:06}", if p.year < 0 { '-' } else { '+' }, p.year.abs()) };
        format!("{y}-{:02}-{:02}T{:02}:{:02}:{:02}.{:03}Z", p.month + 1, p.day, p.hours, p.minutes, p.seconds, p.ms)
    }
    /// `Date.parse(t)`: ISO 8601 here; any other form is asked of the host (without one it is no date)
    pub fn parse(t: &str) -> Date {
        let iso = crate::re!(r"^([+-]\d{6}|\d{4})(?:-(\d\d)(?:-(\d\d))?)?(?:T(\d\d):(\d\d)(?::(\d\d)(?:[.,](\d{1,9}))?)?(Z|[+-]\d\d:\d\d)?)?$");
        let Some(m) = iso.exec(t) else {
            let d = host().global("Date");
            return Date(if d.is_nullish() { f64::NAN } else { d.call("parse", &[t.into()]).map_or(f64::NAN, |v| v.num()) });
        };
        let n = |i: usize, d: i64| m.get(i).map_or(d, |x| num::parse(x) as i64);
        let (mo, d, h, mi, s) = (n(2, 1), n(3, 1), n(4, 0), n(5, 0), n(6, 0));
        let ms = m.get(7).map_or(0, |x| format!("{:0<3}", x)[..3].parse().unwrap_or(0));
        let last = Self::split(Self::utc(n(1, 0), mo, 0, 0, 0, 0, 0).0).day;
        let _ = last;
        if !(1..=12).contains(&mo) || !(1..=31).contains(&d) || h > 24 || (h == 24 && (mi, s, ms) != (0, 0, 0)) || mi > 59 || s > 59 {
            return Date(f64::NAN);
        }
        let utc = Self::utc(n(1, 0), mo - 1, d, h, mi, s, ms);
        match m.get(8) {
            Some("Z") => utc,
            Some(z) => {
                let sign = if z.starts_with('-') { 1.0 } else { -1.0 };
                Date(utc.0 + sign * (num::parse(&z[1..3]) * 60.0 + num::parse(&z[4..6])) * 60000.0)
            }
            None if m.get(4).is_none() => utc, // a day alone is meant in UTC
            None => Self::from_wall(utc.0),
        }
    }
}
/// A date as an object of JavaScript, for the edge: `new Date(t)` in the host, the number without one
impl From<Date> for Value {
    fn from(d: Date) -> Value {
        match host().global("Date") {
            Value::Host(h) => h.construct(&[Value::Num(d.0)]).unwrap_or(Value::Num(d.0)),
            _ => Value::Num(d.0),
        }
    }
}
/// The offset of this computer without Node, by the tables of the system
#[cfg(unix)]
pub fn system_offset(utc: f64) -> f64 {
    #[repr(C)]
    struct Tm {
        f: [i32; 9],
        gmtoff: std::ffi::c_long,
        zone: *const std::ffi::c_char,
    }
    unsafe extern "C" {
        fn localtime_r(t: *const i64, tm: *mut Tm) -> *mut Tm;
    }
    let t = (utc / 1000.0).floor() as i64;
    let mut tm = Tm { f: [0; 9], gmtoff: 0, zone: std::ptr::null() };
    // SAFETY: both point to values of our own that live through the call; the struct is laid out as in macOS and Linux (glibc, musl)
    if unsafe { localtime_r(&t, &mut tm) }.is_null() { 0.0 } else { -(tm.gmtoff as f64) / 60.0 }
}
#[cfg(windows)]
pub fn system_offset(utc: f64) -> f64 {
    #[repr(C)]
    #[derive(Default, Clone, Copy)]
    struct Time([u16; 8]);
    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn SystemTimeToTzSpecificLocalTime(zone: *const std::ffi::c_void, utc: *const Time, local: *mut Time) -> i32;
    }
    let p = Date::split(utc);
    let u = Time([p.year as u16, p.month as u16 + 1, p.weekday as u16, p.day as u16, p.hours as u16, p.minutes as u16, p.seconds as u16, 0]);
    let mut l = Time::default();
    // SAFETY: a null zone means the one in force, both times are values of our own
    if unsafe { SystemTimeToTzSpecificLocalTime(std::ptr::null(), &u, &mut l) } == 0 {
        return 0.0;
    }
    let f = |t: &Time| Date::utc(t.0[0] as i64, t.0[1] as i64 - 1, t.0[3] as i64, t.0[4] as i64, t.0[5] as i64, t.0[6] as i64, 0).0;
    (f(&u) - f(&l)) / 60000.0
}
