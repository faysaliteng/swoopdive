import Foundation
import SwoopCore
import Synchronization
import Testing
@testable import SwoopDive

/** The screen must never wait for the voice. On iOS 27.2 the first sentence held it for 58 and 84 seconds. */
@Suite(.serialized, .timeLimit(.minutes(4))) struct ScreenTests {
    @Test @MainActor func theScreenNeverWaitsForTheVoice() async throws {
        let m = Model.shared, was = m.settings; defer { m.stop(); m.change { $0 = was }; m.new() }; let beat = Beat()
        for (n, aloud) in [("silent", false), ("aloud", true), ("aloud again", true)] { // the same answer without the voice tells what is the voice's and what is not
            m.stop(); m.new(); m.change { $0.speak = aloud }; await beat.begin(); _ = await m.order("From now on you are called Mira"); #expect(!aloud || m.state == .speaking); try await Task.sleep(for: .seconds(4)) // this answer needs no AI
            let (longest, stacks, all) = await beat.end(); print("SCREEN: \(n): waited at most \(longest) s"); for s in stacks.prefix(3) { print("SCREEN-STACK: \(n): \(s.joined(separator: " < "))") }
            let voice = all.first { $0.contains { f in Beat.VOICE.contains { f.hasPrefix($0 + "`") } } }; #expect(voice == nil, "\(n): the screen waited for the voice")
            #expect(longest < 0.5 || stacks.count { s in Beat.WAITS.contains { s.first?.hasSuffix($0) == true } } * 2 < stacks.count, "\(n): the screen waited") // a slow machine that draws something for the first time works, it does not wait
            if n == "aloud again" { #expect(longest < 0.5) }
        }
        beat.over.withLock { $0 = true }
    }
}
