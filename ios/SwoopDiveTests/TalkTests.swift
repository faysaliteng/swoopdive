import SwiftUI
import SwoopCore
import Testing
import UIKit
@testable import SwoopDive

/** A talk that is opened stands at its end, and stays there when the keyboard takes its part of the page. */
@Suite(.serialized, .timeLimit(.minutes(3))) struct TalkPageTests {
    @Test @MainActor func anOldTalkOpensAtItsEnd() async throws {
        let m = Model.shared; defer { m.new() }; let scene = try #require(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        let w = UIWindow(windowScene: scene); w.rootViewController = UIHostingController(rootView: TalkView().environment(m)); w.makeKeyAndVisible(); let full = w.frame; defer { w.isHidden = true }
        func list(_ v: UIView) -> [UIScrollView] { (v as? UIScrollView).map { [$0] } ?? [] + v.subviews.flatMap(list) }
        var missed: [String] = []
        for n in Array(1...8) + [40] {
            m.new(); try await Task.sleep(for: .milliseconds(300)); var c = Chat(); for i in 0..<(n * 5) { c.lines.append(Line(mine: i % 2 == 0, text: i % 2 == 0 ? "Order \(i)" : String(repeating: "A longer answer with several words. ", count: (i * 7 + n) % 11 + 1))) }
            w.frame = full; let t = ContinuousClock.now; m.open(c); await Task.yield(); w.layoutIfNeeded(); print("SCREEN: a talk of \(c.lines.count) lines was drawn in \(ContinuousClock.now - t)")
            for how in ["opens", "with a keyboard"] { // the keyboard takes its part of the page from below
                if how != "opens" { w.frame.size.height = full.height - 330 }; try await Task.sleep(for: .seconds(1))
                let s = try #require(list(w).max { $0.contentSize.height < $1.contentSize.height }), left = s.contentSize.height + s.adjustedContentInset.bottom - s.contentOffset.y - s.bounds.height
                print("SCREEN: a talk of \(c.lines.count) lines \(how): \(Int(left)) points above its end, \(Int(s.contentSize.height)) high, \(Int(s.bounds.height)) shown"); if left > 40, s.contentSize.height > s.bounds.height { missed.append("\(c.lines.count) lines, \(how): \(Int(left))") }
            }
        }
        #expect(missed.isEmpty, "\(missed)")
        // who reads further up stays there
        w.frame = full; try await Task.sleep(for: .seconds(1)); let up = try #require(list(w).max { $0.contentSize.height < $1.contentSize.height }); up.setContentOffset(CGPoint(x: 0, y: 200), animated: false); try await Task.sleep(for: .milliseconds(500)); w.frame.size.height = full.height - 330; try await Task.sleep(for: .seconds(1)); print("SCREEN: who reads at 200 is at \(Int(up.contentOffset.y)) with a keyboard"); #expect(up.contentOffset.y < 700, "it was pulled down to the end")
        w.frame.size.height = 360; m.new(); try await Task.sleep(for: .seconds(1)); let s = try #require(list(w).max { $0.contentSize.height < $1.contentSize.height }), top = s.contentOffset.y + s.adjustedContentInset.top
        print("SCREEN: the start page begins \(Int(top)) points below its top, \(Int(s.contentSize.height)) high, \(Int(s.bounds.height)) shown"); #expect(s.contentSize.height > s.bounds.height, "the page must be too small for this check"); #expect(abs(top) < 5)
    }
}
