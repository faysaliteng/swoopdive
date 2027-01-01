package com.swoopdive.app.core

/** Something that is said to SwoopDive about itself: how it behaves, what it keeps. */
sealed interface Own {
    /** One of its settings; the same words as in the AI's line "own mode = auto". */
    data class Set(val key: String, val value: String) : Own
    data class Remember(val text: String) : Own
    data class Forget(val text: String) : Own
    data object ShowMemory : Own
    data object NewSession : Own
    data class DropSession(val which: Sessions.Which, val about: String = "") : Own
    data class MakeSkill(val skill: Skill) : Own
    /** What was just done becomes a skill. */
    data class KeepJob(val name: String) : Own
    data class DropSkill(val name: String) : Own
    data object ShowSkills : Own
    data object Settings : Own
}

/**
 * Settings, memory, sessions and skills by voice or typing, at once and without an AI. Only whole sentences count; everything else is a job. What is said in another
 * way or in another language reaches the AI, which has lines of its own for the same things (see [Prompt]).
 */
object OwnWords {
    private val I = RegexOption.IGNORE_CASE
    private fun all(vararg s: String) = s.map { Regex("^(?:${nfc(it)})$") }
    internal fun nfc(s: String): String = java.text.Normalizer.normalize(s, java.text.Normalizer.Form.NFC)
    private val PLEASE = Regex("^(?:(?:please|bitte|now|and|ok|okay|hey|can you|could you|would you|kannst du|por favor) )+|(?: (?:please|now|again|from now on|bitte|jetzt|ab jetzt|por favor|s'il te plait|s'il vous plait|per favore))+$")

    /** key=value and the sentences for it, compared without accents and marks. */
    private val SETTINGS: List<Pair<Pair<String, String>, List<Regex>>> = listOf(
        ("mode" to "ask") to all("ask (?:me )?(?:first|before (?:you )?(?:send|sending|posting|anything|everything))|always ask(?: me)?(?: first)?|ask me (?:more|always)|(?:switch|change|go|set it|set yourself)(?: back)? to ask first", "frag(?:e)? (?:mich )?(?:zuerst|vorher|immer|erst)", "demande(?:z)?(?: moi)? (?:d'abord|avant)", "pregunta(?:me)? (?:primero|antes)", "pergunte(?: me)? (?:primeiro|antes)", "chiedi(?:mi)? prima", "पहले (?:मुझसे )?(?:पूछो|पूछिए)", "আগে (?:আমাকে )?(?:জিজ্ঞাসা|জিজ্ঞেস) (?:করো|করুন)"),
        ("mode" to "auto") to all("(?:don't|do not|stop|never) ask(?:ing)?(?: me)?(?: first| anything| questions| all the time)?|(?:switch|change|go|set it|set yourself)(?: back)? to auto(?:matic)?|auto mode|(?:just )?do (?:it|everything) (?:yourself|without asking)(?: me)?|no questions", "frag(?:e)? (?:mich )?nicht(?: mehr)?|nicht (?:mehr )?fragen", "ne (?:me )?demande(?:z)? (?:plus|pas)(?: rien)?", "no (?:me )?preguntes(?: mas)?", "nao (?:me )?pergunte(?: mais)?", "non chieder(?:e|mi)(?: piu)?", "(?:मुझसे )?मत पूछो", "(?:আমাকে )?(?:আর )?(?:জিজ্ঞাসা|জিজ্ঞেস) (?:কোরো|করো|করবে) না"),
        ("speech" to "on") to all("(?:always )?(?:speak|talk|answer)(?: to me)? (?:aloud|out loud|always)|always (?:speak|talk)(?: to me)?|(?:turn|switch) (?:your |the )?(?:voice|speech) on|(?:turn|switch) on (?:your |the )?(?:voice|speech)|read (?:it|everything|the answers) (?:aloud|out loud|to me)", "sprich (?:immer |laut )?(?:mit mir|laut)|antworte laut", "parle(?:z)? a voix haute", "habla(?:me)? en voz alta"),
        ("speech" to "off") to all("(?:don't|do not|stop) (?:speak|speaking|talk|talking)(?: to me)?(?: aloud| out loud)?(?: any ?more)?|(?:turn|switch) (?:your |the )?(?:voice|speech) off|(?:turn|switch) off (?:your |the )?(?:voice|speech)|(?:mute|silence) yourself|stay silent|only write", "sprich nicht(?: mehr)?|(?:nur|bitte nur) schreiben", "ne parle(?:z)? (?:plus|pas)", "no hables(?: mas)?"),
        ("speech" to "faster") to all("(?:speak|talk|read)(?: a (?:bit|little))? (?:faster|quicker|more quickly)|(?:you (?:speak|talk)|you are (?:speaking|talking)) too slow(?:ly)?", "sprich (?:etwas )?schneller", "parle(?:z)? plus vite", "habla mas rapido", "fale mais rapido", "parla piu veloce", "(?:और )?(?:तेज|तेज़|जल्दी) (?:बोलो|बोलिए)", "(?:আরও |আরো )?(?:তাড়াতাড়ি|জোরে) (?:বলো|বলুন)"),
        ("speech" to "slower") to all("(?:speak|talk|read)(?: a (?:bit|little))? (?:slower|more slowly)|slow down(?: a (?:bit|little))?|(?:you (?:speak|talk)|you are (?:speaking|talking)) too fast", "sprich (?:etwas )?langsamer", "parle(?:z)? (?:plus lentement|moins vite)", "habla mas (?:despacio|lento)", "fale mais devagar", "parla piu (?:piano|lentamente)", "(?:और )?धीरे (?:बोलो|बोलिए)", "(?:আরও |আরো )?(?:আস্তে|ধীরে) (?:বলো|বলুন)"),
        ("speech" to "louder") to all("(?:speak|talk)(?: a (?:bit|little))? (?:louder|up)|speak up|i can(?:'t|not) hear you", "sprich (?:etwas )?lauter", "parle(?:z)? plus fort", "habla mas (?:alto|fuerte)", "fale mais alto", "parla piu forte"),
        ("speech" to "quieter") to all("(?:speak|talk)(?: a (?:bit|little))? (?:quieter|softer|more quietly)|(?:you are|you're) too loud", "sprich (?:etwas )?leiser", "parle(?:z)? moins fort", "habla mas bajo", "fale mais baixo", "parla piu piano"),
        ("listening" to "off") to all("stop listening(?: for (?:your|my) name| to me)?|(?:don't|do not) listen(?: any ?more| to me| for (?:your|my) name)?|(?:turn|switch) (?:the |your )?(?:microphone|mic) off|(?:turn|switch) off (?:the |your )?(?:microphone|mic)", "hor (?:mir )?nicht mehr zu|mikrofon aus", "n'ecoute(?:z)? plus", "deja de escuchar"),
        ("listening" to "on") to all("(?:start|keep) listening(?: for (?:your|my) name| to me)?|listen (?:for (?:your|my) name|always|all the time)|always listen(?: for (?:your|my) name| to me)?|(?:turn|switch) (?:the |your )?(?:microphone|mic) on|(?:turn|switch) on (?:the |your )?(?:microphone|mic)", "hor (?:immer )?zu|mikrofon an", "ecoute(?:z)? toujours", "escucha siempre"),
        ("pictures" to "off") to all("(?:don't|do not|never) (?:take|send|use) (?:any )?(?:pictures|screenshots)(?: of (?:the|my) screen)?|no (?:pictures|screenshots)|(?:turn|switch) (?:pictures|screenshots) off|(?:turn|switch) off (?:pictures|screenshots)"),
        ("pictures" to "on") to all("(?:you may |you can )?(?:take|send|use) (?:pictures|screenshots)(?: of (?:the|my) screen)?|(?:turn|switch) (?:pictures|screenshots) on|(?:turn|switch) on (?:pictures|screenshots)"),
        ("questions" to "off") to all("(?:leave|let me answer) (?:the )?(?:permissions|permission questions|questions of (?:the (?:phone|system)|android))(?: to me)?|(?:don't|do not) answer (?:the )?permission questions"),
        ("questions" to "on") to all("(?:answer|allow|accept) (?:the |all )?(?:permissions|permission questions|questions of (?:the (?:phone|system)|android))(?: (?:yourself|for me))?"),
        ("payments" to "ask") to all("(?:always )?ask(?: me)? before (?:you )?(?:pay|paying|buy|buying|ordering)(?: anything)?"),
    )
    private val NAME = Regex("^(?:(?:your name is|your new name is|i(?:'ll| will)? call you|you are called|change your name to|rename yourself(?: to)?|from now on you are) |(?:du hei(?:ß|ss)t|ich nenne dich|dein name ist) |(?:tu t'appelles|ton nom est) |(?:te llamas|tu nombre es) |(?:seu nome [ée]|voc[êe] se chama) |(?:ti chiami|il tuo nome [èe]) |(?:तुम्हारा नाम|আমি তোমাকে|তোমার নাম) )(\\S[^.!?]{0,40}?)(?: (?:now|from now on|ab jetzt|है))?[.!?\\s]*$", I)
    /** "I will call you back" gives no name. */
    private val NO_NAME = Regex("^(?:back|later|tomorrow|tonight|today|when|if|at|in|on|after|before|soon|again|now|what|not|a|an|the|so|my|morgen|später|zurück|wenn|was|nicht)(?![\\p{L}])", I)
    private val KEEP = Regex("^(?:(?:please|bitte|now|and|ok|okay)[, ]+)?(?:remember(?: this)?(?: that\\b|:)|keep in mind(?: that\\b|:)|(?:merk|merke) dir(?:,? dass\\b|:)|retiens (?:que\\b|:)|souviens-toi (?:que\\b|:)|recuerda (?:que\\b|:)|ricorda(?:ti)? (?:che\\b|:)|lembra(?:-te)? (?:de )?(?:que\\b|:)|lembre(?:-se)? (?:de )?que\\b|onthoud (?:dat\\b|:)|याद रखो (?:कि)?|याद रखना (?:कि)?|মনে রেখো(?: যে)?|মনে রাখো(?: যে)?)[\\s,:]*(\\S.*)$", setOf(I, RegexOption.DOT_MATCHES_ALL))
    private val LOSE = Regex("^(?:(?:please|bitte|now|and|ok|okay)[, ]+)?(?:forget (?:that\\b|what i (?:said|told you) about|about my)|vergiss,? dass\\b|oublie que\\b|olvida que\\b|esque[çc]a que\\b|dimentica che\\b)[\\s,:]*(\\S.*)$", I)
    private val SHOW = Regex("^(?:so )?(?:what do you (?:remember|know)(?: about me)?|what have you (?:learned|learnt|remembered)|show (?:me )?(?:your|my|the) memory|was wei(?:ß|ss)t du(?: über mich)?|was hast du dir gemerkt|que sais-tu de moi|qu[ée] sabes de m[íi]|मेरे बारे में क्या याद है|আমার সম্পর্কে কী মনে আছে)\\W*$", I)
    private val PAGE = all("(?:open|show)(?: me)? (?:your|swoopdive's|swoopdive) settings", "(?:offne|zeig)(?: mir)? deine einstellungen", "ouvre(?:z)? (?:tes|vos) (?:parametres|reglages)", "abre tus (?:ajustes|configuraciones)", "abra suas configuracoes", "apri le tue impostazioni", "(?:अपनी|तुम्हारी) सेटिंग(?:्स)? खोलो", "তোমার সেটিংস খোলো")

    private const val S = "(?:session|conversation|sitzung|unterhaltung|sesion|conversacion|sessao|conversa|sessione|conversazione|सेशन|সেশন)"; private const val P = "(?:sessions|conversations|sitzungen|sesiones|conversaciones|sessoes|conversas|sessioni|conversazioni)"
    private const val KILL = "(?:forget|delete|remove|erase|clear|drop|vergiss|losche|oublie|efface|supprime|olvida|borra|elimina|esqueca|apague|exclua|dimentica|cancella)"
    private val FRESH = all("(?:(?:start|open|begin|create|make|give me|i want|let's start|starte?|beginne|offne|mach|commence|demarre|ouvre|empieza|inicia|abre|comece|inicie|abra|inizia|apri) )?(?:a |an |the |eine |une |una |uma )?(?:(?:brand )?(?:new|fresh|another|neue|nouvelle|nueva|nova|nuova) $S|$S (?:nueva|nouvelle|nova|nuova))(?: starten| beginnen)?", "(?:नया|नई) सेशन(?: शुरू करो)?", "নতুন সেশন(?: শুরু করো)?", "start (?:over|afresh|again from the beginning)")
    private val THIS = Regex("^$KILL (?:this|that|the current|our|the whole|diese|die aktuelle|cette|la|esta|nuestra|questa) $S$"); private val LATEST = Regex("^$KILL (?:the |my |our |die |la |ma |mi |a |l')?(?:last|previous|letzte|vorige|derniere|ultima|anterior|precedente) $S$|^$KILL (?:la |a )?$S (?:anterior|precedente)$")
    private val EVERY = Regex("^$KILL (?:all|all my|all the|all our|alle|alle meine|toutes les|toutes mes|todas las|todas mis|todas as|tutte le) $P$|^$KILL (?:the |my |your |den |meinen |l'|mon |el |mi |o |meu |la )?(?:whole |entire |complete )?(?:history|verlauf|historique|historial|historico|cronologia)$")
    private val ABOUT = Regex("^$KILL (?:the |my |our |that |die |la |a )?$S (?:about|with|on|where|for|named|called|uber|mit|zu|sur|avec|sobre|con|com|su|di)(?: the| my| a| den| die| das| la| el| le)? (.+)$")

    private val SKILL = Regex("^(?:please )?(?:make|create|add|save|write|learn|build)(?: me)? (?:a |an |this |the )?(?:new )?skill,?(?: (?:called|named|for|with the name))? [\"“”']?([^:\"“”\\n]{2,60}?)[\"“”']?\\s*[:\\n]\\s*(\\S.*)$", setOf(I, RegexOption.DOT_MATCHES_ALL))
    private val WHEN = Regex("^(?:when|whenever|if) i say [\"“”']?([^,:\"“”\\n]{2,60}?)[\"“”']?\\s*(?:[,:\\n]\\s*(?:then )?|\\s+then |\\s+(?=(?:you |please )?(?:do|open)\\b))(?:you (?:should |shall )?|please |do(?: this)?: ?)?(\\S.*)$", setOf(I, RegexOption.DOT_MATCHES_ALL))
    private val FILE = Regex("^---\\s*\\n.*\\n---", RegexOption.DOT_MATCHES_ALL)
    private val KEEP_JOB = Regex("^(?:please )?(?:save|keep|remember|learn|make) (?:this|that|it|what you (?:just )?did|this job|that job|the last job) (?:as|into) (?:a |my )?(?:new )?skill(?:,? (?:called|named|for|with the name))?(?: [\"“”']?(.{2,60}?)[\"“”']?)?[.!\\s]*$", I)
    private val DROP_SKILL = Regex("^(?:please )?(?:delete|remove|forget|drop) (?:(?:the |my )?skill(?: (?:called|named))? [\"“”']?(.{2,60}?)[\"“”']?|(?:the |my )[\"“”']?(.{2,60}?)[\"“”']? skill)[.!\\s]*$", I)
    private val SKILLS = Regex("^(?:what|which) skills (?:do you have|do you know|are there|have i made)|^(?:show|list|read)(?: me)? (?:my|your|the|all) skills", I)

    fun read(text: String): Own? {
        val t = nfc(text).trim(); if (t.isEmpty()) return null
        if (FILE.containsMatchIn(t)) Skill.read(t)?.let { return Own.MakeSkill(it) }
        SKILL.find(t)?.let { m -> Skill.clean(m.groupValues[1], "", m.groupValues[2])?.let { return Own.MakeSkill(it) } }
        WHEN.find(t)?.let { m -> Skill.clean(m.groupValues[1], "when they say “${m.groupValues[1].trim()}”", m.groupValues[2])?.let { return Own.MakeSkill(it) } }
        if (t.length > 500) return KEEP.find(t)?.let { Own.Remember(it.groupValues[1].trim()) }
        KEEP_JOB.find(t)?.let { return Own.KeepJob(it.groupValues[1].trim()) }
        DROP_SKILL.find(t)?.let { return Own.DropSkill(it.groupValues[1].ifEmpty { it.groupValues[2] }.trim()) }
        if (SKILLS.containsMatchIn(t)) return Own.ShowSkills
        KEEP.find(t)?.let { return Own.Remember(it.groupValues[1].trim()) }
        if (SHOW.matches(t)) return Own.ShowMemory
        val f = Spoken.flat(t); val b = f.replace(PLEASE, "").trim()
        if (FRESH.any { it.matches(b) }) return Own.NewSession
        if (THIS.matches(b)) return Own.DropSession(Sessions.Which.THIS); if (LATEST.matches(b)) return Own.DropSession(Sessions.Which.LAST); if (EVERY.matches(b)) return Own.DropSession(Sessions.Which.ALL)
        ABOUT.find(b)?.let { return Own.DropSession(Sessions.Which.ABOUT, it.groupValues[1]) }
        LOSE.find(t)?.let { return Own.Forget(it.groupValues[1].trim().trimEnd('.', '!')) }
        if (PAGE.any { it.matches(b) }) return Own.Settings
        NAME.find(t)?.groupValues?.get(1)?.trim()?.trim('"', '“', '”', '\'')?.takeIf { !NO_NAME.containsMatchIn(it) && it.split(' ').size <= 3 }?.let { return Own.Set("name", it) }
        return SETTINGS.firstOrNull { (_, l) -> l.any { it.matches(b) || it.matches(f) } }?.first?.let { Own.Set(it.first, it.second) }
    }
}

/** Plain commands that need no AI: "open Calculator", "go home", "scroll down, then open Clock". Every part must be understood, or the whole line is a job. */
object Quick {
    private val OPEN = Regex("^(?:(?:please |can you |could you |bitte )?(?:open|launch|start|show me|öffne|starte|mach|ouvre|ouvrez|lance|abre|abrir|inicia|abra|apri|avvia)(?: up)?(?: the| my| die| den| das| la| le| les| l'| el| los| il| o| a)? )(\\S[^,;:?!]{0,38}?)(?: app)?(?: auf)?(?: please| bitte| por favor)?$", RegexOption.IGNORE_CASE)
    private val OPEN_LAST = Regex("^(\\S[^,;:?!]{0,38}?) (?:खोलो|खोलिए|खोल दो|খোলো|খুলুন|ওপেন করো|ओपन करो)$")
    private val KEYS = listOf(
        "home" to "(?:go |take me )?(?:to (?:the )?)?home(?: ?screen)?|(?:zum )?startbildschirm|(?:va a l')?ecran d'accueil|(?:ve )?al inicio|होम(?: पर जाओ)?|হোমে? যাও",
        "back" to "(?:go )?back|(?:geh )?zuruck|retour|(?:ve )?atras|volte?|(?:torna )?indietro|(?:वापस|पीछे)(?: जाओ)?|(?:পিছনে|ফিরে) যাও",
        "scroll 20" to "scroll (?:down|further)(?: a bit)?|(?:scroll(?:e)? )?nach unten(?: scrollen)?|नीचे(?: (?:जाओ|करो))?|নিচে (?:যাও|নামো)", "scroll -20" to "scroll up(?: a bit)?|(?:scroll(?:e)? )?nach oben(?: scrollen)?|ऊपर(?: (?:जाओ|करो))?|উপরে (?:যাও|ওঠো)",
        "key notifications" to "(?:show|open|pull down)(?: me)? (?:the |my )?notifications|(?:zeig(?: mir)? )?(?:die |meine )?benachrichtigungen", "key quick settings" to "(?:show|open) (?:the )?quick settings", "key recents" to "(?:show|open)(?: me)? (?:the |my )?(?:recent|open|running) apps|switch apps?",
    ).map { (l, p) -> l to Regex("^(?:${OwnWords.nfc(p)})$") }
    /** An order with one of these words in it wants more than an app opened. */
    private val MORE = Regex("(?<![\\p{L}\\p{N}])(?:and|then|to|for|with|in|on|from|about|where|which|that|new|next|last|first|latest|door|file|link|page|chat|message|mail|email|conversation|und|dann|mit|von|neue[rsn]?|et|puis|avec|dans|pour|y|con|en|para|e|com|nouveau|nouvelle|nuevo|nueva|novo|nova|nuovo|nuova|http|www|[a-z0-9-]+\\.[a-z]{2,})(?![\\p{L}\\p{N}])", RegexOption.IGNORE_CASE)
    private val SPLIT = Regex("\\s*(?:[,;]\\s*(?:and then|then|and|und dann|dann|und)?|\\s(?:and then|then|and|und dann|dann|und|puis|et|luego|y|e))\\s+", RegexOption.IGNORE_CASE)

    /** What to do as lines for the hands, and the apps that are opened by it. */
    class Plan(val lines: List<String>, val app: String)
    fun read(text: String): Plan? {
        val t = OwnWords.nfc(text).trim().trimEnd('.', '!', '।', ' '); if (t.length !in 2..120 || t.contains('\n') || t.contains('?')) return null
        part(t)?.let { return Plan(listOf(it), app(it)) }
        val p = t.split(SPLIT).filter { it.isNotBlank() }; if (p.size !in 2..6) return null
        val l = p.map { part(it.trim()) ?: return null }; return Plan(l, l.lastOrNull { it.startsWith("open ") }?.let { app(it) } ?: "")
    }
    private fun app(line: String) = if (line.startsWith("open ")) line.substring(5) else ""
    private fun part(t: String): String? {
        val f = Spoken.flat(t).replace(Regex("^(?:please|bitte) | (?:please|bitte|por favor)$"), "")
        KEYS.firstOrNull { it.second.matches(f) }?.let { return it.first }
        val a = (OPEN.find(t) ?: OPEN_LAST.find(t))?.groupValues?.get(1)?.trim() ?: return null
        return if (a.isEmpty() || a.split(' ').size > 3 || MORE.containsMatchIn(a)) null else "open $a"
    }
    private val OPENED = mapOf("de" to "%s ist offen.", "fr" to "%s est ouvert.", "es" to "%s está abierto.", "pt" to "%s está aberto.", "it" to "%s è aperto.", "hi" to "%s खुल गया।", "bn" to "%s খুলে গেছে।")
    private val OK = mapOf("de" to "Erledigt.", "fr" to "C'est fait.", "es" to "Hecho.", "pt" to "Feito.", "it" to "Fatto.", "hi" to "हो गया।", "bn" to "হয়ে গেছে।")
    fun says(p: Plan, lang: String) = if (p.app.isEmpty()) OK[lang] ?: "Done." else (OPENED[lang] ?: "%s is open.").replace("%s", p.app.replaceFirstChar { it.uppercase() })
}

/** Carries out a plain command as an AI would, at once; what does not go as it was thought goes to the real one. */
class QuickAi(private val lines: List<String>, private val say: String, private val next: Ai?) : Ai {
    private var asked = 0; private var mine = true
    override val blind get() = if (mine) true else next?.blind ?: true
    override val plain get() = mine
    override fun ready() { next?.ready() }
    override fun stop() { next?.stop() }
    override fun ask(talk: Talk, onText: (String) -> Unit): String {
        val last = talk.turns.last()
        if (mine && asked++ == 0) return (lines.joinToString("\n") + "\n").also(onText)
        if (mine && last.words.isBlank() && last.said.contains("Done: all your lines.")) return "done | $say\n".also(onText)
        mine = false
        return next?.ask(talk, onText) ?: "stop ${Regex("Not done: (.*?)(?: Nothing after it.*)?$", RegexOption.MULTILINE).find(last.said)?.groupValues?.get(1) ?: "For this I need an AI. Please set one up first."}\n".also(onText)
    }
}
