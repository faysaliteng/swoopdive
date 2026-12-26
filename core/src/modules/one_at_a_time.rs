//! One computer has one mouse. Whoever starts SwoopDive (its app, Claude, a script), only one job works at a time: the
//! second one waits a moment and is then told so, instead of typing into the first one's window. A small file in the
//! user's own temporary folder says who has the turn; one left behind by a process that is gone counts for nothing.
//! The number of a process is no proof: after a crash or a power cut the system gives it to another program. So whoever
//! has the turn touches the file every two seconds, and one that nobody touches any more is left behind.
use crate::js::*;

const BEAT: f64 = 2000.0; // so often the file is touched
const COLD: f64 = 30000.0; // so long nobody touched it …
const SEEN: f64 = 4500.0; // … and so long we have looked on ourselves: after the computer slept, the one who works needs a moment

fn file() -> String {
    fs::join(&os::tmpdir(), &format!("swoopdive-{}.turn", os::uid().map_or("user".into(), |u| u.to_string())))
}
fn read(file: &str) -> Option<Value> {
    json::parse(&fs::read(file).ok()?).ok().filter(|t| t.get("pid").num() > 0.0)
}
fn touched(file: &str) -> f64 {
    fs::stat(file).map_or(f64::NAN, |s| s.mtime)
}
fn nothing() -> Value {
    func!(|_a| Ok(Undefined)).into()
}
/// The file is ours: it is touched as long as we have it, and what comes back gives the turn back
fn hold(file: Rc<str>, mine: Rc<str>, beat: f64) -> Value {
    let is_mine = move |f: &str| fs::read(f).is_ok_and(|t| *t == *mine);
    let is_mine = Rc::new(is_mine);
    let (f, ours) = (file.clone(), is_mine.clone());
    let pulse = set_interval(beat, move || {
        if ours(&f) {
            let _ = fs::touch(&f, Date::now().0);
        }
    });
    let _ = pulse.call_if("unref", &[]);
    func!([pulse] |_a| {
        clear(&pulse);
        if is_mine(&file) {
            let _ = fs::unlink(&file);
        }
        Ok(Undefined)
    })
    .into()
}

/// Gives a function that gives the turn back; null when somebody else has it
async fn take_turn(o: Value) -> R {
    let number = |k: &str, d: f64| o.get(k).un(d).num();
    let file: Rc<str> = o.get("file").un(file()).string();
    let (wait, hold_ms) = (number("waitMs", 6000.0), number("holdMs", 1000000.0));
    let now = || if o.get("now").is_func() { o.call("now", &[]).map(|v| v.num()) } else { Ok(now()) };
    let up = || if o.get("up").is_func() { o.call("up", &[]).map(|v| v.num()) } else { Ok(os::uptime()) };
    let id = format!("{}-{}", num::to_str(now()?), num::radix(random() * 1e17, 36));
    let mine: Rc<str> = json::text(&obj! { "pid" => os::pid(), "id" => id, "until" => now()? + hold_ms, "beat" => 1 }).into();
    let (mut at, mut since) = (f64::NAN, now()?);
    let t0 = now()?;
    loop {
        match fs::write(&file, &*mine, 0o600, fs::Flag::Only) {
            Ok(()) => return Ok(hold(file, mine, number("beatMs", BEAT))),
            Err(e) if e.get("code") != "EEXIST" => return Ok(nothing()), // no place for the file: better to work than to refuse
            Err(_) => {}
        }
        let t = read(&file);
        let mut old = t.is_none() && fs::stat(&file).is_ok_and(|s| now().is_ok_and(|n| n - s.mtime > 2000.0)); // just being written, or broken
        let m = touched(&file);
        if m != at {
            at = m;
            since = now()?;
        }
        if t.is_some() && m < now()? - up()? * 1000.0 - 5000.0 {
            old = true; // from before the computer was started
        }
        if t.as_ref().is_some_and(|t| t.get("beat").truthy()) && now()? - m > COLD && now()? - since >= SEEN {
            old = true;
        }
        let gone = match &t {
            Some(t) => !os::alive(t.get("pid").num()) || now()? > t.get("until").num(),
            None => false,
        };
        if old || gone {
            let same = fs::read(&file).map(|x| t.as_ref().is_none_or(|t| x == json::text(t)));
            match same.and_then(|same| if same { fs::unlink(&file) } else { Ok(()) }) {
                Ok(()) => continue,
                Err(x) if x.get("code") == "ENOENT" => continue,
                Err(_) if now()? - t0 >= wait => return Ok(nothing()), // it cannot be taken away (locked for a moment, or for good), and nobody is at work
                Err(_) => {}
            }
        }
        if now()? - t0 >= wait || o.call_if("stop", &[])?.truthy() {
            return Ok(Null);
        }
        aw(if o.get("sleep").is_func() { o.call("sleep", &[150.into()])? } else { sleep(150.0) }).await?;
    }
}

pub fn exports() -> Value {
    obj! { "takeTurn" => async_func!(|a| take_turn(a[0].clone()).await) }
}
