import AVFoundation
import Foundation
import Speech

/** What has been heard, put together from the pieces as they come: pieces that are still being guessed are replaced, and what was already taken as an order does not come back. */
public struct Hearing: Sendable {
    public struct Piece: Sendable, Equatable { public let text: String; public let start, end: Double; public let final: Bool; public init(_ text: String, _ start: Double, _ end: Double, final: Bool) { self.text = text; self.start = start; self.end = end; self.final = final } }
    private var sure: [Piece] = [], guess: Piece?; private var cut = 0.0, taken = ""
    public init() {}
    public mutating func add(_ p: Piece) {
        guard p.end > cut + 0.01 else { return } // it belongs to an order that is already being worked on
        var p = p; if p.start < cut - 0.01 { guard let rest = Self.rest(p.text, after: taken) else { return }; p = Piece(rest, cut, p.end, final: p.final) }
        if p.final, let g = guess, g.start < p.end, p.start < g.end, !p.text.contains(where: \.isLetter), !p.text.contains(where: \.isNumber) { p = Piece(g.text, g.start, max(g.end, p.end), final: true) } // seen with a short word: “Stop.” was made final as “.”
        if p.final { sure.removeAll { $0.start >= p.start - 0.01 }; sure.append(p); guess = nil } else { guess = p }
    }
    public var text: String { (sure + (guess.map { [$0] } ?? [])).map(\.text).joined().trimmingCharacters(in: .whitespacesAndNewlines) }
    /** The words since the last silence of more than `gap` seconds: a "stop" counts although somebody was talking before. */
    public func latest(gap: Double = 0.6) -> String { var out = "", before: Double?; for p in sure + (guess.map { [$0] } ?? []) { if let b = before, p.start - b > gap { out = "" }; out += p.text; before = p.end }; return out.trimmingCharacters(in: .whitespacesAndNewlines) }
    /** The order is taken: everything up to here is done with. */
    public mutating func take() { let last = guess ?? sure.last; if let l = last { cut = max(cut, l.end); taken = guess?.text ?? "" }; sure = []; guess = nil }
    /** The same stretch of sound, heard once more with new words behind it: only the new ones. */
    static func rest(_ text: String, after old: String) -> String? {
        let n = old.split(whereSeparator: \.isWhitespace).count, w = text.split(whereSeparator: \.isWhitespace); return n > 0 && w.count > n ? " " + w.dropFirst(n).joined(separator: " ") : nil
    }
}

/** Turns sound into words on the phone itself. Nothing that is heard leaves the phone; only the finished order goes to the AI. */
public final class Ears: Sendable {
    public let locale: Locale; public let format: AVAudioFormat; public let kind: String
    private let analyzer: SpeechAnalyzer; private let input: AsyncStream<AnalyzerInput>; private let feed: AsyncStream<AnalyzerInput>.Continuation; private let results: @Sendable () -> AsyncThrowingStream<Hearing.Piece, any Error>

    public struct Deaf: LocalizedError { public let words: String; public var errorDescription: String? { words } }
    /** Apple's files for hearing this language are not on the iPhone yet, and nobody has agreed to load them. */
    public struct Missing: Error, Equatable { public let language: String; public init(language: String) { self.language = language } }

    /** Gets ready for a language: the newer way where the phone has it, otherwise the one of the keyboard's dictation. What is missing is loaded from Apple, once, if `load` says so. */
    public init(_ wanted: Locale, words: [String] = [], load: Bool = true, loading: @Sendable (Progress) async -> Void = { _ in }) async throws {
        let module: any SpeechModule
        if SpeechTranscriber.isAvailable, let l = await SpeechTranscriber.supportedLocale(equivalentTo: wanted) {
            let t = SpeechTranscriber(locale: l, transcriptionOptions: [], reportingOptions: [.volatileResults, .fastResults], attributeOptions: []); module = t; locale = l; kind = "transcriber"
            results = { Self.pieces(t.results) { (String($0.text.characters), $0.range, $0.isFinal) } }
        } else if let l = await DictationTranscriber.supportedLocale(equivalentTo: wanted) {
            let t = DictationTranscriber(locale: l, contentHints: [], transcriptionOptions: [.punctuation], reportingOptions: [.volatileResults, .frequentFinalization], attributeOptions: []); module = t; locale = l; kind = "dictation"
            results = { Self.pieces(t.results) { (String($0.text.characters), $0.range, $0.isFinal) } }
        } else { throw Deaf(words: "This iPhone cannot turn \(Locale.current.localizedString(forIdentifier: wanted.identifier) ?? wanted.identifier) into words yet. You can type.") }
        if let r = try await AssetInventory.assetInstallationRequest(supporting: [module]) { guard load else { throw Missing(language: Locale.current.localizedString(forLanguageCode: locale.language.languageCode?.identifier ?? "") ?? locale.identifier) }; await loading(r.progress); try await r.downloadAndInstall() }
        guard let f = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [module]) else { throw Deaf(words: "The iPhone's speech recognition is not ready. Try again in a moment, or type.") }
        format = f; analyzer = SpeechAnalyzer(modules: [module]); (input, feed) = AsyncStream.makeStream()
        let c = AnalysisContext(); c.contextualStrings[.general] = words; try? await analyzer.setContext(c)
    }
    private static func pieces<S: AsyncSequence & Sendable>(_ s: S, _ read: @escaping @Sendable (S.Element) -> (String, CMTimeRange, Bool)) -> AsyncThrowingStream<Hearing.Piece, any Error> {
        AsyncThrowingStream { out in let t = Task { do { for try await r in s { let (t, g, f) = read(r); out.yield(.init(t, g.start.seconds, g.end.seconds, final: f)) }; out.finish() } catch { out.finish(throwing: error) } }; out.onTermination = { _ in t.cancel() } }
    }
    /** Begins. The sound comes in through `hear`. */
    public func start() async throws -> AsyncThrowingStream<Hearing.Piece, any Error> { let r = results(); try await analyzer.prepareToAnalyze(in: format); try await analyzer.start(inputSequence: input); return r }
    public func hear(_ b: AVAudioPCMBuffer) { feed.yield(AnalyzerInput(buffer: b)) }
    /** What was guessed so far is settled, so that the next order begins clean. */
    public func settle() async { try? await analyzer.finalize(through: nil) }
    public func finish() async { feed.finish(); try? await analyzer.finalizeAndFinishThroughEndOfInput() }
    public func end() async { feed.finish(); await analyzer.cancelAndFinishNow() }
}

/** Brings the microphone's sound into the form the recognition wants. Called from one thread only, the one of the sound. */
public final class Shaper: @unchecked Sendable {
    private let to: AVAudioFormat; private var from: AVAudioFormat?, converter: AVAudioConverter?
    public init(to: AVAudioFormat) { self.to = to }
    public func shape(_ b: AVAudioPCMBuffer) -> AVAudioPCMBuffer? {
        if b.format == to { return b }
        if from != b.format { from = b.format; converter = AVAudioConverter(from: b.format, to: to); converter?.primeMethod = .none } // the format changes when headphones are put in
        guard let converter, let out = AVAudioPCMBuffer(pcmFormat: to, frameCapacity: AVAudioFrameCount((Double(b.frameLength) * to.sampleRate / b.format.sampleRate).rounded(.up)) + 16) else { return nil }
        let given = Given(b); var e: NSError?
        let s = converter.convert(to: out, error: &e) { _, status in if let b = given.take() { status.pointee = .haveData; return b }; status.pointee = .noDataNow; return nil }
        return s == .error ? nil : out
    }
    private final class Given: @unchecked Sendable { private var b: AVAudioPCMBuffer?; init(_ b: AVAudioPCMBuffer) { self.b = b }; func take() -> AVAudioPCMBuffer? { defer { b = nil }; return b } }
    /** How loud it is, 0 to 1: for the picture, and to know that somebody is still talking. */
    public static func loud(_ b: AVAudioPCMBuffer) -> Float {
        guard let d = b.floatChannelData?[0], b.frameLength > 0 else { return 0 }; var sum: Float = 0; let n = Int(b.frameLength), step = max(1, n / 512); var c: Float = 0; for i in stride(from: 0, to: n, by: step) { sum += d[i] * d[i]; c += 1 }
        return min(1, max(0, (20 * log10(max(1e-6, (sum / c).squareRoot())) + 55) / 45))
    }
}

/** The voice that reads aloud: the best one the phone has for the language of the answer. */
public enum Voices {
    public struct Voice: Sendable, Equatable { public let id, language, name: String; public let quality: Int; public let odd: Bool; public init(id: String, language: String, name: String, quality: Int, odd: Bool = false) { self.id = id; self.language = language; self.name = name; self.quality = quality; self.odd = odd } }
    public static func best(_ all: [Voice], language: String, chosen: String = "", region: String = "") -> Voice? {
        let base = String(language.prefix { $0 != "-" && $0 != "_" }); let of = all.filter { $0.language.prefix { $0 != "-" } == base }
        if let c = of.first(where: { $0.id == chosen }) { return c }
        return of.filter { !$0.odd }.max { a, b in (a.quality, a.language == language ? 2 : a.language.hasSuffix("-" + region) ? 1 : 0) < (b.quality, b.language == language ? 2 : b.language.hasSuffix("-" + region) ? 1 : 0) } ?? of.first
    }
}
