package com.swoopdive.app.core

import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

/** Who answers: an address, a model and a key. The key goes to that address only, and into no message and no log. */
class AiAccount(val url: String, val model: String, val key: String, val door: Door? = null) { override fun toString() = "AiAccount($url, $model)" }

/** What the job needs of an AI: the answer comes in pieces, as it is written. */
interface Ai {
    /** [onText] gets each piece at once. The whole answer comes back. [stop] from another thread ends it early. */
    fun ask(talk: Talk, onText: (String) -> Unit): String
    fun stop()
    /** Called before each question: a [stop] after this counts for it, also when it has not begun yet. */
    fun ready()
    /** The service takes no pictures. */
    val blind: Boolean
    /** It only carries out a fixed command, and claims nothing that would have to be looked into. */
    val plain: Boolean get() = false
}

class AiClient(private val account: AiAccount, private val found: (Door) -> Unit = {}) : Ai {
    @Volatile private var open: HttpURLConnection? = null
    @Volatile private var stopped = false
    private var door: Door? = account.door
    private var bend = Bend()
    override val blind get() = bend.blind

    override fun ready() { stopped = false }
    override fun stop() { stopped = true; val c = open; open = null; if (c != null) Thread({ try { c.disconnect() } catch (_: Exception) {} }, "swoopdive-hang-up").start() }

    override fun ask(talk: Talk, onText: (String) -> Unit): String {
        val known = door; var last: AiError? = null
        for (d in if (known != null) listOf(known) else Services.doors(account.url, account.key)) {
            try { val a = askAt(d, talk, onText); if (known == null) { door = d; found(d) }; return a }
            catch (e: AiError) { last = e; if (known != null || e.status !in setOf(404, 405, 400, 501)) throw e }
        }
        throw last ?: AiError(0, "No answer.")
    }

    private fun askAt(d: Door, talk: Talk, onText: (String) -> Unit): String {
        var busy = 0; var broke = 0; var any = false
        while (true) {
            if (stopped) return ""
            try { return once(d, talk) { any = true; onText(it) } }
            catch (e: AiError) {
                if (stopped) return ""
                val next = Formats.mend(e.status, e.message ?: "", bend, talk, d.format)
                if (next != null) { bend = next; continue }
                // Too many at once, or a moment's trouble there: a little later once more.
                if ((e.status == 429 || e.status in 500..599) && busy < 3) { busy++; nap(700L * busy * busy); continue }
                // It said yes and then failed before the first letter: once more, and then without the picture, which may be what it cannot read.
                if (e.status == 0 && !any && broke < 2) { broke++; if (broke == 2) { if (bend.blind || talk.turns.none { it.picture != null }) throw e; bend = bend.copy(blind = true) }; nap(400); continue }
                throw e
            }
        }
    }
    private fun nap(ms: Long) { val end = System.currentTimeMillis() + ms; while (!stopped && System.currentTimeMillis() < end) Thread.sleep(50) }

    /** OpenAI is told with every question that it is not to keep the answer. */
    internal fun body(d: Door, talk: Talk) = Services.at(d.base).let { s -> Formats.body(d.format, account.model, talk, bend, s?.effort == true).apply { if (s?.id == "openai") put("store", false) } }

    private fun once(d: Door, talk: Talk, onText: (String) -> Unit): String {
        val c = URL(d.path).openConnection() as HttpURLConnection; open = c
        val all = StringBuilder()
        try {
            c.requestMethod = "POST"; c.doOutput = true; c.connectTimeout = 15000; c.readTimeout = 90000
            c.instanceFollowRedirects = false // the key goes to this address and to no other
            Formats.headers(d, account.key).forEach { (k, v) -> c.setRequestProperty(k, v) }
            val bytes = body(d, talk).toString().toByteArray(); c.setFixedLengthStreamingMode(bytes.size)
            c.outputStream.use { it.write(bytes) }
            val status = c.responseCode
            if (status !in 200..299) throw AiError(status, clean(told(c, status)))
            val stream = c.inputStream.bufferedReader()
            if (!(c.contentType ?: "").contains("event-stream", true)) { // the whole answer at once
                val t = Formats.read(d.format, stream.readText()); if (t.isNotEmpty()) { all.append(t); onText(t) }; return all.toString()
            }
            while (!stopped) {
                val l = stream.readLine() ?: break
                if (!l.startsWith("data:")) continue
                val data = l.substring(5).trim(); if (data == "[DONE]") break
                val t = Formats.read(d.format, data); if (t.isNotEmpty()) { all.append(t); onText(t) }
            }
        } catch (e: AiError) { throw AiError(e.status, clean(e.message ?: "")) }
        catch (e: IOException) { if (stopped) return all.toString(); throw AiError(-1, "No connection to ${Services.nameOf(account.url)}: ${clean(e.message ?: e.javaClass.simpleName)}") }
        finally { open = null; if (stopped) Thread({ try { c.disconnect() } catch (_: Exception) {} }, "swoopdive-hang-up").start() }
        return all.toString()
    }
    private fun told(c: HttpURLConnection, status: Int): String {
        val t = try { c.errorStream?.bufferedReader()?.use { it.readText().take(3000) } ?: "" } catch (_: IOException) { "" }
        val m = try { val j = JSONObject(t); (j.opt("error") as? JSONObject)?.optString("message") ?: j.optString("error").ifEmpty { j.optString("message") } } catch (_: Exception) { t }
        return "The service said ${status}${if (status == 401 || status == 403) " (the key is not accepted)" else ""}: ${(m ?: t).take(400)}"
    }
    /** A service may repeat the key in what it says. */
    private fun clean(t: String) = if (account.key.length > 5) t.replace(account.key, "•••") else t

    companion object {
        /** The models the service lists. */
        fun models(account: AiAccount): List<String> {
            var last: Exception = AiError(0, "No answer.")
            for (d in Services.doors(account.url, account.key)) {
                val c = URL(d.base + "/models").openConnection() as HttpURLConnection
                try {
                    c.connectTimeout = 10000; c.readTimeout = 15000; c.instanceFollowRedirects = false
                    Formats.headers(d, account.key).filterKeys { it != "content-type" && it != "accept" }.forEach { (k, v) -> c.setRequestProperty(k, v) }
                    if (c.responseCode !in 200..299) { last = AiError(c.responseCode, "The service said ${c.responseCode}."); continue }
                    val a = JSONObject(c.inputStream.bufferedReader().use { it.readText() }).optJSONArray("data") ?: continue
                    return (0 until a.length()).mapNotNull { a.optJSONObject(it)?.optString("id")?.removePrefix("models/") }.filter { it.isNotEmpty() && !Regex("embed|whisper|tts|image|audio|moderation|rerank", RegexOption.IGNORE_CASE).containsMatchIn(it) }.sorted()
                } catch (e: IOException) { last = AiError(-1, "No connection to ${Services.nameOf(account.url)}.") } catch (e: org.json.JSONException) { last = AiError(0, "This address does not list models.") } finally { c.disconnect() }
            }
            throw last
        }
    }
}
