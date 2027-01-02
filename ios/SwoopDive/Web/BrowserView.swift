import SwiftUI
import SwoopCore
import WebKit

/** The browser's page: a line for an address or words, the web page, and below it the way back. */
struct BrowserView: View {
    @Environment(Model.self) private var model
    @State private var browser = Browser.shared; @State private var text = ""; @State private var typed = ""; @FocusState private var typing: Bool
    var body: some View {
        ZStack { Ground(); VStack(spacing: 0) { head; if let t = browser.tab, t.loading { ProgressView(value: t.done).tint(Ink.sea).accessibilityLabel("Loading") }; if let s = browser.said { HStack(alignment: .top) { Text(s).font(.subheadline).foregroundStyle(Ink.ask).frame(maxWidth: .infinity, alignment: .leading).accessibilityIdentifier("web-said"); Button { browser.said = nil } label: { Image(systemName: "xmark").foregroundStyle(Ink.soft).frame(width: 44, height: 30) }.accessibilityLabel("Close this line") }.padding(.leading, 16).padding(.vertical, 8).background(Ink.card) }; page; if browser.turn != nil || model.works { work } else if let a = browser.told { answer(a) }; foot } }
            .alert(browser.question?.title ?? "", isPresented: .init(get: { browser.question != nil }, set: { if !$0, browser.question != nil { browser.answer(nil) } }), presenting: browser.question) { q in
                if q.field != nil { TextField("", text: $typed) }; Button(q.yes) { browser.answer(q.field == nil ? "" : typed) }; if let n = q.no { Button(n, role: .cancel) { browser.answer(nil) } }
            } message: { Text($0.text) }
            .onChange(of: browser.question?.id) { typed = browser.question?.field ?? "" }.onChange(of: browser.tab?.address, initial: true) { if !typing { text = shown } }.onChange(of: typing) { text = typing ? browser.tab?.address ?? "" : shown }.onAppear { if browser.tab?.address.isEmpty != false { typing = true } }
    }
    private var shown: String { guard let t = browser.tab else { return "" }; return t.host.isEmpty ? t.address == "about:blank" ? "" : t.address : t.host.replacingOccurrences(of: #"^www\."#, with: "", options: .regularExpression) }
    /** While an order is worked on here: what is being done or asked, and the stop. */
    private var work: some View {
        HStack(alignment: .center, spacing: 10) {
            if let w = browser.turn { Text("Your turn: \(w)").font(.subheadline.weight(.medium)).foregroundStyle(Ink.ask).frame(maxWidth: .infinity, alignment: .leading).accessibilityIdentifier("web-turn"); Button("Go on") { browser.giveBack(true) }.buttonStyle(Go()).accessibilityIdentifier("web-go-on") }
            else if case .asking(let q) = model.state { ScrollView { Text(q).font(.subheadline.weight(.medium)).foregroundStyle(Ink.ask).frame(maxWidth: .infinity, alignment: .leading).accessibilityIdentifier("question") }.frame(maxHeight: 180).fixedSize(horizontal: false, vertical: true); Button("No") { model.answer(false, to: q) }.buttonStyle(Quiet()).accessibilityIdentifier("no"); Button("Yes") { model.answer(true, to: q) }.buttonStyle(Quiet()).accessibilityIdentifier("yes") }
            else { Text("I am working on this page.").font(.subheadline).foregroundStyle(Ink.soft).frame(maxWidth: .infinity, alignment: .leading) }
            Button { model.stop() } label: { Image(systemName: "stop.fill").foregroundStyle(Ink.onSea).frame(width: 44, height: 44).background(Ink.ask, in: .circle) }.accessibilityLabel("Stop").accessibilityIdentifier("web-halt")
        }.padding(12).background(Ink.card)
    }
    /** The talk lies behind this page, so what was answered stands here as well. */
    private func answer(_ a: String) -> some View { HStack(alignment: .top) { ScrollView { Text(a).font(.subheadline).foregroundStyle(Ink.ink).frame(maxWidth: .infinity, alignment: .leading).accessibilityIdentifier("web-told") }.frame(maxHeight: 140).fixedSize(horizontal: false, vertical: true); Button { browser.told = nil } label: { Image(systemName: "xmark").foregroundStyle(Ink.soft).frame(width: 44, height: 44) }.accessibilityLabel("Close this answer") }.padding(.leading, 16).padding(.vertical, 6).background(Ink.card) }
    private var head: some View {
        HStack(spacing: 8) {
            HStack(spacing: 8) {
                if let t = browser.tab, !typing, !t.host.isEmpty { Image(systemName: t.safe ? "lock.fill" : "lock.open").font(.footnote).foregroundStyle(t.safe ? Ink.good : Ink.bad).accessibilityLabel(t.safe ? "Encrypted" : "Not encrypted") }
                TextField("", text: $text, prompt: Text("Address or search").foregroundStyle(Ink.soft.opacity(0.75))).foregroundStyle(Ink.ink).focused($typing).keyboardType(.webSearch).textInputAutocapitalization(.never).autocorrectionDisabled().submitLabel(.go).accessibilityIdentifier("web-address").onSubmit { let t = text; typing = false; browser.go(t) }
                if typing, !text.isEmpty { Button { text = "" } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(Ink.soft) }.accessibilityLabel("Empty the line") }
            }.padding(.horizontal, 14).frame(minHeight: 44).pane(22, fill: Ink.field)
            Button { typing = false; browser.shown = false } label: { Text("Close").font(.subheadline.weight(.medium)).foregroundStyle(Ink.ink).frame(minWidth: 44, minHeight: 44).contentShape(.rect) }.accessibilityIdentifier("web-close")
        }.padding(.horizontal, 12).padding(.vertical, 8)
    }
    @ViewBuilder private var page: some View { if let t = browser.tab { Shown(tab: t, all: browser.tabs).opacity(t.address.isEmpty ? 0 : 1).overlay { if t.address.isEmpty { Text("Type an address, or what you are looking for.").foregroundStyle(Ink.soft).padding(30) } } } else { Spacer() } }
    private var foot: some View {
        HStack {
            icon("chevron.backward", "Back", "web-back", browser.tab?.back == true) { browser.tab?.goBack() }; Spacer(); icon("chevron.forward", "Forward", "web-forward", browser.tab?.forward == true) { browser.tab?.view.goForward() }; Spacer()
            if browser.tab?.loading == true { icon("xmark", "Stop loading", "web-stop", true) { browser.tab?.view.stopLoading() } } else { icon("arrow.clockwise", "Load again", "web-again", browser.tab?.address.isEmpty == false) { browser.said = nil; browser.tab?.view.reload() } }; Spacer()
            if let u = browser.tab.flatMap({ URL(string: $0.address) }), u.host() != nil { ShareLink(item: u) { Image(systemName: "square.and.arrow.up").foregroundStyle(Ink.ink).frame(width: 44, height: 44) }.accessibilityLabel("Share this page") } else { icon("square.and.arrow.up", "Share this page", "web-share", false) {} }; Spacer()
            Menu {
                ForEach(browser.tabs) { t in Button { browser.show(t) } label: { if t === browser.tab { Label(name(t), systemImage: "checkmark") } else { Text(name(t)) } } }; Divider()
                Button("New page", systemImage: "plus") { browser.new(); typing = true }; if let t = browser.tab { Button("Close this page", systemImage: "xmark", role: .destructive) { browser.close(t) } }
            } label: { Text("\(browser.tabs.count)").font(.footnote.weight(.bold)).foregroundStyle(Ink.ink).frame(width: 26, height: 26).overlay { RoundedRectangle(cornerRadius: 7).strokeBorder(Ink.ink, lineWidth: 2) }.frame(width: 44, height: 44) }.accessibilityLabel("Open pages: \(browser.tabs.count)").accessibilityIdentifier("web-pages")
        }.padding(.horizontal, 20).padding(.vertical, 4)
    }
    private func name(_ t: Tab) -> String { t.title.isEmpty ? t.host.isEmpty ? "New page" : t.host : String(t.title.prefix(60)) }
    private func icon(_ n: String, _ l: String, _ id: String, _ on: Bool, _ go: @escaping () -> Void) -> some View { Button(action: go) { Image(systemName: n).font(.body.weight(.medium)).foregroundStyle(Ink.ink.opacity(on ? 1 : 0.35)).frame(width: 44, height: 44) }.disabled(!on).accessibilityLabel(l).accessibilityIdentifier(id) }
    /** The tab keeps its own web view, so that a page lives on while another one is shown. */
    /** One place that stays; all open pages lie in it, and only the chosen one is to be seen. When a page was taken out of the window and put back later, its links could no longer be reached by their names, which is how VoiceOver finds them under a finger. */
    struct Shown: UIViewRepresentable {
        let tab: Tab, all: [Tab]; func makeUIView(context: Context) -> UIView { UIView() }
        func updateUIView(_ v: UIView, context: Context) {
            for o in v.subviews where !all.contains(where: { $0.view === o }) { o.removeFromSuperview() }
            for w in all.map(\.view) { if w.superview !== v { w.frame = v.bounds; w.autoresizingMask = [.flexibleWidth, .flexibleHeight]; v.addSubview(w) }; w.isHidden = w !== tab.view }
        }
    }
}
