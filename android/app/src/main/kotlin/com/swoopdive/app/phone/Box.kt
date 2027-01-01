package com.swoopdive.app.phone

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.text.TextUtils
import android.view.Gravity
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import com.swoopdive.app.R
import com.swoopdive.app.core.Mode
import com.swoopdive.app.core.Phase
import com.swoopdive.app.core.Question
import com.swoopdive.app.core.Shown
import com.swoopdive.app.core.Verdict
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/** What the box tells its owner. All of it on the main thread. */
interface BoxTalk {
    fun said(text: String); fun stop(); fun pause(on: Boolean); fun answer(yes: Boolean); fun goOn(); fun mode(m: Mode); fun mic(); fun writing(on: Boolean); fun closed(); fun settings()
}

/**
 * The small floating box: what is done now, what comes next, Pause, Stop, a field to say something, the microphone, and "Ask first / Auto". It lies on top of
 * everything and goes out of the way when the pointer has work under it. SwoopDive itself never reads it and never presses it.
 */
@SuppressLint("ClickableViewAccessibility", "ViewConstructor")
class Box(private val c: Context, private val talk: BoxTalk) {
    private val wm = c.getSystemService(WindowManager::class.java); private val main = Handler(Looper.getMainLooper())
    private fun dp(v: Float) = Glass.dp(c, v)
    private val p = WindowManager.LayoutParams(dp(336f), -2, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN, PixelFormat.TRANSLUCENT).apply {
        gravity = Gravity.TOP or Gravity.START; title = "SwoopDive"; fitInsetsTypes = 0; layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS; windowAnimations = 0
    }
    private var on = false; private var small = false; private var working = false; private var phase = Phase.OVER; private var began = 0L
    @Volatile private var area = intArrayOf(0, 0, 0, 0)

    /** Where SwoopDive's own finger has just come down, and until when a touch at this very place is taken for it. */
    @Volatile private var finger: Pair<Float, Float>? = null; @Volatile private var fingerTill = 0L; @Volatile private var caught = false; private var taking = false
    private val root = object : FrameLayout(c) {
        /** On a busy phone the box may still lie in the way when the finger comes. That touch is not the person's: the box takes it and does nothing, and it is done again. */
        override fun dispatchTouchEvent(e: MotionEvent): Boolean {
            if (e.actionMasked == MotionEvent.ACTION_DOWN) { val f = finger; taking = f != null && SystemClock.uptimeMillis() < fingerTill && Math.abs(e.rawX - f.first) < 2.5f && Math.abs(e.rawY - f.second) < 2.5f; if (taking) caught = true }
            return taking || super.dispatchTouchEvent(e)
        }
        override fun dispatchKeyEvent(e: KeyEvent): Boolean { if (e.keyCode == KeyEvent.KEYCODE_BACK && e.action == KeyEvent.ACTION_UP) { focus(false); return true }; return super.dispatchKeyEvent(e) } }
    private fun text(size: Float, color: Int, lines: Int = 0) = TextView(c).apply { textSize = size; setTextColor(color); if (lines > 0) { maxLines = lines; ellipsize = TextUtils.TruncateAt.END }; textDirection = View.TEXT_DIRECTION_FIRST_STRONG }
    private fun button(id: Int, look: Glass.Look, f: () -> Unit) = TextView(c).apply { setText(id); isClickable = true; Glass.dress(this, look, true); setOnClickListener { f() }; accessibilityDelegate = asButton }
    private val asButton = object : View.AccessibilityDelegate() { override fun onInitializeAccessibilityNodeInfo(h: View, i: android.view.accessibility.AccessibilityNodeInfo) { super.onInitializeAccessibilityNodeInfo(h, i); i.className = "android.widget.Button" } }
    private fun row(vararg v: View, gap: Float = 8f) = LinearLayout(c).apply { gravity = Gravity.CENTER_VERTICAL; v.forEachIndexed { i, x -> addView(x, (x.layoutParams as? LinearLayout.LayoutParams ?: LinearLayout.LayoutParams(-2, -2)).apply { if (i > 0) marginStart = dp(gap) }) } }
    private fun wide(v: View) = v.apply { layoutParams = LinearLayout.LayoutParams(0, -2, 1f) }

    private val state = text(15f, Glass.INK, 1).apply { typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL) }
    private val time = text(12f, Glass.SOFT, 1)
    private val pause = button(R.string.pause, Glass.Look.PLAIN) { talk.pause(phase != Phase.PAUSED) }
    private val stop = button(R.string.stop, Glass.Look.STOP) { talk.stop() }
    private val gear = icon(R.drawable.ic_gear, R.string.settings) { talk.settings() }
    private val shut = icon(R.drawable.ic_close, R.string.close) { talk.closed() }
    private val fold = icon(R.drawable.ic_fold, R.string.smaller) { small = !small; draw() }
    private val now = text(15f, Glass.INK, 2)
    private val next = text(12.5f, Glass.SOFT, 1)
    private val told = text(14.5f, Glass.INK)
    private val toldFrame = object : ScrollView(c) { override fun onMeasure(w: Int, h: Int) = super.onMeasure(w, View.MeasureSpec.makeMeasureSpec(dp(150f), View.MeasureSpec.AT_MOST)) }.apply { addView(told); isVerticalFadingEdgeEnabled = true }
    private val ask = text(15f, Glass.ASK)
    private val yes = button(R.string.yes, Glass.Look.MAIN) { talk.answer(true) }; private val no = button(R.string.no, Glass.Look.PLAIN) { talk.answer(false) }
    private val go = button(R.string.go_on, Glass.Look.MAIN) { talk.goOn() }
    private val field = EditText(c).apply {
        setHint(R.string.hint_order); setHintTextColor(Glass.SOFT); setTextColor(Glass.INK); textSize = 15f; background = Glass.field(c); setPadding(dp(12f), dp(9f), dp(12f), dp(9f)); maxLines = 4; imeOptions = EditorInfo.IME_ACTION_SEND or EditorInfo.IME_FLAG_NO_EXTRACT_UI
        inputType = EditorInfo.TYPE_CLASS_TEXT or EditorInfo.TYPE_TEXT_FLAG_CAP_SENTENCES; setHorizontallyScrolling(false); layoutParams = LinearLayout.LayoutParams(0, -2, 1f)
        setOnTouchListener { _, e -> if (e.action == MotionEvent.ACTION_DOWN) focus(true); false }
        setOnEditorActionListener { _, _, _ -> send(); true }
    }
    private val mic = icon(R.drawable.ic_mic, R.string.talk) { talk.mic() }
    private val send = icon(R.drawable.ic_send, R.string.send) { send() }
    private val first = button(R.string.ask_first, Glass.Look.CHOSEN) { talk.mode(Mode.ASK) }; private val auto = button(R.string.auto, Glass.Look.QUIET) { talk.mode(Mode.AUTO) }
    private val orb = ImageView(c).apply { setImageResource(R.drawable.ic_logo); layoutParams = LinearLayout.LayoutParams(dp(28f), dp(28f)); contentDescription = null }
    private val asks = row(yes, no); private val says = row(field, mic, send, gap = 6f); private val modes = row(first, auto, gap = 4f)
    private val body: LinearLayout

    private fun icon(pic: Int, name: Int, f: () -> Unit) = ImageView(c).apply { setImageResource(pic); contentDescription = c.getString(name); isClickable = true; scaleType = ImageView.ScaleType.CENTER; background = android.util.TypedValue().let { t -> c.theme.resolveAttribute(android.R.attr.selectableItemBackgroundBorderless, t, true); if (t.resourceId != 0) c.getDrawable(t.resourceId) else null }; layoutParams = LinearLayout.LayoutParams(dp(38f), dp(38f)); setOnClickListener { f() }; accessibilityDelegate = asButton }

    init {
        val head = row(orb, wide(state), time, pause, stop, fold, gear, shut, gap = 6f)
        body = LinearLayout(c).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(13f), dp(9f), dp(11f), dp(11f)); background = Glass.Pane(dp(20f).toFloat(), false) }
        fun add(v: View, top: Float) = body.addView(v, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(top) })
        add(head, 0f); add(now, 5f); add(next, 2f); add(toldFrame, 6f); add(ask, 7f); add(asks, 8f); add(go, 8f); add(says, 9f); add(modes, 8f)
        root.addView(body); drag(head); drag(now); drag(next)
        root.setOnTouchListener { _, e -> if (e.action == MotionEvent.ACTION_OUTSIDE) focus(false); false }
        root.addOnLayoutChangeListener { _, _, _, _, _, _, _, _, _ -> measured() }
        told.setOnTouchListener { _, _ -> false }
    }

    private val ticks = object : Runnable { override fun run() { if (!working) return; val s = (SystemClock.elapsedRealtime() - began) / 1000; time.text = "%d:%02d".format(s / 60, s % 60); main.postDelayed(this, 1000) } }

    fun show() { if (on) return; p.width = minOf(dp(336f), screen().first - dp(20f)); home(); wm.addView(root, p); on = true; draw() }
    fun remove() { focus(false); if (on) try { wm.removeViewImmediate(root) } catch (_: IllegalArgumentException) {}; on = false; area = intArrayOf(0, 0, 0, 0) }
    val shown get() = on
    enum class Ear { OFF, NAME, OPEN }

    /** At the right side, a little above the lower edge. Every job begins there, wherever it was pulled to before. */
    private fun home() { val (w, h) = screen(); p.x = w - p.width - dp(10f); p.y = h - dp(290f); measured() }
    private fun screen(): Pair<Int, Int> = wm.maximumWindowMetrics.bounds.let { it.width() to it.height() }
    private fun measured() { area = intArrayOf(p.x, p.y, p.x + (if (root.width > 0) root.width else p.width), p.y + (if (root.height > 0) root.height else dp(180f))); keep(); grown() }
    /** The place the job is at now. It stays in sight: with a question the box grows, and what it asks about must not vanish under it. */
    @Volatile private var spot: Pair<Float, Float>? = null; private var tall = 0
    private fun grown() {
        if (root.height == tall) return; tall = root.height; val s = spot ?: return
        if (working && p.flags and WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE != 0 && over(s.first, s.second, dp(14f))) root.post { away(listOf(s)) }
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

    /** For the person's typing the box gets the keyboard; otherwise it leaves it to the app below. */
    private fun focus(yes: Boolean) {
        val has = p.flags and WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE == 0; if (has == yes) return
        val ime = c.getSystemService(InputMethodManager::class.java)
        if (yes) { p.flags = p.flags and WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE.inv(); p.y = dp(46f); place(); talk.writing(true); field.requestFocus(); field.postDelayed({ ime.showSoftInput(field, 0) }, 120) }
        else { ime.hideSoftInputFromWindow(root.windowToken, 0); field.clearFocus(); p.flags = p.flags or WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE; place(); talk.writing(false) }
    }
    private fun send() { val t = field.text.toString().trim(); field.setText(""); focus(false); if (t.isNotEmpty()) talk.said(t) }
    /** Words that are being heard. What the person types at the same time stays. */
    fun heard(t: String) { if (p.flags and WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE == 0) return; field.setText(t); field.setSelection(field.length()) }
    private var ear = Ear.OFF; private var name = ""
    fun named(n: String) { name = n; hint() }
    fun listening(e: Ear) { ear = e; mic.setColorFilter(when (e) { Ear.OPEN -> Glass.BAD; Ear.NAME -> Glass.GOOD; Ear.OFF -> Glass.SEA }); hint() }
    private fun hint() { field.hint = if (ear == Ear.OPEN && !working) c.getString(R.string.listening) else if (working) c.getString(R.string.hint_word) else if (ear == Ear.NAME) c.getString(R.string.hint_name, name.ifEmpty { c.getString(R.string.app_name) }) else c.getString(R.string.hint_order) }

    fun mode(m: Mode) { Glass.dress(first, if (m == Mode.ASK) Glass.Look.CHOSEN else Glass.Look.QUIET, true); Glass.dress(auto, if (m == Mode.AUTO) Glass.Look.CHOSEN else Glass.Look.QUIET, true); first.isSelected = m == Mode.ASK; auto.isSelected = m == Mode.AUTO }
    fun begins() { working = true; small = false; spot = null; began = SystemClock.elapsedRealtime(); root.keepScreenOn = true; if (on) { home(); place() }; main.removeCallbacks(ticks); ticks.run(); hint() }
    /** The job is over: what came out stays to be read, and the field waits for the next words. */
    fun ends(say: String, done: Boolean) { working = false; root.keepScreenOn = false; last = say; good = done; phase = Phase.OVER; hint(); draw() }
    private var last = ""; private var good = true
    fun note(t: String) { last = t; good = true; phase = Phase.OVER; draw() }

    private var s = Shown(Phase.OVER)
    fun shows(x: Shown) { s = x; if (x.phase != Phase.OVER) phase = x.phase; if (x.phase == Phase.ASKING || x.phase == Phase.THEIRS || x.phase == Phase.SYSTEM) small = false; draw() }

    private fun draw() {
        val over = !working
        state.setText(if (over) R.string.app_name else when (phase) { Phase.PAUSED -> R.string.state_paused; Phase.ASKING -> R.string.state_asks; Phase.THEIRS -> R.string.state_yours; Phase.SYSTEM -> R.string.state_yours; else -> R.string.state_works })
        Glass.gone(time, over); Glass.gone(pause, over || phase == Phase.ASKING || phase == Phase.THEIRS || phase == Phase.SYSTEM); Glass.gone(stop, over); Glass.gone(gear, !over); Glass.gone(shut, !over); Glass.gone(fold, over)
        pause.setText(if (phase == Phase.PAUSED) R.string.resume else R.string.pause)
        now.text = s.now; Glass.gone(now, over || s.now.isEmpty() || phase == Phase.THEIRS || phase == Phase.SYSTEM)
        next.text = c.getString(R.string.then, s.next); Glass.gone(next, over || s.next.isEmpty() || phase != Phase.WORKING && phase != Phase.PAUSED)
        val t = if (over) last else s.told; told.text = t; told.setTextColor(if (over && !good) Glass.BAD else Glass.INK); Glass.gone(toldFrame, t.isEmpty() || small)
        val q = if (phase == Phase.ASKING && !over) s.question else null
        Glass.gone(ask, q == null); Glass.gone(asks, q == null); Glass.gone(go, over || phase != Phase.THEIRS)
        if (q != null) {
            ask.text = question(q) + if (q.detail.isEmpty()) "" else "\n" + q.detail
            yes.setText(if (q.seconds > 0) R.string.yes_now else when (q.why) { Verdict.Why.PAY -> R.string.yes_pay; Verdict.Why.SEND -> R.string.yes_send; Verdict.Why.OWN -> R.string.yes; else -> R.string.yes_delete })
            Glass.gone(pause, q.seconds == 0) // who needs longer than these seconds to think presses Pause
        }
        Glass.gone(says, small); Glass.gone(modes, small)
        fold.rotation = if (small) 180f else 0f
    }

    /** What is asked, in words: for the box, and to be said aloud. */
    fun question(q: Question): String = if (q.seconds > 0) c.getString(if (q.why == Verdict.Why.PAY) R.string.soon_pay else R.string.soon_delete, q.what, q.seconds)
        else c.getString(when (q.why) { Verdict.Why.PAY -> R.string.ask_pay; Verdict.Why.SEND -> R.string.ask_send; Verdict.Why.DELETE -> R.string.ask_delete; Verdict.Why.ERASE -> R.string.ask_erase; Verdict.Why.OWN -> R.string.ask_own }, q.what)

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
