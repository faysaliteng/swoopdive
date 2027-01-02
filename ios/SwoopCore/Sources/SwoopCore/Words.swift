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
    /** The answer to a question with yes or no, as the whole of what was said; nil: it is neither. Kept small on purpose: the shared rules know more, and take its place. */
    public static func answer(_ text: String, name: String = "") -> Bool? {
        let t = flat(called(text, name) ?? text); if only(t, YES) { return true }; return only(t, NO) ? false : nil
    }
    static let YES: Set<String> = Set(["yes", "yeah", "yep", "ok", "okay", "sure", "go ahead", "do it", "yes do it", "ja", "jawohl", "ja mach das", "mach das", "oui", "vas-y", "d'accord", "sí", "si", "dale", "claro", "sì", "sim", "tak", "да", "давай", "evet", "tamam", "হ্যাঁ", "হ্যা", "জি", "हाँ", "हां", "जी", "نعم", "はい", "是", "好", "好的", "네"].map(flat))
    static let NO: Set<String> = Set(["no", "nope", "no thanks", "don't", "don't do it", "better not", "nein", "nee", "lieber nicht", "nein danke", "non", "non merci", "no gracias", "não", "nie", "нет", "не надо", "hayır", "না", "नहीं", "لا", "いいえ", "不", "不要", "아니요"].map(flat))
    public static func isGoOn(_ text: String) -> Bool { only(flat(text), goOns) }

    /** "Hey Alex, what is on today?" → "what is on today?"; nil when the name does not stand at the beginning. The name alone gives "". */
    public static func called(_ text: String, _ name: String) -> String? {
        let n = flat(name); guard !n.isEmpty else { return nil }
        for name in Set([n, "swoopdive", "swoop dive"]) {
            let p = #"^\W*(?:(?:hey|hi|hello|ok|okay|hallo|salut|hola|ciao|oi|привет|হে|এই|हे|अरे)\W+)?"# + NSRegularExpression.escapedPattern(for: name).replacingOccurrences(of: " ", with: #"\W+"#) + #"(?![\p{L}\p{N}])[\s,.!?:;–—-]*"#
            let plain = text.decomposedStringWithCanonicalMapping.replacingOccurrences(of: #"([A-Za-z])\p{M}+"#, with: "$1", options: .regularExpression).precomposedStringWithCanonicalMapping
            if let r = plain.range(of: p, options: [.regularExpression, .caseInsensitive]) { let used = plain.distance(from: plain.startIndex, to: r.upperBound); return String(text.dropFirst(min(used, text.count))) }
        }
        return n == "swoopdive" ? nil : alike(text, n)
    }

    /** A name that the recognition does not know is written in its own way, "menu", "Minoo" for "Minu": what counts is how it sounds. The rule is that of the computer's app. */
    static func alike(_ text: String, _ name: String) -> String? {
        let hey = text.range(of: #"^\W*(?:hey|hi|hello|ok|okay|hallo|salut|hola|ciao|oi)\W+"#, options: [.regularExpression, .caseInsensitive]), from = hey?.upperBound ?? text.startIndex; let own = sound(name), many = name.split(separator: " ").count; guard own.count > 2 else { return nil }
        let most = max(0.5, Double(own.count) * 0.2); var end = from, said = "", best: (Double, String.Index)?
        for i in 0..<(many + 2) {
            guard let m = text[end...].range(of: #"^[\s,.!-]*[\p{L}\p{M}\p{N}'’]+"#, options: .regularExpression) else { break }; if i > 0, text[m].contains(where: { ",.!".contains($0) }) { break }
            said += text[m]; end = m.upperBound; let d = apart(sound(said), own) + (i >= many ? 0.2 : 0); if d <= most, d < best?.0 ?? 9 { best = (d, end) }
        }
        guard let b = best, hey != nil || b.0 <= 0.5 else { return nil }; let rest = text[b.1...]; guard hey != nil || rest.isEmpty || rest.first.map({ ",.!?:;".contains($0) }) == true || b.0 <= 0.2 else { return nil } // a word that only sounds alike, in the middle of talk, is no call
        return String(rest.drop { !$0.isLetter && !$0.isNumber })
    }
    /** A word by its sound, roughly: one letter for each sound, no matter how it is spelled. */
    static func sound(_ s: String) -> String {
        var t = flat(s.applyingTransform(.toLatin, reverse: false) ?? s).filter { $0.isLetter || $0.isNumber }
        for (a, b) in [("x", "ks"), ("ph", "f"), ("qu", "kv"), ("c(?=[eiy])|z", "s"), ("ck|[cq]", "k"), ("w(?=[aeiou])", "v"), ("^y(?=[aeiou])", "j"), ("ee|ea|ie|y", "i"), ("oo|ou|ew|ue|eu", "u"), ("ai|ei|ey", "e"), ("au|aw|oa|ow", "o"), ("h", ""), (#"(.)\1+"#, "$1"), ("(?<=.{2}[^aeiou])e$", "")] { t = t.replacingOccurrences(of: a, with: b, options: .regularExpression) }
        return t
    }
    /** How far two sounds are apart: a vowel for another counts half, a consonant whole. */
    static func apart(_ a: String, _ b: String) -> Double {
        let y = Array(b), near: Set<String> = ["bp", "pb", "dt", "td", "gk", "kg", "vf", "fv", "mn", "nm", "sc", "cs"]; func vowel(_ c: Character) -> Bool { "aeiou".contains(c) }; func cost(_ c: Character) -> Double { vowel(c) ? 0.5 : 1 }
        var row = y.reduce(into: [0.0]) { $0.append($0.last! + cost($1)) }
        for c in a { let was = row; row = [was[0] + cost(c)]; for (j, d) in y.enumerated() { row.append(min(was[j + 1] + cost(c), row[j] + cost(d), was[j] + (c == d ? 0 : (vowel(c) && vowel(d)) || near.contains("\(c)\(d)") ? 0.5 : 1))) } }
        return row[y.count]
    }

    /** "From now on you are called Mira" → "Mira". Done by the app itself: the same with every AI, and at once. */
    public static func newName(_ text: String) -> String? {
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines); guard !t.hasSuffix("?") else { return nil }
        for p in [#"(?:from now on[, ]+)?(?:you(?:'re|’re| are)(?: now)? (?:called|named)|your (?:new )?name is(?: now)?|(?:call|name) yourself) (.+?)(?: from now on| now| again)?"#, #"from now on[, ]+i(?:'ll|’ll| will)? call you (.+?)"#, #"i(?:'ll|’ll| will)? call you (.+?) from now on"#,
            #"(?:ab jetzt |von jetzt an |ab sofort )?(?:heißt du|du heißt(?: jetzt| ab jetzt)?|dein (?:neuer )?name ist(?: jetzt)?|nenn(?:e)? dich) (.+?)"#, #"(?:a partir de ahora )?(?:te llamas|tu nombre es) (.+?)"#, #"(?:désormais,? |maintenant,? )?(?:tu t['’]appelles|ton nom est) (.+?)"#, #"(?:d['’]ora in poi )?(?:ti chiami|il tuo nome è) (.+?)"#, #"(?:a partir de agora )?(?:você se chama|o seu nome é|seu nome é) (.+?)"#, #"(?:od teraz )?(?:nazywasz się|masz na imię|twoje imię to) (.+?)"#, #"(?:теперь )?(?:тебя зовут|твоё имя) (.+?)"#, #"(?:এখন থেকে )?তোমার নাম (.+?)"#, #"(?:अब से )?(?:तुम्हारा|आपका) नाम (.+?)(?: है)?"#] {
            guard let e = try? NSRegularExpression(pattern: "^(?:hey |ok(?:ay)?,? |please |bitte )?" + p + #"[\s.!।]*$"#, options: .caseInsensitive), let m = e.firstMatch(in: t, range: NSRange(t.startIndex..., in: t)), let r = Range(m.range(at: 1), in: t) else { continue }
            let n = t[r].trimmingCharacters(in: CharacterSet(charactersIn: " \"“”„‘’'.,!")); let w = flat(n).split(separator: " "); guard (1...3).contains(w.count), n.count <= 24, !w.contains(where: { ["and", "und", "et", "y", "e", "i", "not", "nicht", "what", "how", "a", "an", "the"].contains($0) }) else { continue }; return n
        }
        return nil
    }

    /** Does the sentence hang in the air? "Write to Ana and", "remind me to". Then more time is given. */
    public static func hangs(_ text: String) -> Bool {
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines); if t.hasSuffix(",") || t.hasSuffix("…") || t.hasSuffix(":") { return true }; if let l = t.last, ".!?。？！।".contains(l) { return false }
        return ["and", "or", "but", "to", "the", "a", "an", "of", "for", "with", "that", "at", "in", "on", "my", "is", "are", "um", "uh", "er", "then", "because", "if", "when", "please", "und", "oder", "aber", "dass", "zu", "der", "die", "das", "ein", "eine", "für", "mit", "von", "am", "um", "im", "et", "ou", "mais", "que", "de", "le", "la", "les", "un", "une", "à", "pour", "avec", "y", "o", "pero", "el", "los", "las", "con", "para", "che", "il", "per", "ale", "że", "na", "и", "но", "что", "в", "на", "এবং", "আর", "যে", "और", "कि", "को"].contains(flat(t.split(whereSeparator: \.isWhitespace).last.map(String.init) ?? ""))
    }
}
