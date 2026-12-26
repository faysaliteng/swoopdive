//! The window that SwoopDive works in when it is tried on Linux. It writes down itself what was pressed, typed, dropped and which window had the keyboard, so nobody has to believe SwoopDive.
//! `swooptest <file for the record> [title] [file that can be dragged out of it, and is copied with F9 as a file manager copies]`; one line of JSON for each thing that happened.
#[cfg(target_os = "linux")]
fn main() {
    use gtk::prelude::*; use std::{cell::{Cell, RefCell}, io::Write, rc::Rc};
    let a: Vec<String> = std::env::args().collect(); let to = a.get(1).cloned().unwrap_or_else(|| "swooptest.jsonl".into()); let title = a.get(2).cloned().unwrap_or_else(|| "Swoop Test".into()); let carries = a.get(3).cloned().unwrap_or_default();
    gtk::init().expect("a desktop"); let t0 = std::time::Instant::now(); let file = Rc::new(RefCell::new(std::fs::File::create(&to).expect("the record")));
    let quoted = |s: &str| format!("\"{}\"", s.chars().map(|c| match c { '"' => "\\\"".into(), '\\' => "\\\\".into(), c if (c as u32) < 32 => format!("\\u{:04x}", c as u32), c => c.to_string() }).collect::<String>());
    let say: Rc<dyn Fn(&str, &str)> = Rc::new(move |what, more| { let _ = writeln!(file.borrow_mut(), "{{\"ms\":{},\"e\":{},\"v\":{}}}", t0.elapsed().as_millis(), quoted(what), quoted(more)); });
    let w = gtk::Window::new(gtk::WindowType::Toplevel); w.set_title(&title); w.set_default_size(460, 300); w.set_position(gtk::WindowPosition::Center); w.set_border_width(16);
    let all = gtk::Box::new(gtk::Orientation::Vertical, 10); w.add(&all);
    let n = Rc::new(Cell::new(0)); let count = gtk::Label::new(Some("Counted: 0")); let up = gtk::Button::with_label("Count up"); { let (n, count, say) = (n.clone(), count.clone(), say.clone()); up.connect_clicked(move |_| { n.set(n.get() + 1); count.set_text(&format!("Counted: {}", n.get())); say("count", &n.get().to_string()); }); }
    let word = gtk::Entry::new(); word.set_placeholder_text(Some("A word")); if let Some(x) = word.accessible() { x.set_name("A word"); } { let say = say.clone(); word.connect_changed(move |e| say("word", &e.text())); }
    let kept = gtk::Label::new(Some("Kept: nothing")); let keep = gtk::Button::with_label("Keep it"); { let (word, kept, say) = (word.clone(), kept.clone(), say.clone()); keep.connect_clicked(move |_| { let t = word.text(); kept.set_text(&format!("Kept: {t}")); say("kept", &t); }); }
    let tick = gtk::CheckButton::with_label("A tick"); { let say = say.clone(); tick.connect_toggled(move |t| say("tick", if t.is_active() { "on" } else { "off" })); }
    let row = gtk::Box::new(gtk::Orientation::Horizontal, 10); row.add(&up); row.add(&count); all.add(&row); all.add(&word); let row = gtk::Box::new(gtk::Orientation::Horizontal, 10); row.add(&keep); row.add(&kept); all.add(&row); all.add(&tick); { let say = say.clone(); let b = gtk::Button::with_label("Send message"); b.connect_clicked(move |_| say("sent", "")); let row = gtk::Box::new(gtk::Orientation::Horizontal, 10); row.add(&b); all.add(&row); }
    if !carries.is_empty() {
        let b = gtk::EventBox::new(); b.add(&gtk::Label::new(Some("Drag this file"))); b.drag_source_set(gtk::gdk::ModifierType::BUTTON1_MASK, &[], gtk::gdk::DragAction::COPY); b.drag_source_add_uri_targets(); let uri = gtk::gio::File::for_path(&carries).uri().to_string();
        b.connect_drag_data_get(move |_, _, d, _, _| { d.set_uris(&[&uri]); }); { let say = say.clone(); b.connect_drag_begin(move |_, _| say("drag", "begins")); } { let say = say.clone(); b.connect_drag_end(move |_, _| say("drag", "over")); } all.add(&b);
    }
    if !carries.is_empty() { // several kinds at once, the way Nautilus and Thunar lay a copied file on the clipboard
        let say = say.clone(); let path = carries.clone(); let uri = gtk::gio::File::for_path(&carries).uri().to_string(); w.connect_key_press_event(move |_, k| {
            if k.keyval().name().as_deref() != Some("F9") { return gtk::glib::Propagation::Proceed; }
            let kinds: Vec<gtk::TargetEntry> = ["x-special/gnome-copied-files", "text/uri-list", "UTF8_STRING", "text/plain;charset=utf-8", "text/plain"].iter().enumerate().map(|(i, n)| gtk::TargetEntry::new(n, gtk::TargetFlags::empty(), i as u32)).collect(); let (uri, path) = (uri.clone(), path.clone());
            gtk::Clipboard::get(&gtk::gdk::SELECTION_CLIPBOARD).set_with_data(&kinds, move |_, d, i| { match i { 0 => d.set(&d.target(), 8, format!("copy\n{uri}").as_bytes()), 1 => { d.set_uris(&[&uri]); } _ => { d.set_text(&path); } } }); say("copied", "a file");
            gtk::glib::Propagation::Stop
        });
    }
    { let say = say.clone(); w.connect_key_press_event(move |_, k| { say("key", &k.keyval().name().map(|s| s.to_string()).unwrap_or_default()); gtk::glib::Propagation::Proceed }); } { let say = say.clone(); w.connect_button_press_event(move |_, b| { let (x, y) = b.root(); say("press", &format!("{x:.0},{y:.0}")); gtk::glib::Propagation::Proceed }); }
    { let say = say.clone(); w.connect_focus_in_event(move |_, _| { say("keyboard", "here"); gtk::glib::Propagation::Proceed }); } { let say = say.clone(); w.connect_focus_out_event(move |_, _| { say("keyboard", "gone"); gtk::glib::Propagation::Proceed }); }
    w.connect_delete_event(|_, _| { gtk::main_quit(); gtk::glib::Propagation::Proceed }); w.show_all(); say("ready", &std::process::id().to_string()); gtk::main();
}
#[cfg(not(target_os = "linux"))]
fn main() { eprintln!("only for Linux"); }
