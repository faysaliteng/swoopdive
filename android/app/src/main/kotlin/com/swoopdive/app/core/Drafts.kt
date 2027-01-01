package com.swoopdive.app.core

/** What the person said: [now] in this job, [before] in the jobs before it in the same talk. */
class Given(val now: List<String>, val before: List<String> = emptyList()) { val stays by lazy { Drafts.stays(now, before) }; val buys by lazy { Drafts.buys(now) }; val wipes by lazy { Drafts.wipes(now) } }

/**
 * Does the person's own order say that its text stays open? "Draft a post that …", "don't send it yet", "let me see it first". What they said last counts:
 * "now send it" lets it go. What the order only dictates ("write: don't send the parcel yet") is none of that.
 */
object Drafts {
    private val I = RegexOption.IGNORE_CASE
    private const val L = "\\p{L}\\p{M}\\p{N}"
    private fun any(vararg s: String) = Regex("(?<![$L])(?:${s.joinToString("|") { OwnWords.nfc(it) }})(?![$L])", I)
    /** Calls it a draft. */
    private val DRAFT = any("(?:a|an|the|as|my|only|just|save|this|another|new|short)\\s+(?:\\S+\\s+){0,2}drafts?", "^(?:please\\s+)?draft", "draft\\s+(?:me|a|an|the|it|this|that|up|something)", "entwurf", "entwirf", "brouillon", "borrador", "rascunho", "bozza", "kladje", "szkic", "черновик", "чернетк\\p{L}*", "taslak", "مسودة", "ड्राफ्ट", "ড্রাফট", "খসড়া", "草稿", "下書き", "초안")
    private const val OUT = "(?:send|post|publish|submit|share|tweet)"
    private val NOT = any("(?:do\\s*n.?t|do not|never|not)\\s+(?:actually\\s+|really\\s+)?$OUT(?:\\s+(?:it|this|that|them|anything))?(?:\\s+(?:yet|now|off|out))?", "without\\s+(?:sending|posting|publishing)", "not\\s+(?:yet\\s+)?(?:to\\s+be\\s+)?sent(?:\\s+yet)?", "(?:noch\\s+)?nicht\\s+(?:ab)?(?:senden|schicken|abschicken|posten|veröffentlichen)", "ohne\\s+(?:es\\s+|sie\\s+|ihn\\s+)?(?:zu\\s+senden|abzuschicken|abzusenden|zu\\s+posten)",
        "schick(?:e)?\\s+(?:es|sie|ihn|das)\\s+(?:noch\\s+)?nicht(?:\\s+ab)?", "ne\\s+l.?\\s*(?:envoie|publie)z?\\s+pas(?:\\s+encore)?", "sans\\s+l.?\\s*(?:envoyer|publier)", "no\\s+lo\\s+(?:envíes|mandes|publiques)(?:\\s+todavía|\\s+aún)?", "sin\\s+(?:enviar|mandar|publicar)(?:lo)?", "não\\s+(?:envie|mande|publique)(?:\\s+ainda)?", "sem\\s+enviar", "non\\s+(?:inviarlo|mandarlo|inviare|pubblicare|mandare)(?:\\s+ancora)?", "senza\\s+(?:inviare|mandare)", "не\\s+(?:отправляй|публикуй|посылай)(?:те)?", "(?:अभी\\s+)?मत\\s+(?:भेजना|भेजो|भेजिए)", "(?:এখনই?\\s+)?(?:পাঠাবে|পাঠিও|পাঠাবেন)\\s*না", "পাঠিও না")
    private val SEE = any("(?:let|show)\\s+me\\s+(?:see|read|check|look\\s+at|review)?\\s*(?:it|this|that|the\\s+text)?\\s*(?:first|before\\b.{0,30})", "(?:i|so\\s+i|until\\s+i)\\s+(?:want\\s+to|can|have|will|'ll|have\\s+to|need\\s+to|must)?\\s*(?:see|read|check|look\\s+at|review|approve|seen|read|checked|approved)\\s*(?:it|this|that)?\\s*(?:first|before\\b.{0,30})", "wait\\s+for\\s+my\\s+(?:ok|okay|yes|approval)", "zeig(?:e)?\\s+(?:es|sie|ihn|das)?\\s*mir\\s+(?:erst|zuerst|vorher)", "montre(?:z)?(?:-le)?(?:-moi)?\\s+d.abord", "muéstramelo\\s+(?:primero|antes)", "पहले\\s+मुझे\\s+(?:दिखाओ|दिखाना|दिखाइए)", "আগে\\s+আমাকে\\s+(?:দেখাও|দেখান|দেখিও)")
    private val GOES = any("(?<!n.t )(?<!n't )(?<!not )(?<!never )$OUT\\s+(?:it|this|that|them|the\\s+(?:draft|message|mail|email|post|reply|text))(?:\\s+(?:now|off|out|to\\s+.{1,40}))?", "^(?:ok|okay|yes|now|and|good|fine|perfect)?[\\s,]*(?:now\\s+)?$OUT(?:\\s+(?:now|off))?[.!\\s]*$", "(?:go\\s+ahead\\s+and|and\\s+then|then|and)\\s+$OUT", "(?:schick|sende?|poste)\\s+(?:es|sie|ihn|das|den\\s+entwurf)\\s+(?:jetzt\\s+)?(?:ab)?", "envoie(?:z)?[- ]le", "envíalo|mándalo|publícalo", "envie\\s+agora|pode\\s+enviar", "invialo|mandalo", "отправь|отправляй", "(?:अब\\s+)?भेज\\s+(?:दो|दीजिए)", "(?:এখন\\s+)?পাঠিয়ে\\s+(?:দাও|দিন)", "^পাঠাও$", "^भेजो$")
    private val QUOTED = Regex("[\"“„«][^\"“”„«»]{2,}[\"”“»]"); private val DICTATED = Regex("(?:\\b(?:saying|says|say|that\\s+says|text|write|reply|answer|schreib(?:e)?|dis|di|escribe))\\s*:\\s.*$", setOf(I, RegexOption.DOT_MATCHES_ALL))
    /** The order without what it dictates. */
    private val PASSED_ON = Regex("\\b(?:tell|ask|remind|message)\\s+[^:]{1,40}:\\s.*$|\\b(?:tell|ask|remind)\\s+\\S+\\s+(?:to\\s+|that\\s+\\S+\\s+should\\s+)?(?:don't|do not|not)\\s.*$", setOf(I, RegexOption.DOT_MATCHES_ALL))
    private fun own(t: String) = t.replace('’', '\'').replace(QUOTED, " … ").replace(DICTATED, " … ").replace(PASSED_ON, " … ")

    /** An order that only changes a text that is open already: what is added to a draft leaves it a draft. */
    private val CHANGES = Regex("^\\W*(?:(?:no|ok|okay|please|now|and|also|oh|wait|actually|und|bitte|nein)[\\s,]+)*(?:add|also\\s+(?:add|write|say|mention)|put\\s+in|insert|include|make\\s+(?:it|that|the\\s+text)|change|replace|rewrite|rephrase|shorten|correct|fix\\s+the\\s+(?:text|typo|spelling)|remove\\s+the\\s+(?:last|first)|take\\s+out|translate\\s+it|füge|ergänze|ändere|ersetze|kürze|mach\\s+es|ajoute|rends-le|remplace|añade|agrega|cambia|hazlo|acrescente|adicione|mude|aggiungi|rendilo|इसमें|जोड़ो|जोड़|এতে|যোগ\\s+করো)(?![$L])", I)
    fun stays(now: List<String>, before: List<String>) = stays(now) || before.isNotEmpty() && now.isNotEmpty() && CHANGES.containsMatchIn(OwnWords.nfc(now.first())) && now.none { lets(it) } && stays(before)
    private fun lets(t: String) = GOES.containsMatchIn(OwnWords.nfc(own(t)))

    /** [said]: everything the person said in this job, in order. */
    fun stays(said: List<String>): Boolean {
        var stays = false
        for (raw in said) {
            val t = OwnWords.nfc(own(raw)).trim(); if (t.isEmpty()) continue
            val keep = (NOT.findAll(t) + SEE.findAll(t) + DRAFT.findAll(t)).map { it.range.first to it.range.last }.toList(); val not = NOT.findAll(t).map { it.range }.toList()
            // "send it" inside "don't send it" lets nothing go.
            val go = GOES.findAll(t).filter { g -> not.none { it.first <= g.range.last && g.range.first <= it.last } && SEE.findAll(t).none { s -> s.range.first <= g.range.last && g.range.first <= s.range.last } }.map { it.range.first }.toList()
            if (keep.isEmpty() && go.isEmpty()) continue
            stays = go.isEmpty() || keep.isNotEmpty() && NOT.containsMatchIn(t) && keep.maxOf { it.first } > go.max() || keep.isNotEmpty() && SEE.containsMatchIn(t)
        }
        return stays
    }

    /** Words that ask for something to be bought. Only then the hands may press the button that pays after three seconds; otherwise they wait for a yes. */
    private val BUYS = any("buy(?:ing)?", "purchase", "order(?:ing)?\\s+(?:it|this|that|them|me|us|a|an|the|some|one|two|three|four|five|six|\\d+|more|another|my\\s+usual|food|pizza)", "pay(?:ing)?", "book(?:ing)?\\s+(?:it|this|that|me|us|a|an|the|one|two|three|\\d+|tickets?)", "place\\s+(?:the\\s+|my\\s+|an\\s+)?order", "subscribe", "donate", "top\\s+up", "check\\s*out", "transfer", "send\\s+(?:\\S+\\s+){0,3}[$€£¥₹৳]?\\d+", "kauf(?:e|en)?", "bestell(?:e|en)?", "(?:be)?zahl(?:e|en)?", "buch(?:e|en)?", "überweis(?:e|en)?", "achète(?:r|z)?", "commande(?:r|z)?", "paie|paye(?:r|z)?", "réserve(?:r|z)?", "compra(?:r)?", "cómpra(?:me|lo)", "pide|pedir", "paga(?:r)?", "reserva(?:r)?", "compre", "peça", "pague", "reserve", "acquista(?:re)?", "ordina(?:re)?", "prenota(?:re)?", "kup", "zamów", "zapłać", "купи(?:ть)?", "закажи", "оплати", "satın\\s+al", "sipariş\\s+ver", "öde", "खरीदो|खरीदें|खरीद", "ऑर्डर", "भुगतान", "बुक", "কিনো|কেনো|কিনে|কিনুন", "অর্ডার", "পেমেন্ট", "বুক", "اشتر", "اطلب", "ادفع") 
    private val BUYS_PACKED = Regex("买|購買|购买|下单|付款|支付|预订|買って|購入|注文|予約|支払|구매|주문|결제|예약")
    fun buys(said: List<String>) = said.any { val t = own(OwnWords.nfc(it)); BUYS.containsMatchIn(t) || BUYS_PACKED.containsMatchIn(t) }
    private val WIPES = Words.any("delete|remove|erase|uninstall|discard|clear|empty|trash|wipe|throw (?:it |them )?away|get rid of|cancel|unsubscribe|deactivate|close (?:the |my )?account|clean up", Words.DELETE + listOf("lösche", "entferne", "leere", "deinstalliere", "supprime", "efface", "vide", "désinstalle", "borra", "vacía", "apague", "exclua", "remova", "cancella", "svuota", "удали", "сотри", "видали", "हटाओ", "मिटाओ", "डिलीट", "মুছে", "মোছো", "ডিলিট"))
    /** Did the person themself speak of deleting? */
    fun wipes(said: List<String>) = said.any { WIPES.containsMatchIn(own(OwnWords.nfc(it))) }
}
