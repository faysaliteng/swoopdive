package com.swoopdive.app

import android.app.Activity
import android.app.AlertDialog
import android.content.Context
import android.content.Intent
import android.view.View
import android.widget.LinearLayout
import com.swoopdive.app.phone.Desk
import com.swoopdive.app.phone.Glass
import com.swoopdive.app.phone.Prefs
import com.swoopdive.app.web.Browser
import com.swoopdive.app.web.Room

/** The version for Google Play: no accessibility service, not even one that is switched off. It works in its own browser. */
object Way : Ways {
    override val switches = emptyList<Switch>()
    override val soonPay = R.string.ask_pay // no payment runs off by itself here
    override fun on(c: Context) = true
    override val tells = listOf(R.string.tell_web_title to R.string.tell_web, R.string.tell_ai_title to R.string.tell_ai, R.string.tell_not_title to R.string.tell_not, R.string.tell_you_title to R.string.tell_you)
    override fun access(a: MainActivity, on: Boolean) {}
    /** Where a key comes from is told in words only: an app on Google Play may not lead to a page where credit is sold. */
    override fun keyFrom(a: MainActivity, service: String) = when (service) { "gemini" -> a.soft(R.string.about_gemini); "openrouter" -> a.soft(R.string.about_openrouter); else -> null }
    override fun demo(a: MainActivity): View = with(a) { LinearLayout(a).apply { orientation = LinearLayout.VERTICAL; put(soft(R.string.demo_text)); put(button(R.string.demo, Glass.Look.PLAIN) { Prefs(a).demo = true; goes(a) }, 8f) } }
    override val makers = R.string.makers
    override fun before(a: MainActivity, service: String, then: () -> Unit) {
        val p = Prefs(a); if (service != "gemini" || p.told(service)) return then()
        AlertDialog.Builder(a).setTitle(R.string.about_gemini_title).setMessage(R.string.about_gemini).setNegativeButton(R.string.cancel, null).setPositiveButton(R.string.about_gemini_yes) { _, _ -> p.tell(service); then() }.show()
    }
    override fun seen(c: Context): Intent = Intent(c, Browser::class.java).addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)
    /** The page steps aside, and the browser stands there; out of it one comes back here by the small wheel. */
    override fun goes(a: Activity, order: String?) { a.startActivity(seen(a).apply { if (order != null) putExtra(Browser.ORDER, order) }); a.finish() }
    override fun own(c: Context, key: String, value: String, ask: Boolean): String? { if (key != "browser" || value != "clear") return null; if (ask) return c.getString(R.string.clear_ask); Room.clear(c); return c.getString(R.string.cleared) }
    override fun more(a: MainActivity) { with(a) { card { put(title(R.string.clear_title)); put(soft(R.string.clear_text), 4f); put(button(R.string.clear_button, Glass.Look.PLAIN, true) { AlertDialog.Builder(a).setMessage(R.string.clear_ask).setNegativeButton(R.string.cancel, null).setPositiveButton(R.string.clear_button) { _, _ -> Room.clear(a); android.widget.Toast.makeText(a, R.string.cleared, android.widget.Toast.LENGTH_LONG).show() }.show() }, 8f, false) } } }
    override fun off() { Desk.live?.close() }
}
