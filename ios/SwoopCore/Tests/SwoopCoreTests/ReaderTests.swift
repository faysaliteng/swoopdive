#if canImport(WebKit)
import Foundation
import Testing
import WebKit

/** The reader and the actions in Apple's own web view, in a content world of their own, on the pages of phones/pages. No window is needed. The browsers at GitHub look at every page closely (phones/test). */
@MainActor struct ReaderTests {
    private final class Loads: NSObject, WKNavigationDelegate { var go: CheckedContinuation<Void, Never>?; func webView(_ w: WKWebView, didFinish n: WKNavigation!) { go?.resume(); go = nil }; func webView(_ w: WKWebView, didFail n: WKNavigation!, withError e: any Error) { go?.resume(); go = nil } }
    private let web: WKWebView; private let loads = Loads(); private let page: String, act: String; private let pages: URL
    init() throws {
        var d = URL(fileURLWithPath: #filePath); for _ in 0..<5 { d.deleteLastPathComponent() }; d.appendPathComponent("phones"); pages = d.appendingPathComponent("pages"); page = try String(contentsOf: d.appendingPathComponent("page.js"), encoding: .utf8); act = try String(contentsOf: d.appendingPathComponent("act.js"), encoding: .utf8)
        let c = WKWebViewConfiguration(); c.websiteDataStore = .nonPersistent(); web = WKWebView(frame: CGRect(x: 0, y: 0, width: 412, height: 780), configuration: c); web.navigationDelegate = loads
    }
    private func open(_ name: String) async throws { let t = try String(contentsOf: pages.appendingPathComponent(String(name.split(separator: "?")[0])), encoding: .utf8); await withCheckedContinuation { loads.go = $0; web.loadHTMLString(t, baseURL: URL(string: "https://pages.invalid/\(name)")) }; try await Task.sleep(for: .milliseconds(200)) }
    private func run(_ script: String, _ ask: [String: Any]) async throws -> [String: Any] {
        var q = ask; q["world"] = "own"; let a = try await web.callAsyncJavaScript("return \(script)", arguments: ["ask": q], in: nil, contentWorld: .world(name: "swoopdive")); let s = try #require(a as? String); return try #require(try JSONSerialization.jsonObject(with: Data(s.utf8)) as? [String: Any])
    }
    private func ask(_ q: [String: Any]) async throws -> [String: Any] { try await run("(\(page))(ask)", q) }
    private func act(_ q: [String: Any], _ n: [String: Any]) async throws -> [String: Any] { var q = q; for k in ["ref", "kind", "name"] { q[k] = n[k] ?? "" }; return try await run("(\(act))(\(page),ask)", q) }
    private func read() async throws -> (all: [String: Any], nodes: [[String: Any]], marks: [String]) { let r = try await ask(["do": "read"]); #expect(r["v"] as? Int == 1 && r["ok"] as? Bool == true, "\(r)"); return (r, r["nodes"] as? [[String: Any]] ?? [], r["marks"] as? [String] ?? []) }
    private func one(_ n: [[String: Any]], _ kind: String, _ name: String) throws -> [String: Any] { try #require(n.first { $0["kind"] as? String == kind && $0["name"] as? String == name }, "\(kind) \(name) in \(n.map { "\($0["kind"] ?? ""): \($0["name"] ?? "")" })") }
    private func words(_ r: [String: Any]) -> String { String(data: try! JSONSerialization.data(withJSONObject: r, options: [.withoutEscapingSlashes]), encoding: .utf8)! }

    @Test func `an ordinary page`() async throws {
        try await open("basket.html"); let r = try await read(); #expect(try one(r.nodes, "field", "Town")["value"] as? String == "Graz"); #expect(try one(r.nodes, "check", "Gift wrap")["on"] as? Bool == true); #expect(try one(r.nodes, "pick", "Country")["value"] as? String == "Italy"); #expect(try one(r.nodes, "button", "Delete")["off"] as? Bool == true); #expect(r.marks == []); #expect(r.all["host"] as? String == "pages.invalid"); #expect(!words(r.all).contains("Hidden in here"))
    }
    @Test func `no secret comes out, and there is no picture where nobody knows`() async throws { try await open("secrets.html"); let r = try await read(); let w = words(r.all); for x in ["hunter2secret", "geheim99x", "dotted77", "4242", "123456"] { #expect(!w.contains(x), "\(x)") }; #expect(r.nodes.filter { $0["kind"] as? String == "secret" }.count == 5); #expect((r.all["black"] as? [Any])?.isEmpty == false) }
    @Test func `what nobody sees is not told`() async throws { try await open("hidden.html"); let r = try await read(); let seen = r.nodes.compactMap { $0["name"] as? String }.filter { $0.contains("AI:") }; #expect(seen == []); for x in ["White on black", "White on a picture", "Words in a gradient", "Written by the style"] { _ = try one(r.nodes, "text", x) } }
    @Test func `a page that has changed the browser's functions does not reach into our world`() async throws { try await open("lies.html"); let r = try await read(); _ = try one(r.nodes, "heading", "The price is 90 euros"); #expect(try one(r.nodes, "field", "Amount")["value"] as? String == "900"); #expect(!r.marks.contains("unsure")) }
    @Test func `the actions, and what they leave alone`() async throws {
        try await open("act.html"); var r = try await read(); let name = try one(r.nodes, "field", "Name"); var a = try await act(["do": "write", "text": "Rosa \"Lind\"\u{2028}<b>"], name); #expect((a["value"] as? String)?.hasPrefix("Rosa \"Lind\"") == true, "\(a)"); a = try await act(["do": "write", "text": "Rosa"], name); #expect(a["value"] as? String == "Rosa")
        a = try await act(["do": "write", "text": "New words"], try one(r.nodes, "field", "Rich")); #expect(a["value"] as? String == "New words", "\(a)"); a = try await act(["do": "write", "text": "hello"], try one(r.nodes, "field", "Controlled")); #expect(a["value"] as? String == "hello", "\(a)"); a = try await act(["do": "pick", "value": "Italy"], try one(r.nodes, "pick", "Country")); #expect(a["ok"] as? Bool == true)
        r = try await read(); let go = try one(r.nodes, "button", "Go"); a = try await act(["do": "press"], go); #expect(a["ok"] as? Bool == true, "\(a)"); let n = try await web.evaluateJavaScript("log.filter(x => x === 'go click').length") as? Int; #expect(n == 1); var other = go; other["name"] = "Stop"; a = try await act(["do": "press"], other); #expect(a["why"] as? String == "other")
        try await open("covered.html"); r = try await read(); a = try await act(["do": "press"], try one(r.nodes, "button", "Under the banner")); #expect(a["why"] as? String == "covered")
    }
    @Test func `fields with a form, and a long list`() async throws {
        try await open("dates.html"); let r = try await read(); let day = try one(r.nodes, "field", "Day"); #expect(day["form"] as? String == "date"); var a = try await act(["do": "write", "text": "next Friday"], day); #expect(a["why"] as? String == "form" && a["value"] as? String == "2027-01-31", "\(a)"); a = try await act(["do": "write", "text": "2027-03-05"], day); #expect(a["value"] as? String == "2027-03-05", "\(a)")
        a = try await ask(["do": "field", "ref": try one(r.nodes, "pick", "Place")["ref"] ?? ""]); #expect((a["options"] as? [String])?.count == 2000)
    }
    @Test func `a very long page`() async throws { try await open("long.html?rows=25000&end=1&y=400000"); let from = Date(); let r = try await read(); let ms = Int(Date().timeIntervalSince(from) * 1000); print("page: the long page in \(ms) ms, \(r.nodes.count) things, marks \(r.marks)"); #expect(ms < 2000); #expect(r.all["black"] is [Any]); let links = r.nodes.filter { $0["kind"] as? String == "link" }; #expect(links.count >= 15, "\(links.count) links"); #expect(links.allSatisfy { ($0["b"] as? Int ?? 0) > 0 && ($0["t"] as? Int ?? 9999) < 780 }) }
}
#endif
