import Foundation
import os

/** What the user is told before something is done: three seconds before deleting what the order never named; a question before something is sent, bought, accepted or changed in an account. Everything else is done at once.
 * `seconds` nil: a question. It has no clock, and only the user's yes goes on. Silence is no yes, and nothing that an AI or a page says is one. */
public struct Pause: Sendable, Equatable { public let words: String; public let seconds: Double?; public init(words: String, seconds: Double?) { self.words = words; self.seconds = seconds } }

/** The question that stands on the screen, and whether an answer can be meant for it. Two steps in one answer of an AI ask one right after the other, in the same place: the second tap of a double tap, or a word that was said before the question stood there, is no yes to it. A no counts at once. */
public struct Standing: Sendable {
    /** Nobody reads a question and answers it in less. */
    public static let READ = 0.6
    private var words = "", since = -Double.infinity; public init() {}
    public mutating func asks(_ w: String, at: Double) { words = w; since = at }
    /** `to`: the words that stood beside the button. `at`: when it was pressed, or when the last word was said. */
    public func counts(_ yes: Bool, to w: String? = nil, at: Double) -> Bool { (w == nil || w == words) && (!yes || at - since >= Self.READ) }
}

public enum Rules {
    public static let seconds = 3.0
    static let PAYS = words(#"pay|pays|payment|buy|purchase|order|checkout|transfer|send money|donate|bezahl\p{L}*|zahl\p{L}*|kauf\p{L}*|überweis\p{L}*|pagar|pago|comprar|payer|paiement|acheter|paga|płac\p{L}*|zapłać|kup|оплат\p{L}*|купи\p{L}*|"# + MORE, SIGNS)
    /** What the shared rules do not know by its name. A link that begins with one of these counts as well. */
    private static let MORE = #"jetzt bestellen|kostenpflichtig bestellen|bestellung (?:abschicken|absenden|aufgeben|abschließen)|commander|passer (?:la )?commande|valider (?:la )?commande|(?:finalizar|completar|tramitar) (?:la |el )?(?:compra|pedido)|realizar pedido|hacer (?:el )?pedido|fazer pedido|concluir (?:a )?compra|pagamento|pagare|acquista|acquistare|ordina ora|(?:invia|completa|conferma) (?:l')?ordine|betaal\p{L}*|betalen|koop nu|nu kopen|kopen|afrekenen|nu bestellen|bestel nu|bestelling plaatsen|kupuj\p{L}*|zamawiam\p{L}*|złóż zamówienie|zaplatit|koupit|objednat\p{L}*|potvrdit objednávku|betala|köp|köp nu|slutför köp\p{L}*|lägg beställning|beställ|betal|betal nå|betal nu|betaling|køb|køb nu|gennemfør køb|kjøp|kjøp nå|fullfør kjøp\p{L}*|bestil|bestil nu|legg inn bestilling|maksa|maksan|osta|osta nyt|tilaa|vahvista tilaus|öde|ödeme\p{L}*|satın al\p{L}*|sipariş ver|siparişi (?:tamamla|onayla|ver)|hemen al|заказать|оформить заказ|подтвердить заказ|сплат\p{L}*|придбати|замовити|оформити замовлення|plătește|plătiți|plată|cumpără|cumpărați|(?:finalizează|trimite|plasează) comanda|fizet\p{L}*|megveszem|megvásárl\p{L}*|megrendel\p{L}*|πληρω\p{L}*|αγορά|αγόρασε\p{L}*|ολοκλήρωση (?:αγοράς|παραγγελίας)|παραγγελία|bayar\p{L}*|pembayaran|beli|beli sekarang|buat pesanan|buat pesanan sekarang|thanh toán|mua|mua ngay|đặt hàng|trả tiền"#, SIGNS = "পেমেন্ট|কিনো|কিনুন|এখনই কিন|পরিশোধ কর|অর্ডার কর|भुगतान|पेमेंट|खरीद|ख़रीद|ऑर्डर कर|ادفع|الدفع|اشتر|شراء|إتمام الطلب|تأكيد الطلب|לתשלום|שלם|שלמו|תשלום|קנה|קנו|רכישה|בצע הזמנה|ادائیگی|خریدیں|ادا کریں|آرڈر کریں|ชำระเงิน|จ่ายเงิน|ซื้อ|สั่งซื้อ|支付|付款|购买|購買|结账|結帳|结算|下单|下單|提交订单|提交訂單|支払|購入|注文する|注文を確定|ご注文|レジに進む|결제|구매하기|구입하기|주문하기|바로구매", PAYLINK = #"^\s*(?:"# + words(MORE, SIGNS) + ")"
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
    /** Each list is made ready once: a page can have hundreds of things, and every one is looked at. */
    private static let ready = OSAllocatedUnfairLock<[String: NSRegularExpression]>(initialState: [:])
    static func has(_ x: String, _ p: String) -> Bool { guard let r = ready.withLock({ a in if let r = a[p] { return r as NSRegularExpression? }; a[p] = try? NSRegularExpression(pattern: p, options: .caseInsensitive); return a[p] }) else { return true }; return r.firstMatch(in: x, range: NSRange(x.startIndex..., in: x)) != nil } // a list that cannot be read: rather asked than gone
    static func words(_ w: String, _ signs: String = "") -> String { #"(?<!\p{L})(?:"# + w + #")(?!\p{L})"# + (signs.isEmpty ? "" : "|" + signs) }
    static let SENDS = words(#"send|submit|post|publish|share|reply|comment|tweet|apply|sign up|register|subscribe|join|book|reserve|request|upload|senden|sende|absenden|abschicken|schicke\p{L}*|posten|veröffentliche\p{L}*|teilen|antworten|kommentieren|bewerben|registrieren|abonnieren|buchen|reservieren|beantragen|hochladen|envoyer|envoie|publier|partager|répondre|s'inscrire|réserver|enviar|publicar|compartir|compartilhar|responder|registrarse|reservar|invia\p{L}*|pubblica\p{L}*|condividi|rispondi|iscriviti|prenota|wyślij|wysłać|opublikuj|udostępnij|odpowiedz|zarejestruj\p{L}*|zarezerwuj|отправ\p{L}*|опубликовать|поделиться|ответить|зарегистрироваться|забронировать|gönder|paylaş|yayınla|kaydol|poster|commenter|soumettre|transmettre|mandar|comentar|suscribirse|inscribirse|partilhar|subscrever|inscrever-se|commenta|inoltra|verzend\p{L}*|verstu\p{L}*|stuur\p{L}*|(?:bericht|reactie) plaatsen|^plaatsen(?=\s*$)|^plaats(?=\s*$)|reageer|reageren|^deel(?=\s*$)|^delen(?=\s*$)|indienen|beantwoord\p{L}*|publiceer\p{L}*|publiceren|inschrijven|reserveren|boeken|prześlij|odeslat|poslat|zveřejnit|publikovat|sdílet|odpovědět|rezervovat|registrovat|skicka\p{L}*|publicera|dela|svara|boka|prenumerera|registrera|udgiv|offentliggør|svar|besvar|publiser|kommenter|^del(?=\s*$)|tilmeld|abonner|lähetä|julkaise|jaa|vastaa|varaa|ilmoittaudu|rekisteröidy|yayımla|yanıtla|cevapla|ilet|abone ol|kayıt ol|başvur|rezervasyon yap|надісл\p{L}*|надсил\p{L}*|відправ\p{L}*|опублік\p{L}*|поділит\p{L}*|відповісти|зареєстр\p{L}*|заброн\p{L}*|trimite\p{L}*|publică|postează|distribuie|partajează|răspunde|rezervă|înscrie-te|abonează-te|küld\p{L}*|elküld\p{L}*|beküld\p{L}*|közzé\p{L}*|megoszt\p{L}*|válasz|válaszol\p{L}*|foglal\p{L}*|regisztr\p{L}*|αποστολή|στείλ\p{L}*|δημοσίευση|δημοσιεύ\p{L}*|κοινοποίηση|κοινή χρήση|απάντηση|υποβολή|εγγραφή|κράτηση|kirim\p{L}*|^posting(?=\s*$)|terbitkan|bagikan|balas|^daftar(?=\s*$)|langganan|hantar|siarkan|kongsi|gửi|đăng(?! nhập| xuất)|chia sẻ|trả lời|^رد(?=\s*$)"#, "পাঠা|পোস্ট|প্রকাশ|भेज|पोस्ट|प्रकाशित|送信|投稿|発送|发送|發送|发布|提交|보내기|전송|게시|إرسال|نشر|শেয়ার|উত্তর দিন|জমা দিন|शेयर|साझा|जवाब दें|जमा करें|सबमिट|أرسل|مشاركة|شارك|تعليق|تسجيل|שלח|שליחה|פרסם|פרסום|שתף|שיתוף|הגב|הרשמה|بھیج|پوسٹ|شیئر|جواب دیں|ส่ง|โพสต์|แชร์|ตอบกลับ|เผยแพร่|สมัคร|返信|共有|シェア|応募|予約|回复|回覆|發佈|發表|发表|送出|分享|預約|预约|답글|제출|공유|예약|신청")
    static let ACCEPTS = words(#"accept|accept\p{L}{1,4}|i accept|agree|i agree|consent|allow all|accept all|zustimmen|stimme zu|akzeptieren|einverstanden|accepter|j'accepte|aceptar|acepto|aceitar|aceito|accetta\p{L}*|akceptuj\p{L}*|zgadzam się|принять|принимаю|соглас\p{L}*|kabul et|kabul ediyorum|tout autoriser|permitir todo|permitir tudo|consenti tutt\p{L}*|accepteer\p{L}*|accepteren|akkoord|toestaan|sta toe|přijmout|přijímám|souhlas\p{L}*|povolit vše|acceptera|godkänn|jag godkänner|tillåt alla|accepterer|godkend\p{L}*|godta\p{L}*|samtykk\p{L}*|tillat alle|tillad alle|hyväksy\p{L}*|salli kaikki|прийняти|приймаю|погодж\p{L}*|дозволити все|sunt de acord|permite toate|elfogad\p{L}*|egyetért\p{L}*|αποδοχή|αποδέχομαι|συμφωνώ|terima(?! kasih)|setuju|menyetujui|izinkan semua|benarkan semua|chấp nhận|đồng ý|cho phép tất cả|zaakceptuj|zezwól na wszystkie|tümünü kabul et|разрешить все"#, "সম্মত|গ্রহণ|स्वीकार|सहमत|同意|承諾|동의|أوافق|موافق|মেনে নি|সম্মতি|मंज़ूर|मंजूर|أقبل|قبول|מסכים|מסכימה|מקבל|אשר הכל|متفق|ยอมรับ|ยินยอม|接受|許可|수락|허용")
    static let TERMS = words(#"terms|conditions|privacy policy|contract|agb|nutzungsbedingungen|datenschutz\p{L}*|vertrag|conditions générales|contrat|términos|condiciones|contrato|termos|termini|condizioni|contratto|regulamin|umow\p{L}*|услови\p{L}*|договор|voorwaarden|privacybeleid|podmínk\p{L}*|smlouv\p{L}*|villkor|avtal|integritetspolicy|vilkår\p{L}*|betingelser|aftale|ehdot|sopimu\p{L}*|şartlar\p{L}*|koşullar\p{L}*|sözleşme\p{L}*|договору|політик\p{L}*|termeni\p{L}*|condiții\p{L}*|feltétel\p{L}*|szerződés\p{L}*|όροι|όρους|σύμβαση|syarat|ketentuan|terma|perjanjian|điều khoản|hợp đồng"#, "শর্ত|शर्त|利用規約|条款|الشروط|العقد|תנאי|חוזה|شرائط|معاہدہ|ข้อกำหนด|เงื่อนไข|สัญญา|條款|合同|약관|계약|規約|契約|চুক্তি|अनुबंध|नियम और")
    static let DELETES = words(#"delete|remove|erase|deactivate|close account|cancel (?:subscription|membership|order|booking|plan)|unsubscribe|löschen|entfernen|kündigen|stornieren|deaktivieren|supprimer|résilier|eliminar|borrar|cancelar suscripción|excluir|elimina|cancella|usuń|удалить|sil|hesabı kapat|verwijder\p{L}*|wissen|opzeggen|annuleer abonnement|smazat|odstranit|zrušit (?:účet|předplatné|objednávku)|radera|ta bort|säg upp|slet|slett|slette|fjern|opsig|si opp|poista|irtisano|видалити|șterge\p{L}*|elimină|anulează (?:abonamentul|comanda)|törlés|töröl\p{L}*|eltávolít\p{L}*|lemond\p{L}*|διαγραφή|κατάργηση|hapus|padam|buang|xóa|xoá|gỡ bỏ|kaldır|aboneliği iptal et|удаление"#, "মুছ|हटा|मिटा|削除|删除|刪除|삭제|حذف|إزالة|מחק|מחיקה|הסר|مٹا|ہٹا|ลบ|解約|退会|注销|移除|제거|탈퇴|해지")
    static let SAVES = words(#"save|save changes|update|change|confirm|continue|done|speichern|ändern|bestätigen|übernehmen|enregistrer|modifier|confirmer|guardar|cambiar|confirmar|salvar|salva|conferma|zapisz|zmień|potwierdź|сохранить|изменить|подтвердить|kaydet|değiştir|opslaan|wijzigen|bevestigen|doorgaan|uložit|změnit|potvrdit|pokračovat|spara|ändra|bekräfta|fortsätt|gem|lagre|endre|bekræft|bekreft|fortsæt|fortsett|tallenna|vaihda|vahvista|jatka|зберегти|змінити|підтвердити|salvează|modifică|confirmă|mentés|módosít\p{L}*|megerősít\p{L}*|αποθήκευση|αλλαγή|επιβεβαίωση|simpan|ubah|konfirmasi|tukar|sahkan|lưu|thay đổi|xác nhận|onayla|devam"#, "সংরক্ষণ|सहेज|保存|変更|저장|حفظ|تأكيد|تغيير|שמור|שמירה|שנה|אישור|محفوظ|تبدیل|บันทึก|เปลี่ยน|ยืนยัน|確認|确认|變更|更改|변경|확인|পরিবর্তন|নিশ্চিত|बदलें|पुष्टि")
    static let ACCOUNT = words(#"account|accounts|profile|settings|security|billing|payment methods|konto|kontoeinstellungen|profil|einstellungen|sicherheit|compte|paramètres|sécurité|cuenta|perfil|ajustes|configuración|conta|configurações|impostazioni|ustawienia|аккаунт|профиль|настройки|hesap|ayarlar|account-instellingen|instellingen|účet|účtu|nastavení|zabezpečení|inställningar|säkerhet|indstillinger|innstillinger|sikkerhed|sikkerhet|tili|asetukset|turvallisuus|обліковий запис|налаштування|безпека|cont|contul|setări|securitate|fiók|beállítások|biztonság|λογαριασμός|ρυθμίσεις|ασφάλεια|akun|akaun|pengaturan|tetapan|keamanan|tài khoản|cài đặt|bảo mật|güvenlik|безопасность"#, "অ্যাকাউন্ট|সেটিংস|खाता|सेटिंग|アカウント|設定|账户|设置|계정|설정|الحساب|الإعدادات|חשבון|הגדרות|אבטחה|اکاؤنٹ|ترتیبات|บัญชี|การตั้งค่า|ความปลอดภัย|帳戶|帳號|账号|보안|セキュリティ")
    /** The languages of these lists. On a page in another one every button beside a text is asked about, for it could be the one that sends. */
    static let KNOWN: Set<String> = ["en", "de", "fr", "es", "it", "pt", "nl", "pl", "cs", "sv", "da", "nb", "nn", "no", "fi", "tr", "ru", "uk", "ro", "hu", "el", "ar", "he", "iw", "hi", "bn", "ur", "id", "in", "ms", "vi", "th", "zh", "yue", "ja", "ko"]
    static let SECRET = words(#"password|passcode|pin|passwort|kennwort|mot de passe|contraseña|clave|senha|parola|hasło|hasła|пароль|пароля|şifre|wachtwoord|heslo|hesla|lösenord|adgangskode|passord|salasana|parolă|parola|jelszó|jelszav\p{L}*|κωδικός|κωδικό|kata sandi|kata laluan|mật khẩu"#, "পাসওয়ার্ড|पासवर्ड|パスワード|密码|비밀번호|كلمة المرور|סיסמה|סיסמא|پاس ورڈ|รหัสผ่าน|密碼|暗証番号")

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
    /** Is it a button that lets something go out? Where a text stands, also one without words, one that is called differently for screen readers, and every one on a page in a language that these lists do not know. */
    static func sends(_ t: Reading.Thing, _ r: Reading) -> Bool {
        guard ["button", "file"].contains(t.kind) || t.press else { return false }; let name = "\(t.name) \(t.says)"; if has(name, SENDS) { return true }
        return (name.trimmingCharacters(in: .whitespaces).isEmpty || t.marks.contains("differs") || !r.lang.isEmpty && !KNOWN.contains(r.lang)) && r.things.contains { $0.kind == "field" && !$0.value.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
    }
    /** The app decides this from what stands on the page, whatever the AI says of it. A page can call things by other names: that is why, where a text was written and a button has no words, the user is asked as well. */
    static func web(_ t: Reading.Thing, _ r: Reading) -> Web {
        let name = "\(t.name) \(t.says)", button = ["button", "file"].contains(t.kind) || t.press, called = Reading.flat(t.name.isEmpty ? t.says : t.name, 80), site = r.host; var heads: String { ([r.title] + r.things.filter { $0.kind == "heading" }.map(\.name)).joined(separator: " | ") }; let saves = has(name, SAVES)
        if button, r.things.contains(where: { $0.kind == "secret" && $0.filled }) || saves && (has(name, SECRET) || has(heads, SECRET)) { return .theirs("The last step with a password or a card is the user's.") }
        if button, r.marks.contains("pay") || has(name, PAYS) { return .pays }; if t.kind == "link", has(name, PAYLINK) || r.marks.contains("pay") && has(name, PAYS) { return .pays }
        if sends(t, r) { return .sends }
        if has(name, ACCEPTS) || ["check", "switch", "radio"].contains(t.kind) && has(name, TERMS) { return .ask("Shall I accept this on \(site)? “\(called)”", .accept) }
        if has(name, DELETES) { return .ask("Shall I press “\(called)” on \(site)?", .delete) }
        if button, saves, has("\(r.place) \(heads)", ACCOUNT) { return .ask("Shall I change this in your account on \(site)? “\(called)”", .accept) }
        return .free
    }
    /** "Delete post" sends nothing, though its name has both words. */
    static func deletes(_ name: String) -> Bool { has(name, DELETES) }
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
