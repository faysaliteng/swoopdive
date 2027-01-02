package com.swoopdive.app.test

import android.util.Log
import com.swoopdive.app.core.Gate

/** Only in the test build: what the rules are asked, what they answer and how long it took, in the phone's log. */
class ToldGate(private val inner: Gate) : Gate by inner {
    override fun ask(question: String): String? { val from = System.nanoTime(); val a = inner.ask(question); Log.i(FakeAi.TAG, "rules: ${question.take(900)} -> ${a?.take(400)} in ${(System.nanoTime() - from) / 1_000_000} ms"); return a }
}
