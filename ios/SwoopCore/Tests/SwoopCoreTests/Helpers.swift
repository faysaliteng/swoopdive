import Foundation
@testable import SwoopCore

/** Plays the service: each question gets the next prepared answer, and the questions are kept. */
final class Script: Wire, @unchecked Sendable {
    struct Reply: Sendable { var status = 200; var wait: Double?; var lines: [String]; var gap = 0.0; var hangs = false }
    private let lock = NSLock(); private var replies: [Reply]; private var asked: [URLRequest] = []; private var ended = 0
    init(_ r: [Reply]) { replies = r }
    var requests: [URLRequest] { lock.withLock { asked } }
    var bodies: [JSONValue] { requests.map { JSONValue.parse($0.httpBody ?? Data()) ?? .null } }
    var closed: Int { lock.withLock { ended } }
    func open(_ r: URLRequest) async throws -> (status: Int, wait: Double?, lines: AsyncThrowingStream<String, Error>) {
        let reply: Reply = lock.withLock { asked.append(r); return replies.isEmpty ? Reply(status: 500, lines: []) : replies.removeFirst() }
        return (reply.status, reply.wait, AsyncThrowingStream { out in
            let t = Task { for l in reply.lines { if reply.gap > 0 { try? await Task.sleep(for: .seconds(reply.gap)) }; if Task.isCancelled { break }; out.yield(l) }; if reply.hangs { try? await Task.sleep(for: .seconds(60)) }; out.finish() }
            out.onTermination = { _ in t.cancel(); self.lock.withLock { self.ended += 1 } }
        })
    }
}
func data(_ j: JSONValue) -> String { "data: " + j.text }
/** An answer in Anthropic's format: thoughts, words, one step. */
func claude(_ text: String = "", thought: String? = nil, step: (String, String, JSONValue)? = nil) -> [String] {
    var l = [data(["type": "message_start", "message": ["id": "m"]])]; var i = 0
    func block(_ start: JSONValue, _ deltas: [JSONValue]) { let n = JSONValue.number(Double(i)); l.append(data(["type": "content_block_start", "index": n, "content_block": start])); for d in deltas { l.append(data(["type": "content_block_delta", "index": n, "delta": d])) }; l.append(data(["type": "content_block_stop", "index": n])); i += 1 }
    if let t = thought { block(["type": "thinking", "thinking": "", "signature": ""], [["type": "thinking_delta", "thinking": .string(t)], ["type": "signature_delta", "signature": "SIG=="]]) }
    if !text.isEmpty { block(["type": "text", "text": ""], text.split(separator: " ", omittingEmptySubsequences: false).enumerated().map { ["type": "text_delta", "text": .string(($0.offset == 0 ? "" : " ") + $0.element)] }) }
    if let s = step { let t = s.2.text; let half = t.index(t.startIndex, offsetBy: t.count / 2); block(["type": "tool_use", "id": .string(s.0), "name": .string(s.1), "input": [:]], [["type": "input_json_delta", "partial_json": .string(String(t[..<half]))], ["type": "input_json_delta", "partial_json": .string(String(t[half...]))]]) }
    return l + [data(["type": "message_delta", "delta": ["stop_reason": step == nil ? "end_turn" : "tool_use"]]), data(["type": "message_stop"])]
}
/** The same in the other format. */
func chat(_ text: String = "", thought: String? = nil, steps: [(String, String, String)] = []) -> [String] {
    func piece(_ d: JSONValue, _ f: JSONValue = .null) -> String { data(["choices": [["index": 0, "delta": d, "finish_reason": f]]]) }
    var l: [String] = []; if let t = thought { l.append(piece(["reasoning_content": .string(t)])) }
    for (n, w) in text.split(separator: " ", omittingEmptySubsequences: false).enumerated() where !text.isEmpty { l.append(piece(["content": .string((n == 0 ? "" : " ") + w)])) }
    for (n, s) in steps.enumerated() {
        let half = s.2.index(s.2.startIndex, offsetBy: s.2.count / 2); let i = JSONValue.number(Double(n))
        l.append(piece(["tool_calls": [["index": i, "id": .string(s.0), "type": "function", "function": ["name": .string(s.1), "arguments": ""]]]]))
        l.append(piece(["tool_calls": [["index": i, "function": ["arguments": .string(String(s.2[..<half]))]]]])); l.append(piece(["tool_calls": [["index": i, "function": ["arguments": .string(String(s.2[half...]))]]]]))
    }
    return l + [piece([:], steps.isEmpty ? "stop" : "tool_calls"), "data: [DONE]"]
}
func client(_ service: String, _ wire: any Wire, model: String = "m") -> Client { try! Client(service: Services.named(service)!, address: service == "other" ? "http://127.0.0.1:1" : nil, key: "test-key-123", model: model, wire: wire, nap: { _ in }) }
let UTC = TimeZone(identifier: "UTC")!
func at(_ t: String) -> Date { When.read(t, zone: UTC)! }
func shelf() -> Shelf { Shelf(FileManager.default.temporaryDirectory.appending(path: "swoop-\(UUID().uuidString)")) }
actor Log { private(set) var events: [Event] = []; private(set) var times: [ContinuousClock.Instant] = []; func add(_ e: Event) { events.append(e); times.append(.now) }; var words: String { events.reduce("") { if case .words(let w) = $1 { return $0 + w }; return $0 } } }
func desk(_ phone: MadeUpPhone = MadeUpPhone(), own: (any Own)? = nil, nap: @escaping @Sendable (Double) async throws -> Void = { try await Task.sleep(for: .seconds($0)) }) -> Desk { Desk(system: "S", doer: Doer(hands: phone, own: own ?? OwnShelf(shelf()), zone: UTC), zone: UTC, now: { at("2027-01-01T09:00") }, nap: nap) }
func ask(_ c: Client) async -> Outcome { await desk().order("x", brain: c) { _ in } }
