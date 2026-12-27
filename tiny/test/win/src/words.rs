//! What stands in the windows of a program, in words, as a screen reader gets it: for a line in a log where a picture cannot be looked at.
use serde_json::{json, Value};
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED};
use windows::Win32::UI::Accessibility::*;
use windows::Win32::Foundation::HWND;

/// Texts and fields of every visible window of this program. A web view builds its tree only when somebody asks for it, so an empty answer is asked again for up to three seconds; one that broke off as well, because the page drew itself anew meanwhile.
pub fn of(pid: u32) -> Value {
    let windows: Vec<Value> = crate::look::windows(&[pid]).as_array().cloned().unwrap_or_default().into_iter().filter(|w| w["visible"] == true).collect();
    let ask = || -> windows::core::Result<Vec<Value>> {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED); let a: IUIAutomation = CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER)?; let every = a.ControlViewCondition()?;
            Ok(windows.iter().map(|w| {
                let words = (|| -> windows::core::Result<Vec<String>> {
                    let all = a.ElementFromHandle(HWND(w["h"].as_u64().unwrap_or(0) as usize as *mut _))?.FindAll(TreeScope_Descendants, &every)?; let mut out: Vec<String> = vec![];
                    for i in 0..all.Length()?.min(400) {
                        let e = all.GetElement(i)?; let kind = e.CurrentControlType()?; let name = e.CurrentName().map(|n| n.to_string()).unwrap_or_default();
                        let value = if kind == UIA_EditControlTypeId { e.GetCurrentPatternAs::<IUIAutomationValuePattern>(UIA_ValuePatternId).and_then(|p| p.CurrentValue()).map(|v| v.to_string()).unwrap_or_default() } else { String::new() };
                        let word = if kind == UIA_EditControlTypeId { format!("[{name}: {value}]") } else if kind == UIA_TextControlTypeId || kind == UIA_ButtonControlTypeId { name } else { continue };
                        if !word.trim().is_empty() && out.last() != Some(&word) { out.push(word); }
                    }
                    Ok(out)
                })();
                json!({ "window": w["title"], "whole": words.is_ok(), "words": words.unwrap_or_else(|e| vec![format!("cannot be read: {e}")]) })
            }).collect())
        }
    };
    let end = std::time::Instant::now() + std::time::Duration::from_secs(3);
    loop { let v = ask(); let some = matches!(&v, Ok(l) if l.iter().all(|w| w["whole"] == true && w["words"].as_array().is_some_and(|x| !x.is_empty()))); if some || std::time::Instant::now() > end { return match v { Ok(l) => Value::Array(l), Err(e) => json!([{ "failed": e.to_string() }]) }; } std::thread::sleep(std::time::Duration::from_millis(250)); }
}

/// A control by the words on it, in a visible window of this program: brought into view and clicked with the mouse, as a person does it. A web view needs a moment until it says what is there, so it is looked for up to three seconds.
pub fn press(pid: u32, name: &str) -> Value {
    let kinds = [UIA_ButtonControlTypeId, UIA_HyperlinkControlTypeId, UIA_TabItemControlTypeId, UIA_ListItemControlTypeId, UIA_CheckBoxControlTypeId, UIA_EditControlTypeId];
    let find = |there: &mut Vec<String>| -> windows::core::Result<Option<Value>> {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED); let a: IUIAutomation = CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER)?; let every = a.ControlViewCondition()?; there.clear();
            for w in crate::look::windows(&[pid]).as_array().cloned().unwrap_or_default().into_iter().filter(|w| w["visible"] == true && w["small"] != true) { // a window made small lies far outside the screen, and so would the click
                let Ok(all) = a.ElementFromHandle(HWND(w["h"].as_u64().unwrap_or(0) as usize as *mut _)).and_then(|e| e.FindAll(TreeScope_Descendants, &every)) else { continue };
                for i in 0..all.Length()? {
                    let e = all.GetElement(i)?; let Ok(kind) = e.CurrentControlType() else { continue }; if !kinds.contains(&kind) { continue } let said = e.CurrentName().map(|n| n.to_string()).unwrap_or_default(); if said.trim() != name { if !said.trim().is_empty() { there.push(said); } continue }
                    if let Ok(p) = e.GetCurrentPatternAs::<IUIAutomationScrollItemPattern>(UIA_ScrollItemPatternId) { let _ = p.ScrollIntoView(); std::thread::sleep(std::time::Duration::from_millis(300)); }
                    let r = e.CurrentBoundingRectangle()?; if r.right - r.left < 4 || r.bottom - r.top < 4 || !e.CurrentIsEnabled()?.as_bool() { there.push(format!("{said} (cannot be pressed)")); continue }
                    let (x, y) = ((r.left + r.right) / 2, (r.top + r.bottom) / 2); let below = crate::look::at(x, y); if below["pid"] != w["pid"] || (below["title"] == "SwoopDive bar" && w["title"] != "SwoopDive bar") { there.push(format!("{said} (something else lies over it at {x}, {y}: {} {})", below["title"], below["class"])); continue } crate::hand::click(x, y, ""); return Ok(Some(json!({ "ok": true, "at": [x, y], "window": w["title"], "lies there": below["title"] })));
                }
            }
            Ok(None)
        }
    };
    let end = std::time::Instant::now() + std::time::Duration::from_secs(3); let mut there: Vec<String> = vec![];
    loop { let v = find(&mut there); if let Ok(Some(v)) = v { return v; } if std::time::Instant::now() > end { return json!({ "ok": false, "why": v.err().map(|e| e.to_string()), "there": there }); } std::thread::sleep(std::time::Duration::from_millis(250)); }
}
