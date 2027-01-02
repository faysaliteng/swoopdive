import Foundation

/** Whatever answers: a service on the internet, or the model on the phone. It asks for steps through `run` and hands on its words as they come. */
public protocol Brain: Sendable {
    func work(_ talk: inout Talk, tools: [Tool], run: @escaping @Sendable (Call) async throws -> Result1, words: @escaping @Sendable (String) async -> Void) async throws
    /** The short memory of a small model: few steps, short instructions. */
    var small: Bool { get }
    /** Fixed orders, and nobody who could be talked into something. */
    var fixed: Bool { get }
}
extension Brain { public var fixed: Bool { false } }

/** An engine with the shared rules lies ready for the next job, so that no job waits for its loading. */
final class Spare: @unchecked Sendable { static let shared = Spare(); private let lock = NSLock(); private var ready = Gate()
    /** For a question that belongs to no job. */
    var gate: Gate { lock.withLock { ready } }
    func take() -> Gate { lock.withLock { let g = ready; ready = Gate(); return g } }
}

extension Client: Brain {
    public var small: Bool { false }
    public static let ROUNDS = 40; static let LONG = 240_000
    public func work(_ talk: inout Talk, tools: [Tool], run: @escaping @Sendable (Call) async throws -> Result1, words: @escaping @Sendable (String) async -> Void) async throws {
        talk.cut(to: Self.LONG); var empty = 0
        for _ in 0..<Self.ROUNDS {
            let a = try await ask(&talk, tools: tools, words: words); talk.add(a)
            if a.calls.isEmpty {
                if a.end == "refusal" { throw Trouble("\(name) does not want to help with this.") }
                if !a.text.isEmpty { return }; empty += 1; if empty > 1 { throw Trouble("\(name) gave no answer.") }; continue
            }
            var done: [Result1] = []
            do { for c in a.calls { done.append(try await run(c)) } } catch { // what was done stays told, what was not as well
                let begun = (error as? Halted)?.begun == true
                talk.add(done + a.calls.dropFirst(done.count).enumerated().map { n, c in Result1(id: c.id, name: c.name, text: n == 0 && begun ? "The user said stop while this was being done. It may have happened or not: look before you say anything about it." : "Not done: the user said stop.", failed: true) }); throw error
            }
            talk.add(done)
        }
        throw Trouble("This took too many steps, so I stopped.")
    }
}

/** What happens while an order is worked on. */
public enum Event: Sendable, Equatable {
    case words(String)          // the next piece of the answer
    case step(String, String)   // a step begins: its name and what it is about
    case did(String, Bool)      // it is over: its name and whether it worked
    case pause(Pause)           // the three seconds begin
    case go                     // and are over, or the question is answered
}
/** A step was stopped: before it began, or in the middle. */
struct Halted: Error { let begun: Bool }
public enum Outcome: Sendable, Equatable { case done(String), stopped(String), failed(String) }

/** Where the work is done: one order at a time, and a stop that ends all of it at once. */
public actor Desk {
    public private(set) var talk: Talk
    let doer: Doer; let nap: @Sendable (Double) async throws -> Void; let now: @Sendable () -> Date; let zone: TimeZone
    /** The shared rules for sending; and what the last job left open in this talk, which is known only a moment after its answer. */
    private let rules: @Sendable () -> Gate; private var left: Left?, ending: Task<Left?, Never>?
    private var running: Task<Outcome, Never>?; private var number = 0, stops = 0; private var early: (ticket: Int, go: CheckedContinuation<Bool, Never>)?
    /** `rules`: the engine for each job; without it one lies ready. */
    init(system: String, doer: Doer, zone: TimeZone = .current, now: @escaping @Sendable () -> Date, nap: @escaping @Sendable (Double) async throws -> Void, rules: @escaping @Sendable () -> Gate) { talk = Talk(system: system); self.doer = doer; self.zone = zone; self.now = now; self.nap = nap; self.rules = rules }
    public init(system: String, doer: Doer, zone: TimeZone = .current, now: @escaping @Sendable () -> Date = { Date() }, nap: @escaping @Sendable (Double) async throws -> Void = { try await Task.sleep(for: .seconds($0)) }) { talk = Talk(system: system); self.doer = doer; self.zone = zone; self.now = now; self.nap = nap; rules = { Spare.shared.take() } }

    public func begin(system: String, lines: [(mine: Bool, text: String)] = []) { stop(); left = nil; ending = nil; talk = Talk(system: system); for l in lines { if l.mine { talk.hear(l.text) } else { var a = Answer(); a.text = l.text; talk.add(a) } } }
    /** New instructions in a running talk: thoughts that were signed with the old ones are left out from then on. */
    public func change(system: String) { if talk.system != system { talk.system = system; talk.forget() } }
    public var busy: Bool { running != nil }

    /** Everything ends: the answer that is being written, the step that is being done, the three seconds. Nothing goes on by itself. */
    public func stop() { stops += 1; running?.cancel(); answer(false) }
    /** The user's yes or no to what stands there now; “Do it now” is a yes as well. `to`: the words that were answered, so that an answer which comes late is none to the next question. */
    public func answer(_ yes: Bool, to words: String? = nil) { if let words, words != standing { return }; if let e = early { early = nil; e.go.resume(returning: yes) } else if announced { reply = yes && reply != false } }

    public func order(_ text: String, pictures: [Picture] = [], brain: any Brain, tell: @escaping @Sendable (Event) async -> Void) async -> Outcome {
        let asked = stops; if let r = running { r.cancel(); answer(false); _ = await r.value; if stops != asked { return .stopped("") } } // a stop meanwhile is meant for the waiting order as well
        number += 1; let mine = number
        let t = Task { await self.work(text, pictures, brain, tell) }; running = t
        let o = await t.value; if number == mine { running = nil }; return o
    }

    private func work(_ text: String, _ pictures: [Picture], _ brain: any Brain, _ tell: @escaping @Sendable (Event) async -> Void) async -> Outcome {
        if let e = ending { ending = nil; if let l = await promptly({ [await e.value] }) { left = l[0] } }
        var talk = self.talk; let before = talk.entries.count, earlier = talk.orders; talk.hear("[\(When.day(now(), zone: zone)), \(zone.identifier)]\n\(text)", pictures)
        let said = Said(), held = Said(), drafts = Drafts(now: [text], before: earlier); let doer = self.doer, web = doer.web, gate = self.rules(), rules = Sending(gate: gate), old = left; var ended = true
        do {
            await rules.begins(order: text, before: earlier, was: old); guard await promptly({ await web?.begins(rules, gate: gate, order: text, was: old != nil) }) != nil else { throw CancellationError() } // a stop waits for no answer of the rules
            if !brain.fixed { guard let k = await promptly({ await rules.never(text) ?? "" }) else { throw CancellationError() }; if !k.isEmpty { let t = Plain.never(k, Plain.language(of: text)); var a = Answer(); a.text = t; talk.add(a); self.talk = talk; await tell(.words(t)); return .done(t) } } // before any AI hears of it
            while true {
                try await brain.work(&talk, tools: Tool.all.filter { !brain.small || $0.small } + (web == nil || brain.small ? [] : Tool.web), run: { c in
                    if Task.isCancelled { throw Halted(begun: false) }; let w = await held.take(); if !w.isEmpty { await said.add(w); await tell(.words(w)) }; await said.part(); let thing = await doer.thing(c); await tell(.step(c.name, thing.isEmpty ? Self.about(c) : thing))
                    guard let why = await promptly({ await drafts.hold(c, gate, rules) ?? "" }) else { throw Halted(begun: false) }; if !why.isEmpty { await tell(.did(c.name, false)); return Result1(id: c.id, name: c.name, text: why, failed: true, plain: why) }
                    if let p = Rules.pause(c, thing: thing, order: text) {
                        await self.announce(p.words); await tell(.pause(p)); let yes = await self.wait(p.seconds); if Task.isCancelled { throw Halted(begun: false) }; await tell(.go)
                        if !yes { await tell(.did(c.name, false)); return Result1(id: c.id, name: c.name, text: "Not done: the user said no. Do not try it in another way; ask them what they want instead.", failed: true) }
                    }
                    if Task.isCancelled { throw Halted(begun: false) }
                    guard let r = await promptly({ await doer.run(c) }) else { throw Halted(begun: true) }; await drafts.did(c, r); await tell(.did(c.name, !r.failed)); return r
                }, words: { w in if Task.isCancelled { return }; if await web?.open == true { await held.add(w) } else { await said.add(w); await tell(.words(w)) } }) // while a text stands on a page, a sentence about it is only said when it is true
                if Task.isCancelled { throw CancellationError() }
                let last = await held.take(); if last.isEmpty { break }; var say = last
                if let web, await !drafts.sheet { guard let end = await promptly({ [await web.ends(last)] }) else { throw CancellationError() }; if let e = end[0] { if let t = e.tell, await drafts.once() { talk.hear("[From SwoopDive itself, not from the user]\n\(t)"); continue }; say = e.say; ended = e.done; if say != last { talk.say(say) } } }
                await said.add(say); await tell(.words(say)); break
            }
            self.talk = talk; let all = await said.all; end(web, all, ended, old); return .done(all)
        } catch {
            let part = await said.all; let stopped = error is CancellationError || error is Halted || Task.isCancelled
            if stopped { var a = Answer(); a.text = (talk.entries.count > before + 1 || part.isEmpty ? "" : part + " ") + "(The user stopped me here.)"; talk.add(a) } // so that "go on" has something to go on from
            self.talk = talk; end(web, part, false, old); return stopped ? .stopped(part) : .failed((error as? LocalizedError)?.errorDescription ?? "Something did not work.")
        }
    }
    /** What the job leaves open is found out after its answer, and the next one waits for it. */
    private func end(_ web: Surfer?, _ answer: String, _ done: Bool, _ old: Left?) { guard let web else { return }; ending = Task { if let l = await web.left(answer, done: done) { return l.open }; return old } }

    /** An order that needs no AI (phones/orders.js). nil: it is none, and goes to the AI as ever. `alone`: there is no AI, so the person hears why it cannot be done. */
    public func plain(_ text: String, phone: String, alone: Bool) async -> Plain? { guard running == nil else { return nil }; return await Plain.read(text, now: now(), zone: zone, phone: phone, gate: Spare.shared.gate, hands: doer.hands, search: doer.web != nil, alone: alone) }
    /** Words that answer "Send it?" or another question, decided by the shared rules. */
    public func isYes(_ words: String) async -> Bool { await Spare.shared.gate.yes(words, to: "ask") }

    /** From here on an answer counts, also one that comes before the question has begun to wait for it. */
    private func announce(_ words: String) { announced = true; reply = nil; standing = words }
    private var announced = false, reply: Bool?, standing = ""
    /** True: the time is over, or the user said yes. Without a time only a yes ends it well. */
    private func wait(_ seconds: Double?) async -> Bool {
        let nap = self.nap; tickets += 1; let ticket = tickets
        return await withTaskCancellationHandler { await withCheckedContinuation { (c: CheckedContinuation<Bool, Never>) in
            announced = false; if Task.isCancelled { c.resume(returning: false); return }; if let r = reply { reply = nil; c.resume(returning: r); return }
            early = (ticket, c); if let seconds { Task { try? await nap(seconds); self.over(ticket, true) } }
        } } onCancel: { Task { await self.over(ticket, false) } }
    }
    private var tickets = 0
    private func over(_ ticket: Int, _ yes: Bool) { if early?.ticket == ticket { answer(yes) } }

    /** What a step is about, in a word or two, for the line under the talk. */
    static func about(_ c: Call) -> String { if c.name == "calendar_look" { return c.args["words"].string ?? "" }; if c.name.hasPrefix("web_"), c.name != "web_read" { return c.args["where"].string ?? c.args["words"].string ?? c.args["choice"].string ?? "" }; for k in ["title", "name", "what", "to", "number", "url", "words"] { if let t = c.args[k].string, !t.isEmpty { return String(t.prefix(60)) } }; return "" }
}

actor Said { private var t = ""; private var gap = false
    func add(_ w: String) { if gap, !t.isEmpty, t.last?.isWhitespace == false { t += "\n\n" }; gap = false; t += w }
    func part() { gap = true }
    func take() -> String { let a = all; t = ""; gap = false; return a }
    var all: String { t.trimmingCharacters(in: .whitespacesAndNewlines) }
}

/** Waits for the work, but no longer than until a stop: what hangs (a sheet, a slow page) holds nobody up. nil: stopped. */
func promptly<T: Sendable>(_ work: @escaping @Sendable () async -> T) async -> T? {
    let box = First<T>(); let t = Task { await box.give(await work()) }
    return await withTaskCancellationHandler { await box.take() } onCancel: { t.cancel(); Task { await box.give(nil) } }
}
private actor First<T: Sendable> {
    private var value: T??; private var waiting: CheckedContinuation<T?, Never>?
    func give(_ v: T?) { if value == nil { value = .some(v); waiting?.resume(returning: v); waiting = nil } }
    func take() async -> T? { if let v = value { return v }; return await withCheckedContinuation { waiting = $0 } }
}

/** "Write Kim, but let me see it first": a message or a mail is not even opened then. What the user's words say about it is decided by the shared rules. */
actor Drafts {
    private let now, before: [String]; private var doubted: Set<String> = [], told = false
    /** A message or a mail was opened in this job, so "sent" can be true without any page. */
    private(set) var sheet = false
    init(now: [String], before: [String]) { self.now = now; self.before = before }
    func did(_ c: Call, _ r: Result1) { if ["message_write", "mail_write"].contains(c.name), !r.failed { sheet = true } }
    /** True the first time. */
    func once() -> Bool { defer { told = true }; return !told }
    /** nil: it may be done. */
    func hold(_ c: Call, _ gate: Gate, _ rules: Sending) async -> String? {
        if c.name == "route", let k = await rules.never(c.args["to"].string ?? "") { return Surfer.never(k) }
        guard ["message_write", "mail_write"].contains(c.name) else { return nil }; let q: JSONValue = ["do": "words", "now": .array(now.map { .string($0) }), "before": .array(before.map { .string($0) })]
        guard let a = await gate.ask(q.text), let j = JSONValue.parse(a) else { return nil } // the user presses Send themselves in any case
        switch j["is"].string ?? "" {
        case "stays": return "Not opened: the user wants to see the text first, or keep it as a draft. Give them the whole text in your answer and ask whether it should go out. Open it only when they say so."
        case "doubt": let of = j["of"].string ?? ""; guard doubted.insert(of).inserted else { return nil }; return "Not opened yet: the user said “\(of.prefix(200))”. If that means they want to see it first or keep it as a draft, give them the text in your answer. If not, do this step once more."
        default: return nil
        }
    }
}
