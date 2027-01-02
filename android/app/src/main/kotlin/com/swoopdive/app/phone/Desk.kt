package com.swoopdive.app.phone

import android.app.KeyguardManager
import android.content.Intent
import android.icu.text.Transliterator
import android.media.AudioManager
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.speech.SpeechRecognizer
import com.swoopdive.app.MainActivity
import com.swoopdive.app.R
import com.swoopdive.app.Way
import com.swoopdive.app.core.*
import java.text.DateFormat
import java.util.Date
import java.util.Locale

/** Where everything comes together: the box, the pointer, ear and mouth, and one job at a time. It lives as long as its [Ground]. Used on the main thread. */
class Desk(private val g: Ground) : BoxTalk {
    private val s = g.context; private val main = Handler(Looper.getMainLooper())
    val prefs = Prefs(s); private val store = Store.of(s)
    private val box = g.panel(this); private val pointer = g.pointer()
    private var control: Control? = null
    private val hearing = Hearing({ SystemClock.elapsedRealtime() }, ::heard)
    private val voice = Voice(s, { hearing.part(it) }, { hearing.whole(it) }, ::deaf)
    private val mouth: Mouth = Mouth(s, { hearing.speaks(it) }, ::fellSilent)
    private val quiet = Runnable { if (!mouth.talking) { hearing.silent(); waits() } }
    private fun fellSilent() { main.removeCallbacks(quiet); main.postDelayed(quiet, 350) }
    private val latin: Transliterator by lazy { Transliterator.getInstance("Any-Latin; Latin-ASCII") }
    val working get() = control != null
    val paused get() = control?.isPaused == true
    /** Is it the hands' turn now, and not the person's? */
    val busy get() = control?.shown?.phase.let { it == Phase.WORKING || it == Phase.ASKING }
    /** The job, or the last words, came by voice: then it answers by voice as well. */
    private var aloud = false
    private var began = 0L; private var steps = 0; private var lastSaid = ""; private var lastLines = ArrayList<String>(); private var phase = Phase.OVER; private var told = ""

    /** For the test build, which writes down what it sees here. Nobody listens in any other. */
    interface Watch { fun shown(s: Shown); fun ended(o: Outcome); fun picture(jpeg: ByteArray); fun did(line: String, ms: Long) {}; fun part(what: String, ms: Long) {}; fun heard(h: Heard) {} }
    companion object {
        var watch: Watch? = null
        var gates: (android.content.Context) -> Gate = { WebGate(it) }
        /** The one that is there now, if there is one. [onLive] is told when it comes and when it goes. */
        @Volatile var live: Desk? = null; private set
        var onLive: (() -> Unit)? = null
        fun come(d: Desk) { live = d; d.begin(); onLive?.invoke() }
        fun gone(d: Desk) { if (live !== d) return; live = null; d.close(); onLive?.invoke() }
    }

    fun open() { prefs.boxOn = true; box.mode(prefs.mode); box.show(); settle(); ears(); Ahead.ready(s, gates) }
    fun close() { stop(); Ahead.drop(); tick(false); main.removeCallbacks(earAgain); voice.stop(); mouth.close(); box.remove(); pointer.remove(); Notice.remove(s) }

    /** Everything that the person may have changed in the settings. */
    fun settle() {
        gone = 0; toldGone = 0; hearing.ear = NameEar(prefs.name) { latin.transliterate(it) }
        val names = listOf("SwoopDive", prefs.name).filter { it.isNotEmpty() }; val anew = names != voice.names || prefs.languages != voice.languages
        voice.names = names; voice.languages = prefs.languages; voice.far = prefs.far; if (anew) voice.anew()
        mouth.rate = prefs.rate; mouth.loud = prefs.loud; store.sessions.keeps = prefs.history; box.named(prefs.name); if (box.shown) { box.mode(prefs.mode); ears() }
    }

    // --- Jobs

    /** What the last job left open: a draft, a text that waits for a yes. */
    private var left: Left? = null
    fun start(order: String, account: AiAccount? = null, spoken: Boolean = false) {
        if (working || order.isBlank()) return
        box.mode(prefs.mode); box.show(); aloud = spoken
        val plan = if (account == null) Quick.read(order) else null
        val show = if (account == null && !prefs.ready) g.demo(order) else null
        if (account == null && !prefs.ready && plan == null && show == null) { ears(); answer(s.getString(R.string.first_set_up)); return settings() }
        mouth.hush(); hearing.close()
        val c = Control(prefs.mode) { x -> main.post { if (control != null) shown(x) } }
        val rules = Rules(s.packageName, s.getString(R.string.app_name), Only.ANSWERS.isNotEmpty() && prefs.answers, prefs.payAsk); val a = account ?: prefs.account()
        val real = if (account != null || prefs.ready) AiClient(a) { d -> if (account == null) prefs.door = d } else null
        val ai = if (plan != null) QuickAi(plan.lines, Quick.says(plan, language(order)), real) else show ?: real!!
        val lines = ArrayList<String>(); lastLines = lines; val gate = if (plan == null) Ahead.take(s, gates).also { it.warm() } else gates(s)
        val inner = g.hands(rules, c); val hands = object : Hands by inner { override fun did(line: String, ms: Long) { steps++; synchronized(lines) { lines += line }; inner.did(line, ms) } }
        val about = listOf(store.memory.told(), store.skills.told(order)).filter { it.isNotEmpty() }.joinToString("\n\n")
        val job = Job(order.trim(), hands, ai, rules, c, prefs.pictures, store.sessions.talk(), "Now it is ${java.text.SimpleDateFormat("EEEE, d MMMM yyyy, HH:mm", Locale.ENGLISH).format(Date())}. The phone is set to ${Locale.getDefault().getDisplayLanguage(Locale.ENGLISH)}; the person is answered in the language of their job.", about, self, gate, left, Only.STORE)
        control = c; phase = Phase.WORKING; told = ""; steps = 0; began = SystemClock.elapsedRealtime(); hearing.working = true; hearing.asks = false
        g.listen(true); pointer.show(); box.begins(); Notice.show(s); keyboard(Phase.WORKING); ears()
        Thread({
            val o = try { job.run() } catch (e: Exception) { Outcome(false, s.getString(R.string.broke, e.javaClass.simpleName)) }
            main.post { over(order, c, o) }; val l = job.left(o); gate.close(); main.post { left = l; if (box.shown) Ahead.ready(s, gates) }
        }, "swoopdive-job").start()
    }
    private fun language(t: String) = Mouth.byScript(t) ?: Locale.getDefault().language

    private fun shown(x: Shown) {
        box.shows(x); keyboard(x.phase); watch?.shown(x)
        val new = x.phase != phase; phase = x.phase; hearing.asks = x.phase == Phase.ASKING || x.phase == Phase.THEIRS
        if (new && x.phase == Phase.ASKING) x.question?.let { say(box.question(it) + if (it.read) "\n" + it.detail else "") } else if (new && (x.phase == Phase.THEIRS || x.phase == Phase.SYSTEM) || x.told != told && x.told.isNotEmpty()) say(x.told)
        told = x.told; if (new) waits()
    }
    /** After a question of its own no name is needed for the answer. */
    private fun waits() { if (!mouth.talking && Voice.allowed(s) && (aloud || prefs.standby) && (phase == Phase.ASKING || phase == Phase.THEIRS || answerable)) { answerable = false; if (!hearing.isOpen) { hearing.open(Hearing.ANSWER_MS); ears() } } }
    /** What was said last ends with a question. */
    private var answerable = false

    private fun over(order: String, c: Control, o: Outcome) {
        control = null; phase = Phase.OVER; hearing.working = false; hearing.asks = false
        g.listen(false); g.keyboard(false); pointer.remove(); Notice.remove(s)
        store.sessions.add(listOf(Job.SAID + order) + c.saidSoFar().map { Job.SAID + it } + "SwoopDive: ${o.say}")
        val t = if (o.stopped) s.getString(R.string.stopped) else o.say; box.ends(t, o.done); watch?.ended(o)
        if (!o.stopped) { lastSaid = t; answerable = aloud && t.trimEnd().endsWith('?'); say(t); if (answerable) waits() }
        ears()
    }
    /** While the hands work, the phone's keyboard stays away: it would cover half of the page. When it is the person's turn, it is there. */
    private fun keyboard(p: Phase) = g.keyboard(p == Phase.WORKING)

    // --- What the person says or types

    override fun said(text: String) { said(text, false) }
    fun said(text: String, spoken: Boolean) {
        val t = text.trim(); if (t.isEmpty()) return; val c = control; aloud = spoken
        if (Spoken.isQuiet(t)) return mouth.hush()
        if (Spoken.isStop(t)) { mouth.hush(); if (c != null) c.stop() else hearing.close(); return }
        if (c != null && c.shown.phase == Phase.THEIRS) return c.say(t)
        OwnWords.read(t)?.let { return answer(own(it)) }
        Everyday.asked(t)?.let { a -> if (c == null || a.what != Everyday.What.NEVER) { val say = Everyday.answer(a, state()); answer(say, a.what != Everyday.What.AGAIN); if (a.what == Everyday.What.HIDE && c == null) { prefs.boxOn = false; box.remove(); ears() }; c?.writing(false); return } }
        if (c != null) c.say(t) else start(t, null, spoken)
    }
    private fun state(): Everyday.State { val n = Date(); return Everyday.State(working, control?.shown?.now.orEmpty(), steps, ((SystemClock.elapsedRealtime() - began) / 60000).toInt(), lastSaid, DateFormat.getTimeInstance(DateFormat.SHORT).format(n), DateFormat.getDateInstance(DateFormat.FULL).format(n)) }
    /** Its own answer, without a job. */
    private fun answer(t: String, keep: Boolean = true) { if (keep) lastSaid = t; val c = control; if (c != null) { told = t; c.writing(false); c.tells(t) } else box.note(t); say(t) }
    private fun say(t: String) { if (prefs.speech == "on" || prefs.speech == "auto" && aloud) mouth.say(t) }

    private fun own(o: Own): String {
        fun t(id: Int, vararg a: Any): String { return s.getString(id, *a) }
        val m = store.memory; val k = store.skills; val n = store.sessions
        return when (o) {
            is Own.Set -> set(o.key, o.value) ?: t(R.string.own_unknown)
            is Own.Remember -> m.add(o.text)?.let { t(R.string.own_kept, it) } ?: t(R.string.own_nothing)
            is Own.Forget -> m.forget(o.text).let { if (it.isEmpty()) t(R.string.own_not_known) else t(R.string.own_forgot, it.joinToString("; ")) }
            Own.ShowMemory -> m.facts.let { if (it.isEmpty()) t(R.string.own_empty) else it.takeLast(12).joinToString("\n") { f -> "• $f" } }
            Own.NewSession -> { n.begin(); t(R.string.own_new) }
            is Own.DropSession -> n.drop(o.which, o.about).let { if (it == 0) t(R.string.own_no_session) else s.resources.getQuantityString(R.plurals.own_dropped, it, it) }
            is Own.MakeSkill -> { k.put(o.skill); t(R.string.own_skill, o.skill.name) }
            is Own.KeepJob -> { val l = synchronized(lastLines) { lastLines.toList() }; val name = o.name.ifEmpty { n.talk().lastOrNull { it.startsWith(Job.SAID) }?.removePrefix(Job.SAID)?.take(50).orEmpty() }
                Skill.clean(name, name, l.joinToString("\n"))?.takeIf { l.isNotEmpty() }?.let { k.put(it); t(R.string.own_skill, it.name) } ?: t(R.string.own_no_job) }
            is Own.DropSkill -> if (k.remove(o.name)) t(R.string.own_skill_gone, o.name) else t(R.string.own_no_skill, o.name)
            Own.ShowSkills -> k.all.let { if (it.isEmpty()) t(R.string.own_no_skills) else t(R.string.own_skills, it.joinToString(", ") { x -> x.name }) }
            Own.Settings -> { settings(); t(R.string.own_settings) }
        }
    }
    /** One of its settings. What to say, or null: there is no such one. */
    private fun set(key: String, value: String): String? {
        fun t(id: Int, vararg a: Any): String { return s.getString(id, *a) }
        val v = value.trim().lowercase(); val on = v in setOf("on", "yes", "true")
        val say = when (key) {
            "mode" -> { val m = when { v.startsWith("auto") -> Mode.AUTO; v.startsWith("ask") -> Mode.ASK; else -> return null }; mode(m); t(if (m == Mode.AUTO) R.string.auto_text else R.string.ask_first_text) }
            "speech" -> when (v) {
                "on" -> { prefs.speech = "on"; t(R.string.own_speaks) }; "off" -> { mouth.hush(); prefs.speech = "off"; t(R.string.own_silent) }; "auto" -> { prefs.speech = "auto"; t(R.string.own_speaks) }
                "faster" -> { prefs.rate *= 1.2f; t(R.string.own_like_this) }; "slower" -> { prefs.rate /= 1.2f; t(R.string.own_like_this) }; "louder" -> { prefs.loud += 0.25f; t(R.string.own_like_this) }; "quieter" -> { prefs.loud -= 0.25f; t(R.string.own_like_this) }; else -> return null
            }
            "listening" -> { prefs.standby = on; if (!on) hearing.close(); if (on) t(R.string.own_listens, prefs.name.ifEmpty { "SwoopDive" }) else t(R.string.own_deaf) }
            "pictures" -> { prefs.pictures = on; t(if (on) R.string.own_pictures else R.string.own_no_pictures) }
            "name" -> { if (value.isBlank()) return null; prefs.name = if (value.equals("SwoopDive", true)) "" else value; t(R.string.own_name, prefs.name.ifEmpty { "SwoopDive" }) }
            else -> { val w = Way.switches.firstOrNull { it.key == key } ?: return Way.own(s, key, v, false); w.set(prefs, w.means(v)); t(if (w.get(prefs)) w.on else w.off) }
        }
        settle(); return say
    }
    /** What the AI may change when the person asks for it in their own words. Called from the job's thread. */
    private val self = object : Self {
        override fun wider(key: String, value: String): Boolean { val v = value.trim().lowercase(); return key == "mode" && v.startsWith("auto") && prefs.mode == Mode.ASK || Way.switches.any { it.key == key && it.wider(prefs, v) } || key == "pictures" && v == "on" && !prefs.pictures || Way.own(s, key, v, true) != null }
        override fun says(key: String, value: String) = Way.own(s, key, value.trim().lowercase(), true) ?: s.getString(when (key) { "mode" -> R.string.auto_text; "pictures" -> R.string.own_pictures; else -> Way.switches.first { it.key == key }.wide })
        override fun own(key: String, value: String): String = when (key) {
            "remember" -> store.memory.add(value)?.let { tell(s.getString(R.string.own_kept, it)); "It is kept: $it" } ?: "There was nothing to keep."
            "forget" -> store.memory.forget(value).let { if (it.isEmpty()) "Nothing of that is in the memory." else { tell(s.getString(R.string.own_forgot, it.joinToString("; "))); "Taken out of the memory: ${it.joinToString("; ")}" } }
            "skill" -> store.skills.of(value)?.let { "The skill ${it.name}:\n${it.steps}" } ?: "There is no skill called \"$value\". There are: ${store.skills.all.joinToString(", ") { it.name }.ifEmpty { "none" }}"
            else -> { val l = java.util.concurrent.CountDownLatch(1); var r: String? = null; main.post { r = set(key, value); l.countDown() }; l.await(2, java.util.concurrent.TimeUnit.SECONDS); if (r == null) "There is no such setting, or not with this value." else "Done: $key is $value." }
        }
        private fun tell(t: String) { main.post { control?.tells(t) } }
    }

    // --- The box

    override fun stop() { mouth.hush(); control?.stop() }
    override fun pause(on: Boolean) { control?.pause(on) }
    override fun answer(yes: Boolean) { mouth.hush(); control?.answer(yes) }
    override fun goOn() { mouth.hush(); control?.goOn() }
    override fun mode(m: Mode) { prefs.mode = m; control?.mode = m; box.mode(m) }
    override fun writing(on: Boolean) { control?.writing(on); if (working) keyboard(if (on) Phase.PAUSED else control!!.shown.phase) }
    override fun closed() { prefs.boxOn = false; mouth.hush(); hearing.close(); box.remove(); ears() }
    override fun settings() { s.startActivity(Intent(s, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
    /** The microphone button: now it is listening, without the name. Once more: not any longer. */
    override fun mic() {
        if (hearing.isOpen && voice.listening) { hearing.close(); return ears() }
        if (!Voice.there(s) && !prefs.far) return answer(s.getString(if (Voice.far(s)) R.string.no_voice_near else R.string.no_voice))
        if (!Voice.allowed(s)) return s.startActivity(Intent(s, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra(MainActivity.MIC, true))
        gone = 0; toldGone = 0; mouth.hush(); mouth.warm(); hearing.open(Hearing.ANSWER_MS); ears()
    }

    // --- The ear

    /** Why the ear gave up, or 0. It says so once: to say it after every job would hide what came out. It tries again every minute, except where Android forbids it, and when somebody asks for it. */
    private var gone = 0; private var toldGone = 0
    private val earAgain = Runnable { gone = 0; ears() }
    private var off = false; private var ticking = false; private var turn = 0
    /** Listens as long as there is a reason to: the box is there and waits for its name, or somebody was asked something. */
    private fun ears() {
        val on = box.shown && !off && gone == 0 && Voice.allowed(s) && (Voice.there(s) || prefs.far) && (prefs.standby || hearing.isOpen)
        if (on) { voice.start(); mouth.warm() } else voice.stop()
        tick(on); box.listening(if (!on) Panel.Ear.OFF else if (hearing.isOpen || working) Panel.Ear.OPEN else Panel.Ear.NAME)
    }
    private val beat = object : Runnable { override fun run() { if (!ticking) return; hearing.tick(); if (++turn % 20 == 0) calls(); main.postDelayed(this, 80) } }
    private fun tick(on: Boolean) { if (on == ticking) return; ticking = on; main.removeCallbacks(beat); if (on) main.post(beat) }
    /** During a phone call the microphone belongs to the call. */
    private fun calls() { val busy = s.getSystemService(AudioManager::class.java).mode.let { it == AudioManager.MODE_IN_CALL || it == AudioManager.MODE_IN_COMMUNICATION }; if (busy == voice.listening) { if (busy) voice.stop() else if (ticking) voice.start() } }
    private var hidden = false
    /** With the screen off, or locked, nothing is heard and the box is not there. */
    fun screen(on: Boolean) {
        off = !on || s.getSystemService(KeyguardManager::class.java).isKeyguardLocked
        if (off) { hearing.close(); mouth.hush(); if (box.shown) { hidden = true; box.remove() } } else if (hidden) { hidden = false; box.show() }
        ears()
    }
    /** Its ground is there: the app was opened, or the service began after the phone was switched on or after an update. */
    fun begin() { if (prefs.can && prefs.boxOn) { box.show(); settle(); hidden = true; screen(true); Ahead.ready(s, gates) } }

    private fun heard(h: Heard) {
        watch?.heard(h); val c = control
        when (h) {
            Heard.Hold -> c?.writing(true)
            Heard.Release -> c?.writing(false)
            Heard.Stop -> { box.heard(""); voice.fresh(); mouth.hush(); c?.stop(); ears() }
            Heard.Hush -> mouth.hush()
            Heard.Called -> { box.heard(""); voice.fresh(); mouth.hush(); mouth.warm(); ears() }
            is Heard.Words -> { box.heard(h.text); if (c == null) box.listening(Panel.Ear.OPEN) }
            is Heard.Order -> { box.heard(""); voice.fresh(); said(h.text, true); ears() }
            Heard.Nothing -> { box.heard(""); ears() }
        }
    }
    /** The ear gave up. */
    private fun deaf(e: Int) {
        gone = e; hearing.close(); tick(false); box.listening(Panel.Ear.OFF)
        main.removeCallbacks(earAgain); if (e != SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) main.postDelayed(earAgain, 60_000)
        if (e == toldGone) return; toldGone = e
        box.say(when (e) { SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE, SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED -> R.string.no_voice_language; Voice.NO_RECOGNITION -> R.string.no_voice; SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> if (Voice.allowed(s)) R.string.no_voice_behind else R.string.no_voice_now; else -> R.string.no_voice_now })
    }
    private fun Panel.say(id: Int) { if (working) control?.tells(s.getString(id)) else note(s.getString(id)) }
}
