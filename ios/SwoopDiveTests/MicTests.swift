import Foundation
import SwoopCore
import Testing
import UIKit
@testable import SwoopDive

/** The manners of the microphone, with a made-up one: what is really heard only a real iPhone can show. */
@Suite(.serialized, .timeLimit(.minutes(2))) @MainActor struct MicTests {
    private func until(_ s: Double = 5, _ f: () -> Bool) async -> Bool { let end = Date().addingTimeInterval(s); while !f(), Date() < end { try? await Task.sleep(for: .milliseconds(20)) }; return f() }

    /** Green only while it really hears. */
    @Test func theRingTellsTheTruth() async {
        let mic = MadeUpMic(files: true), m = Model(mic: mic); let t = Task { await m.talk() }; #expect(await until { m.talking }); #expect(!m.hears && m.state == .waking && !mic.on); await t.value; #expect(m.hears && m.state == .listening && mic.on)
        m.hush(); #expect(!m.hears && !m.talking && m.state == .resting && !mic.on)
        let again = Task { await m.talk() }; #expect(await until { m.talking }); m.hush(); await again.value; try? await Task.sleep(for: .seconds(0.5)); #expect(!m.hears && !mic.on, "it was switched off while it was getting ready, and went on all the same")
    }
    @Test func offWhenTheAppLeavesTheScreen() async {
        let mic = MadeUpMic(files: true), m = Model(mic: mic); await m.talk(); #expect(mic.on); NotificationCenter.default.post(name: UIApplication.didEnterBackgroundNotification, object: nil); #expect(!mic.on && !m.talking && !m.hears); #expect(m.notice?.contains("left SwoopDive") == true)
        NotificationCenter.default.post(name: UIApplication.willEnterForegroundNotification, object: nil); try? await Task.sleep(for: .seconds(0.5)); #expect(!mic.on, "it must not come on again by itself")
        let t = Task { await m.talk() }; #expect(await until { m.talking }); NotificationCenter.default.post(name: UIApplication.didEnterBackgroundNotification, object: nil); await t.value; #expect(!mic.on && !m.hears, "left while it was getting ready"); NotificationCenter.default.post(name: UIApplication.willEnterForegroundNotification, object: nil)
    }
    @Test func offAfterALongSilence() async {
        let was = Model.rest; defer { Model.rest = was }; Model.rest = 1.5; let mic = MadeUpMic(files: true), m = Model(mic: mic); await m.talk(); try? await Task.sleep(for: .seconds(0.9)); #expect(mic.on); mic.heard(.init("Good", 0, 0.3, final: false)); m.change { $0.pause = 10 }; defer { m.change { $0.pause = 1.5 } }
        try? await Task.sleep(for: .seconds(0.9)); #expect(mic.on, "a word begins the time anew"); #expect(await until(3) { !mic.on }); #expect(!m.talking && m.notice?.contains("heard nothing") == true)
    }
    /** Nothing is loaded before the person has said yes. */
    @Test func theFilesForHearingOnlyAfterAYes() async {
        let mic = MadeUpMic(files: false), m = Model(mic: mic); await m.talk(); #expect(m.needsFiles == "English" && !m.talking && !mic.on); m.needsFiles = nil; await m.talk(load: true); #expect(m.hears && mic.on && m.needsFiles == nil); m.hush()
    }
    /** A spoken stop, in the middle of an answer that is read aloud. */
    @Test func aSpokenStop() async {
        let mic = MadeUpMic(files: true), m = Model(mic: mic), name = m.settings.name; defer { m.change { $0.name = name }; m.hush() }; m.change { $0.speak = true }; await m.talk(); await m.order("From now on you are called Mira", spoken: true); #expect(m.state == .speaking)
        mic.heard(.init("stop", 5, 5.4, final: false)); #expect(m.state == .listening, "\(m.state)"); #expect(mic.on, "a stop ends the answer, not the talk")
    }
}

/** Orders, with the demo instead of an AI. */
@Suite(.serialized, .timeLimit(.minutes(2))) @MainActor struct OrderTests {
    /** A stop, and the next order in the same moment: the stopped one comes back later, and its end was once taken for the end of the new one, whose answer then never came. */
    @Test(arguments: ["What is the capital of France?", "What is on today?"]) func theNextOrderRightAfterAStop(_ next: String) async {
        let m = Model(mic: MadeUpMic(files: true)), was = m.settings; defer { m.new(); m.change { $0.service = was.service; $0.speak = was.speak } }; m.change { $0.service = Demo.id; $0.speak = false }
        let one = Task { await m.order("Run my shortcut Pay the demo") }; let end = Date().addingTimeInterval(10); func asks() -> Bool { if case .asking = m.state { true } else { false } }; while !asks(), Date() < end { try? await Task.sleep(for: .milliseconds(20)) }; #expect(asks(), "\(m.state)")
        m.stop(); let two = await m.order(next); #expect(await one.value == "Stopped."); #expect(two != "Stopped." && !two.isEmpty, "the new order was taken for the stopped one"); #expect(m.chat.lines.last?.text == two && m.chat.lines.last?.mine == false, "\(m.chat.lines.map(\.text))"); #expect(m.state == .resting, "\(m.state)")
    }
}
