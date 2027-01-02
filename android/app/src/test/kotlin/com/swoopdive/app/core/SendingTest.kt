package com.swoopdive.app.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** A yes to sending while the rules answer, are too late, or come back and know of nothing. It counts for this text, this place and this button, and once. */
class SendingTest {
    /** The true rules. [late]: the questions that get no answer, "may2" is the second one of its kind; then they begin anew with what they were told, as [WebGate] does. */
    private class Late(private val late: Set<String>) : Gate {
        private val told = ArrayList<String>(); private val n = HashMap<String, Int>()
        override fun ask(question: String): String? { val what = org.json.JSONObject(question).getString("do"); val i = (n[what] ?: 0) + 1; n[what] = i; if ("$what$i" !in late) return NodeGate.ask(question); told.forEach { NodeGate.ask(it) }; return null }
        override fun tell(question: String) { told += question; NodeGate.ask(question) }
    }
    private fun chat(text: String = "I come at six", title: String = "Kim") = tree { field("Message", text); button("Send") }.screen("com.example.chat", title)
    private fun job(store: Boolean, late: Set<String>): Sending { val s = Sending(Late(late), store); s.begins("Tell Kim that I come at six"); val c = chat(); s.wrote("I come at six", c.things.first { it.field }, c, true); return s }
    private fun press(s: Sending, c: Screen = chat()) = s.may(c, "Send", true)
    private val turns = (0..7).map { b -> listOf("may1", "agreed1", "may2").filterIndexed { i, _ -> b shr i and 1 == 1 }.toSet() }

    @Test fun `who has said yes is not asked the same again`() {
        for (store in listOf(true, false)) for (late in turns) {
            val s = job(store, late); val first = press(s); val asks = store || "may1" in late; assertEquals("$store $late", asks, first is Verdict.Ask); if (first !is Verdict.Ask) continue
            assertEquals("I come at six", first.text); assertTrue(s.agreed()); assertEquals("after the yes: store $store, late $late", Verdict.Go, first.again!!(chat()))
        }
    }
    @Test fun `the yes counts once, and for nothing else`() {
        for (store in listOf(true, false)) for (late in turns) {
            fun yes(): Sending? { val s = job(store, late); if (press(s) !is Verdict.Ask) return null; assertTrue(s.agreed()); return s }
            val how = "store $store, late $late"; val free = !store && "may2" !in late // the full app, and its rules answer: the order itself is the yes
            for ((what, other) in listOf("text" to chat("I come at nine"), "place" to chat(title = "Ben"))) yes()?.let { s -> if (!free) assertTrue("another $what: $how", press(s, other) is Verdict.Ask); if (store) assertTrue("and then back: $how", press(s) is Verdict.Ask) }
            yes()?.let { s -> press(s); if (!free) assertTrue("a second time: $how", press(s) is Verdict.Ask) }
            yes()?.let { s -> if (!free) assertTrue("another button: $how", s.may(chat(), "Reply", true) is Verdict.Ask) }
        }
    }
    @Test fun `words are a yes only when they say it, and the rules have to hear them`() {
        for (store in listOf(true, false)) {
            val s = job(store, setOf("may1")); val q = press(s) as Verdict.Ask; assertTrue(s.agreed("yes, send it")); assertEquals(Verdict.Go, q.again!!(chat()))
            val no = job(store, setOf("may1")); val n = press(no) as Verdict.Ask; assertFalse(no.agreed("who is that?")); if (store) assertTrue(n.again!!(chat()) is Verdict.Ask)
            val deaf = job(store, setOf("may1", "agreed1", "yes1")); press(deaf); assertFalse(deaf.agreed("yes, send it"))
        }
        assertFalse("nothing was asked", job(true, emptySet()).agreed()); assertFalse("nothing was asked", job(true, setOf("may1")).agreed())
    }
    @Test fun `a draft that is only out of sight is not forgotten, and one that is gone is`() {
        fun look(text: String?) = tree { field("Search or type URL", "shop.example/chat"); if (text == null) text("Order total") else { field("Message", text); button("Send") } }.screen("com.example.browser", "Shop")
        fun later(between: Screen): Verdict? {
            val c = look("I come at six"); val a = Sending(NodeGate); a.begins("Write Kim that I come at six, but let me see it first"); a.wrote("I come at six", c.things.first { it.name == "Message" && it.field }, c, true); assertTrue(press(a, c) is Verdict.No)
            val b = Sending(NodeGate); b.begins("what is the total?", was = a.left("It is written and not sent yet.", true, c)); val d = Sending(NodeGate); d.begins("what is the name of the shop?", was = b.left("24 euros", true, between)); return press(d, c)
        }
        assertTrue("in sight", later(look("I come at six")) is Verdict.No); assertTrue("out of sight", later(look(null)) is Verdict.No); assertEquals("gone", null, later(look("")))
    }
    /** A browser with the address of the page; [text]: what stands in the field for the message, null: it is out of sight, and its label is not. */
    private fun web(text: String?, got: String = "") = tree { field("Search or type URL", "shop.example/chat"); text("Message"); if (text != null) { field("Message", text); button("Send") }; if (got.isNotEmpty()) text(got) }.screen("com.example.browser", "Shop")
    private val news = "The boat leaves at nine on Sunday"
    private fun written(): Sending { val s = Sending(NodeGate); s.begins("Tell Kim: $news"); val c = web(""); s.wrote(news, c.things.first { it.name == "Message" && it.field }, c, true); return s }
    private fun end(s: Sending, proof: String, now: Screen): Sending.End { val a = s.ends("The message is sent.", proof, now) { now }; return if (a.tell == null) a else s.ends("The message is sent.", proof, now) { now } }
    private fun true1(e: Sending.End) = e.tell == null && e.done && e.say == "The message is sent."
    @Test fun `no words prove that a text was sent when nothing was pressed`() {
        for ((where, now) in listOf("in its field" to web(news), "not in its field" to web(""), "out of sight" to web(null))) for (proof in listOf("Message", "Shop", "Order total", "")) { val e = end(written(), proof, now); assertFalse("$where, $proof: ${e.say}", true1(e)); assertTrue(e.say, "nothing was pressed" in e.say.lowercase()) }
        val theirs = written(); theirs.hand = true; assertTrue("the person pressed it", true1(end(theirs, "Kim got: $news!", web("", "Kim got: $news!"))))
        val old = written().left("It is not sent yet.", true, web(news)); val s = Sending(NodeGate); s.begins("send it", was = old); assertFalse("left open before", true1(end(s, "Message", web(null))))
    }
    @Test fun `after the press only new words prove it, while the text still stands`() {
        fun pressed(): Sending { val s = written(); s.pressed("Send", web(news), true); return s }
        assertFalse("its label", true1(end(pressed(), "Message", web(news)))); assertTrue("new words", true1(end(pressed(), "Kim got it", web(news, "Kim got it")))); assertTrue("it has gone", true1(end(pressed(), "Message", web("")))); assertTrue("out of sight", true1(end(pressed(), "Message", web(null))))
    }
    @Test fun `a draft from before is not forgotten when the rules do not answer at the end`() {
        val a = Sending(NodeGate); a.begins("Write Kim: $news, but let me see it first"); val c = web(news); a.wrote(news, c.things.first { it.name == "Message" && it.field }, c, true); val one = a.left("It is written and not sent yet.", true, c)
        val b = Sending(Late(setOf("left1"))); b.begins("what is the total?", was = one); val d = Sending(NodeGate); d.begins("what is the name of the shop?", was = b.left("24 euros", true, c)); assertTrue(press(d, c) is Verdict.No)
    }
}
