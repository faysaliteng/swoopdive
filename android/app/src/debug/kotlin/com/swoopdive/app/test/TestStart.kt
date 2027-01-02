package com.swoopdive.app.test

import android.content.ContentProvider
import android.content.ContentValues
import android.net.Uri
import android.graphics.Rect
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Base64
import android.util.Log
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo
import com.swoopdive.app.core.AiAccount
import com.swoopdive.app.core.Mode
import com.swoopdive.app.core.Outcome
import com.swoopdive.app.core.Shown
import com.swoopdive.app.phone.Desk
import com.swoopdive.app.phone.HandsService

/**
 * Android calls this before anything else of the app: the scripted AI begins to listen, and what happens is written into the phone's log.
 * A connected computer gives orders with: adb shell content call --uri content://com.swoopdive.app.debug.test --method job --arg <the order in Base64>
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
        val desk = HandsService.live?.desk ?: return out.apply { putString("says", "the service is off") }
        Handler(Looper.getMainLooper()).post {
            when (method) {
                "job" -> { Log.i(FakeAi.TAG, "job: $words"); desk.start(words, AiAccount(FakeAi.URL, "script", "not-a-key")) }
                "say" -> desk.said(words); "stop" -> desk.stop(); "pause" -> desk.pause(true); "resume" -> desk.pause(false); "yes" -> desk.answer(true); "no" -> desk.answer(false); "go" -> desk.goOn()
                // Words as if they had been spoken: "hear" while they are being said, "heard" when the recognition is through with them.
                "hear" -> { Log.i(FakeAi.TAG, "spoken: $words"); TestEars.hear(words, false) }; "heard" -> { Log.i(FakeAi.TAG, "spoken: $words"); TestEars.hear(words, true) }
                // Everything is set up, with the AI that reads from a script.
                "account" -> desk.prefs.apply { named = true; agreed = true; askedMic = true; service = "other"; url = FakeAi.URL; model = "script"; vault.put("not-a-key"); standby = true; speech = "auto" }.also { desk.settle() }
                "answers" -> { desk.prefs.answers = words == "on"; Log.i(FakeAi.TAG, "answers: $words") }
                "nodes" -> HandsService.live?.windows?.forEach { w -> w.root?.let { nodes(it, 0) } }
                "where" -> where(words)
                "ask" -> desk.mode(Mode.ASK); "auto" -> desk.mode(Mode.AUTO); "open" -> desk.open(); "close" -> desk.closed()
            }
        }
        return out.apply { putString("says", if (desk.working) "working" else "ready") }
    }
    /** Can the person see the button of this name, or does the box lie over it? Both places as Android tells them, not as the box thinks. */
    private fun where(name: String) {
        val all = HandsService.live?.windows ?: return; val screen = Rect(); all.forEach { val r = Rect(); it.getBoundsInScreen(r); screen.union(r) }
        val box = all.filter { it.type == AccessibilityWindowInfo.TYPE_ACCESSIBILITY_OVERLAY }.map { w -> Rect().also { w.getBoundsInScreen(it) } }.firstOrNull { it.height() < screen.height() * 0.8 }
        fun look(n: AccessibilityNodeInfo): Rect? = if (n.isClickable && (n.text?.toString() == name || n.contentDescription?.toString() == name)) Rect().also { n.getBoundsInScreen(it) } else (0 until n.childCount).firstNotNullOfOrNull { i -> n.getChild(i)?.let { look(it) } }
        val it = all.filter { w -> w.type == AccessibilityWindowInfo.TYPE_APPLICATION }.firstNotNullOfOrNull { w -> w.root?.let { look(it) } }
        Log.i(FakeAi.TAG, "where: $name $it, the box $box, ${if (it == null || box == null) "not found" else if (Rect.intersects(it, box)) "covered" else "in sight"}")
    }
    /** Everything Android says of what stands on the screen, for the log. */
    private fun nodes(n: AccessibilityNodeInfo, deep: Int) {
        val r = Rect(); n.getBoundsInScreen(r); val more = n.extras?.keySet()?.joinToString { k -> "$k=${n.extras.getCharSequence(k)}" }
        Log.i("SwoopDiveNodes", "${" ".repeat(deep)}${n.className} text=${n.text} desc=${n.contentDescription} hint=${n.hintText} state=${n.stateDescription} tip=${n.tooltipText} pane=${n.paneTitle} label=${n.labeledBy?.text} click=${n.isClickable} edit=${n.isEditable} focus=${n.isFocused} seen=${n.isVisibleToUser} $r $more")
        for (i in 0 until n.childCount) n.getChild(i)?.let { nodes(it, deep + 1) }
    }
    override fun query(u: Uri, p: Array<out String>?, s: String?, a: Array<out String>?, o: String?) = null
    override fun getType(u: Uri): String? = null
    override fun insert(u: Uri, v: ContentValues?): Uri? = null
    override fun delete(u: Uri, s: String?, a: Array<out String>?) = 0
    override fun update(u: Uri, v: ContentValues?, s: String?, a: Array<out String>?) = 0
}
