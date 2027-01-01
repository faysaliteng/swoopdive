#if DEBUG
import Foundation
import SwoopCore

/** For tests: a microphone that hears what it is told to. `SWOOP_MIC=made-up` puts it in place of the real one, `SWOOP_MIC=files` as if Apple's files were missing. */
@MainActor final class MadeUpMic: Hearer {
    static var wanted: Bool { ProcessInfo.processInfo.environment["SWOOP_MIC"] != nil }
    var heard: @MainActor @Sendable (Hearing.Piece) -> Void = { _ in }, loud: @MainActor @Sendable (Float) -> Void = { _ in }, broken: @MainActor @Sendable (String?) -> Void = { _ in }
    private(set) var on = false, files = ProcessInfo.processInfo.environment["SWOOP_MIC"] != "files", slow = 0.0, round = 0
    init(files: Bool? = nil, slow: Double = 0.3) { if let files { self.files = files }; self.slow = slow }
    func start(language: String, words: [String], load: Bool, loading: @escaping @Sendable (Progress) async -> Void) async throws {
        stop(); let mine = round; if !files { guard load else { throw Ears.Missing(language: "English") }; await loading(Progress(totalUnitCount: 2)); files = true }
        try await Task.sleep(for: .seconds(slow)); guard mine == round else { throw CancellationError() }; on = true
    }
    func settle() {}
    func stop() { round += 1; on = false }
}
#endif
