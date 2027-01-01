package com.swoopdive.app.core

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
        for (h in listOf("example.com", "google.com", "notbitwarden.com", "bitwarden.com.example.org")) assertEquals(h, Zone.Free, zone(h))
        assertTrue(rules.managerNamed("Bitwarden")); assertFalse(rules.managerNamed("Clock"))
        val phone = PaperPhone(mapOf("Vault" to ("web:vault.bitwarden.com" to { p: Page -> p.text("my secret note"); p.button("Copy password") {} }))); phone.go("Vault"); val ai = ScriptAi("click Copy password", "stop I cannot see it.")
        Job("Copy my password", phone, ai, rules, Control(Mode.AUTO)).run(); assertTrue(ai.asked[0].contains("Bitwarden") && ai.asked[0].contains("hidden")); assertTrue(ai.asked.none { it.contains("my secret note") }); assertFalse(phone.did.any { it.startsWith("tap") })
    }
    /** The jobs with these rules stand in JobTest (store = true). */
    @Test fun `it goes by the rules for the stores`() { assertTrue(Only.STORE) }
    @Test fun `it has no setting that lets payments run or answers for the phone`() {
        for (t in listOf("Always ask before you pay", "answer the permission questions", "allow all permissions")) assertNull(t, OwnWords.read(t))
        for (m in Mode.entries) { val p = Prompt.system(m, true, false); assertFalse(p.contains("payments ask")); assertFalse(p.contains("moment to say no")); assertTrue(p.contains("the hands ask the person by themselves")) }
    }
    @Test fun `only encrypted addresses, but for the phone itself in the test build`() {
        for (u in listOf("http://192.168.1.20:11434", "http://desk.local:1234/v1", "http://example.com/v1")) { try { Services.base(u); fail(u) } catch (e: Services.Wrong) { assertEquals("The address must begin with https://.", e.message) }; assertFalse(u, Services.open(u)) }
    }
}
