import Foundation
import Observation
import SwoopCore
import UIKit
import WebKit

/** SwoopDive's own browser, with Apple's web engine. By hand it works without any AI. */
@MainActor @Observable final class Browser {
    static let shared = Browser()
    private(set) var tabs: [Tab] = []; private(set) var at = 0
    /** Whether its page is in front. */
    var shown = false
    /** One question at a time, and the person answers it. */
    struct Question: Identifiable { let id = UUID(); let title, text, yes: String; var no: String? = "No"; var field: String? }
    private(set) var question: Question?
    /** One sentence about what was not done, or went wrong. */
    var said: String?
    /** What SwoopDive has answered at the end of an order that it did here. */
    var told: String?
    /** How often a finger was on one of the pages. */
    @ObservationIgnored fileprivate(set) var touches = 0
    @ObservationIgnored private var waiting: [(Question, CheckedContinuation<String?, Never>)] = []
    var tab: Tab? { tabs.indices.contains(at) ? tabs[at] : nil }
    static var tests: Bool {
        #if DEBUG
        ProcessInfo.processInfo.environment["SWOOP_WEB"] == "127.0.0.1" // the tests have their pages on this machine
        #else
        false
        #endif
    }

    /** → the words that were typed ("" for a plain yes), or nil for a no. */
    func ask(_ q: Question) async -> String? { await withCheckedContinuation { c in waiting.append((q, c)); if question == nil { question = q } } }
    func answer(_ t: String?) { guard !waiting.isEmpty else { question = nil; return }; let (_, c) = waiting.removeFirst(); question = nil; c.resume(returning: t); if let n = waiting.first { Task { question = n.0 } } } // the next one only when this one is off the screen

    /** "Your turn": what the person should do on the page. Until they say so nothing of it is read. */
    private(set) var turn: String?; @ObservationIgnored private var turned: CheckedContinuation<Bool, Never>?
    func give(_ why: String) async -> Bool {
        giveBack(false); open(); return await withTaskCancellationHandler { await withCheckedContinuation { c in if Task.isCancelled { c.resume(returning: false) } else { turned = c; turn = why } } } onCancel: { Task { @MainActor in self.giveBack(false) } }
    }
    func giveBack(_ done: Bool) { turn = nil; let t = turned; turned = nil; t?.resume(returning: done) }

    @discardableResult func new(_ u: URL? = nil, with c: WKWebViewConfiguration? = nil) -> Tab { let t = Tab(self, c); tabs.append(t); at = tabs.count - 1; if let u { t.go(u) }; return t }
    func show(_ t: Tab) { if let i = tabs.firstIndex(where: { $0 === t }) { at = i } }
    func close(_ t: Tab) { guard let i = tabs.firstIndex(where: { $0 === t }) else { return }; t.end(); tabs.remove(at: i); if at >= i { at = max(0, at - 1) }; if tabs.isEmpty { new() } }
    /** What was typed into the line: an address, or words to look for. */
    func go(_ text: String) { said = nil; guard let u = Web.place(text) else { return }; (tab ?? new()).go(u) }
    func open() { if tabs.isEmpty { new() }; shown = true }
    /** Everything that websites have kept here: cookies, sign-ins, copies of pages. */
    func clear() async { tabs.forEach { $0.end() }; tabs = []; at = 0; said = nil; await WKWebsiteDataStore.default().removeData(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), modifiedSince: .distantPast) }
}

/** One page of the browser. */
@MainActor @Observable final class Tab: NSObject, Identifiable, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    struct Look: Equatable { var title = "", address = "", loading = false, done = 0.0, back = false, forward = false }
    private(set) var look = Look()
    var title: String { look.title }; var address: String { look.address }; var loading: Bool { look.loading }; var done: Double { look.done }; var back: Bool { look.back }; var forward: Bool { look.forward }
    @ObservationIgnored let view: WKWebView; @ObservationIgnored private weak var home: Browser?
    @ObservationIgnored private var watch: [NSKeyValueObservation] = []
    @ObservationIgnored private var downloads: [ObjectIdentifier: (WKDownload, URL)] = [:]
    @ObservationIgnored private var broke: [Date] = []
    var host: String { URL(string: address)?.host() ?? "" }
    var safe: Bool { address.hasPrefix("https:") }

    init(_ home: Browser, _ given: WKWebViewConfiguration? = nil) {
        let c = given ?? WKWebViewConfiguration(); if given == nil { c.mediaTypesRequiringUserActionForPlayback = .all; c.allowsInlineMediaPlayback = true; c.preferences.javaScriptCanOpenWindowsAutomatically = false; c.preferences.isFraudulentWebsiteWarningEnabled = true }
        view = WKWebView(frame: .zero, configuration: c); self.home = home; super.init(); view.navigationDelegate = self; view.uiDelegate = self; view.allowsBackForwardNavigationGestures = true; view.accessibilityIdentifier = "web"; view.addGestureRecognizer(Finger { [weak home] in home?.touches += 1 })
        watch = [view.observe(\.title) { [weak self] _, _ in Task { @MainActor in self?.see() } }, view.observe(\.url) { [weak self] _, _ in Task { @MainActor in self?.see() } }, view.observe(\.isLoading) { [weak self] _, _ in Task { @MainActor in self?.see() } }, view.observe(\.estimatedProgress) { [weak self] _, _ in Task { @MainActor in self?.see() } }, view.observe(\.canGoBack) { [weak self] _, _ in Task { @MainActor in self?.see() } }, view.observe(\.canGoForward) { [weak self] _, _ in Task { @MainActor in self?.see() } }]
    }
    private func see() { if let l = left, view.url != l { left = nil; if !view.isLoading { coming = nil } }; let n = Look(title: view.title ?? "", address: view.url?.absoluteString ?? look.address, loading: view.isLoading, done: view.estimatedProgress, back: view.canGoBack, forward: view.canGoForward); if n != look { look = n } }
    /** A page was asked for, and Apple's web view does not say yet that it loads: for that the page's own process has to run first. Whoever looks in this moment sees an empty page, or the old one. Never longer than until `coming`. */
    @ObservationIgnored private var coming: ContinuousClock.Instant?
    /** It has begun to load and has neither come nor failed. Apple's web view says first that it no longer loads, and only a moment later why: whoever looks in between finds neither a page nor a reason. */
    @ObservationIgnored private var begun = false
    var busy: Bool { view.isLoading || begun || coming.map { .now < $0 } ?? false }
    private func expects(_ s: Double = 20) { coming = .now + .seconds(s) }
    func go(_ u: URL) { look.address = u.absoluteString; expects(20); view.load(URLRequest(url: u)) }
    func goBack() { expects(3); left = view.url; view.goBack() }
    @ObservationIgnored private var left: URL? // many pages only swap their own content on the way back: then the address is another and nothing loads
    func end() { watch = []; view.stopLoading(); view.navigationDelegate = nil; view.uiDelegate = nil; for (d, f) in downloads.values { d.cancel(); try? FileManager.default.removeItem(at: f.deletingLastPathComponent()) }; downloads = [:]; view.removeFromSuperview() }

    // MARK: Where a page may go
    func webView(_ v: WKWebView, decidePolicyFor a: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let u = a.request.url else { return .cancel }; let inside = a.targetFrame.map { !$0.isMainFrame } ?? false; if !inside { coming = nil }
        switch Web.way(u, inside: inside, tests: Browser.tests) {
        case .here:
            func bare(_ u: URL?) -> String { u?.absoluteString.split(separator: "#", maxSplits: 1, omittingEmptySubsequences: false).first.map(String.init) ?? "" }
            if a.shouldPerformDownload { return .download }; if a.targetFrame?.isMainFrame == true, !u.absoluteString.contains("#") || bare(u) != bare(v.url) { expects() }; return .allow // a place on the same page loads nothing
        case .encrypted(let e): guard a.request.httpMethod ?? "GET" == "GET" else { home?.said = "This page wanted to send something without encryption. SwoopDive did not do it."; return .cancel }; if a.targetFrame == nil { home?.new(e) } else { expects(); v.load(URLRequest(url: e)) }; return .cancel
        case .no(let why): home?.said = why; return .cancel
        case .app:
            let who = host.isEmpty ? "This page" : host, name = Web.app(u); guard await home?.ask(.init(title: "Open \(name)?", text: "\(who) wants to open \(name): \(u.absoluteString.prefix(120))", yes: "Open")) != nil else { return .cancel }
            if await !UIApplication.shared.open(u) { home?.said = "This iPhone has no app for that." }; return .cancel
        }
    }
    func webView(_ v: WKWebView, decidePolicyFor r: WKNavigationResponse) async -> WKNavigationResponsePolicy {
        let kept = (r.response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Disposition")?.lowercased().hasPrefix("attachment") == true; return kept || !r.canShowMIMEType ? .download : .allow
    }
    func webView(_ v: WKWebView, didStartProvisionalNavigation n: WKNavigation?) { coming = nil; begun = true; home?.said = nil; see() }
    func webView(_ v: WKWebView, didCommit n: WKNavigation?) { begun = false; see() }
    func webView(_ v: WKWebView, didFinish n: WKNavigation?) { see() }
    func webView(_ v: WKWebView, didFail n: WKNavigation?, withError e: any Error) { failed(e) }
    func webView(_ v: WKWebView, didFailProvisionalNavigation n: WKNavigation?, withError e: any Error) { failed(e) }
    private func failed(_ e: any Error) { begun = false; see(); let h = ((e as NSError).userInfo[NSURLErrorFailingURLErrorKey] as? URL)?.host() ?? host; if let w = Web.why(e, host: h) { coming = nil; home?.said = w } } // no reason: we stopped it ourselves, and the encrypted page in its place is still on its way
    /** The engine of a page broke: the page is loaded again, but not without end. */
    func webViewWebContentProcessDidTerminate(_ v: WKWebView) { begun = false; broke = broke.filter { $0.timeIntervalSinceNow > -60 } + [Date()]; if broke.count < 3 { v.reload() } else { home?.said = "This page breaks again and again, so it was not loaded once more." } }

    // MARK: What a page asks for
    func webView(_ v: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures w: WKWindowFeatures) -> WKWebView? { let t = home?.new(with: c); if let u = a.request.url?.absoluteString, !u.isEmpty, u != "about:blank" { t?.expects() }; return t?.view }
    func webViewDidClose(_ v: WKWebView) { home?.close(self) }
    private func says(_ f: WKFrameInfo) -> String { f.securityOrigin.host.isEmpty ? "This page says" : "\(f.securityOrigin.host) says" }
    func webView(_ v: WKWebView, runJavaScriptAlertPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo) async { _ = await home?.ask(.init(title: says(f), text: String(m.prefix(600)), yes: "OK", no: nil)) }
    func webView(_ v: WKWebView, runJavaScriptConfirmPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo) async -> Bool { await home?.ask(.init(title: says(f), text: String(m.prefix(600)), yes: "OK", no: "Cancel")) != nil }
    func webView(_ v: WKWebView, runJavaScriptTextInputPanelWithPrompt m: String, defaultText d: String?, initiatedByFrame f: WKFrameInfo) async -> String? { await home?.ask(.init(title: says(f), text: String(m.prefix(600)), yes: "OK", no: "Cancel", field: d ?? "")) }
    func webView(_ v: WKWebView, decideMediaCapturePermissionsFor o: WKSecurityOrigin, initiatedBy f: WKFrameInfo, type: WKMediaCaptureType) async -> WKPermissionDecision { home?.said = "\(o.host) wanted the \(type == .microphone ? "microphone" : type == .camera ? "camera" : "camera and the microphone"). SwoopDive gives neither to websites."; return .deny }

    // MARK: Files: never by themselves
    func webView(_ v: WKWebView, navigationAction a: WKNavigationAction, didBecome d: WKDownload) { coming = nil; begun = false; d.delegate = self }
    func webView(_ v: WKWebView, navigationResponse r: WKNavigationResponse, didBecome d: WKDownload) { coming = nil; begun = false; d.delegate = self }
    func download(_ d: WKDownload, decideDestinationUsing r: URLResponse, suggestedFilename s: String) async -> URL? {
        let name = Web.name(s), from = (r.url?.scheme == "blob" ? nil : r.url?.host()) ?? host; if let no = Web.refused(name: name, type: r.mimeType ?? "") { home?.said = no; return nil }
        guard await home?.ask(.init(title: "Save “\(name)”?", text: "\(Web.size(r.expectedContentLength)), from \(from). You then choose where it is kept.", yes: "Save")) != nil else { return nil }
        let folder = FileManager.default.temporaryDirectory.appending(path: "downloads/\(UUID().uuidString)"); guard (try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)) != nil else { return nil }; let f = folder.appending(path: name); downloads[ObjectIdentifier(d)] = (d, f); return f
    }
    func downloadDidFinish(_ d: WKDownload) { guard let (_, f) = downloads.removeValue(forKey: ObjectIdentifier(d)) else { return }; Task { do { home?.said = try await Front.shared.save(f) ? "“\(f.lastPathComponent)” is saved." : "“\(f.lastPathComponent)” was not saved." } catch { home?.said = error.localizedDescription }; try? FileManager.default.removeItem(at: f.deletingLastPathComponent()) } }
    func download(_ d: WKDownload, didFailWithError e: any Error, resumeData: Data?) { guard let (_, f) = downloads.removeValue(forKey: ObjectIdentifier(d)) else { return }; try? FileManager.default.removeItem(at: f.deletingLastPathComponent()); home?.said = "“\(f.lastPathComponent)” could not be loaded." } // without an entry: the person said no, or it was refused
}

/** Notices a finger on the page and takes nothing away from it. What a script does is no finger. */
private final class Finger: UIGestureRecognizer {
    private let then: () -> Void
    init(_ then: @escaping () -> Void) { self.then = then; super.init(target: nil, action: nil); cancelsTouchesInView = false; delaysTouchesBegan = false; delaysTouchesEnded = false }
    override func touchesBegan(_ t: Set<UITouch>, with e: UIEvent) { then(); state = .failed }
    override func canPrevent(_ g: UIGestureRecognizer) -> Bool { false }; override func canBePrevented(by g: UIGestureRecognizer) -> Bool { false }
}
