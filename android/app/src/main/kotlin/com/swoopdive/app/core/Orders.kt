package com.swoopdive.app.core

import org.json.JSONException
import org.json.JSONObject
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter

/** An order that needs no AI, as both phones understand it (phones/orders.js; the sentences stand in phones/cases/orders.txt). What is not surely one of these is none, and an AI takes it. */
sealed interface Order {
    /** The language it was said in; the answer is given in the same. */
    val lang: String
    /** When: [at] is a time, or only a day ([timed] false). [days]: every week on these, Monday is 1. [inSeconds]: said as "in ten minutes". [guessed]: morning or evening was not said, so the phone says the time in full. */
    data class When(val at: LocalDateTime, val timed: Boolean = true, val days: List<Int> = emptyList(), val inSeconds: Int = 0, val guessed: Boolean = false)
    data class Alarm(val at: When, override val lang: String) : Order
    data class Timer(val seconds: Int, val label: String, override val lang: String) : Order
    /** [at] null: no time was said. */
    data class Remind(val text: String, val at: When?, override val lang: String) : Order
    data class Agenda(val day: LocalDate, override val lang: String) : Order
    /** [who]: a name as it was said, or a number. A name that the contacts do not have is no order for the phone. */
    data class Call(val who: String, override val lang: String) : Order
    data class Open(val app: String, override val lang: String) : Order
    /** [by]: car, walk, bike, transit or "". */
    data class Route(val to: String, val by: String, override val lang: String) : Order
    data class Search(val words: String, override val lang: String) : Order
    /** Only in the stores' builds: what SwoopDive does not help to get. [why] as in [Given]. */
    data class Never(val why: String, override val lang: String) : Order

    companion object {
        /** Not on the main thread. [phone]: the language of the phone. null: no such order, or no answer. */
        fun read(gate: Gate, text: String, now: LocalDateTime, phone: String, store: Boolean = false): Order? {
            val q = JSONObject().put("do", "order").put("text", text).put("now", now.format(DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm"))).put("lang", phone); if (store) q.put("store", true)
            return try { of(JSONObject(gate.ask(q.toString()) ?: return null)) } catch (_: JSONException) { null } catch (_: java.time.DateTimeException) { null }
        }
        private fun of(o: JSONObject): Order? { val l = o.optString("lang"); return when (o.optString("is")) {
            "alarm" -> time(o)?.takeIf { it.timed }?.let { Alarm(it, l) }; "timer" -> Timer(o.getInt("seconds"), o.optString("label"), l); "remind" -> Remind(o.getString("text"), time(o), l); "agenda" -> Agenda(LocalDate.parse(o.getString("day")), l)
            "call" -> Call(o.getString("who"), l); "open" -> Open(o.getString("app"), l); "route" -> Route(o.getString("to"), o.optString("by"), l); "search" -> Search(o.getString("for"), l); "never" -> Never(o.getString("why"), l); else -> null
        } }
        private fun time(o: JSONObject): When? { val s = o.optString("at"); if (s.isEmpty()) return null; val timed = 'T' in s; val d = o.optJSONArray("days"); return When(if (timed) LocalDateTime.parse(s) else LocalDate.parse(s).atStartOfDay(), timed, List(d?.length() ?: 0) { d!!.getInt(it) }, o.optInt("in"), o.optBoolean("guessed")) }
    }
}
