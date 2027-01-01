import Foundation

/** A made-up phone for the tests and for trying the app without touching anybody's own things. Nothing leaves it. */
public actor MadeUpPhone: Hands {
    public private(set) var calendar: [Happening]; public private(set) var reminders: [Note]; public private(set) var ticked: [String] = []
    public private(set) var opened: [String] = [], pages: [String] = [], sheets: [String] = [], shown: [String] = [], clipboard = "", shortcuts: [String] = []
    public var answer: Sheet = .sent; let contacts: [Person]; let cannot: Set<String>; let page: String; let picture: Picture?; let slow: Double; let deaf: Bool
    public init(calendar: [Happening] = [], reminders: [Note] = [], contacts: [Person] = [], cannot: Set<String> = [], page: String = "", picture: Picture? = nil, slow: Double = 0, deaf: Bool = false) { self.calendar = calendar; self.reminders = reminders; self.contacts = contacts; self.cannot = cannot; self.page = page; self.picture = picture; self.slow = slow; self.deaf = deaf }
    public func answers(_ s: Sheet) { answer = s }
    /** `deaf`: like a sheet of the system, which does not hear a stop. */
    private func nap() async throws { guard slow > 0 else { return }; let t = slow; if deaf { await Task.detached { try? await Task.sleep(for: .seconds(t)) }.value } else { try await Task.sleep(for: .seconds(t)) } }
    struct Missing: LocalizedError { var errorDescription: String? { "It is not there any more." } }

    public func happenings(from: Date, to: Date) async throws -> [Happening] { try await nap(); return calendar.filter { $0.start < to && $0.end >= from } }
    public func add(_ h: Happening, alert: Int?) async throws -> Happening { try await nap(); var h = h; h.id = "E\(calendar.count + 1)"; calendar.append(h); return h }
    public func happening(_ id: String) async throws -> Happening? { calendar.first { $0.id == id } }
    public func change(_ id: String, _ c: Change) async throws -> Happening { guard let i = calendar.firstIndex(where: { $0.id == id }) else { throw Missing() }; var h = calendar[i]; h.title = c.title ?? h.title; h.place = c.place ?? h.place; h.notes = c.notes ?? h.notes; h.start = c.start ?? h.start; h.end = c.end ?? h.end; calendar[i] = h; return h }
    public func deleteHappening(_ id: String) async throws { guard calendar.contains(where: { $0.id == id }) else { throw Missing() }; calendar.removeAll { $0.id == id } }
    public func notes(done: Bool) async throws -> [Note] { reminders.filter { ticked.contains($0.id) == done } }
    public func add(_ n: Note) async throws -> Note { var n = n; n.id = "R\(reminders.count + 1)"; reminders.append(n); return n }
    public func note(_ id: String) async throws -> Note? { reminders.first { $0.id == id } }
    public func finish(_ id: String) async throws { ticked.append(id) }
    public func deleteNote(_ id: String) async throws { reminders.removeAll { $0.id == id } }
    public private(set) var rings: [Bell] = []
    public func ring(_ b: Bell) async throws -> Bell { var b = b; b.id = "A\(rings.count + 1)"; rings.append(b); return b }
    public func bells() async throws -> [Bell] { rings }
    public func silence(_ id: String) async throws { rings.removeAll { $0.id == id } }
    public func people(_ name: String) async throws -> [Person] { contacts.filter { Words.flat($0.name).contains(Words.flat(name)) } }
    public func show(_ text: String) async { shown.append(text) }
    public func message(to: String, text: String) async throws -> Sheet { try await nap(); sheets.append("message \(to): \(text)"); return answer }
    public func mail(to: String, subject: String, text: String) async throws -> Sheet { sheets.append("mail \(to) | \(subject) | \(text)"); return answer }
    public func open(_ url: URL) async -> Bool { if cannot.contains(where: url.absoluteString.hasPrefix) { return false }; opened.append(url.absoluteString); return true }
    public func shortcut(_ name: String, input: String?) async throws -> String { shortcuts.append(name); return "ok" }
    public func picture(camera: Bool) async throws -> Picture? { picture }
    public func page(_ url: URL) async throws -> String { pages.append(url.absoluteString); return page }
    public func copy(_ text: String) async { clipboard = text }
}

/** SwoopDive's own things on a shelf, without an app around them. */
public actor OwnShelf: Own {
    let shelf: Shelf; public private(set) var chats: [String] = []
    public init(_ shelf: Shelf) { self.shelf = shelf }
    public func remember(_ text: String) -> String { shelf.remember(text) }
    public func forget(_ words: String) -> [String] { shelf.forget(words) }
    public func saveSkill(name: String, when: String, text: String) -> String { shelf.save(Skill(name: name, when: when, text: text)) }
    public func readSkill(_ name: String) -> String? { shelf.skill(name)?.text }
    public func set(_ what: String, _ value: String) -> String { var s = shelf.settings; let t = s.set(what, value); shelf.settings = s; return t }
    public func chat(_ what: String) -> String { chats.append(what); return "Done." }
}
