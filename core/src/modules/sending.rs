//! "Ask first" or "Auto": the user's choice about what goes out to others and what costs money.
//!   ask   everything is prepared and left open; the button that sends, submits, posts, publishes, orders or pays waits for their yes.
//!   auto  one job is done to its end.
//! The AI is told which one holds, and in "ask" the hands themselves do not press such a button before the yes.
// needs: ./gate, ./language
use crate::js::*;
use std::collections::HashSet;
use std::sync::LazyLock;

pub const TOLD: &[(&str, &str)] = &[("wipe", "The user has chosen “Ask before deleting”. Before anything is deleted, thrown away, emptied, replaced by another file or ended by force, also when the job says so: stop before the button or the key that does it, leave it open, and end the job with one short sentence about what would be gone and the question whether to do it. When there are several and they can go at once, ask one question for all of them. A yes holds for what you asked about, and “yes to all” for everything of this kind in the job."), ("ask", "The user has chosen “Ask before sending”. Prepare everything and fill in all of it, but stop before the button or the key that sends, posts, publishes or submits it, also when the job says to send it: leave it open, and end the job with one short sentence about it and the question whether to do it. When there are several and they can all be ready at once, ask one question for all of them. A yes holds for what you asked about, and “yes to all” for everything of this kind in the job. When their words now are the yes to that question, or only tell you to send what is open, do that at once and do not ask again. When they want something changed, change what is open and ask again. Searching, opening, saving, signing in, looking something up, having an entry or an answer checked and going on to the next page are not sending: do them without a question. Ordering and paying wait in the same way: fill in all of it, stop before the button that orders or pays, then read it back to the user in one or two sentences (what and how many, the whole price with delivery, where it goes, how it is paid, of a card only the last four digits), ask them to check it, and whether to buy it."), ("auto", "The user has chosen “Auto”: one job is done to its end without questions. What it tells you to write, answer, post, fill in, order or buy is also sent, ordered or bought, unless they call it a draft, want to see it first, or say that it is not to go out yet. When it is done, the end asks nothing: what they may want to look at once more is said as a sentence.")]; // an object: js::pick(TOLD, key)
pub const HELD: &str = "The user wants to be asked before anything is sent or submitted, so this was not pressed. Leave it open as it is and end the job now; your last sentence asks whether to do it. When more of the same kind are still to come in this job, say before that question how many, and that they can answer “yes to all”.";
pub const HELD_NEXT: &str = "The user has said yes to the one before, and this is another one, so this was not pressed. Leave it open as it is and end the job now: say what has gone out, and ask whether to do this one as well. When more are still to come, say before that question how many, and that they can answer “yes to all”.";
pub const HELD_WIPE: &str = "The user wants to be asked before anything is deleted, replaced or ended by force, so this was not pressed. Leave it open as it is and end the job now: say what it would take away (how many, and their names), whether it can be brought back, and ask whether to do it. When more of the same kind are still to come in this job, say before that question how many, and that they can answer “yes to all”.";
pub const HELD_WIPE_NEXT: &str = "The user has said yes to deleting the one before, and this is another one, so this was not pressed. Leave it open as it is and end the job now: say what is gone, and ask whether to do this one as well. When more are still to come, say before that question how many, and that they can answer “yes to all”.";
pub const HELD_PAY: &str = "The user wants to be asked before anything is ordered or paid for, so this was not pressed. Leave it open as it is and end the job now: read it back to them (what and how many, the whole price with delivery, where it goes, how it is paid, of a card only the last four digits), as far as the screen shows it, and ask whether to buy it.";
pub static SAID: LazyLock<Vec<(&str, Re)>> = LazyLock::new(|| vec![("yes", Re::new(r"(?<![\p{L}\p{M}\p{N}])(?:allow|i allow|approved?|i approve|accept(?:ed)?|i agree|agreed|confirm(?:ed)?|permission granted|proceed|go for it|you may|erlaub(?:e|t|en)|ich erlaube|zulassen|zugelassen|genehmigt|einverstanden|bestätigt|bestätigen|autorise[rz]?|j['’]autorise|autorisé|j['’]accepte|accepter|accordé|permitir|permite|permitido|lo permito|autorizo|autorizar|autorizado|aceptar|acepto|aprobado|permito|aceitar|aceito|aprovado|consenti|consentire|consento|autorizzo|autorizza|accetto|approvato|toestaan|toegestaan|akkoord|goedgekeurd|zezwól|zezwalam|zgoda|zgadzam się|разрешить|разрешаю|разрешено|согласен|согласна|дозволити|дозволяю|izin ver|izin veriyorum|onaylıyorum|onayla|सहमत(?: हूँ| हूं)?|अनुमति (?:है|दी|देता हूँ|देती हूँ|देता हूं|देती हूं)|इजाज\u093c?त है|मंज\u093c?ूर(?: है)?|অনুমতি (?:আছে|দিলাম|দিচ্ছি)|মঞ্জুর|অনুমোদন (?:দিলাম|করলাম)|أسمح|اسمح|أوافق|موافق|موافقة|مسموح|اجازت ہے|منظور(?: ہے)?|اجازه می.?دهم|موافقم|yes|yeah|yep|yup|ok|okay|okey|sure|go ahead|do it|do that|please do|fine|good|great|perfect|looks good|that'?s it|ja|jawohl|passt|gut|mach das|mach es|oui|d['’]accord|vas-y|parfait|sí|si|dale|claro|vale|perfecto|sim|pode|certo|va bene|perfetto|да|давай|хорошо|отлично|так|гаразд|tak|dobrze|evet|tamam|olur|da|jo|ndiyo|haan|haa?n ji|thik (?:hai|ache)|theek hai|hya|ha|ji|हाँ|हा|हां|जी|ठीक(?: है)?|ओके|कर दो|कर दीजिए|হ্যাঁ|হ্যা|জি|ঠিক(?: আছে)?|আচ্ছা|ওকে|করো|করুন|نعم|أيوه|ايوه|تمام|حسنا|بله|باشه|جی(?: ہاں)?|ہاں|ٹھیک(?: ہے)?|yes please)(?![\p{L}\p{M}\p{N}])|許可する|許可します|許可|承認する|承認します|承認|허용해?|승인해?|허락해|允许|允許|同意|批准|はい|うん|お願いします|お願い|いいよ|いいです|네|예|응|좋아요?|是的|是|好的|好|行|可以|对|對|嗯", "giu")), ("send", Re::new(r"(?<![\p{L}\p{M}\p{N}])(?:send|submit|post|publish|schick(?:e|en)?|abschicken|sende|senden|versende|versenden|envoie(?:-l[ea]s?)?|envoyez(?:-l[ea]s?)?|envoyer|env[ií]a(?:l[oa]s?)?|enviar|envia|envie|manda(?:l[oa])?|mande|invia(?:l[oa])?|inviare|verstuur|verzend|verzenden|versturen|stuur|wyślij|wysłać|отправь(?:те)?|отправляй|отправить|надішли|відправ|gönder|gönderin|أرسل(?:ها|ه)?|ارسل(?:ها|ه)?|بھیج (?:دو|دیں|دے)|भेज\s?(?:दो|दीजिए|दीजिये|दें|दे)|भेजो|भेजिए|পাঠি(?:\u09df|\u09af\u09bc)ে\s?(?:দাও|দিন|দে|দেন)|পাঠাও|পাঠান)(?![\p{L}\p{M}\p{N}])|送信して|送信する|送信|送って|送る|보내\s?주세요|보내\s?줘|보내요?|전송해\s?주세요|전송해|전송|发送|發送|发|發|寄出", "giu")), ("buy", Re::new(r"(?<![\p{L}\p{M}\p{N}])(?:buy|purchase|order|pay|place|kauf(?:e|en)?|bestell(?:e|en)?|bezahl(?:e|en)?|ach[eè]te(?:z)?(?:-l[ea]s?)?|commande(?:z)?(?:-l[ea]s?)?|paye(?:z)?|c[oó]mpral[oa]s?|p[aá]gal[oa]s?|compra(?:l[oa])?|compre|paga(?:l[oa])?|ordinal[oa]|koop|bestel|betaal|kup|zamów|zapłać|купи|покупай|оплати|заказывай|satın al|öde|اشتر(?:ها|ه|يها)?|ادفع|خرید (?:لو|لیں)|ख़?खरीद(?:\s?(?:लो|लीजिए|लीजिये))?|ख़रीद(?:\s?(?:लो|लीजिए|लीजिये))?|ऑर्डर(?: कर)?(?: दो| दीजिए)?|কিনে (?:ফেলো|ফেলুন|নাও|নিন|দাও|দিন)|কিনো|কিনুন|অর্ডার করো|অর্ডার করুন)(?![\p{L}\p{M}\p{N}])|購入して|購入する|購入|買って|注文して|注文する|注文|사\s?주세요|사\s?줘|구매해|주문해|결제해|购买|購買|买|買|付款|支付|下单|下單", "giu")), ("wipe", Re::new(r"(?<![\p{L}\p{M}\p{N}])(?:delete|remove|erase|trash|bin|empty|replace|overwrite|force quit|quit|lösch(?:e|en|t)?|entfern(?:e|en)?|leeren?|ersetz(?:e|en)|supprime(?:[rz])?(?:-l[ea]s?)?|efface(?:[rz])?(?:-l[ea]s?)?|vide[rz]?|remplace[rz]?|borr(?:a|ar|e)(?:l[oa]s?)?|b[óo]rral[oa]s?|elimin(?:a|ar|e|are)(?:l[oaie]s?)?|elim[íi]nal[oa]s?|vac[íi]al[oa]s?|reemplaza(?:l[oa]s?)?|apag(?:a|ar|ue)|exclu(?:i|ir|a)|remov(?:a|er)|esvazia[r]?|substitui[r]?|cancella(?:l[oaie]|re)?|rimuovi(?:l[oaie])?|svuota(?:l[oaie])?|sostituisci|verwijder(?:en)?|wis(?:sen)?|leeg|vervang(?:en)?|usuń|usunąć|skasuj|opróżnij|zastąp|удали(?:те|ть)?|сотри(?:те)?|очисти(?:те|ть)?|замени(?:те|ть)?|видали(?:ти)?|sil(?:in)?|boşalt|değiştir|احذف(?:ها|ه|يها)?|امسح(?:ها|ه)?|حذف کر (?:دو|دیں)|(?:डिलीट|डिलिट) कर (?:दो|दीजिए|दें)|डिलीट|डिलिट|ডিলিট|हटा (?:दो|दीजिए|दें)|मिटा (?:दो|दीजिए|दें)|মুছে (?:দাও|দিন|ফেলো|ফেলুন)|ডিলিট কর(?:ো|ুন)?)(?![\p{L}\p{M}\p{N}])|削除して|削除する|削除|消して|삭제해\s?주세요|삭제해\s?줘|삭제해?|지워\s?줘|지워|删除|刪除|删掉|刪掉|删|刪|清空|替换|替換", "giu")), ("fill", Re::new(r"(?<![\p{L}\p{M}\p{N}])(?:and|now|please|then|just|it|this|that|them|both|thanks|thank you|is|correct|right|exactly|alright|so|off|out|as it is|like that|like this|the|my|mail|e-?mail|message|reply|answer|form|draft|order|es|das|ihn|sie|die|jetzt|bitte|danke|ab|nachricht|antwort|le|la|les|l['’]|maintenant|s['’]il (?:te|vous) pla[iî]t|merci|ça|lo|los|las|ahora|ya|por favor|gracias|eso|así|o|a|agora|obrigad[oa]|isso|adesso|ora|grazie|per favore|così|het|hem|nu|alsjeblieft|graag|maar|to|go|teraz|proszę|dziękuję|это|его|её|сейчас|пожалуйста|спасибо|це|його|зараз|будь ласка|дякую|onu|bunu|şimdi|lütfen|teşekkürler|अब|इसे|इसको|यह|ये|अभी|कृपया|धन्यवाद|এটা|এখন|এখনই|দয়া করে|ধন্যবাদ|الآن|من فضلك|شكرا|شكراً|اب|ابھی|شکریہ)(?![\p{L}\p{M}\p{N}])|ください|下さい|それを?|これを?|を|よ|ね|今|今すぐ|ありがとう|지금|그거|이거|고마워요?|주세요|吧|了|请|請|现在|現在|谢谢|謝謝", "giu")), ("all", Re::new(r"(?<![\p{L}\p{M}\p{N}])(?:all(?: of (?:them|these|those|it))?|everything|both(?: of them)?|every one|every single one|each of them|the (?:rest|others)|them|these|those|alle[ns]?(?: beide)?|allen?|beiden?|beides|sämtliche|den rest|die anderen|tou(?:s|tes)(?: les deux)?|tout|les deux|le reste|les autres|tod[oa]s?|amb[oa]s|l[oa]s dos|el resto|tudo|os dois|as duas|o resto|tutt[ioe](?: e due)?|entramb[ie]|il resto|allemaal|alles|allebei|de rest|wszystk(?:ie|o|im|ich)|oba|obie|obydwa|resztę|все|всё|всем|обе|оба|остальные|всі|усі|всім|усім|обидв[аі]|решту|hepsi(?:ni|ne)?|tümünü?|her ikisi(?:ni|ne)?|ikisini de|kalanları|सभी(?: को)?|सब(?: को| कुछ)?|दोनों(?: को)?|सारे|सारी|সব(?:গুলো|গুলি|কটা|কিছু|াইকে|টা)?|দুটোই|দুটিই|الكل|كل(?:ها|هم|هن)|جميع(?:ها|هم)|كلاهما|سب(?: کو)?|سبھی|دونوں|همه|هر دو|semua(?:nya)?|keduanya|tất cả|cả hai|alla|allt|båda|begge|alt|kaikki|molemmat|všechny|vše|obě|toate|tot|ambele|mind(?:et|egyiket)?|mindkettőt|az összeset|όλα|όλες|όλους|και τα δύο|הכל|הכול|כולם|כולן|שניהם|ทั้งหมด|ทุกอัน|ทั้งคู่|zote|yote|lahat|pareho|எல்லாம்|அனைத்தும்|அனைத்தையும்|అన్నీ|అన్నింటినీ|ಎಲ್ಲಾ|ಎಲ್ಲವನ್ನೂ|എല്ലാം|બધા|બધું|બંને|ਸਾਰੇ|ਸਭ|ਦੋਵੇਂ)(?![\p{L}\p{M}\p{N}])|全部|すべて|全て|両方とも|両方|모두(?:에게)?|전부|다|둘 다|所有的?|都|两个都|兩個都|它们|它們|这些|這些", "giu"))]);

regexes! {
    GOES = r"(?<![\p{L}\p{N}])(?:send|submit|post|publish|tweet|senden|absenden|veröffentlichen|posten|einreichen|enviar|publicar|envoyer|publier|soumettre|wyślij|wysłać|opublikuj|إرسال|أرسل|ارسال|نشر|পাঠান|পাঠাও|প্রকাশ|भेजें|भेजो|भेजना|प्रकाशित|invia|inviare|pubblica|publicar|verzenden|versturen|plaatsen|отправить|опубликовать|надіслати|gönder|yayınla)(?![\p{L}\p{N}])|发送|发布|提交|發送|送信|投稿|보내기|전송|게시", "iu";
    STARTS = r"^[^\p{L}\p{M}\p{N}]*(?:new|create|write|compose|start|draft|neue[rsn]?|erstellen|nouve(?:au|lle)|nuev[oa]|nuov[oa]|nov[oa]|nowy|новое|новый)\b", "iu";
    FIELD = r"text ?(?:area|field|view)|combo|AXText(?:Area|Field)|web ?area|search", "i";
    FIND = r"search|address|url|find|suche|buscar|recherche|cerca|szukaj|поиск|搜索|検索|검색|بحث|खोज|খুঁজ", "i";
    MAILS = r"\b(?:mail|outlook|spark|airmail|mimestream|thunderbird)\b", "i";
    RETURN = r"^(?:return|enter)$", "";
    HARD = r"^(?:cmd|command|meta|ctrl|control)\+(?:return|enter)$", "";
    PAYS = r"(?<![\p{L}\p{N}])(?:pay|buy|purchase|donate|(?:place|submit|send|confirm|complete|finish|authori[sz]e|approve)(?: (?:your|the|my|an?|this))? (?:order|purchase|payment|booking)|order (?:now|it|and pay)|book (?:now|and pay|it)|transfer|send money|withdraw|deposit|bezahlen|zahlen|kaufen|jetzt kaufen|bestellen|kostenpflichtig bestellen|überweisen|spenden|pagar|comprar|realizar pedido|suscribirse|transferir|donar|payer|acheter|commander|s'abonner|virement|faire un don|zapłać|zapłacić|kup|kupuję|kup teraz|zamów|zamawiam|subskrybuj|przelew|ادفع|دفع|اشتر|اطلب|اشتراك|تحويل|পেমেন্ট|কিনুন|भुगतान|खरीदें|paga|pagare|acquista|compra ora|ordina|abbonati|trasferisci|finalizar compra|betalen|kopen|bestelling plaatsen|оплатить|купить|заказать|перевести деньги|оформить заказ|оплатити|купити|öde|satın al|sipariş ver|zahlungspflichtig bestellen|realizar el pago|fazer pedido|effettua ordine|ऑर्डर करें|ऑर्डर दें|भुगतान करें|अभी खरीदें|পেমেন্ট করুন|অর্ডার করুন)(?![\p{L}\p{M}\p{N}])|支付|付款|购买|購買|下单|订阅|转账|支払う|支払い|購入|注文する|注文を確定|결제|구매|주문하기|송금|提交订单|提交訂單", "iu";
    NO_PAY = r"\b(?:history|details?|track\w*|options?|methods?|later|again|orders|cart|basket|bag|guide|with confidence|how|why|terms)\b|मेरे|আমার|\?", "iu";
    CHOICE = r"radio|check ?box|option|tab\b|menu|list|text|heading|image|switch|slider", "i";
    PRICED = r"^[^\p{L}]*(?:subscribe|upgrade|renew|rent|hire|reserve|top ?up|confirm|authori[sz]e|order|book|tip|unlock|send|abonnieren|buchen|reservieren|mieten|bestätigen|s['’]abonner|réserver|louer|confirmer|suscribirse|reservar|alquilar|confirmar|abbonati|prenota|noleggia|conferma|assinar|alugar|boeken|huren|bevestigen|abonneren|subskrybuj|zarezerwuj|potwierdź|подписаться|забронировать|подтвердить)(?!\p{L})(?!.*(?<!\p{L})(?:from|under|over|ab|dès|desde|da|vanaf|od|от)(?!\p{L}))", "iu";
    WAY = r"^[^\p{L}\p{M}\p{N}]*(?:(?:proceed|go|continue|on) to (?:the )?)?(?:secure )?check ?out[^\p{L}\p{M}\p{N}]*$|^[^\p{L}\p{M}\p{N}]*(?:(?:weiter )?zur kasse(?: gehen)?|naar de kassa|afrekenen|passer (?:à|a) la caisse|aller (?:à|a) la caisse|ir a (?:la )?caja|vai alla cassa|ir para o caixa|przejdź do kasy|перейти к оформлению|去结账|去結帳|结账|結帳|レジに進む|चेकआउट(?: पर जाएं| करें)?|চেকআউট(?: করুন)?)[^\p{L}\p{M}\p{N}]*$", "iu";
    COSTS = r"[$€£¥₹৳₽₩₺]\s?\d|\d\s?(?:[$€£¥₹৳₽₩₺]|(?:usd|eur|inr|bdt|rs|rupees?|euros?|dollars?|pounds?|taka)\b)|\b(?:buy|pay|purchase|order|book)\b|(?<!\p{L})(?:kauf\w*|bestell\w*|bezahl\w*|zahl(?:e|en|t)|achet\w*|ach[eè]t\w*|pay(?:er|ez|e)|command(?:e|er|ez)|compr\w*|pag(?:a|ar|ue|o|are)|acquist\w*|ordin\w*|koop|kopen|betal\w*|kup\w*|zapła\w*|zamów\w*|куп\w*|оплат\w*|закаж\w*|заказ\w*|satın|öde\w*|sipariş)(?!\p{L})|खरीद|ख़रीद|ऑर्डर|भुगतान|पेमेंट|रुपये|रुपए|কিন|কেন|অর্ডার|পেমেন্ট|টাকা|شراء|اشتر|ادفع|دفع|买|購|付款|支付|下单|買|払|注文|사\s?줘|구매|결제|주문", "iu";
    WITH = r"(?<!\p{L})(?:with|by|in|via|using|mit|per|auf|avec|par|en|con|com|met|op|z|kart\p{L}*|card|invoice|rechnung)(?!\p{L})", "iu";
    SHELL = r"(?:^|[\s;&|(])(?:sendmail|msmtp|mutt|neomutt|mailx|swaks|send-mailmessage)(?=\s|$)|(?:^|[;&|(]\s*)mail\s+(?:-\w|\S+@)|tell\s+app(?:lication)?\b[\s\S]*\bsend\b", "i";
    YES = r"^[^\p{L}\p{M}\p{N}]*(?:(?:da|jo|ndiyo)(?=[\s,.!]*$)|yes|yeah|yep|yup|ok|okay|sure|go ahead|do it|do that|please do|fine|good|great|perfect|looks good|that'?s it|ja|jawohl|passt|gut|mach das|oui|d'accord|vas-y|parfait|sí|si|dale|claro|vale|perfecto|sim|pode|certo|va bene|perfetto|да|давай|хорошо|отлично|так|гаразд|tak|dobrze|evet|tamam|olur|haan|haa?n ji|thik (?:hai|ache)|theek hai|hya|ha|ji|हाँ|हा|हां|जी|ठीक|হ্যাঁ|হ্যা|জি|ঠিক|আচ্ছা|نعم|أيوه|ايوه|تمام|حسنا|بله|باشه|はい|うん|お願い|いいよ|네|예|응|좋아|是|好|行|可以|对|對|嗯)(?![\p{L}\p{M}])|^(?:はい|お願い|是|好|行|可以|네|좋아)", "iu";
    NO = r"^[^\p{L}\p{M}\p{N}]*(?:no|nope|not|don['’]?t|wait|hold on|stop|nein|nicht|noch nicht|warte|non|pas|attends|não|nao|espera|nie|нет|не|ні|hayır|na|nahi|না|नहीं|मत|لا|نه|いいえ|まだ|아니|아직|不|别|別|先不)(?![\p{L}\p{M}])|^(?:不|别|別|まだ|아니)", "iu";
    BAN = r"\b(?:not|never|don['’]?t|without|nicht|ohne|ne|pas|sans|sin|não|sem|non|senza|niet|zonder|nie|bez|не|без)\b|(?<![\p{L}\p{M}])मत(?![\p{L}\p{M}])|(?:না|नहीं|لا|不|别|別|ないで|しない|지\s?마|말아|말고|อย่า|ไม่)|(?<![\p{L}\p{M}])(?:אל|לא|مت|نہ|نہیں|ikke|inte|älä|jangan|đừng|huwag|wag)(?![\p{L}\p{M}])", "iu";
    ONLY = r"^[^\p{L}\p{M}\p{N}]*(?:(?:please|now|ok|okay|yes|and|then|just|you can|great|perfect|good)[^\p{L}\p{M}\p{N}]+)*(?:send|submit|post|publish)(?:\s+(?:it|that|this|them|both|(?:the|my|this|that)\s+(?:mail|e-?mail|message|form|post|reply|answer|draft|application|order)))?(?:[^\p{L}\p{M}\p{N}]+(?:now|off|out|please|then|as it is|like that|like this|right away))*[^\p{L}\p{M}\p{N}]*$", "iu";
    SEND_IT = r"পাঠি(?:\u09df|\u09af\u09bc)ে\s?(?:দাও|দিন|দে|দেন)|পাঠাও|भेज\s?(?:दो|दीजिए|दीजिये|दें|दे)(?!\p{L})", "u";
    ALL_FINE = r"(?<![\p{L}\p{M}\p{N}])(?:all (?:good|right|ok|okay|set|fine|clear|correct|is (?:well|good))|(?:everything|it all)(?:['’]s| is| looks| seems) \p{L}+|al(?:les|l) (?:klar|gut|ok|okay|in ordnung|richtig|bestens|goed|prima)|tout (?:va bien|est \p{L}+|bon)|todo (?:bien|ok|correcto|perfecto|est[áa] \p{L}+)|tudo (?:bem|bom|certo|ok|perfeito)|tutto (?:bene|ok|a posto|perfetto|giusto)|wszystko (?:ok|dobrze|gra|się zgadza)|вс[её] (?:верно|хорошо|ок|правильно|в порядке|отлично)|все (?:добре|гаразд|правильно)|सब (?:ठीक|सही)(?: है)?|সব (?:ঠিক|ভালো)(?: আছে)?)(?![\p{L}\p{M}\p{N}])|(?<![\p{L}\p{M}\p{N}])(?:it|this|that|es|ihn|sie|le|la|lo) (?:to|an|à|a) (?:all|both|every\p{L}*|alle|beide|tous|todos|tutti)(?![\p{L}\p{M}\p{N}])", "giu";
    EXCEPT = r"(?<![\p{L}\p{M}\p{N}])(?:except|but|excluding|other than|only|außer|ausser|bis auf|nur|sauf|excepté|excepto|menos|salvo|exceto|tranne|eccetto|behalve|oprócz|poza|кроме|крім|окрім|hariç|dışında|छोड़कर|सिवाय|ছাড়া|বাদে|إلا|ما عدا|سوى|以外|除了|빼고|제외)(?![\p{L}\p{M}\p{N}])|以外|除了|빼고|제외", "iu";
    MANY = r"(?<![\p{L}\p{M}\p{N}])(?:(?:e-?)?mails|messages|replies|answers|invitations|invites|posts|comments|forms|letters|texts|applications|nachrichten|antworten|einladungen|briefe|formulare|beiträge|kommentare|réponses|courriels|commentaires|formulaires|les (?:envoyer|envoie|publier)|mensajes|correos|respuestas|invitaciones|enviarl[oa]s|publicarl[oa]s|l[oa]s env[ií]o|mensagens|respostas|convites|enviá-l[oa]s|messaggi|risposte|inviti|inviarl[ie]|l[ie] invi[oa]|berichten|antwoorden|uitnodigingen|wiadomości|maile|odpowiedzi|zaproszenia|их|сообщения|письма|ответы|приглашения|їх|повідомлення|листи|відповіді|запрошення|onları|bunları|mesajları|yanıtları|e-postaları|davetiyeleri|इन्हें|उन्हें|इन सब|এগুলো|সেগুলো|ওগুলো|\p{L}+গুলো|\p{L}+গুলি|الرسائل|الردود|الدعوات|إرسالهم|إرسالهما)(?![\p{L}\p{M}\p{N}])|これら|それら|[2-9]\s?(?:通|件|封|条|條|개|통|건)", "iu";
    ONE = r"(?<![\p{L}\p{M}\p{N}])(?:it|this|that|es|ihn|das|dies|enviarl[oa]|inviarl[oa]|enviá-l[oa]|його|его|это|це|onu|bunu|इसे|এটা|এটি|সেটা)(?![\p{L}\p{M}\p{N}])", "iu";
    OFFER = r#"[“„«"「『][^“”„«»"「」『』]*[”“»"」』]|(?<![\p{L}\p{M}\p{N}])(?:yes to all|or|oder|ou|o|of|lub|albo|или|або|veya|ya da|या|নাকি|أو)(?![\p{L}\p{M}\p{N}]).*$"#, "giu";
    THANKS = r"thank|danke|merci|gracias|obrigad|grazie|bedankt|dzięk|спасибо|дякую|teşekkür|धन्यवाद|शुक्रिया|ধন্যবাদ|شكر|شکریہ|ありがとう|고마워|감사|谢谢|謝謝", "iu";
    AND_SEND = r"\b(?:and|then)\s+(?:(?:then|just|please)\s+)*(?:send|submit|post|publish)\s+(?:it|that|this|them)(?:\s+(?:now|off|out|please))*\W*$", "i";
    LATER = r"\b(?:if|when|once|unless|until|till|before|after|wait|hold|later|tomorrow|tonight|o'?clock|ask|show|only|instead|cancel|stop)\b|\d\s?(?:am|pm)\b", "i";
    ONLY_BUY = r"^[^\p{L}\p{M}\p{N}]*(?:(?:please|now|ok|okay|yes|and|then|just|great|perfect|good)[^\p{L}\p{M}\p{N}]+)*(?:(?:buy|purchase|order|get)\s+(?:it|that|this|them|these)|pay(?:\s+(?:it|now|for it))?|(?:place|submit|confirm|complete|send)\s+(?:the|my|that|this)\s+(?:order|purchase|payment))(?:[^\p{L}\p{M}\p{N}]+(?:now|please|then|for me))*[^\p{L}\p{M}\p{N}]*$|^[^\p{L}\p{M}\p{N}]*(?:(?:हाँ|हां|जी|ठीक है|ओके|अब|इसे|इसको|यह|ये)[\s,।]+)*(?:खरीद|ख़रीद|ऑर्डर कर|ऑर्डर|पेमेंट कर|भुगतान कर|पे कर)\s*(?:लो|लीजिए|लीजिये|दो|दीजिए|दीजिये|ो|ें|करो|करें)?[^\p{L}\p{M}\p{N}]*$|^[^\p{L}\p{M}\p{N}]*(?:(?:হ্যাঁ|জি|ঠিক আছে|এটা|এখন)[\s,।]+)*(?:কিনে|কিনো|কিনুন|অর্ডার কর(?:ে|ো|ুন)?|পেমেন্ট কর(?:ে|ো|ুন)?)\s*(?:ফেলো|ফেলুন|নাও|নিন|দাও|দিন)?[^\p{L}\p{M}\p{N}]*$|^[^\p{L}\p{M}\p{N}]*(?:ja[^\p{L}\p{M}\p{N}]+)?(?:kauf(?:e|en)?(?: es| das| sie| ihn)?|bestell(?:e|en)?(?: es| das| sie| ihn)|jetzt (?:kaufen|bestellen|bezahlen))[^\p{L}\p{M}\p{N}]*$|^[^\p{L}\p{M}\p{N}]*(?:oui[^\p{L}\p{M}\p{N}]+)?(?:ach[eè]te(?:z)?[- ]l[ea]s?|commande(?:z)?[- ]l[ea]s?|paye(?:z)?)[^\p{L}\p{M}\p{N}]*$|^[^\p{L}\p{M}\p{N}]*(?:s[ií][^\p{L}\p{M}\p{N}]+)?(?:c[oó]mpral[oa]s?|p[aá]gal[oa]s?|p[ií]del[oa]s?)[^\p{L}\p{M}\p{N}]*$", "iu";
    OPEN = r"(?<![\p{L}\p{M}])(?:where|how|which|what|who|whom|when|tell me|give me|may i have|can i have|could you|what['’]s|wo|wohin|wie|welche[rsnm]?|was|wem|wen|wann|où|comment|quel(?:le)?s?|qui|quand|combien|d[óo]nde|c[óo]mo|cu[áa]l(?:es)?|qui[ée]n|cu[áa]ndo|onde|qual|quais|quem|quando|dove|come|quale|quali|chi|waar|waarheen|hoe|welke?|gdzie|jak|kt[óo]r[yaąe]|komu|kiedy|где|куда|как|какой|какую|кому|когда|де|куди|як|яку|nereye|nerede|nasıl|hangi|kime|कहाँ|कहां|किधर|कैसे|किस|किसे|किसको|कौन|कब|क्या-क्या|बताइए|बताएं|बताएँ|बताएंगे|बताएँगे|বলবেন|বলুন|বলো|জানাবেন|দেবেন|কোথায়|কোথায়|কীভাবে|কিভাবে|কোন|কাকে|কখন|أين|كيف|متى)(?![\p{L}\p{M}])|哪|怎么|怎麼|谁|誰|どこ|どう|どの|いつ|어디|어떻게|어느|누구|언제", "iu";
    SENDS = r"\b(?:send|submit|post|publish)\b|schick|versend|absend|verstu|envo[iy]|env[ií]|invi[aoi]|wy[sś][łl]|отправ|надісл|надішл|gönder|भेज|পাঠা|أرسل|ارسل|送|发送|보내|보낼", "iu";
    WIPES_ASKED = r"\b(?:delete|remove|erase|trash|empty|overwrite|replace|force[- ]quit|throw (?:it|them|that|this) (?:away|out))\b|lösch|entfern|leeren|ersetz|supprim|effac|vider|remplac|borr[aeo]|elimin|vaci[ae]|reempla|apag|exclu|esvazi|cancell|rimuov|svuot|sostitu|verwijder|wissen|vervang|usun|skasow|opróżn|удал|стереть|очист|замен|видал|silmek|sileyim|boşalt|حذف|أحذف|हटा|मिटा|डिलीट|মুছ|ডিলিট|删|刪|清空|替换|替換|削除|消し|삭제|지우|지울", "iu";
    BUY_IT = r"\b(?:shall|should|may|can) i (?:(?:now|then|go ahead and) )*(?:buy (?:it|them|that|this)|order (?:it|them|that|this)|pay(?: for (?:it|them|that|this))?(?: now)?|place (?:the|your|this) order)(?: for)?(?: now)?\W*$", "i";
    PRICE = r"[$€£¥₹৳₽₩₺]\s?\d[\d.,]*|\d[\d.,]*\s?(?:[$€£¥₹৳₽₩₺]|(?:usd|eur|inr|bdt|rs|rupees?|euros?|dollars?|pounds?|taka)\b)", "giu";
}
tables! {
    YESES = r#"{"en":["Yes, send it","Yes, buy it","Yes, do it"],"hi":["हाँ, भेज दो","हाँ, खरीद लो","हाँ, कर दो"],"bn":["হ্যাঁ, পাঠিয়ে দাও","হ্যাঁ, কিনে ফেলো","হ্যাঁ, করো"],"de":["Ja, schick es ab","Ja, kauf es","Ja, mach das"],"fr":["Oui, envoie-le","Oui, achète-le","Oui, fais-le"],"es":["Sí, envíalo","Sí, cómpralo","Sí, hazlo"],"pt":["Sim, envia","Sim, compra","Sim, faz isso"],"it":["Sì, invialo","Sì, compralo","Sì, fallo"],"nl":["Ja, verstuur het","Ja, koop het","Ja, doe het"],"pl":["Tak, wyślij","Tak, kup","Tak, zrób to"],"ru":["Да, отправь","Да, купи","Да, сделай"],"uk":["Так, надішли","Так, купи","Так, зроби"],"tr":["Evet, gönder","Evet, satın al","Evet, yap"],"ar":["نعم، أرسل","نعم، اشتر","نعم، افعل"],"ja":["はい、送って","はい、買って","はい、お願い"],"ko":["네, 보내 주세요","네, 사 주세요","네, 해 주세요"],"zh":["是，发送","是，购买","是，做吧"],"ur":["ہاں، بھیج دو","ہاں، خرید لو","ہاں، کر دو"],"fa":["بله، بفرست","بله، بخر","بله، انجام بده"],"he":["כן, לשלוח","כן, לקנות","כן, לעשות את זה"],"el":["Ναι, στείλε το","Ναι, αγόρασέ το","Ναι, κάνε το"],"th":["ใช่ ส่งเลย","ใช่ ซื้อเลย","ใช่ ทำเลย"],"ta":["ஆம், அனுப்பு","ஆம், வாங்கு","ஆம், செய்"],"te":["అవును, పంపు","అవును, కొను","అవును, చెయ్యి"],"kn":["ಹೌದು, ಕಳುಹಿಸು","ಹೌದು, ಖರೀದಿಸು","ಹೌದು, ಮಾಡು"],"ml":["അതെ, അയയ്ക്കൂ","അതെ, വാങ്ങൂ","അതെ, ചെയ്യൂ"],"gu":["હા, મોકલી દો","હા, ખરીદી લો","હા, કરી દો"],"pa":["ਹਾਂ, ਭੇਜ ਦਿਓ","ਹਾਂ, ਖਰੀਦ ਲਓ","ਹਾਂ, ਕਰ ਦਿਓ"],"id":["Ya, kirim","Ya, beli","Ya, lakukan"],"vi":["Vâng, gửi đi","Vâng, mua đi","Vâng, làm đi"],"sw":["Ndiyo, tuma","Ndiyo, nunua","Ndiyo, fanya hivyo"],"fil":["Oo, ipadala mo","Oo, bilhin mo","Oo, gawin mo"],"sv":["Ja, skicka det","Ja, köp det","Ja, gör det"],"da":["Ja, send det","Ja, køb det","Ja, gør det"],"no":["Ja, send det","Ja, kjøp det","Ja, gjør det"],"fi":["Kyllä, lähetä se","Kyllä, osta se","Kyllä, tee se"],"cs":["Ano, odešli to","Ano, kup to","Ano, udělej to"],"ro":["Da, trimite","Da, cumpără","Da, fă asta"],"hu":["Igen, küldd el","Igen, vedd meg","Igen, csináld"]}"#;
}

fn field(e: &Value, k: &str) -> Rc<str> {
    e.get(k).text()
}
fn kind_and_role(e: &Value) -> String {
    format!("{} {}", field(e, "kind"), field(e, "role"))
}
fn words(t: &str) -> usize {
    re!(r"\s+").split(t).len()
}
fn gate(what: &str, app: &Value) -> R<bool> {
    Ok(module("gate").call(what, &[app.clone()])?.truthy())
}
pub fn to_checkout(label: &str, url: &str) -> bool {
    WAY.test(s::trim(label)) && !re!(r"checkout|payment|\/pay\b", "i").test(url)
}

/// The keys by which a mail program sends, beside ⌘↩: ⇧⌘D in Mail on the Mac, Alt+S in Outlook on Windows.
fn mail_keys(combo: &str, app: &Value) -> bool {
    let who = format!("{} {}", field(app, "name"), field(app, "bundleId"));
    let mut k: Vec<&str> = combo.split('+').map(|x| if re!(r"^(?:command|meta)$").test(x) { "cmd" } else { x }).collect();
    k.sort_by(|a, b| s::cmp(a, b));
    let k = k.join("+");
    (k == "cmd+d+shift" && re!(r"^mail |com\.apple\.mail\b", "i").test(&who)) || (k == "alt+s" && re!(r"outlook", "i").test(&who)) || (HARD.test(combo) && MAILS.test(&who))
}
fn is_find(e: &Value) -> bool {
    FIND.test(&format!("{} {} {}", field(e, "kind"), field(e, "label"), field(e, "placeholder")))
}
/// Return in a field of a page presses the button of its form: the first one that comes after the field. What does that one do? In a form with a password it signs in.
fn by_form(view: &Value, focused: &Value) -> &'static str {
    let is_field = |e: &Value| re!(r"field|combo").test(&field(e, "kind"));
    if !view.truthy() || !focused.get("frame").truthy() || !is_field(focused) || is_find(focused) {
        return "";
    }
    let all: Vec<Value> = view.get("elements").iter().into_iter().filter(|e| e.get("page").truthy() && e.get("frame").truthy()).collect();
    let (x, y) = (focused.path("frame.x").num(), focused.path("frame.y").num());
    let Some(i) = all.iter().position(|e| (e.path("frame.x").num() - x).abs() <= 3.0 && (e.path("frame.y").num() - y).abs() <= 3.0 && is_field(e)) else { return "" };
    let button = all[i + 1..].iter().find(|e| re!(r"^button$").test(&field(e, "kind")) && e.get("enabled") != false);
    match button.map_or("", kind) {
        "send" if focused.get("secure").truthy() || all.iter().any(|e| e.get("secure").truthy()) => "",
        k => k,
    }
}
fn says_send(e: &Value) -> bool {
    let t = re!(r"[\u200e\u200f\u202a-\u202e]", "g").replace(&field(e, "label"), "");
    let t = re!(r"\([^)]*\)", "g").replace(&t, " ");
    let t = s::trim(&t);
    !t.is_empty() && words(t) <= 5 && !STARTS.test(t) && GOES.test(t) && !FIELD.test(&kind_and_role(e))
}
fn pays(e: &Value) -> bool {
    let named = re!(r"[\u200e\u200f\u202a-\u202e]", "g").replace(&field(e, "label"), "");
    if re!(r"^button$").test(&field(e, "kind")) && words(s::trim(&named)) <= 7 && PRICE.test(&named) && PRICED.test(&named) && !NO_PAY.test(&named) {
        return true;
    }
    let t = re!(r"[$€£¥₹৳₽₩₺]?\s?\d[\d.,]*\s?(?:[$€£¥₹৳₽₩₺]|usd|eur|inr)?", "gi").replace(&named, " ");
    let t = s::trim(&t);
    !t.is_empty() && words(t) <= 6 && PAYS.test(t) && !NO_PAY.test(t) && (!CHOICE.test(&kind_and_role(e)) || (re!(r"^(?:static )?text$").test(&field(e, "kind")) && words(t) <= 3 && !WITH.test(t))) && !FIELD.test(&kind_and_role(e))
}
fn kind(e: &Value) -> &'static str {
    if pays(e) {
        "pay"
    } else if says_send(e) {
        "send"
    } else {
        ""
    }
}
/// Does this step let something go out? "send", "pay" or "". `verdict` is what the rules of gate.js say about it.
/// A button or a link that says so with a few words; the keys of a mail program, ⌘↩ and Return where they send, also in a form whose button says so. Where it says something else, Return is left to the AI: it
/// also adds a line to a list. `line`: what stands in the terminal already, for the Return after it.
fn goes_out(o: &Value) -> R<&'static str> {
    let (command, element, app, focused, verdict, view) = (o.get("command"), o.get("element"), o.get("app"), o.get("focused"), o.get("verdict"), o.get("view"));
    let cmd = field(&command, "cmd");
    let combo = re!(r"\s+", "g").replace(&s::lower(&field(&command, "combo")), "");
    let text = field(&command, "text");
    let (rule, category) = (verdict.get("rule"), verdict.get("category"));
    let mail_app = || MAILS.test(&app.get("name").or(app.get("bundleId")).text());
    if ["click", "double", "press"].contains(&&*cmd) {
        let k = kind(&element);
        return Ok(if k.is_empty() && rule == "dialog" && category == "pay" { "pay" } else { k });
    }
    if ((&*cmd == "type" && text.contains('\n')) || (&*cmd == "key" && RETURN.test(&combo))) && gate("isTerminal", &app)? {
        return Ok(if SHELL.test(&format!("{}{}", o.get("line").un("").string(), if &*cmd == "type" { &*text } else { "" })) { "send" } else { "" });
    }
    if &*cmd == "type" {
        if !text.contains('\n') {
            return Ok("");
        }
        let k = by_form(&view, &focused);
        return Ok(if k.is_empty() && (rule == "newline-sends" || rule == "chat-return") && !mail_app() { "send" } else { k });
    }
    if &*cmd != "key" {
        return Ok("");
    }
    if mail_keys(&combo, &app) {
        return Ok("send");
    }
    if HARD.test(&combo) {
        return Ok(if category == "send" { "send" } else { "" });
    }
    if combo == "space" {
        return Ok(kind(&focused));
    }
    if !RETURN.test(&combo) {
        return Ok("");
    }
    let k = kind(&focused);
    if !k.is_empty() {
        return Ok(k);
    }
    if focused.truthy() && is_find(&focused) {
        return Ok("");
    }
    let form = by_form(&view, &focused);
    if (rule == "browser-return" && gate("isCheckoutPage", &app)?) || form == "pay" {
        return Ok("pay");
    }
    if !form.is_empty() {
        return Ok("send"); // the page's form goes off with it
    }
    Ok(if rule == "chat-return" || (rule == "return-sends" && gate("isChatApp", &app)? && !mail_app()) { "send" } else { "" })
}

fn said(kind: &str) -> &'static Re {
    &SAID.iter().find(|x| x.0 == kind).expect("a kind of our own").1
}
pub fn all(words: &str) -> bool {
    let t = ALL_FINE.replace(&s::nfc(words), " ");
    said("all").test(&t) && !EXCEPT.test(&t)
}
/// Does the question speak of several things? Then the yes to it holds for all of them. Where "sie" can be one or many, the sentence before it tells.
pub fn many(text: &str) -> bool {
    let t = s::nfc(text);
    let mut parts: Vec<_> = re!(r#"(?<=[.!?。！？؟।]['’"”»)]*)\s*(?!$)"#, "u").split(s::trim(&t)).into_iter().filter(|x| !x.is_empty()).collect();
    while parts.len() > 1 && !re!(r"[?？؟]").test(&parts[parts.len() - 1]) {
        parts.pop();
    }
    let last = OFFER.replace(&parts.pop().unwrap_or_default(), " ");
    let more = |t: &str| all(t) || MANY.test(t);
    // where “yes to all” was offered, a bare yes is for this one
    more(&last) || (!ONE.test(&last) && !parts.is_empty() && !offers(text) && more(&parts.pop().unwrap()))
}
/// Is this from its first word to its last a yes, or the order to do it? "do" (the deed itself is named), "yes" or "". One word more that is not known here, and it may be a "don't", a "later" or a
/// change, in one of thousands of ways to say it: then only the AI, which understands it, can tell (LINES.yes).
fn clear(words: &str, deed: &str, alone: bool) -> &'static str {
    let t = s::nfc(words);
    let t = s::trim(&t);
    if t.is_empty() || re!(r"[?？؟]").test(t) {
        return "";
    }
    if OWN.iter().any(|(d, set)| *d == deed && set.contains(&plain(t))) {
        return "do";
    }
    let (mut had, mut some, mut rest) = ("", false, t.to_string());
    for k in ["yes", deed, "all", "fill"] {
        rest = said(k).replace_with(&rest, |_| {
            if k == deed {
                had = "do";
            } else if k == "yes" && had.is_empty() {
                had = "yes";
            } else if k == "all" {
                some = true;
            }
            " "
        });
    }
    if re!(r"[\p{L}\p{N}]", "u").test(&rest) {
        ""
    } else if had.is_empty() && alone && some && all(t) {
        "yes" // "All of them." is an answer to the question
    } else {
        had
    }
}
pub fn fine(words: &str) -> bool {
    let t = s::nfc(words);
    let t = s::trim(&t);
    if t.is_empty() || re!(r"[?？؟]").test(t) {
        return false;
    }
    let mut yes = THANKS.test(t);
    let rest = said("yes").replace_with(t, |_| {
        yes = true;
        " "
    });
    let rest = said("fill").replace(&rest, " ");
    yes && !re!(r"[\p{L}\p{N}]", "u").test(&re!(r"\b(?:thanks|you|danke|very much|so much|a lot)\b", "giu").replace(&rest, " "))
}
/// Do these words of the user let it go out? `waits`: something is ready and they were asked. What is no clear yes is none here: what it means, the AI tells (LINES.yes).
pub fn lets(words: &str, waits: &Value) -> Value {
    let t = s::trim(words);
    if t.is_empty() || BAN.test(t) {
        return Bool(false);
    }
    if ONLY.test(t) {
        return Bool(true);
    }
    let c = clear(t, "send", *waits == "send");
    if c == "do" {
        return Bool(true);
    }
    if !waits.truthy() {
        return waits.clone();
    }
    Bool(c == "yes" || (AND_SEND.test(t) && !LATER.test(t) && !NO.test(t) && !re!(r"[^\p{Script=Latin}\P{L}]", "u").test(t)))
}
/// Is this the user's yes to a purchase? `waits`: it was read back to them and they were asked. Only a yes, or words that say to buy: a short answer to something else is none.
pub fn buys(words: &str, waits: &Value, open: &Value) -> Value {
    let t = s::trim(words);
    if t.is_empty() || BAN.test(t) {
        return Bool(false);
    }
    if (waits.truthy() || open.truthy()) && ONLY_BUY.test(t) {
        return Bool(true);
    }
    if waits.truthy() { Bool(!clear(t, "buy", false).is_empty()) } else { waits.clone() }
}
/// Is this the user's yes to a deletion that waits for it? The order to delete alone is none: who has chosen to be asked is asked.
pub fn wipes(words: &str, waits: &Value) -> Value {
    let t = s::trim(words);
    Bool(waits.truthy() && !t.is_empty() && !BAN.test(t) && !clear(t, "wipe", true).is_empty())
}

/// For an AI that writes lines (hand-lines.js): in every language it understands itself whether it asks for something to be sent or bought, and whether the user said yes. The host checks
/// that there was such a question, and that these are the user's own words.
const LINE_WIPE: &str = "When the question you end with is whether to delete (throw away, empty, replace, end by force), write a line before done that says so: ask delete; ask all delete when you ask about several at once.";
const LINE_ASK: &str = "When the question you end with is whether to send (submit, post, publish) or whether to buy (order, pay), write a line before done that says so: ask send, or ask buy; ask all send when you ask about several at once.";
fn line_yes(what: &str, said: &str) -> String {
    let several = if what == "buy" { String::new() } else { format!("; when they let everything of this kind in the job go (“yes to all”), write yes all {what} <their words>") };
    let done = match what { "buy" => "ordered and paid for", "delete" => "deleted", _ => "sent" };
    format!(
        "You had asked them: “{said}” When their words now are a clear yes to that, in whatever language and however they put it, begin your answer with this line, their words copied as they stand: yes {what} <their words>. A yes holds for what you asked about{several}. A change together with the order to do it after that is such a yes as well: make the change first. Only then may it be {done}. When they say no, want something changed first, ask something or speak of something else, write no such line."
    )
}
fn go(said: &str) -> String {
    format!("You had asked the user: “{said}” Their words now are their yes to that. It is allowed now, whatever is said above about asking first: do it now, once, look that it went through, and tell them so. Do not show or read it to them again, and do not ask again.")
}

pub fn plain(t: &str) -> String {
    s::trim(&re!(r"[^\p{L}\p{M}\p{N}]+", "gu").replace(&s::lower(&s::nfc(t)), " ")).to_string()
}
/// Are these the user's own words, and no "no"? `said`: what they said now.
pub fn agrees(words: &str, said: &[Rc<str>]) -> bool {
    let w = plain(words);
    !w.is_empty() && said.iter().any(|x| format!(" {} ", plain(x)).contains(&format!(" {w} ")) && !BAN.test(x) && !(NO.test(x) && !YES.test(x)))
}
/// What our own buttons say is a clear yes in every one of these languages, also when somebody types or says it.
static OWN: LazyLock<Vec<(&str, HashSet<String>)>> = LazyLock::new(|| YESES.with(|y| [("wipe", 2), ("send", 0), ("buy", 1)].map(|(k, i)| (k, y.entries().iter().map(|e| plain(&e.1.at(i).string())).collect())).into()));
fn yes(kind: &Value, lang: &str) -> Value {
    YESES.with(|y| if y.has(lang) { y.get(lang) } else { y.get("en") }).at(if *kind == "pay" { 1 } else if *kind == "send" { 0 } else { 2 })
}
pub fn asks(text: &str) -> bool {
    re!(r#"[?？؟]["”’»)\s]*$"#).test(text)
}
fn question(text: &str) -> String {
    re!(r"(?<=[.!。！।])\s+").split(s::trim(text)).pop().unwrap_or_default().into_owned()
}
pub fn openly(text: &str) -> bool {
    let last = question(text);
    let Some(m) = OPEN.exec(&last) else { return false };
    let parts = re!(r"[,;:،，、–—]|(?<![\p{L}\p{M}])(?:and|or|und|oder|et|ou|y|o|e|en|of|oraz|i|и|или|та|і|ve|veya|और|या|এবং|আর|নাকি|و|أو)(?![\p{L}\p{M}])", "u").split(&last[m.start()..]);
    !parts.iter().filter(|p| !s::trim(p).is_empty()).any(|p| !OPEN.test(p) && (GOES.test(p) || COSTS.test(p) || SEND_IT.test(p)))
}
/// Does it offer the yes to everything of this kind (“yes to all”)? What stands in quotes is what the user may answer.
pub fn offers(said: &str) -> bool {
    re!(r#"[“„«"「『]([^“”„«»"「」『』]{2,40})[”“»"」』]"#, "gu").iter(said).iter().any(|m| all(m.s(1)) && !clear(m.s(1), "send", true).is_empty()) || re!(r"\byes to all\b", "i").test(said)
}
/// What the user's yes would do after this end of a job: "pay", "send", "delete", "ask" (something else) or "". `held`: the button that was not pressed; `told`: what the AI says it asks.
/// The question itself counts first: a mail about 80 euros is still only a mail.
fn waits_for(held: &Value, told: &Value, said: &str, care: bool) -> Value {
    if held.truthy() {
        return if *held == "pay" || *held == "delete" { held.clone() } else { "send".into() };
    }
    if care && asks(said) && !openly(said) && (*told == "delete" || (!told.truthy() && WIPES_ASKED.test(&question(said)))) {
        return "delete".into();
    }
    if *told == "delete" {
        return if asks(said) { "ask" } else { "" }.into();
    }
    let by_word = || Value::from(if *told == "pay" { "pay" } else { "send" });
    if !asks(said) {
        return if told.truthy() { by_word() } else { "".into() };
    }
    if openly(said) {
        return "ask".into();
    }
    if told.truthy() {
        return by_word();
    }
    let q = PRICE.replace(&question(said), " ");
    // what it cannot tell gets no button; the AI understands the answer all the same
    if BUY_IT.test(&q) {
        "pay"
    } else if !COSTS.test(&q) && (SENDS.test(&q) || GOES.test(&q)) {
        "send"
    } else {
        "ask"
    }
    .into()
}

pub fn exports() -> Value {
    let told = Obj::new();
    TOLD.iter().for_each(|(k, v)| told.set(k, *v));
    obj! {
        "langOf" => func!(|a| module("language").call("langOf", &a.args)),
        "waitsFor" => func!(|a| Ok(waits_for(&a[0].get("held").un(""), &a[0].get("asks").un(""), &a[0].get("said").text(), a[0].get("wipes").truthy()))),
        "toCheckout" => func!(|a| Ok(to_checkout(&a[0].text(), &a[1].get("url").text()).into())),
        "openly" => func!(|a| Ok(openly(&a[0].text()).into())),
        "all" => func!(|a| Ok(all(&a[0].text()).into())),
        "many" => func!(|a| Ok(many(&a[0].text()).into())),
        "offers" => func!(|a| Ok(offers(&a[0].text()).into())),
        "wipes" => func!(|a| Ok(wipes(&a[0].text(), &a[1].get("waits").un(false)))),
        "HELD_WIPE" => HELD_WIPE,
        "HELD_WIPE_NEXT" => HELD_WIPE_NEXT,
        "TOLD" => told,
        "LINES" => obj! { "wipe" => LINE_WIPE, "ask" => LINE_ASK, "yes" => func!(|a| Ok(line_yes(&a[0].string(), &a[1].string()).into())) },
        "agrees" => func!(|a| Ok(agrees(&a[0].text(), &a[1].iter().iter().map(Value::text).collect::<Vec<_>>()).into())),
        "HELD" => HELD,
        "HELD_NEXT" => HELD_NEXT,
        "HELD_PAY" => HELD_PAY,
        "GO" => func!(|a| Ok(go(&a[0].string()).into())),
        "goesOut" => func!(|a| Ok(goes_out(&a[0])?.into())),
        "lets" => func!(|a| Ok(lets(&a[0].text(), &a[1].get("waits").un(false)))),
        "fine" => func!(|a| Ok(fine(&a[0].text()).into())),
        "buys" => func!(|a| Ok(buys(&a[0].text(), &a[1].get("waits").un(false), &a[1].get("open").un(false)))),
        "yes" => func!(|a| Ok(yes(&a[0], &a[1].un("en").string()))),
        "asks" => func!(|a| Ok(asks(&a[0].text()).into())),
        "says" => func!(|a| Ok(GOES.test(&a[0].text()).into())),
        "costs" => func!(|a| Ok(COSTS.test(&a[0].text()).into())),
    }
}
