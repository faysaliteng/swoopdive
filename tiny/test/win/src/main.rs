//! wintry: the eyes and hands of the tests on Windows. One question for each start, the answer is one line of JSON.
//!   windows [pid,pid…]      the windows on the desktop from the top down, or only those of these programs
//!   front                   the window in front, and what has the keyboard in it
//!   at <x> <y>              which window takes a click there
//!   shot <file.png> [x y w h]   the screen as it stands, with the mouse
//!   mouse <x> <y> | click <x> <y> [left|right|double] | drag <x> <y> <x2> <y2> [ms] | wheel <n>     as a person's hand
//!   key <ctrl+shift+a> | type <text>
//!   screens                 where the screens are and how many pixels a point has
//!   scale <percent> | size <w> <h>     the settings of the first screen
//!   start <program> [args…]     starts it and says after how many ms its window is there and can be read
//!   empty <folder>          an empty window with the web view of the app, for `start`: the floor under its times
//!   words <pid>             what stands in its windows, as a screen reader gets it
//!   used <pid>              processor and memory of a program with all it has started
//!   desk <record.json> [x y] [file to be dragged…]     the small window; it ends after two minutes, or when it is closed
#[cfg(windows)]
mod desk;
#[cfg(windows)]
mod empty;
#[cfg(windows)]
mod look;
#[cfg(windows)]
mod hand;
#[cfg(windows)]
mod screens;
#[cfg(windows)]
mod start;
#[cfg(windows)]
mod words;

#[cfg(not(windows))]
fn main() { eprintln!("only for Windows"); std::process::exit(2); }
#[cfg(windows)]
fn main() {
    use windows::Win32::UI::HiDpi::{SetProcessDpiAwarenessContext, DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2}; let _ = unsafe { SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2) };
    let a: Vec<String> = std::env::args().skip(1).collect(); let n = |i: usize| a.get(i).and_then(|x| x.parse::<i32>().ok()).unwrap_or(0); let t = |i: usize| a.get(i).map(String::as_str).unwrap_or("");
    let v = match t(0) {
        "empty" => empty::open(t(1)), "words" => words::of(n(1) as u32), "press" => words::press(n(1) as u32, t(2)), "windows" => look::windows(&t(1).split(',').filter_map(|p| p.parse().ok()).collect::<Vec<u32>>()), "front" => look::front(), "at" => look::at(n(1), n(2)), "shot" => look::shot(t(1), (a.len() > 5).then(|| (n(2), n(3), n(4), n(5)))),
        "mouse" => hand::go(n(1), n(2)), "click" => hand::click(n(1), n(2), t(3)), "drag" => hand::drag(n(1), n(2), n(3), n(4), if a.len() > 5 { n(5) } else { 400 }), "wheel" => hand::wheel(n(1)), "key" => hand::key(t(1)), "type" => hand::letters(t(1)),
        "screens" => screens::all(), "scale" => screens::scale(n(1)), "size" => screens::size(n(1), n(2)), "used" => start::used(n(1) as u32), "start" => start::time(t(1), a.get(2..).unwrap_or_default()), "desk" => desk::open(t(1), (a.len() > 3).then(|| (n(2), n(3))), a.iter().skip(4).cloned().collect()),
        x => { eprintln!("no such question: {x}"); std::process::exit(2) }
    };
    println!("{v}");
}
