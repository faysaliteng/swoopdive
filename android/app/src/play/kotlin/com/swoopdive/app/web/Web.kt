package com.swoopdive.app.web

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.graphics.Bitmap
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

/**
 * The web view SwoopDive works in, with what its hands need of it: a finger, a keyboard, an answer from the page, and a picture. The finger and the keyboard go the
 * road that a person's finger and keyboard go in this app, so the page gets real events. No bridge leads from the page into the app.
 * Everything below is called from the job's thread and waits for the main one.
 */
@SuppressLint("SetJavaScriptEnabled", "ViewConstructor")
class Web(private val a: Activity) : WebView(a) {
    private val main = Handler(Looper.getMainLooper())

    private fun <T> there(mostMs: Long = 3000, f: () -> T): T? {
        if (Looper.myLooper() == main.looper) return f()
        val l = CountDownLatch(1); var r: T? = null; main.post { try { r = f() } finally { l.countDown() } }; return if (l.await(mostMs, TimeUnit.MILLISECONDS)) r else null
    }

    /** What the page's own script answers, as JSON. null: it did not answer in time. */
    fun ask(js: String, mostMs: Long = 2000): String? {
        val l = CountDownLatch(1); var r: String? = null; main.post { evaluateJavascript(js) { r = it; l.countDown() } }; return if (l.await(mostMs, TimeUnit.MILLISECONDS)) r else null
    }

    /** One finger on the page, in pixels of this view: it comes down, rests, runs along the line, rests, and goes up. [go] is asked before every move; false lifts the finger without a tap. */
    fun finger(line: List<Pair<Float, Float>>, ms: Long, rest: Long = 0, end: Long = 0, go: () -> Boolean = { true }): Boolean {
        val from = SystemClock.uptimeMillis(); val all = length(line); var last = line.first()
        fun touch(what: Int, at: Pair<Float, Float>): Boolean = there {
            val o = IntArray(2); getLocationOnScreen(o); last = at
            val who = arrayOf(MotionEvent.PointerProperties().apply { id = 0; toolType = MotionEvent.TOOL_TYPE_FINGER }); val where = arrayOf(MotionEvent.PointerCoords().apply { x = at.first + o[0]; y = at.second + o[1]; pressure = 1f; size = 0.1f })
            val e = MotionEvent.obtain(from, SystemClock.uptimeMillis(), what, 1, who, where, 0, 0, 1f, 1f, 0, 0, InputDevice.SOURCE_TOUCHSCREEN, 0); e.offsetLocation(-o[0].toFloat(), -o[1].toFloat())
            try { dispatchTouchEvent(e) } finally { e.recycle() }
        } ?: false
        /** Until so long after the finger came down; it says so 120 times a second where it is. */
        fun until(t: Long, at: (Long) -> Pair<Float, Float>): Boolean {
            while (true) { val now = SystemClock.uptimeMillis() - from; if (now >= t) return true; if (!go()) return false; SystemClock.sleep(minOf(8, t - now)); val p = at(minOf(t, SystemClock.uptimeMillis() - from)); if (p != last) touch(MotionEvent.ACTION_MOVE, p) }
        }
        there { if (!isFocused) requestFocus() }
        if (!touch(MotionEvent.ACTION_DOWN, line.first())) return false
        val well = try { until(rest) { line.first() } && until(rest + ms) { t -> along(line, all * (t - rest) / ms.coerceAtLeast(1)) } && until(rest + ms + end) { line.last() } } catch (e: Throwable) { touch(MotionEvent.ACTION_CANCEL, last); throw e }
        if (well && line.size > 1 && last != line.last()) touch(MotionEvent.ACTION_MOVE, line.last())
        return touch(if (well) MotionEvent.ACTION_UP else MotionEvent.ACTION_CANCEL, last) && well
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
    private fun <T> write(f: (InputConnection) -> T): T? {
        val c = pen ?: return null; val h = c.handler ?: main
        if (h.looper == Looper.myLooper()) return f(c)
        val l = CountDownLatch(1); var r: T? = null; h.post { try { r = f(c) } finally { l.countDown() } }; return if (l.await(3000, TimeUnit.MILLISECONDS)) r else null
    }
    /** Writes where the cursor stands. */
    fun types(text: String): Boolean = write { it.commitText(text, 1) } == true
    /** In place of everything that stands in the field. */
    fun anew(text: String): Boolean = write { c -> c.beginBatchEdit(); c.performContextMenuAction(android.R.id.selectAll) && c.endBatchEdit().let { true } } == true && SystemClock.sleep(60).let { types(text) }
    fun key(code: Int): Boolean = write { c -> val t = SystemClock.uptimeMillis(); c.sendKeyEvent(KeyEvent(t, t, KeyEvent.ACTION_DOWN, code, 0)) && c.sendKeyEvent(KeyEvent(t, t, KeyEvent.ACTION_UP, code, 0)) } == true
    fun selectAll(): Boolean = write { it.performContextMenuAction(android.R.id.selectAll) } == true
    /** The phone's keyboard would lie over the page; while SwoopDive writes, nobody needs it. */
    fun keyboardAway() { there { windowInsetsController?.hide(WindowInsets.Type.ime()) } }

    /** What is to be seen of the page now, as it stands on the screen. */
    fun photo(): Bitmap? {
        val l = CountDownLatch(1); var out: Bitmap? = null
        main.post { try {
            val o = IntArray(2); getLocationInWindow(o); val b = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
            PixelCopy.request(a.window, Rect(o[0], o[1], o[0] + width, o[1] + height), b, { if (it == PixelCopy.SUCCESS) out = b; l.countDown() }, main)
        } catch (_: IllegalArgumentException) { l.countDown() } }
        return if (l.await(3000, TimeUnit.MILLISECONDS)) out else null
    }
}
