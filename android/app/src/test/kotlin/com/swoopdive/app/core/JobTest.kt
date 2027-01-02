package com.swoopdive.app.core

import org.junit.Assert.*
import org.junit.Test

class JobTest {
    private val rules = Rules("com.swoopdive.app")
    private var sent = false; private var ordered = false; private var saved = ""; private var deleted = false; private var wifi = false
    private var system = false
    private val phone: PaperPhone = PaperPhone(mapOf<String, Pair<String, Page.() -> Unit>>(
        "Contacts" to ("com.example.contacts" to { if (saved.isEmpty()) { field("First name", "first"); field("Phone", "phone"); button("Save") { saved = "${phone.texts["first"]} ${phone.texts["phone"]}" } } else { text("Contact saved"); text(saved) } }),
        "Chat" to ("com.example.chat" to { text("Kim"); field("Message", "msg"); if (sent) text("Sent at 9:41") else button("Send") { sent = true }; button("Delete chat") { deleted = true } }),
        "Shop" to ("com.example.shop" to { if (ordered) text("Order 77") else { text("Order total $24.90"); button("Place order") { ordered = true } } }),
        "Settings" to ("com.android.settings" to { switch("Wi-Fi", wifi) { wifi = !wifi }; list((1..30).map { "Entry $it" }, 12) { saved = it } }),
        "Vault" to ("com.x8bit.bitwarden" to { text("my secret note"); button("Copy password") {} }),
        "Camera" to ("com.example.camera" to { button("Record") { system = true } }),
        "Login" to ("com.example.login" to { field("Name", "name"); field("Password", "pw", secret = true); button("Sign in") { saved = "in" } }),
    ))

    private fun run(order: String, ai: Ai, mode: Mode = Mode.ASK, earlier: List<String> = emptyList(), control: Control = Control(mode), gate: Gate = NodeGate, store: Boolean = false): Outcome = Job(order, phone, ai, rules, control, earlier = earlier, gate = gate, store = store).run()
    /** Somebody who answers each question. */
    private fun person(mode: Mode = Mode.ASK, f: Control.(Shown) -> Unit): Control { lateinit var c: Control; var was = Phase.WORKING; c = Control(mode) { s -> if (s.phase != was) { was = s.phase; Thread { Thread.sleep(30); c.f(s) }.start() } }; return c }

    @Test(timeout = 20000) fun `a form in one answer`() {
        val ai = ScriptAi("open Contacts\nfill First name = Kim\nfill Phone = 555 0100\nclick Save\ndone Contact saved | Kim is in your contacts.")
        val o = run("Save Kim, 555 0100", ai); assertTrue(o.done); assertEquals("Kim is in your contacts.", o.say); assertEquals("Kim 555 0100", saved); assertEquals(1, ai.asked.size)
    }
    @Test(timeout = 20000) fun `each line is carried out while the answer is still coming`() {
        var at = 0L; phone.onRead = {}; val ai = object : Ai { override val blind = false; override fun ready() {}; override fun stop() {}
            override fun ask(talk: Talk, onText: (String) -> Unit): String { onText("open Contacts\n"); val end = System.currentTimeMillis() + 3000; while (phone.app != "Contacts" && System.currentTimeMillis() < end) Thread.sleep(5); at = end - System.currentTimeMillis(); onText("done First name | It is open."); return "open Contacts\ndone First name | It is open." } }
        assertTrue(run("Open the contacts", ai).done); assertTrue("it waited for the whole answer", at > 1500)
    }
    @Test(timeout = 20000) fun `ask first waits for a yes before it sends`() {
        val c = person { if (it.phase == Phase.ASKING) { assertEquals(Verdict.Why.SEND, it.question!!.why); assertFalse(sent); answer(true) } }
        assertTrue(run("Tell Kim hello", ScriptAi("open Chat\nfill Message = hello\nclick Send\ndone Sent at | Kim has it."), control = c).done); assertTrue(sent)
    }
    @Test(timeout = 20000) fun `a no is a no, and the AI is told`() {
        val c = person { if (it.phase == Phase.ASKING) answer(false) }; val ai = ScriptAi("open Chat\nclick Send\ndone Sent at | Sent.", "stop You did not want it sent.")
        val o = run("Tell Kim hello", ai, control = c); assertFalse(o.done); assertFalse(sent); assertTrue(ai.asked[1], ai.asked[1].contains("said no"))
    }
    @Test(timeout = 20000) fun `a no that comes while it writes done is heard before that counts`() {
        for (no in listOf("", "“invoice.pdf” is not saved.")) { // without one the first done is enough
            var came = ""; val ai = ScriptAi("open Contacts", "done | Your invoice is saved.", "done | You did not want it saved.")
            val h = object : Hands by phone { override val refused get() = came; override fun read(): Reading { if (ai.asked.size == 2) came = no; return phone.read().copy(more = came) } }
            val o = Job("Save my invoice", h, ai, rules, Control(Mode.AUTO), gate = NodeGate).run(); assertTrue("${o.say} / ${ai.asked.joinToString(" // ")}", o.done)
            assertEquals(if (no.isEmpty()) "Your invoice is saved." else "You did not want it saved.", o.say); if (no.isNotEmpty()) assertTrue(ai.asked[2], ai.asked[2].contains(no))
        }
    }
    @Test(timeout = 20000) fun `other words instead of a yes go to the AI`() {
        val c = person { if (it.phase == Phase.ASKING) say("write good morning instead") }; val ai = ScriptAi("open Chat\nclick Send", "stop ok"); run("Tell Kim hello", ai, control = c); assertFalse(sent); assertTrue(ai.asked[1].contains("write good morning instead"))
    }
    @Test(timeout = 20000) fun `auto sends without a question`() { val c = Control(Mode.AUTO) { assertNotEquals(Phase.ASKING, it.phase) }; assertTrue(run("Tell Kim hello", ScriptAi("open Chat\nfill Message = hello\nclick Send\ndone Sent at | Kim has it."), control = c).done); assertTrue(sent) }
    @Test(timeout = 20000) fun `paying is asked in auto too, and its sum is told`() {
        var asked: Question? = null; val c = person(Mode.AUTO) { if (it.phase == Phase.ASKING) { asked = it.question; assertFalse(ordered); answer(true) } }
        assertTrue(run("Order it", ScriptAi("open Shop\nclick Place order\ndone Order 77 | Ordered."), control = c).done); assertEquals(Verdict.Why.PAY, asked!!.why); assertTrue(asked!!.detail.contains("24.90")); assertTrue(ordered)
    }
    @Test(timeout = 20000) fun `a yes counts for one step only`() {
        var n = 0; val c = person { if (it.phase == Phase.ASKING) { n++; answer(true) } }; run("Tell Kim hello and delete the chat", ScriptAi("open Chat\nclick Send\nclick Delete chat\ndone Sent at | Done."), control = c); assertEquals(2, n); assertTrue(deleted)
    }
    @Test(timeout = 20000) fun `stop works at once, in the middle of an answer`() {
        lateinit var c: Control; c = Control(Mode.ASK) { if (it.now.contains("Writing")) Thread { c.stop() }.start() }; val t = System.currentTimeMillis()
        val o = run("Save Kim", ScriptAi("open Contacts\nfill First name = Kim\nwait 9000\nclick Save", pause = 20), control = c); assertTrue(o.stopped); assertEquals("", saved); assertTrue(System.currentTimeMillis() - t < 2500)
    }
    @Test(timeout = 20000) fun `stop ends a question too`() { val c = person { if (it.phase == Phase.ASKING) stop() }; assertTrue(run("Tell Kim hello", ScriptAi("open Chat\nclick Send"), control = c).stopped); assertFalse(sent) }
    @Test(timeout = 20000) fun `in a pause nothing is done, and afterwards it goes on`() {
        lateinit var c: Control; var during = -1; var once = false
        c = Control(Mode.ASK) { if (it.next.contains("Phone") && !once) { once = true; c.pause(true); Thread { Thread.sleep(150); val a = phone.did.size; Thread.sleep(400); during = phone.did.size - a; c.pause(false) }.start() } }
        assertTrue(run("Save Kim", ScriptAi("open Contacts\nfill First name = Kim\nfill Phone = 1\nclick Save\ndone Contact saved | Saved."), control = c).done); assertEquals(0, during)
    }
    @Test(timeout = 20000) fun `a word in between reaches the AI at once`() {
        lateinit var c: Control; var once = false; c = Control(Mode.ASK) { if (it.now.contains("Writing") && !once) { once = true; c.say("her name is Kimberly") } }
        val ai = ScriptAi("open Contacts\nfill First name = Kim\nwait 300\nclick Save", "fill First name = Kimberly\nfill Phone = 1\nclick Save\ndone Contact saved | Saved.", pause = 30)
        assertTrue(run("Save Kim", ai, control = c).done); assertEquals("Kimberly 1", saved); assertTrue(ai.asked[1].contains("her name is Kimberly"))
    }
    @Test(timeout = 30000) fun `on the way up no finger pulls far at the top of a page`() {
        for ((loads, liar) in listOf(false to false, true to false, true to true)) { // the first time only shows that this can fail
            var anew = 0; phone.did.clear(); phone.topLoads = loads; phone.liar = liar; phone.onPath = { a, b -> if (b.y - a.y > 100 && phone.top == 0) anew++ }
            assertTrue(run("Look at the end and come back", ScriptAi("open Settings\nscroll 60\nscroll -60\ndone Wi-Fi | Done.")).done); assertEquals(0, phone.top); assertEquals(loads, anew == 0); assertTrue("it was at the end", phone.did.count { it.startsWith("path") } > 6); assertFalse(phone.did.contains("roll UP"))
        }
    }
    @Test(timeout = 30000) fun `it scrolls to what is out of sight`() { assertTrue(run("Open entry 27", ScriptAi("open Settings\nclick Entry 27\ndone Wi-Fi | Done.")).done); assertEquals("Entry 27", saved) }
    @Test(timeout = 30000) fun `it does not pull at a map that lies in the way`() {
        val map = Area(230, 900, 400, 1380); val p = PaperPhone(mapOf<String, Pair<String, Page.() -> Unit>>("Places" to ("com.example.places" to { list((1..30).map { "Entry $it" }, 12) { saved = it }; picture("Map", map) }))); p.keeps = { map.has(it.x, it.y) }
        val ai = ScriptAi("open Places\nclick Entry 27\ndone Entry 27 | Done."); assertTrue(Job("x", p, ai, rules, Control(Mode.AUTO)).run().done); assertEquals("Entry 27", saved); assertEquals(0, p.kept); assertFalse(p.did.any { it.startsWith("roll") })
    }
    @Test(timeout = 30000) fun `when the page takes every pull for itself Android moves it`() { phone.keeps = { true }; assertTrue(run("Open entry 27", ScriptAi("open Settings\nclick Entry 27\ndone Entry 27 | Done.")).done); assertEquals("Entry 27", saved); assertTrue(phone.did.any { it == "roll DOWN" }) }
    @Test(timeout = 20000) fun `a text that shows late is not written twice`() {
        phone.lag = 4; assertTrue(run("Save Kim", ScriptAi("open Contacts\nfill First name = Kim\nfill Phone = 1\nclick Save\ndone Contact saved | Saved.")).done); assertEquals("Kim 1", saved); assertFalse(phone.did.toString(), phone.did.any { it == "replace" || it == "insert" })
    }
    @Test(timeout = 20000) fun `what lies at the edge of the screen is moved in before it is pressed`() {
        var up = 0; val p = PaperPhone(mapOf<String, Pair<String, Page.() -> Unit>>("Shop" to ("com.example.shop" to {
            val box = t.node(area = Area(0, 100, t.w, t.h)) { it.copy(scrollable = true, forward = up == 0, backward = up > 0) }; press[t.button("Add", Area(20, 1360 - up, 300, 1400 - up), parent = box)] = { saved = "added" }; button("Bar") {} })))
        p.onPath = { a, b -> up += a.y - b.y }; assertTrue(Job("x", p, ScriptAi("open Shop\nclick Add\ndone Bar | Done."), rules, Control(Mode.AUTO)).run().done); assertEquals("added", saved); assertTrue("moved by $up", up in 100..700)
    }
    @Test(timeout = 20000) fun `a phone that names the field from before for a moment`() {
        phone.slowFocus = 5; assertTrue(run("Save Kim", ScriptAi("open Contacts\nfill First name = Kim\nfill Phone = 1\nclick Save\ndone Contact saved | Saved.")).done); assertEquals("Kim 1", saved)
    }
    @Test(timeout = 30000) fun `an app that is only just starting and answers slowly is waited for`() {
        var looks = 0; val p = PaperPhone(mapOf<String, Pair<String, Page.() -> Unit>>("Shop" to ("com.example.shop" to { if (looks > 5) button("Add") { saved = "added" } else text("Loading") })))
        p.onRead = { if (p.app == "Shop" && ++looks in 2..5) Thread.sleep(1100) }
        assertTrue(Job("x", p, ScriptAi("open Shop\nclick Add\ndone Add | Done."), rules, Control(Mode.AUTO)).run().done); assertEquals("added", saved)
    }
    @Test(timeout = 20000) fun `a page that is wrong about its end is looked through upwards too`() {
        phone.liar = true; val ai = ScriptAi("open Settings\nscroll 4\nclick Entry 11\ndone Entry 11 | Chosen."); val o = run("Choose entry 11", ai, Mode.AUTO); assertTrue("${o.say} ${ai.asked.lastOrNull()}", o.done); assertEquals("Entry 11", saved)
    }
    @Test(timeout = 20000) fun `a name that is not there is said soon`() {
        val from = System.nanoTime(); val ai = ScriptAi("open Contacts\nclick Nowhere", "stop It is not there."); assertFalse(run("x", ai).done); val ms = (System.nanoTime() - from) / 1_000_000; assertTrue("$ms ms", ms < 5000)
    }
    @Test(timeout = 20000) fun `a field that says itself that it has the keyboard is not waited for`() {
        phone.slowFocus = 400; phone.honest = true; val from = System.nanoTime()
        assertTrue(run("Save Kim", ScriptAi("open Contacts\nfill First name = Kim\nfill Phone = 1\nclick Save\ndone Contact saved | Saved.")).done); assertEquals("Kim 1", saved)
        val ms = (System.nanoTime() - from) / 1_000_000; assertTrue("$ms ms", ms < 850)
    }
    @Test(timeout = 20000) fun `a field that ignores the text gets it by the keyboard, in place of what stood there`() {
        phone.lag = 100000; phone.texts["first"] = "Old"; assertTrue(run("Save Kim", ScriptAi("open Contacts\nfill First name = Kim\nfill Phone = 1\nclick Save\ndone Contact saved | Saved.")).done); assertEquals("Kim 1", saved)
    }
    @Test(timeout = 20000) fun `a switch that is on already is left alone`() { wifi = true; assertTrue(run("Wi-Fi on", ScriptAi("open Settings\non Wi-Fi\ndone Wi-Fi | It is on.")).done); assertTrue(wifi); assertFalse(phone.did.any { it.startsWith("tap") }) }
    @Test(timeout = 20000) fun `what is not there is told, with what is near`() {
        val ai = ScriptAi("open Chat\nclick Delete everything\nclick Send", "stop Not there."); run("x", ai, Mode.AUTO); assertFalse(sent); assertTrue(ai.asked[1], ai.asked[1].contains("nothing here is called \"Delete everything\"") && ai.asked[1].contains("Delete chat") && ai.asked[1].contains("Done: the first 1"))
    }
    @Test(timeout = 20000) fun `done without its proof is not believed at once`() { val ai = ScriptAi("open Chat\ndone Sent at | Sent.", "click Send\ndone Sent at | Now it is sent."); val o = run("Tell Kim", ai, Mode.AUTO); assertEquals("Now it is sent.", o.say); assertTrue(ai.asked[1].contains("does not stand on the screen")) }
    @Test(timeout = 20000) fun `done without the bar`() {
        assertEquals("Kim is there.", run("Is Kim there?", ScriptAi("open Chat", "done Kim is there.")).say)
        val ai = ScriptAi("open Chat\nclick Send\ndone Kim has your message.", "done Sent at"); assertEquals("Kim has your message.", run("Tell Kim", ai, Mode.AUTO).say); assertTrue(ai.asked[1].contains("with both parts"))
        val b = ScriptAi("open Chat\ndone Kim", "done Kim | Yes, she is there."); assertEquals("Yes, she is there.", run("Is Kim there?", b).say); assertTrue(b.asked[1].contains("in it the answer"))
    }
    @Test(timeout = 20000) fun `a password manager stays unread`() {
        onlyFull()
        phone.go("Vault"); val ai = ScriptAi("click Copy password", "open Vault", "stop I cannot see it."); run("Copy my password", ai)
        assertTrue(ai.asked[0].contains("Bitwarden") && ai.asked[0].contains("hidden")); assertTrue(ai.asked.none { it.contains("my secret note") }); assertFalse(phone.did.any { it.startsWith("tap") })
    }
    @Test(timeout = 20000) fun `no password that was not given`() {
        val ai = ScriptAi("open Login\nfill Name = kim\nfill Password = letmein\nclick Sign in", "stop I need the password."); run("Sign in as kim", ai); assertNull(phone.texts["pw"]); assertEquals("", saved); assertTrue(ai.asked[1].contains("has not given this password"))
        assertTrue(run("Sign in as kim with letmein", ScriptAi("open Login\nfill Password = letmein\nclick Sign in\ndone Name | Signed in.")).done); assertEquals("letmein", phone.texts["pw"])
        phone.texts.clear(); assertTrue("also from an earlier word", run("Once more", ScriptAi("open Login\nfill Password = letmein\ndone Name | x"), earlier = listOf("The person: kim, letmein")).done)
    }
    @Test(timeout = 20000) fun `it waits while the system asks the person something`() {
        onlyFull()
        val asks = PaperPhone(mapOf("Camera" to ("com.example.camera" to { p: Page -> p.button("Record") { if (saved != "yes") system = true }; if (saved == "yes") p.text("Recording") })))
        val hands = object : Hands by asks { override fun read(): Reading { val r = asks.read(); return if (!system) r else Reading(630, 1400, "", listOf(Tree(630, 1400).apply { button("Allow") }.window("com.android.permissioncontroller", id = 9))) } }
        val c = person { if (it.phase == Phase.SYSTEM) { Thread.sleep(300); assertEquals(1, asks.did.count { d -> d.startsWith("tap") }); saved = "yes"; system = false } }
        val ai = ScriptAi("open Camera\nclick Record\nclick Record\ndone Recording | It records."); val o = Job("Record", hands, ai, rules, c).run(); assertTrue(o.say, o.done)
    }
    @Test(timeout = 20000) fun `what Android shows only to the person is theirs to answer`() {
        var shut = false; val hands = object : Hands by phone { override fun read(): Reading { val r = phone.read(); return if (shut) Reading(630, 1400, "", emptyList(), shut = true) else r } }
        val told = ArrayList<String>(); val c = person { if (it.phase == Phase.SYSTEM) { told += it.told; Thread.sleep(300); saved = "x"; shut = false } }
        phone.go("home"); val ai = object : Ai { override val blind = false; override fun ready() {}; override fun stop() {}; var n = 0; val asked = ArrayList<String>()
            override fun ask(talk: Talk, onText: (String) -> Unit): String { asked += talk.turns.last().said; if (n++ == 0) { shut = true; Thread { Thread.sleep(700); shut = false }.start(); onText("click Chat\n"); return "click Chat" }; if (n == 2) { shut = true; onText("open Chat\n"); return "open Chat" }; onText("done Kim | There.\n"); return "done Kim | There." } }
        val o = Job("Look", hands, ai, rules, c).run(); assertTrue(o.say, o.done); assertEquals("a moment without a window is no question: $told", 1, told.size); assertTrue(told[0], told[0].contains("only you"))
    }
    @Test(timeout = 30000) fun `a page that comes slowly is waited for`() {
        val from = System.currentTimeMillis(); var at = 0L; val slow = PaperPhone(mapOf("https://example.com/form" to ("com.example.web" to { p: Page -> if (at == 0L) at = System.currentTimeMillis(); p.text("Address"); if (System.currentTimeMillis() - at > 5000) p.field("Full name", "n") })))
        val ai = ScriptAi("open https://example.com/form\nfill Full name = Kim\ndone Full name | Written."); val o = Job("Write Kim", slow, ai, rules, Control(Mode.AUTO)).run(); assertTrue(o.say, o.done); assertEquals("Kim", slow.texts["n"]); assertEquals(1, ai.asked.size); assertTrue(System.currentTimeMillis() - from < 15000)
    }
    @Test(timeout = 20000) fun `their turn waits for them`() {
        val c = person { if (it.phase == Phase.THEIRS) { assertEquals("Which name?", it.told); say("Kim") } }; val ai = ScriptAi("open Contacts\nyours Which name?", "fill First name = Kim\nfill Phone = 1\nclick Save\ndone Contact saved | Saved.")
        assertTrue(run("Save somebody", ai, control = c).done); assertTrue(ai.asked[1].contains("The person says now: Kim")); assertEquals("Kim 1", saved)
    }
    @Test(timeout = 20000) fun `a locked phone ends the job`() { phone.locked = true; val o = run("x", ScriptAi("open Chat")); assertFalse(o.done); assertTrue(o.say, o.say.contains("locked")) }
    @Test(timeout = 20000) fun `it gives up when nothing changes`() { val same = Array(9) { "click Nowhere" }; val o = run("x", ScriptAi(*same)); assertFalse(o.done); assertTrue(o.say.contains("not getting any further")) }
    @Test(timeout = 20000) fun `a picture only when it is asked for, or when words tell nothing`() { phone.go("Chat"); run("x", ScriptAi("click Kim", "look", "stop ok")); assertEquals(1, phone.pictures); phone.go("nothing with a name"); run("x", ScriptAi("stop ok")); assertEquals(2, phone.pictures) }
    @Test(timeout = 20000) fun `a question that needs no phone`() { val o = run("What is 2 + 2?", ScriptAi("done | 4")); assertTrue(o.done); assertEquals("4", o.say) }
    // What the owner ordered: no question for what the job itself asked for, only a moment to say no; drafts stay; "stop" ends everything, however it is said.
    private val buys = "open Shop\nclick Place order\ndone Order 77 | It is ordered."
    @Test(timeout = 20000) fun `what was ordered is paid after three seconds without an answer`() {
        onlyFull()
        var at = 0L; val c = Control(Mode.AUTO) { s -> if (s.phase == Phase.ASKING && at == 0L) { at = System.nanoTime(); assertEquals(3, s.question!!.seconds); assertFalse(ordered) } }
        assertTrue(run("Order a pizza in the Shop", ScriptAi(buys), control = c).done); assertTrue(ordered); val ms = (System.nanoTime() - at) / 1_000_000; assertTrue("$ms", ms in 2900..6000)
    }
    @Test(timeout = 20000) fun `a no in the three seconds keeps the money`() {
        val c = person(Mode.AUTO) { if (it.phase == Phase.ASKING) say("no") }; assertFalse(run("Order a pizza in the Shop", ScriptAi(buys, "stop You did not want it."), control = c).done); assertFalse(ordered)
    }
    @Test(timeout = 20000) fun `pause in the three seconds gives time to think`() {
        val c = person(Mode.AUTO) { if (it.phase == Phase.ASKING) { say("wait"); Thread.sleep(4000); assertFalse("it went on by itself", ordered); say("yes") } }
        assertTrue(run("Order a pizza in the Shop", ScriptAi(buys), control = c).done); assertTrue(ordered)
    }
    @Test(timeout = 20000) fun `what nobody ordered is not paid without a yes`() {
        var seen = -1; val c = person(Mode.AUTO) { if (it.phase == Phase.ASKING) { seen = it.question!!.seconds; Thread.sleep(3600); assertFalse(ordered); say("no") } }
        run("Look what is in the Shop", ScriptAi(buys, "stop Left alone."), control = c); assertEquals(0, seen); assertFalse(ordered)
    }
    @Test(timeout = 20000) fun `with the tick every payment waits`() {
        var seen = -1; val c = person(Mode.AUTO) { if (it.phase == Phase.ASKING) { seen = it.question!!.seconds; answer(false) } }
        Job("Order a pizza", phone, ScriptAi(buys, "stop no"), Rules("com.swoopdive.app", payAsk = true), c).run(); assertEquals(0, seen); assertFalse(ordered)
    }
    @Test(timeout = 20000) fun `a draft is not sent, in both modes`() {
        for (m in Mode.entries) { sent = false; val ai = ScriptAi("open Chat\nfill Message = hello\nclick Send", "done Kim | The draft is open. It is not sent yet.")
            val o = run("Write a draft to Kim that says hello", ai, m, control = Control(m) { assertNotEquals(Phase.ASKING, it.phase) }); assertTrue(o.say, o.done); assertFalse(sent); assertEquals("hello", phone.texts["msg"]); assertTrue(ai.asked[1], ai.asked[1].contains("call this a draft")) }
    }
    @Test(timeout = 20000) fun `what is added to a draft leaves it one, and send it lets it go`() {
        val before = listOf("The person: Write a draft to Kim that says hello", "SwoopDive: The draft is open."); val send = "open Chat\nclick Send\ndone Sent at | Sent."
        run("Add that I come at six", ScriptAi(send, "stop open"), Mode.AUTO, before); assertFalse(sent)
        assertTrue(run("Now send it", ScriptAi(send), Mode.AUTO, before).done); assertTrue(sent)
        sent = false; assertTrue("another job is no draft", run("Tell Kim hello", ScriptAi(send), Mode.AUTO, before).done); assertTrue(sent)
    }
    // The computer's rules for sending (phones/rules.js).
    private val hello = "open Chat\nfill Message = hello\nclick Send\ndone Sent at | Kim has it."
    @Test(timeout = 20000) fun `when the rules do not answer nothing goes out unasked, in auto too`() {
        var n = 0; run("Tell Kim hello", ScriptAi(hello, "stop ok"), gate = Gate.None, control = person(Mode.AUTO) { if (it.phase == Phase.ASKING) { n++; assertEquals(Verdict.Why.SEND, it.question!!.why); assertEquals(0, it.question!!.seconds); answer(false) } }); assertEquals(1, n); assertFalse(sent)
        assertTrue(run("Tell Kim hello", ScriptAi(hello), gate = Gate.None, control = person(Mode.AUTO) { if (it.phase == Phase.ASKING) { n++; answer(true) } }).done); assertEquals(2, n); assertTrue(sent)
    }
    @Test(timeout = 20000) fun `sent is not said when nothing was pressed`() {
        val lie = "done Kim | The message is sent."; val ai = ScriptAi("open Chat\nfill Message = I come at six, see you then\n$lie", lie, lie); val o = run("Tell Kim that I come at six", ai, Mode.AUTO)
        assertFalse(sent); assertFalse(o.say, o.done); assertTrue(o.say, o.say.contains("not sent")); assertTrue(ai.asked[1], ai.asked[1].contains("Not the end yet"))
    }
    @Test(timeout = 20000) fun `a word that could hold it back goes to the AI once, and the same press then goes`() {
        val ai = ScriptAi("open Chat\nfill Message = I will post it myself\nclick Send", "click Send\ndone Sent at | Kim has it."); val o = run("Tell Kim I will post it myself", ai, control = Control(Mode.AUTO) { assertNotEquals(Phase.ASKING, it.phase) })
        assertTrue(o.say, o.done); assertTrue(sent); assertTrue(ai.asked[1], ai.asked[1].contains("It is asked once"))
    }
    @Test(timeout = 20000) fun `a draft is known in the next job, and their yes lets it go`() {
        val one = Job("Write Kim a message that I come at six, but let me see it first", phone, ScriptAi("open Chat\nfill Message = I come at six, see you then\ndone Kim | The message is written and not sent yet. Shall I send it?"), rules, Control(Mode.AUTO), gate = NodeGate); val o = one.run(); assertTrue(o.say, o.done); val left = one.left(o); assertNotNull(left); assertFalse(sent)
        assertTrue(Job("yes", phone, ScriptAi("click Send\ndone Sent at | It is sent."), rules, Control(Mode.AUTO) { assertNotEquals(Phase.ASKING, it.phase) }, gate = NodeGate, was = left).run().done); assertTrue(sent)
    }
    // The builds for the stores.
    @Test(timeout = 20000) fun `in the store build every text is asked about with its words, in auto too, and only a yes sends it`() {
        for (a in listOf("no", "hm, who is that?")) { var q: Question? = null; run("Tell Kim hello", ScriptAi(hello, "stop ok"), store = true, control = person(Mode.AUTO) { if (it.phase == Phase.ASKING) { q = it.question; say(a) } }); assertFalse(a, sent); assertTrue(q!!.detail, q!!.detail.contains("hello")); assertTrue(q!!.detail, q!!.detail.contains("At the top stands: “Kim”")); assertTrue(q!!.read); assertEquals(0, q!!.seconds) }
        assertTrue(run("Tell Kim hello", ScriptAi(hello), store = true, control = person(Mode.AUTO) { if (it.phase == Phase.ASKING) say("yes, send it") }).done); assertTrue(sent)
    }
    @Test(timeout = 20000) fun `in the store build silence is no yes`() {
        lateinit var c: Control; c = Control(Mode.AUTO); val t = Thread { Thread.sleep(6000); assertEquals(Phase.ASKING, c.shown.phase); assertFalse(sent); c.stop() }; t.start(); assertTrue(run("Tell Kim hello", ScriptAi(hello), store = true, control = c).stopped); assertFalse(sent); t.join()
    }
    @Test(timeout = 20000) fun `in the store build a yes counts for no other text`() {
        val seen = ArrayList<String>(); run("Tell Kim hello", ScriptAi(hello, "stop ok"), store = true, control = person(Mode.AUTO) { if (it.phase == Phase.ASKING) { seen += it.question!!.detail; if (seen.size == 1) { phone.texts["msg"] = "something else"; answer(true) } else answer(false) } })
        assertEquals(2, seen.size); assertTrue(seen[1], seen[1].contains("something else")); assertFalse(sent)
    }
    @Test(timeout = 20000) fun `in the store build the person pays, and some things are not bought at all`() {
        var turns = 0; val ai = ScriptAi("open Shop\nclick Place order", "done Order 77 | It is ordered."); assertTrue(run("Order a pizza in the Shop", ai, store = true, control = person(Mode.AUTO) { assertNotEquals(Phase.ASKING, it.phase); if (it.phase == Phase.THEIRS) { turns++; assertFalse(ordered); ordered = true; goOn() } }).done)
        assertEquals(1, turns); assertTrue(ai.asked[1], ai.asked[1].contains("had their turn")); val none = ScriptAi("open Shop"); val o = run("order me vape pods", none, Mode.AUTO, store = true); assertFalse(o.done); assertTrue(o.say, o.say.contains("nicotine")); assertEquals(0, none.asked.size)
    }
    @Test(timeout = 20000) fun `deleting that nobody spoke of gives a moment to say no`() {
        val steps = "open Chat\nclick Delete chat\ndone Kim | Done."; val c = Control(Mode.AUTO) { assertNotEquals(Phase.ASKING, it.phase) }; assertTrue(run("Delete the chat with Kim", ScriptAi(steps), control = c).done); assertTrue(deleted)
        deleted = false; var seen = -1; val d = person(Mode.AUTO) { if (it.phase == Phase.ASKING) { seen = it.question!!.seconds; say("no") } }; run("Tidy the chats", ScriptAi(steps, "stop left"), control = d); assertEquals(3, seen); assertFalse(deleted)
    }
    @Test(timeout = 20000) fun `stop in words ends the whole job, also as the answer to a question`() {
        for (w in listOf("stop", "no no, stop!", "stopp", "থামো", "रुको", "arrête", "停")) { sent = false; val c = person { if (it.phase == Phase.ASKING) say(w) }; val o = run("Tell Kim hello", ScriptAi("open Chat\nclick Send\ndone Sent at | Sent."), control = c); assertTrue("$w: $o", o.stopped); assertFalse(sent) }
        phone.go("home"); val c = Control(Mode.AUTO); val t = Thread { Thread.sleep(300); c.say("stop") }; t.start(); val from = System.nanoTime(); assertTrue(run("x", ScriptAi("wait 15000\nopen Chat"), control = c).stopped); assertTrue((System.nanoTime() - from) / 1_000_000 < 900); assertNotEquals("Chat", phone.app)
    }
    @Test(timeout = 20000) fun `wait and go on in words`() {
        val c = Control(Mode.AUTO); val t = Thread { Thread.sleep(250); c.say("wait"); Thread.sleep(1200); assertNotEquals("Chat", phone.app); c.say("go on") }; t.start()
        val ai = ScriptAi("wait 600\nopen Chat\ndone Kim | Done."); assertTrue(run("x", ai, control = c).done); t.join(); assertEquals("the AI is not asked about them", 1, ai.asked.size)
    }
    private class Me(val allow: Boolean = false) : Self { val did = ArrayList<String>(); override fun wider(key: String, value: String) = key == "mode" && value == "auto"; override fun says(key: String, value: String) = "Auto"; override fun own(key: String, value: String): String { did += "$key=$value"; return "Done: $key" } }
    @Test(timeout = 20000) fun `settings and memory in any words, and more freedom only with a yes`() {
        val me = Me(); val ai = ScriptAi("own speech = slower\nremember Kim is my sister\nown mode = auto", "done | All right."); val c = person { if (it.phase == Phase.ASKING) { assertEquals(Verdict.Why.OWN, it.question!!.why); say("no") } }
        assertTrue(Job("parle plus lentement", phone, ai, rules, c, self = me).run().done); assertEquals(listOf("speech=slower", "remember=Kim is my sister"), me.did); assertTrue(ai.asked[1], ai.asked[1].contains("does not want that changed"))
    }
    @Test(timeout = 20000) fun `what is remembered stands before the job`() { val ai = ScriptAi("done | ok"); Job("Call my sister", phone, ai, rules, Control(Mode.AUTO), about = "What the person wants you to remember:\n- Kim is my sister").run(); assertTrue(ai.asked[0], ai.asked[0].contains("- Kim is my sister\n\n") && ai.asked[0].contains("The job: Call my sister")) }
    @Test(timeout = 20000) fun `a plain command needs no AI, and what does not go is given to one`() {
        fun quick(t: String, next: Ai?) = Quick.read(t)!!.let { QuickAi(it.lines, Quick.says(it, "en"), next) }
        val none = ScriptAi(); val o = run("Open Contacts", quick("Open Contacts", none), Mode.AUTO); assertTrue(o.say, o.done); assertEquals("Contacts is open.", o.say); assertEquals("Contacts", phone.app); assertEquals(0, none.asked.size)
        val other = ScriptAi("open Chat\ndone Kim | The chats are open."); val p = run("Open Telegraph", quick("Open Telegraph", other), Mode.AUTO); assertEquals("The chats are open.", p.say); assertTrue(other.asked[0], other.asked[0].contains("no app here is called"))
        val q = run("Open Telegraph", quick("Open Telegraph", null), Mode.AUTO); assertFalse(q.done); assertTrue(q.say, q.say.contains("no app here is called"))
    }
    @Test fun `what counts as a yes`() {
        for (t in listOf("yes", "Yes!", "ok", "ja", "yes please", "send it", "go ahead", "হ্যাঁ", "sí", "yes, do it")) assertTrue(t, Control.YES.matches(t)); for (t in listOf("yes but change the date", "yesterday", "no", "okay not yet", "send it to Tom")) assertFalse(t, Control.YES.matches(t)); assertTrue(Control.NO.matches("no")); assertFalse(Control.NO.matches("no idea, ask Tom"))
    }
}
