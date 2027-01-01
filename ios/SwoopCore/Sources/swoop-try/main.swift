import Foundation
import SwoopCore

// Tries the real conversation with a real AI on a made-up phone: nothing here is anybody's own, and nothing is sent or called.
// SWOOP_KEY=… swift run swoop-try deepseek deepseek-v4-flash "What is on today?" "Move the dentist to three"     SWOOP_URL for another address, service "apple" for Apple's model
let a = Array(CommandLine.arguments.dropFirst()); let env = ProcessInfo.processInfo.environment
guard a.count >= 2 else { print("swoop-try <service> <model, or ? for the list> <order> …"); exit(2) }
func day(_ n: Int, _ h: Int, _ m: Int = 0) -> Date { Calendar.current.date(bySettingHour: h, minute: m, second: 0, of: Calendar.current.date(byAdding: .day, value: n, to: Date())!)! }
let phone = MadeUpPhone(calendar: [Happening(id: "E1", title: "Dentist, Dr. Moss", start: day(1, 10), end: day(1, 10, 45), place: "High Street 4"), Happening(id: "E2", title: "Team meeting", start: day(1, 14), end: day(1, 15)), Happening(id: "E3", title: "Dinner with Lena", start: day(2, 19), end: day(2, 21))],
    reminders: [Note(id: "R1", title: "Buy milk"), Note(id: "R2", title: "Water the plants", due: day(1, 8))], contacts: [Person(name: "Ana Field", numbers: ["+1 555 0100"], mails: ["ana@example.com"]), Person(name: "Anna Stone", numbers: ["+1 555 0142"]), Person(name: "Lena Brook", numbers: ["+1 555 0177"])])
if env["SWOOP_SHEET"] == "closed" { await phone.answers(.closed) }
let shelf = Shelf(FileManager.default.temporaryDirectory.appending(path: "swoop-try-\(ProcessInfo.processInfo.processIdentifier)")); let own = OwnShelf(shelf)
let brain: any Brain
if a[0] == "apple" { if let m = AppleBrain.missing { print(m); exit(3) }; brain = AppleBrain() } else {
    guard var s = Services.named(a[0]) else { print("unknown service"); exit(2) }; if env["SWOOP_FORMAT"] == "anthropic" { s = Services.named("anthropic")! }
    let c = try Client(service: s, address: env["SWOOP_URL"], key: env["SWOOP_KEY"] ?? "", model: a[1]); if a[1] == "?" { let m = try await c.models(); print(m.joined(separator: "\n"), "\n→", Services.best(m, for: a[0]) ?? "-"); exit(0) }; brain = c
}
var s = Settings(); s.name = "Nova"; let desk = Desk(system: Prompt.system(s, memory: [], skills: [], small: brain.small), doer: Doer(hands: phone, own: own))
for order in a.dropFirst(2) {
    print("\n> \(order)"); let t = ContinuousClock.now; let first = First()
    let o = await desk.order(order, brain: brain) { e in switch e { case .words: await first.now(t); case .step(let n, let w): print("   · \(n) \(w)"); case .pause(let p): print("   · \(p.words)"); case .did(let n, let ok): if !ok { print("   · \(n) did not work") }; case .go: break } }
    print(o, "\n   first word after \(await first.at), all after \(t.duration(to: .now).formatted(.units(allowed: [.seconds], fractionalPart: .show(length: 1))))")
}
print("\nsheets \(await phone.sheets)\nopened \(await phone.opened)\ncalendar \(await phone.calendar.map { "\($0.title) \($0.start.formatted(date: .abbreviated, time: .shortened))" })\nreminders \(await phone.reminders.map(\.title)) done \(await phone.ticked)\nmemory \(shelf.memory) skills \(shelf.skills.map(\.name)) settings \(shelf.settings.name) \(shelf.settings.pause) chats \(await own.chats)")
actor First { var at = "-"; func now(_ t: ContinuousClock.Instant) { if at == "-" { at = t.duration(to: .now).formatted(.units(allowed: [.seconds], fractionalPart: .show(length: 1))) } } }
