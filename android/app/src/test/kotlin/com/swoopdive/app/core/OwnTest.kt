package com.swoopdive.app.core

import org.junit.Assert.*
import org.junit.Test

private class Paper : Kept { val m = HashMap<String, String>(); override fun read(name: String) = m[name] ?: ""; override fun write(name: String, text: String) { m[name] = text } }

class OwnTest {
    private fun set(t: String) = (OwnWords.read(t) as? Own.Set)?.let { it.key to it.value }
    @Test fun `settings in plain words`() {
        for ((t, w) in listOf("Ask first" to ("mode" to "ask"), "Please always ask me first." to ("mode" to "ask"), "Don't ask me anymore" to null, "don't ask" to ("mode" to "auto"), "switch to auto" to ("mode" to "auto"), "Speak slower" to ("speech" to "slower"), "sprich langsamer" to ("speech" to "slower"), "parle plus vite" to ("speech" to "faster"),
            "আস্তে বলো" to ("speech" to "slower"), "धीरे बोलो" to ("speech" to "slower"), "stop listening" to ("listening" to "off"), "Always ask before you pay" to (if (Only.PAY > 0) "payments" to "ask" else null), "Your name is Minu" to ("name" to "Minu"), "I will call you Max from now on" to ("name" to "Max"))) assertEquals(t, w, set(t))
        for (t in listOf("Ask Kim whether she comes", "speak to my boss slower next time", "I will call you back tomorrow", "send Kim: your name is great, and more", "turn the microphone of the meeting off", "open the settings")) assertNull(t, OwnWords.read(t))
        assertEquals(Own.Settings, OwnWords.read("Open your settings"))
    }
    @Test fun `memory in plain words`() {
        assertEquals("my sister is called Kim", (OwnWords.read("Remember that my sister is called Kim") as Own.Remember).text); assertEquals("ich um sechs esse", (OwnWords.read("Merk dir, dass ich um sechs esse") as Own.Remember).text); assertEquals("my sister is called Kim", (OwnWords.read("Forget that my sister is called Kim.") as Own.Forget).text); assertEquals(Own.ShowMemory, OwnWords.read("What do you remember about me?"))
        assertNull(OwnWords.read("Remember to buy milk")) // a job: the AI sets a reminder
        val p = Paper(); val m = Memory(p); assertEquals("Kim is my sister", m.add("Kim is my sister.")); m.add("kim is my sister"); assertEquals("once is enough", 1, m.facts.size); m.add("I eat at six"); assertTrue(m.told().contains("- I eat at six") && m.told().contains("no permission"))
        assertEquals("it outlives a new start", 2, Memory(p).facts.size); assertEquals(listOf("kim is my sister"), m.forget("Kim my sister")); assertEquals(listOf("I eat at six"), Memory(p).facts); assertTrue(m.forget("").isEmpty()); p.m["memory"] = "broken["; assertTrue(Memory(p).facts.isEmpty())
    }
    @Test fun `skills are made, used and deleted`() {
        val a = (OwnWords.read("Make a skill called Good night: turn the sound off, then set an alarm for seven") as Own.MakeSkill).skill; assertEquals("Good night", a.name); assertTrue(a.steps.startsWith("turn the sound off"))
        val b = (OwnWords.read("When I say movie time, turn the brightness to 20% and open Videos") as Own.MakeSkill).skill; assertEquals("movie time", b.name); assertEquals("turn the brightness to 20% and open Videos", b.steps)
        val f = (OwnWords.read("---\nname: weekly-report\ndescription: Use for the weekly report to the team\n---\n1. Open Sheets\n2. Copy the numbers") as Own.MakeSkill).skill; assertEquals("weekly-report", f.name); assertEquals("1. Open Sheets\n2. Copy the numbers", f.steps); assertEquals(f, Skill.read(f.file()))
        assertEquals("Shopping", (OwnWords.read("Save this as a skill called Shopping") as Own.KeepJob).name); assertEquals("Good night", (OwnWords.read("delete the skill Good night") as Own.DropSkill).name); assertEquals(Own.ShowSkills, OwnWords.read("What skills do you have?"))
        assertNull(OwnWords.read("When I say nothing to Kim she is sad"))
        val p = Paper(); val s = Skills(p); listOf(a, b, f).forEach { s.put(it) }; assertEquals(listOf("Good night"), s.forJob("good night").map { it.name }); assertEquals(listOf("weekly-report"), s.forJob("Please do the report for the team, the weekly one").map { it.name }); assertTrue(s.forJob("open the clock").isEmpty())
        val told = s.told("Good night!"); assertTrue(told, told.contains("## Good night") && told.contains("set an alarm for seven") && told.contains("movie time") && !told.contains("brightness")); s.put(Skill("good night", "", "sleep")); assertEquals(3, s.all.size); assertEquals("sleep", s.of("Good night")!!.steps); assertTrue(s.remove("GOOD NIGHT")); assertFalse(s.remove("nothing")); assertEquals(2, Skills(p).all.size)
    }
    @Test fun `sessions`() {
        assertEquals(Own.NewSession, OwnWords.read("Start a new session")); assertEquals(Own.NewSession, OwnWords.read("neue Sitzung")); assertEquals(Sessions.Which.THIS, (OwnWords.read("forget this session") as Own.DropSession).which); assertEquals(Sessions.Which.ALL, (OwnWords.read("Delete all my sessions") as Own.DropSession).which); assertEquals("flights", (OwnWords.read("forget the session about the flights") as Own.DropSession).about)
        var now = 1_000_000L; val p = Paper(); val s = Sessions(p) { now }; s.add(listOf("The person: find flights", "SwoopDive: Three.")); now += 60_000; s.add(listOf("The person: the first one")); assertEquals(3, s.talk().size); assertEquals("find flights", s.all[0].title)
        now += 9 * 3600_000L; assertTrue("a new day, a new session", s.talk().isEmpty()); s.add(listOf("The person: write to Kim")); assertEquals(2, s.all.size); s.begin(); assertTrue(s.talk().isEmpty()); s.add(listOf("The person: play music")); assertEquals(3, s.all.size); assertEquals(listOf("The person: play music"), s.talk())
        assertEquals(1, s.drop(Sessions.Which.ABOUT, "flights")); assertEquals(2, s.all.size); assertTrue(s.goOn(s.all.last().id)); assertEquals(listOf("The person: write to Kim"), s.talk()); assertEquals(1, s.drop(Sessions.Which.THIS)); assertTrue(s.talk().isEmpty()); assertEquals(1, s.drop(Sessions.Which.ALL)); assertEquals(0, s.drop(Sessions.Which.ALL))
        s.keeps = false; s.add(listOf("The person: secret")); assertEquals(1, s.talk().size); assertFalse("nothing is written down", p.m.values.any { it.contains("secret") })
    }
    @Test fun `small talk needs no AI`() {
        for ((t, w) in listOf("Are you there?" to Everyday.What.THERE, "say that again" to Everyday.What.AGAIN, "What time is it?" to Everyday.What.TIME, "what can you do" to Everyday.What.HELP, "never mind" to Everyday.What.NEVER, "What are you doing?" to Everyday.What.DOING, "hide yourself" to Everyday.What.HIDE)) assertEquals(t, w, Everyday.asked(t)?.what)
        assertEquals("de", Everyday.asked("Bist du da?")?.lang); for (t in listOf("say that again in German to Kim", "what time is it in Tokyo and who is awake there", "help Kim with her homework")) assertNull(t, Everyday.asked(t))
        fun s(w: Boolean): Everyday.State { return Everyday.State(w, "Clicking “Save”", 4, 2, "Hello", "9:41", "Friday") }
        val a = Everyday.asked("what are you doing")!!; assertEquals("Clicking “Save”. 4 steps so far, in 2 min.", Everyday.answer(a, s(true))); assertEquals("Nothing is running. Tell me what to do.", Everyday.answer(a, s(false))); assertEquals("Hello", Everyday.answer(Everyday.asked("say that again")!!, s(false)))
    }
    @Test fun `plain commands`() {
        for ((t, l) in listOf("Open Calculator." to listOf("open Calculator"), "please open the Clock app" to listOf("open Clock"), "go home" to listOf("home"), "go back" to listOf("back"), "scroll down" to listOf("scroll 20"), "open Clock and scroll down" to listOf("open Clock", "scroll 20"), "show my notifications" to listOf("key notifications"), "ক্যালকুলেটর খোলো" to listOf("open ক্যালকুলেটর"))) assertEquals(t, l, Quick.read(t)?.lines)
        for (t in listOf("open the message from Kim", "open example.com", "open Clock and set an alarm", "open the door", "is it open?", "start a timer for ten minutes", "buy milk")) assertNull(t, Quick.read(t))
    }
    /** The same cases as the computer version's (test/swoopdive-drafts.test.js). */
    @Test fun `a draft stays one, in the words of a hundred orders`() {
        val o = org.json.JSONObject(javaClass.getResource("/drafts.json")!!.readText()); val wrong = ArrayList<String>()
        for ((k, v) in listOf("kept" to true, "wanted" to false)) { val a = o.getJSONArray(k); assertTrue(a.length() > 40); for (i in 0 until a.length()) if (Drafts.stays(listOf(a.getString(i))) != v) wrong += "$k: ${a.getString(i)}" }
        assertEquals("", wrong.joinToString("\n"))
        for ((t, v) in listOf(listOf("Draft a post about the lake", "post it") to false, listOf("Draft a post about the lake", "yes") to false, listOf("Draft a post about the lake", "Add that I’ll post the photos tomorrow.") to true, listOf("Write Ana that I come", "wait, don’t send it yet") to true, listOf("Write Ana that I come", "wait, don’t send it yet", "ok now send it") to false, listOf("Entwirf eine Mail", "ja, schick es ab") to false)) assertEquals("$t", v, Drafts.stays(t))
        assertTrue(Drafts.stays(listOf("make it shorter"), listOf("Draft a post about the lake", "add a line on the boat"))); assertFalse("another job came in between", Drafts.stays(listOf("make it louder"), listOf("Draft a post about the lake", "Play some music")))
    }
    @Test fun `what stays a draft`() {
        for (t in listOf("Draft a post about our summer party", "Write a mail to Kim but don't send it yet", "Write to Kim that I come and let me see it first", "schreib Kim eine Nachricht, aber noch nicht senden", "Save it as a draft", "Kim को मैसेज लिखो, अभी मत भेजना")) assertTrue(t, Drafts.stays(listOf(t)))
        for (t in listOf("Write to Kim: don't send the parcel yet", "Tell Kim hello", "Post that we are open on Sunday", "Tell Kim not to send the draft today", "Send the draft to Kim")) assertFalse(t, Drafts.stays(listOf(t)))
        assertFalse(Drafts.stays(listOf("Draft a post about the party", "make it shorter", "ok, now send it"))); assertTrue(Drafts.stays(listOf("Draft a post about the party", "make it shorter")))
        assertTrue(Drafts.buys(listOf("Buy two tickets for Friday"))); assertTrue(Drafts.buys(listOf("পিজ্জা অর্ডার করো"))); assertFalse(Drafts.buys(listOf("Tell Kim: buy milk"))); assertFalse(Drafts.buys(listOf("Put the files in order"))); assertTrue(Drafts.wipes(listOf("Delete the last photo"))); assertFalse(Drafts.wipes(listOf("Tidy the photos")))
    }
}
