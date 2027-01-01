import Foundation
import SwoopCore
import Synchronization
import Testing
@testable import SwoopDive

/** The screen must never wait for the voice. On iOS 27.2 the first sentence held it for more than a minute. */
@Suite(.serialized, .timeLimit(.minutes(4))) struct ScreenTests {
    @Test @MainActor func theScreenNeverWaitsForTheVoice() async throws {
        let m = Model.shared, was = m.settings; defer { m.stop(); m.change { $0 = was }; m.new() }; m.change { $0.speak = true }
        let beat = Beat(); _ = await m.order("From now on you are called Mira"); #expect(m.state == .speaking); try await Task.sleep(for: .seconds(4)) // this answer needs no AI, and it is read aloud
        let longest = await beat.end(); print("SCREEN: waited at most \(longest) s"); #expect(longest < 0.5)
    }
}
/** Asks the main thread again and again whether it is free, and keeps the longest wait. */
final class Beat: Sendable {
    private let longest = Mutex(0.0), over = Mutex(false)
    init() { Thread.detachNewThread { [self] in while !over.withLock({ $0 }) { let s = DispatchSemaphore(value: 0), t = Date(); DispatchQueue.main.async { s.signal() }; s.wait(); let d = Date().timeIntervalSince(t); longest.withLock { $0 = max($0, d) }; usleep(10_000) } } }
    func end() async -> Double { try? await Task.sleep(for: .milliseconds(200)); over.withLock { $0 = true }; return longest.withLock { $0 } }
}
