import XCTest

/** The whole app, by finger and eye, with an AI that reads from a script. */
@MainActor final class AppTests: XCTestCase {
    private var app: XCUIApplication!, server: Server!; nonisolated private let springboard = "com.apple.springboard"
    override func setUp() async throws { continueAfterFailure = false; server = try Server(); app = XCUIApplication(); app.launchEnvironment["SWOOP_FRESH"] = "1"; app.launchEnvironment["SWOOP_BEAT"] = "1"; app.launch() }
    override func tearDown() async throws { server.stop(); app.terminate() }

    private func see(_ name: String) { let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot()); a.name = name; a.lifetime = .keepAlways; add(a) }
    private func the(_ id: String) -> XCUIElement { app.descendants(matching: .any).matching(identifier: id).firstMatch }
    private func wait(_ e: XCUIElement, _ s: Double = 10, _ why: String = "", line: UInt = #line) { XCTAssert(e.waitForExistence(timeout: s), "\(why) \(e) is not there", line: line) }
    /** The phone's own question about a permission, if the test device still asks. */
    private func allow() { let b = XCUIApplication(bundleIdentifier: springboard).buttons; for t in ["Allow Full Access", "Allow", "OK", "Continue"] where b[t].exists { b[t].tap(); return } }
    /** A slow machine sometimes loses a tap: the field must really have the keyboard before something is typed. */
    private func type(_ t: String, _ e: XCUIElement) { for _ in 0..<5 { e.tap(); if (e.value(forKey: "hasKeyboardFocus") as? Bool) == true { break }; usleep(700_000) }; e.typeText(t) }
    private func begin(name: String = "Nova", key: String = "good-key", at: String = "v1") {
        wait(app.staticTexts["Hello. What do you want to call me?"]); let n = app.textFields["name"]; type(name, n); app.buttons["start"].tap(); wait(app.staticTexts["called"]); XCTAssertEqual(app.staticTexts["called"].label, name)
        if !app.buttons["choose"].waitForExistence(timeout: 3) { app.buttons["Settings"].tap(); the("ai").tap() } else { app.buttons["choose"].tap() } // where Apple's own model is there, it is already chosen
        let o = app.buttons["Another service"]; wait(o); o.tap(); let a = app.textFields["address"]; for _ in 0..<4 where !a.isHittable { app.swipeUp() }; type("http://127.0.0.1:\(server.port)/\(at)", a); let k = app.secureTextFields["key"]; type(key, k); app.buttons["use"].tap()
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
    /** What is written is sent, also when the app falls silent in this very moment: nothing else may come under the finger. */
    func testSendStaysInItsPlace() {
        begin(); home(); give("Tell me a long story", agree: true); answer("word12"); type("Are you there?", the("order")); let b = app.buttons["round-send"]; wait(b); let x = b.frame.midX; app.buttons["round-stop"].firstMatch.tap(); XCTAssert(app.buttons["round-stop"].waitForNonExistence(timeout: 5)); sleep(1)
        XCTAssertEqual(b.frame.midX, x, accuracy: 6, "it went to another place"); b.tap(); answer("You said: Are you there?")
    }
    /** Whoever has gone up with the finger to read stays there when the keyboard comes, and whoever is at the end stays at the end. */
    func testWhoReadsFurtherUpStaysThere() {
        begin(); home(); give("Tell me a long story", agree: true); answer("word250", 60); app.buttons["round-stop"].firstMatch.tap(); XCTAssert(app.buttons["round-stop"].waitForNonExistence(timeout: 5)); let order = app.staticTexts["mine"].firstMatch, more = app.buttons["answer-more"].firstMatch; func place(_ e: XCUIElement) -> Double { e.exists ? e.frame.midY : -1 }
        app.scrollViews.firstMatch.swipeUp(); sleep(1); the("order").tap(); _ = app.keyboards.firstMatch.waitForExistence(timeout: 10); sleep(1); let end = app.staticTexts.matching(identifier: "answer").firstMatch.frame.maxY, line = the("order").frame.minY; print("SCREEN: at the end, with a keyboard: the answer ends at \(end), the field begins at \(line), “more” \(place(more))"); XCTAssertLessThan(end, line, "the end went behind the field")
        let talk = app.scrollViews.firstMatch; talk.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.3)).press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.98))) /* down into the keyboard, as one puts it away */; XCTAssert(app.keyboards.firstMatch.waitForNonExistence(timeout: 5), "the finger did not put the keyboard away"); for _ in 0..<12 where !(order.exists && order.isHittable && place(order) > 150) { talk.swipeDown() }; sleep(1); let was = place(order); XCTAssert(order.isHittable); the("order").tap(); XCTAssert(app.keyboards.firstMatch.waitForExistence(timeout: 10)); sleep(1); print("SCREEN: further up: the order stood at \(was), with a keyboard at \(place(order))"); XCTAssert(order.exists && order.isHittable, "the reader was pulled down"); XCTAssertEqual(place(order), was, accuracy: 60); see("5 Reading further up")
    }
    /** Who leaves the page while the key is still tried must not be offered to save it as a password: from there it would go to the person's other devices. */
    func testTheKeyIsNoPassword() {
        begin(at: "slow/v1"); XCTAssert(app.buttons["Trying the key…"].waitForExistence(timeout: 3), "the key was not tried slowly"); home()
        XCTAssertFalse(app.buttons["Not Now"].waitForExistence(timeout: 12), "iOS offers to store the key as a password"); give("Are you there?", agree: true); answer("You said: Are you there?")
    }
    func testTheWholeWay() {
        app.terminate(); app.launchEnvironment["SWOOP_SLOWER"] = "6"; app.launch(); see("1 First start"); begin(key: "wrong-key"); wait(the("wrong")); XCTAssert(the("wrong").label.contains("does not accept the key")); see("2 Wrong key"); let k = app.secureTextFields["key"]; k.tap(); if let v = k.value as? String { k.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: v.count)) }; k.typeText("good-key"); app.buttons["use"].tap(); XCTAssert(the("wrong").waitForNonExistence(timeout: 8)); home(); XCTAssertFalse(app.buttons["Not Now"].waitForExistence(timeout: 4), "iOS offers to store the key as a password"); see("2 Ready")
        give("Put lunch with Lena into the calendar tomorrow at noon", agree: true); answer("It stands in the calendar: Lunch with Lena"); give("What is on tomorrow?"); answer("Tomorrow: Lunch with Lena"); see("6 Calendar")
        // three seconds before something goes that the order never named: stop
        give("Make room tomorrow"); wait(the("pause")); XCTAssert(the("pause").label.contains("Lunch with Lena")); see("7 Three seconds"); app.buttons["round-stop"].firstMatch.tap(); XCTAssert(the("pause").waitForNonExistence(timeout: 3)); sleep(18); give("What is on tomorrow?"); answer("Tomorrow: Lunch with Lena")
        XCTAssertEqual(app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'Deleted'")).count, 0, "it was deleted after the stop")
        // and once without a stop, with the real three seconds
        app.terminate(); app.launchEnvironment["SWOOP_SLOWER"] = "1"; app.launchEnvironment["SWOOP_FRESH"] = "0"; app.launch()
        give("Make room tomorrow"); wait(the("pause")); answer("Deleted: Lunch with Lena"); let s = server.took("calendar_delete") ?? 0; print("SCREEN: deleted \(s) s after the step came"); XCTAssertGreaterThanOrEqual(s, 3); XCTAssertLessThan(s, 8); see("8 Deleted")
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
    /** The biggest letters and a phone on its side: everything can still be reached. */
    func testBigLettersAndSideways() {
        app.terminate(); app.launchArguments += ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXL"]; app.launch(); wait(app.buttons["start"]); see("13 Big letters, start"); XCTAssert(app.buttons["start"].isHittable); app.buttons["start"].tap(); wait(the("order")); XCTAssertEqual(app.staticTexts["called"].label, "SwoopDive"); see("14 Big letters"); XCTAssert(the("order").isHittable && app.buttons["round-talk"].isHittable && app.buttons["Settings"].isHittable)
        XCUIDevice.shared.orientation = .landscapeLeft; sleep(1); see("15 Sideways"); XCTAssert(the("order").isHittable && app.buttons["round-talk"].isHittable); XCUIDevice.shared.orientation = .portrait
    }
}
