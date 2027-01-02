import Foundation
import Testing
@testable import SwoopCore

/** What the app knows of a press by itself: what sends and what costs money goes on to the rules that both phones share (SendTests), before accepting, deleting and changing an account it asks. */
@Suite struct ConfirmTests {
    typealias W = WebToolsTests
    /** What becomes of a press on this, on a page with these other things. */
    func press(_ kind: String, _ name: String, _ more: String = "", with: [String] = [], marks: String = "", url: String = "https://example.com/page", title: String = "Page") -> Rules.Web {
        let r = Reading(W.page(([W.node(1, kind, name, more)] + with).joined(separator: ","), marks: marks, url: url).replacingOccurrences(of: #""title":"Your basket""#, with: "\"title\":\"\(title)\""))!; return Rules.web(r.things[1], r)
    }
    func asks(_ w: Rules.Web, _ words: String = "") -> Bool { if case .ask(let q, _) = w { return (words.isEmpty || q.contains(words)) && q.contains("example.com") }; return false }
    func theirs(_ w: Rules.Web) -> Bool { if case .theirs = w { return true }; return false }

    @Test(arguments: ["Send", "Post", "Publish now", "Submit", "Reply", "Sign up", "Book a table", "Absenden", "Kommentar posten", "Envoyer", "Enviar", "Invia", "Wyślij", "Отправить", "পাঠান", "भेजें", "送信する", "Gönder"]) func sending(_ n: String) { #expect(press("button", n) == .sends, "\(n)") }
    @Test(arguments: ["Accept", "Accept all cookies", "I agree", "Akzeptieren", "Zustimmen und weiter", "Accepter", "Aceptar", "同意する", "স্বীকার ও সম্মত"]) func accepting(_ n: String) { #expect(asks(press("button", n)), "\(n)") }
    @Test func termsAreATick() { #expect(asks(press("check", "I have read the terms and conditions"))); #expect(asks(press("check", "AGB gelesen"))); #expect(press("check", "Gift wrapping") == .free) }
    @Test func accounts() {
        for n in ["Delete", "Delete account", "Konto löschen", "Cancel subscription", "Unsubscribe", "Supprimer"] { #expect(asks(press("button", n)), "\(n)") }; #expect(asks(press("link", "Delete account")))
        #expect(asks(press("button", "Save changes", url: "https://example.com/account/profile"))); #expect(asks(press("button", "Speichern", title: "Konto"))); #expect(press("button", "Save changes", url: "https://example.com/notes") == .free)
    }
    /** These are never pressed by SwoopDive, with no yes either. */
    @Test func neverBySwoopDive() {
        for n in ["Pay now", "Buy now", "Place order", "Jetzt kaufen", "Zahlungspflichtig bestellen und bezahlen", "Payer", "Comprar", "Купить"] { #expect(press("button", n) == .pays, "\(n)") }; #expect(press("button", "Next", marks: #""pay""#) == .pays, "a page can call its button anything")
        let s = W.node(2, "secret", "Password", #""secret":"password","filled":true"#); #expect(theirs(press("button", "Sign in", with: [s]))); #expect(theirs(press("button", "Change password"))); #expect(theirs(press("button", "Confirm", title: "New password"))); #expect(theirs(press("button", "Weiter speichern", title: "Passwort ändern")))
        #expect(press("button", "Show more", with: [W.node(2, "secret", "Password", #""secret":"password""#)]) == .free)
    }
    @Test func aButtonWithoutWords() { let f = W.node(2, "field", "Message", #""value":"Hello""#); #expect(press("button", "", with: [f]) == .sends); #expect(press("button", "") == .free); #expect(press("button", "Close", #""says":"Post it","marks":["differs"]"#, with: [f]) == .sends) }
    @Test(arguments: ["Show more", "Next page", "Search", "Menu", "Play", "Filter", "Reject all", "Close", "Mehr anzeigen", "Suchen"]) func everydayThingsAreFree(_ n: String) { #expect(press("button", n) == .free, "\(n)") }
    @Test func linksThatOnlyLeadOn() { for n in ["Post", "Book a table", "Reply", "Orders", "Buy tea"] { #expect(press("link", n) == .free, "\(n)") } }

    /** A shortcut that pays or sends waits for a yes, and no time makes one. */
    func shortcut(_ name: String, _ order: String, then act: @escaping @Sendable (Desk) async -> Void) async -> (Outcome, [String], [Event]) {
        let p = MadeUpPhone(), wire = Script([.init(lines: claude(step: ("t1", "shortcut_run", ["name": .string(name)]))), .init(lines: claude("Said."))]), d = desk(p, nap: { _ in }), log = Log()
        let o = await d.order(order, brain: client("anthropic", wire)) { e in await log.add(e); if case .pause = e { Task { await act(d) } } }; return (o, await p.shortcuts, await log.events)
    }
    @Test func aYesToAShortcut() async {
        let (_, ran, log) = await shortcut("Pay the rent", "Run Pay the rent") { await $0.answer(true) }; #expect(ran == ["Pay the rent"]); #expect(log.contains(.pause(Pause(words: "Shall I run “Pay the rent”? It may pay something.", seconds: nil))))
        let (o, no, l) = await shortcut("Send my place", "Run Send my place") { await $0.answer(false) }; #expect(no.isEmpty && o == .done("Said.") && l.contains(.did("shortcut_run", false)))
        let (s, none, _) = await shortcut("Pay the rent", "Run Pay the rent") { await $0.stop() }; #expect(none.isEmpty); if case .stopped = s {} else { Issue.record("\(s)") }
    }
    /** An answer that comes in the very moment in which the question is asked, before anybody waits for it, counts like every other. The app gives one itself: a question that nobody can see gets a no. */
    @Test func anAnswerInTheSameMoment() async {
        func ask(_ name: String, _ args: JSONValue, _ answer: Bool) async -> (Outcome, MadeUpPhone) {
            let p = MadeUpPhone(calendar: [HandsTests().dentist]), wire = Script([.init(lines: claude(step: ("t1", name, args))), .init(lines: claude("Said."))]), d = desk(p, nap: { _ in try await Task.sleep(for: .milliseconds(300)) }); let t = Task { await d.order("Go on", brain: client("anthropic", wire)) { e in if case .pause = e { await d.answer(answer) } } }, end = Task { try await Task.sleep(for: .seconds(3)); await d.stop() }; let o = await t.value; end.cancel(); return (o, p)
        }
        let (o, p) = await ask("shortcut_run", ["name": "Pay the rent"], true); #expect(o == .done("Said."), "the yes was lost, and the question stood there for ever"); #expect(await p.shortcuts == ["Pay the rent"])
        let (q, r) = await ask("shortcut_run", ["name": "Pay the rent"], false); #expect(q == .done("Said."), "the no was lost"); #expect(await r.shortcuts.isEmpty)
        let both = MadeUpPhone(), d = desk(both, nap: { _ in }), e = await d.order("Go on", brain: client("anthropic", Script([.init(lines: claude(step: ("t1", "shortcut_run", ["name": "Pay the rent"]))), .init(lines: claude("Said."))]))) { e in if case .pause = e { await d.answer(false); await d.answer(true) } }; #expect(e == .done("Said.")); #expect(await both.shortcuts.isEmpty, "after a no nothing makes a yes of it")
        let (s, c) = await ask("calendar_delete", ["id": "E1"], false); #expect(s == .done("Said.")); #expect(await c.calendar.count == 1, "deleted after a no")
    }
    /** Two steps in one answer of an AI ask one right after the other, in the same place. A yes to the first is none to the second. */
    @Test func aYesIsOnlyForItsOwnQuestion() async {
        let p = MadeUpPhone(), wire = Script([.init(lines: chat(steps: [("t1", "shortcut_run", #"{"name": "Pay the rent"}"#), ("t2", "shortcut_run", #"{"name": "Pay the gardener"}"#)])), .init(lines: chat("Said."))]), d = desk(p, nap: { _ in }), log = Log()
        let first = "Shall I run “Pay the rent”? It may pay something.", o = await d.order("Go on", brain: client("other", wire)) { e in await log.add(e); if case .pause(let q) = e { await d.answer(true, to: first); if q.words != first { Task { try? await Task.sleep(for: .milliseconds(50)); await d.answer(true, to: first); await d.answer(false, to: q.words) } } } }
        #expect(o == .done("Said.")); #expect(await p.shortcuts == ["Pay the rent"]); #expect(await log.events.filter { if case .pause = $0 { true } else { false } }.count == 2)
    }
    @Test func theSecondTapOfADoubleTap() {
        var s = Standing(); #expect(s.counts(true, at: 5)); s.asks("Run A?", at: 10); #expect(!s.counts(true, to: "Run A?", at: 10.2)); #expect(s.counts(false, to: "Run A?", at: 10.01), "a no counts at once"); #expect(s.counts(true, to: "Run A?", at: 11))
        s.asks("Run B?", at: 11.05); #expect(!s.counts(true, to: "Run B?", at: 11.2), "the second tap"); #expect(!s.counts(true, to: "Run A?", at: 13), "the button of the question before"); #expect(!s.counts(false, to: "Run A?", at: 13)); #expect(s.counts(true, to: "Run B?", at: 11.8))
        s.asks("Run B?", at: 12); #expect(!s.counts(true, to: "Run B?", at: 12.1), "the same words, asked again"); #expect(!s.counts(true, at: 13.9 - 1.5), "said one and a half seconds ago"); #expect(s.counts(true, at: 14.5 - 1.5))
    }
    @Test func silenceIsNoYes() async { let (_, ran, _) = await shortcut("Pay the rent", "Run Pay the rent") { d in try? await Task.sleep(for: .milliseconds(400)); await d.stop() }; #expect(ran.isEmpty, "the made-up clock lets three seconds pass at once; a question must not use it") }
    @Test func whatIsAYes() {
        for t in ["Yes", "yes, please", "Ja!", "OK", "Nova, yes", "হ্যাঁ", "はい"] { #expect(Words.answer(t, name: "Nova") == true, "\(t)") }; for t in ["No", "no thanks", "Nein", "нет"] { #expect(Words.answer(t, name: "Nova") == false, "\(t)") }; for t in ["", "yes but change the text", "What is the time?", "yesterday", "no idea what this is", "stop"] { #expect(Words.answer(t, name: "Nova") == nil, "\(t)") }
    }
}
