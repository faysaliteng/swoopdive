package com.swoopdive.app.core

import com.swoopdive.app.BuildConfig
import java.net.URI

enum class Format { OPENAI, ANTHROPIC }

/** An AI service known by name. Every other address works too; its format is found by trying. */
/** [key]: how its keys begin. [waits]: its maker has not said yet that its name may stand in an app of a store, see [Only.WAITING]. [model]: the one to begin with, where the list of the service does not say which is meant for this. */
data class Service(val id: String, val name: String, val url: String, val format: Format = Format.OPENAI, val key: Regex? = null, val model: String = "", val effort: Boolean = false, val waits: Boolean = false)

/** A place where an address may answer. */
data class Door(val format: Format, val base: String) { val path get() = base + if (format == Format.OPENAI) "/chat/completions" else "/messages" }

object Services {
    private val known = listOf(
        Service("openai", "OpenAI", "https://api.openai.com/v1", key = Regex("^sk-(?:proj|svcacct|admin)-")),
        Service("anthropic", "Anthropic", "https://api.anthropic.com/v1", Format.ANTHROPIC, Regex("^sk-ant-"), "claude-sonnet-5-6"),
        Service("gemini", "Google Gemini", "https://generativelanguage.googleapis.com/v1beta/openai", key = Regex("^(?:AIza|AQ\\.)")),
        Service("openrouter", "OpenRouter", "https://openrouter.ai/api/v1", key = Regex("^sk-or-")),
        Service("perplexity", "Perplexity", "https://api.perplexity.ai/orchestrator/v1", key = Regex("^pplx-"), effort = true, waits = true),
        Service("xai", "Grok by SpaceXSI (formerly xAI)", "https://api.x.ai/v1", key = Regex("^xai-")),
        Service("deepseek", "DeepSeek", "https://api.deepseek.com/v1", waits = true),
        Service("mistral", "Mistral", "https://api.mistral.ai/v1", waits = true),
        Service("groq", "Groq", "https://api.groq.com/openai/v1", key = Regex("^gsk_"), waits = true),
        Service("qwen", "Alibaba (Qwen)", "https://dashscope-intl.aliyuncs.com/compatible-mode/v1", waits = true),
        Service("moonshot", "Moonshot (Kimi)", "https://api.moonshot.ai/v1", waits = true),
        Service("zai", "Z.ai (GLM)", "https://api.z.ai/api/paas/v4", key = Regex("^[0-9a-f]{32}\\.\\w{16}$"), waits = true),
        Service("other", if (Only.HOME) "Another service, or my own computer" else "Another service", ""),
    )
    /** The services that are offered by name. Every other one is reached by its address. */
    fun offered(waiting: Boolean) = known.filter { waiting || !it.waits }
    val all = offered(Only.WAITING)
    /** What is known of the service at this address, whether its name is shown or not. */
    fun at(base: String): Service? = known.firstOrNull { it.url == base }

    /** Whose key is this? Only when its form says so for certain. */
    fun whose(key: String): Service? = key.trim().let { k -> all.firstOrNull { it.key?.containsMatchIn(k) == true } }

    private val NO_CHAT = Regex("embed|whisper|tts|audio|realtime|image|dall|moderation|transcri|search|guard|rerank|ocr|video|veo|imagen|sora|speech|vision-preview|instruct|base|robotics|live|deep-research|codex|aqa|gemma", RegexOption.IGNORE_CASE)
    private val QUICK = Regex("mini|flash|fast|haiku|sonnet|small|turbo|chat|air|lite", RegexOption.IGNORE_CASE); private val LEAST = Regex("nano|tiny|lite|[._-][1-4]b|preview|exp|beta|\\d{4}-?\\d{2}-?\\d{2}|-\\d{4}$", RegexOption.IGNORE_CASE)
    /**
     * Which model to begin with: a quick one of the newest kind, because a phone is worked with step by step. The person can choose another at any time.
     * The names in a list differ with each service, so this is only a first guess; "Save and try" shows whether it answers.
     */
    fun begin(list: List<String>, s: Service? = null): String {
        if (s != null && s.model in list) return s.model
        val can = list.filter { !NO_CHAT.containsMatchIn(it) }.ifEmpty { list }
        fun number(m: String) = Regex("\\d+(?:\\.\\d+)?").find(m)?.value?.toDoubleOrNull()?.takeIf { it < 100 } ?: 0.0
        return can.maxWithOrNull(compareBy<String>({ if (LEAST.containsMatchIn(it)) 0 else 1 }, { if (QUICK.containsMatchIn(it)) 1 else 0 }, { number(it) }, { -it.length })) ?: ""
    }

    private val HERE = Regex("^(?:localhost|127\\.0\\.0\\.1|\\[::1])$")
    /** The person's own network, by its number or its .local name: a computer in the next room has no certificate. */
    private val NEAR = Regex("^(?:10\\.\\d+\\.\\d+\\.\\d+|192\\.168\\.\\d+\\.\\d+|172\\.(?:1[6-9]|2\\d|3[01])\\.\\d+\\.\\d+|[a-z0-9-]+\\.local)$", RegexOption.IGNORE_CASE)

    class Wrong(message: String) : Exception(message)

    /** The address as the service gives it, checked: encrypted, or in the person's own four walls; no password in it. */
    fun base(url: String): String {
        val u = try { URI(url.trim()) } catch (_: Exception) { throw Wrong("This is not a web address.") }
        val host = u.host ?: throw Wrong("This is not a web address.")
        val near = HERE.matches(host) && (Only.HOME || BuildConfig.DEBUG) || Only.HOME && NEAR.matches(host)
        if (!(u.scheme.equals("https", true) || u.scheme.equals("http", true) && near)) throw Wrong("The address must begin with https://." + if (Only.HOME) " Only a computer in your own network may do without." else "")
        if (u.rawUserInfo != null) throw Wrong("Put the key into its own field, not into the address.")
        val port = if (u.port > 0) ":${u.port}" else ""
        return ("${u.scheme.lowercase()}://$host$port${u.rawPath ?: ""}").trimEnd('/').replace(Regex("/(?:chat/completions|messages|responses|models)$"), "").trimEnd('/')
    }
    /** Does this address go through the own network without encryption? */
    fun open(url: String) = Only.HOME && url.trim().startsWith("http://", true) && !HERE.matches(try { URI(url.trim()).host ?: "" } catch (_: Exception) { "" })

    fun nameOf(url: String): String { val b = try { base(url) } catch (_: Wrong) { return "" }; return all.firstOrNull { it.url == b }?.name ?: (URI(b).host ?: "") }

    /** Where an address may answer, the likely place first. All of them are at the same address, so the key never goes anywhere else. */
    fun doors(url: String, key: String = ""): List<Door> {
        val b = base(url); val said = url.trim().trimEnd('/'); val path = URI(b).rawPath ?: ""
        val v = Regex("/v\\d+[a-z0-9]*(?:/|$)", RegexOption.IGNORE_CASE).containsMatchIn(path); val with1 = if (v) b else "$b/v1"
        val a = listOf(Door(Format.ANTHROPIC, with1)); val o = if (v) listOf(Door(Format.OPENAI, b)) else if (path.isEmpty()) listOf(Door(Format.OPENAI, with1), Door(Format.OPENAI, b)) else listOf(Door(Format.OPENAI, b), Door(Format.OPENAI, with1))
        if (said.endsWith("/messages")) return a
        if (said.endsWith("/chat/completions")) return listOf(Door(Format.OPENAI, b))
        at(b)?.let { return listOf(Door(it.format, b)) }
        return if (Regex("anthropic|claude", RegexOption.IGNORE_CASE).containsMatchIn(b) || key.trim().startsWith("sk-ant-")) a + o else o + a
    }
}
