package com.swoopdive.app.core

import org.junit.Assert.*
import org.junit.Test
import java.time.LocalDate
import java.time.LocalDateTime

/** What the app gets of an order without an AI. That the sentences are understood is looked at in phones/cases/orders.txt, in every engine. */
class OrdersTest {
    private val now = LocalDateTime.of(2027, 1, 1, 15, 10); private fun read(s: String, phone: String = "en", store: Boolean = false) = Order.read(NodeGate, s, now, phone, store)
    private fun at(d: Int, h: Int, m: Int) = LocalDateTime.of(2027, 1, d, h, m)

    @Test fun `each kind arrives with what it needs`() {
        assertEquals(Order.Alarm(Order.When(at(2, 7, 0), guessed = true), "en"), read("wake me at seven")); assertEquals(Order.Alarm(Order.When(at(4, 6, 0), days = listOf(1, 2, 3, 4, 5)), "en"), read("set my alarm for 6 am every weekday")); assertEquals(Order.Alarm(Order.When(at(1, 15, 30), inSeconds = 1200), "en"), read("wake me up in 20 minutes"))
        assertEquals(Order.Timer(720, "pasta", "en"), read("set a 12-minute timer for the pasta")); assertEquals(Order.Remind("buy milk", null, "en"), read("Remind me to buy milk")); assertEquals(Order.Remind("buy 2 lemons", Order.When(at(2, 0, 0), timed = false), "en"), read("remind me to buy 2 lemons tomorrow"))
        assertEquals(Order.Agenda(LocalDate.of(2027, 1, 2), "de"), read("Was steht morgen in meinem Kalender?")); assertEquals(Order.Call("Kim", "de"), read("Ruf Kim an")); assertEquals(Order.Open("Calculator", "en"), read("Open Calculator")); assertEquals(Order.Route("Wien", "car", "de"), read("Route nach Wien mit dem Auto", "de")); assertEquals(Order.Search("cheap flights to Rome", "en"), read("Search the web for cheap flights to Rome"))
    }
    @Test fun `what is none goes to an AI, and so does everything when nobody answers`() { for (s in listOf("Call Kim and tell her I am late", "Ruf Kim nicht an", "Write a post about the ferry", "", "Call Kim\nnow")) assertNull(s, read(s)); assertNull(Order.read(Gate.None, "Call Kim", now, "en")) }
    @Test fun `a store build looks for no cigarettes, and may remind of them`() { assertEquals(Order.Never("tobacco", "en"), read("search for vape pods", store = true)); assertTrue(read("search for vape pods") is Order.Search); assertTrue(read("remind me to buy cigarettes", store = true) is Order.Remind) }
}
