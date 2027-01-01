import Foundation
import Testing
@testable import SwoopCore

@Suite struct WebTests {
    @Test(arguments: [("example.com", "https://example.com"), (" example.com/a?b=c ", "https://example.com/a?b=c"), ("http://example.com/x", "http://example.com/x"), ("https://example.com", "https://example.com"), ("sub.example.co.uk:8443/x", "https://sub.example.co.uk:8443/x"), ("weather in Graz", "https://duckduckgo.com/?q=weather%20in%20Graz"), ("what is 3.5", "https://duckduckgo.com/?q=what%20is%203.5"), ("3.5", "https://duckduckgo.com/?q=3.5"), ("javascript:alert(1)", "https://duckduckgo.com/?q=javascript%3Aalert%281%29"), ("file:///etc/passwd", "https://duckduckgo.com/?q=file%3A%2F%2F%2Fetc%2Fpasswd"), ("a&b=c#d", "https://duckduckgo.com/?q=a%26b%3Dc%23d")]) func whatIsTyped(_ t: String, _ wanted: String) { #expect(Web.place(t)?.absoluteString == wanted) }
    @Test func nothingTyped() { #expect(Web.place("  \n") == nil) }
    @Test func onlyEncrypted() {
        func w(_ t: String, inside: Bool = false, tests: Bool = false) -> Web.Way { Web.way(URL(string: t)!, inside: inside, tests: tests) }
        #expect(w("https://example.com") == .here); #expect(w("http://example.com:80/a?b") == .encrypted(URL(string: "https://example.com/a?b")!)); #expect(w("http://127.0.0.1:5000/x") == .encrypted(URL(string: "https://127.0.0.1:5000/x")!)); #expect(w("http://127.0.0.1:5000/x", tests: true) == .here); #expect(w("http://192.168.0.1/", tests: true) != .here)
        for t in ["tel:+15550100", "mailto:a@example.com", "whatsapp://send?text=x", "sms:1", "itms-apps://x"] { #expect(w(t) == .app, "\(t)"); #expect(w(t, inside: true) != .app, "a hidden part of a page must not call anybody: \(t)") }
        for t in ["javascript:alert(1)", "file:///x", "swoopdive://back/1/success", "shortcuts://run-shortcut?name=Pay", "app-settings:", "data:text/html,x", "blob:https://example.com/1", "about:config"] { if case .no = w(t) {} else { Issue.record("\(t)") } }; #expect(w("about:blank") == .here && w("about:srcdoc", inside: true) == .here && w("blob:https://example.com/1", inside: true) == .here)
    }
    @Test func filesThatAreNotKept() {
        for (n, t) in [("song.mp3", "application/octet-stream"), ("x", "audio/mpeg"), ("film.MP4", ""), ("live", "application/vnd.apple.mpegurl"), ("x.torrent", "application/x-bittorrent")] { #expect(Web.refused(name: n, type: t)?.contains("sound or films") == true, "\(n) \(t)") }
        for (n, t) in [("a.ipa", ""), ("setup.exe", "application/octet-stream"), ("x", "application/vnd.android.package-archive"), ("x.mobileconfig", "application/x-apple-aspen-config")] { #expect(Web.refused(name: n, type: t)?.contains("programs") == true, "\(n) \(t)") }
        for (n, t) in [("invoice.pdf", "application/pdf"), ("table.csv", "text/csv"), ("photo.jpg", "image/jpeg"), ("letters.docx", ""), ("all.zip", "application/zip")] { #expect(Web.refused(name: n, type: t) == nil, "\(n) \(t)") }
        #expect(Web.name("../../etc/passwd") == "_.._etc_passwd" && Web.name("") == "file" && Web.name("a\u{202E}fdp.exe") == "a_fdp.exe"); #expect(Web.size(0) == "size not known" && Web.size(240_000).contains("240"))
    }
    /** No code and no English of programmers. */
    @Test func plainWords() {
        for c in [-1001, -1003, -1004, -1009, -1022, -1200, -1202, -1, -998] { let t = Web.why(NSError(domain: NSURLErrorDomain, code: c, userInfo: [NSLocalizedDescriptionKey: "RAW"]), host: "example.com"); #expect(t != nil && !t!.contains("RAW") && !t!.contains("\(c)"), "\(c)") }
        #expect(Web.why(NSError(domain: NSURLErrorDomain, code: -999), host: "x") == nil); #expect(Web.why(NSError(domain: "WebKitErrorDomain", code: 102), host: "x") == nil)
    }
}
