//! What the hands shall do, as plain lines: the counterpart of screen-stream.js. A model reads the screen as text and
//! writes one action per line; a line is carried out as soon as it ends. Every model that can write can do that, also one
//! that cannot call functions, and an action is about eight tokens instead of thirty: the hands start sooner and the
//! answer is over sooner.
//!
//!   open browser
//!   fill Seats = 5
//!   click Next
//!   done Your booking | You are booked.
//!
//! A step that has more to it may be written as JSON, with the fields of swoopdive_step.
use crate::js::*;
use std::sync::LazyLock;

/// The words for the AI. `{MOD}` is cmd or ctrl, `{MAC}` what only the Mac's hands can do.
const TEXT: &str = r#"You write only lines like these, one action per line, no other words, no markdown:
open Calculator            an app comes to the front ("browser" is the user's browser)
click Next                 a control by its name, exactly as it stands on the screen, also when it is out of sight further down or up; it waits by itself until that name is there, so does fill; menus: click Format > Text > Center
click 511 413              the middle of a thing that has no name, or whose name is there more than once (click 511 413 x5: five times there, one after the other; also click "Next" x3)
click Color +120 +0        a thing without a name, by the words beside it: 120 to the right of "Color", 0 below (fill Width +90 +0 = 20 as well). It waits for these words, so it can be written before they are there
double 511 413             also: right 511 413, double Name, right Name
hover Name                 the pointer only rests on it, nothing is pressed: for a menu or a hint that opens under the pointer (also hover 511 413)
press Name = 1500          the button stays down that many ms: for what wants a long press (also press 511 413 = 1500)
fill Email = kim@example.com  clicks the field of that name and replaces what stands in it
pick Size = L              opens the list of that name and clicks the entry
on Bold                    a switch, a check box or a format button is on afterwards (off Bold: is off)
set Volume = 63            a slider stands exactly at that value afterwards (also 40%)
type Some text\n           goes where the keyboard is; \n is Return (a Windows path is written as it is: C:\temp\notes.txt)
key {MOD}+l
key volumeup               sound and music, whatever is in front: also volumedown, mute, playpause, nexttrack, previoustrack
scroll 20                  down 20 lines, about a screen (-20: up; scroll 20 at 300 400)
stroke 300 400 > 350 320 > 420 380 > 500 300     draws one smooth line through these points with the button held, as a hand does: to draw or to paint (at the end: in 2 s, for how slowly). A drag through more than two points makes corners
drag 100 200 > 300 400     also by name: drag Report.pdf > Archive (drag 100 200 > 300 400 rest 800: it waits 800 ms at the end before it lets go, where something has to open or snap in first)
react 320 410 x6           for what is too fast to ask you about, or comes again and again: the hands click by themselves, within hundredths of a second, each time the thing at that place or one just like it comes up, wherever that is, here 6 times. One at a time: nothing after it begins before it is over; for places that stay where they are, and for several at once, when … is the line (react orange x3: whatever is orange; react 320 410 x9 key space: presses a key instead)
steer 300 200 > 480 350 x4  for a thing that moves with the arrow keys: it goes from the first place to the thing at the second, round what is in its way, then to the next one like that, here 4 in all (at the end: keys wasd, if letters move it)
{MAC}play a 500 s 250 d          keys at their own times, here s half a second after a, and d a quarter after that (play a s d f every 400): a phrase of music, a rhythm
if Save password: click Not now     only when these words are on the screen then (unless Total: …  only when they are not)
until Finished: click Next          again and again until these words are there
each 300 200 x8: click {text}       8 times, each time something new stands at that place: the hands read it themselves and do the line with it, without asking you ({text}: what stands there, {color}: the colour it is written in; also type {text}\n)
wait Your order            until these words stand on the screen
wait gone Loading          until they have left (wait: until something changes, comes or goes away again, 1.5 s at most: the best one between lines when you do not know how long it takes; wait 700: exactly so many ms, only for what goes by the clock). Before a click by name no wait is needed, and after your last line neither wait nor look: the next screen comes by itself as soon as it shows what you did
look                       you get a picture of the screen (look 300 400: that place enlarged)
note Shop A 12.50          keeps something you will need later: in a long job what you read before is no longer there
mark done Uneed            in a job over many things: this one is through (mark skip SaaSHub | takes no entries from AI agents   it cannot be done, and why; mark later Fazier | waits for a mail)
tell Shield or sword? I take the sword now.   a sentence to the user while you go on: rarely, for what they want to know at once, or for a choice that is theirs; say what you do until they answer, and do it
yours Now you: three strokes below mine.     their turn: it is said to the user, your hands keep off, and the next picture comes when they have done something and rest, or with what they answer; so it is also the way to ask them something in the middle. It is the last line of an answer (yours Crop | Click here.  or  yours 300 400 | Click here.  your pointer rests on that place; only yours: they are not through yet, you wait on without a word)
quiet                      before done, when the user now talks with somebody or listens to something that you opened (a call, a meeting, a lesson): you say nothing and hear only your name until they call you
facts                      when the user wants what somebody says in a video, a talk or a call checked while it goes on: it is heard and looked up beside you, claim by claim, and shown to them. Start or find what they mean first, then write facts and done. What stands written on the screen you check yourself
listen                     for a job that goes by what this computer plays (a voice, a call, a lesson, a signal): from now on you hear it. As the last line of an answer: nothing to do until somebody speaks or something new comes up
when heard pause | halt: key space   made ready ahead: as soon as one of these words is said, the hands do the line by themselves, without asking you (when heard Omar + pause: both in one sentence; when heard next x5: …  five times, when heard next always: …  each time; when sound: …  as soon as anything sounds after silence; when off: none of them any more)
done Order 77 | It is ordered.   every part of the job is done, and it is over when the words before | stand on the screen; the sentence after it is read aloud to the user
stop It is sold out.       it cannot be done"#;
const MAC: &str = r#"follow 320 200              for a thing that moves by itself: the pointer stays on it, beside whatever you do next, until the next click or drag
follow 320 200 hold         the same with the mouse button pressed on it and held down all the while (follow 320 200 hold 8 s: no longer than that; follow 320 200 click: keeps its eye on it, also among others that look the same, until all has come to rest, and clicks it then)
when change 300 200 always: key space   for whatever is to be done each time, as soon as or as fast as something shows; to look for it again and again is too slow. A place is watched beside everything else, also several at once: each time something else comes to stand there the hands press the key or click by themselves, within hundredths of a second (when green 300 200: click Go   as soon as it is green there; x9: nine times; when off: no longer). It is made ready before it happens, for each place one line
"#;
fn on_mac() -> bool {
    os::platform() == "darwin"
}
static MOD: LazyLock<&str> = LazyLock::new(|| if on_mac() { "cmd" } else { "ctrl" });
static ALL: LazyLock<String> = LazyLock::new(|| format!("{}+a", *MOD));
pub static HANDS: LazyLock<String> = LazyLock::new(|| TEXT.replace("{MOD}", *MOD).replace("{MAC}", if on_mac() { MAC } else { "" }));

const ROUND: usize = 60;
const ENDLESS: usize = 600;
const BLANK: usize = 40;
const EMPTY: usize = 4000;
regexes! {
    AT = r"^(-?\d+(?:\.\d+)?)[ ,;]+(-?\d+(?:\.\d+)?)$", "";
    PATH = r#"(?:(?<![a-z])[a-z]:\\(?!\\|[nrt](?:\s|\\[nrt]|$))|(?<![\\\w])\\\\(?=\w[\w.-]*\\(?!\\)))(?:(?!\\n(?:$|\\n))[^"\r\n<>|*?])*"#, "gi";
    ACTIONS = r"^(click|drag|type|key|scroll|open|wait|look|point|mail|react|turn)$", "";
    COUNTS = r"^\s*(?:[-*•]\s+|\d{1,2}[.)]\s+)?(?:(?:if|unless|until)\b.*?:\s+)?(?:fill|pick|set|drag)\s", "";
}
tables! {
    PURSE = r#"{"card":{"number":"number","card number":"number","no":"number","pan":"number","holder":"holder","name":"holder","name on card":"holder","name on the card":"holder","cardholder":"holder","card holder":"holder","expiry":"expiry","expires":"expiry","expiration":"expiry","expiry date":"expiry","expiration date":"expiry","valid until":"expiry","valid thru":"expiry","date":"expiry","month":"month","expiry month":"month","year":"year","expiry year":"year","code":"code","cvc":"code","cvv":"code","cvv2":"code","security code":"code"},"address":{"name":"name","full name":"name","street":"street","street address":"street","postcode":"postcode","postal code":"postcode","zip":"postcode","zip code":"postcode","town":"town","city":"town","region":"region","state":"region","county":"region","country":"country","phone":"phone","phone number":"phone","mail":"mail","email":"mail","e-mail":"mail"}}"#;
}


thread_local! {
    static ARMS: Cell<u32> = const { Cell::new(0) };
    static FILLS: Cell<u32> = const { Cell::new(0) };
}
fn count(c: &'static std::thread::LocalKey<Cell<u32>>) -> u32 {
    c.with(|c| {
        c.set(c.get() % 1_000_000 + 1);
        c.get()
    })
}
fn plus(t: &str) -> f64 {
    num::parse(t)
}
fn steps(v: Vec<Value>) -> Value {
    obj! { "steps" => v }
}
/// `{ steps: [o] }`, and null for null
fn step(o: Value) -> Value {
    if o.truthy() { steps(vec![o]) } else { Null }
}
fn nothing(k: &str, v: impl Into<Value>) -> Value {
    let o = steps(vec![]);
    o.set(k, v);
    o
}
/// The steps of what `read_line` gave, when there are any
fn of(x: &Value) -> Vec<Value> {
    x.get("steps").iter()
}
fn without(o: &Value, keys: &[&str]) -> Value {
    let o = o.spread(&[]);
    keys.iter().for_each(|k| o.delete(k));
    o
}

/// \n, \t and \\ as they are meant; anything else stays as it stands.
fn signs(t: &str) -> String {
    re!(r"\\([nrt\\])", "g").replace_with(t, |m| match m.s(1) {
        "t" => "\t",
        "\\" => "\\",
        _ => "\n",
    })
}
fn real(t: &str) -> String {
    let (mut out, mut i) = (String::new(), 0);
    for m in PATH.iter(t) {
        out += &signs(&t[i..m.start()]);
        out += m.s(0);
        i = m.end();
    }
    out + &signs(&t[i..])
}
pub fn bare(t: &str) -> &str {
    let t = s::trim(t);
    let Some(m) = re!(r#"^(["'“‘`])(.*)(["'”’`])$"#).exec(t) else { return t };
    let close = match m.s(1) {
        "“" => "”",
        "‘" => "’",
        q => q,
    };
    if close == m.s(3) && !m.s(2).contains(m.s(1)) { s::trim(m.s(2)) } else { t }
}
/// Where a click goes: a place, or a name (a name with a place behind it is the place, and the name says what is meant there).
fn aim(t: &str) -> Value {
    let t = bare(t);
    let other = re!(r"^at\s+(?=[-(\d])", "i").replace(t, "");
    let other = re!(r"^(?:\((.*)\)|\[(.*)\])$").replace(&other, "$1$2");
    if let Some(p) = AT.exec(t).or_else(|| AT.exec(s::trim(&other))) {
        return obj! { "x" => plus(p.s(1)), "y" => plus(p.s(2)) };
    }
    let both = re!(r"^(.+?)\s+(?:at\s+)?(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$").exec(t).or_else(|| re!(r"^(.+?)\s+(?:at\s+)?(?:\((?=.*\)$)|\[(?=.*\]$))(-?\d{2,4})\s*[ ,]\s*(-?\d{2,4})[)\]]$").exec(t)).or_else(|| re!(r"^(.+?)\s+at\s+(-?\d{3,4}|\d{1,4}(?=\s+\d{3}))\s+(-?\d{1,4})$").exec(t));
    match both {
        Some(m) => obj! { "x" => plus(m.s(2)), "y" => plus(m.s(3)), "target" => bare(m.s(1)) },
        None if t.is_empty() => Null,
        None => obj! { "name" => t },
    }
}
fn at_place(t: &str) -> Option<(f64, f64)> {
    AT.exec(s::trim(t)).map(|p| (plus(p.s(1)), plus(p.s(2))))
}
fn in_ms(n: &str, unit: &str) -> f64 {
    num::round(plus(n) * if unit.starts_with(['s', 'S']) { 1000.0 } else { 1.0 })
}
/// "Record = 1500", "511 413 = 1.5 s": what is pressed, and for how long. A small number without a unit belongs to the name: "Qty = 2".
fn press_of(t: &str) -> Option<(String, f64)> {
    let t = re!(r"(=\s*\d{1,3}),(\d{3})(?=\s*(?:ms)?\s*$)", "i").replace(t, "$1$2");
    let m = re!(r"^(.+?)\s*=\s*(\d+(?:\.\d+)?)\s*(ms|s|secs?|seconds?)?$", "i").exec(&t)?;
    (!m.s(3).is_empty() || plus(m.s(2)) >= 200.0 || AT.test(m.s(1))).then(|| (m.s(1).to_string(), in_ms(m.s(2), m.s(3))))
}
fn times(t: &str, most: f64) -> f64 {
    plus(t).min(most).max(1.0)
}
/// "when change 300 200: key a": a place is watched beside everything else, and one plain key or click is done each time something else comes to stand there.
fn read_watch(t: &str) -> R {
    let Some(m) = re!(r"^when\s+(?:(change|changes|changed|something)|([a-z]+(?: (?!at\b)[a-z]+)?|#[0-9a-f]{6}))\s+(?:at\s+)?(-?\d+)[ ,]+(-?\d+)(?:\s*(?:(?:x|×)\s*(\d+)|(always|each time|every time)))?\s*:\s*(\S.*)$", "i").exec(t) else { return Ok(Null) };
    if re!(r"^(?:i |you )?(?:heard?|hears?|sounds?|tune|beat)\b", "i").test(m.s(2)) {
        return Ok(Null);
    }
    let x = of(&read_line(m.s(7))?);
    let [p] = &x[..] else { return Ok(Null) };
    if !plain_one(p) {
        return Ok(Null);
    }
    let o = obj! { "action" => "react", "when" => "armed", "arm" => format!("a{}", count(&ARMS)) }.spread(&[&without(p, &["action"])]);
    o.set("x2", plus(m.s(3)));
    o.set("y2", plus(m.s(4)));
    o.set("times", if m.get(6).is_some() { 1000.0 } else { m.get(5).map_or(1.0, |n| times(n, 1000.0)) });
    if let Some(c) = m.get(2) {
        o.set("color", s::lower(c));
    }
    Ok(step(o))
}
/// What can be made ready in the hands: one click or one key that is not a shortcut, Return or Delete.
fn plain_one(a: &Value) -> bool {
    let what = a.get("action");
    (what == "click" || what == "key") && a.keys().iter().all(|k| ["action", "x", "y", "name", "combo", "target"].contains(&&**k)) && !(what == "key" && re!(r"^(?:return|enter|delete|backspace|forwarddelete)$|\+", "i").test(&a.get("combo").string())) && !a.get("name").text().contains(['>', '›', '→'])
}
/// Why a line that looks like one is none, where the AI can do something about it; '' otherwise.
pub fn why_not(line: &str) -> R<String> {
    let mut t = s::trim(line).to_string();
    if t.starts_with('{') {
        let Ok(a) = json::parse(&t) else { return Ok(String::new()) };
        t = match a.get("action") {
            Value::Str(what) if re!(r"^(?:when|follow)$", "i").test(&what) => made_ready(&a),
            Value::Str(what) => what.to_string(),
            _ => String::new(),
        };
    }
    if read_line(&t)?.truthy() {
        return Ok(String::new());
    }
    let x = match re!(r"^when\s+(?!(?:i\s+|you\s+)?(?:hear|sound|tune|beat))\S.*?\d(?:\s*(?:(?:x|×)\s*\d+|always|each time|every time))?\s*:\s*(\S.*)$", "i").exec(&t) {
        Some(m) => of(&read_line(m.s(1))?),
        None => vec![],
    };
    Ok(match &x[..] {
        [] => String::new(),
        [a] if a.get("action") == "key" => {
            let combo = a.get("combo").string();
            format!("{} is never pressed in advance at a place that is watched, because it can send or delete something: let it click the button there instead, when change X Y always: click X Y", if combo.contains('+') { "a shortcut".into() } else { format!("the key {combo}") })
        }
        [a] if plain_one(a) => String::new(),
        _ => "at a place that is watched only one click or one plain key can be made ready".into(),
    })
}
/// "when heard stop: key space": what sets it off, how often, and what is done then. One click or key is made ready in the hands (`arm`), everything else is done as lines when its moment comes.
fn read_when(t: &str) -> R {
    let place = read_watch(t)?;
    if place.truthy() {
        return Ok(place);
    }
    if re!(r"^when\s+off\W*$", "i").test(t) {
        return Ok(nothing("when", obj! { "off" => true }));
    }
    let Some(w) = re!(r"^when\s+(?:i\s+|you\s+)?(hear(?:d|s)?|sounds?|tune|beat)\b\s*:?\s*(.*)$", "i").exec(t) else { return Ok(Null) };
    let kind = s::lower(w.s(1));
    let sound = !kind.starts_with('h');
    let rest = format!(" {}", w.s(2));
    for m in if sound { re!(r":?\s+(?=\S)", "g") } else { re!(r":\s+(?=\S)", "g") }.iter(&rest) {
        let then = &rest[m.end()..];
        let x = read_line(then)?;
        let all = of(&x);
        if all.is_empty() || x.get("when").truthy() || all.iter().any(|a| a.get("action") == "yours" || a.get("when") == "armed") {
            continue;
        }
        let (mut head, mut left) = (s::trim(&rest[..m.start()]), 1.0);
        let n = re!(r"^(.*?)[\s,]*(?:(?:x|×)\s*(\d+)|(\d+)\s*(?:x|×|times)|(always|each time|every time))$", "i").exec(head);
        if let Some(n) = &n {
            head = n.s(1);
            left = if n.get(4).is_some() { 1000.0 } else { times(n.get(2).or(n.get(3)).unwrap_or(""), 1000.0) };
        }
        let what = obj! { "id" => Undefined };
        let more = if kind == "tune" {
            let h = s::trim(head);
            let own = if re!(r"^(?:again)?$", "i").test(h) {
                "again".into()
            } else if let Some(n) = re!(r"^(?:no\.?\s*|number\s*|#\s*)?(\d{1,2})(?:\s+again)?$", "i").exec(h) {
                obj! { "nr" => plus(n.s(1)) }
            } else {
                module("tunes").call("readTune", &[head.into()])?
            };
            if !own.truthy() {
                return Ok(Null);
            }
            obj! { "tune" => own.clone(), "wrote" => own }
        } else if sound {
            obj! { if kind == "beat" { "onBeat" } else { "sound" } => true }
        } else {
            module("listening").call("readWords", &[head.into()])?
        };
        if !more.truthy() {
            return Ok(Null);
        }
        let id = format!("a{}", count(&ARMS));
        let a = &all[0];
        let chase = all.len() == 1 && a.get("action") == "react" && a.get("when") == "follow" && !a.get("rest").truthy();
        let one = all.len() == 1 && plain_one(a);
        let armed = obj! { "action" => "react", "when" => "armed" };
        if chase {
            armed.set("does", "follow");
        }
        armed.set("arm", &*id);
        what.set("id", id);
        let what = what.spread(&[&more, &obj! { "left" => left, "quick" => one || chase, "steps" => x.get("steps"), "says" => s::trim(then) }]);
        return Ok(obj! { "steps" => if chase || one { vec![armed.spread(&[&without(a, &["action", "when"])])] } else { vec![] }, "when" => what });
    }
    Ok(Null)
}
/// Several strokes that are one deed
fn deed() -> Value {
    obj! { "fill" => count(&FILLS) }
}
/// The steps of a line under its condition (if, unless, until), which holds for all of its strokes. They are marked as one line, not as a fill: keys of a fill have to go into the field that was clicked, these go wherever the keyboard is.
fn under(all: &[Value], c: &Value) -> Value {
    let line = if all.len() > 1 && all[0].get("fill").is_nullish() && !c.keys().is_empty() { obj! { "line" => count(&FILLS) } } else { obj! {} };
    steps(all.iter().map(|a| a.spread(&[&line, c])).collect())
}
/// A field is clicked, and what stands in it is replaced.
fn fill_in(at: &Value, text: &str) -> Value {
    let f = deed();
    let last = if text.is_empty() { obj! { "action" => "key", "combo" => "delete" } } else { obj! { "action" => "type", "text" => text } };
    steps(vec![obj! { "action" => "click" }.spread(&[at, &f]), obj! { "action" => "key", "combo" => &**ALL }.spread(&[&f]), last.spread(&[&f])])
}
/// `card "Everyday card" number in "Card number"`, `address "Home" street`: a line out of the wallet. What is typed the AI never sees; a name behind "in" is clicked first.
fn purse_line(verb: &str, t: &str) -> Value {
    let Some(m) = re!(r"^(.*?)(?:\s+(?:in(?:to)?|at)\s+(\S.*))?$", "i").exec(t) else { return Null };
    let (mut name, mut rest, mut place) = ("", m.s(1), m.s(2));
    let quoted = re!(r#"^\s*["“”'‘«](.+?)["”“'’»]\s*(.*)$"#).exec(t);
    let behind = quoted.as_ref().and_then(|q| re!(r"^(.*?)(?:\s*(?:^|\s)(?:in(?:to)?|at)\s+(\S.*))?$", "i").exec(q.get(2)?));
    if let (Some(q), Some(b)) = (&quoted, &behind) {
        (name, rest, place) = (s::trim(q.s(1)), b.s(1), b.s(2));
    }
    let w = re!(r"[:=.]+\s*$").replace(rest, "");
    let w = s::trim(&w);
    let l = s::lower(w);
    let mut parts = PURSE.with(|p| p.get(verb).entries());
    parts.sort_by_key(|(k, _)| std::cmp::Reverse(k.len()));
    let Some((k, part)) = parts.into_iter().find(|(k, _)| *l == **k || (quoted.is_none() && l.strip_suffix(&**k).is_some_and(|x| x.ends_with(' ')))) else { return Null };
    if quoted.is_none() {
        name = s::trim(s::slice(w, 0, s::len(w) as i64 - k.len() as i64));
    }
    let act = obj! { "action" => "type", verb => bare(name), "part" => part, "text" => "" };
    let o = if place.is_empty() { Null } else { aim(place) };
    if !o.truthy() {
        return step(act);
    }
    let f = deed();
    steps(vec![obj! { "action" => "click" }.spread(&[&o, &f]), act.spread(&[&f])])
}
/// One or several things written as JSON in one line, with commas between them or not; None when there is anything else.
fn parts(t: &str) -> Option<Vec<Value>> {
    if let Ok(v) = json::parse(&re!(r",\s*$").replace(t, "")) {
        return Some(if v.is_array() { v.iter() } else { vec![v] });
    }
    let talk = |x: &str| re!(r"[^\s,]").test(x);
    let (mut all, mut deep, mut from, mut text) = (vec![], 0, 0, false);
    let mut chars = t.char_indices();
    while let Some((i, c)) = chars.next() {
        match c {
            '\\' if text => drop(chars.next()),
            '"' => text = !text,
            _ if text => {}
            '{' => {
                if deep == 0 {
                    if talk(&t[from..i]) {
                        return None;
                    }
                    from = i;
                }
                deep += 1;
            }
            '}' => {
                deep -= 1;
                if deep == 0 {
                    all.push(json::parse(&t[from..=i]).ok()?);
                    from = i + 1;
                }
            }
            _ => {}
        }
    }
    (!all.is_empty() && deep == 0 && !talk(&t[from..])).then_some(all)
}
/// "tab", "cmd c" and "ctrl-c" for cmd+c and ctrl+c, "down x3": what is pressed, once or several times.
fn keys_of(t: &str) -> Value {
    let n = re!(r"^(\S.*?)\s+(?:[x×]\s*(\d+)|(\d+)\s*(?:x|×|times))$", "i").exec(t);
    let combo = re!(r"\s*\+\s*", "g").replace(n.as_ref().map_or(t, |n| n.s(1)), "+");
    let combo = re!(r"(?<=^|[+\s-])((?:cmd|command|ctrl|control|alt|option|shift|meta|win))(?:\s+|-)(?=\S)", "gi").replace(&combo, "$1+");
    let n = n.map_or(1.0, |n| times(n.get(2).or(n.get(3)).unwrap_or(""), 100.0));
    steps((0..n as usize).map(|_| obj! { "action" => "key", "combo" => &*combo }).collect())
}
/// "follow" and "when" written as JSON, as the line that they mean: a word that stands there alone is as good as one with true behind it. '' for anything that is not clear.
fn made_ready(a: &Value) -> String {
    let there = |v: &Value| !v.is_nullish();
    let on = |k: &str| {
        let v = a.get(k);
        v == true || re!(r"^(?:true|yes)$", "i").test(&v.string())
    };
    let has = |k: &str| {
        let v = a.get(k);
        there(&v) && v != false && v.type_of() != "object"
    };
    let follow = |v: &Value| re!(r"^follow$", "i").test(&v.string());
    let place = if there(&a.get("x")) && there(&a.get("y")) { format!("{} {}", a.get("x"), a.get("y")) } else { String::new() };
    if follow(&a.get("action")) {
        if place.is_empty() {
            return place;
        }
        let how = if on("hold") || on("press") {
            " hold"
        } else if on("click") || on("rest") {
            " click"
        } else {
            ""
        };
        let long = if a.get("ms").num() > 0.0 {
            format!(" {} s", num::to_str(num::round(a.get("ms").num() / 100.0) / 10.0))
        } else if a.get("seconds").num() > 0.0 {
            format!(" {} s", a.get("seconds"))
        } else {
            String::new()
        };
        return format!("follow {place}{how}{long}");
    }
    let then = a.get("then").nn(a.get("do"));
    let what_then = then.get("action");
    let deed = if let Some(t) = then.as_str() {
        s::trim(&t).to_string()
    } else if !then.is_object() || then.is_array() || what_then.type_of() != "string" {
        String::new()
    } else if there(&then.get("combo")) {
        format!("key {}", then.get("combo"))
    } else if follow(&what_then) {
        made_ready(&then)
    } else if there(&then.get("x")) && there(&then.get("y")) {
        format!("{what_then} {} {}", then.get("x"), then.get("y"))
    } else if there(&then.get("name")) {
        format!("{what_then} {}", then.get("name"))
    } else {
        String::new()
    };
    let what = if has("heard") {
        format!("heard {}", a.get("heard"))
    } else if on("sound") {
        "sound".into()
    } else if place.is_empty() {
        String::new()
    } else {
        format!("{} {place}", if has("color") { a.get("color") } else if has("colour") { a.get("colour") } else { "change".into() })
    };
    let often = if on("always") {
        " always".into()
    } else if a.get("times").num() > 1.0 {
        format!(" x{}", num::to_str(num::round(a.get("times").num())))
    } else {
        String::new()
    };
    if !what.is_empty() && !deed.is_empty() && !deed.contains('\n') { format!("when {what}{often}: {deed}") } else { String::new() }
}
/// A step written as JSON. Models mix the two ways of writing: what one of the verbs says is meant like the line.
fn from_json(a: &Value) -> R {
    if a.is_array() {
        let all = a.iter().iter().map(from_json).collect::<R<Vec<_>>>()?;
        let fine = |x: &Value| x.truthy() && x.get("steps").truthy() && !["note", "mark", "when"].iter().any(|k| x.get(k).truthy());
        return Ok(if !all.is_empty() && all.iter().all(fine) { steps(all.iter().flat_map(of).collect()) } else { Null });
    }
    let Some(what) = a.get("action").as_str().filter(|_| a.is_object()) else { return Ok(Null) };
    let there = |k: &str| !a.get(k).is_nullish();
    if ACTIONS.test(&what) {
        let pt = |k: &str| {
            let p = a.get(k);
            if p.is_array() { Some((p.at(0), p.at(1))) } else { (p.truthy() && p.is_object()).then(|| (p.get("x"), p.get("y"))) }
        };
        if let ("drag", false, Some(from), Some(to)) = (&*what, there("x"), pt("from"), pt("to")) {
            return Ok(step(without(a, &["from", "to"]).spread(&[&obj! { "x" => from.0, "y" => from.1, "x2" => to.0, "y2" => to.1 }])));
        }
        return Ok(step(if &*what == "wait" && there("ms") && !a.get("text").truthy() { a.spread(&[&obj! { "full" => true }]) } else { a.clone() }));
    }
    if re!(r"^(?:press|longpress)$", "i").test(&what) && (there("x") || there("name")) {
        let held = if there("press") || there("ms") { a.get("press").nn(a.get("ms")).num() } else if there("x") { a.get("value").num() } else { f64::NAN };
        if held > 0.0 {
            return Ok(step(without(a, &["action", "value", "ms"]).spread(&[&obj! { "action" => "click", "press" => held.clamp(50.0, 10000.0) }])));
        }
    }
    let c = obj! {};
    for k in ["if", "unless", "until"] {
        if a.get(k).truthy() {
            c.set(k, a.get(k));
        }
    }
    let text = a.get("value").nn(a.get("text"));
    if re!(r"^fill$", "i").test(&what) && !text.is_nullish() && (there("name") || there("x")) {
        let x = fill_in(&if there("x") { obj! { "x" => a.get("x"), "y" => a.get("y") } } else { obj! { "name" => a.get("name").string() } }, &real(&text.string()));
        return Ok(under(&of(&x), &c));
    }
    if re!(r"^(?:follow|when)$", "i").test(&what) {
        let l = made_ready(a);
        return if l.is_empty() { Ok(Null) } else { read_line(&l) };
    }
    if re!(r"^mark$", "i").test(&what) {
        let why = a.get("why");
        return read_line(&format!("mark {} {}{}", a.get("state").or("done"), a.get("item").or(a.get("name")).or(a.get("text")).or(""), if why.truthy() { format!(" | {why}") } else { String::new() }));
    }
    let more = if there("name") {
        if text.is_nullish() { a.get("name") } else { format!("{} = {text}", a.get("name")).into() }
    } else if there("x") {
        format!("{} {}", a.get("x"), a.get("y")).into()
    } else {
        a.get("text").nn(a.get("app")).nn("")
    };
    if more != "" && re!(r"\s").test(s::trim(&what)) {
        return Ok(Null);
    }
    let more = if re!(r"^(?:note|done|stop)$", "i").test(&what) { re!(r"\s*\n\s*", "g").replace(&more.string(), "; ").into() } else { more.string() };
    let x = read_line(s::trim(&format!("{what} {more}")))?;
    let all = of(&x);
    if !x.truthy() || c.keys().is_empty() {
        return Ok(if x.truthy() && (!all.is_empty() || x.keys().iter().any(|k| &**k != "steps")) { x } else { Null }); // whatever a line can say beside its steps (what it waits for, that it listens) is said here too
    }
    Ok(if !all.is_empty() && !x.get("when").truthy() { under(&all, &c) } else { Null })
}
fn plain_quotes(v: &str) -> &str {
    re!(r#"^"(.*)"$"#).exec(s::trim(v)).and_then(|q| q.get(1)).filter(|q| !q.contains('"')).unwrap_or(v)
}
/// "Seats = 5" in two, with the name bare
fn pair(rest: &str) -> Option<(&str, &str)> {
    let i = re!(r"\s=(?:\s|$)").exec(rest).map(|m| m.start()).or_else(|| rest.find('=')).or_else(|| re!(r":\s").exec(rest).map(|m| m.start()))?;
    let j = i + rest[i..].find(['=', ':'])?;
    let v = &rest[j + 1..];
    Some((bare(&rest[..j]), v.strip_prefix(' ').unwrap_or(v))).filter(|p| !p.0.is_empty())
}
/// "click 227 259 x4", "click "Next" x3", "click + x5": the same click several times. A longer name without quotes is left whole, because a button can be called "Speed x2".
fn often(t: &str) -> Value {
    let Some(q) = re!(r"^(\S.*?)\s+(?:[x×]\s*(\d{1,2})|(\d{1,2})\s+times)$", "i").exec(t) else { return Null };
    let what = s::trim(q.s(1));
    let a = if bare(what) != what || what.chars().count() == 1 || AT.test(what) { aim(what) } else { Null };
    let n = plus(q.get(2).or(q.get(3)).unwrap_or(""));
    if !a.truthy() || !(1.0..=50.0).contains(&n) {
        return Null;
    }
    steps((0..n as usize).map(|i| obj! { "action" => "click" }.spread(&[&a, &if i > 0 { obj! { "repeat" => true } } else { obj! {} }])).collect())
}
/// `{ action: 'click', ...o, ...more }`
fn at(o: Value, more: Value) -> Value {
    if o.truthy() { step(obj! { "action" => "click" }.spread(&[&o, &more])) } else { Null }
}
fn known(module_name: &str, f: &str, args: &[Value], key: &str) -> R {
    let k = module(module_name).call(f, args)?;
    Ok(if k.truthy() { nothing(key, k) } else { Null })
}
/// The last step of a line, with more to it: null when the line is not one step
fn one_more(line: &str, more: Value) -> R {
    let x = of(&read_line(line)?);
    Ok(if let [a] = &x[..] { step(a.spread(&[&more])) } else { Null })
}
fn drag(t: &str) -> R {
    if let Some(w) = re!(r"^(.*?)[\s,]+(?:and\s+)?rest\s+(\d+(?:\.\d+)?)\s*(ms|s|secs?|seconds?)?$", "i").exec(t) {
        return one_more(&format!("drag {}", w.s(1)), obj! { "rest" => in_ms(w.s(2), w.s(3)).min(10000.0) });
    }
    if let Some(f) = re!(r"^(.*(?:->|→|>|\bto)\s*-?\d+(?:\.\d+)?[ ,;]+-?\d+(?:\.\d+)?)[\s,]+(?:in|over|for)\s+(\d+(?:\.\d+)?)\s*(ms|s|secs?|seconds?)$", "i").exec(t) {
        return one_more(&format!("drag {}", f.s(1)), obj! { "ms" => in_ms(f.s(2), f.s(3)).clamp(100.0, 10000.0) });
    }
    let mut n = re!(r"\s*(?:->|→|>)\s*").split(t);
    if n.len() == 1 && !AT.test(s::trim(&re!(r"\s+to\s+").split(t)[0])) {
        n = re!(r"\s+(?:to|onto|into)\s+").split(t);
    }
    if let [a, b] = &n[..] {
        if at_place(a).is_none() || at_place(b).is_none() {
            let (from, to) = (aim(a), aim(b));
            if !from.truthy() || !to.truthy() {
                return Ok(Null);
            }
            let end = if to.get("x").is_nullish() { obj! { "onto" => to.get("name") } } else { obj! { "x2" => to.get("x"), "y2" => to.get("y") } };
            return Ok(step(obj! { "action" => "drag" }.spread(&[&from, &end])));
        }
    }
    let p: Option<Vec<(f64, f64)>> = re!(r"\s*(?:->|→|>|\bto\b)\s*").split(t).iter().map(|x| at_place(x)).collect();
    Ok(match p.as_deref() {
        Some([a, b]) => step(obj! { "action" => "drag", "x" => a.0, "y" => a.1, "x2" => b.0, "y2" => b.1 }),
        Some([a, more @ ..]) if more.len() > 1 => step(obj! { "action" => "drag", "x" => a.0, "y" => a.1, "path" => path(more) }),
        _ => Null,
    })
}
fn path(p: &[(f64, f64)]) -> Vec<Value> {
    p.iter().map(|q| arr![q.0, q.1]).collect()
}
fn stroke(t: &str) -> Value {
    let w = re!(r"^(.*?)[\s,]+(?:in|for|over)\s+(\d+(?:\.\d+)?)\s*(ms|s|secs?|seconds?)?$", "i").exec(t);
    let p: Option<Vec<(f64, f64)>> = re!(r"\s*(?:->|→|>|\bto\b)\s*").split(w.as_ref().map_or(t, |w| w.s(1))).iter().map(|x| at_place(x)).collect();
    let Some([a, between @ .., b]) = p.as_deref() else { return Null };
    let o = obj! { "action" => "drag", "smooth" => true, "x" => a.0, "y" => a.1, "x2" => b.0, "y2" => b.1 };
    if !between.is_empty() {
        o.set("path", path(&between[..between.len().min(79)]));
    }
    if let Some(w) = &w {
        let unit = w.get(3).unwrap_or(if plus(w.s(2)) <= 10.0 { "s" } else { "ms" });
        o.set("ms", in_ms(w.s(2), unit).clamp(100.0, 10000.0));
    }
    step(o)
}
fn wait(t: &str) -> Value {
    if re!(r"^(?:until\s+)?gone[:\s]+\S", "i").test(t) {
        return step(obj! { "action" => "wait", "text" => bare(&re!(r"^(?:until\s+)?gone[:\s]+", "i").replace(t, "")), "gone" => true, "ms" => 15000 });
    }
    if let Some(n) = re!(r"^(?:for\s+)?(\d+(?:\.\d+)?)\s*(?:s|secs?|seconds?)$", "i").exec(t).or_else(|| re!(r"^(?:for\s+)?(\d|10|\d\.\d)$").exec(t)) {
        return step(obj! { "action" => "wait", "ms" => num::round(plus(n.s(1)) * 1000.0), "full" => true });
    }
    if let Some(n) = re!(r"^(?:for\s+)?(\d+)(?:\s*ms)?$").exec(t) {
        return step(obj! { "action" => "wait", "ms" => plus(n.s(1)), "full" => true });
    }
    step(if t.is_empty() { obj! { "action" => "wait", "ms" => 1500 } } else { obj! { "action" => "wait", "text" => bare(&re!(r"^(?:until|for)\s+(?=\S)").replace(t, "")), "ms" => 10000 } })
}
fn react(t: &str) -> Value {
    let Some(m) = re!(r"^(?:(change)\s+)?(?:(-?\d+)[ ,]+(-?\d+)|([a-z]+(?: [a-z]+)?))?(?:\s*(?:x|×|times)\s*(\d+))?(?:\s+key\s+(\S+))?$", "i").exec(t) else { return Null };
    let o = obj! { "action" => "react" };
    match (m.get(2), m.get(4)) {
        (Some(x), _) => {
            o.set("x", plus(x));
            o.set("y", plus(m.s(3)));
        }
        (_, Some(c)) => o.set("color", s::lower(c)),
        _ => return Null,
    }
    let n = m.get(5).map_or(1.0, plus);
    o.set("times", n);
    o.set("ms", (20000.0 + n * 2000.0).min(120000.0));
    if m.get(1).is_some() {
        o.set("when", "change");
    }
    if let Some(k) = m.get(6) {
        o.set("combo", k);
    }
    step(o)
}
fn follow(t: &str) -> Value {
    let Some(q) = re!(r"^(-?\d+)[ ,]+(-?\d+)(?:[ ,]+(?:and\s+)?((?:hold|press|click|down)(?:[ ,]+(?:and\s+)?(?:hold|press|click|down))?))?(?:[ ,]+(?:for\s+)?(\d+(?:\.\d+)?)\s*(s|sec|seconds|ms)?)?$", "i").exec(t) else { return Null };
    let o = obj! { "action" => "react", "when" => "follow", "x" => plus(q.s(1)), "y" => plus(q.s(2)) };
    match &*s::lower(q.s(3)) {
        "" => {}
        "click" => o.set("rest", true),
        _ => o.set("press", true), // click and hold is hold
    }
    o.set("ms", q.get(4).map_or(60000.0, |n| num::round((plus(n) * if q.s(5) == "ms" { 1.0 } else { 1000.0 }).clamp(500.0, 120000.0))));
    step(o)
}
fn steer(t: &str) -> Value {
    let Some(q) = re!(r"^(-?\d+)[ ,]+(-?\d+)\s*(?:->|→|>|\bto\b)\s*(-?\d+)[ ,]+(-?\d+)(?:\s*(?:x|×|times)\s*(\d+))?(?:\s+keys?\s+(\w+))?$", "i").exec(t) else { return Null };
    let n = q.get(5).map_or(1.0, plus);
    let w = re!(r"^wasd$", "i").test(q.s(6));
    let o = obj! { "action" => "react", "when" => "steer", "x" => plus(q.s(1)), "y" => plus(q.s(2)), "x2" => plus(q.s(3)), "y2" => plus(q.s(4)), "combo" => if w { "w" } else { "up" }, "times" => n, "ms" => (30000.0 + n * 10000.0).min(120000.0) };
    if w {
        o.set("keys", "wasd");
    }
    step(o)
}
fn play(t: &str) -> Value {
    let q = re!(r"^(\S.*?)(?:\s+every\s+(\d+(?:\.\d+)?)\s*(ms|s)?)?$", "i").exec(t);
    let gap = q.as_ref().and_then(|q| Some(in_ms(q.get(2)?, q.s(3)))).unwrap_or(0.0);
    let (mut row, mut at): (Vec<(String, f64)>, f64) = (vec![], 0.0);
    for k in re!(r"[\s,]+").split(q.as_ref().map_or("", |q| q.s(1))).iter().filter(|k| !k.is_empty()) {
        if gap != 0.0 {
            if re!(r"^\d{2,}$").test(k) {
                return Null;
            }
            if !re!(r"^(?:rest|-|_)$", "i").test(k) {
                row.push((k.to_string(), at));
            }
            at += gap;
        } else if re!(r"^\d{2,5}$").test(k) {
            at += plus(k);
        } else {
            row.push((k.to_string(), at));
        }
    }
    if row.is_empty() || row.len() > 200 || at > 120000.0 || row.iter().any(|(k, _)| !re!(r"^(?:.|space|up|down|left|right|tab|esc|escape|f\d{1,2})$", "iu").test(k)) {
        return Null;
    }
    step(obj! { "action" => "key", "combo" => &*row[0].0, "row" => row.iter().map(|(k, at)| arr![&**k, *at]).collect::<Vec<_>>() })
}
fn what_for(t: &str) -> &'static str {
    match &*s::lower(t) {
        "buy" => "pay",
        "send" => "send",
        _ => "delete",
    }
}
/// One line → { steps } or { end } or null when it is no action.
pub fn read_line(line: &str) -> R {
    let t = line.strip_suffix('\r').unwrap_or(line);
    let mut t = &t[re!(r"^\s*(?:[-*•]\s+|\d{1,2}[.)]\s+)?").exec(t).map_or(0, |m| m.end())..];
    let set = re!(r"^(`{1,2}|\*\*)([a-z{].*)\1\s*$", "i").exec(t); // the whole line as code, or in bold type
    if let Some(m) = &set {
        if !m.s(2).contains(m.s(1)) {
            t = m.s(2);
        }
    }
    // Some services end a line with the sign of a web page for it. In what is to be typed, <br> may be meant; </br> is never.
    let mut t = re!(r"\s*<\/br\s*>\s*$", "i").replace(t, "");
    if !re!(r"^(?:(?:if|unless|until|each)\b.*?:\s+)?(?:type|fill|set)\b", "i").test(&t) {
        t = re!(r"\s*<br\s*\/?\s*>\s*$", "i").replace(&t, "");
    }
    if s::trim(&t).is_empty() || t.starts_with("```") {
        return Ok(steps(vec![]));
    }
    if re!(r"^(?:\[\s*)?\{").test(&t) {
        let all = parts(&t).or_else(|| re!(r#""action"\s*:\s*"(?:follow|when)""#, "i").test(&t).then(|| parts(&re!(r#"([,{]\s*)"(hold|press|click|rest|always|change|sound)"(?=\s*[,}])"#, "gi").replace_with(&t, |m| format!("{}\"{}\":true", m.s(1), s::lower(m.s(2)))))).flatten());
        return match all {
            None => Ok(Null),
            Some(all) if all.len() > 1 => from_json(&all.into()),
            Some(all) => from_json(all.first().unwrap_or(&Undefined)),
        };
    }
    if re!(r"^when\s", "i").test(&t) {
        return read_when(&t);
    }
    // The words of a condition may have a colon in them ("until Status: Ready: click Refresh"): they end where an action begins.
    if let Some(cond) = re!(r"^(if|unless|until)\s+(\S.*)$", "i").exec(&t) {
        let c = cond.s(2);
        for last in [false, true] {
            for m in re!(r":\s+(?=\S)", "g").iter(c) {
                let then = &c[m.end()..];
                if m.start() > 0 && (last || !re!(r"^[a-z]+:\s", "i").test(then)) {
                    let x = of(&read_line(then)?);
                    if !x.is_empty() {
                        return Ok(under(&x, &obj! { &*s::lower(cond.s(1)) => bare(&c[..m.start()]) }));
                    }
                }
            }
        }
        return Ok(Null);
    }
    if let Some(m) = re!(r"^each\s+(-?\d+)[ ,]+(-?\d+)(?:\s*(?:x|×|times)\s*(\d+))?\s*:\s+(\S.*)$", "i").exec(&t) {
        return one_more(m.s(4), obj! { "each" => arr![plus(m.s(1)), plus(m.s(2))], "times" => m.get(3).map_or(1.0, plus) });
    }
    // Two steps in one line. Only behind a place: a button can be called "Save, then close".
    if let Some(m) = re!(r"^((?:click|tap|press|double|right)\s+(?:at\s+)?\d{1,4}[ ,]+\d{1,4})\s*,?\s+(?:and\s+)?then\s+([a-z]+\s+\S.*)$", "i").exec(&t) {
        let (a, b) = (read_line(m.s(1))?, read_line(&re!(r"^press\s+(?=(?:up|down|left|right|home|end)\s*$)", "i").replace(m.s(2), "key "))?);
        if [&a, &b].iter().all(|x| !of(x).is_empty() && !x.get("when").truthy()) {
            return Ok(steps([of(&a), of(&b)].concat()));
        }
    }
    if re!(r"^\d{1,4}[ ,]+\d{1,4}$").test(s::trim(&t)) {
        return read_line(&format!("click {}", s::trim(&t))); // a place and nothing else: the word before it got lost
    }
    if re!(r"^(?!done|stop)[a-z]+(?:[,!?…]|\.+)\s+\S", "i").test(&t) {
        return Ok(Null);
    }
    let whole = re!(r"^([a-z]+)[.!…]+(?=\s|$)", "i").replace(&t, "$1"); // "Wait, the list is not there yet." is talk; "wait." is not
    let line = re!(r"^(double|right)[-_ ]?click\b", "i").replace(&whole, "$1");
    let Some(m) = re!(r"^([a-z]+)(?::?[ \t]?(.*))?$", "i").exec(&line) else { return Ok(Null) };
    let (verb, rest) = (s::lower(m.s(1)), m.s(2));
    let verb = &*verb;
    let bared;
    let t = if matches!(verb, "click" | "tap" | "press" | "double" | "right") {
        bared = re!(r#"^(?:click\s+)?on\s+(?=["'“‘«(\[\d\p{Lu}])"#, "u").replace(s::trim(rest), "");
        &*bared
    } else {
        s::trim(rest)
    };
    let without_click = || aim(&re!(r"^click\s+", "i").replace(t, ""));
    Ok(match verb {
        "open" if !t.is_empty() => step(obj! { "action" => "open", "app" => bare(t) }),
        "hover" => at(aim(&re!(r"^(?:(?:over|on)\s+(?=\S)|to\s+(?=[-(\d]))").replace(t, "")), obj! { "hover" => true }),
        "longpress" | "press" | "click" | "tap" => {
            let held = if matches!(verb, "press" | "longpress") { press_of(t).or_else(|| (verb == "longpress" && !t.is_empty()).then(|| (t.to_string(), 800.0))) } else { None };
            if let Some((what, ms)) = held {
                return Ok(at(aim(&what), obj! { "press" => ms.clamp(50.0, 10000.0) }));
            }
            if verb == "press" && re!(r"^(?:(?:cmd|ctrl|command|control|alt|option|shift)\s*\+\s*\S+|(?:cmd|ctrl|command|control)(?:-\S+|\s+\S)|(?:return|enter|escape|esc|tab|space|backspace|page(?:up|down)|f(?:[1-9]|1\d))(?:\s+(?:[x×]\s*\d+|\d+\s*(?:x|×|times)))?)$", "i").test(t) {
                return Ok(keys_of(t));
            }
            let x = often(t);
            if x.truthy() { x } else { at(aim(t), obj! {}) }
        }
        "double" => at(without_click(), obj! { "clicks" => 2 }),
        "right" => at(without_click(), obj! { "button" => "right" }),
        "on" | "off" if !t.is_empty() => at(obj! { "name" => bare(t) }, obj! { "on" => verb == "on" }),
        "fill" => pair(rest).map_or(Null, |(name, v)| fill_in(&aim(name), &real(plain_quotes(v)))),
        "set" | "slide" => {
            let Some((name, v)) = pair(rest) else { return Ok(Null) };
            let (o, v) = (aim(name), s::trim(v));
            if o.truthy() && re!(r"^-?\d+(?:[.,]\d+)?\s*%?$").test(v) {
                step(obj! { "action" => "drag" }.spread(&[&o, &obj! { "value" => v }]))
            } else if v.is_empty() {
                Null
            } else {
                read_line(&format!("fill {rest}"))?
            }
        }
        "pick" => match pair(rest) {
            Some((name, v)) if !s::trim(v).is_empty() => steps(vec![obj! { "action" => "click" }.spread(&[&aim(name)]), obj! { "action" => "click", "name" => bare(v) }]),
            _ => Null,
        },
        "type" if !rest.is_empty() => step(obj! { "action" => "type", "text" => real(plain_quotes(rest)) }),
        "card" | "address" if !t.is_empty() => purse_line(verb, t),
        "key" | "keys" if !t.is_empty() => keys_of(t),
        "scroll" => {
            let Some(p) = re!(r"^(up|down)?\s*(-?\d+(?:\.\d+)?)?(?:\s+lines?)?(?:\s+at\s+(-?\d+(?:\.\d+)?)[ ,]+(-?\d+(?:\.\d+)?))?$", "i").exec(t) else { return Ok(Null) };
            let n = p.get(2).map_or(20.0, plus);
            let o = obj! { "action" => "scroll", "dy" => if p.s(1).eq_ignore_ascii_case("up") { -n.abs() } else { n } };
            if let Some(x) = p.get(3) {
                o.set("x", plus(x));
                o.set("y", plus(p.s(4)));
            }
            step(o)
        }
        "drag" => drag(t)?,
        "stroke" | "paint" => stroke(t),
        "yours" => {
            let i = t.find('|');
            let o = match i {
                Some(i) if i > 0 => aim(&t[..i]),
                _ if AT.test(t) => aim(t),
                _ => Null,
            };
            let y = obj! { "action" => "yours" };
            if o.truthy() {
                if o.get("x").is_nullish() {
                    y.set("name", o.get("name"));
                } else {
                    y.set("x", o.get("x"));
                    y.set("y", o.get("y"));
                }
            }
            let text = match i {
                Some(i) => &t[i + 1..],
                None if o.truthy() => "",
                None => t,
            };
            y.set("text", s::slice(bare(text), 0, 600));
            step(y)
        }
        "wait" => wait(t),
        "gone" if !t.is_empty() => step(obj! { "action" => "wait", "text" => bare(t), "gone" => true, "ms" => 15000 }),
        "look" => {
            let o = obj! { "action" => "look" };
            if let Some(p) = AT.exec(&re!(r"^at\s+", "i").replace(t, "")) {
                o.set("x", plus(p.s(1)));
                o.set("y", plus(p.s(2)));
            }
            step(o)
        }
        "react" => react(t),
        "follow" => follow(t),
        "steer" => steer(t),
        "mark" => known("marks", "readMark", &[t.into()], "mark")?,
        "remember" | "forget" | "learn" | "lesson" => known("memory", "readKeep", &[verb.into(), t.into()], "keep")?,
        "skill" | "findskill" | "newskill" | "lastskill" | "editskill" | "dropskill" | "offskill" | "onskill" => known("skills", "readSkill", &[verb.into(), t.into()], "skill")?,
        "plan" if re!(r"^(?:add|change|yes|pause|go|now|skip|delete|back|list)\b", "i").test(t) => known("plans", "readPlan", &[t.into()], "plan")?,
        "tell" if !t.is_empty() && !re!(r"^(?:\S+\s+)?=").test(t) => nothing("tell", s::slice(bare(t), 0, 400)),
        "quiet" | "facts" if t.is_empty() => nothing(verb, true),
        "play" => play(t),
        "listen" => {
            let o = nothing("listen", true);
            if re!(r"^(?:tones?|tunes?|music|notes)$", "i").test(t) {
                o.set("tones", true);
            } else if !t.is_empty() && !re!(r"^(?:on|along|(?:to|for) .{1,80})$", "i").test(t) {
                return Ok(Null);
            }
            o
        }
        "ask" => {
            let Some(k) = re!(r"^(all\s+)?(send|buy|delete)\W*$", "i").exec(t) else { return Ok(Null) };
            let o = nothing("asks", what_for(k.s(2)));
            if k.get(1).is_some() {
                o.set("all", true);
            }
            o
        }
        "yes" => {
            let Some(k) = re!(r"^(all\s+)?(send|buy|delete)\b[\s:|,;.–—-]*(\S[^\n]*)$", "iu").exec(t) else { return Ok(Null) };
            let o = obj! { "what" => what_for(k.s(2)), "words" => bare(k.s(3)) };
            if k.get(1).is_some() {
                o.set("all", true);
            }
            nothing("yes", o)
        }
        "note" => {
            let n = re!(r"^:\s*").replace(t, "");
            if n.is_empty() { Null } else { nothing("note", s::slice(&n, 0, 300)) }
        }
        "done" => {
            let d = re!(r"^\s*\|(?=[^|]*[^|\s][^|]*\|)").replace(rest, "");
            let (proof, say) = d.split_once('|').unwrap_or((&d, ""));
            let say = re!(r"^([^|]{1,40})\s\|\s+(?=\S+\s+\S+\s+\S)").replace_with(s::trim(say), |m| if re!(r"\s+").split(s::trim(m.s(1))).len() <= 4 { String::new() } else { m.s(0).into() }); // "done | words | sentence" as well
            obj! { "end" => obj! { "how" => "done", "proof" => bare(proof), "say" => say } }
        }
        "stop" if !re!(r"^Stop\s+\p{Ll}", "u").test(&whole) => obj! { "end" => obj! { "how" => "stop", "say" => t } }, // "Stop at the red line, then turn." is talk about the job, not its end
        _ => Null,
    })
}

/// `feed(all, over)` with everything written so far; over: the answer is complete, so the last line is too. steps: what the finished lines say, from: the line each came from; end: how the job shall end; odd: lines that are no action; stuck: the last of them was one that the others count on; notes: what it wants to keep; wild: it goes round in circles or writes without end, be it only empty lines, and what came from there on (`upTo`) is not taken: whoever asked breaks the answer off.
struct Reader {
    /// `held(step)`: why this step is not to be done, or ''. The line counts as not done, and so does everything after it.
    held: Value,
    /// `skill(line)`: whether what comes after it has to wait for the text of that skill; without it there are no skills, and such a line is no action.
    skill: Value,
    /// Steps that were done in advance (known.js). Lines at the very beginning that say them once more are left out.
    done: Value,
    /// Where in `done` the lines are, None once they say something else
    at: Cell<Option<usize>>,
    from: Cell<usize>,
    bar: Cell<bool>,
    lines: Cell<usize>,
    looks: Cell<usize>,
    blank: Cell<usize>,
    solid: Cell<usize>,
}
fn key(a: &Value) -> Vec<String> {
    ["action", "app", "name", "combo", "text", "card", "address", "part"].iter().map(|k| s::lower(s::trim(&a.get(k).nn("").string()))).collect()
}
fn add(c: &Cell<usize>) -> usize {
    c.set(c.get() + 1);
    c.get()
}
impl Reader {
    fn again(&self, l: &[Value]) -> bool {
        let Some(at) = self.at.get() else { return false };
        let free = |a: &Value| !["if", "unless", "until", "press", "hold", "button"].iter().any(|k| a.get(k).truthy()) && a.get("on").is_undefined() && !(a.get("clicks").num() > 1.0);
        let n = self.done.len();
        let fits = |k: usize| !l.is_empty() && k + l.len() <= n && l.iter().enumerate().all(|(i, a)| free(a) && key(a) == key(&self.done.at(k + i)));
        let k = if at > 0 { Some(at).filter(|k| fits(*k)) } else { (0..n).find(|k| fits(*k)) };
        self.at.set(k.map(|k| k + l.len()));
        k.is_some()
    }
    fn wild(&self, r: &Value, text: &str, up_to: usize) {
        r.set("wild", true);
        r.set("upTo", s::units_before(text, up_to));
    }
    fn round(r: &Value) -> bool {
        let from = r.get("from");
        let n = from.len();
        n >= ROUND && (n - ROUND..n).map(|i| from.at(i).string()).collect::<std::collections::HashSet<_>>().len() <= 3
    }
    /// `r` is what was given out: the function in it must not hold it as well, or neither would ever be freed
    fn feed(&self, r: &Value, text: &str, over: bool) -> R<()> {
        while !r.get("wild").truthy() {
            let begin = self.from.get();
            let i = match text.get(begin..).and_then(|t| t.find('\n')) {
                Some(i) => begin + i,
                None => {
                    if !over && begin < text.len() && text.get(begin..).is_some_and(|t| s::len(t) > EMPTY) && s::trim(s::slice_from(text, -(EMPTY as i64))).is_empty() {
                        self.wild(r, text, self.solid.get());
                    }
                    if !over || begin >= text.len() {
                        break;
                    }
                    text.len()
                }
            };
            self.from.set(i + 1);
            let line = text.get(begin..i).unwrap_or("");
            let x = read_line(line)?;
            if !s::trim(line).is_empty() {
                add(&self.lines);
                self.blank.set(0);
                self.solid.set(i);
            } else if add(&self.blank) > BLANK {
                self.wild(r, text, self.solid.get());
                break;
            }
            if self.lines.get() > ENDLESS {
                self.wild(r, text, begin);
                break;
            }
            self.take(r, text, line, x, i)?;
        }
        Ok(())
    }
    fn take(&self, r: &Value, text: &str, line: &str, x: Value, i: usize) -> R<()> {
        let l = s::trim(line);
        let is = |k: &str| r.get(k).truthy();
        let has = |k: &str| x.get(k).truthy();
        let put = |list: &str, v: Value| r.get(list).push(v);
        // An answer of several lines: what comes after the sentence belongs to it. Action lines after the end are no answer and are not carried out.
        if has("plan") {
            put("plans", x.get("plan"));
            return Ok(());
        }
        if has("tell") && !is("end") {
            put("tells", x.get("tell"));
            return Ok(());
        }
        if has("listen") {
            r.set("listen", true);
            if has("tones") {
                r.set("tones", true);
            }
            if !is("end") {
                r.set("listens", true);
            }
            return Ok(());
        }
        if is("awaits") {
            return Ok(());
        }
        if has("skill") {
            if !self.skill.truthy() {
                put("odd", l.into());
                return Ok(());
            }
            put("skills", x.get("skill"));
            let waits = !is("end") && self.skill.invoke(&[x.get("skill")])?.truthy();
            r.set("awaits", waits);
            return Ok(());
        }
        if has("quiet") || has("facts") || has("asks") || has("yes") {
            r.set("quiet", is("quiet") || has("quiet"));
            r.set("facts", is("facts") || has("facts"));
            r.set("asks", x.get("asks").or(r.get("asks")));
            r.set("asksAll", is("asksAll") || has("all"));
            r.set("yes", x.get("yes").or(r.get("yes")));
            return Ok(());
        }
        if is("end") {
            if has("keep") {
                put("keeps", x.get("keep"));
                return Ok(());
            }
            let end = r.get("end");
            let say = end.get("say").text();
            if (!say.is_empty() || self.bar.get()) && !l.is_empty() && (!x.truthy() || has("note") || re!(r"^\s*(?:[-*•`]|\d|\p{Lu}|hover\b)", "u").test(line)) && !re!(r"^\s*(?:done|stop)\b").test(line) {
                end.set("say", format!("{say}{}{l}", if say.is_empty() { "" } else { "\n" }));
            }
            return Ok(());
        }
        if is("theirs") && !(has("note") || has("keep") || has("end")) {
            return Ok(()); // what comes after their turn is only known when they have had it
        }
        if is("stuck") && !(has("note") || has("keep")) {
            return Ok(()); // a mark behind a line that was not done says nothing
        }
        if !x.truthy() {
            put("odd", l.into());
            r.set("stuck", COUNTS.test(line));
        } else if has("end") {
            if !is("theirs") {
                self.bar.set(x.path("end.how") == "stop" || re!(r"\|\s*$").test(line));
                r.set("end", x.get("end"));
            }
        } else if has("note") {
            put("notes", x.get("note"));
        } else if has("mark") {
            put("marks", x.get("mark").spread(&[&obj! { "after" => r.get("steps").len() }]));
        } else if has("keep") {
            put("keeps", x.get("keep"));
        } else {
            let (all, from) = (of(&x), r.get("from"));
            let look = |t: &str| t.eq_ignore_ascii_case("look");
            // one look after another, with nothing in between, is one look
            if look(l) && from.len() > 0 && look(&from.at(from.len() - 1).string()) {
                if add(&self.looks) > 5 {
                    self.wild(r, text, i);
                }
                return Ok(());
            }
            self.looks.set(0);
            if has("when") {
                put("whens", x.get("when").spread(&[&obj! { "after" => r.get("steps").len() + all.len() }]));
            } else if !all.is_empty() {
                r.set("listens", false);
            }
            if self.again(&all) {
                return Ok(());
            }
            if self.held.truthy() {
                let mut why = Undefined;
                for (i, a) in all.iter().enumerate() {
                    why = why.or(self.held.invoke(&[a.clone(), i.into(), x.get("steps")])?);
                }
                if why.truthy() {
                    r.set("held", format!("{} ({why})", module("addresses").call("covered", &[s::slice(l, 0, 200).into()])?));
                    r.set("stuck", true);
                    return Ok(());
                }
            }
            for a in &all {
                put("steps", a.clone());
                from.push(l);
                if a.get("action") == "yours" {
                    r.set("theirs", true);
                }
            }
            if Self::round(r) {
                self.wild(r, text, i);
            }
        }
        Ok(())
    }
}
pub fn create_line_reader(o: &Value) -> Value {
    let none = || arr![];
    let r = obj! { "steps" => none(), "from" => none(), "end" => Null, "odd" => none(), "stuck" => false, "notes" => none(), "marks" => none(), "keeps" => none(), "skills" => none(), "awaits" => false, "plans" => none(), "quiet" => false, "facts" => false, "tones" => false, "listen" => false, "listens" => false, "whens" => none(), "asks" => "", "asksAll" => false, "yes" => Null, "tells" => none(), "theirs" => false, "wild" => false, "held" => "", "upTo" => 0 };
    let done = o.get("done");
    let me = Rc::new(Reader { held: o.get("held"), skill: o.get("skill"), at: Cell::new((done.len() > 0).then_some(0)), done, from: Cell::new(0), bar: Cell::new(false), lines: Cell::new(0), looks: Cell::new(0), blank: Cell::new(0), solid: Cell::new(0) });
    r.set("feed", func!([me] |a| {
        me.feed(&a.this, &a[0].text(), a[1].truthy())?;
        Ok(a.this.clone())
    }));
    r
}

pub fn exports() -> Value {
    obj! {
        "HANDS" => &**HANDS,
        "createLineReader" => func!(|a| Ok(create_line_reader(&a[0]))),
        "readLine" => func!(|a| read_line(&a[0].string())),
        "whyNot" => func!(|a| Ok(why_not(&a[0].string())?.into())),
    }
}
