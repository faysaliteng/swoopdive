import Contacts
import Foundation
import SwoopCore
import Testing
@testable import SwoopDive

/** Only some contacts are shared. The workflow gives this permission (`contacts-limited`) and runs these tests by themselves; with all contacts shared they do not apply. */
@Suite(.serialized, .timeLimit(.minutes(2)), .enabled(if: CNContactStore.authorizationStatus(for: .contacts) == .limited)) @MainActor struct LimitedTests {
    /** "Nobody is called so" would be untrue: the person may have him and only not share him. */
    @Test func whoIsNotSharedIsNotCalledUnknown() async throws {
        let m = Model.shared; m.unshared = nil; defer { m.unshared = nil }
        do { let l = try await RealPhone().people("Kate Bell"); Issue.record("found without being shared: \(l)") } catch { let t = error.localizedDescription; print("LIMITED: \(t)"); #expect(t.contains("shares with SwoopDive") && !t.contains("Nobody in the contacts")) }; #expect(m.unshared == "Kate Bell")
    }
    /** What the app itself has put there is shared with it, and is found. */
    @Test func whoIsSharedIsFound() async throws {
        let s = CNContactStore(), c = CNMutableContact(); c.givenName = "Zoé"; c.familyName = "Fieldington"; c.phoneNumbers = [CNLabeledValue(label: CNLabelPhoneNumberMobile, value: CNPhoneNumber(stringValue: "+1 555 0163"))]; let q = CNSaveRequest(); q.add(c, toContainerWithIdentifier: nil); try s.execute(q); defer { let d = CNSaveRequest(); d.delete(c); try? s.execute(d) }
        let l = try await RealPhone().people("Zoe"); print("LIMITED: found \(l.map(\.name))"); #expect(l.first?.numbers.first?.value.contains("0163") == true); #expect(Model.shared.unshared == nil)
    }
}
/** Mistakes of the iPhone are told in one plain sentence. */
@Suite struct WordsForPeople { @Test func alarms() { struct Raw: Error {}; for e in [Raw(), NSError(domain: "com.apple.AlarmKit.Alarm", code: 1)] as [any Error] { let t = RealPhone.noAlarm(e).words; #expect(!t.contains("Raw") && !t.contains("com.apple") && !t.contains("(") && t.hasPrefix("The iPhone did not let SwoopDive set an alarm.")) } } }
