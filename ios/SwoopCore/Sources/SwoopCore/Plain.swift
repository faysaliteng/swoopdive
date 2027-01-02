import Foundation
import NaturalLanguage

/** An order that needs no AI: an alarm, a timer, a reminder, a day of the calendar, a call, an app, a way, a search. What the words mean is decided by the file that both phones share (phones/orders.js); here the iPhone does it, and says the time in full, so that a wrong guess is heard. Nothing of it leaves the iPhone for an AI. */
public struct Plain: Brain {
    public var small: Bool { false }; public var fixed: Bool { true }
    /** For somebody who has no AI yet. */
    public static let ideas = ["What is on my calendar today?", "Set a timer for ten minutes", "Remind me tomorrow at nine to water the plants", "Show me the way to Central Park"]
    enum Deed: Sendable { case step(String, JSONValue, String), day(String, String, String), say(String) }
    let deed: Deed, language: String

    public func work(_ talk: inout Talk, tools: [Tool], run: @escaping @Sendable (Call) async throws -> Result1, words: @escaping @Sendable (String) async -> Void) async throws {
        func step(_ n: String, _ a: JSONValue) async throws -> Result1 { try await run(Call(id: UUID().uuidString, name: n, args: a)) }
        let t: String
        switch deed {
        case .say(let s): t = s
        case .step(let n, let a, let good): let r = try await step(n, a); t = r.failed ? Demo.trouble(r) : good
        case .day(let from, let to, let day): let r = try await step("calendar_look", ["from": .string(from), "to": .string(to)]); t = r.failed ? Demo.trouble(r) : Self.list(r.text, day, language)
        }
        try Task.checkCancellation(); await words(t); var a = Answer(); a.text = t; talk.add(a)
    }

    /** nil: no such order, or not one that is certain. `search`: SwoopDive's own browser is there. `alone`: no AI is there, so the person hears why it cannot be done. `here`: the region, for how times are written. */
    static func read(_ text: String, now: Date, zone: TimeZone, phone: String, gate: Gate, hands: any Hands, search: Bool, alone: Bool, here: Locale = .current) async -> Plain? {
        var c = Calendar(identifier: .gregorian); c.timeZone = zone; guard let o = await Order.read(text, now: now, calendar: c, phone: phone, gate: gate) else { return nil }; let l = o.language, w = Words1(l, here, zone)
        func iso(_ d: DateComponents) -> String { d.hour == nil ? String(format: "%04d-%02d-%02d", d.year ?? 0, d.month ?? 0, d.day ?? 0) : String(format: "%04d-%02d-%02dT%02d:%02d", d.year ?? 0, d.month ?? 0, d.day ?? 0, d.hour ?? 0, d.minute ?? 0) }
        func time(_ a: Order.When) -> String { a.seconds > 0 ? w.time(now.addingTimeInterval(Double(a.seconds)), true) : c.date(from: a.at).map { w.time($0, a.timed) } ?? iso(a.at) }
        func week(_ d: [Int]) -> String { d.isEmpty ? "" : " " + w.say("weekly", w.days(d)) }
        func done(_ n: String, _ a: JSONValue, _ good: String) -> Plain { Plain(deed: .step(n, a, good), language: l) }; func no(_ s: String) -> Plain? { alone ? Plain(deed: .say(s), language: l) : nil }
        switch o.what {
        case .alarm(let a): var q: [String: JSONValue] = a.seconds > 0 ? ["seconds": .number(Double(a.seconds))] : ["at": .string(iso(a.at))]; if !a.days.isEmpty { q["days"] = .string(Week.write(a.days)) }; return done("alarm_set", .object(q), w.say("alarm", time(a)) + week(a.days))
        case .timer(let s, let label): return done("alarm_set", ["seconds": .number(Double(s)), "title": .string(label)], w.say("timer", w.long(s)))
        case .remind(let t, let a):
            guard let a else { return done("reminder_add", ["title": .string(t)], w.say("list", t)) }; let due = a.seconds > 0 ? When.write(now.addingTimeInterval(Double(a.seconds)), zone: zone) : iso(a.at); var q: [String: JSONValue] = ["title": .string(t), "due": .string(due)]; if !a.days.isEmpty { q["days"] = .string(Week.write(a.days)) }
            return done("reminder_add", .object(q), w.say("remind", t, time(a)) + week(a.days))
        case .agenda(let d): guard let day = c.date(from: d), let next = c.date(byAdding: .day, value: 1, to: day) else { return nil }; return Plain(deed: .day(When.write(day, zone: zone), When.write(next, zone: zone), w.time(day, false)), language: l)
        case .call(let who):
            if who.contains(where: \.isNumber), Doer.digits(who).count > 2 { return done("call", ["number": .string(who)], w.say("call", who)) }
            let found: [Person]; do { found = try await hands.people(who) } catch { return no(Demo.trouble(Result1(id: "", name: "", text: error.localizedDescription, failed: true))) }
            let same = found.filter { Words.flat($0.name) == Words.flat(who) }; if same.count == 1, let n = same[0].numbers.first { return done("call", ["number": .string(n.value)], w.say("call", same[0].name + (same[0].numbers.count > 1 && !n.label.isEmpty ? " (\(n.label))" : ""))) } // never the nearest name; the iPhone asks before it rings
            return no(w.say("nobody", who) + (found.isEmpty ? "" : " " + w.say("near", found.prefix(4).map(\.name).joined(separator: ", "))))
        case .open(let app): guard Apps.address(app) != nil else { return no(w.say("closed", app)) }; return done("open", ["what": .string(app)], w.say("open", app))
        case .route(let to, let by): var q: [String: JSONValue] = ["to": .string(to)]; if let b = ["car": "car", "walk": "foot", "bike": "bike", "transit": "train"][by] { q["by"] = .string(b) }; return done("route", .object(q), w.say("route", to))
        case .search(let what): return search ? done("web_open", ["where": .string(what)], w.say("search", what)) : done("open", ["what": .string(Web.SEARCH + Doer.quoted(what))], w.say("search", what))
        case .never(let why): return Plain(deed: .say(never(why, l)), language: l)
        }
    }

    /** The lines of calendar_look are written for an AI: here a person hears them. */
    static func list(_ t: String, _ day: String, _ l: String) -> String {
        let w = Words1(l); let p = /^(.+) — (?:\w+ )?\d{4}-\d\d-\d\dT(\d\d:\d\d) to (\d{4}-\d\d-\d\d)T(\d\d:\d\d)(, all day)?(?:, at (.+?))?(?:, notes: .*)? \[id [^\]]*\]$/
        let all = t.split(separator: "\n").compactMap { x -> String? in guard let m = x.wholeMatch(of: p) else { return nil }; return "\(m.5 != nil ? w.say("whole") : "\(m.2) – \(m.4)")  \(m.1)\(m.6.map { ", \($0)" } ?? "")" }; return all.isEmpty ? w.say("free", day) : w.say("day", day) + "\n" + all.joined(separator: "\n")
    }
    /** What SwoopDive does not help to get, in the language of the order. */
    static func never(_ why: String, _ l: String) -> String { Words1(l).say("never") + " " + Words1(l).say(["tobacco", "cannabis", "drugs", "weapons", "betting"].contains(why) ? why : "other") }
    static func language(of t: String) -> String { let r = NLLanguageRecognizer(); r.processString(t); return r.dominantLanguage?.rawValue ?? "en" }
    static let languages = ["en", "de", "fr", "es", "pt", "it", "hi", "bn"]
}

/** Days of the week as numbers, Monday is 1, and as the steps write them. */
enum Week {
    static let names = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
    static func write(_ d: [Int]) -> String { d.filter { (1...7).contains($0) }.map { names[$0 - 1] }.joined(separator: ", ") }
    /** nil: there is something in it that is no day. */
    static func read(_ t: String) -> [Int]? { let w = t.lowercased().split { !$0.isLetter }.filter { $0 != "and" }.map { $0.prefix(3) }; let n = w.compactMap { x in names.firstIndex { $0 == x }.map { $0 + 1 } }; return n.count == w.count ? Array(Set(n)).sorted() : nil }
}

/** Short sentences of the iPhone in the languages in which it understands orders. Names and times stand behind a colon, so they need no other form. */
struct Words1: Sendable {
    let l: String, place: Locale, zone: TimeZone
    init(_ l: String, _ here: Locale = .current, _ zone: TimeZone = .current) { self.l = Self.all[l] == nil ? "en" : l; var c = Locale.Components(locale: here); c.languageComponents = Locale.Language.Components(identifier: self.l); c.languageComponents.region = here.region; place = Locale(components: c); self.zone = zone }
    func say(_ k: String, _ a: String...) -> String { var t = Self.all[l]?[k] ?? Self.all["en"]![k]!; for (n, x) in a.enumerated().reversed() { t = t.replacingOccurrences(of: "%\(n + 1)", with: x) }; return t }
    func time(_ d: Date, _ timed: Bool) -> String { var f = Date.FormatStyle(locale: place, timeZone: zone).weekday(.wide).day().month(.wide); if timed { f = f.hour().minute() }; return d.formatted(f) }
    func long(_ s: Int) -> String { Duration.seconds(s).formatted(.units(allowed: [.hours, .minutes, .seconds], width: .wide).locale(place)) }
    func days(_ d: [Int]) -> String { var c = Calendar(identifier: .gregorian); c.locale = place; return d.map { c.standaloneWeekdaySymbols[$0 % 7] }.joined(separator: ", ") }
    static let all: [String: [String: String]] = [
        "en": ["alarm": "The alarm is set: %1.", "weekly": "Every week on these days: %1.", "timer": "The timer is running: %1.", "remind": "The reminder is set: “%1”, %2.", "list": "“%1” is on your reminders. You named no time, so nothing rings.", "day": "In your calendar, %1:", "free": "Nothing is in your calendar: %1.", "whole": "All day", "call": "Your iPhone asks you now whether to call: %1.", "nobody": "I found nobody with exactly this name and a number: %1. So I call nobody.", "near": "These I found: %1. Say the whole name.", "open": "It is open: %1.", "closed": "I do not know how to open this: %1. With a shortcut of this name in Apple's Shortcuts app you can open it.", "route": "The map shows the way: %1.", "search": "The search is open: %1.",
               "never": "I do not help with that:", "tobacco": "buying tobacco, vapes or anything with nicotine.", "cannabis": "buying cannabis.", "drugs": "buying medicine that needs a prescription.", "weapons": "buying weapons.", "betting": "betting and lotteries.", "other": "buying such things."],
        "de": ["alarm": "Der Wecker ist gestellt: %1.", "weekly": "Jede Woche an diesen Tagen: %1.", "timer": "Der Timer läuft: %1.", "remind": "Die Erinnerung steht: „%1“, %2.", "list": "„%1“ steht bei deinen Erinnerungen. Du hast keine Zeit genannt, also klingelt nichts.", "day": "In deinem Kalender, %1:", "free": "In deinem Kalender steht nichts: %1.", "whole": "Ganztägig", "call": "Dein iPhone fragt dich jetzt, ob es anrufen soll: %1.", "nobody": "Ich habe niemanden mit genau diesem Namen und einer Nummer gefunden: %1. Darum rufe ich niemanden an.", "near": "Diese habe ich gefunden: %1. Sag den ganzen Namen.", "open": "Es ist offen: %1.", "closed": "Ich weiß nicht, wie ich das öffne: %1. Mit einem Kurzbefehl dieses Namens in Apples App Kurzbefehle kannst du es öffnen.", "route": "Die Karte zeigt den Weg: %1.", "search": "Die Suche ist offen: %1.",
               "never": "Dabei helfe ich nicht:", "tobacco": "Tabak, Vapes oder etwas mit Nikotin kaufen.", "cannabis": "Cannabis kaufen.", "drugs": "Medikamente kaufen, für die man ein Rezept braucht.", "weapons": "Waffen kaufen.", "betting": "Wetten und Lotterien.", "other": "solche Dinge kaufen."],
        "fr": ["alarm": "Le réveil est réglé : %1.", "weekly": "Chaque semaine, ces jours-là : %1.", "timer": "Le minuteur tourne : %1.", "remind": "Le rappel est prêt : « %1 », %2.", "list": "« %1 » est dans vos rappels. Vous n'avez pas donné d'heure, donc rien ne sonnera.", "day": "Dans votre calendrier, %1 :", "free": "Il n'y a rien dans votre calendrier : %1.", "whole": "Toute la journée", "call": "Votre iPhone vous demande maintenant s'il doit appeler : %1.", "nobody": "Je n'ai trouvé personne avec exactement ce nom et un numéro : %1. Je n'appelle donc personne.", "near": "J'ai trouvé : %1. Dites le nom entier.", "open": "C'est ouvert : %1.", "closed": "Je ne sais pas ouvrir cela : %1. Avec un raccourci de ce nom dans l'app Raccourcis d'Apple, vous pouvez l'ouvrir.", "route": "Le plan montre le chemin : %1.", "search": "La recherche est ouverte : %1.",
               "never": "Je n'aide pas à cela :", "tobacco": "acheter du tabac, des vapoteuses ou de la nicotine.", "cannabis": "acheter du cannabis.", "drugs": "acheter des médicaments sur ordonnance.", "weapons": "acheter des armes.", "betting": "les paris et les loteries.", "other": "acheter ce genre de choses."],
        "es": ["alarm": "La alarma está puesta: %1.", "weekly": "Cada semana en estos días: %1.", "timer": "El temporizador está en marcha: %1.", "remind": "El recordatorio está puesto: «%1», %2.", "list": "«%1» está en tus recordatorios. No dijiste una hora, así que no sonará nada.", "day": "En tu calendario, %1:", "free": "No hay nada en tu calendario: %1.", "whole": "Todo el día", "call": "Tu iPhone te pregunta ahora si debe llamar: %1.", "nobody": "No encontré a nadie con exactamente este nombre y un número: %1. Así que no llamo a nadie.", "near": "Encontré: %1. Di el nombre completo.", "open": "Está abierto: %1.", "closed": "No sé cómo abrir esto: %1. Con un atajo de este nombre en la app Atajos de Apple puedes abrirlo.", "route": "El mapa muestra el camino: %1.", "search": "La búsqueda está abierta: %1.",
               "never": "Con eso no ayudo:", "tobacco": "comprar tabaco, vapeadores o algo con nicotina.", "cannabis": "comprar cannabis.", "drugs": "comprar medicamentos que necesitan receta.", "weapons": "comprar armas.", "betting": "apuestas y loterías.", "other": "comprar esas cosas."],
        "pt": ["alarm": "O alarme está marcado: %1.", "weekly": "Toda semana nestes dias: %1.", "timer": "O temporizador está correndo: %1.", "remind": "O lembrete está marcado: “%1”, %2.", "list": "“%1” está nos seus lembretes. Você não disse a hora, então nada vai tocar.", "day": "Na sua agenda, %1:", "free": "Não há nada na sua agenda: %1.", "whole": "O dia todo", "call": "O seu iPhone pergunta agora se deve ligar: %1.", "nobody": "Não achei ninguém com exatamente este nome e um número: %1. Então não ligo para ninguém.", "near": "Achei: %1. Diga o nome inteiro.", "open": "Está aberto: %1.", "closed": "Não sei como abrir isto: %1. Com um atalho com este nome no app Atalhos da Apple você pode abrir.", "route": "O mapa mostra o caminho: %1.", "search": "A busca está aberta: %1.",
               "never": "Com isso eu não ajudo:", "tobacco": "comprar tabaco, vapes ou algo com nicotina.", "cannabis": "comprar cannabis.", "drugs": "comprar remédios que precisam de receita.", "weapons": "comprar armas.", "betting": "apostas e loterias.", "other": "comprar essas coisas."],
        "it": ["alarm": "La sveglia è impostata: %1.", "weekly": "Ogni settimana in questi giorni: %1.", "timer": "Il timer è partito: %1.", "remind": "Il promemoria è pronto: «%1», %2.", "list": "«%1» è nei tuoi promemoria. Non hai detto un orario, quindi non suonerà niente.", "day": "Nel tuo calendario, %1:", "free": "Non c'è niente nel tuo calendario: %1.", "whole": "Tutto il giorno", "call": "Il tuo iPhone ti chiede ora se deve chiamare: %1.", "nobody": "Non ho trovato nessuno con esattamente questo nome e un numero: %1. Quindi non chiamo nessuno.", "near": "Ho trovato: %1. Di' il nome intero.", "open": "È aperto: %1.", "closed": "Non so come aprire questo: %1. Con un comando rapido con questo nome nell'app Comandi Rapidi di Apple puoi aprirlo.", "route": "La mappa mostra la strada: %1.", "search": "La ricerca è aperta: %1.",
               "never": "In questo non aiuto:", "tobacco": "comprare tabacco, sigarette elettroniche o nicotina.", "cannabis": "comprare cannabis.", "drugs": "comprare medicine che richiedono una ricetta.", "weapons": "comprare armi.", "betting": "scommesse e lotterie.", "other": "comprare cose del genere."],
        "hi": ["alarm": "अलार्म लगा दिया है: %1।", "weekly": "हर हफ़्ते इन दिनों: %1।", "timer": "टाइमर चल रहा है: %1।", "remind": "रिमाइंडर लगा दिया है: “%1”, %2।", "list": "“%1” आपके रिमाइंडर में है। आपने समय नहीं बताया, इसलिए कुछ नहीं बजेगा।", "day": "आपके कैलेंडर में, %1:", "free": "आपके कैलेंडर में कुछ नहीं है: %1।", "whole": "पूरा दिन", "call": "आपका iPhone अब पूछता है कि कॉल करना है या नहीं: %1।", "nobody": "ठीक इस नाम और नंबर वाला कोई नहीं मिला: %1। इसलिए मैं किसी को कॉल नहीं करता।", "near": "ये मिले: %1। पूरा नाम बोलिए।", "open": "यह खुल गया है: %1।", "closed": "मुझे इसे खोलना नहीं आता: %1। Apple के Shortcuts ऐप में इसी नाम का शॉर्टकट बनाकर आप इसे खोल सकते हैं।", "route": "नक्शा रास्ता दिखा रहा है: %1।", "search": "खोज खुल गई है: %1।",
               "never": "इसमें मैं मदद नहीं करता:", "tobacco": "तंबाकू, वेप या निकोटीन वाली चीज़ें ख़रीदना।", "cannabis": "गांजा ख़रीदना।", "drugs": "पर्ची वाली दवाएँ ख़रीदना।", "weapons": "हथियार ख़रीदना।", "betting": "सट्टा और लॉटरी।", "other": "ऐसी चीज़ें ख़रीदना।"],
        "bn": ["alarm": "অ্যালার্ম দেওয়া হয়েছে: %1।", "weekly": "প্রতি সপ্তাহে এই দিনগুলোতে: %1।", "timer": "টাইমার চলছে: %1।", "remind": "রিমাইন্ডার দেওয়া হয়েছে: “%1”, %2।", "list": "“%1” আপনার রিমাইন্ডারে আছে। আপনি সময় বলেননি, তাই কিছু বাজবে না।", "day": "আপনার ক্যালেন্ডারে, %1:", "free": "আপনার ক্যালেন্ডারে কিছু নেই: %1।", "whole": "সারা দিন", "call": "আপনার iPhone এখন জিজ্ঞেস করছে কল করবে কি না: %1।", "nobody": "ঠিক এই নামে নম্বরসহ কাউকে পাইনি: %1। তাই কাউকে কল করছি না।", "near": "এদের পেয়েছি: %1। পুরো নাম বলুন।", "open": "এটা খোলা হয়েছে: %1।", "closed": "এটা কীভাবে খুলতে হয় জানি না: %1। Apple-এর Shortcuts অ্যাপে এই নামের শর্টকাট থাকলে খুলতে পারবেন।", "route": "ম্যাপ পথ দেখাচ্ছে: %1।", "search": "সার্চ খোলা হয়েছে: %1।",
               "never": "এতে আমি সাহায্য করি না:", "tobacco": "তামাক, ভেপ বা নিকোটিনের কিছু কেনা।", "cannabis": "গাঁজা কেনা।", "drugs": "প্রেসক্রিপশন লাগে এমন ওষুধ কেনা।", "weapons": "অস্ত্র কেনা।", "betting": "বাজি ও লটারি।", "other": "এমন জিনিস কেনা।"],
    ]
}
