import AlarmKit
import AVFoundation
import Contacts
import EventKit
import SwiftUI
import SwoopCore

/** What SwoopDive works with. iOS asks for each of it by itself, one after the other, the microphone first. */
enum Door: String, CaseIterable, Identifiable {
    case microphone, calendar, reminders, contacts, alarms, camera
    var id: String { rawValue }
    /** If Apple objects to six questions at the start: `true` leaves only the microphone here, and everything else is asked for when an order first needs it. */
    private static let onlyTheMicrophone = false
    static var first: [Door] {
        #if DEBUG
        if ProcessInfo.processInfo.environment["SWOOP_DOORS"] == "microphone" { return [.microphone] }
        #endif
        return onlyTheMicrophone ? [.microphone] : allCases
    }
    var title: String { switch self { case .microphone: "Microphone"; case .calendar: "Calendar"; case .reminders: "Reminders"; case .contacts: "Contacts"; case .alarms: "Alarms"; case .camera: "Camera" } }
    var sign: String { switch self { case .microphone: "mic"; case .calendar: "calendar"; case .reminders: "checklist"; case .contacts: "person.crop.circle"; case .alarms: "alarm"; case .camera: "camera" } }
    var why: String {
        switch self {
        case .microphone: "To hear you. Your voice becomes words on this iPhone and is not kept."
        case .calendar: "To read, add and change events when you ask."
        case .reminders: "To read, add and tick off reminders when you ask."
        case .contacts: "To find the number or address of a person you name."
        case .alarms: "To set an alarm or a timer when you ask."
        case .camera: "To take one photo when you ask me to look at something."
        }
    }
    /** Shows Apple's question, if it was not answered before. A no stops nothing. */
    func ask() async {
        switch self {
        case .microphone: _ = await AVAudioApplication.requestRecordPermission()
        case .calendar: _ = try? await EKEventStore().requestFullAccessToEvents()
        case .reminders: _ = try? await EKEventStore().requestFullAccessToReminders()
        case .contacts: _ = try? await CNContactStore().requestAccess(for: .contacts)
        case .alarms: _ = try? await AlarmManager.shared.requestAuthorization()
        case .camera: _ = await AVCaptureDevice.requestAccess(for: .video)
        }
    }
}

/** The second page of the first start. One button, and it leads through all questions; then the app opens, whatever was answered. */
struct DoorsView: View {
    @Environment(Model.self) private var model; @State private var now: Door?
    var body: some View {
        ZStack { Ground()
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    Text("What I work with").font(.title2.weight(.semibold)).accessibilityAddTraits(.isHeader)
                    Text(Door.first.count == 1 ? "The iPhone now asks you about it. It is your choice, and you can change it later in Settings." : "The iPhone now asks you about each of these, one after the other. Each one is your choice, and you can change it later in Settings.").foregroundStyle(Ink.soft)
                    ForEach(Door.first) { d in
                        HStack(alignment: .top, spacing: 14) { Image(systemName: d.sign).font(.title3).foregroundStyle(Ink.sea).frame(width: 30).accessibilityHidden(true); VStack(alignment: .leading, spacing: 2) { Text(d.title).font(.headline); Text(d.why).font(.subheadline).foregroundStyle(Ink.soft) } }
                            .padding(12).frame(maxWidth: .infinity, alignment: .leading).pane(16, fill: now == d ? Ink.line : .clear).accessibilityElement(children: .combine).accessibilityIdentifier("door-\(d.id)")
                    }
                }.padding(24).frame(maxWidth: 560).foregroundStyle(Ink.ink)
            }.frame(maxWidth: .infinity).safeAreaInset(edge: .bottom) { Button("Continue", action: go).buttonStyle(Go()).disabled(now != nil).accessibilityIdentifier("continue").padding(.vertical, 14).frame(maxWidth: .infinity).background(.ultraThinMaterial) } // always to be seen, also with the biggest letters
        }
    }
    private func go() { guard now == nil else { return }; Task { for d in Door.first { withAnimation { now = d }; await d.ask() }; withAnimation { model.asked() } } }
}
