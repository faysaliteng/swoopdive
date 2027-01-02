package com.swoopdive.app.core

/** A piece of the screen, in the units the AI is told: those of the picture (see [Units]). */
data class Area(val l: Int, val t: Int, val r: Int, val b: Int) {
    val w get() = r - l
    val h get() = b - t
    val cx get() = (l + r) / 2
    val cy get() = (t + b) / 2
    val empty get() = w <= 0 || h <= 0
    fun has(x: Int, y: Int) = x in l until r && y in t until b
    fun cut(o: Area) = Area(maxOf(l, o.l), maxOf(t, o.t), minOf(r, o.r), minOf(b, o.b))
    fun size() = if (empty) 0L else w.toLong() * h
    fun grown(by: Int) = Area(l - by, t - by, r + by, b + by)
}

/** The picture is smaller than the screen; the AI reads and writes places in the picture's points only. */
class Units(val realW: Int, val realH: Int, longest: Int = 1400) {
    val scale = minOf(1.0, longest.toDouble() / maxOf(realW, realH))
    val w = Math.round(realW * scale).toInt()
    val h = Math.round(realH * scale).toInt()
    fun told(real: Int) = Math.round(real * scale).toInt()
    fun real(told: Int) = (told / scale).toFloat()
}

data class Range(val min: Float, val max: Float, val now: Float)

/** One node as the accessibility service gives it. */
data class Node(
    val id: Int,
    val parent: Int,
    val cls: String = "",
    val role: String = "",
    val text: String = "",
    val desc: String = "",
    val hint: String = "",
    val viewId: String = "",
    val area: Area,
    val clickable: Boolean = false,
    val longClickable: Boolean = false,
    val checkable: Boolean = false,
    val checked: Boolean = false,
    val editable: Boolean = false,
    val password: Boolean = false,
    val filled: Boolean = false,
    val focused: Boolean = false,
    val enabled: Boolean = true,
    val selected: Boolean = false,
    val heading: Boolean = false,
    val forward: Boolean = false,
    val backward: Boolean = false,
    val scrollable: Boolean = false,
    val range: Range? = null,
    val settable: Boolean = false,
    val state: String = "",
)

data class Window(
    val id: Int,
    val title: String,
    val pkg: String,
    val area: Area,
    val nodes: List<Node>,
    val active: Boolean = false,
    val system: Boolean = false,
    /** The class of the page in front, as the system names it. */
    val activity: String = "",
)

/** What the service read: windows from the top one down. The app's own windows and the keyboard are not among them. */
/** [shut]: the phone is unlocked, and Android shows nothing of what is in front to an app like this one. From Android 14 on its own questions are like that. */
/** [more]: what the AI is to know beside the page, in whole sentences. */
/** [web]: in front stands a web page that the shared reader has read; then it alone is the screen. */
data class Reading(val w: Int, val h: Int, val app: String, val windows: List<Window>, val locked: Boolean = false, val shut: Boolean = false, val web: WebPage? = null, val more: String = "")

enum class Kind(val word: String) {
    BUTTON("button"), LINK("link"), ENTRY("entry"), FIELD("text field"), PASSWORD("password field"), SWITCH("switch"), CHECK("check box"), RADIO("radio button"),
    SLIDER("slider"), TAB("tab"), PICK("list to pick from"), PROGRESS("progress"), IMAGE("picture"), TEXT("text")
}

/** One thing on the screen as the AI is told of it. */
data class Thing(
    val name: String,
    /** The other words that stand in the same row. */
    val more: String,
    val kind: Kind,
    val value: String,
    val on: Boolean?,
    val area: Area,
    val node: Int,
    val window: Int,
    val viewId: String,
    val enabled: Boolean = true,
    val selected: Boolean = false,
    val focused: Boolean = false,
    val range: Range? = null,
    val settable: Boolean = false,
    /** The part of the page it scrolls with: that node, or -1. */
    val holder: Int = -1,
) {
    val x get() = area.cx
    val y get() = area.cy
    val control get() = kind != Kind.TEXT && kind != Kind.IMAGE && kind != Kind.PROGRESS
    val field get() = kind == Kind.FIELD || kind == Kind.PASSWORD
    /** Everything it says about itself. */
    val words get() = listOf(name, more).filter { it.isNotEmpty() }.joinToString(" ")

    /** The line without its place. */
    val said: String = buildString {
        fun short(s: String) = s.replace(Regex("\\s*\\n\\s*"), " / ").let { if (it.length > 300) it.take(300) + "…" else it }
        if (kind == Kind.TEXT) append("text = \"").append(short(name)).append('"')
        else {
            if (name.isNotEmpty()) append('"').append(short(name)).append("\" ")
            append(kind.word)
            if (name.isEmpty()) append(if (viewId.isNotEmpty()) " without a name (the app calls it $viewId)" else " without a name")
            when (on) { true -> append(" on"); false -> append(" off"); null -> {} }
            if (value.isNotEmpty()) append(" = \"").append(short(value)).append('"')
            if (more.isNotEmpty()) append(" (").append(short(more)).append(')')
        }
        if (selected) append(", chosen"); if (!enabled) append(", greyed out"); if (focused) append(", the keyboard writes here")
    }
    val line get() = "$said $x,$y"
}

data class Scroller(val area: Area, val forward: Boolean, val backward: Boolean, val node: Int, val window: Int) { val upright get() = area.h >= area.w / 3 }

class Screen(val w: Int, val h: Int, val app: String, val pkg: String, val activity: String, val title: String, val things: List<Thing>, val scrollers: List<Scroller>, val locked: Boolean, val front: Window?, val shut: Boolean = false, /** What happened beside the page, in whole sentences. */ val more: String = "") {
    /** Do these words stand on the screen? */
    fun shows(words: String): Boolean { val n = Names.norm(words); return n.isNotEmpty() && (all.contains(n) || loose.contains(Names.loose(words)) && Names.loose(words).length > 2) }
    private val all by lazy { things.joinToString(" \u0001 ") { Names.norm(listOf(it.name, it.value, it.more, if (it.on == true) "on" else if (it.on == false) "off" else "").joinToString(" ")) + " \u0001 " + Names.norm(it.said).replace("\"", "") } + " \u0001 " + Names.norm(title) + " \u0001 " + Names.norm(app) + " \u0001 " + Names.norm(more) }
    private val loose by lazy { Names.loose(all) }
    /** What lies under a place: the smallest control there, else the smallest text. */
    fun at(x: Int, y: Int): Thing? = things.filter { it.area.has(x, y) }.let { l -> l.filter { it.control }.minByOrNull { it.area.size() } ?: l.minByOrNull { it.area.size() } }
    val focus get() = things.firstOrNull { it.focused && it.field }
    val main get() = scrollers.filter { it.forward || it.backward }.maxByOrNull { it.area.size() }
    /** The same page in the same state, for "did anything happen?". */
    val print by lazy { pkg + "|" + things.joinToString("\n") { it.line } }
}

object ScreenReader {
    private const val MOST = 260
    private fun simple(cls: String) = cls.substringAfterLast('.')

    fun read(r: Reading): Screen {
        if (r.web != null) return r.web.screen(r)
        val shown = visible(r.windows)
        val front = shown.firstOrNull { it.active && !it.system } ?: shown.firstOrNull { !it.system } ?: shown.firstOrNull()
        val things = ArrayList<Thing>(); val scrollers = ArrayList<Scroller>()
        for (w in shown) {
            val from = things.size; of(w, r, things, scrollers); val at = w.nodes.associateBy { it.id }
            for (i in from until things.size) { var n = at[at[things[i].node]?.parent]; while (n != null && !(n.scrollable && (n.forward || n.backward))) n = at[n.parent]; if (n != null) things[i] = things[i].copy(holder = n.id) }
        }
        return Screen(r.w, r.h, r.app, front?.pkg ?: "", front?.activity ?: "", front?.title ?: "", things.take(MOST), scrollers, r.locked, front, r.shut)
    }

    /**
     * Which windows count. What lies below the one that has the focus and is covered by it cannot be used now: the page behind a question.
     * A list that hangs open over the page (it has no focus) counts together with the page.
     */
    fun visible(windows: List<Window>): List<Window> {
        val at = windows.indexOfFirst { it.active }
        val out = ArrayList<Window>()
        for ((i, w) in windows.withIndex()) {
            if (w.area.empty || w.nodes.isEmpty() && !w.active) continue // of a password manager in front nothing is read but that it is there
            if (at in 0 until i && !w.area.cut(windows[at].area).empty) continue
            out.add(w)
        }
        return out
    }

    private fun control(n: Node) = n.clickable || n.checkable || n.editable || n.longClickable || (n.range != null && n.settable)

    private fun of(w: Window, r: Reading, out: MutableList<Thing>, scrollers: MutableList<Scroller>) {
        val whole = Area(0, 0, r.w, r.h); val nodes = w.nodes; val at = nodes.associateBy { it.id }
        val kids = nodes.groupBy { it.parent }
        fun below(n: Node, f: (Node) -> Boolean): Unit = kids[n.id].orEmpty().forEach { if (f(it)) below(it, f) }
        val used = HashSet<Int>()
        for (n in nodes) {
            val a = n.area.cut(whole)
            if (n.scrollable && !a.empty && (n.forward || n.backward)) scrollers.add(Scroller(a, n.forward, n.backward, n.id, w.id))
            if (a.w < 2 || a.h < 2 || n.id in used) continue
            val own = n.text.ifBlank { n.desc }.trim()
            if (control(n)) {
                val inner = ArrayList<Node>(); var switch: Node? = null; var holds = false
                below(n) { c ->
                    if (c.checkable && !c.clickable || c.checkable && simple(c.cls).contains("Switch") && c.text.isBlank() && c.desc.isBlank()) { switch = switch ?: c; used.add(c.id); false }
                    else if (control(c)) { holds = true; false } else { inner.add(c); true }
                }
                // A whole page that can be clicked is no control when it holds others, or nothing with a name.
                val big = a.size() > whole.size() * 0.6
                val words = inner.mapNotNull { c -> c.text.ifBlank { c.desc }.trim().ifEmpty { null } }.distinct()
                if (big && !n.editable && (holds || words.size > 6)) { continue }
                val name = when { n.editable || n.password -> fieldName(n, at, kids, words.firstOrNull { it != n.text.trim() } ?: ""); own.isNotEmpty() -> own; else -> words.firstOrNull() ?: "" }
                val more = (if (n.editable) emptyList() else words.filter { it != name && !own.contains(it) }).joinToString(" · ").let { if (n.state.isNotBlank() && n.range == null && !checks(n, switch)) listOf(it, n.state).filter(String::isNotEmpty).joinToString(" · ") else it }
                inner.forEach { used.add(it.id) }
                val c = switch ?: n
                val on = if (checks(n, switch)) c.checked else null; val k = kind(n, switch, words.size)
                // A list to pick from shows what is picked. Its name is what it says of itself, or the label beside it.
                val label = if (k != Kind.PICK) "" else n.desc.trim().ifEmpty { n.hint.trim() }.ifEmpty { beside(n, at, kids, 90) }.let { if (it == name && n.text.isBlank()) "" else it }
                if (label.isNotEmpty()) { val v = n.text.trim().ifEmpty { words.firstOrNull() ?: "" }; out.add(Thing(label, "", k, if (v == label) "" else v, null, a, n.id, w.id, called(n.viewId), n.enabled, n.selected)); continue }
                val value = when { n.password -> if (n.filled) "(filled in, not shown)" else ""; n.editable -> n.text.trim(); n.range != null -> n.state.ifBlank { number(n.range.now) + " of " + number(n.range.max) }; else -> "" }
                out.add(Thing(name, more, k, value, on, a, n.id, w.id, called(n.viewId), n.enabled, n.selected, n.focused && n.editable, n.range, n.settable))
            } else if (own.isNotEmpty()) {
                val k = when { simple(n.cls) == "ImageView" || n.role.contains("image", true) || n.role.contains("graphic", true) -> Kind.IMAGE; n.range != null -> Kind.PROGRESS; else -> Kind.TEXT }
                // The page's own title on its outermost node says nothing that the first line does not say.
                if (n.parent < 0 || kids[n.id] != null && a.size() > whole.size() * 0.6) continue
                out.add(Thing(own, "", k, "", null, a, n.id, w.id, called(n.viewId), selected = n.selected))
            }
        }
    }

    private fun checks(n: Node, switch: Node?) = switch != null || n.checkable
    private fun kind(n: Node, switch: Node?, words: Int): Kind {
        val c = simple((switch ?: n).cls); val role = n.role.lowercase()
        return when {
            n.password -> Kind.PASSWORD
            n.editable -> Kind.FIELD
            n.range != null && (n.settable || c.contains("SeekBar")) -> Kind.SLIDER
            c.contains("Radio") -> Kind.RADIO
            c.contains("CheckBox") || c.contains("CheckedText") -> Kind.CHECK
            c.contains("Switch") || c.contains("Toggle") || switch != null || n.checkable -> Kind.SWITCH
            role.contains("link") -> Kind.LINK
            role == "tab" || simple(n.cls).contains("Tab") -> Kind.TAB
            c.contains("Spinner") -> Kind.PICK
            c.contains("Button") || words <= 1 -> Kind.BUTTON
            else -> Kind.ENTRY
        }
    }
    /** The name of a field: what it says of itself, the label that stands in it, or the one it stands in or beside. */
    private fun fieldName(n: Node, at: Map<Int, Node>, kids: Map<Int, List<Node>>, inside: String): String {
        if (n.desc.isNotBlank()) return n.desc.trim(); if (n.hint.isNotBlank()) return n.hint.trim(); if (inside.isNotEmpty()) return inside
        val p = at[n.parent] ?: return ""; if (p.hint.isNotBlank()) return p.hint.trim()
        return beside(n, at, kids, Int.MAX_VALUE)
    }
    /** The words next to it, above or to the left, not further away than [most]. */
    private fun beside(n: Node, at: Map<Int, Node>, kids: Map<Int, List<Node>>, most: Int): String {
        val p = at[n.parent] ?: return ""; fun far(x: Node) = Math.abs(x.area.cy - n.area.cy) + Math.abs(x.area.l - n.area.l)
        return kids[p.id].orEmpty().filter { it.id != n.id && !control(it) && it.text.isNotBlank() && it.area.cy <= n.area.b }.minByOrNull { far(it) }?.takeIf { far(it) <= most }?.text?.trim() ?: ""
    }
    private fun number(f: Float) = if (f == Math.round(f).toFloat()) Math.round(f).toString() else String.format(java.util.Locale.ROOT, "%.2f", f)
    /** "com.app:id/fab_new_note" → "fab new note" */
    fun called(id: String) = id.substringAfterLast('/').replace(Regex("([a-z0-9])([A-Z])"), "$1 $2").replace(Regex("[_\\-.]+"), " ").trim().lowercase()
}

object Names {
    fun norm(s: String) = s.lowercase().replace(Regex("[\\u200b-\\u200f\\u202a-\\u202e\\u2060\\ufeff]"), "").replace('’', '\'').replace('‘', '\'').replace('“', '"').replace('”', '"').replace(Regex("[\\s\\u00a0\\u202f]+"), " ").replace(Regex("\\s*(?:…|\\.\\.\\.)$"), "").trim()
    /** Only letters and numbers, for a look that forgives a colon or a dash. */
    fun loose(s: String) = norm(s).replace(Regex("[^\\p{L}\\p{M}\\p{N}]+"), "")

    sealed interface Found { data class One(val thing: Thing) : Found; data class Many(val things: List<Thing>) : Found; data object None : Found }

    /** The thing of that name: first what bears exactly this name, then what begins with it or holds it as whole words. Controls come before texts. */
    fun find(s: Screen, name: String, field: Boolean = false, last: Boolean = true): Found {
        val n = norm(name); if (n.isEmpty()) return Found.None
        if (field) return findField(s, n)
        val all = s.things; val word = Regex("(?<![\\p{L}\\p{M}\\p{N}])" + Regex.escape(n) + "(?![\\p{L}\\p{M}\\p{N}])")
        val ways = ArrayList<(Thing) -> Boolean>()
        ways += { it.control && norm(it.name) == n }
        ways += { it.control && (norm(it.words) == n || ((it.field || it.kind == Kind.PICK) && norm(it.value) == n)) }
        ways += { !it.control && norm(it.name) == n }
        if (last) {
            ways += { it.control && norm(it.name).startsWith(n) && word.containsMatchIn(norm(it.name)) }
            ways += { it.control && word.containsMatchIn(norm(it.words)) }
            ways += { !it.control && word.containsMatchIn(norm(it.name)) }
            ways += { it.control && it.name.isEmpty() && it.viewId == n.replace('_', ' ') }
        }
        for (f in ways) { val hit = one(all.filter(f)); if (hit !is Found.None) return hit }
        return Found.None
    }
    /** What opens the list of that name: a control of that name, or the one that stands under this label or beside it. */
    fun findPick(s: Screen, name: String): Found {
        val f = find(s, name); val l = (f as? Found.One)?.thing ?: return f; if (l.control) return f
        val c = s.things.filter { it.control && it.window == l.window && (it.area.t >= l.area.cy - 4 && it.area.t - l.area.b < 60 && it.area.l < l.area.r && it.area.r > l.area.l || it.area.l >= l.area.cx && Math.abs(it.y - l.y) < 30) }
        return c.minByOrNull { Math.abs(it.area.t - l.area.b) + Math.abs(it.area.l - l.area.l) }?.let { Found.One(it) } ?: f
    }
    private fun findField(s: Screen, n: String): Found {
        val fields = s.things.filter { it.field }
        for (f in listOf<(Thing) -> Boolean>({ norm(it.name) == n }, { norm(it.value) == n }, { norm(it.name).startsWith(n) }, { norm(it.name).contains(n) }, { it.viewId == n })) { val hit = one(fields.filter(f)); if (hit !is Found.None) return hit }
        // The label stands above the field, or to its left.
        val label = s.things.filter { !it.field && (norm(it.name).trimEnd(':', '*', ' ') == n || norm(it.name) == n) }
        for (l in label) fields.filter { (it.area.t >= l.area.cy - 4 && it.area.t - l.area.b < 60 && it.area.l < l.area.r && it.area.r > l.area.l) || (it.area.l >= l.area.cx && Math.abs(it.y - l.y) < 30) }.minByOrNull { Math.abs(it.area.t - l.area.b) + Math.abs(it.area.l - l.area.l) }?.let { return Found.One(it) }
        return Found.None
    }
    private fun one(l: List<Thing>): Found {
        if (l.isEmpty()) return Found.None; if (l.size == 1) return Found.One(l[0])
        // A button and the row it stands in are one thing: the inner one is meant.
        val small = l.minByOrNull { it.area.size() }!!
        return if (l.all { it.area.has(small.x, small.y) }) Found.One(small) else Found.Many(l)
    }
}

/**
 * The screen as a text that goes on: the whole once, and from then on only what is different, as a blind person is told what happens.
 */
class ScreenTalk {
    private var n = 0
    private var known: List<Thing> = emptyList()
    private var head = ""
    /** Forget what was told, so that the next screen is told whole. */
    fun anew() { known = emptyList(); head = "" }

    var whole = false; private set
    fun tell(s: Screen): String {
        n++
        val now = headOf(s); val old = known; val changed = now.substringBefore('\n') != head.substringBefore('\n'); head = now; known = s.things
        val was = HashMap<Thing, Thing>(); val used = HashSet<Thing>(); val by = old.groupBy { it.kind to it.name }
        val pairs = s.things.flatMap { t -> by[t.kind to t.name].orEmpty().map { Triple(far(it, t), it, t) } }.sortedBy { it.first }
        for ((_, o, t) in pairs) if (t !in was && o !in used) { was[t] = o; used.add(o) }
        val fresh = s.things.filter { it !in was }; val gone = old.filter { it !in used }
        val other = s.things.filter { t -> was[t]?.let { it.said != t.said } == true }; val moved = s.things.filter { t -> was[t]?.let { it.said == t.said && far(it, t) > 6 } == true }
        val many = fresh.size + gone.size + other.size + moved.size
        whole = old.isEmpty() || changed || many > maxOf(6, s.things.size / 2)
        val tail = scrolls(s)
        if (whole) return "Screen $n, all of it.\n$now\n" + s.things.joinToString("\n") { it.line }.ifEmpty { "(Nothing here has words or a name. Write look for a picture.)" } + tail
        if (many == 0) return "Screen $n: nothing is different from screen ${n - 1}.$tail"
        val out = ArrayList<String>()
        fresh.forEach { out += "+ ${it.line}" }
        other.forEach { t -> val o = was[t]!!; out += "~ ${t.line} (before: ${o.said.removePrefix("\"${t.name}\" ")})" }
        moved.forEach { t -> val o = was[t]!!; out += "> ${t.line} (was at ${o.x},${o.y})" }
        gone.forEach { out += "- ${it.said} (was at ${it.x},${it.y})" }
        return "Screen $n, only what is different from screen ${n - 1}:\n" + out.joinToString("\n") + tail
    }
    private fun far(a: Thing, b: Thing) = maxOf(Math.abs(a.x - b.x), Math.abs(a.y - b.y))
    private fun headOf(s: Screen) = "App in front: ${s.app}" + (if (s.title.isNotBlank() && s.title != s.app) ", page \"${s.title}\"" else "") + ". The screen is ${s.w} wide and ${s.h} high." + (if (s.more.isNotEmpty()) " ${s.more}" else "")
    private fun scrolls(s: Screen): String { val m = s.main ?: return ""; return "\n(" + when { m.forward && m.backward -> "It goes on further ${if (m.upright) "down and up" else "to both sides"}"; m.forward -> "It goes on further ${if (m.upright) "down" else "to the right"}"; else -> "This is the end; it goes on further ${if (m.upright) "up" else "to the left"}" } + ".)" }
}
