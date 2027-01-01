import Foundation
import Testing
@testable import SwoopCore

/** The computer's rules for sending in Apple's JavaScriptCore: every case of phones/cases has to get the very same answer as in Node and on Android. */
struct GateTests {
    private func cases() -> [String: Any] { var d = URL(fileURLWithPath: #filePath); for _ in 0..<5 { d.deleteLastPathComponent() }; return try! JSONSerialization.jsonObject(with: Data(contentsOf: d.appendingPathComponent("phones/cases/cases.json"))) as! [String: Any] }
    private func text(_ q: Any) -> String { String(data: try! JSONSerialization.data(withJSONObject: q), encoding: .utf8)! }

    @Test func `every case gets the computer's answer`() async {
        let all = cases(); let answers = all["answers"] as! [String]; var n = 0; var wrong: [String] = []; var most = 0.0; let g = Gate(seconds: 60); _ = await g.ask("{}")
        func same(_ g: Gate, _ x: [String: Any]) async { n += 1; let t = Date(); let a = await g.ask(text(x["ask"]!)); most = max(most, Date().timeIntervalSince(t)); let right = answers[x["gives"] as! Int]; if a != right { wrong.append("\(text(x["ask"]!).prefix(160)) gives \(a ?? "nothing")") } }
        let from = Date(); for x in all["cases"] as! [[String: Any]] { await same(g, x) }; let took = Date().timeIntervalSince(from)
        for t in all["talks"] as! [[String: Any]] { let one = Gate(seconds: 60); for x in t["steps"] as! [[String: Any]] { await same(one, x) } }
        print("gate: \(n) answers, \(wrong.count) wrong, \(Int(took * 1000)) ms for the cases, the slowest \(Int(most * 1000)) ms"); #expect(n > 3000); #expect(wrong.isEmpty, "\(wrong.prefix(5))")
    }
    private let chat = Sight(app: "Chat", at: "chat.example", title: "Chat", to: "Kim", fields: [.init(label: "Message", text: "hello there Kim, I come at six")], buttons: ["Send"])
    @Test func `a file that is missing, broken or without an end lets nothing go out unasked`() async {
        for file in ["", "function swoopRules( {", "function swoopRules() { var n = 0; var end = Date.now() + 6000; while (Date.now() < end) n++; return '{}'; }"] {
            let s = Sending(gate: Gate(rules: file)); await s.begins(order: "Tell Kim hello"); let from = Date(); let m = await s.may(chat, label: "Send", sends: true); #expect(m == .ask(to: "Kim", text: "hello there Kim, I come at six", place: "Chat")); #expect(Date().timeIntervalSince(from) < 2.6)
            #expect(await !s.agreed(words: "hm")); #expect(await s.may(chat, label: "Send", sends: true) != .goes); #expect(await s.agreed()); #expect(await s.may(chat, label: "Send", sends: true) == .goes); #expect(await s.may(chat, label: "Send", sends: true) != .goes)
        }
    }
    @Test func `a text goes out only after a yes to it`() async {
        let s = Sending(); await s.begins(order: "Tell Kim that I come at six and send it"); await s.wrote("hello there Kim, I come at six", label: "Message", many: true, beside: true, in: chat); #expect(await s.may(chat, label: "Send", sends: true) == .ask(to: "Kim", text: "hello there Kim, I come at six", place: "Chat"))
        #expect(await !s.agreed(words: "who is that?")); #expect(await s.may(chat, label: "Send", sends: true) != .goes); #expect(await s.agreed(words: "yes, send it"))
        var other = chat; other.to = "Ben"; #expect(await s.may(other, label: "Send", sends: true) == .ask(to: "Ben", text: "hello there Kim, I come at six", place: "Chat")); #expect(await s.agreed()); #expect(await s.may(other, label: "Send", sends: true) == .goes)
    }
    @Test func `a draft is held, and known in the next job`() async {
        let s = Sending(); await s.begins(order: "Write Kim that I come at six, but let me see it first"); await s.wrote("hello there Kim, I come at six", label: "Message", many: true, beside: true, in: chat); guard case .held = await s.may(chat, label: "Send", sends: true) else { Issue.record("it was not held"); return }
        let l = await s.left(answer: "It is written and not sent yet. Shall I send it?", done: true, last: chat); #expect(l != nil)
        let next = Sending(); await next.begins(order: "yes", was: l); guard case .ask = await next.may(chat, label: "Send", sends: true) else { Issue.record("in a store build it is shown once more"); return }
    }
    @Test func `sent is not said when nothing was pressed`() async {
        let s = Sending(); await s.begins(order: "Tell Kim that I come at six"); await s.wrote("hello there Kim, I come at six", label: "Message", many: true, beside: true, in: chat); let see = chat
        let one = await s.ends("The message is sent.", now: see) { see }; #expect(one.tell?.contains("Not the end yet") == true); let two = await s.ends("The message is sent.", now: see) { see }; #expect(two.tell == nil); #expect(!two.done); #expect(two.say.contains("not sent"))
    }
    @Test func `the person pays, and some things are not bought`() async {
        let s = Sending(); #expect(await s.never("order me vape pods") == "tobacco"); #expect(await s.never("order a pizza") == nil)
        #expect(await s.shop(label: "Add to basket", name: "Rain jacket", words: ["In stock", "Free delivery"], title: "Rain jacket", host: "shop.example", pays: false) == .goes)
        guard case .theirs("pay", _) = await s.shop(label: "Place order", name: "Basket", words: [], title: "Basket", host: "shop.example", pays: true), case .theirs("digital", _) = await s.shop(label: "Add to cart", name: "Gift card", words: [], title: "Gift card", host: "shop.example", pays: false), case .never("betting", _) = await s.shop(label: "Join now", name: "Online betting", words: [], title: "Online betting", host: "sport.example", pays: false) else { Issue.record("wrong"); return }
    }
}
