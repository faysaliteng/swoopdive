import AppIntents
import SwoopCore

/** SwoopDive for Siri, the Shortcuts app, Spotlight and the Action button. */
struct AskIntent: AppIntent {
    static let title: LocalizedStringResource = "Ask SwoopDive"; static let description = IntentDescription("Gives SwoopDive an order and returns its answer.")
    static let supportedModes: IntentModes = [.background, .foreground(.dynamic)]
    @Parameter(title: "Order", requestValueDialog: "What shall I do?") var order: String
    static var parameterSummary: some ParameterSummary { Summary("Ask SwoopDive \(\.$order)") }
    @MainActor func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
        Front.shared.forward = { try await self.continueInForeground(alwaysConfirm: false) }; defer { Front.shared.forward = nil }
        let a = await Model.shared.order(order, aloud: false); // Siri reads the answer
        return .result(value: a, dialog: "\(a)")
    }
}
struct TalkIntent: AppIntent {
    static let title: LocalizedStringResource = "Talk to SwoopDive"; static let description = IntentDescription("Opens SwoopDive and listens."); static let supportedModes: IntentModes = .foreground(.immediate)
    @MainActor func perform() async throws -> some IntentResult { await Model.shared.talk(); return .result() }
}
struct StopIntent: AppIntent {
    static let title: LocalizedStringResource = "Stop SwoopDive"; static let description = IntentDescription("Ends everything at once: the work, the voice and the microphone."); static let supportedModes: IntentModes = .background
    @MainActor func perform() async throws -> some IntentResult { Model.shared.stop(); Model.shared.hush(); return .result() }
}
struct SwoopShortcuts: AppShortcutsProvider {
    static let shortcutTileColor: ShortcutTileColor = .navy
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: TalkIntent(), phrases: ["Talk to \(.applicationName)", "Start \(.applicationName)"], shortTitle: "Talk", systemImageName: "waveform")
        AppShortcut(intent: AskIntent(), phrases: ["Ask \(.applicationName)", "Tell \(.applicationName) something"], shortTitle: "Ask", systemImageName: "text.bubble")
        AppShortcut(intent: StopIntent(), phrases: ["Stop \(.applicationName)"], shortTitle: "Stop", systemImageName: "stop.fill")
    }
}
