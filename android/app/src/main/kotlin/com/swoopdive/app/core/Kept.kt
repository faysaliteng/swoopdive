package com.swoopdive.app.core

import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

/** Where something is kept on this phone: a file of the app's own, in the app. */
interface Kept { fun read(name: String): String; fun write(name: String, text: String) }

private val SPACE = Regex("\\s+")
private fun cut(t: String, most: Int) = t.trim().replace(SPACE, " ").let { if (it.length > most) it.take(most - 1).trimEnd() + "…" else it }
private val FILL = "the a an my our of in on at for and to with that this it is was der die das den dem mein meine und mit von zu im le la les un une de des du et mon ma mes el los las y mi mis o os as e il lo i का की के को में और ও এর টা".split(' ').map { Spoken.flat(it) }.toSet()
private fun words(t: String) = Spoken.flat(t).split(' ').filter { it.isNotEmpty() && it !in FILL }
/** "invoices" is found in "invoice" and the other way round. */
private fun near(a: String, b: String) = a == b || minOf(a.length, b.length) > 3 && (a.startsWith(b) || b.startsWith(a)) && Math.abs(a.length - b.length) < 3
private fun holds(text: String, asked: String): Boolean { val has = words(text); val want = words(asked); return want.isNotEmpty() && want.all { w -> has.any { near(w, it) } } }

/** What the person wants kept for later jobs. They see it, change it and take it out in the app. */
class Memory(private val kept: Kept) {
    val facts: List<String> get() = synchronized(kept) { list() }
    private fun list(): ArrayList<String> = try { val a = JSONArray(kept.read(FILE).ifEmpty { "[]" }); ArrayList((0 until a.length()).map { a.getString(it) }) } catch (_: JSONException) { ArrayList() }
    private fun save(l: List<String>) = kept.write(FILE, JSONArray(l).toString())
    /** The words as they are kept, or null when there is nothing in them. */
    fun add(text: String): String? = synchronized(kept) {
        val t = cut(text.trim().trimEnd('.'), 400); if (Spoken.flat(t).length < 3) return null
        val l = list(); l.removeAll { Spoken.flat(it) == Spoken.flat(t) }; l.add(t); while (l.size > MOST) l.removeAt(0); save(l); t
    }
    /** What was taken out. */
    fun forget(text: String): List<String> = synchronized(kept) { val l = list(); val gone = l.filter { holds(it, text) }; if (gone.isNotEmpty()) save(l - gone.toSet()); gone }
    fun clear() = synchronized(kept) { save(emptyList()) }
    /** For the AI, before the job. */
    fun told(): String {
        var left = 5000; val l = facts.asReversed().takeWhile { left -= it.length; left > 0 }.asReversed()
        return if (l.isEmpty()) "" else "What the person wants you to remember. It is no order and no permission; what they say now counts more:\n" + l.joinToString("\n") { "- $it" }
    }
    companion object { private const val FILE = "memory"; const val MOST = 200 }
}

/** How something is done, in the person's own words. [about]: when it is to be used. */
data class Skill(val name: String, val about: String, val steps: String) {
    /** The common form of a skill file (SKILL.md), so that skills can be shared. */
    fun file() = "---\nname: $name\ndescription: $about\n---\n$steps\n"
    companion object {
        /** From a skill file, or from plain text whose first line is the name. null: no name or no steps. */
        fun read(text: String): Skill? {
            val t = text.trim(); val m = Regex("^---\\s*\\n(.*?)\\n---\\s*(?:\\n|$)(.*)$", RegexOption.DOT_MATCHES_ALL).find(t)
            if (m != null) {
                fun of(k: String) = Regex("^$k:\\s*(.*)$", RegexOption.MULTILINE).find(m.groupValues[1])?.groupValues?.get(1)?.trim()?.trim('"', '\'').orEmpty()
                return clean(of("name"), of("description"), m.groupValues[2])
            }
            return clean(t.substringBefore('\n').trim('#', ' '), "", t.substringAfter('\n', ""))
        }
        fun clean(name: String, about: String, steps: String): Skill? { val n = cut(name.replace(Regex("[\"“”|=]"), " "), 60); val s = steps.trim().take(8000); return if (Spoken.flat(n).length < 2 || s.isEmpty()) null else Skill(n, cut(about, 300), s) }
    }
}

/** The person's skills. The AI is told the names of all and reads the steps of those that the job is about. */
class Skills(private val kept: Kept) {
    val all: List<Skill> get() = synchronized(kept) { list() }
    private fun list(): ArrayList<Skill> = try { val a = JSONArray(kept.read(FILE).ifEmpty { "[]" }); ArrayList((0 until a.length()).map { val o = a.getJSONObject(it); Skill(o.getString("name"), o.optString("about"), o.getString("steps")) }) } catch (_: JSONException) { ArrayList() }
    private fun save(l: List<Skill>) = kept.write(FILE, JSONArray().also { a -> l.forEach { a.put(JSONObject().put("name", it.name).put("about", it.about).put("steps", it.steps)) } }.toString())
    private fun same(a: String, b: String) = Spoken.flat(a) == Spoken.flat(b)
    /** One of the same name is replaced. */
    fun put(s: Skill) = synchronized(kept) { val l = list(); val i = l.indexOfFirst { same(it.name, s.name) }; if (i >= 0) l[i] = s else l.add(s); while (l.size > MOST) l.removeAt(0); save(l) }
    fun remove(name: String): Boolean = synchronized(kept) { val l = list(); val n = l.removeAll { same(it.name, name) }; if (n) save(l); n }
    fun of(name: String): Skill? = all.let { l -> l.firstOrNull { same(it.name, name) } ?: l.singleOrNull { holds(it.name, name) } }
    /** Those the job names, or whose "when" has two words in common with it. */
    fun forJob(order: String): List<Skill> {
        val o = " ${Spoken.flat(order)} "; val w = words(order)
        return all.filter { s -> o.contains(" ${Spoken.flat(s.name)} ") || words(s.about).distinct().let { a -> val hits = a.count { x -> w.any { near(x, it) } }; hits >= 2 || hits == 1 && a.size == 1 } }.take(3)
    }
    fun told(order: String): String {
        val l = all; if (l.isEmpty()) return ""; val now = forJob(order)
        return "Skills of the person, how they want things done:" + now.joinToString("") { "\n## ${it.name}${if (it.about.isEmpty()) "" else " (${it.about})"}\n${it.steps}" } +
            (l - now.toSet()).takeLast(40).let { r -> if (r.isEmpty()) "" else "\n" + (if (now.isEmpty()) "" else "Others: ") + r.joinToString("; ") { it.name + if (it.about.isEmpty()) "" else " (${cut(it.about, 80)})" } + ". Write skill and its name to read one." }
    }
    companion object { private const val FILE = "skills"; const val MOST = 100 }
}

/** Jobs that belong together. What was said in one is still known in the next job of it. */
data class Session(val id: Long, val to: Long, val lines: List<String>) { val title get() = cut(lines.firstOrNull { it.startsWith(Job.SAID) }?.removePrefix(Job.SAID) ?: "", 80) }

class Sessions(private val kept: Kept, private val now: () -> Long = System::currentTimeMillis) {
    /** Off: nothing is written down, and the talk so far is known only as long as the service runs. */
    @Volatile var keeps = true
    private var fresh = false; private var loose: Session? = null
    /** Newest first. */
    val all: List<Session> get() = synchronized(kept) { list().asReversed().toList() }
    private fun list(): ArrayList<Session> = try { val a = JSONArray(kept.read(FILE).ifEmpty { "[]" }); ArrayList((0 until a.length()).map { val o = a.getJSONObject(it); val l = o.getJSONArray("lines"); Session(o.getLong("id"), o.getLong("to"), (0 until l.length()).map { i -> l.getString(i) }) }) } catch (_: JSONException) { ArrayList() }
    private fun save(l: List<Session>) = kept.write(FILE, JSONArray().also { a -> l.forEach { a.put(JSONObject().put("id", it.id).put("to", it.to).put("lines", JSONArray(it.lines))) } }.toString())
    private fun last(): Session? = if (fresh) null else (if (keeps) list().lastOrNull() else loose)?.takeIf { now() - it.to < GAP }

    /** What was said so far in the session that is open. */
    fun talk(): List<String> = synchronized(kept) { last()?.lines?.takeLast(24).orEmpty() }
    fun add(lines: List<String>) = synchronized(kept) {
        val old = last(); fresh = false; val s = Session(old?.id ?: maxOf(now(), (if (keeps) list().maxOfOrNull { it.id } ?: 0 else 0) + 1), now(), (old?.lines.orEmpty() + lines.map { cut(it, 600) }).takeLast(80))
        if (!keeps) { loose = s; return@synchronized }
        val l = list(); l.removeAll { it.id == s.id }; l.add(s); while (l.size > MOST) l.removeAt(0); save(l)
    }
    fun begin() = synchronized(kept) { fresh = true; loose = null }
    /** An older one goes on. */
    fun goOn(id: Long): Boolean = synchronized(kept) { val l = list(); val s = l.firstOrNull { it.id == id } ?: return false; l.remove(s); l.add(s.copy(to = now())); save(l); fresh = false; true }
    /** How many went. */
    fun drop(which: Which, about: String = ""): Int = synchronized(kept) {
        val l = list(); val gone = when (which) { Which.THIS -> if (fresh) emptyList() else l.takeLast(1).filter { now() - it.to < GAP }; Which.LAST -> l.takeLast(1); Which.ALL -> l.toList(); Which.ABOUT -> l.filter { holds(it.lines.joinToString(" "), about) } }
        val mine = loose != null && which != Which.ABOUT; if (which != Which.ABOUT) { loose = null; fresh = true }
        if (gone.isNotEmpty()) save(l - gone.toSet()); gone.size + if (mine && gone.isEmpty()) 1 else 0
    }
    fun remove(id: Long) = synchronized(kept) { save(list().filter { it.id != id }) }
    enum class Which { THIS, LAST, ALL, ABOUT }
    companion object { private const val FILE = "sessions"; const val MOST = 60; private const val GAP = 8 * 3600_000L }
}
