import Foundation

/** Whatever answers: a service on the internet, or the model on the phone. It asks for steps through `run` and hands on its words as they come. */
public protocol Brain: Sendable {
    func work(_ talk: inout Talk, tools: [Tool], run: @escaping @Sendable (Call) async throws -> Result1, words: @escaping @Sendable (String) async -> Void) async throws
    /** The short memory of a small model: few steps, short instructions. */
    var small: Bool { get }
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
    private var running: Task<Outcome, Never>?; private var number = 0, stops = 0; private var early: (ticket: Int, go: CheckedContinuation<Bool, Never>)?
    public init(system: String, doer: Doer, zone: TimeZone = .current, now: @escaping @Sendable () -> Date = { Date() }, nap: @escaping @Sendable (Double) async throws -> Void = { try await Task.sleep(for: .seconds($0)) }) { talk = Talk(system: system); self.doer = doer; self.zone = zone; self.now = now; self.nap = nap }

    public func begin(system: String, lines: [(mine: Bool, text: String)] = []) { stop(); talk = Talk(system: system); for l in lines { if l.mine { talk.hear(l.text) } else { var a = Answer(); a.text = l.text; talk.add(a) } } }
    /** New instructions in a running talk: thoughts that were signed with the old ones are left out from then on. */
    public func change(system: String) { if talk.system != system { talk.system = system; talk.forget() } }
    public var busy: Bool { running != nil }

    /** Everything ends: the answer that is being written, the step that is being done, the three seconds. Nothing goes on by itself. */
    public func stop() { stops += 1; running?.cancel(); answer(false) }
    /** “Do it now” instead of waiting, and the yes to a question. */
    public func hurry() { answer(true) }
    /** The user's yes or no to what stands there now. */
    public func answer(_ yes: Bool) { let e = early; early = nil; e?.go.resume(returning: yes) }

    public func order(_ text: String, pictures: [Picture] = [], brain: any Brain, tell: @escaping @Sendable (Event) async -> Void) async -> Outcome {
        let asked = stops; if let r = running { r.cancel(); answer(false); _ = await r.value; if stops != asked { return .stopped("") } } // a stop meanwhile is meant for the waiting order as well
        number += 1; let mine = number
        let t = Task { await self.work(text, pictures, brain, tell) }; running = t
        let o = await t.value; if number == mine { running = nil }; return o
    }

    private func work(_ text: String, _ pictures: [Picture], _ brain: any Brain, _ tell: @escaping @Sendable (Event) async -> Void) async -> Outcome {
        var talk = self.talk; let before = talk.entries.count; talk.hear("[\(When.day(now(), zone: zone)), \(zone.identifier)]\n\(text)", pictures)
        let said = Said(); let doer = self.doer
        do {
            try await brain.work(&talk, tools: Tool.all.filter { !brain.small || $0.small } + (doer.web == nil || brain.small ? [] : Tool.web), run: { c in
                if Task.isCancelled { throw Halted(begun: false) }; await said.part(); let thing = await doer.thing(c); await tell(.step(c.name, thing.isEmpty ? Self.about(c) : thing))
                if let p = Rules.pause(c, thing: thing, order: text) {
                    await tell(.pause(p)); let yes = await self.wait(p.seconds); if Task.isCancelled { throw Halted(begun: false) }; await tell(.go)
                    if !yes { await tell(.did(c.name, false)); return Result1(id: c.id, name: c.name, text: "Not done: the user said no. Do not try it in another way; ask them what they want instead.", failed: true) }
                }
                if Task.isCancelled { throw Halted(begun: false) }
                guard let r = await promptly({ await doer.run(c) }) else { throw Halted(begun: true) }; await tell(.did(c.name, !r.failed)); return r
            }, words: { w in if !Task.isCancelled { await said.add(w); await tell(.words(w)) } })
            if Task.isCancelled { throw CancellationError() }
            self.talk = talk; return .done(await said.all)
        } catch {
            let part = await said.all; let stopped = error is CancellationError || error is Halted || Task.isCancelled
            if stopped { var a = Answer(); a.text = (talk.entries.count > before + 1 || part.isEmpty ? "" : part + " ") + "(The user stopped me here.)"; talk.add(a) } // so that "go on" has something to go on from
            self.talk = talk; return stopped ? .stopped(part) : .failed((error as? LocalizedError)?.errorDescription ?? "Something did not work.")
        }
    }

    /** True: the time is over, or the user said yes. Without a time only a yes ends it well. */
    private func wait(_ seconds: Double?) async -> Bool {
        let nap = self.nap; tickets += 1; let ticket = tickets
        return await withTaskCancellationHandler { await withCheckedContinuation { (c: CheckedContinuation<Bool, Never>) in
            if Task.isCancelled { c.resume(returning: false); return }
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
