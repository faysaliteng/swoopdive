package com.swoopdive.app.core

import java.text.Normalizer
import java.util.Locale

/**
 * Words with a meaning of their own when they are said or typed: stop, pause, go on, and the name that SwoopDive answers to. The lists follow app/lib/words.js.
 * A stop word counts only when nothing else is said: "stop the music" is an order.
 */
object Spoken {
    private fun list(s: String) = s.split('|').map { flat(it) }.filter { it.isNotEmpty() }
    private val SIGNS = Regex("[\\u064B-\\u0652\\u0670\\u0640]"); private val ACCENT = Regex("([a-z])\\p{M}+"); private val NO_WORD = Regex("[^\\p{L}\\p{M}\\p{N}']+")
    /** Small letters, no marks between the words, no accents where they are only writing. */
    fun flat(s: String): String {
        val a = Normalizer.normalize(s, Normalizer.Form.NFKC).lowercase(Locale.ROOT).replace('’', '\'').replace('`', '\'').replace('´', '\'').replace(SIGNS, "").replace('أ', 'ا').replace('إ', 'ا').replace('آ', 'ا')
        return Normalizer.normalize(Normalizer.normalize(a, Normalizer.Form.NFD).replace(ACCENT, "$1"), Normalizer.Form.NFC).replace(NO_WORD, " ").trim()
    }

    private val STOP = (list("stop|stop it|stop that|stop now|stop the job|stop everything|stop working|cancel|cancel it|cancel that|cancel the job|abort|halt|enough|that's enough") +
        list("stopp|anhalten|aufhören|hör auf|abbrechen|abbruch|brich ab|genug|halt") + list("arrête|arrête ça|arrêtes|arrêter|arrêtez|arrête-toi|arrêt|annule|annuler|annulez|assez|ça suffit") +
        list("para|parar|para ya|detente|detén|alto|cancela|cancelar|basta|ya basta") + list("fermati|ferma|fermo|fermare|annulla|annullare|smettila") + list("pare|pára|pare já|cancele|chega") +
        list("stoppen|annuleer|annuleren|hou op|ophouden|genoeg") + list("zatrzymaj|zatrzymaj się|przestań|anuluj|dość|stój|przerwij") + list("стоп|остановись|останови|остановить|хватит|отмена|отмени|отменить|прекрати|стой") +
        list("зупинись|зупини|зупинити|досить|скасуй|скасувати|відміна|припини|стій") + list("dur|durdur|iptal|iptal et|yeter|bırak") + list("توقف|قف|أوقف|إلغاء|ألغ|كفى|ستوب") +
        list("रुको|रुकिए|रुक जाओ|रोको|रोक दो|बस|बस करो|रद्द करो|स्टॉप") + list("থামো|থামুন|থাম|থামাও|বন্ধ করো|বন্ধ কর|বাতিল|বাতিল করো|স্টপ") + list("停|停止|停下|停下来|停一下|取消|别动|住手") +
        list("ストップ|止まれ|止まって|止めて|止めろ|とめて|とまれ|やめて|やめろ|中止|キャンセル") + list("멈춰|멈춰요|멈추세요|그만|그만해|정지|중지|취소|스톱") + list("berhenti|hentikan|batal|dừng lại|dừng|หยุด|रूको|بس کرو|رکو")).toSet()
    /** Only the voice falls silent, the job goes on. */
    private val QUIET = list("stop talking|stop speaking|stop reading|be quiet|quiet|silence|shut up|hush|sei still|ruhe|tais-toi|silence|cállate|silencio|zitto|silenzio|cicho|тихо|замолчи|चुप|चुप रहो|চুপ|চুপ করো").toSet()
    private val PAUSE = list("wait|wait a moment|wait a minute|wait a second|hold on|hang on|pause|pause it|one moment|not yet|warte|warte mal|moment|moment mal|einen moment|attends|attendez|un moment|espera|espere|un momento|aspetta|aspetti|pausa|espera aí|wacht|wacht even|poczekaj|czekaj|подожди|подождите|пауза|зачекай|bekle|انتظر|रुको ज़रा|इंतज़ार करो|অপেক্ষা করো|অপেক্ষা করুন|等一下|等等|待って|ちょっと待って|잠깐|잠깐만|기다려").toSet()
    private val ON = list("go on|continue|carry on|keep going|resume|go ahead|proceed|weiter|mach weiter|weitermachen|fortfahren|continue maintenant|vas-y|allez-y|reprends|sigue|continúa|continua|adelante|vai avanti|avanti|riprendi|continue agora|ga door|ga verder|doorgaan|kontynuuj|dalej|продолжай|продолжайте|дальше|продовжуй|далі|devam|devam et|تابع|استمر|जारी रखो|आगे बढ़ो|চালিয়ে যাও|继续|続けて|계속|계속해").toSet()
    private val POLITE = list("please|bitte|s'il te plaît|s'il vous plaît|por favor|per favore|alsjeblieft|proszę|пожалуйста|будь ласка|lütfen|من فضلك|कृपया|প্লিজ|请|ください|주세요|now|jetzt|ok|okay|no").sortedByDescending { it.length }
    /** What people put before and behind a stop when it has to be quick: "no no, stop", "wait, stop right there", "I said stop". Alone none of it stops anything. */
    private val HURRY = (PAUSE + list("no|no no|nope|oh|oh no|hey|ok|okay|alright|all right|just|i said|i say|can you|could you|you can|you should|will you|nein|oh nein|ich sagte|kannst du|non|oh non|j'ai dit|ay|ay no|he dicho|ho detto|não|ai não|eu disse|nee|nie|нет|ні|я сказал|hayır|لا|नहीं|अरे|না|আরে|এই|不|不要|いや|아니")).sortedByDescending { it.length }
    private val AT_ONCE = list("right now|right there|right away|immediately|at once|for now|there|sofort|auf der stelle|tout de suite|immédiatement|ahora mismo|inmediatamente|subito|agora mesmo|imediatamente|nu|meteen|natychmiast|немедленно|сейчас же|негайно|hemen|فورا|अभी|तुरंत|এখনই|এখুনি").sortedByDescending { it.length }
    private val PACKED = Regex("[\\u3040-\\u30ff\\u4e00-\\u9fff\\uac00-\\ud7af]")

    private fun only(text: String, words: Set<String>): Boolean {
        var t = flat(text); if (t.isEmpty() || t.length > 60) return false
        while (true) {
            if (t in words) return true
            val cut = POLITE.firstNotNullOfOrNull { p ->
                (if (t.startsWith("$p ")) t.substring(p.length + 1) else if (t.endsWith(" $p")) t.dropLast(p.length + 1) else if (PACKED.containsMatchIn(p) && t != p && t.startsWith(p)) t.substring(p.length).trim() else if (PACKED.containsMatchIn(p) && t != p && t.endsWith(p)) t.dropLast(p.length).trim() else "").ifEmpty { null }
            } ?: break
            t = cut
        }
        val w = t.split(' ')
        for (n in 1..w.size / 2) { val first = w.take(n).joinToString(" "); if (w.size % n == 0 && first in words && w.indices.all { w[it] == w[it % n] }) return true } // "stop stop stop"
        return w.size in 2..4 && w.all { it in words }
    }
    fun isStop(text: String): Boolean {
        if (only(text, STOP)) return true
        var t = flat(text); if (t.isEmpty() || t.length > 60) return false
        repeat(5) {
            val a = HURRY.firstOrNull { t.startsWith("$it ") }; val b = if (a != null) null else AT_ONCE.firstOrNull { t.endsWith(" $it") }
            t = if (a != null) t.substring(a.length + 1) else if (b != null) t.dropLast(b.length + 1) else return false
            if (only(t, STOP)) return true
        }
        return false
    }
    fun isQuiet(text: String) = only(text, QUIET)
    fun isPause(text: String) = only(text, PAUSE)
    fun isGoOn(text: String) = only(text, ON)
    /** A stop word anywhere: only for what is heard while SwoopDive itself is talking. */
    fun hasStop(text: String): Boolean { val t = " ${flat(text)} "; return STOP.any { if (PACKED.containsMatchIn(it)) t.contains(it) else t.contains(" $it ") } }

    /** The sentence hangs in the air: somebody who stops here is thinking, and not through. */
    fun hangs(text: String): Boolean = text.trimEnd().endsWith(',') || flat(text).let { t -> t.substringAfterLast(' ') in HANGS }
    private val HANGS = list("and|or|but|then|with|to|for|from|the|a|an|my|his|her|our|your|in|on|at|of|about|that|because|if|when|und|oder|aber|dann|mit|für|von|an|der|die|das|den|dem|ein|eine|mein|dass|weil|wenn|et|ou|mais|puis|avec|à|de|le|la|les|un|une|que|y|o|pero|con|para|el|los|una|e|ma|poi|per|di|il|com|mas|um|uma|और|या|फिर|लेकिन|को|के|से|এবং|আর|বা|তারপর|কিন্তু|и|или|но|с|для|ve|ama|ile|için|um|uh|äh|ähm|euh|eh").toSet()
}

/**
 * Does somebody call it? It answers to "Hey SwoopDive" as the speech recognitions write it, and to the name the person has given it. They write a name they do not
 * know in their own way ("menu", "me new", "Minoo" for Minu), so what counts is how it sounds. [latin] turns another script into Latin letters.
 */
class NameEar(name: String = "", private val latin: (String) -> String = { it }) {
    private val own = name.trim().takeIf { it.isNotEmpty() && !Regex("swoop\\s?dive", I).matches(it) }.orEmpty()
    private val mine = sound(own); private val count = own.split(Regex("[\\s-]+")).size
    private val most = if (mine.length < 3) 0.0 else maxOf(0.5, mine.length * 0.2)

    /** What was said after the name: "" when nothing was, null when nobody called. */
    fun called(text: String): String? {
        val t = text.trim(); if (t.isEmpty()) return null
        WAKE.find(t)?.let { if (it.range.first < 60) return rest(t, it.range.last + 1) }
        if (ALONE.matches(t)) return ""
        BARE.find(t)?.let { return it.groupValues[1].trim() }
        if (foreign(t)) { val w = t.split(' '); for (n in 1..minOf(5, w.size)) { val m = WAKE.find(plain(w.take(n).joinToString(" "))); if (m != null && m.range.first < 12) return w.drop(n).joinToString(" ").trimStart(*MARKS) } }
        return if (mine.isEmpty()) null else calledOwn(t)
    }
    private fun rest(t: String, from: Int) = t.substring(minOf(from, t.length)).trimStart(*MARKS)
    private fun plain(t: String) = latin(t).lowercase(Locale.ROOT).replace(Regex("[^a-z ]"), "")
    private fun foreign(t: String) = t.any { it.isLetter() && it > '\u024f' }

    private class Hit(val off: Double, val halt: Boolean, val rest: String)
    private fun calledOwn(t: String): String? {
        for (g in GREET.findAll(t)) {
            if (g.range.first > 40) break
            val m = begins(t.substring(g.range.last + 1)) ?: continue
            if (m.off <= 0.5 || m.rest.isEmpty() && mine.length > 5 || TO_IT.containsMatchIn(m.rest)) return m.rest
        }
        val m = begins(t) ?: return null
        if (OTHERS.containsMatchIn(t) || m.off > 0.5) return null
        if (COMMAND.containsMatchIn(m.rest)) return m.rest
        // Without a greeting the name may only be talked about: "Alex called me", "Alex, my brother, …".
        return if (m.off < 0.3 && (m.rest.isEmpty() || TO_IT.containsMatchIn(m.rest) || m.halt && !ABOUT.containsMatchIn(m.rest))) m.rest else null
    }
    /** Does the text begin with the name? The closest reading of its first words, and how far it is off. */
    private fun begins(t: String): Hit? {
        var end = 0; var said = ""; var best: Hit? = null
        for (i in 0 until count + 2) {
            val m = WORD.find(t.substring(end)) ?: break; if (m.range.first != 0) break
            if (i > 0 && best != null && m.value.take(m.value.length - m.groupValues[1].length).any { it in ",.!?" }) break
            end += m.value.length; said += m.groupValues[1]
            val off = apart(sound(said), mine) + if (i >= count) 0.2 else 0.0; val was = best
            if (off <= most && (was == null || off < was.off)) best = Hit(off, HALT.containsMatchIn(t.substring(end)), rest(t, end))
        }
        return best
    }
    /** A word by its sound, roughly: one letter for each sound, no matter how it is spelled, in whatever script. */
    private fun sound(s: String): String {
        var t = Normalizer.normalize(if (foreign(s)) latin(s) else s, Normalizer.Form.NFD).replace(Regex("\\p{M}+"), "").lowercase(Locale.ROOT).replace(Regex("[^\\p{L}\\p{N}]+"), "")
        for ((a, b) in SOUNDS) t = t.replace(a, b)
        return t
    }
    /** How far two sounds are apart: a vowel for another counts half, a consonant whole. */
    private fun apart(a: String, b: String): Double {
        fun cost(c: Char) = if (c in "aeiou") 0.5 else 1.0
        var row = DoubleArray(b.length + 1); for (i in b.indices) row[i + 1] = row[i] + cost(b[i])
        for (c in a) { val was = row; row = DoubleArray(b.length + 1); row[0] = was[0] + cost(c)
            for (j in b.indices) row[j + 1] = minOf(was[j + 1] + cost(c), row[j] + cost(b[j]), was[j] + if (c == b[j]) 0.0 else if (c in "aeiou" && b[j] in "aeiou" || near(c, b[j])) 0.5 else 1.0) }
        return row[b.length]
    }
    private fun near(a: Char, b: Char) = "$a$b" in PAIRS || "$b$a" in PAIRS

    companion object {
        private val I = RegexOption.IGNORE_CASE
        private val MARKS = " ,.!?…:;\"”、。，！？،؟।-".toCharArray()
        private val PAIRS = setOf("bp", "dt", "gk", "vf", "mn", "sc")
        private val SOUNDS = listOf("x" to "ks", "ph" to "f", "qu" to "kv", "c(?=[eiy])|z" to "s", "ck|[cq]" to "k", "w(?=[aeiou])" to "v", "^y(?=[aeiou])" to "j", "ee|ea|ie|y" to "i", "oo|ou|ew|ue|eu" to "u", "ai|ei|ey" to "e", "au|aw|oa|ow" to "o", "h" to "", "(.)\\1+" to "$1", "(?<=.{2}[^aeiou])e$" to "").map { Regex(it.first) to it.second }
        private const val SWOOP = """(?:k?s[wvu]?(?:oo|o|u|ou|uo|ee|eo|a|i)(?:p+|b)e?d?|s[lchtn]+oo?[pt]|s[lh]?oo[pt]|sloop|slope|sleep|swoo|wh?oops?|super|suop|swimm?[tp]?|smooth|свуп|суп|суип|сўп|сув|سووب|سوب|سوووب|स्वूप|सूप|स्वुप|সুপ|সোয়ুপ|স্যুপ|সোয়াপ|スウープ|スープ|スワップ|스웁|스우프|수프|스쿱)"""
        private const val DIVE = """(?:d(?:ive|ives|ived|iver|ife|yve|aive|ay|rive|ie|ied|ies|ime|eif|ave|iev|ite)|дайв|даив|даиф|дайф|دايف|डाइव|ডাইভ|ダイブ|다이브)"""
        private const val HEY = """(?:hey|hei|hay|hi|ey|he|ok|okay|hé|hello|hallo|эй|хей|окей|هاي|هيه|هلو|हे|हेय|हाय|हैलो|हेलो|ओके|হে|হেই|হেয়|এই|ওহে|ওই|হাই|হায়|হ্যালো|হেলো|ওকে|嘿|ヘイ|ねえ|헤이|オーケー)"""
        /** "Hey SwoopDive" the way speech recognitions write it: "hey, swoop dive", "Hey Soup Dive", "Hey sweep die". It needs the greeting. */
        private val WAKE = Regex("""(?:^|[\s,.!?…"“¡¿-])$HEY[\s,.!、،，-]*$SWOOP[\s,.-]*$DIVE(?![\p{L}\p{M}\p{N}])""", I)
        /** The name alone, right before a plain command: "SwoopDive, open the browser". */
        private val BARE = Regex("""^[\s.…-]*$SWOOP[\s-]?$DIVE[\s,.!?…-]+((?:please |now )*(?:open|close|start|stop|scroll|search|type|press|click|play|pause|switch|send|call|show|what|how|go)\b.*)$""", setOf(I, RegexOption.DOT_MATCHES_ALL))
        private val ALONE = Regex("""^[\s.…-]*$SWOOP[\s-]?$DIVE[\s,.!?…-]*$""", I)
        private val GREET = Regex("""(?:^|[\s,.!?…"“¡¿-])(?:$HEY|hej|ei|hola|salut|ciao|olá|oye|oi|привет|مرحبا|नमस्ते|নমস্কার|嗨|喂)(?=[\s,.!-])""", I)
        private val WORD = Regex("""^[\s,.!-]*([\p{L}\p{M}\p{N}'’]+)""")
        private val HALT = Regex("""^\s*[,.!?…:;।、。，！？،؟-]""")
        private val OTHERS = Regex("""^\W*(?:siri|alexa|cortana|google|bixby)(?![\p{L}])""", I)
        private val COMMAND = Regex("""^(?:please |now )*(?:open|close|start|stop|scroll|search|type|press|click|play|pause|switch|zoom|undo|call|send|write)\b(?! (?:to|of|in|into|on|and|is|was|for)\b)""", I)
        /** What people say right behind a name when they speak to somebody. */
        private val TO_IT = Regex("""^(?:please|now|can you|could you|would you|will you|let's|(?:give|get|bring|help|remind|wake|tell|show|let) me|what(?:'s| is| are| time| day| was| do| does| did| can| will)?|how(?:'s| is| are| do| does| did| can| much| many| long| far| old| late| warm| cold)|where(?:'s| is| are| do| can)|when(?:'s| is| are| do| does)|who(?:'s| is)|why (?:is|are|do|does|did)|open|close|start|stop|find|search|google|look|write|send|text|message|e-?mail|reply|answer|call|phone|ring|dial|book|order|buy|make|create|draw|translate|turn|switch|move|copy|paste|save|delete|remove|rename|download|install|update|go|take|add|change|check|count|calculate|compare|schedule|cancel|continue|repeat|play|pause|type|press|click|scroll|zoom|talk|say|speak|listen|wait|be quiet|bitte|öffne|mach|schreib|schick|ruf|zeig|such|stopp?|was|wie|wann|wo|kannst du|ouvre|écris|envoie|appelle|montre|cherche|arrête|abre|escribe|envía|llama|busca|muestra|para|apri|scrivi|manda|chiama|cerca|abra|escreva|envie|ligue|procure|खोलो|खोल|भेजो|लिखो|बताओ|कॉल|রুক|রাখো|খোলো|খুলে|পাঠাও|লেখো|বলো|কল)(?![\p{L}\p{M}\p{N}'])""", I)
        private val ABOUT = Regex("""^(?:who|which|whose|that|my|your|his|her|our|their|the|a|an|and|or|but|he|she|they|we|is|was|has|had|said|says|called|told|der|die|das|mein\w*|dein\w*|sein\w*|ein\w*|und|oder|er|sie|wir|ist|war|hat|mon|ma|son|sa|le|la|les|un|une|et|ou|il|elle|est|que|mi|su|el|los|una|y|es|era|che|lo|e|lui|lei|ele|ela|é|мой|и|он|она|был|मेर[ाीे]|और|वह|था|है|আমার|আর|এবং|সে|ছিল)(?![\p{L}\p{M}\p{N}'’])""", I)
    }
}
