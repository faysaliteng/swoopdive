package com.swoopdive.app.test

import android.content.ContentProvider
import android.content.ContentValues
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Base64
import android.util.Log
import com.swoopdive.app.core.AiAccount
import com.swoopdive.app.core.Mode
import com.swoopdive.app.core.Outcome
import com.swoopdive.app.core.Shown
import com.swoopdive.app.phone.Desk

/**
 * Android calls this before anything else of the app: the scripted AI begins to listen, and what happens is written into the phone's log.
 * A connected computer gives orders with: adb shell content call --uri content://com.swoopdive.full.debug.test --method job --arg <the order in Base64>
 */
class TestStart : ContentProvider() {
    override fun onCreate(): Boolean {
        FakeAi.start(context!!.applicationContext); Desk.gates = { ToldGate(com.swoopdive.app.core.WebGate(it)) }
        com.swoopdive.app.phone.Voice.own = android.content.ComponentName(context!!, TestEars::class.java)
        com.swoopdive.app.phone.Mouth.watch = { Log.i(FakeAi.TAG, "says aloud: $it") }
        Desk.watch = object : Desk.Watch {
            private var last = ""
            override fun shown(s: Shown) { val t = "${s.phase} | ${s.now} | ${s.next} | ${s.told} | ${s.question?.let { "${it.why} ${it.what} [${it.detail}]" } ?: ""}"; if (t != last) { last = t; Log.i(FakeAi.TAG, "box: $t") } }
            override fun heard(h: com.swoopdive.app.core.Heard) { Log.i(FakeAi.TAG, "heard: $h") }
            override fun ended(o: Outcome) { Log.i(FakeAi.TAG, "end: done=${o.done} stopped=${o.stopped} | ${o.say}") }
            override fun did(line: String, ms: Long) { Log.i(FakeAi.TAG, "took: $ms ms | $line") }
            override fun part(what: String, ms: Long) { Log.i("SwoopDiveTime", "$what $ms") }
            override fun picture(jpeg: ByteArray) { Log.i(FakeAi.TAG, "picture: ${jpeg.size} bytes"); FakeAi.picture = jpeg }
        }
        return true
    }
    override fun call(method: String, arg: String?, extras: Bundle?): Bundle {
        val out = Bundle(); val words = arg?.let { String(Base64.decode(it, Base64.DEFAULT)) } ?: ""; if (method == "mark") { Log.i(FakeAi.TAG, "mark: $words"); return out }
        if (method == "gate") { when (words) { "off" -> Desk.gates = { com.swoopdive.app.core.WebGate(it) { "" } }; "on" -> Desk.gates = { ToldGate(com.swoopdive.app.core.WebGate(it)) }; else -> Thread { GateTry.run(context!!) }.start() }; return out }
        if (method == "pages") { Thread { PageTry.run(context!!) }.start(); return out }
        if (method == "agree") { com.swoopdive.app.phone.Prefs(context!!).apply { named = words != "new"; agreed = words.isEmpty() }; return out }
        // Everything is set up, with the AI that reads from a script. The version for Google Play has a desk only while its browser is open.
        if (method == "account") { com.swoopdive.app.phone.Prefs(context!!).apply { named = true; agreed = true; askedMic = true; service = "other"; url = FakeAi.URL; model = "script"; vault.put("not-a-key"); standby = true; speech = "auto" }; Handler(Looper.getMainLooper()).post { Desk.live?.settle() }; return out }
        val desk = Desk.live ?: return out.apply { putString("says", "there is no desk") }
        Handler(Looper.getMainLooper()).post {
            when (method) {
                "job" -> { Log.i(FakeAi.TAG, "job: $words"); desk.start(words, AiAccount(FakeAi.URL, "script", "not-a-key")) }
                "say" -> desk.said(words); "stop" -> desk.stop(); "pause" -> desk.pause(true); "resume" -> desk.pause(false); "yes" -> desk.answer(true); "no" -> desk.answer(false); "go" -> desk.goOn()
                // Words as if they had been spoken: "hear" while they are being said, "heard" when the recognition is through with them.
                "hear" -> { Log.i(FakeAi.TAG, "spoken: $words"); ears(words, false) }; "heard" -> { Log.i(FakeAi.TAG, "spoken: $words"); ears(words, true) }
                "answers" -> { desk.prefs.answers = words == "on"; Log.i(FakeAi.TAG, "answers: $words") }
                "nodes" -> Sight.nodes(); "where" -> Sight.where(words); "anew" -> Sight.anew(); "crash" -> Sight.crash()
                "ask" -> desk.mode(Mode.ASK); "auto" -> desk.mode(Mode.AUTO); "open" -> desk.open(); "close" -> desk.closed()
            }
        }
        return out.apply { putString("says", if (desk.working) "working" else "ready") }
    }
    private fun ears(words: String, whole: Boolean) { context!!.contentResolver.call(Uri.parse("content://${context!!.packageName}.ears"), if (whole) "heard" else "hear", words, null) }
    override fun query(u: Uri, p: Array<out String>?, s: String?, a: Array<out String>?, o: String?) = null
    override fun getType(u: Uri): String? = null
    override fun insert(u: Uri, v: ContentValues?): Uri? = null
    override fun delete(u: Uri, s: String?, a: Array<out String>?) = 0
    override fun update(u: Uri, v: ContentValues?, s: String?, a: Array<out String>?) = 0
}
