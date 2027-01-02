import Foundation

public struct Settings: Codable, Sendable, Equatable {
    public var name = "SwoopDive", user = ""; public var service = "apple"; public var models: [String: String] = [:]; public var address = ""
    public var speak = true; public var speed = 1.0; public var pause = 1.5; public var language = ""; public var voice = ""; public var started = false, asked = false // the name was given; the iPhone has asked its questions
    /** To which services the user has agreed that their words go (App Review 5.1.2). */
    public var agreed: [String] = []
    /** Which of them may work in SwoopDive's browser. */
    public var browses: [String] = []
    private static func of(_ key: String, _ id: String) -> Bool { key == id || id == "other" && key.hasPrefix("other:") }
    public func hasAgreed(_ id: String) -> Bool { agreed.contains { Self.of($0, id) } }
    /** The agreement is taken back: the next order asks again before anything goes there. */
    public mutating func takeBack(_ id: String) { agreed.removeAll { Self.of($0, id) }; browses.removeAll { Self.of($0, id) } }
    public init() {}
    public init(from d: Decoder) throws { // a file of an older version lacks what is new
        let c = try d.container(keyedBy: CodingKeys.self); func g<T: Decodable>(_ k: CodingKeys, _ v: T) -> T { (try? c.decodeIfPresent(T.self, forKey: k)) ?? v }
        name = g(.name, name); user = g(.user, user); service = g(.service, service); models = g(.models, models); address = g(.address, address); speak = g(.speak, speak); speed = g(.speed, speed); pause = g(.pause, pause); language = g(.language, language); voice = g(.voice, voice); started = g(.started, started); asked = g(.asked, asked); agreed = g(.agreed, agreed); browses = g(.browses, browses)
    }
    /** It is not Siri and not Apple, and must not be taken for them. */
    public static func mayBeCalled(_ n: String) -> Bool { !Words.flat(n).split(separator: " ").contains { $0 == "siri" || $0 == "apple" } }
    /** A change by voice or typing → what is said about it. */
    public mutating func set(_ what: String, _ value: String) -> String {
        let v = value.trimmingCharacters(in: .whitespacesAndNewlines); let n = Double(v.replacingOccurrences(of: ",", with: ".").prefix { $0.isNumber || $0 == "." })
        switch what {
        case "own_name": guard !v.isEmpty, v.count <= 24 else { return "A name has 1 to 24 letters." }; guard Self.mayBeCalled(v) else { return "Not changed: I cannot be called “\(v)”. That is the name of somebody else. Choose another one." }; name = v; return "From now on you are called \(v)."
        case "user_name": user = String(v.prefix(40)); return "The user is called \(user)."
        case "speak": let on = ["on", "true", "yes", "1"].contains(v.lowercased()); guard on || ["off", "false", "no", "0"].contains(v.lowercased()) else { return "Not changed: say on or off." }; speak = on; return on ? "Answers are read aloud." : "Answers are only written."
        case "speed": guard let n, (0.5...1.5).contains(n) else { return "Not changed: the speed goes from 0.5 to 1.5." }; speed = n; return "The voice speaks at \(n)."
        case "pause": guard let n, (0.5...10).contains(n) else { return "Not changed: the pause goes from 0.5 to 10 seconds." }; pause = n; return "An order counts as finished after \(n) seconds of silence."
        case "language": guard v.isEmpty || v.range(of: #"^[a-z]{2,3}(?:-[A-Za-z]{2,4})*$"#, options: .regularExpression) != nil else { return "Not changed: a language is written like en-US." }; language = v; return v.isEmpty ? "The language of the iPhone counts." : "I listen in \(v) from now on."
        default: return "There is no setting called \(what)."
        }
    }
}
public struct Skill: Codable, Sendable, Equatable, Identifiable { public var id = UUID(); public var name, when, text: String; public var on = true; public init(name: String, when: String, text: String) { self.name = name; self.when = when; self.text = text } }
public struct Line: Codable, Sendable, Equatable, Identifiable { public var id = UUID(); public var mine: Bool; public var text: String; public var at: Date; public init(mine: Bool, text: String, at: Date = Date()) { self.mine = mine; self.text = text; self.at = at } }
public struct Chat: Codable, Sendable, Equatable, Identifiable {
    public var id = UUID(); public var at = Date(); public var lines: [Line] = []; public init() {}
    public var title: String { let t = lines.first(where: \.mine)?.text ?? "New talk"; return t.count > 48 ? t.prefix(47) + "…" : t }
}

/** Where everything is kept: files in the app's own folder, on this iPhone only. Keys are never among them. */
public struct Shelf: Sendable {
    public let folder: URL
    public init(_ folder: URL) { self.folder = folder; try? FileManager.default.createDirectory(at: folder.appending(path: "chats"), withIntermediateDirectories: true) }
    private func read<T: Decodable>(_ name: String, _ none: T) -> T { guard let d = try? Data(contentsOf: folder.appending(path: name)) else { return none }; return (try? JSONDecoder().decode(T.self, from: d)) ?? none }
    private func write<T: Encodable>(_ name: String, _ v: T) {
        guard let d = try? JSONEncoder().encode(v) else { return }
        #if os(iOS)
        try? d.write(to: folder.appending(path: name), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        #else
        try? d.write(to: folder.appending(path: name), options: .atomic)
        #endif
    }
    public var settings: Settings { get { read("settings.json", Settings()) } nonmutating set { write("settings.json", newValue) } }
    public var memory: [String] { get { read("memory.json", []) } nonmutating set { write("memory.json", newValue) } }
    public var skills: [Skill] { get { read("skills.json", []) } nonmutating set { write("skills.json", newValue) } }
    public var chats: [Chat] { ((try? FileManager.default.contentsOfDirectory(atPath: folder.appending(path: "chats").path)) ?? []).filter { $0.hasSuffix(".json") }.compactMap { read("chats/\($0)", nil as Chat?) }.sorted { $0.at > $1.at } }
    public func keep(_ c: Chat) { write("chats/\(c.id.uuidString).json", c) }
    public func drop(_ id: UUID) { try? FileManager.default.removeItem(at: folder.appending(path: "chats/\(id.uuidString).json")) }

    /** Does this look like something that must not be kept? */
    public static func secret(_ t: String) -> Bool {
        let d = t.filter { $0.isNumber }.count
        return t.range(of: #"(?<!\p{L})(?:password|passcode|passwort|kennwort|pin|cvv|cvc|security code|contraseña|mot de passe|hasło|пароль|পাসওয়ার্ড|पासवर्ड)(?!\p{L})"#, options: [.regularExpression, .caseInsensitive]) != nil && t.contains { $0.isNumber } || (d >= 13 && t.range(of: #"(?:\d[ -]?){13,19}"#, options: .regularExpression) != nil) || t.range(of: #"(?<![\w-])(?:sk-|pplx-|xai-|ghp_)[\w-]{12,}"#, options: .regularExpression) != nil
    }
    public func remember(_ text: String) -> String {
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines); if Self.secret(t) { return "Not kept: passwords, codes and card numbers are never remembered." }
        var m = memory; if m.contains(where: { Words.flat($0) == Words.flat(t) }) { return "That is already remembered." }; m.append(String(t.prefix(400))); memory = Array(m.suffix(200)); return "Remembered: \(t.prefix(400))"
    }
    /** The same name again: the new one takes its place. */
    public func save(_ k: Skill) -> String { guard !Self.secret(k.text) else { return "Not kept: passwords, codes and card numbers are never kept." }; var l = skills; let old = l.firstIndex { Words.flat($0.name) == Words.flat(k.name) }; if let old { var k = k; k.id = l[old].id; l[old] = k } else { l.append(k) }; skills = l; return "The skill “\(k.name)” is \(old == nil ? "kept" : "changed")." }
    public func skill(_ name: String) -> Skill? { skills.first { $0.on && Words.flat($0.name) == Words.flat(name) } }
    /** What holds all of these words goes. */
    public func forget(_ words: String) -> [String] { let w = Words.flat(words).split(separator: " ").map(String.init); guard !w.isEmpty else { return [] }; let gone = memory.filter { let m = Words.flat($0); return w.allSatisfy { m.contains($0) } }; if !gone.isEmpty { memory = memory.filter { !gone.contains($0) } }; return gone }
}
