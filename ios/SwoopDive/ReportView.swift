import SwiftUI
import SwoopCore

/** "Report this answer": the person sees every word that goes out, can change it, and presses Send, or not. */
struct ReportView: View {
    @Environment(\.dismiss) private var dismiss; @State var report: Report; @State private var said: String?; @State private var arrived: String?; @State private var sending = false
    /** The order and its answer, as they stand in the talk. */
    static func of(_ line: Line, in chat: Chat) -> Report { let i = chat.lines.firstIndex { $0.id == line.id } ?? 0; return Report(order: chat.lines[..<i].last(where: \.mine)?.text ?? "", answer: line.text, version: Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "", system: UIDevice.current.systemVersion) }
    private var to: URL {
        #if DEBUG
        if let t = ProcessInfo.processInfo.environment["SWOOP_REPORT"], let u = URL(string: t) { return u } // the tests never ask the real server
        #endif
        return Report.address
    }
    var body: some View {
        NavigationStack {
            Form {
                if let a = arrived { Section { Text("Thank you. Your report has arrived.").font(.headline); LabeledContent("Its number", value: a).textSelection(.enabled).accessibilityIdentifier("report-number") } footer: { Text("If you write to us about it, name this number.").foregroundStyle(Ink.soft) }.listRowBackground(Ink.card) } else {
                    Section { TextEditor(text: $report.text).frame(minHeight: 220).accessibilityLabel("The report").accessibilityIdentifier("report") } header: { Text("This goes to Akron Logic") } footer: { Text("\(report.text.utf16.count) of at most \(Report.MOST) letters. Take out what you do not want to send, or write what was wrong.").foregroundStyle(Ink.soft) }.listRowBackground(Ink.card)
                    Section { Text(report.also).font(.subheadline); Text("Nothing else: no name, no account, no number of your iPhone. The report is deleted after 90 days.").font(.subheadline) }.listRowBackground(Ink.card)
                    Section { Button(sending ? "Sending…" : "Send") { send() }.disabled(sending || !report.ready).accessibilityIdentifier("report-send"); if let s = said { Text(s).font(.subheadline).foregroundStyle(Ink.bad).accessibilityIdentifier("report-wrong") } }.listRowBackground(Ink.card)
                }
            }.scrollContentBackground(.hidden).background(Ground().opacity(0.9)).foregroundStyle(Ink.ink).navigationTitle("Report this answer").navigationBarTitleDisplayMode(.inline).toolbar { ToolbarItem(placement: .cancellationAction) { Button(arrived == nil ? "Do not send" : "Close") { dismiss() } } }
        }
    }
    private func send() { sending = true; said = nil; Task { do { arrived = try await report.send(to: to) } catch { said = error.localizedDescription }; sending = false } }
}
