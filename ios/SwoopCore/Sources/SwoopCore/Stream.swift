import Foundation

/** Puts an answer together from the lines of the stream. The words are handed on as they come. */
public struct Reader: Sendable {
    public private(set) var answer = Answer(); public private(set) var trouble: String?
    let format: Format
    private var blocks: [Int: [String: JSONValue]] = [:]; private var written: [Int: String] = [:]; private var order: [Int] = []
    private var thought = ""; private var steps: [(id: String, name: String, args: String)] = []
    public init(_ format: Format) { self.format = format }

    /** One line of the stream → the new words in it. */
    public mutating func read(_ line: String) -> String {
        guard line.hasPrefix("data:") else { if line.hasPrefix("{"), let j = JSONValue.parse(line) { note(j) }; return "" }
        let t = line.dropFirst(5).trimmingCharacters(in: .whitespaces); guard t != "[DONE]", let j = JSONValue.parse(t) else { return "" }
        note(j); return format == .anthropic ? claude(j) : openai(j)
    }
    private mutating func note(_ j: JSONValue) { let e = j["error"]; if !e.isNull { trouble = e["message"].string ?? e.string ?? e.text } }

    private mutating func claude(_ j: JSONValue) -> String {
        let i = j["index"].int ?? 0
        switch j["type"].string {
        case "content_block_start":
            blocks[i] = j["content_block"].object ?? [:]; written[i] = ""; if !order.contains(i) { order.append(i) }
            if blocks[i]?["type"] == "text" { let t = blocks[i]?["text"]?.string ?? ""; answer.text += t; return t }
        case "content_block_delta":
            let d = j["delta"]
            switch d["type"].string {
            case "text_delta": let t = d["text"].string ?? ""; add(i, "text", t); answer.text += t; return t
            case "thinking_delta": add(i, "thinking", d["thinking"].string ?? "")
            case "signature_delta": add(i, "signature", d["signature"].string ?? "")
            case "input_json_delta": written[i, default: ""] += d["partial_json"].string ?? ""
            default: break
            }
        case "content_block_stop":
            if blocks[i]?["type"] == "tool_use", let w = written[i], !w.isEmpty { blocks[i]?["input"] = JSONValue.parse(w) ?? .null }
        case "message_delta": if let s = j["delta"]["stop_reason"].string { answer.end = s }
        default: break
        }
        return ""
    }
    private mutating func add(_ i: Int, _ key: String, _ t: String) { guard var b = blocks[i] else { return }; b[key] = .string((b[key]?.string ?? "") + t); blocks[i] = b }

    private mutating func openai(_ j: JSONValue) -> String {
        let c = j["choices"][0]; if let f = c["finish_reason"].string { answer.end = f }
        let d = c["delta"].isNull ? c["message"] : c["delta"]; thought += d["reasoning_content"].string ?? ""
        for (n, x) in d["tool_calls"].array.enumerated() {
            let at = x["index"].int ?? n; guard at >= 0, at < 64 else { continue }; while steps.count <= at { steps.append(("", "", "")) }
            if let id = x["id"].string, !id.isEmpty { steps[at].id = id }; if let name = x["function"]["name"].string, !name.isEmpty { steps[at].name = name }
            let a = x["function"]["arguments"]; steps[at].args += a.object == nil ? (a.string ?? "") : a.text
        }
        let t = d["content"].string ?? ""; answer.text += t; return t
    }

    /** The whole answer, when the stream is over. A step whose words are not whole is not done half: it comes back as a mistake. */
    public func finished() -> Answer {
        var a = answer
        if format == .anthropic {
            let all = order.sorted().compactMap { blocks[$0] }
            a.calls = all.filter { $0["type"] == "tool_use" }.map { Call(id: $0["id"]?.string ?? "", name: $0["name"]?.string ?? "", args: $0["input"] ?? .null) }
            let kept = all.filter { !($0["type"] == "text" && ($0["text"]?.string ?? "").isEmpty) }.map { b -> JSONValue in var b = b; if b["type"] == "tool_use", b["input"]?.object == nil { b["input"] = [:] }; return .object(b) }
            a.raw = kept.isEmpty ? nil : .array(kept)
        } else {
            a.calls = steps.enumerated().filter { !$0.element.name.isEmpty }.map { n, s in Call(id: s.id.isEmpty ? "call_\(n)" : s.id, name: s.name, args: s.args.isEmpty ? [:] : JSONValue.parse(s.args) ?? .null) }
            if !thought.isEmpty { a.raw = ["reasoning_content": .string(thought)] }
        }
        return a
    }
}
