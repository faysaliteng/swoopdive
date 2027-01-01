import AVFoundation
import NaturalLanguage
import Synchronization
import SwoopCore

/** Reads the answer aloud, sentence by sentence, with the best voice the iPhone has for its language. Here is only what the screen has to know; the work is done in the Throat. */
@MainActor final class Mouth {
    private let throat: Throat; private var waiting = 0 { didSet { if (waiting > 0) != (oldValue > 0) { Sound.speaks(waiting > 0) } } }
    /** The sentence that is being spoken: what the microphone hears of it is not taken for an order. */
    private(set) var now = "" { didSet { if !now.isEmpty { last = now } else if !oldValue.isEmpty { ended = ProcessInfo.processInfo.systemUptime } } }
    /** What was said last, and when it ended: the recognition is a little behind. */
    private(set) var last = "", ended = 0.0
    var changed: () -> Void = {}
    var speaking: Bool { waiting > 0 }
    init(_ throat: Throat = Throat()) {
        self.throat = throat
        throat.told.withLock { $0 = { [weak self] t, round in Task { @MainActor in self?.heard(t, round) } } }
    }
    private func heard(_ sentence: String?, _ round: Int) { guard round == throat.round, waiting > 0 else { return }; if let sentence { now = sentence } else { waiting -= 1; if waiting == 0 { now = "" }; changed() } }

    func voices() async -> [Voices.Voice] { await throat.voices() }
    /** The language is that of the first sentence after a stop, or the fallback where that cannot be said. */
    func say(_ sentence: String, or fallback: String, chosen: String, speed: Double) { waiting += 1; throat.say(sentence, or: fallback, chosen: chosen, speed: speed); changed() }
    /** At once, in the middle of a word. */
    func stop() { waiting = 0; now = ""; throat.stop(); changed() }
    /** Whether Apple's voice itself still has something to say. */
    func sounds() async -> Bool { await throat.sounds() }
}

/**
 Apple's voice, on a thread of its own. Nothing of AVSpeech may be called on the main thread: the calls take up to seconds, and on iOS 27 they wait for a worker that can itself be waiting for the main thread. Then both wait for ever, and the app stands still.
 */
final class Throat: NSObject, AVSpeechSynthesizerDelegate, @unchecked Sendable {
    /** Knows before which stop it was said. */
    private final class Said: AVSpeechUtterance, @unchecked Sendable { var round = 0 }
    private let thread = DispatchQueue(label: "com.swoopdive.voice", qos: .userInitiated), rounds = Mutex(0), read: @Sendable () -> [Voices.Voice]
    private var synth: AVSpeechSynthesizer?, known: [Voices.Voice]?, language = "", watch: (any NSObjectProtocol)? // only on the thread
    /** A sentence begins; nil: one is finished. With the round it belongs to. */
    let told = Mutex<@Sendable (String?, Int) -> Void>({ _, _ in })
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
    private func all() -> [Voices.Voice] { if let known { return known }; let l = read(); known = l; return l }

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
