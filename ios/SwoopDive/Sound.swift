import AVFAudio
import Synchronization

/** The iPhone's sound belongs to all apps. SwoopDive takes it while it listens or speaks, and gives it back at once, so that music goes on. Its calls can take long, so none of them runs on the main thread. */
enum Sound {
    private static let thread = DispatchQueue(label: "com.swoopdive.sound", qos: .userInitiated), users = Mutex((listening: 0, speaking: 0))
    /** For the microphone: also heard with the silent switch on, because the person is talking with it. Returns when the sound is ours. */
    static func listen() async throws {
        users.withLock { $0.listening += 1 }
        do { try await withCheckedThrowingContinuation { (c: CheckedContinuation<Void, any Error>) in
            thread.async { c.resume(with: Result { let s = AVAudioSession.sharedInstance(); try s.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetoothHFP, .allowBluetoothA2DP]); try s.setActive(true) }) }
        } } catch { deaf(); throw error }
    }
    static func deaf() { users.withLock { $0.listening -= 1 }; free() }
    /** A voice begins, or has ended. An answer to something typed follows the silent switch, as all apps do. */
    static func speaks(_ on: Bool) { users.withLock { $0.speaking += on ? 1 : -1 }; if !on { free() } }
    private static func free() {
        thread.async { guard users.withLock({ $0 == (0, 0) }) else { return }; let s = AVAudioSession.sharedInstance(); try? s.setActive(false, options: .notifyOthersOnDeactivation); guard users.withLock({ $0 == (0, 0) }) else { return }; try? s.setCategory(.soloAmbient) }
    }
}
