import Foundation

public struct Picture: Sendable, Equatable, Codable { public let type: String; public let data: Data; public init(type: String = "image/jpeg", data: Data) { self.type = type; self.data = data } }
public struct Call: Sendable, Equatable { public let id, name: String; public let args: JSONValue; public init(id: String, name: String, args: JSONValue) { self.id = id; self.name = name; self.args = args } }
public struct Result1: Sendable, Equatable { public let id, name, text: String; public let failed: Bool; public let picture: Picture?; /** The same for the user, word for word, where nothing may be told wrongly: was it sent or not? */ public let plain: String?; public init(id: String, name: String, text: String, failed: Bool = false, picture: Picture? = nil, plain: String? = nil) { self.id = id; self.name = name; self.text = text; self.failed = failed; self.picture = picture; self.plain = plain } }

/** What came back: the words, the steps it wants done, and everything exactly as it was sent, because newer models sign their thoughts together with what was said before. */
public struct Answer: Sendable, Equatable { public var text = ""; public var calls: [Call] = []; public var raw: JSONValue?; public var end = ""; public init() {} }

/** One talk. It only grows: nothing earlier is changed, so the service reads the known part from its cache and signed thoughts stay valid. */
public struct Talk: Sendable, Equatable {
    public enum Entry: Sendable, Equatable { case user(String, [Picture]), model(Answer), results([Result1]) }
    public var system: String
    public private(set) var entries: [Entry] = []
    public init(system: String) { self.system = system }

    public mutating func hear(_ text: String, _ pictures: [Picture] = []) { close("The user said something new before this was done."); entries.append(.user(text, pictures)) }
    public mutating func add(_ a: Answer) { if !a.text.isEmpty || !a.calls.isEmpty { entries.append(.model(a)) } }
    public mutating func add(_ r: [Result1]) { if !r.isEmpty { entries.append(.results(r)) } }

    /** The user's orders so far, without the line of the app above each. */
    var orders: [String] { entries.compactMap { guard case .user(let t, _) = $0, !t.hasPrefix("[From SwoopDive") else { return nil }; return AppleBrain.parts(t).1 } }
    /** The person heard something else than the last answer. */
    mutating func say(_ t: String) { if case .model(var a)? = entries.last, a.calls.isEmpty { a.text = t; a.raw = nil; entries[entries.count - 1] = .model(a) } }

    /** Every step that was asked for needs an answer, or the service refuses the next question: after a stop, it says what did not happen. */
    public mutating func close(_ why: String) { if case .model(let a)? = entries.last, !a.calls.isEmpty { entries.append(.results(a.calls.map { Result1(id: $0.id, name: $0.name, text: "Not done. \(why)", failed: true) })) } }

    /** Too long: the oldest turns go, whole ones only, and with them all signed thoughts, which would no longer be valid. */
    public mutating func cut(to letters: Int) {
        guard size > letters else { return }
        while size > letters, let next = entries.indices.dropFirst().first(where: { if case .user = entries[$0] { return true }; return false }) { entries.removeFirst(next) }
        forget()
    }
    /** The thoughts go, the words and steps stay. */
    public mutating func forget() { entries = entries.map { if case .model(var a) = $0 { a.raw = nil; return .model(a) }; return $0 } }
    public var size: Int { entries.reduce(system.count) { n, e in switch e { case .user(let t, let p): n + t.count + p.count * 6000; case .model(let a): n + a.text.count + a.calls.reduce(0) { $0 + $1.args.text.count }; case .results(let r): n + r.reduce(0) { $0 + $1.text.count + ($1.picture == nil ? 0 : 6000) } } } }
}

/** How a talk is written for each of the two formats. */
public enum Writing {
    public static func request(_ talk: Talk, tools: [Tool], model: String, service: String, format: Format, bends: Set<String> = []) -> JSONValue {
        format == .anthropic ? anthropic(talk, tools, model, bends) : openai(talk, tools, model, service, bends)
    }
    static func url(_ p: Picture) -> String { "data:\(p.type);base64,\(p.data.base64EncodedString())" }

    static func anthropic(_ talk: Talk, _ tools: [Tool], _ model: String, _ bends: Set<String>) -> JSONValue {
        func image(_ p: Picture) -> JSONValue { ["type": "image", "source": ["type": "base64", "media_type": .string(p.type), "data": .string(p.data.base64EncodedString())]] }
        var messages: [JSONValue] = talk.entries.map { e in
            switch e {
            case .user(let t, let p): return ["role": "user", "content": .array(p.map(image) + [["type": "text", "text": .string(t)]])]
            case .model(let a):
                if let raw = a.raw, !raw.array.isEmpty { return ["role": "assistant", "content": raw] }
                return ["role": "assistant", "content": .array((a.text.isEmpty ? [] : [["type": "text", "text": .string(a.text)]]) + a.calls.map { ["type": "tool_use", "id": .string($0.id), "name": .string($0.name), "input": $0.args] })]
            case .results(let r):
                return ["role": "user", "content": .array(r.map { ["type": "tool_result", "tool_use_id": .string($0.id), "is_error": .bool($0.failed), "content": .array([["type": "text", "text": .string($0.text)]] + ($0.picture.map { [image($0)] } ?? []))] })]
            }
        }
        // Two of the user's messages behind one another are one: what was said after a stop stands behind its results.
        messages = messages.reduce(into: []) { all, m in if let last = all.last, last["role"] == m["role"] { all[all.count - 1] = ["role": m["role"], "content": .array(last["content"].array + m["content"].array)] } else { all.append(m) } }
        let mark: JSONValue = ["type": "ephemeral"]
        if !bends.contains("uncached"), let last = messages.indices.last, var o = messages[last]["content"].array.last?.object { // the known part of the talk is read from the cache
            var c = messages[last]["content"].array; o["cache_control"] = mark; c[c.count - 1] = .object(o); messages[last] = ["role": messages[last]["role"], "content": .array(c)]
        }
        var body: [String: JSONValue] = ["model": .string(model), "max_tokens": 8000, "stream": true, "messages": .array(messages), "system": [["type": "text", "text": .string(talk.system), "cache_control": mark]]]
        if bends.contains("uncached") { body["system"] = .string(talk.system) }
        if !tools.isEmpty { body["tools"] = .array(tools.map { ["name": .string($0.name), "description": .string($0.says), "input_schema": $0.schema] }) }
        if model.contains("claude"), !bends.contains("no effort") { body["output_config"] = ["effort": "low"] } // somebody is waiting to be answered
        return .object(body)
    }

    static func openai(_ talk: Talk, _ tools: [Tool], _ model: String, _ service: String, _ bends: Set<String>) -> JSONValue {
        func image(_ p: Picture) -> JSONValue { ["type": "image_url", "image_url": ["url": .string(url(p))]] }
        var messages: [JSONValue] = [["role": "system", "content": .string(talk.system)]]
        for e in talk.entries {
            switch e {
            case .user(let t, let p): messages.append(["role": "user", "content": p.isEmpty ? .string(t) : .array([["type": "text", "text": .string(t)]] + p.map(image))])
            case .model(let a):
                var o: [String: JSONValue] = ["role": "assistant", "content": a.text.isEmpty && !a.calls.isEmpty ? .null : .string(a.text)]
                if !a.calls.isEmpty { o["tool_calls"] = .array(a.calls.map { ["id": .string($0.id), "type": "function", "function": ["name": .string($0.name), "arguments": .string($0.args.text)]] }) }
                if let t = a.raw?["reasoning_content"], t.string != nil, !a.calls.isEmpty { o["reasoning_content"] = t } // DeepSeek wants its thoughts back beside the steps
                messages.append(.object(o))
            case .results(let r):
                for x in r { messages.append(["role": "tool", "tool_call_id": .string(x.id), "content": .string(x.text)]) }
                let p = r.compactMap(\.picture); if !p.isEmpty { messages.append(["role": "user", "content": .array([["type": "text", "text": "The picture:"]] + p.map(image))]) }
            }
        }
        var body: [String: JSONValue] = ["model": .string(model), "stream": true, "messages": .array(messages)]; if service == "openai" { body["store"] = false } // nothing of it is kept there for later
        if !tools.isEmpty { body["tools"] = .array(tools.map { ["type": "function", "function": ["name": .string($0.name), "description": .string($0.says), "parameters": $0.schema]] }) }
        if !bends.contains("no effort") {
            if service == "perplexity" || model.range(of: #"^(?:gpt-[5-9]|o\d)"#, options: .regularExpression) != nil { body["reasoning_effort"] = "low" } else if model.contains("deepseek") { body["thinking"] = ["type": "disabled"] }
        }
        return .object(body)
    }
}
