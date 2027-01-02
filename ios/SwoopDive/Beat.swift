#if DEBUG
import Foundation
import os
import Synchronization

/** Only in test builds. Asks the main thread again and again whether it is free. It keeps the longest wait, and what the main thread did meanwhile. */
final class Beat: @unchecked Sendable {
    /** Libraries of the voice, of sound, and of the language of a text. */
    static let VOICE = ["AVFAudio", "TextToSpeech", "AXSpeech", "VoiceServices", "SiriTTS", "AVFoundation", "AudioToolbox", "AudioToolboxCore", "AudioSession", "CoreAudio", "MediaExperience", "NaturalLanguage", "CoreNLP", "Montreal", "Espresso"]
    static let WAITS = ["`semaphore_wait_trap", "`semaphore_timedwait_trap", "`__ulock_wait", "`__ulock_wait2", "`__psynch_mutexwait", "`__psynch_cvwait", "`mach_msg2_trap"]
    private let kept = Mutex((longest: 0.0, stacks: [[UInt]](), all: [[UInt]]())); let over = Mutex(false); private let main: thread_t
    /** In the tests by finger the app writes every wait of more than a second into the log of the test phone (`SWOOP_BEAT=1`), with what it did meanwhile. */
    @MainActor static func start() { if ProcessInfo.processInfo.environment["SWOOP_BEAT"] == "1" { _ = Beat(tells: true); Logger(subsystem: "com.swoopdive.app", category: "beat").notice("SCREEN: the app is watched from here on") } }
    private let tells: Bool; private let last = Mutex(Date.distantPast)
    private func tell(_ since: Date, _ seen: [[UInt]], _ what: String, _ d: Double? = nil) {
        let now = Date(); if d == nil { guard now.timeIntervalSince(since) > 5, last.withLock({ if now.timeIntervalSince($0) < 10 { return false }; $0 = now; return true }) else { return } }
        let l = Logger(subsystem: "com.swoopdive.app", category: "beat"); l.notice("SCREEN: the app \(what, privacy: .public) \(d ?? now.timeIntervalSince(since), privacy: .public) s"); for s in [seen.first, seen.count > 2 ? seen[seen.count / 2] : nil, seen.count > 1 ? seen.last : nil].compactMap({ $0 }) { l.notice("SCREEN-STACK: \(s.prefix(28).map(Self.name).joined(separator: " < "), privacy: .public)") }
    }
    @MainActor init(tells: Bool = false) {
        main = pthread_mach_thread_np(pthread_self()); self.tells = tells
        Thread.detachNewThread { [self] in while !over.withLock({ $0 }) {
            let s = DispatchSemaphore(value: 0), t = Date(); DispatchQueue.main.async { s.signal() }; var seen: [[UInt]] = []
            while s.wait(timeout: .now() + 0.1) == .timedOut { if seen.count < 30 { seen.append(frames()) }; if tells { tell(t, seen.count < 30 ? [] : [frames()], "waits since") } }; let d = Date().timeIntervalSince(t); if tells, d > 1 { tell(t, seen, "waited", d) }; kept.withLock { if d > $0.longest { $0.longest = d; $0.stacks = seen }; if $0.all.count < 400 { $0.all += seen } }; usleep(10_000)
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
#endif
