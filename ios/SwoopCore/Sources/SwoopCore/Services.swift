import Foundation

public enum Format: String, Codable, Sendable { case anthropic, openai }

/** An AI service known by name. Every other address that speaks one of the two common formats works too. */
public struct Service: Sendable, Equatable, Identifiable {
    public let id, name, maker, url: String; public let format: Format
    /** How its keys begin: a key put into the wrong place is noticed before it goes anywhere. */
    public let begins: [String]
    /** What the service itself says about people's data, and the terms its keys stand under. */
    public let privacy: String; public var terms = ""
    /** What has to be said about this service before its first use, besides what holds for all. */
    public var note = ""
    /** The model that is suggested, and what its name must not hold. */
    let wanted: [String]
}

public enum Services {
    public static let all: [Service] = [
        Service(id: "anthropic", name: "Claude", maker: "Anthropic", url: "https://api.anthropic.com/v1", format: .anthropic, begins: ["sk-ant-"], privacy: "https://www.anthropic.com/legal/privacy", terms: "https://www.anthropic.com/legal/commercial-terms", wanted: ["claude-sonnet", "claude-opus", "claude"]),
        Service(id: "openai", name: "GPT", maker: "OpenAI", url: "https://api.openai.com/v1", format: .openai, begins: ["sk-"], privacy: "https://openai.com/policies/privacy-policy/", terms: "https://openai.com/policies/services-agreement/", wanted: ["gpt-"]),
        Service(id: "xai", name: "Grok", maker: "SpaceXSI", url: "https://api.x.ai/v1", format: .openai, begins: ["xai-"], privacy: "https://spacexsi.com/legal/faq-enterprise", terms: "https://spacexsi.com/legal/terms-of-service-enterprise", wanted: ["grok-"]),
        Service(id: "deepseek", name: "DeepSeek", maker: "DeepSeek", url: "https://api.deepseek.com/v1", format: .openai, begins: ["sk-"], privacy: "https://cdn.deepseek.com/policies/en-US/deepseek-privacy-policy.html", note: "DeepSeek says that it keeps data in China and may use it to improve its models.", wanted: ["deepseek-flash", "deepseek-v", "deepseek"]),
        Service(id: "perplexity", name: "Perplexity", maker: "Perplexity", url: "https://api.perplexity.ai/orchestrator/v1", format: .openai, begins: ["pplx-"], privacy: "https://www.perplexity.ai/hub/legal/privacy-notice", wanted: []),
        Service(id: "other", name: "Another service", maker: "", url: "", format: .openai, begins: [], privacy: "", wanted: []),
    ]
    public static func named(_ id: String) -> Service? { all.first { $0.id == id } }
    /** Their makers allow no use of their name or no keys in an app without a yes, and we have asked for it. Until it is there they are offered in test builds only; then the name goes out of this line. Perplexity (2 January 2027) has nothing against its name in plain text, but its papers say that a key must not be in a mobile app, and whether that means a person's own key is not answered. */
    static let asked: Set<String> = ["deepseek", "perplexity"]
    /** `waiting`: also those whose yes is not there yet. */
    public static func offered(waiting: Bool) -> [Service] { all.filter { waiting || !asked.contains($0.id) } }
    /** It stands under the list. */
    public static let independent = "These services belong to their makers. None of them is connected with SwoopDive or has endorsed it."

    /** Before an AI works in the browser for the first time. */
    public static func browsing(_ who: String) -> String { "May the AI of \(who) work in SwoopDive's browser for you? It then reads the pages that are open there and can get pictures of them, also where you are signed in. It opens pages, presses and writes. Before something is sent, accepted or deleted you are asked. Paying, passwords, cards and codes stay yours, and an AI can be misled by what a page says, so watch what it does. “Stop” ends it at once." }
    /** What is asked before the first word goes to a service of somebody else (App Review 5.1.2), the same on every page. `who`: its maker, or the address. */
    public static func question(_ who: String, note: String = "") -> String {
        "To answer, SwoopDive sends \(who): what you say or type, this talk so far, what it remembers of you, your skills, and what an order needs. That can be calendar entries, reminders, names of contacts, pictures you choose, and the text and pictures of web pages. Words of other people can stand in all of these.\n\nNot sent: your voice, and the numbers and addresses from your contacts.\n\nIt goes straight to \(who), to your own account there and under its terms. Some services are meant for business use only.\(note.isEmpty ? "" : " " + note)\n\nAn AI can be wrong. You must be 18 or older. You can take this back in Settings, under AI."
    }

    /** Only keys from the makers' own consoles. What a chat plan or a browser signs in with is no key, and it is not sent anywhere. */
    public static func noKey(_ key: String) -> String? { key.range(of: #"^(?:sk-ant-(?:oat|ort|sid)|eyJ|sess-)"#, options: .regularExpression) == nil ? nil : "This is the sign-in of a chat plan, not a key. SwoopDive needs a key from the service's own console. It was not sent." }

    public struct Wrong: LocalizedError, Equatable { public let words: String; public var errorDescription: String? { words } }

    /** The address as the service gives it, checked: encrypted, or in the person's own network; no password in it. */
    public static func base(_ address: String) throws -> URL {
        var t = address.trimmingCharacters(in: .whitespacesAndNewlines); while t.hasSuffix("/") { t.removeLast() }
        for end in ["/chat/completions", "/messages", "/responses", "/models"] where t.lowercased().hasSuffix(end) { t.removeLast(end.count) }
        guard let u = URLComponents(string: t), let host = u.host, !host.isEmpty, let scheme = u.scheme?.lowercased() else { throw Wrong(words: "This is not a web address.") }
        if u.user != nil || u.password != nil { throw Wrong(words: "Put the key into its own field, not into the address.") }
        guard scheme == "https" || (scheme == "http" && isNear(host)) else { throw Wrong(words: "The address must begin with https://. Only a computer in your own network may do without.") }
        guard let url = u.url else { throw Wrong(words: "This is not a web address.") }
        return url
    }
    /** This phone, or the person's own network by its number or its .local name. */
    static func isNear(_ host: String) -> Bool {
        host == "localhost" || host == "127.0.0.1" || host == "[::1]" || host == "::1" || host.range(of: #"^(?:10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+|[A-Za-z0-9-]+\.local)$"#, options: .regularExpression) != nil
    }

    /** Is this key meant for somebody else? Then it is not sent. */
    public static func belongsElsewhere(_ key: String, to id: String) -> Service? {
        guard id != "other", let mine = named(id) else { return nil }
        if mine.begins.contains(where: key.hasPrefix), !(id != "anthropic" && key.hasPrefix("sk-ant-")) { return nil }
        return all.filter { $0.id != id }.first { s in s.begins.contains { $0.count > 3 && key.hasPrefix($0) } }
    }

    /** The model to begin with, out of those the service names: the wanted family, newest version, nothing that only draws, hears or sorts. */
    public static func best(_ models: [String], for id: String) -> String? {
        let talks = models.filter { $0.range(of: #"image|imagine|video|audio|tts|speech|embed|realtime|live|transcri|whisper|moderat|search|rerank|guard|dall|sora|instruct|codex|preview"#, options: [.regularExpression, .caseInsensitive]) == nil }
        func version(_ m: String) -> [Int] { // "claude-sonnet-5-6" and "gpt-6.1-terra"; a date at the end is no version
            guard let r = m.range(of: #"\d+(?:[.-]\d+)*"#, options: .regularExpression) else { return [] }
            return m[r].split(whereSeparator: { ".-".contains($0) }).compactMap { Int($0) }.filter { $0 < 1000 }
        }
        for family in named(id)?.wanted ?? [] {
            let of = talks.filter { $0.lowercased().hasPrefix(family) }
            if let m = of.max(by: { a, b in let x = version(a), y = version(b); return x == y ? a.count > b.count : x.lexicographicallyPrecedes(y) }) { return m }
        }
        return talks.first ?? models.first
    }
}
