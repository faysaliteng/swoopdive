import AVFoundation
import NaturalLanguage
import SwoopCore

/** Reads the answer aloud, sentence by sentence, with the best voice the iPhone has for its language. */
@MainActor final class Mouth: NSObject, AVSpeechSynthesizerDelegate {
    private let synth = AVSpeechSynthesizer(); private var waiting = 0
    /** The sentence that is being spoken: what the microphone hears of it is not taken for an order. */
    private(set) var now = "" { didSet { if !now.isEmpty { last = now } else if !oldValue.isEmpty { ended = ProcessInfo.processInfo.systemUptime } } }
    /** What was said last, and when it ended: the recognition is a little behind. */
    private(set) var last = "", ended = 0.0
    var changed: () -> Void = {}
    var speaking: Bool { waiting > 0 }
    override init() { super.init(); synth.delegate = self; synth.usesApplicationAudioSession = true }

    static var all: [Voices.Voice] { AVSpeechSynthesisVoice.speechVoices().filter { !$0.voiceTraits.contains(.isPersonalVoice) }.map { .init(id: $0.identifier, language: $0.language, name: $0.name, quality: $0.quality.rawValue, odd: $0.voiceTraits.contains(.isNoveltyVoice) || $0.identifier.contains("eloquence")) } }
    static func language(of text: String, or fallback: String) -> String { let r = NLLanguageRecognizer(); r.processString(text); guard let l = r.dominantLanguage, l != .undetermined, (r.languageHypotheses(withMaximum: 1)[l] ?? 0) > 0.5 else { return fallback }; return l.rawValue.hasPrefix(String(fallback.prefix(2))) ? fallback : l.rawValue }

    func say(_ sentence: String, language: String, chosen: String, speed: Double) {
        let u = AVSpeechUtterance(string: sentence); let v = Voices.best(Self.all, language: language, chosen: chosen, region: Locale.current.region?.identifier ?? "")
        u.voice = v.flatMap { AVSpeechSynthesisVoice(identifier: $0.id) } ?? AVSpeechSynthesisVoice(language: language)
        u.rate = min(AVSpeechUtteranceMaximumSpeechRate, max(AVSpeechUtteranceMinimumSpeechRate, AVSpeechUtteranceDefaultSpeechRate * Float(0.6 + 0.4 * speed + (speed > 1 ? (speed - 1) * 0.1 : 0)))); u.postUtteranceDelay = 0.05
        waiting += 1; synth.speak(u); changed()
    }
    /** At once, in the middle of a word. */
    func stop() { waiting = 0; now = ""; synth.stopSpeaking(at: .immediate); changed() }

    nonisolated func speechSynthesizer(_ s: AVSpeechSynthesizer, didStart u: AVSpeechUtterance) { let t = u.speechString; Task { @MainActor in if self.waiting > 0 { self.now = t } } }
    nonisolated func speechSynthesizer(_ s: AVSpeechSynthesizer, didFinish u: AVSpeechUtterance) { Task { @MainActor in self.waiting = max(0, self.waiting - 1); if self.waiting == 0 { self.now = "" }; self.changed() } }
}
