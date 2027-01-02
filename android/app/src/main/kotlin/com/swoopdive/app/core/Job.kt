package com.swoopdive.app.core

import java.util.concurrent.LinkedBlockingQueue

data class Pt(val x: Int, val y: Int)

/** What the phone's side can do. Places are in the picture's points. Everything here waits until it is done. */
interface Hands {
    fun read(): Reading
    /** Until nothing moves on the screen any more, at most so long. */
    fun calm(mostMs: Int)
    fun picture(around: Pt?): Picture?
    /** null: it is open. Else why not. */
    fun open(app: String): String?
    /** Only the pointer goes there, nothing is pressed. */
    fun point(x: Int, y: Int)
    fun tap(x: Int, y: Int, holdMs: Int, times: Int): Boolean
    fun path(points: List<Pt>, ms: Int, holdMs: Int, restMs: Int): Boolean
    fun setText(t: Thing, text: String): Boolean
    /** Does the keyboard write into this field now? Asked of the app itself; what the last look said may be a moment old. */
    fun typesInto(t: Thing): Boolean
    /** What stands in this field now, asked of the app itself. null: the field is gone, or it is a password. */
    fun textOf(t: Thing): String?
    /** Where the keyboard writes. */
    fun insert(text: String): Boolean
    /** Puts this text into the field that has the keyboard, in place of everything that stands in it. */
    fun replace(text: String): Boolean
    /** Android itself is asked to move this part of the page on, without a finger. */
    fun roll(s: Scroller, way: Way): Boolean
    /** Does a page here load itself anew when a finger pulls it down at its very top, as in many browsers? What was typed into it is gone then. */
    val topLoads: Boolean get() = false
    fun press(key: Key): Boolean
    fun setTo(t: Thing, value: Float): Boolean
    /** What was refused in this job beside its lines, by the person or by SwoopDive, like a file that is not saved: the last of it, in a sentence. */
    val refused: String get() = ""
    /** Told after every line that was carried out, and how long it took from the look at the screen to its end. */
    fun did(line: String, ms: Long) {}
}

/** What SwoopDive can change about itself when the person asks for it in any words or language: the lines own, remember, forget and skill. */
interface Self {
    /** Does it make SwoopDive ask less than now? */
    fun wider(key: String, value: String): Boolean
    /** For the question to the person. */
    fun says(key: String, value: String): String
    /** Does it, and says to the AI what became of it. */
    fun own(key: String, value: String): String
}

data class Outcome(val done: Boolean, val say: String, val stopped: Boolean = false)

/** A step could not be done. The AI is told why, and what came after it is not done either. */
class Fail(message: String) : Exception(message)

/** Does one step after the other, looks for what is meant, and keeps the rules. */
class Doer(private val hands: Hands, private val rules: Rules, private val control: Control, private val sending: Sending, private val given: () -> Given) {
    val remarks = ArrayList<String>()
    /** What the AI wants to see: null nothing, else the places it named (or one null for the whole screen). */
    val looks = ArrayList<Pt?>()

    fun screen(): Screen = ScreenReader.read(hands.read()).also { last = it }
    /** What was seen last. */
    var last: Screen? = null; private set

    /** The screen as the AI may know it. Waits while the system asks the person something. */
    fun free(): Screen {
        val s = screen()
        if (s.shut) { shut(); return free() }
        if (rules.zone(s) is Zone.System) { systemFirst(); return free() }
        if (s.locked) throw Fail(LOCKED)
        return s
    }
    private fun systemFirst() {
        control.systemAsks("Android asks you something. Please answer it yourself. I go on when it is gone.") { rules.zone(screen()) !is Zone.System }
        remarks += "The system asked the person something, and they have answered it."; hands.calm(800)
    }
    /** While an app starts, nothing can be read for a moment either. What stays like that is the person's. */
    private fun shut() {
        for (i in 1..12) { control.nap(200); if (!screen().shut) return }
        control.systemAsks("Android lets only you see and press what is in front now. Please do it yourself. I go on when it is gone.") { !screen().shut }
        remarks += "Something was in front that Android shows only to the person. They have dealt with it."; hands.calm(800)
    }
    private fun guarded(s: Screen): Screen = if (s.shut) { shut(); guarded(screen()) } else when (val z = rules.zone(s)) {
        Zone.Free -> s
        Zone.System -> { systemFirst(); guarded(screen()) }
        Zone.Locked -> throw Fail(LOCKED)
        Zone.Own -> throw Fail("this page belongs to SwoopDive itself: nothing is clicked or typed there. ${Only.AWAY}")
        is Zone.Passwords -> throw Fail("${z.name} is hidden from you: nothing is read, clicked or typed there. ${Only.AWAY}, or tell the person that you cannot see it")
    }

    fun line(l: Line) {
        val c = l.cond
        if (c == null) { l.steps.forEach { step(it) }; return }
        when (c.kind) {
            Cond.Kind.IF -> { hands.calm(500); if (screen().shows(c.words)) l.steps.forEach { step(it) } }
            Cond.Kind.UNLESS -> { hands.calm(500); if (!screen().shows(c.words)) l.steps.forEach { step(it) } }
            Cond.Kind.UNTIL -> {
                var n = 0
                while (!screen().shows(c.words)) { if (++n > 60) throw Fail("60 times done, and \"${c.words}\" still does not stand there"); l.steps.forEach { step(it) }; hands.calm(700) }
            }
        }
    }

    fun step(s: Step) {
        control.gate()
        when (s) {
            is Step.Open -> open(s)
            is Step.Click -> click(s)
            is Step.Turn -> turn(s)
            is Step.Fill -> fill(s)
            is Step.SetTo -> setTo(s)
            is Step.Type -> type(s)
            is Step.Press -> press(s)
            is Step.Scroll -> scroll(s)
            is Step.Drag -> drag(s)
            is Step.Stroke -> stroke(s)
            is Step.Wait -> wait(s)
            is Step.Look -> looks.add(s.at?.let { Pt(it.x, it.y) })
        }
        control.check()
    }

    private class Spot(val x: Int, val y: Int, val thing: Thing?, val said: String, val screen: Screen)

    private enum class Want { ANY, FIELD, LIST }
    private fun spot(aim: Aim, want: Want = Want.ANY): Spot = when (aim) {
        is Aim.Place -> { hands.calm(600); val s = guarded(screen()); if (aim.x !in 0 until s.w || aim.y !in 0 until s.h) throw Fail("${aim.x} ${aim.y} is not on the screen, which is ${s.w} wide and ${s.h} high"); Spot(aim.x, aim.y, s.at(aim.x, aim.y), aim.says, s) }
        is Aim.Beside -> { val (s, t) = find(aim.name, Want.ANY); val x = t.x + aim.dx; val y = t.y + aim.dy; if (x !in 0 until s.w || y !in 0 until s.h) throw Fail("that place beside \"${aim.name}\" is not on the screen"); Spot(x, y, s.at(x, y), "", s) }
        is Aim.Name -> { val (s, t) = find(aim.name, want); Spot(t.x, t.y, t, aim.name, s) }
    }

    /** Waits for the name, then looks for it further down and further up. */
    private fun find(name: String, want: Want): Pair<Screen, Thing> {
        val field = want == Want.FIELD
        val from = System.nanoTime(); var s: Screen; var last = ""; var waited = 0L; var still = 0L
        fun ms(since: Long) = (System.nanoTime() - since) / 1_000_000
        while (true) {
            val a = System.nanoTime(); hands.calm(600); val calm = ms(a); val b = System.nanoTime(); s = guarded(screen())
            hit(s, name, want)?.let { return whole(s, it, name, want) }
            // An app that is only just starting answers slowly, and what it says is old by then. Its time is not counted, only ours.
            val mine = calm + minOf(ms(b), LOOK_MS) + 120; waited += mine
            if (s.print != last) { last = s.print; still = 0 } else still += mine
            // A page may still be on its way. One that stands still and goes on further down is looked through sooner.
            // A page that was only just opened and is still nearly empty is on its way: it comes over the network.
            val comes = openedAt != 0L && ms(openedAt) < COMES_MS && s.main == null && s.things.size < 12
            if (waited > WAIT_MS && !comes || s.main != null && still > CALM_MS || ms(from) > MOST_MS) break
            control.nap(120)
        }
        // Now and then a browser says "it goes on further down" at the very end of a page, and nothing of up. Who was wrong about the one is not believed about the other.
        var wrong = false
        for (down in listOf(true, false)) for (i in 1..12) {
            control.gate()
            val m = s.main ?: break
            if (!m.upright || !(if (down) m.forward else m.backward || wrong)) break
            val was = s.print; s = swipe(s, m.area, if (down) Way.DOWN else Way.UP, 0.7)
            hit(s, name, want)?.let { t -> return whole(s, t, name, want) }
            if (s.print == was) { if (down) wrong = true; break }
        }
        val near = s.things.filter { it.control && it.name.isNotEmpty() && Names.norm(name).split(' ').any { w -> w.length > 2 && Names.norm(it.words).contains(w) } }.take(4)
        throw Fail(if (field) "no field here is called \"$name\"" + s.things.filter { it.field }.take(6).joinToString("; ") { it.line }.let { if (it.isEmpty()) "; there is no field on this page" else "; the fields are: $it" }
            else "nothing here is called \"$name\"" + if (near.isEmpty()) "" else "; near to it: " + near.joinToString("; ") { it.line })
    }
    /** At the very edge of the screen the phone keeps a tap for its own bars. What scrolls is moved a little way in first. */
    private fun whole(s: Screen, t: Thing, name: String, want: Want): Pair<Screen, Thing> {
        val low = t.y > s.h * 0.94; if (!low && t.y > s.h * 0.06) return s to t
        val m = s.scrollers.firstOrNull { it.node == t.holder && it.window == t.window && it.upright && (if (low) it.forward else it.backward) } ?: return s to t
        val now = swipe(s, m.area, if (low) Way.DOWN else Way.UP, 0.3); return now to (hit(now, name, want) ?: throw Fail("\"$name\" went out of sight when the page moved"))
    }
    private fun hit(s: Screen, name: String, want: Want): Thing? = when (val f = if (want == Want.LIST) Names.findPick(s, name) else Names.find(s, name, want == Want.FIELD)) {
        is Names.Found.One -> f.thing
        is Names.Found.Many -> throw Fail("\"$name\" is there ${f.things.size} times: " + f.things.take(8).joinToString("; ") { it.line } + ". Say which one by its place, like click ${f.things[0].x} ${f.things[0].y}")
        Names.Found.None -> null
    }

    /** What the rules say, and the person's yes where it is needed. false: the page may have changed meanwhile, so what is meant has to be found anew. */
    private fun allowed(first: Verdict, on: Screen, at: Pt? = null): Boolean {
        var v = first; var s = on; var asked = false
        while (true) {
            if (v is Verdict.Go) return !asked
            if (v is Verdict.No) throw Fail(v.why)
            if (at != null) hands.point(at.x, at.y) // the person sees what is meant: the pointer stands there, and the box does not cover it
            if (v is Verdict.Theirs) { control.theirs(v.says); sending.hand = true; throw Fail("${v.why}. They had their turn and are through, so look at the page anew") }
            val q = v as Verdict.Ask; val again = q.again; asked = true
            val detail = if (again != null) listOf(if (q.to.isEmpty()) "I cannot tell for whom it is." + headline(s) else "To: ${q.to}", q.text).filter { it.isNotEmpty() }.joinToString("\n") else if (q.pay) s.things.filter { TOTAL.containsMatchIn(it.name) }.take(2).joinToString("\n") { it.words }.ifEmpty { s.app } else s.app
            val r = control.ask(Question(q.why, q.what, detail, q.seconds, again != null)); val words = (r as? Reply.Words)?.words
            if (r == Reply.No) throw Fail("the person was asked and said no. Leave it as it is, do not try it another way, and end the job")
            if (words != null && (again == null || !sending.agreed(words))) throw Fail("the person was asked, and says instead: $words")
            if (again == null) return false
            if (words == null) sending.agreed(); s = guarded(screen()); v = again(s)
        }
    }
    /** The name at the top of a chat is not surely the one it goes to, so it is only told as what stands there. */
    private fun headline(s: Screen) = (s.title.takeIf { it.isNotBlank() && it != s.app } ?: s.things.firstOrNull { it.kind == Kind.TEXT && it.name.length <= 60 && it.area.b < s.h / 4 }?.name)?.let { " At the top stands: “$it”." } ?: ""
    /** What was pressed, for the rules about sending. */
    private fun told(t: Thing?, said: String, s: Screen) { if (t?.field == true) sending.did(false) else sending.pressed(t?.name?.ifEmpty { said } ?: said, s, rules.sends(t, said)) }
    private fun wrote(text: String, t: Thing?, s: Screen) { if (text.isBlank()) sending.did(true) else sending.wrote(text, t, s, s.things.any { it.control && rules.sends(it, "") }) }
    /** What is looked for in a build for a store: not everything. */
    private fun sought(text: String, t: Thing?) { if (t != null && rules.finds(t)) sending.never(text)?.let { throw Fail("$it Do not look for it another way; say so and end the job") } }

    private fun click(c: Step.Click) {
        val want = if (c.list) Want.LIST else Want.ANY; var p = spot(c.aim, want)
        if (p.thing?.enabled == false && p.thing!!.control) { control.nap(700); p = spot(c.aim, want); if (p.thing?.enabled == false) throw Fail("${p.thing!!.line} cannot be pressed now") }
        if (!allowed(rules.click(p.screen, p.thing, p.said, control.mode, given()), p.screen, Pt(p.x, p.y))) p = spot(c.aim, want)
        if (!hands.tap(p.x, p.y, c.holdMs, c.times)) throw Fail("the phone did not take the click")
        told(p.thing, p.said, p.screen)
    }

    private fun turn(c: Step.Turn) {
        val p = spot(Aim.Name(c.name)); val t = p.thing!!
        if (t.on == null) throw Fail("${t.line} is no switch: it says neither on nor off")
        if (t.on == c.on) { hands.point(t.x, t.y); remarks += "\"${c.name}\" was ${if (c.on) "on" else "off"} already."; return }
        if (!t.enabled) throw Fail("${t.line} cannot be changed now")
        allowed(rules.click(p.screen, t, "", control.mode, given()), p.screen, Pt(t.x, t.y))
        if (!hands.tap(t.x, t.y, 0, 1)) throw Fail("the phone did not take the click")
        told(t, "", p.screen)
        for (i in 1..8) { hands.calm(300); val now = guarded(screen()); val f = Names.find(now, c.name); if (f is Names.Found.One && f.thing.on == c.on) return; if (f !is Names.Found.One) return; control.nap(150) }
        throw Fail("\"${c.name}\" was pressed, and it is still ${if (c.on) "off" else "on"}")
    }

    private fun fill(c: Step.Fill) {
        val p = spot(c.aim, Want.FIELD); var t = p.thing ?: throw Fail("there is no field at this place")
        if (!t.field && c.aim is Aim.Name) throw Fail("${t.line} is no field")
        val text = c.text.trimEnd('\n'); val enter = c.text.endsWith("\n") && c.text.isNotBlank(); sought(text, t)
        allowed(rules.type(t, text, given().let { it.before + it.now }), p.screen)
        if (!t.focused || !hands.typesInto(t)) { if (!hands.tap(p.x, p.y, 0, 1)) throw Fail("the phone did not take the click"); hands.calm(500) } else hands.point(p.x, p.y)
        // Mostly the field that was pressed says itself that it has the keyboard now. Only if not, the whole screen is read again.
        if (!hands.typesInto(t)) { val (now, other) = opened(c.aim, t, p, guarded(screen())); t = other; allowed(rules.type(t, text, given().let { it.before + it.now }), now) }
        val said = t.name
        // The field that was written into, not the one the phone names as having the keyboard: that may still be the one from before.
        val into = t
        fun now(): Thing? { val s = screen(); val all = s.things.filter { it.field }; return all.firstOrNull { same(it, into) } ?: all.filter { it.window == into.window && it.name == said && said.isNotEmpty() }.singleOrNull() ?: s.focus ?: all.firstOrNull { it.name == said } }
        // A page in a browser takes the text at once and says so only a moment later. Who writes again too early has it there twice.
        fun settled(): Thing? {
            val end = System.nanoTime() + 1_000_000_000L
            while (true) {
                val own = hands.textOf(into); val v = if (own != null) into.copy(value = own) else now()
                if (right(v, text)) return v
                if (System.nanoTime() > end) return if (own != null) now() else v
                control.nap(50)
            }
        }
        var ok = hands.setText(t, text); var v = settled()
        if (!right(v, text)) { val again = hands.replace(text); if (again) v = settled(); ok = ok || again }
        if (!ok) throw Fail("the field \"$said\" takes no text")
        if (v != null && !right(v, text)) remarks += "The field \"$said\" says now \"${v.value}\"."
        wrote(text, into, p.screen)
        if (enter) enter()
    }
    /**
     * The field that has the keyboard after [was] was pressed. That is mostly the same one; but some open into another: a search box, an address bar.
     * For a moment the phone may still name the field from before; writing then would put a last name in the place of the first.
     */
    private fun opened(aim: Aim, was: Thing, p: Spot, first: Screen): Pair<Screen, Thing> {
        var s = first; val before = p.screen.focus; val end = System.nanoTime() + 900_000_000L
        while (true) {
            val f = s.focus; val me = (if (aim is Aim.Name) (Names.find(s, aim.name, true) as? Names.Found.One)?.thing else null) ?: s.things.firstOrNull { it.field && same(it, was) }
            if (f != null && (me == null || same(f, me) || before == null || !same(f, before))) return s to f
            if (me != null && hands.typesInto(me)) return s to me
            if (System.nanoTime() > end) return s to (me ?: f ?: throw Fail("no field opened when it was pressed"))
            control.nap(60); s = guarded(screen())
        }
    }
    private fun same(a: Thing, b: Thing) = a.window == b.window && a.name == b.name && a.viewId == b.viewId && Math.abs(a.x - b.x) < 12 && Math.abs(a.y - b.y) < 12
    private fun right(t: Thing?, text: String): Boolean = t != null && (if (t.kind == Kind.PASSWORD) (t.value.isNotEmpty() == text.isNotEmpty()) else Names.loose(t.value) == Names.loose(text) && (text.isEmpty() == t.value.isEmpty()))

    private fun setTo(c: Step.SetTo) {
        val p = spot(c.aim); val t = p.thing
        if (t == null || t.range == null) { if (t != null && t.field) return fill(Step.Fill(c.aim, (if (c.value == Math.rint(c.value)) c.value.toLong().toString() else c.value.toString()) + if (c.percent) "%" else "")); throw Fail("${t?.line ?: "what stands there"} is no slider") }
        allowed(rules.click(p.screen, t, "", control.mode, given()), p.screen)
        val r = t.range; val want = (if (c.percent) r.min + (r.max - r.min) * (c.value / 100).toFloat() else c.value.toFloat()).coerceIn(r.min, r.max)
        val x = t.area.l + ((want - r.min) / maxOf(0.0001f, r.max - r.min) * t.area.w).toInt()
        sending.did(false); hands.point(t.x, t.y); if (!(t.settable && hands.setTo(t, want))) hands.tap(x.coerceIn(t.area.l + 2, t.area.r - 2), t.y, 0, 1)
        hands.point(x.coerceIn(t.area.l, t.area.r), t.y); hands.calm(300)
        val now = screen().things.firstOrNull { it.kind == Kind.SLIDER && it.name == t.name && Math.abs(it.y - t.y) < 40 } ?: return
        if (now.range != null && Math.abs(now.range.now - want) > (r.max - r.min) * 0.03) remarks += "The slider \"${t.name}\" stands at ${now.value} now."
    }

    private fun type(c: Step.Type) {
        hands.calm(400); val s = guarded(screen()); val f = s.focus
        allowed(rules.type(f, c.text, given().let { it.before + it.now }), s)
        sought(c.text, f); if (f != null) hands.point(f.x, f.y)
        val parts = c.text.split('\n')
        for ((i, part) in parts.withIndex()) {
            if (part.isNotEmpty() && !hands.insert(part)) throw Fail("no field has the keyboard now; click one first, or use fill")
            if (part.isNotEmpty()) wrote(part, f, s)
            if (i < parts.size - 1) enter()
        }
    }
    private fun enter() { hands.calm(200); val s = guarded(screen()); allowed(rules.enter(s, control.mode, given()), s); if (!hands.press(Key.ENTER)) throw Fail("no field has the keyboard now, so Enter does nothing; click the button instead"); sending.pressed("", s, rules.entersSend(s)) }

    private fun press(c: Step.Press) {
        // Back, Home and the list of apps lead out of any window.
        if (c.key in setOf(Key.BACK, Key.HOME, Key.RECENTS)) { if (rules.zone(screen()) is Zone.System) systemFirst() } else guarded(screen())
        repeat(c.times) { control.gate(); if (c.key == Key.ENTER) enter() else if (!hands.press(c.key)) throw Fail("this key does nothing here") else sending.did(c.key in setOf(Key.DELETE, Key.CUT, Key.PASTE)) }
        hands.calm(400)
    }

    private var openedAt = 0L
    private fun open(c: Step.Open) {
        if (rules.managerNamed(c.app)) throw Fail("this is a password manager, and those are hidden from you")
        val s = screen(); if (rules.zone(s) is Zone.System) systemFirst()
        if (s.locked) throw Fail(LOCKED)
        sending.never(c.app)?.let { throw Fail("$it Say so and end the job") }
        hands.open(c.app)?.let { throw Fail(it) }; sending.did(false)
        openedAt = if (PAGE.containsMatchIn(c.app)) System.nanoTime() else 0L
        control.nap(250); hands.calm(1500)
        for (i in 1..20) { val n = screen(); if (n.pkg != s.pkg || n.print != s.print) break; if (i > 3 && n.pkg == s.pkg && i > 6) break; control.nap(150) }
        hands.calm(700)
    }

    private fun scroll(c: Step.Scroll) {
        hands.calm(400); var s = guarded(screen()); val side = c.way == Way.LEFT || c.way == Way.RIGHT
        val area = c.at?.let { p -> s.scrollers.filter { it.area.has(p.x, p.y) }.minByOrNull { it.area.size() }?.area ?: Area(0, p.y - s.h / 4, s.w, p.y + s.h / 4) }
            ?: (if (side) s.scrollers.filter { !it.upright || it.area.h > s.h / 3 }.maxByOrNull { it.area.size() }?.area else s.main?.area) ?: Area(0, s.h / 5, s.w, s.h * 4 / 5)
        val was = s.print; var left = c.screens
        while (left > 0.02) { control.gate(); val before = s.print; swipe(s, area, c.way, minOf(0.7, left)).also { s = it }; left -= 0.7; if (s.print == before) break }
        if (s.print == was) remarks += "Scrolling moved nothing: this is the end, or it does not scroll that way."
    }
    /**
     * At its very top many a browser loads the page anew when a finger pulls it down, and what was typed is gone. Where the page does not say that it goes on further up, a short
     * pull asks first: too short for that, and long enough to see whether the page moves. (Android's own scrolling is no way out: after it an older browser tells wrong things of its page.)
     */
    private fun swipe(s: Screen, area: Area, way: Way, part: Double): Screen {
        val here = s.scrollers.filter { it.upright && !it.area.cut(area).empty }; if (way != Way.UP || !hands.topLoads || here.isEmpty() || here.any { it.backward }) return pull(s, area, way, part)
        val now = pull(s, area, way, 0.08); return if (moved(s, now)) pull(now, area, way, part) else now
    }
    /**
     * One pull of the finger that lets go only when it rests, so that nothing rolls on. It begins where nothing lies that would take the pull for itself: a card
     * to drag, a map, a drawing, a slider. When the page stays where it is all the same, Android is asked to move it. Gives the screen as it is then.
     */
    private fun pull(s: Screen, area: Area, way: Way, part: Double): Screen {
        // Not from the very edge: there the phone takes the finger for Back or Home.
        val a = area.cut(Area(s.w / 12, s.h / 14, s.w * 11 / 12, s.h * 13 / 14)); if (a.empty) return s
        val side = way == Way.LEFT || way == Way.RIGHT; val far = (if (side) a.w else a.h) * part / 2; val sign = if (way == Way.DOWN || way == Way.RIGHT) 1 else -1
        fun pt(along: Double, across: Double) = if (side) Pt((a.cx + along).toInt(), (a.t + a.h * across).toInt()) else Pt((a.l + a.w * across).toInt(), (a.cy + along).toInt())
        var best = 0.0 to 0.5; var least = Int.MAX_VALUE
        for (shift in listOf(0.0, -0.07, 0.07, -0.14, 0.14)) for (across in listOf(0.5, 0.35, 0.65, 0.2, 0.8, 0.03, 0.97)) {
            val p = pt(sign * far + shift * (if (side) a.w else a.h), across); val c = s.things.filter { it.area.has(p.x, p.y) }.maxOfOrNull { takes(it) } ?: 0
            if (c < least) { least = c; best = shift to across }
        }
        val at = best.first * (if (side) a.w else a.h)
        hands.path(listOf(pt(sign * far + at, best.second), pt(-sign * far + at, best.second)), 320, 0, 120); hands.calm(600)
        val now = guarded(screen()); if (moved(s, now)) return now
        val m = now.scrollers.filter { it.upright != side && (if (sign > 0) it.forward else it.backward) && !it.area.cut(area).empty }.maxByOrNull { it.area.size() } ?: return now
        if (!hands.roll(m, way)) return now
        hands.calm(900); return guarded(screen())
    }
    /** How likely it is that this thing keeps a pull to itself. */
    private fun takes(t: Thing) = when (t.kind) { Kind.SLIDER, Kind.IMAGE, Kind.FIELD, Kind.PASSWORD -> 3; Kind.TEXT, Kind.PROGRESS -> 1; else -> 2 }
    /** Did the page itself go on, and not only a word on it change? */
    private fun moved(was: Screen, now: Screen): Boolean {
        if (was.print == now.print) return false
        val old = was.things.groupBy { it.said }; val both = now.things.filter { it.said in old }
        if (both.any { t -> old[t.said]!!.none { Math.abs(it.x - t.x) < 5 && Math.abs(it.y - t.y) < 5 } }) return true
        return now.things.size - both.size > maxOf(2, both.size / 2)
    }

    private fun drag(c: Step.Drag) {
        val a = spot(c.from); val b = spot(c.to); val from = if (c.from is Aim.Name) spot(c.from) else a
        allowed(rules.click(from.screen, from.thing, from.said, control.mode, given()), from.screen, Pt(from.x, from.y))
        if (!hands.path(listOf(Pt(from.x, from.y), Pt(b.x, b.y)), c.ms, c.holdMs, c.restMs)) throw Fail("the phone did not take the drag")
        sending.pressed("", from.screen, false)
    }
    private fun stroke(c: Step.Stroke) {
        hands.calm(400); val s = guarded(screen()); val p = c.points.map { Pt(it.x.coerceIn(0, s.w - 1), it.y.coerceIn(0, s.h - 1)) }
        allowed(rules.click(s, s.at(p[0].x, p[0].y), "", control.mode, given()), s)
        val long = p.zipWithNext { u, v -> Math.hypot((u.x - v.x).toDouble(), (u.y - v.y).toDouble()) }.sum()
        if (!hands.path(p, if (c.ms > 0) c.ms else (long * 1.2).toInt().coerceIn(250, 4000), 0, 0)) throw Fail("the phone did not take the stroke")
        sending.pressed("", s, false)
    }

    private fun wait(c: Step.Wait) {
        if (c.text == null) { if (c.exact) return control.nap(c.ms.toLong()); val was = screen().print; val end = System.nanoTime() + c.ms * 1_000_000L; while (System.nanoTime() < end && screen().print == was) control.nap(120); return hands.calm(500) }
        val end = System.nanoTime() + c.ms * 1_000_000L
        while (true) {
            if (screen().shows(c.text) != c.gone) return
            if (System.nanoTime() > end) throw Fail("after ${c.ms / 1000} s \"${c.text}\" ${if (c.gone) "still stands there" else "does not stand on the screen"}")
            control.nap(150)
        }
    }

    companion object {
        const val WAIT_MS = 2500L
        const val COMES_MS = 9000L
        private val PAGE = Regex("^\\s*https?://", RegexOption.IGNORE_CASE)
        const val CALM_MS = 600L
        /** So much of one look counts as waiting. */
        const val LOOK_MS = 250L
        const val MOST_MS = 45_000L
        const val LOCKED = "the phone is locked, and only the person unlocks it"
        private val TOTAL = Regex("total|summe|gesamt|amount|montant|importe|totale|итого|toplam|कुल|মোট|المجموع|合计|合計|합계", RegexOption.IGNORE_CASE)

        /** For the person: what is being done. */
        fun says(l: Line?): String {
            if (l == null) return ""
            l.end?.let { return if (it.done) "Looking whether it is done" else "Ending" }
            l.tell?.let { return it }; l.yours?.let { return "Your turn" }; l.note?.let { return "Noting: $it" }; l.own?.let { return when (it.first) { "remember" -> "Remembering: ${it.second}"; "forget" -> "Forgetting: ${it.second}"; "skill" -> "Reading the skill “${it.second}”"; else -> "Changing a setting" } }
            return l.steps.firstOrNull()?.let { says(it) } ?: ""
        }
        private fun at(a: Aim) = when (a) { is Aim.Name -> "“${a.name}”"; is Aim.Place -> a.says.ifEmpty { null }?.let { "“$it”" } ?: "${a.x}, ${a.y}"; is Aim.Beside -> "beside “${a.name}”" }
        fun says(s: Step): String = when (s) {
            is Step.Open -> "Opening ${s.app}"
            is Step.Click -> (if (s.holdMs > 0) "Holding " else "Clicking ") + at(s.aim)
            is Step.Turn -> "Turning ${s.name} ${if (s.on) "on" else "off"}"
            is Step.Fill -> "Writing into ${at(s.aim)}"
            is Step.SetTo -> "Setting ${at(s.aim)}"
            is Step.Type -> "Writing"
            is Step.Press -> when (s.key) { Key.BACK -> "Going back"; Key.HOME -> "Going to the home screen"; Key.RECENTS -> "Looking at the open apps"; Key.ENTER -> "Pressing Enter"; else -> "Pressing ${s.key.name.lowercase().replace('_', ' ')}" }
            is Step.Scroll -> "Scrolling ${s.way.name.lowercase()}"
            is Step.Drag -> "Dragging ${at(s.from)}"
            is Step.Stroke -> "Drawing"
            is Step.Wait -> if (s.text == null) "Waiting" else if (s.gone) "Waiting until “${s.text}” is gone" else "Waiting for “${s.text}”"
            is Step.Look -> "Looking"
        }
    }
}

/**
 * One job from the order to its end. The answer of the AI is carried out line by line while it is still being written; then the screen is read again,
 * and the AI is told what became of its lines and what is different now.
 */
class Job(private val order: String, private val hands: Hands, private val ai: Ai, rules: Rules, private val control: Control, private val pictures: Boolean = true, private val earlier: List<String> = emptyList(), private val now: String = "", private val about: String = "", private val self: Self? = null, gate: Gate = Gate.None, private val was: Left? = null, store: Boolean = false) {
    private val before = earlier.filter { it.startsWith(SAID) }.map { it.removePrefix(SAID) }; private val sending = Sending(gate, store) { control.saidSoFar() }
    private val doer = Doer(hands, rules, control, sending) { Given(listOf(order) + control.saidSoFar(), before, sending) }
    private val rules0 = rules
    private val screens = ScreenTalk()
    private val notes = ArrayList<String>(); private var heard = ""
    private var mode = control.mode
    private val talk = Talk(Prompt.system(mode, pictures, rules.answers))
    var asked = 0; private set

    private sealed interface Event { class One(val line: Line) : Event; class Over(val error: AiError?) : Event }
    private class Report(val lines: Int, val fail: String?, val end: End?, val words: List<String>, val text: String, val error: AiError?, val theirs: Boolean, val odd: List<String>, val acts: Int)

    fun run(): Outcome {
        control.whenStopped { ai.stop() }; sending.begins(order, before, was)
        return try { work() } catch (_: Stopped) { Outcome(false, "Stopped.", stopped = true) } catch (e: Fail) { Outcome(false, (e.message ?: "").replaceFirstChar { it.uppercase() } + ".") } finally { ai.stop(); control.over() }
    }

    /** After the end, when the person has their answer already: what this job leaves open, for the next one. */
    fun left(o: Outcome): Left? = if (ai.plain) was else doer.last?.let { sending.left(o.say, o.done, it) }

    private fun work(): Outcome {
        control.shows("Looking at the screen"); if (!ai.plain) sending.never(order)?.let { return Outcome(false, it) }
        val head = (if (about.isEmpty()) "" else "$about\n\n") + (if (earlier.isEmpty()) "" else "Earlier in this talk:\n${earlier.takeLast(12).joinToString("\n")}\n\n") + (if (now.isEmpty()) "" else "$now\n") + "The job: $order"
        next(head, emptyList())
        var proofs = 0; var sentence = ""; var sure = true; var empty = 0; var lost = 0; var round = 0; var last = ""
        while (true) {
            if (++asked > MOST) return Outcome(false, "I have asked the AI $MOST times and am still not done, so I stop here.")
            val r = turn()
            if (r.error != null && r.lines == 0) {
                if (r.error.status == -1 && ++lost < 3) { control.nap(1200L * lost); continue }
                return Outcome(false, r.error.message ?: "The AI does not answer.")
            }
            lost = 0; hands.calm(700)
            val e = r.end; var open = ""
            if (e != null && r.fail == null && r.words.isEmpty()) {
                if (!e.done) return Outcome(false, e.say.ifEmpty { "It cannot be done." })
                // After steps the page may still be on its way; a sentence without the bar is hardly ever on the screen.
                val there = e.proof.isNotEmpty() && stands(e.proof, if (e.say.isEmpty()) 2 else if (r.acts > 0) 12 else 5)
                if (e.say.isEmpty() && !there && e.proof.isNotEmpty()) sentence = e.proof // the bar was forgotten: this is the sentence itself
                val say = e.say.ifEmpty { sentence }
                // It has seen the screen after its last step, and every step went well: then its sentence is enough.
                val enough = say.isNotEmpty() && (there || r.acts == 0 && sure && (e.proof.isEmpty() || e.say.isEmpty()))
                val end = if (enough) say else if (++proofs >= 3) (say.ifEmpty { "Done." } + if (there) "" else " (I could not check it on the screen.)") else null
                if (end != null) { // "It is sent", and nothing was pressed: then the AI hears that once, and after that the person hears the truth
                    if (ai.plain) return Outcome(true, end); val now = doer.free(); val no = hands.refused
                    // A no that came while it was writing this: its sentence does not know of it yet.
                    if (no.isNotEmpty() && no !in heard) open = "Meanwhile something came in between: $no Write done once more with a sentence that fits it."
                    else { val x = sending.ends(end, e.proof, now) { control.nap(200); doer.free() }; if (x.tell == null) return Outcome(x.done, x.say); open = x.tell }
                } else open = if (there) "\"${e.proof}\" stands on the screen. Now write done once more with a sentence for the person, and in it the answer they want: done ${e.proof} | the sentence."
                    else if (e.proof.isEmpty() || e.say.isEmpty()) "Look whether the screen proves it. If so, write done with both parts: done words that stand on the screen | the sentence for the person."
                    else "You wrote done, but \"${e.proof}\" does not stand on the screen. Finish what is missing, or write done with words that do stand there."
            }
            if (r.acts > 0 || r.fail != null) sure = r.fail == null
            val said = ArrayList<String>()
            r.words.firstNotNullOfOrNull { sending.never(it) }?.let { return Outcome(false, it) }
            if (r.fail != null) said += (if (r.lines == 0) "" else "Done: the first ${r.lines} of your lines. ") + "Not done: ${r.fail}. Nothing after it was done either."
            else if (r.lines > 0) said += "Done: all your lines."
            if (open.isNotEmpty()) said += open
            if (r.error != null) said += "Your answer broke off."
            if (r.odd.isNotEmpty() && r.fail == null) said += "No action, so not done: " + r.odd.take(3).joinToString("; ") { "\"${covered(it)}\"" }
            said += doer.remarks; doer.remarks.clear()
            if (r.theirs) said += "The person had their turn and is through."
            if (r.lines == 0 && r.fail == null && e == null && r.words.isEmpty() && !r.theirs) { if (++empty >= 4) return Outcome(false, "The AI wrote nothing I can carry out."); said += "There was no line in your answer that I can carry out. Write only lines, as they are described above." } else empty = 0
            val s = next(said.joinToString("\n"), r.words)
            val same = r.text.trim() + "\n" + s.print; round = if (same == last) round + 1 else 0; last = same
            if (round == 2) talk.turns.last().said += "\nThis changes nothing any more. Try another way."
            if (round >= 5) return Outcome(false, "I am not getting any further here: the same steps change nothing.")
        }
    }

    private fun stands(words: String, tries: Int): Boolean { for (i in 1..tries) { val s = doer.free(); if (rules0.zone(s) is Zone.Free && s.shows(words)) return true; if (i < tries) control.nap(250) }; return false }

    /** The next message to the AI: what became of its lines, the screen, a picture when it is needed, and the person's words. */
    private fun next(said: String, words: List<String>): Screen {
        val s = doer.free(); heard = "${s.more} $said"; val z = rules0.zone(s)
        if (talk.long && talk.cut()) screens.anew()
        val told = when (z) {
            is Zone.Passwords -> { screens.anew(); "In front is ${z.name}. It is hidden from you. ${Only.AWAY}." }
            Zone.Own -> { screens.anew(); "In front is SwoopDive's own page. Nothing is clicked there. ${Only.AWAY}." }
            else -> screens.tell(s)
        }
        var picture: Picture? = null
        if (pictures && !ai.blind && z is Zone.Free) {
            if (doer.looks.isNotEmpty()) picture = hands.picture(doer.looks.last())
            else if (s.things.none { it.control && it.name.isNotEmpty() } && s.things.size < 4) picture = hands.picture(null) // words do not tell what is here
        }
        val wanted = doer.looks.isNotEmpty(); doer.looks.clear()
        val extra = ArrayList<String>()
        if (wanted && picture == null) extra += if (!pictures || ai.blind) "There are no pictures in this job." else "No picture could be taken here."
        if (picture != null) extra += "With it comes a picture of the screen, ${picture.w} by ${picture.h}."
        if (control.mode != mode) { mode = control.mode; extra += if (mode == Mode.ASK) "The person has switched to \"Ask first\"." else "The person has switched to \"Auto\": what the job tells you to send or post is sent without a question." }
        if (notes.isNotEmpty()) extra += "Your notes: " + notes.joinToString("; ")
        talk.user((listOf(said) + extra).filter { it.isNotBlank() }.joinToString("\n"), told, picture, if (words.isEmpty()) "" else "The person says now: " + words.joinToString("\n"))
        return s
    }

    /** One question to the AI, and its answer carried out. */
    private fun turn(): Report {
        control.shows("Thinking"); ai.ready()
        val queue = LinkedBlockingQueue<Event>(); val reader = LineReader()
        val asks = Thread({
            var error: AiError? = null
            try { ai.ask(talk) { piece -> reader.feed(piece).forEach { queue.put(Event.One(it)) }; if (reader.wild || reader.end != null && piece.contains('\n') && reader.end!!.say.length > 1500) ai.stop() } } catch (e: AiError) { error = e } catch (e: Exception) { error = AiError(0, "The answer could not be read: ${e.javaClass.simpleName}") }
            reader.finish().forEach { queue.put(Event.One(it)) }; queue.put(Event.Over(error))
        }, "swoopdive-ai").apply { isDaemon = true; start() }
        var n = 0; var acts = 0; var fail: String? = null; var words = emptyList<String>(); var error: AiError? = null; var theirs = false; var over = false
        while (!over && fail == null) {
            if (control.hasWords) { words = control.takeWords(); break }
            control.check()
            when (val ev = queue.poll(100, java.util.concurrent.TimeUnit.MILLISECONDS)) {
                null -> continue
                is Event.Over -> { over = true; error = ev.error }
                is Event.One -> {
                    control.gate(); if (control.hasWords) { words = control.takeWords(); break }
                    val l = ev.line; val after = (queue.peek() as? Event.One)?.line
                    control.shows(Doer.says(l), Doer.says(after))
                    try {
                        when {
                            l.note != null -> notes += l.note
                            l.tell != null -> control.tells(l.tell)
                            l.yours != null -> { control.theirs(l.yours.ifEmpty { "Your turn." }); theirs = true; sending.hand = true }
                            l.end != null -> {}
                            l.own != null -> doer.remarks += own(l.own)
                            else -> { acts++; val from = System.nanoTime(); doer.line(l); hands.did(covered(l.raw), (System.nanoTime() - from) / 1_000_000) }
                        }
                        n++
                    } catch (e: Fail) { fail = "\"${covered(l.raw)}\": ${e.message}" }
                }
            }
        }
        if (!over) { ai.stop(); asks.join(1500) }
        if (control.hasWords) words = words + control.takeWords()
        if (fail == null && reader.stuck && words.isEmpty()) fail = "\"${covered(reader.odd.last())}\": this line cannot be read"
        val text = reader.text.toString(); talk.answer(text)
        return Report(n, fail, if (over) reader.end else null, words, text, error, theirs, if (over) reader.odd else emptyList(), acts)
    }
    /** A line about SwoopDive itself. What would make it ask less is not for a page to bring about: that needs the person's yes. */
    private fun own(o: Pair<String, String>): String {
        val me = self ?: return "This cannot be changed here."
        if (me.wider(o.first, o.second) && control.ask(Question(Verdict.Why.OWN, me.says(o.first, o.second), "")) != Reply.Yes) return "The person does not want that changed. Leave it as it is."
        return me.own(o.first, o.second)
    }
    private fun covered(l: String) = if (l.length > 200) l.take(200) + "…" else l

    companion object { const val MOST = 200; const val SAID = "The person: " }
}
