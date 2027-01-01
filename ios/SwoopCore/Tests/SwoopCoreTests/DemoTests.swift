import Foundation
import Testing
@testable import SwoopCore

/** The demo does real steps with fixed orders, and there is no AI behind it. */
@Suite struct DemoTests {
    let kate = Person(name: "Kate Bell", numbers: ["+1 555 0100"], mails: ["kate@example.com"])
    let brain = Demo(now: { at("2027-01-01T09:00") }, zone: UTC)
    func say(_ order: String, _ d: Desk, _ log: Log = Log()) async -> String { let o = await d.order(order, brain: brain) { await log.add($0) }; if case .done(let t) = o { return t }; return "\(o)" }

    @Test func everyOrderIsUnderstoodAndAnswered() async {
        let p = MadeUpPhone(contacts: [kate], page: "Example Domain", picture: Picture(data: Data([1])))
        for o in Demo.orders { let d = desk(p, nap: { _ in }), log = Log(); let yes = Task { while !Task.isCancelled { if await log.events.contains(where: { if case .pause = $0 { return true }; return false }) { await d.answer(true); return }; await Task.yield() } }
            let t = await say(o, d, log); yes.cancel(); print("DEMO: \(o) -> \(t)"); #expect(!t.isEmpty && !t.contains("only the orders above"), "\(o)"); #expect(t.range(of: #"\[id|[Tt]he user|_look|you do not see|T\d\d:|P\d"#, options: .regularExpression) == nil, "words for an AI: \(t)"); #expect(await log.words == t); #expect(await log.events.contains { if case .did(_, true) = $0 { return true }; return false }, "\(o): no real step") }
        #expect(await p.shortcuts == ["Pay the demo"]); #expect(await p.sheets.count == 2); #expect(await p.reminders.map(\.title) == ["Water the plants"]); #expect(await p.rings.count == 1); #expect(await p.shown == ["Kate Bell: +1 555 0100"]); #expect(await p.pages == ["https://example.com"])
    }
    /** Somebody tries it on an iPhone with a real calendar: nothing of theirs may go. */
    @Test func onlyItsOwnMeetingGoes() async {
        let mine = Happening(id: "E1", title: "Dentist", start: at("2027-01-02T10:00"), end: at("2027-01-02T11:00")), p = MadeUpPhone(calendar: [mine]), d = desk(p, nap: { _ in })
        #expect(await say("Make room tomorrow", d).contains("there is none tomorrow")); #expect(await p.calendar.map(\.title) == ["Dentist"])
        _ = await say("Put a demo meeting into tomorrow at three", d); #expect(await p.calendar.last?.start == at("2027-01-02T15:00")); let log = Log(); _ = await say("Make room tomorrow", d, log); #expect(await p.calendar == [mine])
        #expect(await log.events.contains(.pause(Pause(words: "In three seconds I delete “SwoopDive demo meeting”.", seconds: 3))))
    }
    @Test func aNoAndAStop() async {
        let p = MadeUpPhone(), d = desk(p), log = Log(); async let t = say("Run my shortcut Pay the demo", d, log); while await !log.events.contains(where: { if case .pause = $0 { return true }; return false }) { await Task.yield() }; await d.answer(false); let no = await t; print("DEMO: no -> \(no)"); #expect(no == "Not done, because you said no."); #expect(await p.shortcuts.isEmpty)
        let slow = MadeUpPhone(slow: 5), e = desk(slow); async let s = e.order("What is on today?", brain: brain) { _ in }; try? await Task.sleep(for: .milliseconds(50)); let c = ContinuousClock.now; await e.stop(); let o = await s; if case .stopped = o {} else { Issue.record("\(o)") }; #expect(ContinuousClock.now - c < .milliseconds(500))
    }
    /** Whatever can go wrong is told to a person, not to an AI. */
    @Test func whatGoesWrongIsToldToAPerson() {
        func t(_ w: String) -> String { Demo.told(Result1(id: "1", name: "x", text: w, failed: true), "Good.") }
        #expect(t("SwoopDive may not set alarms. The user can allow it in the iPhone's settings under SwoopDive.") == "SwoopDive may not set alarms. You can allow it in the iPhone's settings under SwoopDive."); #expect(t("SwoopDive must be open for this. The user can open it and say it again.") == "SwoopDive must be open for this. Open it and try it again.")
        #expect(t("Among the contacts that the user shares with SwoopDive nobody is called so. There may be others: a button to share one more is on the screen now. Then the user says the order again, or says the number.") == "Among the contacts that you share with SwoopDive nobody is called so. There may be others: a button to share one more is on the screen now. Then try it again.")
    }
    @Test func theDay() async { let p = MadeUpPhone(calendar: [Happening(id: "E1", title: "Dentist", start: at("2027-01-01T10:00"), end: at("2027-01-01T10:45"), place: "High Street"), Happening(id: "E2", title: "Tomorrow", start: at("2027-01-02T00:00"), end: at("2027-01-02T01:00"))]); #expect(await say("What is on today?", desk(p)) == "Today:\nDentist — 10:00 to 10:45, at High Street") }
    /** It never pretends to be clever. */
    @Test(arguments: ["What is the capital of France?", "Delete all my appointments", "Call my mother", "Write Kate that I love her", "hello", "Open my bank", "", "Remind me to pay", "tomorrow"]) func whatItDoesNotKnow(_ o: String) async {
        let p = MadeUpPhone(contacts: [kate]), log = Log(), t = await say(o, desk(p), log); #expect(t.contains("This is the demo"), "\(t)"); #expect(await !log.events.contains { if case .step = $0 { return true }; return false })
    }
    /** As it is heard: small letters, no marks, a little word more or less, and the line with the time that the desk puts in front. */
    @Test(arguments: ["what is on today", "Set a timer for 10 minutes please", "set the timer for ten minutes", "show me the way to central park", "find kate in my contacts please"]) func asItIsHeard(_ o: String) { #expect(Demo.scene(o) != nil, "\(o)") }
    @Test func theEveningIsOver() async { let p = MadeUpPhone(), late = Demo(now: { at("2027-01-01T21:00") }, zone: UTC); _ = await desk(p).order("Remind me at eight this evening to water the plants", brain: late) { _ in }; #expect(await p.reminders.first?.due == at("2027-01-02T20:00")) }
    @Test func itSaysWhatItIs() { #expect(Demo.name.contains("Demo") && Demo.line.contains("No AI")); #expect(Services.all.allSatisfy { $0.id != Demo.id }); #expect(Set(Demo.orders).count == Demo.orders.count) }
}
