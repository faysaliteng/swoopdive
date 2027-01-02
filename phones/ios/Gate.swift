import Foundation
import JavaScriptCore

/**
 * Runs the computer's own rules for sending, the file phones/rules.js, in Apple's JavaScriptCore: one question as JSON, one answer as JSON. What can be asked stands in phones/README.md, part 3.
 * It has no network, no page and no clock. Every job has one of its own.
 */
public final class Gate: @unchecked Sendable {
    private let queue = DispatchQueue(label: "swoopdive.gate", qos: .userInitiated); private let seconds: Double
    private var engine: JSContext? // only on the queue
    private let lock = NSLock(); private var dead = false

    /** `rules`: the text of the file; without it the one that lies in the app. */
    public init(rules: String? = nil, seconds: Double = 2) {
        self.seconds = seconds
        queue.async { guard let file = rules ?? Gate.file, let c = JSContext() else { return }; c.evaluateScript(file); self.engine = c }
    }
    static let file = Bundle.module.url(forResource: "rules", withExtension: "js").flatMap { try? String(contentsOf: $0, encoding: .utf8) }

    /** nil: no answer came in time, and none will come any more. */
    public func ask(_ question: String) async -> String? {
        if isDead { return nil }
        return await withCheckedContinuation { go in
            let once = Once(go); queue.async { once.give(self.run(question)) }
            DispatchQueue.global(qos: .userInitiated).asyncAfter(deadline: .now() + seconds) { if once.give(nil) { self.lock.withLock { self.dead = true } } }
        }
    }
    /** For what needs no answer. It is heard before the next question. */
    public func tell(_ question: String) { queue.async { _ = self.run(question) } }
    private var isDead: Bool { lock.withLock { dead } }
    private func run(_ question: String) -> String? { guard let f = engine?.objectForKeyedSubscript("swoopRules"), !f.isUndefined, let a = f.call(withArguments: [question]), a.isString else { return nil }; return a.toString() }

    private final class Once: @unchecked Sendable {
        private let lock = NSLock(); private var go: CheckedContinuation<String?, Never>?
        init(_ go: CheckedContinuation<String?, Never>) { self.go = go }
        @discardableResult func give(_ a: String?) -> Bool { let g = lock.withLock { let g = go; go = nil; return g }; g?.resume(returning: a); return g != nil }
    }
}

/** An order that needs no AI, as both phones understand it (phones/orders.js). What is not surely one of these is none, and an AI takes it. */
public struct Order: Sendable, Equatable {
    /** When. `timed` false: only the day was said. `days`: every week on these, Monday is 1. `seconds`: said as "in ten minutes". `guessed`: morning or evening was not said, so the phone says the time in full. */
    public struct When: Sendable, Equatable { public var at: DateComponents; public var timed: Bool; public var days: [Int]; public var seconds: Int; public var guessed: Bool }
    public enum What: Sendable, Equatable {
        case alarm(When), timer(seconds: Int, label: String)
        /** nil: no time was said. */
        case remind(String, When?)
        case agenda(DateComponents)
        /** A name as it was said, or a number. A name that the contacts do not have is no order for the phone. */
        case call(String)
        case open(String)
        /** `by`: car, walk, bike, transit or "". */
        case route(to: String, by: String)
        case search(String)
        /** What SwoopDive does not help to get: tobacco, cannabis, drugs, weapons or betting. */
        case never(why: String)
    }
    public var what: What
    /** The language it was said in; the answer is given in the same. */
    public var language: String

    /** nil: no such order, or no answer. `phone`: the language of the phone, like "en". */
    public static func read(_ text: String, now: Date = Date(), calendar: Calendar = .current, phone: String, store: Bool = true, gate: Gate) async -> Order? {
        var g = Calendar(identifier: .gregorian); g.timeZone = calendar.timeZone; let c = g.dateComponents([.year, .month, .day, .hour, .minute], from: now); let at = String(format: "%04d-%02d-%02dT%02d:%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0, c.hour ?? 0, c.minute ?? 0)
        guard let q = try? JSONSerialization.data(withJSONObject: ["do": "order", "text": text, "now": at, "lang": phone, "store": store] as [String: Any]), let a = await gate.ask(String(decoding: q, as: UTF8.self)), let o = (try? JSONSerialization.jsonObject(with: Data(a.utf8))) as? [String: Any], let w = what(o) else { return nil }
        return Order(what: w, language: o["lang"] as? String ?? phone)
    }
    private static func what(_ o: [String: Any]) -> What? {
        func t(_ k: String) -> String { o[k] as? String ?? "" }
        switch t("is") {
        case "alarm": return time(o).flatMap { $0.timed ? .alarm($0) : nil }
        case "timer": return (o["seconds"] as? Int).map { .timer(seconds: $0, label: t("label")) }
        case "remind": return .remind(t("text"), time(o))
        case "agenda": return day(t("day")).map { .agenda($0) }
        case "call": return .call(t("who"))
        case "open": return .open(t("app"))
        case "route": return .route(to: t("to"), by: t("by"))
        case "search": return .search(t("for"))
        case "never": return .never(why: t("why"))
        default: return nil
        }
    }
    private static func day(_ s: String) -> DateComponents? { let n = s.split(whereSeparator: { "-T:".contains($0) }).compactMap { Int($0) }; if n.count == 3 { return DateComponents(year: n[0], month: n[1], day: n[2]) }; return n.count == 5 ? DateComponents(year: n[0], month: n[1], day: n[2], hour: n[3], minute: n[4]) : nil }
    private static func time(_ o: [String: Any]) -> When? { guard let s = o["at"] as? String, let d = day(s) else { return nil }; return When(at: d, timed: d.hour != nil, days: o["days"] as? [Int] ?? [], seconds: o["in"] as? Int ?? 0, guessed: o["guessed"] as? Bool ?? false) }
}

/** What the hands see of a page or an app, as far as sending is concerned. No passwords in it. */
public struct Sight: Sendable {
    public struct Field: Sendable { public var label: String; public var text: String; public init(label: String = "", text: String) { self.label = label; self.text = text } }
    /** `app`: its name; `at`: always the same way to name the place, of a web page its host; `title`: for the person; `to`: for whom it is, where the page says so beside no field (the name at the top of a chat); `buttons`: the names of what can be pressed; `words`: all else that can be read; `fields`: all that are in sight, the empty ones too, so that a text that has gone is not taken for one that is out of sight; `hand`: has the person touched the page in this job? */
    public var app: String; public var at: String; public var title: String; public var to: String; public var fields: [Field]; public var buttons: [String]; public var words: [String]; public var hand: Bool
    public init(app: String = "", at: String = "", title: String = "", to: String = "", fields: [Field] = [], buttons: [String] = [], words: [String] = [], hand: Bool = false) { self.app = app; self.at = at; self.title = title; self.to = to; self.fields = fields; self.buttons = buttons; self.words = words; self.hand = hand }
    var texts: [Field] { fields.filter { !$0.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty } }
}

/** What a job left open, and what the person was told at its end. Kept in memory only; after twelve hours nobody means it any more. */
public struct Left: Sendable { let kept: String; let answer: String; let done: Bool; let at: Date; let fields: [Sight.Field]; public var fresh: Bool { (0...43_200).contains(Date().timeIntervalSince(at)) } }

/**
 * The rules for sending during one job. `store` is the way of the builds for a store, and on an iPhone there is no other: nothing goes out before the person has said yes to this very text
 * and receiver. When the rules do not answer, nothing is sent and the person is asked.
 */
public actor Sending {
    public enum May: Sendable, Equatable {
        /** As far as the person's words go it may be pressed. */
        case goes
        /** It is not pressed, and the AI is told this. */
        case held(String)
        /** Show and speak to whom and what, and ask "Send it?". No clock: silence is no yes. `to` is "" when nobody can tell. After `agreed` look again and ask `may` again. */
        case ask(to: String, text: String, place: String)
    }
    public enum Shop: Sendable, Equatable {
        case goes
        /** The page is the person's. `why`: pay, digital or unsure. */
        case theirs(why: String, tell: String)
        /** `why`: tobacco, cannabis, drugs, weapons or betting. */
        case never(why: String, tell: String)
    }
    private let gate: Gate; private let store: Bool; private var said: [String] = []; private var open = false; private var old: Left?; private var fields: [Sight.Field] = [] /* where was written, in this job or before it where that is still open */; private var pressed = false; private var stood: [String] = [] /* was something pressed since a text was written, and the words right before the last writing or press that sends */; private var asked = ""; private var yes = "" // what the person was asked about last, and what they said yes to; kept here too, for rules that were late have forgotten it
    public init(gate: Gate = Gate(), store: Bool = true) { self.gate = gate; self.store = store }

    private func question(_ what: String, _ more: [String: Any]) -> String { var q = more; q["do"] = what; q["said"] = said; return (try? JSONSerialization.data(withJSONObject: q)).flatMap { String(data: $0, encoding: .utf8) } ?? "{}" }
    private func tell(_ what: String, _ more: [String: Any] = [:]) { gate.tell(question(what, more)) }
    private func ask(_ what: String, _ more: [String: Any] = [:]) async -> [String: Any]? { let q = question(what, more); guard let t = await gate.ask(q), let o = (try? JSONSerialization.jsonObject(with: Data(t.utf8))) as? [String: Any], o["error"] == nil else { return nil }; return o }

    /** `before`: the orders before this one in the same talk. */
    public func begins(order: String, before: [String] = [], was: Left? = nil) {
        var q: [String: Any] = ["order": order, "before": before, "store": store]; let old = was.flatMap { $0.fresh ? $0 : nil }; open = old != nil; self.old = old; fields = old?.fields ?? []
        if let old, let kept = try? JSONSerialization.jsonObject(with: Data(old.kept.utf8)) { q["left"] = kept; q["answer"] = old.answer; q["done"] = old.done }; tell("begin", q)
    }
    /** Everything the person has said since the order. */
    public func hears(_ all: [String]) { said = all }
    /** Does the person themself order something to be bought, or deleted? */
    public func orders(_ now: [String]) async -> (buys: Bool, wipes: Bool) { let a = await ask("words", ["now": now]); return (a?["buys"] as? Bool ?? false, a?["wipes"] as? Bool ?? false) }
    /** Do these words order something that the app does not help to get? Of which kind. For the order, for what is said since, and for every text that goes into a search. */
    public func never(_ words: String) async -> String? { let k = await ask("never", ["words": words])?["never"] as? String ?? ""; return k.isEmpty ? nil : k }

    /** Before a press that could let a text go out. `sends`: the app's own rules know the button as one that sends; else only its name speaks for it. Enter, and a button without words: `label` is "". */
    public func may(_ s: Sight, label: String, sends: Bool) async -> May {
        let agreed = yes; yes = ""; asked = ""; let own = s.texts; if !sends && (!open || own.isEmpty) { return .goes }
        // Who has just said yes to this very text, receiver, place and button is not asked again, whatever the rules say or do not say. It counts for the next look only, and the rules hear that it is used up.
        let place = s.title.isEmpty ? s.app : s.title; let key = ([s.to, s.at, place, label.isEmpty ? "Enter" : label] + own.map { $0.text.trimmingCharacters(in: .whitespacesAndNewlines) }).joined(separator: "\u{1}"); if agreed == key { tell("agreed", ["button": false]); return .goes }
        let a = await ask("may", ["texts": own.map { ["label": $0.label, "text": $0.text] }, "label": label, "sends": sends, "to": s.to, "where": place])
        guard let a else {
            if !sends && !(store && label.isEmpty) { return .goes }
            let text = own.map { $0.text.trimmingCharacters(in: .whitespacesAndNewlines) }.joined(separator: "\n"); asked = key; return .ask(to: s.to, text: text, place: place)
        }
        switch a["is"] as? String ?? "" {
        case "stays", "nod", "change", "doubt": return .held(a["tell"] as? String ?? "")
        case "ask": asked = key; return .ask(to: a["to"] as? String ?? "", text: a["text"] as? String ?? "", place: a["where"] as? String ?? place)
        default: return .goes
        }
    }
    /** The person's answer to "Send it?". `words`: what they said; nil: they pressed Yes. Whether words are a yes is decided by the rules. */
    public func agreed(words: String? = nil) async -> Bool {
        let about = asked; asked = ""; yes = ""; if about.isEmpty { return false }
        if let words, await ask("yes", ["to": "send", "words": words])?["yes"] as? Bool != true { return false }; yes = about; return true
    }

    /** Before every press on a page. `words`: what can be read there, without the names of links and advertisements; `pays`: the app's own rules say that this press pays. Paying itself is always the person's. */
    public func shop(label: String, name: String, words: [String], title: String, host: String, pays: Bool) async -> Shop {
        guard store else { return .goes }; let a = await ask("shop", ["label": label, "name": name, "words": words, "title": title, "host": host, "pays": pays]); let tell = a?["tell"] as? String ?? ""; let why = a?["why"] as? String ?? "pay"
        switch a?["is"] as? String ?? (pays ? "theirs" : "") { case "never": return .never(why: why, tell: tell); case "theirs": return .theirs(why: why, tell: tell); default: return .goes }
    }

    /** A text was written. Never called for a password or a card. `many`: the field has room for many lines; `beside`: a button that sends stands there too. */
    public func wrote(_ text: String, label: String, hint: String = "", many: Bool, beside: Bool, in s: Sight) { open = true; pressed = false; stood = around(s) + [label]; if !flat(text).isEmpty { fields = Array((fields + [.init(label: label, text: flat(text))]).suffix(12)) }; tell("wrote", ["text": text, "at": s.at, "app": s.app, "field": ["label": label, "hint": hint, "many": many] as [String: Any], "beside": beside]) }
    /** Something was pressed that is no field: a button of this name, or Enter without one. */
    public func pressed(_ label: String, sends: Bool, in s: Sight) { pressed = true; if sends { stood = around(s) }; tell("pressed", ["label": label, "at": s.at, "sends": sends]) }
    /** Something else was done. `changed`: it can have changed what stands in a text. */
    public func did(changed: Bool) { tell("did", ["changed": changed]) }

    private func flat(_ t: String) -> String { t.split(whereSeparator: \.isWhitespace).joined(separator: " ") }
    /** A phone shows only a piece of a page. While no field that was written in is in sight, the others (a search, another form) say nothing of the text; then none is told, and that means "I cannot see it" and not "it has gone". */
    private func near(_ s: Sight) -> Bool { fields.isEmpty || s.fields.contains { f in fields.contains { (!$0.label.isEmpty && $0.label == f.label) || flat(f.text).contains($0.text) } } }
    private func view(_ s: Sight) -> [String: Any] { ["app": s.app, "at": s.at, "fields": near(s) ? s.texts.map(\.text) : [], "piece": !near(s), "buttons": Array(s.buttons.prefix(80)), "hand": s.hand] }
    /** An answer for which the hands may have to look again: a text that was sent leaves its field only after a moment. */
    private func slowly(_ first: [String: Any]?, _ look: @Sendable () async -> Sight) async -> [String: Any]? {
        var a = first
        for _ in 0..<40 { guard let now = a else { return nil }; if now["later"] as? Bool == true { a = await ask("more") } else if now["look"] as? Bool == true { try? await Task.sleep(for: .milliseconds(200)); a = await ask("more", ["view": view(look())]) } else { return now } }
        return nil
    }
    /** `tell`: not the end yet, and this goes to the AI. Else the person hears `say`. */
    public struct End: Sendable, Equatable { public let tell: String?; public let say: String; public let done: Bool }
    private func around(_ s: Sight) -> [String] { ([s.title] + s.words + s.buttons + s.fields.flatMap { [$0.label, $0.text] }).map { flat($0).lowercased() } }
    /** Words on the page prove that a text has gone only when they are new, and when somebody pressed something: this job, or the person in their turn. The label of its field stands there anyway. */
    private func proves(_ proof: String, _ now: Sight) -> Bool { let p = flat(proof).lowercased(); return !(open && !pressed && !now.hand) && !stood.contains { !p.isEmpty && $0.contains(p) } }
    /** Before the person is told that the job is done. `proof`: words on the page that the AI gives for it; `look`: a new look at the page. */
    public func ends(_ say: String, proof: String = "", now: Sight, look: @Sendable () async -> Sight) async -> End {
        guard let a = await slowly(ask("ends", ["say": say, "proof": proves(proof, now) ? proof : "", "view": view(now)]), look) else { return End(tell: nil, say: open ? "\(say) (I could not check whether it was sent, so have a look yourself.)" : say, done: true) }
        if let t = a["tell"] as? String { return End(tell: t, say: say, done: true) }
        return End(tell: nil, say: a["message"] as? String ?? say, done: a["status"] as? String ?? "done" == "done")
    }
    /** At the end of every job, for the next one. No answer: then what was open before counts as open still. */
    public func left(answer: String, done: Bool, last: Sight) async -> Left? {
        guard let a = await slowly(ask("left", ["answer": answer, "view": view(last)]), { last }) else { return old }
        guard let l = a["left"] as? [String: Any], l["open"] as? Bool == true || l["out"] as? Bool == true, let d = try? JSONSerialization.data(withJSONObject: l), let t = String(data: d, encoding: .utf8) else { return nil }
        return Left(kept: t, answer: answer, done: done, at: Date(), fields: fields)
    }
}
