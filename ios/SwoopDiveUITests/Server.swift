import Foundation
import Network

/** An AI that reads from a script, on this device only (127.0.0.1): it speaks OpenAI's format like the real ones, so the app's whole way is real. */
final class Server: @unchecked Sendable {
    private var listener: NWListener!; private let q = DispatchQueue(label: "server"); private let lock = NSLock(); private var log: [[String: Any]] = [], gone = 0, sent = 0, told: [[String: Any]] = [], seen: [String] = [], given = ("", Date()), needed: [String: Double] = [:]
    var port: UInt16 = 0
    var questions: [[String: Any]] { lock.withLock { log } }; var words: Int { lock.withLock { sent } }; var closed: Int { lock.withLock { gone } }
    /** So many seconds passed between giving the app this step and getting its result. The test's own clock also counts how long the test tool looks for a word on the screen: once that was 11 s. */
    func took(_ step: String) -> Double? { lock.withLock { needed[step] } }

    /** Which of its web pages were asked for. */
    var pages: [String] { lock.withLock { seen } }
    /** What was reported to this made-up server. */
    var reports: [[String: Any]] { lock.withLock { told } }

    init() throws {
        let p = NWParameters.tcp; p.requiredLocalEndpoint = .hostPort(host: "127.0.0.1", port: .any); listener = try NWListener(using: p); let up = DispatchSemaphore(value: 0)
        listener.stateUpdateHandler = { if case .ready = $0 { up.signal() } }; listener.newConnectionHandler = { [weak self] c in guard let self else { return }; c.start(queue: self.q); self.read(c, Data()) }
        listener.start(queue: q); _ = up.wait(timeout: .now() + 5); port = listener.port?.rawValue ?? 0; Script.port = port
    }
    func stop() { listener.cancel() }
    private func read(_ c: NWConnection, _ had: Data) {
        c.receive(minimumIncompleteLength: 1, maximumLength: 1 << 20) { [weak self] d, _, end, _ in
            guard let self else { return }; let all = had + (d ?? Data()); if all.first == 0x16 { c.cancel(); return } // somebody wants to talk encrypted, this server cannot
            guard let cut = all.range(of: Data("\r\n\r\n".utf8)) else { if !end { self.read(c, all) }; return }
            let head = String(decoding: all[..<cut.lowerBound], as: UTF8.self), body = all[cut.upperBound...]; let length = head.split(separator: "\r\n").first { $0.lowercased().hasPrefix("content-length:") }.flatMap { Int($0.split(separator: ":")[1].trimmingCharacters(in: .whitespaces)) } ?? 0
            if body.count < length { self.read(c, all) } else { self.answer(c, head, Data(body)) }
        }
    }
    private func out(_ c: NWConnection, _ t: String, end: Bool) { c.send(content: Data(t.utf8), isComplete: end, completion: .contentProcessed { _ in if end { c.cancel() } }) }
    private func answer(_ c: NWConnection, _ head: String, _ body: Data) {
        if head.hasPrefix("GET /web/") { lock.withLock { seen.append(String(head.split(separator: " ")[1])) }; page(c, String(head.split(separator: " ")[1].dropFirst(5))); return }
        if head.hasPrefix("POST /report") { lock.withLock { told.append((try? JSONSerialization.jsonObject(with: body)) as? [String: Any] ?? [:]) }; out(c, "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nConnection: close\r\n\r\n{\"ok\":true,\"ref\":\"AKR-TEST2345\",\"stored\":true}", end: true); return }
        guard head.lowercased().contains("authorization: bearer good-key") else { out(c, "HTTP/1.1 401 Unauthorized\r\nContent-Type: application/json\r\nConnection: close\r\n\r\n{\"error\":{\"message\":\"wrong key\"}}", end: true); return }
        if head.hasPrefix("GET /slow/") { q.asyncAfter(deadline: .now() + 6) { self.out(c, "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nConnection: close\r\n\r\n{\"data\":[{\"id\":\"script-1\"}]}", end: true) }; return } // a service that takes its time over the key
        if head.hasPrefix("GET") { out(c, "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nConnection: close\r\n\r\n{\"data\":[{\"id\":\"script-1\"}]}", end: true); return }
        guard let j = (try? JSONSerialization.jsonObject(with: body)) as? [String: Any], let m = j["messages"] as? [[String: Any]] else { c.cancel(); return }; lock.withLock { log.append(j) }
        let order = m.last { $0["role"] as? String == "user" }?["content"] as? String ?? "", result = m.last?["role"] as? String == "tool" ? m.last?["content"] as? String ?? "" : nil
        let steps = m.reversed().prefix { $0["role"] as? String != "user" }.filter { $0["role"] as? String == "tool" }.count
        if result != nil { lock.withLock { needed[given.0] = Date().timeIntervalSince(given.1) } }
        out(c, "HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nConnection: close\r\n\r\n", end: false)
        switch Script.next(order, result, steps) {
        case .say(let t): say(c, t.split(separator: " ").map { " \($0)" }, 0, 0.002)
        case .slowly(let n): say(c, (1...n).map { " word\($0)" }, 0, 0.05)
        case .both(let name, let l): for (n, args) in l.enumerated() { piece(c, ["tool_calls": [["index": n, "id": "c\(steps + n)", "type": "function", "function": ["name": name, "arguments": String(decoding: try! JSONSerialization.data(withJSONObject: args), as: UTF8.self)]]]]) }; out(c, "data: [DONE]\n\n", end: true)
        case .step(let name, let args):
            lock.withLock { given = (name, Date()) }
            let a = String(decoding: try! JSONSerialization.data(withJSONObject: args), as: UTF8.self)
            piece(c, ["tool_calls": [["index": 0, "id": "c\(steps)", "type": "function", "function": ["name": name, "arguments": String(a.prefix(4))]]]]); piece(c, ["tool_calls": [["index": 0, "function": ["arguments": String(a.dropFirst(4))]]]]); out(c, "data: [DONE]\n\n", end: true)
        }
    }
    /** A small website for the browser. */
    private func page(_ c: NWConnection, _ name: String) {
        func give(_ type: String, _ body: String, _ more: String = "") { out(c, "HTTP/1.1 200 OK\r\nContent-Type: \(type)\r\nContent-Length: \(body.utf8.count)\r\n\(more)Connection: close\r\n\r\n\(body)", end: true) }
        func html(_ title: String, _ body: String) { give("text/html; charset=utf-8", "<!doctype html><html lang=en><head><title>\(title)</title><meta name=viewport content='width=device-width'><style>body{font:20px sans-serif}a,button{display:block;margin:14px 0;min-height:30px}</style></head><body><h1>\(title)</h1>\(body)</body></html>") }
        switch name {
        case "start": html("Start", "<a href=next>Next page</a><a href=other target=_blank>In a new page</a><a href='tel:+15550100'>Call us</a><a href=invoice.pdf>Get the invoice</a><a href=song.mp3>Get the song</a><a href='http://localhost:\(port)/web/plain'>Without encryption</a><button onclick=\"document.getElementById('o').textContent = confirm('Are you sure?') ? 'You said yes' : 'You said no'\">Ask me</button><p id=o>Nothing yet</p>")
        case "upload": html("Upload", "<label for=f>Your file</label><input id=f type=file onchange=\"document.getElementById('o').textContent = this.files.length + ' chosen'\"><p id=o>Nothing chosen</p>")
        case "next": html("Second", "<p>This is the second page.</p>"); case "other": html("Other", "<p>This is another page.</p>")
        case "invoice.pdf": give("application/pdf", "%PDF-1.4 made up", "Content-Disposition: attachment; filename=\"invoice.pdf\"\r\n"); case "song.mp3": give("audio/mpeg", "made up", "Content-Disposition: attachment; filename=\"song.mp3\"\r\n")
        // what is sent here asks this server for a picture, so that the test knows what really went out
        case "swap": html("Things", "<p id=o>All things</p><button onclick=\"history.pushState({}, '', '/web/swap/2'); document.getElementById('o').textContent = 'The green lamp'\">Show the lamp</button><script>onpopstate = () => { document.getElementById('o').textContent = 'All things once more' }</script>") // many pages only swap their own content: on the way back nothing loads there
        case "contact": html("Write to the shop", "<label>Message <textarea id=m></textarea></label><button onclick=\"new Image().src = 'sent?' + encodeURIComponent(m.value); m.value = ''; document.getElementById('o').textContent = 'Thank you, your message has arrived.'\">Send</button><p id=o>Nothing sent yet</p>")
        case "pay": html("Checkout", "<p>A lamp</p><p>Total €59.90</p><button onclick=\"new Image().src = 'paid'\">Pay now</button>")
        case "signin": html("Sign in", "<label>User <input id=u value=rosa></label><label>Password <input id=p type=password aria-label=Password></label><button onclick=\"if (p.value) { new Image().src = 'signed'; document.body.innerHTML = '<h1>Welcome back, Rosa</h1><p>Your parcel comes on Friday.</p>' }\">Sign in</button>")
        default: html("Not here", "")
        }
    }
    private func piece(_ c: NWConnection, _ d: [String: Any]) { out(c, "data: " + String(decoding: try! JSONSerialization.data(withJSONObject: ["choices": [["index": 0, "delta": d]]]), as: UTF8.self) + "\n\n", end: false) }
    private func say(_ c: NWConnection, _ w: [String], _ i: Int, _ gap: Double) {
        if c.state != .ready { lock.withLock { gone += 1 }; return }; guard i < w.count else { out(c, "data: [DONE]\n\n", end: true); return }; lock.withLock { sent += 1 }
        piece(c, ["content": i == 0 ? String(w[i].dropFirst()) : w[i]]); q.asyncAfter(deadline: .now() + gap) { self.say(c, w, i + 1, gap) }
    }
}
/** What the scripted AI does with each order of the tests. */
enum Script {
    enum Next { case say(String), slowly(Int), step(String, [String: Any]), both(String, [[String: Any]]) }
    static func day(_ n: Int, _ h: Int) -> String { let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyy-MM-dd"; return f.string(from: Calendar.current.date(byAdding: .day, value: n, to: Date())!) + String(format: "T%02d:00", h) }
    nonisolated(unsafe) static var port: UInt16 = 0
    /** The number in front of the line of a page that has these words, as an AI reads it. */
    static func number(_ t: String?, _ part: String) -> Int { (t ?? "").split(separator: "\n").first { $0.hasPrefix("[") && $0.contains(part) }.flatMap { Int($0.dropFirst().prefix { $0.isNumber }) } ?? -1 }
    static func id(_ t: String) -> String { t.range(of: #"\[id (\w+)\]"#, options: .regularExpression).map { String(t[$0].dropFirst(4).dropLast()) } ?? "none" }
    static func ids(_ t: String) -> [String] { t.components(separatedBy: "[id ").dropFirst().map { String($0.prefix { $0 != "]" }) } }
    static func next(_ order: String, _ result: String?, _ steps: Int) -> Next {
        func has(_ w: String) -> Bool { order.contains(w) }
        if has("long story") { return .slowly(600) }
        if has("Ask the shop") { switch steps { case 0: return .step("web_open", ["where": "http://127.0.0.1:\(port)/web/contact"]); case 1: let n = number(result, "field “Message”"); return n < 0 ? .say("No field in: \(result!.prefix(500))") : .step("web_type", ["number": n, "text": "Do you open at nine?"]); case 2: return .step("web_tap", ["number": number(result, "button “Send”")]); default: return .say(result!.contains("has arrived") ? "Your question is sent." : "Nothing went out: \(result!.prefix(300))") } }
        if has("Look at the lamp") { switch steps { case 0: return .step("web_open", ["where": "http://127.0.0.1:\(port)/web/swap"]); case 1: return .step("web_tap", ["number": number(result, "button “Show the lamp”")]); case 2: return .step("web_back", ["why": result!.contains("The green lamp") ? "seen" : "not seen"]); default: return .say(result!.contains("All things once more") ? "I saw the lamp and went back." : "Something else is there: \(result!.prefix(300))") } }
        if has("Pay at the shop") { switch steps { case 0: return .step("web_open", ["where": "http://127.0.0.1:\(port)/web/pay"]); case 1: return .step("web_tap", ["number": number(result, "button “Pay now”")]); case 2: return .step("web_yours", ["why": result!.contains("web_yours") ? "please pay here yourself" : "this should not have been possible"]); default: return .say("You had the page, and I did not pay.") } }
        if has("When does my parcel come") { switch steps { case 0: return .step("web_open", ["where": "http://127.0.0.1:\(port)/web/signin"]); case 1: return .step("web_yours", ["why": "please sign in"]); case 2: return .step("web_look", [:]); default: return .say(result!.contains("comes on Friday") ? "Your parcel comes on Friday." : "I do not know: \(result!.prefix(300))") } }
        if has("get up at seven") { return steps == 0 ? .step("alarm_set", ["at": "tomorrow 7:00", "title": "Get up"]) : steps == 1 && result!.contains("is set") ? .step("alarms_look", [:]) : .say("Alarms: \(result!)") }
        if let r = order.range(of: "look for ", options: .backwards) { return steps == 0 ? .step("contacts_look", ["name": order[r.upperBound...].trimmingCharacters(in: .whitespacesAndNewlines)]) : .say("I looked: \(result!)") }
        if has("rent") { return steps == 0 ? .step("shortcut_run", ["name": "Pay the rent"]) : .say(result!) }
        if has("Remind me") { return steps == 0 ? .step("reminder_add", ["title": "Water the plants", "due": day(1, 20)]) : .say(result!) }
        if has("I meet Lena") { return steps == 0 ? .step("calendar_add", ["title": "Lunch with Lena", "start": day(1, 12)]) : .say(result!.hasPrefix("It stands") ? "Done. Lunch with Lena is in your calendar, tomorrow at noon." : result!) } // these two and the next speak as an AI would: for the pictures of the store
        if has("remind me at eight") { return steps == 0 ? .step("reminder_add", ["title": "Water the plants", "due": day(0, 20)]) : .say(result!.hasPrefix("The reminder is there") ? "I will remind you at eight this evening to water the plants." : result!) }
        if has("How does my day") { return steps == 0 ? .step("calendar_look", ["from": day(1, 0), "to": day(2, 0)]) : .say(result!.contains("Lunch with Lena") ? "You have lunch with Lena at noon. The rest of the day is free." : result!) }
        if has("Put lunch") { return steps == 0 ? .step("calendar_add", ["title": "Lunch with Lena", "start": day(1, 12)]) : .say(result!) }
        if has("What is on tomorrow") { return steps == 0 ? .step("calendar_look", ["from": day(1, 0), "to": day(2, 0)]) : .say("Tomorrow: \(result!)") }
        if has("Free the noon") { return steps == 0 ? .step("calendar_look", ["from": day(1, 0), "to": day(2, 0), "words": "Lunch"]) : steps == 1 ? .both("calendar_delete", ids(result!).map { ["id": $0] }) : .say(result!) } // two steps in one answer
        if has("Make room") { return steps == 0 ? .step("calendar_look", ["from": day(1, 0), "to": day(2, 0), "words": "Lunch"]) : steps == 1 ? .step("calendar_delete", ["id": id(result!)]) : .say(result!) }
        if has("you are called Mira") { return steps == 0 ? .step("setting", ["what": "own_name", "value": "Mira"]) : .say("Good, I am Mira now.") }
        if has("Remember") { return steps == 0 ? .step("remember", ["text": "Drinks coffee black."]) : .say(result!) }
        if has("Write to") { return steps == 0 ? .step("message_write", ["to": "+1 555 0100", "text": "I am ten minutes late."]) : .say(result!) }
        if has("Spotify") { return steps == 0 ? .step("open", ["what": "Spotify"]) : .say(result!) }
        return .say("You said: \(order.split(separator: "\n").last ?? "")")
    }
}
