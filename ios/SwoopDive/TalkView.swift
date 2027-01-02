import ContactsUI
import SwiftUI
import SwoopCore

struct TalkView: View {
    @Environment(Model.self) private var model; @State private var text = ""; @State private var page: Page?; @State private var shown = 60; @State private var report: Line?; @State private var browser = Browser.shared; @FocusState private var typing: Bool
    enum Page: String, Identifiable { case settings, talks, service; var id: String { rawValue } }
    private var busy: Bool { model.works }
    private var writing: Bool { busy && model.state != .speaking }

    var body: some View {
        @Bindable var model = model
        ZStack { Ground(); VStack(spacing: 0) { head; AI(demo: model.demo); talk; foot } }
            .alert("To talk with me I need the microphone", isPresented: $model.needsMicrophone) { Button("Open Settings", action: openSettings); Button("Type instead", role: .cancel) { typing = true } } message: { Text("The iPhone does not let me hear you yet. You can change that in its settings. Everything else works by typing, too.") }
            .sheet(item: $page) { p in Group { switch p { case .settings: SettingsView(); case .talks: TalksView(); case .service: NavigationStack { ServiceView(done: { page = nil }) } } }.environment(model).tint(Ink.sea).preferredColorScheme(.dark).presentationBackground(.ultraThinMaterial) }
            .fullScreenCover(isPresented: .init(get: { browser.shown }, set: { browser.shown = $0 })) { BrowserView().tint(Ink.sea).preferredColorScheme(.dark) }
            .sheet(item: $report) { l in ReportView(report: ReportView.of(l, in: model.chat)).tint(Ink.sea).preferredColorScheme(.dark).presentationBackground(.ultraThinMaterial) }
            .alert("Load Apple's files for hearing \(model.needsFiles ?? "")?", isPresented: .init(get: { model.needsFiles != nil }, set: { if !$0 { model.needsFiles = nil } })) { Button("Load") { Task { await model.talk(load: true) } }; Button("Not now", role: .cancel) {} } message: { Text("They turn your voice into words on this iPhone. They are loaded from Apple once and can take about 400 MB, so best over Wi-Fi. Until then you can type.") }
            .alert("May your words go to \(model.asksConsent?.who ?? "")?", isPresented: .init(get: { model.asksConsent != nil }, set: { if !$0, model.asksConsent != nil { model.agree(false) } })) {
                Button("Agree") { model.agree(true) }; Button("Not now", role: .cancel) { model.agree(false) }
            } message: { Text(Services.question(model.asksConsent?.who ?? "", note: model.service.note)) }
    }

    private func openSettings() { if let u = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(u) } }

    private var head: some View {
        HStack(spacing: 10) {
            Sign(size: 34); Text(model.settings.name).font(.headline).foregroundStyle(Ink.ink).lineLimit(1).minimumScaleFactor(0.5).accessibilityIdentifier("called"); Spacer()
            icon("globe", "Browser") { Browser.shared.open() }; icon("square.and.pencil", "New talk") { model.new() }; icon("clock", "Talks") { page = .talks }; icon("gearshape", "Settings") { page = .settings }
        }.padding(.horizontal, 16).padding(.vertical, 8)
    }
    private func icon(_ n: String, _ l: String, _ go: @escaping () -> Void) -> some View { Button(action: go) { Image(systemName: n).font(.body.weight(.medium)).foregroundStyle(Ink.soft).frame(width: 44, height: 44) }.accessibilityLabel(l) }

    private var lines: ArraySlice<Line> { model.chat.lines.suffix(shown) }
    private var talk: some View {
        ScrollViewReader { r in
            ScrollView {
                VStack(alignment: .leading, spacing: 14) { // not a lazy one: that guesses the height of answers which were never drawn, and on iOS 26 a talk then opened up to 1032 points above its end, or 590 below it. So only the last ones are drawn, and the others when they are wanted
                    if let first = lines.first, lines.count < model.chat.lines.count { Button("Show earlier") { shown += 60; Task { r.scrollTo(first.id, anchor: .top) } }.buttonStyle(Quiet()).accessibilityIdentifier("earlier") }
                    if model.chat.lines.isEmpty { Empty(say: { t in Task { await model.order(t) } }, service: { page = .service }) }
                    ForEach(lines) { l in Bubble(line: l, report: l.mine || l.text.isEmpty || writing && l.id == model.chat.lines.last?.id ? nil : { report = l }) }
                    if let n = model.notice { Text(n).font(.subheadline).foregroundStyle(Ink.ask).padding(14).frame(maxWidth: .infinity, alignment: .leading).pane(16).accessibilityIdentifier("notice") }
                    if let n = model.unshared { VStack(alignment: .leading, spacing: 8) { Text("Share one more contact with SwoopDive, and say it again:").font(.subheadline).foregroundStyle(Ink.soft); ContactAccessButton(queryString: n) { _ in model.unshared = nil } }.padding(14).frame(maxWidth: .infinity, alignment: .leading).pane(16).accessibilityIdentifier("share-contact") }
                    if model.missing != nil, !model.chat.lines.isEmpty || model.notice != nil { Button("Choose an AI") { page = .service }.buttonStyle(Quiet()) }
                    Color.clear.frame(height: 1).id("end")
                }.padding(16)
            }.scrollDismissesKeyboard(.interactively).scrollBounceBehavior(.always).simultaneousGesture(TapGesture().onEnded { typing = false }, including: typing ? .all : .subviews) /* a talk that fits on the page could not be pulled, and the keyboard stayed for good; a touch beside the field puts it away too */.onChange(of: model.chat.lines.last?.text) { r.scrollTo("end", anchor: .bottom) }.onChange(of: model.notice) { r.scrollTo("end", anchor: .bottom) }.onChange(of: model.unshared) { r.scrollTo("end", anchor: .bottom) }
            // Each talk has a page of its own that begins at its end, an empty one at its top. Who stands at the end stays there when the keyboard comes: without this it pushed the last 250 to 600 points out of sight, and with Apple's own anchor for it still up to 584.
            .defaultScrollAnchor(model.chat.lines.isEmpty ? .top : .bottom, for: .initialOffset)
            .onScrollGeometryChange(for: Room.self) { Room(high: $0.containerSize.height, all: $0.contentSize.height, at: $0.contentOffset.y, left: $0.contentSize.height + $0.contentInsets.bottom - $0.contentOffset.y - $0.containerSize.height) } action: { old, new in if new.high != old.high, old.left < 60, !new.wentUp(from: old), !model.chat.lines.isEmpty { r.scrollTo("end", anchor: .bottom) } }
            .id(model.chat.id).onChange(of: model.chat.id) { shown = 60 }
        }
    }

    private var foot: some View {
        VStack(spacing: 12) {
            if case .pausing(let w) = model.state { HStack(spacing: 10) { ScrollView { Text(w).font(.subheadline.weight(.medium)).foregroundStyle(Ink.ask).frame(maxWidth: .infinity, alignment: .leading).accessibilityIdentifier("pause") }.frame(maxHeight: 180).fixedSize(horizontal: false, vertical: true) /* never cut: on the small screen of an iPhone Duo it ended in the middle of the name of what is deleted */; Button("Do it now") { model.hurry(w) }.buttonStyle(Quiet()) }.padding(12).pane(18) }
            else if case .asking(let w) = model.state {
                VStack(alignment: .leading, spacing: 10) { ScrollView { Text(w).font(.subheadline.weight(.medium)).foregroundStyle(Ink.ask).frame(maxWidth: .infinity, alignment: .leading).accessibilityIdentifier("question") }.frame(maxHeight: 180).fixedSize(horizontal: false, vertical: true); HStack { Button("No") { model.answer(false, to: w) }.buttonStyle(Quiet()).accessibilityIdentifier("no"); Spacer(); Button("Yes") { model.answer(true, to: w) }.buttonStyle(Quiet()).accessibilityIdentifier("yes") } }.padding(12).pane(18)
            } else if let s = status { Text(s).font(.subheadline).foregroundStyle(Ink.soft).lineLimit(2).frame(maxWidth: .infinity, alignment: .leading).contentTransition(.opacity).accessibilityIdentifier("status") }
            if model.demo, !busy, !model.chat.lines.isEmpty { ScrollView(.horizontal, showsIndicators: false) { HStack { ForEach(Demo.orders, id: \.self) { o in Button(o) { Task { await model.order(o) } }.buttonStyle(Quiet()).fixedSize() } } }.accessibilityIdentifier("demo-orders") }
            HStack(alignment: .bottom, spacing: 10) {
                TextField("", text: $text, prompt: Text("Say it or type it").foregroundStyle(Ink.soft.opacity(0.75)), axis: .vertical).lineLimit(1...5).foregroundStyle(Ink.ink).focused($typing).submitLabel(.send).padding(.horizontal, 16).padding(.vertical, 13).pane(24, fill: Ink.field).accessibilityIdentifier("order").onChange(of: text) { if text.hasSuffix("\n") { text.removeLast(); send() } }
                if busy { round("stop.fill", "Stop", Ink.bad) { model.stop() } }
                if !written || model.talking { Button { typing = false; model.toggle() } label: { ZStack { Sign(size: 50, level: model.hears ? model.level : 0); if model.hears { Circle().strokeBorder(Ink.good, lineWidth: 3).frame(width: 56, height: 56) } }.frame(width: 56, height: 56) }.accessibilityLabel(model.talking ? "Stop listening" : "Talk").accessibilityIdentifier("round-talk") }
                if written { round("arrow.up", "Send", Ink.sea, send) } // also while it works or speaks: the new order takes the old one's place. It is always the last one: when it stopped speaking, the microphone once took its place under the finger
            }
        }.padding(.horizontal, 16).padding(.top, 8).padding(.bottom, 10)
    }
    private func round(_ n: String, _ l: String, _ c: Color, _ go: @escaping () -> Void) -> some View { Button(action: go) { Image(systemName: n).font(.headline).foregroundStyle(Ink.onSea).frame(width: 50, height: 50).background(c, in: .circle) }.accessibilityLabel(l).accessibilityIdentifier("round-\(l.lowercased())").padding(.bottom, 3) }
    private var written: Bool { !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
    private func send() { let t = text; text = ""; Task { await model.order(t) } }
    private var status: String? { switch model.state { case .resting: nil; case .waking: "One moment."; case .listening: model.hearing.isEmpty ? "I am listening." : model.hearing; case .thinking: "One moment."; case .doing(let w): w; case .speaking: "Say “stop” or my name to interrupt."; case .pausing(let w), .asking(let w): w } }
}

/** It always stands above the talk, also for VoiceOver: who is speaking here, and that it can be wrong. */
struct AI: View {
    static let words = "You are talking to an AI. It can be wrong: check what matters."
    var demo = false
    var body: some View { Text(demo ? Demo.line : Self.words).font(.caption).foregroundStyle(Ink.soft).multilineTextAlignment(.center).frame(maxWidth: .infinity).padding(.horizontal, 16).padding(.bottom, 6).accessibilityIdentifier("ai-line") }
}

struct Bubble: View {
    let line: Line; var report: (() -> Void)?
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            words
            if let report { Menu { Button("Copy", systemImage: "doc.on.doc") { UIPasteboard.general.string = line.text }; Button("Report this answer", systemImage: "flag", action: report) } label: { Image(systemName: "ellipsis").font(.footnote.weight(.semibold)).foregroundStyle(Ink.soft).frame(width: 44, height: 44) }.accessibilityLabel("More about this answer").accessibilityIdentifier("answer-more") }
        }
    }
    private var words: some View {
        Text((try? AttributedString(markdown: line.text, options: .init(interpretedSyntax: .inlineOnlyPreservingWhitespace))) ?? AttributedString(line.text)).font(.body).foregroundStyle(line.mine ? Ink.onSea : Ink.ink).textSelection(.enabled).padding(.horizontal, 16).padding(.vertical, 11)
            .background { if line.mine { RoundedRectangle(cornerRadius: 20).fill(Ink.go) } }.modifier(Maybe(on: !line.mine)).frame(maxWidth: .infinity, alignment: line.mine ? .trailing : .leading).padding(line.mine ? .leading : .trailing, 34).accessibilityIdentifier(line.mine ? "mine" : "answer")
    }
    struct Maybe: ViewModifier { let on: Bool; func body(content: Content) -> some View { if on { content.pane(20) } else { content } } }
}

/** What can be said, before anything was; and plainly what an app cannot do on an iPhone. */
/** How high the page of a talk is, and how far it is above its end. */
private struct Room: Equatable {
    var high, all, at, left: CGFloat
    /** SwiftUI can tell of a reader who went further up only together with the keyboard that came after it. Whoever went up does not want the end. */
    func wentUp(from old: Room) -> Bool { all >= old.all - 1 && at < old.at - max(0, high - old.high) - 20 }
}
struct Empty: View {
    @Environment(Model.self) private var model; let say: (String) -> Void, service: () -> Void
    private let ideas = ["What is on today?", "Remind me at eight this evening to water the plants", "Write a message that I am ten minutes late", "Remember that I drink my coffee black"]
    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            if let m = model.missing { Text("I need an AI to think with").font(.title3.weight(.semibold)).foregroundStyle(Ink.ink); Text(m).font(.subheadline).foregroundStyle(Ink.soft); Button("Choose an AI", action: service).buttonStyle(Go()).accessibilityIdentifier("choose"); Text("Plain orders I do without one, and nothing leaves this iPhone for them:").font(.subheadline).foregroundStyle(Ink.soft); ForEach(Plain.ideas, id: \.self) { i in Button { say(i) } label: { Text(i).multilineTextAlignment(.leading).frame(maxWidth: .infinity, alignment: .leading).padding(.vertical, 12) }.buttonStyle(Quiet()) }; Button("Try the demo, without an AI") { model.change { $0.service = Demo.id } }.buttonStyle(Quiet()).accessibilityIdentifier("try-demo") }
            else { Text("What shall I do?").font(.title3.weight(.semibold)).foregroundStyle(Ink.ink); ForEach(model.demo ? Demo.orders : ideas, id: \.self) { i in Button { say(i) } label: { Text(i).multilineTextAlignment(.leading).frame(maxWidth: .infinity, alignment: .leading).padding(.vertical, 12) }.buttonStyle(Quiet()) } }
            Text(Limits.short).font(.footnote).foregroundStyle(Ink.soft)
        }.padding(.top, 24)
    }
}

enum Limits {
    static let short = "On an iPhone no app may tap or type in other apps. I can open them, and I can work on websites in my own browser. Messages and mails wait for you to press Send."
    static let all = [
        "I cannot tap, type or read in other apps. Apple allows that to no app. I can open them and run your own shortcuts.",
        "On websites I read, press and write only in my own browser, and by script, not with a finger. Some pages do not accept that; then I give the page to you.",
        "A message or mail is never sent by me alone: I write it, you press Send.",
        "A call begins after you confirm it once more.",
        "Before a website sends something, or I accept or delete something there, I show you what it is and wait for your yes.",
        "I never press the button that pays, and I never fill in passwords, cards or codes. That part is yours.",
        "I hear you only while the microphone is on here. When SwoopDive is closed, say “Hey Siri, talk to SwoopDive”.",
        "Opening an app works for the apps I know by name. For others, make a shortcut that opens it.",
        "I am a program, not a person, and the AI behind me can be wrong. Look at what matters before you rely on it.",
    ]
}
