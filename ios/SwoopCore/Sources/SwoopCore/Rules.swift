import Foundation

/** What the user is told before something is done: three seconds before deleting what the order never named; a question before something is sent, bought, accepted or changed in an account. Everything else is done at once.
 * `seconds` nil: a question. It has no clock, and only the user's yes goes on. Silence is no yes, and nothing that an AI or a page says is one. */
public struct Pause: Sendable, Equatable { public let words: String; public let seconds: Double?; public init(words: String, seconds: Double?) { self.words = words; self.seconds = seconds } }

public enum Rules {
    public static let seconds = 3.0
    static let PAYS = #"(?<!\p{L})(?:pay|pays|payment|buy|purchase|order|checkout|transfer|send money|donate|bezahl\p{L}*|zahl\p{L}*|kauf\p{L}*|überweis\p{L}*|pagar|pago|comprar|payer|paiement|acheter|paga|płac\p{L}*|zapłać|kup|оплат\p{L}*|купи\p{L}*|পেমেন্ট|কিনো|भुगतान|खरीद\p{L}*)(?!\p{L})"#
    static let ALL = #"(?<!\p{L})(?:all|every|everything|alle|alles|tous|toutes|tout|todos|todas|todo|tutti|tutto|wszystk\p{L}*|все|всё|সব|सब|सभी)(?!\p{L})"#

    /** `thing`: the title of what would go. */
    public static func pause(_ c: Call, thing: String, order: String) -> Pause? {
        switch c.name {
        case "calendar_delete", "reminder_delete": return named(thing, in: order) ? nil : Pause(words: "In three seconds I delete “\(thing)”.", seconds: seconds)
        case "chat": return c.args["do"].string == "delete_all" && order.range(of: ALL, options: [.regularExpression, .caseInsensitive]) == nil ? Pause(words: "In three seconds I delete all our talks.", seconds: seconds) : nil
        case "shortcut_run":
            let t = "\(thing) \(c.args["input"].string ?? "")"; func has(_ p: String) -> Bool { t.range(of: p, options: [.regularExpression, .caseInsensitive]) != nil }
            return has(PAYS) ? Pause(words: "Shall I run “\(thing)”? It may pay something.", seconds: nil) : has(SENDS) ? Pause(words: "Shall I run “\(thing)”? It may send something.", seconds: nil) : nil
        default: return nil
        }
    }
    static func words(_ w: String, _ signs: String = "") -> String { #"(?<!\p{L})(?:"# + w + #")(?!\p{L})"# + (signs.isEmpty ? "" : "|" + signs) }
    static let SENDS = words(#"send|submit|post|publish|share|reply|comment|tweet|apply|sign up|register|subscribe|join|book|reserve|request|upload|senden|sende|absenden|abschicken|schicke\p{L}*|posten|veröffentliche\p{L}*|teilen|antworten|kommentieren|bewerben|registrieren|abonnieren|buchen|reservieren|beantragen|hochladen|envoyer|envoie|publier|partager|répondre|s'inscrire|réserver|enviar|publicar|compartir|compartilhar|responder|registrarse|reservar|invia\p{L}*|pubblica\p{L}*|condividi|rispondi|iscriviti|prenota|wyślij|wysłać|opublikuj|udostępnij|odpowiedz|zarejestruj\p{L}*|zarezerwuj|отправ\p{L}*|опубликовать|поделиться|ответить|зарегистрироваться|забронировать|gönder|paylaş|yayınla|kaydol"#, "পাঠা|পোস্ট|প্রকাশ|भेज|पोस्ट|प्रकाशित|送信|投稿|発送|发送|發送|发布|提交|보내기|전송|게시|إرسال|نشر")
    static let ACCEPTS = words(#"accept|i accept|agree|i agree|consent|allow all|accept all|zustimmen|stimme zu|akzeptieren|einverstanden|accepter|j'accepte|aceptar|acepto|aceitar|aceito|accetta\p{L}*|akceptuj\p{L}*|zgadzam się|принять|принимаю|соглас\p{L}*|kabul et|kabul ediyorum"#, "সম্মত|গ্রহণ|स्वीकार|सहमत|同意|承諾|동의|أوافق|موافق")
    static let TERMS = words(#"terms|conditions|privacy policy|contract|agb|nutzungsbedingungen|datenschutz\p{L}*|vertrag|conditions générales|contrat|términos|condiciones|contrato|termos|termini|condizioni|contratto|regulamin|umow\p{L}*|услови\p{L}*|договор"#, "শর্ত|शर्त|利用規約|条款")
    static let DELETES = words(#"delete|remove|erase|deactivate|close account|cancel (?:subscription|membership|order|booking|plan)|unsubscribe|löschen|entfernen|kündigen|stornieren|deaktivieren|supprimer|résilier|eliminar|borrar|cancelar suscripción|excluir|elimina|cancella|usuń|удалить|sil|hesabı kapat"#, "মুছ|हटा|मिटा|削除|删除|삭제|حذف")
    static let SAVES = words(#"save|save changes|update|change|confirm|continue|done|speichern|ändern|bestätigen|übernehmen|enregistrer|modifier|confirmer|guardar|cambiar|confirmar|salvar|salva|conferma|zapisz|zmień|potwierdź|сохранить|изменить|подтвердить|kaydet|değiştir"#, "সংরক্ষণ|सहेज|保存|変更|저장|حفظ")
    static let ACCOUNT = words(#"account|accounts|profile|settings|security|billing|payment methods|konto|kontoeinstellungen|profil|einstellungen|sicherheit|compte|paramètres|sécurité|cuenta|perfil|ajustes|configuración|conta|configurações|impostazioni|ustawienia|аккаунт|профиль|настройки|hesap|ayarlar"#, "অ্যাকাউন্ট|সেটিংস|खाता|सेटिंग|アカウント|設定|账户|设置|계정|설정|الحساب|الإعدادات")
    static let SECRET = words(#"password|passcode|pin|passwort|kennwort|mot de passe|contraseña|clave|senha|parola|hasło|hasła|пароль|пароля|şifre"#, "পাসওয়ার্ড|पासवर्ड|パスワード|密码|비밀번호|كلمة المرور")

    /** What the app itself says about a press on a web page. What goes out, what costs money and what SwoopDive does not help to get is decided by the rules that both phones share (Gate.swift); here stands what they do not know: how a page says it in other ways, and the questions before accepting, deleting and changing an account. */
    public enum Web: Sendable, Equatable {
        case free
        /** It lets something go out: the shared rules ask the user about this very text. */
        case sends
        /** It costs money: the shared rules give it to the user, or end the job. */
        case pays
        /** Only after the user's yes to these words. */
        case ask(String, Kind)
        /** Not by SwoopDive: the page is given to the user. */
        case theirs(String)
        public enum Kind: String, Sendable { case accept = "ask", delete }
    }
    /** The app decides this from what stands on the page, whatever the AI says of it. A page can call things by other names: that is why, where a text was written and a button has no words, the user is asked as well. */
    static func web(_ t: Reading.Thing, _ r: Reading) -> Web {
        func has(_ x: String, _ p: String) -> Bool { x.range(of: p, options: [.regularExpression, .caseInsensitive]) != nil }
        let name = "\(t.name) \(t.says)", button = ["button", "file"].contains(t.kind) || t.press, called = Reading.flat(t.name.isEmpty ? t.says : t.name, 80), site = r.host, heads = ([r.title] + r.things.filter { $0.kind == "heading" }.map(\.name)).joined(separator: " | ")
        if button, r.things.contains(where: { $0.kind == "secret" && $0.filled }) || (has(name, SECRET) || has(heads, SECRET)) && has(name, SAVES) { return .theirs("The last step with a password or a card is the user's.") }
        if button, r.marks.contains("pay") || has(name, PAYS) { return .pays }; if t.kind == "link", has(name, PAYS), r.marks.contains("pay") { return .pays }
        let texts = r.things.contains { $0.kind == "field" && !$0.value.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
        if button, has(name, SENDS) || texts && name.trimmingCharacters(in: .whitespaces).isEmpty || texts && t.marks.contains("differs") { return .sends }
        if has(name, ACCEPTS) || ["check", "switch", "radio"].contains(t.kind) && has(name, TERMS) { return .ask("Shall I accept this on \(site)? “\(called)”", .accept) }
        if has(name, DELETES) { return .ask("Shall I press “\(called)” on \(site)?", .delete) }
        if button, has("\(r.place) \(heads)", ACCOUNT), has(name, SAVES) { return .ask("Shall I change this in your account on \(site)? “\(called)”", .accept) }
        return .free
    }
    /** "Delete post" sends nothing, though its name has both words. */
    static func deletes(_ name: String) -> Bool { name.range(of: DELETES, options: [.regularExpression, .caseInsensitive]) != nil }
    /** The question before something goes out: to whom, what, and where, all of it. What a page says of itself stands in quotation marks. */
    static func goesOut(to: String, text: String, button: String, sends: Bool = true, _ r: Reading) -> String {
        let b = button.isEmpty ? "the button without words" : "“\(Reading.flat(button, 80))”"; if text.isEmpty { return "Shall I press \(b) on \(r.host)?" }
        return "\(to.isEmpty ? "For whom this is, the page does not say. It calls itself “\(Reading.flat(r.title, 80))”." : "To: “\(Reading.flat(to, 200))”")\nText: “\(text.replacingOccurrences(of: "“", with: "'").replacingOccurrences(of: "”", with: "'"))”\nShall I press \(b) on \(r.host)\(sends ? " and send it?" : "? This text can go out with it.")"
    }

    /** Did the order name it, or everything? "Delete the dentist" names "Dentist, Dr. Moss". */
    static func named(_ thing: String, in order: String) -> Bool {
        if order.range(of: ALL, options: [.regularExpression, .caseInsensitive]) != nil { return true }
        let o = Set(Words.flat(order).split(separator: " ").map(String.init)); let filler: Set<String> = ["the", "and", "with", "for", "from", "der", "die", "das", "und", "mit", "les", "des", "una", "los", "las", "delete", "remove", "cancel", "appointment", "meeting", "event", "reminder", "termin", "entry"]
        let w = Words.flat(thing).split(separator: " ").map(String.init).filter { $0.count >= 3 && !filler.contains($0) }
        return w.contains { x in o.contains(x) || (x.count >= 5 && o.contains { $0.count >= 5 && ($0.hasPrefix(x) || x.hasPrefix($0)) }) }
    }
}
