package com.swoopdive.app.core

import com.swoopdive.app.web.Address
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
    @Test fun `it has no setting that lets payments run or answers for the phone`() {
        for (t in listOf("Always ask before you pay", "answer the permission questions", "allow all permissions")) assertNull(t, OwnWords.read(t))
        for (m in Mode.entries) { val p = Prompt.system(m, true, false); assertFalse(p.contains("payments ask")); assertFalse(p.contains("moment to say no")); assertTrue(p.contains("that press is the person's own")) }
    }
    @Test fun `only encrypted addresses, but for the phone itself in the test build`() {
        for (u in listOf("http://192.168.1.20:11434", "http://desk.local:1234/v1", "http://example.com/v1")) { try { Services.base(u); fail(u) } catch (e: Services.Wrong) { assertEquals("The address must begin with https://.", e.message) }; assertFalse(u, Services.open(u)) }
    }
}
