package com.swoopdive.app.core

/** What comes of the words that are heard. */
sealed interface Heard {
    /** Perhaps the whole of it is "stop": the hands stand still at once, before it is known. */
    data object Hold : Heard
    /** It was not "stop" but "stop the music": the hands go on. */
    data object Release : Heard
    data object Stop : Heard
    /** Somebody talks into what SwoopDive is saying and means it: it falls silent. */
    data object Hush : Heard
    /** The name, and nothing after it yet. */
    data object Called : Heard
    /** What has been understood so far, for the box. */
    data class Words(val text: String) : Heard
    /** They are through. */
    data class Order(val text: String) : Heard
    /** Nobody said anything in the time that no name was needed. */
    data object Nothing : Heard
}

/**
 * Who is meant, and when they are through: between the phone's speech recognition, which only writes down what it hears, and the jobs.
 * Without a job only the name opens the ear. After the name, after the microphone button and after a question of its own no name is needed for a while, and
 * during a job every word counts. "Stop" works while it is being said. Somebody who stops to think is waited for.
 */
class Hearing(private val now: () -> Long, private val out: (Heard) -> Unit) {
    var ear = NameEar()
    /** A job is running. */
    var working = false
    /** It has asked something that a yes or a no answers. */
    var asks = false
    private var kept = ""; private var piece = ""; private var last = ""
    private var at = 0L; private var mine = false; private var open = 0L; private var held = 0L; private var saying = ""; private var spent = ""; private var spentAt = 0L

    /** For so long no name is needed. */
    fun open(ms: Long) { open = now() + ms }
    fun close() { open = 0; clear() }
    val isOpen get() = now() < open
    /** SwoopDive says this aloud now, and the microphone hears it too. */
    fun speaks(text: String) { saying = Spoken.flat(text).ifEmpty { " " }; clear() }
    fun silent() { if (saying.isEmpty()) return; saying = ""; clear() }

    /** What is being said, as far as it is understood; it may still change. */
    fun part(text: String) { if (text.isBlank()) return; piece = fresh(text); step(false) }
    /** What was said, for good. More may follow. */
    fun whole(text: String) { piece = ""; val t = fresh(text); spent = ""; if (t.isNotBlank()) kept = "$kept $t".trim(); step(true) }

    /** What was carried out already may come once more when the recognition has finished with it. */
    private fun fresh(text: String): String {
        if (spent.isEmpty()) return text
        if (now() - spentAt > AGAIN_MS) { spent = ""; return text }
        // Its name alone is never an echo: somebody calls it again.
        val f = Spoken.flat(text); if (f == spent || spent.endsWith(f) || spent.startsWith(f) && ear.called(text) != "") return ""
        return if (f.startsWith("$spent ")) text.trim().split(Regex("\\s+")).drop(spent.split(' ').size).joinToString(" ") else text
    }

    private fun all() = "$kept $piece".trim()
    private fun clear() { kept = ""; piece = ""; last = ""; mine = false; held = 0 }

    private fun step(whole: Boolean) {
        val all = all(); if (all.isEmpty()) return
        if (saying.isNotEmpty()) { if (!over(all, whole)) return }
        // The same words once more, now for good and with their full stop: nobody has said anything new, so the waiting does not begin again.
        else if (Spoken.flat(all) == Spoken.flat(last)) { if (whole && !mine) clear(); return }
        at = now(); last = all
        val rest = ear.called(all)
        if (rest != null || working || isOpen) mine = true
        if (!mine) { if (whole) clear(); return } // talk in the room: nothing of it is kept
        val text = rest ?: all
        if (Spoken.isStop(text)) { if (held == 0L) { held = now().coerceAtLeast(1); out(Heard.Hold) } }
        else if (held != 0L) { held = 0; out(Heard.Release) }
        if (text.isNotEmpty()) out(Heard.Words(text))
    }

    /** While it talks itself: only a stop, its name and the answer to its own question count, and only when they are not its own words. true: go on with what was said. */
    private fun over(all: String, whole: Boolean): Boolean {
        val f = Spoken.flat(all)
        if (!" $saying ".contains(" $f ")) {
            if (Spoken.isQuiet(all)) { saying = ""; clear(); out(Heard.Hush); return false }
            if (Spoken.hasStop(all) && !Spoken.hasStop(saying)) { saying = ""; clear(); out(Heard.Hush); out(Heard.Stop); return false }
            if (ear.called(all) != null && ear.called(saying) == null || asks && (Control.YES.matches(all) || Control.NO.matches(all))) { saying = ""; open = now() + NAME_MS; out(Heard.Hush); return true }
        }
        if (whole) clear(); return false
    }

    /** To be called about ten times a second while the microphone is on. */
    fun tick() {
        if (held != 0L) { if (now() - held >= STOP_MS) { spend(); out(Heard.Stop) }; return }
        if (!mine) { if (open != 0L && now() >= open) { open = 0; out(Heard.Nothing) }; return }
        val all = all(); val text = ear.called(all) ?: all
        if (text.isEmpty()) { if (now() - at >= ALONE_MS) { spend(); open = now() + NAME_MS; out(Heard.Called) }; return }
        if (now() - at >= pause(text)) { spend(); open = 0; out(Heard.Order(text)) }
    }
    /** Only what was not yet said for good can come again. A second "yes" to a second question is a new one. */
    private fun spend() { spent = if (piece.isEmpty()) "" else Spoken.flat(all()); spentAt = now(); clear() }

    /** So long nobody says anything more before it counts as said. */
    private fun pause(text: String): Long = when {
        asks && (Control.YES.matches(text) || Control.NO.matches(text)) -> SHORT_MS
        Spoken.isPause(text) || Spoken.isGoOn(text) -> SHORT_MS
        Spoken.hangs(text) -> THINKS_MS
        working || asks -> WORD_MS
        else -> ORDER_MS
    }

    companion object {
        /** "Stop" is a stop when nothing follows it for so long. The hands stand still from its first moment on. */
        const val STOP_MS = 350L
        const val SHORT_MS = 300L
        const val WORD_MS = 1200L
        /** A little while, in case something is still to come. */
        const val ORDER_MS = 2000L
        const val THINKS_MS = 4500L
        const val ALONE_MS = 600L
        const val NAME_MS = 10_000L
        /** After a question of its own. */
        const val ANSWER_MS = 20_000L
        private const val AGAIN_MS = 1500L
    }
}
