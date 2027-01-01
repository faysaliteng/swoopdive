import AVFoundation
import SwoopCore

/** The microphone: its sound goes straight into the recognition on this iPhone and is kept nowhere. */
@MainActor final class Mic {
    private var engine: AVAudioEngine?, ears: Ears?, task: Task<Void, Never>?, watch: [any NSObjectProtocol] = []
    var heard: @MainActor @Sendable (Hearing.Piece) -> Void = { _ in }, loud: @MainActor @Sendable (Float) -> Void = { _ in }, broken: @MainActor @Sendable (String?) -> Void = { _ in }
    var on: Bool { engine != nil }; private(set) var language = ""
    struct Off: LocalizedError { let words: String; var errorDescription: String? { words } }

    func start(language wanted: String, words: [String], loading: @escaping @Sendable () async -> Void) async throws {
        stop(); guard await AVAudioApplication.requestRecordPermission() else { throw Off(words: "SwoopDive may not use the microphone. You can allow it in the iPhone's settings, or type.") }
        let ears = try await Ears(Locale(identifier: wanted), words: words, loading: loading); try Task.checkCancellation()
        let session = AVAudioSession.sharedInstance(); try session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetoothHFP, .allowBluetoothA2DP]); try session.setActive(true)
        let engine = AVAudioEngine(); let input = engine.inputNode
        try? input.setVoiceProcessingEnabled(true) // takes our own voice out of what is heard
        if input.isVoiceProcessingEnabled { input.voiceProcessingOtherAudioDuckingConfiguration = .init(enableAdvancedDucking: false, duckingLevel: .min) }
        let format = input.outputFormat(forBus: 0); guard format.sampleRate > 0, format.channelCount > 0 else { throw Off(words: "There is no microphone.") }
        let pieces = try await ears.start(); let (levels, level) = AsyncStream<Float>.makeStream(bufferingPolicy: .bufferingNewest(1))
        Self.tap(input, format, ears, level); engine.prepare(); try engine.start(); self.engine = engine; self.ears = ears; language = ears.locale.identifier(.bcp47)
        task = Task { [weak self] in
            await withTaskGroup(of: Void.self) { g in
                g.addTask { for await l in levels { await self?.loud(l) } }
                g.addTask { do { for try await p in pieces { await self?.heard(p) } } catch { if !Task.isCancelled { await self?.broken("Listening stopped: \(error.localizedDescription)") } } }
            }
        }
        let c = NotificationCenter.default
        watch = [c.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) { [weak self] n in let began = (n.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt) == AVAudioSession.InterruptionType.began.rawValue; if began { MainActor.assumeIsolated { self?.broken(nil) } } }, // a phone call, for example
            c.addObserver(forName: .AVAudioEngineConfigurationChange, object: engine, queue: .main) { [weak self] _ in MainActor.assumeIsolated { self?.again() } }]
    }
    /** Headphones were put in or taken out: the sound has another form now. */
    private func again() { guard let engine, let ears else { return }; engine.inputNode.removeTap(onBus: 0); let f = engine.inputNode.outputFormat(forBus: 0); guard f.sampleRate > 0 else { broken("The microphone is gone."); return }; Self.tap(engine.inputNode, f, ears, nil); do { try engine.start() } catch { broken("The microphone is gone.") } }
    /** Runs on the thread of the sound, not on the one of the screen. */
    private nonisolated static func tap(_ n: AVAudioInputNode, _ f: AVAudioFormat, _ ears: Ears, _ level: AsyncStream<Float>.Continuation?) { let s = Shaper(to: ears.format); n.installTap(onBus: 0, bufferSize: 2048, format: f) { b, _ in level?.yield(Shaper.loud(b)); if let x = s.shape(b) { ears.hear(x) } } }

    func settle() { if let e = ears { Task { await e.settle() } } }
    func stop() {
        watch.forEach(NotificationCenter.default.removeObserver); watch = []; task?.cancel(); task = nil
        if let e = engine { e.inputNode.removeTap(onBus: 0); e.stop(); engine = nil; try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation) }
        if let e = ears { ears = nil; Task { await e.end() } }
    }
}
