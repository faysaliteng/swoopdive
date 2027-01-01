package com.swoopdive.app.core

import com.swoopdive.app.core.DraftWords as W

/** What the person said: [now] in this job, [before] in the jobs before it in the same talk. */
class Given(val now: List<String>, val before: List<String> = emptyList()) { val stays by lazy { Drafts.stays(now, before) }; val buys by lazy { Drafts.buys(now) }; val wipes by lazy { Drafts.wipes(now) } }

/**
 * Does the person's own order say that its text stays open? "Draft a post that …", "don't send it yet", "let me see it first". What they said last counts:
 * "now send it" lets it go. What the order only dictates ("write: don't send the parcel yet") is none of that. The steps are those of src/sending.js.
 */
object Drafts {
    private val I = RegexOption.IGNORE_CASE
    private const val L = "\\p{L}\\p{M}\\p{N}"
    private fun any(vararg s: String) = Regex("(?<![$L])(?:${s.joinToString("|") { OwnWords.nfc(it) }})(?![$L])", I)
    private fun Regex.ends(t: String) = findAll(t).map { it.range.last + 1 }.toList()

    /** Every part of it that speaks of sending in another language than English: where it ends, and whether it lets the text go. */
    private fun elsewhere(t: String): List<Pair<Int, Boolean>> {
        val out = ArrayList<Pair<Int, Boolean>>(); var at = 0
        fun add(part: String, end: Int) {
            if (!W.ELSE_SENDS.containsMatchIn(part)) return
            if (!W.NOT_SO.containsMatchIn(part)) { out += end to true; return }
            if (part.any { it.isLetter() && Character.UnicodeScript.of(it.code) != Character.UnicodeScript.LATIN }) { if (part.trim().length <= 40) out += end to false; return }
            val rest = listOf(W.ELSE_SENDS, W.FILL, W.NOT_SO, W.YET).fold(part) { s, r -> r.replace(s, " ") }; if (rest.none { it.isLetterOrDigit() }) out += end to false
        }
        for (x in W.SPLIT.findAll(t)) { add(t.substring(at, x.range.first), x.range.first); at = x.range.last + 1 }
        add(t.substring(at), t.length); return out
    }
    private val VERB = Regex("\\b(?:send|post|publish|submit|tweet)", I); private fun verb(t: String) = VERB.find(t)?.value?.lowercase().orEmpty()
    private val YET = Regex("\\b(?:yet|until|till|before|unless|without)\\b", I); private val LAST_WORD = Regex("\\p{L}+[^\\p{L}]*$"); private val END = Regex("[.!?\\n]")
    private class Wait(val at: Int, val verb: String, val yet: Boolean)
    /** The order, and the words that it only dictates. */
    private fun parts(words: String): Pair<String, String> { val t = W.QUOTED.replace(OwnWords.nfc(words), " … "); val cut = W.DICTATES.find(t)?.let { it.range.last + 1 } ?: t.length; return t.substring(0, cut) to t.substring(cut) }
    private fun without(order: String) = W.MYSELF.replace(order) { " ".repeat(it.value.length) }

    /** One thing that was said: true, the text stays; false, it goes; null, it says nothing about that. */
    private fun stand(words: String): Boolean? {
        val (order, text) = parts(words); if (order.isBlank()) return null; val own = without(order); val other = elsewhere(order)
        val wait = W.WAIT.findAll(order).map { Wait(it.range.last + 1, verb(it.value), YET.containsMatchIn(it.value)) }.toList() + other.filter { !it.second }.map { Wait(it.first, "", true) }; val show = W.SHOW.ends(order)
        val lets = W.OUT.findAll(own).filter { x -> !W.NEG.containsMatchIn(own.substring(0, x.range.first + (LAST_WORD.find(x.value)?.range?.first ?: 0))) }.toList()
        val did = lets.map { verb(it.value) }; val outs = lets.map { it.range.last + 1 } + other.filter { it.second }.map { it.first }; val last = outs.maxOrNull() ?: -1
        if (text.isNotEmpty()) {
            if (W.END_WAIT.containsMatchIn(text) || W.END_SHOW.containsMatchIn(text)) return true
            val from = W.TAIL.find(text)?.range?.first ?: -1; elsewhere(text).lastOrNull { it.first > from }?.let { return !it.second }
            if (W.END_OUT.containsMatchIn(text) || W.AND_SEND.containsMatchIn(text)) return false
        }
        if (wait.any { it.at > last && (last < 0 || it.yet || it.verb.isEmpty() || it.verb in did) }) return true // "send it to Ana, don't post it" keeps nothing back
        show.maxOrNull()?.let { at -> if (outs.none { it > at && END.containsMatchIn(own.substring(at, it)) } && !W.WRITES.containsMatchIn(own.substring(at))) return true }
        return if (last >= 0) false else if (W.MAKES.containsMatchIn(order)) true else null
    }
    /** "Send it", "yes", and nothing that turns it round. */
    private fun lets(words: String): Boolean { val t = OwnWords.nfc(words).trim(); return !W.BAN.containsMatchIn(t) && (W.ONLY.containsMatchIn(t) || Control.YES.matches(t) || W.SEND_IT.containsMatchIn(t) || W.AND_SEND.containsMatchIn(t) && !W.LATER.containsMatchIn(t) && !W.NO.containsMatchIn(t)) }

    /** [said]: everything the person said in this job, in order. The last word about it counts. */
    fun stays(said: List<String>): Boolean { for (w in said.asReversed()) { stand(w)?.let { return it }; if (lets(w)) return false }; return false }

    /** An order that only changes a text that is open already: what is added to a draft leaves it a draft. */
    private val CHANGES = Regex("^\\W*(?:(?:no|ok|okay|please|now|and|also|oh|wait|actually|und|bitte|nein)[\\s,]+)*(?:add|also\\s+(?:add|write|say|mention)|put\\s+in|insert|include|make\\s+(?:it|that|the\\s+text)|change|replace|rewrite|rephrase|shorten|correct|fix\\s+the\\s+(?:text|typo|spelling)|remove\\s+the\\s+(?:last|first)|take\\s+out|translate\\s+it|füge|ergänze|ändere|ersetze|kürze|mach\\s+es|ajoute|rends-le|remplace|añade|agrega|cambia|hazlo|acrescente|adicione|mude|aggiungi|rendilo|इसमें|जोड़ो|जोड़|এতে|যোগ\\s+করো)(?![$L])", I)
    private fun changes(t: String) = CHANGES.containsMatchIn(OwnWords.nfc(t))
    fun stays(now: List<String>, before: List<String>): Boolean {
        if (stays(now)) return true; if (before.isEmpty() || now.isEmpty() || !changes(now.first()) || now.any { lets(it) || stand(it) == false }) return false
        return stays(before.drop(maxOf(0, before.indexOfLast { !changes(it) }))) // the job that began the text, and what was changed in it since
    }

    /** What the order itself asks for, without what it dictates. */
    private fun own(t: String) = without(parts(t).first)
    /** Words that ask for something to be bought. Only then the hands may press the button that pays after three seconds; otherwise they wait for a yes. */
    private val BUYS = any("buy(?:ing)?", "purchase", "order(?:ing)?\\s+(?:it|this|that|them|me|us|a|an|the|some|one|two|three|four|five|six|\\d+|more|another|my\\s+usual|food|pizza)", "pay(?:ing)?", "book(?:ing)?\\s+(?:it|this|that|me|us|a|an|the|one|two|three|\\d+|tickets?)", "place\\s+(?:the\\s+|my\\s+|an\\s+)?order", "subscribe", "donate", "top\\s+up", "check\\s*out", "transfer", "send\\s+(?:\\S+\\s+){0,3}[$€£¥₹৳]?\\d+", "kauf(?:e|en)?", "bestell(?:e|en)?", "(?:be)?zahl(?:e|en)?", "buch(?:e|en)?", "überweis(?:e|en)?", "achète(?:r|z)?", "commande(?:r|z)?", "paie|paye(?:r|z)?", "réserve(?:r|z)?", "compra(?:r)?", "cómpra(?:me|lo)", "pide|pedir", "paga(?:r)?", "reserva(?:r)?", "compre", "peça", "pague", "reserve", "acquista(?:re)?", "ordina(?:re)?", "prenota(?:re)?", "kup", "zamów", "zapłać", "купи(?:ть)?", "закажи", "оплати", "satın\\s+al", "sipariş\\s+ver", "öde", "खरीदो|खरीदें|खरीद", "ऑर्डर", "भुगतान", "बुक", "কিনো|কেনো|কিনে|কিনুন", "অর্ডার", "পেমেন্ট", "বুক", "اشتر", "اطلب", "ادفع") 
    private val BUYS_PACKED = Regex("买|購買|购买|下单|付款|支付|预订|買って|購入|注文|予約|支払|구매|주문|결제|예약")
    fun buys(said: List<String>) = said.any { val t = own(it); BUYS.containsMatchIn(t) || BUYS_PACKED.containsMatchIn(t) }
    private val WIPES = Words.any("delete|remove|erase|uninstall|discard|clear|empty|trash|wipe|throw (?:it |them )?away|get rid of|cancel|unsubscribe|deactivate|close (?:the |my )?account|clean up", Words.DELETE + listOf("lösche", "entferne", "leere", "deinstalliere", "supprime", "efface", "vide", "désinstalle", "borra", "vacía", "apague", "exclua", "remova", "cancella", "svuota", "удали", "сотри", "видали", "हटाओ", "मिटाओ", "डिलीट", "মুছে", "মোছো", "ডিলিট"))
    /** Did the person themself speak of deleting? */
    fun wipes(said: List<String>) = said.any { WIPES.containsMatchIn(own(it)) }
}
