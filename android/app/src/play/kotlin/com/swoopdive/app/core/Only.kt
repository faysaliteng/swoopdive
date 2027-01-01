package com.swoopdive.app.core

/** What the shared code needs to know of the version for Google Play. */
object Only {
    /** Everything that leaves the phone is encrypted. */
    const val HOME = false
    /** Every payment waits for the person. */
    const val PAY = 0
    /** Nothing goes out before the person has said yes to this very text, and what costs money is pressed by them. */
    const val STORE = true
    val WORDS = emptyList<Pair<Pair<String, String>, String>>()
    const val SETTINGS = ""
    const val PAYS = "the hands ask the person by themselves."
    const val ANSWERS = ""
}
