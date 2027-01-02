import AVFAudio
import Foundation
import Observation
import SwoopCore
import UIKit

/** The app's heart: one talk, one job at a time, and a stop that ends everything. */
@MainActor @Observable final class Model {
    static let shared = Model()
    enum State: Equatable { case resting, waking, listening, thinking, doing(String), speaking, pausing(String), asking(String) }

    private(set) var settings: Settings; private(set) var chat = Chat(); private(set) var chats: [Chat] = []; private(set) var memory: [String] = []; private(set) var skills: [Skill] = []
    private(set) var state = State.resting; private(set) var level = 0.0; private(set) var hearing = ""; var notice: String?
    /** An order that waits until the person has agreed that their words go to this service. */
    private(set) var asksConsent: Consent?
    struct Consent: Equatable { let key, who, order: String; let spoken: Bool }
    /** The conversation goes on by itself: the microphone is on, or is being switched on. */
    private(set) var talking = false
    /** The microphone really hears: only then the ring is green. */
    private(set) var hears = false
    /** The round button was pressed, but the microphone was refused: the page says what is missing and shows the way. */
    var needsMicrophone = false
    /** A name that was not among the contacts which the person shares: the page offers to share one more. */
    var unshared: String?
    /** Apple's files for hearing this language are missing: the person is asked before they are loaded. */
    var needsFiles: String?

    @ObservationIgnored private let shelf: Shelf
    @ObservationIgnored private let mouth = Mouth()
    @ObservationIgnored private let mic: any Hearer
    @ObservationIgnored private lazy var desk = Desk(system: "", doer: Doer(hands: RealPhone(), own: Mine(model: self), web: WebHands.there ? Surfer(WebHands(), tests: Browser.tests, first: { [weak self] in await self?.mayBrowse() ?? false }, asks: { [weak self] q in await self?.confirm(q) ?? .no }) : nil), nap: { try await Task.sleep(for: .seconds($0 * Model.slower)) })
    #if DEBUG
    /** The test machines are slow: between seeing the three seconds and pressing Stop more than three can pass there. */
    private nonisolated static let slower = Double(ProcessInfo.processInfo.environment["SWOOP_SLOWER"] ?? "") ?? 1
    static var rest = Double(ProcessInfo.processInfo.environment["SWOOP_REST"] ?? "") ?? Listening.REST
    #else
    private nonisolated static let slower = 1.0
    private static let rest = Listening.REST
    #endif
    /** What a job needs while it runs, and nobody has to see. */
    private struct Inner { var sentences = Sentences(), ears = Listening(), ticks: Task<Void, Never>?, work = 0, works = 0, after: String?, loudAt = 0.0, gap = false, aloud = true, away = false, talks = 0, watch: [any NSObjectProtocol] = [] }
    @ObservationIgnored private var my = Inner()
    private var busy: Bool { my.work != 0 }
    /** Every order gets a number that was never given before: what one that was stopped still says must not be taken for the next one. */
    private func begin() -> Int { my.works += 1; my.work = my.works; return my.works }
    /** Something runs that a stop ends. */
    var works: Bool { switch state { case .thinking, .doing, .pausing, .asking, .speaking: true; default: false } }
    @ObservationIgnored private var sure: CheckedContinuation<Reply, Never>?
    @ObservationIgnored private var stands = Standing()

    init(mic: (any Hearer)? = nil) {
        #if DEBUG
        self.mic = mic ?? (MadeUpMic.wanted ? MadeUpMic() : Mic())
        #else
        self.mic = mic ?? Mic()
        #endif
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appending(path: "SwoopDive")
        #if DEBUG
        if ProcessInfo.processInfo.environment["SWOOP_FRESH"] == "1" { try? FileManager.default.removeItem(at: base); for s in Services.all { try? Keys.write(s.id, "") } } // the tests begin like a first start
        #endif
        shelf = Shelf(base); settings = shelf.settings; memory = shelf.memory; skills = shelf.skills; chats = shelf.chats
        mouth.late = { [weak self] in self?.notice = "The iPhone's voice was not ready yet, so this answer is only written." }
        mouth.changed = { [weak self] in self?.look() }; self.mic.heard = { [weak self] in self?.heard($0) }; self.mic.loud = { [weak self] in self?.loud($0) }; self.mic.broken = { [weak self] why in self?.hush(); if let why { self?.notice = why } }
        let c = NotificationCenter.default
        my.watch = [c.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in MainActor.assumeIsolated { self?.left() } }, c.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { [weak self] _ in MainActor.assumeIsolated { self?.my.away = false } }]
    }

    // MARK: Settings
    func change(_ f: (inout Settings) -> Void) { var s = settings; f(&s); if s != settings { let l = s.language != settings.language; settings = s; shelf.settings = s; if l, talking { hush(); Task { await self.talk() } } } }
    /** nil: done. Otherwise why it cannot be called so. */
    func start(name: String) -> String? { guard Settings.mayBeCalled(name) else { return "I cannot be called so: that is the name of somebody else. Choose another one." }; change { $0.name = name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? "SwoopDive" : String(name.trimmingCharacters(in: .whitespacesAndNewlines).prefix(24)); $0.started = true }; return nil }
    /** All questions of the first start were asked, and the app opens, whatever was answered. */
    func asked() { change { $0.asked = true } }
    func set(_ what: String, _ value: String) -> String { var s = settings; let t = s.set(what, value); change { $0 = s }; return t }
    func remember(_ t: String) -> String { let r = shelf.remember(t); memory = shelf.memory; return r }
    func forget(_ w: String) -> [String] { let g = shelf.forget(w); memory = shelf.memory; return g }
    func drop(memory i: IndexSet) { var m = memory; for x in i.sorted(by: >) { m.remove(at: x) }; shelf.memory = m; memory = m }
    func save(_ k: Skill) -> String { let r = shelf.save(k); skills = shelf.skills; return r }
    func put(_ l: [Skill]) { shelf.skills = l; skills = l }
    func skill(_ n: String) -> String? { shelf.skill(n)?.text }

    // MARK: Who thinks
    var service: Service { Services.named(settings.service) ?? Services.all[0] }
    /** Whether the services are offered whose makers have not said yes yet: in test builds only, never in the store. */
    static var waiting: Bool {
        #if DEBUG
        true
        #else
        false
        #endif
    }
    /** Fixed orders without any AI. */
    var demo: Bool { settings.service == Demo.id }
    /** Nothing of a talk leaves the iPhone for an AI. */
    var local: Bool { demo || settings.service == "apple" }
    /** What is still missing before an order can be given; nil: nothing. */
    var missing: String? {
        if demo { return nil }; if settings.service == "apple" { return AppleBrain.missing }
        if settings.service == "other" { return settings.address.isEmpty ? "The address of the AI service is missing." : (settings.models["other"] ?? "").isEmpty ? "Choose a model of the AI service." : nil }
        return !Keys.has(settings.service) ? "The key for \(service.name) is missing." : nil
    }
    private func brain() throws -> any Brain { if demo { return Demo() }; if settings.service == "apple" { return AppleBrain() }; return try Client(service: service, address: settings.service == "other" ? settings.address : nil, key: Keys.read(settings.service) ?? "", model: settings.models[settings.service] ?? "") }
    /** Tries a key and takes the service: the models come from the service itself. Returns what went wrong. */
    func connect(_ s: Service, key: String, address: String) async -> String? {
        let key = key.trimmingCharacters(in: .whitespacesAndNewlines); if let n = Services.noKey(key) { return n }; if let o = Services.belongsElsewhere(key, to: s.id) { return "This looks like a key of \(Services.offered(waiting: Self.waiting).contains(o) ? o.maker : "another service"). It was not sent to \(s.maker)." }
        do {
            let c = try Client(service: s, address: s.id == "other" ? address : nil, key: key, model: ""); let all = try await c.models(); guard let best = Services.best(all, for: s.id) else { return "The service names no model." }
            try Keys.write(s.id, key); models = all.sorted(); change { $0.service = s.id; if s.id == "other" { $0.address = address }; if !all.contains($0.models[s.id] ?? "") { $0.models[s.id] = best } }; return nil
        } catch { return error.localizedDescription }
    }
    private(set) var models: [String] = []
    func loadModels() async { guard !local, missing == nil || settings.service == "other", let c = try? Client(service: service, address: settings.service == "other" ? settings.address : nil, key: Keys.read(settings.service) ?? "", model: "") else { models = []; return }; models = ((try? await c.models()) ?? []).sorted() }
    func hasKey(_ id: String) -> Bool { Keys.has(id) }
    func forgetKey(_ id: String) { takeBack(id); try? Keys.write(id, ""); change { if $0.service == id { $0.service = "apple" } } }
    /** Nothing more goes to this service: what runs there is ended at once, and the next order asks again. */
    func takeBack(_ id: String) { if settings.service == id, busy || asksConsent != nil { stop() }; change { $0.takeBack(id) } }

    // MARK: Orders
    /** One order from beginning to end → the answer. */
    @discardableResult func order(_ text: String, spoken: Bool = false, aloud: Bool = true) async -> String {
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines); guard !t.isEmpty else { return "" }
        if Words.isStop(t, name: settings.name) { stop(); return "Stopped." }; if case .asking = state, await answered(t, spoken) { return "" }; notice = nil; unshared = nil; Browser.shared.told = nil
        if let n = Words.newName(t) { mouth.stop(); my.work = 0; await desk.stop(); let r = set("own_name", n), a = r.hasPrefix("Not changed") ? r.replacingOccurrences(of: "Not changed: ", with: "") : "From now on I am called \(settings.name)."; chat.lines += [Line(mine: true, text: t), Line(mine: false, text: a)]; my.aloud = aloud; say(a); keep(); look(); return a } // the same with every AI
        let more = More(); defer { more.end() }; var plain: Plain?
        if !busy, !(demo && Demo.knows(t)) { let mine = begin(); mouth.stop(); state = .thinking; plain = await desk.plain(t, phone: String(listens.prefix(2)), alone: missing != nil || demo); guard mine == my.work else { return "Stopped." }; my.work = 0; look() } // what the phone can do by itself needs no AI, and nothing leaves it
        if plain == nil, let m = missing { notice = "\(m) Without one I only do plain orders, such as “\(Plain.ideas[1])” or “\(Plain.ideas[2])”."; return m }
        let who = settings.service == "other" ? URL(string: settings.address)?.host() ?? settings.address : service.maker, key = settings.service == "other" ? "other:\(who)" : settings.service
        if plain == nil, !local, !settings.agreed.contains(key) { asksConsent = Consent(key: key, who: who, order: t, spoken: spoken); return "Open SwoopDive and agree first that your words go to \(who)." }

        mouth.stop(); let mine = begin(); my.aloud = aloud; my.sentences = Sentences(); my.after = nil; state = .thinking; chat.lines.append(Line(mine: true, text: t)); let brain: any Brain
        do { brain = try plain ?? self.brain() } catch { my.work = 0; look(); notice = error.localizedDescription; return error.localizedDescription }
        await desk.change(system: Prompt.system(settings, memory: memory, skills: skills, small: brain.small, web: WebHands.there))
        let o = await desk.order(t, brain: brain) { [weak self] e in await self?.happened(e, mine) }
        guard mine == my.work else { return "Stopped." } // a stop, or a newer order
        my.work = 0; var answer = ""
        switch o {
        case .done(let a): answer = a; if let r = my.sentences.finish() { say(r) }; tell(a)
        case .stopped(let a): if !a.isEmpty { tell(a) }
        case .failed(let why): answer = why; notice = why; if spoken { say(why) }
        }
        if Browser.shared.shown, !answer.isEmpty { Browser.shared.told = answer }; keep(); if let a = my.after { my.after = nil; if a == "new" { new() } else if a == "delete_this" { drop(chat.id); new() } else { chats.forEach { shelf.drop($0.id) }; drop(chat.id); new() } }; look(); return answer
    }
    func agree(_ yes: Bool) { guard let c = asksConsent else { return }; asksConsent = nil; if yes { change { $0.agreed.append(c.key) }; Task { await order(c.order, spoken: c.spoken) } } else { notice = "Nothing was sent. In the settings you can also choose Apple's model on this iPhone." } }

    /** Hard stop: the answer, the steps, the voice, what waits. Nothing goes on by itself. */
    func stop() {
        mouth.stop(); my.work = 0; asksConsent = nil; if let s = sure { sure = nil; s.resume(returning: .no) }; my.ears.clear(); hearing = ""; Task { await desk.stop() }
        switch state { case .pausing, .asking: notice = "Stopped before it was done."; default: break }; keep(); look()
    }
    /** “Do it now”. */
    func hurry(_ q: String) { guard stands.counts(true, to: q, at: clock) else { return }; Task { await desk.answer(true, to: q) } }
    /** The yes or no to a question that stands there; `q`: to this one. */
    func answer(_ yes: Bool, to q: String? = nil) { guard stands.counts(yes, to: q, at: clock) else { return }; mouth.stop(); state = .thinking; if let s = sure { sure = nil; s.resume(returning: yes ? .yes : .no) } else { Task { await desk.answer(yes, to: q) } } }
    /** Words instead of a button. Whether they are a yes is decided by the shared rules; before a page sends something, other words go to the AI in the same job and nothing goes out. False: they are no answer at all, but a new order. */
    private func answered(_ t: String, _ spoken: Bool) async -> Bool {
        let short = Words.answer(t, name: settings.name); if short != false, !stands.counts(true, at: clock - (spoken ? settings.pause : 0)) { if short == true { return true }; return await desk.isYes(t) } // said before the question stood there: a yes is none to this one, which stays, and anything else is a new order
        guard let s = sure else { if let short { answer(short); return true }; let q = state; guard case .asking(let w) = q, await desk.isYes(t), state == q else { return false }; answer(true, to: w); return true }
        sure = nil; mouth.stop(); state = .thinking; if short == nil { chat.lines.append(Line(mine: true, text: t)) }; s.resume(returning: short == false ? .no : .said(Words.called(t, settings.name) ?? t)); return true
    }
    /** The same question in the middle of a step, before something is sent, accepted or deleted on a web page. */
    private func confirm(_ words: String) async -> Reply { guard busy, sure == nil else { return .no }; return await withCheckedContinuation { c in sure = c; ask(words) } }
    /** Before an AI uses the browser for the first time the person is told what that means, and agrees or not. */
    private func mayBrowse() async -> Bool {
        if local { return true }; let key = settings.service, who = key == "other" ? URL(string: settings.address)?.host() ?? settings.address : service.maker, id = key == "other" ? "other:\(who)" : key; if settings.browses.contains(id) { return true }
        let a = await confirm(Services.browsing(who)); var yes = a == .yes; if case .said(let w) = a { yes = await desk.isYes(w) }; if yes { change { $0.browses.append(id) } }; return yes
    }
    /** A question that nobody can see gets no yes: the app comes to the front for it, or the answer is no. */
    private func ask(_ words: String) { stands.asks(words, at: clock); state = .asking(words); say(words); if UIApplication.shared.applicationState == .background { Task { do { guard let f = Front.shared.forward else { throw CancellationError() }; try await f() } catch { answer(false, to: words) } } } }

    private func happened(_ e: Event, _ mine: Int) {
        guard mine == my.work else { return }
        switch e {
        case .words(let w): write(w); for s in my.sentences.add(w) { say(s) }
        case .step(let n, let about): if let r = my.sentences.finish() { say(r) }; my.gap = true; state = .doing(Steps.words(n, about))
        case .pause(let p): if p.seconds == nil { ask(p.words) } else { stands.asks(p.words, at: clock); state = .pausing(p.words); say(p.words) }
        case .go, .did: state = .thinking
        }
    }
    private func write(_ w: String) { if chat.lines.last?.mine != false { chat.lines.append(Line(mine: false, text: "")) }; let i = chat.lines.count - 1; if my.gap, !chat.lines[i].text.isEmpty { chat.lines[i].text += "\n\n" }; my.gap = false; chat.lines[i].text += w }
    private func tell(_ a: String) { if chat.lines.last?.mine == false { chat.lines[chat.lines.count - 1].text = a } else if !a.isEmpty { chat.lines.append(Line(mine: false, text: a)) } }
    private func say(_ s: String) { guard settings.speak, my.aloud, !my.away else { return }; mouth.say(s, or: listens, chosen: settings.voice, speed: settings.speed) }
    /** What is to be seen now. */
    private func look() { if busy { return }; state = mouth.speaking ? .speaking : talking ? hears ? .listening : .waking : .resting }

    // MARK: Talks
    private func keep() { guard !chat.lines.isEmpty else { return }; chat.at = Date(); shelf.keep(chat); chats = shelf.chats }
    func new() { stop(); chat = Chat(); notice = nil; Task { await desk.begin(system: "") } }
    func open(_ c: Chat) { stop(); chat = c; let l = c.lines.suffix(40).map { ($0.mine, $0.text) }; Task { await desk.begin(system: "", lines: l) } }
    func drop(_ id: UUID) { shelf.drop(id); chats = shelf.chats; if chat.id == id { chat = Chat(); Task { await desk.begin(system: "") } } }
    func later(_ what: String) -> String { my.after = what; return what == "new" ? "A new talk begins after this answer." : what == "delete_this" ? "This talk is deleted after this answer." : "All talks are deleted after this answer." }

    // MARK: Voice
    func voices() async -> [Voices.Voice] { await mouth.voices() }
    var listens: String { settings.language.isEmpty ? Locale.preferredLanguages.first ?? "en-US" : settings.language }
    func toggle() { if talking { hush() } else { Task { await talk() } } }
    /** `load`: the person has agreed that Apple's files for hearing are loaded. */
    func talk(load: Bool = false) async {
        guard !talking else { return }; notice = nil; if AVAudioApplication.shared.recordPermission == .denied { needsMicrophone = true; return }
        talking = true; hears = false; my.talks += 1; let mine = my.talks; my.ears = Listening(pause: settings.pause); hearing = ""; look(); UIApplication.shared.isIdleTimerDisabled = true
        do { try await mic.start(language: listens, words: [settings.name, "SwoopDive", "stop"], load: load, loading: { [weak self] p in await self?.loading(p, mine) }) } catch {
            guard mine == my.talks, talking else { return }; hush()
            if let m = error as? Ears.Missing { needsFiles = m.language } else if AVAudioApplication.shared.recordPermission == .denied { needsMicrophone = true } else { notice = (error as? LocalizedError)?.errorDescription ?? "The microphone could not be used." }; return
        }
        guard mine == my.talks, talking else { return }; hears = true; if notice?.hasPrefix(Self.LOADING) == true { notice = nil }; look()
        my.ticks = Task { [weak self] in while !Task.isCancelled { try? await Task.sleep(for: .milliseconds(80)); self?.tick() } }
    }
    static let LOADING = "Loading Apple's files for hearing you, once"
    private func loading(_ p: Progress, _ mine: Int) { Task { [weak self] in while let self, self.talking, !self.hears, mine == self.my.talks { let n = Int(p.fractionCompleted * 100); self.notice = Self.LOADING + (n > 0 && n < 100 ? ": \(n) %." : "."); try? await Task.sleep(for: .milliseconds(500)) } } }
    /** The microphone goes off; an answer that is being given goes on. */
    func hush() { talking = false; hears = false; my.talks += 1; my.ticks?.cancel(); my.ticks = nil; mic.stop(); level = 0; hearing = ""; my.ears.clear(); UIApplication.shared.isIdleTimerDisabled = false; if notice?.hasPrefix(Self.LOADING) == true { notice = nil }; look() }
    /** SwoopDive is no longer on the screen: it does not listen and does not speak there. Work that was begun may still finish, as long as iOS lets it. */
    func left() { my.away = true; mouth.stop(); if talking { hush(); notice = "The microphone went off when you left SwoopDive." } }
    private var clock: Double { ProcessInfo.processInfo.systemUptime }
    private func loud(_ l: Float) { level = Double(l); if l > 0.55 { my.loudAt = clock } }
    private func heard(_ p: Hearing.Piece) {
        guard talking else { return }; let act = my.ears.hear(p, at: clock, name: settings.name, busy: busy || mouth.speaking, saying: mouth.now.isEmpty && clock - mouth.ended > 2 ? "" : mouth.last); hearing = my.ears.shown
        switch act { case .stop: mic.settle(); stop(); case .quiet: mouth.stop(); case .nothing: break }
    }
    private func tick() {
        my.ears.pause = settings.pause; if my.loudAt > 0, clock - my.loudAt < 0.15, !mouth.speaking { my.ears.voice(at: my.loudAt) }
        if my.ears.tired(at: clock, busy: busy || mouth.speaking, after: Self.rest) { hush(); notice = "I heard nothing for three minutes, so the microphone is off."; return }
        guard let o = my.ears.due(at: clock, busy: busy || mouth.speaking) else { return }; mic.settle(); hearing = ""; Task { await order(o, spoken: true) }
    }
}

/** An order often opens another app. Then iOS gives the work that was begun a little time to finish, about half a minute. */
@MainActor private final class More {
    private var id = UIBackgroundTaskIdentifier.invalid
    init() { id = UIApplication.shared.beginBackgroundTask(withName: "order") { [weak self] in MainActor.assumeIsolated { self?.end() } } }
    func end() { guard id != .invalid else { return }; UIApplication.shared.endBackgroundTask(id); id = .invalid }
}

/** What is being done, in words for people. */
enum Steps {
    static func words(_ n: String, _ about: String) -> String {
        let w = ["calendar_look": "Looking at the calendar", "calendar_add": "Writing into the calendar", "calendar_change": "Changing an entry", "calendar_delete": "Deleting an entry", "reminders_look": "Looking at the reminders", "reminder_add": "Making a reminder", "reminder_done": "Ticking off a reminder", "reminder_delete": "Deleting a reminder", "alarm_set": "Setting an alarm", "alarms_look": "Looking at the alarms", "alarm_delete": "Taking an alarm away", "contacts_look": "Looking in the contacts", "contact_show": "Showing it to you", "message_write": "Opening a message", "mail_write": "Opening a mail", "call": "Calling", "open": "Opening", "route": "Opening the map", "shortcut_run": "Running a shortcut", "picture_get": "Waiting for your picture", "web_read": "Reading a page", "web_open": "Opening a page", "web_look": "Reading the page", "web_tap": "Pressing something on the page", "web_type": "Writing on the page", "web_pick": "Choosing on the page", "web_scroll": "Scrolling", "web_back": "Going back", "web_picture": "Looking at the page", "web_yours": "Your turn", "copy": "Copying", "remember": "Remembering", "forget": "Forgetting", "skill_save": "Keeping a skill", "skill_read": "Reading a skill", "setting": "Changing a setting", "chat": "Our talks"][n] ?? "Working"
        return about.isEmpty || ["remember", "setting", "chat"].contains(n) ? w : "\(w): \(about)"
    }
}

/** SwoopDive's own things, as the AI may change them. */
struct Mine: Own {
    let model: Model
    func remember(_ t: String) async -> String { await model.remember(t) }
    func forget(_ w: String) async -> [String] { await model.forget(w) }
    func saveSkill(name: String, when: String, text: String) async -> String { await model.save(Skill(name: name, when: when, text: text)) }
    func readSkill(_ n: String) async -> String? { await model.skill(n) }
    func set(_ what: String, _ value: String) async -> String { await model.set(what, value) }
    func chat(_ what: String) async -> String { await model.later(what) }
}
