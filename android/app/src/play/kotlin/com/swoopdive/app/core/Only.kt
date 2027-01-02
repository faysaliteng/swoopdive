package com.swoopdive.app.core

/** What the shared code needs to know of the version for Google Play. */
object Only {
    /** Everything that leaves the phone is encrypted. */
    const val HOME = false
    /** Every payment waits for the person. */
    const val PAY = 0
    /** The one switch for the services whose makers have not answered yet whether their name may stand in an app of a store. In the test build they are there, in the one for Google Play they are not. */
    val WAITING = com.swoopdive.app.BuildConfig.DEBUG
    /** Nothing goes out before the person has said yes to this very text, and what costs money is pressed by them. */
    const val STORE = true
    val WORDS = listOf(("browser" to "clear") to "(?:clear|empty|reset|wipe) (?:the |your )?browser(?: data| history)?|(?:clear|delete|remove|erase) (?:all |the |my |your )*(?:cookies|browser data|browsing data|browser history|browsing history)|(?:sign|log) me out (?:of )?(?:everywhere|all (?:the )?(?:websites|sites|pages))|(?:losche|leere) (?:deinen |den )?browser|losche (?:alle )?cookies")
    const val SETTINGS = "; browser = clear (every website forgets the person, who is then signed out everywhere)"
    const val PAYS = "that press is the person's own. The hands give them the page by themselves, and you go on after it."
    const val ANSWERS = ""
    /** Where it works, and how it gets from one place to another, for the AI. */
    const val PLACE = "You use SwoopDive's own web browser on the person's phone (Android) for them. Nothing else on the phone can be seen or reached. Google's own sites and password managers are the person's alone: you are not shown them, so take another way."
    const val OPENS = """open https://example.com   this web page opens. Only the address of a website can be opened, no app"""
    const val KEYS = ""
    const val BACK = "back                       the page before, or out of a list or a question that is open; out of a page that a link opened beside the last one, back to that one"
    const val AWAY = "Go on with another page (back or open)"
    /** "What can you do?" */
    val HELP = mapOf(
        "en" to "I work in my own browser for you. Tell me what to do, such as “find a train from Graz to Vienna for tomorrow morning”. Say “stop” to end a job, “pause” and “go on”, “new session” to begin afresh, “remember that …”, “speak slower”, or “open your settings”.",
        "de" to "Ich arbeite für dich in meinem eigenen Browser. Sag mir, was ich tun soll, zum Beispiel „such einen Zug von Graz nach Wien für morgen früh“. Sag „Stopp“, „Pause“ und „mach weiter“ oder „neue Sitzung“.",
        "fr" to "Je travaille pour vous dans mon propre navigateur. Dites-moi quoi faire, par exemple « trouve un train de Graz à Vienne pour demain matin ». Dites « stop », « pause » et « continue » ou « nouvelle session ».",
        "es" to "Trabajo para ti en mi propio navegador. Dime qué hacer, por ejemplo «busca un tren de Graz a Viena para mañana por la mañana». Di «para», «pausa» y «sigue» o «nueva sesión».",
        "pt" to "Eu trabalho para você no meu próprio navegador. Diga o que fazer, por exemplo “encontre um trem de Graz para Viena para amanhã de manhã”. Diga “pare”, “pausa” e “continue” ou “nova sessão”.",
        "it" to "Lavoro per te nel mio browser. Dimmi cosa fare, per esempio «trova un treno da Graz a Vienna per domani mattina». Di’ «ferma», «pausa» e «continua» o «nuova sessione».",
        "hi" to "मैं आपके लिए अपने ब्राउज़र में काम करता हूँ। बताइए क्या करना है, जैसे “कल सुबह के लिए ग्राट्स से वियना की ट्रेन ढूँढो”। कहिए “रुको”, “जारी रखो” या “नया सेशन”।",
        "bn" to "আমি আপনার হয়ে আমার নিজের ব্রাউজারে কাজ করি। কী করতে হবে বলুন, যেমন “কাল সকালের জন্য গ্রাৎস থেকে ভিয়েনার ট্রেন খোঁজো”। বলুন “থামো”, “চালিয়ে যাও” বা “নতুন সেশন”।",
    )
}
