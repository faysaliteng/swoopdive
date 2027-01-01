import Foundation
import Testing
@testable import SwoopDive

/** Mistakes of the iPhone are told in one plain sentence. */
@Suite struct WordsForPeople { @Test func alarms() { struct Raw: Error {}; for e in [Raw(), NSError(domain: "com.apple.AlarmKit.Alarm", code: 1)] as [any Error] { let t = RealPhone.noAlarm(e).words; #expect(!t.contains("Raw") && !t.contains("com.apple") && !t.contains("(") && t.hasPrefix("The iPhone did not let SwoopDive set an alarm.")) } } }
