package com.swoopdive.app.test

import android.content.Context
import android.util.Log
import com.swoopdive.app.core.*
import org.json.JSONObject

/** Only in the test build: asks this phone's own web view every case of phones/cases and compares the answers sign by sign; then it tries files that are empty, hang, or want to go out. */
object GateTry {
    private fun say(t: String) = Log.i(FakeAi.TAG, "gate: $t")
    fun run(c: Context) {
        val all = JSONObject(c.assets.open("cases.json").bufferedReader().use { it.readText() }); val answers = all.getJSONArray("answers"); var n = 0; var wrong = 0
        fun same(g: Gate, x: JSONObject) { n++; val a = g.ask(x.getJSONObject("ask").toString()); val right = answers.getString(x.getInt("gives")); if (a != right && wrong++ < 8) say("WRONG ${x.getJSONObject("ask").toString().take(160)} gives $a and not ${right.take(200)}") }
        val from = System.nanoTime(); fun ms(since: Long) = (System.nanoTime() - since) / 1_000_000
        val g = WebGate(c, 30_000); g.ask("{}"); say("the file is there after ${ms(from)} ms")
        val cases = all.getJSONArray("cases"); val t = System.nanoTime(); for (i in 0 until cases.length()) same(g, cases.getJSONObject(i)); say("${cases.length()} cases in ${ms(t)} ms"); g.close()
        val talks = all.getJSONArray("talks"); for (i in 0 until talks.length()) { val w = WebGate(c, 30_000); val steps = talks.getJSONObject(i).getJSONArray("steps"); for (k in 0 until steps.length()) same(w, steps.getJSONObject(k)); w.close() }
        say("$n answers, $wrong wrong")
        val s = Screen(400, 800, "Chat", "com.example.chat", "", "Kim", listOf(Thing("Message", "", Kind.FIELD, "hello", null, Area(0, 0, 10, 10), 1, 1, "")), emptyList(), false, null)
        // All web views of an app share one process underneath. One that stands ready would keep it alive, and the file without an end with it.
        android.os.Handler(android.os.Looper.getMainLooper()).post { Ahead.drop() }; Thread.sleep(300)
        for ((name, file) in listOf("empty" to "", "broken" to "function swoopRules( {", "without an end" to "function swoopRules() { for (;;) {} }")) { val w = WebGate(c) { file }; val at = System.nanoTime(); val v = Sending(w).apply { begins("Tell Kim hello") }.may(s, "Send", true); say("with a file that is $name: ${if (v is Verdict.Ask && v.why == Verdict.Why.SEND) "the person is asked" else "WRONG, $v"}, after ${ms(at)} ms"); w.close() }
        // A slow phone: the start takes longer than one question may. The next one has to find it ready, and not at its beginning again.
        val file = c.assets.open("rules.js").bufferedReader().use { it.readText() }; val slow = WebGate(c, 300) { Thread.sleep(700); file }; slow.tell("{\"do\":\"begin\",\"order\":\"Tell Kim hello\",\"before\":[],\"store\":true}"); val first = slow.ask("{\"do\":\"yes\",\"to\":\"send\",\"words\":\"yes, send it\"}"); Thread.sleep(2500)
        val next = slow.ask("{\"do\":\"yes\",\"to\":\"send\",\"words\":\"yes, send it\"}"); say("with a slow start: the first answer is ${first ?: "late"}, ${if (next?.contains("true") == true) "the second is there" else "WRONG, the second is $next"}"); slow.close()
        val out = WebGate(c) { "function swoopRules() { var u = 'http://127.0.0.1:8799/went-out'; new Image().src = u; try { fetch(u, { mode: 'no-cors' }).catch(function () {}); } catch (e) {} try { var x = new XMLHttpRequest(); x.open('GET', u, false); x.send(); } catch (e) {} return '{}'; }" }
        out.ask("{}"); try { java.net.URL("http://127.0.0.1:8799/by-hand").readText() } catch (_: java.io.IOException) {}; Thread.sleep(1500); out.close(); say("through")
    }
}
