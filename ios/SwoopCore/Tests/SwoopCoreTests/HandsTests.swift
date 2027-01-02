import Foundation
import Testing
@testable import SwoopCore

@Suite struct HandsTests {
    func run(_ phone: MadeUpPhone, _ name: String, _ args: JSONValue, own: (any Own)? = nil) async -> Result1 { await Doer(hands: phone, own: own ?? OwnShelf(shelf()), zone: UTC, now: { at("2027-01-01T09:00") }).run(Call(id: "1", name: name, args: args)) }
    let dentist = Happening(id: "E1", title: "Dentist, Dr. Moss", start: at("2027-01-02T10:00"), end: at("2027-01-02T10:45"), place: "High Street")

    @Test func calendar() async {
        let p = MadeUpPhone(calendar: [dentist])
        #expect(await run(p, "calendar_look", ["from": "2027-01-02", "to": "2027-01-02"]).text == "Dentist, Dr. Moss — Saturday 2027-01-02T10:00 to 2027-01-02T10:45, at High Street [id E1]")
        #expect(await run(p, "calendar_look", ["from": "2027-01-03", "to": "2027-01-04"]).text == "Nothing stands there."); #expect(await run(p, "calendar_look", ["from": "2027-01-02T00:00", "to": "2027-01-02T00:00", "words": "doctor"]).text.hasPrefix("Nothing with “doctor”. What stands there:\nDentist"))
        _ = await run(p, "calendar_add", ["title": "Lunch", "start": "2027-01-04T12:30", "alert_minutes": "15"]); #expect(await p.calendar.last?.end == at("2027-01-04T13:30"))
        _ = await run(p, "calendar_change", ["id": "E1", "start": "2027-01-05T09:00"]); #expect(await p.calendar[0].end == at("2027-01-05T09:45"), "moved, it must stay as long as it was"); #expect(await p.calendar[0].place == "High Street")
        for (n, a) in [("calendar_add", ["title": "X"]), ("calendar_add", ["title": "X", "start": "someday"]), ("calendar_add", ["title": "X", "start": "2027-01-04T12:30", "end": "2027-01-04T11:00"]), ("calendar_delete", ["id": "nope"]), ("calendar_look", .null), ("fly", [:])] as [(String, JSONValue)] { #expect(await run(p, n, a).failed, "\(n) \(a)") }
        #expect(await p.calendar.count == 2)
    }
    @Test func alarms() async {
        let p = MadeUpPhone(); #expect(await run(p, "alarm_set", ["minutes": 10, "title": "Tea"]).text == "The alarm is set: Friday 2027-01-01T09:10, Tea [id A1]"); _ = await run(p, "alarm_set", ["at": "tomorrow 7:00"]); #expect(await p.rings.map(\.at) == [at("2027-01-01T09:10"), at("2027-01-02T07:00")])
        for a in [["minutes": 0], ["at": "2026-12-31T10:00"], ["title": "x"], ["at": "soon"]] as [JSONValue] { #expect(await run(p, "alarm_set", a).failed, "\(a)") }; #expect(await run(p, "alarms_look", [:]).text.contains("Tea [id A1]")); _ = await run(p, "alarm_delete", ["id": "A1"]); #expect(await p.rings.map(\.id) == ["A2"]); #expect(await run(p, "alarm_delete", ["id": "A9"]).failed)
    }
    @Test func theTruthAboutAMessage() async { // never "sent" when it was not
        for (s, t) in [(Sheet.sent, "is on its way"), (.closed, "was not sent"), (.saved, "not sent"), (.failed, "could not"), (.missing, "not set up")] { let p = MadeUpPhone(); await p.answers(s); let r = await run(p, "message_write", ["to": "+1 555", "text": "Hi"]); #expect(r.text.contains(t)); #expect(r.failed == (s == .failed || s == .missing)); #expect(r.plain?.contains(s == .sent ? "on its way" : s == .closed || s == .saved ? "not sent" : t) == true) }
        let p = MadeUpPhone(); let r = await run(p, "message_write", ["to": "+1 (555) 010-0", "text": "Hi & bye? 100%", "with": "whatsapp"]); #expect(await p.opened == ["https://wa.me/15550100?text=Hi%20%26%20bye%3F%20100%25"]); #expect(r.text.contains("It is not sent"))
        #expect(await run(p, "message_write", ["to": "Ana", "text": "Hi"]).failed); #expect(await run(p, "mail_write", ["to": "Ana", "text": "Hi"]).failed); #expect(await run(p, "message_write", ["to": "1", "text": "Hi", "with": "fax"]).failed)
    }
    @Test func callsAndApps() async {
        let p = MadeUpPhone(cannot: ["spotify:"]); #expect(await run(p, "call", ["number": "+1 (555) 010-0"]).text.contains("asks the user")); _ = await run(p, "open", ["what": "the WhatsApp app"]); _ = await run(p, "open", ["what": "akronlogic.com/swoopdive"]); _ = await run(p, "route", ["to": "Main Station, Gate 2", "by": "foot"])
        #expect(await p.opened == ["tel:+15550100", "whatsapp:", "https://akronlogic.com/swoopdive", "https://maps.apple.com/?daddr=Main%20Station%2C%20Gate%202&dirflg=w"])
        #expect(await run(p, "open", ["what": "Spotify"]).failed); #expect(await run(p, "open", ["what": "Some Unknown App"]).text.contains("make a shortcut")); #expect(await run(p, "open", ["what": "tel:900123"]).failed, "an address that does something at once"); #expect(await run(p, "open", ["what": "javascript:alert(1)"]).failed)
        #expect(await run(p, "web_read", ["url": "http://192.168.1.1/admin"]).failed); #expect(await run(p, "web_read", ["url": "http://localhost:80"]).failed)
    }
    @Test func itsOwnThings() async {
        let s = shelf(); let o = OwnShelf(s); let p = MadeUpPhone(); _ = await run(p, "remember", ["text": "The user's sister is called Lena."], own: o); #expect(s.memory == ["The user's sister is called Lena."])
        for bad in ["My password is hunter42", "Card 4111 1111 1111 1111", "key sk-abcdefghijklmnop1234"] { #expect(await run(p, "remember", ["text": .string(bad)], own: o).text.contains("Not kept")) }; #expect(s.memory.count == 1)
        #expect(await run(p, "forget", ["words": "sister lena"], own: o).text.hasPrefix("Forgotten")); #expect(s.memory.isEmpty)
        _ = await run(p, "skill_save", ["name": "Evening", "when": "I go home", "text": "Write to Ana."], own: o); _ = await run(p, "skill_save", ["name": "evening", "when": "I go home", "text": "Call Ana."], own: o); #expect(s.skills.map(\.text) == ["Call Ana."]); #expect(await run(p, "skill_read", ["name": "EVENING"], own: o).text == "Call Ana.")
        #expect(await run(p, "setting", ["what": "pause", "value": "2,5 seconds"], own: o).text.contains("2.5")); #expect(s.settings.pause == 2.5); #expect(await run(p, "setting", ["what": "pause", "value": "60"], own: o).text.contains("Not changed")); #expect(s.settings.pause == 2.5)
        #expect(await run(p, "setting", ["what": "own_name", "value": "Nova"], own: o).text.contains("Nova")); #expect(s.settings.name == "Nova")
    }

    /** Three seconds only before paying and before deleting what the order never named. */
    @Test func threeSeconds() {
        func p(_ n: String, _ a: JSONValue, _ thing: String, _ order: String) -> Bool { Rules.pause(Call(id: "1", name: n, args: a), thing: thing, order: order) != nil }
        #expect(p("calendar_delete", ["id": "1"], "Dentist, Dr. Moss", "Make room tomorrow")); #expect(!p("calendar_delete", ["id": "1"], "Dentist, Dr. Moss", "Delete the dentist tomorrow")); #expect(!p("calendar_delete", ["id": "1"], "Dentist", "Delete all appointments")); #expect(p("calendar_delete", ["id": "1"], "Meeting with Lena", "Delete the meeting with Tom"))
        #expect(p("shortcut_run", ["name": "Pay rent"], "Pay rent", "Do my monthly things")); #expect(!p("shortcut_run", ["name": "Lights off"], "Lights off", "Lights off")); #expect(!p("shortcut_run", ["name": "Play music"], "Play music", "x")); #expect(p("chat", ["do": "delete_all"], "", "Tidy up")); #expect(!p("chat", ["do": "delete_all"], "", "Delete all talks"))
        for n in Tool.all.map(\.name) where !["calendar_delete", "reminder_delete", "chat", "shortcut_run"].contains(n) { #expect(!p(n, [:], "x", "y")) }
    }
    @Test func itWaitsAndThenDoesIt() async {
        let p = MadeUpPhone(calendar: [dentist]); let wire = Script([.init(lines: claude(step: ("t1", "calendar_delete", ["id": "E1"]))), .init(lines: claude("Done."))]); let log = Log(); let naps = Naps()
        let d = desk(p, nap: { await naps.add($0) }); #expect(await d.order("Make room tomorrow", brain: client("anthropic", wire)) { await log.add($0) } == .done("Done.")); #expect(await naps.all == [3]); #expect(await p.calendar.isEmpty)
        #expect(await log.events.prefix(4) == [.step("calendar_delete", "Dentist, Dr. Moss"), .pause(Pause(words: "In three seconds I delete “Dentist, Dr. Moss”.", seconds: 3)), .go, .did("calendar_delete", true)])
    }
    @Test func doItNow() async { let p = MadeUpPhone(calendar: [dentist]); let wire = Script([.init(lines: claude(step: ("t1", "calendar_delete", ["id": "E1"]))), .init(lines: claude("Done."))]); let d = desk(p); let t = ContinuousClock.now; _ = await d.order("Make room", brain: client("anthropic", wire)) { e in if case .pause = e { Task { try? await Task.sleep(for: .seconds(0.05)); await d.answer(true) } } }; #expect(t.duration(to: .now) < .seconds(1)); #expect(await p.calendar.isEmpty) }
    /** Every step that the AI is told about is really there, and the small model gets few. */
    @Test func everyToolIsThere() async { for t in Tool.all { let r = await run(MadeUpPhone(), t.name, .object(Dictionary(uniqueKeysWithValues: t.fields.map { f in (f.name, { switch f.kind { case .text: return JSONValue.string(f.name == "url" ? "example.com" : f.name == "at" ? "2027-01-02T10:00" : f.says.hasPrefix("like 2027") ? (f.name == "from" || f.name == "start" ? "2027-01-01T10:00" : "2027-01-01T11:00") : "x@example.com"); case .number: return 5; case .yes: return true; case .one(let c): return .string(c[0]) } }()) }))); #expect(!r.text.contains("There is no step called"), "\(t.name)"); #expect(!r.text.contains("is missing") && !r.text.contains("must be"), "\(t.name): \(r.text)") }; #expect(Tool.all.filter(\.small).count <= 14) }
    /** To the AI go the name and a short mark; the number is put in on the phone. */
    @Test func peopleAreMarks() async {
        let p = MadeUpPhone(contacts: [Person(name: "Ana Field", numbers: ["+1 555 0100", "+1 555 0101"], mails: ["ana@example.com"]), Person(name: "Ana Stone", numbers: [])]), d = Doer(hands: p, own: OwnShelf(shelf()), zone: UTC)
        func go(_ n: String, _ a: JSONValue) async -> Result1 { await d.run(Call(id: "1", name: n, args: a)) }
        let l = await go("contacts_look", ["name": "ana"]).text; #expect(!l.contains("555") && !l.contains("@"), "\(l)"); #expect(l.contains("Ana Field: P1") && l.contains("P2") && l.contains("P3") && l.contains("Ana Stone: no number")); #expect(await go("contacts_look", ["name": "ana"]).text == l, "the same person keeps the same marks")
        #expect(await go("message_write", ["to": "P2", "text": "Hi"]).text.contains("is on its way")); #expect(await go("mail_write", ["to": "[p3]", "text": "Hi"]).text.contains("is on its way")); #expect(await p.sheets == ["message +1 555 0101: Hi", "mail ana@example.com |  | Hi"])
        let c = await go("call", ["number": "P1"]).text; #expect(c.contains("Ana Field") && !c.contains("555")); #expect(await p.opened == ["tel:+15550100"]); #expect(await d.thing(Call(id: "1", name: "call", args: ["number": "P1"])) == "Ana Field")
        #expect(await go("message_write", ["to": "P2", "text": "Hi", "with": "whatsapp"]).failed == false); #expect(await p.opened.last == "https://wa.me/15550101?text=Hi")
        for (n, a) in [("message_write", ["to": "P9", "text": "Hi"]), ("call", ["number": "P3"]), ("mail_write", ["to": "P1", "text": "Hi"]), ("message_write", ["to": "P3", "text": "Hi", "with": "telegram"])] as [(String, JSONValue)] { let r = await go(n, a); #expect(r.failed && !r.text.contains("555") && !r.text.contains("@"), "\(n): \(r.text)") }
        let s = await go("contact_show", ["mark": "P1"]); #expect(!s.failed && !s.text.contains("555")); #expect(await p.shown == ["Ana Field: +1 555 0100"])
    }
    @Test func notMoreThanFivePeople() async { let p = MadeUpPhone(contacts: (1...9).map { Person(name: "Ana \($0)", numbers: ["+1 555 010\($0)"]) }); let t = await run(p, "contacts_look", ["name": "ana"]).text; #expect(t.split(separator: "\n").count == 6 && t.contains("the whole name"), "\(t)") }
    /** Only Apple's documented ways into Apple's apps. */
    @Test(arguments: ["calendar", "mail", "music", "podcasts"]) func onlyKnownWays(_ app: String) { #expect(Apps.address(app) == nil) }
    @Test func itsNameIsNotSiri() { var s = Settings(); for n in ["Siri", "siri", " Hey Siri", "Apple", "Apple Siri"] { #expect(s.set("own_name", n).contains("cannot be called"), "\(n)"); #expect(s.name == "SwoopDive") }; #expect(s.set("own_name", "Sirius").contains("Sirius") && s.name == "Sirius"); #expect(!Settings.mayBeCalled("SIRI") && Settings.mayBeCalled("Applepie")) }
}
actor Naps { private(set) var all: [Double] = []; func add(_ n: Double) { all.append(n) } }
@Suite struct WhenTests { @Test func daysByTheirNames() { let now = at("2027-01-01T09:00"); func r(_ t: String) -> String? { When.read(t, zone: UTC, now: now).map { When.write($0, zone: UTC) } } // a Friday
    #expect(r("monday 12:00") == "2027-01-04T12:00"); #expect(r("Tomorrow at 7:30") == "2027-01-02T07:30"); #expect(r("friday 10:00") == "2027-01-01T10:00"); #expect(r("friday 08:00") == "2027-01-08T08:00"); #expect(r("today 18:30") == "2027-01-01T18:30"); #expect(r("tomorrow 24:00") == "2027-01-02T23:59"); #expect(r("thursday") == "2027-01-07T00:00"); #expect(r("2027-02-14 09:00") == "2027-02-14T09:00"); #expect(r("2027-02-14T09:00:30") == "2027-02-14T09:00"); for bad in ["someday 9:00", "monday noon", "tomorrow 31:00", "", "2027-02-30T10:00"] { #expect(r(bad) == nil, "\(bad)") } } }
@Suite struct PageTests { @Test func onlyTheWords() { let h = "<html><head><title>A &amp; B</title><style>p{}</style></head><body><script>var x='<p>no</p>'</script><h1>Hello</h1><p>It is 5&nbsp;&#8364; &#x1F642;<br>now</p><!-- no --></body></html>"; #expect(Page.title(h) == "A & B"); #expect(Page.text(h) == "Hello\nIt is 5 € 🙂\nnow"); #expect(Page.text(String(repeating: "a", count: 20), most: 10).hasPrefix("aaaaaaaaaa\n…")) } }
#if canImport(FoundationModels)
@Suite struct SmallModelTests { @Test func whatItCannotReckonIsWrittenOut() { let (now, order) = AppleBrain.parts("[Friday 2027-01-01T09:00, GMT]\nWas ist am Montag?"); #expect(order == "Was ist am Montag?"); #expect(now == "Friday 2027-01-01T09:00, GMT"); #expect(AppleBrain.language("Was habe ich am Montag vor?").contains("German")); #expect(AppleBrain.language("What do I have on Monday?").isEmpty); #expect(AppleBrain.parts("plain").1 == "plain")
    var t = Talk(system: "S"); t.hear("[x]\nOne"); var a = Answer(); a.text = "Two"; t.add(a); t.hear("[x]\nThree"); #expect(AppleBrain.before(t, 6) == "\nSaid before:\nUser: One\nYou: Two") } }
#endif
