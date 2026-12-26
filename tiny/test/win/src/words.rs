//! What stands in the windows of a program, in words, as a screen reader gets it: for a line in a log where a picture cannot be looked at.
use serde_json::{json, Value};
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED};
use windows::Win32::UI::Accessibility::*;
use windows::Win32::Foundation::HWND;

/// Texts and fields of every visible window of this program. A web view builds its tree only when somebody asks for it, so an empty answer is asked again for up to three seconds.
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
                json!({ "window": w["title"], "words": words.unwrap_or_else(|e| vec![format!("cannot be read: {e}")]) })
            }).collect())
        }
    };
    let end = std::time::Instant::now() + std::time::Duration::from_secs(3);
    loop { let v = ask(); let some = matches!(&v, Ok(l) if l.iter().all(|w| w["words"].as_array().is_some_and(|x| !x.is_empty()))); if some || std::time::Instant::now() > end { return match v { Ok(l) => Value::Array(l), Err(e) => json!([{ "failed": e.to_string() }]) }; } std::thread::sleep(std::time::Duration::from_millis(250)); }
}
