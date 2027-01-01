package com.swoopdive.app.phone

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.PixelFormat
import android.os.SystemClock
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.view.inputmethod.InputMethodManager
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/** The box as a small window of its own. It lies on top of every app and goes out of the way when the pointer has work under it. */
@SuppressLint("ClickableViewAccessibility", "ViewConstructor")
class Floating(c: Context, private val talk: BoxTalk) : Box(c, talk) {
    private val wm = c.getSystemService(WindowManager::class.java)
    private val p = WindowManager.LayoutParams(dp(336f), -2, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN, PixelFormat.TRANSLUCENT).apply {
        gravity = Gravity.TOP or Gravity.START; title = "SwoopDive"; fitInsetsTypes = 0; layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS; windowAnimations = 0
    }
    private var on = false; @Volatile private var area = intArrayOf(0, 0, 0, 0)

    /** Where SwoopDive's own finger has just come down, and until when a touch at this very place is taken for it. */
    @Volatile private var finger: Pair<Float, Float>? = null; @Volatile private var fingerTill = 0L; @Volatile private var caught = false; private var taking = false
    /** On a busy phone the box may still lie in the way when the finger comes. That touch is not the person's: the box takes it and does nothing, and it is done again. */
    override fun takes(e: MotionEvent): Boolean {
        if (e.actionMasked == MotionEvent.ACTION_DOWN) { val f = finger; taking = f != null && SystemClock.uptimeMillis() < fingerTill && Math.abs(e.rawX - f.first) < 2.5f && Math.abs(e.rawY - f.second) < 2.5f; if (taking) caught = true }
        return taking
    }

    init {
        drag(head); drag(now); drag(next)
        root.setOnTouchListener { _, e -> if (e.action == MotionEvent.ACTION_OUTSIDE) focus(false); false }
        root.addOnLayoutChangeListener { _, _, _, _, _, _, _, _, _ -> measured() }
    }

    override fun show() { if (on) return; p.width = minOf(dp(336f), screen().first - dp(20f)); home(); wm.addView(root, p); on = true; draw() }
    override fun remove() { focus(false); if (on) try { wm.removeViewImmediate(root) } catch (_: IllegalArgumentException) {}; on = false; area = intArrayOf(0, 0, 0, 0) }
    override val shown get() = on
    override fun begins() { spot = null; super.begins(); if (on) { home(); place() } }

    /** At the right side, a little above the lower edge. Every job begins there, wherever it was pulled to before. */
    private fun home() { val (w, h) = screen(); p.x = w - p.width - dp(10f); p.y = h - dp(290f); measured() }
    private fun screen(): Pair<Int, Int> = wm.maximumWindowMetrics.bounds.let { it.width() to it.height() }
    private fun measured() { area = intArrayOf(p.x, p.y, p.x + (if (root.width > 0) root.width else p.width), p.y + (if (root.height > 0) root.height else dp(180f))); keep(); grown() }
    /** The place the job is at now. It stays in sight: with a question the box grows, and what it asks about must not vanish under it. */
    @Volatile private var spot: Pair<Float, Float>? = null; private var tall = 0
    private fun grown() {
        if (root.height == tall) return; tall = root.height; val s = spot ?: return
        if (working && !writes && over(s.first, s.second, dp(14f))) root.post { away(listOf(s)) }
    }
    /** Never over the edge, also when it grows. */
    private fun keep() { val (w, h) = screen(); val tall = root.height; if (tall == 0 || !on) return; val x = p.x.coerceIn(0, maxOf(0, w - root.width)); val y = p.y.coerceIn(dp(28f), maxOf(dp(28f), h - tall - dp(30f))); if (x != p.x || y != p.y) { p.x = x; p.y = y; place() } }
    private fun place() { if (on) { wm.updateViewLayout(root, p); area = intArrayOf(p.x, p.y, p.x + root.width, p.y + root.height) } }

    private fun drag(v: View) {
        var sx = 0f; var sy = 0f; var bx = 0; var by = 0
        v.setOnTouchListener { _, e ->
            when (e.actionMasked) { MotionEvent.ACTION_DOWN -> { sx = e.rawX; sy = e.rawY; bx = p.x; by = p.y }; MotionEvent.ACTION_MOVE -> { p.x = bx + (e.rawX - sx).toInt(); p.y = by + (e.rawY - sy).toInt(); place() }; MotionEvent.ACTION_UP -> keep() }
            true
        }
    }

    override val writes get() = p.flags and WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE == 0
    /** For the person's typing the box gets the keyboard; otherwise it leaves it to the app below. */
    override fun focus(yes: Boolean) {
        if (writes == yes) return
        val ime = c.getSystemService(InputMethodManager::class.java)
        if (yes) { p.flags = p.flags and WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE.inv(); p.y = dp(46f); place(); talk.writing(true); field.requestFocus(); field.postDelayed({ ime.showSoftInput(field, 0) }, 120) }
        else { ime.hideSoftInputFromWindow(root.windowToken, 0); field.clearFocus(); p.flags = p.flags or WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE; place(); talk.writing(false) }
    }

    // From the job's thread.
    private fun wait(f: () -> Unit) { val l = CountDownLatch(1); main.post { try { f() } finally { l.countDown() } }; l.await(1500, TimeUnit.MILLISECONDS) }
    fun hide(yes: Boolean) = wait { root.alpha = if (yes) 0f else 1f }

    private fun over(x: Float, y: Float, by: Int = 0): Boolean { val a = area; return on && x >= a[0] - by && x <= a[2] + by && y >= a[1] - by && y <= a[3] + by }
    /** Makes room when one of these places lies under the box: it goes to the other half of the screen. */
    fun leave(at: List<Pair<Float, Float>>) {
        spot = at.lastOrNull(); if (at.none { over(it.first, it.second, dp(14f)) }) return
        wait { away(at) }; SystemClock.sleep(70)
    }
    private fun away(at: List<Pair<Float, Float>>) {
        val gap = dp(14f); val tall = area[3] - area[1]; val h = screen().second
        val y = listOf(dp(46f), h - tall - dp(40f)).firstOrNull { y -> at.none { it.first >= area[0] - gap && it.first <= area[2] + gap && it.second >= y - gap && it.second <= y + tall + gap } } ?: return
        p.y = y; place()
    }
    /** Does something with the finger. Where it has to go through under the box, the box takes no touch for that moment. */
    fun <T> through(line: List<Pair<Float, Float>>, f: () -> T): T {
        for (i in 1..4) {
            finger = line.first(); fingerTill = Long.MAX_VALUE; caught = false
            val r = try { passing(line, i > 1, f) } finally { fingerTill = SystemClock.uptimeMillis() + 700 }
            if (on) wait { } // a touch that came to the box has been looked at by then
            if (!caught) return r
            SystemClock.sleep(150L * i)
        }
        return passing(line, true, f)
    }
    private fun <T> passing(line: List<Pair<Float, Float>>, sure: Boolean, f: () -> T): T {
        val hits = sure || line.any { over(it.first, it.second) } || line.zipWithNext().any { (a, b) -> (1..23).any { over(a.first + (b.first - a.first) * it / 24, a.second + (b.second - a.second) * it / 24) } }
        if (!hits) return f()
        wait { p.flags = p.flags or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE; place() }; SystemClock.sleep(60)
        try { return f() } finally { wait { p.flags = p.flags and WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE.inv(); place() } }
    }
}

/** The pointer's sheet as a window over all apps. */
class Over(c: Context) : Sheets {
    private val wm = c.getSystemService(WindowManager::class.java)
    override fun put(v: View) {
        val p = WindowManager.LayoutParams(-1, -1, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS, PixelFormat.TRANSLUCENT)
        p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS; p.fitInsetsTypes = 0; p.title = "SwoopDive pointer"
        wm.addView(v, p)
    }
    override fun take(v: View) { try { wm.removeViewImmediate(v) } catch (_: IllegalArgumentException) {} }
}
