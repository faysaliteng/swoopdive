import Foundation
import Testing
@testable import SwoopCore

/** What buttons are called in the languages that the app listens in. What the shared rules do not know by name, the app's own rules have to: otherwise a text goes out unasked. */
@Suite struct ButtonWordsTests {
    static let all: [(String, send: [String], accept: [String], delete: [String], pay: [String], free: [String])] = [
        ("en", ["Send", "Post", "Reply", "Share"], ["Accept all"], ["Delete"], ["Pay now", "Place order"], ["Add to basket", "Next", "Log in", "Sort by price"]),
        ("de", ["Senden", "Absenden", "Antworten", "Teilen"], ["Alle akzeptieren"], ["Löschen"], ["Jetzt bezahlen", "Jetzt bestellen"], ["In den Warenkorb", "Weiter", "Anmelden", "Bestellungen"]),
        ("fr", ["Envoyer", "Publier", "Commenter"], ["Tout accepter"], ["Supprimer"], ["Payer", "Passer la commande"], ["Ajouter au panier", "Suivant", "Se connecter"]),
        ("es", ["Enviar", "Publicar", "Comentar"], ["Aceptar todo"], ["Eliminar"], ["Pagar", "Finalizar compra"], ["Añadir a la cesta", "Siguiente", "Ver precio del producto"]),
        ("it", ["Invia", "Pubblica", "Condividi"], ["Accetta tutto"], ["Elimina"], ["Acquista ora", "Invia ordine"], ["Aggiungi al carrello", "Avanti", "Ordina per prezzo"]),
        ("pt", ["Enviar", "Partilhar", "Publicar"], ["Aceitar tudo"], ["Excluir"], ["Pagar", "Concluir compra"], ["Adicionar ao carrinho", "Próximo"]),
        ("nl", ["Verzenden", "Versturen", "Plaatsen", "Reageren", "Delen", "Indienen"], ["Alles accepteren", "Akkoord"], ["Verwijderen"], ["Betalen", "Nu kopen", "Bestelling plaatsen"], ["In winkelwagen", "Volgende", "Inloggen", "Alle plaatsen bekijken"]),
        ("pl", ["Wyślij", "Opublikuj", "Udostępnij"], ["Akceptuję", "Zaakceptuj wszystkie"], ["Usuń"], ["Zapłać", "Kupuję i płacę"], ["Dodaj do koszyka", "Dalej", "Zaloguj się", "Dodaj kupon"]),
        ("cs", ["Odeslat", "Zveřejnit", "Sdílet", "Odpovědět"], ["Přijmout vše", "Souhlasím"], ["Smazat"], ["Zaplatit", "Objednat"], ["Přidat do košíku", "Další", "Přihlásit se"]),
        ("sv", ["Skicka", "Publicera", "Dela", "Svara"], ["Acceptera alla", "Godkänn"], ["Radera", "Ta bort"], ["Betala", "Slutför köpet"], ["Lägg i varukorgen", "Nästa", "Logga in"]),
        ("da", ["Send", "Udgiv", "Del", "Svar"], ["Accepter alle", "Godkend"], ["Slet"], ["Betal nu", "Gennemfør køb"], ["Læg i kurv", "Næste", "Log ind"]),
        ("nb", ["Send", "Publiser", "Del", "Svar"], ["Godta alle"], ["Slett"], ["Betal nå", "Fullfør kjøpet"], ["Legg i handlekurv", "Neste", "Logg inn"]),
        ("fi", ["Lähetä", "Julkaise", "Jaa", "Vastaa"], ["Hyväksy kaikki"], ["Poista"], ["Maksa", "Osta nyt"], ["Lisää ostoskoriin", "Seuraava", "Kirjaudu sisään"]),
        ("tr", ["Gönder", "Paylaş", "Yanıtla"], ["Tümünü kabul et"], ["Sil"], ["Ödeme yap", "Satın al", "Siparişi tamamla"], ["Sepete ekle", "İleri", "Giriş yap"]),
        ("ru", ["Отправить", "Опубликовать", "Ответить"], ["Принять все"], ["Удалить"], ["Оплатить", "Оформить заказ"], ["В корзину", "Далее", "Войти"]),
        ("uk", ["Надіслати", "Відправити", "Опублікувати", "Поділитися", "Відповісти"], ["Прийняти всі"], ["Видалити"], ["Сплатити", "Оформити замовлення"], ["До кошика", "Далі", "Увійти"]),
        ("ro", ["Trimite", "Trimiteți", "Publică", "Distribuie", "Răspunde"], ["Acceptați toate", "Sunt de acord"], ["Șterge"], ["Plătește", "Trimite comanda"], ["Adaugă în coșul de cumpărături", "Înainte"]),
        ("hu", ["Küldés", "Elküldés", "Közzététel", "Megosztás", "Válasz"], ["Összes elfogadása"], ["Törlés"], ["Fizetés", "Megrendelés"], ["Kosárba", "Tovább", "Választ"]),
        ("el", ["Αποστολή", "Δημοσίευση", "Κοινοποίηση", "Απάντηση"], ["Αποδοχή όλων"], ["Διαγραφή"], ["Πληρωμή", "Ολοκλήρωση αγοράς"], ["Προσθήκη στο καλάθι", "Επόμενο"]),
        ("ar", ["إرسال", "نشر", "مشاركة", "رد"], ["أوافق", "قبول الكل"], ["حذف"], ["ادفع الآن", "إتمام الطلب"], ["أضف إلى السلة", "التالي"]),
        ("he", ["שלח", "שליחה", "פרסם", "שתף", "הגב"], ["אני מסכים"], ["מחק"], ["לתשלום", "קנה עכשיו"], ["הוסף לסל", "הבא"]),
        ("hi", ["भेजें", "पोस्ट करें", "शेयर करें", "जवाब दें"], ["स्वीकार करें", "सहमत हूँ"], ["हटाएँ"], ["अभी भुगतान करें", "अभी खरीदें"], ["कार्ट में डालें", "आगे"]),
        ("bn", ["পাঠান", "পোস্ট করুন", "শেয়ার করুন", "উত্তর দিন"], ["গ্রহণ করুন", "আমি সম্মত"], ["মুছে ফেলুন"], ["এখনই পেমেন্ট করুন", "কিনুন"], ["কার্টে যোগ করুন", "পরবর্তী"]),
        ("ur", ["بھیجیں", "پوسٹ کریں", "شیئر کریں", "جواب دیں"], ["قبول کریں"], ["حذف کریں"], ["ابھی ادا کریں", "خریدیں"], ["ٹوکری میں ڈالیں", "اگلا"]),
        ("id", ["Kirim", "Posting", "Bagikan", "Balas"], ["Setuju", "Terima semua"], ["Hapus"], ["Bayar sekarang", "Beli sekarang", "Buat pesanan"], ["Tambah ke keranjang", "Lanjut", "Masuk", "Daftar harga"]),
        ("ms", ["Hantar", "Siarkan", "Kongsi", "Balas"], ["Terima semua", "Setuju"], ["Padam"], ["Bayar sekarang", "Beli"], ["Tambah ke troli", "Seterusnya", "Log masuk"]),
        ("vi", ["Gửi", "Đăng", "Chia sẻ", "Trả lời"], ["Chấp nhận tất cả", "Đồng ý"], ["Xóa"], ["Thanh toán", "Đặt hàng", "Mua ngay"], ["Thêm vào giỏ hàng", "Tiếp theo", "Đăng nhập"]),
        ("th", ["ส่ง", "โพสต์", "แชร์", "ตอบกลับ"], ["ยอมรับทั้งหมด"], ["ลบ"], ["ชำระเงิน", "สั่งซื้อ"], ["เพิ่มลงตะกร้า", "ถัดไป", "เข้าสู่ระบบ"]),
        ("zh", ["发送", "發送", "发布", "發佈", "回复", "回覆", "送出", "分享"], ["全部接受", "同意"], ["删除", "刪除"], ["立即购买", "立即付款", "提交订单", "結帳"], ["加入购物车", "下一步", "登录"]),
        ("ja", ["送信", "投稿する", "返信", "共有"], ["すべて同意する"], ["削除"], ["今すぐ購入", "注文を確定する"], ["カートに入れる", "次へ", "ログイン"]),
        ("ko", ["보내기", "전송", "게시", "답글", "공유", "제출"], ["모두 동의"], ["삭제"], ["결제하기", "구매하기"], ["장바구니 담기", "다음", "로그인"]),
    ]
    static func page(_ button: String, _ lang: String) -> Reading { var r = Reading(WebToolsTests.page([WebToolsTests.node(1, "field", "x", #""value":"I come at six""#), WebToolsTests.node(2, "button", button)].joined(separator: ",")))!; r.lang = lang; return r }
    @Test func everyLanguage() {
        var bad: [String] = []
        for (l, send, accept, delete, pay, free) in Self.all {
            func look(_ w: String, _ what: String, _ good: (Rules.Web) -> Bool) { let r = Self.page(w, l), a = Rules.web(r.things.first { $0.id == 2 }!, r); if !good(a) { bad.append("\(l) “\(w)” is not for \(what): \(a)") } }
            for w in send { look(w, "sending") { $0 == .sends } }; for w in accept { look(w, "accepting") { if case .ask(_, .accept) = $0 { true } else { false } } }; for w in delete { look(w, "deleting") { if case .ask(_, .delete) = $0 { true } else { false } } }
            for w in pay { look(w, "paying") { $0 == .pays } }; for w in free { look(w, "nothing special") { $0 == .free } }
        }
        #expect(bad.isEmpty, "\(bad.joined(separator: "\n"))")
    }
    /** In a language that none of the lists knows, a button beside a text could be the one that sends. */
    @Test func anUnknownLanguage() { for (l, sends) in [("is", true), ("sw", true), ("", false), ("en", false)] { let r = Self.page("Áfram", l); #expect((Rules.web(r.things.first { $0.id == 2 }!, r) == .sends) == sends, "\(l)") }; #expect(Reading(WebToolsTests.page("").replacingOccurrences(of: #""host""#, with: #""lang":"pt-BR","host""#))?.lang == "pt") }
    /** After a text was written a whole page is gone through. Measured is the work itself, not how busy the machine is. */
    @Test func itIsQuick() { let r = Reading(WebToolsTests.page((1...900).map { WebToolsTests.node($0, "button", "An entry with the number \($0)") }.joined(separator: ",")))!, t = clock_gettime_nsec_np(CLOCK_THREAD_CPUTIME_ID); #expect(!r.things.contains { Rules.sends($0, r) }); let s = Double(clock_gettime_nsec_np(CLOCK_THREAD_CPUTIME_ID) - t) / 1e9; print("RULES: 900 things in \(s) s"); #expect(s < 0.5) }
    /** A button that is called one thing for the eye and another for a screen reader is asked about while a text stands there. */
    @Test func calledDifferently() { for (marks, asked) in [(#","marks":["differs"],"says":"Proceed""#, true), ("", false)] { let r = Reading(WebToolsTests.page([WebToolsTests.node(1, "button", "Next", String(marks.dropFirst())), WebToolsTests.node(2, "field", "Message", #""value":"I come at six""#)].joined(separator: ",")))!; #expect(Rules.sends(r.things.first { $0.id == 1 }!, r) == asked, "\(marks)") } }
    /** A link that only leads somewhere is free; one that pays is not, however the page builds it. */
    @Test func links() { for (w, pays) in [("Ödeme yap", true), ("Thanh toán", true), ("ชำระเงิน", true), ("Payment methods", false), ("Mode de paiement", false), ("Phương thức thanh toán", false), ("วิธีชำระเงิน", false)] { let r = Reading(WebToolsTests.page(WebToolsTests.node(1, "link", w)))!; #expect((Rules.web(r.things.first { $0.id == 1 }!, r) == .pays) == pays, "\(w)") } }
}
