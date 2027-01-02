import SwiftUI
import SwoopCore

private extension View { func glassy() -> some View { scrollContentBackground(.hidden).background(Ground().opacity(0.9)).foregroundStyle(Ink.ink) }; func row() -> some View { listRowBackground(Ink.card) } }

struct SettingsView: View {
    @Environment(Model.self) private var model; @Environment(\.dismiss) private var dismiss
    private func bind<T: Equatable>(_ k: WritableKeyPath<Settings, T>) -> Binding<T> { Binding(get: { model.settings[keyPath: k] }, set: { v in model.change { $0[keyPath: k] = v } }) }
    var body: some View {
        NavigationStack {
            Form {
                Section { NavigationLink { ServiceView() } label: { LabeledContent("AI", value: model.demo ? Demo.name : model.settings.service == "apple" ? "Apple, on this iPhone" : model.service.name) }.accessibilityIdentifier("ai"); if let m = model.missing { Text(m).font(.footnote).foregroundStyle(Ink.ask) } }.row()
                Section("Names") { NameRow(); TextField("Your name", text: bind(\.user)).accessibilityLabel("Your name") }.row()
                Section { Toggle("Read answers aloud", isOn: bind(\.speak)); VStack(alignment: .leading) { Text("Speed"); Slider(value: bind(\.speed), in: 0.5...1.5, step: 0.05) { Text("Speed") } }; NavigationLink("Voice") { VoiceView() }
                    LanguageRow(language: bind(\.language)); VStack(alignment: .leading) { Text("An order is finished after \(model.settings.pause.formatted(.number.precision(.fractionLength(0...1)))) seconds of silence"); Slider(value: bind(\.pause), in: 0.5...10, step: 0.5) { Text("Pause") } } } header: { Text("Voice") } footer: { Text("Your voice is turned into words on this iPhone. You can change all of this by saying it, too.").foregroundStyle(Ink.soft) }.row()
                Section { ClearRow() } footer: { Text("Cookies, sign-ins and copies of pages in SwoopDive's own browser.").foregroundStyle(Ink.soft) }.row()
                Section { NavigationLink { MemoryView() } label: { LabeledContent("What I remember", value: "\(model.memory.count)") }; NavigationLink { SkillsView() } label: { LabeledContent("Skills", value: "\(model.skills.count)") } }.row()
                Section("What I cannot do on an iPhone") { ForEach(Limits.all, id: \.self) { Text($0).font(.subheadline) } }.row()
                Section { NavigationLink("How SwoopDive treats your data") { PrivacyView() }; LabeledContent("Version", value: "\(Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "")") } footer: { Text("Keys are kept in the iPhone's Keychain. Talks, memory and skills are files of this app on this iPhone. Akron Logic gets only a report that you send yourself; it is deleted after 90 days.").foregroundStyle(Ink.soft) }.row()
            }.glassy().navigationTitle("Settings").navigationBarTitleDisplayMode(.inline).toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
    }
}

/** Which AI thinks. The key is tried at the service itself before it is kept. */
struct ServiceView: View {
    @Environment(Model.self) private var model; var done: (() -> Void)?; @State private var id = "apple"; @State private var key = ""; @State private var given = ""; @State private var address = ""; @State private var wrong: String?; @State private var trying = false
    private var service: Service? { Services.named(id) }
    var body: some View {
        Form {
            Section { Picker("AI", selection: $id) { Text("Apple, on this iPhone").tag("apple"); ForEach(Services.offered(waiting: Model.waiting)) { Text($0.maker.isEmpty || $0.maker == $0.name ? $0.name : "\($0.name) (\($0.maker))").tag($0.id) }; Text(Demo.name).tag(Demo.id) }.pickerStyle(.inline).labelsHidden() } footer: { Text(Services.independent).foregroundStyle(Ink.soft).accessibilityIdentifier("independent") }.row()
            if id == "apple" { Section { if let m = AppleBrain.missing { Text(m).foregroundStyle(Ink.ask).accessibilityIdentifier("apple-missing") } else { Text("Free, without a key, and it works without internet. It is small: good for the calendar, reminders, messages and short questions, not for long or difficult work.") ; Button("Use it") { model.change { $0.service = "apple" }; done?() } } }.row() }
            else if id == Demo.id { Section { Text("It shows what SwoopDive does with your calendar, reminders, alarms, messages and web pages, with fixed orders. It needs no key and no internet service of an AI, and it understands nothing else."); Button("Use the demo") { model.change { $0.service = Demo.id }; done?() }.accessibilityIdentifier("use-demo") }.row() }
            else if let s = service {
                Section { if s.id == "other" { TextField("Address, like https://…/v1", text: $address).keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled().accessibilityIdentifier("address") }
                    SecureField(!given.isEmpty ? "Your key from just now. Put in another one to change it." : model.hasKey(id) ? "A key is kept. Put in a new one to change it." : s.id == "other" ? "Key, if it needs one" : "Key", text: $key).textInputAutocapitalization(.never).autocorrectionDisabled().textContentType(.oneTimeCode).accessibilityIdentifier("key") // no password of a website: otherwise iOS offers to store the key in Passwords, and from there it would go to other devices
                    Button(trying ? "Trying the key…" : "Use this") { go(s) }.disabled(trying || (s.id == "other" ? address.isEmpty : key.isEmpty && given.isEmpty && !model.hasKey(id))).accessibilityIdentifier("use")
                    if let w = wrong { Text(w).font(.subheadline).foregroundStyle(Ink.bad).accessibilityIdentifier("wrong") }
                } footer: { if s.id != "other" { Text("Use a key from your own account at \(s.maker), from its console. It stays in this iPhone's Keychain and goes only to \(URL(string: s.url)?.host() ?? s.maker). \(s.maker) bills you for what you use. You must be 18 or older.").foregroundStyle(Ink.soft) } else { Text("Any service that speaks OpenAI's format. Also a computer in your own network, for example with Ollama.").foregroundStyle(Ink.soft) } }.row()
                if model.settings.service == id, !model.models.isEmpty { Section("Model") { Picker("Model", selection: Binding(get: { model.settings.models[id] ?? "" }, set: { v in model.change { $0.models[id] = v } })) { ForEach(model.models, id: \.self) { Text($0).tag($0) } }.pickerStyle(.navigationLink) }.row() }
                Section { if model.settings.hasAgreed(id) { Button("Take back my agreement for \(s.maker.isEmpty ? "this service" : s.maker)") { model.takeBack(id) }.accessibilityIdentifier("take-back") }; if let u = URL(string: s.privacy), !s.privacy.isEmpty { Link("What \(s.maker) says about your data", destination: u).accessibilityIdentifier("their-privacy") }; if let u = URL(string: s.terms), !s.terms.isEmpty { Link("The terms of \(s.maker)", destination: u).accessibilityIdentifier("their-terms") } } footer: { Text(model.settings.hasAgreed(id) ? "You have agreed that your words go there. When you take it back, nothing more goes there, and the next order asks again." : "Before the first word goes there, SwoopDive asks you.").foregroundStyle(Ink.soft) }.row()
                if model.hasKey(id) { Section { Button("Remove the key from this iPhone", role: .destructive) { model.forgetKey(id) } }.row() }
            }
        }.glassy().navigationTitle("The AI behind it").navigationBarTitleDisplayMode(.inline).toolbar { if let done { ToolbarItem(placement: .cancellationAction) { Button("Close", action: done) } } }
            .onAppear { id = model.settings.service; address = model.settings.address }.onChange(of: id) { wrong = nil; key = ""; given = "" }.task { await model.loadModels() }
    }
    /** The field is empty from here on, also while the key is tried: whoever leaves the page with a key in it is offered by iOS to save it as a password. */
    private func go(_ s: Service) { if !key.isEmpty { given = key; key = "" }; trying = true; wrong = nil; Task { let k = given.isEmpty ? Keys.read(s.id) ?? "" : given; wrong = await model.connect(s, key: k, address: address); trying = false; if wrong == nil { given = ""; done?() } } }
}

struct ClearRow: View { @State private var state = 0
    var body: some View { Button(["Clear the browser", "Clearing…", "The browser is empty"][state], role: .destructive) { state = 1; Task { await Browser.shared.clear(); state = 2 } }.disabled(state != 0).accessibilityIdentifier("web-clear") }
}

/** What is typed here is taken as long as it is a name that SwoopDive may have. */
struct NameRow: View {
    @Environment(Model.self) private var model; @State private var name = ""
    var body: some View { TextField("My name", text: $name).accessibilityLabel("My name").onAppear { name = model.settings.name }.onChange(of: name) { let n = name.trimmingCharacters(in: .whitespacesAndNewlines); if !n.isEmpty, n.count <= 24, Settings.mayBeCalled(n) { model.change { $0.name = n } } }; if !Settings.mayBeCalled(name) { Text("I cannot be called so: that is the name of somebody else.").font(.footnote).foregroundStyle(Ink.ask) } }
}

struct LanguageRow: View {
    @Binding var language: String
    private static let all = ["en-US", "en-GB", "en-IN", "de-DE", "fr-FR", "es-ES", "es-MX", "it-IT", "pt-BR", "pt-PT", "nl-NL", "pl-PL", "cs-CZ", "sv-SE", "da-DK", "nb-NO", "fi-FI", "tr-TR", "ru-RU", "uk-UA", "ro-RO", "hu-HU", "el-GR", "ar-SA", "he-IL", "hi-IN", "bn-BD", "ur-PK", "id-ID", "ms-MY", "vi-VN", "th-TH", "zh-CN", "zh-TW", "yue-HK", "ja-JP", "ko-KR"]
    var body: some View { Picker("I listen in", selection: $language) { Text("The iPhone's language").tag(""); ForEach(Self.all + (language.isEmpty || Self.all.contains(language) ? [] : [language]), id: \.self) { Text(Locale.current.localizedString(forIdentifier: $0) ?? $0).tag($0) } }.pickerStyle(.navigationLink) }
}
struct VoiceView: View {
    @Environment(Model.self) private var model; @State private var all: [Voices.Voice] = []
    private var list: [Voices.Voice] { let b = model.listens.prefix { $0 != "-" }; return all.filter { !$0.odd && $0.language.prefix { $0 != "-" } == b }.sorted { ($1.quality, $0.name) < ($0.quality, $1.name) } }
    var body: some View {
        Form { Section { row("", "The best one on this iPhone", ""); ForEach(list, id: \.id) { v in row(v.id, v.name, [Locale.current.localizedString(forIdentifier: v.language) ?? v.language, v.quality == 3 ? "premium" : v.quality == 2 ? "enhanced" : ""].filter { !$0.isEmpty }.joined(separator: ", ")) } } footer: { Text("Better voices can be loaded in the iPhone's settings under Accessibility, Spoken Content, Voices. They are free.").foregroundStyle(Ink.soft) }.row() }.glassy().navigationTitle("Voice").task { all = await model.voices() }
    }
    private func row(_ id: String, _ n: String, _ about: String) -> some View { Button { model.change { $0.voice = id } } label: { HStack { VStack(alignment: .leading) { Text(n); if !about.isEmpty { Text(about).font(.footnote).foregroundStyle(Ink.soft) } }; Spacer(); if model.settings.voice == id { Image(systemName: "checkmark").foregroundStyle(Ink.sea) } } } }
}

struct MemoryView: View { @Environment(Model.self) private var model; @State private var text = ""; @State private var said: String?
    var body: some View { Form { Section { HStack { TextField("Something I should know", text: $text, axis: .vertical).accessibilityIdentifier("fact"); Button("Keep") { said = model.remember(text); text = "" }.disabled(text.isEmpty) }; if let s = said, s.hasPrefix("Not") || s.hasPrefix("That") { Text(s).font(.footnote).foregroundStyle(Ink.ask) } }.row(); Section { ForEach(model.memory, id: \.self) { Text($0) }.onDelete { model.drop(memory: $0) } } footer: { Text(model.memory.isEmpty ? "Nothing yet. Say “remember that…”." : "Swipe to the left to delete.").foregroundStyle(Ink.soft) }.row() }.glassy().navigationTitle("What I remember") }
}
struct SkillsView: View { @Environment(Model.self) private var model; @State private var new: Skill?
    var body: some View {
        Form { Section { ForEach(model.skills) { k in NavigationLink { SkillEdit(skill: k) } label: { VStack(alignment: .leading) { Text(k.name); Text(k.when).font(.footnote).foregroundStyle(Ink.soft) }.opacity(k.on ? 1 : 0.5) } }.onDelete { var l = model.skills; l.remove(atOffsets: $0); model.put(l) } } footer: { Text("A skill is a way of doing something in your own words: when I use it, and how it is done. You can also just tell me: “When I say good night, …”.").foregroundStyle(Ink.soft) }.row() }.glassy().navigationTitle("Skills").toolbar { NavigationLink { SkillEdit(skill: Skill(name: "", when: "", text: "")) } label: { Image(systemName: "plus") }.accessibilityLabel("New skill") }
    }
}
struct SkillEdit: View { @Environment(Model.self) private var model; @Environment(\.dismiss) private var dismiss; @State var skill: Skill
    var body: some View { Form { Section { TextField("Name", text: $skill.name); TextField("When to use it", text: $skill.when, axis: .vertical); TextField("How it is done", text: $skill.text, axis: .vertical).lineLimit(5...20); Toggle("On", isOn: $skill.on) }.row() }.glassy().navigationTitle(skill.name.isEmpty ? "New skill" : skill.name).toolbar { Button("Keep") { var l = model.skills; if let i = l.firstIndex(where: { $0.id == skill.id }) { l[i] = skill } else { l.append(skill) }; model.put(l); dismiss() }.disabled(skill.name.isEmpty || skill.text.isEmpty) } }
}
struct TalksView: View { @Environment(Model.self) private var model; @Environment(\.dismiss) private var dismiss
    var body: some View { NavigationStack { List { ForEach(model.chats) { c in Button { model.open(c); dismiss() } label: { VStack(alignment: .leading) { Text(c.title); Text(c.at, format: .relative(presentation: .named)).font(.footnote).foregroundStyle(Ink.soft) } } }.onDelete { $0.map { model.chats[$0].id }.forEach(model.drop) }.row() }.overlay { if model.chats.isEmpty { Text("No talks yet.").foregroundStyle(Ink.soft) } }.glassy().navigationTitle("Talks").navigationBarTitleDisplayMode(.inline).toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } } } }
}

/** The privacy policy, in the app itself (App Review 5.1.1). */
struct PrivacyView: View {
    static let parts: [(String, String)] = [
        ("The microphone", "It is on only after you switched it on, and then the ring around the round button is green. It goes off when you press the button again, when you leave SwoopDive, and after three minutes without a word."),
        ("What stays on this iPhone", "Your voice: it is turned into words on the iPhone and not kept. Your talks, what SwoopDive remembers, your skills and settings: files of this app, which stay until you delete them here or delete the app. If you back up your iPhone, for example to iCloud, they are part of that backup. Your keys: in the iPhone's Keychain, only on this iPhone."),
        ("What goes to an AI service", "With Apple's model on the iPhone, and in the demo: nothing. Plain orders, such as an alarm, a timer, a reminder or a call, are done by the iPhone itself and go to no service either. With a service that you choose: what you say or type, the talk so far, what SwoopDive remembers, and what an order needs, for example calendar entries, the names of contacts, pages or pictures. Words of other people can stand in all of these. Numbers and mail addresses from your contacts stay on the iPhone. It goes directly from the iPhone to that service with your own key, after you have agreed. What the service does with it stands in its own terms; Settings, AI shows the way to them. There you can also take back your agreement: then nothing more goes there."),
        ("Web pages", "Pages are loaded straight from the iPhone. Their owners see your visit, as with every browser. What they keep here, such as cookies and sign-ins, stays in SwoopDive until you clear the browser in Settings. Words that you type into its line instead of an address go to the search page DuckDuckGo. An AI service works there only after you have allowed it. Then it gets the words of the page in front, and a picture of it when it needs one. In such a picture passwords, cards, codes and parts of other websites are black, and of a page where one pays there is none. While it is your turn, nothing of the page goes to it."),
        ("What Akron Logic gets", "Only a report that you send yourself: choose “Report this answer” under an answer, see every word of it, and press Send. It holds no name, no account and no number of your iPhone, and it is deleted after 90 days. Otherwise nothing: there is no account, no advertising, no counting of what you do, and no server of ours in between."),
        ("Permissions", "SwoopDive asks for the microphone, calendar, reminders, contacts and alarms once, when you first start it, and for the camera when you first want a photo taken. You decide each one, and you can change it in Settings."),
        ("Deleting", "Delete talks, memory, skills and keys in the app. Delete the app's keys before you delete the app: iOS may keep them in the Keychain."),
        ("Who is responsible", "Akron Logic."),
    ]
    var body: some View { Form { ForEach(Self.parts, id: \.0) { p in Section(p.0) { Text(p.1).textSelection(.enabled) }.row() }
        Section("Questions") { Link("contact@akronlogic.com", destination: URL(string: "mailto:contact@akronlogic.com")!); Link("Help and contact", destination: URL(string: "https://swoopdive.com/support")!); Link("This page on the web", destination: URL(string: "https://swoopdive.com/privacy-phone")!).accessibilityIdentifier("privacy-web") }.row() }.glassy().navigationTitle("Your data").navigationBarTitleDisplayMode(.inline) }
}
