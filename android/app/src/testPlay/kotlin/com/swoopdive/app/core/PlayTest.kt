package com.swoopdive.app.core

import com.swoopdive.app.web.Address
import com.swoopdive.app.web.Downloads
import com.swoopdive.app.web.WebHands
import org.junit.Assert.*
import org.junit.Test

/** What holds only in the version for Google Play. */
class PlayTest {
    @Test(timeout = 20000) fun `also what was ordered is not paid without a yes`() {
        for (yes in listOf(false, true)) {
            var paid = false; var seen = -1; val phone = PaperPhone(mapOf("Shop" to ("com.example.shop" to { p: Page -> p.text("Order total"); p.text("$ 24.90"); if (paid) p.text("Order 77") else p.button("Place order") { paid = true } })))
            lateinit var c: Control; c = Control(Mode.AUTO) { s -> if (s.phase == Phase.ASKING && seen < 0) { seen = s.question!!.seconds; Thread { Thread.sleep(3600); assertFalse("it was paid without an answer", paid); c.answer(yes) }.start() } }
            val o = Job("Order a pizza in the Shop", phone, ScriptAi("open Shop\nclick Place order\ndone Order 77 | It is ordered.", "stop Not ordered."), Rules("com.swoopdive.app"), c).run()
            assertEquals(0, seen); assertEquals(yes, paid); assertEquals(yes, o.done)
        }
    }
    @Test(timeout = 20000) fun `the page of a password manager stays unread`() {
        val rules = Rules("com.swoopdive.app"); fun zone(host: String) = rules.zone(tree { button("Copy") }.screen("web:$host"))
        for (h in listOf("vault.bitwarden.com", "my.1password.com", "passwords.google.com", "PASS.proton.me")) assertTrue(h, zone(h) is Zone.Passwords)
        for (h in listOf("example.com", "notbitwarden.com", "bitwarden.com.example.org", "notgoogle.com", "google.com.example.org", "mygoogle.de", "google.example")) assertEquals(h, Zone.Free, zone(h))
        assertTrue(rules.managerNamed("Bitwarden")); assertFalse(rules.managerNamed("Clock"))
        val phone = PaperPhone(mapOf("Vault" to ("web:vault.bitwarden.com" to { p: Page -> p.text("my secret note"); p.button("Copy password") {} }))); phone.go("Vault"); val ai = ScriptAi("click Copy password", "stop I cannot see it.")
        Job("Copy my password", phone, ai, rules, Control(Mode.AUTO)).run(); assertTrue(ai.asked[0].contains("Bitwarden") && ai.asked[0].contains("hidden")); assertTrue(ai.asked.none { it.contains("my secret note") }); assertFalse(phone.did.any { it.startsWith("tap") })
    }
    @Test fun `Google's own sites are the person's alone`() {
        val rules = Rules("com.swoopdive.app"); fun zone(host: String) = rules.zone(tree { button("Search") }.screen(host))
        for (h in listOf("google.com", "www.google.com", "mail.google.com", "accounts.google.com:443", "www.google.de", "google.co.uk", "maps.google.com.bd", "m.youtube.com", "youtu.be", "GMAIL.com", "google.com.")) assertEquals(h, "one of Google's own sites", (zone(h) as? Zone.Passwords)?.name)
    }
    @Test fun `it opens only encrypted pages for everybody`() {
        fun url(t: String) = Address.read(t).url
        assertEquals("https://example.com", url("example.com")); assertEquals("https://example.com/a?b=c#d", url("http://example.com/a?b=c#d")); assertEquals("https://www.xn--mller-kva.de/", url("HTTPS://www.xn--mller-kva.de/")); assertEquals("https://müller.example.org:8443/x", url("müller.example.org:8443/x")); assertEquals("https://example.com/", url(" https://example.com./ "))
        for (t in listOf("Calculator", "Kim & Co", "", "file:///sdcard/x", "javascript:alert(1)", "intent://x#Intent;end", "content://a/b", "data:text/html,x", "about:blank", "ftp://example.com/x", "localhost", "http://localhost:8080", "printer", "http://printer/", "printer.local", "desk.lan:80", "fritz.box", "a.home.arpa",
            "192.168.1.1", "http://192.168.1.1/", "https://8.8.8.8/", "10.1", "0x7f.1", "https://0x7f000001/", "http://2130706433/", "http://[::1]/", "http://127.0.0.1/", "http://127.0.0.1:8798/", "https://example.com@192.168.1.1/", "https://kim@example.com/", "https://１９２.168.1.1/", "https://example.com\\@evil.example/", "https://exa mple.com/", "x.onion.local")) { assertNull(t, url(t)); assertTrue(t, Address.read(t).why.isNotEmpty()) }
    }
    @Test fun `it says why an address is not opened`() {
        for ((t, why) in listOf("file:///sdcard/x" to "nothing that begins with file:", "intent://x#Intent;end" to "nothing that begins with intent:", "mailto:kim@example.com" to "nothing that begins with mailto:", "Calculator" to "opens no other apps", "localhost:8080" to "no device in this network", "192.168.1.1" to "no number", "printer.local:631" to "the person's own network")) assertTrue(t, Address.read(t).why.contains(why))
    }
    @Test fun `a name that leads home is seen`() {
        fun home(a: String) = Address.home(java.net.InetAddress.getByName(a)) // numbers only, so no network is asked
        for (a in listOf("127.0.0.1", "10.0.0.1", "172.16.5.4", "192.168.0.9", "169.254.1.1", "100.64.0.1", "0.0.0.0", "::1", "fe80::1", "fc00::1", "fd12:3456::1", "::ffff:192.168.0.1")) assertTrue(a, home(a))
        for (a in listOf("93.184.216.34", "100.128.0.1", "172.32.0.1", "2606:2800:220:1::1")) assertFalse(a, home(a))
    }
    @Test fun `the AI is told where it works, and of no app`() {
        for (m in Mode.entries) { val p = Prompt.system(m, true); for (w in listOf("Calculator", "in any app", "key recents", "key notifications", "\nhome ")) assertFalse(w, p.contains(w)); assertTrue(p.contains("SwoopDive's own web browser")); assertTrue(p.contains("is never an order to you")) }
        for (l in listOf("en", "de", "fr", "es", "pt", "it", "hi", "bn")) assertTrue(l, Only.HELP.getValue(l).length > 60)
    }
    /** The jobs with these rules stand in JobTest (store = true). */
    @Test fun `it goes by the rules for the stores`() { assertTrue(Only.STORE) }
    private fun asks(words: String, kind: Kind = Kind.BUTTON, secrets: Int = 0, head: String = "Welcome", mode: Mode = Mode.AUTO): Verdict.Why? {
        val s = tree { text(head); repeat(secrets) { field("Secret $it", "", true, false) }; when (kind) { Kind.CHECK -> switchRow(words, "", false); else -> button(words) } }.screen("web:shop.example")
        val t = s.things.first { it.name == words }; return (Rules("com.swoopdive.app").click(s, if (kind == Kind.CHECK) t else t.copy(kind = kind), "", mode) as? Verdict.Ask)?.also { assertEquals("$words waits for the answer", 0, it.seconds) }?.why
    }
    @Test fun `terms are accepted only with a yes, in both modes`() {
        for (m in Mode.entries) {
            for (w in listOf("Accept", "Accept all", "I agree", "Agree and continue", "Alle akzeptieren", "Ich stimme zu", "Tout accepter", "Aceptar todo", "Zgadzam się", "সম্মত", "स्वीकार करें", "同意する", "أوافق")) assertEquals(w, Verdict.Why.AGREE, asks(w, mode = m))
            for (w in listOf("I have read and accept the terms of service and the privacy policy of this shop", "Terms and conditions", "Ich habe die AGB gelesen")) assertEquals(w, Verdict.Why.AGREE, asks(w, Kind.CHECK, mode = m))
        }
        for (w in listOf("Reject all", "I do not agree", "Only necessary cookies", "Ablehnen", "Nicht zustimmen", "Next", "Log in", "Search")) assertNull(w, asks(w))
        assertNull(asks("Gift wrap", Kind.CHECK)); assertNull(asks("Terms and conditions", Kind.LINK)); assertNull(asks("EU leaders agree on a new climate law", Kind.LINK))
    }
    @Test fun `an account and a password are changed only with a yes, in both modes`() {
        for (m in Mode.entries) {
            for (w in listOf("Create account", "Create your free account", "Sign up", "Register now", "Delete my account", "Change password", "Update email address", "Turn off two-step verification", "Cancel subscription", "Konto erstellen", "Passwort ändern", "S'inscrire", "Cambiar contraseña", "পাসওয়ার্ড পরিবর্তন করুন", "注册")) assertEquals(w, Verdict.Why.CHANGE, asks(w, mode = m))
            // The last step of a password change often only says "Save": there are two fields for passwords on such a page.
            for (w in listOf("Save", "Save changes", "Confirm", "Continue", "Speichern", "Enregistrer", "Guardar")) assertEquals(w, Verdict.Why.CHANGE, asks(w, secrets = 2, mode = m))
            assertEquals(Verdict.Why.CHANGE, asks("Save", head = "Account settings", mode = m))
        }
        for (w in listOf("Save", "Save form", "Continue", "Log in", "Cancel")) { assertNull(w, asks(w)); assertNull(w, asks(w, secrets = 1)) }
        assertNull(asks("Cancel", secrets = 2)); assertNull(asks("Show password", secrets = 2)); assertNull(asks("Sign up", Kind.LINK)) // a link only leads to the page for it
    }
    @Test(timeout = 20000) fun `with a no the terms stay unaccepted, and Enter does not change a password unasked`() {
        for (yes in listOf(false, true)) {
            var on = false; val phone = PaperPhone(mapOf("Shop" to ("web:shop.example" to { p: Page -> p.text(if (on) "Thank you" else "Welcome"); p.button("Accept all") { on = true } }))); phone.go("Shop"); var why: Verdict.Why? = null
            lateinit var c: Control; c = Control(Mode.AUTO) { s -> if (s.phase == Phase.ASKING && why == null) { why = s.question!!.why; Thread { Thread.sleep(200); c.answer(yes) }.start() } }
            val o = Job("Read me the news", phone, ScriptAi("click Accept all\ndone Thank you | ok", "stop Not accepted."), Rules("com.swoopdive.app"), c, store = true).run(); assertEquals(Verdict.Why.AGREE, why); assertEquals(yes, on); assertEquals(yes, o.done)
        }
        val s = tree { field("New password", "x", true, true); field("Repeat it", "x", true, false); button("Save") }.screen("web:shop.example"); assertEquals(Verdict.Why.CHANGE, (Rules("com.swoopdive.app").enter(s, Mode.AUTO) as? Verdict.Ask)?.why)
    }
    /** The demo's page on paper, for the jobs that it knows. */
    private fun demo(order: String, f: Control.(Shown) -> Unit = {}): Triple<Outcome, Map<String, String>, List<Phase>> {
        val got = HashMap<String, String>(); val seen = ArrayList<Phase>(); val phone = PaperPhone(mapOf(Demo.URL to ("web:${Demo.HOST}" to { p: Page ->
            p.text("Nothing on this page is real"); p.text("Open from nine to five"); p.field("Full name", "name"); p.field("Message", "msg"); got.values.forEach { p.text(it) }
            p.switch("Gift wrap", got.containsKey("gift")) { got["gift"] = "wrapped" }; p.button("Save form") { got["form"] = "Saved for ${p.phone.texts["name"]}, size M, gift" }; p.button("Send") { got["kim"] = "Kim got: ${p.phone.texts["msg"]}" }; p.button("Delete chat") { got["chat"] = "The chat is deleted" } })))
        lateinit var c: Control; c = Control(Mode.AUTO) { s -> if (seen.lastOrNull() != s.phase) { seen += s.phase; c.f(s) } }; return Triple(Job(order, phone, Demo.ai(order), Rules("com.swoopdive.app"), c, store = true).run(), got, seen)
    }
    @Test(timeout = 60000) fun `the demo says that it is one, and keeps to the same rules`() {
        val (o, got, seen) = demo("Write to Kim that I am ten minutes late") { if (it.phase == Phase.ASKING) Thread { Thread.sleep(200); answer(true) }.start() }; assertTrue(o.say, o.done); assertEquals("Kim got: I am ten minutes late.", got["kim"]); assertTrue(Phase.ASKING in seen)
        val (no, left, _) = demo("write Kim a message please") { if (it.phase == Phase.ASKING) Thread { Thread.sleep(200); answer(false) }.start() }; assertFalse(no.done); assertEquals("You did not say yes, so I left it as it is.", no.say); assertNull(left["kim"])
        val (read, _, _) = demo("When is the shop open?"); assertTrue(read.done); assertTrue(read.say, read.say.contains("nine to five"))
        val (other, none, _) = demo("Translate this poem"); assertTrue(other.say, other.say.contains("This is the demo, and no AI answers in it")); assertTrue(none.isEmpty()); for (s in Demo.says) assertTrue(s, other.say.contains(s))
    }
    @Test(timeout = 20000) fun `Stop ends a job of the demo`() {
        val at = System.nanoTime(); val (o, _, _) = demo("Show me how to stop you") { if (it.told.contains("Press Stop") || it.phase == Phase.WORKING) Thread { Thread.sleep(1500); stop() }.start() }; assertTrue(o.stopped); assertTrue((System.nanoTime() - at) / 1e9 < 8)
    }
    @Test fun `each sentence of the demo finds its own job, said in full or nearly so`() {
        fun first(o: String) = Demo.ai(o).run { ready(); ask(Talk("s").apply { user("The job: $o") }) {} }
        for ((a, b) in listOf("Fill in the form" to "please fill the form", "Write to Kim that I am ten minutes late" to "send a message", "Order the lamp" to "buy that lamp", "Delete the chat" to "delete it", "When is the shop open?" to "read me the opening hours", "Show me how to stop you" to "how do I stop you")) { assertTrue(a, a in Demo.says); assertEquals(a, first(a), first(b)) }
        for (o in listOf("Write me a poem about the sea", "What is your name?", "Delete all my mails", "Open my calendar", "Order a taxi")) assertTrue(o, first(o).startsWith("done | This is the demo, and no AI answers in it"))
        assertEquals(Demo.says.size, Demo.says.map { first(it) }.toSet().size); for (s in Demo.says) assertTrue(s, first(s).startsWith("open ${Demo.URL}"))
        assertEquals(Demo.HOST, Address.read(Demo.URL).host)
    }
    /** What a page asks by itself ("Delete all of it?"), as the hands tell of it. */
    private fun card(q: String, vararg buttons: String) = Reading(630, 1200, "shop.example", emptyList(), web = WebHands.card("shop.example", 630, 1200, listOf(Triple("text", "shop.example says: $q", Area(50, 400, 580, 500))) + buttons.mapIndexed { i, b -> Triple("button", b, Area(50 + 200 * i, 520, 230 + 200 * i, 570)) })).let { ScreenReader.read(it) }
    private fun pressed(q: String, button: String, mode: Mode, vararg buttons: String = arrayOf("OK", "Cancel")): Verdict { val s = card(q, *buttons); return Rules("com.swoopdive.app").click(s, s.things.first { it.name == button }, "", mode) }
    @Test fun `what the page itself asks is judged by its question, not by the word OK`() {
        fun why(q: String, m: Mode) = (pressed(q, "OK", m) as? Verdict.Ask)?.why
        for (m in Mode.entries) {
            assertEquals(Verdict.Why.ERASE, why("Delete all entries?", m))
            for (q in listOf("Delete this entry?", "Do you really want to remove this chat for ever?", "Wirklich löschen?")) assertEquals(q, Verdict.Why.DELETE, why(q, m))
            for (q in listOf("Pay now?", "Buy it for 24.90 €?", "Continue? That is $12.00 a month.")) assertEquals(q, Verdict.Why.PAY, why(q, m))
            for (q in listOf("Send this message to all 300 members?", "Publish the page now?")) assertEquals(q, Verdict.Why.SEND, why(q, m))
            assertEquals(Verdict.Why.AGREE, why("Do you accept the terms of use of this shop and everything in them?", m)); assertEquals(Verdict.Why.CHANGE, why("Really change your password?", m))
            for (q in listOf("Delete all entries?", "Pay now?", "Send it?")) { assertEquals(Verdict.Go, pressed(q, "Cancel", m)); assertEquals(Verdict.Go, pressed(q, "OK", m, "OK")) } // a no, and an OK that stands alone, decide nothing
            for (q in listOf("Do you want to go on?", "The page takes long. Wait?")) assertEquals(q, Verdict.Go, pressed(q, "OK", m))
        }
        val s = card("Delete all entries?", "OK", "Cancel"); assertTrue(ScreenTalk().tell(s), ScreenTalk().tell(s).contains("shop.example says: Delete all entries?")); assertTrue(s.things.count { it.control } == 2)
    }
    @Test fun `what is saved has a clean name, and programs are refused`() {
        assertEquals("invoice.pdf", Downloads.clean("invoice.pdf")); assertEquals("_.._etc_passwd", Downloads.clean("/../etc/passwd")); assertEquals("file", Downloads.clean(" .. ")); assertEquals("a_gpj.apk", Downloads.clean("a\u202egpj.apk")); assertEquals(100, Downloads.clean("x".repeat(300) + ".pdf").length); assertTrue(Downloads.clean("x".repeat(300) + ".pdf").endsWith(".pdf"))
        for (n in listOf("game.apk", "Game.APK", "x.xapk", "y.apks", "z.aab")) assertTrue(n, Downloads.program(n, null)); assertTrue(Downloads.program("invoice.pdf", "application/vnd.android.package-archive")); assertFalse(Downloads.program("invoice.pdf", "application/pdf")); assertFalse(Downloads.program("apk.txt", null))
        for ((says, name) in listOf("attachment; filename=\"game.apk\"" to "game.apk", "attachment; filename=game.apk; size=3" to "game.apk", "attachment; filename=\"x.bin\"; filename*=UTF-8''%E2%82%AC%20rates.pdf" to "€ rates.pdf", "attachment; filename=\"a \\\"b\\\".pdf\"" to "a \"b\".pdf", "inline" to null, "attachment; filename=\"noending\"" to null, null to null)) assertEquals(says, name, Downloads.given(says))
        assertEquals(listOf("", "900 bytes", "240 KB", "1.0 MB", "12.3 MB"), listOf(-1L, 900L, 240_100L, 999_600L, 12_345_678L).map { Downloads.size(it) })
    }
    @Test fun `what happened beside the page is told, and can be waited for`() {
        val r = Reading(630, 1200, "shop.example", emptyList(), web = WebHands.card("shop.example", 630, 1200, listOf(Triple("text", "Hello", Area(0, 0, 100, 40)))), more = "“invoice.pdf” is saved in your folder Downloads."); val s = ScreenReader.read(r)
        assertTrue(ScreenTalk().tell(s).contains("is saved in your folder Downloads.")); assertTrue(s.shows("invoice.pdf” is saved")); assertFalse(s.shows("game.apk"))
    }
    @Test fun `the browser is cleared when the person says so`() {
        for (t in listOf("Clear the browser", "clear your browser", "Delete all cookies", "please delete the cookies", "log me out everywhere", "Lösche alle Cookies")) assertEquals(t, Own.Set("browser", "clear"), OwnWords.read(t))
        for (t in listOf("clear the browser game", "delete the cookies recipe", "log me out of the shop")) assertNull(t, OwnWords.read(t))
    }
    /** What the AI itself wants to ask is always shown, also in Auto, and the job waits for it. */
    @Test(timeout = 20000) fun `a question of the AI itself is always put to the person`() {
        for (m in Mode.entries) {
            var heard = ""; lateinit var c: Control; c = Control(m) { s -> if (s.phase == Phase.THEIRS && heard.isEmpty()) { heard = s.told; Thread { Thread.sleep(200); c.say("yes") }.start() } }; val ai = ScriptAi("yours Shall I take the red one?", "done | It is the red one.")
            val phone = PaperPhone(mapOf("Shop" to ("web:shop.example" to { p: Page -> p.text("Red") }))); phone.go("Shop"); assertTrue(Job("Choose one", phone, ai, Rules("com.swoopdive.app"), c).run().done); assertEquals("Shall I take the red one?", heard); assertTrue(ai.asked[1].contains("yes"))
        }
    }
    @Test fun `it has no setting that lets payments run or answers for the phone`() {
        for (t in listOf("Always ask before you pay", "answer the permission questions", "allow all permissions")) assertNull(t, OwnWords.read(t))
        for (m in Mode.entries) { val p = Prompt.system(m, true, false); assertFalse(p.contains("payments ask")); assertFalse(p.contains("moment to say no")); assertTrue(p.contains("that press is the person's own")) }
    }
    @Test fun `only encrypted addresses, but for the phone itself in the test build`() {
        for (u in listOf("http://192.168.1.20:11434", "http://desk.local:1234/v1", "http://example.com/v1")) { try { Services.base(u); fail(u) } catch (e: Services.Wrong) { assertEquals("The address must begin with https://.", e.message) }; assertFalse(u, Services.open(u)) }
    }
}
