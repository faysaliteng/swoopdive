package com.swoopdive.app.test

import android.content.Context
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket

/**
 * For tests on a phone that reaches no real AI: a small server in the app itself, on the phone's own address only. It speaks the format of OpenAI and writes
 * its answers from a script, line by line, with a pause between the lines. It is set up like any other service: "Another service", http://127.0.0.1:8799/v1,
 * model "script". The job "test calculator" reads the part of that name in assets/scripts.txt; the job "do open Clock / look // stop ok" is its own script,
 * with / between lines and // between answers. The server also hands out the test page. None of this is in any other build.
 */
object FakeAi {
    const val URL = "http://127.0.0.1:8799/v1"; private const val PORT = 8799; const val TAG = "SwoopDiveTest"; private const val GAP = 120L
    /** What was last sent as a picture, to be looked at under /picture. */
    @Volatile var picture: ByteArray? = null
    private var server: ServerSocket? = null

    @Synchronized fun start(c: Context) {
        if (server != null) return
        val s = try { ServerSocket(PORT, 20, InetAddress.getByName("127.0.0.1")) } catch (e: java.io.IOException) { Log.i(TAG, "no scripted AI: ${e.message}"); return }; server = s
        Thread({ while (true) { val x = s.accept(); Thread({ try { x.use { serve(c, it) } } catch (e: java.io.IOException) { Log.i(TAG, "hung up on") } }, "fake-ai").start() } }, "fake-ai-server").apply { isDaemon = true }.start()
    }

    private fun answer(c: Context, m: JSONArray, asked: String): String {
        if (asked.contains("Write the word: ready")) return "ready"
        fun say(i: Int) = m.getJSONObject(i).let { o -> o.get("content").let { x -> if (x is JSONArray) (0 until x.length()).joinToString("\n") { x.getJSONObject(it).optString("text") } else x.toString() } }
        // The job stands in the first message; how many answers there were says which one is next.
        val job = Regex("^The job: (.*)$", RegexOption.MULTILINE).find((0 until m.length()).firstNotNullOfOrNull { i -> say(i).takeIf { m.getJSONObject(i).getString("role") == "user" } } ?: "")?.groupValues?.get(1)?.trim() ?: return "stop There is no job."
        val n = (0 until m.length()).count { m.getJSONObject(it).getString("role") == "assistant" }
        val all = if (job.startsWith("do ", true)) job.substring(3).split(Regex("\\s+//\\s+")).map { it.split(Regex("\\s+/\\s+")).joinToString("\n") } else {
            val name = job.removePrefix("Test ").removePrefix("test ").substringBefore(' ').trimEnd('.')
            val text = c.assets.open("scripts.txt").bufferedReader().readText(); val at = Regex("^# ${Regex.escape(name)}$", setOf(RegexOption.MULTILINE, RegexOption.IGNORE_CASE)).find(text) ?: return "stop There is no script of that name."
            text.substring(at.range.last + 1).substringBefore("\n# ").trim().split("\n---\n")
        }
        return all.getOrElse(n) { "stop The script is at its end." }
    }

    /** How many points of the last picture are red, and how many green. What is red on blacks.html is to be on no picture. */
    private fun colours(): String { val p = picture ?: return "no picture"; val b = android.graphics.BitmapFactory.decodeByteArray(p, 0, p.size); var red = 0; var green = 0
        for (y in 0 until b.height) for (x in 0 until b.width) { val k = b.getPixel(x, y); val r = k shr 16 and 255; val g = k shr 8 and 255; val u = k and 255; if (r > 130 && g < 110 && u < 110) red++; if (g > 110 && r < 90 && u < 110) green++ }
        return "red $red green $green of ${b.width} x ${b.height}" }

    private fun serve(c: Context, x: Socket) {
        val i = x.getInputStream(); fun line(): String { val b = StringBuilder(); while (true) { val n = i.read(); if (n < 0 || n == 10) break; if (n != 13) b.append(n.toChar()) }; return b.toString() }
        val first = line().split(' '); if (first.size < 2) return
        var long = 0; while (true) { val h = line(); if (h.isEmpty()) break; if (h.startsWith("content-length:", true)) long = h.substringAfter(':').trim().toInt() }
        val body = ByteArray(long); var n = 0; while (n < long) { val k = i.read(body, n, long - n); if (k < 0) break; n += k }
        val o = x.getOutputStream(); fun send(b: ByteArray) { o.write(b); o.flush() }
        fun send(t: String) = send(t.toByteArray())
        fun head(type: String) = send("HTTP/1.1 200 OK\r\ncontent-type: $type\r\nconnection: close\r\n\r\n")
        if (first[0] == "GET") Log.i(TAG, "GET ${first[1]}")
        if (first[0] == "GET") return when {
            first[1] == "/v1/models" -> { head("application/json"); send("{\"data\":[{\"id\":\"script\"}]}") }
            first[1] == "/picture" -> { head("image/jpeg"); send(picture ?: ByteArray(0)) }
            first[1] == "/colours" -> { head("text/plain"); send(colours()) }
            first[1].startsWith("/page/") -> { val b = c.assets.open("pages/" + first[1].removePrefix("/page/").substringBefore('?')).readBytes(); head("text/html; charset=utf-8"); send(b) } // the pages of the folder phones/pages, and blacks.html
            first[1].startsWith("/file/") -> { val f = first[1].removePrefix("/file/"); val b = ByteArray(240_000) { (it % 251).toByte() }; send("HTTP/1.1 200 OK\r\ncontent-type: ${if (f.endsWith(".pdf")) "application/pdf" else "application/octet-stream"}\r\ncontent-disposition: attachment; filename=\"$f\"\r\ncontent-length: ${b.size}\r\nconnection: close\r\n\r\n"); send(b) } // something to save
            first[1].startsWith("/probe") -> { val b = c.assets.open("probe.html").readBytes(); head("text/html; charset=utf-8"); send(b) } // only the version with its own browser has it
            first[1].startsWith("/test") -> { head("text/html; charset=utf-8"); send(c.assets.open("test.html").readBytes()) }
            else -> head("text/plain")
        }
        val m = JSONObject(String(body)).getJSONArray("messages"); val last = m.getJSONObject(m.length() - 1).get("content")
        val asked = if (last is JSONArray) (0 until last.length()).joinToString("\n") { val p = last.getJSONObject(it); if (p.getString("type") == "text") p.getString("text") else "[a picture, ${p.getJSONObject("image_url").getString("url").length} letters]" } else last.toString()
        asked.lines().forEach { Log.i(TAG, "AI is told: $it") }
        head("text/event-stream")
        for (l in answer(c, m, asked).split("\n")) {
            Log.i(TAG, "AI writes: $l")
            send("data: " + JSONObject().put("choices", JSONArray().put(JSONObject().put("index", 0).put("delta", JSONObject().put("content", l + "\n")))) + "\n\n"); Thread.sleep(GAP)
        }
        send("data: [DONE]\n\n")
    }
}
