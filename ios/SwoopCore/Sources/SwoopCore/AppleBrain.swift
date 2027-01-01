import Foundation
#if canImport(FoundationModels)
import FoundationModels
import NaturalLanguage

/** Apple's model on the phone itself: no key, no internet, nothing leaves the phone. Its memory is short, so it gets few steps and only the last words of the talk. */
public struct AppleBrain: Brain {
    public init() {}
    /** The likeliest word each time: less is invented. */
    private static var calm: GenerationOptions { var o = GenerationOptions(); o.temperature = 0; return o }
    public var small: Bool { true }

    /** nil: it can be used. Otherwise why not, in words for people. */
    public static var missing: String? {
        switch SystemLanguageModel.default.availability {
        case .available: nil
        case .unavailable(.deviceNotEligible): "This iPhone is not made for Apple's own model. Use your own account at an AI service."
        case .unavailable(.appleIntelligenceNotEnabled): "Apple Intelligence is off. Turn it on in the iPhone's settings, or use your own account at an AI service."
        case .unavailable(.modelNotReady): "Apple's model is still being loaded onto the iPhone. Try again later, or use your own account at an AI service."
        case .unavailable: "Apple's model is not available right now. Use your own account at an AI service."
        }
    }

    public func work(_ talk: inout Talk, tools: [Tool], run: @escaping @Sendable (Call) async throws -> Result1, words: @escaping @Sendable (String) async -> Void) async throws {
        if let m = Self.missing { throw Trouble(m) }
        guard case .user(let whole, _)? = talk.entries.last else { return }; let (now, order) = Self.parts(whole)
        let facts = Facts(); let hands = try tools.map { try Hand($0, { c in let r = try await run(c); if let p = r.plain { await facts.add(p) }; return r }) }; var keep = 6
        while true {
            let session = LanguageModelSession(tools: hands, instructions: talk.system + (now.isEmpty ? "" : "\nIt is now \(now).") + Self.language(order) + Self.before(talk, keep)); var told = ""
            do {
                for try await part in session.streamResponse(to: order, options: Self.calm) { try Task.checkCancellation(); if await !facts.all.isEmpty { break }; let t = part.content; if t.hasPrefix(told) { let w = String(t.dropFirst(told.count)); told = t; if !w.isEmpty { await words(w) } } }
                try Task.checkCancellation(); var a = Answer(); a.text = told
                let f = await facts.all; if !f.isEmpty { let w = await Self.translated(f.joined(separator: " "), Self.language(order)); await words((told.isEmpty ? "" : " ") + w); a.text += (told.isEmpty ? "" : " ") + w }
                talk.add(a); return
            } catch let e as LanguageModelSession.GenerationError {
                switch e {
                case .exceededContextWindowSize where keep > 0 && told.isEmpty: keep = keep > 2 ? 2 : 0; continue
                case .exceededContextWindowSize: throw Trouble("This is too long for the model on the iPhone. Begin a new talk, or use your own account at an AI service.")
                case .unsupportedLanguageOrLocale: throw Trouble("Apple's model does not speak this language yet. Use your own account at an AI service.")
                case .guardrailViolation, .refusal: throw Trouble("Apple's model does not want to help with this.")
                default: throw Trouble("Apple's model could not answer this.")
                }
            } catch let e as LanguageModelSession.ToolCallError { if let h = e.underlyingError as? Halted { throw h }; if e.underlyingError is CancellationError { throw CancellationError() }; throw (e.underlyingError as? Trouble) ?? Trouble("A step did not work. Please say it once more.") } catch let e as Trouble { throw e } catch { if Task.isCancelled || error is CancellationError { throw CancellationError() }; throw Trouble("Apple's model could not answer this.") }
        }
    }
    /** "[Friday 2027-01-01T09:00, Europe/Berlin]\norder" → the time, which a small model would repeat, and the order. */
    static func parts(_ t: String) -> (String, String) { guard t.hasPrefix("["), let e = t.firstIndex(of: "]") else { return ("", t) }; return (String(t[t.index(after: t.startIndex)..<e]), t[t.index(after: e)...].trimmingCharacters(in: .whitespacesAndNewlines)) }
    /** And it falls back into English if it is not told. */
    static func language(_ order: String) -> String { let r = NLLanguageRecognizer(); r.processString(order); guard let l = r.dominantLanguage, l != .english, l != .undetermined, (r.languageHypotheses(withMaximum: 1)[l] ?? 0) > 0.6, let n = Locale(identifier: "en").localizedString(forLanguageCode: l.rawValue) else { return "" }; return "\nAnswer in \(n)." }
    /** What was sent and what was not is told by the app, not by the model; the model only translates it. */
    static func translated(_ t: String, _ language: String) async -> String { guard !language.isEmpty else { return t }; let n = language.split(separator: " ").last?.dropLast() ?? ""; let r = try? await LanguageModelSession(instructions: "Translate into \(n). Answer with the translation only.").respond(to: t, options: Self.calm).content; return r.map { $0.count < t.count * 3 ? $0 : t } ?? t }
    actor Facts { private(set) var all: [String] = []; func add(_ t: String) { all.append(t) } }
    /** The last words of the talk before this order. */
    static func before(_ talk: Talk, _ keep: Int) -> String {
        let l = talk.entries.dropLast().compactMap { e -> String? in switch e { case .user(let t, _): "User: \(parts(t).1.prefix(300))"; case .model(let a) where !a.text.isEmpty: "You: \(a.text.prefix(300))"; default: nil } }.suffix(keep); return l.isEmpty ? "" : "\nSaid before:\n" + l.joined(separator: "\n")
    }

    struct Hand: FoundationModels.Tool {
        let tool: Tool; let run: @Sendable (Call) async throws -> Result1; let parameters: GenerationSchema
        var name: String { tool.name }; var description: String { tool.says }
        init(_ t: Tool, _ run: @escaping @Sendable (Call) async throws -> Result1) throws {
            tool = t; self.run = run
            parameters = try GenerationSchema(root: DynamicGenerationSchema(name: t.name, properties: t.fields.map { f in
                let s: DynamicGenerationSchema = switch f.kind { case .text: .init(type: String.self); case .number: .init(type: Int.self); case .yes: .init(type: Bool.self); case .one(let c): .init(name: "\(t.name)_\(f.name)", anyOf: c) }
                return .init(name: f.name, description: f.says.replacingOccurrences(of: Tool.WHEN, with: "a day and a clock time, like monday 12:00, tomorrow 19:00, today 18:30 or 2027-02-14 09:00"), schema: s, isOptional: !f.must)
            }), dependencies: [])
        }
        func call(arguments: GeneratedContent) async throws -> String { try await run(Call(id: UUID().uuidString, name: tool.name, args: JSONValue.parse(arguments.jsonString) ?? .null)).text }
    }
}
#endif
