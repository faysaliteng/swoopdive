package com.swoopdive.app.core

import org.junit.Assert.*
import org.junit.Test

class LinesTest {
    private fun step(l: String): Step { val x = LineParser.read(l); assertNotNull("no action: $l", x); assertEquals(l, 1, x!!.steps.size); return x.steps[0] }
    private fun none(l: String) = assertNull(l, LineParser.read(l))

    @Test fun `clicks by name, by place and beside a name`() {
        assertEquals(Step.Click(Aim.Name("Next")), step("click Next"))
        assertEquals(Step.Click(Aim.Name("Next")), step("tap \"Next\""))
        assertEquals(Step.Click(Aim.Name("Sign in")), step("  - Click on \"Sign in\""))
        assertEquals(Step.Click(Aim.Place(311, 413)), step("click 311 413"))
        assertEquals(Step.Click(Aim.Place(311, 413)), step("click (311, 413)"))
        assertEquals(Step.Click(Aim.Place(311, 413, "Save")), step("click Save at 311 413"))
        assertEquals(Step.Click(Aim.Beside("Color", 120, 0)), step("click Color +120 +0"))
        assertEquals(Step.Click(Aim.Name("7")), step("click 7"))
        assertEquals(Step.Click(Aim.Name("Photo"), times = 2), step("double Photo"))
        assertEquals(Step.Click(Aim.Name("Message"), holdMs = 1000), step("press Message = 1000"))
        assertEquals(Step.Click(Aim.Place(12, 40), holdMs = 1000), step("press 12 40 = 1s"))
    }
    @Test fun `fields, switches and sliders`() {
        assertEquals(Step.Fill(Aim.Name("Email"), "kim@example.com"), step("fill Email = kim@example.com"))
        assertEquals(Step.Fill(Aim.Name("Note"), "a = b\nc"), step("fill Note = a = b\\nc"))
        assertEquals(Step.Fill(Aim.Name("Search"), ""), step("fill Search ="))
        assertEquals(Step.Turn("Wi-Fi", true), step("on Wi-Fi")); assertEquals(Step.Turn("Bluetooth", false), step("off Bluetooth"))
        assertEquals(Step.SetTo(Aim.Name("Volume"), 60.0, true), step("set Volume = 60%")); assertEquals(Step.SetTo(Aim.Name("Volume"), 9.0, false), step("set Volume = 9"))
        val p = LineParser.read("pick Size = L")!!; assertEquals(listOf(Step.Click(Aim.Name("Size"), list = true), Step.Click(Aim.Name("L"))), p.steps)
    }
    @Test fun `keys, typing and moving`() {
        assertEquals(Step.Type("Hello\n"), step("type Hello\\n")); assertEquals(Step.Press(Key.ENTER), step("key enter")); assertEquals(Step.Press(Key.DELETE, 3), step("key delete x3"))
        assertEquals(Step.Press(Key.BACK), step("back")); assertEquals(Step.Press(Key.HOME), step("home")); assertEquals(Step.Press(Key.SELECT_ALL), step("key select all"))
        assertEquals(Step.Scroll(Way.DOWN, 1.0), step("scroll 20")); assertEquals(Step.Scroll(Way.UP, 1.0), step("scroll -20")); assertEquals(Step.Scroll(Way.DOWN, 1.0), step("swipe up"))
        assertEquals(Step.Scroll(Way.DOWN, 1.0, Aim.Place(300, 700)), step("scroll 20 at 300 700"))
        assertEquals(Step.Drag(Aim.Name("Milk"), Aim.Name("Done"), 0, 0, 600), step("drag Milk > Done"))
        assertEquals(Step.Drag(Aim.Place(100, 200), Aim.Place(300, 400), 600, 0, 600), step("drag 100 200 > 300 400 hold 600"))
        assertEquals(Step.Stroke(listOf(Aim.Place(1, 2), Aim.Place(3, 4), Aim.Place(5, 6)), 0), step("stroke 1 2 > 3 4 > 5 6"))
    }
    @Test fun `waiting, looking and the words around a job`() {
        assertEquals(Step.Wait("Your order", ms = 10000), step("wait Your order")); assertEquals(Step.Wait("Loading", gone = true, ms = 15000), step("wait gone Loading"))
        assertEquals(Step.Wait(null, ms = 700, exact = true), step("wait 700")); assertEquals(Step.Wait(null, ms = 1500), step("wait"))
        assertEquals(Step.Look(null), step("look")); assertEquals(Step.Look(Aim.Place(300, 400)), step("look 300 400"))
        assertEquals("Shop A 12.50", LineParser.read("note Shop A 12.50")!!.note); assertEquals("I take the blue one.", LineParser.read("tell I take the blue one.")!!.tell)
        assertEquals("Type your PIN.", LineParser.read("yours Type your PIN.")!!.yours)
        val d = LineParser.read("done 7:30 AM | The alarm is set.")!!.end!!; assertTrue(d.done); assertEquals("7:30 AM", d.proof); assertEquals("The alarm is set.", d.say)
        val s = LineParser.read("stop It is sold out.")!!.end!!; assertFalse(s.done); assertEquals("It is sold out.", s.say)
    }
    @Test fun `lines about SwoopDive itself`() {
        fun own(t: String) = LineParser.read(t)?.own
        assertEquals("mode" to "ask", own("own mode = ask")); assertEquals("speech" to "slower", own("own Speech = slower")); assertEquals("remember" to "Kim is my sister", own("remember Kim is my sister")); assertEquals("forget" to "the sister", own("forget the sister")); assertEquals("skill" to "Weekly report", own("skill Weekly report")); assertNull(own("click Own")); assertNull(own("own mode ="))
    }
    @Test fun `conditions`() {
        val l = LineParser.read("if Not now: click Not now")!!; assertEquals(Cond(Cond.Kind.IF, "Not now"), l.cond); assertEquals(listOf(Step.Click(Aim.Name("Not now"))), l.steps)
        val u = LineParser.read("unless Total: scroll 20")!!; assertEquals(Cond(Cond.Kind.UNLESS, "Total"), u.cond)
        val v = LineParser.read("until Finished: click Next")!!; assertEquals(Cond(Cond.Kind.UNTIL, "Finished"), v.cond)
    }
    @Test fun `talk is no action`() {
        none("I will open the settings now."); none("Okay."); none("The next step is to click Save."); none("Wait, the list is not there yet."); none("back to the list"); none("fill Email")
        assertTrue(LineParser.read("")!!.nothing); assertTrue(LineParser.read("```")!!.nothing)
    }
    @Test fun `lines come out as soon as they are whole`() {
        val r = LineReader(); assertEquals(0, r.feed("open Clo").size); val a = r.feed("ck\nclick Al"); assertEquals(1, a.size); assertEquals(Step.Open("Clock"), a[0].steps[0])
        assertEquals(0, r.feed("arm").size); assertEquals(Step.Click(Aim.Name("Alarm")), r.finish().single().steps[0])
    }
    @Test fun `after done nothing is done any more, and its sentence may have several lines`() {
        val r = LineReader(); val l = r.feed("done Total | Two things:\n- Milk\n- Bread\nclick Delete\n") + r.finish()
        assertEquals(1, l.size); assertEquals("Two things:\n- Milk\n- Bread", r.end!!.say)
    }
    @Test fun `a line that others count on and cannot be read stops what comes after it`() {
        val r = LineReader(); val l = r.feed("click Name\nfill Email kim\nclick Send\n"); assertEquals(1, l.size); assertTrue(r.stuck); assertEquals(listOf("fill Email kim"), r.odd)
    }
    @Test fun `their turn is the last line`() { val r = LineReader(); assertEquals(1, r.feed("yours Type your PIN.\nclick OK\n").size) }
    @Test fun `it does not go round in circles for ever`() { val r = LineReader(); r.feed("click Next\n".repeat(100)); assertTrue(r.wild) }
}
