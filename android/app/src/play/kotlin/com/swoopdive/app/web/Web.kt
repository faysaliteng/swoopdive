package com.swoopdive.app.web

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Rect
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.InputDevice
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.PixelCopy
import android.view.WindowInsets
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputConnection
import android.webkit.WebView
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/**
 * The web view SwoopDive works in, with what its hands need of it: a finger, a keyboard, an answer from the page, and a picture. The finger and the keyboard go the
 * road that a person's finger and keyboard go in this app, so the page gets real events. No bridge leads from the page into the app.
 * Everything below is called from the job's thread and waits for the main one.
 */
@SuppressLint("SetJavaScriptEnabled", "ViewConstructor")
class Web(c: Context) : WebView(c) {
    private val main = Handler(Looper.getMainLooper())
    /** The window it stands in now: Android may take one away and make another. */
    private val activity: Activity? get() { var c: Context? = context; while (c is ContextWrapper && c !is Activity) c = c.baseContext; return c as? Activity }

    /** When the page last looked different, or SwoopDive's finger last left it. */
    @Volatile var changedAt = 0L; private set
    override fun onDraw(c: Canvas) { super.onDraw(c); changedAt = SystemClock.uptimeMillis() }

    /** The person's own finger on the page: true when it comes, false when it is gone. They go first: SwoopDive's finger leaves the page at once. */
    var touched: ((Boolean) -> Unit)? = null
    private var mine = false; private var down = false; @Volatile private var theirs = false
    override fun dispatchTouchEvent(e: MotionEvent): Boolean {
        if (mine) return super.dispatchTouchEvent(e)
        if (e.actionMasked == MotionEvent.ACTION_DOWN) { theirs = true; if (down) up(); touched?.invoke(true) }
        try { return super.dispatchTouchEvent(e) } finally { if (e.actionMasked == MotionEvent.ACTION_UP || e.actionMasked == MotionEvent.ACTION_CANCEL) { theirs = false; touched?.invoke(false) } }
    }
    private var up: () -> Unit = {}

    /** Does it on the main thread and waits for it. null: it did not get its turn in time, and then it is not done later either. */
    private fun <T> there(mostMs: Long = 3000, f: () -> T): T? {
        if (Looper.myLooper() == main.looper) return f()
        val l = CountDownLatch(1); val taken = AtomicBoolean(); var r: T? = null; main.post { if (taken.compareAndSet(false, true)) try { r = f() } finally { l.countDown() } }
        return if (l.await(mostMs, TimeUnit.MILLISECONDS) || !taken.compareAndSet(false, true) && l.await(mostMs, TimeUnit.MILLISECONDS)) r else null
    }

    /** What the page's own script answers, as JSON. null: it did not answer in time. [look] is called while it waits; what it throws ends the waiting. */
    fun ask(js: String, mostMs: Long = 2000, look: () -> Unit = {}): String? = asks(js, mostMs).wait(look)
    /** The same without waiting: the answer is fetched with [Asked.wait], and meanwhile something else can be done. */
    fun asks(js: String, mostMs: Long = 2000) = Asked(mostMs).also { a -> main.post { evaluateJavascript(js) { a.r = it; a.l.countDown() } } }
    class Asked(private val mostMs: Long) {
        /** When it was asked. */
        val at = SystemClock.uptimeMillis(); internal val l = CountDownLatch(1); @Volatile internal var r: String? = null
        fun wait(look: () -> Unit = {}): String? { while (!l.await(25, TimeUnit.MILLISECONDS)) { look(); if (SystemClock.uptimeMillis() > at + mostMs) return null }; return r }
    }
    /** For the hands: does something on the main thread and waits for it. */
    fun <T> does(f: Web.() -> T): T? = there { f() }

    /**
     * One finger on the page, in pixels of this view: it comes down, rests, runs along the line, rests, and goes up. [go] is asked before every move; false lifts the finger without a tap.
     * It is told as a phone tells it of a real finger: every point 125 times a second and every corner, each with the time at which it was. When the main thread hangs
     * for a moment, the points come after it all at once with their own times, and a line does not lose its corners. A tap comes as a whole, so that no hanging makes a long press of it,
     * and so do [times] taps one after the other, so that none makes two single ones of a double one.
     */
    fun finger(line: List<Pair<Float, Float>>, ms: Long, rest: Long = 0, end: Long = 0, times: Int = 1, go: () -> Boolean = { true }): Boolean {
        val all = length(line); val most = ms.coerceAtLeast(1); var from = 0L; var last = line.first(); var gone = 0f
        val corners = line.mapIndexed { i, p -> if (i > 0) gone += length(listOf(line[i - 1], p)); (if (all > 0) (gone / all * most).toLong() else 0L) to p }
        val way = (if (all > 0) (0L until most step 8).map { it to along(line, all * it / most) } + corners else emptyList()).sortedBy { it.first }.drop(1).map { (t, p) -> rest + t to p }
        fun event(what: Int, t: Long, at: Pair<Float, Float>) {
            // A finger that the person's own has sent away moves no more and is not lifted twice.
            when (what) { MotionEvent.ACTION_DOWN -> { down = true; up = { event(MotionEvent.ACTION_CANCEL, SystemClock.uptimeMillis() - from, last) } }; MotionEvent.ACTION_MOVE -> if (!down) return; else -> { if (!down) return; down = false } }
            val o = IntArray(2); getLocationOnScreen(o); last = at
            val who = arrayOf(MotionEvent.PointerProperties().apply { id = 0; toolType = MotionEvent.TOOL_TYPE_FINGER }); val where = arrayOf(MotionEvent.PointerCoords().apply { x = at.first + o[0]; y = at.second + o[1]; pressure = 1f; size = 0.1f })
            val e = MotionEvent.obtain(from, from + t, what, 1, who, where, 0, 0, 1f, 1f, 0, 0, InputDevice.SOURCE_TOUCHSCREEN, 0); e.offsetLocation(-o[0].toFloat(), -o[1].toFloat())
            mine = true; try { dispatchTouchEvent(e) } finally { mine = false; changedAt = SystemClock.uptimeMillis(); e.recycle() }
        }
        fun since() = SystemClock.uptimeMillis() - from
        /** Until so long after the finger came down. false: it is to stop. */
        fun until(t: Long): Boolean { while (true) { if (theirs || !go()) return false; val left = t - since(); if (left <= 0) return true; SystemClock.sleep(minOf(8, left)) } }
        /** Not to be taken back: a finger that is down goes up again in any case. */
        fun away() { main.post { event(MotionEvent.ACTION_CANCEL, since(), last) } }
        while (theirs) { if (!go()) return false; SystemClock.sleep(20) } // where the person has their finger now, SwoopDive waits
        there { if (!isFocused) requestFocus() }
        if (all <= 0 && rest + end < 200) return go() && there { val one = rest + end; val next = one + 80; val first = SystemClock.uptimeMillis() - next * times + 80; for (i in 0 until times) { from = first + next * i; event(MotionEvent.ACTION_DOWN, 0, last); event(MotionEvent.ACTION_UP, one, last) }; true } == true
        if (there { from = SystemClock.uptimeMillis(); event(MotionEvent.ACTION_DOWN, 0, line.first()); true } != true) return false
        try {
            var i = 0
            while (i < way.size) { if (!until(way[i].first)) return false.also { away() }; val now = since(); val due = way.subList(i, way.size).takeWhile { it.first <= now }; if (there { due.forEach { (t, p) -> event(MotionEvent.ACTION_MOVE, t, p) }; true } != true) return false.also { away() }; i += due.size }
            val t = rest + (if (all > 0) most else 0) + end
            if (!until(t) || there { down.also { event(MotionEvent.ACTION_UP, t, last) } } != true) return false.also { away() }
            return true
        } catch (e: Throwable) { away(); throw e }
    }
    private fun length(l: List<Pair<Float, Float>>) = l.zipWithNext().sumOf { (a, b) -> Math.hypot((b.first - a.first).toDouble(), (b.second - a.second).toDouble()) }.toFloat()
    private fun along(l: List<Pair<Float, Float>>, far: Float): Pair<Float, Float> {
        var left = far; for ((a, b) in l.zipWithNext()) { val n = length(listOf(a, b)); if (left <= n && n > 0) return a.first + (b.first - a.first) * left / n to a.second + (b.second - a.second) * left / n; left -= n }; return l.last()
    }

    /** The road that a keyboard writes on. The engine makes it when a field of the page is focused, for the keyboard; SwoopDive writes on the same one. */
    @Volatile private var pen: InputConnection? = null; private var action = 0
    override fun onCreateInputConnection(out: EditorInfo): InputConnection? { val c = super.onCreateInputConnection(out); pen = c; action = out.imeOptions and EditorInfo.IME_MASK_ACTION; return c }
    /** Is there a field that a keyboard would write into? Waits a moment: the engine needs one after the tap. */
    fun ready(mostMs: Long = 1500): Boolean { val end = SystemClock.uptimeMillis() + mostMs; while (pen == null) { if (SystemClock.uptimeMillis() > end) return false; SystemClock.sleep(15) }; return true }
    internal fun <T> write(f: (InputConnection) -> T): T? {
        val c = pen ?: return null; val h = c.handler ?: main
        if (h.looper == Looper.myLooper()) return f(c)
        val l = CountDownLatch(1); var r: T? = null; h.post { try { r = f(c) } finally { l.countDown() } }; return if (l.await(3000, TimeUnit.MILLISECONDS)) r else null
    }
    /** Writes where the cursor stands. The phone's keyboard may still hold a word as not finished; what is written would take the place of that word, so it is finished first. */
    fun types(text: String): Boolean = write { it.finishComposingText(); it.commitText(text, 1) } == true
    /** In place of everything that stands in the field. */
    fun anew(text: String): Boolean = write { c -> c.beginBatchEdit(); c.performContextMenuAction(android.R.id.selectAll) && c.endBatchEdit().let { true } } == true && SystemClock.sleep(60).let { types(text) }
    fun key(code: Int): Boolean = write { c -> val t = SystemClock.uptimeMillis(); c.sendKeyEvent(KeyEvent(t, t, KeyEvent.ACTION_DOWN, code, 0)) && c.sendKeyEvent(KeyEvent(t, t, KeyEvent.ACTION_UP, code, 0)) } == true
    fun selectAll(): Boolean = menu(android.R.id.selectAll)
    /** What stands in the small menu over a chosen text: copy, cut, paste. */
    fun menu(id: Int): Boolean = write { it.performContextMenuAction(id) } == true
    /** The phone's keyboard would lie over the page; while SwoopDive writes, nobody needs it. */
    fun keyboardAway() { there { windowInsetsController?.hide(WindowInsets.Type.ime()) } }

    /** What is to be seen of the page now, as it stands on the screen. */
    fun photo(): Bitmap? {
        val l = CountDownLatch(1); var out: Bitmap? = null
        main.post { try {
            val w = activity?.window ?: return@post l.countDown(); val o = IntArray(2); getLocationInWindow(o); val b = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
            PixelCopy.request(w, Rect(o[0], o[1], o[0] + width, o[1] + height), b, { if (it == PixelCopy.SUCCESS) out = b; l.countDown() }, main)
        } catch (_: IllegalArgumentException) { l.countDown() } }
        return if (l.await(3000, TimeUnit.MILLISECONDS)) out else null
    }
}
