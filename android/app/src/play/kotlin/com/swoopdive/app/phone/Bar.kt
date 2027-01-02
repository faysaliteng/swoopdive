package com.swoopdive.app.phone

import android.annotation.SuppressLint
import android.content.Context
import android.os.SystemClock
import android.view.Gravity
import android.view.View
import android.view.inputmethod.InputMethodManager
import android.widget.FrameLayout
import com.swoopdive.app.R
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/** The box as a bar over the lower edge of the page. When the pointer has work under it, it goes to the upper edge. */
@SuppressLint("ViewConstructor")
class Bar(c: Context, private val talk: BoxTalk) : Box(c, talk) {
    val view: View get() = root
    private var on = false; private var tall = 0
    /** The places the job is at now, as heights on the screen. They stay in sight: with a question the bar grows, and what it asks about must not vanish under it. */
    @Volatile private var spot = emptyList<Float>()

    init {
        root.visibility = View.GONE; root.isClickable = true // no touch falls through it onto the page
        root.getChildAt(0).background = Glass.Pane(dp(20f).toFloat(), true) // the page's words are not to shine through what stands here
        field.setOnFocusChangeListener { _, has -> talk.writing(has) }
        root.addOnLayoutChangeListener { _, _, _, _, _, _, _, _, _ -> if (root.height != tall) { tall = root.height; if (working && !writes && under(spot)) root.post { aside() } } }
    }
    override val shown get() = on
    override val foot get() = Prefs(c).let { if (it.ready || !it.demo) R.string.an_ai else R.string.a_demo }
    override fun show() { if (on) return; on = true; root.visibility = View.VISIBLE; draw() }
    override fun remove() { focus(false); on = false; root.visibility = View.GONE }
    override fun begins() { spot = emptyList(); at(Gravity.BOTTOM); super.begins() }
    override fun ends(say: String, done: Boolean) { spot = emptyList(); at(Gravity.BOTTOM); super.ends(say, done) }

    public override val writes get() = field.hasFocus()
    override fun focus(yes: Boolean) {
        val ime = c.getSystemService(InputMethodManager::class.java)
        if (yes) { field.requestFocus(); field.postDelayed({ if (writes) ime.showSoftInput(field, 0) }, 60) } else if (writes) { ime.hideSoftInputFromWindow(root.windowToken, 0); field.clearFocus() }
    }

    /** Something was changed on the app's own page meanwhile. */
    fun anew() = draw()
    /** The person is through with writing here. */
    fun away() = focus(false)

    private fun under(l: List<Float>): Boolean { if (!on || l.isEmpty()) return false; val o = IntArray(2); root.getLocationOnScreen(o); val gap = dp(CLEAR); return l.any { it >= o[1] - gap && it <= o[1] + root.height + gap } }
    private fun at(edge: Int) { val p = root.layoutParams as? FrameLayout.LayoutParams ?: return; if (p.gravity != edge) { p.gravity = edge; root.layoutParams = p } }
    /** To the other edge, if that is any better. */
    private fun aside() {
        val p = root.layoutParams as? FrameLayout.LayoutParams ?: return; val whole = root.parent as? View ?: return; val o = IntArray(2); whole.getLocationOnScreen(o); val gap = dp(CLEAR); val up = p.gravity != Gravity.TOP
        val from = if (up) o[1] + whole.paddingTop + p.topMargin else o[1] + whole.height - whole.paddingBottom - p.bottomMargin - root.height
        if (spot.none { it >= from - gap && it <= from + root.height + gap }) at(if (up) Gravity.TOP else Gravity.BOTTOM)
    }

    // From the job's thread.
    private fun wait(f: () -> Unit) { val l = CountDownLatch(1); main.post { try { f() } finally { l.countDown() } }; l.await(1500, TimeUnit.MILLISECONDS) }
    fun hide(yes: Boolean) = wait { root.alpha = if (yes) 0f else 1f }
    /** Makes room when one of these places lies under the bar. */
    fun leave(l: List<Float>) { spot = l; if (!under(l)) return; wait { aside() }; SystemClock.sleep(70) }

    /** So much stays free above and below the middle of what is pressed: a button is to be seen whole while the person is asked about it. */
    private companion object { const val CLEAR = 30f }
}
