package com.swoopdive.app.core

/**
 * What the hands shall do, as plain lines: one action per line, carried out as soon as the line ends.
 * It is the language of SwoopDive on the computer (src/hand-lines.js), cut to what a phone has.
 */

/** Where a step goes: a name on the screen, a place, or a place beside a name. */
sealed interface Aim {
    data class Name(val name: String) : Aim
    /** [says]: what the AI believes to stand there, so that the rules can read it too. */
    data class Place(val x: Int, val y: Int, val says: String = "") : Aim
    data class Beside(val name: String, val dx: Int, val dy: Int) : Aim
}

enum class Way { UP, DOWN, LEFT, RIGHT }
enum class Key { BACK, HOME, RECENTS, ENTER, DELETE, NOTIFICATIONS, QUICK_SETTINGS, SELECT_ALL, COPY, CUT, PASTE }

sealed interface Step {
    data class Open(val app: String) : Step
    /** [list]: a list is to open, so a label means the list beside it. */
    data class Click(val aim: Aim, val times: Int = 1, val holdMs: Int = 0, val list: Boolean = false) : Step
    data class Turn(val name: String, val on: Boolean) : Step
    data class Fill(val aim: Aim, val text: String) : Step
    data class SetTo(val aim: Aim, val value: Double, val percent: Boolean) : Step
    data class Type(val text: String) : Step
    data class Press(val key: Key, val times: Int = 1) : Step
    /** [screens]: how many screens, 1 is about one. */
    data class Scroll(val way: Way, val screens: Double, val at: Aim.Place? = null) : Step
    /** [holdMs]: the finger rests at the beginning, to pick something up; [restMs]: and at the end, before it lets go. */
    data class Drag(val from: Aim, val to: Aim, val holdMs: Int = 0, val restMs: Int = 0, val ms: Int = 600) : Step
    data class Stroke(val points: List<Aim.Place>, val ms: Int = 0) : Step
    /** [text] null: only [ms] pass, or, when [exact] is not set, until the screen is calm. */
    data class Wait(val text: String?, val gone: Boolean = false, val ms: Int, val exact: Boolean = false) : Step
    data class Look(val at: Aim.Place? = null) : Step
}

data class Cond(val kind: Kind, val words: String) { enum class Kind { IF, UNLESS, UNTIL } }

/** The end of a job: done, or it cannot be done. [proof]: words that stand on the screen then. [say]: what the person is told. */
data class End(val done: Boolean, val proof: String, var say: String)

data class Line(
    val raw: String,
    val steps: List<Step> = emptyList(),
    val cond: Cond? = null,
    val note: String? = null,
    val tell: String? = null,
    val yours: String? = null,
    val end: End? = null,
    /** About SwoopDive itself: a setting, something to remember or to forget, a skill to read. */
    val own: Pair<String, String>? = null,
) {
    val nothing get() = steps.isEmpty() && note == null && tell == null && yours == null && end == null && own == null
}

object LineParser {
    private const val NUM = "(-?\\d+(?:\\.\\d+)?)"
    private val AT = Regex("^$NUM[ ,;]+$NUM$")
    private val I = RegexOption.IGNORE_CASE

    /** \n, \t and \\ as they are meant; anything else stays as it is written. */
    fun signs(t: String): String = Regex("\\\\([nrt\\\\])").replace(t) { when (it.groupValues[1]) { "n", "r" -> "\n"; "t" -> "\t"; else -> "\\" } }

    private val PAIRS = mapOf('"' to '"', '\'' to '\'', '“' to '”', '‘' to '’', '`' to '`', '«' to '»')
    /** Without the quotation marks around it. */
    fun bare(t: String): String {
        val s = t.trim()
        if (s.length < 2 || PAIRS[s.first()] != s.last()) return s
        val inner = s.substring(1, s.length - 1)
        return if (inner.contains(s.first())) s else inner.trim()
    }
    private fun plainQuotes(v: String): String { val s = v.trim(); return if (s.length > 1 && s.first() == '"' && s.last() == '"' && s.count { it == '"' } == 2) s.substring(1, s.length - 1) else v }

    private fun place(t: String): Aim.Place? = AT.find(t.trim())?.let { Aim.Place(it.groupValues[1].toDouble().toInt(), it.groupValues[2].toDouble().toInt()) }

    fun aim(t: String): Aim? {
        val s = bare(t)
        if (s.isEmpty()) return null
        place(s)?.let { return it }
        place(s.replace(Regex("^at\\s+(?=[-(\\d])", I), "").replace(Regex("^(?:\\((.*)\\)|\\[(.*)\\])$"), "$1$2"))?.let { return it }
        Regex("^(.+?)\\s+\\+(-?\\d{1,4})\\s+\\+?(-?\\d{1,4})$").find(s)?.let { return Aim.Beside(bare(it.groupValues[1]), it.groupValues[2].toInt(), it.groupValues[3].toInt()) }
        Regex("^(.+?)\\s+(-\\d{1,4})\\s+\\+?(-?\\d{1,4})$").find(s)?.let { return Aim.Beside(bare(it.groupValues[1]), it.groupValues[2].toInt(), it.groupValues[3].toInt()) }
        val both = Regex("^(.+?)\\s+(?:at\\s+)?$NUM\\s*,\\s*$NUM$", I).find(s) ?: Regex("^(.+?)\\s+(?:at\\s+)?\\(\\s*$NUM\\s*[ ,]\\s*$NUM\\s*\\)$", I).find(s) ?: Regex("^(.+?)\\s+at\\s+(-?\\d{2,4})\\s+(-?\\d{1,4})$", I).find(s)
        if (both != null) return Aim.Place(both.groupValues[2].toDouble().toInt(), both.groupValues[3].toDouble().toInt(), bare(both.groupValues[1]))
        return Aim.Name(s)
    }

    /** "Name = value", also "Name: value". */
    private fun pair(rest: String): Pair<String, String>? {
        var i = Regex("\\s=(?:\\s|$)").find(rest)?.range?.first ?: -1
        if (i < 0) i = rest.indexOf('=')
        if (i < 0) i = Regex(":\\s").find(rest)?.range?.first ?: -1
        if (i < 0) return null
        var j = i; while (j < rest.length && rest[j] != '=' && rest[j] != ':') j++
        val a = bare(rest.substring(0, j)); if (a.isEmpty()) return null
        return a to rest.substring(j + 1).removePrefix(" ")
    }
    private fun inMs(n: String, unit: String?): Int = (n.toDouble() * if (unit != null && unit.startsWith("s", true)) 1000 else 1).toInt()

    private val KEYS = mapOf(
        "back" to Key.BACK, "escape" to Key.BACK, "esc" to Key.BACK, "home" to Key.HOME, "recents" to Key.RECENTS, "overview" to Key.RECENTS, "recent apps" to Key.RECENTS,
        "enter" to Key.ENTER, "return" to Key.ENTER, "search" to Key.ENTER, "go" to Key.ENTER, "delete" to Key.DELETE, "backspace" to Key.DELETE, "del" to Key.DELETE,
        "notifications" to Key.NOTIFICATIONS, "quick settings" to Key.QUICK_SETTINGS, "select all" to Key.SELECT_ALL, "ctrl+a" to Key.SELECT_ALL, "copy" to Key.COPY, "ctrl+c" to Key.COPY,
        "cut" to Key.CUT, "ctrl+x" to Key.CUT, "paste" to Key.PASTE, "ctrl+v" to Key.PASTE,
    )
    private fun key(t: String): Step? {
        val m = Regex("^(\\S.*?)\\s+(?:[x×]\\s*(\\d+)|(\\d+)\\s*(?:x|×|times))$", I).find(t)
        val name = (m?.groupValues?.get(1) ?: t).trim().lowercase().replace(Regex("\\s*\\+\\s*"), "+").replace('_', ' ')
        val n = m?.let { it.groupValues[2].ifEmpty { it.groupValues[3] }.toInt() } ?: 1
        return KEYS[name]?.let { Step.Press(it, n.coerceIn(1, 50)) }
    }

    /** One line as an action. null: it is none. An empty line is nothing, and no mistake. */
    fun read(line: String): Line? {
        var s = line.trimEnd('\r').trimStart()
        s = Regex("^(?:[-*•]\\s+|\\d{1,2}[.)]\\s+)").replace(s, "")
        Regex("^(`{1,2}|\\*\\*)([A-Za-z].*)\\1\\s*$").find(s)?.let { if (!it.groupValues[2].contains(it.groupValues[1])) s = it.groupValues[2] }
        val raw = s.trim()
        if (raw.isEmpty() || raw.startsWith("```")) return Line(raw)

        Regex("^(if|unless|until)\\s+(\\S.*)$", I).find(s)?.let { c ->
            val rest = c.groupValues[2]
            for (last in listOf(false, true)) for (m in Regex(":\\s+(?=\\S)").findAll(rest)) {
                val then = rest.substring(m.range.last + 1)
                if (m.range.first == 0 || (!last && Regex("^[a-z]+:\\s", I).containsMatchIn(then))) continue
                val x = read(then) ?: continue
                if (x.steps.isNotEmpty()) return x.copy(raw = raw, cond = Cond(Cond.Kind.valueOf(c.groupValues[1].uppercase()), bare(rest.substring(0, m.range.first))))
            }
            return null
        }
        place(raw)?.let { return Line(raw, listOf(Step.Click(it))) } // a place and nothing else: the word before it got lost
        // "Wait, the list is not there yet." is talk; "wait." is not.
        if (Regex("^(?!done|stop)[a-z]+(?:[,!?…]|\\.+)\\s+\\S", I).containsMatchIn(s)) return null
        s = Regex("^([a-z]+)[.!…]+(?=\\s|$)", I).replace(s, "$1")
        val m = Regex("^([a-z]+)(?::?[ \\t]?(.*))?$", I).find(Regex("^(double|long)[-_ ]?(?:click|tap|press)\\b", I).replace(s, "$1")) ?: return null
        val verb = m.groupValues[1].lowercase(); val rest = m.groupValues[2]; var t = rest.trim()
        fun step(x: Step?) = x?.let { Line(raw, listOf(it)) }
        if (verb in setOf("click", "tap", "press", "double", "long")) t = Regex("^(?:click\\s+)?on\\s+(?=[\"'“‘«(\\[\\d\\p{Lu}])").replace(t, "")

        return when (verb) {
            "open", "launch", "start" -> if (t.isEmpty()) null else step(Step.Open(bare(t)))
            "click", "tap" -> aim(t)?.let { step(Step.Click(it)) }
            "double" -> aim(t)?.let { step(Step.Click(it, times = 2)) }
            "press", "long", "longpress", "hold" -> {
                val p = Regex("^(.+?)\\s*=\\s*(\\d+(?:\\.\\d+)?)\\s*(ms|s|secs?|seconds?)?$", I).find(t)
                if (p != null && (p.groupValues[3].isNotEmpty() || p.groupValues[2].toDouble() >= 200)) aim(p.groupValues[1])?.let { step(Step.Click(it, holdMs = inMs(p.groupValues[2], p.groupValues[3].ifEmpty { null }).coerceIn(50, 10000))) }
                else if (verb != "press") aim(t)?.let { step(Step.Click(it, holdMs = 800)) }
                else key(t)?.let { step(it) } ?: aim(t)?.let { step(Step.Click(it)) }
            }
            "on", "off" -> if (t.isEmpty()) null else step(Step.Turn(bare(t), verb == "on"))
            "fill" -> pair(rest)?.let { (a, v) -> aim(a)?.let { step(Step.Fill(it, signs(plainQuotes(v)))) } }
            "set", "slide" -> pair(rest)?.let { (a, v) ->
                val n = Regex("^(-?\\d+(?:[.,]\\d+)?)\\s*(%?)$").find(v.trim())
                if (n != null) aim(a)?.let { step(Step.SetTo(it, n.groupValues[1].replace(',', '.').toDouble(), n.groupValues[2] == "%")) } else if (v.isBlank()) null else aim(a)?.let { step(Step.Fill(it, signs(plainQuotes(v)))) }
            }
            "pick" -> pair(rest)?.let { (a, v) -> val from = aim(a); if (from == null || v.isBlank()) null else Line(raw, listOf(Step.Click(from, list = true), Step.Click(Aim.Name(bare(v))))) }
            "type" -> if (rest.isEmpty()) null else step(Step.Type(signs(plainQuotes(rest))))
            "key", "keys" -> step(key(t))
            "back", "home", "recents" -> if (t.isEmpty()) step(key(verb)) else null
            "scroll", "swipe" -> scroll(t, verb == "swipe")?.let { step(it) }
            "drag" -> drag(t)?.let { step(it) }
            "stroke", "paint", "draw" -> stroke(t)?.let { step(it) }
            "wait" -> wait(t)?.let { step(it) }
            "gone" -> if (t.isEmpty()) null else step(Step.Wait(bare(t), gone = true, ms = 15000))
            "look" -> step(Step.Look(place(t.replace(Regex("^at\\s+", I), ""))))
            "note" -> if (t.isEmpty()) null else Line(raw, note = t.removePrefix(":").trim().take(300))
            "tell" -> if (t.isEmpty()) null else Line(raw, tell = bare(t).take(400))
            "own" -> pair(rest)?.let { (a, v) -> if (v.isBlank()) null else Line(raw, own = a.lowercase() to bare(v).take(60)) }
            "remember", "forget", "skill" -> if (t.isEmpty()) null else Line(raw, own = verb to bare(t.removePrefix(":").trim()).take(400))
            "yours" -> Line(raw, yours = bare(t).take(600))
            "done" -> {
                val d = Regex("^\\s*\\|(?=[^|]*[^|\\s][^|]*\\|)").replace(rest, ""); val i = d.indexOf('|')
                Line(raw, end = End(true, bare(if (i < 0) d else d.substring(0, i)), if (i < 0) "" else d.substring(i + 1).trim()))
            }
            "stop" -> Line(raw, end = End(false, "", t))
            else -> null
        }
    }

    private fun scroll(t: String, swipe: Boolean): Step? {
        val m = Regex("^(up|down|left|right)?\\s*(-?\\d+(?:\\.\\d+)?)?(?:\\s+lines?)?(?:\\s+at\\s+$NUM[ ,]+$NUM)?$", I).find(t) ?: return null
        val n = m.groupValues[2].toDoubleOrNull() ?: 20.0
        var way = when (m.groupValues[1].lowercase()) { "up" -> Way.UP; "left" -> Way.LEFT; "right" -> Way.RIGHT; "down" -> Way.DOWN; else -> if (n < 0) Way.UP else Way.DOWN }
        // A swipe names the way of the finger, a scroll the way one wants to see.
        if (swipe) way = when (way) { Way.UP -> Way.DOWN; Way.DOWN -> Way.UP; Way.LEFT -> Way.RIGHT; Way.RIGHT -> Way.LEFT }
        val at = if (m.groupValues[3].isEmpty()) null else Aim.Place(m.groupValues[3].toDouble().toInt(), m.groupValues[4].toDouble().toInt())
        return Step.Scroll(way, (Math.abs(n) / 20).coerceIn(0.1, 10.0), at)
    }

    private val ARROW = Regex("\\s*(?:->|→|>)\\s*")
    private fun drag(text: String): Step? {
        var t = text; var hold = 0; var rest = 0; var ms = 600
        while (true) { // the words at the end, in any order
            val m = Regex("^(.*?)[\\s,]+(?:and\\s+)?(rest|hold|in)\\s+(\\d+(?:\\.\\d+)?)\\s*(ms|s|secs?|seconds?)?$", I).find(t) ?: break
            val n = inMs(m.groupValues[3], m.groupValues[4].ifEmpty { null }).coerceIn(0, 10000)
            when (m.groupValues[2].lowercase()) { "rest" -> rest = n; "hold" -> hold = n; else -> ms = n.coerceAtLeast(100) }
            t = m.groupValues[1]
        }
        var n = t.split(ARROW).filter { it.isNotBlank() }
        if (n.size == 1) n = t.split(Regex("\\s+(?:to|onto|into)\\s+"))
        if (n.size != 2) return null
        val from = aim(n[0]) ?: return null; val to = aim(n[1]) ?: return null
        return Step.Drag(from, to, hold, rest, ms)
    }
    private fun stroke(text: String): Step? {
        val w = Regex("^(.*?)[\\s,]+(?:in|for|over)\\s+(\\d+(?:\\.\\d+)?)\\s*(ms|s|secs?|seconds?)?$", I).find(text)
        val points = (w?.groupValues?.get(1) ?: text).split(ARROW).map { place(it) ?: return null }
        if (points.size < 2) return null
        val ms = w?.let { val u = it.groupValues[3].ifEmpty { if (it.groupValues[2].toDouble() <= 10) "s" else "ms" }; inMs(it.groupValues[2], u).coerceIn(100, 10000) } ?: 0
        return Step.Stroke(points.take(80), ms)
    }
    private fun wait(t: String): Step? {
        if (t.isEmpty()) return Step.Wait(null, ms = 1500)
        Regex("^(?:until\\s+)?gone[:\\s]+(\\S.*)$", I).find(t)?.let { return Step.Wait(bare(it.groupValues[1]), gone = true, ms = 15000) }
        (Regex("^(?:for\\s+)?(\\d+(?:\\.\\d+)?)\\s*(?:s|secs?|seconds?)$", I).find(t) ?: Regex("^(?:for\\s+)?(\\d|10|\\d\\.\\d)$").find(t))?.let { return Step.Wait(null, ms = (it.groupValues[1].toDouble() * 1000).toInt().coerceAtMost(60000), exact = true) }
        Regex("^(?:for\\s+)?(\\d+)(?:\\s*ms)?$").find(t)?.let { return Step.Wait(null, ms = it.groupValues[1].toInt().coerceAtMost(60000), exact = true) }
        return Step.Wait(bare(Regex("^(?:until|for)\\s+(?=\\S)", I).replace(t, "")), ms = 10000)
    }
}

/**
 * Puts the lines together from an answer that is still being written. [feed] gives back what became whole with these letters.
 * What later lines count on (a field to fill, a list to pick from) and cannot be read stops the rest of the answer.
 */
class LineReader {
    private val rest = StringBuilder()
    private val seen = ArrayList<String>()
    private var blank = 0
    private var theirs = false
    /** Lines that are no action. */
    val odd = ArrayList<String>()
    /** A line that others count on could not be read: what comes after it is not taken. */
    var stuck = false; private set
    var end: End? = null; private set
    /** It goes round in circles or writes without end: whoever asked breaks it off. */
    var wild = false; private set
    val text = StringBuilder()

    fun feed(more: String): List<Line> {
        text.append(more); rest.append(more)
        val out = ArrayList<Line>()
        while (!wild) {
            val i = rest.indexOf("\n"); if (i < 0) break
            val l = rest.substring(0, i); rest.delete(0, i + 1); take(l)?.let(out::add)
        }
        return out
    }
    /** The answer is complete, so its last line is too. */
    fun finish(): List<Line> { val l = rest.toString(); rest.setLength(0); return if (wild || l.isEmpty()) emptyList() else listOfNotNull(take(l)) }

    private fun take(l: String): Line? {
        if (l.isBlank()) { if (++blank > 40) wild = true; return null }
        blank = 0
        val x = LineParser.read(l)
        end?.let { e -> // an answer of several lines: what follows the sentence belongs to it, but action lines do not
            if (e.say.isNotEmpty() && (x == null || Regex("^\\s*(?:[-*•`]|\\d|\\p{Lu})").containsMatchIn(l))) e.say += "\n" + l.trim()
            return null
        }
        if (stuck || theirs) return if (x?.note != null) x else null
        if (x == null) { odd.add(l.trim()); stuck = COUNTS.containsMatchIn(l); return null }
        if (x.nothing) return null
        x.end?.let { end = it }
        if (x.yours != null) theirs = true
        seen.add(x.raw)
        if (seen.size > MOST || (seen.size >= ROUND && seen.takeLast(ROUND).toSet().size <= 3)) wild = true
        return x
    }
    private companion object {
        const val ROUND = 60; const val MOST = 400
        val COUNTS = Regex("^\\s*(?:[-*•]\\s+|\\d{1,2}[.)]\\s+)?(?:(?:if|unless|until)\\b.*?:\\s+)?(?:fill|pick|set|drag)\\s")
    }
}
