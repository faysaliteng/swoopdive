package com.swoopdive.app.core

/** What the shared code needs to know of the full version. The one for Google Play has its own. */
object Only {
    /** May a computer in the person's own network be reached without encryption? */
    const val HOME = true
    /** So many seconds the person has for a no before something is paid that they ordered. 0: every payment waits for their yes. */
    const val PAY = 3
    /** Are the services offered by name whose makers have not answered yet whether their name may stand in an app of a store? */
    const val WAITING = true
    /** The rules that only a store asks for. */
    const val STORE = false
    /** Sentences for settings that only this version has. */
    val WORDS = listOf(
        ("questions" to "off") to "(?:leave|let me answer) (?:the )?(?:permissions|permission questions|questions of (?:the (?:phone|system)|android))(?: to me)?|(?:don't|do not) answer (?:the )?permission questions",
        ("questions" to "on") to "(?:answer|allow|accept) (?:the |all )?(?:permissions|permission questions|questions of (?:the (?:phone|system)|android))(?: (?:yourself|for me))?",
        ("payments" to "ask") to "(?:always )?ask(?: me)? before (?:you )?(?:pay|paying|buy|buying|ordering)(?: anything)?",
    )
    /** What the AI is told of these settings, of paying, and of what the phone asks. */
    const val SETTINGS = "; payments ask or seconds"
    const val PAYS = "the hands give the person a moment to say no, or ask them, by themselves."
    const val ANSWERS = "What the phone itself asks (may this app use the camera?) you answer as the job needs it. The lock of the screen and questions about SwoopDive are the person's: the hands wait by themselves."
    /** Where it works, and how it gets from one place to another, for the AI. */
    const val PLACE = "You use the person's own phone (Android) for them, in any app."
    const val OPENS = """open Calculator            an app comes to the front ("browser" is the person's browser; open https://example.com opens that page there)"""
    const val KEYS = ", key recents, key notifications"
    const val BACK = "back                       the phone's Back\nhome                       the phone's Home"
    const val AWAY = "Go on in another app (home, back or open)"
    /** "What can you do?" */
    val HELP = mapOf(
        "en" to "I use this phone for you. Tell me what to do, such as “answer the last message from Kim” or “set an alarm for seven”. Say “stop” to end a job, “pause” and “go on”, “new session” to begin afresh, “remember that …”, “speak slower”, or “open your settings”.",
        "de" to "Ich bediene dieses Handy für dich. Sag mir, was ich tun soll, zum Beispiel „beantworte die letzte Nachricht von Kim“ oder „stell einen Wecker auf sieben“. Sag „Stopp“, „Pause“ und „mach weiter“ oder „neue Sitzung“.",
        "fr" to "J'utilise ce téléphone pour vous. Dites-moi quoi faire, par exemple « réponds au dernier message de Kim ». Dites « stop », « pause » et « continue » ou « nouvelle session ».",
        "es" to "Manejo este teléfono por ti. Dime qué hacer, por ejemplo «responde al último mensaje de Kim». Di «para», «pausa» y «sigue» o «nueva sesión».",
        "pt" to "Eu uso este telefone por você. Diga o que fazer, por exemplo “responda à última mensagem da Kim”. Diga “pare”, “pausa” e “continue” ou “nova sessão”.",
        "it" to "Uso questo telefono per te. Dimmi cosa fare, per esempio «rispondi all’ultimo messaggio di Kim». Di’ «ferma», «pausa» e «continua» o «nuova sessione».",
        "hi" to "मैं आपके लिए यह फ़ोन चलाता हूँ। बताइए क्या करना है, जैसे “किम के आख़िरी मैसेज का जवाब दो”। कहिए “रुको”, “जारी रखो” या “नया सेशन”।",
        "bn" to "আমি আপনার হয়ে এই ফোন চালাই। কী করতে হবে বলুন, যেমন “কিমের শেষ মেসেজের উত্তর দাও”। বলুন “থামো”, “চালিয়ে যাও” বা “নতুন সেশন”।",
    )
}
