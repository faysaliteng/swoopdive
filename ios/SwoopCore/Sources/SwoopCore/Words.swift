import Foundation

/** Words with a meaning of their own when they are spoken. The lists are those of SwoopDive on the computer. */
public enum Words {
    struct Lists: Decodable { let stop, pause, goOn, please, hurry, atOnce: [String] }
    static let lists: Lists = { let u = Bundle.module.url(forResource: "words", withExtension: "json")!; return try! JSONDecoder().decode(Lists.self, from: Data(contentsOf: u)) }()
    static let stops = Set(lists.stop.map(flat)), goOns = Set(lists.goOn.map(flat))
    static func longest(_ l: [String]) -> [String] { l.map(flat).sorted { $0.count > $1.count } }
    static let polite = longest(lists.please), hurry = longest(lists.hurry), atOnce = longest(lists.atOnce)

    /** Small letters, no marks, no accents on Latin letters. */
    public static func flat(_ s: String) -> String {
        var t = s.precomposedStringWithCompatibilityMapping.lowercased().replacingOccurrences(of: "[’`´]", with: "'", options: .regularExpression)
        t = t.replacingOccurrences(of: "[\u{064B}-\u{0652}\u{0670}\u{0640}]", with: "", options: .regularExpression).replacingOccurrences(of: "[أإآ]", with: "ا", options: .regularExpression)
        t = t.decomposedStringWithCanonicalMapping.replacingOccurrences(of: #"([a-z])\p{M}+"#, with: "$1", options: .regularExpression).precomposedStringWithCanonicalMapping
        return t.replacingOccurrences(of: #"[^\p{L}\p{M}\p{N}']+"#, with: " ", options: .regularExpression).trimmingCharacters(in: .whitespaces)
    }
    private static func only(_ text: String, _ list: Set<String>) -> Bool {
        var t = text; guard !t.isEmpty, t.count <= 60 else { return false }
        for _ in 0..<5 {
            if list.contains(t) { return true }
            if let p = polite.first(where: { t.hasPrefix($0 + " ") }) { t = String(t.dropFirst(p.count + 1)) } else if let p = polite.first(where: { t.hasSuffix(" " + $0) }) { t = String(t.dropLast(p.count + 1)) } else { // said twice
                let w = t.split(separator: " ").map(String.init); return w.count > 1 && (1...(w.count / 2)).contains { n in w.count % n == 0 && list.contains(w.prefix(n).joined(separator: " ")) && stride(from: 0, to: w.count, by: n).allSatisfy { Array(w[$0..<($0 + n)]) == Array(w.prefix(n)) } }
            }
        }
        return list.contains(t)
    }
    /** Only a stop word, also in a hurry ("no no, stop", "stop right now"). "Stop the music" is an order. */
    public static func isStop(_ text: String, name: String = "") -> Bool {
        var t = called(text, name)?.lowercased() ?? text; t = flat(t); guard !t.isEmpty, t.count <= 60 else { return false }; if only(t, stops) { return true }
        for _ in 0..<5 {
            if let a = hurry.first(where: { t.hasPrefix($0 + " ") }) { t = String(t.dropFirst(a.count + 1)) } else if let b = atOnce.first(where: { t.hasSuffix(" " + $0) }) { t = String(t.dropLast(b.count + 1)) } else { return false }
            if only(t, stops) { return true }
        }
        return false
    }
    public static func isGoOn(_ text: String) -> Bool { only(flat(text), goOns) }

    /** "Hey Alex, what is on today?" → "what is on today?"; nil when the name does not stand at the beginning. The name alone gives "". */
    public static func called(_ text: String, _ name: String) -> String? {
        let n = flat(name); guard !n.isEmpty else { return nil }
        for name in Set([n, "swoopdive", "swoop dive"]) {
            let p = #"^\W*(?:(?:hey|hi|hello|ok|okay|hallo|salut|hola|ciao|oi|привет|হে|এই|हे|अरे)\W+)?"# + NSRegularExpression.escapedPattern(for: name).replacingOccurrences(of: " ", with: #"\W+"#) + #"(?![\p{L}\p{N}])[\s,.!?:;–—-]*"#
            let plain = text.decomposedStringWithCanonicalMapping.replacingOccurrences(of: #"([A-Za-z])\p{M}+"#, with: "$1", options: .regularExpression).precomposedStringWithCanonicalMapping
            if let r = plain.range(of: p, options: [.regularExpression, .caseInsensitive]) { let used = plain.distance(from: plain.startIndex, to: r.upperBound); return String(text.dropFirst(min(used, text.count))) }
        }
        return nil
    }

    /** Does the sentence hang in the air? "Write to Ana and", "remind me to". Then more time is given. */
    public static func hangs(_ text: String) -> Bool {
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines); if t.hasSuffix(",") || t.hasSuffix("…") || t.hasSuffix(":") { return true }; if let l = t.last, ".!?。？！।".contains(l) { return false }
        return ["and", "or", "but", "to", "the", "a", "an", "of", "for", "with", "that", "at", "in", "on", "my", "is", "are", "um", "uh", "er", "then", "because", "if", "when", "please", "und", "oder", "aber", "dass", "zu", "der", "die", "das", "ein", "eine", "für", "mit", "von", "am", "um", "im", "et", "ou", "mais", "que", "de", "le", "la", "les", "un", "une", "à", "pour", "avec", "y", "o", "pero", "el", "los", "las", "con", "para", "che", "il", "per", "ale", "że", "na", "и", "но", "что", "в", "на", "এবং", "আর", "যে", "और", "कि", "को"].contains(flat(t.split(whereSeparator: \.isWhitespace).last.map(String.init) ?? ""))
    }
}
