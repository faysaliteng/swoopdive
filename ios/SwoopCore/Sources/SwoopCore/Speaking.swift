import Foundation

/** Cuts the answer into sentences while it is still being written, so that the voice begins with the first one. */
public struct Sentences: Sendable {
    private var rest = ""; public init() {}
    static let SHORT: Set<String> = ["mr", "mrs", "ms", "dr", "prof", "st", "no", "vs", "etc", "e.g", "i.e", "z.b", "bzw", "ca", "nr", "str", "approx", "a.m", "p.m", "jan", "feb", "mar", "apr", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]

    public mutating func add(_ piece: String) -> [String] {
        rest += piece; var out: [String] = []
        while let cut = Self.end(rest) { let s = Self.plain(String(rest[..<cut])); rest = String(rest[cut...]); if !s.isEmpty { out.append(s) } }
        return out
    }
    public mutating func finish() -> String? { let s = Self.plain(rest); rest = ""; return s.isEmpty ? nil : s }

    /** Where the first whole sentence ends; nil while that cannot be said yet. */
    static func end(_ t: String) -> String.Index? {
        var i = t.startIndex
        while i < t.endIndex {
            let c = t[i], next = t.index(after: i)
            if c == "\n" || "。！？".contains(c) || "।".contains(c) { return next }
            if ".!?…".contains(c) {
                var e = next; while e < t.endIndex, ".!?…\"”’»)*_".contains(t[e]) { e = t.index(after: e) }
                guard e < t.endIndex else { return nil } // the next letter decides: "3.5" or the end
                if t[e].isWhitespace {
                    let word = t[..<i].split(whereSeparator: { $0.isWhitespace || "(\"“".contains($0) }).last.map { $0.lowercased() } ?? ""
                    let counts = c == "." && e == next && (SHORT.contains(word) || (word.count == 1 && word != "i") || (Int(word) != nil && t[..<i].split(separator: "\n").last?.trimmingCharacters(in: .whitespaces) == word))
                    if !counts { return e }
                }
                i = e; continue
            }
            if t.distance(from: t.startIndex, to: i) > 160, ",;:–—".contains(c), next < t.endIndex, t[next].isWhitespace { return next }
            i = next
        }
        return nil
    }
    /** As it is spoken: no stars, no number signs, no addresses letter by letter. */
    public static func plain(_ t: String) -> String {
        var s = t; for (a, b) in [(#"!?\[([^\]]*)\]\([^)]*\)"#, "$1"), (#"```[a-z]*"#, ""), (#"https?://(?:www\.)?([^\s/]+)\S*"#, "$1"), (#"^\s*(?:#{1,6}|[-*•]|>)\s+"#, ""), (#"[*_`]{1,3}(\S(?:.*?\S)?)[*_`]{1,3}"#, "$1"), (#"[*`#|]"#, ""), (#"\s+"#, " ")] { s = s.replacingOccurrences(of: a, with: b, options: .regularExpression) }
        s = s.trimmingCharacters(in: .whitespacesAndNewlines); return s.contains { $0.isLetter || $0.isNumber } ? s : ""
    }
}

/** When is an order finished? When nothing new has come for a while; longer when the sentence hangs in the air. */
public struct Turn: Sendable {
    public var pause: Double; private(set) public var text = ""; private var changed = 0.0
    public init(pause: Double = 1.5) { self.pause = pause }
    public mutating func hear(_ t: String, at: Double) { let t = t.trimmingCharacters(in: .whitespacesAndNewlines); if t != text { text = t; changed = at } }
    /** Sound of a voice without new words yet: the person is still talking. */
    public mutating func voice(at: Double) { if !text.isEmpty { changed = max(changed, at) } }
    public var until: Double? { text.isEmpty ? nil : changed + (Words.hangs(text) ? max(pause * 2, 3) : pause) }
    public mutating func due(at: Double) -> String? { guard let u = until, at >= u else { return nil }; let t = text; text = ""; return t }
    public mutating func clear() { text = "" }
}

/** What is done with words that were heard. */
public enum Heard: Sendable, Equatable {
    case nothing, stop, order(String)
    /** While it speaks or works, only a stop and its name count: everything else may be its own voice or other people. */
    public static func judge(_ text: String, name: String, busy: Bool) -> Heard {
        if Words.isStop(text, name: name) { return .stop }; guard !Words.flat(text).isEmpty else { return .nothing }
        if let o = Words.called(text, name) { return o.isEmpty ? .nothing : .order(o) }
        return busy ? .nothing : .order(text)
    }
}
