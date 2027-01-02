import Foundation

/** A bad answer, reported to the maker of SwoopDive. It goes out only when the person presses Send, and only with what the person sees on the page before. */
public struct Report: Sendable, Equatable {
    public static let address = URL(string: "https://akroncode.dev/api/crash")!, MOST = 1500
    public let version, system: String; public var text: String
    /** `version`: of the app, with three numbers, which the address wants. A key that stands in the talk is taken out at once. */
    public init(order: String, answer: String, version: String, system: String) {
        var v = version.split(separator: ".").prefix(3).map { String($0.filter(\.isNumber).prefix(4)) }.filter { !$0.isEmpty }; while v.count < 3 { v.append("0") }; self.version = v.joined(separator: ".")
        self.system = String(system.filter { $0.isASCII && ($0.isLetter || $0.isNumber || ".-_".contains($0)) }.prefix(40)); let o = Self.short(Self.clean(order), 500), head = o.isEmpty ? "Answer:\n" : "Order:\n\(o)\n\nAnswer:\n"; text = head + Self.short(Self.clean(answer), Self.MOST - head.utf16.count)
    }
    /** What goes along with the text, in words for people. */
    public var also: String { "Along with it goes: that it comes from SwoopDive for iPhone \(version) on iOS \(system)." }
    public var ready: Bool { !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && text.utf16.count <= Self.MOST }
    static func short(_ t: String, _ most: Int) -> String { guard t.utf16.count > most else { return t }; var s = t; while s.utf16.count > most - 1 { s.removeLast() }; return s + "…" }
    static func clean(_ t: String) -> String { t.replacingOccurrences(of: #"(?<![\w-])(?:sk-|pplx-|xai-|ghp_)[\w-]{12,}"#, with: "[key]", options: .regularExpression) }
    var body: JSONValue { ["kind": "report", "source": "swoopdive", "type": "SwoopDive for iPhone: reported answer", "appVersion": .string(version), "os": ["platform": "ios", "arch": "arm64", "release": .string(system)], "summary": .string(text)] }

    /** Sends it → the number under which it is kept. */
    public func send(to: URL = address, wire: any Wire = Net()) async throws -> String {
        guard ready else { throw Trouble("The report is empty or longer than \(Self.MOST) letters.") }
        var r = URLRequest(url: to); r.httpMethod = "POST"; r.setValue("application/json", forHTTPHeaderField: "content-type"); r.httpBody = body.data; var t = "", status = 0
        do { let a = try await wire.open(r); status = a.status; for try await l in a.lines { t += l; if t.count > 20_000 { break } } } catch { if Task.isCancelled || error is CancellationError { throw CancellationError() }; throw Trouble("The report could not be sent. Look whether the iPhone has internet, and try again.") }
        if status == 429 { throw Trouble("Too many reports came from here in the last hour. Try again later.") }
        let j = JSONValue.parse(t) ?? .null; guard status == 200, j["ok"] == true, let ref = j["ref"].string, ref.range(of: #"^AKR-[A-Z0-9]{4,16}$"#, options: .regularExpression) != nil else { throw Trouble("The report did not arrive: our server has a problem right now. Try again later.") }
        guard j["stored"] != false else { throw Trouble("The report arrived, but our server has no room to keep it right now. Try again later.") }
        return ref
    }
}
