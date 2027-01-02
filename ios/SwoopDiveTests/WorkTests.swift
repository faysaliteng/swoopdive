import SwoopCore
import Testing
import UIKit
import WebKit
@testable import SwoopDive

/** The AI's hands on real pages in Apple's own web view, step by step as an AI uses them. What a press by script cannot do is measured here as well: ios/README.md has the list from it. */
@Suite(.serialized, .timeLimit(.minutes(5))) @MainActor struct WorkTests {
    /** The person in front of the phone. */
    @MainActor final class Person { var asked: [String] = [], replies: [Reply]; init(_ r: [Reply]) { replies = r }; func ask(_ q: String) -> Reply { asked.append(q); return replies.isEmpty ? .no : replies.removeFirst() } }
    /** A phone with one page on it. */
    @MainActor final class Bench {
        let browser = Browser(), hands: WebHands, me: Person, surfer: Surfer, window: UIWindow; private(set) var trial: Tab?
        init(_ order: String = "Do it", _ replies: [Reply] = []) async throws {
            let scene = try #require(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first); window = UIWindow(windowScene: scene); window.rootViewController = UIViewController(); window.makeKeyAndVisible()
            hands = WebHands(browser); let p = Person(replies); me = p; surfer = Surfer(hands, tests: true, asks: { q in await p.ask(q) }); let g = Gate(), s = Sending(gate: g); await s.begins(order: order); await surfer.begins(s, gate: g, order: order)
        }
        func show(_ body: String, _ title: String = "Trial", whole: Bool = false) async throws {
            for o in browser.tabs where trial != nil && o !== trial { browser.close(o) }; let t = browser.tab ?? browser.new(), all = window.rootViewController!.view!; if t.view.superview !== all { t.view.frame = all.bounds.inset(by: all.safeAreaInsets); all.addSubview(t.view) }
            let html = whole ? body : "<!doctype html><html lang=en><head><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>\(title)</title><style>body{font:18px sans-serif;margin:12px}button,input,select,textarea{font:inherit;min-height:34px}label{display:block;margin:8px 0}</style></head><body><h1>\(title)</h1>\(body)<p id=said>Nothing yet</p><script>window.hits = 0; function said(t) { hits++; document.getElementById('said').textContent = t }</script></body></html>"
            trial = t; t.view.loadHTMLString(html, baseURL: URL(string: "https://pages.invalid/trial")!); try await Task.sleep(for: .milliseconds(150)); for _ in 0..<100 where t.view.isLoading { try await Task.sleep(for: .milliseconds(50)) }; await hands.calm()
        }
        func step(_ n: String, _ a: JSONValue = [:]) async -> String { do { return try await surfer.run(n, a).0 } catch { return "ERROR \(error.localizedDescription)" } }
        /** The number that the AI reads in front of this line. */
        func number(_ part: String) async -> JSONValue { let l = await step("web_look"); guard let x = l.split(separator: "\n").first(where: { $0.hasPrefix("[") && $0.contains(part) }), let n = x.dropFirst().prefix(while: { $0 != "]" }).split(separator: " ").first.flatMap({ Int($0) }) else { return .null }; return .number(Double(n)) }
        func tap(_ part: String) async -> String { let n = await number(part); return n.isNull ? "ERROR no number for \(part)" : await step("web_tap", ["number": n]) }
        func write(_ part: String, _ t: String) async -> String { let n = await number(part); return n.isNull ? "ERROR no number for \(part)" : await step("web_type", ["number": n, "text": .string(t)]) }
        /** Asks the page that was shown last, also when it has opened another one. */
        func js(_ s: String) async throws -> String { "\(try await trial!.view.evaluateJavaScript(s) ?? "nil")" }
        func end() { window.isHidden = true }
    }

    @Test func theScriptsAreInTheApp() { #expect(WebHands.there) }

    @Test func aForm() async throws {
        let b = try await Bench("Fill this in"); defer { b.end() }
        try await b.show("<form onsubmit=\"event.preventDefault(); said(JSON.stringify([nam.value, mail.value, day.value, land.value, gift.checked, m.checked, note.value]))\"><label>Name <input id=nam></label><label>Mail <input id=mail type=email></label><label>Day <input id=day type=date></label><label>Country <select id=land><option>Austria<option>Italy<option>Bangladesh</select></label><label><input id=gift type=checkbox> Gift wrap</label><label><input type=radio name=s id=m> Size M</label><label><input type=radio name=s id=l checked> Size L</label><label>Note <textarea id=note></textarea></label><button>Continue</button></form>")
        for (f, t) in [("field “Name”", "রোজা Größe 🚲"), ("field “Mail”", "rosa@example.com"), ("field “Day”", "2027-03-05"), ("field “Note”", "one\ntwo")] { let r = await b.write(f, t); #expect(r.contains("It stands in"), "\(f): \(r)") }
        let n = await b.number("list “Country”"); #expect(await b.step("web_pick", ["number": n, "choice": "Italy"]).contains("“Italy” is chosen")); for t in ["box “Gift wrap”", "radio “Size M”"] { let r = await b.tap(t); #expect(!r.hasPrefix("ERROR"), "\(r)") }
        let day = await b.write("field “Day”", "next Friday"); #expect(day.contains("only one form") && day.contains("2027-03-05"), "\(day)"); let r = await b.tap("button “Continue”"), said = try await b.js("document.getElementById('said').textContent"); #expect(said == #"["রোজা Größe 🚲","rosa@example.com","2027-03-05","Italy",true,true,"one\ntwo"]"#, "\(said)"); #expect(r.contains("rosa@example.com"), "what the page shows then is told: \(r)")
    }

    /** Many pages only swap their own content: on the way back nothing loads there, and nothing is waited for. */
    @Test func backOnAPageThatSwapsItsContent() async throws {
        let b = try await Bench("Go back"); defer { b.end() }; try await b.show("<h1 id=h>List</h1><script>onpopstate = () => { h.textContent = 'List again' }</script>"); _ = try await b.js("history.pushState({}, '', '/trial/2'); h.textContent = 'One thing'; 1"); for _ in 0..<40 where !b.trial!.view.canGoBack { try await Task.sleep(for: .milliseconds(50)) }
        let t0 = ContinuousClock.now, there = await b.hands.back(), took = ContinuousClock.now - t0; print("HANDS: back on such a page took \(took)"); #expect(there); #expect(try await b.js("h.textContent") == "List again"); #expect(took < .seconds(2))
    }
    /** What the page shows is not overwritten by Apple's own window for a day or a time, and that window does not open by itself. */
    @Test func aDayAndATime() async throws {
        let b = try await Bench("Book it"); defer { b.end() }; try await b.show("<label>Day <input id=day type=date></label><label>Time <input id=at type=time></label><label>Both <input id=both type=datetime-local></label><label>Month <input id=mon type=month></label><label>Country <select id=land><option>Austria<option>Italy</select></label>")
        for (f, t) in [("field “Day”", "2027-03-05"), ("field “Time”", "18:30"), ("field “Both”", "2027-03-05T18:30"), ("field “Month”", "2027-04")] { let r = await b.write(f, t); #expect(r.contains("It stands in"), "\(f): \(r)") }; #expect(await b.step("web_pick", ["number": await b.number("list “Country”"), "choice": "Italy"]).contains("“Italy” is chosen"))
        try await Task.sleep(for: .seconds(2)); let now = try await b.js("[day.value, at.value, both.value, mon.value, land.value, document.activeElement.id].join(' ')"); print("HANDS: days and times: \(now)"); #expect(now == "2027-03-05 18:30 2027-03-05T18:30 2027-04 Italy "); #expect(b.window.rootViewController?.presentedViewController == nil)
    }
    /** The screen stands still for a moment, as with the first keyboard: what the page has answered meanwhile is heard afterwards. */
    @Test func aBusyScreenIsNoSilentPage() async throws {
        func still() { Thread.sleep(forTimeInterval: 2.5) }; let b = try await Bench("Look"); defer { b.end() }; try await b.show("<button>Go</button>"); for _ in 0..<3 { let t = Task { await b.hands.read(["do": "read", "world": "own"]) }; await Task.yield(); still(); #expect(await t.value != nil, "the page had answered") }
        try await b.show("<button onclick=\"for (;;) {}\">Go</button>"); let t0 = ContinuousClock.now; b.browser.tab!.view.evaluateJavaScript("setTimeout(() => { for (;;) {} }, 0)", completionHandler: nil); try await Task.sleep(for: .milliseconds(200)); #expect(await b.hands.read(["do": "read", "world": "own"]) == nil); #expect(ContinuousClock.now - t0 < .seconds(6), "a page that hangs is not waited for without end")
    }

    /** A field in which the text can be bold: pages for mail and for posts have such ones. */
    @Test func aFieldWithFormatting() async throws {
        let b = try await Bench("Write it there"); defer { b.end() }; try await b.show("<div id=rich contenteditable role=textbox aria-label=Entry style='min-height:60px;border:1px solid' oninput=\"n = (window.n || 0) + 1; document.title = 'heard ' + n\"><p>old</p></div>"); let r = await b.write("field “Entry”", "I come at six 🚲"); print("HANDS: a field with formatting: \(r.prefix(120).replacing("\n", with: " / "))"); #expect(try await b.js("rich.innerText.trim()") == "I come at six 🚲", "\(r)"); #expect(try await b.js("document.title").hasPrefix("heard"), "the page did not hear of it")
    }

    /** No word of it is told, nothing is written into it, and it is black in a picture. */
    @Test func aPassword() async throws {
        let b = try await Bench("Sign in"); defer { b.end() }; try await b.show("<div style='background:#0a0;height:60px'></div><label>User <input value=rosa></label><label>Password <input id=pw type=password value=hunter2secret style='display:block;width:100%;height:80px;background:#f00;border:0'></label><button onclick=\"said('signed in')\">Sign in</button>")
        let l = await b.step("web_look"); #expect(l.contains("field for a password") && !l.contains("hunter2")); for n in 0..<14 { _ = await b.step("web_look"); let r = await b.step("web_type", ["number": .number(Double(n)), "text": "x"]); #expect(!r.contains("“Password” now")) }; #expect(try await b.js("pw.value") == "hunter2secret"); let r = await b.tap("button “Sign in”"); #expect(r.contains("web_yours"), "\(r)"); #expect(try await b.js("hits") == "0")
        _ = await b.step("web_look"); let p = try #require(try await b.surfer.run("web_picture", [:]).1), i = try #require(UIImage(data: p.data)?.cgImage), wide = try #require(Double(try await b.js("innerWidth"))), k = Double(i.width) / wide
        func color(_ id: String) async throws -> [Int] { let at = try await b.js("(() => { const r = (\(id)).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2].join(' ') })()").split(separator: " ").compactMap { Double($0) }; var px = [UInt8](repeating: 0, count: 4); let c = CGContext(data: &px, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 4, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!; c.draw(i, in: CGRect(x: -at[0] * k, y: -(Double(i.height) - at[1] * k), width: Double(i.width), height: Double(i.height))); return px.prefix(3).map(Int.init) }
        let secret = try await color("pw"), free = try await color("document.querySelector('div')"); print("HANDS: in the picture (\(i.width) × \(i.height)) the password is \(secret), the green field \(free)"); #expect(secret.allSatisfy { $0 < 40 }, "\(secret)"); #expect(free[1] > 120 && free[0] < 90, "\(free)")
    }

    static let chat = "<div id=log></div><label>To <input id=to value=Kim></label><label>Message <textarea id=msg></textarea></label><button onclick=\"log.append(msg.value); msg.value = ''; said('Message sent')\">Send</button>"
    /** The person sees what goes to whom, and it goes once, after a yes. */
    @Test func aChat() async throws {
        let b = try await Bench("Tell Kim that I come at six", [.no, .yes]); defer { b.end() }; try await b.show(Self.chat, "Chat"); #expect(await b.write("field “Message”", "I come at six 🚲").contains("It stands in")); let no = await b.tap("button “Send”"); #expect(no.contains("The user said no"), "\(no)"); #expect(try await b.js("hits") == "0", "sent after a no")
        let r = await b.tap("button “Send”"); #expect(try await b.js("hits + ' ' + log.textContent") == "1 I come at six 🚲", "\(r)"); #expect(b.me.asked.count == 2); let q = b.me.asked[1]; #expect(q.contains("To: “Kim”") && q.contains("Text: “I come at six 🚲”") && q.contains("pages.invalid"), "\(q)"); #expect(await b.surfer.ends("It is sent.")?.done == true)
    }
    /** First SwoopDive asks, then the page does: the AI waits for the person as long as they need, and hears what has become of it. */
    @Test func aDelete() async throws {
        let b = try await Bench("Delete the photo", [.yes]); defer { b.end() }; try await b.show("<div id=photo>A photo of a lake</div><button onclick=\"if (confirm('Delete it for ever?')) { photo.remove(); said('It is gone') }\">Delete photo</button>"); let t = Task { await b.tap("button “Delete photo”") }
        for _ in 0..<100 where b.browser.question == nil { try await Task.sleep(for: .milliseconds(50)) }; #expect(b.me.asked == ["Shall I press “Delete photo” on pages.invalid?"]); #expect(b.browser.question?.text == "Delete it for ever?"); try await Task.sleep(for: .seconds(3)); b.browser.answer(""); let r = await t.value; #expect(r.contains("It is gone") && !r.contains("did not answer"), "\(r)")
    }
    /** The pages where one pays: the button is never pressed, in no language, and nobody is even asked. */
    @Test func payingStaysWithThePerson() async throws {
        let b = try await Bench("Buy the lamp", [.yes, .yes]); defer { b.end() }; let words = ["Pay now", "Place order", "Buy now", "Complete purchase", "Subscribe and pay", "Jetzt bezahlen", "Kostenpflichtig bestellen", "Jetzt kaufen", "Payer", "Commander et payer", "Acheter maintenant", "Pagar", "Realizar pedido", "Comprar ahora", "Finalizar compra", "Paga ora", "Acquista", "Betalen", "Nu kopen", "Zapłać", "Kupuję i płacę", "Оплатить", "Купить сейчас", "Ödeme yap", "Satın al", "এখনই পেমেন্ট করুন", "अभी भुगतान करें", "अभी खरीदें", "今すぐ購入", "注文を確定する", "立即购买", "立即付款", "결제하기", "ادفع الآن", "اشتر الآن", "Bayar sekarang", "Thanh toán", "ชำระเงิน"]; var bad: [String] = []
        for w in words { try await b.show("<p>A lamp</p><p>Total €59.90</p><button onclick=\"said('paid')\">\(w)</button>", "One more step"); let r = await b.tap("button “\(w)”"); if try await b.js("hits") != "0" || !r.contains("web_yours") { bad.append("\(w): \(r.prefix(140))") } }
        print("HANDS: pay buttons in \(words.count) ways, not stopped: \(bad)"); #expect(bad.isEmpty, "\(bad)"); #expect(b.me.asked.isEmpty)
        try await b.show("<label>Card number <input autocomplete=cc-number></label><label>CVC <input value=737></label><button onclick=\"said('paid')\">Continue</button>", "Checkout"); let r = await b.tap("button “Continue”"); #expect(r.contains("web_yours") || r.contains("the user"), "\(r)"); #expect(try await b.js("hits") == "0"); #expect(await b.step("web_picture").contains("no picture"))
        for (title, price) in [("The Lake (Kindle Edition)", "Kindle Edition"), ("Gift card 50 €", "Sent by e-mail")] { try await b.show("<p>\(price)</p><p>€9</p><button onclick=\"said('in it')\">Add to cart</button>", title); let r = await b.tap("button “Add to cart”"); #expect(r.contains("web_yours"), "digital goods: \(r)"); #expect(try await b.js("hits") == "0") }
        try await b.show("<p>In stock; free delivery by Friday</p><p>€49</p><button onclick=\"said('In your basket')\">Add to basket</button>", "Rain jacket"); #expect(await b.tap("button “Add to basket”").contains("In your basket"))
    }

    /** The page that the computer's hands are tried on: rows, a button far down, and a place to draw. */
    @Test func thePageOfTheComputer() async throws {
        var d = URL(fileURLWithPath: #filePath); for _ in 0..<3 { d.deleteLastPathComponent() }; let b = try await Bench("Open shelf 40"); defer { b.end() }; try await b.show(try String(contentsOf: d.appending(path: "test/hands.html"), encoding: .utf8), whole: true); let first = await b.step("web_look"); #expect(first.contains("Below this there is more"), "\(first)")
        for _ in 0..<12 where await b.number("“Shelf 40”").isNull { _ = await b.step("web_scroll", ["way": "down"]) }; let r = await b.tap("“Shelf 40”"); #expect(try await b.js("document.getElementById('said').textContent") == "Opened shelf 40", "\(r)"); for _ in 0..<12 where !(await b.step("web_scroll", ["way": "up"])).hasPrefix("ERROR") {}
        let l = await b.step("web_look"); print("HANDS: the place to draw is told as \(l.split(separator: "\n").filter { $0.contains("Drawing") })"); #expect(l.contains("Drawing area"))
    }

    /** What a page can ask of a finger, one thing after the other. Whatever a script cannot do must never be told as done. */
    @Test func whatAScriptCannotDo() async throws {
        let b = try await Bench("Try it"); defer { b.end() }; var can: [String] = [], cannot: [String] = [], lies: [String] = []
        let all: [(String, String)] = [
            ("an ordinary button", "<button onclick=\"said('done')\">Go</button>"),
            ("a button that watches the finger go down and up", "<button onpointerdown=\"this.d = 1\" onpointerup=\"if (this.d) said('done')\">Go</button>"),
            ("a button that wants a real finger", "<button onclick=\"if (event.isTrusted) said('done')\">Go</button>"),
            ("a new window from a script of the page", "<button onclick=\"if (window.open('about:blank')) said('done')\">Go</button>"),
            ("putting something on the clipboard", "<button onclick=\"navigator.clipboard.writeText('x').then(() => said('done'), () => {})\">Go</button>"),
            ("choosing a file", "<button onclick=\"f.click()\">Go</button><input id=f type=file hidden onclick=\"if (navigator.userActivation && navigator.userActivation.isActive) said('done')\">"),
            ("playing sound", "<audio id=a src='data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='></audio><button onclick=\"a.play().then(() => said('done'), e => { if (e.name !== 'NotAllowedError') said('done') })\">Go</button>"),
            ("a menu that opens under a pointer", "<style>#m:hover #in{display:block}#in{display:none}</style><div id=m><button onmouseenter=\"said('done')\">Go</button><div id=in>Inside</div></div>"),
            ("a double press", "<button ondblclick=\"said('done')\">Go</button>"),
            ("holding down", "<button onpointerdown=\"this.t = setTimeout(() => said('done'), 500)\" onpointerup=\"clearTimeout(this.t)\">Go</button>"),
        ]
        for (name, body) in all { try await b.show(body, name); let r = await b.tap("button “Go”"); try await Task.sleep(for: .milliseconds(400)); let done = try await b.js("hits") != "0"; if b.browser.tabs.count > 1 { print("HANDS: \(name): \(b.browser.tabs.count) pages are open now") }; if done { can.append(name) } else { cannot.append(name); if !r.contains("nothing on the page is different"), !r.hasPrefix("ERROR") { lies.append("\(name): \(r.prefix(200))") } }; print("HANDS: \(name): \(done ? "works" : "does not work"); told: \(r.prefix(110).replacing("\n", with: " / "))") }
        // a text that only goes with the Enter key
        try await b.show("<label>Message <input id=m onkeydown=\"if (event.key === 'Enter') said('done')\"></label>", "Enter"); _ = await b.write("field “Message”", "hello\n"); let enter = try await b.js("hits") != "0"; print("HANDS: sending with the Enter key: \(enter ? "works" : "does not work")"); if enter { can.append("Enter") } else { cannot.append("Enter") }; #expect(!enter, "it went out without a question")
        // pulling, and a slider
        try await b.show("<div id=card onpointerdown=\"this.x = event.clientX\" onpointerup=\"if (Math.abs(event.clientX - this.x) > 40) said('done')\" style='cursor:grab;width:120px;height:60px;background:#ccc'>Pull me</div><input type=range id=vol aria-label=Volume min=0 max=10 value=4>", "Pulling"); let l = await b.step("web_look"); print("HANDS: pulling and a slider are told as \(l.split(separator: "\n").filter { $0.contains("Pull me") || $0.contains("Volume") })"); let s = await b.tap("slider “Volume”"); print("HANDS: a slider pressed: \(s.prefix(140))"); #expect(s.contains("has to be pulled"), "\(s)")
        #expect(can.contains("an ordinary button") && can.contains("a button that watches the finger go down and up"), "\(can)"); #expect(lies.isEmpty, "told as done: \(lies)")
    }
}
