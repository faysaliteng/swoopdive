import XCTest

/** The whole app, by finger and eye, with an AI that reads from a script. */
@MainActor final class AppTests: XCTestCase {
    private var app: XCUIApplication!, server: Server!; nonisolated private let springboard = "com.apple.springboard"
    override func setUp() async throws { continueAfterFailure = false; server = try Server(); app = XCUIApplication(); app.launchEnvironment["SWOOP_FRESH"] = "1"; app.launchEnvironment["SWOOP_BEAT"] = "1"; app.launchEnvironment["SWOOP_REPORT"] = "http://127.0.0.1:\(server.port)/report"; app.launch() }
    override func tearDown() async throws { server.stop(); app.terminate() }

    private func see(_ name: String) { let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot()); a.name = name; a.lifetime = .keepAlways; add(a) }
    private func the(_ id: String) -> XCUIElement { app.descendants(matching: .any).matching(identifier: id).firstMatch }
    private func wait(_ e: XCUIElement, _ s: Double = 10, _ why: String = "", line: UInt = #line) { XCTAssert(e.waitForExistence(timeout: s), "\(why) \(e) is not there", line: line) }
    /** The phone's own question about a permission, if the test device still asks. */
    private func allow() { let b = XCUIApplication(bundleIdentifier: springboard).buttons; for t in ["Allow Full Access", "Allow", "OK", "Continue"] where b[t].exists { b[t].firstMatch.tap(); return }; _ = contacts() }
    /** iOS asks a second time about the contacts: all of them, or only some. This page comes when it likes, and where it lives differs, so it is looked for in both places. */
    private func contacts(only name: String? = nil) -> Bool {
        for place in [XCUIApplication(bundleIdentifier: springboard), app!] {
            func first(_ f: String) -> XCUIElement { place.buttons.matching(NSPredicate(format: f)).firstMatch }; let all = first("label BEGINSWITH 'Share All'"); guard all.exists else { continue }; print("QUESTION: then \(all.label), \(place === app ? "in the app" : "on the phone's own screen")"); guard let name else { all.tap(); _ = all.waitForNonExistence(timeout: 5); return true }
            first("label BEGINSWITH 'Select'").tap(); let c = place.staticTexts[name].firstMatch; guard c.waitForExistence(timeout: 15) else { print("LIMITED: \(place.debugDescription)"); XCTFail("\(name) is not there to choose"); return true }; c.tap(); see("50 One contact chosen")
            for _ in 0..<5 where !app.staticTexts["called"].exists { let b = first("label IN {'Continue', 'Done', 'Select', 'Add', 'OK'} OR label BEGINSWITH 'Share 1' OR label BEGINSWITH 'Allow'"); if b.waitForExistence(timeout: 3), b.isEnabled { print("LIMITED: then “\(b.label)”"); b.tap(); sleep(2); see("50 After that") } }; return true
        }
        return false
    }
    /** As a finger does it. A link in a web page is sometimes said to be out of reach for a while although it is plain to see; how long, or that it stays so, is printed, and then the finger simply lands there. */
    private func press(_ e: XCUIElement, line: UInt = #line) { let t0 = Date(); while !e.isHittable, Date().timeIntervalSince(t0) < 6 { usleep(300_000) }; let s = Date().timeIntervalSince(t0); if e.isHittable { if s > 0.5 { print("WEB: line \(line): to be reached after \(s) s") }; e.tap() } else { print("WEB: line \(line): not to be reached by its name: \(e.debugDescription.prefix(300))"); e.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap() } }
    /** A slow machine sometimes loses a tap: the field must really have the keyboard before something is typed. */
    private func type(_ t: String, _ e: XCUIElement) { for _ in 0..<5 { e.tap(); if (e.value(forKey: "hasKeyboardFocus") as? Bool) == true { break }; usleep(700_000) }; e.typeText(t) }
    /** The page with the questions: Continue, and then each of Apple's own questions is answered as the test wants it. Returns what was asked, in that order. */
    @discardableResult private func doors(_ yes: (String) -> Bool = { _ in true }, stopAfter: Int = 99, only name: String? = nil) -> [String] {
        let board = XCUIApplication(bundleIdentifier: springboard), go = app.buttons["continue"]; var asked: [String] = []
        /** One question of Apple's that stands there now. False: there is none, or it is left open. */
        func one() -> Bool {
            let a = board.alerts.firstMatch; guard a.exists else { return contacts(only: name) }; let t = a.label, l = a.buttons.allElementsBoundByIndex.map(\.label); asked.append(t); print("QUESTION: \(t) \(l)"); if asked.count == stopAfter { return false }
            let no = l.first { $0.hasPrefix("Don") || $0.hasPrefix("Not") }, b = yes(t) ? ["Allow Full Access", "Allow", "OK", "Continue"].first(where: l.contains) : no; guard let b else { XCTFail("no button for \(t): \(l)"); return false }
            a.buttons[b].firstMatch.tap(); _ = board.alerts[t].firstMatch.waitForNonExistence(timeout: 5); return true // iOS 27 has each button in its tree twice
        }
        wait(go, 10, "the page with the questions"); while asked.count < stopAfter, one() {} // the question of an app that was closed still stands there, and its answer counts
        XCTAssert(go.isHittable); go.tap(); let end = Date().addingTimeInterval(90); while Date() < end, asked.count < stopAfter { if !one() { if app.staticTexts["called"].exists { break }; _ = board.alerts.firstMatch.waitForExistence(timeout: 1) } }
        return asked
    }
    private func forgetAnswers() { app.terminate(); for r: XCUIProtectedResource in [.microphone, .calendar, .reminders, .contacts] { app.resetAuthorizationStatus(for: r) } }
    private func begin(name: String = "Nova", key: String = "good-key", at: String = "v1") {
        wait(app.staticTexts["Hello. What do you want to call me?"]); let n = app.textFields["name"]; type(name, n); app.buttons["start"].tap(); doors(); wait(app.staticTexts["called"]); XCTAssertEqual(app.staticTexts["called"].label, name); service(key: key, at: at)
    }
    /** The made-up AI on this machine is chosen and its key tried. */
    private func service(key: String = "good-key", at: String = "v1") {
        if !app.buttons["choose"].waitForExistence(timeout: 3) { app.buttons["Settings"].tap(); the("ai").tap() } else { app.buttons["choose"].tap() } // where Apple's own model is there, it is already chosen
        let o = app.buttons["Another service"]; wait(o); o.tap(); let a = app.textFields["address"]; for _ in 0..<4 where !a.isHittable { app.swipeUp() }; type("http://127.0.0.1:\(server.port)/\(at)", a); let k = app.secureTextFields["key"]; type(key, k); app.buttons["use"].tap()
    }
    private func demo() { if app.buttons["try-demo"].waitForExistence(timeout: 3) { app.buttons["try-demo"].tap() } else { app.buttons["Settings"].tap(); the("ai").tap(); let d = app.buttons["Demo, without an AI"]; for _ in 0..<4 where !d.isHittable { app.swipeUp() }; d.tap(); app.buttons["use-demo"].tap(); home() } } // where Apple's model is there, it comes first
    /** The answer to a question. While the browser is open, the talk with the same question lies behind it; the finger reaches only the one in front. */
    private func say(_ b: String, line: UInt = #line) { let all = app.buttons.matching(identifier: b), end = Date().addingTimeInterval(8); while Date() < end { for i in 0..<all.count { let e = all.element(boundBy: i); if e.exists, e.isHittable { e.tap(); return } }; usleep(300_000) }; XCTFail("no “\(b)” can be pressed", line: line) }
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
    /** A talk of one line is shorter than the page: the keyboard must still go away, by pulling and by a touch beside the field. */
    func testTheKeysGoAway() {
        begin(); home(); give("Are you there?", agree: true); answer("You said: Are you there?"); let k = app.keyboards.firstMatch; the("order").tap(); XCTAssert(k.waitForExistence(timeout: 10))
        app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.35)).press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.97))); XCTAssert(k.waitForNonExistence(timeout: 5), "pulling did not put the keyboard away")
        the("order").tap(); XCTAssert(k.waitForExistence(timeout: 10)); app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.4)).tap(); XCTAssert(k.waitForNonExistence(timeout: 5), "a touch beside the field did not put the keyboard away")
        give("And now?"); answer("You said: And now?")
    }
    /** Whoever has gone up with the finger to read stays there when the keyboard comes, and whoever is at the end stays at the end. */
    func testWhoReadsFurtherUpStaysThere() {
        begin(); home(); give("Tell me a long story", agree: true); answer("word250", 60); app.buttons["round-stop"].firstMatch.tap(); XCTAssert(app.buttons["round-stop"].waitForNonExistence(timeout: 5)); let order = app.staticTexts["mine"].firstMatch, more = app.buttons["answer-more"].firstMatch; func place(_ e: XCUIElement) -> Double { e.exists ? e.frame.midY : -1 }
        app.scrollViews.firstMatch.swipeUp(); sleep(1); the("order").tap(); _ = app.keyboards.firstMatch.waitForExistence(timeout: 10); sleep(1); let end = app.staticTexts.matching(identifier: "answer").firstMatch.frame.maxY, line = the("order").frame.minY; print("SCREEN: at the end, with a keyboard: the answer ends at \(end), the field begins at \(line), “more” \(place(more))"); XCTAssertLessThan(end, line, "the end went behind the field")
        let talk = app.scrollViews.firstMatch; talk.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.3)).press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.98))) /* down into the keyboard, as one puts it away */; XCTAssert(app.keyboards.firstMatch.waitForNonExistence(timeout: 5), "the finger did not put the keyboard away"); for _ in 0..<12 where !(order.exists && order.isHittable && place(order) > 150) { talk.swipeDown() }; sleep(1); if app.staticTexts.matching(identifier: "answer").firstMatch.frame.maxY < the("order").frame.minY { print("SCREEN: the whole talk fits on this page, nobody can be further up"); return }; let was = place(order); XCTAssert(order.isHittable); the("order").tap(); XCTAssert(app.keyboards.firstMatch.waitForExistence(timeout: 10)); sleep(1); print("SCREEN: further up: the order stood at \(was), with a keyboard at \(place(order))"); XCTAssert(order.exists && order.isHittable, "the reader was pulled down"); XCTAssertEqual(place(order), was, accuracy: 60); see("5 Reading further up")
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
        begin(); home(); give("Write to Ana that I am late", agree: true); answer("not set up to send a message"); give("Open Spotify"); answer("could not be opened"); see("9 Honest"); give("I have to get up at seven tomorrow"); answer("Alarms:", 25); print("ALARM: \(app.staticTexts.matching(NSPredicate(format: "identifier == 'answer' AND label BEGINSWITH 'Alarms:'")).firstMatch.label)"); if #unavailable(iOS 27) { answer("Get up [id A") }; see("9 Alarm"); give("Remind me tomorrow evening to water the plants"); answer("The reminder is set: “water the plants”", 25) // no message, no such app on the test device: it says so
        give("From now on you are called Mira"); answer("From now on I am called Mira"); XCTAssertEqual(app.staticTexts["called"].label, "Mira"); give("Remember that I drink my coffee black"); answer("Remembered")
        app.terminate(); app.launchEnvironment["SWOOP_FRESH"] = "0"; app.launch(); wait(app.staticTexts["called"], 10, "the first page came again"); XCTAssertEqual(app.staticTexts["called"].label, "Mira")
        give("Are you there?"); answer("You said: Are you there?"); let system = ((server.questions.last?["messages"] as? [[String: Any]])?.first?["content"] as? String) ?? ""; XCTAssert(system.contains("Drinks coffee black") && system.contains("You are Mira"))
        app.buttons["Talks"].tap(); wait(app.staticTexts["Write to Ana that I am late"]); see("10 Talks"); app.staticTexts["Write to Ana that I am late"].tap(); answer("Remembered"); app.buttons["Settings"].tap(); wait(app.navigationBars["Settings"]); see("11 Settings"); app.swipeUp(); see("12 Settings below")
    }
    /** The agreement is taken back: the next order asks again, and until then the service sees nothing. */
    /** No key, no agreement, no AI: what somebody sees who only wants to look, and what App Review gets. */
    func testTheDemo() {
        wait(app.staticTexts["Hello. What do you want to call me?"]); let n = app.textFields["name"]; type("Nova", n); app.buttons["start"].tap(); doors(); wait(app.staticTexts["called"])
        demo()
        wait(the("ai-line")); XCTAssertEqual(the("ai-line").label, "This is the demo: fixed orders and fixed answers. No AI is behind it."); see("19 The demo"); app.buttons["Put a demo meeting into tomorrow at three"].firstMatch.tap(); answer("is in your calendar tomorrow from 15:00 to 16:00"); XCTAssertFalse(app.alerts.buttons["Agree"].exists, "nothing leaves the iPhone, so there is nothing to agree to")
        give("Make room tomorrow"); wait(app.buttons["round-stop"].firstMatch); see("20 The demo deletes"); answer("is deleted"); give("What is the capital of France?"); answer("This is the demo, and I know only"); XCTAssertEqual(server.questions.count, 0)
    }
    /** What the iPhone can do by itself needs no AI, no key and no agreement, and nobody hears of it. */
    func testPlainOrders() {
        wait(app.staticTexts["Hello. What do you want to call me?"]); app.buttons["start"].tap(); doors(); wait(app.staticTexts["called"]); if app.buttons["choose"].waitForExistence(timeout: 3) { wait(app.buttons["What is on my calendar today?"]); see("21 Without an AI"); app.buttons["What is on my calendar today?"].tap() } else { give("What is on my calendar today?") }; answer("your calendar"); give("Remind me tomorrow at nine to water the plants"); answer("The reminder is set: “water the plants”", 25); give("Set a timer for three hours"); if #available(iOS 27, *) { answer("SwoopDive may not set alarms") } else { answer("The timer is running") } // the simulator of iOS 27 refuses alarms without asking
        see("22 Plain orders"); XCTAssertFalse(app.alerts.buttons["Agree"].exists, "nothing leaves the iPhone, so there is nothing to agree to"); if app.buttons["Choose an AI"].exists { give("What is the capital of France?"); wait(the("notice")); XCTAssert(the("notice").label.contains("Without one I only do plain orders"), the("notice").label) }; XCTAssertEqual(server.questions.count, 0)
    }
    /** The AI works on a website: asked once whether it may, and before every text that goes out; paying stays with the person. */
    func testTheAIWorksOnAPage() {
        app.terminate(); app.launchEnvironment["SWOOP_WEB"] = "127.0.0.1"; app.launch(); begin(); home(); func sent() -> [String] { server.pages.filter { $0.contains("/sent") || $0.contains("/paid") } }; func question(_ part: String) { let q = app.descendants(matching: .any).matching(NSPredicate(format: "identifier == 'question' AND label CONTAINS %@", part)).firstMatch; wait(q, 40, the("question").exists ? the("question").label : "no question; \(the("web-told").exists ? the("web-told").label : "nothing told")") }; func told(_ part: String) { wait(app.staticTexts.matching(NSPredicate(format: "identifier == 'web-told' AND label CONTAINS %@", part)).firstMatch, 30, the("web-told").exists ? the("web-told").label : "nothing told") }
        give("Ask the shop when it opens", agree: true); question("work in SwoopDive's browser"); XCTAssert(server.pages.isEmpty, "a page was opened before the yes"); see("50 May the AI use the browser"); say("yes"); question("Text: “Do you open at nine?”"); XCTAssert(the("question").label.contains("on 127.0.0.1"), the("question").label); see("51 The question before sending"); XCTAssertEqual(sent(), []); sleep(3); XCTAssertEqual(sent(), [], "no time makes a yes"); say("no"); told("Nothing went out"); XCTAssertEqual(sent(), []); see("52 Not sent")
        XCTAssertFalse(app.keyboards.firstMatch.exists, "the keyboard came up for a script"); let m = app.webViews.textViews.firstMatch; wait(m); press(m); XCTAssert(app.keyboards.firstMatch.waitForExistence(timeout: 10), "the person touches the field and gets no keyboard"); app.typeText(" Yes?"); see("52 The person writes on"); app.buttons["web-close"].tap()
        give("Ask the shop once more"); question("Text: “Do you open at nine?”"); say("yes"); told("Your question is sent."); XCTAssertEqual(sent(), ["/web/sent?Do%20you%20open%20at%20nine%3F"]); see("53 Sent"); app.buttons["web-close"].tap(); answer("Your question is sent.")
        give("Pay at the shop"); wait(the("web-turn"), 30); XCTAssert(the("web-turn").label.contains("please pay here yourself"), the("web-turn").label); see("54 Your turn"); let n = server.questions.count; sleep(2); XCTAssertEqual(server.questions.count, n, "something went to the AI while it was the person's turn"); app.buttons["web-go-on"].tap(); told("I did not pay"); XCTAssertEqual(sent().count, 1, "\(sent())"); app.buttons["web-close"].tap()
        give("Look at the lamp"); told("I saw the lamp and went back."); print("WEB: back on a page that only swaps its content: \(server.took("web_back") ?? -1) s")
    }
    /** The person signs in, and the AI goes on afterwards. What was typed there is never told to it. */
    func testSigningInIsThePersons() {
        app.terminate(); app.launchEnvironment["SWOOP_WEB"] = "127.0.0.1"; app.launch(); begin(); home(); give("When does my parcel come?", agree: true); wait(the("question")); say("yes"); wait(the("web-turn"), 30); let web = app.webViews.firstMatch, f = web.secureTextFields.firstMatch; wait(f); let n = server.questions.count; type("mellonballs", f); web.buttons["Sign in"].tap(); wait(web.staticTexts["Your parcel comes on Friday."]); see("55 Signed in by hand"); let not = app.buttons["Not Now"]; if not.waitForExistence(timeout: 3) { not.tap() }
        XCTAssertEqual(server.questions.count, n, "the AI went on before the person said so"); app.buttons["web-go-on"].tap(); let t = app.staticTexts.matching(NSPredicate(format: "identifier == 'web-told' AND label CONTAINS 'comes on Friday'")).firstMatch; wait(t, 30); for q in server.questions { let all = String(decoding: try! JSONSerialization.data(withJSONObject: q), as: UTF8.self); XCTAssertFalse(all.contains("mellonballs"), "the password went to the AI") }
    }
    /** Something that may pay waits for a yes, without a clock; a typed no is a no. */
    func testAQuestionWaits() {
        begin(); home(); give("Run my rent", agree: true); wait(the("question")); XCTAssertEqual(the("question").label, "Shall I run “Pay the rent”? It may pay something."); see("18 A question"); sleep(5); XCTAssert(the("question").exists, "no time makes a yes"); say("no"); answer("the user said no")
        give("Run my rent"); wait(the("question")); give("no"); answer("the user said no"); give("Run my rent"); wait(the("question")); app.buttons["round-stop"].firstMatch.tap(); XCTAssert(the("question").waitForNonExistence(timeout: 3)); wait(the("notice")); XCTAssert(the("notice").label.contains("Stopped before it was done"))
    }
    /** Two steps in one answer of an AI ask one right after the other, in the same place and here even with the same words: a double tap is a yes to the first one only. */
    func testADoubleTapIsOneYes() {
        app.terminate(); app.launchEnvironment["SWOOP_SLOWER"] = "6"; app.launch(); begin(); home(); give("Put lunch with Lena into the calendar tomorrow at noon", agree: true); answer("It stands in the calendar: Lunch with Lena"); give("Put lunch with Lena into the calendar tomorrow at noon"); func lunches() -> Int { give("What is on tomorrow?"); let end = Date().addingTimeInterval(20), all = app.staticTexts.matching(NSPredicate(format: "identifier == 'answer' AND label BEGINSWITH 'Tomorrow:'")), had = all.count; while all.count == had, Date() < end { usleep(300_000) }; return (all.allElementsBoundByIndex.last?.label ?? "").components(separatedBy: "Lunch with Lena").count - 1 }
        let before = lunches(); XCTAssertGreaterThanOrEqual(before, 2); give("Free the noon"); wait(the("pause")); let now = app.buttons["Do it now"]; wait(now); sleep(1); now.doubleTap(); sleep(3); XCTAssert(the("pause").exists, "the second one was deleted as well, or its three seconds are not there"); see("24 After a double tap"); app.buttons["round-stop"].firstMatch.tap(); XCTAssert(the("pause").waitForNonExistence(timeout: 3)); XCTAssertEqual(lunches(), before - 1)
    }
    func testTheAgreementCanBeTakenBack() {
        begin(); home(); give("Are you there?", agree: true); answer("You said: Are you there?"); let n = server.questions.count; XCTAssertEqual(n, 1)
        app.buttons["Settings"].tap(); the("ai").tap(); let b = app.buttons["take-back"]; for _ in 0..<4 where !(b.exists && b.isHittable) { app.swipeUp() }; wait(b); see("27 Taking the agreement back"); XCTAssert(the("their-privacy").exists || app.buttons["take-back"].exists); b.tap(); XCTAssert(b.waitForNonExistence(timeout: 5)); home()
        give("My secret is blue"); let no = app.alerts.buttons["Not now"]; wait(no); XCTAssertEqual(server.questions.count, n, "sent without an agreement"); no.tap(); wait(the("notice")); XCTAssertEqual(server.questions.count, n); give("Are you still there?", agree: true); answer("You said: Are you still there?"); XCTAssertEqual(server.questions.count, n + 1)
    }
    /** A bad answer is reported: every word is to be seen before, and only Send sends it. */
    func testReportAnAnswer() {
        begin(); home(); give("Are you there?", agree: true); answer("You said: Are you there?"); func open() { let m = app.buttons["answer-more"].firstMatch; wait(m, 15); m.tap(); let r = app.buttons["Report this answer"]; wait(r); r.tap() }
        open(); let t = app.textViews["report"]; wait(t); let words = t.value as? String ?? ""; XCTAssertEqual(words, "Order:\nAre you there?\n\nAnswer:\nYou said: Are you there?"); see("28 Report"); app.buttons["Do not send"].tap(); XCTAssert(t.waitForNonExistence(timeout: 5)); XCTAssert(server.reports.isEmpty, "sent without Send")
        open(); let s = app.buttons["report-send"]; for _ in 0..<3 where !(s.exists && s.isHittable) { app.swipeUp() }; s.tap(); wait(app.staticTexts["Thank you. Your report has arrived."]); XCTAssert(app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS 'AKR-TEST2345' OR value CONTAINS 'AKR-TEST2345'")).firstMatch.exists); see("29 Report arrived")
        XCTAssertEqual(server.reports.count, 1); let r = server.reports[0]; XCTAssertEqual(Set(r.keys), ["kind", "source", "type", "appVersion", "os", "summary"]); XCTAssertEqual(r["summary"] as? String, words); XCTAssertEqual((r["os"] as? [String: String])?["platform"], "ios")
    }
    /** Not agreed: nothing may leave the phone. */
    func testNothingIsSentWithoutAgreement() { begin(); home(); give("My secret is blue"); let b = app.alerts.buttons["Not now"]; wait(b); let q = app.alerts.staticTexts.allElementsBoundByIndex.map(\.label).joined(separator: " "); for t in ["web pages", "your own account", "18 or older"] { XCTAssert(q.contains(t), "\(t): \(q)") }; see("17 The question before the first word"); b.tap(); XCTAssertEqual(the("ai-line").label, "You are talking to an AI. It can be wrong: check what matters."); wait(the("notice")); XCTAssert(the("notice").label.contains("Nothing was sent")); sleep(1); XCTAssert(server.questions.isEmpty) }
    /** Everything allowed, one question after the other, the microphone first. */
    func testAllAllowed() {
        forgetAnswers(); app.launch(); wait(app.buttons["start"]); app.buttons["start"].tap(); wait(app.staticTexts["What I work with"]); see("20 What I work with"); for d in ["microphone", "calendar", "reminders", "contacts", "alarms"] { XCTAssert(the("door-\(d)").exists, d) }; XCTAssertFalse(app.buttons["Skip"].exists)
        let asked = doors(); wait(app.staticTexts["called"]); see("21 Open after yes"); XCTAssert(asked.first?.contains("icrophone") == true, "\(asked)"); XCTAssertGreaterThanOrEqual(asked.count, 4, "\(asked)"); app.buttons["round-talk"].tap(); XCTAssertFalse(app.alerts["To talk with me I need the microphone"].waitForExistence(timeout: 2))
    }
    /** Runs late (by its name), because a no to alarms cannot be taken back by a test. Nothing allowed: the app opens all the same, typing works, and it says what is missing where it is missing. */
    func testWithNothingAllowed() {
        forgetAnswers(); defer { forgetAnswers() }; app.launch(); wait(app.buttons["start"]); app.buttons["start"].tap(); let asked = doors({ _ in false }); wait(app.staticTexts["called"], 10, "a no held up the start"); XCTAssertGreaterThanOrEqual(asked.count, 4, "\(asked)")
        app.buttons["round-talk"].tap(); let a = app.alerts["To talk with me I need the microphone"]; wait(a); XCTAssert(a.buttons["Open Settings"].exists); see("22 No microphone"); a.buttons["Type instead"].tap(); XCTAssert(app.keyboards.firstMatch.waitForExistence(timeout: 5), "the field for typing did not open")
        service(); home(); give("What is on tomorrow?", agree: true); answer("SwoopDive may not use the calendar"); give("Are you there?"); answer("You said: Are you there?")
    }
    /** Some yes, some no, and the app is closed in the middle: the page comes again, and what was answered is not asked again. */
    func testWithSomeAllowed() {
        forgetAnswers(); defer { forgetAnswers() }; app.launch(); wait(app.buttons["start"]); app.buttons["start"].tap(); let first = doors({ !$0.contains("alendar") }, stopAfter: 3); XCTAssertEqual(first.count, 3); app.terminate()
        app.launchEnvironment["SWOOP_FRESH"] = "0"; app.launch(); let then = doors({ !$0.contains("ontacts") }); wait(app.staticTexts["called"]); XCTAssertFalse(then.contains { $0.contains("icrophone") || $0.contains("alendar") }, "asked twice: \(then)"); XCTAssertTrue(then.contains { $0.contains("eminders") }, "\(then)")
        service(); home(); give("What is on tomorrow?", agree: true); answer("SwoopDive may not use the calendar"); give("Remind me tomorrow evening to water the plants"); answer("The reminder is set: “water the plants”", 25)
    }
    /** The short form, if Apple wants it: only the microphone at the start, the calendar when an order first needs it. */
    func testOnlyTheMicrophone() {
        forgetAnswers(); app.launchEnvironment["SWOOP_DOORS"] = "microphone"; app.launch(); wait(app.buttons["start"]); app.buttons["start"].tap(); wait(app.buttons["continue"]); see("23 Only the microphone"); let asked = doors(); XCTAssertEqual(asked.count, 1, "\(asked)"); wait(app.staticTexts["called"])
        service(); home(); give("What is on tomorrow?", agree: true); answer("Tomorrow: ")
    }
    /** Only one contact is shared. Nobody else is called unknown, and Apple's own button shares one more. The workflow runs this by itself, and after it the tests inside the app with the same permission. */
    func testOnlySomeContacts() throws {
        try XCTSkipUnless(ProcessInfo.processInfo.environment["SOME"] == "1", "only in the run with some contacts"); forgetAnswers(); app.launch(); wait(app.buttons["start"]); app.buttons["start"].tap(); doors(only: "John Appleseed"); wait(app.staticTexts["called"]); service(); home()
        give("Please look for John Appleseed", agree: true); answer("I looked: John Appleseed"); give("Please look for Anna Haro"); answer("shares with SwoopDive"); wait(the("share-contact")); see("51 One more contact"); print("LIMITED: \(the("share-contact").debugDescription)")
        let add = app.descendants(matching: .any).matching(NSPredicate(format: "identifier == 'share-contact' AND label BEGINSWITH 'Button'")).firstMatch; wait(add); let low = add.frame.maxY, line = the("order").frame.minY; print("LIMITED: Apple's button ends at \(low), the field begins at \(line)"); XCTAssertLessThan(low, line, "Apple's button is hidden"); add.tap(); sleep(3); see("52 After Apple's button"); print("LIMITED: then \(app.debugDescription.split(separator: "\n").filter { $0.contains("Button") && $0.contains("label") }.map { $0.replacing(/^ *|0x[0-9a-f]+, |<AX.*/, with: "") })"); allow(); if the("share-contact").waitForNonExistence(timeout: 10) { give("Please look for Anna Haro"); answer("I looked: Anna Haro") } else { print("LIMITED: Apple's button did not share her in this simulator") }
    }
    /** With a made-up microphone: the files are loaded only after a yes, the ring is green while it hears, and it goes off after a long silence and when the app leaves the screen. */
    func testMicrophoneManners() {
        app.terminate(); app.launchEnvironment["SWOOP_MIC"] = "files"; app.launchEnvironment["SWOOP_REST"] = "14"; app.launch(); begin(); home(); let talk = app.buttons["round-talk"]; XCTAssertEqual(talk.label, "Talk"); talk.tap()
        let a = app.alerts.firstMatch; wait(a); XCTAssert(a.label.contains("files for hearing English"), a.label); XCTAssert(a.staticTexts.allElementsBoundByIndex.contains { $0.label.contains("400 MB") }, "the size is not named"); see("24 Files for hearing"); a.buttons["Load"].tap(); wait(app.staticTexts["I am listening."]); XCTAssertEqual(talk.label, "Stop listening"); see("25 Listening")
        wait(the("notice"), 30); XCTAssert(the("notice").label.contains("heard nothing"), the("notice").label); XCTAssertEqual(talk.label, "Talk")
        talk.tap(); wait(app.staticTexts["I am listening."]); XCUIDevice.shared.press(.home); sleep(2); app.activate(); wait(the("notice")); XCTAssert(the("notice").label.contains("left SwoopDive"), the("notice").label); XCTAssertEqual(talk.label, "Talk"); see("26 Off after leaving")
    }
    /** The browser by hand, with no AI chosen at all. */
    func testTheBrowserByHand() {
        app.terminate(); app.launchEnvironment["SWOOP_WEB"] = "127.0.0.1"; app.launch(); wait(app.staticTexts["Hello. What do you want to call me?"]); app.buttons["start"].tap(); doors(); wait(app.staticTexts["called"]); app.buttons["Browser"].tap(); let line = app.textFields["web-address"]; wait(line); see("40 Browser, empty"); let web = app.webViews.firstMatch
        func said(_ t: String, line: UInt = #line) { let e = app.staticTexts.matching(NSPredicate(format: "identifier == 'web-said' AND label CONTAINS %@", t)).firstMatch; wait(e, 10, the("web-said").exists ? the("web-said").label : "nothing said", line: line) }
        func go(_ page: String) { type("http://127.0.0.1:\(server.port)/web/\(page)\n", line) }
        go("start"); wait(web.links["Next page"], 20); see("41 Browser, a page"); press(web.links["Next page"]); wait(web.staticTexts["This is the second page."]); app.buttons["web-back"].tap(); wait(web.links["Next page"]); app.buttons["web-forward"].tap(); wait(web.staticTexts["This is the second page."]); app.buttons["web-back"].tap(); wait(web.links["In a new page"])
        press(web.links["In a new page"]); wait(app.webViews.staticTexts["This is another page."]); XCTAssertEqual(app.buttons["web-pages"].label, "Open pages: 2"); app.buttons["web-pages"].tap(); app.buttons["Close this page"].tap(); wait(web.links["Call us"]); XCTAssertEqual(app.buttons["web-pages"].label, "Open pages: 1")
        press(web.links["Call us"]); wait(app.alerts["Open the phone?"]); see("42 Another app only after a yes"); app.alerts.buttons["No"].tap()
        press(web.links["Get the song"]); said("does not save sound or films"); XCTAssertFalse(app.alerts.firstMatch.exists)
        press(web.links["Get the invoice"]); let a = app.alerts["Save “invoice.pdf”?"]; wait(a); XCTAssert(a.staticTexts.allElementsBoundByIndex.contains { $0.label.contains("16 bytes") && $0.label.contains("127.0.0.1") }, a.debugDescription); see("43 Save a file"); a.buttons["No"].tap(); XCTAssert(a.waitForNonExistence(timeout: 5)); press(web.links["Get the invoice"]); wait(a); a.buttons["Save"].tap(); let t0 = Date(); wait(app.navigationBars.buttons["Save"].firstMatch, 60); print("WEB: Apple's window for saving was there after \(Date().timeIntervalSince(t0)) s"); sleep(1); see("44 Save to Files")
        let cancel = app.navigationBars.buttons["Cancel"].firstMatch; if cancel.waitForExistence(timeout: 5) { cancel.tap() } else { print("WEB: no Cancel on Apple's page, so it is pulled down"); app.swipeDown(velocity: .fast) }; said("was not saved")
        press(web.buttons["Ask me"]); wait(app.alerts["127.0.0.1 says"]); app.alerts.buttons["OK"].tap(); wait(web.staticTexts["You said yes"]); press(web.links["Without encryption"]); wait(the("web-said"), 20); print("WEB: \(the("web-said").label)"); XCTAssertFalse(server.pages.contains("/web/plain"), "a page without encryption was loaded"); see("45 Not encrypted")
        app.buttons["web-close"].tap(); wait(the("order")); XCTAssertEqual(server.questions.count, 0); app.buttons["Browser"].tap(); wait(web.links["Call us"]); press(web.links["Call us"]); wait(app.alerts["Open the phone?"]); app.alerts.buttons["No"].tap() // closed and opened again, the page is still there
    }
    /** A page asks for a file: the person chooses it in Apple's own window, and a closed window gives the page nothing. */
    func testAFileForAPage() { // the window is Apple's and comes from another process: on iOS 27.2 it once stood empty for more than 15 s on the busy test machine
        app.terminate(); app.launchEnvironment["SWOOP_WEB"] = "127.0.0.1"; app.launch(); wait(app.staticTexts["Hello. What do you want to call me?"]); app.buttons["start"].tap(); doors(); wait(app.staticTexts["called"]); app.buttons["Browser"].tap(); let line = app.textFields["web-address"]; wait(line); let web = app.webViews.firstMatch
        type("http://127.0.0.1:\(server.port)/web/upload\n", line); wait(web.staticTexts["Nothing chosen"], 20); let b = web.descendants(matching: .any).matching(NSPredicate(format: "elementType == %d AND (label CONTAINS[c] 'file')", XCUIElement.ElementType.button.rawValue)).firstMatch; if !b.waitForExistence(timeout: 5) { print("WEB: \(web.debugDescription)") }; b.tap()
        let files = app.buttons.matching(NSPredicate(format: "label BEGINSWITH[c] 'Choose File'")).firstMatch, photos = app.buttons["Photo Library"]; wait(photos); wait(files); see("46 A file for a page"); files.tap(); let cancel = app.navigationBars.buttons["Cancel"].firstMatch, t0 = Date(); wait(cancel, 60); print("WEB: Apple's window for files was there after \(Date().timeIntervalSince(t0)) s"); see("47 Apple's own window"); cancel.tap(); wait(web.staticTexts["Nothing chosen"])
    }
    /** Apple's own check for VoiceOver on each page: everything that can be pressed has a name, a kind and room for a finger. What it says about colors and big letters is printed, not judged. */
    func testVoiceOverFindsEverything() throws {
        var bad: [String] = []
        func look(_ page: String) throws { sleep(1); try app.performAccessibilityAudit(for: .all) { i in let hard: XCUIAccessibilityAuditType = [.sufficientElementDescription, .trait, .hitRegion, .elementDetection], w = "\(page): \(i.compactDescription) (\(i.element?.identifier ?? "") “\(i.element?.label ?? "")”)"; print("LOOK: \(hard.contains(i.auditType) ? "must" : "may") \(w)"); if hard.contains(i.auditType) { bad.append(w) }; return true } }
        wait(app.buttons["start"]); try look("start"); app.buttons["start"].tap(); wait(app.buttons["continue"]); try look("questions"); doors(); wait(app.staticTexts["called"]); try look("no AI yet"); demo(); try look("demo"); give("What is the capital of France?"); answer("This is the demo"); try look("an answer")
        app.buttons["Settings"].tap(); wait(the("ai")); try look("settings"); the("ai").tap(); try look("AI"); home(); app.buttons["Browser"].tap(); wait(app.textFields["web-address"]); try look("browser"); XCTAssert(bad.isEmpty, bad.joined(separator: "\n"))
    }
    /** Only on the try branch: iOS 27.2 refuses alarms without asking. Is there a switch on SwoopDive's page in Settings, and does the same code set an alarm once it is on? */
    func testZAlarmsAfterSettings() throws {
        guard #available(iOS 27, *) else { throw XCTSkip("only for iOS 27") }
        forgetAnswers(); app.launch(); wait(app.buttons["start"]); app.buttons["start"].tap(); print("ALARM: asked \(doors { !$0.contains("icrophone") })"); wait(app.staticTexts["called"]); if app.buttons["try-demo"].waitForExistence(timeout: 3) { app.buttons["try-demo"].tap() }
        func timer() -> String { give("Set a timer for three hours"); sleep(6); return app.staticTexts.matching(identifier: "answer").allElementsBoundByIndex.last?.label ?? "" }; print("ALARM: before: \(timer())")
        app.buttons["round-talk"].tap(); let b = app.alerts.buttons["Open Settings"]; wait(b); b.tap(); let s = XCUIApplication(bundleIdentifier: "com.apple.Preferences"); XCTAssert(s.wait(for: .runningForeground, timeout: 20)); _ = s.switches.firstMatch.waitForExistence(timeout: 30); sleep(3); see("30 Settings of SwoopDive")
        if s.staticTexts["General"].exists { print("ALARM: Settings opened at its front page"); let apps = s.staticTexts["Apps"].firstMatch; for _ in 0..<5 where !(apps.exists && apps.isHittable && apps.frame.maxY < s.frame.height * 0.85) { s.swipeUp(velocity: .slow); sleep(1) }; apps.tap(); let ours = s.staticTexts["SwoopDive"].firstMatch; _ = ours.waitForExistence(timeout: 15); for _ in 0..<6 where !(ours.exists && ours.isHittable) { s.swipeUp(); sleep(1) }; if ours.exists { ours.tap(); sleep(3) }; see("30 SwoopDive's page by hand") }
        print("ALARM: on the page \(s.staticTexts.allElementsBoundByIndex.map(\.label)) switches \(s.switches.allElementsBoundByIndex.map { "\($0.label)=\($0.value ?? "")" })"); let w = s.switches.matching(NSPredicate(format: "label CONTAINS[c] 'alarm'")).firstMatch; for _ in 0..<4 where !w.exists { s.swipeUp() }; see("31 Settings, further down"); guard w.exists else { print("ALARM: no switch for alarms on SwoopDive's page"); return }
        for _ in 0..<2 where (w.value as? String) != "1" { w.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.5)).tap(); sleep(1) }; print("ALARM: the switch is \(w.value ?? "")"); app.activate(); wait(the("order")); print("ALARM: after: \(timer())"); see("32 Alarm after Settings")
    }
    /** The pictures for the store: the app at work, with made-up people. They are taken by ios-store.yml on phones of Apple's sizes, not in every run. */
    func testStorePictures() throws {
        try XCTSkipUnless(ProcessInfo.processInfo.environment["STORE"] == "1", "only for the pictures of the store"); app.terminate(); app.launchEnvironment["SWOOP_SLOWER"] = "6"; app.launch(); begin(); home()
        func quiet() { let k = app.keyboards.firstMatch; for _ in 0..<3 where k.exists { let from = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.3)); from.press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.95))); _ = k.waitForNonExistence(timeout: 2) }; XCTAssertFalse(k.exists, "the keys still cover the page"); usleep(600_000) }
        give("I meet Lena for lunch tomorrow at noon", agree: true); answer("Lunch with Lena is in your calendar"); give("And remind me at eight this evening to water the plants"); answer("I will remind you"); quiet(); see("store 1 Said and done")
        give("How does my day look tomorrow?"); answer("You have lunch with Lena"); give("Make room tomorrow"); wait(the("pause")); see("store 2 Three seconds"); var cut: [String] = []; try app.performAccessibilityAudit(for: .textClipped) { i in if i.element?.identifier == "pause" { cut.append(i.compactDescription) }; return true }; XCTAssertEqual(cut, [], "what is deleted cannot be read"); app.buttons["round-stop"].firstMatch.tap(); XCTAssert(the("pause").waitForNonExistence(timeout: 3))
        app.buttons["New talk"].tap(); give("Run my rent"); wait(the("question")); quiet(); see("store 3 It asks first"); say("no"); answer("the user said no")
        app.buttons["Settings"].tap(); wait(app.navigationBars["Settings"]); see("store 4 Settings"); the("ai").tap(); sleep(1); see("store 5 Your choice of AI")
    }
    /** The biggest letters and a phone on its side: everything can still be reached. */
    func testBigLettersAndSideways() {
        app.terminate(); app.launchArguments += ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXL"]; app.launch(); wait(app.buttons["start"]); see("13 Big letters, start"); XCTAssert(app.buttons["start"].isHittable); app.buttons["start"].tap(); wait(app.buttons["continue"]); see("13 Big letters, questions"); doors(); wait(the("order")); XCTAssertEqual(app.staticTexts["called"].label, "SwoopDive"); see("14 Big letters"); XCTAssert(the("order").isHittable && app.buttons["round-talk"].isHittable && app.buttons["Settings"].isHittable)
        XCUIDevice.shared.orientation = .landscapeLeft; sleep(1); see("15 Sideways"); XCTAssert(the("order").isHittable && app.buttons["round-talk"].isHittable); XCUIDevice.shared.orientation = .portrait
    }
}
