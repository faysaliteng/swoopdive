package com.swoopdive.app.phone

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Typeface
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.text.TextUtils
import android.view.Gravity
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.inputmethod.EditorInfo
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

/**
 * What the person sees of SwoopDive: what is done now, what comes next, Pause, Stop, a field to say something, the microphone, and "Ask first / Auto".
 * Where it lies is for those who come after it: a small box over all apps, or a part of the app's own page. SwoopDive itself never reads it and never presses it.
 */
@SuppressLint("ClickableViewAccessibility", "ViewConstructor")
abstract class Box(protected val c: Context, private val talk: BoxTalk) : Panel {
    protected val main = Handler(Looper.getMainLooper())
    protected fun dp(v: Float) = Glass.dp(c, v)
    private var small = false; protected var working = false; private set
    private var phase = Phase.OVER; private var began = 0L

    /** A touch that is not for the person's buttons. */
    protected open fun takes(e: MotionEvent) = false
    /** The person begins to write in the field, or is through with it. */
    protected abstract fun focus(yes: Boolean)
    /** A sentence that always stands at the lower end, or 0. */
    protected open val foot get() = 0
    /** Does the person write in the field now? */
    protected abstract val writes: Boolean
    protected val root = object : FrameLayout(c) {
        override fun dispatchTouchEvent(e: MotionEvent) = takes(e) || super.dispatchTouchEvent(e)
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
    protected val now = text(15f, Glass.INK, 2)
    protected val next = text(12.5f, Glass.SOFT, 1)
    private val told = text(14.5f, Glass.INK)
    private val toldFrame = object : ScrollView(c) { override fun onMeasure(w: Int, h: Int) = super.onMeasure(w, View.MeasureSpec.makeMeasureSpec(dp(150f), View.MeasureSpec.AT_MOST)) }.apply { addView(told); isVerticalFadingEdgeEnabled = true }
    private val ask = text(15f, Glass.ASK)
    private val yes = button(R.string.yes, Glass.Look.MAIN) { talk.answer(true) }; private val no = button(R.string.no, Glass.Look.PLAIN) { talk.answer(false) }
    private val line = text(11.5f, Glass.SOFT)
    private val go = button(R.string.go_on, Glass.Look.MAIN) { talk.goOn() }
    protected val field = EditText(c).apply {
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
    private val body: LinearLayout; protected val head: LinearLayout

    private fun icon(pic: Int, name: Int, f: () -> Unit) = ImageView(c).apply { setImageResource(pic); contentDescription = c.getString(name); isClickable = true; scaleType = ImageView.ScaleType.CENTER; background = android.util.TypedValue().let { t -> c.theme.resolveAttribute(android.R.attr.selectableItemBackgroundBorderless, t, true); if (t.resourceId != 0) c.getDrawable(t.resourceId) else null }; layoutParams = LinearLayout.LayoutParams(dp(38f), dp(38f)); setOnClickListener { f() }; accessibilityDelegate = asButton }

    init {
        head = row(orb, wide(state), time, pause, stop, fold, gear, shut, gap = 6f)
        body = LinearLayout(c).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(13f), dp(9f), dp(11f), dp(11f)); background = Glass.Pane(dp(20f).toFloat(), false) }
        fun add(v: View, top: Float) = body.addView(v, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(top) })
        add(head, 0f); add(now, 5f); add(next, 2f); add(toldFrame, 6f); add(ask, 7f); add(asks, 8f); add(go, 8f); add(says, 9f); add(modes, 8f); add(line, 7f)
        root.addView(body)
        told.setOnTouchListener { _, _ -> false }
    }

    private val ticks = object : Runnable { override fun run() { if (!working) return; val s = (SystemClock.elapsedRealtime() - began) / 1000; time.text = "%d:%02d".format(s / 60, s % 60); main.postDelayed(this, 1000) } }

    private fun send() { val t = field.text.toString().trim(); field.setText(""); focus(false); if (t.isNotEmpty()) talk.said(t) }
    override fun heard(t: String) { if (writes) return; field.setText(t); field.setSelection(field.length()) }
    private var ear = Panel.Ear.OFF; private var name = ""
    override fun named(n: String) { name = n; hint() }
    override fun listening(e: Panel.Ear) { ear = e; mic.setColorFilter(when (e) { Panel.Ear.OPEN -> Glass.BAD; Panel.Ear.NAME -> Glass.GOOD; Panel.Ear.OFF -> Glass.SEA }); hint() }
    private fun hint() { field.hint = if (ear == Panel.Ear.OPEN && !working) c.getString(R.string.listening) else if (working) c.getString(R.string.hint_word) else if (ear == Panel.Ear.NAME) c.getString(R.string.hint_name, name.ifEmpty { c.getString(R.string.app_name) }) else c.getString(R.string.hint_order) }

    override fun mode(m: Mode) { Glass.dress(first, if (m == Mode.ASK) Glass.Look.CHOSEN else Glass.Look.QUIET, true); Glass.dress(auto, if (m == Mode.AUTO) Glass.Look.CHOSEN else Glass.Look.QUIET, true); first.isSelected = m == Mode.ASK; auto.isSelected = m == Mode.AUTO }
    override fun begins() { working = true; small = false; began = SystemClock.elapsedRealtime(); root.keepScreenOn = true; main.removeCallbacks(ticks); ticks.run(); hint() }
    override fun ends(say: String, done: Boolean) { working = false; root.keepScreenOn = false; last = say; good = done; phase = Phase.OVER; hint(); draw() }
    private var last = ""; private var good = true
    override fun note(t: String) { last = t; good = true; phase = Phase.OVER; draw() }

    private var s = Shown(Phase.OVER)
    override fun shows(x: Shown) { s = x; if (x.phase != Phase.OVER) phase = x.phase; if (x.phase == Phase.ASKING || x.phase == Phase.THEIRS || x.phase == Phase.SYSTEM) small = false; draw() }

    protected fun draw() {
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
            yes.setText(if (q.seconds > 0) R.string.yes_now else when (q.why) { Verdict.Why.PAY -> R.string.yes_pay; Verdict.Why.SEND -> R.string.yes_send; Verdict.Why.OWN, Verdict.Why.ALLOW -> R.string.yes; Verdict.Why.AGREE, Verdict.Why.CHANGE -> R.string.yes_pay; else -> R.string.yes_delete })
            Glass.gone(pause, q.seconds == 0) // who needs longer than these seconds to think presses Pause
        }
        val f = foot; Glass.gone(line, f == 0); if (f != 0) line.setText(f)
        Glass.gone(says, small); Glass.gone(modes, small)
        fold.rotation = if (small) 180f else 0f
    }

    override fun question(q: Question): String = if (q.seconds > 0) c.getString(if (q.why == Verdict.Why.PAY) com.swoopdive.app.Way.soonPay else R.string.soon_delete, q.what, q.seconds)
        else if (q.why == Verdict.Why.ALLOW) q.what else c.getString(when (q.why) { Verdict.Why.PAY -> R.string.ask_pay; Verdict.Why.SEND -> R.string.ask_send; Verdict.Why.DELETE -> R.string.ask_delete; Verdict.Why.ERASE -> R.string.ask_erase; Verdict.Why.AGREE -> R.string.ask_agree; Verdict.Why.CHANGE -> R.string.ask_change; else -> R.string.ask_own }, q.what)
}
