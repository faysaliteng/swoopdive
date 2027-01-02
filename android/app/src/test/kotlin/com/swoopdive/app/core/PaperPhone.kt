package com.swoopdive.app.core

/** A page of the phone on paper: what stands there, and what a press on it does. */
class Page(val phone: PaperPhone, val t: Tree) {
    val press = HashMap<Int, () -> Unit>(); val write = HashMap<Int, (String) -> Unit>(); val keys = HashMap<Int, String>()
    fun text(s: String) { t.text(s) }
    fun button(s: String, on: Boolean = true, f: () -> Unit) { press[t.button(s, on = on)] = f }
    fun switch(s: String, on: Boolean, f: () -> Unit) { press[t.switchRow(s, "", on)] = f }
    fun field(hint: String, key: String, secret: Boolean = false) { val n = t.field(hint, phone.texts[key] ?: "", secret, phone.named == key); press[n] = { phone.focus(key) }; keys[n] = key; write[n] = { phone.texts[key] = it } }
    fun picture(s: String, area: Area) { t.node("android.widget.ImageView", area = area) { it.copy(desc = s) } }
    /** Rows of which a window shows only some. */
    fun list(rows: List<String>, seen: Int, f: (String) -> Unit) {
        val box = t.node(area = Area(0, 300, t.w, t.h - 20)) { it.copy(scrollable = true, forward = phone.liar || phone.top + seen < rows.size, backward = phone.top > 0 && !phone.liar) }; phone.rows = rows.size - seen
        rows.drop(phone.top).take(seen).forEachIndexed { i, r -> press[t.button(r, Area(20, 310 + i * 60, t.w - 20, 360 + i * 60), parent = box)] = { f(r) } }
    }
}

/** A phone made of paper: it has a few apps, and does what the hands do to it. */
class PaperPhone(private val apps: Map<String, Pair<String, Page.() -> Unit>>) : Hands {
    val texts = HashMap<String, String>(); var focus: String? = null; var top = 0; var rows = 0
    var app = "home"; var locked = false
    /** What was done, in order. */
    val did = ArrayList<String>()
    /** Places that take a pull for themselves, like a map. */
    var keeps: (Pt) -> Boolean = { false }; var kept = 0
    /** After so many looks at the screen a text that was written stands there, as in some browsers. */
    var lag = 0; private var wait = 0; private val late = ArrayList<() -> Unit>()
    /** So many looks long the phone still names the field that had the keyboard before. */
    var slowFocus = 0; private var before: String? = null; private var turns = 0
    val named: String? get() = if (turns > 0) before else focus
    var onPath: (Pt, Pt) -> Unit = { _, _ -> }
    /** The app always says that it goes on further down and never up, whatever is so. */
    var liar = false
    override var topLoads = false
    /** Says yes when Android asks it to move on, and stays where it is. */
    var stiff = false
    var pictures = 0; var onRead: () -> Unit = {}
    private var page: Page? = null; private var read: Reading? = null
    fun focus(key: String) { before = focus; turns = if (focus == null || focus == key) 0 else slowFocus; focus = key }
    fun go(name: String) { app = name; focus = null; top = 0 }

    override fun read(): Reading {
        onRead(); if (turns > 0) turns--; if (wait > 0 && --wait == 0) { late.forEach { it() }; late.clear() }; val p = Page(this, Tree(630, 1400)); val a = apps[app]; if (a == null) p.text("Home screen") else a.second(p); page = p
        return Reading(630, 1400, app, if (locked) emptyList() else listOf(p.t.window(a?.first ?: "com.example.home")), locked).also { read = it }
    }
    override fun calm(mostMs: Int) {}
    override fun picture(around: Pt?): Picture? { pictures++; return drawn() }
    /** The page as a real picture, for an AI that looks at it. */
    private fun drawn(): Picture {
        val i = java.awt.image.BufferedImage(630, 1400, java.awt.image.BufferedImage.TYPE_INT_RGB); val g = i.createGraphics(); g.color = java.awt.Color.WHITE; g.fillRect(0, 0, 630, 1400); g.font = java.awt.Font("SansSerif", java.awt.Font.PLAIN, 20)
        for (n in page?.t?.nodes.orEmpty().drop(1)) { g.color = java.awt.Color.DARK_GRAY; if (n.clickable) g.drawRect(n.area.l, n.area.t, n.area.w, n.area.h); g.drawString(n.text.ifEmpty { n.hint }, n.area.l + 8, n.area.cy + 7) }
        val o = java.io.ByteArrayOutputStream(); javax.imageio.ImageIO.write(i, "jpg", o); return Picture(java.util.Base64.getEncoder().encodeToString(o.toByteArray()), 630, 1400)
    }
    override fun open(app: String): String? { val n = apps.keys.firstOrNull { it.equals(app, true) } ?: return "no app here is called \"$app\"; there are: ${apps.keys.sorted().joinToString(", ")}"; did += "open $n"; go(n); return null }
    override fun point(x: Int, y: Int) {}
    private fun under(x: Int, y: Int) = page!!.t.nodes.filter { it.clickable && it.area.has(x, y) }.minByOrNull { it.area.size() }
    override fun tap(x: Int, y: Int, holdMs: Int, times: Int): Boolean { val n = under(x, y); did += "tap ${n?.let { a -> a.text.ifEmpty { a.hint.ifEmpty { page!!.t.nodes.firstOrNull { it.parent == a.id && it.text.isNotEmpty() }?.text } } }}"; n?.let { page!!.press[it.id]?.invoke() }; return true }
    override fun path(points: List<Pt>, ms: Int, holdMs: Int, restMs: Int): Boolean { did += "path ${points.first()} ${points.last()}"; if (keeps(points.first())) { kept++; return true }; onPath(points.first(), points.last()); val up = points.first().y - points.last().y; if (up > 100) top = minOf(maxOf(0, rows), top + 6); if (up < -100) top = maxOf(0, top - 6); return true }
    /** Asked itself, the field knows at once that it has the keyboard. */
    var honest = false
    override fun typesInto(t: Thing) = honest && focus != null && page!!.keys[t.node] == focus
    override fun textOf(t: Thing) = if (honest) page!!.keys[t.node]?.let { texts[it] ?: "" } else null
    override fun replace(text: String): Boolean { val f = focus ?: return false; did += "replace"; texts[f] = text; return true }
    override fun roll(s: Scroller, way: Way): Boolean { did += "roll $way"; if (!stiff) top = if (way == Way.DOWN) minOf(maxOf(0, rows), top + 6) else maxOf(0, top - 6); return true }
    override fun setText(t: Thing, text: String): Boolean { did += "write ${t.name}"; val w = page!!.write[t.node] ?: return false; if (lag == 0) w(text) else { late += { w(text) }; wait = lag }; return true }
    override fun insert(text: String): Boolean { val f = focus ?: return false; did += "insert"; texts[f] = (texts[f] ?: "") + text; return true }
    override fun press(key: Key): Boolean { did += "key $key"; if (key == Key.HOME) go("home"); return key != Key.ENTER || focus != null }
    override fun setTo(t: Thing, value: Float) = false
}

/** An AI that reads its answers from a list, letter by letter. */
class ScriptAi(private vararg val answers: String, private val pause: Long = 0) : Ai {
    val asked = ArrayList<String>(); @Volatile var stopped = false; override val blind = false
    override fun ready() { stopped = false }
    override fun stop() { stopped = true }
    override fun ask(talk: Talk, onText: (String) -> Unit): String {
        val n = asked.size; asked += talk.turns.last().text(); val a = answers.getOrElse(n) { "stop The script is at its end." }; val out = StringBuilder()
        for (l in a.split("\n")) { if (stopped) return out.toString(); out.append(l).append("\n"); onText(l + "\n"); if (pause > 0) Thread.sleep(pause) }
        return out.toString()
    }
}

/** What only the version has that works in every app. The one for Google Play skips it; what holds there instead stands in src/testPlay. */
fun onlyFull() = org.junit.Assume.assumeTrue("only in the full version", com.swoopdive.app.BuildConfig.FLAVOR == "full")
