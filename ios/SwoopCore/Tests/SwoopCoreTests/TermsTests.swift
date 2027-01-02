import Foundation
import Testing
@testable import SwoopCore

/** What the makers of the AI services ask of an app that uses them. */
@Suite struct TermsTests {
    @Test func whoIsOffered() {
        #expect(Services.offered(waiting: true).map(\.id) == ["anthropic", "openai", "xai", "deepseek", "perplexity", "other"]); #expect(Services.offered(waiting: false).map(\.id) == ["anthropic", "openai", "xai", "other"], "no yes of the maker, no name in the store")
        #expect(Services.independent.contains("None of them is connected with SwoopDive or has endorsed it.")); #expect(!Services.all.contains { "\($0.name) \($0.maker)".contains("xAI") })
    }
    /** The question names everything that may go out, whose account it is, and the age. */
    @Test func whatIsAsked() {
        let q = Services.question("OpenAI"); for t in ["what you say or type", "this talk", "remembers", "skills", "calendar", "reminders", "names of contacts", "pictures", "text and pictures of web pages", "Words of other people", "your own account", "its terms", "business use", "18 or older", "can be wrong", "take this back"] { #expect(q.contains(t), "\(t)") }; #expect(!q.lowercased().contains("nothing is kept") && !q.lowercased().contains("not stored"))
        #expect(Services.question("DeepSeek", note: Services.named("deepseek")!.note).contains("China")); for s in Services.offered(waiting: false) where s.id != "other" { #expect(s.terms.hasPrefix("https://") && s.privacy.hasPrefix("https://"), "\(s.id)") }
    }
    /** OpenAI keeps nothing of a request for later; the others do not know this word and could refuse it. */
    @Test func storeFalse() {
        var t = Talk(system: "x"); t.hear("Hello"); #expect(Writing.request(t, tools: [], model: "gpt-9", service: "openai", format: .openai, bends: [])["store"] == false)
        for s in Services.all where s.id != "openai" { #expect(Writing.request(t, tools: [], model: "m", service: s.id, format: s.format, bends: [])["store"].isNull, "\(s.id)") }
    }
    /** The sign-in of a chat plan is no key. */
    @Test func onlyKeysFromTheConsole() { for k in ["sk-ant-oat01-abc", "sk-ant-sid01-abc", "sk-ant-ort01-x", "eyJhbGciOi.x.y", "sess-abc"] { #expect(Services.noKey(k)?.contains("not a key") == true, "\(k)") }; for k in ["sk-ant-api03-abc", "sk-proj-abc", "sk-abc", "xai-abc", "pplx-abc", "anything", ""] { #expect(Services.noKey(k) == nil, "\(k)") } }

    @Test(arguments: ["localhost", "LOCALHOST.", "a.localhost", "router", "printer.local", "nas.lan", "x.internal", "fritz.box", "www.fritz.box", "127.0.0.1", "127.1", "2130706433", "0x7f.0.0.1", "0177.0.0.1", "0.0.0.0", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "224.0.0.1", "255.255.255.255", "[::1]", "::1", "::", "fe80::1%en0", "fd00::1", "ff02::1", "::ffff:192.168.0.1", "64:ff9b::a00:1", ""]) func inTheUsersOwnNetwork(_ h: String) { #expect(Web.isPrivate(h), "\(h)") }
    @Test(arguments: ["example.com", "www.example.co.uk", "93.184.216.34", "172.32.0.1", "100.128.0.1", "192.169.0.1", "2606:2800:220:1::1", "::ffff:93.184.216.34", "64:ff9b::5db8:d822", "localhost.example.com", "local.example.com"]) func outside(_ h: String) { #expect(!Web.isPrivate(h), "\(h)") }
    @Test func aNameIsLookedUp() async { #expect(await Web.leadsHome("localhost")); #expect(await Web.leadsHome("192.168.0.1")) }
    /** In none of its ways can an AI reach the router. */
    @Test func theAIStaysOutside() async {
        for a in ["http://2130706433/", "http://router/reboot", "https://169.254.169.254/latest", "http://[::1]/", "https://nas.lan/x", "http://192.168.0.1/"] {
            let p = MadeUpPhone(), d = Doer(hands: p, own: OwnShelf(shelf())); for (n, k) in [("web_read", "url"), ("open", "what")] { let r = await d.run(Call(id: "1", name: n, args: [k: .string(a)])); #expect(r.failed && (r.text == Web.HOME || r.text.contains("must begin with https://")), "\(n) \(a): \(r.text)") }; #expect(await p.opened.isEmpty); #expect(await p.pages.isEmpty)
            let m = MadeUpPage(["null"]); #expect(await WebToolsTests.trouble(WebToolsTests.surfer(m), "web_open", ["where": .string(a)]) == Web.HOME, "\(a)"); #expect(await m.opened.isEmpty)
        }
        let m = MadeUpPage([WebToolsTests.page(WebToolsTests.node(1, "text", "secret")).replacingOccurrences(of: #""host":"example.com""#, with: #""host":"192.168.0.1""#)]); #expect(await WebToolsTests.trouble(WebToolsTests.surfer(m), "web_look") == Web.HOME, "a page that sent us on into the network is not read")
    }
}
