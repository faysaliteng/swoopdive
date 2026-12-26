//! How long it takes until the app is there, seen from outside, so that a program with no clock of its own (the one people get, or an older version) is measured the same way.
//! `swoopclock <times> <first|next> <program> [arguments]`: "first" gives it a new home folder every time, "next" the same one, after one start that does not count. One line of JSON for each start, times in ms:
//! `swoopclock watch <seconds> <x> <y> <width> <height>` writes the time of day in ms whenever that part of the screen has changed, and how much of it, so that a cause can be held against its picture.
//! `window` it is on the screen, `picture` there is something in it, `still` its picture no longer changes, and when each program of it began (the system counts those in steps of 10 ms).
#[cfg(target_os = "linux")]
fn main() {
    use std::{collections::{BTreeMap, HashSet}, os::unix::process::CommandExt, process::{Command, Stdio}, thread::sleep, time::{Duration, Instant}};
    use x11rb::{connection::Connection, protocol::xproto::{AtomEnum, ConnectionExt, ImageFormat, MapState}};
    let a: Vec<String> = std::env::args().collect(); if a[1] == "watch" { return watch(&a); } let times: usize = a[1].parse().expect("how often"); let first = a[2] == "first"; let (x, screen) = x11rb::connect(None).expect("a desktop"); let root = x.setup().roots[screen].root; let atom = |n: &str| x.intern_atom(false, n.as_bytes()).unwrap().reply().unwrap().atom; let list = atom("_NET_CLIENT_LIST");
    let windows = || -> Vec<u32> { x.get_property(false, root, list, AtomEnum::WINDOW, 0, 1024).ok().and_then(|c| c.reply().ok()).and_then(|r| r.value32().map(|v| v.collect())).unwrap_or_default() };
    let own = |w: u32| x.get_property(false, w, AtomEnum::WM_CLASS, AtomEnum::STRING, 0, 64).ok().and_then(|c| c.reply().ok()).is_some_and(|r| String::from_utf8_lossy(&r.value).to_lowercase().contains("swoop"));
    // what a process is called and when it began, for everything that descends from one
    let family = |top: u32| -> BTreeMap<u32, (u64, String)> { let mut all = BTreeMap::new(); let mut of: Vec<(u32, u32)> = vec![]; for e in std::fs::read_dir("/proc").into_iter().flatten().flatten() { let Ok(pid) = e.file_name().to_string_lossy().parse::<u32>() else { continue }; let Ok(s) = std::fs::read_to_string(format!("/proc/{pid}/stat")) else { continue }; let Some((l, r)) = s.rsplit_once(") ") else { continue }; let f: Vec<&str> = r.split(' ').collect(); let ppid = f[1].parse().unwrap_or(0); of.push((pid, ppid)); all.insert(pid, (f[19].parse().unwrap_or(0), l.split_once('(').map(|p| p.1.to_string()).unwrap_or_default())); }
        let mut mine = HashSet::from([top]); loop { let n = mine.len(); for (p, q) in &of { if mine.contains(q) { mine.insert(*p); } } if mine.len() == n { break; } } all.retain(|p, _| mine.contains(p)); all };
    let fresh = |n: usize| { let d = std::env::temp_dir().join(format!("swoopclock-{}-{n}", std::process::id())); let _ = std::fs::create_dir_all(&d); d }; let same = fresh(9999);
    for n in 0..times + usize::from(!first) {
        let home = if first { fresh(n) } else { same.clone() }; let before: HashSet<u32> = windows().into_iter().collect(); let t0 = Instant::now(); let ms = || t0.elapsed().as_micros() as f64 / 1000.0;
        let mut p = Command::new(&a[3]).args(&a[4..]).env("HOME", &home).env_remove("XDG_CONFIG_HOME").env_remove("XDG_CACHE_HOME").env_remove("XDG_DATA_HOME").stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).process_group(0).spawn().expect("it starts");
        let (mut window, mut picture, mut still) = (None, None, 0.0); let mut old: Vec<u8> = vec![]; let mut parts: BTreeMap<u32, (u64, String)> = BTreeMap::new();
        while ms() < 30000.0 {
            for (k, v) in family(p.id()) { parts.insert(k, v); }
            for w in windows() { if before.contains(&w) || !own(w) { continue; } let Some(g) = x.get_geometry(w).ok().and_then(|c| c.reply().ok()) else { continue }; if g.width < 60 || !x.get_window_attributes(w).ok().and_then(|c| c.reply().ok()).is_some_and(|a| a.map_state == MapState::VIEWABLE) { continue; } window.get_or_insert(ms());
                let Some(i) = x.get_image(ImageFormat::Z_PIXMAP, w, 0, 0, g.width, g.height, !0).ok().and_then(|c| c.reply().ok()) else { continue }; let some: Vec<u8> = i.data.chunks_exact(4).step_by(37).flat_map(|c| [c[0] & 0xf0, c[1] & 0xf0, c[2] & 0xf0]).collect(); let colours: HashSet<&[u8]> = some.chunks_exact(3).collect(); if colours.len() > 6 { picture.get_or_insert(ms()); }
                let other = if some.len() == old.len() { some.chunks_exact(3).zip(old.chunks_exact(3)).filter(|(a, b)| a != b).count() } else { some.len() }; if other * 1000 > some.len() / 3 { still = ms(); old = some; } break; }
            if picture.is_some() && ms() - still > 1500.0 { break; } if let Ok(Some(_)) = p.try_wait() { break; } sleep(Duration::from_millis(4));
        }
        let zero = parts.get(&p.id()).map_or(0, |v| v.0); let mut names: BTreeMap<String, u64> = BTreeMap::new(); for (b, n) in parts.values() { let at = b.saturating_sub(zero) * 10; names.entry(n.clone()).and_modify(|v| *v = (*v).min(at)).or_insert(at); }
        let show = |v: Option<f64>| v.map_or("null".into(), |v| format!("{v:.0}")); let list: Vec<String> = names.iter().map(|(n, v)| format!("\"{}\":{v}", n.replace(['"', '\\'], ""))).collect();
        if first || n > 0 { println!("{{\"start\":\"{}\",\"window\":{},\"picture\":{},\"still\":{},\"began\":{{{}}}}}", a[2], show(window), show(picture), show(picture.map(|_| still)), list.join(",")); }
        unsafe { libc::kill(p.id() as i32, libc::SIGTERM) }; for _ in 0..400 { if let Ok(Some(_)) = p.try_wait() { break; } sleep(Duration::from_millis(10)); } let _ = p.kill(); let _ = p.wait(); for k in parts.keys() { if *k != p.id() && std::path::Path::new(&format!("/proc/{k}")).exists() { unsafe { libc::kill(*k as i32, libc::SIGKILL) }; } } sleep(Duration::from_millis(700));
    }
}
#[cfg(target_os = "linux")]
fn watch(a: &[String]) {
    use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH}; use x11rb::{connection::Connection, protocol::xproto::{ConnectionExt, ImageFormat}};
    let n = |i: usize| a[i].parse::<f64>().expect("a number"); let (x, screen) = x11rb::connect(None).expect("a desktop"); let root = x.setup().roots[screen].root; let end = Instant::now() + Duration::from_secs_f64(n(2)); let mut old: Vec<u8> = vec![];
    while Instant::now() < end { let Some(i) = x.get_image(ImageFormat::Z_PIXMAP, root, n(3) as i16, n(4) as i16, n(5) as u16, n(6) as u16, !0).ok().and_then(|c| c.reply().ok()) else { break }; let at = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_millis(); if i.data != old { let other = i.data.chunks_exact(4).zip(old.chunks_exact(4)).filter(|(a, b)| a != b).count(); println!("{at} {:.1}", other as f64 * 400.0 / i.data.len() as f64); old = i.data; } std::thread::sleep(Duration::from_millis(3)); }
}
#[cfg(not(target_os = "linux"))]
fn main() { eprintln!("only for Linux"); }
