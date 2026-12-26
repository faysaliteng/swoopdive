//! The screens, and the two settings of them that change where things stand: the size and how many pixels a point has.
use serde_json::{json, Value};
use windows::Win32::Devices::Display::*;
use windows::Win32::Foundation::{LPARAM, RECT};
use windows::Win32::Graphics::Gdi::*;
use windows::Win32::UI::HiDpi::{GetDpiForMonitor, MDT_EFFECTIVE_DPI};
use windows::core::BOOL;

pub fn all() -> Value {
    extern "system" fn one(m: HMONITOR, _: HDC, _: *mut RECT, l: LPARAM) -> BOOL { unsafe { (*(l.0 as *mut Vec<HMONITOR>)).push(m); } BOOL(1) }
    let mut l: Vec<HMONITOR> = vec![]; let _ = unsafe { EnumDisplayMonitors(None, None, Some(one), LPARAM(&mut l as *mut _ as isize)) };
    Value::Array(l.into_iter().map(|m| unsafe { let mut i = MONITORINFO { cbSize: std::mem::size_of::<MONITORINFO>() as u32, ..Default::default() }; let _ = GetMonitorInfoW(m, &mut i); let (mut x, mut y) = (0, 0); let _ = GetDpiForMonitor(m, MDT_EFFECTIVE_DPI, &mut x, &mut y); let r = |r: RECT| json!([r.left, r.top, r.right - r.left, r.bottom - r.top]); json!({ "at": r(i.rcMonitor), "work": r(i.rcWork), "first": i.dwFlags & 1 == 1, "dpi": x }) }).collect())
}
pub fn size(w: i32, h: i32) -> Value {
    unsafe {
        let mut can = vec![]; let mut d = DEVMODEW { dmSize: std::mem::size_of::<DEVMODEW>() as u16, ..Default::default() }; let mut i = 0; while EnumDisplaySettingsW(None, ENUM_DISPLAY_SETTINGS_MODE(i), &mut d).as_bool() { let s = json!([d.dmPelsWidth, d.dmPelsHeight]); if !can.contains(&s) { can.push(s); } i += 1; }
        if w == 0 { return json!({ "can": can }); } let _ = EnumDisplaySettingsW(None, ENUM_CURRENT_SETTINGS, &mut d); d.dmPelsWidth = w as u32; d.dmPelsHeight = h as u32; d.dmFields = DM_PELSWIDTH | DM_PELSHEIGHT; let r = ChangeDisplaySettingsW(Some(&d), CDS_TYPE(0)); json!({ "ok": r == DISP_CHANGE_SUCCESSFUL, "code": r.0, "can": can, "screens": all() })
    }
}
/// What the page "Display" of Windows' settings does; the two questions have no name in Microsoft's lists, only numbers (-3 and -4).
pub fn scale(percent: i32) -> Value {
    const STEPS: [i32; 12] = [100, 125, 150, 175, 200, 225, 250, 300, 350, 400, 450, 500];
    #[repr(C)] struct Get { header: DISPLAYCONFIG_DEVICE_INFO_HEADER, min: i32, now: i32, max: i32 } #[repr(C)] struct Set { header: DISPLAYCONFIG_DEVICE_INFO_HEADER, to: i32 }
    unsafe {
        let (mut p, mut m) = (0u32, 0u32); let r = GetDisplayConfigBufferSizes(QDC_ONLY_ACTIVE_PATHS, &mut p, &mut m); if r.is_err() { return json!({ "ok": false, "why": format!("{r:?}") }); }
        let mut paths = vec![DISPLAYCONFIG_PATH_INFO::default(); p as usize]; let mut modes = vec![DISPLAYCONFIG_MODE_INFO::default(); m as usize]; let r = QueryDisplayConfig(QDC_ONLY_ACTIVE_PATHS, &mut p, paths.as_mut_ptr(), &mut m, modes.as_mut_ptr(), None); if r.is_err() || p == 0 { return json!({ "ok": false, "why": format!("{r:?}, {p} ways") }); }
        let s = paths[0].sourceInfo; let head = |kind: i32, size: usize| DISPLAYCONFIG_DEVICE_INFO_HEADER { r#type: DISPLAYCONFIG_DEVICE_INFO_TYPE(kind), size: size as u32, adapterId: s.adapterId, id: s.id }; let mut g = Get { header: head(-3, std::mem::size_of::<Get>()), min: 0, now: 0, max: 0 }; let r = DisplayConfigGetDeviceInfo(&mut g.header); if r != 0 { return json!({ "ok": false, "why": format!("get {r}") }); }
        let first = -g.min; let at = |i: i32| STEPS.get((first + i) as usize).copied(); let was = at(g.now); let can: Vec<_> = (g.min..=g.max).filter_map(at).collect(); if percent == 0 { return json!({ "ok": true, "now": was, "can": can }); }
        let Some(i) = STEPS.iter().position(|x| *x == percent) else { return json!({ "ok": false, "why": "no such step" }) }; let to = Set { header: head(-4, std::mem::size_of::<Set>()), to: i as i32 - first }; let r = DisplayConfigSetDeviceInfo(&to.header); std::thread::sleep(std::time::Duration::from_millis(800)); json!({ "ok": r == 0, "code": r, "was": was, "can": can, "screens": all() })
    }
}
