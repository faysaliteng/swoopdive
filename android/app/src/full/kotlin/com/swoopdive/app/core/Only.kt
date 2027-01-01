package com.swoopdive.app.core

/** What the shared code needs to know of the full version. The one for Google Play has its own. */
object Only {
    /** May a computer in the person's own network be reached without encryption? */
    const val HOME = true
    /** So many seconds the person has for a no before something is paid that they ordered. 0: every payment waits for their yes. */
    const val PAY = 3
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
}
