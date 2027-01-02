import Foundation

/** The demo: a few fixed orders, done with the real calendar, alarms and windows of this iPhone, and no AI anywhere. For somebody who wants to see what SwoopDive does before they choose one, and for App Review, which gets no key of anybody.
 * It says of itself that it is a demo, and it never pretends to understand more. */
public struct Demo: Brain {
    public static let id = "demo", name = "Demo, without an AI"
    /** Stands above the talk instead of the line about the AI. */
    public static let line = "This is the demo: fixed orders and fixed answers. No AI is behind it."
    public var small: Bool { false }; public var fixed: Bool { true }
    let now: @Sendable () -> Date; let zone: TimeZone
    public init(now: @escaping @Sendable () -> Date = { Date() }, zone: TimeZone = .current) { self.now = now; self.zone = zone }

    struct Stage: Sendable {
        let run: @Sendable (Call) async throws -> Result1; let now: Date; let zone: TimeZone
        func step(_ n: String, _ a: JSONValue = [:]) async throws -> Result1 { try await run(Call(id: UUID().uuidString, name: n, args: a)) }
        /** A day from today on, at this hour, as the steps want it. */
        func time(_ days: Int, _ hour: Int) -> JSONValue { var c = Calendar(identifier: .gregorian); c.timeZone = zone; let d = c.date(byAdding: .day, value: days, to: c.startOfDay(for: now))!; return .string(When.write(c.date(bySettingHour: hour, minute: 0, second: 0, of: d) ?? d, zone: zone)) }
        func hour() -> Int { var c = Calendar(identifier: .gregorian); c.timeZone = zone; return c.component(.hour, from: now) }
    }
    struct Scene: Sendable { let order: String; let play: @Sendable (Stage) async throws -> String }
    static let MEETING = "SwoopDive demo meeting"
    /** What the steps say is written for an AI. Here a person reads it, so what went well gets a sentence of its own, and what did not is turned to "you". */
    static func told(_ r: Result1, _ good: String) -> String { r.failed ? trouble(r) : r.plain ?? good }
    static func trouble(_ r: Result1) -> String {
        if r.text.contains("the user said no") { return "Not done, because you said no." }; var t = r.text
        for (a, b) in [("Then the user says the order again, or says the number.", "Then try it again."), (", or say the number.", "."), ("that the user shares", "that you share"), ("The user can open it and say it again.", "Open it and try it again."), ("The user can make a shortcut that opens it, and you can run that.", ""), ("The user can", "You can")] { t = t.replacingOccurrences(of: a, with: b) }
        return t.trimmingCharacters(in: .whitespaces)
    }
    /** The entries of one day: the times are enough, and the ids are only for an AI. */
    static func day(_ t: String) -> String { t.replacingOccurrences(of: #" ?\[id [^\]]*\]"#, with: "", options: .regularExpression).replacingOccurrences(of: #"([A-Z][a-z]+day )?\d{4}-\d\d-\d\dT"#, with: "", options: .regularExpression) }
    static let scenes: [Scene] = [
        Scene(order: "What is on today?") { s in let r = try await s.step("calendar_look", ["from": s.time(0, 0), "to": s.time(0, 23)]); return told(r, r.text == "Nothing stands there." ? "Nothing is in your calendar today." : "Today:\n" + day(r.text)) },
        Scene(order: "Put a demo meeting into tomorrow at three") { s in told(try await s.step("calendar_add", ["title": .string(MEETING), "start": s.time(1, 15)]), "“\(MEETING)” is in your calendar tomorrow from 15:00 to 16:00.") },
        Scene(order: "Make room tomorrow") { s in // the order does not name what goes, so the three seconds come
            let r = try await s.step("calendar_look", ["from": s.time(1, 0), "to": s.time(1, 23), "words": .string(MEETING)]); if r.failed { return trouble(r) }
            guard let l = r.text.split(separator: "\n").first(where: { $0.hasPrefix(MEETING + " — ") }), let m = l.range(of: #"(?<=\[id )[^\]]+(?=\]$)"#, options: .regularExpression) else { return "The demo only deletes its own meeting, and there is none tomorrow. Put it in first." }
            return told(try await s.step("calendar_delete", ["id": .string(String(l[m]))]), "“\(MEETING)” is deleted.") },
        Scene(order: "Remind me at eight this evening to water the plants") { s in let today = s.hour() < 20; return told(try await s.step("reminder_add", ["title": "Water the plants", "due": s.time(today ? 0 : 1, 20)]), "I remind you \(today ? "today" : "tomorrow, because eight is over today,") at 20:00 to water the plants.") },
        Scene(order: "Set a timer for ten minutes") { s in told(try await s.step("alarm_set", ["minutes": 10, "title": "Demo timer"]), "It rings in ten minutes.") },
        Scene(order: "Find Kate in my contacts") { s in
            let r = try await s.step("contacts_look", ["name": "Kate"]); if r.failed { return trouble(r) }; guard let l = r.text.split(separator: "\n").first, let m = l.range(of: #"\bP\d+\b"#, options: .regularExpression) else { return "I found no Kate with a number among your contacts." }
            let who = l.prefix { $0 != ":" }; return told(try await s.step("contact_show", ["mark": .string(String(l[m]))]), "I found \(who). The number is on your screen. An AI would get only the name, never the number.") },
        Scene(order: "Write a message that I am ten minutes late") { s in told(try await s.step("message_write", ["to": "+15550100", "text": "I am ten minutes late. See you soon."]), "") }, // a number that belongs to nobody
        Scene(order: "Write a mail with a thank-you") { s in told(try await s.step("mail_write", ["to": "demo@example.com", "subject": "Thank you", "text": "Thank you for the lovely evening."]), "") },
        Scene(order: "Call the demo number") { s in told(try await s.step("call", ["number": "+15550100"]), "") },
        Scene(order: "Show me the way to Central Park") { s in told(try await s.step("route", ["to": "Central Park, New York"]), "The map shows the way to Central Park.") },
        Scene(order: "Read me the page example.com") { s in let r = try await s.step("web_read", ["url": "example.com"]); return told(r, "The page says:\n" + r.text.split(separator: "\n").dropFirst().joined(separator: "\n").prefix(600)) },
        Scene(order: "Look at a photo") { s in let r = try await s.step("picture_get", ["from": "photos"]); return told(r, r.picture == nil ? "You chose no photo." : "I have the photo. What is on it only an AI can say, and in the demo none looks at it.") },
        Scene(order: "Remember that I drink my coffee black") { s in told(try await s.step("remember", ["text": "The user drinks coffee black."]), "I keep that. What I know of you stands in Settings, and you can delete it there.") },
        Scene(order: "Run my shortcut Pay the demo") { s in told(try await s.step("shortcut_run", ["name": "Pay the demo"]), "The shortcut is done.") },
        Scene(order: "Open Maps") { s in told(try await s.step("open", ["what": "Maps"]), "Maps is open.") },
    ]
    /** Is this one of its own orders? */
    public static func knows(_ t: String) -> Bool { scene(t) != nil }
    /** For the buttons. */
    public static var orders: [String] { scenes.map(\.order) }
    /** Which of them is meant; spoken words need not be the same letter for letter, but nearly all of them must be there. */
    static func scene(_ t: String) -> Scene? {
        let w = Set(Words.flat(t).split(separator: " ").map { ["3": "three", "8": "eight", "10": "ten"][$0] ?? $0 }); guard !w.isEmpty else { return nil }; func near(_ s: Scene) -> Double { let o = Set(Words.flat(s.order).split(separator: " ")); return Double(o.intersection(w).count) / Double(o.union(w).count) }
        return scenes.max { near($0) < near($1) }.flatMap { near($0) >= 0.65 ? $0 : nil }
    }
    public func work(_ talk: inout Talk, tools: [Tool], run: @escaping @Sendable (Call) async throws -> Result1, words: @escaping @Sendable (String) async -> Void) async throws {
        guard case .user(let whole, _)? = talk.entries.last else { return }; let order = AppleBrain.parts(whole).1
        let t = try await Self.scene(order)?.play(Stage(run: run, now: now(), zone: zone)) ?? "This is the demo, and I know only the orders above the field where you type. For everything else choose an AI in Settings."
        try Task.checkCancellation(); await words(t); var a = Answer(); a.text = t; talk.add(a)
    }
}
