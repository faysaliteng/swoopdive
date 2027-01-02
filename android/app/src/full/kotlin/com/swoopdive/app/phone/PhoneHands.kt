package com.swoopdive.app.phone

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.app.KeyguardManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Rect
import android.graphics.Region
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.util.Base64
import android.view.KeyEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo
import com.swoopdive.app.core.*
import java.io.ByteArrayOutputStream

/** The hands of a job on the real phone. Everything here runs on the job's own thread. */
class PhoneHands(private val s: HandsService, private val pointer: Dot, private val box: Floating, private val rules: Rules, private val control: Control) : Hands {
    private val apps = Apps(s, rules)
    private var units = Units(1080, 2400)
    /** The nodes of the last look, by window and number, so that a step reaches the very thing it found. */
    private var nodes = HashMap<Long, AccessibilityNodeInfo>()
    /** What is covered in every picture: password fields and the windows of password managers. */
    private var covered = ArrayList<Area>()
    /** Did the last look find no window at all? Then nobody knows what a picture would show. */
    private var dark = false

    private fun key(window: Int, node: Int) = window.toLong() shl 32 or node.toLong()

    /** For the test build: what each part of a step takes. */
    private inline fun <T> timed(what: String, f: () -> T): T { val w = Desk.watch ?: return f(); val t = SystemClock.uptimeMillis(); try { return f() } finally { w.part(what, SystemClock.uptimeMillis() - t) } }

    /** Does the phone's own keyboard lie here, or anywhere on the screen? */
    private fun keys(at: Pair<Float, Float>? = null) = s.windows.any { w -> w.type == AccessibilityWindowInfo.TYPE_INPUT_METHOD && Region().let { r -> w.getRegionInScreen(r); if (r.isEmpty) r.set(Rect().also { w.getBoundsInScreen(it) }); if (at == null) !r.isEmpty else r.contains(at.first.toInt(), at.second.toInt()) } }
    /** While SwoopDive works the keyboard is put away, but after a question that takes it a moment. A finger that comes down sooner hits one of its keys. */
    private fun keysGo(at: Pair<Float, Float>? = null): Boolean { val end = SystemClock.uptimeMillis() + 1500; while (keys(at)) { if (SystemClock.uptimeMillis() > end) return false; control.nap(40) }; return true }
    /** It did not go when it was waited for, so no look waits for it again. */
    private var keysStay = false

    override fun read(): Reading = timed("read") { look() }
    private fun look(): Reading {
        control.check()
        if (control.shown.phase == Phase.WORKING) { if (!keys()) keysStay = false else if (!keysStay) { keysStay = !keysGo(); if (!keysStay) calm(600) } } // what stood above it moves back to its place
        val b = s.getSystemService(android.view.WindowManager::class.java).maximumWindowMetrics.bounds
        units = Units(b.width(), b.height()); val map = HashMap<Long, AccessibilityNodeInfo>(); val hide = ArrayList<Area>()
        val locked = s.getSystemService(KeyguardManager::class.java).isKeyguardLocked
        val out = ArrayList<Window>(); var app = ""
        if (!locked) for (w in s.windows.sortedByDescending { it.layer }) {
            if (w.type == AccessibilityWindowInfo.TYPE_ACCESSIBILITY_OVERLAY || w.type == AccessibilityWindowInfo.TYPE_INPUT_METHOD || w.type == TYPE_MAGNIFICATION) continue
            val r = Rect(); w.getBoundsInScreen(r); val area = Area(units.told(r.left), units.told(r.top), units.told(r.right), units.told(r.bottom))
            val system = w.type == AccessibilityWindowInfo.TYPE_SYSTEM
            if (system && area.h < units.h * 0.3 && !w.isActive) continue // the bars at the edges
            val root = (if (Build.VERSION.SDK_INT >= 33) w.getRoot(AccessibilityNodeInfo.FLAG_PREFETCH_DESCENDANTS_HYBRID) else null) ?: w.root
            if (root == null) { hide += area; continue } // nobody knows whose window this is: it could be a password manager's
            val pkg = root.packageName?.toString() ?: ""
            val active = w.isActive || w.isFocused
            val secret = rules.manager(pkg) != null
            if (secret) { hide += area; if (!active) continue }
            val list = ArrayList<Node>(); if (!secret && pkg != s.packageName) walk(root, w.id, list, map, hide)
            if (active && !system || app.isEmpty() && !system) app = apps.nameOf(pkg)
            out += Window(w.id, w.title?.toString() ?: "", pkg, area, list, active, system, if (s.pagePackage == pkg) s.pageClass else "")
        }
        nodes = map; covered = hide; dark = out.isEmpty()
        return Reading(units.w, units.h, app.ifEmpty { "the phone's own screen" }, out, locked, !locked && out.isEmpty())
    }

    private fun walk(root: AccessibilityNodeInfo, window: Int, out: ArrayList<Node>, map: HashMap<Long, AccessibilityNodeInfo>, hide: ArrayList<Area>) {
        val r = Rect(); val screen = s.getSystemService(android.view.WindowManager::class.java).maximumWindowMetrics.bounds
        fun go(n: AccessibilityNodeInfo, parent: Int, deep: Int) {
            if (out.size >= 2500 || deep > 70) return
            if (out.size and 15 == 0) control.check() // an app that answers slowly must not keep Stop waiting
            n.getBoundsInScreen(r)
            if (!n.isVisibleToUser && parent >= 0) {
                // Newer apps say of the frame around an older field that nobody sees it, and mean only the frame. What is in it speaks for itself.
                if (Rect.intersects(r, screen)) for (i in 0 until n.childCount) n.getChild(i)?.let { go(it, parent, deep + 1) }
                return
            }
            val a = Area(units.told(r.left), units.told(r.top), units.told(r.right), units.told(r.bottom)); val id = out.size
            val secret = n.isPassword; if (secret) hide += a
            val hint = n.hintText?.toString() ?: ""; val raw = n.text?.toString() ?: ""; val text = if (n.isShowingHintText) "" else raw
            val acts = n.actionList; fun can(x: AccessibilityNodeInfo.AccessibilityAction) = acts.any { it.id == x.id }
            val g = n.rangeInfo
            // Newer browsers call a list to pick from a plain view and leave its kind only in their own mark.
            val cls = if (n.extras?.getCharSequence("AccessibilityNodeInfo.chromeRole")?.toString() in LISTS) "android.widget.Spinner" else n.className?.toString() ?: ""
            out += Node(id, parent, cls, n.extras?.getCharSequence("AccessibilityNodeInfo.roleDescription")?.toString() ?: "",
                if (secret) "" else text, n.contentDescription?.toString() ?: "", hint.ifEmpty { if (n.isShowingHintText) raw else "" }, n.viewIdResourceName ?: "", a,
                n.isClickable, n.isLongClickable, n.isCheckable, n.isChecked, n.isEditable, secret, secret && text.isNotEmpty(), n.isFocused, n.isEnabled, n.isSelected, n.isHeading,
                can(AccessibilityNodeInfo.AccessibilityAction.ACTION_SCROLL_FORWARD), can(AccessibilityNodeInfo.AccessibilityAction.ACTION_SCROLL_BACKWARD), n.isScrollable,
                g?.let { Range(it.min, it.max, it.current) }, can(AccessibilityNodeInfo.AccessibilityAction.ACTION_SET_PROGRESS), n.stateDescription?.toString() ?: "")
            map[key(window, id)] = n
            for (i in 0 until n.childCount) n.getChild(i)?.let { go(it, id, deep + 1) }
        }
        go(root, -1, 0)
    }

    override fun calm(mostMs: Int) = timed("calm") {
        val end = SystemClock.uptimeMillis() + mostMs; val from = SystemClock.uptimeMillis()
        while (SystemClock.uptimeMillis() < end) {
            val still = SystemClock.uptimeMillis() - s.changedAt
            if (still >= 110 && SystemClock.uptimeMillis() - from >= 60) return@timed
            control.nap(30)
        }
    }

    override fun picture(around: Pt?): Picture? {
        // What is covered is what stands there before the picture and after it: a password manager may come up in between.
        read(); if (dark) return null
        val before = covered; val whole = without { s.camera() } ?: return null
        read(); if (dark) { whole.recycle(); return null }
        val scale = units.w.toFloat() / whole.width
        val c = Canvas(whole); val black = Paint().apply { color = Color.BLACK }
        for (a in before + covered) c.drawRect(a.l / scale, a.t / scale, a.r / scale, a.b / scale, black)
        val out = if (around == null) Bitmap.createScaledBitmap(whole, units.w, units.h, true) else {
            val w = whole.width / 2; val h = whole.height / 4; val x = (around.x / scale - w / 2).toInt().coerceIn(0, whole.width - w); val y = (around.y / scale - h / 2).toInt().coerceIn(0, whole.height - h)
            Bitmap.createScaledBitmap(Bitmap.createBitmap(whole, x, y, w, h), w * 3 / 2, h * 3 / 2, true)
        }
        val b = ByteArrayOutputStream(); out.compress(Bitmap.CompressFormat.JPEG, 78, b)
        val p = Picture(Base64.encodeToString(b.toByteArray(), Base64.NO_WRAP), out.width, out.height)
        Desk.watch?.picture(b.toByteArray())
        if (out !== whole) out.recycle(); whole.recycle()
        return p
    }
    /** The box and the pointer are on no picture. */
    private fun <T> without(f: () -> T): T { pointer.hide(true); box.hide(true); SystemClock.sleep(90); try { return f() } finally { pointer.hide(false); box.hide(false) } }

    override fun open(app: String): String? = apps.open(app)

    override fun point(x: Int, y: Int) { box.leave(listOf(units.real(x) to units.real(y))); timed("point") { pointer.go(units.real(x), units.real(y)) }; control.check() }

    override fun tap(x: Int, y: Int, holdMs: Int, times: Int): Boolean {
        point(x, y)
        val rx = units.real(x); val ry = units.real(y); if (!keysGo(rx to ry)) return false
        val g = GestureDescription.Builder(); val p = Path().apply { moveTo(rx, ry) }
        val ms = if (holdMs > 0) holdMs.toLong() else 45L
        repeat(times) { g.addStroke(GestureDescription.StrokeDescription(p, it * 130L, ms)) }
        pointer.press(true); val ok = timed("press") { box.through(listOf(rx to ry)) { s.gesture(g.build(), ms + times * 130L + 2500) } }; pointer.press(false)
        control.check(); return ok
    }

    override fun path(points: List<Pt>, ms: Int, holdMs: Int, restMs: Int): Boolean {
        // Whole points: a part that goes on has to begin exactly where the one before it ended, else Android refuses it.
        val real = points.map { Math.round(units.real(it.x)).toFloat() to Math.round(units.real(it.y)).toFloat() }
        point(points[0].x, points[0].y); if (!keysGo(real[0])) return false; pointer.press(true)
        val line = Path().apply { moveTo(real[0].first, real[0].second); real.drop(1).forEach { lineTo(it.first, it.second) } }
        fun rest(at: Pair<Float, Float>) = Path().apply { moveTo(at.first, at.second) } // a path without length is a finger that does not move
        // One finger, in up to three parts: it rests, it goes, it rests again.
        val ok = box.through(real) {
            var good = true; var last: GestureDescription.StrokeDescription? = null
            fun part(p: Path, long: Long, more: Boolean) {
                if (!good) return
                val d = last?.continueStroke(p, 0, long, more) ?: GestureDescription.StrokeDescription(p, 0, long, more); last = d
                good = s.gesture(GestureDescription.Builder().addStroke(d).build(), long + 2500)
            }
            if (holdMs > 0) part(rest(real.first()), holdMs.toLong(), true)
            pointer.follow(real, ms.toLong()); part(line, ms.toLong().coerceAtLeast(20), restMs > 0)
            if (restMs > 0) part(rest(real.last()), restMs.toLong(), false)
            good
        }
        pointer.press(false); control.check(); return ok
    }

    private fun node(t: Thing) = nodes[key(t.window, t.node)]
    private fun focus(): AccessibilityNodeInfo? = nodes.values.firstOrNull { it.isEditable && it.isFocused && it.refresh() && it.isFocused } ?: s.findFocus(AccessibilityNodeInfo.FOCUS_INPUT)?.takeIf { it.isEditable && rules.manager(it.packageName?.toString() ?: "") == null && it.packageName != s.packageName }

    private fun put(n: AccessibilityNodeInfo, text: String) = n.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, Bundle().apply { putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text) })

    override fun setText(t: Thing, text: String): Boolean {
        val n = node(t) ?: return false; pointer.go(units.real(t.x), units.real(t.y)); pointer.writes(true)
        try { return timed("write") { put(n, text) } } finally { pointer.writes(false) }
    }

    override fun typesInto(t: Thing): Boolean = timed("ask") { node(t)?.let { it.refresh() && it.isFocused } ?: false }
    override fun textOf(t: Thing): String? = timed("ask") { node(t)?.takeIf { it.refresh() && !it.isPassword }?.let { if (it.isShowingHintText) "" else it.text?.toString() ?: "" } }

    override fun insert(text: String): Boolean {
        pointer.writes(true)
        try {
            if (Build.VERSION.SDK_INT >= 33) s.inputMethod?.currentInputConnection?.let { c -> if (s.inputMethod?.currentInputStarted == true) { c.commitText(text, 1, null); SystemClock.sleep(60); return true } }
            val n = focus() ?: return false
            val was = if (n.isShowingHintText || n.isPassword) "" else n.text?.toString() ?: ""
            val a = n.textSelectionStart.let { if (it < 0) was.length else minOf(it, n.textSelectionEnd) }.coerceIn(0, was.length); val b = maxOf(n.textSelectionStart, n.textSelectionEnd).let { if (it < 0) was.length else it }.coerceIn(a, was.length)
            if (!put(n, was.substring(0, a) + text + was.substring(b))) return false
            n.performAction(AccessibilityNodeInfo.ACTION_SET_SELECTION, Bundle().apply { putInt(AccessibilityNodeInfo.ACTION_ARGUMENT_SELECTION_START_INT, a + text.length); putInt(AccessibilityNodeInfo.ACTION_ARGUMENT_SELECTION_END_INT, a + text.length) })
            return true
        } finally { pointer.writes(false) }
    }

    override fun replace(text: String): Boolean = timed("replace") { anew(text) }
    private fun anew(text: String): Boolean {
        pointer.writes(true)
        try {
            if (Build.VERSION.SDK_INT >= 33) s.inputMethod?.let { m -> val c = m.currentInputConnection; if (c != null && m.currentInputStarted) { c.performContextMenuAction(android.R.id.selectAll); SystemClock.sleep(40); c.commitText(text, 1, null); return true } }
            return focus()?.let { put(it, text) } ?: false
        } finally { pointer.writes(false) }
    }

    override val topLoads = true
    override fun roll(s: Scroller, way: Way): Boolean {
        val n = nodes[key(s.window, s.node)] ?: return false; val a = when (way) { Way.DOWN -> AccessibilityNodeInfo.AccessibilityAction.ACTION_SCROLL_DOWN; Way.UP -> AccessibilityNodeInfo.AccessibilityAction.ACTION_SCROLL_UP; Way.LEFT -> AccessibilityNodeInfo.AccessibilityAction.ACTION_SCROLL_LEFT; Way.RIGHT -> AccessibilityNodeInfo.AccessibilityAction.ACTION_SCROLL_RIGHT }
        return n.performAction(a.id) || n.performAction(if (way == Way.DOWN || way == Way.RIGHT) AccessibilityNodeInfo.ACTION_SCROLL_FORWARD else AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD)
    }

    override fun press(key: Key): Boolean = when (key) {
        Key.BACK -> s.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK)
        Key.HOME -> s.performGlobalAction(AccessibilityService.GLOBAL_ACTION_HOME)
        Key.RECENTS -> s.performGlobalAction(AccessibilityService.GLOBAL_ACTION_RECENTS)
        Key.NOTIFICATIONS -> s.performGlobalAction(AccessibilityService.GLOBAL_ACTION_NOTIFICATIONS)
        Key.QUICK_SETTINGS -> s.performGlobalAction(AccessibilityService.GLOBAL_ACTION_QUICK_SETTINGS)
        Key.ENTER -> focus()?.performAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_IME_ENTER.id) == true || sent(KeyEvent.KEYCODE_ENTER)
        Key.DELETE -> delete()
        Key.SELECT_ALL -> focus()?.let { n -> n.performAction(AccessibilityNodeInfo.ACTION_SET_SELECTION, Bundle().apply { putInt(AccessibilityNodeInfo.ACTION_ARGUMENT_SELECTION_START_INT, 0); putInt(AccessibilityNodeInfo.ACTION_ARGUMENT_SELECTION_END_INT, n.text?.length ?: 0) }) } ?: false
        Key.COPY -> focus()?.performAction(AccessibilityNodeInfo.ACTION_COPY) ?: false
        Key.CUT -> focus()?.performAction(AccessibilityNodeInfo.ACTION_CUT) ?: false
        Key.PASTE -> focus()?.performAction(AccessibilityNodeInfo.ACTION_PASTE) ?: false
    }
    private fun sent(code: Int): Boolean {
        if (Build.VERSION.SDK_INT < 33) return false
        val m = s.inputMethod ?: return false; val c = m.currentInputConnection ?: return false; if (!m.currentInputStarted) return false
        val t = SystemClock.uptimeMillis(); c.sendKeyEvent(KeyEvent(t, t, KeyEvent.ACTION_DOWN, code, 0)); c.sendKeyEvent(KeyEvent(t, t, KeyEvent.ACTION_UP, code, 0)); return true
    }
    private fun delete(): Boolean {
        val n = focus() ?: return sent(KeyEvent.KEYCODE_DEL); val was = if (n.isShowingHintText) "" else n.text?.toString() ?: ""
        if (n.isPassword) return sent(KeyEvent.KEYCODE_DEL)
        val a = minOf(n.textSelectionStart, n.textSelectionEnd); val b = maxOf(n.textSelectionStart, n.textSelectionEnd)
        val now = if (a < 0) was.dropLast(1) else if (a != b) was.removeRange(a.coerceAtMost(was.length), b.coerceAtMost(was.length)) else if (a == 0) was else was.removeRange((a - 1).coerceAtMost(was.length), a.coerceAtMost(was.length))
        return put(n, now)
    }

    override fun setTo(t: Thing, value: Float): Boolean =
        node(t)?.performAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_SET_PROGRESS.id, Bundle().apply { putFloat(AccessibilityNodeInfo.ACTION_ARGUMENT_PROGRESS_VALUE, value) }) ?: false

    override fun did(line: String, ms: Long) { Desk.watch?.did(line, ms) }

    private companion object { const val TYPE_MAGNIFICATION = 6; val LISTS = setOf("comboBoxSelect", "popUpButton") }
}
