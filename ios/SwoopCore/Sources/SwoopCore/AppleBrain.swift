import Foundation
#if canImport(FoundationModels)
import FoundationModels

/** Apple's model on the phone itself: no key, no internet, nothing leaves the phone. Its memory is short, so it gets few steps and only the last words of the talk. */
public struct AppleBrain: Brain {
    public init() {}
    public var small: Bool { true }

    /** nil: it can be used. Otherwise why not, in words for people. */
    public static var missing: String? {
        switch SystemLanguageModel.default.availability {
        case .available: nil
        case .unavailable(.deviceNotEligible): "This iPhone is not made for Apple's own model. Use a key of an AI service."
        case .unavailable(.appleIntelligenceNotEnabled): "Apple Intelligence is off. Turn it on in the iPhone's settings, or use a key of an AI service."
        case .unavailable(.modelNotReady): "Apple's model is still being loaded onto the iPhone. Try again later, or use a key of an AI service."
        case .unavailable: "Apple's model is not available right now. Use a key of an AI service."
        }
    }

    public func work(_ talk: inout Talk, tools: [Tool], run: @escaping @Sendable (Call) async throws -> Result1, words: @escaping @Sendable (String) async -> Void) async throws {
        if let m = Self.missing { throw Trouble(m) }
        guard case .user(let order, _)? = talk.entries.last else { return }
        let hands = try tools.map { try Hand($0, run) }; var keep = 6
        while true {
            let session = LanguageModelSession(tools: hands, instructions: talk.system + Self.before(talk, keep)); var told = ""
            do {
                for try await part in session.streamResponse(to: order) { try Task.checkCancellation(); let t = part.content; if t.hasPrefix(told) { let w = String(t.dropFirst(told.count)); told = t; if !w.isEmpty { await words(w) } } }
                try Task.checkCancellation(); var a = Answer(); a.text = told; talk.add(a); return
            } catch let e as LanguageModelSession.GenerationError {
                switch e {
                case .exceededContextWindowSize where keep > 0 && told.isEmpty: keep = keep > 2 ? 2 : 0; continue
                case .exceededContextWindowSize: throw Trouble("This is too long for the model on the iPhone. Begin a new talk, or use a key of an AI service.")
                case .unsupportedLanguageOrLocale: throw Trouble("Apple's model does not speak this language yet. Use a key of an AI service.")
                case .guardrailViolation, .refusal: throw Trouble("Apple's model does not want to help with this.")
                default: throw Trouble("Apple's model could not answer this.")
                }
            } catch let e as LanguageModelSession.ToolCallError { if let h = e.underlyingError as? Halted { throw h }; if e.underlyingError is CancellationError { throw CancellationError() }; throw Trouble(e.underlyingError.localizedDescription) } catch let e as Trouble { throw e } catch { if Task.isCancelled || error is CancellationError { throw CancellationError() }; throw Trouble("Apple's model could not answer this.") }
        }
    }
    /** The last words of the talk before this order. */
    static func before(_ talk: Talk, _ keep: Int) -> String {
        let l = talk.entries.dropLast().compactMap { e -> String? in switch e { case .user(let t, _): "User: \(t.prefix(300))"; case .model(let a) where !a.text.isEmpty: "You: \(a.text.prefix(300))"; default: nil } }.suffix(keep); return l.isEmpty ? "" : "\nSaid before:\n" + l.joined(separator: "\n")
    }

    struct Hand: FoundationModels.Tool {
        let tool: Tool; let run: @Sendable (Call) async throws -> Result1; let parameters: GenerationSchema
        var name: String { tool.name }; var description: String { tool.says }
        init(_ t: Tool, _ run: @escaping @Sendable (Call) async throws -> Result1) throws {
            tool = t; self.run = run
            parameters = try GenerationSchema(root: DynamicGenerationSchema(name: t.name, properties: t.fields.map { f in
                let s: DynamicGenerationSchema = switch f.kind { case .text: .init(type: String.self); case .number: .init(type: Int.self); case .yes: .init(type: Bool.self); case .one(let c): .init(name: "\(t.name)_\(f.name)", anyOf: c) }
                return .init(name: f.name, description: f.says, schema: s, isOptional: !f.must)
            }), dependencies: [])
        }
        func call(arguments: GeneratedContent) async throws -> String { try await run(Call(id: UUID().uuidString, name: tool.name, args: JSONValue.parse(arguments.jsonString) ?? .null)).text }
    }
}
#endif
