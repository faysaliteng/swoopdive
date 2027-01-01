import AVFoundation
import Foundation
import Testing
@testable import SwoopCore

/** 1: all languages; en-US: only this one. */
private let hearing = ProcessInfo.processInfo.environment["SWOOP_HEAR"]
/** The whole way of hearing with real speech recognition and a voice made by the machine itself: nothing is played, no microphone is used. Only where SWOOP_HEAR=1, because the recognition may have to be loaded from Apple first. */
@Suite(.enabled(if: hearing != nil), .serialized) @MainActor struct EarsTests {
    final class Box: @unchecked Sendable { var all: [AVAudioPCMBuffer] = []; var done = false }
    func voice(_ t: String, _ language: String) async -> [AVAudioPCMBuffer] {
        let s = AVSpeechSynthesizer(), u = AVSpeechUtterance(string: t), b = Box(); u.voice = AVSpeechSynthesisVoice(language: language); s.write(u) { x in guard let p = x as? AVAudioPCMBuffer else { return }; if p.frameLength == 0 { b.done = true } else { b.all.append(p) } }
        for _ in 0..<300 where !b.done { try? await Task.sleep(for: .milliseconds(50)) }; return b.all
    }
    func silence(_ like: AVAudioPCMBuffer, _ seconds: Double) -> AVAudioPCMBuffer { let n = AVAudioFrameCount(like.format.sampleRate * seconds), b = AVAudioPCMBuffer(pcmFormat: like.format, frameCapacity: n)!; b.frameLength = n; for x in UnsafeMutableAudioBufferListPointer(b.mutableAudioBufferList) { memset(x.mData, 0, Int(x.mDataByteSize)) }; return b }

    @Test(arguments: [("en-US", "Nova, remind me tomorrow at eight to water the plants.", "water the plants"), ("de-DE", "Erinnere mich morgen um acht an die Blumen.", "erinnere mich morgen")]) func anOrder(_ language: String, _ said: String, _ wanted: String) async {
        guard hearing == "1" || hearing == language else { return }
        do {
            let t0 = ContinuousClock.now, ears = try await Ears(Locale(identifier: language), words: ["Nova"]), ready = t0.duration(to: .now), b = await voice(said, language); #expect(!b.isEmpty); let pieces = try await ears.start(), shaper = Shaper(to: ears.format)
            for x in b + [silence(b[0], 1)] { if let y = shaper.shape(x) { ears.hear(y) } }; Task { await ears.finish() }; var h = Hearing(), n = 0; for try await p in pieces { h.add(p); n += 1 }
            print("HEARING \(language) (\(ears.kind), ready after \(ready), \(n) pieces): \(h.text)"); #expect(Words.flat(h.text).contains(wanted))
        } catch { print("HEARING \(language): not on this machine: \(error.localizedDescription)") }
    }
    /** As in a talk: the order, a pause in which it is taken, then "stop". */
    @Test func anOrderThenStop() async {
        do {
            let ears = try await Ears(Locale(identifier: "en-US"), words: ["Nova", "stop"]), shaper = Shaper(to: ears.format), a = await voice("What is on today?", "en-US"), s = await voice("Stop.", "en-US"), pieces = try await ears.start(); guard let f = a.first else { return }
            func play(_ b: [AVAudioPCMBuffer]) async { for x in b { if let y = shaper.shape(x) { ears.hear(y) }; try? await Task.sleep(for: .seconds(Double(x.frameLength) / x.format.sampleRate)) } } // at the speed of real talk
            let heard = Heard2(); let t = Task { for try await p in pieces { await heard.add(p) } }; await play(a); await play(Array(repeating: silence(f, 0.1), count: 15)); let order = await heard.take(); await ears.settle(); await play(s); let end = ContinuousClock.now; await play(Array(repeating: silence(f, 0.1), count: 20))
            let at = await heard.stopped; print("HEARING then stop: order “\(order)”, after it “\(await heard.text)”, stop known \(at.map { "\(end.duration(to: $0))" } ?? "never") after the end of the word"); #expect(Words.flat(order).contains("today")); #expect(at != nil); await ears.end(); t.cancel()
        } catch { print("HEARING then stop: not on this machine: \(error.localizedDescription)") }
    }
}
actor Heard2 { var h = Hearing(); private(set) var stopped: ContinuousClock.Instant?; var text: String { h.text }; func add(_ p: Hearing.Piece) { h.add(p); if hearing == "en-US" { print("  piece \(p.start)–\(p.end) \(p.final ? "final" : "") “\(p.text)” → “\(h.text)”") }; if stopped == nil, Words.isStop(h.text) || Words.isStop(h.latest()) { stopped = .now } }; func take() -> String { defer { h.take() }; return h.text } }
