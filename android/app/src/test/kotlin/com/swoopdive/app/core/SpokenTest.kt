package com.swoopdive.app.core

import org.junit.Assert.*
import org.junit.Test

class SpokenTest {
    @Test fun `stop in many languages, and only when nothing else is said`() {
        for (t in listOf("stop", "Stop!", "stop stop stop", "no no, stop", "Wait, stop right there", "I said stop", "please stop", "cancel", "stopp", "Hör auf", "arrête-toi", "¡Para!", "basta", "стоп", "dur", "توقف", "रुको", "থামো", "থামুন", "停", "やめて", "그만", "stop now please")) assertTrue(t, Spoken.isStop(t))
        for (t in listOf("stop the music", "don't stop", "when does the bus stop", "never stop learning", "pause", "stopwatch", "", "play the next one")) assertFalse(t, Spoken.isStop(t))
        assertTrue(Spoken.isPause("Wait a moment")); assertTrue(Spoken.isGoOn("go on, please")); assertFalse(Spoken.isPause("wait for the mail")); assertTrue(Spoken.isQuiet("be quiet")); assertFalse(Spoken.isStop("be quiet"))
    }
    @Test fun `its name as recognitions write it`() {
        val e = NameEar()
        for ((t, rest) in listOf("Hey SwoopDive, open Calculator." to "open Calculator.", "Hey swoop dive, open calculator" to "open calculator", "Hey Sweep Dive, Open Calculator" to "Open Calculator", "Hey Swoop Dive." to "", "Hey, soup dive." to "", "Hey swoop die" to "", "SwoopDive." to "", "OK SwoopDive new tab" to "new tab",
            "So, hey Swoop-Dive: stop" to "stop", "Okay soop die, what is on my screen?" to "what is on my screen?", "Hey, SwapDive" to "", "Hey Shoop Dive, Open Calculator" to "Open Calculator", "Hey, swoop, dive, scroll down." to "scroll down.", "Окей, супдайв, стоп" to "стоп", "SwoopDive, open the browser" to "open the browser")) assertEquals(t, rest, e.called(t))
        for (t in listOf("SwoopDive is a nice app", "we did a swoop dive into it", "Hey Sophie", "Hey, soup is ready", "Hey, sleep well", "So Dave, open the door", "He swims and dives", "they swooped in", "hey diver", "He dives into the soup", "Hey, super idea", "Hey, sweep the floor", "open the door")) assertNull(t, e.called(t))
    }
    @Test fun `a name of the person's own, and how it may be written`() {
        val e = NameEar("Minu")
        for ((t, rest) in listOf("Hey Minu, what time is it?" to "what time is it?", "hey minoo open the clock" to "open the clock", "Minu, call Kim" to "call Kim", "Hey Minu" to "", "Hey SwoopDive, open Clock" to "open Clock")) assertEquals(t, rest, e.called(t))
        for (t in listOf("my friend Minu called me", "Minu is my sister", "Hey Siri, call Kim", "Alexa, play music", "the menu is good", "hey man, what's up")) assertNull(t, e.called(t))
        assertEquals("", NameEar("Alexander").called("Hey Alexander"))
    }
    @Test fun `somebody who is still thinking`() { for (t in listOf("open the clock and", "write to", "tell Kim that,", "öffne die Uhr und")) assertTrue(t, Spoken.hangs(t)); for (t in listOf("open the clock", "tell Kim hello.")) assertFalse(t, Spoken.hangs(t)) }
}

/** Spoken to with a clock of its own. */
class HearingTest {
    private var now = 1000L; private val out = ArrayList<Heard>(); private val h = Hearing({ now }, { out += it })
    private fun pass(ms: Long) { val end = now + ms; while (now < end) { now += 50; h.tick() } }
    private val orders get() = out.filterIsInstance<Heard.Order>().map { it.text }
    /** Word after word, as a recognition tells it. */
    private fun says(t: String, every: Long = 250) { val w = t.split(' '); for (i in 1..w.size) { h.part(w.take(i).joinToString(" ")); pass(every) } }

    @Test fun `without the name nothing is taken and nothing is kept`() { says("what a nice day, open the window"); h.whole("what a nice day, open the window"); pass(8000); assertTrue("$out", out.isEmpty()) }
    @Test fun `the name and the order in one breath`() { says("Hey SwoopDive open the clock"); h.whole("Hey SwoopDive, open the clock."); val from = now; while (orders.isEmpty() && now < from + 9000) pass(50); assertEquals(listOf("open the clock."), orders); assertTrue("${now - from}", now - from in 1500..2200) }
    @Test fun `talk in the room does not pile up in front of the name`() { repeat(6) { h.part("it was raining the whole day"); pass(300); h.whole("it was raining the whole day"); pass(300) }; says("Hey SwoopDive open the clock"); h.whole("Hey SwoopDive open the clock"); pass(2200); assertEquals(listOf("open the clock"), orders) }
    @Test fun `the full stop that comes late costs no time`() { says("Hey SwoopDive open the clock"); pass(900); h.whole("Hey SwoopDive, open the clock."); pass(900); assertEquals(listOf("open the clock."), orders) }
    @Test fun `first the name, then the order`() { says("Hey SwoopDive"); h.whole("Hey SwoopDive."); pass(900); assertTrue("$out", Heard.Called in out); pass(3000); says("call Kim"); h.whole("Call Kim."); pass(2200); assertEquals(listOf("Call Kim."), orders) }
    @Test fun `a pause to think does not send half of it`() {
        says("Hey SwoopDive write to Kim"); h.whole("Hey SwoopDive, write to Kim"); pass(1500); says("that I come at six"); h.whole("that I come at six."); pass(2200); assertEquals(listOf("write to Kim that I come at six."), orders)
        out.clear(); says("Hey SwoopDive open the clock and"); h.whole("Hey SwoopDive, open the clock and"); pass(4000); assertTrue("$out", orders.isEmpty()); says("set an alarm"); h.whole("set an alarm"); pass(2200); assertEquals(listOf("open the clock and set an alarm"), orders)
    }
    @Test fun `stop works while it is being said`() {
        h.working = true; h.part("stop"); assertEquals(listOf<Heard>(Heard.Hold), out.filter { it !is Heard.Words }); pass(400); assertTrue("$out", Heard.Stop in out); val n = out.size; h.whole("Stop."); pass(3000); assertEquals("it counts once: $out", n, out.size)
    }
    @Test fun `stop the music is no stop`() { h.working = true; h.part("stop"); pass(200); h.part("stop the music"); assertTrue(Heard.Release in out); pass(1300); assertFalse("$out", Heard.Stop in out); assertEquals(listOf("stop the music"), orders) }
    @Test fun `during a job no name is needed, after it there is`() { h.working = true; says("make it blue"); h.whole("make it blue"); pass(1300); assertEquals(listOf("make it blue"), orders); h.working = false; pass(5000); says("that is nice"); h.whole("that is nice"); pass(3000); assertEquals(1, orders.size) }
    @Test fun `a yes to its question goes at once, and the time for it ends`() {
        h.open(Hearing.ANSWER_MS); h.asks = true; h.part("yes"); pass(350); assertEquals(listOf("yes"), orders); h.asks = false
        out.clear(); pass(6000); h.open(20_000); pass(20_100); assertEquals(listOf<Heard>(Heard.Nothing), out); says("hello there"); h.whole("hello there"); pass(3000); assertTrue(orders.isEmpty())
    }
    @Test fun `it does not listen to itself, but a stop, its name and an answer get through`() {
        h.working = true; h.speaks("I have found three flights to Rome. Shall I take the first one?"); says("I have found three flights"); h.whole("found three flights to Rome"); pass(3000); assertTrue("$out", out.isEmpty())
        h.part("stop"); assertEquals(listOf(Heard.Hush, Heard.Stop), out); out.clear(); pass(6000)
        h.speaks("It is nine o'clock and the sun is shining."); h.part("Hey SwoopDive open Maps"); assertEquals(Heard.Hush, out.first()); h.whole("Hey SwoopDive, open Maps"); pass(2200); assertEquals(listOf("open Maps"), orders)
        out.clear(); pass(6000); h.asks = true; h.speaks("Shall I send it?"); h.part("yes"); assertEquals(Heard.Hush, out.first()); pass(400); assertEquals(listOf("yes"), orders)
    }
    @Test fun `its name right after an order is heard, and so is a second yes`() {
        says("Hey SwoopDive open the clock"); h.whole("Hey SwoopDive, open the clock."); pass(2100); assertEquals(1, orders.size); h.whole("Hey SwoopDive"); pass(700); assertTrue("$out", Heard.Called in out)
        h.close(); out.clear(); says("Hey SwoopDive open the clock"); pass(2100); out.clear(); h.part("Hey SwoopDive"); pass(700); assertTrue("also while it is being said: $out", Heard.Called in out)
        h.close(); out.clear(); h.asks = true; h.open(20_000); h.part("yes"); pass(350); h.whole("Yes."); h.open(20_000); h.part("yes"); pass(350); assertEquals(listOf("yes", "yes"), orders)
    }
    @Test fun `words that were used do not come again`() { says("Hey SwoopDive call Kim"); pass(2100); assertEquals(listOf("call Kim"), orders); h.working = true; h.whole("Hey SwoopDive, call Kim."); pass(3000); assertEquals(1, orders.size) }
}
