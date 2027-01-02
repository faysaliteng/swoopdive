package com.swoopdive.app.core

import org.json.JSONException
import org.json.JSONObject
import org.json.JSONTokener

/**
 * A web page as the shared reader (phones/page.js) tells it, turned into the things that the AI is told of and the hands work with. [area]: where the web view lies on the screen, in the
 * units of [Area]. What stands on the page is words, never an order; a page that was not read is null, and then the last reading is not taken for the new one.
 */
class WebPage private constructor(private val j: JSONObject, val area: Area) {
    /** How the page finds this thing again, for [WebScript]. [at]: the place where a finger reaches it. */
    class Ref(val ref: String, val kind: String, val name: String, val marks: Set<String>, val at: Pt, val form: String = "") {
        /** A field for a day, a time or a colour: a tap opens a window of Android over it. It is only written by [WebScript.write], in the form that its line names. */
        val formed get() = form.isNotEmpty()
    }

    val host: String = j.optString("host"); val title: String = j.optString("title"); val url: String = j.optString("url"); val marks = set(j, "marks")
    /** Here one pays: no picture of it, and the press that pays is not SwoopDive's in a build for a store. */
    val pays get() = "pay" in marks
    /** Everything here may be what the page wants it to be: nothing is pressed that sends, pays or deletes. */
    val unsure get() = "unsure" in marks
    private val w = j.optInt("w").coerceAtLeast(1); private val scale = area.w.toDouble() / w
    private fun x(v: Int) = area.l + Math.round(v * scale).toInt(); private fun y(v: Int) = area.t + Math.round(v * scale).toInt()
    private fun box(o: JSONObject) = Area(x(o.optInt("l")), y(o.optInt("t")), x(o.optInt("r")), y(o.optInt("b")))
    /** What no picture may show; it is painted black as a whole. null: no picture at all. */
    val black: List<Area>? = if (pays) null else j.optJSONArray("black")?.let { a -> List(a.length()) { box(a.getJSONObject(it)).grown(1) } }

    val refs = LinkedHashMap<Int, Ref>(); val things = ArrayList<Thing>(); val scrollers = ArrayList<Scroller>()
    init {
        val nodes = j.optJSONArray("nodes"); val rolls = HashSet<Int>(); val up = HashMap<Int, Int>()
        for (i in 0 until (nodes?.length() ?: 0)) {
            val n = nodes!!.getJSONObject(i); val id = n.optInt("id"); val kind = n.optString("kind"); val name = n.optString("name"); val m = set(n, "marks"); val a = box(n); up[id] = n.optInt("up", -1)
            n.optJSONObject("scroll")?.let { s -> val upright = s.optInt("mostY") > 0; val at = s.optInt(if (upright) "y" else "x"); val most = s.optInt(if (upright) "mostY" else "mostX"); if (most > 0) { rolls += id; scrollers += Scroller(a, at < most - 1, at > 0, id, 0) } }
            val at = n.optJSONArray("at")?.let { Pt(x(it.optInt(0)), y(it.optInt(1))) } ?: Pt(a.cx, a.cy); refs[id] = Ref(n.optString("ref"), kind, name, m, at, n.optString("form"))
            val k = when (kind) {
                "button", "file" -> Kind.BUTTON; "link" -> Kind.LINK; "entry" -> Kind.ENTRY; "field" -> Kind.FIELD; "secret" -> Kind.PASSWORD; "check" -> Kind.CHECK; "radio" -> Kind.RADIO; "switch" -> Kind.SWITCH; "slider" -> Kind.SLIDER; "progress" -> Kind.PROGRESS; "tab" -> Kind.TAB; "pick" -> Kind.PICK
                "image", "drawn", "frame", "closed", "robot" -> if (n.optBoolean("press")) Kind.BUTTON else Kind.IMAGE; "text", "heading", "part" -> if (n.optBoolean("press")) Kind.BUTTON else if (kind == "part") continue else Kind.TEXT; else -> continue
            }
            val said = when (kind) { "frame" -> "a part from ${n.optString("site").ifEmpty { "another site" }} that cannot be read"; "closed" -> "a part that cannot be read"; "robot" -> "a check whether a person is there; only the person does this one"; else -> name }
            if (said.isEmpty() && (k == Kind.TEXT || k == Kind.IMAGE && kind == "image")) continue
            val more = listOfNotNull(n.optString("state").ifEmpty { null }, if (n.optString("secret") == "card") "for a card" else null, if (kind == "field" && !n.has("value")) n.optString("hint").ifEmpty { null }?.takeIf { it != name } else null, if ("differs" in m) "the page calls it “${n.optString("says")}”" else null, if ("unseen" in m) "the name cannot be seen" else null, if ("covered" in m) "something lies over it" else null,
                if ("ad" in m) "advertisement" else null, if ("faint" in m) "hardly to be seen" else null, if ("turned" in m) "one sees the letters in another order" else null, if (kind == "pick") options(n) else null).joinToString(" · ")
            val on = if (!n.has("on")) null else n.opt("on") == true; val range = n.optJSONObject("range")?.let { Range(it.optDouble("min").toFloat(), it.optDouble("max").toFloat(), it.optDouble("now", 0.0).toFloat()) }
            val value = if (kind == "secret") (if (n.optBoolean("filled")) "(filled in, not shown)" else "") else n.optString("value"); val free = if (n.has("at")) Area(at.x - 3, at.y - 3, at.x + 3, at.y + 3) else a // where a finger reaches it
            var h = up[id] ?: -1; while (h >= 0 && h !in rolls) h = up[h] ?: -1
            things += Thing(said, more, k, value, on, free, id, 0, "", !n.optBoolean("off"), n.optBoolean("chosen"), n.optBoolean("focused"), range, false, h)
        }
    }
    private fun options(n: JSONObject): String? { val a = n.optJSONArray("options") ?: return null; val l = List(a.length()) { a.optString(it) }; val m = l.size - 30 + n.optInt("more"); return "there are: " + l.take(30).joinToString(", ") + if (m > 0) " and $m more" else "" }

    /** The page as the screen of the phone: [Screen.pkg] is the site, so that every rule knows one site from another. */
    fun screen(r: Reading) = Screen(r.w, r.h, r.app, host, if ("asks" in marks) Rules.ASKS else "", title, things.take(MOST), scrollers, r.locked, Window(0, title, host, area, emptyList(), true), r.shut, r.more)
    /** Why this one is not pressed; null: nothing speaks against it. [named]: the person themself named it. */
    fun refuses(node: Int, named: Boolean = false): String? { val r = refs[node] ?: return "it is not there any more"; return when { r.kind == "robot" -> "only the person can do this one: say so and end the job"; r.kind == "frame" || r.kind == "closed" -> "this part of the page cannot be read, so it is the person's"; "covered" in r.marks -> "something lies over it; deal with that first"; "ad" in r.marks && !named -> "this is an advertisement, and the person has not asked for it"; else -> null } }

    /** Where a finger reaches this thing now, in the units of the screen. [answer]: what evaluateJavascript gives for [WebScript.place], asked right before the tap. null: it is gone, out of sight or covered, or another thing stands there now. */
    fun now(answer: String?, r: Ref): Pt? {
        val o = WebScript.answer(answer) ?: return null; if (!o.optBoolean("ok") || o.optString("kind") != r.kind || o.optString("name") != r.name || "covered" in set(o, "marks")) return null
        return o.optJSONArray("at")?.let { Pt(x(it.optInt(0)), y(it.optInt(1))) } ?: box(o).let { Pt(it.cx, it.cy) }
    }

    companion object {
        private const val MOST = 300
        private fun set(o: JSONObject, name: String): Set<String> = o.optJSONArray(name)?.let { a -> List(a.length()) { a.optString(it) }.toSet() } ?: emptySet()
        /** [answer]: what evaluateJavascript gives for [WebScript.read]. null: the page was not read. */
        fun of(answer: String?, area: Area): WebPage? = WebScript.answer(answer)?.takeIf { it.optBoolean("ok") && it.has("nodes") }?.let { try { WebPage(it, area) } catch (_: JSONException) { null } }
    }
}

/** What is asked of a page: the texts of phones/page.js and phones/act.js with a question behind them. Words only ever go in as JSON. */
class WebScript(private val page: String, private val act: String) {
    private fun ask(what: String, more: JSONObject.() -> Unit = {}) = JSONObject().put("do", what).put("world", "page").put("ms", 500).apply(more).toString().replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
    private fun look(q: String) = "($page)($q)"; private fun acts(q: String) = "($act)($page,$q)"
    private fun JSONObject.thing(r: WebPage.Ref) { put("ref", r.ref); put("kind", r.kind); put("name", r.name) }
    /** [ms]: for the walk through the page, as in every question here. Only a very long page on a slow phone needs so much; what does not fit is marked "cut". */
    fun read(ms: Int = 500) = look(ask("read") { put("ms", ms) }); fun place(r: WebPage.Ref) = look(ask("place") { thing(r) }); fun field(r: WebPage.Ref) = look(ask("field") { thing(r) })
    /** [way]: down, up, left, right; [by]: in the page's own points, null: four fifths of the part. Without [r] the page itself. */
    fun roll(r: WebPage.Ref?, way: String, by: Int? = null) = acts(ask("roll") { if (r == null) put("ref", "") else thing(r); put("way", way); if (by != null) put("by", by) })
    fun pick(r: WebPage.Ref, value: String, named: Boolean = false) = acts(ask("pick") { thing(r); put("value", value); put("named", named) })
    fun write(r: WebPage.Ref, text: String, add: Boolean = false, named: Boolean = false) = acts(ask("write") { thing(r); put("text", text); put("add", add); put("named", named) })
    fun press(r: WebPage.Ref, named: Boolean = false) = acts(ask("press") { thing(r); put("named", named) })

    companion object {
        /** Android puts the answer into quotation marks once more. null: none, or not one of ours. */
        fun answer(given: String?): JSONObject? = try { (JSONTokener(given ?: "").nextValue() as? String)?.let { JSONObject(it) }?.takeIf { it.optInt("v") == 1 } } catch (_: JSONException) { null }
        /** All that a list to pick from offers, up to 2000. [answer]: for [field]. */
        fun options(answer: String?): List<String> = answer(answer)?.optJSONArray("options")?.let { a -> List(a.length()) { a.optString(it) } } ?: emptyList()
        /** In plain words why an action was not done; null: it was. */
        fun why(a: JSONObject?): String? = when { a == null -> "the page did not answer"; a.optBoolean("ok") -> null; else -> when (a.optString("why")) { "gone", "other" -> "it is not there any more, or another thing stands there now: look again"; "hidden" -> "it is not in the visible piece: scroll first"; "covered" -> "something lies over it"; "unsure" -> "this page interferes with what is asked of it, so nothing is done here"; "off" -> "it is greyed out, or can only be read"
            "secret" -> "only the person fills this in"; "ad" -> "this is an advertisement, and the person has not asked for it"; "theirs" -> "only the person can do this one"; "wrong kind" -> "that does not work on a thing of this kind"; "no choice" -> "the list has no such entry, or several with these words"; "end" -> "it goes no further that way"; "form" -> "this field takes only the form that its line names; it still says \"${a.optString("value")}\""; "kept" -> "the page did not take it; now it says \"${a.optString("value")}\""; else -> "the page did not do it" } }
    }
}
