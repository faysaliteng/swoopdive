package com.swoopdive.app.core

class Stopped : RuntimeException("stopped")

enum class Phase { WORKING, PAUSED, ASKING, THEIRS, SYSTEM, OVER }
/** [seconds]: so long the person can say no; after that it counts as a yes. 0: it waits for their answer. [read]: the detail is the text that goes out and to whom, so it is spoken too. */
class Question(val why: Verdict.Why, val what: String, val detail: String, val seconds: Int = 0, val read: Boolean = false)
/** What the box shows. */
data class Shown(val phase: Phase, val now: String = "", val next: String = "", val told: String = "", val question: Question? = null)

sealed interface Reply { data object Yes : Reply; data object No : Reply; data class Words(val words: String) : Reply }

/**
 * What stands between the person and the hands: stop, pause, a word in between, a yes. Every wait of the job goes through here, so that Stop ends it at once.
 */
class Control(@Volatile var mode: Mode, private val show: (Shown) -> Unit = {}) {
    private val lock = Object()
    @Volatile private var stopped = false
    private var paused = false
    private var writing = false
    private var reply: Reply? = null
    private var goOn = false
    /** They want the time to think: the three seconds do not run any more. */
    private var patient = false
    private val words = ArrayDeque<String>()
    /** Everything the person wrote or said in this job. */
    private val given = ArrayList<String>()
    fun saidSoFar(): List<String> = synchronized(lock) { given.toList() }
    private var onStop: () -> Unit = {}
    @Volatile var shown = Shown(Phase.WORKING); private set

    fun whenStopped(f: () -> Unit) { onStop = f }
    val isStopped get() = stopped
    val isPaused get() = synchronized(lock) { paused }

    // From the person.
    fun stop() { synchronized(lock) { stopped = true; lock.notifyAll() }; onStop() }
    fun pause(on: Boolean) { if (on && shown.phase == Phase.ASKING) return synchronized(lock) { patient = true; lock.notifyAll() }; synchronized(lock) { paused = on; lock.notifyAll() }; put(shown.copy(phase = if (on) Phase.PAUSED else if (shown.phase == Phase.PAUSED) before else shown.phase)) }
    private var before = Phase.WORKING
    /** While the person writes in the box, the hands wait. */
    fun writing(on: Boolean) = synchronized(lock) { writing = on; lock.notifyAll() }
    fun say(text: String) {
        val t = text.trim(); if (t.isEmpty()) return
        // These are for the hands, at once; the AI is not asked about them.
        if (Spoken.isStop(t)) return stop()
        if (Spoken.isPause(t)) { writing(false); if (shown.phase == Phase.ASKING || shown.phase == Phase.WORKING) pause(true); return }
        if (shown.phase == Phase.PAUSED && Spoken.isGoOn(t)) { writing(false); return pause(false) }
        synchronized(lock) {
            given.add(t)
            when (shown.phase) {
                Phase.ASKING -> reply = if (YES.matches(t)) Reply.Yes else if (NO.matches(t)) Reply.No else Reply.Words(t)
                Phase.THEIRS -> { if (!GO.matches(t)) words.add(t); goOn = true }
                else -> words.add(t)
            }
            writing = false; lock.notifyAll()
        }
    }
    fun answer(yes: Boolean) = synchronized(lock) { reply = if (yes) Reply.Yes else Reply.No; lock.notifyAll() }
    fun goOn() = synchronized(lock) { goOn = true; lock.notifyAll() }

    // From the job.
    private fun put(s: Shown) { if (s.phase != Phase.PAUSED) before = s.phase; shown = s; show(s) }
    fun shows(now: String, next: String = "", told: String = shown.told) { check(); put(Shown(if (isPaused) Phase.PAUSED else Phase.WORKING, now, next, told)) }
    fun tells(t: String) = put(shown.copy(told = t))
    fun over() = put(shown.copy(phase = Phase.OVER, question = null))
    fun check() { if (stopped) throw Stopped() }
    /** Before every step: here it stands still while it is paused or the person writes. */
    fun gate() = synchronized(lock) { while (!stopped && (paused || writing)) lock.wait(); check() }
    fun nap(ms: Long) { val end = System.nanoTime() + ms * 1_000_000; synchronized(lock) { while (!stopped) { val left = (end - System.nanoTime()) / 1_000_000; if (left <= 0) break; lock.wait(left) }; check() } }
    val hasWords get() = synchronized(lock) { words.isNotEmpty() }
    fun takeWords(): List<String> = synchronized(lock) { words.toList().also { words.clear() } }

    fun ask(q: Question): Reply {
        val was = shown
        synchronized(lock) { check(); reply = null; patient = false }
        put(was.copy(phase = Phase.ASKING, question = q))
        val r = synchronized(lock) {
            var left = q.seconds * 1000L
            while (!stopped && reply == null) {
                if (q.seconds == 0 || patient) { lock.wait(); continue }
                if (left <= 0) { reply = Reply.Yes; break }
                val t = System.nanoTime(); lock.wait(minOf(left, 100L)); if (!paused && !writing) left -= (System.nanoTime() - t) / 1_000_000
            }
            check(); reply!!.also { reply = null }
        }
        put(was.copy(phase = Phase.WORKING, question = null)); return r
    }
    /** It is the person's turn: until they press "Go on" or write something. */
    fun theirs(text: String) {
        val was = shown; synchronized(lock) { check(); goOn = false }
        put(was.copy(phase = Phase.THEIRS, told = text))
        synchronized(lock) { while (!stopped && !goOn) lock.wait(); check() }
        put(was.copy(phase = Phase.WORKING))
    }
    /** The system asks the person something. [gone] says whether that is over. */
    fun systemAsks(text: String, gone: () -> Boolean) {
        val was = shown; put(was.copy(phase = Phase.SYSTEM, told = text))
        while (!gone()) nap(400)
        put(was.copy(phase = Phase.WORKING))
    }

    companion object {
        private val I = RegexOption.IGNORE_CASE
        private const val MORE = "(?:[\\s,.!]+(?:please|do it|go ahead|send it|buy it|pay|delete it|now|bitte|mach das|schick es ab|si'?l te plaît|por favor|कर दो|করো))*[\\s.!]*"
        /** Nothing but a yes. One word more that is not known here may be a "but", and is the AI's to understand. */
        val YES = Regex("\\s*(?:yes|yeah|yep|ok|okay|sure|go ahead|do it|please do|send it|buy it|delete it|ja|jawohl|oui|d'accord|sí|si|dale|claro|sim|certo|va bene|tak|dobrze|да|давай|так|evet|tamam|haan|हाँ|हां|जी|ठीक है|হ্যাঁ|জি|ঠিক আছে|نعم|はい|네|예|是|好|好的)$MORE", I)
        val NO = Regex("\\s*(?:no|nope|don'?t|do not|stop|wait|nein|nicht|non|não|nao|nie|нет|не|ні|hayır|nahi|नहीं|না|لا|いいえ|아니요?|不|不要)$MORE", I)
        val GO = Regex("\\s*(?:go on|continue|done|ready|weiter|fertig|continue[rz]?|sigue|listo|ok|okay)[\\s.!]*", I)
    }
}
