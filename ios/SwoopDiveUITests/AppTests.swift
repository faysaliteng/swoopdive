import XCTest

/** The whole app, by finger and eye, with an AI that reads from a script. */
@MainActor final class AppTests: XCTestCase {
    private var app: XCUIApplication!, server: Server!; nonisolated private let springboard = "com.apple.springboard"
    override func setUp() async throws { continueAfterFailure = false; server = try Server(); app = XCUIApplication(); app.launchEnvironment["SWOOP_FRESH"] = "1"; app.launch() }
    override func tearDown() async throws { server.stop(); app.terminate() }

    private func see(_ name: String) { let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot()); a.name = name; a.lifetime = .keepAlways; add(a) }
    private func the(_ id: String) -> XCUIElement { app.descendants(matching: .any).matching(identifier: id).firstMatch }
    private func wait(_ e: XCUIElement, _ s: Double = 10, _ why: String = "", line: UInt = #line) { XCTAssert(e.waitForExistence(timeout: s), "\(why) \(e) is not there", line: line) }
    /** The phone's own question about a permission, if the test device still asks. */
    private func allow() { let b = XCUIApplication(bundleIdentifier: springboard).buttons; for t in ["Allow Full Access", "Allow", "OK", "Continue"] where b[t].exists { b[t].tap(); return } }
    /** A slow machine sometimes loses a tap: the field must really have the keyboard before something is typed. */
    private func type(_ t: String, _ e: XCUIElement) { for _ in 0..<5 { e.tap(); if (e.value(forKey: "hasKeyboardFocus") as? Bool) == true { break }; usleep(700_000) }; e.typeText(t) }
    private func begin(name: String = "Nova", key: String = "good-key") {
        wait(app.staticTexts["Hello. What do you want to call me?"]); let n = app.textFields["name"]; type(name, n); app.buttons["start"].tap(); wait(app.staticTexts["called"]); XCTAssertEqual(app.staticTexts["called"].label, name)
        if !app.buttons["choose"].waitForExistence(timeout: 3) { app.buttons["Settings"].tap(); the("ai").tap() } else { app.buttons["choose"].tap() } // where Apple's own model is there, it is already chosen
        let o = app.buttons["Another service"]; wait(o); o.tap(); let a = app.textFields["address"]; for _ in 0..<4 where !a.isHittable { app.swipeUp() }; type("http://127.0.0.1:\(server.port)/v1", a); let k = app.secureTextFields["key"]; type(key, k); app.buttons["use"].tap()
    }
    private func home() { let d = app.buttons["Done"]; if d.waitForExistence(timeout: 2) { d.tap() } else if app.navigationBars.buttons.firstMatch.exists { app.navigationBars.buttons.firstMatch.tap(); if d.waitForExistence(timeout: 2) { d.tap() } } }
    private func give(_ order: String, agree: Bool = false) { let f = the("order"); wait(f); type(order, f); app.buttons["round-send"].tap(); if agree { let b = app.alerts.buttons["Agree"]; wait(b); see("3 Agree"); b.tap() } }
    private func answer(_ part: String, _ s: Double = 15, line: UInt = #line) { let e = app.staticTexts.matching(NSPredicate(format: "identifier == 'answer' AND label CONTAINS %@", part)).firstMatch; let end = Date().addingTimeInterval(s); while !e.exists, Date() < end { allow(); _ = e.waitForExistence(timeout: 1) }; if !e.exists { see("missing answer") }; XCTAssert(e.exists, "no answer with “\(part)”; there is: \(app.staticTexts.matching(identifier: "answer").allElementsBoundByIndex.map(\.label)) \(the("notice").exists ? the("notice").label : "")", line: line) }

    /** The hardest first: stop, in the middle of a long answer that is also read aloud. */
    func testStopEndsEverything() {
        begin(); home(); give("Tell me a long story", agree: true); answer("word12"); see("4 Long answer"); let t0 = Date(); app.buttons["round-stop"].firstMatch.tap(); let at = server.words
        XCTAssert(app.buttons["round-stop"].waitForNonExistence(timeout: 2)); print("STOP: shown after \(Date().timeIntervalSince(t0)) s of the test's own clock")
        sleep(2); let later = server.words; XCTAssertLessThan(later - at, 15, "the service went on sending"); let text = app.staticTexts.matching(identifier: "answer").firstMatch.label; sleep(1); XCTAssertEqual(app.staticTexts.matching(identifier: "answer").firstMatch.label, text); XCTAssertEqual(server.questions.count, 1, "it went on by itself"); see("5 Stopped")
        give("Are you there?"); answer("You said: Are you there?")
    }
    func testTheWholeWay() {
        app.terminate(); app.launchEnvironment["SWOOP_SLOWER"] = "6"; app.launch(); see("1 First start"); begin(key: "wrong-key"); wait(the("wrong")); XCTAssert(the("wrong").label.contains("does not accept the key")); see("2 Wrong key"); let k = app.secureTextFields["key"]; k.tap(); if let v = k.value as? String { k.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: v.count)) }; k.typeText("good-key"); app.buttons["use"].tap(); XCTAssert(the("wrong").waitForNonExistence(timeout: 8)); home(); XCTAssertFalse(app.buttons["Not Now"].waitForExistence(timeout: 4), "iOS offers to store the key as a password"); see("2 Ready")
        give("Put lunch with Lena into the calendar tomorrow at noon", agree: true); answer("It stands in the calendar: Lunch with Lena"); give("What is on tomorrow?"); answer("Tomorrow: Lunch with Lena"); see("6 Calendar")
        // three seconds before something goes that the order never named: stop
        give("Make room tomorrow"); wait(the("pause")); XCTAssert(the("pause").label.contains("Lunch with Lena")); see("7 Three seconds"); app.buttons["round-stop"].firstMatch.tap(); XCTAssert(the("pause").waitForNonExistence(timeout: 3)); sleep(18); give("What is on tomorrow?"); answer("Tomorrow: Lunch with Lena")
        XCTAssertEqual(app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'Deleted'")).count, 0, "it was deleted after the stop")
        // and once without a stop, with the real three seconds
        app.terminate(); app.launchEnvironment["SWOOP_SLOWER"] = "1"; app.launchEnvironment["SWOOP_FRESH"] = "0"; app.launch()
        give("Make room tomorrow"); wait(the("pause")); let t = Date(); answer("Deleted: Lunch with Lena"); let s = Date().timeIntervalSince(t); XCTAssertLessThan(s, 8) /* that it is three seconds and not less is measured in StopTests */; see("8 Deleted")
    }
    func testTruthNameAndMemory() {
        begin(); home(); give("Write to Ana that I am late", agree: true); answer("not set up to send a message"); give("Open Spotify"); answer("could not be opened"); see("9 Honest"); give("Wake me tomorrow at seven"); answer("Alarms:", 25); print("ALARM: \(app.staticTexts.matching(NSPredicate(format: "identifier == 'answer' AND label BEGINSWITH 'Alarms:'")).firstMatch.label)"); if #unavailable(iOS 27) { answer("Get up [id A") }; see("9 Alarm"); give("Remind me tomorrow evening to water the plants"); answer("Water the plants", 25) // no message, no such app on the test device: it says so
        give("From now on you are called Mira"); answer("From now on I am called Mira"); XCTAssertEqual(app.staticTexts["called"].label, "Mira"); give("Remember that I drink my coffee black"); answer("Remembered")
        app.terminate(); app.launchEnvironment["SWOOP_FRESH"] = "0"; app.launch(); wait(app.staticTexts["called"], 10, "the first page came again"); XCTAssertEqual(app.staticTexts["called"].label, "Mira")
        give("Are you there?"); answer("You said: Are you there?"); let system = ((server.questions.last?["messages"] as? [[String: Any]])?.first?["content"] as? String) ?? ""; XCTAssert(system.contains("Drinks coffee black") && system.contains("You are Mira"))
        app.buttons["Talks"].tap(); wait(app.staticTexts["Write to Ana that I am late"]); see("10 Talks"); app.staticTexts["Write to Ana that I am late"].tap(); answer("Remembered"); app.buttons["Settings"].tap(); wait(app.navigationBars["Settings"]); see("11 Settings"); app.swipeUp(); see("12 Settings below")
    }
    /** Not agreed: nothing may leave the phone. */
    func testNothingIsSentWithoutAgreement() { begin(); home(); give("My secret is blue"); let b = app.alerts.buttons["Not now"]; wait(b); b.tap(); wait(the("notice")); XCTAssert(the("notice").label.contains("Nothing was sent")); sleep(1); XCTAssert(server.questions.isEmpty) }
    /** Only on the try branch: iOS 27.2 refuses alarms without asking. Does the same code set one when the permission is switched on in Settings? Then it is the question that is missing, not our call. */
    func testZAlarmsAfterSettings() throws {
        guard #available(iOS 27, *) else { throw XCTSkip("only for iOS 27") }
        begin(); home(); give("Wake me tomorrow at seven", agree: true); answer("Alarms:", 25); func said() -> String { app.staticTexts.matching(NSPredicate(format: "identifier == 'answer' AND label BEGINSWITH 'Alarms:'")).allElementsBoundByIndex.last?.label ?? "" }; print("ALARM: before: \(said())")
        let s = XCUIApplication(bundleIdentifier: "com.apple.Preferences"); s.terminate(); s.launch(); sleep(2); func press(_ t: String) -> Bool { for _ in 0..<12 { let b = s.descendants(matching: .any).matching(NSPredicate(format: "label == %@ AND (elementType == 9 OR elementType == 75 OR elementType == 48)", t)).firstMatch; if b.exists, b.isHittable { b.tap(); sleep(1); return true }; s.swipeUp() }; return false }
        let a = press("Apps"), b = press("SwoopDive"); see("30 Settings of SwoopDive"); let all = s.switches.allElementsBoundByIndex.map { "\($0.label)=\($0.value ?? "")" }; print("ALARM: settings \(a) \(b) switches \(all)"); if !a || !b { print("ALARM: tree \(s.debugDescription.prefix(6000))") }
        let w = s.switches.matching(NSPredicate(format: "label CONTAINS[c] 'alarm'")).firstMatch; for _ in 0..<4 where !w.exists { s.swipeUp() }; guard w.exists else { print("ALARM: no switch for alarms"); return }
        if (w.value as? String) != "1" { w.switches.firstMatch.exists ? w.switches.firstMatch.tap() : w.tap(); sleep(1); if (w.value as? String) != "1" { w.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.5)).tap(); sleep(1) } }; print("ALARM: the switch is \(w.value ?? "")"); see("31 Alarms switched on")
        app.activate(); wait(the("order")); give("Wake me tomorrow at seven"); sleep(8); print("ALARM: after: \(said())"); see("32 Alarm after Settings")
    }
    /** The biggest letters and a phone on its side: everything can still be reached. */
    func testBigLettersAndSideways() {
        app.terminate(); app.launchArguments += ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXL"]; app.launch(); wait(app.buttons["start"]); see("13 Big letters, start"); XCTAssert(app.buttons["start"].isHittable); app.buttons["start"].tap(); wait(the("order")); XCTAssertEqual(app.staticTexts["called"].label, "SwoopDive"); see("14 Big letters"); XCTAssert(the("order").isHittable && app.buttons["round-talk"].isHittable && app.buttons["Settings"].isHittable)
        XCUIDevice.shared.orientation = .landscapeLeft; sleep(1); see("15 Sideways"); XCTAssert(the("order").isHittable && app.buttons["round-talk"].isHittable); XCUIDevice.shared.orientation = .portrait
    }
}
