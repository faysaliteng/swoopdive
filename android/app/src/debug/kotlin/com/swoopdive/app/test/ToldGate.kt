package com.swoopdive.app.test

import android.util.Log
import com.swoopdive.app.core.Gate

/** Only in the test build: what the rules are asked at the end of a job, and what they answer, in the phone's log. */
class ToldGate(private val inner: Gate) : Gate by inner {
    override fun ask(question: String): String? = inner.ask(question).also { a -> if (ASKED.any { question.startsWith("{\"do\":\"$it\"") }) Log.i(FakeAi.TAG, "rules: ${question.take(900)} -> ${a?.take(400)}") }
    private companion object { val ASKED = listOf("ends", "more", "left") }
}
