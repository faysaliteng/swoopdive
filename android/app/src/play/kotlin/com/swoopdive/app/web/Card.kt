package com.swoopdive.app.web

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Rect
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import com.swoopdive.app.phone.Glass

/**
 * A question that stands over the page until it is answered. [page]: the page itself asks (its alert, confirm or prompt), and then the AI may answer it as well, under the same rules as
 * a button on the page. Everything else is the person's alone. [field]: what stands in the field to write in; null: there is none.
 */
@SuppressLint("ViewConstructor")
class Card(c: Context, val page: Boolean, val text: String, field: String?, val yes: String, val no: String?, private val over: (Boolean, String) -> Unit) : FrameLayout(c) {
    private fun dp(v: Float) = Glass.dp(context, v)
    private val words = TextView(c).apply { text = this@Card.text; textSize = 15.5f; setTextColor(Glass.INK); textDirection = View.TEXT_DIRECTION_FIRST_STRONG }
    val field: EditText? = field?.let { EditText(c).apply { setText(it); setTextColor(Glass.INK); textSize = 15.5f; inputType = InputType.TYPE_CLASS_TEXT; background = Glass.field(c); setPadding(dp(12f), dp(9f), dp(12f), dp(9f)) } }
    private fun button(t: String, look: Glass.Look, f: () -> Unit) = TextView(context).apply { text = t; isClickable = true; isFocusable = true; Glass.dress(this, look, true); setOnClickListener { f() } }
    private val first = button(yes, Glass.Look.MAIN) { answer(true) }; private val second = no?.let { button(it, Glass.Look.PLAIN) { answer(false) } }
    private var done = false

    init {
        setBackgroundColor(0x8a06142a.toInt()); isClickable = true // no touch falls through it onto the page
        val box = LinearLayout(c).apply { orientation = LinearLayout.VERTICAL; background = Glass.Pane(dp(20f).toFloat(), true); setPadding(dp(18f), dp(16f), dp(18f), dp(16f)) }
        box.addView(object : ScrollView(c) { override fun onMeasure(w: Int, h: Int) = super.onMeasure(w, View.MeasureSpec.makeMeasureSpec(dp(220f), View.MeasureSpec.AT_MOST)) }.apply { addView(words) })
        this.field?.let { box.addView(it, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(12f) }) }
        box.addView(LinearLayout(c).apply { addView(first); second?.let { addView(it, LinearLayout.LayoutParams(-2, -2).apply { marginStart = dp(10f) }) } }, LinearLayout.LayoutParams(-2, -2).apply { topMargin = dp(14f) })
        addView(box, LayoutParams(-1, -2, Gravity.CENTER).apply { leftMargin = dp(18f); rightMargin = dp(18f) })
    }
    fun answer(y: Boolean) { if (done) return; done = true; over(y, field?.text?.toString() ?: "") }

    /** Has it got its place? */
    val stands get() = first.width > 0 && !isLayoutRequested
    /** What stands on it, for the hands: kind, name and place in pixels of the page's view. On the main thread. */
    fun parts(of: View): List<Triple<String, String, Rect>> {
        val o = IntArray(2); of.getLocationOnScreen(o); fun at(v: View): Rect { val p = IntArray(2); v.getLocationOnScreen(p); return Rect(p[0] - o[0], p[1] - o[1], p[0] - o[0] + v.width, p[1] - o[1] + v.height) }
        return listOfNotNull(Triple("text", text, at(words)), field?.let { Triple("field", "Answer", at(it)) }, Triple("button", yes, at(first)), second?.let { Triple("button", no!!, at(it)) })
    }
}
