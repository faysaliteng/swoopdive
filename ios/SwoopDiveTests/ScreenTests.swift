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
/** Asks the main thread again and again whether it is free. It keeps the longest wait, and what the main thread did meanwhile. */
final class Beat: @unchecked Sendable {
    /** Libraries of the voice, of sound, and of the language of a text. */
    static let VOICE = ["AVFAudio", "TextToSpeech", "AXSpeech", "VoiceServices", "SiriTTS", "AVFoundation", "AudioToolbox", "AudioToolboxCore", "AudioSession", "CoreAudio", "MediaExperience", "NaturalLanguage", "CoreNLP", "Montreal", "Espresso"]
    static let WAITS = ["`semaphore_wait_trap", "`semaphore_timedwait_trap", "`__ulock_wait", "`__ulock_wait2", "`__psynch_mutexwait", "`__psynch_cvwait", "`mach_msg2_trap"]
    private let kept = Mutex((longest: 0.0, stacks: [[UInt]](), all: [[UInt]]())); let over = Mutex(false); private let main: thread_t
    @MainActor init() {
        main = pthread_mach_thread_np(pthread_self())
        Thread.detachNewThread { [self] in while !over.withLock({ $0 }) {
            let s = DispatchSemaphore(value: 0), t = Date(); DispatchQueue.main.async { s.signal() }; var seen: [[UInt]] = []
            while s.wait(timeout: .now() + 0.1) == .timedOut { if seen.count < 30 { seen.append(frames()) } }; let d = Date().timeIntervalSince(t); kept.withLock { if d > $0.longest { $0.longest = d; $0.stacks = seen }; if $0.all.count < 400 { $0.all += seen } }; usleep(10_000)
        } }
    }
    func begin() async { try? await Task.sleep(for: .milliseconds(500)); kept.withLock { $0 = (0, [], []) } }
    func end() async -> (longest: Double, stacks: [[String]], all: [[String]]) { try? await Task.sleep(for: .milliseconds(200)); let k = kept.withLock { $0 }; return (k.longest, k.stacks.map { $0.map(Self.name) }, k.all.map { $0.map(Self.name) }) }
    /** Nothing may ask for memory while the main thread stands still: it could hold the lock for it. */
    private func frames() -> [UInt] {
        let room = UnsafeMutablePointer<UInt>.allocate(capacity: 80); defer { room.deallocate() }; var n = 0, s = arm_thread_state64_t(), c = mach_msg_type_number_t(MemoryLayout<arm_thread_state64_t>.size / 4)
        guard thread_suspend(main) == KERN_SUCCESS else { return [] }
        if withUnsafeMutablePointer(to: &s, { $0.withMemoryRebound(to: natural_t.self, capacity: Int(c)) { thread_get_state(main, ARM_THREAD_STATE64, $0, &c) } }) == KERN_SUCCESS {
            room[0] = UInt(s.__pc); n = 1; var f = UInt(s.__fp)
            while f != 0, f % 8 == 0, n < 80 { let p = UnsafePointer<UInt>(bitPattern: f)!; let back = p[1] & 0xF_FFFF_FFFF; if back == 0 { break }; room[n] = back; n += 1; if p[0] <= f { break }; f = p[0] }
        }
        thread_resume(main); return (0..<n).map { room[$0] }
    }
    static func name(_ a: UInt) -> String { var i = Dl_info(); guard dladdr(UnsafeRawPointer(bitPattern: a), &i) != 0, let f = i.dli_fname else { return String(a, radix: 16) }; return URL(filePath: String(cString: f)).lastPathComponent + "`" + (i.dli_sname.map { String(cString: $0) } ?? "?") }
}
