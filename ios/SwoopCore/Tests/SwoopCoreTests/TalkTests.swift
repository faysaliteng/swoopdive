import Foundation
import Testing
@testable import SwoopCore

@Suite struct TalkTests {
    /** The whole way in both formats: look up, write, tell the truth about it. */
    @Test(arguments: ["anthropic", "openai", "xai", "deepseek", "perplexity", "other"]) func anOrderWithTwoSteps(_ service: String) async {
        let phone = MadeUpPhone(contacts: [Person(name: "Ana Field", numbers: ["+1 555 0100"])]); let claudes = service == "anthropic"
        let wire = Script(claudes ? [.init(lines: claude("I look.", thought: "hm", step: ("t1", "contacts_look", ["name": "ana"]))), .init(lines: claude(step: ("t2", "message_write", ["to": "P1", "text": "I am “late”, 10 min 🙂"]))), .init(lines: claude("It is on its way."))]
            : [.init(lines: chat("I look.", thought: "hm", steps: [("t1", "contacts_look", #"{"name":"ana"}"#)])), .init(lines: chat(steps: [("t2", "message_write", #"{"to":"P1","text":"I am “late”, 10 min 🙂"}"#)])), .init(lines: chat("It is on its way."))])
        let log = Log(); let o = await desk(phone).order("Tell Ana I am late", brain: client(service, wire)) { await log.add($0) }
        #expect(o == .done("I look.\n\nIt is on its way.")); #expect(await phone.sheets == ["message +1 555 0100: I am “late”, 10 min 🙂"])
        #expect(await log.events.contains(.step("contacts_look", "ana"))); #expect(await log.events.contains(.did("message_write", true)))
        let last = wire.bodies[2].text; #expect(last.contains("Ana Field: P1")); #expect(!wire.bodies.contains { $0.text.contains("555") }, "the number went to the service"); #expect(await log.events.contains(.step("message_write", "Ana Field"))); #expect(last.contains("The user pressed Send"))
        let r = wire.requests[0]; #expect(r.url?.path().hasSuffix(claudes ? "/v1/messages" : "/chat/completions") == true)
        #expect(r.value(forHTTPHeaderField: claudes ? "x-api-key" : "authorization") == (claudes ? "test-key-123" : "Bearer test-key-123")); #expect(!String(decoding: r.httpBody!, as: UTF8.self).contains("test-key"))
        #expect(wire.bodies[0].text.contains("[Friday 2027-01-01T09:00, GMT]")); if service == "deepseek" { #expect(wire.bodies[1].text.contains(#""reasoning_content":"hm""#)) }
    }
    @Test func theTalkOnlyGrows() async { // or the cache and the signed thoughts are lost
        let wire = Script((1...3).map { .init(lines: claude("A\($0).", thought: "t\($0)")) }); let d = desk(); let c = client("anthropic", wire); for i in 1...3 { _ = await d.order("Q\(i)", brain: c) { _ in } }
        func bare(_ j: JSONValue) -> [String] { j["messages"].array.map { m in m["content"].array.map { var o = $0.object!; o["cache_control"] = nil; return JSONValue.object(o).text }.joined() } }
        let (a, b, e) = (bare(wire.bodies[0]), bare(wire.bodies[1]), bare(wire.bodies[2])); #expect(Array(b.prefix(a.count)) == a); #expect(Array(e.prefix(b.count)) == b); #expect(e.count == 5)
        #expect(wire.bodies[2]["messages"].array.last?["content"].array.last?["cache_control"]["type"] == "ephemeral")
    }
    @Test func aBrokenStepIsNotDoneHalf() async {
        let phone = MadeUpPhone(); let wire = Script([.init(lines: chat(steps: [("t1", "calendar_add", #"{"title":"Lunch","start":"2027-01-0"#)])), .init(lines: chat("Once more."))])
        _ = await desk(phone).order("Lunch", brain: client("openai", wire)) { _ in }; #expect(await phone.calendar.isEmpty); #expect(wire.bodies[1].text.contains("did not come whole"))
    }
    @Test func refusalsOfTheQuestionArePutRight() async {
        func no(_ m: String, _ s: Int = 400) -> Script.Reply { .init(status: s, lines: [JSONValue.object(["error": ["message": .string(m)]]).text]) }
        let wire = Script([no("Unsupported parameter: 'reasoning_effort'"), .init(lines: chat("Yes."))]); #expect(await desk().order("x", brain: client("openai", wire, model: "gpt-6.1")) { _ in } == .done("Yes."))
        #expect(wire.bodies[0]["reasoning_effort"] == "low"); #expect(wire.bodies[1]["reasoning_effort"].isNull)
        let busy = Script([no("slow down", 429), no("", 529), .init(lines: claude("Yes."))]); #expect(await desk().order("x", brain: client("anthropic", busy)) { _ in } == .done("Yes."))
        for (r, w) in [(no("bad test-key-123 key", 401), "does not accept the key"), (no("no such model", 404), "does not know the model"), (no("insufficient_quota", 429), "used up")] {
            let s = Script([r, r, r]); guard case .failed(let t) = await ask(client("deepseek", s)) else { Issue.record("no mistake"); continue }; #expect(t.contains(w)); #expect(!t.contains("test-key-123"), "the key stands in a message"); #expect(!t.contains("It says") && !t.contains("insufficient") && !t.contains("bad "), "the raw words of the service: \(t)")
        }
        let long = Script([no("prompt is too long: 210000 tokens > 200000 maximum"), .init(lines: claude("Yes."))]); let d = desk(); await d.begin(system: "S", lines: (0..<20).flatMap { [(true, "q\($0) " + String(repeating: "x", count: 500)), (false, "a\($0)")] })
        #expect(await d.order("x", brain: client("anthropic", long)) { _ in } == .done("Yes.")); #expect(long.bodies[1]["messages"].array.count < long.bodies[0]["messages"].array.count); #expect(long.bodies[1]["messages"][0]["role"] == "user")
    }
    @Test func aStreamThatBreaksOffIsNoAnswer() async {
        let s = Script([.init(lines: Array(claude("Half an", thought: nil).prefix(3)) + [data(["type": "error", "error": ["type": "api_error", "message": "Broken"]])])]); guard case .failed(let t) = await ask(client("anthropic", s)) else { Issue.record("taken for an answer"); return }; #expect(t == "Claude broke off its answer. Please ask again.")
    }
    /** No answer of a service comes to the person in its own raw words, whatever it says. */
    @Test(arguments: [400, 401, 402, 403, 404, 409, 413, 418, 429, 500, 529]) func nothingRaw(_ status: Int) async {
        let raw = #"{"error":{"type":"invalid_request_error","message":"RAW messages.0.content: Input should be a valid list <html>"}}"#, s = Script((0..<4).map { _ in .init(status: status, lines: [raw]) })
        guard case .failed(let t) = await ask(client("openai", s)) else { Issue.record("no mistake"); return }; #expect(!t.contains("RAW") && !t.contains("invalid_request") && !t.contains("<") && !t.contains("{"), "\(t)"); #expect(t.hasPrefix("GPT ") || t.hasPrefix("The limit") || t.hasPrefix("There is no credit"), "\(t)")
    }
    @Test func nothingRawInTheMiddle() async {
        for (raw, w) in [("RAW overloaded", "too many questions"), ("RAW billing hard limit", "used up"), ("RAW x", "broke off")] { let s = Script((0..<3).map { _ in .init(lines: [data(["error": ["message": .string(raw)]])]) }); guard case .failed(let t) = await ask(client("openai", s)) else { Issue.record("taken for an answer"); continue }; #expect(t.contains(w) && !t.contains("RAW"), "\(t)") }
    }
    @Test func aTalkFromBeforeIsKnown() async {
        let wire = Script([.init(lines: claude("Blue."))]); let d = desk(); await d.begin(system: "S", lines: [(true, "My colour is blue"), (false, "Nice.")]); _ = await d.order("Which?", brain: client("anthropic", wire)) { _ in }; #expect(wire.bodies[0].text.contains("My colour is blue"))
    }
    @Test func picturesGoAlong() async {
        let p = Picture(data: Data([1, 2, 3])); for s in ["anthropic", "openai"] {
            let wire = Script(s == "anthropic" ? [.init(lines: claude(step: ("t", "picture_get", ["from": "camera"]))), .init(lines: claude("A cat."))] : [.init(lines: chat(steps: [("t", "picture_get", #"{"from":"camera"}"#)])), .init(lines: chat("A cat."))])
            #expect(await desk(MadeUpPhone(picture: p)).order("What is this?", brain: client(s, wire)) { _ in } == .done("A cat.")); #expect(wire.bodies[1].text.contains("AQID"))
        }
    }
}
