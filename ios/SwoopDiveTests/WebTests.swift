import Foundation
import SwoopCore
import Testing
import WebKit
@testable import SwoopDive

/** The browser inside the app, without any page from outside. */
@Suite(.serialized, .timeLimit(.minutes(2))) @MainActor struct BrowserTests {
    /** A method of these protocols with a slightly wrong name is never called, and nobody notices. */
    @Test func appleFindsOurAnswers() {
        let t = Browser().new(); for s in ["webView:decidePolicyForNavigationAction:decisionHandler:", "webView:decidePolicyForNavigationResponse:decisionHandler:", "webView:didStartProvisionalNavigation:", "webView:didFinishNavigation:", "webView:didFailNavigation:withError:", "webView:didFailProvisionalNavigation:withError:", "webViewWebContentProcessDidTerminate:", "webView:createWebViewWithConfiguration:forNavigationAction:windowFeatures:", "webViewDidClose:", "webView:runJavaScriptAlertPanelWithMessage:initiatedByFrame:completionHandler:", "webView:runJavaScriptConfirmPanelWithMessage:initiatedByFrame:completionHandler:", "webView:runJavaScriptTextInputPanelWithPrompt:defaultText:initiatedByFrame:completionHandler:", "webView:requestMediaCapturePermissionForOrigin:initiatedByFrame:type:decisionHandler:", "webView:navigationAction:didBecomeDownload:", "webView:navigationResponse:didBecomeDownload:", "download:decideDestinationUsingResponse:suggestedFilename:completionHandler:", "downloadDidFinish:", "download:didFailWithError:resumeData:"] { #expect(t.responds(to: Selector(s)), "\(s)") }
        #expect(!t.responds(to: Selector(("webView:didReceiveAuthenticationChallenge:completionHandler:"))), "who answers this can let a broken certificate through; without it WebKit refuses it")
    }
    /** Several questions at once: one after the other, and each gets its own answer. */
    @Test func oneQuestionAfterTheOther() async {
        let b = Browser(); async let x = b.ask(.init(title: "1", text: "", yes: "OK")); for _ in 0..<50 where b.question?.title != "1" { try? await Task.sleep(for: .milliseconds(10)) }; async let y = b.ask(.init(title: "2", text: "", yes: "OK", field: "")); try? await Task.sleep(for: .milliseconds(50)); #expect(b.question?.title == "1")
        b.answer(nil); for _ in 0..<50 where b.question?.title != "2" { try? await Task.sleep(for: .milliseconds(10)) }; #expect(b.question?.title == "2"); b.answer("typed"); #expect(await x == nil); #expect(await y == "typed"); #expect(b.question == nil)
    }
    @Test func pagesComeAndGo() async {
        let b = Browser(); b.open(); #expect(b.tabs.count == 1 && b.shown); let one = b.tab!, two = b.new(); #expect(b.tab === two); b.show(one); #expect(b.tab === one); b.close(one); #expect(b.tabs.count == 1 && b.tab === two); b.close(two); #expect(b.tabs.count == 1 && b.tab !== two, "never without a page"); await b.clear(); #expect(b.tabs.isEmpty)
    }
    /** A page that was asked for is waited for from the first moment, also while Apple's web view does not say yet that it loads: otherwise an empty page is read, and "there is nothing here" is said of a page that is only on its way. */
    @Test func anAskedForPageIsOnItsWay() async {
        let b = Browser(), t = b.new(); #expect(!t.busy); t.go(URL(string: "http://127.0.0.1:9/")!); #expect(t.busy); let t0 = ContinuousClock.now; while t.busy, .now - t0 < .seconds(25) { try? await Task.sleep(for: .milliseconds(20)) }; #expect(!t.busy); #expect(b.said != nil, "nobody listens there, and that is said"); print("WEB: a page that is not there was given up after \(ContinuousClock.now - t0)"); await b.clear()
    }
}
