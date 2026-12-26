//! What a desktop does with the sign of a program beside its clock, for the tests: it takes the sign, says where its picture lies, writes down the menu and presses what is asked for.
//! `swooptray <folder>`: runs until it is ended. Every menu it gets goes to <folder>/menu.txt, one entry a line; a line of text in <folder>/press is an entry to press, and the file goes away when it is done.
#[cfg(target_os = "linux")]
fn main() {
    use gtk::{gio, glib::{self, variant::ToVariant, Variant}}; use std::{cell::RefCell, path::PathBuf, rc::Rc};
    const NAME: &str = "org.kde.StatusNotifierWatcher"; const ITEM: &str = "org.kde.StatusNotifierItem"; const MENU: &str = "com.canonical.dbusmenu";
    let dir = PathBuf::from(std::env::args().nth(1).expect("a folder")); let bus = gio::bus_get_sync(gio::BusType::Session, gio::Cancellable::NONE).expect("a session bus"); let items: Rc<RefCell<Vec<(String, String)>>> = Rc::default();
    let node = gio::DBusNodeInfo::for_xml("<node><interface name='org.kde.StatusNotifierWatcher'><method name='RegisterStatusNotifierItem'><arg type='s' direction='in'/></method><method name='RegisterStatusNotifierHost'><arg type='s' direction='in'/></method><property name='RegisteredStatusNotifierItems' type='as' access='read'/><property name='IsStatusNotifierHostRegistered' type='b' access='read'/><property name='ProtocolVersion' type='i' access='read'/><signal name='StatusNotifierItemRegistered'><arg type='s'/></signal></interface></node>").expect("the words of the watcher");
    let (all, known) = (items.clone(), items.clone());
    let _one = bus.register_object("/StatusNotifierWatcher", &node.lookup_interface(NAME).expect("its interface")).method_call(move |_, who, _, _, method, a, answer| {
        if method == "RegisterStatusNotifierItem" { let s = a.child_value(0).str().unwrap_or_default().to_string(); let who = who.unwrap_or_default().to_string(); let item = if s.starts_with('/') { (who, s) } else { (s, "/StatusNotifierItem".to_string()) }; println!("a sign came: {} {}", item.0, item.1); all.borrow_mut().push(item); } answer.return_value(None);
    }).property(move |_, _, _, _, what| match what { "IsStatusNotifierHostRegistered" => true.to_variant(), "ProtocolVersion" => 0i32.to_variant(), _ => known.borrow().iter().map(|(a, b)| format!("{a}{b}")).collect::<Vec<_>>().to_variant() }).build().expect("the watcher");
    let _own = gio::bus_own_name_on_connection(&bus, NAME, gio::BusNameOwnerFlags::NONE, |_, _| println!("the desktop takes signs"), |_, _| println!("WRONG: somebody else takes the signs"));
    let ask = { let bus = bus.clone(); move |to: &str, path: &str, face: &str, method: &str, a: Option<Variant>| bus.call_sync(Some(to), path, face, method, a.as_ref(), None, gio::DBusCallFlags::NONE, 2000, gio::Cancellable::NONE) };
    let mut told = String::new(); let last = RefCell::new(String::new());
    glib::timeout_add_local(std::time::Duration::from_millis(400), move || {
        let Some((to, path)) = items.borrow().last().cloned() else { return glib::ControlFlow::Continue };
        let get = |k: &str| ask(&to, &path, "org.freedesktop.DBus.Properties", "Get", Some((ITEM, k).to_variant())).ok().and_then(|v| v.child_value(0).as_variant());
        let Some(menu) = get("Menu").and_then(|v| v.str().map(String::from)) else { return glib::ControlFlow::Continue };
        let sign = format!("picture: {} in {} status: {}", get("IconName").map(|v| v.to_string()).unwrap_or_default(), get("IconThemePath").map(|v| v.to_string()).unwrap_or_default(), get("Status").map(|v| v.to_string()).unwrap_or_default()); if sign != told { println!("{sign}"); told = sign; }
        let _ = ask(&to, &menu, MENU, "AboutToShow", Some((0i32,).to_variant())); let Ok(v) = ask(&to, &menu, MENU, "GetLayout", Some((0i32, -1i32, Vec::<String>::new()).to_variant())) else { return glib::ControlFlow::Continue };
        let mut out = vec![]; fn walk(v: &Variant, deep: usize, out: &mut Vec<(i32, String, String)>) { let id = v.child_value(0).get::<i32>().unwrap_or(0); let p = glib::VariantDict::new(Some(&v.child_value(1))); let s = |k: &str| p.lookup_value(k, None); let label = s("label").and_then(|x| x.str().map(|t| t.replace('_', ""))).unwrap_or_default(); let mut line = "  ".repeat(deep); line += &if label.is_empty() { s("type").map(|t| t.to_string()).unwrap_or_default() } else { label.clone() }; if s("enabled").and_then(|x| x.get::<bool>()) == Some(false) { line += " (off)"; } if s("toggle-state").and_then(|x| x.get::<i32>()) == Some(1) { line += " (ticked)"; } if deep > 0 { out.push((id, label, line)); } let kids = v.child_value(2); for i in 0..kids.n_children() { if let Some(k) = kids.child_value(i).as_variant() { walk(&k, deep + 1, out); } } }
        walk(&v.child_value(1), 0, &mut out); let text = out.iter().map(|x| x.2.trim_start().to_string() + "\n").collect::<String>(); if *last.borrow() != text { let _ = std::fs::write(dir.join("menu.txt"), &text); *last.borrow_mut() = text; }
        if let Ok(want) = std::fs::read_to_string(dir.join("press")) { let want = want.trim().to_string(); if let Some(x) = out.iter().find(|x| x.1 == want) { let r = ask(&to, &menu, MENU, "Event", Some((x.0, "clicked", 0i32.to_variant(), 0u32).to_variant())); println!("pressed: {want}{}", r.err().map(|e| format!(" WRONG: {e}")).unwrap_or_default()); let _ = std::fs::remove_file(dir.join("press")); } }
        glib::ControlFlow::Continue
    }); glib::MainLoop::new(None, false).run();
}
#[cfg(not(target_os = "linux"))]
fn main() { eprintln!("only for Linux"); }
