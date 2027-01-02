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
        for name in ["Zoe Field", "zoé", "Fieldington"] { let l = try await RealPhone().people(name); #expect(l.contains { $0.name.contains("Fieldington") && $0.numbers.first?.value.contains("0163") == true }, "\(name): \(l)") }
    }
    @Test func aKeyOnlyInTheKeychain() throws {
        #expect(!Keys.has("test")); try Keys.write("test", "made-up-key-1"); #expect(Keys.has("test") && Keys.has("test")); #expect(Keys.read("test") == "made-up-key-1"); try Keys.write("test", "made-up-key-2"); #expect(Keys.read("test") == "made-up-key-2")
        var r: CFTypeRef?; SecItemCopyMatching([kSecClass: kSecClassGenericPassword, kSecAttrAccount: "test", kSecReturnAttributes: true] as CFDictionary, &r); #expect((r as? [String: Any])?[kSecAttrAccessible as String] as? String == kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly as String)
        let home = URL(fileURLWithPath: NSHomeDirectory()); for case let u as URL in FileManager.default.enumerator(at: home, includingPropertiesForKeys: [.isRegularFileKey])! where (try? u.resourceValues(forKeys: [.isRegularFileKey]).isRegularFile) == true { if let d = try? Data(contentsOf: u) { #expect(d.range(of: Data("made-up-key-2".utf8)) == nil, "the key stands in \(u.lastPathComponent)") } }
        try Keys.write("test", ""); #expect(Keys.read("test") == nil); #expect(!Keys.has("test"), "a key that was removed is still taken for one")
    }
    @Test @MainActor func theVoiceStopsAtOnce() async throws {
        let m = Mouth(), t0 = Date(), n = await m.voices().count; print("VOICE: the list of \(n) voices took \(Date().timeIntervalSince(t0)) s") // what happens while it is not there, the next test shows
        m.say("This is a long sentence that takes quite some time to be read aloud from its beginning to its end.", or: "en-US", chosen: "", speed: 1); m.say("And one more.", or: "en-US", chosen: "", speed: 1); #expect(m.speaking)
        for _ in 0..<300 where m.now.isEmpty { try await Task.sleep(for: .milliseconds(50)) }; #expect(m.now.hasPrefix("This is a long sentence"), "it never began")
        m.stop(); #expect(!m.speaking && m.now.isEmpty); let t = Date(); var still = await m.sounds(); while still, Date().timeIntervalSince(t) < 3 { try await Task.sleep(for: .milliseconds(10)); still = await m.sounds() }; let s = Date().timeIntervalSince(t); print("VOICE: silent \(s) s after the stop"); #expect(!still && s < 0.5)
        try await Task.sleep(for: .seconds(0.5)); #expect(!m.speaking && m.now.isEmpty, "the next sentence came after the stop"); #expect(await m.sounds() == false)
        m.say("Two.", or: "en-US", chosen: "", speed: 1.5); for _ in 0..<300 where m.speaking { try await Task.sleep(for: .milliseconds(50)) }; #expect(!m.speaking && m.last == "Two.", "the end of a sentence was not noticed") // and after a stop it can speak again
    }
    /** The list of voices takes long, as on iOS 27.2: nobody waits for it, a stop holds, and nothing is read aloud when it is too late. Later the voice works. */
    @Test @MainActor func aVoiceThatComesTooLate() async throws {
        var told = 0; let m = Mouth(Throat(read: { Thread.sleep(forTimeInterval: 3); return Throat.apple() }), patience: 1); m.late = { told += 1 }; let t = Date(); m.say("One.", or: "en-US", chosen: "", speed: 1); #expect(m.speaking); m.stop(); #expect(!m.speaking); m.say("Two.", or: "en-US", chosen: "", speed: 1); #expect(Date().timeIntervalSince(t) < 0.3)
        for _ in 0..<100 where m.speaking { try await Task.sleep(for: .milliseconds(20)) }; #expect(!m.speaking && told == 1); #expect(Date().timeIntervalSince(t) < 2.5, "it waited for the list"); m.say("Three.", or: "en-US", chosen: "", speed: 1); #expect(!m.speaking && told == 1, "the rest of the same answer")
        _ = await m.voices(); try await Task.sleep(for: .seconds(1)); #expect(m.last.isEmpty, "“\(m.last)” was read aloud too late"); #expect(await m.sounds() == false)
        // The one second was for the made-up list. Apple's own voice has as long as in the app: on a busy machine it once began after more than a second, and was rightly given up.
        m.patience = Mouth().patience; let f = Date(); m.say("Four.", or: "en-US", chosen: "", speed: 1.5); while m.speaking, m.now.isEmpty { try await Task.sleep(for: .milliseconds(20)) }; print("VOICE: after the late list it began within \(Date().timeIntervalSince(f)) s"); while m.speaking, Date().timeIntervalSince(f) < 15 { try await Task.sleep(for: .milliseconds(50)) }; #expect(m.last == "Four." && !m.speaking && told == 1, "the voice did not come back")
    }
    /** The list of voices comes from workers of the system, and one of them may want the main thread first: so nobody may wait for the list there. */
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
/** Sound made by the phone's own voice, not played. */
enum Voice {
    final class Box: @unchecked Sendable { var all: [AVAudioPCMBuffer] = []; var done = false }
    @MainActor static func make(_ t: String) async -> [AVAudioPCMBuffer] {
        let s = AVSpeechSynthesizer(), u = AVSpeechUtterance(string: t), b = Box(); u.voice = AVSpeechSynthesisVoice(language: "en-US")
        s.write(u) { x in guard let p = x as? AVAudioPCMBuffer else { return }; if p.frameLength == 0 { b.done = true } else { b.all.append(p) } }
        for _ in 0..<200 where !b.done { try? await Task.sleep(for: .milliseconds(100)) }; return b.all
    }
}
