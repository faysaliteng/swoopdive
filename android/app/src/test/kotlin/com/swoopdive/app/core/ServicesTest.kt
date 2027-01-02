package com.swoopdive.app.core

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class ServicesTest {
    private fun wrong(u: String) { try { Services.base(u); fail(u) } catch (_: Services.Wrong) {} }
    @Test fun `addresses are encrypted, or in the own network`() {
        assertEquals("https://api.openai.com/v1", Services.base("https://api.openai.com/v1/chat/completions")); assertEquals("http://127.0.0.1:8799/v1", Services.base("http://127.0.0.1:8799/v1")) // the test build reaches itself
        // The full version also reaches a computer in the next room, which has no certificate. What is for Google Play encrypts everything.
        if (Only.HOME) { assertEquals("http://192.168.1.20:11434", Services.base(" http://192.168.1.20:11434/ ")); assertEquals("http://desk.local:1234/v1", Services.base("http://desk.local:1234/v1")); assertTrue(Services.open("http://192.168.1.20:11434")) } else { wrong("http://192.168.1.20:11434"); wrong("http://desk.local:1234/v1") }
        wrong("http://api.example.com/v1"); wrong("ftp://x.y"); wrong("hello"); wrong("https://me:key@example.com"); wrong("http://192.168.1.20.example.com")
    }
    @Test fun `the format is found by the address or by trying`() {
        assertEquals(listOf(Door(Format.ANTHROPIC, "https://api.anthropic.com/v1")), Services.doors("https://api.anthropic.com/v1")); assertEquals("https://api.openai.com/v1/chat/completions", Services.doors("https://api.openai.com/v1").single().path)
        val d = Services.doors("https://ai.example.com"); assertEquals(Format.OPENAI, d[0].format); assertTrue(d.any { it.format == Format.ANTHROPIC }); assertTrue(d.all { it.path.startsWith("https://ai.example.com/") })
        assertEquals(Format.ANTHROPIC, Services.doors("https://ai.example.com/v1", "sk-ant-x")[0].format)
    }
    @Test fun `the key stands in the header and nowhere else`() {
        val t = Talk("system").apply { user("said", "screen", Picture("QUJD", 10, 20)) }
        for (d in listOf(Door(Format.OPENAI, "https://x.y/v1"), Door(Format.ANTHROPIC, "https://x.y/v1"))) { assertTrue(Formats.headers(d, "the-key").values.any { it.contains("the-key") }); assertFalse(Formats.body(d.format, "m", t, Bend()).toString().contains("the-key")) }
        assertFalse(AiAccount("https://x.y", "m", "the-key").toString().contains("the-key"))
    }
    @Test fun `both formats hold the words, the screen and the picture`() {
        val t = Talk("be brief").apply { user("done one", "Screen 1", Picture("QUJD", 10, 20)) }
        val o = Formats.body(Format.OPENAI, "m", t, Bend()); assertTrue(o.getBoolean("stream")); val om = o.getJSONArray("messages"); assertEquals("system", om.getJSONObject(0).getString("role")); assertTrue(om.toString().contains("data:image") && om.toString().contains("Screen 1") && om.toString().contains("done one"))
        val a = Formats.body(Format.ANTHROPIC, "m", t, Bend()); assertTrue(a.get("system").toString().contains("be brief")); assertTrue(a.has("max_tokens")); val am = a.getJSONArray("messages"); assertEquals("user", am.getJSONObject(0).getString("role")); assertTrue(am.toString().contains("base64") && am.toString().contains("Screen 1"))
    }
    @Test fun `a key says whose it is, and only when it is certain`() {
        for ((k, id) in listOf("sk-ant-api03-x" to "anthropic", "sk-proj-abc" to "openai", "xai-abc" to "xai", "pplx-abc" to "perplexity", "gsk_abc" to "groq", "AIzaSyabc" to "gemini", "sk-or-v1-abc" to "openrouter")) assertEquals(k, id, Services.whose(" $k ")?.id)
        for (k in listOf("sk-0123456789abcdef", "", "hello", "my sk-ant- key")) assertNull(k, Services.whose(k))
    }
    @Test fun `one switch hides the names of those who have not answered, and their keys then name nobody`() {
        val waiting = setOf("perplexity", "deepseek", "mistral", "groq", "qwen", "moonshot", "zai"); val all = Services.offered(true); val few = Services.offered(false)
        assertEquals(waiting, all.map { it.id }.toSet() - few.map { it.id }.toSet()); assertEquals(listOf("openai", "anthropic", "gemini", "openrouter", "xai", "other"), few.map { it.id }); assertEquals(Services.all, Services.offered(Only.WAITING))
        for (w in listOf("DeepSeek", "Mistral", "Perplexity", "Groq", "Z.ai", "GLM", "Moonshot", "Kimi", "Alibaba", "Qwen")) assertFalse(w, few.any { it.name.contains(w, true) })
        // Hidden or not: who types the address gets the same format and the same manner.
        for (s in all.filter { it.id in waiting }) { assertEquals(s, Services.at(s.url)); assertEquals(listOf(Door(s.format, s.url)), Services.doors(s.url)) }
    }
    @Test fun `OpenAI is told to keep nothing, and nobody else hears a word they do not know`() {
        val t = Talk("s").apply { user("x") }; fun b(d: Door) = AiClient(AiAccount(d.base, "m", "k")).body(d, t)
        for (s in Services.offered(true).filter { it.url.isNotEmpty() }) { val b = b(Door(s.format, s.url)); if (s.id == "openai") assertFalse(b.getBoolean("store")) else assertFalse(s.id, b.has("store")) }
        assertFalse(b(Door(Format.OPENAI, "https://ai.example.com/v1")).has("store")); assertEquals("none", b(Door(Format.OPENAI, "https://api.perplexity.ai/orchestrator/v1")).optString("reasoning_effort", "none"))
    }
    @Test fun `a model to begin with`() {
        assertEquals("claude-sonnet-5-6", Services.begin(listOf("claude-haiku-4-5", "claude-opus-5-6", "claude-sonnet-5-6"), Services.all.first { it.id == "anthropic" })); assertEquals("deepseek-chat", Services.begin(listOf("deepseek-chat", "deepseek-reasoner")))
        assertEquals("gpt-5-mini", Services.begin(listOf("gpt-4o-mini", "gpt-5", "gpt-5-mini", "gpt-5-nano", "text-embedding-3-small", "whisper-1"))); assertEquals("llama3", Services.begin(listOf("llama3"))); assertEquals("", Services.begin(emptyList()))
    }
    @Test fun `Perplexity hears in one word for all makers how long to think`() {
        val t = Talk("s").apply { user("x") }; fun b(m: String, e: Boolean) = Formats.body(Format.OPENAI, m, t, effort = e)
        assertEquals("none", b("deepseek/deepseek-v4", true).getString("reasoning_effort")); assertFalse(b("deepseek/deepseek-v4", true).has("thinking")); assertTrue(b("deepseek-chat", false).has("thinking")); assertEquals("low", b("openai/gpt-5.2", true).getString("reasoning_effort"))
        assertEquals(listOf(Door(Format.OPENAI, "https://api.perplexity.ai/orchestrator/v1")), Services.doors("https://api.perplexity.ai/orchestrator/v1"))
    }
    @Test fun `pieces of a stream`() {
        assertEquals("cli", Formats.read(Format.OPENAI, JSONObject("""{"choices":[{"delta":{"content":"cli"}}]}""").toString())); assertEquals("", Formats.read(Format.OPENAI, """{"choices":[],"usage":{"total_tokens":3}}""")); assertEquals("", Formats.read(Format.OPENAI, """{"choices":[{"delta":{"reasoning_content":"hmm"}}]}"""))
        assertEquals("ck", Formats.read(Format.ANTHROPIC, """{"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"ck"}}""")); assertEquals("", Formats.read(Format.ANTHROPIC, """{"type":"message_start","message":{}}"""))
        try { Formats.read(Format.OPENAI, """{"error":{"message":"busy","code":529}}"""); fail() } catch (_: AiError) {}
    }
}
