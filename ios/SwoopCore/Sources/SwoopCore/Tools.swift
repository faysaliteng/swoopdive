import Foundation

/** One thing the phone can do, as the AI is told. */
public struct Tool: Sendable, Equatable {
    public let name, says: String; public let fields: [Field]
    /** Also given to the small model on the phone, whose memory is short. */
    public let small: Bool
    public struct Field: Sendable, Equatable {
        public enum Kind: Sendable, Equatable { case text, number, yes, one([String]) }
        public let name, says: String; public let kind: Kind; public let must: Bool
        init(_ name: String, _ says: String, _ kind: Kind = .text, must: Bool = false) { self.name = name; self.says = says; self.kind = kind; self.must = must }
    }
    init(_ name: String, _ says: String, small: Bool = false, _ fields: [Field] = []) { self.name = name; self.says = says; self.small = small; self.fields = fields }

    public var schema: JSONValue {
        var p: [String: JSONValue] = [:]
        for f in fields {
            switch f.kind {
            case .text: p[f.name] = ["type": "string", "description": .string(f.says)]
            case .number: p[f.name] = ["type": "integer", "description": .string(f.says)]
            case .yes: p[f.name] = ["type": "boolean", "description": .string(f.says)]
            case .one(let c): p[f.name] = ["type": "string", "enum": .array(c.map { .string($0) }), "description": .string(f.says)]
            }
        }
        return ["type": "object", "properties": .object(p), "required": .array(fields.filter(\.must).map { .string($0.name) })]
    }

    static let WHEN = "like 2027-01-31T15:00, in the phone's own time"
    public static let all: [Tool] = [
        Tool("calendar_look", "Reads the calendar between two times.", small: true, [Field("from", WHEN, must: true), Field("to", WHEN, must: true), Field("words", "only entries with these words")]),
        Tool("calendar_add", "Puts an entry into the calendar.", small: true, [Field("title", "what it is", must: true), Field("start", WHEN, must: true), Field("end", "\(WHEN); one hour later if it is left out"), Field("all_day", "the whole day", .yes), Field("place", "where"), Field("notes", "more about it"), Field("alert_minutes", "a notice this many minutes before", .number)]),
        Tool("calendar_change", "Changes an entry that calendar_look has found. What is left out stays.", [Field("id", "its id", must: true), Field("title", "the new title"), Field("start", WHEN), Field("end", WHEN), Field("place", "where"), Field("notes", "more about it")]),
        Tool("calendar_delete", "Deletes an entry that calendar_look has found.", small: true, [Field("id", "its id", must: true)]),
        Tool("reminders_look", "Reads the reminders that are still open.", small: true, [Field("words", "only those with these words"), Field("done", "true: those that are done", .yes)]),
        Tool("reminder_add", "Makes a reminder.", small: true, [Field("title", "what to remember", must: true), Field("due", "\(WHEN), or only the day; left out: no time"), Field("days", "to come back every week on these days, like “mon, wed”; due is the first time"), Field("notes", "more about it")]),
        Tool("reminder_done", "Ticks off a reminder that reminders_look has found.", small: true, [Field("id", "its id", must: true)]),
        Tool("reminder_delete", "Deletes a reminder that reminders_look has found.", [Field("id", "its id", must: true)]),
        Tool("alarm_set", "Sets an alarm or a timer on the iPhone: it rings even when the phone is silent. Either at a time or in some minutes.", small: true, [Field("at", WHEN), Field("minutes", "instead of a time: in how many minutes", .number), Field("seconds", "and seconds", .number), Field("days", "to ring every week on these days, like “mon, wed”; at is the first time"), Field("title", "what it is for")]),
        Tool("alarms_look", "Reads the alarms and timers that you have set. Those of the Clock app you do not see.", []),
        Tool("alarm_delete", "Takes away an alarm that alarms_look has found.", [Field("id", "its id", must: true)]),
        Tool("contacts_look", "Finds people in the contacts. Instead of a number or a mail address you get a mark like P3; give the mark to the other steps.", small: true, [Field("name", "a name or a part of it", must: true)]),
        Tool("contact_show", "Shows the user the number or the address behind a mark. You do not see it.", small: true, [Field("mark", "like P3", must: true)]),
        Tool("message_write", "Opens a message with this text in it. It is not sent by this: the user presses Send, that is Apple's rule. The answer says what became of it.", small: true, [Field("to", "the mark of a person, like P3, from contacts_look; or a number that the user said", must: true), Field("text", "the message", must: true), Field("with", "the app; messages if the user names none", .one(["messages", "whatsapp", "telegram"]))]),
        Tool("mail_write", "Opens a mail with this text in it. The user presses Send, that is Apple's rule. The answer says what became of it.", [Field("to", "the mark of a person, like P3, from contacts_look; or an address that the user said", must: true), Field("subject", "the subject"), Field("text", "the mail", must: true)]),
        Tool("call", "Calls a number. The iPhone asks the user once more before it rings.", small: true, [Field("number", "the mark of a person, like P3, from contacts_look; or a number that the user said", must: true), Field("with", "phone if the user says nothing else", .one(["phone", "facetime"]))]),
        Tool("open", "Opens a web page or an app. What happens inside another app, you neither see nor do.", small: true, [Field("what", "a web address, or the name of an app", must: true)]),
        Tool("route", "Opens the map with the way to a place.", [Field("to", "a place or an address", must: true), Field("by", "how", .one(["car", "foot", "train", "bike"]))]),
        Tool("shortcut_run", "Runs one of the user's own shortcuts from Apple's Shortcuts app, by its exact name, and brings back its result.", [Field("name", "its name", must: true), Field("input", "text that it gets")]),
        Tool("picture_get", "Lets the user take a photo or choose one, and shows it to you. Only when the user asks you to look at something.", [Field("from", "where from", .one(["camera", "photos"]), must: true)]),
        Tool("web_read", "Reads the text of a web page whose address you know.", [Field("url", "the address", must: true)]),
        Tool("copy", "Puts a text on the clipboard.", [Field("text", "the text", must: true)]),
        Tool("remember", "Keeps something about the user for later talks. Only what they want kept or what will clearly matter again; no passwords, no card numbers.", small: true, [Field("text", "one fact in one sentence", must: true)]),
        Tool("forget", "Takes things out of what you remember.", [Field("words", "words of the fact", must: true)]),
        Tool("skill_save", "Keeps a way of doing something that the user explains, to be used again later.", [Field("name", "a short name", must: true), Field("when", "when it is to be used", must: true), Field("text", "how it is done, step by step", must: true)]),
        Tool("skill_read", "Reads one of your skills in full.", [Field("name", "its name", must: true)]),
        Tool("setting", "Changes one of your own settings, for example your name.", small: true, [Field("what", "which", .one(["own_name", "user_name", "speak", "speed", "pause", "language"]), must: true), Field("value", "own_name: what you, the assistant, are called; speak: on or off; speed: 0.5 to 1.5; pause: seconds of silence before an order counts as finished, 0.5 to 10; language: like en-US or de-DE; user_name: what the user is called", must: true)]),
        Tool("chat", "Begins a new talk, or deletes this one or all of them.", [Field("do", "what", .one(["new", "delete_this", "delete_all"]), must: true)]),
    ]
    public static func named(_ n: String) -> Tool? { all.first { $0.name == n } ?? web.first { $0.name == n } }

    /** What is wrong with the arguments; nil if nothing is. */
    public func wrong(_ a: JSONValue) -> String? {
        guard a.object != nil else { return "The arguments did not come whole. Ask for the step again." }
        for f in fields {
            let v = a[f.name]
            if v.isNull || v.string == "" { if f.must { return "“\(f.name)” is missing." }; continue }
            switch f.kind {
            case .text: if v.string == nil && v.int == nil { return "“\(f.name)” must be a text." }
            case .number: if v.int == nil { return "“\(f.name)” must be a whole number." }
            case .yes: if v.bool == nil { return "“\(f.name)” must be true or false." }
            case .one(let c): if !c.contains(v.string ?? "") { return "“\(f.name)” must be one of \(c.joined(separator: ", "))." }
            }
        }
        return nil
    }
}

/** Times as the AI writes them, and back. */
public enum When {
    static func format(_ f: String, _ zone: TimeZone) -> DateFormatter { let d = DateFormatter(); d.locale = Locale(identifier: "en_US_POSIX"); d.calendar = Calendar(identifier: .gregorian); d.timeZone = zone; d.dateFormat = f; d.isLenient = false; return d }
    /** Also "tomorrow 19:00" and "monday 12:00": the next one from now on, for a model that does not reckon with dates. */
    public static func read(_ t: String, zone: TimeZone = .current, now: Date = Date()) -> Date? {
        let t = t.trimmingCharacters(in: .whitespaces); let p = t.lowercased().split(whereSeparator: { " ,t".contains($0) && $0 != "t" }).filter { !["at", "on", "next", "this"].contains($0) }.map(String.init)
        if let w = p.first, (1...2).contains(p.count) {
            var c = Calendar(identifier: .gregorian); c.timeZone = zone; let week = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"], today = c.component(.weekday, from: now) - 1
            let ahead: Int? = w == "today" ? 0 : w == "tomorrow" ? 1 : week.firstIndex(of: w).map { ($0 - today + 7) % 7 }
            if let ahead, let d = c.date(byAdding: .day, value: ahead, to: c.startOfDay(for: now)) {
                guard p.count == 2 else { return d }; let k = p[1].split(separator: ":").compactMap { Int($0) }; guard (1...3).contains(k.count), k[0] < 25, k.count < 2 || k[1] < 60 else { return nil }
                guard let at = c.date(bySettingHour: min(k[0], 23), minute: k[0] == 24 ? 59 : k.count > 1 ? k[1] : 0, second: 0, of: d) else { return nil }; return ahead == 0 && week.contains(w) && at < now ? c.date(byAdding: .day, value: 7, to: at) : at
            }
        }
        let iso = ISO8601DateFormatter(); if let d = iso.date(from: t) { return d }
        for f in ["yyyy-MM-dd'T'HH:mm", "yyyy-MM-dd'T'HH:mm:ss", "yyyy-MM-dd HH:mm", "yyyy-MM-dd"] { if let d = format(f, zone).date(from: t) { return d } }
        return nil
    }
    public static func write(_ d: Date, zone: TimeZone = .current) -> String { format("yyyy-MM-dd'T'HH:mm", zone).string(from: d) }
    public static func day(_ d: Date, zone: TimeZone = .current) -> String { format("EEEE yyyy-MM-dd'T'HH:mm", zone).string(from: d) }
}
