import SwoopCore
import UIKit
import WebKit

/** The AI's hands on the page that is in front, with the two scripts that both phones share (phones/README.md), in a world of their own that no page can reach. An app on the iPhone cannot touch for the person: everything here is a script, and some pages do not accept that. */
@MainActor final class WebHands: Surface {
    struct No: LocalizedError { let words: String; var errorDescription: String? { words } }
    private let browser: Browser; private static let world = WKContentWorld.world(name: "swoopdive")
    private static func script(_ n: String) -> String? { Bundle.main.url(forResource: n, withExtension: "js").flatMap { try? String(contentsOf: $0, encoding: .utf8) } }
    private static let page = script("page"), act = script("act")
    /** Without the scripts the AI is not told of these steps at all. */
    static var there: Bool { page != nil && act != nil }
    init(_ b: Browser = .shared) { browser = b }

    func open(_ u: URL) async throws { browser.open(); browser.said = nil; let t = browser.tab ?? browser.new(); t.go(u); try await arrive(t); if let w = browser.said { throw No(words: w) } }
    func back() async -> Bool { guard let t = browser.tab, t.view.canGoBack else { return false }; t.goBack(); try? await arrive(t); return true }
    /** Until the page is there, but not for ever: what stands there then can be read already. */
    private func arrive(_ t: Tab) async throws { let end = ContinuousClock.now + .seconds(20); try await Task.sleep(for: .milliseconds(150)); while t.busy, .now < end { try await Task.sleep(for: .milliseconds(50)) }; await drawn(t); try Task.checkCancellation() }
    /** A page that has loaded and was never drawn has no size yet: for the reader nothing of it is in sight, and the first look at a page told of no field and no button. Two frames, which is nothing; out of sight a page is not drawn at all, so nobody waits for it then. */
    private func drawn(_ t: Tab) async { guard t.view.window != nil, UIApplication.shared.applicationState == .active, browser.tab === t else { return }; _ = await run("return await new Promise(done => { const late = setTimeout(() => done('late'), 3500); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(late); done('') })) })", [:], within: 4) }

    func read(_ ask: JSONValue) async -> String? { guard let p = Self.page else { return nil }; return await run("return (\(p))(ask)", ask) }
    func act(_ ask: JSONValue) async -> String? { guard let p = Self.page, let a = Self.act else { return nil }; return await run(Self.calmly("return (\(a))(\(p), ask)"), ask) }
    /** A field that our script makes the active one would open Apple's keyboard over half of the page, for nobody, and the first time that takes seconds. So the page is told that this field needs none, until it is left or a real finger touches it. A day, a time and a list are chosen in a window of Apple's that opens the same way; for a day it begins with today and writes that over what was just put in. Those are never made the active one. Only in our own world: the page's own functions stay as they are. */
    static func calmly(_ js: String) -> String {
        """
        const P = HTMLElement.prototype, was = P.focus; P.focus = function (o) {
            const el = this, n = el.localName; if (n === 'select' || (n === 'input' && /^(?:date|time|month|week|datetime-local)$/.test(el.type))) return
            if ((n === 'input' || n === 'textarea' || el.isContentEditable) && el.ownerDocument.activeElement !== el) {
                const w = el.ownerDocument.defaultView, old = el.getAttribute('inputmode'), finger = e => { if (e.isTrusted && el.contains(e.target)) back() }
                const back = () => { w.removeEventListener('touchstart', finger, true); el.removeEventListener('blur', back); if (old === null) el.removeAttribute('inputmode'); else el.setAttribute('inputmode', old) }
                el.setAttribute('inputmode', 'none'); el.addEventListener('blur', back); w.addEventListener('touchstart', finger, { capture: true, passive: true })
            }
            was.call(el, o)
        }; try { \(js) } finally { P.focus = was }
        """
    }
    /** Quiet for a quarter of a second, and never longer than two and a half. */
    func calm() async {
        for _ in 0..<3 { // a press can lead to another page, or open one beside it
            guard let t = browser.tab else { return }; try? await arrive(t); await quiet(); if browser.tab === t, !t.busy { return }
        }
    }
    private func quiet() async {
        _ = await run("return await new Promise(done => { const end = () => { look.disconnect(); done('') }; let t = setTimeout(end, 250); const look = new MutationObserver(() => { clearTimeout(t); t = setTimeout(end, 250) }); look.observe(document, { subtree: true, childList: true, attributes: true, characterData: true }); setTimeout(end, 2500) })", [:], within: 3)
    }
    /** What comes from a page is never part of the script, only of `ask`. A page that does not answer is not waited for longer than this; while a question of the page is open no script answers, and the person may take their time over it. Only time in which the app could have heard an answer is counted: when the first keyboard held up the screen for two seconds, the answer was there and was not heard. */
    private func run(_ js: String, _ ask: JSONValue, within s: Double = 2) async -> String? {
        guard let v = browser.tab?.view, let a = try? JSONSerialization.jsonObject(with: Data(ask.text.utf8)) else { return nil }
        return await withCheckedContinuation { c in
            var open: CheckedContinuation<String?, Never>? = c; func end(_ t: String?) { open?.resume(returning: t); open = nil }
            v.callAsyncJavaScript(js, arguments: ["ask": a], in: nil, in: Self.world) { r in end((try? r.get()) as? String) }; Task { [browser] in var left = Int(s * 20); while left > 0, open != nil { try? await Task.sleep(for: .milliseconds(50)); if browser.question == nil { left -= 1 } }; end(nil) }
        }
    }

    func picture(black: [Reading.Box], of width: Double) async throws -> Picture {
        guard let v = browser.tab?.view, v.bounds.width > 0, width > 0 else { throw No(words: "There is no page to be seen.") }; let i = try await v.takeSnapshot(configuration: nil)
        guard let d = Self.paint(i, black: black, of: width).jpegData(compressionQuality: 0.7) else { throw No(words: "The picture could not be taken.") }; return Picture(data: d)
    }
    /** Black as a whole, and a little over the edge, because places are whole numbers. Never larger than it has to be for reading. */
    static func paint(_ i: UIImage, black: [Reading.Box], of width: Double) -> UIImage {
        let k = min(1, 1100 / max(i.size.width, i.size.height)), size = CGSize(width: i.size.width * k, height: i.size.height * k), one = size.width / width; let f = UIGraphicsImageRendererFormat(); f.scale = 1; f.opaque = true
        return UIGraphicsImageRenderer(size: size, format: f).image { c in i.draw(in: CGRect(origin: .zero, size: size)); UIColor.black.setFill(); for b in black { c.fill(CGRect(x: b.l * one, y: b.t * one, width: (b.r - b.l) * one, height: (b.b - b.t) * one).insetBy(dx: -2, dy: -2)) } }
    }

    func touches() async -> Int { browser.touches }
    func yours(_ why: String) async -> Bool { await browser.give(why) }
}
