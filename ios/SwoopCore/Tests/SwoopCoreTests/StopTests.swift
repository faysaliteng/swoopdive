import Foundation
import Testing
@testable import SwoopCore

/** The hardest first: a stop ends everything at once, wherever the work is. */
@Suite(.serialized) struct StopTests {
    func stopped(_ d: Desk, _ brain: any Brain, _ text: String, when: @escaping @Sendable (Event) -> Bool, log: Log = Log()) async -> (Outcome, Double) {
        let asked = OSAllocated(); let o = await d.order(text, brain: brain) { e in await log.add(e); if when(e), asked.first() { Task { asked.mark(); await d.stop() } } }
        return (o, asked.since())
    }

    @Test func inTheMiddleOfTheWords() async {
        let wire = Script([.init(lines: claude((0..<400).map { "w\($0)" }.joined(separator: " ")), gap: 0.01)]); let d = desk(); let log = Log()
        let (o, t) = await stopped(d, client("anthropic", wire), "Tell me a long story", when: { $0 == .words(" w5") }, log: log)
        guard case .stopped(let said) = o else { Issue.record("not stopped: \(o)"); return }
        #expect(said.hasPrefix("w0 w1") && !said.contains("w60")); #expect(t < 0.1, "\(t) s"); let n = await log.events.count
        try? await Task.sleep(for: .seconds(0.3)); #expect(await log.events.count == n, "words came after the stop"); #expect(wire.closed == 1, "the connection is still open"); #expect(await d.busy == false)
    }
    @Test func whileTheServiceIsSilent() async {
        let wire = Script([.init(lines: [], hangs: true)]); let d = desk(); let t0 = ContinuousClock.now
        Task { try? await Task.sleep(for: .seconds(0.1)); await d.stop() }
        #expect(await d.order("Hello", brain: client("deepseek", wire)) { _ in } == .stopped("")); #expect(t0.duration(to: .now) < .seconds(0.3))
    }
    @Test func whileAStepHangs() async { // a sheet that is open, a page that does not come
        let wire = Script([.init(lines: claude(step: ("t1", "message_write", ["to": "+100200300", "text": "Hi"]))), .init(lines: claude("Sent."))]); let d = desk(MadeUpPhone(slow: 2, deaf: true))
        let (o, t) = await stopped(d, client("anthropic", wire), "Write to him", when: { if case .step = $0 { return true }; return false })
        #expect(o == .stopped("")); #expect(t < 0.1, "\(t) s"); #expect(wire.requests.count == 1, "it went on by itself")
    }
    /** The shared rules hang, and an answer of them is given two seconds: a stop waits for none of it. */
    @Test func whileTheRulesHang() async {
        let hangs = "function swoopRules() { var n = 0; var end = Date.now() + 1500; while (Date.now() < end) n++; return '{}'; }"
        func one(_ stopAt: Double, _ wire: Script, _ phone: MadeUpPhone = MadeUpPhone()) async -> (Outcome, Double) { let d = Desk(system: "S", doer: Doer(hands: phone, own: OwnShelf(shelf()), zone: UTC), zone: UTC, now: { at("2027-01-01T09:00") }, nap: { _ in }, rules: { Gate(rules: hangs) }), asked = OSAllocated(); Task { try? await Task.sleep(for: .seconds(stopAt)); asked.mark(); await d.stop() }; let o = await d.order("Write to him", brain: client("anthropic", wire)) { _ in }; return (o, asked.since()) }
        let wire = Script([.init(lines: claude("Hello"))]); let (o, t) = await one(0.3, wire); #expect(o == .stopped("")); #expect(t < 0.1, "\(t) s"); #expect(wire.requests.isEmpty, "nobody was asked any more")
    }
    @Test func inTheThreeSeconds() async {
        let phone = MadeUpPhone(calendar: [Happening(id: "E1", title: "Dentist", start: at("2027-01-02T10:00"), end: at("2027-01-02T11:00"))])
        let wire = Script([.init(lines: claude(step: ("t1", "calendar_delete", ["id": "E1"]))), .init(lines: claude("Gone."))]); let d = desk(phone)
        let (o, t) = await stopped(d, client("anthropic", wire), "Make room tomorrow", when: { if case .pause = $0 { return true }; return false })
        #expect(o == .stopped("")); #expect(t < 0.1, "\(t) s"); #expect(await phone.calendar.count == 1, "it was deleted after a stop")
    }
    @Test func alsoTheOrderThatWaits() async {
        let wire = Script([.init(lines: [], hangs: true), .init(lines: claude("Second."))]); let d = desk()
        // the first hangs in a step that hears nothing; the second has just been said and waits for it
        let slow = Slow(); async let a = d.order("One", brain: slow) { _ in }; try? await Task.sleep(for: .seconds(0.05)); async let b = d.order("Two", brain: client("anthropic", wire)) { _ in }; try? await Task.sleep(for: .seconds(0.05)); await d.stop()
        _ = await a; #expect(await b == .stopped("")); #expect(wire.requests.isEmpty, "the waiting order was worked on after the stop")
    }
    @Test func afterwardsTheTalkGoesOn() async {
        let wire = Script([.init(lines: claude(thought: "hm", step: ("t1", "web_read", ["url": "example.com"]))), .init(lines: claude("Here I am."))]); let d = desk(MadeUpPhone(slow: 0)); let c = client("anthropic", wire)
        _ = await d.order("Read it", brain: c) { e in if case .step = e { await d.stop() } }
        #expect(await d.order("Are you there?", brain: c) { _ in } == .done("Here I am."))
        // every step has its result, the roles take turns, the signed thought is unchanged
        let m = wire.bodies[1]["messages"].array; #expect(m.map { $0["role"].string } == ["user", "assistant", "user", "assistant", "user"])
        #expect(m[1]["content"][0] == ["type": "thinking", "thinking": "hm", "signature": "SIG=="]); #expect(m[2]["content"][0]["tool_use_id"] == "t1"); #expect(m[2]["content"][0]["is_error"] == true)
    }
    @Test func aNewOrderTakesTheOldOnesPlace() async {
        let wire = Script([.init(lines: claude((0..<400).map(String.init).joined(separator: " ")), gap: 0.01), .init(lines: claude("Second."))]); let d = desk(); let c = client("anthropic", wire)
        async let a = d.order("One", brain: c) { _ in }; try? await Task.sleep(for: .seconds(0.1))
        #expect(await d.order("Two", brain: c) { _ in } == .done("Second.")); if case .stopped = await a {} else { Issue.record("the first went on") }
    }
}
/** When was the stop given? */
final class OSAllocated: @unchecked Sendable { private let l = NSLock(); private var used = false; private var t: ContinuousClock.Instant?
    func first() -> Bool { l.withLock { defer { used = true }; return !used } }; func mark() { l.withLock { t = .now } }
    func since() -> Double { l.withLock { t.map { let d = $0.duration(to: .now).components; return Double(d.seconds) + Double(d.attoseconds) / 1e18 } ?? 99 } } }
/** An answerer that hears no stop for a while. */
struct Slow: Brain { var small: Bool { false }; func work(_ talk: inout Talk, tools: [Tool], run: @escaping @Sendable (Call) async throws -> Result1, words: @escaping @Sendable (String) async -> Void) async throws { await Task.detached { try? await Task.sleep(for: .seconds(0.3)) }.value } }
