import AppIntents
import AVFoundation
import Contacts
import EventKit
import Foundation
import SwoopCore
import Synchronization
import Testing
@testable import SwoopDive

/** On a real iOS (the simulator), with its real calendar, reminders, contacts, keychain and voice. */
@Suite(.serialized, .timeLimit(.minutes(3))) struct PhoneTests {
    func day(_ n: Int, _ h: Int) -> Date { Calendar.current.date(bySettingHour: h, minute: 0, second: 0, of: Calendar.current.date(byAdding: .day, value: n, to: Date())!)! }

    @Test func calendarThereAndBack() async throws {
        let p = RealPhone(), title = "Test \(UUID().uuidString.prefix(6))"; let h = try await p.add(Happening(id: "", title: title, start: day(3, 10), end: day(3, 11), place: "High Street"), alert: 15)
        // read with a store of its own: it is really in the phone's calendar
        let s = EKEventStore(); let e = try #require(s.events(matching: s.predicateForEvents(withStart: day(3, 9), end: day(3, 12), calendars: nil)).first { $0.title == title }); #expect(e.location == "High Street"); #expect(e.alarms?.first?.relativeOffset == -900)
        var c = Change(); c.start = day(3, 15); c.end = day(3, 16); let moved = try await p.change(h.id, c); #expect(moved.start == day(3, 15)); #expect(try await p.happenings(from: day(3, 9), to: day(3, 12)).contains { $0.title == title } == false)
        try await p.deleteHappening(moved.id); #expect(try await p.happenings(from: day(3, 0), to: day(4, 0)).contains { $0.title == title } == false); #expect(try await p.happening(moved.id) == nil)
    }
    /** All days of a repeated entry have one id at Apple: only the day that was meant may go. */
    @Test func onlyTheOneDayOfARepeatedEntry() async throws {
        let p = RealPhone(), title = "Daily \(UUID().uuidString.prefix(6))"; _ = try await p.happenings(from: day(1, 0), to: day(2, 0)); let s = EKEventStore(); let e = EKEvent(eventStore: s); e.calendar = s.defaultCalendarForNewEvents; e.title = title; e.startDate = day(5, 9); e.endDate = day(5, 10); e.recurrenceRules = [EKRecurrenceRule(recurrenceWith: .daily, interval: 1, end: EKRecurrenceEnd(occurrenceCount: 4))]; try s.save(e, span: .futureEvents, commit: true)
        func all() async throws -> [Happening] { try await p.happenings(from: day(4, 0), to: day(12, 0)).filter { $0.title == title }.sorted { $0.start < $1.start } }
        for _ in 0..<20 { if try await all().count == 4 { break }; try await Task.sleep(for: .milliseconds(200)) }; let l = try await all(); try #require(l.count == 4); #expect(Set(l.map(\.id)).count == 4); try await p.deleteHappening(l[2].id); #expect(try await all().map(\.start) == [l[0], l[1], l[3]].map(\.start))
        for x in try await all() { try await p.deleteHappening(x.id) }
    }
    @Test func remindersThereAndBack() async throws {
        let p = RealPhone(), title = "Water \(UUID().uuidString.prefix(6))"; let n = try await p.add(Note(id: "", title: title, due: day(1, 8), notes: "the big one")); #expect(try await p.notes(done: false).first { $0.title == title }?.due == day(1, 8)); #expect(n.id.hasPrefix("R"))
        try await p.finish(n.id); #expect(try await p.notes(done: false).contains { $0.title == title } == false); #expect(try await p.notes(done: true).contains { $0.title == title }); try await p.deleteNote(n.id); #expect(try await p.note(n.id) == nil)
    }
    @Test func peopleByApartOfTheNameWithoutAccents() async throws {
        let s = CNContactStore(); _ = try await s.requestAccess(for: .contacts); let c = CNMutableContact(); c.givenName = "Zoé"; c.familyName = "Fieldington"; c.phoneNumbers = [CNLabeledValue(label: CNLabelPhoneNumberMobile, value: CNPhoneNumber(stringValue: "+1 555 0163"))]; let q = CNSaveRequest(); q.add(c, toContainerWithIdentifier: nil); try s.execute(q)
        defer { let d = CNSaveRequest(); d.delete(c); try? s.execute(d) }
        for name in ["Zoe Field", "zoé", "Fieldington"] { let l = try await RealPhone().people(name); #expect(l.contains { $0.name.contains("Fieldington") && $0.numbers.first?.contains("0163") == true }, "\(name): \(l)") }
    }
    @Test func aKeyOnlyInTheKeychain() throws {
        try Keys.write("test", "made-up-key-1"); #expect(Keys.read("test") == "made-up-key-1"); try Keys.write("test", "made-up-key-2"); #expect(Keys.read("test") == "made-up-key-2")
        var r: CFTypeRef?; SecItemCopyMatching([kSecClass: kSecClassGenericPassword, kSecAttrAccount: "test", kSecReturnAttributes: true] as CFDictionary, &r); #expect((r as? [String: Any])?[kSecAttrAccessible as String] as? String == kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly as String)
        let home = URL(fileURLWithPath: NSHomeDirectory()); for case let u as URL in FileManager.default.enumerator(at: home, includingPropertiesForKeys: [.isRegularFileKey])! where (try? u.resourceValues(forKeys: [.isRegularFileKey]).isRegularFile) == true { if let d = try? Data(contentsOf: u) { #expect(d.range(of: Data("made-up-key-2".utf8)) == nil, "the key stands in \(u.lastPathComponent)") } }
        try Keys.write("test", ""); #expect(Keys.read("test") == nil)
    }
    @Test @MainActor func theVoiceStopsAtOnce() async throws {
        let m = Mouth(); m.say("This is a long sentence that takes quite some time to be read aloud from its beginning to its end.", or: "en-US", chosen: "", speed: 1); m.say("And one more.", or: "en-US", chosen: "", speed: 1); #expect(m.speaking)
        for _ in 0..<300 where m.now.isEmpty { try await Task.sleep(for: .milliseconds(50)) }; #expect(m.now.hasPrefix("This is a long sentence"), "it never began")
        m.stop(); #expect(!m.speaking && m.now.isEmpty); let t = Date(); var still = await m.sounds(); while still, Date().timeIntervalSince(t) < 3 { try await Task.sleep(for: .milliseconds(10)); still = await m.sounds() }; let s = Date().timeIntervalSince(t); print("VOICE: silent \(s) s after the stop"); #expect(!still && s < 0.5)
        try await Task.sleep(for: .seconds(0.5)); #expect(!m.speaking && m.now.isEmpty, "the next sentence came after the stop"); #expect(await m.sounds() == false)
        m.say("Two.", or: "en-US", chosen: "", speed: 1.5); for _ in 0..<300 where m.speaking { try await Task.sleep(for: .milliseconds(50)) }; #expect(!m.speaking && m.last == "Two.", "the end of a sentence was not noticed") // and after a stop it can speak again
    }
    /** What Apple's voice does takes up to seconds. The screen must not wait for it. */
    @Test @MainActor func theScreenNeverWaitsForTheVoice() async throws {
        let beat = Beat(); let m = Mouth(); for t in ["Here is the first sentence.", "Here is the second one.", "And here is the third."] { m.say(t, or: "en-US", chosen: "", speed: 1) }; try await Task.sleep(for: .seconds(4)); m.stop(); try await Task.sleep(for: .seconds(0.3))
        let longest = beat.end(); print("SCREEN: waited at most \(longest) s"); #expect(longest < 0.5)
    }
    /** iOS 27 with a screen reader or a page test: the list of voices comes from a worker that wants the main thread first. Called on the main thread, both waited for ever. */
    @Test @MainActor func voicesThatWaitForTheMainThread() async throws {
        let came = Mutex(false); let m = Mouth(Throat(read: { let s = DispatchSemaphore(value: 0); DispatchQueue.global().async { DispatchQueue.main.sync {}; s.signal() }; let ok = s.wait(timeout: .now() + 10) == .success; came.withLock { $0 = ok }; return [] }))
        m.say("Still here.", or: "en-US", chosen: "", speed: 1); #expect(await m.voices().isEmpty); #expect(came.withLock { $0 }, "the main thread was held while the voices were read"); m.stop()
    }
    @Test func onlyTheAnswerOfOurOwnShortcutCounts() async { await MainActor.run { for u in ["swoopdive://back/123/success?result=x", "swoopdive://ask?text=delete", "https://example.com"] { Front.shared.came(URL(string: u)!) } } } // nothing waits: nothing may happen
    @Test @MainActor func siriWithoutAnAI() async throws { let m = Model.shared; let was = m.settings; defer { m.change { $0 = was } }; m.change { $0.service = "anthropic" }; try Keys.write("anthropic", ""); let i = AskIntent(); i.order = "What is on today?"; let r = try await i.perform(); #expect(r.value == "The key for Claude is missing."); _ = try await StopIntent().perform(); #expect(m.state == .resting) }

    /** The whole way of hearing, with a voice that the phone makes itself, if this device has speech recognition. */
    @Test @MainActor func itHearsAnOrder() async throws {
        let ears: Ears; do { ears = try await Ears(Locale(identifier: "en-US"), words: ["Nova"]) } catch { print("HEARING: not on this device: \(error.localizedDescription)"); return }
        let buffers = await Voice.make("Nova, remind me tomorrow at eight to water the plants."); let pieces = try await ears.start(); let shaper = Shaper(to: ears.format); for b in buffers { if let x = shaper.shape(b) { ears.hear(x) } }; Task { await ears.finish() }
        var h = Hearing(); for try await p in pieces { h.add(p) }; print("HEARING (\(ears.kind)): \(h.text)"); #expect(Words.flat(h.text).contains("water the plants"))
    }
}
/** Asks the main thread again and again whether it is free, and keeps the longest wait. */
final class Beat: Sendable {
    private let longest = Mutex(0.0), over = Mutex(false)
    init() { Thread.detachNewThread { [self] in while !over.withLock({ $0 }) { let s = DispatchSemaphore(value: 0), t = Date(); DispatchQueue.main.async { s.signal() }; s.wait(); let d = Date().timeIntervalSince(t); longest.withLock { $0 = max($0, d) }; usleep(10_000) } } }
    func end() -> Double { over.withLock { $0 = true }; return longest.withLock { $0 } }
}
/** Sound made by the phone's own voice, not played. */
enum Voice {
    final class Box: @unchecked Sendable { var all: [AVAudioPCMBuffer] = []; var done = false }
    @MainActor static func make(_ t: String) async -> [AVAudioPCMBuffer] {
        let s = AVSpeechSynthesizer(), u = AVSpeechUtterance(string: t), b = Box(); u.voice = AVSpeechSynthesisVoice(language: "en-US")
        s.write(u) { x in guard let p = x as? AVAudioPCMBuffer else { return }; if p.frameLength == 0 { b.done = true } else { b.all.append(p) } }
        for _ in 0..<200 where !b.done { try? await Task.sleep(for: .milliseconds(100)) }; return b.all
    }
}
