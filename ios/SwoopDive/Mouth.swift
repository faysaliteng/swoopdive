import AVFoundation
import NaturalLanguage
import Synchronization
import SwoopCore

/** Reads the answer aloud, sentence by sentence, with the best voice the iPhone has for its language. Here is only what the screen has to know; the work is done in the Throat. */
@MainActor final class Mouth {
    private let throat: Throat; private var waiting = 0 { didSet { if (waiting > 0) != (oldValue > 0) { Sound.speaks(waiting > 0) } } }; private var turn = 0, begun = false, tooLate = false; private let patience: Double
    /** The sentence that is being spoken: what the microphone hears of it is not taken for an order. */
    private(set) var now = "" { didSet { if !now.isEmpty { last = now } else if !oldValue.isEmpty { ended = ProcessInfo.processInfo.systemUptime } } }
    /** What was said last, and when it ended: the recognition is a little behind. */
    private(set) var last = "", ended = 0.0
    var changed: () -> Void = {}
    /** The iPhone's voice did not come in time: the answer is then only written, and not read aloud a minute too late. */
    var late: () -> Void = {}
    var speaking: Bool { waiting > 0 }
    init(_ throat: Throat = Throat(), patience: Double = 10) {
        self.throat = throat; self.patience = patience
        throat.told.withLock { $0 = { [weak self] t, round in Task { @MainActor in self?.heard(t, round) } } }
    }
    private func heard(_ sentence: String?, _ round: Int) { guard round == throat.round, waiting > 0 else { return }; if let sentence { begun = true; now = sentence } else { waiting -= 1; if waiting == 0 { now = "" }; changed() } }

    func voices() async -> [Voices.Voice] { await throat.voices() }
    /** The language is that of the first sentence after a stop, or the fallback where that cannot be said. */
    func say(_ sentence: String, or fallback: String, chosen: String, speed: Double) {
        if tooLate, !throat.ready { return }; tooLate = false
        if waiting == 0 { turn += 1; begun = false; let mine = turn; Task { [weak self, patience] in try? await Task.sleep(for: .seconds(patience)); self?.still(mine) } }
        waiting += 1; throat.say(sentence, or: fallback, chosen: chosen, speed: speed); changed()
    }
    private func still(_ mine: Int) { guard mine == turn, waiting > 0, !begun else { return }; tooLate = true; stop(); late() }
    /** At once, in the middle of a word. */
    func stop() { waiting = 0; now = ""; throat.stop(); changed() }
    /** Whether Apple's voice itself still has something to say. */
    func sounds() async -> Bool { await throat.sounds() }
}

/**
 Apple's voice, on a thread of its own. Nothing of AVSpeech may be called on the main thread: the first question for the list of voices waits for the system, which took 33 to 84 seconds in the simulator of iOS 27.2 after its start ("VoiceDBClient: Error fetching voices … Using fallback voices" in its log). On the main thread the whole app stood still for as long.
 */
final class Throat: NSObject, AVSpeechSynthesizerDelegate, @unchecked Sendable {
    /** Knows before which stop it was said. */
    private final class Said: AVSpeechUtterance, @unchecked Sendable { var round = 0 }
    private let thread = DispatchQueue(label: "com.swoopdive.voice", qos: .userInitiated), rounds = Mutex(0), read: @Sendable () -> [Voices.Voice]
    private var synth: AVSpeechSynthesizer?, known: [Voices.Voice]?, language = "", watch: (any NSObjectProtocol)? // only on the thread
    /** A sentence begins; nil: one is finished. With the round it belongs to. */
    let told = Mutex<@Sendable (String?, Int) -> Void>({ _, _ in })
    /** The list of voices is there, so that a sentence can be spoken at once. */
    var ready: Bool { there.withLock { $0 } }
    private let there = Mutex(false)
    /** Counts the stops: what was said before the last one is not spoken any more. */
    var round: Int { rounds.withLock { $0 } }

    init(read: @escaping @Sendable () -> [Voices.Voice] = Throat.apple) {
        self.read = read; super.init()
        thread.async { [self] in // read once and kept, before the first answer needs it
            let s = AVSpeechSynthesizer(); s.delegate = self; s.usesApplicationAudioSession = true; synth = s; _ = all()
            watch = NotificationCenter.default.addObserver(forName: AVSpeechSynthesizer.availableVoicesDidChangeNotification, object: nil, queue: nil) { [weak self] _ in guard let self else { return }; thread.async { self.known = nil } } // a voice was loaded in the iPhone's settings
        }
    }
    deinit { if let watch { NotificationCenter.default.removeObserver(watch) } }
    static func apple() -> [Voices.Voice] { AVSpeechSynthesisVoice.speechVoices().filter { !$0.voiceTraits.contains(.isPersonalVoice) }.map { .init(id: $0.identifier, language: $0.language, name: $0.name, quality: $0.quality.rawValue, odd: $0.voiceTraits.contains(.isNoveltyVoice) || $0.identifier.contains("eloquence")) } }
    static func language(of text: String, or fallback: String) -> String { let r = NLLanguageRecognizer(); r.processString(text); guard let l = r.dominantLanguage, l != .undetermined, (r.languageHypotheses(withMaximum: 1)[l] ?? 0) > 0.5 else { return fallback }; return l.rawValue.hasPrefix(String(fallback.prefix(2))) ? fallback : l.rawValue }
    private func all() -> [Voices.Voice] { if let known { return known }; let l = read(); known = l; there.withLock { $0 = true }; return l }

    func voices() async -> [Voices.Voice] { await withCheckedContinuation { c in thread.async { c.resume(returning: self.all()) } } }
    func sounds() async -> Bool { await withCheckedContinuation { c in thread.async { c.resume(returning: self.synth?.isSpeaking == true) } } }
    func say(_ sentence: String, or fallback: String, chosen: String, speed: Double) {
        let mine = round
        thread.async { [self] in
            guard mine == round else { return }; if language.isEmpty { language = Self.language(of: sentence, or: fallback) }
            let u = Said(string: sentence); u.round = mine; let v = Voices.best(all(), language: language, chosen: chosen, region: Locale.current.region?.identifier ?? "")
            u.voice = v.flatMap { AVSpeechSynthesisVoice(identifier: $0.id) } ?? AVSpeechSynthesisVoice(language: language)
            u.rate = min(AVSpeechUtteranceMaximumSpeechRate, max(AVSpeechUtteranceMinimumSpeechRate, AVSpeechUtteranceDefaultSpeechRate * Float(0.6 + 0.4 * speed + (speed > 1 ? (speed - 1) * 0.1 : 0)))); u.postUtteranceDelay = 0.05
            guard mine == round else { return } // stopped while the voice was being looked for
            synth?.speak(u)
        }
    }
    func stop() { rounds.withLock { $0 += 1 }; thread.async { [self] in language = ""; synth?.stopSpeaking(at: .immediate) } }

    private func tell(_ t: String?, _ u: AVSpeechUtterance) { let r = (u as? Said)?.round ?? round; told.withLock { $0 }(t, r) }
    func speechSynthesizer(_ s: AVSpeechSynthesizer, didStart u: AVSpeechUtterance) { tell(u.speechString, u) }
    func speechSynthesizer(_ s: AVSpeechSynthesizer, didFinish u: AVSpeechUtterance) { tell(nil, u) }
}
