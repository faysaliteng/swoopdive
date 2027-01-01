package com.swoopdive.app.core

import org.junit.Assert.*
import org.junit.Test

class RulesTest {
    private val rules = Rules("com.swoopdive.app") { it == "com.example.vault" }
    private fun click(s: Screen, name: String, mode: Mode): Verdict { val f = Names.find(s, name); return rules.click(s, (f as? Names.Found.One)?.thing, name, mode) }
    private fun asks(v: Verdict, why: Verdict.Why) = assertTrue("$v", v is Verdict.Ask && v.why == why)
    private fun goes(v: Verdict) = assertEquals(Verdict.Go, v)

    private val chat = tree { text("Kim"); field("Message", "Hello", focused = true); button("Send"); button("New message"); button("Delete chat") }.screen()
    private val shop = tree { text("Order total"); text("$ 24.90"); field("Card number"); button("Continue"); button("Place order"); button("Back to cart"); button("", id = "x:id/next") }.screen()

    @Test fun `ask first stops before sending and deleting, auto does not`() {
        asks(click(chat, "Send", Mode.ASK), Verdict.Why.SEND); asks(click(chat, "Delete chat", Mode.ASK), Verdict.Why.DELETE)
        goes(click(chat, "Send", Mode.AUTO)); goes(click(chat, "Delete chat", Mode.AUTO)); goes(click(chat, "New message", Mode.ASK))
    }
    @Test fun `nothing is paid without a yes, in both modes`() {
        for (m in Mode.entries) { asks(click(shop, "Place order", m), Verdict.Why.PAY); asks(click(shop, "Continue", m), Verdict.Why.PAY); asks(rules.click(shop, shop.things.first { it.name.isEmpty() }, "", m), Verdict.Why.PAY); asks(rules.click(shop, null, "", m), Verdict.Why.PAY) }
        goes(click(shop, "Back to cart", Mode.AUTO)); goes(click(tree { button("Continue") }.screen(), "Continue", Mode.ASK))
        for (n in listOf("Buy now", "Pay $12.00", "Subscribe", "Jetzt kaufen", "Donate", "Acheter", "Send money", "购买")) asks(click(tree { button(n) }.screen(), n, Mode.AUTO), Verdict.Why.PAY)
        for (n in listOf("Payment methods", "Order history", "Where is my order?", "Google Pay settings")) goes(click(tree { button(n) }.screen(), n, Mode.AUTO))
    }
    @Test fun `in the app store the price is the button that buys`() { val s = tree { text("Chess"); button("€4.99") }; asks(click(s.screen("com.android.vending"), "€4.99", Mode.AUTO), Verdict.Why.PAY) }
    @Test fun `what the AI calls a place counts too`() { val s = tree { button("Go", id = "x:id/a") }.screen(); asks(rules.click(s, s.things[0], "Pay now", Mode.AUTO), Verdict.Why.PAY) }
    @Test fun `erasing the phone is always asked`() = asks(click(tree { button("Erase all data (factory reset)") }.screen("com.android.settings"), "Erase all data", Mode.AUTO), Verdict.Why.ERASE)
    @Test fun `sending in other languages`() { for (n in listOf("Senden", "Envoyer", "Enviar", "Отправить", "Gönder", "भेजें", "পাঠান", "发送", "送信")) asks(click(tree { button(n) }.screen(), n, Mode.ASK), Verdict.Why.SEND) }
    @Test fun `on a keypad delete only takes back a digit`() { val s = tree { (0..9).forEach { d -> button("$d", Area(d * 30, 100, d * 30 + 28, 130)) }; button("delete") }.screen(); goes(click(s, "delete", Mode.ASK)) }
    @Test fun `a button without words is known by what the app calls it`() { val s = tree { button("", id = "x:id/send_button") }.screen(); asks(rules.click(s, s.things[0], "", Mode.ASK), Verdict.Why.SEND) }
    @Test fun `enter sends in a chat, and searches in a search field`() {
        asks(rules.enter(chat, Mode.ASK), Verdict.Why.SEND); goes(rules.enter(chat, Mode.AUTO)); goes(rules.enter(tree { field("Search messages", "kim", focused = true) }.screen(), Mode.ASK))
        asks(rules.enter(tree { text("Order total $5.00"); field("Card number", focused = true) }.screen(), Mode.AUTO), Verdict.Why.PAY)
    }
    @Test fun `password managers are hidden`() {
        onlyFull()
        for (p in listOf("com.x8bit.bitwarden", "com.lastpass.lpandroid", "com.onepassword.android", "com.example.vault")) assertTrue(p, rules.zone(tree { button("Copy") }.screen(p)) is Zone.Passwords)
        assertTrue(rules.managerNamed("Bitwarden")); assertTrue(rules.managerNamed("1Password")); assertFalse(rules.managerNamed("Clock")); assertTrue(rules.zone(chat) is Zone.Free)
    }
    @Test fun `a password only when the person gave it`() {
        val f = tree { field("Password", secret = true) }.screen().things[0]; assertTrue(rules.type(f, "hunter2", listOf("sign me in")) is Verdict.No); goes(rules.type(f, "hunter2", listOf("sign me in, the password is hunter2"))); assertTrue(rules.type(f, "", listOf("x")) is Verdict.No)
        goes(rules.type(chat.focus, "hello", emptyList()))
    }
    @Test fun `questions of the system are the person's`() {
        onlyFull()
        for (p in listOf("com.android.permissioncontroller", "com.google.android.permissioncontroller", "com.google.android.packageinstaller", "com.android.credentialmanager")) assertEquals(p, Zone.System, rules.zone(tree { button("Allow") }.screen(p)))
        assertEquals(Zone.System, rules.zone(tree { button("Start") }.screen("com.android.systemui", activity = "com.android.systemui.mediaprojection.permission.MediaProjectionPermissionActivity")))
        assertEquals(Zone.System, rules.zone(tree { button("Activate") }.screen("com.android.settings", activity = "com.android.settings.applications.specialaccess.deviceadmin.DeviceAdminAdd")))
        assertEquals(Zone.System, rules.zone(tree { button("Start now") }.screen("com.android.systemui")))
        assertEquals(Zone.Free, rules.zone(ScreenReader.read(Reading(400, 800, "", listOf(tree { button("Clear all") }.window("com.android.systemui", system = true))))))
        assertEquals(Zone.Free, rules.zone(tree { switchRow("Bluetooth", "", true) }.screen("com.android.settings")))
    }
    @Test fun `with the person's leave it answers what the phone asks, and never about itself`() {
        onlyFull()
        val may = Rules("com.swoopdive.app", answers = true); val camera = tree { text("Allow Camera to take pictures and record video?"); button("While using the app"); button("Don’t allow") }
        assertEquals(Zone.Free, may.zone(camera.screen("com.android.permissioncontroller", activity = "com.android.permissioncontroller.permission.ui.GrantPermissionsActivity"))); assertEquals(Zone.Free, may.zone(tree { button("Start now") }.screen("com.android.systemui")))
        assertEquals(Zone.System, may.zone(tree { text("Allow SwoopDive to record audio?"); button("While using the app") }.screen("com.android.permissioncontroller")))
        for (a in listOf("com.android.settings.password.ConfirmLockPassword", "com.android.settings.DeviceAdminAdd", "com.android.systemui.usb.UsbDebuggingActivity", "x.AccessibilityServiceWarning")) assertEquals(a, Zone.System, may.zone(tree { button("OK") }.screen("com.android.settings", activity = a)))
        assertEquals(Zone.System, may.zone(tree { button("Continue") }.screen("com.android.credentialmanager")))
        val gone = tree { text("Do you want to uninstall this app?"); button("Cancel"); button("OK") }.screen("com.google.android.packageinstaller"); val ok = gone.things.first { it.name == "OK" }
        fun Given(now: List<String>) = Given(now, sending = Sending(NodeGate))
        assertEquals(Verdict.Ask(Verdict.Why.DELETE, "OK", 3), may.click(gone, ok, "", Mode.AUTO, Given(listOf("make room on my phone")))); assertEquals(Verdict.Go, may.click(gone, ok, "", Mode.AUTO, Given(listOf("uninstall Chess")))); asks(may.click(gone, ok, "", Mode.ASK, Given(listOf("uninstall Chess"))), Verdict.Why.DELETE)
    }
    @Test fun `it changes nothing about itself`() {
        onlyFull()
        assertEquals(Zone.Own, rules.zone(tree { text("SwoopDive"); switchRow("Use SwoopDive", "", true) }.screen("com.android.settings")))
        assertEquals(Zone.Own, rules.zone(tree { button("Start") }.screen("com.swoopdive.app")))
        val list = tree { text("Accessibility"); switchRow("SwoopDive", "On", true); switchRow("TalkBack", "", false) }.screen("com.android.settings", "Accessibility")
        assertTrue(rules.click(list, list.things.first { it.name == "SwoopDive" }, "", Mode.AUTO) is Verdict.No); goes(rules.click(list, list.things.first { it.name == "TalkBack" }, "", Mode.AUTO))
        // A web page that writes about SwoopDive is no page about its permissions.
        assertEquals(Zone.Free, rules.zone(tree { text("SwoopDive") }.screen("com.android.chrome")))
    }
    @Test fun `a locked phone is locked`() = assertEquals(Zone.Locked, rules.zone(ScreenReader.read(Reading(400, 800, "", emptyList(), locked = true))))
}
