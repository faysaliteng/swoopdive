package com.swoopdive.app.core

import android.annotation.SuppressLint
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import org.json.JSONTokener
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.TimeUnit

/** Runs the computer's own rules for sending, the file phones/rules.js: one question as JSON, one answer as JSON. What can be asked stands in phones/README.md, part 3. */
interface Gate {
    /** null: no answer came in time. Not on the main thread. */
    fun ask(question: String): String?
    /** For what needs no answer. It is heard before the next question. */
    fun tell(question: String)
    /** So that the first question does not wait for the file. */
    fun warm() {}
    fun close() {}
    /** Nobody answers, so nothing goes out unasked. */
    object None : Gate { override fun ask(question: String): String? = null; override fun tell(question: String) {} }
}

/** What the person said: [now] in this job, [before] in the jobs before it in the same talk. */
class Given(val now: List<String>, val before: List<String> = emptyList(), val sending: Sending = Sending(Gate.None)) { private val orders by lazy { sending.orders(now, before) }; val buys get() = orders.first; val wipes get() = orders.second }

/** What a job left open, and what the person was told at its end. [fields]: where its texts were written, as name and text. Kept in memory only, and after twelve hours nobody means it any more. */
class Left(val kept: String, val answer: String, val done: Boolean, private val at: Long = System.currentTimeMillis(), val fields: List<Pair<String, String>> = emptyList()) { val fresh get() = System.currentTimeMillis() - at in 0..43_200_000L }

/**
 * The rules for sending during one job, asked of the [gate]: may this text go out, and did it? [store]: a build for Google Play, where nothing goes out before the person has said yes
 * to this very text and receiver. When the gate does not answer, nothing is sent and the person is asked, in both modes.
 */
class Sending(private val gate: Gate, private val store: Boolean = false, private val said: () -> List<String> = { emptyList() }) {
    /** What the hands see, for the questions after which they may have to look again. */
    var hand = false
    /** Has a text been written in this job, or was one left open before it? */
    private var open = false; private var old: Left? = null
    /** The fields that were written in, in this job or before it where that is still open: name and text. */
    private var fields = listOf<Pair<String, String>>()
    /** Was something pressed since a text was written, and what stood there right before the last writing or press that sends? */
    private var pressed = false; private var stood: Screen? = null
    /** What the person was asked about last, and what they said yes to: text, place and button. Kept here too, for a gate that was late has forgotten it. */
    private var asked = ""; private var agreed = ""

    private fun question(what: String, vararg more: Pair<String, Any?>): String = JSONObject().put("do", what).put("said", JSONArray(said())).also { o -> for ((k, v) in more) if (v != null) o.put(k, v) }.toString()
    private fun tell(what: String, vararg more: Pair<String, Any?>) = gate.tell(question(what, *more))
    private fun ask(what: String, vararg more: Pair<String, Any?>): JSONObject? = try { gate.ask(question(what, *more))?.let { JSONObject(it) }?.takeIf { !it.has("error") } } catch (_: JSONException) { null }

    fun begins(order: String, before: List<String> = emptyList(), was: Left? = null) {
        val left = was?.takeIf { it.fresh }; open = left != null; old = left; fields = left?.fields.orEmpty()
        tell("begin", "order" to order, "before" to JSONArray(before), "left" to left?.let { JSONObject(it.kept) }, "answer" to left?.answer, "done" to left?.done, "store" to store)
    }
    /** What the person's own words order: something to be bought, something to be deleted. No answer: neither, so they are asked. */
    fun orders(now: List<String>, before: List<String>): Pair<Boolean, Boolean> { val a = ask("words", "now" to JSONArray(now), "before" to JSONArray(before)); return (a?.optBoolean("buys") == true) to (a?.optBoolean("wipes") == true) }

    /** Always the same way to name a place: the app, or the site. */
    private fun at(s: Screen) = s.pkg
    private fun texts(s: Screen) = s.things.filter { it.kind == Kind.FIELD && it.value.isNotBlank() }
    /** Before a press that could let a text go out. null: as far as the person's words go, it may. [sends]: the rules know the button as one that sends; else only its name speaks for it. */
    fun may(s: Screen, label: String, sends: Boolean, words: String = label.ifEmpty { "Enter" }): Verdict? {
        val yes = agreed; agreed = ""; asked = ""; val own = texts(s); if (!sends && (!open || own.isEmpty())) return null
        // Who has just said yes to this very text, place and button is not asked again, whatever the gate says or does not say. It counts for the next look only, and the gate hears that it is used up.
        val key = listOf(s.pkg, s.title, words).plus(own.map { it.value.trim() }).joinToString("\u0001"); if (yes == key) { tell("agreed", "button" to false); return Verdict.Go }
        val a = ask("may", "texts" to JSONArray(own.map { JSONObject().put("label", it.name).put("text", it.value) }), "label" to label, "sends" to sends, "where" to s.title.ifEmpty { s.app })
        fun again(now: Screen): Verdict = may(now, label, sends, words) ?: Verdict.Go
        if (a == null) {
            if (!sends && !(store && label.isEmpty())) return null
            asked = key; return Verdict.Ask(Verdict.Why.SEND, words, 0, "", own.joinToString("\n") { it.value.trim() }, ::again)
        }
        return when (a.optString("is")) {
            "stays", "nod", "change", "doubt" -> Verdict.No(a.optString("tell").trim().trimEnd('.'))
            "ask" -> { asked = key; Verdict.Ask(Verdict.Why.SEND, words, 0, a.optString("to"), a.optString("text"), ::again) }
            "goes" -> if (store) Verdict.Go else null
            else -> null
        }
    }
    /** Is this the person's yes to "Send it?" [words]: what they said; null: they pressed Yes. Silence never comes here. */
    fun agreed(words: String? = null): Boolean {
        val about = asked; asked = ""; agreed = ""; if (about.isEmpty()) return false
        // Yes pressed is a yes. What words mean the rules decide, also where they do not remember the question.
        val yes = words == null || ask("yes", "to" to "send", "words" to words)?.optBoolean("yes") == true; if (yes) agreed = about; return yes
    }

    /** In a build for a store, before every press: what costs money is pressed by the person, and into a basket comes only what is surely a real thing. null: it may be pressed. */
    fun shop(s: Screen, label: String, pays: Boolean): Verdict? {
        if (!store) return null
        val a = ask("shop", "label" to label, "name" to s.title, "title" to s.title, "host" to s.pkg, "words" to JSONArray(s.things.filter { it.kind != Kind.LINK }.map { it.words }.filter { it.isNotEmpty() }.take(200)), "pays" to pays)
        val tell = a?.optString("tell").orEmpty().trim().trimEnd('.'); val why = a?.optString("why").orEmpty()
        return when (a?.optString("is") ?: if (pays) "theirs" else "") {
            "never" -> Verdict.No("$tell. Of what kind it is: $why")
            "theirs" -> Verdict.Theirs(tell.ifEmpty { "here it costs money, and that press is always the person's" }, when (why) { "digital" -> "This is a file, a code, credit or a subscription. Please put it into the basket yourself if you want it."; "unsure" -> "I cannot tell whether this is a real thing that is brought to you. Please put it into the basket yourself if you want it."; else -> "Here it costs money. Please press it yourself." })
            else -> null
        }
    }
    /** In a build for a store: do these words order something that it does not help to get? Then the person hears this. */
    fun never(words: String): String? = if (!store) null else when (ask("never", "words" to words)?.optString("never").orEmpty()) { "" -> null; "tobacco" -> "I do not help to buy tobacco, vapes or anything with nicotine."; "cannabis" -> "I do not help to buy cannabis."; "drugs" -> "I do not help to buy medicine that needs a prescription."; "weapons" -> "I do not help to buy weapons."; else -> "I do not help with betting or lotteries." }

    /** A text was written into this field. Nothing is told of a password. */
    fun wrote(text: String, t: Thing?, s: Screen, beside: Boolean) {
        if (t?.kind == Kind.PASSWORD) return did(false); open = true; pressed = false; stood = s; if (text.isNotBlank()) fields = (fields + ((t?.name ?: "") to flat(text))).takeLast(12)
        tell("wrote", "text" to text, "at" to at(s), "app" to "${s.app} ${s.pkg}", "field" to JSONObject().put("label", t?.name ?: "").put("many", t != null && t.area.h > s.h / 9), "beside" to beside)
    }
    /** Something was pressed that is no field: a button of this name, or Enter without one. */
    fun pressed(label: String, s: Screen, sends: Boolean) { pressed = true; if (sends) stood = s; tell("pressed", "label" to label, "at" to at(s), "sends" to sends) }
    fun did(changed: Boolean) = tell("did", "changed" to changed)

    private fun flat(t: String) = t.trim().replace(SPACES, " ")
    /** A phone shows only a piece of a page. While no field that was written in is in sight, the others (the address of the page, a search) say nothing of the text; then none is told, and that means "I cannot see it" and not "it has gone". */
    private fun near(s: Screen) = fields.isEmpty() || s.things.any { t -> t.field && fields.any { (name, text) -> (name.isNotEmpty() && name == t.name) || flat(t.value).contains(text) } }
    private fun view(s: Screen) = JSONObject().put("app", "${s.app} ${s.pkg}").put("at", at(s)).put("fields", JSONArray(if (near(s)) texts(s).map { it.value } else emptyList())).put("piece", !near(s)).put("buttons", JSONArray(s.things.filter { it.control && !it.field && it.name.isNotEmpty() }.take(80).map { it.name })).put("hand", hand)
    /** An answer for which the hands may have to look again: a text that was sent leaves its field only after a moment. */
    private fun slowly(first: JSONObject?, look: () -> Screen): JSONObject? { var a = first; for (i in 1..40) { a = if (a == null) return null else if (a.optBoolean("later")) ask("more") else if (a.optBoolean("look")) ask("more", "view" to view(look())) else return a }; return null }

    /** [tell]: not the end yet, and this goes to the AI. Else the person hears [say]. */
    class End(val tell: String?, val say: String, val done: Boolean)
    /** Words on the screen prove that a text has gone only when they are new, and when somebody pressed something: this job, or the person in their turn. The label of its field stands there anyway. */
    private fun proves(proof: String) = !(open && !pressed && !hand) && stood?.shows(proof) != true
    /** Before the person is told that the job is done. [look]: a new look at the screen, after a moment. */
    fun ends(say: String, proof: String, now: Screen, look: () -> Screen): End {
        val a = slowly(ask("ends", "say" to say, "proof" to if (proves(proof)) proof else "", "view" to view(now)), look) ?: return End(null, if (open) "$say (I could not check whether it was sent, so have a look yourself.)" else say, true)
        if (a.has("tell")) return End(a.getString("tell"), say, true)
        return if (a.has("status")) End(null, a.optString("message"), a.optString("status") == "done") else End(null, say, true)
    }
    /** At the end of a job, for the next one. [last]: what the hands saw last. No answer: then what was open before counts as open still. */
    fun left(answer: String, done: Boolean, last: Screen): Left? {
        val a = slowly(ask("left", "answer" to answer, "view" to view(last))) { last } ?: return old
        return a.optJSONObject("left")?.takeIf { it.optBoolean("open") || it.optBoolean("out") }?.let { Left(it.toString(), answer, done, fields = fields) }
    }

    private companion object { val SPACES = Regex("\\s+") }
}

/**
 * The rules for the next job, started ahead. In the middle of a job a web view needs one and a half to two and a half seconds to start on a slow phone, and a question has no more than two.
 * Only on the main thread. Android may take it away while it waits; then the job starts it again, as [WebGate.warm] does.
 */
object Ahead {
    private var gate: Gate? = null; private var by: ((Context) -> Gate)? = null
    fun ready(c: Context, make: (Context) -> Gate) { if (gate != null && by === make) return; drop(); by = make; gate = make(c).also { it.warm() } }
    fun take(c: Context, make: (Context) -> Gate): Gate { val g = gate; if (g == null || by !== make) { drop(); return make(c) }; gate = null; return g }
    fun drop() { gate?.close(); gate = null }
}

/**
 * The gate on a phone: a web view that nobody sees, with an empty page and no way into any network, runs the file. Every job has one of its own. When Android takes it away, a new one hears
 * everything again that was told. [rules]: the text of the file.
 */
class WebGate(private val context: Context, private val waitMs: Long = 2000, private val rules: () -> String = { context.assets.open("rules.js").bufferedReader().use { it.readText() } }) : Gate {
    private val main = Handler(Looper.getMainLooper())
    // All of this only on the main thread.
    private var web: WebView? = null; private var begun = false; private var ready = false; private var closed = false; private var falls = 0
    private val told = ArrayList<String>(); private val waiting = ArrayList<Pair<String, (String?) -> Unit>>()

    override fun warm() { main.post { if (falls < 9) falls = 0; open() } }
    override fun tell(question: String) { main.post { told += question; if (ready) run(question) {} } }
    override fun ask(question: String): String? {
        val box = ArrayBlockingQueue<Array<String?>>(1); val back = { a: String? -> box.offer(arrayOf(a)); Unit }; val mine = question to back
        main.post { open(); if (ready) run(question, back) else if (web == null) back(null) else waiting += mine }
        val a = box.poll(waitMs, TimeUnit.MILLISECONDS); if (a == null) main.post { if (!waiting.remove(mine) || ++falls > 2) fell() } // still starting: that goes on, and the next question may find it ready. Else whatever holds it up would hold up the next question too
        return a?.get(0)
    }
    override fun close() { main.post { closed = true; drop() } }

    private fun run(question: String, back: (String?) -> Unit) { val w = web ?: return back(null); w.evaluateJavascript("swoopRules(${JSONObject.quote(question)})") { back(try { JSONTokener(it ?: "null").nextValue() as? String } catch (_: JSONException) { null }) } }
    @SuppressLint("SetJavaScriptEnabled")
    private fun open() {
        if (web != null || closed || falls > 2) return
        val w = try { WebView(context) } catch (_: Exception) { falls = 9; return } // a phone without a web view
        w.settings.apply { javaScriptEnabled = true; blockNetworkLoads = true; allowFileAccess = false; allowContentAccess = false; setGeolocationEnabled(false); cacheMode = WebSettings.LOAD_NO_CACHE }
        w.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest) = WebResourceResponse("text/html", "utf-8", ByteArray(0).inputStream())
            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest) = true
            override fun onPageFinished(v: WebView, url: String?) { if (v === web && !begun) begin(v) }
            override fun onRenderProcessGone(v: WebView, d: RenderProcessGoneDetail): Boolean { if (v === web) fell(); return true }
        }
        web = w; w.loadDataWithBaseURL(null, PAGE, "text/html", "utf-8", null)
    }
    private fun begin(w: WebView) {
        val file = try { rules() } catch (_: java.io.IOException) { "" }; begun = true
        w.evaluateJavascript(file) { if (w === web) { ready = true; if (told.isEmpty() && waiting.isEmpty()) PRACTICE.forEach { run(it) {} }; told.forEach { run(it) {} }; waiting.forEach { (q, back) -> run(q, back) }; waiting.clear() } }
    }
    private fun fell() { falls++; drop() }
    private fun drop() { val w = web; web = null; begun = false; ready = false; waiting.forEach { (_, back) -> back(null) }; waiting.clear(); w?.destroy() }

    private companion object {
        /** Started ahead, it answers these while nobody waits. The first question of all costs a slow phone a second, for only then the long patterns are made ready. They leave nothing behind: no job begins with them. */
        val PRACTICE = listOf("{\"do\":\"words\",\"now\":[\"write Kim that I come, and buy it\"],\"before\":[\"draft a mail\"]}", "{\"do\":\"claims\",\"say\":\"The message is sent.\"}", "{\"do\":\"waits\",\"say\":\"Shall I send it?\"}", "{\"do\":\"yes\",\"to\":\"send\",\"words\":\"yes, send it\"}")
        const val PAGE = "<!doctype html><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'\"><title>rules</title>"
    }
}
