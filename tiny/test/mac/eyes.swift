// The eyes and the hands of the test on a Mac, and the small window to work in (`desk`). What was done to that window stands in a file, so nobody has to believe what SwoopDive says about it.
//   eyes desk <file> <x> <y> | windows [pid] | front | click <x> <y> | drag <x> <y> <x> <y> | key cmd+shift+space | type <text> | sign <pid> [press <item>] | close <pid> <title>
//   words <pid> <title> (what stands in that window, as a screen reader hears it) | press <pid> <title> <words> (the mouse on it) | lock on|off (the message macOS sends when the screen is locked; nothing is locked)
// It moves the mouse and presses keys, so it is only for a computer of the tests (tiny/test/mac-hands.js asks for that).
import AppKit
import ApplicationServices

let a = CommandLine.arguments; let what = a.count > 1 ? a[1] : ""
func say(_ x: Any) { print(String(data: try! JSONSerialization.data(withJSONObject: x, options: [.fragmentsAllowed, .sortedKeys]), encoding: .utf8)!) }
func rest(_ ms: UInt32) { usleep(ms * 1000) }
func num(_ i: Int) -> CGFloat { CGFloat(Double(a[i]) ?? 0) }

/// A file one can take with the mouse and drop somewhere else, as out of a Finder window.
final class Paper: NSView, NSDraggingSource {
  let file: URL; init(_ f: String) { file = URL(fileURLWithPath: f); super.init(frame: .zero) }
  required init?(coder: NSCoder) { nil }
  override func draw(_ r: NSRect) { NSColor.systemOrange.setFill(); bounds.fill() }
  func draggingSession(_: NSDraggingSession, sourceOperationMaskFor _: NSDraggingContext) -> NSDragOperation { [.copy, .generic, .link] }
  override func mouseDragged(with e: NSEvent) { let i = NSDraggingItem(pasteboardWriter: file as NSURL); i.setDraggingFrame(bounds, contents: NSWorkspace.shared.icon(forFile: file.path)); beginDraggingSession(with: [i], event: e, source: self) }
}

final class Desk: NSObject, NSApplicationDelegate, NSTextFieldDelegate {
  let out: String; var pressed = 0; var kept = ""; var log: [[Any]] = []; var ticked = false
  let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 440, height: 240), styleMask: [.titled, .closable], backing: .buffered, defer: false)
  let count = NSTextField(labelWithString: "Pressed 0 times"); let field = NSTextField(string: ""); let said = NSTextField(labelWithString: "Nothing kept yet"); var tick = NSButton()
  init(_ out: String) { self.out = out }
  func note(_ t: String) {
    log.append([Int(Date().timeIntervalSince1970 * 1000), t]); let v: [String: Any] = ["pressed": pressed, "field": field.stringValue, "kept": kept, "ticked": ticked, "paper": [num(3) + 385, num(4) + window.frame.height - 65], "log": log]
    try? JSONSerialization.data(withJSONObject: v).write(to: URL(fileURLWithPath: out), options: .atomic)
  }
  func applicationDidFinishLaunching(_: Notification) {
    let v = window.contentView!; func put(_ x: NSView, _ r: NSRect) { x.frame = r; v.addSubview(x) }
    put(NSButton(title: "Count up", target: self, action: #selector(up)), NSRect(x: 20, y: 190, width: 130, height: 32)); put(count, NSRect(x: 170, y: 194, width: 200, height: 20))
    put(NSTextField(labelWithString: "A word"), NSRect(x: 24, y: 160, width: 100, height: 18)); field.delegate = self; field.setAccessibilityLabel("A word"); put(field, NSRect(x: 24, y: 132, width: 300, height: 24))
    put(NSButton(title: "Keep it", target: self, action: #selector(keep)), NSRect(x: 20, y: 90, width: 130, height: 32)); put(said, NSRect(x: 170, y: 94, width: 240, height: 20))
    tick = NSButton(checkboxWithTitle: "Tick me", target: self, action: #selector(ticks)); put(tick, NSRect(x: 24, y: 50, width: 130, height: 24))
    if a.count > 5 { put(Paper(a[5]), NSRect(x: 360, y: 40, width: 50, height: 50)) }
    window.title = "SwoopDive test window"; let h = NSScreen.screens[0].frame.height; window.setFrameTopLeftPoint(NSPoint(x: num(3), y: h - num(4))); window.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true); note("start")
    // the keys for sound and music go to the system, not to a window: 0 louder, 1 quieter, 7 mute, 16 play or pause, 17 next, 18 previous
    let media = { (e: NSEvent) in if e.subtype.rawValue == 8, (e.data1 & 0xFF00) >> 8 == 0xA { self.note("media \((e.data1 & 0xFFFF0000) >> 16)") } }; NSEvent.addGlobalMonitorForEvents(matching: .systemDefined, handler: media); NSEvent.addLocalMonitorForEvents(matching: .systemDefined) { media($0); return $0 }
    Timer.scheduledTimer(withTimeInterval: 300, repeats: false) { _ in NSApp.terminate(nil) }
  }
  @objc func up() { pressed += 1; count.stringValue = "Pressed \(pressed) times"; note("press") }
  @objc func keep() { kept = field.stringValue; said.stringValue = "Kept: \(kept)"; note("keep") }
  @objc func ticks() { ticked = tick.state == .on; note("tick \(ticked)") }
  func controlTextDidChange(_: Notification) { note("field: \(field.stringValue)") }
}

func windows(_ pid: Int?) -> [[String: Any]] {
  let all = CGWindowListCopyWindowInfo([.optionAll, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? []
  return all.compactMap { w in
    let p = w[kCGWindowOwnerPID as String] as? Int ?? 0; if let pid, pid != p { return nil }; let b = w[kCGWindowBounds as String] as? [String: Double] ?? [:]
    return ["id": w[kCGWindowNumber as String] as? Int ?? 0, "pid": p, "app": w[kCGWindowOwnerName as String] as? String ?? "", "title": w[kCGWindowName as String] as? String ?? "", "layer": w[kCGWindowLayer as String] as? Int ?? 0, "seen": (w[kCGWindowIsOnscreen as String] as? Bool ?? false) && (w[kCGWindowAlpha as String] as? Double ?? 1) > 0, "at": [b["X"] ?? 0, b["Y"] ?? 0, b["Width"] ?? 0, b["Height"] ?? 0]]
  }
}
func mouse(_ t: CGEventType, _ p: CGPoint) { CGEvent(mouseEventSource: CGEventSource(stateID: .hidSystemState), mouseType: t, mouseCursorPosition: p, mouseButton: .left)?.post(tap: .cghidEventTap) }
let KEYS: [String: CGKeyCode] = ["return": 36, "tab": 48, "space": 49, "escape": 53, "a": 0, "q": 12, "w": 13, "comma": 43]
let MODS: [String: CGEventFlags] = ["cmd": .maskCommand, "shift": .maskShift, "alt": .maskAlternate, "ctrl": .maskControl]
func key(_ s: String) {
  var f: CGEventFlags = []; var code: CGKeyCode?; for k in s.split(separator: "+").map(String.init) { if let m = MODS[k] { f.insert(m) } else { code = KEYS[k] } }
  guard let code else { say(["failed": "no key \(s)"]); exit(1) }; for down in [true, false] { let e = CGEvent(keyboardEventSource: CGEventSource(stateID: .hidSystemState), virtualKey: code, keyDown: down); e?.flags = f; e?.post(tap: .cghidEventTap); rest(30) }
}
func type(_ s: String) { for c in s { let u = Array(String(c).utf16); for down in [true, false] { let e = CGEvent(keyboardEventSource: CGEventSource(stateID: .hidSystemState), virtualKey: 0, keyDown: down); e?.flags = []; e?.keyboardSetUnicodeString(stringLength: u.count, unicodeString: u); e?.post(tap: .cghidEventTap); rest(6) } } }
func of(_ e: AXUIElement, _ k: String) -> AnyObject? { var v: AnyObject?; return AXUIElementCopyAttributeValue(e, k as CFString, &v) == .success ? v : nil }
func kids(_ e: AXUIElement) -> [AXUIElement] { of(e, kAXChildrenAttribute) as? [AXUIElement] ?? [] }
func name(_ e: AXUIElement) -> String { of(e, kAXTitleAttribute) as? String ?? "" }

func at(_ e: AXUIElement) -> CGRect { var r = CGRect.zero; if let p = of(e, kAXPositionAttribute) { AXValueGetValue(p as! AXValue, .cgPoint, &r.origin) }; if let s = of(e, kAXSizeAttribute) { AXValueGetValue(s as! AXValue, .cgSize, &r.size) }; return r }
func click(_ p: CGPoint) { mouse(.mouseMoved, p); rest(80); mouse(.leftMouseDown, p); rest(60); mouse(.leftMouseUp, p) }

/// The sign in the menu bar: it is clicked with the mouse, the lines of the menu below it are read off the screen from top to bottom, and one of them is clicked or the menu is closed again.
func sign(_ pid: pid_t, _ choose: String?) {
  let app = AXUIElementCreateApplication(pid); guard let bar = of(app, "AXExtrasMenuBar"), let item = kids(bar as! AXUIElement).first else { say(["failed": "no sign in the menu bar", "trusted": AXIsProcessTrusted()]); exit(1) }
  // the bar and the note at the top lie as high as a menu does, so the menu is the one that was not there before the click
  let high = { windows(Int(pid)).filter { ($0["layer"] as? Int ?? 0) >= 101 && ($0["seen"] as? Bool ?? false) } }; let before = Set(high().compactMap { $0["id"] as? Int })
  let r = at(item); click(CGPoint(x: r.midX, y: r.midY)); var menu: [String: Any]?; for _ in 0..<50 { rest(100); menu = high().first { !before.contains($0["id"] as? Int ?? 0) }; if menu != nil { break } }; rest(500); guard let menu, let m = menu["at"] as? [Double] else { key("escape"); say(["failed": "no menu came", "sign": [r.minX, r.minY, r.width, r.height], "windows": windows(Int(pid))]); exit(1) }
  var lines: [(String, CGRect)] = []; var y = m[1] + 6; while y < m[1] + m[3] { var e: AXUIElement?; if AXUIElementCopyElementAtPosition(AXUIElementCreateSystemWide(), Float(m[0] + m[2] / 2), Float(y), &e) == .success, let e, of(e, kAXRoleAttribute) as? String == kAXMenuItemRole, lines.last?.1 != at(e) { lines.append((name(e), at(e))) }; y += 6 }
  let names = lines.map(\.0); if let choose { guard let l = lines.first(where: { $0.0.hasPrefix(choose) }) else { key("escape"); say(["failed": "no line \(choose)", "lines": names]); exit(1) }; click(CGPoint(x: l.1.midX, y: l.1.midY)) } else { key("escape") }
  say(["lines": names, "sign": [r.minX, r.minY, r.width, r.height], "beside": before.count])
}

/// The window with this title, and all that stands in it with words: what kind, which words, where.
func inside(_ pid: pid_t, _ title: String) -> [(String, String, CGRect, String)] {
  let app = AXUIElementCreateApplication(pid); guard let w = (of(app, kAXWindowsAttribute) as? [AXUIElement] ?? []).first(where: { name($0) == title }) else { return [] }; var all: [(String, String, CGRect, String)] = []; var left = 4000
  func go(_ e: AXUIElement) { left -= 1; if left < 0 { return }; let v = of(e, kAXValueAttribute); let words = [name(e), of(e, kAXDescriptionAttribute) as? String ?? "", v as? String ?? ""].first { !$0.isEmpty } ?? ""; if !words.isEmpty { all.append((of(e, kAXRoleAttribute) as? String ?? "", words, at(e), (v as? NSNumber)?.stringValue ?? "")) }; for k in kids(e) { go(k) } }
  go(w); return all
}

switch what {
case "desk": let app = NSApplication.shared; app.setActivationPolicy(.regular); let d = Desk(a[2]); app.delegate = d; app.run()
case "windows": say(windows(a.count > 2 ? Int(a[2]) : nil))
case "front": let f = NSWorkspace.shared.frontmostApplication; say(["pid": Int(f?.processIdentifier ?? 0), "app": f?.localizedName ?? ""])
case "click": click(CGPoint(x: num(2), y: num(3))); rest(60); say(["ok": true])
case "drag":
  let from = CGPoint(x: num(2), y: num(3)); let to = CGPoint(x: num(4), y: num(5)); mouse(.mouseMoved, from); rest(80); mouse(.leftMouseDown, from); rest(200)
  for i in 1...30 { let k = CGFloat(i) / 30; mouse(.leftMouseDragged, CGPoint(x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k)); rest(25) }; rest(400); mouse(.leftMouseUp, to); rest(80); say(["ok": true])
case "key": key(a[2]); say(["ok": true])
case "type": type(a[2]); say(["ok": true])
case "words": say(inside(pid_t(a[2]) ?? 0, a[3]).map { [$0.0, $0.1, [$0.2.minX, $0.2.minY, $0.2.width, $0.2.height], $0.3] as [Any] })
case "press":
  let all = inside(pid_t(a[2]) ?? 0, a[3]); guard let e = all.first(where: { $0.1.trimmingCharacters(in: .whitespaces).hasPrefix(a[4]) && $0.2.width > 1 && $0.2.height > 1 && $0.0 != "AXStaticText" }) ?? all.first(where: { $0.1.trimmingCharacters(in: .whitespaces).hasPrefix(a[4]) && $0.2.width > 1 }) else { say(["failed": "nothing is called \(a[4])", "there": all.map(\.1)] as [String: Any]); exit(1) }
  click(CGPoint(x: e.2.midX, y: e.2.midY)); say(["ok": true, "kind": e.0, "at": [e.2.minX, e.2.minY, e.2.width, e.2.height]] as [String: Any])
case "lock": DistributedNotificationCenter.default().postNotificationName(Notification.Name(a[2] == "on" ? "com.apple.screenIsLocked" : "com.apple.screenIsUnlocked"), object: nil, userInfo: nil, deliverImmediately: true); rest(200); say(["ok": true])
case "sign": sign(pid_t(a[2]) ?? 0, a.count > 4 ? a[4] : nil)
case "close":
  let all = of(AXUIElementCreateApplication(pid_t(a[2]) ?? 0), kAXWindowsAttribute) as? [AXUIElement] ?? []; guard let w = all.first(where: { name($0) == a[3] }), let b = of(w, kAXCloseButtonAttribute) else { say(["failed": "no such window with a button to close it", "there": all.map(name), "trusted": AXIsProcessTrusted()]); exit(1) }
  AXUIElementPerformAction(b as! AXUIElement, kAXPressAction as CFString); say(["ok": true])
default: say(["failed": "what is \(what)?"]); exit(2)
}
