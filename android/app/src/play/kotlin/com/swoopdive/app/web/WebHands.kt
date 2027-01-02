package com.swoopdive.app.web

import android.graphics.Bitmap
import android.graphics.RectF
import android.os.SystemClock
import android.util.Base64
import android.view.KeyEvent
import com.swoopdive.app.core.*
import com.swoopdive.app.phone.Desk
import com.swoopdive.app.phone.Dot
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.net.InetAddress
import java.net.UnknownHostException

/**
 * The hands of a job in the app's own browser. They press with a real finger and write on the real keyboard's road; only what these cannot do is done by script: an entry of a list
 * is picked, a part of the page is moved on, a text is put in that the field did not take. Everything here runs on the job's own thread.
 */
class WebHands(private val r: Room, private val pointer: Dot, private val rules: Rules, private val control: Control) : Hands {
    private val web get() = r.web; private val js get() = r.js
    private var units = Units(1080, 2000); private val whole get() = Area(0, 0, units.w, units.h)
    /** The last looks, the newest first: a step may still hold a thing from the look before. */
    private val looks = ArrayDeque<WebPage>()
    /** The list that is open now. A browser opens it in a window of the phone, where no page is; here it stands in place of the page until an entry is chosen or Back is pressed. */
    private var list: Choice? = null
    private class Choice(val of: WebPage.Ref, val all: List<String>) { /** A long one is told in pieces. */ var from = 0; val piece get() = all.subList(from, minOf(from + PIECE, all.size)) }

    /** For the test build: what each part of a step takes. */
    private inline fun <T> timed(what: String, f: () -> T): T { val w = Desk.watch ?: return f(); val t = SystemClock.uptimeMillis(); try { return f() } finally { w.part(what, SystemClock.uptimeMillis() - t) } }
    private fun ask(s: String) = web.ask(s) { control.check() }
    /** The page's own question, which stands over it and holds it up until it is answered; and the one that was there at the last look. */
    private val card get() = r.card?.takeIf { it.page }; private var over: Card? = null
    /** Right before it is touched: is it what the AI was told of? */
    private fun asks(): Card? { val c = card; if (c !== over) throw Fail(if (c != null) "the page asks something now: look again" else "the question is not there any more: look again"); return c }
    /** What only the person allows, like a file that is saved on the phone. It is asked like every other question, also in Auto, and what they say instead the AI hears. */
    private fun allow(w: Room.Want) {
        var yes = false; var a: Reply? = null
        web.does { r.lift() }; if (r.want !== w) return // they have answered it meanwhile
        try { a = control.ask(Question(Verdict.Why.ALLOW, w.text, "")); yes = a == Reply.Yes } finally { web.does { r.decide(w, yes) } }
        (a as? Reply.Words)?.let { r.news = "The person was asked: “${w.text}” They say: ${it.words}"; r.refused = r.news }
    }

    override val refused get() = r.refused
    override fun read(): Reading = timed("read") {
        control.check(); r.want?.let { allow(it) }; if (web.width > 0 && web.height > 0) units = Units(web.width, web.height)
        val p = list?.takeIf { card == null }?.let { over = null; page(it) } ?: page(); looks.addFirst(p); while (looks.size > 8) looks.removeLast()
        Reading(units.w, units.h, p.host.ifEmpty { "SwoopDive's browser" }, emptyList(), web = p, more = r.news)
    }
    private fun page(): WebPage {
        for (i in 1..3) {
            val host = r.host; if (host != null && rules.manager(host) != null) return said("", host) // it is not even looked at
            val c = card; over = c; if (c != null) return page(c)
            if (host == null) return said(if (r.failed == null) "No page is open yet." else "The page could not be opened: ${r.failed}", "")
            r.failed?.let { return said("This page could not be opened: $it", host) }
            val p = WebPage.of(ask(js.read()), whole)
            // A page can say of itself what it likes; whose it is the browser knows. In the moment of a change the two differ, and then it is read again.
            if (p != null && p.host == r.host) return p
            control.nap(150)
        }
        return said("This page does not answer at the moment.", r.host ?: "")
    }
    private fun page(c: Card): WebPage {
        val end = SystemClock.uptimeMillis() + 600; while (!c.stands && SystemClock.uptimeMillis() < end) control.nap(20) // it has only just come
        return card(r.host ?: "", units.w, units.h, web.does { c.parts(this) }.orEmpty().map { (k, n, a) -> Triple(k, n, Area(units.told(a.left), units.told(a.top), units.told(a.right), units.told(a.bottom))) }, web.does { c.field?.text?.toString() } ?: "")
    }
    private fun written(host: String, title: String, nodes: JSONArray): WebPage = paper(host, title, units.w, units.h, nodes)
    /** A sentence in place of a page. */
    private fun said(t: String, host: String) = written(host, "", JSONArray().apply { if (t.isNotEmpty()) put(node(0, -1, "text", t, Area(0, 0, units.w, 40))) })
    private fun page(c: Choice) = written(r.host ?: "", "", JSONArray().apply {
        val high = units.h.toDouble() / (c.piece.size + 1)
        put(node(0, -1, "part", "", whole).put("scroll", JSONObject().put("x", 0).put("mostX", 0).put("y", c.from).put("mostY", maxOf(0, c.all.size - PIECE))))
        put(node(1, 0, "heading", "The list “${c.of.name}” is open: choose an entry, or back", Area(0, 0, units.w, high.toInt().coerceAtLeast(1))))
        c.piece.forEachIndexed { i, t -> put(node(i + 2, 0, "entry", t, Area(0, ((i + 1) * high).toInt(), units.w, ((i + 2) * high).toInt()))) }
    })

    /** Until the page stands still. While a new page is on its way, the old one is not looked at once more. */
    override fun calm(mostMs: Int) = timed("calm") {
        val from = SystemClock.uptimeMillis()
        while (true) {
            if (card != null || r.want != null) return@timed // the page waits for an answer
            val now = SystemClock.uptimeMillis(); val goes = r.goes
            if (goes == 0L || now - goes > COMES) { if (now - from >= mostMs || now - web.changedAt >= 110 && now - from >= 60) return@timed }
            control.nap(30)
        }
    }

    private fun dp(a: Area): RectF = RectF(units.real(a.l), units.real(a.t), units.real(a.r), units.real(a.b))
    override fun picture(around: Pt?): Picture? {
        // Black is what was to be so before the picture and after it: a page can open something in between.
        if (list != null || card != null) return null; val one = page().black ?: return null; val b = without { web.photo() } ?: return null; val two = page().black ?: return null.also { b.recycle() }
        Masks.paint(b, (one + two).map { dp(it) })
        val out = if (around == null) Bitmap.createScaledBitmap(b, units.w, units.h, true) else {
            val w = b.width / 2; val h = b.height / 4; val x = (units.real(around.x) - w / 2).toInt().coerceIn(0, b.width - w); val y = (units.real(around.y) - h / 2).toInt().coerceIn(0, b.height - h)
            Bitmap.createScaledBitmap(Bitmap.createBitmap(b, x, y, w, h), w * 3 / 2, h * 3 / 2, true)
        }
        val j = ByteArrayOutputStream(); out.compress(Bitmap.CompressFormat.JPEG, 78, j); val p = Picture(Base64.encodeToString(j.toByteArray(), Base64.NO_WRAP), out.width, out.height)
        Desk.watch?.picture(j.toByteArray()); if (out !== b) out.recycle(); b.recycle(); return p
    }
    /** The bar and the pointer are on no picture. */
    private fun <T> without(f: () -> T): T { pointer.hide(true); r.bar.hide(true); SystemClock.sleep(90); try { return f() } finally { pointer.hide(false); r.bar.hide(false) } }

    override fun open(app: String): String? {
        if (Names.norm(app).removePrefix("the ").removePrefix("web ") in setOf("browser", "internet", "swoopdive")) return null // it is here already
        val a = Address.read(app); if (a.url == null) return a.why
        if (a.url.startsWith("https:") && leadsHome(a.host.substringBefore(':'))) return "this name leads into the person's own network, and SwoopDive does not go there"
        list = null; web.does { r.open(a) }; return null
    }
    /** Asked of the network, as the browser does it right after; whoever does not answer soon is left to the browser. */
    private fun leadsHome(name: String): Boolean {
        var home = false; val t = Thread({ home = try { InetAddress.getAllByName(name).any { Address.home(it) } } catch (_: UnknownHostException) { false } }, "swoopdive-name").apply { isDaemon = true; start() }
        val end = SystemClock.uptimeMillis() + 1500; while (t.isAlive && SystemClock.uptimeMillis() < end) control.nap(10); return home
    }

    /** The place on the whole screen, for the pointer and the bar. */
    private fun shown(x: Float, y: Float): Pair<Float, Float> { val o = IntArray(2); web.getLocationOnScreen(o); return x + o[0] to y + o[1] }
    private fun show(x: Float, y: Float) { val (a, b) = shown(x, y); r.bar.leave(listOf(b)); timed("point") { pointer.go(a, b) }; control.check() }
    override fun point(x: Int, y: Int) { if (list == null) show(units.real(x), units.real(y)) }

    private fun ref(t: Thing): WebPage.Ref? = looks.firstOrNull { p -> p.things.any { it === t } }?.refs?.get(t.node)
    private fun under(x: Int, y: Int): Thing? = looks.firstOrNull()?.screen(Reading(units.w, units.h, "", emptyList()))?.at(x, y)
    /** Where this thing is now: the page may have moved since the look. What is there no longer, or has become another one, is not pressed. */
    private fun now(f: WebPage.Ref, early: Web.Asked): Pt = timed("place") {
        // Asked while the pointer was on its way. It counts when the page has not been drawn anew since; else it is asked once more.
        val first = early.wait { control.check() }; val a = if (first != null && web.changedAt < early.at) first else ask(js.place(f)); looks.first().now(a, f) ?: throw Fail(WebScript.why(WebScript.answer(a)) ?: "something lies over it, or another thing stands there now: look again")
    }

    override fun tap(x: Int, y: Int, holdMs: Int, times: Int): Boolean {
        asks()?.let { return answer(it, x, y) }; list?.let { return choose(it, y) }
        val t = under(x, y); val f = t?.let { ref(it) }; var at = units.real(x) to units.real(y)
        if (t != null) looks.first().refuses(t.node)?.let { throw Fail(it) }
        val early = f?.let { web.asks(js.place(it)) }; show(at.first, at.second)
        if (f != null) {
            val p = now(f, early!!); if (p != f.at) { at = units.real(x + p.x - f.at.x) to units.real(y + p.y - f.at.y); show(at.first, at.second) }
            if (f.formed) return true // a tap would open a window of the phone over the page; it is written without one
            if (f.kind == "pick" && holdMs == 0) { val all = WebScript.options(ask(js.field(f))); if (all.isEmpty()) throw Fail("this list is empty"); list = Choice(f, all); return true }
        }
        pointer.press(true)
        val ok = timed("press") { web.finger(listOf(at), 0, if (holdMs > 0) holdMs.toLong() else 45, times = times) { !control.isStopped } }
        pointer.press(false); if (t?.field == true) web.keyboardAway(); control.check(); return ok
    }
    /** The pointer goes onto the card, and it is answered. */
    private fun answer(c: Card, x: Int, y: Int): Boolean {
        val t = under(x, y); show(units.real(x), units.real(y)); pointer.press(true); SystemClock.sleep(60); pointer.press(false); control.check()
        if (t?.kind == Kind.BUTTON) web.does { r.drop(t.name == c.yes, c) }; over = null; return true
    }
    private fun choose(c: Choice, y: Int): Boolean {
        val i = ((y + 0.5) * (c.piece.size + 1) / units.h).toInt() - 1; val v = c.piece.getOrNull(i) ?: return true; list = null
        val a = WebScript.answer(ask(js.pick(c.of, v))); if (a == null && card != null) return true; WebScript.why(a)?.let { throw Fail(it) }; return true
    }

    override fun path(points: List<Pt>, ms: Int, holdMs: Int, restMs: Int): Boolean {
        if (asks() != null) return false; list?.let { it.from = (it.from + if (points.last().y < points[0].y) PIECE else -PIECE).coerceIn(0, maxOf(0, it.all.size - PIECE)); return true }
        val line = points.map { units.real(it.x) to units.real(it.y) }; val seen = line.map { shown(it.first, it.second) }; under(points[0].x, points[0].y)?.let { if (looks.first().refuses(it.node) != null) return false }
        r.bar.leave(seen.map { it.second }); timed("point") { pointer.go(seen[0].first, seen[0].second) }; control.check(); pointer.press(true); pointer.follow(seen, ms.toLong())
        val ok = web.finger(line, ms.toLong().coerceAtLeast(20), holdMs.toLong(), restMs.toLong()) { !control.isStopped }
        pointer.press(false); control.check(); return ok
    }

    // --- The keyboard

    private fun field(t: Thing) = ref(t)?.let { WebScript.answer(ask(js.field(it))) }?.takeIf { it.optBoolean("ok") }
    override fun typesInto(t: Thing): Boolean = timed("ask") { asks() != null || ref(t)?.formed == true || field(t)?.optBoolean("focused") == true }
    override fun textOf(t: Thing): String? = timed("ask") { if (asks() != null) written() else field(t)?.takeIf { it.has("value") }?.optString("value") }
    /** The field that was written into last, for the second way. */
    private var into: WebPage.Ref? = null
    private fun written(): String? = web.does { over?.field?.text?.toString() }
    private fun write(t: String): Boolean = web.does { over?.field?.let { it.setText(t); it.setSelection(it.length()); true } } == true
    private fun <T> writing(f: () -> T): T { pointer.writes(true); try { return f() } finally { pointer.writes(false); web.keyboardAway() } }
    override fun setText(t: Thing, text: String): Boolean { into = ref(t); show(units.real(t.x), units.real(t.y)); if (asks() != null) return write(text); return timed("write") { writing { if (into?.formed == true) script(text) else web.ready() && web.anew(text) } } }
    private fun script(text: String): Boolean { val a = WebScript.answer(ask(js.write(into!!, text))); if (a?.optString("why") == "form") throw Fail(WebScript.why(a)!!); return a != null && (a.optBoolean("ok") || a.optString("why") == "kept") }
    /** The second way: by script, where the keyboard did not get through. Never into a field for a password; there it is the keyboard once more. */
    override fun replace(text: String): Boolean = if (asks() != null) write(text) else timed("replace") { writing { val f = into; if (f == null || f.kind == "secret") web.ready() && web.anew(text) else script(text) } }
    override fun insert(text: String): Boolean = if (asks() != null) write(written().orEmpty() + text) else writing { web.ready() && web.types(text) }

    override fun roll(s: Scroller, way: Way): Boolean = list == null && card == null && looks.firstOrNull()?.refs?.get(s.node)?.let { WebScript.answer(ask(js.roll(it, way.name.lowercase())))?.optBoolean("ok") } == true
    override fun press(key: Key): Boolean = when (key) {
        Key.BACK -> if (list != null && card == null) { list = null; true } else web.does { r.back() } == true
        Key.ENTER, Key.DELETE, Key.SELECT_ALL, Key.COPY, Key.CUT, Key.PASTE -> if (card != null) false else keys(key) // a question is answered by its buttons
        else -> false // what belongs to the whole phone is not here
    }
    private fun keys(key: Key): Boolean = when (key) {
        Key.ENTER -> writing { web.ready(300) && web.key(KeyEvent.KEYCODE_ENTER) }
        Key.DELETE -> writing { web.ready(300) && web.key(KeyEvent.KEYCODE_DEL) }
        Key.SELECT_ALL -> web.ready(300) && web.selectAll()
        Key.COPY -> web.ready(300) && web.menu(android.R.id.copy); Key.CUT -> web.ready(300) && web.menu(android.R.id.cut); Key.PASTE -> web.ready(300) && web.menu(android.R.id.paste)
        else -> false
    }
    override fun setTo(t: Thing, value: Float): Boolean = false // pressed at its place, like a person does it

    override fun did(line: String, ms: Long) { Desk.watch?.did(line, ms) }

    companion object {
        private const val COMES = 10_000L; private const val PIECE = 250
        private fun paper(host: String, title: String, w: Int, h: Int, nodes: JSONArray, vararg marks: String): WebPage = WebPage.of(JSONObject.quote(JSONObject().put("v", 1).put("ok", true).put("host", host).put("title", title).put("w", w).put("h", h).put("black", "all").put("marks", JSONArray(marks.toList())).put("nodes", nodes).toString()), Area(0, 0, w, h))!!
        private fun node(id: Int, up: Int, kind: String, name: String, a: Area) = JSONObject().put("id", id).put("up", up).put("kind", kind).put("name", name).put("l", a.l).put("t", a.t).put("r", a.r).put("b", a.b)
        /** The page's own question in place of the page. [parts]: what stands on it, the question first and then the button that says yes. */
        fun card(host: String, w: Int, h: Int, parts: List<Triple<String, String, Area>>, value: String = "") = paper(host, "", w, h, JSONArray().apply { parts.forEachIndexed { i, (k, n, a) -> put(node(i, -1, k, n, a).apply { if (k == "field") put("value", value).put("focused", true) }) } }, Rules.ASKS)
    }
}
