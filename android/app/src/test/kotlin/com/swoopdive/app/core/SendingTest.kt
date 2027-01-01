package com.swoopdive.app.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** A yes to sending while the rules answer, are too late, or come back and know of nothing. It counts for this text, this place and this button, and once. */
class SendingTest {
    /** The true rules. A question whose turn is in [late] gets no answer, and then they begin anew with what they were told, as [WebGate] does. */
    private class Late(private val late: Set<Int>) : Gate {
        private val told = ArrayList<String>(); private var n = 0
        override fun ask(question: String): String? { if (n++ !in late) return NodeGate.ask(question); told.forEach { NodeGate.ask(it) }; return null }
        override fun tell(question: String) { told += question; NodeGate.ask(question) }
    }
    private fun chat(text: String = "I come at six", title: String = "Kim") = tree { field("Message", text); button("Send") }.screen("com.example.chat", title)
    private fun job(store: Boolean, late: Set<Int>): Sending { val s = Sending(Late(late), store); s.begins("Tell Kim that I come at six"); val c = chat(); s.wrote("I come at six", c.things.first { it.field }, c, true); return s }
    private fun press(s: Sending, c: Screen = chat()) = s.may(c, "Send", true)
    private val turns = (0..7).map { b -> (0..2).filter { b shr it and 1 == 1 }.toSet() }

    @Test fun `who has said yes is not asked the same again`() {
        for (store in listOf(true, false)) for (late in turns) {
            val s = job(store, late); val first = press(s); val asks = store || 0 in late; assertEquals("$store $late", asks, first is Verdict.Ask); if (first !is Verdict.Ask) continue
            assertEquals("I come at six", first.text); assertTrue(s.agreed()); assertEquals("after the yes: store $store, late $late", Verdict.Go, first.again!!(chat()))
        }
    }
    @Test fun `the yes counts once, and for nothing else`() {
        for (store in listOf(true, false)) for (late in turns + listOf(setOf(0, 2, 3), setOf(0, 1, 2, 3))) {
            fun yes(): Sending? { val s = job(store, late); if (press(s) !is Verdict.Ask) return null; assertTrue(s.agreed()); return s }
            val how = "store $store, late $late"; val free = !store && 2 !in late // the full app, and its rules answer: the order itself is the yes
            for ((what, other) in listOf("text" to chat("I come at nine"), "place" to chat(title = "Ben"))) yes()?.let { s -> if (!free) assertTrue("another $what: $how", press(s, other) is Verdict.Ask); if (store) assertTrue("and then back: $how", press(s) is Verdict.Ask) }
            yes()?.let { s -> press(s); if (store || 3 in late) assertTrue("a second time: $how", press(s) is Verdict.Ask) }
            yes()?.let { s -> if (!free) assertTrue("another button: $how", s.may(chat(), "Reply", true) is Verdict.Ask || store && 2 !in late) }
        }
    }
    @Test fun `words are a yes only when they say it, and the rules have to hear them`() {
        for (store in listOf(true, false)) {
            val s = job(store, setOf(0)); val q = press(s) as Verdict.Ask; assertTrue(s.agreed("yes, send it")); assertEquals(Verdict.Go, q.again!!(chat()))
            val no = job(store, setOf(0)); val n = press(no) as Verdict.Ask; assertFalse(no.agreed("who is that?")); if (store) assertTrue(n.again!!(chat()) is Verdict.Ask)
            val deaf = job(store, setOf(0, 1)); press(deaf); assertFalse(deaf.agreed("yes, send it"))
        }
        assertFalse("nothing was asked", job(true, emptySet()).agreed()); assertFalse("nothing was asked", job(true, setOf(0)).agreed())
    }
}
