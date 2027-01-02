import Foundation
import Testing
@testable import SwoopCore

/** Orders that need no AI. What the words mean is tested with the shared file (phones/cases/orders.txt); here: does the iPhone do it, and say it truthfully. */
@Suite struct PlainTests {
    static let here = Locale(identifier: "en_US"), people = [Person(name: "Kim Berg", numbers: [Way("+43 660 1", "mobile"), Way("+43 1 2", "home")]), Person(name: "Kimberly Stone", numbers: ["+1 555 0100"]), Person(name: "Ben", numbers: ["+1 555 0101"]), Person(name: "Ana", numbers: [Way("+1 555 0102")]), Person(name: "Ana", numbers: [Way("+1 555 0103")]), Person(name: "Max", numbers: [], mails: ["max@example.com"])]
    static let now = at("2027-01-01T15:10"), gate = Gate(seconds: 60) // a Friday
    /** What is heard, and the phone after it. nil: it is no such order. */
    static func give(_ t: String, _ phone: MadeUpPhone = MadeUpPhone(contacts: people), lang: String = "en", alone: Bool = false, web: MadeUpPage? = nil) async -> (String, MadeUpPhone)? {
        guard let p = await Plain.read(t, now: now, zone: UTC, phone: lang, gate: gate, hands: phone, search: web != nil, alone: alone, here: here) else { return nil }
        let d = Desk(system: "S", doer: Doer(hands: phone, own: OwnShelf(shelf()), web: web.map { Surfer($0, asks: { _ in .no }) }, zone: UTC, now: { now }), zone: UTC, now: { now }); guard case .done(let s) = await d.order(t, brain: p, tell: { _ in }) else { return nil }; return (s, phone)
    }
    @Test func alarmsAndTimers() async throws {
        let (a, p) = try #require(await Self.give("wake me at seven")); #expect(a.contains("Saturday") && a.contains("January 2") && a.contains("7:00") && a.contains("AM"), "the time in full: \(a)"); #expect(await p.rings.map(\.at) == [at("2027-01-02T07:00")]); #expect(await p.rings[0].days == nil)
        let (b, q) = try #require(await Self.give("wake me every weekday at 7")); #expect(b.contains("Every week on these days: Monday, Tuesday, Wednesday, Thursday, Friday."), "\(b)"); #expect(await q.rings.map(\.days) == [[1, 2, 3, 4, 5]]); #expect(await q.rings[0].at == at("2027-01-04T07:00"))
        let (c, r) = try #require(await Self.give("set a 90 second timer for the eggs")); #expect(c.contains("1 minute, 30 seconds") || c.contains("1 minute 30 seconds") || c.contains("1 minute and 30 seconds"), "\(c)"); #expect(await r.rings.map(\.at) == [Self.now.addingTimeInterval(90)]); #expect(await r.rings[0].title == "eggs")
        let (e, s) = try #require(await Self.give("wake me up in 20 minutes")); #expect(e.contains("3:30"), "\(e)"); #expect(await s.rings.map(\.at) == [Self.now.addingTimeInterval(1200)])
    }
    @Test func reminders() async throws {
        let (a, p) = try #require(await Self.give("Remind me tomorrow evening to water the plants")); #expect(a.contains("water the plants") && a.contains("Saturday") && a.contains("7:00"), "\(a)"); let n = await p.reminders[0]; #expect(n.due == at("2027-01-02T19:00") && !n.allDay)
        let (b, q) = try #require(await Self.give("remind me to buy 2 lemons tomorrow")); #expect(b.contains("Saturday, January 2") && !b.contains(":00"), "no time was said, so none is named: \(b)"); #expect(await q.reminders[0].allDay); #expect(await q.reminders[0].due == at("2027-01-02T00:00"))
        let (c, r) = try #require(await Self.give("Remind me to buy milk")); #expect(c.contains("You named no time")); #expect(await r.reminders[0].due == nil)
    }
    @Test func aDayOfTheCalendar() async throws {
        let p = MadeUpPhone(calendar: [Happening(id: "1", title: "Dentist — Dr. Moss", start: at("2027-01-02T09:00"), end: at("2027-01-02T09:30"), place: "Main Street 4"), Happening(id: "2", title: "Holiday", start: at("2027-01-02T00:00"), end: at("2027-01-02T23:59"), allDay: true), Happening(id: "3", title: "Later", start: at("2027-01-03T09:00"), end: at("2027-01-03T10:00"))])
        let (a, _) = try #require(await Self.give("What is on my calendar tomorrow?", p)); #expect(a.contains("09:00 – 09:30  Dentist — Dr. Moss, Main Street 4") && a.contains("All day  Holiday") && !a.contains("Later") && !a.contains("[id"), "\(a)")
        let (b, _) = try #require(await Self.give("Was steht morgen in meinem Kalender?", MadeUpPhone())); #expect(b.contains("steht nichts") && b.contains("Samstag"), "\(b)")
    }
    /** Exactly this name and only one: never the nearest. */
    @Test func calls() async throws {
        let (a, p) = try #require(await Self.give("Call Kim Berg")); #expect(await p.opened == ["tel:+436601"]); #expect(a.contains("asks you now") && a.contains("Kim Berg (mobile)") && !a.contains("660"), "\(a)"); #expect(await Self.give("Call ben")?.1.opened == ["tel:+15550101"])
        for n in ["Call Kim", "Call Ana", "Call Zoe", "Call Max", "Call Stone"] { #expect(await Self.give(n) == nil, "\(n): an AI takes it"); let (s, q) = try #require(await Self.give(n, alone: true)); #expect(await q.opened.isEmpty); #expect(s.contains("I call nobody"), "\(s)") }; #expect(try #require(await Self.give("Call Kim", alone: true)).0.contains("Kim Berg, Kimberly Stone"))
        #expect(await Self.give("Call +1 555 0199")?.1.opened == ["tel:+15550199"])
    }
    @Test func appsWaysAndSearches() async throws {
        #expect(await Self.give("open spotify")?.1.opened == ["spotify:"]); #expect(await Self.give("open my garden thing") == nil); #expect(await Self.give("open gardenthing", alone: true)?.0.contains("do not know how") == true); #expect(try #require(await Self.give("open spotify", MadeUpPhone(cannot: ["spotify"]))).0.contains("could not be opened"), "what did not work is not told as done")
        #expect(await Self.give("Route nach Wien mit dem Auto", lang: "de")?.1.opened == ["https://maps.apple.com/?daddr=Wien&dirflg=d"]); let (r, _) = try #require(await Self.give("Route nach Wien mit dem Auto", lang: "de")); #expect(r == "Die Karte zeigt den Weg: Wien.")
        let w = MadeUpPage([WebToolsTests.page(WebToolsTests.node(1, "text", "Tea"))]); let (s, p) = try #require(await Self.give("search for green tea", web: w)); #expect(await w.opened.map(\.absoluteString) == ["https://duckduckgo.com/?q=green%20tea"]); #expect(await p.opened.isEmpty); #expect(s == "The search is open: green tea."); #expect(await Self.give("search for green tea")?.1.opened == ["https://duckduckgo.com/?q=green%20tea"])
        let (n, q) = try #require(await Self.give("search for vape pods")); #expect(n.contains("nicotine")); #expect(await q.opened.isEmpty)
    }
    /** What is not surely such an order is none. */
    @Test func whatTheyAreNot() async { for t in ["What is the weather like?", "Call Kim Berg and tell her I am late", "Remind me when I get home", "Do not wake me at seven", "Is the dentist tomorrow?", "hello"] { #expect(await Self.give(t, alone: true) == nil, "\(t)") } }
    /** A no of the iPhone is told as a no, and every language has every sentence. */
    @Test func whatFailsIsSaid() async throws { struct No: LocalizedError { var errorDescription: String? { "x" } }; let all = Set(Words1.all["en"]!.keys); #expect(Set(Words1.all.keys) == Set(Plain.languages)); for (l, w) in Words1.all { #expect(Set(w.keys) == all, "\(l)"); for (k, t) in w { #expect(t.contains("%1") == Words1.all["en"]![k]!.contains("%1") && t.contains("%2") == Words1.all["en"]![k]!.contains("%2"), "\(l) \(k)") } } }
    /** No AI is asked, and the next AI in the same talk knows of it. */
    @Test func itStandsInTheTalk() async throws {
        let phone = MadeUpPhone(), d = desk(phone); let p = try #require(await d.plain("set a timer for ten minutes", phone: "en", alone: false)); _ = await d.order("set a timer for ten minutes", brain: p) { _ in }; let wire = Script([.init(lines: claude("Ten minutes."))]); _ = await d.order("How long is it?", brain: client("anthropic", wire)) { _ in }; #expect(wire.bodies[0].text.contains("set a timer for ten minutes") && wire.bodies[0].text.contains("The timer is running")); #expect(await phone.rings.count == 1)
    }
    /** Every week needs days that are days, and a first time. */
    @Test func everyWeek() async {
        let p = MadeUpPhone(), d = Doer(hands: p, own: OwnShelf(shelf()), zone: UTC, now: { Self.now }); func run(_ n: String, _ a: JSONValue) async -> Result1 { await d.run(Call(id: "1", name: n, args: a)) }
        #expect(await run("alarm_set", ["at": "2027-01-04T07:00", "days": "Monday and Wed"]).text.contains("every week on mon, wed")); #expect(await p.rings[0].days == [1, 3]); #expect(await run("alarm_set", ["at": "2027-01-04T07:00", "days": "some days"]).failed); #expect(await run("reminder_add", ["title": "x", "days": "mon"]).text.contains("needs the first day")); #expect(await run("reminder_add", ["title": "x", "days": "mon", "due": "2027-01-04T09:00"]).text.contains("every week on mon")); #expect(await run("alarm_set", ["seconds": 30]).text.contains("15:10"))
    }
    /** The lists of alarms of older versions have no days. */
    @Test func olderAlarmsAreRead() throws { let b = try JSONDecoder().decode([Bell].self, from: Data(#"[{"id":"1","title":"x","at":0}]"#.utf8)); #expect(b[0].days == nil) }
}
