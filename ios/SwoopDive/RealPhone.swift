import AlarmKit
import Contacts
import EventKit
import MessageUI
import PhotosUI
import SwiftUI
import SwoopCore
import os
import UIKit

/** The real phone, only through Apple's official interfaces. Most permissions were asked for at the first start (StartPage.swift); what is still open is asked for when it is needed. */
actor RealPhone: Hands {
    struct No: LocalizedError { let words: String; init(_ w: String) { words = w }; var errorDescription: String? { words } }
    private let store = EKEventStore(); private var short: [String: String] = [:]; private var number = 0 // "E7" for the AI instead of Apple's long ids

    private func id(_ kind: String, _ long: String) -> String { if let s = short.first(where: { $0.value == long })?.key { return s }; number += 1; short["\(kind)\(number)"] = long; return "\(kind)\(number)" }
    /** Each of these asks another process of the iPhone. Once this store has its yes, only the iPhone's own answer is looked up, which takes no time; taken back in Settings, iOS ends the app. */
    private var mayDays = false, mayLists = false
    private func calendars() async throws { if mayDays, EKEventStore.authorizationStatus(for: .event) == .fullAccess { return }; let t = ContinuousClock.now; mayDays = (try? await store.requestFullAccessToEvents()) == true; Self.slow("the calendar's yes", t); guard mayDays else { throw No("SwoopDive may not use the calendar. The user can allow it in the iPhone's settings under SwoopDive.") } }
    private func lists() async throws { if mayLists, EKEventStore.authorizationStatus(for: .reminder) == .fullAccess { return }; let t = ContinuousClock.now; mayLists = (try? await store.requestFullAccessToReminders()) == true; Self.slow("the reminders' yes", t); guard mayLists else { throw No("SwoopDive may not use the reminders. The user can allow it in the iPhone's settings under SwoopDive.") } }

    /** In test builds: what made somebody wait for more than a second is written into the phone's log. */
    private static func slow(_ what: String, _ t: ContinuousClock.Instant) {
        #if DEBUG
        let d = (ContinuousClock.now - t) / .seconds(1); if d > 1 { Logger(subsystem: "com.swoopdive.app", category: "beat").notice("SCREEN-FREE: \(what, privacy: .public) took \(d, privacy: .public) s") }
        #endif
    }

    // MARK: Calendar. All days of a repeated entry have the same id at Apple, so the day belongs to ours.
    private func read(_ e: EKEvent) -> Happening { Happening(id: id("E", "\(e.calendarItemIdentifier)|\(Int(e.startDate.timeIntervalSinceReferenceDate))"), title: e.title ?? "", start: e.startDate, end: e.endDate, allDay: e.isAllDay, place: e.location ?? "", notes: e.notes ?? "") }
    private func event(_ id: String) -> EKEvent? {
        guard let p = short[id]?.split(separator: "|"), p.count == 2, let t = Double(p[1]) else { return nil }; let at = Date(timeIntervalSinceReferenceDate: t)
        return store.events(matching: store.predicateForEvents(withStart: at.addingTimeInterval(-1), end: at.addingTimeInterval(86400), calendars: nil)).first { $0.calendarItemIdentifier == p[0] && abs($0.startDate.timeIntervalSince(at)) < 1 }
    }
    func happenings(from: Date, to: Date) async throws -> [Happening] { try await calendars(); return store.events(matching: store.predicateForEvents(withStart: from, end: min(to, from.addingTimeInterval(4 * 365 * 86400)), calendars: nil)).map(read) }
    func add(_ h: Happening, alert: Int?) async throws -> Happening {
        try await calendars(); var t = ContinuousClock.now; let usual = store.defaultCalendarForNewEvents; Self.slow("the usual calendar", t); guard let c = usual else { throw No("There is no calendar that can be written to.") }
        let e = EKEvent(eventStore: store); e.calendar = c; e.title = h.title; e.startDate = h.start; e.endDate = h.end; e.isAllDay = h.allDay; if !h.place.isEmpty { e.location = h.place }; if !h.notes.isEmpty { e.notes = h.notes }; if let a = alert { e.addAlarm(EKAlarm(relativeOffset: Double(-a * 60))) }
        t = .now; try store.save(e, span: .thisEvent, commit: true); Self.slow("writing into the calendar", t); return read(e)
    }
    func happening(_ id: String) async throws -> Happening? { try await calendars(); return event(id).map(read) }
    func change(_ id: String, _ c: Change) async throws -> Happening {
        guard let e = event(id) else { throw No("The entry is not there any more.") }; if let t = c.title { e.title = t }; if let t = c.place { e.location = t }; if let t = c.notes { e.notes = t }; if let d = c.start { e.startDate = d }; if let d = c.end { e.endDate = d }
        try store.save(e, span: .thisEvent, commit: true); short[id] = nil; return read(e)
    }
    func deleteHappening(_ id: String) async throws { guard let e = event(id) else { throw No("The entry is not there any more.") }; try store.remove(e, span: .thisEvent, commit: true) }

    // MARK: Reminders
    private func read(_ r: EKReminder) -> Note { Note(id: id("R", r.calendarItemIdentifier), title: r.title ?? "", due: r.dueDateComponents.flatMap { Calendar.current.date(from: $0) }, notes: r.notes ?? "", allDay: r.dueDateComponents != nil && r.dueDateComponents?.hour == nil, days: r.recurrenceRules?.first { $0.frequency == .weekly }?.daysOfTheWeek?.map { ($0.dayOfTheWeek.rawValue + 5) % 7 + 1 } ?? []) } // Apple counts from Sunday, 1
    private func reminder(_ id: String) -> EKReminder? { short[id].flatMap { store.calendarItem(withIdentifier: $0) as? EKReminder } }
    func notes(done: Bool) async throws -> [Note] {
        try await lists(); let p = done ? store.predicateForCompletedReminders(withCompletionDateStarting: Date().addingTimeInterval(-30 * 86400), ending: nil, calendars: nil) : store.predicateForIncompleteReminders(withDueDateStarting: nil, ending: nil, calendars: nil)
        let ids: [String] = await withCheckedContinuation { c in store.fetchReminders(matching: p) { c.resume(returning: ($0 ?? []).map(\.calendarItemIdentifier)) } }
        return ids.compactMap { store.calendarItem(withIdentifier: $0) as? EKReminder }.map(read).sorted { ($0.due ?? .distantFuture) < ($1.due ?? .distantFuture) }
    }
    func add(_ n: Note) async throws -> Note {
        try await lists(); guard let c = store.defaultCalendarForNewReminders() else { throw No("There is no list for reminders.") }
        let r = EKReminder(eventStore: store); r.calendar = c; r.title = n.title; if !n.notes.isEmpty { r.notes = n.notes }; if let d = n.due { r.dueDateComponents = Calendar.current.dateComponents(n.allDay ? [.year, .month, .day] : [.year, .month, .day, .hour, .minute], from: d); if !n.allDay { r.addAlarm(EKAlarm(absoluteDate: d)) } } // for a whole day the iPhone reminds at the hour that is set for that
        if !n.days.isEmpty { r.addRecurrenceRule(EKRecurrenceRule(recurrenceWith: .weekly, interval: 1, daysOfTheWeek: n.days.compactMap { EKWeekday(rawValue: $0 % 7 + 1) }.map { EKRecurrenceDayOfWeek($0) }, daysOfTheMonth: nil, monthsOfTheYear: nil, weeksOfTheYear: nil, daysOfTheYear: nil, setPositions: nil, end: nil)) }
        try store.save(r, commit: true); return read(r)
    }
    func note(_ id: String) async throws -> Note? { try await lists(); return reminder(id).map(read) }
    func finish(_ id: String) async throws { guard let r = reminder(id) else { throw No("The reminder is not there any more.") }; r.isCompleted = true; try store.save(r, commit: true) }
    func deleteNote(_ id: String) async throws { guard let r = reminder(id) else { throw No("The reminder is not there any more.") }; try store.remove(r, commit: true) }

    // MARK: Alarms, with Apple's own alarm: it rings in silence and focus as well. Apple keeps no title we can read back, so a small file does.
    struct Plain: AlarmMetadata {}
    private static let file = URL.applicationSupportDirectory.appending(path: "SwoopDive/alarms.json")
    private func kept() -> [Bell] { (try? JSONDecoder().decode([Bell].self, from: Data(contentsOf: Self.file))) ?? [] }
    private func keep(_ b: [Bell]) { try? FileManager.default.createDirectory(at: Self.file.deletingLastPathComponent(), withIntermediateDirectories: true); try? JSONEncoder().encode(b).write(to: Self.file, options: .atomic) }
    func ring(_ b: Bell) async throws -> Bell {
        let m = AlarmManager.shared, may: AlarmManager.AuthorizationState
        do { may = try await m.requestAuthorization() } catch { throw Self.noAlarm(error) }
        guard may == .authorized else { throw No("SwoopDive may not set alarms. The user can allow it in the iPhone's settings under SwoopDive.") }
        let title = LocalizedStringResource(stringLiteral: b.title.isEmpty ? "Alarm" : b.title); let alert: AlarmPresentation.Alert = if #available(iOS 26.1, *) { .init(title: title) } else { .init(title: title, stopButton: AlarmButton(text: "Stop", textColor: .white, systemImageName: "stop.fill")) }
        let key = UUID(); do { _ = try await m.schedule(id: key, configuration: AlarmManager.AlarmConfiguration<Plain>.alarm(schedule: Self.schedule(b), attributes: AlarmAttributes(presentation: AlarmPresentation(alert: alert), tintColor: Ink.sea))) } catch { throw Self.noAlarm(error) }; var b = b; b.id = key.uuidString; keep(kept().filter { $0.at > Date() || !($0.days ?? []).isEmpty } + [b]); b.id = id("A", b.id); return b
    }
    /** Once at this moment, or every week at this hour on these days. */
    static func schedule(_ b: Bell) -> Alarm.Schedule {
        let days = (b.days ?? []).compactMap { (1...7).contains($0) ? [Locale.Weekday.monday, .tuesday, .wednesday, .thursday, .friday, .saturday, .sunday][$0 - 1] : nil }; guard !days.isEmpty else { return .fixed(b.at) }
        let c = Calendar.current.dateComponents([.hour, .minute], from: b.at); return .relative(.init(time: .init(hour: c.hour ?? 0, minute: c.minute ?? 0), repeats: .weekly(days)))
    }
    /** What the iPhone says about it is for programmers; people get one plain sentence, and what works instead. */
    static func noAlarm(_ e: any Error) -> No { if case AlarmManager.AlarmError.maximumLimitReached = e { return No("The iPhone holds no more alarms of SwoopDive. One of them has to go first.") }; return No("The iPhone did not let SwoopDive set an alarm. A reminder with a time works instead.") }
    func bells() async throws -> [Bell] { let there = Set(((try? AlarmManager.shared.alarms) ?? []).map(\.id.uuidString)); return kept().filter { there.contains($0.id) }.map { Bell(id: id("A", $0.id), title: $0.title, at: $0.at) } }
    func silence(_ id: String) async throws { guard let k = short[id], let u = UUID(uuidString: k) else { throw No("The alarm is not there any more.") }; try AlarmManager.shared.cancel(id: u); keep(kept().filter { $0.id != k }) }

    // MARK: Contacts
    func people(_ name: String) async throws -> [Person] {
        let s = CNContactStore(); guard (try? await s.requestAccess(for: .contacts)) == true else { throw No("SwoopDive may not use the contacts. The user can allow it in the iPhone's settings under SwoopDive, or say the number.") }
        let keys = [CNContactFormatter.descriptorForRequiredKeys(for: .fullName), CNContactPhoneNumbersKey as any CNKeyDescriptor, CNContactEmailAddressesKey as any CNKeyDescriptor, CNContactNicknameKey as any CNKeyDescriptor]
        var found = try s.unifiedContacts(matching: CNContact.predicateForContacts(matchingName: name), keysToFetch: keys)
        if found.isEmpty { let n = Words.flat(name); let q = CNContactFetchRequest(keysToFetch: keys); try s.enumerateContacts(with: q) { c, stop in if Words.flat("\(CNContactFormatter.string(from: c, style: .fullName) ?? "") \(c.nickname)").contains(n) { found.append(c); if found.count > 5 { stop.pointee = true } } } } // without accents, a part of the name, a nickname
        if found.isEmpty, CNContactStore.authorizationStatus(for: .contacts) == .limited { await MainActor.run { Model.shared.unshared = name }; throw No("Among the contacts that the user shares with SwoopDive nobody is called so. There may be others: a button to share one more is on the screen now. Then the user says the order again, or says the number.") }
        return found.prefix(6).map { c in Person(name: CNContactFormatter.string(from: c, style: .fullName) ?? c.nickname, numbers: c.phoneNumbers.map { Way($0.value.stringValue, Self.label($0.label)) }, mails: c.emailAddresses.map { Way($0.value as String, Self.label($0.label)) }) }
    }

    private static func label(_ l: String?) -> String { l.map { CNLabeledValue<NSString>.localizedString(forLabel: $0) } ?? "" }

    // MARK: Apple's own sheets, and other apps
    func show(_ text: String) async { await MainActor.run { Model.shared.notice = text } }
    func message(to: String, text: String) async throws -> Sheet { try await Front.shared.message(to, text) }
    func mail(to: String, subject: String, text: String) async throws -> Sheet { try await Front.shared.mail(to, subject, text) }
    func open(_ url: URL) async -> Bool { await Front.shared.open(url) }
    func shortcut(_ name: String, input: String?) async throws -> String { try await Front.shared.shortcut(name, input) }
    func picture(camera: Bool) async throws -> Picture? { try await Front.shared.picture(camera) }
    func page(_ url: URL) async throws -> String { try await Page.load(url) }
    func copy(_ text: String) async { await MainActor.run { UIPasteboard.general.string = text } }
}

/** What is shown in front: one sheet at a time, and its end comes back. A stop closes it. */
@MainActor final class Front: NSObject, @preconcurrency MFMessageComposeViewControllerDelegate, @preconcurrency MFMailComposeViewControllerDelegate, PHPickerViewControllerDelegate, UIDocumentPickerDelegate, UIImagePickerControllerDelegate, UINavigationControllerDelegate, UIAdaptivePresentationControllerDelegate {
    static let shared = Front(); typealias No = RealPhone.No
    private var sheet: CheckedContinuation<Sheet, Never>?, photo: CheckedContinuation<Picture?, Never>?, kept: CheckedContinuation<Bool, Never>?, back: (key: String, go: CheckedContinuation<(Bool, String), Never>)?
    /** Called by Siri or a shortcut while the app is not in front: brings it there, if the phone allows it. */
    var forward: (@Sendable () async throws -> Void)?

    private func top() async throws -> UIViewController {
        for n in 0..<40 {
            if let w = UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene }).first(where: { $0.activationState == .foregroundActive })?.keyWindow, var v = w.rootViewController { while let p = v.presentedViewController, !p.isBeingDismissed { v = p }; return v }
            if n == 0, let f = forward { try? await f() }; try await Task.sleep(for: .milliseconds(50))
        }
        throw No("SwoopDive must be open for this. The user can open it and say it again.")
    }
    private func shown<T: Sendable>(_ v: UIViewController, _ wait: () async -> T) async -> T { await withTaskCancellationHandler { await wait() } onCancel: { Task { @MainActor in v.dismiss(animated: true); self.end(.closed); self.photo?.resume(returning: nil); self.photo = nil } } }
    private func end(_ s: Sheet) { let c = sheet; sheet = nil; c?.resume(returning: s) }

    func message(_ to: String, _ text: String) async throws -> Sheet {
        guard MFMessageComposeViewController.canSendText() else { return .missing }; let t = try await top(); let v = MFMessageComposeViewController(); v.recipients = [to]; v.body = text; v.messageComposeDelegate = self
        return await shown(v) { await withCheckedContinuation { sheet = $0; t.present(v, animated: true) } }
    }
    func mail(_ to: String, _ subject: String, _ text: String) async throws -> Sheet {
        guard MFMailComposeViewController.canSendMail() else { // another mail app may be the one for mail
            var u = URLComponents(); u.scheme = "mailto"; u.path = to; u.queryItems = [.init(name: "subject", value: subject), .init(name: "body", value: text)]; if let a = u.url, await open(a) { return .opened }; return .missing
        }
        let t = try await top(); let v = MFMailComposeViewController(); v.setToRecipients([to]); v.setSubject(subject); v.setMessageBody(text, isHTML: false); v.mailComposeDelegate = self
        return await shown(v) { await withCheckedContinuation { sheet = $0; t.present(v, animated: true) } }
    }
    func messageComposeViewController(_ c: MFMessageComposeViewController, didFinishWith r: MessageComposeResult) { c.dismiss(animated: true); end(r == .sent ? .sent : r == .failed ? .failed : .closed) }
    func mailComposeController(_ c: MFMailComposeViewController, didFinishWith r: MFMailComposeResult, error: (any Error)?) { c.dismiss(animated: true); end(r == .sent ? .sent : r == .saved ? .saved : r == .failed ? .failed : .closed) }

    func open(_ url: URL) async -> Bool { if UIApplication.shared.applicationState != .active, let f = forward { try? await f() }; return await UIApplication.shared.open(url) }

    func picture(_ camera: Bool) async throws -> Picture? {
        if camera { guard UIImagePickerController.isSourceTypeAvailable(.camera) else { throw No("This device has no camera.") } }; let t = try await top(); let v: UIViewController
        if camera { let c = UIImagePickerController(); c.sourceType = .camera; c.delegate = self; v = c } else { var f = PHPickerConfiguration(); f.filter = .images; let p = PHPickerViewController(configuration: f); p.delegate = self; v = p }
        v.presentationController?.delegate = self; return await shown(v) { await withCheckedContinuation { photo = $0; t.present(v, animated: true) } }
    }
    /** Apple's own page "Save to Files": the person chooses the place. False: they did not want it after all. */
    func save(_ f: URL) async throws -> Bool { let t = try await top(); let v = UIDocumentPickerViewController(forExporting: [f], asCopy: true); v.delegate = self; saved(false); return await withCheckedContinuation { kept = $0; t.present(v, animated: true) } }
    private func saved(_ yes: Bool) { let c = kept; kept = nil; c?.resume(returning: yes) }
    func documentPicker(_ c: UIDocumentPickerViewController, didPickDocumentsAt u: [URL]) { saved(!u.isEmpty) }
    func documentPickerWasCancelled(_ c: UIDocumentPickerViewController) { saved(false) }
    private func took(_ i: UIImage?) { let c = photo; photo = nil; c?.resume(returning: i.flatMap(Self.small)) }
    /** Small enough to be looked at quickly; without the place and time that a photo carries. */
    static func small(_ i: UIImage) -> Picture? {
        let w = i.size.width * i.scale, h = i.size.height * i.scale; guard w > 0, h > 0 else { return nil }; let k = min(1, 1280 / max(w, h)), s = CGSize(width: w * k, height: h * k); let f = UIGraphicsImageRendererFormat(); f.scale = 1; f.opaque = true
        return Picture(data: UIGraphicsImageRenderer(size: s, format: f).jpegData(withCompressionQuality: 0.75) { _ in i.draw(in: CGRect(origin: .zero, size: s)) })
    }
    func imagePickerController(_ p: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) { p.dismiss(animated: true); took(info[.originalImage] as? UIImage) }
    func imagePickerControllerDidCancel(_ p: UIImagePickerController) { p.dismiss(animated: true); took(nil) }
    nonisolated func picker(_ p: PHPickerViewController, didFinishPicking r: [PHPickerResult]) {
        Task { @MainActor in p.dismiss(animated: true) }; let item = r.first?.itemProvider
        guard let item, item.canLoadObject(ofClass: UIImage.self) else { Task { @MainActor in self.took(nil) }; return }
        item.loadObject(ofClass: UIImage.self) { o, _ in let d = (o as? UIImage)?.jpegData(compressionQuality: 0.9); Task { @MainActor in self.took(d.flatMap(UIImage.init(data:))) } }
    }
    func presentationControllerDidDismiss(_ c: UIPresentationController) { took(nil); end(.closed) }

    // MARK: Apple's Shortcuts app: there and back
    func shortcut(_ name: String, _ input: String?) async throws -> String {
        let key = UUID().uuidString; var u = URLComponents(string: "shortcuts://x-callback-url/run-shortcut")!
        u.queryItems = [.init(name: "name", value: name)] + (input.map { [.init(name: "input", value: "text"), .init(name: "text", value: $0)] } ?? []) + ["success", "cancel", "error"].map { .init(name: "x-\($0)", value: "swoopdive://back/\(key)/\($0)") }
        guard let url = u.url, await open(url) else { throw No("Apple's Shortcuts app could not be opened.") }
        let (ok, text) = await withTaskCancellationHandler { await withCheckedContinuation { c in back?.go.resume(returning: (false, "Another shortcut was begun.")); back = (key, c); Task { try? await Task.sleep(for: .seconds(180)); self.returned(key, false, "It did not come back within three minutes. It may still be running.") } } } onCancel: { Task { @MainActor in self.returned(key, false, "Stopped. The shortcut may still be running.") } }
        if ok { return text.isEmpty ? "(it gave none)" : text }; throw No(text)
    }
    private func returned(_ key: String, _ ok: Bool, _ text: String) { guard let b = back, b.key == key else { return }; back = nil; b.go.resume(returning: (ok, text)) }
    /** Only the answer of a shortcut that we began ourselves counts. No web page can give an order by an address. */
    func came(_ url: URL) { guard url.scheme == "swoopdive", url.host() == "back", url.pathComponents.count == 3 else { return }; let q = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []; let how = url.pathComponents[2]; returned(url.pathComponents[1], how == "success", how == "success" ? q.first { $0.name == "result" }?.value ?? "" : how == "cancel" ? "The user cancelled the shortcut." : "The shortcut did not work: \(q.first { $0.name == "errorMessage" }?.value ?? "no reason was given"). Is the name exactly right?") }
}
