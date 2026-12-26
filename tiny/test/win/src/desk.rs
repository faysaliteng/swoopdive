//! The small window to work in: a button that counts, a field, a button that takes the field over, a tick, and a line from which files can be dragged. What was done to it stands in a file, so nobody has to
//! believe what SwoopDive says about it.
use serde_json::{json, Value};
use std::cell::RefCell;
use std::time::{SystemTime, UNIX_EPOCH};
use windows::core::{w, HSTRING, PCWSTR};
use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, RECT, WPARAM};
use windows::Win32::Graphics::Gdi::{GetStockObject, COLOR_WINDOW, DEFAULT_GUI_FONT, HBRUSH};
use windows::Win32::System::Com::IDataObject;
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::System::Ole::{OleInitialize, DROPEFFECT_COPY};
use windows::Win32::UI::Shell::{BHID_DataObject, ILCreateFromPathW, SHCreateShellItemArrayFromIDLists, SHDoDragDrop};
use windows::Win32::UI::WindowsAndMessaging::*;

#[derive(Default)] struct State { out: String, pressed: u32, kept: String, field: String, ticked: bool, log: Vec<Value>, drags: Vec<String>, count: usize, edit: usize, tick: usize, said: usize }
thread_local!(static S: RefCell<State> = RefCell::default());
const COUNT: usize = 11; const FIELD: usize = 12; const KEEP: usize = 13; const TICK: usize = 14;
fn hwnd(n: usize) -> HWND { HWND(n as *mut _) }
fn note(what: String) { S.with_borrow_mut(|s| { let at = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0); s.log.push(json!([at, what])); let v = json!({ "pressed": s.pressed, "field": s.field, "kept": s.kept, "ticked": s.ticked, "log": s.log }); let tmp = format!("{}.new", s.out); if std::fs::write(&tmp, v.to_string()).is_ok() { let _ = std::fs::rename(&tmp, &s.out); } }) }
fn words(h: usize) -> String { let mut b = [0u16; 2048]; let n = unsafe { GetWindowTextW(hwnd(h), &mut b) } as usize; String::from_utf16_lossy(&b[..n]) }
fn put(h: usize, t: &str) { let _ = unsafe { SetWindowTextW(hwnd(h), &HSTRING::from(t)) }; }
/// The files go along as they would from a folder's window.
fn drag(h: HWND) {
    let files = S.with_borrow(|s| s.drags.clone()); if files.is_empty() { return; } note("drag begins".into());
    let r = unsafe { let ids: Vec<_> = files.iter().map(|f| ILCreateFromPathW(&HSTRING::from(f.as_str())) as *const _).collect(); SHCreateShellItemArrayFromIDLists(&ids).and_then(|a| a.BindToHandler::<_, IDataObject>(None, &BHID_DataObject)).and_then(|d| SHDoDragDrop(Some(h), &d, None, DROPEFFECT_COPY)) }; note(format!("drag over: {r:?}"));
}
extern "system" fn hears(h: HWND, m: u32, a: WPARAM, b: LPARAM) -> LRESULT {
    match m {
        WM_COMMAND => { let (id, what) = (a.0 & 0xffff, (a.0 >> 16) as u32); match (id, what) {
            (COUNT, BN_CLICKED) => { let (n, l) = S.with_borrow_mut(|s| { s.pressed += 1; (s.pressed, s.count) }); put(l, &format!("Pressed {n} times")); note("press".into()); }
            (KEEP, BN_CLICKED) => { let (e, l) = S.with_borrow(|s| (s.edit, s.said)); let t = words(e); S.with_borrow_mut(|s| s.kept = t.clone()); put(l, &format!("Kept: {t}")); note("keep".into()); }
            (TICK, BN_CLICKED) => { let t = S.with_borrow(|s| s.tick); let on = unsafe { SendMessageW(hwnd(t), BM_GETCHECK, None, None) }.0 == 1; S.with_borrow_mut(|s| s.ticked = on); note(format!("tick {on}")); }
            (FIELD, EN_CHANGE) => { let e = S.with_borrow(|s| s.edit); if e != 0 { let t = words(e); S.with_borrow_mut(|s| s.field = t.clone()); note(format!("field: {t}")); } }
            (FIELD, EN_SETFOCUS) => note("the field has the keyboard".into()), (FIELD, EN_KILLFOCUS) => note("the field has lost the keyboard".into()), _ => {}
        } LRESULT(0) }
        WM_LBUTTONDOWN => { note(format!("mouse down on the ground {},{}", b.0 & 0xffff, (b.0 >> 16) & 0xffff)); let mut r = RECT::default(); let _ = unsafe { GetClientRect(h, &mut r) }; if ((b.0 >> 16) & 0xffff) as i32 > r.bottom - 50 { drag(h); } LRESULT(0) }
        WM_ACTIVATE => { note(if a.0 & 0xffff == 0 { "not in front any more" } else { "in front" }.into()); unsafe { DefWindowProcW(h, m, a, b) } }
        WM_DESTROY => { note("closed".into()); unsafe { PostQuitMessage(0) }; LRESULT(0) }
        WM_TIMER => { let _ = unsafe { DestroyWindow(h) }; LRESULT(0) }
        _ => unsafe { DefWindowProcW(h, m, a, b) },
    }
}
pub fn open(out: &str, at: Option<(i32, i32)>, drags: Vec<String>) -> Value {
    S.with_borrow_mut(|s| { s.out = out.into(); s.drags = drags; });
    unsafe {
        let _ = OleInitialize(None); let me = GetModuleHandleW(None).unwrap_or_default(); const CLASS: PCWSTR = w!("SwoopDiveDesk"); let c = WNDCLASSW { lpfnWndProc: Some(hears), hInstance: me.into(), lpszClassName: CLASS, hCursor: LoadCursorW(None, IDC_ARROW).unwrap_or_default(), hbrBackground: HBRUSH((COLOR_WINDOW.0 + 1) as usize as *mut _), ..Default::default() }; RegisterClassW(&c);
        let k = windows::Win32::UI::HiDpi::GetDpiForSystem() as i32; let px = |n: i32| n * k / 96; let (x, y) = at.unwrap_or((px(120), px(90))); let h = match CreateWindowExW(WINDOW_EX_STYLE(0), CLASS, w!("SwoopDive test window"), WS_OVERLAPPED | WS_CAPTION | WS_SYSMENU | WS_MINIMIZEBOX, x, y, px(440), px(330), None, None, Some(me.into()), None) { Ok(h) => h, Err(e) => return json!({ "ok": false, "why": e.to_string() }) };
        let font = GetStockObject(DEFAULT_GUI_FONT); let put = |class: PCWSTR, text: PCWSTR, id: usize, more: u32, ex: u32, r: [i32; 4]| { let c = CreateWindowExW(WINDOW_EX_STYLE(ex), class, text, WS_CHILD | WS_VISIBLE | WINDOW_STYLE(more), px(r[0]), px(r[1]), px(r[2]), px(r[3]), Some(h), Some(HMENU(id as *mut _)), Some(me.into()), None).unwrap_or_default(); SendMessageW(c, WM_SETFONT, Some(WPARAM(font.0 as usize)), Some(LPARAM(1))); c.0 as usize };
        let tab = WS_TABSTOP.0; put(w!("BUTTON"), w!("Count up"), COUNT, tab, 0, [24, 20, 130, 30]); let count = put(w!("STATIC"), w!("Pressed 0 times"), 1, 0, 0, [170, 27, 200, 20]); put(w!("STATIC"), w!("A word"), 2, 0, 0, [24, 66, 100, 18]); let edit = put(w!("EDIT"), w!(""), FIELD, tab | ES_AUTOHSCROLL as u32, WS_EX_CLIENTEDGE.0, [24, 86, 300, 26]);
        put(w!("BUTTON"), w!("Keep it"), KEEP, tab, 0, [24, 126, 130, 30]); let said = put(w!("STATIC"), w!("Nothing kept yet"), 3, 0, 0, [170, 133, 230, 20]); let tick = put(w!("BUTTON"), w!("Tick me"), TICK, tab | BS_AUTOCHECKBOX as u32, 0, [24, 172, 130, 24]); put(w!("STATIC"), w!("Files can be dragged from this line"), 4, 0, 0, [24, 258, 360, 20]);
        S.with_borrow_mut(|s| { s.count = count; s.edit = edit; s.said = said; s.tick = tick; }); let _ = ShowWindow(h, SW_SHOWNORMAL); let _ = ShowWindow(h, SW_SHOWNORMAL); /* twice: Windows takes the first one from the starter, and Node's windowsHide says there: hidden */ let _ = SetForegroundWindow(h); if !IsWindowVisible(h).as_bool() { note("it cannot be seen".into()); } SetTimer(Some(h), 1, 120_000, None); note("start".into()); println!("{}", json!({ "h": h.0 as usize, "pid": std::process::id() }));
        let mut m = MSG::default(); while GetMessageW(&mut m, None, 0, 0).0 > 0 { if !IsDialogMessageW(h, &m).as_bool() { let _ = TranslateMessage(&m); DispatchMessageW(&m); } }
    }
    json!({ "ok": true })
}
