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
    @Test func `an order without an AI arrives with what it needs`() async {
        var c = Calendar(identifier: .gregorian); c.timeZone = TimeZone(identifier: "Europe/Vienna")!; let now = c.date(from: DateComponents(year: 2027, month: 1, day: 1, hour: 15, minute: 10))!; let g = Gate(seconds: 60); func read(_ s: String, _ phone: String = "en", store: Bool = true) async -> Order? { await Order.read(s, now: now, calendar: c, phone: phone, store: store, gate: g) }
        func at(_ d: Int, _ h: Int? = nil, _ m: Int? = nil) -> DateComponents { DateComponents(year: 2027, month: 1, day: d, hour: h, minute: m) }
        #expect(await read("wake me at seven")?.what == .alarm(.init(at: at(2, 7, 0), timed: true, days: [], seconds: 0, guessed: true))); #expect(await read("wake me up in 20 minutes")?.what == .alarm(.init(at: at(1, 15, 30), timed: true, days: [], seconds: 1200, guessed: false)))
        #expect(await read("set a 12-minute timer for the pasta")?.what == .timer(seconds: 720, label: "pasta")); #expect(await read("Remind me to buy milk")?.what == .remind("buy milk", nil)); #expect(await read("remind me to buy 2 lemons tomorrow")?.what == .remind("buy 2 lemons", .init(at: at(2), timed: false, days: [], seconds: 0, guessed: false)))
        #expect(await read("Was steht morgen in meinem Kalender?") == Order(what: .agenda(at(2)), language: "de")); #expect(await read("Ruf Kim an")?.what == .call("Kim")); #expect(await read("Route nach Wien mit dem Auto", "de")?.what == .route(to: "Wien", by: "car")); #expect(await read("Ruf Kim nicht an", "de") == nil); #expect(await read("Call Kim and tell her I am late") == nil)
        #expect(await read("search for vape pods")?.what == .never(why: "tobacco")); #expect(await read("search for vape pods", store: false)?.what == .search("vape pods")); #expect(await Order.read("Call Kim", now: now, calendar: c, phone: "en", gate: Gate(rules: "")) == nil)
    }
    private let chat = Sight(app: "Chat", at: "chat.example", title: "Chat", to: "Kim", fields: [.init(label: "Message", text: "hello there Kim, I come at six")], buttons: ["Send"])
    @Test func `a file that is missing, broken or without an end lets nothing go out unasked`() async {
        for file in ["", "function swoopRules( {", "function swoopRules() { var n = 0; var end = Date.now() + 6000; while (Date.now() < end) n++; return '{}'; }"] {
            let s = Sending(gate: Gate(rules: file)); await s.begins(order: "Tell Kim hello"); let from = Date(); let m = await s.may(chat, label: "Send", sends: true); #expect(m == .ask(to: "Kim", text: "hello there Kim, I come at six", place: "Chat")); #expect(Date().timeIntervalSince(from) < 2.6)
            #expect(await !s.agreed(words: "hm")); #expect(await s.may(chat, label: "Send", sends: true) != .goes); #expect(await s.agreed()); #expect(await s.may(chat, label: "Send", sends: true) == .goes); #expect(await s.may(chat, label: "Send", sends: true) != .goes)
        }
    }
    /** The true rules, but a question whose turn is in `late` gets no answer, and then they begin anew; or, when `dead`, answer nothing any more. */
    private func late(_ late: [Int], dead: Bool) -> Gate { let on = dead ? "t >= Math.min(...late)" : "late.includes(t)"; return Gate(rules: Gate.file! + "\n;{ const f = swoopRules; const late = \(late); const told = []; let t = 0; swoopRules = (q) => { if (/\"do\":\"(begin|wrote|pressed)\"/.test(q)) { told.push(q); return f(q); } if (/\"button\":false/.test(q)) return f(q); const no = late.length && \(on); t++; if (!no) return f(q); told.forEach((x) => f(x)); return undefined; }; }") }
    @Test func `who has said yes is not asked the same again, and the yes counts once`() async {
        for dead in [false, true] { for b in 0..<8 {
            let l = (0..<3).filter { b >> $0 & 1 == 1 }; let how = "late \(l), dead \(dead)"; func asked() async -> Sending { let s = Sending(gate: late(l, dead: dead)); await s.begins(order: "Tell Kim that I come at six"); await s.wrote("hello there Kim, I come at six", label: "Message", many: true, beside: true, in: chat); #expect(await s.may(chat, label: "Send", sends: true) == .ask(to: "Kim", text: "hello there Kim, I come at six", place: "Chat"), "\(how)"); #expect(await s.agreed(), "\(how)"); return s }
            var s = await asked(); #expect(await s.may(chat, label: "Send", sends: true) == .goes, "after the yes: \(how)"); #expect(await s.may(chat, label: "Send", sends: true) != .goes, "a second time: \(how)")
            var other = chat; other.to = "Ben"; s = await asked(); #expect(await s.may(other, label: "Send", sends: true) != .goes, "for Ben: \(how)"); #expect(await s.may(chat, label: "Send", sends: true) != .goes, "and back: \(how)")
            other = chat; other.fields[0].text = "I come at nine"; s = await asked(); #expect(await s.may(other, label: "Send", sends: true) != .goes, "another text: \(how)")
        } }
        let w = Sending(gate: late([0], dead: false)); await w.begins(order: "Tell Kim that I come at six"); _ = await w.may(chat, label: "Send", sends: true); #expect(await w.agreed(words: "yes, send it")); #expect(await w.may(chat, label: "Send", sends: true) == .goes); #expect(await !w.agreed(), "nothing was asked")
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
    @Test func `a draft that is only out of sight is not forgotten, and one that is gone is`() async {
        func look(_ text: String?) -> Sight { var s = chat; s.fields = [.init(label: "Search", text: "blue jacket")] + (text.map { [.init(label: "Message", text: $0)] } ?? []); return s }
        func later(_ between: Sight) async -> Sending.May {
            let c = look("hello there Kim, I come at six"); let a = Sending(store: false); await a.begins(order: "Write Kim that I come at six, but let me see it first"); await a.wrote("hello there Kim, I come at six", label: "Message", many: true, beside: true, in: c); let one = await a.left(answer: "It is written and not sent yet.", done: true, last: c)
            let b = Sending(store: false); await b.begins(order: "what is the total?", was: one); let two = await b.left(answer: "24 euros", done: true, last: between); let d = Sending(store: false); await d.begins(order: "what is the name of the shop?", was: two); return await d.may(c, label: "Send", sends: true)
        }
        if case .held = await later(look("hello there Kim, I come at six")) {} else { Issue.record("in sight") }; if case .held = await later(look(nil)) {} else { Issue.record("out of sight") }; #expect(await later(look("")) == .goes)
    }
    @Test func `words that prove nothing do not make it sent`() async {
        let news = "hello there Kim, I come at six"; func web(_ text: String?, _ got: String? = nil) -> Sight { var s = chat; s.fields = [.init(label: "Search", text: "blue jacket")] + (text.map { [.init(label: "Message", text: $0)] } ?? []); s.words = ["Shop", "Message"] + (got.map { [$0] } ?? []); if text == nil { s.buttons = ["Order"] }; return s }
        func written(press: Bool, hand: Bool = false) async -> Sending { let s = Sending(store: false); await s.begins(order: "Tell Kim: \(news)"); await s.wrote(news, label: "Message", many: true, beside: true, in: web("")); if press { await s.pressed("Send", sends: true, in: web(news)) }; return s }
        func plain(_ s: Sending, _ proof: String, _ now: Sight) async -> Bool { var e = await s.ends("The message is sent.", proof: proof, now: now) { now }; if e.tell != nil { e = await s.ends("The message is sent.", proof: proof, now: now) { now } }; return e == .init(tell: nil, say: "The message is sent.", done: true) }
        for now in [web(news), web(""), web(nil)] { for proof in ["Message", "Shop", "Order total", ""] { #expect(await !plain(written(press: false), proof, now), "\(proof)") } }
        var hers = web("", "Kim got it"); hers.hand = true; #expect(await plain(written(press: false), "Kim got it", hers)); #expect(await !plain(written(press: true), "Message", web(news))); #expect(await plain(written(press: true), "Kim got it", web(news, "Kim got it"))); #expect(await plain(written(press: true), "Message", web(""))); #expect(await plain(written(press: true), "Message", web(nil)))
    }
    @Test func `a draft from before is not forgotten when the rules do not answer at the end`() async {
        let a = Sending(store: false); await a.begins(order: "Write Kim that I come at six, but let me see it first"); await a.wrote("hello there Kim, I come at six", label: "Message", many: true, beside: true, in: chat); let one = await a.left(answer: "It is written and not sent yet.", done: true, last: chat)
        let b = Sending(gate: late([0], dead: true), store: false); await b.begins(order: "what is the total?", was: one); let two = await b.left(answer: "24 euros", done: true, last: chat); let d = Sending(store: false); await d.begins(order: "what is the name of the shop?", was: two); guard case .held = await d.may(chat, label: "Send", sends: true) else { Issue.record("it was forgotten"); return }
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
