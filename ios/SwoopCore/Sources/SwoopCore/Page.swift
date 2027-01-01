import Foundation

/** The words of a web page, without its machinery. */
public enum Page {
    public static func text(_ html: String, most: Int = 12_000) -> String {
        var s = html; for (a, b) in [(#"(?is)<!--.*?-->"#, " "), (#"(?is)<(script|style|noscript|svg|template|head)\b.*?</\1\s*>"#, " "), (#"(?i)<(?:br|/p|/div|/li|/tr|/h[1-6]|/section|/article)\b[^>]*>"#, "\n"), (#"(?s)<[^>]*>"#, " ")] { s = s.replacingOccurrences(of: a, with: b, options: .regularExpression) }
        for (a, b) in ["&nbsp;": " ", "&lt;": "<", "&gt;": ">", "&quot;": "\"", "&#39;": "'", "&apos;": "'", "&ndash;": "–", "&mdash;": "—", "&hellip;": "…", "&euro;": "€"] { s = s.replacingOccurrences(of: a, with: b) }
        while let r = s.range(of: #"&#x?[0-9a-fA-F]{1,6};"#, options: .regularExpression) { let t = s[r].dropFirst(2).dropLast(); let n = t.lowercased().hasPrefix("x") ? UInt32(t.dropFirst(), radix: 16) : UInt32(t); s.replaceSubrange(r, with: n.flatMap(Unicode.Scalar.init).map { String(Character($0)) } ?? " ") }
        s = s.replacingOccurrences(of: "&amp;", with: "&").replacingOccurrences(of: #"[ \t\r\u{00A0}]+"#, with: " ", options: .regularExpression).replacingOccurrences(of: #" ?\n[ \n]*"#, with: "\n", options: .regularExpression).trimmingCharacters(in: .whitespacesAndNewlines)
        return s.count > most ? s.prefix(most) + "\n… (the page is longer)" : s
    }
    public static func title(_ html: String) -> String { html.range(of: #"(?is)<title[^>]*>(.*?)</title>"#, options: .regularExpression).map { text(String(html[$0]).replacingOccurrences(of: #"(?i)</?title[^>]*>"#, with: "", options: .regularExpression), most: 200) } ?? "" }

    /** Loads a page of the internet: no cookies, no address inside the user's own network, also not by being sent on to one. */
    public static func load(_ url: URL) async throws -> String {
        let c = URLSessionConfiguration.ephemeral; c.timeoutIntervalForRequest = 15; c.timeoutIntervalForResource = 30; c.httpCookieStorage = nil; c.httpAdditionalHeaders = ["Accept": "text/html,text/plain;q=0.9,application/json;q=0.8", "Accept-Language": Locale.preferredLanguages.first ?? "en"]
        guard let scheme = url.scheme?.lowercased(), ["http", "https"].contains(scheme), let host = url.host, await !Web.leadsHome(host) else { throw Trouble(Web.HOME) }
        let s = URLSession(configuration: c, delegate: Outside(), delegateQueue: nil); defer { s.finishTasksAndInvalidate() }
        let (bytes, r) = try await s.bytes(from: url); guard let h = r as? HTTPURLResponse else { throw Trouble("The page did not come.") }
        guard (200..<300).contains(h.statusCode) else { throw Trouble("The page could not be read (\(h.statusCode)).") }
        let type = h.mimeType ?? "text/html"; guard type.hasPrefix("text/") || type.contains("json") || type.contains("xml") else { throw Trouble("This is no page with words (\(type)).") }
        var d = Data(); for try await b in bytes { d.append(b); if d.count > 1_500_000 { break } }; bytes.task.cancel()
        let t = String(data: d, encoding: .utf8) ?? String(decoding: d, as: UTF8.self); return type.contains("html") ? "\(title(t))\n\(text(t))" : String(t.prefix(12_000))
    }
    final class Outside: NSObject, URLSessionTaskDelegate, Sendable { func urlSession(_ s: URLSession, task: URLSessionTask, willPerformHTTPRedirection r: HTTPURLResponse, newRequest: URLRequest) async -> URLRequest? { guard let u = newRequest.url, ["http", "https"].contains(u.scheme?.lowercased() ?? ""), let h = u.host, await !Web.leadsHome(h) else { return nil }; return newRequest } }
}
