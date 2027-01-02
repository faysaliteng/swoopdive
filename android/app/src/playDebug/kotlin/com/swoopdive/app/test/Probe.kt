package com.swoopdive.app.test

import android.annotation.SuppressLint
import android.app.Activity
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.RectF
import android.os.Build
import android.os.Bundle
import android.os.Message
import android.os.SystemClock
import android.util.Log
import android.view.KeyEvent
import android.view.WindowInsets
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import android.widget.LinearLayout
import com.swoopdive.app.web.Masks
import com.swoopdive.app.web.Web
import org.json.JSONObject
import org.json.JSONTokener
import java.io.File

/**
 * Only in the test build, and started by probe-web.sh: are the finger and the keyboard of the own browser real ones for a web page? Every line says what was tried, by
 * which way, yes or no, and what was measured. The same is done by script beside it: there the page must see the difference, else this measures nothing.
 */
@SuppressLint("SetJavaScriptEnabled")
class Probe : Activity() {
    private lateinit var web: Web; private var begun = false; private var windows = ArrayList<Boolean>()
    /** Just after a phone has started, and when its colours change, Android takes a page away and makes it anew. What was being measured then counts for nothing: the new one begins again, and probe-web.sh takes only what stands after the last beginning. */
    private fun say(way: String, what: String, good: Boolean, more: String) { if (isDestroyed) throw InterruptedException("the page was made anew"); Log.i("SwoopDiveProbe", "$way | $what | ${if (good) "yes" else "no"} | $more") }

    override fun onCreate(b: Bundle?) {
        super.onCreate(b); web = Web(this); web.settings.javaScriptEnabled = true; web.settings.setSupportMultipleWindows(true)
        web.webViewClient = object : WebViewClient() { override fun onPageFinished(v: WebView, url: String) { if (!begun) { begun = true; Thread({ try { all() } catch (e: Exception) { if (!isDestroyed) Log.i("SwoopDiveProbe", "broke off: ${Log.getStackTraceString(e)}") }; if (!isDestroyed) Log.i("SwoopDiveProbe", "the end") }, "probe").start() } } }
        web.webChromeClient = object : WebChromeClient() { override fun onCreateWindow(v: WebView, dialog: Boolean, gesture: Boolean, m: Message): Boolean { windows += gesture; return false } }
        // The field of the app itself has the keyboard at first, as when the person has just written an order.
        val own = EditText(this).apply { hint = "The app's own field" }
        setContentView(LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; addView(web, LinearLayout.LayoutParams(-1, 0, 1f)); addView(own, LinearLayout.LayoutParams(-1, -2))
            setOnApplyWindowInsetsListener { v, i -> val x = i.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.ime()); v.setPadding(x.left, x.top, x.right, x.bottom); WindowInsets.CONSUMED } })
        own.requestFocus(); web.loadUrl("http://127.0.0.1:8799/probe")
    }

    private fun json(js: String): JSONObject = JSONObject(JSONTokener(web.ask("JSON.stringify($js)") ?: "\"{}\"").nextValue() as? String ?: "{}")
    private fun fresh() { web.ask("R()") }
    private fun state() = json("S")
    private fun JSONObject.real(t: String) = optJSONObject("n")?.optInt(t) ?: 0
    private fun JSONObject.fake(t: String) = optJSONObject("un")?.optInt(t) ?: 0
    private fun until(ms: Long, f: () -> Boolean): Boolean { val end = SystemClock.uptimeMillis() + ms; while (true) { if (f()) return true; if (SystemClock.uptimeMillis() > end) return false; SystemClock.sleep(20) } }
    private fun area(id: String): RectF { var r = json("at('$id')"); until(8000) { r.has("w") || json("at('$id')").also { r = it }.has("w") }; val k = web.width / r.getDouble("w").toFloat(); return RectF(r.getDouble("l").toFloat() * k, r.getDouble("t").toFloat() * k, r.getDouble("r").toFloat() * k, r.getDouble("b").toFloat() * k) }
    private fun mid(id: String) = area(id).let { it.centerX() to it.centerY() }
    private fun css() = web.width / json("at('b')").getDouble("w").toFloat()
    private fun tap(id: String) = web.finger(listOf(mid(id)), 0, 45)
    private fun value(id: String) = json("({x:$('$id').isContentEditable?$('$id').innerText:$('$id').value})").optString("x").replace('\u00a0', ' ') // in free text a browser keeps some spaces as such that do not break
    private fun List<Long>.told() = sorted().let { "${it[it.size / 2]} ms (${it.first()} to ${it.last()})" }

    private fun all() {
        Log.i("SwoopDiveProbe", "Android ${Build.VERSION.RELEASE}, engine ${WebView.getCurrentWebViewPackage()?.let { "${it.packageName} ${it.versionName}" }}"); SystemClock.sleep(600)
        press(); more(); move(); write(); picture(); last()
    }

    private fun press() {
        for ((way, f) in listOf<Pair<String, () -> Unit>>("finger" to { tap("b") }, "script" to { web.ask("$('b').click()") })) {
            fresh(); f(); until(1500) { state().has("click") }; val s = state(); val c = s.optJSONObject("click") ?: JSONObject()
            say(way, "press", s.real("click") == 1 && s.fake("click") == 0 && c.optString("id") == "b" && Math.abs(c.optInt("dx", 99)) <= 2 && Math.abs(c.optInt("dy", 99)) <= 2 && c.opt("active") == true, "click: ${s.real("click")} real, ${s.fake("click")} not; pointerdown ${s.real("pointerdown")}/${s.fake("pointerdown")}, touchstart ${s.real("touchstart")}/${s.fake("touchstart")}, $c")
        }
        for ((what, at) in listOf("before the finger is down" to 0L, "while the finger is down" to 20L)) { fresh(); val id = mid("b"); Thread { SystemClock.sleep(at); runOnUiThread { SystemClock.sleep(900) } }.start(); if (at == 0L) SystemClock.sleep(40); web.finger(listOf(id), 0, 45); until(2000) { state().real("click") > 0 }; state().let { say("finger", "press, the app hangs $what", it.real("click") == 1 && it.real("contextmenu") == 0, "click ${it.real("click")} real, contextmenu ${it.real("contextmenu")}") } }
        fresh(); val ms = ArrayList<Long>(); for (i in 1..20) { val t = SystemClock.uptimeMillis(); tap("b"); if (until(1500) { state().real("click") == i }) ms += SystemClock.uptimeMillis() - t; SystemClock.sleep(330) }
        say("finger", "twenty presses", ms.size == 20, "${ms.size} of 20 arrived, each after ${if (ms.isEmpty()) "never" else ms.told()}")
    }

    private fun more() {
        windows.clear(); fresh(); tap("w"); until(1500) { windows.isNotEmpty() }; say("finger", "a page may open a window", windows.firstOrNull() == true, "asked by a person's finger: $windows, the page: ${state().opt("window")}")
        windows.clear(); fresh(); web.ask("$('w').click()"); until(800) { windows.isNotEmpty() }; say("script", "a page may open a window", windows.firstOrNull() == true, "asked by a person's finger: $windows, the page: ${state().opt("window")}")
        fresh(); web.finger(listOf(mid("b")), 0, 900); until(600) { state().real("contextmenu") > 0 }; state().let { say("finger", "long press", it.real("contextmenu") == 1, "contextmenu ${it.real("contextmenu")} real") }
        for (hangs in listOf(false, true)) { fresh(); val id = mid("b"); if (hangs) { Thread { runOnUiThread { SystemClock.sleep(900) } }.start(); SystemClock.sleep(40) }; web.finger(listOf(id), 0, 45, times = 2); until(2000) { state().real("dblclick") > 0 }; state().let { say("finger", if (hangs) "double, the app hangs" else "double", it.real("dblclick") == 1, "dblclick ${it.real("dblclick")} real, click ${it.real("click")}") } }
        fresh(); tap("c"); until(800) { state().real("change") > 0 }; state().let { say("finger", "tick", it.real("change") == 1 && json("({x:$('c').checked})").optBoolean("x"), "change ${it.real("change")} real") }
        val f = area("i"); val k = css(); fresh(); web.finger(listOf(f.left + 45 * k to f.top + 18 * k), 0, 45); until(1000) { state().has("frame") }; say("finger", "in a closed frame", state().opt("frame") == true, "the frame says: real ${state().opt("frame")}")
        fresh(); web.ask("try{$('i').contentDocument.querySelector('button').click()}catch(e){S.why.push(String(e.message).slice(0,80))}"); SystemClock.sleep(300); say("script", "in a closed frame", state().opt("frame") == true, "${state().opt("why")}")
    }

    private fun move() {
        // How many moves a page hears of depends on how many pictures its browser draws in this time; two on the way tell a drag from a jump.
        fresh(); web.finger(listOf(mid("milk"), mid("box")), 450, 80, 80); until(800) { state().has("dropped") }; state().let { say("finger", "drag", it.optString("dropped") == "in the box" && it.fake("pointermove") == 0 && it.optInt("trail") >= 2, "${it.opt("dropped")}, ${it.optInt("trail")} moves, pointermove ${it.real("pointermove")} real, pointercancel ${it.real("pointercancel")}") }
        val a = area("milk"); val z = area("box"); val k = css(); fun p(r: RectF) = "[${r.centerX() / k},${r.centerY() / k}]"
        fresh(); web.ask("pull('milk',[${p(a)},[${(a.centerX() + z.centerX()) / 2 / k},${a.centerY() / k}],${p(z)}])"); SystemClock.sleep(200); state().let { say("script", "drag", it.optString("dropped") == "in the box" && it.fake("pointermove") == 0, "${it.opt("dropped")}, pointermove ${it.real("pointermove")} real, ${it.fake("pointermove")} not, ${it.opt("why")}") }
        // Stop in the middle of it: the finger is taken away, and nothing is dropped.
        fresh(); val t = SystemClock.uptimeMillis(); val through = web.finger(listOf(mid("milk"), mid("box")), 600) { SystemClock.uptimeMillis() - t < 300 }; until(500) { state().real("pointercancel") > 0 }; state().let { say("finger", "stop in a drag", !through && it.real("pointercancel") == 1 && !it.has("dropped"), "pointercancel ${it.real("pointercancel")}, dropped: ${it.opt("dropped")}") }; web.ask("a=null;m.style.transform=''")
        val c = area("k"); val line = listOf(10 to 10, 200 to 20, 20 to 60, 200 to 70).map { (x, y) -> c.left + x * k to c.top + y * k }; val long = line.zipWithNext().sumOf { (a, b) -> Math.hypot((b.first - a.first).toDouble(), (b.second - a.second).toDouble()) } / k
        for (hangs in listOf(false, true)) { fresh(); if (hangs) Thread { SystemClock.sleep(250); runOnUiThread { SystemClock.sleep(300) } }.start(); web.finger(line, 700, 40, 40); until(1500) { state().real("pointerup") > 0 }; val drawn = state().optDouble("line", 0.0); say("finger", if (hangs) "line, the app hangs in the middle" else "line", Math.abs(drawn - long) < long * 0.05, "%.0f of %.0f points drawn, pointermove %d real".format(drawn, long, state().real("pointermove"))) }
        val x = web.width * 0.93f; fresh(); web.finger(listOf(x to web.height * 0.8f, x to web.height * 0.3f), 260); SystemClock.sleep(700); val y = json("({x:scrollY})").optDouble("x"); say("finger", "scroll", y > 100, "%.0f points down".format(y)); web.ask("scrollTo(0,0)"); SystemClock.sleep(200)
    }

    private fun write() {
        val texts = listOf("Latin" to "Rosa Lind, 12 Hill Road", "German" to "Größe: Äpfel, Öl, Straße", "Bengali" to "আমি বাংলায় লিখি, ধন্যবাদ", "emoji" to "Hi 👋🏽 family 👨‍👩‍👧 flag 🇧🇩 ok")
        for ((id, name) in listOf("n" to "field", "t" to "big field", "e" to "free text")) {
            web.ask("put('$id','')"); web.ask("document.activeElement.blur()"); tap(id); val focused = until(1500) { json("({x:document.activeElement.id})").optString("x") == id }; val ready = web.ready()
            for ((kind, t) in texts) {
                web.ask("put('$id','')"); SystemClock.sleep(80); fresh(); val from = SystemClock.uptimeMillis(); val sent = web.types(t); val there = until(1500) { value(id) == t }; val ms = SystemClock.uptimeMillis() - from; val s = state()
                say("keyboard", "$kind into a $name", focused && ready && sent && there && s.real("input") >= 1 && s.fake("input") == 0, "\"${value(id)}\" after $ms ms, input ${s.real("input")} real (${s.opt("kind")}), beforeinput ${s.real("beforeinput")}, keydown ${s.real("keydown")} ${if (!ready) "no connection" else ""}")
            }
            val one = web.types(" and"); val two = web.types(" more"); until(800) { value(id).endsWith("and more") }; say("keyboard", "goes on at the end of a $name", one && two && value(id) == texts.last().second + " and more", "\"${value(id)}\"")
            web.anew("Instead of it"); until(1000) { value(id) == "Instead of it" }; say("keyboard", "in place of what stood in a $name", value(id) == "Instead of it", "\"${value(id)}\"")
            web.ask("put('$id','')"); SystemClock.sleep(80); web.types("one two"); until(800) { value(id) == "one two" }; val held = web.write { it.setComposingRegion(4, 7) } == true; SystemClock.sleep(80); web.types(" three"); until(800) { value(id) == "one two three" }
            say("keyboard", "behind a word the phone's keyboard still holds, in a $name", held && value(id) == "one two three", "\"${value(id)}\"")
            web.write { it.setComposingRegion(8, 13) }; SystemClock.sleep(80); web.anew("Instead of it"); until(1000) { value(id) == "Instead of it" }; say("keyboard", "in place of everything, with such a word, in a $name", value(id) == "Instead of it", "\"${value(id)}\"")
            fresh(); web.ask("put('$id','${texts[2].second}')"); SystemClock.sleep(60); state().let { say("script", "Bengali into a $name", value(id) == texts[2].second && it.fake("input") == 0, "stands there: ${value(id) == texts[2].second}, input ${it.real("input")} real, ${it.fake("input")} not") }
        }
        web.ask("put('t','')"); tap("t"); until(800) { json("({x:document.activeElement.id})").optString("x") == "t" }; web.ready(); web.types("one\ntwo"); until(800) { value("t") == "one\ntwo" }; say("keyboard", "two lines", value("t") == "one\ntwo", "\"${value("t").replace("\n", "⏎")}\"")
        web.ask("put('n','abc')"); tap("n"); SystemClock.sleep(300); web.key(KeyEvent.KEYCODE_MOVE_END); SystemClock.sleep(60); web.key(KeyEvent.KEYCODE_DEL); until(800) { value("n") == "ab" }; say("keyboard", "delete", value("n") == "ab", "\"${value("n")}\"")
        fresh(); tap("z"); SystemClock.sleep(300); web.types("x"); web.key(KeyEvent.KEYCODE_ENTER); until(800) { state().has("sent") }; state().let { say("keyboard", "enter sends the form", it.optInt("sent") == 1 && it.real("keydown") >= 1, "sent ${it.opt("sent")}, the key \"${it.opt("key")}\"") }
        fun up() = window.decorView.rootWindowInsets?.isVisible(WindowInsets.Type.ime()) == true
        tap("n"); val came = until(2500) { up() }; web.keyboardAway(); val gone = until(2500) { !up() }; web.ask("put('n','')"); SystemClock.sleep(100); web.types("without"); until(800) { value("n") == "without" }; say("keyboard", "while none is to be seen", gone && value("n") == "without", "the phone's keyboard came: $came, went away: $gone, \"${value("n")}\"")
        for (id in listOf("p", "cc")) { tap(id); SystemClock.sleep(300); web.ready(); web.types("4242letmein"); web.keyboardAway(); SystemClock.sleep(300) }
        say("keyboard", "a password", value("p") == "4242letmein", "${value("p").length} letters")
    }

    private fun picture() {
        until(2500) { window.decorView.rootWindowInsets?.isVisible(WindowInsets.Type.ime()) != true }; web.ask("document.activeElement.blur()"); SystemClock.sleep(500)
        fun count(b: Bitmap, c: Int): Int { val l = IntArray(b.width * b.height); b.getPixels(l, 0, b.width, 0, 0, b.width, b.height); return l.count { x -> (0..2).all { Math.abs((x shr 8 * it and 255) - (c shr 8 * it and 255)) < 40 } } }
        val secret = listOf(area("p"), area("cc")); val k = css()
        for ((way, f) in listOf<Pair<String, () -> Bitmap?>>("picture" to { web.photo() }, "drawn" to { val b = Bitmap.createBitmap(web.width, web.height, Bitmap.Config.ARGB_8888); val l = java.util.concurrent.CountDownLatch(1); runOnUiThread { web.draw(Canvas(b)); l.countDown() }; l.await(); b })) {
            val t = SystemClock.uptimeMillis(); val b = f(); val ms = SystemClock.uptimeMillis() - t; if (b == null) { say(way, "of the page", false, "there is none"); continue }
            val before = count(b, 0xff00ff); val black = count(b, 0); File(filesDir, "$way-open.png").outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 90, it) }
            val m = b.copy(Bitmap.Config.ARGB_8888, true); Masks.paint(m, secret); val after = count(m, 0xff00ff); val more = count(m, 0) - black; File(filesDir, "$way.png").outputStream().use { m.compress(Bitmap.CompressFormat.PNG, 90, it) }
            val asked = secret.sumOf { ((it.width() + 6) * (it.height() + 6)).toDouble() }; val blue = count(b, 0x0000ff); val yellow = count(b, 0xffee00); val gl = count(b, 0x00ffff); val round = (80 * k * 80 * k).toInt()
            say(way, "of the page", yellow > round && blue > 200, "${b.width}x${b.height} in $ms ms, $yellow yellow, the drawn line $blue")
            // The emulator's engine now and then loses what was drawn in 3D; then it stands on no screen either, and the picture is compared with the screen below.
            if (json("({x:document.title})").optString("x") == "Probe") { val lost = json("({x:$('g').getContext('webgl').isContextLost()})").optBoolean("x"); say(way, "with a 3D canvas", gl > round * 0.8 || lost, "$gl of $round${if (lost) ", the engine lost it" else ""}") } else Log.i("SwoopDiveProbe", "this engine draws no 3D here")
            if (way == "picture") { // probe-web.sh takes the phone's own picture of the screen now and compares the two
                val raw = java.nio.ByteBuffer.allocate(b.byteCount); b.copyPixelsToBuffer(raw); File(filesDir, "picture.raw").writeBytes(raw.array()); val o = IntArray(2); web.getLocationOnScreen(o)
                Log.i("SwoopDiveProbe", "the page stands at ${o[0]} ${o[1]} ${b.width} ${b.height}"); SystemClock.sleep(9000)
            }
            say(way, "password and card are black", before > 1000 && after == 0 && more > asked * 0.9 && more < asked * 1.1, "$before points of the two fields before, $after after; $more points more are black, ${asked.toInt()} were meant")
        }
    }

    /** What may put something in front of the page comes last. */
    private fun last() {
        fresh(); web.finger(listOf(mid("h5"), mid("h5b")), 500, 900, 200); SystemClock.sleep(700); state().let { say("finger", "drag of the old kind", it.optString("old") == "dropped", "dragstart ${it.real("dragstart")} real, ${it.opt("old")}") }
        fresh(); tap("s"); val opens = until(1500) { !hasWindowFocus() }; say("finger", "a list to pick from", opens, "a window of the phone came: $opens"); fresh(); web.ask("$('s').value='L';$('s').dispatchEvent(new Event('change',{bubbles:true}))"); say("script", "a list to pick from", json("({x:$('s').value})").optString("x") == "L", "L is picked, change ${state().real("change")} real, ${state().fake("change")} not")
    }
}
