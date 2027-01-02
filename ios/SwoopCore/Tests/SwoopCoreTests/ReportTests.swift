import Foundation
import Testing
@testable import SwoopCore

/** A reported answer. Only a made-up server is asked here, never the real one. */
@Suite struct ReportTests {
    private let here = URL(string: "http://127.0.0.1:1/report")!
    /** The address takes exactly these fields, and the version only with three numbers. */
    @Test func whatIsSent() async throws {
        let w = Script([.init(lines: [#"{"ok":true,"ref":"AKR-ABCD2345","stored":true}"#])]), r = Report(order: "How is the weather?", answer: "Blue.", version: "0.1", system: "27.2"); #expect(try await r.send(to: here, wire: w) == "AKR-ABCD2345")
        let q = try #require(w.requests.first), j = w.bodies[0]; #expect(q.httpMethod == "POST" && q.value(forHTTPHeaderField: "content-type") == "application/json" && q.url == here); #expect(Set(j.object!.keys) == ["kind", "source", "type", "appVersion", "os", "summary"])
        #expect(j["kind"] == "report" && j["source"] == "swoopdive" && j["appVersion"] == "0.1.0" && j["os"] == ["platform": "ios", "arch": "arm64", "release": "27.2"]); #expect(j["summary"].string == r.text && r.text == "Order:\nHow is the weather?\n\nAnswer:\nBlue."); #expect(r.also.contains("0.1.0") && r.also.contains("27.2"))
        #expect(Report.address.scheme == "https")
    }
    @Test(arguments: [("1.0.0", "1.0.0"), ("1", "1.0.0"), ("", "0.0.0"), ("1.2.3.4", "1.2.3")]) func versions(_ v: String, _ wanted: String) { #expect(Report(order: "", answer: "x", version: v, system: "26.5").version == wanted) }
    /** The server keeps 1,500 letters: what is longer is cut before the person sees it, not behind their back. A key never stands in it. */
    @Test func shortAndClean() async {
        var r = Report(order: String(repeating: "ö🙂", count: 400), answer: "My key is sk-ant-abcdefghijklmnop. " + String(repeating: "x", count: 4000), version: "1.0.0", system: "27.2"); #expect(r.text.utf16.count <= 1500 && r.text.utf16.count > 1490 && r.ready); #expect(r.text.contains("[key]") && !r.text.contains("abcdefgh"))
        let w = Script([]); r.text += "more"; #expect(!r.ready); await #expect(throws: Trouble.self) { try await r.send(to: here, wire: w) }; r.text = "  "; await #expect(throws: Trouble.self) { try await r.send(to: here, wire: w) }; #expect(w.requests.isEmpty)
    }
    /** "Sent" is said only when it is kept. */
    @Test(arguments: [(200, #"{"ok":true,"ref":"AKR-ABCD2345","stored":false}"#, "no room"), (200, "<html>", "did not arrive"), (429, "", "Too many"), (503, #"{"error":"busy"}"#, "did not arrive"), (400, #"{"error":"RAW"}"#, "did not arrive")]) func notKept(_ status: Int, _ body: String, _ wanted: String) async {
        do { _ = try await Report(order: "a", answer: "b", version: "1.0.0", system: "27.2").send(to: here, wire: Script([.init(status: status, lines: [body])])); Issue.record("said to be sent") } catch { #expect(error.localizedDescription.contains(wanted) && !error.localizedDescription.contains("RAW"), "\(error.localizedDescription)") }
    }
}
/** The agreement can be taken back, for each service by itself. */
@Suite struct AgreementTests { @Test func takenBack() { var s = Settings(); s.agreed = ["anthropic", "openai", "other:10.0.0.2", "other:example.com"]; s.takeBack("openai"); #expect(s.agreed == ["anthropic", "other:10.0.0.2", "other:example.com"]); #expect(s.hasAgreed("anthropic") && s.hasAgreed("other") && !s.hasAgreed("openai")); s.takeBack("other"); #expect(s.agreed == ["anthropic"]) }
    @Test func everyServiceHasAPageAboutData() { for s in Services.all where s.id != "other" { #expect(URL(string: s.privacy)?.scheme == "https", "\(s.id)") } }
    /** Both instructions hold the limits. */
    @Test(arguments: [true, false]) func limits(_ small: Bool) { let t = Prompt.system(Settings(), memory: [], skills: [], small: small); for w in ["sexual", "hurt", "themselves", "medical", "legal", "money"] { #expect(t.contains(w), "\(w)") } }
}
