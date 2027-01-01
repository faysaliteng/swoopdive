package com.swoopdive.app.core

import org.json.JSONArray
import org.json.JSONObject

/** A picture of the screen as it goes to the AI (JPEG, in Base64). */
class Picture(val base64: String, val w: Int, val h: Int)

/** The talk with the AI. It only grows, so that a service finds the known part in its cache; when it gets long, old screens go in one stroke. */
class Talk(val system: String, private val limit: Int = 30000) {
    class Turn(val mine: Boolean, var said: String, var screen: String = "", var picture: Picture? = null, var words: String = "") {
        fun text(): String = listOf(said, screen, words).filter { it.isNotBlank() }.joinToString("\n\n").ifBlank { if (mine) "(…)" else "Go on." }
    }
    val turns = ArrayList<Turn>()

    fun user(said: String, screen: String = "", picture: Picture? = null, words: String = "") {
        turns.add(Turn(false, said, screen, picture, words))
        // Older pictures say nothing about the screen now.
        val seen = turns.filter { it.picture != null }; if (seen.size > 2) seen.dropLast(2).forEach { it.picture = null; it.said += "\n(An older picture of the screen was here.)" }
    }
    fun answer(text: String) { turns.add(Turn(true, text)) }

    fun tokens() = turns.sumOf { tokens(it.text()) + if (it.picture != null) 1500 else 0 } + tokens(system)
    val long get() = tokens() > limit
    /** Everything the screens said before is left out; the next screen has to be told whole. true: something went. */
    fun cut(): Boolean {
        var any = false
        for (t in turns) if (!t.mine && (t.screen.isNotEmpty() || t.picture != null)) { t.screen = if (t.screen.isEmpty()) "" else LEFT_OUT; t.picture = null; any = true }
        if (turns.size > 40) { val first = turns.first(); val last = turns.takeLast(24).dropWhile { !it.mine }; turns.clear(); turns.add(first); turns.addAll(last) }
        return any
    }
    companion object {
        const val LEFT_OUT = "(What stood on the screen then is left out.)"
        /** About how many: four letters of Latin script are one, a sign of Chinese or Japanese is one of its own. */
        fun tokens(s: String): Int { val wide = s.count { it in '\u0e00'..'\u0eff' || it in '\u1100'..'\u11ff' || it in '\u3040'..'\u30ff' || it in '\u3400'..'\u9fff' || it in '\uac00'..'\ud7af' }; return ((s.length - wide) / 3.5 + wide).toInt() }
    }
}

/** What had to be left out of the question because a service did not take it. */
data class Bend(val plain: Boolean = false, val max: Int = 0, val blind: Boolean = false, val uncached: Boolean = false)

/** The two formats nearly every AI service speaks. */
object Formats {
    /** Models that think before they answer and take a word on how much. Left alone they think at "medium" or more, and the hands wait. */
    private val EFFORT = Regex("(?:^|[/:~])(?:gpt-(?:[5-9]|oss)|o[1-9](?:-|$)|gemini-(?:2\\.5|[3-9])|grok-|claude-[a-z]+-[5-9])", RegexOption.IGNORE_CASE)
    private val SWITCHED = Regex("deepseek|glm|kimi|qwen|hy\\d", RegexOption.IGNORE_CASE)

    fun headers(door: Door, key: String): Map<String, String> = buildMap {
        put("content-type", "application/json"); put("accept", "text/event-stream")
        val host = Regex("^https?://([^/:]+)").find(door.base)?.groupValues?.get(1) ?: ""
        if (door.format == Format.ANTHROPIC) {
            put("anthropic-version", "2023-06-01")
            if (key.isNotEmpty()) { put("x-api-key", key); if (!Regex("(?:^|\\.)anthropic\\.com$").containsMatchIn(host)) put("authorization", "Bearer $key") }
        } else if (key.isNotEmpty()) { put("authorization", "Bearer $key"); if (host.endsWith(".azure.com")) put("api-key", key) }
    }

    /** A step on a screen needs a quick look, not a long thought. */
    private fun wish(o: JSONObject, format: Format, model: String, effort: Boolean) {
        if (format == Format.ANTHROPIC && (model.contains("claude", true) || EFFORT.containsMatchIn(model))) o.put("output_config", JSONObject().put("effort", "low"))
        else if (EFFORT.containsMatchIn(model)) o.put("reasoning_effort", "low")
        else if (effort) { if (SWITCHED.containsMatchIn(model)) o.put("reasoning_effort", "none") } // one word for all makers; any other field is refused there
        else if (SWITCHED.containsMatchIn(model)) o.put("thinking", JSONObject().put("type", "disabled"))
    }

    fun body(format: Format, model: String, talk: Talk, bend: Bend = Bend(), effort: Boolean = false): JSONObject {
        val o = JSONObject().put("model", model).put("stream", true); val m = JSONArray()
        fun picture(t: Talk.Turn) = if (bend.blind) null else t.picture
        if (format == Format.OPENAI) {
            m.put(JSONObject().put("role", "system").put("content", talk.system))
            for (t in talk.turns) {
                val p = picture(t)
                val content: Any = if (p == null) t.text() else JSONArray().put(JSONObject().put("type", "text").put("text", t.text())).put(JSONObject().put("type", "image_url").put("image_url", JSONObject().put("url", "data:image/jpeg;base64,${p.base64}")))
                m.put(JSONObject().put("role", if (t.mine) "assistant" else "user").put("content", content))
            }
        } else {
            val mark = JSONObject().put("type", "ephemeral")
            o.put("max_tokens", if (bend.max > 0) bend.max else 8000)
            o.put("system", JSONArray().put(JSONObject().put("type", "text").put("text", talk.system).also { if (!bend.uncached) it.put("cache_control", mark) }))
            for ((i, t) in talk.turns.withIndex()) {
                val c = JSONArray(); picture(t)?.let { c.put(JSONObject().put("type", "image").put("source", JSONObject().put("type", "base64").put("media_type", "image/jpeg").put("data", it.base64))) }
                c.put(JSONObject().put("type", "text").put("text", t.text()).also { if (i == talk.turns.size - 1 && !bend.uncached) it.put("cache_control", mark) })
                m.put(JSONObject().put("role", if (t.mine) "assistant" else "user").put("content", c))
            }
        }
        o.put("messages", m)
        if (!bend.plain) wish(o, format, model, effort)
        return o
    }

    /** What can be put right after a refusal, so that the same question is asked again. null: nothing. */
    fun mend(status: Int, why: String, bend: Bend, talk: Talk, format: Format): Bend? {
        val has = talk.turns.any { it.picture != null } && !bend.blind
        if (status == 413 || status == 400 && Regex("too (?:long|large)|context[ _](?:window|length|size|limit)|maximum (?:context|prompt)", RegexOption.IGNORE_CASE).containsMatchIn(why)) return if (talk.cut()) bend else null
        if (has && status in setOf(400, 404, 415, 422) && Regex("image|vision|multimodal|modalit|picture", RegexOption.IGNORE_CASE).containsMatchIn(why)) return bend.copy(blind = true)
        if (status != 400 && status != 422) return null
        if (format == Format.ANTHROPIC && bend.max == 0 && why.contains("max_tokens", true)) return bend.copy(max = Regex("\\d{4,6}").findAll(why).map { it.value.toInt() }.filter { it < 8000 }.maxOrNull() ?: 4096)
        if (!bend.uncached && why.contains("cache_control", true)) return bend.copy(uncached = true)
        return if (!bend.plain) bend.copy(plain = true) else if (has) bend.copy(blind = true) else null
    }

    /** One message of the stream → the new letters of the answer. An error in the stream is thrown. */
    fun read(format: Format, data: String): String {
        if (data == "[DONE]" || data.isBlank()) return ""
        val j = try { JSONObject(data) } catch (_: Exception) { return "" }
        val e = j.opt("error"); if (e != null && e != JSONObject.NULL) throw AiError(0, (e as? JSONObject)?.optString("message").orEmpty().ifEmpty { e.toString() })
        if (format == Format.OPENAI) {
            val c = j.optJSONArray("choices")?.optJSONObject(0) ?: return ""; val d = c.optJSONObject("delta") ?: c.optJSONObject("message") ?: return ""
            return when (val t = d.opt("content")) { is String -> t; is JSONArray -> (0 until t.length()).joinToString("") { t.optJSONObject(it)?.optString("text").orEmpty() }; else -> "" }
        }
        return when (j.optString("type")) {
            "content_block_delta" -> j.optJSONObject("delta")?.takeIf { it.optString("type") == "text_delta" }?.optString("text").orEmpty()
            "message" -> j.optJSONArray("content")?.let { a -> (0 until a.length()).mapNotNull { a.optJSONObject(it) }.filter { it.optString("type") == "text" }.joinToString("") { it.optString("text") } }.orEmpty()
            else -> ""
        }
    }
}

class AiError(val status: Int, message: String) : Exception(message)
